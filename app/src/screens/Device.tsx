import { useState, type ReactNode } from 'react'
import Icon from '../components/Icon'
import { Btn, Glass, LargeTitle, Pill, Row, SectionLabel, Spinner } from '../components/ui'
import { ago, dur } from '../lib/format'
import { cloudMode } from '../lib/cloud'
import { useApp } from '../store'

type Test = 'idle' | 'sending' | 'ask' | 'yes' | 'no'

export default function Device() {
  return useApp().preview ? <PreviewDevice /> : <ConnectedDevice />
}

function ConnectedDevice() {
  const s = useApp()
  const device = s.snapshot?.device
  const [testing, setTesting] = useState(false)
  const [command, setCommand] = useState<string | null>(null)
  const simulated = device?.adapter === 'simulated'
  async function runTest() {
    setTesting(true)
    try { setCommand(await s.testIr()) }
    catch (reason) { s.toast({ tone: 'warn', title: 'No se pudo emitir la prueba', body: String(reason) }) }
    finally { setTesting(false) }
  }
  async function answer(heard: boolean) {
    if (!command || testing) return
    setTesting(true)
    try {
      await s.saveIrFeedback(command, heard)
      setCommand(null)
      s.toast({ tone: 'ok', title: 'Respuesta guardada' })
    } catch (reason) { s.toast({ tone: 'warn', title: 'No se pudo guardar', body: String(reason) }) }
    finally { setTesting(false) }
  }
  return (
    <div className="space-y-6 px-5">
      <LargeTitle title="Equipo" sub={simulated ? 'Dispositivo simulado' : 'Nodo infrarrojo'} />
      <Glass className="p-5">
        <div className="flex items-center gap-4">
          <span className="glass flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[24px]">
            <Icon name="puck" size={30} className="text-ice" />
          </span>
          <div>
            <div className="mb-2 text-lg font-semibold">{device?.name ?? device?.device_id ?? 'Brisa'}</div>
            <Pill dot tone={s.demo.offline ? 'warn' : 'ok'}>{s.connection === 'loading' ? 'Conectando…' : s.demo.offline ? 'Sin conexión' : 'En línea'}</Pill>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4">
          <Stat label="Wi‑Fi" value={device?.rssi_dbm != null ? `${device.rssi_dbm} dBm` : '—'} sub={simulated ? 'Simulado' : 'Señal'} />
          <Stat label="En línea" value={device?.uptime_s != null ? dur(device.uptime_s / 60) : '—'} sub="Desde el arranque" />
          <Stat label="Firmware" value={simulated ? 'Simulación' : device?.firmware_version ?? '—'} sub={device?.last_seen_at ? ago((s.clock - Date.parse(device.last_seen_at)) / 1000) : 'Sin contacto'} />
        </div>
      </Glass>
      <Btn className="w-full" icon="wifi" onClick={() => s.setView('onboarding')}>Revisar conexión</Btn>
      {!cloudMode && <section>
        <SectionLabel>Prueba de infrarrojo</SectionLabel>
        <Glass className="p-5">
          <p className="text-sm leading-relaxed text-fg2">{simulated
            ? 'Puedes registrar una respuesta de prueba. El simulador no emite infrarrojo ni sonido.'
            : 'Repite el último estado enviado y registra si el aire pitó.'}</p>
          {command ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span>¿Sonó el aire?</span>
              <Btn disabled={testing} onClick={() => void answer(true)}>Sí</Btn>
              <Btn disabled={testing} onClick={() => void answer(false)}>No</Btn>
            </div>
          ) : <Btn className="mt-4 w-full" icon="ir" disabled={testing || s.demo.offline || !s.snapshot?.sent} onClick={() => void runTest()}>{testing ? 'Enviando…' : 'Enviar prueba'}</Btn>}
        </Glass>
      </section>}
      <section>
        <SectionLabel>Aire acondicionado</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="snow" title={device?.model ?? 'Equipo sin identificar'} />
          <Row icon="ir" title={device?.protocol ?? 'Protocolo pendiente'} sub={device?.protocol_confirmed ? 'Confirmado' : 'Pendiente de validar con hardware'} last />
        </Glass>
      </section>
      {simulated && <Btn icon="remote" disabled={s.demo.offline} onClick={() => { s.simulateRemote(); s.setTab('control') }}>Simular uso del control físico</Btn>}
    </div>
  )
}

function PreviewDevice() {
  const s = useApp()
  const { demo, live, ac } = s
  const off = demo.offline
  const [test, setTest] = useState<Test>('idle')

  const runTest = () => {
    setTest('sending')
    setTimeout(() => setTest('ask'), 1400)
  }

  return (
    <div className="space-y-6 px-5">
      <LargeTitle title="Equipo" sub="Nodo infrarrojo" />

      {/* Device hero */}
      <Glass className="overflow-hidden p-5">
        <div className="flex items-center gap-4">
          <div className="relative h-[84px] w-[84px] shrink-0">
            <div className={`absolute inset-0 rounded-[26px] ${off ? 'bg-fg/10' : 'bg-gradient-to-br from-ice/40 to-est/30'} blur-xl`} />
            <div className="glass relative flex h-full w-full items-center justify-center rounded-[26px]">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-b from-fg/20 to-fg/5 ring-1 ring-fg/15">
                <span className={`h-2.5 w-2.5 rounded-full ${off ? 'bg-bad' : 'bg-ok shadow-[0_0_12px_var(--ok)]'}`} />
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[19px] font-semibold tracking-tight">Brisa-7F3A</div>
            <div className="mt-0.5 font-mono text-[11.5px] text-fg3">brisa-dormitorio.local · 192.168.1.47</div>
            <div className="mt-2">
              {off ? (
                <Pill tone="bad" dot>
                  Sin conexión · visto 22:25
                </Pill>
              ) : (
                <Pill tone="ok" dot pulse>
                  En línea · {ago(live.fresh)}
                </Pill>
              )}
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4">
          <Stat label="Wi‑Fi" value={off ? '—' : '−58 dBm'} sub={off ? 'sin señal' : 'buena'} extra={<Bars n={off ? 0 : 3} />} />
          <Stat label="Encendido" value={off ? '—' : '12 d 4 h'} sub="desde reinicio" />
          <Stat label="Firmware" value="1.4.2" sub="actualizado" />
        </div>
      </Glass>

      {off && (
        <Glass className="p-5">
          <div className="text-[16px] font-semibold">Qué revisar</div>
          <ol className="mt-3 space-y-2.5 text-[13.5px] leading-snug text-fg2">
            {['¿Se fue la luz? El dispositivo necesita corriente; reconectará solo.', 'Revisa que el router esté encendido y el Wi‑Fi «Casa_2.4G» funcione.', 'Si cambiaste la clave del Wi‑Fi, mantén pulsado el botón 5 s para configurarlo de nuevo.'].map((t, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-fg/10 font-mono text-[11px]">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          <Btn variant="primary" icon="refresh" className="mt-4 w-full" onClick={() => s.toast({ tone: 'warn', title: 'Sin respuesta', body: 'Seguimos intentando cada 30 s.' })}>
            Buscar de nuevo
          </Btn>
        </Glass>
      )}

      {/* IR test */}
      <section>
        <SectionLabel>Prueba de infrarrojo</SectionLabel>
        <Glass className="p-5">
          {test === 'idle' && (
            <>
              <div className="flex gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ice/14 text-ice">
                  <Icon name="ir" size={22} />
                </span>
                <p className="text-[13.5px] leading-snug text-fg2">
                  Enviamos un comando inocuo (el mismo estado actual). Si el aire lo recibe, sonará un pitido. Es la única forma de confirmarlo de oído.
                </p>
              </div>
              {ac.mute && <p className="mt-3 rounded-[14px] bg-warn/10 px-3 py-2 text-[12.5px] text-warn">El pitido está silenciado; para esta prueba lo activaremos una vez.</p>}
              <Btn variant="ice" icon="ir" className="mt-4 w-full" disabled={off} onClick={runTest}>
                Enviar prueba
              </Btn>
            </>
          )}
          {test === 'sending' && (
            <div className="flex flex-col items-center py-4">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <span className="anim-radar absolute inset-0 rounded-full border border-ice" />
                <span className="anim-radar absolute inset-0 rounded-full border border-ice [animation-delay:.8s]" />
                <Icon name="ir" size={30} className="text-ice" />
              </div>
              <div className="mt-3 flex items-center gap-2 text-[15px] text-ice">
                <Spinner /> Emitiendo señal…
              </div>
            </div>
          )}
          {test === 'ask' && (
            <div className="anim-rise text-center">
              <div className="text-[20px] font-semibold tracking-tight">¿Sonó el aire?</div>
              <p className="mt-1 text-[13.5px] text-fg2">Un «bip» corto desde la unidad interior.</p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Btn variant="primary" size="lg" icon="check" onClick={() => setTest('yes')}>
                  Sí
                </Btn>
                <Btn size="lg" icon="x" onClick={() => setTest('no')}>
                  No
                </Btn>
              </div>
              <button type="button" onClick={runTest} className="mt-2 h-11 text-[13px] text-fg3">
                No estoy seguro · repetir
              </button>
            </div>
          )}
          {test === 'yes' && (
            <div className="anim-rise flex gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ok/14 text-ok">
                <Icon name="check" size={22} stroke={2.2} />
              </span>
              <div>
                <div className="text-[16px] font-semibold">El infrarrojo funciona</div>
                <p className="mt-1 text-[13.5px] text-fg2">Alcance y alineación correctos. Anotado hoy, 23:14.</p>
                <Btn size="sm" className="mt-3" onClick={() => setTest('idle')}>
                  Listo
                </Btn>
              </div>
            </div>
          )}
          {test === 'no' && (
            <div className="anim-rise">
              <div className="flex gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warn/14 text-warn">
                  <Icon name="alert" size={20} />
                </span>
                <div>
                  <div className="text-[16px] font-semibold">El aire no recibió la señal</div>
                  <p className="mt-1 text-[13.5px] text-fg2">Prueba esto y repite:</p>
                </div>
              </div>
              <ul className="mt-3 space-y-2 text-[13.5px] text-fg2">
                <li>· Apunta el emisor hacia el receptor del aire (esquina inferior derecha).</li>
                <li>· Nada debe tapar la línea entre ambos; distancia menor a 5 m.</li>
                <li>· Verifica que el aire tenga corriente (el breaker).</li>
              </ul>
              <Btn variant="primary" icon="refresh" className="mt-4 w-full" onClick={runTest}>
                Repetir prueba
              </Btn>
            </div>
          )}
        </Glass>
      </section>

      <section>
        <SectionLabel>Aire acondicionado detectado</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="snow" title="Midea MSAFB-12CRN1" sub="Split 12 000 BTU · solo frío · no inverter" />
          <Row icon="ir" title="Protocolo Midea (Coolix) · 38 kHz" sub="Detectado al aprender el control remoto el 10 mar" />
          <Row icon="remote" title="Escucha del control remoto" sub="Activa · la app se actualiza cuando lo usan" right={<Pill tone="ok">Activa</Pill>} last />
        </Glass>
      </section>

      <section>
        <SectionLabel>Sensores</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="thermo" tone="text-warm" title="Habitación · SHT31" sub="Temperatura ±0,2 °C · humedad ±2 %" right={<span className="font-mono text-[11px] text-fg3">cada 10 s</span>} />
          <Row icon="wind" tone="text-cold" title="Salida de aire · DS18B20" sub="Sonda en la rejilla · ±0,5 °C" right={<span className="font-mono text-[11px] text-fg3">cada 10 s</span>} />
          <Row icon="sun" title="Exterior · Open‑Meteo" sub="Guayaquil, por internet" right={<span className="font-mono text-[11px] text-fg3">cada 15 min</span>} last />
        </Glass>
      </section>

      <section>
        <SectionLabel>Mantenimiento</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="refresh" title="Buscar actualización" sub="Última revisión: hoy 04:00" onClick={() => s.toast({ tone: 'ok', title: 'Firmware al día', body: 'Versión 1.4.2 es la más reciente.' })} />
          <Row icon="power" title="Reiniciar dispositivo" sub="Tarda ≈ 20 s; los horarios no se pierden" onClick={() => s.toast({ tone: 'info', title: 'Reiniciando…', body: 'Volverá en unos segundos.' })} />
          <Row icon="trash" tone="text-bad" title={<span className="text-bad">Olvidar dispositivo</span>} sub="Borra la conexión de este teléfono" onClick={() => s.setView('onboarding')} last />
        </Glass>
      </section>
    </div>
  )
}

function Stat({ label, value, sub, extra }: { label: string; value: string; sub: string; extra?: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[12px] text-fg3">
        {label} {extra}
      </div>
      <div className="tnum mt-1.5 text-[17px] font-medium leading-none">{value}</div>
      <div className="mt-1 text-[11px] text-fg3">{sub}</div>
    </div>
  )
}

function Bars({ n }: { n: number }) {
  return (
    <span className="flex items-end gap-[2px]" aria-hidden>
      {[4, 7, 10, 13].map((h, i) => (
        <span key={i} className={`w-[3px] rounded-sm ${i < n ? 'bg-ok' : 'bg-fg/20'}`} style={{ height: h }} />
      ))}
    </span>
  )
}
