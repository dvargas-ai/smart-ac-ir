import { useState, type ReactNode } from 'react'
import Dial from '../components/Dial'
import Icon from '../components/Icon'
import { Btn, Glass, IconBtn, Row, SectionLabel, Segmented, Sheet, Spinner, Tile, Toggle } from '../components/ui'
import { ago, dur, hm, T, TT } from '../lib/format'
import { LABEL_FAN, LABEL_MODE, useApp, type Ac, type Fan, type Mode } from '../store'

export default function Control() {
  const s = useApp()
  const { ac, update, settings, live, demo, limits } = s
  const [adv, setAdv] = useState(false)
  const [why, setWhy] = useState(false)
  const [limitHint, setLimitHint] = useState(false)
  const off = demo.offline
  const u = settings.unit

  const toggleExtra = (k: 'swingV' | 'swingH' | 'eco' | 'turbo' | 'sleep') => {
    const v = !ac[k]
    const p: Partial<Ac> = { [k]: v }
    if (v && k === 'turbo') Object.assign(p, { eco: false, sleep: false })
    if (v && (k === 'eco' || k === 'sleep')) p.turbo = false
    update(p)
  }

  const scenes = [
    { id: 'sleep', name: 'Dormir', icon: 'moon', desc: '25° · Sueño · Baja', note: 'Apaga 06:30', patch: { power: true, mode: 'cool', target: 25, fan: 'low', sleep: true, turbo: false, eco: false } },
    { id: 'fast', name: 'Enfriar rápido', icon: 'bolt', desc: `${limits.minOn ? limits.min : 18}° · Turbo · 20 min`, note: 'Luego 24°', patch: { power: true, mode: 'cool', target: limits.minOn ? limits.min : 18, fan: 'high', turbo: true, eco: false, sleep: false } },
    { id: 'save', name: 'Ahorro', icon: 'leaf', desc: '26° · Eco · Auto', note: '≈ −18 % (−12 a −23)', patch: { power: true, mode: 'cool', target: 26, fan: 'auto', eco: true, turbo: false, sleep: false } },
    { id: 'air', name: 'Solo ventilar', icon: 'fan', desc: 'Ventilador · Media', note: 'Sin compresor', patch: { power: true, mode: 'fan', fan: 'med', turbo: false, eco: false } },
  ] as const

  const timerOpts = [30, 60, 120, 240, 480]
  const timerLeft = ac.timerEnd ? (ac.timerEnd - s.clock) / 60000 : null

  return (
    <div className="space-y-6 px-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pt-2">
        <button type="button" onClick={() => s.setTab('device')} className="min-w-0 text-left">
          <div className="flex items-center gap-1.5 text-[13px]">
            {off ? (
              <span className="flex items-center gap-1.5 text-warn">
                <Icon name="wifiOff" size={14} /> Sin conexión
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-fg3">
                <span className="relative flex h-1.5 w-1.5 text-ok">
                  <span className="anim-ping absolute inset-0 rounded-full bg-current" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-current" />
                </span>
                En línea · {ago(live.fresh)}
              </span>
            )}
          </div>
          <h1 className="mt-0.5 truncate text-[28px] font-semibold leading-tight tracking-[-0.025em]">{settings.room}</h1>
        </button>
        <div className="flex items-center gap-2">
          <IconBtn icon="sliders" label="Ajustes" onClick={() => s.setTab('settings')} />
          <button
            type="button"
            aria-label={ac.power ? 'Apagar aire acondicionado' : 'Encender aire acondicionado'}
            aria-pressed={ac.power}
            disabled={off}
            onClick={() => update({ power: !ac.power, timerEnd: null }, { now: true })}
            className={`relative flex h-14 w-14 items-center justify-center rounded-full transition-all duration-300 active:scale-90 disabled:opacity-40 ${
              ac.power ? 'bg-ice text-onfg shadow-[0_0_0_6px_color-mix(in_oklab,var(--ice)_16%,transparent),0_12px_30px_-8px_color-mix(in_oklab,var(--ice)_70%,transparent)]' : 'glass text-fg'
            }`}
          >
            <Icon name="power" size={24} stroke={2.1} />
          </button>
        </div>
      </div>

      {off && (
        <Glass className="anim-rise p-4">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warn/14 text-warn">
              <Icon name="wifiOff" size={20} />
            </span>
            <div className="min-w-0">
              <div className="text-[16px] font-semibold">El dispositivo no responde</div>
              <p className="mt-1 text-[13.5px] leading-snug text-fg2">
                Último dato hace 47 min (22:25). Desactivamos el control para no mostrarte comandos que no llegarán. Tus horarios siguen funcionando en el dispositivo.
              </p>
              <div className="mt-3 flex gap-2">
                <Btn size="sm" variant="primary" icon="refresh" onClick={() => s.toast({ tone: 'warn', title: 'Sigue sin responder', body: 'Revisa que el dispositivo tenga corriente y Wi‑Fi.' })}>
                  Reintentar
                </Btn>
                <Btn size="sm" onClick={() => s.setTab('device')}>
                  Ver equipo
                </Btn>
              </div>
            </div>
          </div>
        </Glass>
      )}

      {s.remote && !off && (
        <Glass className="anim-rise p-4">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ice/14 text-ice">
              <Icon name="remote" size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[15px] font-semibold">Cambiado con el control remoto</div>
                <span className="font-mono text-[11px] text-fg3">{ago((s.clock - s.remote.at) / 1000)}</span>
              </div>
              <p className="mt-1 text-[13.5px] leading-snug text-fg2">
                El dispositivo escuchó la señal del control físico y la app se actualizó: <span className="text-fg">{s.remote.summary}</span>.
              </p>
              <div className="mt-3">
                <Btn size="sm" variant="glass" onClick={() => s.setRemote(null)}>
                  Entendido
                </Btn>
              </div>
            </div>
          </div>
        </Glass>
      )}

      <div inert={off} className={`space-y-6 transition-opacity ${off ? 'opacity-40 grayscale' : ''}`}>
        {/* Dial */}
        <div className="-mx-2">
          <Dial
            target={ac.target}
            room={live.room}
            unit={u}
            power={ac.power}
            disabled={off}
            minLimit={limits.minOn ? limits.min : 16}
            onChange={(v) => update({ target: v })}
            modeLabel={`${LABEL_MODE[ac.mode]} · ${LABEL_FAN[ac.fan]}${ac.turbo ? ' · Turbo' : ac.eco ? ' · Eco' : ac.sleep ? ' · Sueño' : ''}`}
            inactiveReason={ac.mode === 'fan' ? 'Solo mueve aire; la temperatura no aplica' : undefined}
            onLimit={() => {
              setLimitHint(true)
              setTimeout(() => setLimitHint(false), 2600)
            }}
          />
        </div>

        <EtaLine />
        {limitHint && (
          <div className="anim-fade -mt-3 flex items-center justify-center gap-1.5 text-[13px] text-warn">
            <Icon name="shield" size={14} /> Límite de seguridad: mínimo {TT(limits.min, u)}. Edítalo en Horarios.
          </div>
        )}

        <Triad onWhy={() => setWhy(true)} />

        <section>
          <SectionLabel>Modo</SectionLabel>
          <Segmented<Mode>
            label="Modo"
            value={ac.mode}
            onChange={(m) => update(m === 'cool' ? { mode: m } : { mode: m, turbo: false, eco: false })}
            disabled={!ac.power}
            options={[
              { value: 'cool', label: 'Frío', icon: 'snow' },
              { value: 'dry', label: 'Seco', icon: 'drop' },
              { value: 'fan', label: 'Ventilador', icon: 'fan' },
            ]}
          />
        </section>

        <section>
          <SectionLabel right={ac.mode === 'dry' ? <span className="text-[12px] text-fg3">En Seco el aire fija velocidad baja</span> : null}>Velocidad del ventilador</SectionLabel>
          <Segmented<Fan>
            label="Velocidad del ventilador"
            value={ac.mode === 'dry' ? 'low' : ac.fan}
            onChange={(f) => update({ fan: f })}
            disabled={!ac.power || ac.mode === 'dry'}
            size="sm"
            options={(['auto', 'low', 'med', 'high'] as Fan[]).map((f) => ({ value: f, label: LABEL_FAN[f] }))}
          />
        </section>

        <section>
          <SectionLabel>Extras</SectionLabel>
          <div className="grid grid-cols-3 gap-2.5">
            <Tile icon="swingV" label="Oscilar" sub="Vertical" active={ac.swingV} onClick={() => toggleExtra('swingV')} disabled={!ac.power} />
            <Tile icon="swingH" label="Oscilar" sub="Horizontal" active={ac.swingH} onClick={() => toggleExtra('swingH')} disabled={!ac.power} />
            <Tile icon="leaf" label="Eco" sub={ac.turbo ? 'Quita Turbo' : 'Menos consumo'} tone="ok" active={ac.eco} onClick={() => toggleExtra('eco')} disabled={!ac.power || ac.mode !== 'cool'} />
            <Tile icon="bolt" label="Turbo" sub={ac.eco || ac.sleep ? 'Quita Eco/Sueño' : 'Máx. potencia'} tone="warm" active={ac.turbo} onClick={() => toggleExtra('turbo')} disabled={!ac.power || ac.mode !== 'cool'} />
            <Tile icon="moon" label="Sueño" sub="+1° cada 2 h" tone="est" active={ac.sleep} onClick={() => toggleExtra('sleep')} disabled={!ac.power} />
            <button
              type="button"
              onClick={() => setAdv(true)}
              className="flex min-h-[78px] flex-col items-start justify-between rounded-[22px] bg-fg/[0.04] p-3 text-left text-fg2 ring-1 ring-inset ring-line active:scale-[0.97]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fg/[0.07]">
                <Icon name="layers" size={17} />
              </span>
              <span className="mt-2 block">
                <span className="block text-[14px] font-medium leading-tight">Avanzado</span>
                <span className="mt-0.5 block text-[12px] leading-tight text-fg3">5 funciones</span>
              </span>
            </button>
          </div>
        </section>

        <section>
          <SectionLabel
            right={
              timerLeft !== null && timerLeft > 0 ? (
                <button type="button" onClick={() => update({ timerEnd: null }, { now: true })} className="flex h-6 items-center gap-1 text-[12px] text-fg2">
                  Cancelar <Icon name="x" size={13} />
                </button>
              ) : null
            }
          >
            Apagar en
          </SectionLabel>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {timerOpts.map((m) => {
              const active = ac.timerEnd !== null && s.timerPick === m
              return (
                <button
                  key={m}
                  type="button"
                  disabled={!ac.power}
                  aria-pressed={active}
                  onClick={() => {
                    s.setTimerPick(m)
                    update({ timerEnd: s.clock + m * 60000 }, { now: true })
                  }}
                  className={`tnum h-11 shrink-0 rounded-full px-4 text-[14px] font-medium transition active:scale-95 disabled:opacity-40 ${
                    active ? 'bg-fg text-onfg' : 'bg-fg/[0.06] text-fg2 ring-1 ring-inset ring-line'
                  }`}
                >
                  {m < 60 ? `${m} min` : `${m / 60} h`}
                </button>
              )
            })}
          </div>
          {timerLeft !== null && timerLeft > 0 && (
            <div className="mt-2.5 flex items-center gap-2 px-1 text-[13px] text-fg2">
              <Icon name="timer" size={15} className="text-ice" />
              Se apaga a las <span className="tnum text-fg">{hm(ac.timerEnd!)}</span> · faltan {dur(timerLeft)} · lo ejecuta el dispositivo
            </div>
          )}
        </section>

        <section>
          <SectionLabel>Escenas</SectionLabel>
          <div className="no-scrollbar -mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1">
            {scenes.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  update(sc.patch as Partial<Ac>, { now: true, via: 'scene' })
                  s.toast({ tone: 'info', title: `Escena «${sc.name}»`, body: 'Enviando por infrarrojo…' })
                }}
                className="glass flex w-[152px] shrink-0 snap-start flex-col rounded-[24px] p-3.5 text-left transition active:scale-[0.97]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-fg/[0.08] text-fg">
                  <Icon name={sc.icon} size={18} />
                </span>
                <span className="mt-4 text-[15px] font-semibold">{sc.name}</span>
                <span className="mt-0.5 text-[12.5px] text-fg2">{sc.desc}</span>
                <span className={`mt-2 font-mono text-[10.5px] ${sc.id === 'save' ? 'text-est' : 'text-fg3'}`}>{sc.note}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <Sheet open={adv} onClose={() => setAdv(false)} title="Funciones avanzadas">
        <p className="mb-3 text-[13.5px] leading-snug text-fg2">Menos frecuentes. Se envían igual que el control remoto, sin confirmación del aire.</p>
        <Glass className="overflow-hidden">
          <Row icon="person" title="I Feel" sub="El aire usa el sensor del control remoto, no el suyo" right={<Toggle label="I Feel" checked={ac.ifeel} onChange={(v) => update({ ifeel: v })} />} />
          <Row icon="bulb" title="Luz del panel" sub="Apágala para dormir a oscuras" right={<Toggle label="Luz del panel" checked={ac.light} onChange={(v) => update({ light: v })} />} />
          <Row icon="mute" title="Silenciar pitido" sub="El aire no sonará al recibir comandos" right={<Toggle label="Silenciar pitido" checked={ac.mute} onChange={(v) => update({ mute: v })} />} />
          <Row icon="feather" title="Viento suave" sub="Flujo indirecto, sin chorro directo" right={<Toggle label="Viento suave" checked={ac.gentle} onChange={(v) => update({ gentle: v })} />} last />
        </Glass>
        <Glass className="mt-3 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-fg/[0.07] text-fg2">
              <Icon name="shower" size={17} />
            </span>
            <div className="flex-1">
              <div className="text-[15px]">Autolimpieza</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-fg3">Seca el evaporador ≈ 20–30 min para evitar olores. Solo con el aire apagado.</div>
              <Btn
                size="sm"
                className="mt-3"
                disabled={ac.power}
                onClick={() => {
                  s.transmit('app')
                  s.toast({ tone: 'info', title: 'Autolimpieza enviada', body: 'Verás la salida de aire subir durante el ciclo.' })
                  setAdv(false)
                }}
              >
                {ac.power ? 'Apaga el aire primero' : 'Iniciar autolimpieza'}
              </Btn>
            </div>
          </div>
        </Glass>
        {ac.mute && <p className="mt-3 px-1 text-[12.5px] leading-snug text-fg3">Con el pitido silenciado, la prueba de infrarrojo en Equipo no podrá confirmarse por sonido.</p>}
      </Sheet>

      <Sheet open={why} onClose={() => setWhy(false)} title="Cómo sabemos lo que pasa">
        <p className="text-[14px] leading-relaxed text-fg2">
          El infrarrojo es de una sola vía: el aire nunca responde. Por eso separamos tres capas y nunca las mezclamos.
        </p>
        <div className="mt-4 space-y-3">
          {[
            { c: 'text-fg', g: <span className="h-3 w-3 rounded-full border-[1.5px] border-dashed border-current" />, t: 'Pedido', d: 'Lo que elegiste en la app. Puede no haberse enviado todavía.' },
            { c: 'text-ice', g: <Icon name="ir" size={15} />, t: 'Enviado', d: 'Lo último que el dispositivo emitió por infrarrojo (o escuchó del control remoto).' },
            { c: 'text-warm', g: <span className="h-3 w-3 rounded-full bg-current" />, t: 'Medido', d: 'Lo que dicen los sensores: habitación, humedad y salida de aire.' },
            { c: 'text-est', g: <span className="font-mono text-[13px]">≈</span>, t: 'Estimado', d: 'Lo que calcula un modelo: compresor, tiempo, energía y costo. Siempre con su rango.' },
          ].map((x) => (
            <div key={x.t} className="flex gap-3 rounded-[18px] bg-fg/[0.04] p-3">
              <span className={`mt-0.5 flex h-6 w-6 items-center justify-center ${x.c}`}>{x.g}</span>
              <div>
                <div className={`text-[15px] font-semibold ${x.c}`}>{x.t}</div>
                <div className="mt-0.5 text-[13px] leading-snug text-fg2">{x.d}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-fg3">
          Para saber si el aire obedeció miramos la temperatura de salida: si baja varios grados por debajo de la habitación en pocos minutos, el compresor arrancó. Es una inferencia, no una confirmación.
        </p>
      </Sheet>
    </div>
  )
}

function EtaLine() {
  const { eta, ac, settings, demo, live } = useApp()
  const u = settings.unit
  if (!ac.power) return <p className="-mt-2 text-center text-[14px] text-fg3">Aire apagado · habitación a {T(live.room, u)}</p>
  if (ac.mode === 'fan') return <p className="-mt-2 text-center text-[14px] text-fg3">El ventilador no enfría: la habitación seguirá cerca de {T(live.room, u)}</p>
  if (demo.emptyHistory)
    return (
      <p className="-mt-2 flex items-center justify-center gap-1.5 text-center text-[13.5px] text-fg3">
        <span className="font-mono text-est">≈</span> Tiempo para llegar: disponible tras 3 noches de datos
      </p>
    )
  if (!eta) return null
  if (eta.reached) return <p className="-mt-2 text-center text-[14px] text-fg2">Objetivo alcanzado · el compresor se encenderá y apagará para mantenerlo</p>
  return (
    <div className="-mt-2 text-center">
      <div className="text-[15px] text-fg2">
        Llegará a {TT(ac.target, u)} en <span className="tnum font-semibold text-est">≈ {Math.round(eta.p50)} min</span>
      </div>
      <div className="tnum mt-0.5 font-mono text-[11px] text-fg3">
        rango {Math.round(eta.lo)}–{Math.round(eta.hi)} min · intervalo 80 %
      </div>
    </div>
  )
}

function Triad({ onWhy }: { onWhy: () => void }) {
  const s = useApp()
  const { ac, send, live, settings, demo } = s
  const u = settings.unit
  const diff =
    ac.power !== send.sent.power || ac.target !== send.sent.target || ac.mode !== send.sent.mode || ac.fan !== send.sent.fan || ac.turbo !== send.sent.turbo || ac.eco !== send.sent.eco || ac.sleep !== send.sent.sleep
  const sentAgo = send.at ? ago((s.clock - send.at) / 1000) : '—'
  const show = (a: Ac) => (a.power ? (a.mode === 'fan' ? 'Vent.' : TT(a.target, u)) : 'Off')

  let line: ReactNode
  const st = demo.offline ? 'offline' : send.status
  switch (st) {
    case 'offline':
      line = <span className="text-warn">Sin conexión · mostramos el último estado conocido</span>
      break
    case 'pending':
      line = <span className="text-fg2">Cambio pendiente · se envía al dejar de ajustar</span>
      break
    case 'sending':
      line = (
        <span className="flex items-center gap-2 text-ice">
          <Spinner /> Enviando por infrarrojo…
        </span>
      )
      break
    case 'sent':
      line = (
        <span className="flex items-center gap-2 text-fg2">
          <Icon name="check" size={15} className="text-ice" stroke={2.2} />
          Enviado. Verificando con la salida de aire…
        </span>
      )
      break
    case 'verified':
      line =
        send.via === 'remote' ? (
          <span className="flex items-center gap-2 text-fg2">
            <Icon name="remote" size={15} className="text-ice" /> Desde el control remoto físico · {sentAgo}
          </span>
        ) : send.sent.power && send.sent.mode !== 'fan' ? (
          <span className="flex items-center gap-2 text-fg2">
            <Icon name="check" size={15} className="text-ok" stroke={2.2} />
            Efecto detectado: salida a <span className="tnum text-cold">{T(live.outlet, u)}</span>
          </span>
        ) : (
          <span className="flex items-center gap-2 text-fg2">
            <Icon name="check" size={15} className="text-ok" stroke={2.2} />
            Efecto detectado: la salida dejó de enfriar
          </span>
        )
      break
    case 'unconfirmed':
      line = null
      break
    case 'error':
      line = null
      break
  }

  return (
    <Glass className="overflow-hidden">
      <div className="grid grid-cols-3">
        <Cell
          label="Pedido"
          glyph={<span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-dashed border-current" />}
          tone="text-fg"
          value={show(ac)}
          sub={diff ? 'sin enviar' : 'igual a enviado'}
          highlight={diff}
        />
        <Cell
          label="Enviado"
          glyph={<Icon name="ir" size={13} stroke={2} />}
          tone="text-ice"
          value={show(send.sent)}
          sub={send.status === 'sending' ? 'enviando…' : sentAgo}
          border
        />
        <Cell label="Medido" glyph={<span className="h-2.5 w-2.5 rounded-full bg-current" />} tone="text-warm" value={T(live.room, u)} sub={`habitación${live.stale ? ' · antiguo' : ''}`} border />
      </div>
      {st === 'unconfirmed' ? (
        <div className="border-t border-line bg-warn/[0.07] p-4">
          <div className="flex gap-2.5">
            <Icon name="alert" size={18} className="mt-0.5 text-warn" />
            <div>
              <div className="text-[14.5px] font-semibold text-warn">No detectamos efecto</div>
              <p className="mt-0.5 text-[13px] leading-snug text-fg2">
                Tras el envío, la salida de aire no bajó como esperábamos. Quizá el aire no recibió la señal (algo bloquea el emisor o el aire no tiene corriente).
              </p>
              <div className="mt-3 flex gap-2">
                <Btn size="sm" variant="primary" icon="refresh" onClick={() => s.transmit(send.via)}>
                  Reenviar
                </Btn>
                <Btn size="sm" icon="ir" onClick={() => s.setTab('device')}>
                  Probar infrarrojo
                </Btn>
              </div>
            </div>
          </div>
        </div>
      ) : st === 'error' ? (
        <div className="border-t border-line bg-bad/[0.07] p-4">
          <div className="flex gap-2.5">
            <Icon name="cloudOff" size={18} className="mt-0.5 text-bad" />
            <div>
              <div className="text-[14.5px] font-semibold text-bad">No se envió</div>
              <p className="mt-0.5 text-[13px] leading-snug text-fg2">No hay conexión con el servidor. Tu pedido se guardó; nada se emitió por infrarrojo.</p>
              <Btn size="sm" variant="primary" icon="refresh" className="mt-3" onClick={() => s.transmit(send.via)}>
                Reintentar envío
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <button type="button" onClick={onWhy} className="flex min-h-12 w-full items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-left text-[13.5px]">
          {line}
          <Icon name="info" size={17} className="shrink-0 text-fg3" />
        </button>
      )}
      {send.status === 'sent' && <div className="h-0.5 origin-left animate-[grow_4.2s_linear] bg-ice/60" />}
    </Glass>
  )
}

function Cell({
  label,
  glyph,
  tone,
  value,
  sub,
  border,
  highlight,
}: {
  label: string
  glyph: ReactNode
  tone: string
  value: string
  sub: string
  border?: boolean
  highlight?: boolean
}) {
  return (
    <div className={`relative px-3.5 py-3.5 ${border ? 'border-l border-line' : ''}`}>
      {highlight && <span className="pointer-events-none absolute inset-1.5 rounded-[18px] border border-dashed border-fg/30" />}
      <div className={`flex items-center gap-1.5 ${tone}`}>
        {glyph}
        <span className="label !text-current opacity-90">{label}</span>
      </div>
      <div className={`tnum mt-2 text-[26px] font-light leading-none tracking-tight ${tone}`}>{value}</div>
      <div className="mt-1.5 truncate text-[11.5px] text-fg3">{sub}</div>
    </div>
  )
}

