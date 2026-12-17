import { useState, type ReactNode } from 'react'
import Icon from '../components/Icon'
import { Btn, Estimate, Glass, LargeTitle, Pill, SectionLabel, Sheet, StaleTag } from '../components/ui'
import { ENERGY_UNC, SERIES, TODAY } from '../lib/data'
import { ago, dU, dur, hm, num, T, TT, usd } from '../lib/format'
import { useApp } from '../store'

export default function Status() {
  const s = useApp()
  const { live, settings, demo } = s
  const u = settings.unit
  const stale = live.stale
  const [method, setMethod] = useState(false)

  return (
    <div className="space-y-6 px-5">
      <LargeTitle
        title="Estado"
        sub={`Ahora en ${settings.room}`}
        right={
          stale ? (
            <Pill tone="warn" dot>
              Datos de hace 47 min
            </Pill>
          ) : (
            <Pill tone="ok" dot pulse>
              <span className="tnum">Actualizado {ago(live.fresh)}</span>
            </Pill>
          )
        }
      />

      {settings.notif.morning && <SleepQuestion />}

      {/* Live readings */}
      <Glass className={`p-5 ${stale ? 'opacity-80' : ''}`}>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="label">Habitación</span>
              <StaleTag show={stale} />
            </div>
            <div className="tnum mt-2 flex items-start text-[72px] font-[200] leading-[0.85] tracking-[-0.05em] text-warm">
              {num(live.room * (u === 'F' ? 9 / 5 : 1) + (u === 'F' ? 32 : 0), 1)}
              <span className="ml-1 mt-1 text-[28px] font-light tracking-normal">°</span>
            </div>
            <div className="mt-2.5 flex items-center gap-1 text-[13px] text-fg2">
              <Icon name="arrowDown" size={14} className="text-ice" stroke={2.2} />
              <span className="tnum">{num(dU(0.9, u), 1)}° en 30 min</span>
            </div>
          </div>
          <Spark />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4">
          <Metric icon="drop" label="Humedad" value={`${Math.round(live.hum)} %`} sub="confort 40–60" tone="text-fg" />
          <Metric icon="wind" label="Salida aire" value={T(live.outlet, u)} sub="sensor en rejilla" tone="text-cold" />
          <Metric icon="sun" label="Exterior" value={T(live.outdoor, u)} sub="Guayaquil · API" tone="text-fg" />
        </div>
      </Glass>

      {/* Compressor */}
      <Compressor onMethod={() => setMethod(true)} />

      {/* ETA */}
      <EtaCard onMethod={() => setMethod(true)} />

      {/* Today */}
      <section>
        <SectionLabel right={<span className="text-[12px] text-fg3">desde las 00:00</span>}>Hoy</SectionLabel>
        <div className="grid grid-cols-2 gap-2.5">
          <Glass className="p-4">
            <span className="label">Energía</span>
            <div className="mt-2">
              <Estimate big value={`${num(TODAY.kwh, 1)} kWh`} lo={num(TODAY.kwh * ENERGY_UNC.lo, 1)} hi={`${num(TODAY.kwh * ENERGY_UNC.hi, 1)} kWh`} />
            </div>
          </Glass>
          <Glass className="p-4">
            <span className="label">Costo</span>
            <div className="mt-2">
              <Estimate
                big
                value={usd(TODAY.kwh * settings.price)}
                lo={usd(TODAY.kwh * ENERGY_UNC.lo * settings.price)}
                hi={usd(TODAY.kwh * ENERGY_UNC.hi * settings.price)}
              />
            </div>
          </Glass>
          <Glass className="p-4">
            <span className="label">Ciclo compresor</span>
            <div className="mt-2">
              <Estimate big value={`${Math.round(TODAY.duty * 100)} %`} lo={`${Math.round(TODAY.duty * 92)}`} hi={`${Math.round(Math.min(1, TODAY.duty * 1.07) * 100)} %`} />
            </div>
          </Glass>
          <Glass className="p-4">
            <span className="label">Uso del aire</span>
            <div className="tnum mt-2 text-[26px] font-medium leading-none tracking-tight">{num(TODAY.powerH, 1)} h</div>
            <div className="mt-1 font-mono text-[11px] text-fg3">según comandos</div>
          </Glass>
        </div>
      </section>

      <Alerts />

      <button type="button" onClick={() => setMethod(true)} className="flex w-full items-center justify-center gap-2 py-2 text-[13.5px] text-fg2">
        <Icon name="info" size={16} /> Cómo calculamos las estimaciones
      </button>

      <Sheet open={method} onClose={() => setMethod(false)} title="Metodología">
        <div className="space-y-4 text-[14px] leading-relaxed text-fg2">
          <Method n="1" t="Estado del compresor">
            Clasificador sobre la diferencia salida − habitación y su pendiente (ventana de 3 min), con histéresis para evitar parpadeos. Confianza = probabilidad calibrada del modelo. Validado con 40 h etiquetadas a mano escuchando el compresor.
          </Method>
          <Method n="2" t="Tiempo para llegar al objetivo">
            Regresión cuantílica de la tasa de enfriamiento (°C/min) según diferencia con el objetivo, temperatura exterior, modo y velocidad. Mostramos la mediana y el intervalo p10–p90.
          </Method>
          <Method n="3" t="Energía y costo">
            Minutos de compresor estimado × potencia nominal (1,15 kW, placa del equipo) + ventilador (0,06 kW). El rango refleja ±15 % por incertidumbre de potencia real y voltaje. Costo = energía × tu tarifa ({usd(settings.price, 3)}/kWh).
          </Method>
          <Method n="4" t="Sugerencias">
            Comparan noches similares (temperatura exterior ±1,5 °C) con diferente objetivo y tus respuestas de «¿Cómo dormiste?». Nunca se aplican solas.
          </Method>
        </div>
      </Sheet>

      {demo.offline && <div className="h-1" />}
    </div>
  )
}

function Method({ n, t, children }: { n: string; t: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-est/14 font-mono text-[12px] text-est">{n}</span>
      <div>
        <div className="font-semibold text-fg">{t}</div>
        <p className="mt-1">{children}</p>
      </div>
    </div>
  )
}

function Metric({ icon, label, value, sub, tone }: { icon: string; label: string; value: string; sub: string; tone: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-fg3">
        <Icon name={icon} size={14} />
        <span className="text-[12px]">{label}</span>
      </div>
      <div className={`tnum mt-1.5 text-[22px] font-light leading-none tracking-tight ${tone}`}>{value}</div>
      <div className="mt-1 truncate text-[11px] text-fg3">{sub}</div>
    </div>
  )
}

/** Last 2 h of room temperature as a sparkline. */
function Spark() {
  const pts = SERIES.day.slice(-24)
  const min = Math.min(...pts.map((p) => p.room)) - 0.2
  const max = Math.max(...pts.map((p) => p.room)) + 0.2
  const w = 120
  const h = 56
  const d = pts.map((p, i) => `${i ? 'L' : 'M'} ${(i / (pts.length - 1)) * w} ${h - ((p.room - min) / (max - min)) * h}`).join(' ')
  return (
    <div className="text-right">
      <svg width={w} height={h} className="overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="spk" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--warm)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--warm)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L ${w} ${h} L 0 ${h} Z`} fill="url(#spk)" />
        <path d={d} fill="none" stroke="var(--warm)" strokeWidth={1.8} strokeLinecap="round" />
        <circle cx={w} cy={h - ((pts[pts.length - 1].room - min) / (max - min)) * h} r={3.5} fill="var(--warm)" />
      </svg>
      <div className="mt-1 font-mono text-[10.5px] text-fg3">últimas 2 h</div>
    </div>
  )
}

function Compressor({ onMethod }: { onMethod: () => void }) {
  const { live, settings, clock } = useApp()
  const pts = SERIES.day.slice(-36)
  const delta = live.room - live.outlet
  return (
    <Glass className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`relative flex h-11 w-11 items-center justify-center rounded-full ${live.compOn ? 'bg-est/16 text-est' : 'bg-fg/[0.07] text-fg2'}`}>
            <Icon name="compressor" size={22} className={live.compOn && !live.stale ? 'anim-spin [animation-duration:3s]' : ''} />
          </span>
          <div>
            <div className="label">Compresor · estimado</div>
            <div className="mt-1 text-[19px] font-semibold tracking-tight">
              <span className="text-est">≈</span> {live.compOn ? 'Encendido' : 'Apagado'}
              <span className="font-normal text-fg2"> · hace {dur(live.compMin)}</span>
            </div>
          </div>
        </div>
        <Pill tone="est">94 %</Pill>
      </div>
      <p className="mt-3 text-[13.5px] leading-snug text-fg2">
        La salida está <span className="tnum text-cold">{num(dU(delta, settings.unit), 1)}°</span> por debajo de la habitación y estable: patrón típico de compresor en marcha. El aire no lo informa; lo inferimos.
      </p>
      <div className="mt-4">
        <div className="flex h-7 gap-[2px] overflow-hidden rounded-[8px]">
          {pts.map((p, i) => (
            <span
              key={i}
              className="flex-1"
              style={{
                background: p.on
                  ? 'repeating-linear-gradient(135deg, color-mix(in oklab, var(--est) 85%, transparent) 0 3px, color-mix(in oklab, var(--est) 55%, transparent) 3px 6px)'
                  : 'color-mix(in oklab, var(--fg) 8%, transparent)',
              }}
            />
          ))}
        </div>
        <div className="tnum mt-1.5 flex justify-between font-mono text-[10.5px] text-fg3">
          <span>{hm(clock - 3 * 3600 * 1000)}</span>
          <span>{hm(clock - 1.5 * 3600 * 1000)}</span>
          <span>ahora</span>
        </div>
      </div>
      <button type="button" onClick={onMethod} className="mt-2 -mb-2 flex h-11 items-center gap-1.5 text-[13px] text-fg3">
        <Icon name="info" size={14} /> Cómo lo estimamos
      </button>
    </Glass>
  )
}

function EtaCard({ onMethod }: { onMethod: () => void }) {
  const { eta, ac, settings, clock, demo } = useApp()
  const u = settings.unit
  if (demo.emptyHistory) {
    return (
      <Glass className="p-5">
        <div className="label">Tiempo para llegar al objetivo</div>
        <div className="mt-2 text-[17px] font-semibold">Aprendiendo tu habitación</div>
        <p className="mt-1 text-[13.5px] leading-snug text-fg2">Necesitamos al menos 3 noches para estimar con un rango honesto. Llevamos 1.</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fg/10">
          <div className="h-full w-1/3 rounded-full bg-est" />
        </div>
      </Glass>
    )
  }
  if (!eta || eta.reached) {
    return (
      <Glass className="p-5">
        <div className="label">Tiempo para llegar al objetivo</div>
        <div className="mt-2 text-[17px] font-semibold">{!ac.power ? 'Aire apagado' : ac.mode === 'fan' ? 'Modo ventilador: no enfría' : 'Objetivo alcanzado'}</div>
      </Glass>
    )
  }
  // Right-skewed density (log-normal-ish) between 0 and hi*1.35
  const W = 300
  const H = 70
  const maxX = eta.hi * 1.35
  const mu = Math.log(eta.p50)
  const sigma = (Math.log(eta.hi) - Math.log(eta.lo)) / (2 * 1.2816)
  const pdf = (x: number) => (x <= 0 ? 0 : Math.exp(-((Math.log(x) - mu) ** 2) / (2 * sigma * sigma)) / x)
  const xs = Array.from({ length: 80 }, (_, i) => (i / 79) * maxX)
  const peak = Math.max(...xs.map(pdf))
  const X = (m: number) => (m / maxX) * W
  const Y = (m: number) => H - (pdf(m) / peak) * (H - 6)
  const curve = xs.map((x, i) => `${i ? 'L' : 'M'} ${X(x)} ${Y(x)}`).join(' ')
  const band = xs.filter((x) => x >= eta.lo && x <= eta.hi)
  const bandPath = `M ${X(eta.lo)} ${H} ` + band.map((x) => `L ${X(x)} ${Y(x)}`).join(' ') + ` L ${X(eta.hi)} ${H} Z`

  return (
    <Glass className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <div className="label">Llegar a {TT(ac.target, u)} · estimado</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tnum text-[34px] font-light leading-none tracking-tight text-est">≈ {Math.round(eta.p50)} min</span>
          </div>
          <div className="tnum mt-1.5 text-[13px] text-fg2">
            hacia las {hm(clock + eta.p50 * 60000)} · entre {hm(clock + eta.lo * 60000)} y {hm(clock + eta.hi * 60000)}
          </div>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-4 w-full" aria-label={`Distribución estimada: 80 % entre ${Math.round(eta.lo)} y ${Math.round(eta.hi)} minutos`}>
        <defs>
          <linearGradient id="etaG" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--est)" stopOpacity=".55" />
            <stop offset="1" stopColor="var(--est)" stopOpacity=".05" />
          </linearGradient>
        </defs>
        <path d={`${curve} L ${W} ${H} L 0 ${H} Z`} fill="var(--est)" opacity={0.08} />
        <path d={bandPath} fill="url(#etaG)" />
        <path d={curve} fill="none" stroke="var(--est)" strokeWidth={1.5} />
        <line x1={X(eta.p50)} x2={X(eta.p50)} y1={Y(eta.p50) - 2} y2={H} stroke="var(--fg)" strokeWidth={1.5} strokeDasharray="2 3" />
        <line x1={0} x2={W} y1={H} y2={H} stroke="var(--line)" />
        <text x={0} y={H + 14} fill="var(--fg3)" style={{ font: '500 10.5px var(--font-mono)' }}>
          ahora
        </text>
        <text x={X(eta.lo)} y={H + 14} textAnchor="middle" fill="var(--fg3)" style={{ font: '500 10.5px var(--font-mono)' }}>
          p10 · {Math.round(eta.lo)}
        </text>
        <text x={X(eta.hi)} y={H + 14} textAnchor="middle" fill="var(--fg3)" style={{ font: '500 10.5px var(--font-mono)' }}>
          p90 · {Math.round(eta.hi)}
        </text>
      </svg>
      <p className="mt-2 text-[12.5px] leading-snug text-fg3">
        Según 26 noches con exterior parecido ({T(25.8, u)}). Cambia en vivo si ajustas el objetivo, Turbo o Eco.
      </p>
      <button type="button" onClick={onMethod} className="-mb-2 mt-1 flex h-11 items-center gap-1.5 text-[13px] text-fg3">
        <Icon name="info" size={14} /> Cómo lo estimamos
      </button>
    </Glass>
  )
}

function SleepQuestion() {
  const { sleepAnswer, setSleepAnswer } = useApp()
  if (sleepAnswer)
    return (
      <Glass className="anim-rise flex items-center gap-3 p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ok/14 text-ok">
          <Icon name="check" size={18} stroke={2.2} />
        </span>
        <div className="flex-1 text-[14px] text-fg2">
          Anotado: <span className="text-fg">{{ cold: 'Frío', good: 'Bien', hot: 'Calor' }[sleepAnswer]}</span>. Lo usamos para afinar tus sugerencias.
        </div>
        <button type="button" onClick={() => setSleepAnswer(null)} className="h-11 px-2 text-[13px] text-fg3">
          Deshacer
        </button>
      </Glass>
    )
  return (
    <Glass className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="label">Pregunta de esta mañana</div>
          <div className="mt-1 text-[17px] font-semibold tracking-tight">¿Cómo dormiste anoche?</div>
        </div>
        <span className="font-mono text-[11px] text-fg3">24° → 25°</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(
          [
            ['cold', 'Frío', 'snow', 'text-cold'],
            ['good', 'Bien', 'check', 'text-ok'],
            ['hot', 'Calor', 'sun', 'text-warm'],
          ] as const
        ).map(([k, l, i, c]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSleepAnswer(k)}
            className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-fg/[0.06] text-[15px] font-medium ring-1 ring-inset ring-line transition active:scale-95"
          >
            <Icon name={i} size={18} className={c} />
            {l}
          </button>
        ))}
      </div>
    </Glass>
  )
}

function Alerts() {
  const s = useApp()
  const { demo, dismissed, dismiss, settings } = s
  const [why, setWhy] = useState(false)
  const items: { id: string; tone: 'warn' | 'bad' | 'info' | 'est' | 'neutral'; icon: string; title: string; body: ReactNode; time: string; actions?: ReactNode }[] = []

  if (demo.offline)
    items.push({
      id: 'offline',
      tone: 'bad',
      icon: 'wifiOff',
      title: 'Dispositivo sin conexión',
      body: 'Sin datos desde las 22:25. Puede que se haya ido la luz o el Wi‑Fi. Los horarios siguen corriendo en el dispositivo si tiene corriente.',
      time: '22:30',
      actions: (
        <Btn size="sm" onClick={() => s.setTab('device')}>
          Ver equipo
        </Btn>
      ),
    })
  if (!demo.emptyHistory && settings.notif.slow)
    items.push({
      id: 'slow',
      tone: 'warn',
      icon: 'alert',
      title: 'Enfría más lento de lo normal',
      body: (
        <>
          Hoy baja 1 °C cada <span className="tnum text-est">≈ 21 min (18–25)</span>; tu mediana de 30 días es 15 min. Posible filtro sucio o una ventana abierta.
        </>
      ),
      time: '23:05',
      actions: (
        <>
          <Btn size="sm" onClick={() => s.setTab('history')}>
            Ver gráfico
          </Btn>
          <Btn size="sm" variant="ghost" onClick={() => dismiss('slow')}>
            Descartar
          </Btn>
        </>
      ),
    })
  if (!demo.emptyHistory && settings.notif.tips)
    items.push({
      id: 'tip',
      tone: 'est',
      icon: 'sparkle',
      title: 'Prueba 25 °C en lugar de 24 °C',
      body: (
        <>
          Ahorrarías <span className="tnum text-est">≈ 8 % (5–11 %)</span> de energía, unos <span className="tnum text-est">≈ {usd(1.1 * settings.price * 30 * 0.08 * 10, 2)}</span> al mes, con confort parecido: en 6 noches a 25 °C respondiste «Bien» 5 veces.
        </>
      ),
      time: 'sugerencia',
      actions: (
        <>
          <Btn
            size="sm"
            variant="primary"
            onClick={() => {
              s.update({ target: 25 }, { now: true })
              dismiss('tip')
              s.setTab('control')
            }}
          >
            Usar 25° esta noche
          </Btn>
          <Btn size="sm" variant="ghost" onClick={() => setWhy(true)}>
            Por qué
          </Btn>
        </>
      ),
    })
  if (settings.notif.filter)
    items.push({
      id: 'filter',
      tone: 'info',
      icon: 'filter',
      title: 'Toca limpiar el filtro',
      body: '312 h de uso desde la última limpieza (recomendado cada 250 h). Un filtro sucio enfría más lento y gasta más.',
      time: 'ayer',
      actions: (
        <Btn size="sm" onClick={() => { dismiss('filter'); s.toast({ tone: 'ok', title: 'Contador del filtro reiniciado' }) }}>
          Ya lo limpié
        </Btn>
      ),
    })
  if (settings.notif.longOn)
    items.push({
      id: 'long',
      tone: 'neutral',
      icon: 'clock',
      title: 'Encendido mucho tiempo',
      body: 'El lunes estuvo 9 h seguidas y se apagó por tu límite de seguridad.',
      time: 'lun',
    })

  const shown = items.filter((i) => !dismissed.includes(i.id))
  const tone = { warn: 'bg-warn/14 text-warn', bad: 'bg-bad/14 text-bad', info: 'bg-ice/14 text-ice', est: 'bg-est/14 text-est', neutral: 'bg-fg/[0.07] text-fg2' }

  return (
    <section>
      <SectionLabel right={<span className="text-[12px] text-fg3">{shown.length} activas</span>}>Alertas y sugerencias</SectionLabel>
      <div className="space-y-2.5">
        {demo.emptyHistory && (
          <Glass className="p-4">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-est/14 text-est">
                <Icon name="sparkle" size={18} />
              </span>
              <div className="text-[13.5px] leading-snug text-fg2">
                <div className="text-[15px] font-semibold text-fg">Aún sin sugerencias</div>
                Las alertas de enfriamiento lento y las sugerencias de ahorro necesitan una semana de referencia. Disponibles desde el 17 mar.
              </div>
            </div>
          </Glass>
        )}
        {shown.map((a) => (
          <Glass key={a.id} className="anim-rise p-4">
            <div className="flex gap-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone[a.tone]}`}>
                <Icon name={a.icon} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[15px] font-semibold leading-snug">{a.title}</div>
                  <span className="mt-0.5 shrink-0 font-mono text-[10.5px] text-fg3">{a.time}</span>
                </div>
                <p className="mt-1 text-[13.5px] leading-snug text-fg2">{a.body}</p>
                {a.actions && <div className="mt-3 flex flex-wrap gap-2">{a.actions}</div>}
              </div>
            </div>
          </Glass>
        ))}
        {shown.length === 0 && !demo.emptyHistory && (
          <div className="rounded-[24px] border border-dashed border-line p-5 text-center text-[14px] text-fg3">Todo en orden. Te avisaremos si algo cambia.</div>
        )}
      </div>
      <Sheet open={why} onClose={() => setWhy(false)} title="Por qué 25 °C">
        <div className="space-y-3 text-[14px] leading-relaxed text-fg2">
          <p>Comparamos 14 noches con temperatura exterior parecida (24–27 °C):</p>
          <div className="grid grid-cols-2 gap-2.5">
            <Glass className="p-3.5">
              <div className="label">Objetivo 24°</div>
              <div className="mt-1.5 text-[13px]">8 noches · ciclo 63 %</div>
              <div className="mt-1 text-[13px]">«Bien» 6 de 8</div>
            </Glass>
            <Glass className="p-3.5">
              <div className="label">Objetivo 25°</div>
              <div className="mt-1.5 text-[13px]">6 noches · ciclo 57 %</div>
              <div className="mt-1 text-[13px]">«Bien» 5 de 6</div>
            </Glass>
          </div>
          <p>
            Ahorro estimado <span className="text-est">≈ 8 %</span>, intervalo 5–11 % (bootstrap, 1 000 remuestreos). Con pocas noches la incertidumbre es alta; la sugerencia se recalcula cada semana.
          </p>
        </div>
      </Sheet>
    </section>
  )
}
