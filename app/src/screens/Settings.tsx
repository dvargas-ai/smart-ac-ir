import { AlertSettings } from '../components/Alerts'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Btn, Glass, Row, SectionLabel, Segmented, Stepper, Toggle } from '../components/ui'
import { ACCENTS, DEFAULT_APPEARANCE, luminance, type Accent } from '../lib/appearance'
import { num } from '../lib/format'
import { disablePush } from '../lib/alerts'
import { cloud } from '../lib/cloud'
import { useApp, type Settings as S } from '../store'

const accentOptions = [...(Object.keys(ACCENTS) as Accent[]), 'custom'] as const

export default function Settings() {
  const s = useApp()
  const { settings, setSettings, demo, setDemo } = s
  const n = settings.notif
  const setN = (k: string, v: boolean) => setSettings({ notif: { ...n, [k]: v } })

  return (
    <div className="space-y-6 px-5">
      <div className="flex items-center gap-2 pt-2">
        <button type="button" onClick={() => s.setTab('control')} className="-ml-2 flex h-11 items-center gap-0.5 pr-3 text-[16px] text-accent">
          <Icon name="chevL" size={22} /> Control
        </button>
      </div>
      <h1 className="-mt-3 px-1 text-[32px] font-semibold leading-none tracking-[-0.025em]">Ajustes</h1>

      <section>
        <SectionLabel>Personalización</SectionLabel>
        <div className="space-y-3">
          <Segmented<S['theme']>
            label="Tema"
            value={settings.theme}
            onChange={(theme) => setSettings({ theme })}
            options={[
              { value: 'light', label: 'Claro', icon: 'sun' },
              { value: 'dark', label: 'Oscuro', icon: 'moon' },
              { value: 'system', label: 'Sistema', icon: 'phone' },
            ]}
          />
          <Glass className="divide-y divide-line">
            <div className="px-4 py-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="glass-strength" className="label">Efecto de vidrio</label>
                <span className="tnum text-[13px] font-medium text-accent">{settings.glass} %</span>
              </div>
              <input
                id="glass-strength"
                type="range"
                min={0}
                max={100}
                value={settings.glass}
                onChange={(event) => setSettings({ glass: event.target.valueAsNumber })}
                className="block h-11 w-full cursor-pointer accent-accent"
              />
              <div className="flex justify-between text-[12.5px] text-fg3" aria-hidden>
                <span>Sutil</span>
                <span>Intenso</span>
              </div>
            </div>
            <fieldset className="px-4 py-3.5" aria-labelledby="accent-title">
              <div id="accent-title" className="label mb-2.5">Color de acento</div>
              <div className="grid grid-cols-3 gap-2">
                {accentOptions.map((accent) => {
                  const custom = accent === 'custom'
                  const swatch = custom ? settings.customColor : ACCENTS[accent].swatch
                  return (
                    <label key={accent} className={`relative min-w-0 cursor-pointer ${custom ? 'col-span-3' : ''}`}>
                      <input
                        type="radio"
                        name="brisa-accent"
                        value={accent}
                        checked={settings.accent === accent}
                        onChange={() => setSettings({ accent })}
                        className="peer sr-only"
                      />
                      <span className={`flex items-center justify-center gap-1.5 rounded-[16px] bg-fg/[0.04] px-1 text-[12.5px] text-fg2 ring-1 ring-inset ring-line peer-checked:bg-accent/12 peer-checked:text-fg peer-checked:ring-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${custom ? 'min-h-11' : 'min-h-16 flex-col'}`}>
                        <span aria-hidden className="relative h-5 w-5 rounded-full ring-1 ring-inset ring-black/15" style={{ backgroundColor: swatch }}>
                          {settings.accent === accent && (
                            <Icon name="check" size={14} stroke={2.5} className={`absolute inset-0 m-auto ${luminance(swatch) > 0.179 ? 'text-black' : 'text-white'}`} />
                          )}
                        </span>
                        {custom ? 'Personalizado' : ACCENTS[accent].label}
                      </span>
                    </label>
                  )
                })}
              </div>
              {settings.accent === 'custom' && (
                <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[16px] bg-fg/[0.04] px-3 text-[13px] text-fg">
                  <span>Elegir color</span>
                  <span className="ml-auto text-fg3" aria-hidden>{settings.customColor.toUpperCase()}</span>
                  <input
                    type="color"
                    value={settings.customColor}
                    aria-label="Elegir color"
                    onChange={(event) => setSettings({ customColor: event.target.value })}
                    className="h-11 w-12 shrink-0 cursor-pointer bg-transparent p-1"
                  />
                </label>
              )}
            </fieldset>
            <div className="px-4 py-2">
              <Btn
                icon="refresh"
                variant="ghost"
                className="w-full"
                disabled={settings.accent === DEFAULT_APPEARANCE.accent && settings.glass === DEFAULT_APPEARANCE.glass}
                onClick={() => setSettings({ accent: DEFAULT_APPEARANCE.accent, glass: DEFAULT_APPEARANCE.glass })}
              >
                Restablecer color y vidrio
              </Btn>
            </div>
          </Glass>
        </div>
      </section>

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

      {cloud ? <AlertSettings /> : <>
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
      </>}

      {s.preview && <section>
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
      </section>}

      <section>
        <SectionLabel>Acerca de</SectionLabel>
        <Glass className="p-5">
          <div className="flex items-center gap-3">
            <Logo size={48} />
            <div>
              <div className="text-[17px] font-semibold">Brisa</div>
              <div className="font-mono text-[11.5px] text-fg3">app 1.0.0{s.snapshot?.device.adapter === 'simulated' ? ' · simulador conectado' : ''}</div>
            </div>
          </div>
          <p className="mt-4 text-[13.5px] leading-relaxed text-fg2">
            {cloud ? 'Tu cuenta de Brisa permite controlar el aire desde Internet. Los datos de este equipo se guardan en Supabase.'
              : 'Proyecto personal para una habitación y un aire. En modo local, los datos se quedan en tu red y en tu servidor.'}
          </p>
          <div className="mt-4 flex gap-2">
            <Btn size="sm" icon="chart" onClick={() => s.setTab('history')}>
              Exportar datos
            </Btn>
            <Btn size="sm" variant="ghost" icon="palette" onClick={() => s.setView('style')}>
              Guía de estilo
            </Btn>
          </div>
          {cloud && <Btn className="mt-3" size="sm" onClick={() => { void disablePush().catch(() => {}).finally(() => cloud?.auth.signOut()) }}>Cerrar sesión</Btn>}
        </Glass>
      </section>
      {import.meta.env.PROD && (
        <section className="[@media(display-mode:standalone)]:hidden">
          <SectionLabel>Instalación</SectionLabel>
          <Glass className="p-4 text-[13.5px] leading-relaxed text-fg2">
            En Chrome para Android, abre el menú ⋮ y elige «Instalar aplicación».
          </Glass>
        </section>
      )}
    </div>
  )
}
