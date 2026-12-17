import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Btn, Glass, Row, SectionLabel, Segmented, Stepper, Toggle } from '../components/ui'
import { num } from '../lib/format'
import { useApp, type Settings as S } from '../store'

export default function Settings() {
  const s = useApp()
  const { settings, setSettings, demo, setDemo } = s
  const n = settings.notif
  const setN = (k: string, v: boolean) => setSettings({ notif: { ...n, [k]: v } })

  return (
    <div className="space-y-6 px-5">
      <div className="flex items-center gap-2 pt-2">
        <button type="button" onClick={() => s.setTab('control')} className="-ml-2 flex h-11 items-center gap-0.5 pr-3 text-[16px] text-ice">
          <Icon name="chevL" size={22} /> Control
        </button>
      </div>
      <h1 className="-mt-3 px-1 text-[32px] font-semibold leading-none tracking-[-0.025em]">Ajustes</h1>

      <section>
        <SectionLabel>Habitación</SectionLabel>
        <Glass className="overflow-hidden">
          <label className="flex min-h-[56px] items-center gap-3 border-b border-line px-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-fg/[0.07] text-fg2">
              <Icon name="home" size={17} />
            </span>
            <span className="text-[15px]">Nombre</span>
            <input
              value={settings.room}
              onChange={(e) => setSettings({ room: e.target.value })}
              className="h-11 min-w-0 flex-1 bg-transparent text-right text-[15px] text-fg2 outline-none focus:text-fg"
              aria-label="Nombre de la habitación"
            />
          </label>
          <div className="flex min-h-[56px] items-center gap-3 px-4 py-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-fg/[0.07] text-fg2">
              <Icon name="thermo" size={17} />
            </span>
            <span className="flex-1 text-[15px]">Unidades</span>
            <div className="w-[140px]">
              <Segmented<'C' | 'F'> label="Unidades" size="sm" value={settings.unit} onChange={(v) => setSettings({ unit: v })} options={[{ value: 'C', label: '°C' }, { value: 'F', label: '°F' }]} />
            </div>
          </div>
        </Glass>
      </section>

      <section>
        <SectionLabel>Electricidad</SectionLabel>
        <Glass className="overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5">
            <div>
              <div className="text-[15px]">Precio por kWh</div>
              <div className="mt-0.5 text-[12.5px] text-fg3">Usado para estimar el costo</div>
            </div>
            <Stepper
              label="precio"
              value={`$${num(settings.price, 3)}`}
              onDec={() => setSettings({ price: Math.max(0.01, +(settings.price - 0.005).toFixed(3)) })}
              onInc={() => setSettings({ price: +(settings.price + 0.005).toFixed(3) })}
            />
          </div>
        </Glass>
        <p className="mt-2 px-1 text-[12.5px] text-fg3">Tarifa residencial típica en Ecuador: $0,09–0,10 por kWh. Revisa tu planilla.</p>
      </section>

      <section>
        <SectionLabel>Notificaciones</SectionLabel>
        <Glass className="overflow-hidden">
          {(
            [
              ['slow', 'alert', 'Enfriamiento lento', 'Posible filtro sucio o ventana abierta'],
              ['filter', 'filter', 'Limpieza del filtro', 'Cada 250 h de uso'],
              ['longOn', 'clock', 'Encendido mucho tiempo', 'Y apagados por límite de seguridad'],
              ['offline', 'wifiOff', 'Dispositivo sin conexión', 'Tras 10 min sin datos'],
              ['tips', 'sparkle', 'Sugerencias de ahorro', 'Como máximo una por semana'],
              ['morning', 'moon', '¿Cómo dormiste?', 'Una pregunta a las 07:05'],
            ] as const
          ).map(([k, i, t, d], idx, arr) => (
            <Row key={k} icon={i} title={t} sub={d} last={idx === arr.length - 1} right={<Toggle label={t} checked={n[k]} onChange={(v) => setN(k, v)} />} />
          ))}
        </Glass>
      </section>

      <section>
        <SectionLabel>Horas de silencio</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="moon" title="Silenciar de noche" sub="Excepto «Dispositivo sin conexión»" right={<Toggle label="Horas de silencio" checked={settings.quiet.on} onChange={(v) => setSettings({ quiet: { ...settings.quiet, on: v } })} />} last={!settings.quiet.on} />
          {settings.quiet.on && (
            <div className="grid grid-cols-2 gap-2 p-3">
              {(['from', 'to'] as const).map((k) => (
                <label key={k} className="rounded-[16px] bg-fg/[0.05] px-3 py-2">
                  <span className="label">{k === 'from' ? 'Desde' : 'Hasta'}</span>
                  <input
                    type="time"
                    value={settings.quiet[k]}
                    onChange={(e) => setSettings({ quiet: { ...settings.quiet, [k]: e.target.value } })}
                    className="tnum mt-0.5 block h-9 w-full bg-transparent text-[20px] font-light outline-none [&::-webkit-calendar-picker-indicator]:opacity-40"
                  />
                </label>
              ))}
            </div>
          )}
        </Glass>
      </section>

      <section>
        <SectionLabel>Apariencia</SectionLabel>
        <Segmented<S['theme']>
          label="Tema"
          value={settings.theme}
          onChange={(v) => setSettings({ theme: v })}
          options={[
            { value: 'light', label: 'Claro', icon: 'sun' },
            { value: 'dark', label: 'Oscuro', icon: 'moon' },
            { value: 'system', label: 'Sistema', icon: 'phone' },
          ]}
        />
      </section>

      <section>
        <SectionLabel>Demostración de estados</SectionLabel>
        <Glass className="overflow-hidden">
          <Row icon="wifiOff" title="Dispositivo sin conexión" right={<Toggle label="Sin conexión" checked={demo.offline} onChange={(v) => setDemo({ offline: v })} />} />
          <Row icon="alert" title="Comando no confirmado" right={<Toggle label="No confirmado" checked={demo.unconfirmed} onChange={(v) => setDemo({ unconfirmed: v })} />} />
          <Row icon="chart" title="Historial vacío (primeros días)" right={<Toggle label="Historial vacío" checked={demo.emptyHistory} onChange={(v) => setDemo({ emptyHistory: v })} />} />
          <Row icon="cloudOff" title="Errores de red" right={<Toggle label="Errores de red" checked={demo.netError} onChange={(v) => setDemo({ netError: v })} />} />
          <Row icon="remote" title="Simular uso del control remoto" onClick={s.simulateRemote} />
          <Row icon="play" title="Ver primer uso" onClick={() => s.setView('onboarding')} />
          <Row icon="palette" title="Guía de estilo" onClick={() => s.setView('style')} last />
        </Glass>
      </section>

      <section>
        <SectionLabel>Acerca de</SectionLabel>
        <Glass className="p-5">
          <div className="flex items-center gap-3">
            <Logo size={48} />
            <div>
              <div className="text-[17px] font-semibold">Brisa</div>
              <div className="font-mono text-[11.5px] text-fg3">app 1.0.0 · firmware 1.4.2</div>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-fg2">
            Proyecto personal: una habitación, un aire, sin cuentas. Los datos se quedan en tu red y en tu servidor; nada se comparte con terceros. Las estimaciones se calculan con modelos abiertos y siempre muestran su incertidumbre.
          </p>
          <div className="mt-4 flex gap-2">
            <Btn size="sm" icon="chart" onClick={() => s.setTab('history')}>
              Exportar datos
            </Btn>
            <Btn size="sm" variant="ghost" icon="palette" onClick={() => s.setView('style')}>
              Guía de estilo
            </Btn>
          </div>
        </Glass>
      </section>
    </div>
  )
}
