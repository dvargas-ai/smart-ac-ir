import { useEffect, useState } from 'react'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import { Btn, Glass, Segmented, Spinner } from '../components/ui'
import { num } from '../lib/format'
import { useApp } from '../store'

type Step = 'welcome' | 'search' | 'found' | 'pair' | 'room' | 'ir' | 'done'
const ORDER: Step[] = ['welcome', 'search', 'found', 'pair', 'room', 'ir', 'done']

export default function Onboarding() {
  const s = useApp()
  const [step, setStep] = useState<Step>('welcome')
  const [manual, setManual] = useState(false)
  const [ip, setIp] = useState('192.168.1.')
  const [irAns, setIrAns] = useState<null | 'no'>(null)
  const idx = ORDER.indexOf(step)

  useEffect(() => {
    if (step === 'search') {
      const t = setTimeout(() => setStep('found'), 2600)
      return () => clearTimeout(t)
    }
    if (step === 'pair') {
      const t = setTimeout(() => setStep('room'), 2400)
      return () => clearTimeout(t)
    }
  }, [step])

  const finish = () => {
    s.setView('app')
    s.setTab('control')
  }

  return (
    <div className="absolute inset-0 z-10 flex flex-col overflow-y-auto px-6 pb-[max(env(safe-area-inset-bottom),28px)] pt-[var(--onboarding-top,max(env(safe-area-inset-top),20px))]">
      <div className="flex h-11 items-center justify-between">
        {idx > 0 && step !== 'done' ? (
          <button type="button" onClick={() => setStep(ORDER[Math.max(0, idx - (step === 'room' ? 3 : 1))])} className="-ml-2 flex h-11 w-11 items-center justify-center text-fg2" aria-label="Atrás">
            <Icon name="chevL" size={22} />
          </button>
        ) : (
          <span />
        )}
        {step !== 'welcome' && (
          <div className="flex gap-1.5" aria-label={`Paso ${idx} de 6`}>
            {ORDER.slice(1).map((o, i) => (
              <span key={o} className={`h-1.5 rounded-full transition-all ${i < idx ? 'w-5 bg-fg' : 'w-1.5 bg-fg/20'}`} />
            ))}
          </div>
        )}
        <span className="w-11" />
      </div>

      <div key={step} className="anim-rise flex flex-1 flex-col">
        {step === 'welcome' && (
          <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="relative">
                <div className="absolute inset-[-40%] rounded-full bg-gradient-to-br from-ice/40 to-est/40 blur-3xl" />
                <Logo size={96} />
              </div>
              <h1 className="mt-10 text-[44px] font-semibold leading-none tracking-[-0.04em]">Brisa</h1>
              <p className="mt-4 max-w-[290px] text-[17px] leading-snug text-fg2">Tu aire acondicionado, desde la cama. Y lo que realmente pasa en tu habitación.</p>
            </div>
            <div className="mb-6 space-y-3">
              {[
                ['lock', 'Sin cuentas ni registro', 'Todo funciona en tu red de casa'],
                ['eye', 'Honesta con los datos', 'Separa lo pedido, lo enviado y lo medido'],
              ].map(([i, t, d]) => (
                <div key={t} className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-fg/[0.07] text-ice">
                    <Icon name={i} size={19} />
                  </span>
                  <div>
                    <div className="text-[15px] font-medium">{t}</div>
                    <div className="text-[13px] text-fg3">{d}</div>
                  </div>
                </div>
              ))}
            </div>
            <Btn variant="primary" size="lg" className="w-full" onClick={() => setStep('search')}>
              Conectar mi dispositivo
            </Btn>
          </>
        )}

        {step === 'search' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="relative flex h-56 w-56 items-center justify-center">
              {[0, 0.8, 1.6].map((d) => (
                <span key={d} className="anim-radar absolute inset-0 rounded-full border border-ice/60" style={{ animationDelay: `${d}s` }} />
              ))}
              <div className="glass flex h-20 w-20 items-center justify-center rounded-full">
                <Icon name="wifi" size={30} className="text-ice" />
              </div>
            </div>
            <h2 className="mt-8 text-[26px] font-semibold tracking-tight">Buscando en tu Wi‑Fi…</h2>
            <p className="mt-2 max-w-[280px] text-[15px] leading-snug text-fg2">Asegúrate de que tu teléfono esté en la misma red que el dispositivo.</p>
            <div className="mt-6 flex items-center gap-2 font-mono text-[11.5px] text-fg3">
              <Spinner /> mDNS · _brisa._tcp.local
            </div>
          </div>
        )}

        {step === 'found' && (
          <>
            <div className="mt-8">
              <h2 className="text-[30px] font-semibold leading-tight tracking-tight">Encontramos tu dispositivo</h2>
              <p className="mt-2 text-[15px] text-fg2">Está en tu red «Casa_2.4G».</p>
            </div>
            <Glass className="mt-8 p-4">
              <div className="flex items-center gap-4">
                <span className="glass flex h-14 w-14 items-center justify-center rounded-[18px]">
                  <span className="h-2.5 w-2.5 rounded-full bg-ok shadow-[0_0_12px_var(--ok)]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[17px] font-semibold">Brisa-7F3A</div>
                  <div className="font-mono text-[11.5px] text-fg3">192.168.1.47 · señal buena · v1.4.2</div>
                </div>
                <Icon name="check" size={22} className="text-ok" stroke={2.2} />
              </div>
            </Glass>
            {manual ? (
              <Glass className="anim-rise mt-3 p-4">
                <label className="label">Dirección IP</label>
                <input value={ip} onChange={(e) => setIp(e.target.value)} inputMode="decimal" className="tnum mt-2 h-12 w-full rounded-[14px] bg-fg/[0.06] px-3 font-mono text-[17px] outline-none focus:ring-2 focus:ring-ice/60" />
                <p className="mt-2 text-[12.5px] text-fg3">La ves en tu router o manteniendo pulsado el botón del dispositivo 2 s (parpadea en azul).</p>
              </Glass>
            ) : (
              <button type="button" onClick={() => setManual(true)} className="mt-3 h-11 text-left text-[14px] text-ice">
                ¿No es el tuyo? Ingresar IP manualmente
              </button>
            )}
            <div className="flex-1" />
            <Btn variant="primary" size="lg" className="w-full" onClick={() => setStep('pair')}>
              Conectar
            </Btn>
          </>
        )}

        {step === 'pair' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="relative">
              <div className="glass flex h-36 w-36 items-center justify-center rounded-[44px]">
                <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-fg/10 ring-1 ring-fg/20">
                  <span className="anim-ping absolute inset-0 rounded-full bg-ice/40" />
                  <span className="h-4 w-4 rounded-full bg-ice" />
                </span>
              </div>
            </div>
            <h2 className="mt-10 text-[26px] font-semibold tracking-tight">Pulsa el botón del dispositivo</h2>
            <p className="mt-2 max-w-[290px] text-[15px] leading-snug text-fg2">Así confirmamos que estás en casa. No necesitas cuenta ni contraseña.</p>
            <div className="mt-6 flex items-center gap-2 text-[13px] text-fg3">
              <Spinner /> Esperando…
            </div>
          </div>
        )}

        {step === 'room' && <RoomStep onNext={() => setStep('ir')} />}

        {step === 'ir' && (
          <div className="flex flex-1 flex-col">
            <div className="mt-8">
              <h2 className="text-[30px] font-semibold leading-tight tracking-tight">Probemos el infrarrojo</h2>
              <p className="mt-2 text-[15px] leading-snug text-fg2">Enviamos un comando de prueba. El aire no responde a la app, así que necesitamos tu oído.</p>
            </div>
            <div className="flex flex-1 items-center justify-center">
              <svg width="220" height="120" viewBox="0 0 220 120" aria-hidden>
                <rect x="6" y="44" width="42" height="32" rx="12" fill="var(--glass2)" stroke="var(--line)" />
                <circle cx="27" cy="60" r="4" fill="var(--ice)" />
                {[0, 1, 2].map((i) => (
                  <path key={i} d={`M ${70 + i * 22} 40 Q ${84 + i * 22} 60 ${70 + i * 22} 80`} stroke="var(--ice)" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeDasharray="40" style={{ animation: `beam 1.8s ${i * 0.25}s infinite` }} />
                ))}
                <rect x="146" y="30" width="68" height="44" rx="10" fill="var(--glass2)" stroke="var(--line)" />
                <path d="M154 64h52" stroke="var(--fg3)" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            {irAns === 'no' ? (
              <Glass className="anim-rise mb-4 p-4 text-[13.5px] leading-snug text-fg2">
                Apunta el emisor hacia el receptor del aire, sin obstáculos y a menos de 5 m. Luego repite.
              </Glass>
            ) : null}
            <div className="text-center text-[20px] font-semibold">¿Sonó el aire?</div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Btn variant="primary" size="lg" icon="check" onClick={() => setStep('done')}>
                Sí
              </Btn>
              <Btn size="lg" icon="refresh" onClick={() => setIrAns('no')}>
                No
              </Btn>
            </div>
            <button type="button" onClick={() => setStep('done')} className="mt-2 h-11 text-[13.5px] text-fg3">
              Omitir por ahora
            </button>
          </div>
        )}

        {step === 'done' && (
          <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-full bg-ok/14 text-ok">
                <Icon name="check" size={38} stroke={2} />
              </span>
              <h2 className="mt-8 text-[30px] font-semibold tracking-tight">Todo listo</h2>
              <p className="mt-2 max-w-[290px] text-[15px] leading-snug text-fg2">
                Empezamos a aprender cómo se enfría tu {s.settings.room.toLowerCase()}. Las estimaciones mejoran en los próximos 7 días.
              </p>
            </div>
            <Glass className="mb-4 flex items-center gap-3 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-fg/[0.08]">
                <Icon name="download" size={19} />
              </span>
              <div className="text-[13.5px] leading-snug text-fg2">
                <span className="font-medium text-fg">Agrégala a tu pantalla de inicio.</span> En Chrome para Android, abre el menú y elige «Instalar aplicación».
              </div>
            </Glass>
            <Btn variant="primary" size="lg" className="w-full" onClick={finish}>
              Abrir Brisa
            </Btn>
          </>
        )}
      </div>
    </div>
  )
}

function RoomStep({ onNext }: { onNext: () => void }) {
  const { settings, setSettings } = useApp()
  return (
    <div className="flex flex-1 flex-col">
      <div className="mt-8">
        <h2 className="text-[30px] font-semibold leading-tight tracking-tight">Tu habitación</h2>
        <p className="mt-2 text-[15px] text-fg2">Puedes cambiarlo luego en Ajustes.</p>
      </div>
      <div className="mt-8 space-y-5">
        <label className="block">
          <span className="label mb-2 block px-1">Nombre</span>
          <input value={settings.room} onChange={(e) => setSettings({ room: e.target.value })} className="glass h-14 w-full rounded-[18px] px-4 text-[17px] outline-none focus:ring-2 focus:ring-ice/60" />
        </label>
        <div>
          <span className="label mb-2 block px-1">Unidades</span>
          <Segmented<'C' | 'F'> label="Unidades" value={settings.unit} onChange={(v) => setSettings({ unit: v })} options={[{ value: 'C', label: 'Celsius' }, { value: 'F', label: 'Fahrenheit' }]} />
        </div>
        <label className="block">
          <span className="label mb-2 block px-1">Precio de la luz (USD por kWh)</span>
          <div className="glass flex h-14 items-center rounded-[18px] px-4">
            <span className="text-fg3">$</span>
            <input
              inputMode="decimal"
              value={num(settings.price, 3)}
              onChange={(e) => {
                const v = parseFloat(e.target.value.replace(',', '.'))
                if (!isNaN(v)) setSettings({ price: v })
              }}
              className="tnum h-full flex-1 bg-transparent px-1 text-[17px] outline-none"
            />
            <span className="text-[13px] text-fg3">/kWh</span>
          </div>
          <span className="mt-2 block px-1 text-[12.5px] text-fg3">Solo para estimar el costo. Lo encuentras en tu planilla.</span>
        </label>
      </div>
      <div className="flex-1" />
      <Btn variant="primary" size="lg" className="mt-6 w-full" onClick={onNext}>
        Continuar
      </Btn>
    </div>
  )
}
