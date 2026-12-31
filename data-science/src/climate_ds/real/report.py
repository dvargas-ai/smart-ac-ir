"""Limpia la última descarga y escribe el informe de calidad: python -m climate_ds.real.report"""

import hashlib
import json
from base64 import b64encode
from html import escape
from io import BytesIO
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.dates as mdates  # noqa: E402
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

from .clean import GAP_S, ZONE, latest_raw, prepare  # noqa: E402

BASE = Path(__file__).resolve().parents[3]
# Metas escritas en la auditoría técnica para empezar a entrenar.
GOAL_DAYS, GOAL_COMPLETE, GOAL_STARTS = 21, 95, 40
INK, MUTED, GRID = "#191919", "#666666", "#e6e6e6"
BLUE, ORANGE, AQUA, GRAY = "#257de0", "#f47230", "#00b894", "#c9c9c9"
QUALITY = {"ok": "limpias", "techo": "equipo en el hueco caliente", "sonda_fuera": "sonda en el piso",
           "banco": "pruebas fuera de su sitio", "falta_sensor": "falta un sensor"}

plt.rcParams.update({
    "font.family": ["Segoe UI", "DejaVu Sans"], "font.size": 10, "text.color": INK, "axes.labelcolor": MUTED,
    "xtick.color": MUTED, "ytick.color": MUTED, "axes.edgecolor": GRID, "axes.grid": True, "grid.color": GRID,
    "axes.axisbelow": True, "axes.spines.top": False, "axes.spines.right": False, "axes.spines.left": False,
})


def summarize(data: dict[str, pd.DataFrame]) -> dict:
    minutes, gaps, starts = data["minutes"], data["gaps"], data["starts"]
    ok = minutes[minutes["quality"] == "ok"]
    # Las tres semanas se cuentan desde que el equipo y la sonda quedaron en su sitio definitivo.
    bad = minutes.index[minutes["quality"].isin(["techo", "sonda_fuera"])]
    since = minutes.loc[bad[-1] + 1:, "ts"].iloc[0] if len(bad) and bad[-1] + 1 < len(minutes) else minutes["ts"].iloc[0]
    clean = ok[ok["ts"] >= since]
    last = minutes["ts"].iloc[-1]
    elapsed = (last - since).total_seconds() / 60 + 1
    good = starts[starts["usable"]]
    lost = gaps[gaps["end"] > since]
    return {
        "since": since, "last": last, "rows": len(minutes), "clean": len(clean),
        "days": elapsed / 1440, "hours": len(clean) / 60, "complete": min(100.0, 100 * len(clean) / elapsed),
        "starts": len(good), "reached": int(good["reached"].sum()),
        "goal_date": since + pd.Timedelta(days=GOAL_DAYS),
        "power_lost": lost[lost["cause"].str.contains("luz|corriente")], "net_lost": lost[lost["cause"].str.contains("Internet")],
        "duty": 100 * clean["compressor"].astype("float").mean(),
        "wide_duty": 100 * ((clean["room_c"] - clean["supply_c"]) >= 4).mean(),
    }


def picture(figure, alt: str) -> str:
    buffer = BytesIO()
    figure.savefig(buffer, format="png", dpi=150, bbox_inches="tight", facecolor="white")
    plt.close(figure)
    return f'<img alt="{escape(alt)}" src="data:image/png;base64,{b64encode(buffer.getvalue()).decode()}">'


def broken_line(frame: pd.DataFrame, column: str) -> tuple:
    """La línea se corta en los huecos en vez de unir los extremos."""
    return frame["ts"], frame[column].mask(frame["gap_s"] > GAP_S)


def plot_days(minutes: pd.DataFrame) -> str:
    """Minutos de datos por día, según si sirven."""
    ok = minutes["quality"] == "ok"
    table = pd.DataFrame({"day": minutes["ts"].dt.date, "ok": ok}).groupby("day")["ok"].agg(ok="sum", total="size") / 60
    figure, axes = plt.subplots(figsize=(9, 2.8))
    x = range(len(table))
    axes.bar(x, table["ok"], width=0.55, color=BLUE, label="Limpias")
    axes.bar(x, table["total"] - table["ok"], bottom=table["ok"], width=0.55, color=GRAY, edgecolor="white",
             linewidth=1.5, label="No se usan en el modelo")
    for i, value in enumerate(table["ok"]):
        axes.text(i, table["total"].iloc[i] + 0.5, number(value), ha="center", color=INK, fontsize=9)
    axes.set_xticks(list(x), [f"{d.day}/{d.month}" for d in table.index])
    axes.set(ylim=(0, 27), yticks=range(0, 25, 6), ylabel="horas de datos")
    axes.grid(axis="x", visible=False)
    axes.legend(loc="lower center", bbox_to_anchor=(0.5, 1), ncols=2, frameon=False)
    return picture(figure, "Horas de datos por día; el número es las horas limpias")


def plot_series(minutes: pd.DataFrame, gaps: pd.DataFrame, title_days: int = 3) -> str:
    recent = minutes[minutes["ts"] >= minutes["ts"].iloc[-1] - pd.Timedelta(days=title_days)]
    figure, axes = plt.subplots(figsize=(9, 3.6))
    for column, color, label in (("room_c", ORANGE, "Cuarto"), ("supply_c", BLUE, "Salida del aire"),
                                 ("outdoor_c", AQUA, "Afuera")):
        if recent[column].notna().any():
            axes.plot(*broken_line(recent, column), color=color, linewidth=1.4, label=label)
    for gap in gaps[(gaps["end"] > recent["ts"].iloc[0]) & (gaps["minutes"] >= 4)].itertuples():
        axes.axvspan(gap.start, gap.end, color="#eeeeee", linewidth=0)
    axes.set_ylabel("°C")
    axes.xaxis.set_major_locator(mdates.HourLocator(byhour=[0, 12], tz=ZONE))
    axes.xaxis.set_major_formatter(mdates.DateFormatter("%d/%m\n%H:%M", tz=ZONE))
    axes.legend(loc="lower center", bbox_to_anchor=(0.5, 1), ncols=3, frameon=False)
    return picture(figure, "Temperaturas de los últimos días; en gris, los ratos sin datos")


def plot_compressor(minutes: pd.DataFrame) -> str:
    """Tres horas con más cambios del compresor: sirve para revisar la detección a ojo."""
    usable = minutes[minutes["compressor"].notna()].copy()
    if usable.empty:
        return ""
    usable["changes"] = usable["compressor"].astype(int).diff().abs().fillna(0)
    ends = usable.set_index("ts")["changes"].rolling("3h").sum()
    end = ends.idxmax()
    part = minutes[minutes["ts"].between(end - pd.Timedelta(hours=3), end)]
    figure, axes = plt.subplots(figsize=(9, 3))
    axes.plot(*broken_line(part, "supply_c"), color=BLUE, linewidth=1.6, label="Salida del aire")
    axes.fill_between(part["ts"], 0, 1, where=part["compressor"].fillna(False).astype(bool), step="mid",
                      transform=axes.get_xaxis_transform(), color=BLUE, alpha=0.12, linewidth=0, label="Compresor en marcha (estimado)")
    axes.set_ylabel("°C")
    axes.xaxis.set_major_formatter(mdates.DateFormatter("%d/%m\n%H:%M", tz=ZONE))
    axes.legend(loc="lower center", bbox_to_anchor=(0.5, 1), ncols=2, frameon=False)
    return picture(figure, "Salida del aire y compresor estimado en tres horas")


def html_table(frame: pd.DataFrame, headers: list[str]) -> str:
    if frame.empty:
        return "<p>Ninguno.</p>"
    head = "".join(f"<th>{escape(h)}</th>" for h in headers)
    body = "".join("<tr>" + "".join(f"<td>{escape(str(v))}</td>" for v in row) + "</tr>" for row in frame.itertuples(index=False))
    return f'<div class="wide"><table><tr>{head}</tr>{body}</table></div>'


def number(value: float, digits: int = 1) -> str:
    return "—" if value is None or pd.isna(value) else f"{value:.{digits}f}".replace(".", ",")


def render(data: dict[str, pd.DataFrame], s: dict) -> str:
    minutes, gaps, starts = data["minutes"], data["gaps"], data["starts"]
    stamp = lambda column: column.dt.strftime("%d/%m %H:%M")
    gap_table = pd.DataFrame({"a": stamp(gaps["start"]), "b": stamp(gaps["end"]), "c": gaps["minutes"].map(number),
                              "d": gaps["cause"]}).iloc[::-1] if len(gaps) else gaps
    start_table = pd.DataFrame({
        "a": stamp(starts["start"]), "b": starts["room_start_c"].map(number), "c": starts["target_c"].map(lambda v: number(v, 0)),
        "g": starts["first_stop_min"].map(lambda v: number(v, 0)), "h": starts["first_stop_room_c"].map(number),
        "d": starts["minutes_to_target"].map(lambda v: number(v, 0)), "e": starts["ended_by"],
        "f": ["sí" if u else f"no: {QUALITY[q]}" if q != "ok" else "no: viene de un hueco" if g else "no"
              for u, g, q in zip(starts["usable"], starts["after_gap"], starts["quality"])],
    }).iloc[::-1] if len(starts) else starts
    counts = minutes["quality"].value_counts()
    quality_table = pd.DataFrame({"a": [QUALITY.get(k, k) for k in counts.index], "b": counts.values,
                                  "c": [number(v / 60) for v in counts.values]})
    tiles = [
        ("Días desde que quedó en su sitio", f"{number(s['days'])} de {GOAL_DAYS}"),
        ("Tiempo con datos limpios", f"{number(s['complete'], 0)} % (meta {GOAL_COMPLETE} %)"),
        ("Arranques útiles", f"{s['starts']} de {GOAL_STARTS}"),
        ("Llegaron a lo pedido", f"{s['reached']} de {s['starts']}"),
    ]
    ready = s["days"] >= GOAL_DAYS and s["complete"] >= GOAL_COMPLETE and s["starts"] >= GOAL_STARTS
    power_hours, net_hours = s["power_lost"]["minutes"].sum() / 60, s["net_lost"]["minutes"].sum() / 60
    extra = 100 * (s["wide_duty"] / s["duty"] - 1) if s["duty"] else 0
    return f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Brisa · Calidad de los datos</title><style>
body{{margin:0;background:#fff;color:{INK};font:16px/1.55 "Segoe UI",system-ui,sans-serif}}
main{{max-width:900px;margin:0 auto;padding:40px 20px 64px}}
h1{{font-size:30px;line-height:1.2;margin:0 0 8px}} h2{{font-size:20px;margin:44px 0 8px}}
p{{max-width:68ch}} .muted{{color:{MUTED}}} img{{width:100%;height:auto}}
dl{{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:20px;margin:28px 0;padding:20px 0;border-block:1px solid {GRID}}}
dt{{color:{MUTED};font-size:14px}} dd{{margin:2px 0 0;font-size:20px;font-weight:600}}
.wide{{overflow-x:auto}} table{{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}}
th,td{{text-align:left;padding:7px 14px 7px 0;border-bottom:1px solid {GRID}}} th{{color:{MUTED};font-weight:500}}
</style></head><body><main>
<h1>{"Los datos ya alcanzan para entrenar" if ready else "Los datos todavía no alcanzan para entrenar"}</h1>
<p class="muted">Lecturas reales hasta el {s['last']:%d/%m/%Y a las %H:%M}. Se cuentan desde el {s['since']:%d/%m a las %H:%M},
cuando el equipo y la sonda quedaron en su sitio. Las tres semanas se cumplen el {s['goal_date']:%d/%m/%Y}.</p>
<dl>{"".join(f"<div><dt>{escape(k)}</dt><dd>{escape(v)}</dd></div>" for k, v in tiles)}</dl>
<h2>Horas de datos por día</h2><p class="muted">El número es las horas limpias de cada día.</p>{plot_days(minutes)}
{html_table(quality_table, ["Lecturas", "Cantidad", "Horas"])}
<h2>Últimos tres días</h2><p class="muted">En gris, los ratos sin datos. La temperatura de afuera es de Open-Meteo, no de un sensor propio.</p>
{plot_series(minutes, gaps)}
<h2>¿Se nota cuándo trabaja el compresor?</h2>
<p>Estimado con la salida del aire, sin comprobar contra el compresor real. Con esta regla trabajó el {number(s['duty'], 0)} % del tiempo.
La regla que usa hoy Historial (salida 4 °C más fría que el cuarto) da {number(s['wide_duty'], 0)} %.
La salida sigue fría un rato después de parar, y esa regla lo cuenta como si aún trabajara: un {number(extra, 0)} % más.</p>
{plot_compressor(minutes)}
<h2>Arranques</h2><p class="muted">El compresor empieza a enfriar tras 30 minutos o más parado. Los que no llegan a lo pedido no se botan: también enseñan.
El primer descanso es cuando el aire para solo, porque su propio sensor cree que ya llegó.</p>
{html_table(start_table, ["Inicio", "Cuarto °C", "Pedido °C", "1.er descanso (min)", "Cuarto entonces °C", "Minutos en llegar", "Cómo terminó", "¿Sirve?"])}
<h2>Ratos sin datos</h2><p>Desde que quedó en su sitio: {number(power_hours)} horas sin corriente y {number(net_hours)} horas perdidas por falta de Internet.
Sin Internet el ESP32 guarda hasta 60 lecturas, una hora; lo que pase de ahí se pierde. Lo «deducido» sale de si el equipo se reinició o no.</p>
{html_table(gap_table, ["Última lectura", "Vuelve", "Minutos", "Causa"])}
</main></body></html>"""


def main() -> None:
    path = latest_raw(BASE / "data" / "raw")
    data = prepare(path)
    summary = summarize(data)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    out = BASE / "data" / "processed"
    out.mkdir(parents=True, exist_ok=True)
    for name, frame in data.items():
        frame.to_csv(out / f"{name}.csv", index=False)
    (out / "origen.json").write_text(json.dumps({"archivo": path.name, "sha256": digest, "definiciones": 1}, indent=2), encoding="utf-8")
    report = BASE / "reports" / "calidad-datos.html"
    report.write_text(render(data, summary), encoding="utf-8")
    print(f"{summary['clean']} lecturas limpias ({number(summary['hours'])} h), {number(summary['complete'], 0)} % del tiempo, "
          f"{summary['starts']} arranques útiles. Informe: {report}")


if __name__ == "__main__":
    main()
