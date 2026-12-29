import { useState, type ReactNode } from 'react'
import Icon from '../components/Icon'
import TempChart from '../components/TempChart'
import { Btn, Glass, LargeTitle, SectionLabel, Segmented } from '../components/ui'
import { DAILY, ENERGY_UNC, RANGE_SUMMARY, SAMPLES, SERIES, toCSV, WEEK_CMP, type Range } from '../lib/data'
import { DAYS_SHORT, num, usd } from '../lib/format'
import { useApp } from '../store'
import { apiPath, request } from '../lib/api'
import { cloud } from '../lib/cloud'
import { useHistory } from '../lib/useHistory'

export default function History() {
  return useApp().preview ? <PreviewHistory /> : <LiveHistory />
}

function LiveHistory() {
  const s = useApp()
  const { settings } = s
  const [period, setPeriod] = useState<Range>('day')
  const { data, error, retry } = useHistory(period)
  const summary = data?.summary
  const points = (data?.items ?? []).map(item => ({
    t: Date.parse(item.from), room: item.room_c ?? NaN, outlet: item.supply_c ?? NaN,
    target: item.target_c, powerUnknown: item.power === null, on: item.compressor_duty_pct === null ? NaN : item.compressor_duty_pct / 100,
  }))
  const chart = points.some(point => Number.isFinite(point.room) || Number.isFinite(point.outlet))
  const exportCsv = async () => {
    if (!cloud) {
      window.location.href = apiPath + '/telemetry.csv'
      return
    }
    try {
      const data = await request<string>('/telemetry.csv')
      const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'brisa-telemetria.csv'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      s.toast({ tone: 'warn', title: 'No se pudo exportar el historial' })
    }
  }
  const value = (n: number | null | undefined, suffix: string, digits = 2) => n == null ? '—' : `${num(n, digits)} ${suffix}`
  const withoutSensors = s.snapshot?.device.sensors?.length === 0
  return (
    <div className="space-y-6 px-5">
      <LargeTitle title="Historial" sub={settings.room} right={!withoutSensors && <Btn size="sm" icon="download" onClick={exportCsv}>CSV</Btn>} />
      {withoutSensors ? <Glass className="p-5">
        <h2 className="text-lg font-semibold">Aún no hay mediciones</h2>
        <p className="mt-2 text-sm leading-relaxed text-fg2">El historial empezará a llenarse cuando conectes los sensores de temperatura y humedad.</p>
      </Glass> : <>
      <Segmented<Range> label="Periodo" value={period} onChange={setPeriod} size="sm" options={[
        {value:'day',label:'Día'}, {value:'week',label:'Semana'}, {value:'month',label:'Mes'},
      ]} />
      {error ? <Glass className="p-5"><p>No pudimos cargar el historial.</p><Btn className="mt-3" size="sm" onClick={retry}>Reintentar</Btn></Glass>
        : !data ? <Glass className="p-5">Cargando historial…</Glass>
        : !chart ? <Glass className="p-5">Aún no hay lecturas en este periodo.</Glass> : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Uso estimado', text: value(summary?.estimated_usage_hours, 'h', 1), note: 'enfriando' },
                { label: 'Ciclo de trabajo', text: value(summary?.compressor_duty_pct, '%', 0), note: 'del tiempo medido' },
                { label: 'Energía', text: value(summary?.energy?.value, 'kWh', 1), digits: 1, range: summary?.energy },
                { label: 'Costo', text: value(summary?.cost?.value, 'USD'), digits: 2, range: summary?.cost },
              ].map(item => (
                <Glass className="p-4" key={item.label}>
                  <span className="label">{item.label}</span><div className="mt-2 text-xl text-est">{item.text}</div>
                  {item.range && <p className="mt-1 text-xs text-fg3">Entre {num(item.range.low, item.digits)} y {num(item.range.high, item.digits)} {item.range.unit}</p>}
                  {item.note && summary?.estimated_usage_hours != null && <p className="mt-1 text-xs text-fg3">{item.note}</p>}
                </Glass>
              ))}
            </div>
            {!!summary?.observed_seconds && <p className="px-1 text-[12.5px] leading-snug text-fg3">Estimado con {num(summary.observed_seconds / 3600, 0)} h de lecturas de los dos sensores. Si la sonda no está en la salida del aire, ese rato no cuenta como uso.</p>}
            <section>
              <SectionLabel>Temperaturas</SectionLabel>
              <Glass className="px-3 pb-3 pt-4">
                <TempChart key={period} pts={points} range={period} unit={settings.unit} />
                <div className="mt-2 flex flex-wrap gap-3 px-2 text-xs text-fg2">
                  <Legend sw={<span className="h-0.5 w-4 rounded bg-warm" />} t="Habitación" />
                  <Legend sw={<span className="w-4 border-t border-dashed border-fg" />} t="Objetivo" />
                  <Legend sw={<span className="h-0.5 w-4 rounded bg-cold" />} t="Salida" />
                  <Legend sw={<span className="hatch h-3 w-4 rounded bg-est/20" />} t="Compresor estimado" />
                </div>
              </Glass>
            </section>
            {period === 'week' && <section><SectionLabel>Comparado con la semana pasada</SectionLabel>
              <Glass className="p-4">{value(summary?.estimated_usage_hours, 'h')} esta semana · {value(summary?.previous_week_usage_hours, 'h')} la anterior</Glass>
            </section>}
          </>
        )}
      </>}
    </div>
  )
}

function PreviewHistory() {
  const s = useApp()
  const { settings, demo } = s
  const [range, setRange] = useState<Range>('day')
  const empty = demo.emptyHistory
  const pts = SERIES[range]
  const avail = empty ? { day: 0, week: pts.length - 38, month: pts.length - 10 }[range] : 0
  const sum = empty && range !== 'day' ? RANGE_SUMMARY.day : RANGE_SUMMARY[range]
  const days = empty ? DAILY.slice(-2) : range === 'month' ? DAILY : DAILY.slice(-7)
  const maxK = Math.max(...days.map((d) => d.kwh * ENERGY_UNC.hi))

  const exportCsv = () => {
    const blob = new Blob([toCSV(settings.price)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `brisa-${settings.room.toLowerCase().replace(/\s+/g, '-')}-30d.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    s.toast({ tone: 'ok', title: 'CSV exportado', body: `${(empty ? 456 : SAMPLES.length).toLocaleString('es-EC')} filas · lecturas cada 5 min` })
  }

  return (
    <div className="space-y-6 px-5">
      <LargeTitle title="Historial" sub={settings.room} right={<Btn size="sm" icon="download" onClick={exportCsv}>CSV</Btn>} />

      <Segmented<Range>
        label="Periodo"
        value={range}
        onChange={setRange}
        size="sm"
        options={[
          { value: 'day', label: 'Día' },
          { value: 'week', label: 'Semana' },
          { value: 'month', label: 'Mes' },
        ]}
      />

      {empty && (
        <Glass className="p-5">
          <div className="flex items-center justify-between">
            <span className="label">Día 2 de 7 · aprendiendo</span>
            <span className="font-mono text-[11px] text-fg3">desde 10 mar, 09:20</span>
          </div>
          <div className="mt-2 text-[18px] font-semibold tracking-tight">Tu historial está empezando</div>
          <div className="mt-3 flex gap-1">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 2 ? 'bg-est' : 'bg-fg/10'}`} />
            ))}
          </div>
          <ul className="mt-4 space-y-2.5 text-[13.5px]">
            {[
              [true, 'Temperatura, humedad y salida de aire'],
              [true, 'Estado del compresor (estimado)'],
              [false, 'Tiempo para llegar al objetivo · en 2 noches'],
              [false, 'Comparación semanal · 17 mar'],
              [false, 'Enfriamiento lento y sugerencias · 17 mar'],
            ].map(([ok, t]) => (
              <li key={t as string} className="flex items-center gap-2.5">
                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${ok ? 'bg-ok/16 text-ok' : 'bg-fg/[0.07] text-fg3'}`}>
                  <Icon name={ok ? 'check' : 'clock'} size={12} stroke={2.2} />
                </span>
                <span className={ok ? 'text-fg' : 'text-fg3'}>{t as string}</span>
              </li>
            ))}
          </ul>
        </Glass>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 gap-2.5">
        <Glass className="p-4">
          <span className="label">Uso</span>
          <div className="tnum mt-2 text-[26px] font-medium leading-none tracking-tight">{num(sum.powerH, 1)} h</div>
          <div className="mt-1 font-mono text-[11px] text-fg3">compresor ≈ {num(sum.onH, 1)} h</div>
        </Glass>
        <Glass className="p-4">
          <span className="label">Ciclo de trabajo</span>
          <div className="tnum mt-2 text-[26px] font-medium leading-none tracking-tight text-est">≈ {Math.round(sum.duty * 100)} %</div>
          <div className="mt-1 font-mono text-[11px] text-fg3">
            {Math.round(sum.duty * 92)}–{Math.round(Math.min(1, sum.duty * 1.07) * 100)} % del tiempo encendido
          </div>
        </Glass>
        <Glass className="p-4">
          <span className="label">Energía</span>
          <div className="tnum mt-2 text-[26px] font-medium leading-none tracking-tight text-est">≈ {num(sum.kwh, 1)}</div>
          <div className="mt-1 font-mono text-[11px] text-fg3">
            {num(sum.kwh * ENERGY_UNC.lo, 1)}–{num(sum.kwh * ENERGY_UNC.hi, 1)} kWh
          </div>
        </Glass>
        <Glass className="p-4">
          <span className="label">Costo</span>
          <div className="tnum mt-2 text-[26px] font-medium leading-none tracking-tight text-est">≈ {usd(sum.kwh * settings.price)}</div>
          <div className="mt-1 font-mono text-[11px] text-fg3">
            {usd(sum.kwh * ENERGY_UNC.lo * settings.price)}–{usd(sum.kwh * ENERGY_UNC.hi * settings.price)}
          </div>
        </Glass>
      </div>

      {/* Chart */}
      <section>
        <SectionLabel right={<span className="text-[12px] text-fg3">desliza para ver valores</span>}>Temperaturas</SectionLabel>
        <Glass className="px-3 pb-3 pt-4">
          {demo.netError ? (
            <div className="flex h-[230px] flex-col items-center justify-center px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-bad/12 text-bad">
                <Icon name="cloudOff" size={22} />
              </span>
              <div className="mt-3 text-[16px] font-semibold">No pudimos cargar el historial</div>
              <p className="mt-1 text-[13px] leading-snug text-fg2">Sin conexión con el servidor. Los datos siguen guardándose en el dispositivo y aparecerán al reconectar.</p>
              <Btn size="sm" variant="primary" icon="refresh" className="mt-4" onClick={() => s.toast({ tone: 'bad', title: 'Sigue sin conexión', body: 'Intentaremos de nuevo automáticamente.' })}>
                Reintentar
              </Btn>
            </div>
          ) : (
            <TempChart pts={pts} range={range} unit={settings.unit} availableFrom={Math.max(0, avail)} />
          )}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 px-2 text-[12px] text-fg2">
            <Legend sw={<span className="h-0.5 w-4 rounded bg-warm" />} t="Habitación" />
            <Legend sw={<span className="w-4 border-t-[1.5px] border-dashed border-fg/70" />} t="Objetivo" />
            <Legend sw={<span className="h-0.5 w-4 rounded bg-cold" />} t="Salida de aire" />
            <Legend sw={<span className="hatch h-3 w-4 rounded-[3px] bg-est/20 ring-1 ring-est/40" />} t="Compresor ≈ encendido" />
          </div>
        </Glass>
      </section>

      {/* Week comparison */}
      <section>
        <SectionLabel>Comparado con la semana pasada</SectionLabel>
        {empty ? (
          <div className="hatch rounded-[24px] border border-dashed border-line p-5 text-center text-[13.5px] text-fg3">
            Necesitamos dos semanas completas para comparar. Disponible desde el 24 mar.
          </div>
        ) : (
          <Glass className="p-5">
            <div className="flex items-end justify-between">
              <div>
                <div className="label">Energía · 7 días</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className={`tnum text-[34px] font-light leading-none tracking-tight ${WEEK_CMP.pct < 0 ? 'text-ok' : 'text-warm'}`}>
                    {WEEK_CMP.pct < 0 ? '−' : '+'}
                    {Math.abs(Math.round(WEEK_CMP.pct * 100))} %
                  </span>
                  <span className="font-mono text-[11px] text-fg3">±4 pp</span>
                </div>
              </div>
              <div className="text-right text-[13px] text-fg2">
                <div className="tnum">
                  <span className="text-est">≈ {num(WEEK_CMP.kwh, 1)}</span> vs {num(WEEK_CMP.prevKwh, 1)} kWh
                </div>
                <div className="tnum mt-0.5">
                  <span className="text-est">≈ {usd(WEEK_CMP.kwh * settings.price)}</span> vs {usd(WEEK_CMP.prevKwh * settings.price)}
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[13px]">
              <div>
                <div className="text-fg3">Horas de uso</div>
                <div className="tnum mt-1 text-[17px]">
                  {num(WEEK_CMP.hours, 0)} h <span className="text-[13px] text-fg3">vs {num(WEEK_CMP.prevHours, 0)} h</span>
                </div>
              </div>
              <div>
                <div className="text-fg3">Ciclo promedio</div>
                <div className="tnum mt-1 text-[17px]">
                  <span className="text-est">≈ {Math.round(WEEK_CMP.duty * 100)} %</span> <span className="text-[13px] text-fg3">vs {Math.round(WEEK_CMP.prevDuty * 100)} %</span>
                </div>
              </div>
            </div>
          </Glass>
        )}
      </section>

      {/* Daily energy */}
      <section>
        <SectionLabel right={<span className="text-[12px] text-fg3">barra = mediana · línea = rango 80 %</span>}>Energía por día</SectionLabel>
        <Glass className="p-4">
          <div className="flex h-36 items-end gap-[3px]">
            {days.map((d, i) => {
              const today = i === days.length - 1
              return (
                <div key={d.date} className="relative flex h-full flex-1 flex-col items-center justify-end">
                  <span className="absolute left-1/2 w-px -translate-x-1/2 bg-est/70" style={{ bottom: `${((d.kwh * ENERGY_UNC.lo) / maxK) * 100}%`, height: `${((d.kwh * (ENERGY_UNC.hi - ENERGY_UNC.lo)) / maxK) * 100}%` }} />
                  <span className={`w-full rounded-t-[5px] ${today ? 'bg-est' : 'bg-est/40'}`} style={{ height: `${(d.kwh / maxK) * 100}%`, maxWidth: 28 }} />
                </div>
              )
            })}
          </div>
          {days.length <= 7 && (
            <div className="mt-2 flex gap-[3px]">
              {days.map((d, i) => (
                <div key={d.date} className="flex-1 text-center">
                  <div className="font-mono text-[10.5px] text-fg3">{i === days.length - 1 ? 'hoy' : DAYS_SHORT[new Date(d.date).getDay()]}</div>
                  <div className="tnum text-[11px] text-fg2">{num(d.kwh, 1)}</div>
                </div>
              ))}
            </div>
          )}
          {days.length > 7 && <div className="mt-2 flex justify-between font-mono text-[10.5px] text-fg3"><span>hace 30 días</span><span>hoy</span></div>}
        </Glass>
      </section>

      {/* Duty cycle */}
      <section>
        <SectionLabel>Ciclo de trabajo del compresor</SectionLabel>
        <Glass className="p-4">
          <div className="space-y-2">
            {days.slice(-7).map((d, i, arr) => (
              <div key={d.date} className="flex items-center gap-3">
                <span className="w-8 font-mono text-[11px] text-fg3">{i === arr.length - 1 ? 'hoy' : ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(d.date).getDay()]}</span>
                <div className="relative h-6 flex-1 overflow-hidden rounded-[7px] bg-fg/[0.06]">
                  <div className="hatch absolute inset-y-0 left-0 rounded-[7px] bg-est/35" style={{ width: `${d.duty * 100}%` }} />
                </div>
                <span className="tnum w-11 text-right text-[13px] text-est">≈{Math.round(d.duty * 100)}%</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12.5px] leading-snug text-fg3">Porcentaje del tiempo con el aire encendido en que el compresor estuvo en marcha. Más alto = la habitación cuesta más enfriar.</p>
        </Glass>
      </section>

      <Btn variant="glass" icon="download" className="w-full" onClick={exportCsv}>
        Exportar CSV · 30 días · lecturas cada 5 min
      </Btn>
    </div>
  )
}

function Legend({ sw, t }: { sw: ReactNode; t: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {sw}
      {t}
    </span>
  )
}
