import { useId, useState, type ReactNode } from 'react'
import { AlertList } from '../components/Alerts'
import Icon from '../components/Icon'
import { Btn, Estimate, Glass, LargeTitle, Pill, SectionLabel, StaleTag } from '../components/ui'
import { ENERGY_UNC, SERIES, TODAY } from '../lib/data'
import { ago, dU, dur, hm, num, T, TT, usd } from '../lib/format'
import { useApp } from '../store'
import { cloud, cloudMode } from '../lib/cloud'
import { useHistory } from '../lib/useHistory'
import { useOutdoor } from '../lib/weather'

export default function Status() {
  return useApp().preview ? <PreviewStatus /> : <LiveStatus />
}

function LiveStatus() {
  const s = useApp()
  // Con la sonda basta para mostrar la pantalla: el sensor de la habitación puede faltar.
  if (!s.hasReading && !Number.isFinite(s.live.outlet)) {
    const withoutSensors = s.snapshot?.device.sensors?.length === 0
    return (
      <div className="space-y-6 px-5">
        <LargeTitle title="Estado" sub={s.settings.room} />
        <Glass className="p-5">
          <h2 className="text-lg font-semibold">{withoutSensors ? 'Sensores pendientes' : 'Sin lecturas de la habitación'}</h2>
          <p className="mt-2 text-sm leading-relaxed text-fg2">{withoutSensors
            ? 'Aquí verás la temperatura y la humedad cuando conectes los sensores al ESP32. Ya puedes usar Control para manejar el aire.'
            : 'Brisa mostrará la temperatura y la humedad en cuanto reciba las primeras lecturas.'}</p>
          <Btn className="mt-4" size="sm" onClick={() => s.demo.offline ? s.setView('onboarding') : s.setTab('control')}>
            {s.demo.offline ? 'Revisar conexión' : 'Ir a Control'}
          </Btn>
        </Glass>
      </div>
    )
  }
  return <MeasuredStatus />
}

function MeasuredStatus() {
  const { live, settings, snapshot, demo } = useApp()
  const { data, error } = useHistory('day')
  const weather = useOutdoor()
  // El simulador trae su propia temperatura exterior; con el equipo real se usa la del clima.
  const simulated = snapshot?.device.adapter === 'simulated'
  const outdoor = simulated ? live.outdoor : weather
  const summary = data?.summary
  const compressor = snapshot?.measured?.estimated_compressor
  const label = live.stale || compressor === 'unknown' ? 'Sin estimación vigente' : compressor === 'active' ? 'En marcha' : 'En reposo'
  const u = settings.unit
  return (
    <div className="space-y-6 px-5">
      <LargeTitle title="Estado" sub={`Ahora en ${settings.room}`} right={
        <Pill tone={live.stale ? 'warn' : 'ok'} dot>{live.stale ? 'Datos antiguos' : `Actualizado ${ago(live.fresh)}`}</Pill>
      } />
      {/* La nube todavía no guarda la respuesta. */}
      {settings.notif.morning && !cloud && <SleepQuestion />}
      <Glass className="p-5">
        <span className="label">Habitación</span>
        <div className="tnum mt-2 text-[64px] font-light leading-none tracking-tight text-warm">{T(live.room, u)}</div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4">
          <Metric icon="drop" label="Humedad" value={Number.isFinite(live.hum) ? `${Math.round(live.hum)} %` : '—'} sub="Humedad relativa" tone="text-fg" />
          <Metric icon="wind" label="Salida aire" value={T(live.outlet, u)} sub="Temperatura" tone="text-cold" />
          <Metric icon="sun" label="Exterior" value={T(outdoor, u)} sub={simulated ? 'Simulado' : 'Clima: Open-Meteo'} tone="text-fg" />
        </div>
      </Glass>
      <Glass className="p-5">
        <span className="label">Compresor · estimado</span>
        <div className="mt-2 text-lg font-semibold">{label}</div>
        <MethodDisclosure title="Cómo estimamos el compresor">
          {cloudMode
            ? 'Seguimos la temperatura del aire que sale. Si baja o se mantiene muy fría, estimamos que está en marcha. Si sube, que está en reposo, aunque el aire siga saliendo fresco.'
            : 'Comparamos la temperatura de la habitación con la del aire que sale. A partir de 4 °C de diferencia estimamos que está en marcha.'}
        </MethodDisclosure>
      </Glass>
      <EtaCard />
      <section>
        <SectionLabel>{cloudMode ? 'Últimas 24 horas' : 'Hoy'}</SectionLabel>
        {summary && summary.observed_seconds > 0 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {([['Energía', summary.energy], ['Costo', summary.cost]] as const).map(([title, estimate]) => (
              <Glass key={title} className="p-4">
                <span className="label">{title}</span>
                <div className="mt-2">{estimate
                  ? <Estimate big value={`${num(estimate.value, estimate.unit === 'kWh' ? 1 : 2)} ${estimate.unit}`} lo={num(estimate.low, estimate.unit === 'kWh' ? 1 : 2)} hi={num(estimate.high, estimate.unit === 'kWh' ? 1 : 2)} />
                  : '—'}</div>
              </Glass>
            ))}
          </div>
        ) : <Glass className="p-4 text-sm text-fg2">{error ? 'No se pudo consultar el historial.' : 'Aún faltan lecturas para estimar el consumo.'}</Glass>}
        <MethodDisclosure title="Cómo calculamos las estimaciones">
          Multiplicamos el tiempo estimado del compresor por 1,082 kW y mostramos un margen del 15 %. El costo usa la tarifa de Ajustes.
        </MethodDisclosure>
      </section>
      <section>
        <SectionLabel>Alertas</SectionLabel>
        {cloudMode && !demo.offline ? <AlertList /> : <Glass className="p-4 text-sm text-fg2">{demo.offline ? 'Dispositivo sin conexión.' : 'No hay alertas activas.'}</Glass>}
      </section>
      <section>
        <SectionLabel>Sugerencias</SectionLabel>
        <p className="px-1 text-sm text-fg3">Aún no hay sugerencias basadas en tu historial.</p>
      </section>
    </div>
  )
}

function PreviewStatus() {
  const s = useApp()
  const { live, settings } = s
  const u = settings.unit
  const stale = live.stale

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
      <Compressor />

      {/* ETA */}
      <EtaCard />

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
        <MethodDisclosure title="Cómo calculamos las estimaciones">
          Las cifras de hoy vienen de un historial de ejemplo. El ciclo indica cuánto tiempo estuvo activo el
          compresor en ese historial. Para calcular el costo de ejemplo, Brisa multiplica la energía por tu
          tarifa de {usd(settings.price, 3)}/kWh. Puedes cambiarla en Ajustes.
        </MethodDisclosure>
      </section>

      <Alerts />
    </div>
  )
}

function MethodDisclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="mt-3 rounded-2xl bg-fg/[0.045]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-medium text-fg2"
      >
        <Icon name="info" size={16} />
        <span className="flex-1">{title}</span>
        <Icon name="chevD" size={16} className={`transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div
        id={id}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
      >
        <div className="min-h-0 overflow-hidden">
          <p className="px-3 pb-3 text-sm leading-relaxed text-fg2">{children}</p>
        </div>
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

function Compressor() {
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
      <MethodDisclosure title="Cómo estimamos el compresor">
        Brisa compara la temperatura de la habitación con la del aire que sale. Una salida bastante más fría
        puede indicar que el compresor está en marcha. Las lecturas de esta pantalla son simuladas.
      </MethodDisclosure>
    </Glass>
  )
}

function EtaCard() {
  const { eta, ac, settings, clock, demo, preview } = useApp()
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
        <div className="mt-2 text-[17px] font-semibold">{!ac.power ? 'Aire apagado' : ac.mode === 'fan' ? 'Modo ventilador: no enfría' : eta?.reached ? 'Objetivo alcanzado' : 'Estimación no disponible'}</div>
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
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="mt-4 w-full" aria-label={`Rango orientativo: de ${Math.round(eta.lo)} a ${Math.round(eta.hi)} minutos`}>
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
          {Math.round(eta.lo)} min
        </text>
        <text x={X(eta.hi)} y={H + 14} textAnchor="middle" fill="var(--fg3)" style={{ font: '500 10.5px var(--font-mono)' }}>
          {Math.round(eta.hi)} min
        </text>
      </svg>
      <MethodDisclosure title="Cómo estimamos el tiempo">
        {preview ? 'La demo divide los grados que faltan entre un ritmo de enfriamiento de ejemplo. Eco y Turbo cambian ese ritmo.'
          : 'Brisa divide los grados que faltan entre un ritmo fijo de 0,06 °C por minuto. El rango es orientativo.'}
      </MethodDisclosure>
    </Glass>
  )
}

function SleepQuestion() {
  const { sleepAnswer, setSleepAnswer, preview } = useApp()
  if (sleepAnswer)
    return (
      <Glass className="anim-rise flex items-center gap-3 p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ok/14 text-ok">
          <Icon name="check" size={18} stroke={2.2} />
        </span>
        <div className="flex-1 text-[14px] text-fg2">
          Anotado: <span className="text-fg">{{ cold: 'Frío', good: 'Bien', hot: 'Calor' }[sleepAnswer]}</span>. Lo usamos para afinar tus sugerencias.
        </div>
        {preview && <button type="button" onClick={() => setSleepAnswer(null)} className="h-11 px-2 text-[13px] text-fg3">
          Deshacer
        </button>}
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
          En este ejemplo, subir un grado ahorra <span className="tnum text-est">≈ 8 %</span> de energía
          y mantiene un confort parecido.
        </>
      ),
      time: '',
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
          <button
            type="button"
            aria-expanded={why}
            aria-controls="saving-explanation"
            onClick={() => setWhy((open) => !open)}
            className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-est"
          >
            Por qué
            <Icon name="chevD" size={15} className={why ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>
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
  const groups = [
    { title: 'Alertas', cards: shown.filter((item) => item.id !== 'tip') },
    { title: 'Sugerencias', cards: shown.filter((item) => item.id === 'tip') },
  ]
  const tone = { warn: 'bg-warn/14 text-warn', bad: 'bg-bad/14 text-bad', info: 'bg-ice/14 text-ice', est: 'bg-est/14 text-est', neutral: 'bg-fg/[0.07] text-fg2' }

  return (
    <div className="space-y-8">
      {groups.map(({ title, cards }) => (
        <section key={title}>
          <SectionLabel>{title}</SectionLabel>
          <div className="space-y-3.5">
            {cards.map((a) => (
              <Glass key={a.id} className="p-4">
                <div className="flex items-center gap-3">
                  <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone[a.tone]}`}>
                    <Icon name={a.icon} size={18} />
                  </span>
                  <h4 className="flex-1 text-[15px] font-semibold leading-snug">{a.title}</h4>
                  {a.time && <span className="shrink-0 text-xs text-fg3">{a.time}</span>}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-fg2">{a.body}</p>
                {a.actions && <div className="mt-2 flex flex-wrap items-center gap-2">{a.actions}</div>}
                {a.id === 'tip' && (
                  <div id="saving-explanation" hidden={!why} className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-fg2">
                    <p>En la simulación se comparan 14 noches con temperatura exterior parecida.</p>
                    <dl className="my-3 grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl bg-fg/[0.05] p-3">
                        <dt className="font-semibold text-fg">24 °C</dt>
                        <dd>Ciclo del 63 %</dd>
                        <dd>«Bien» 6 de 8 noches</dd>
                      </div>
                      <div className="rounded-2xl bg-fg/[0.05] p-3">
                        <dt className="font-semibold text-fg">25 °C</dt>
                        <dd>Ciclo del 57 %</dd>
                        <dd>«Bien» 5 de 6 noches</dd>
                      </div>
                    </dl>
                    <p>Rango de ahorro de ejemplo: <span className="text-est">5–11 %</span>.</p>
                  </div>
                )}
              </Glass>
            ))}
            {cards.length === 0 && (
              <div className="px-1 text-sm leading-relaxed text-fg3">
                {title === 'Alertas'
                  ? 'No hay alertas activas.'
                  : demo.emptyHistory
                    ? 'Las sugerencias aparecerán cuando haya una semana de referencia.'
                    : 'No hay sugerencias pendientes.'}
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
