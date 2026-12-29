import { useState, type CSSProperties, type ReactNode } from 'react'
import Dial from '../components/Dial'
import Icon from '../components/Icon'
import { Btn, Glass, IconBtn, Row, SectionLabel, Segmented, Sheet, Spinner, Tile, Toggle } from '../components/ui'
import { ago, dur, hm, T, TT } from '../lib/format'
import { roundTimerHours, timerLabel, TIMER_MAX_MINUTES } from '../lib/timer'
import { cloudMode } from '../lib/cloud'
import { activeScene } from '../lib/scenes'
import { orderNote } from '../lib/triad'
import { LABEL_FAN, LABEL_MODE, useApp, type Ac, type Fan, type Mode } from '../store'

/** Velocidad que había antes de activar Turbo; se restaura al quitarlo. */
let fanBeforeTurbo: Fan = 'auto'

export default function Control() {
  const s = useApp()
  const { ac, update, settings, live, demo, limits } = s
  const [adv, setAdv] = useState(false)
  const [why, setWhy] = useState(false)
  const [limitHint, setLimitHint] = useState(false)
  const [customTimer, setCustomTimer] = useState(false)
  const [timerHours, setTimerHours] = useState('')
  const off = !s.canCommand
  const u = settings.unit
  const adapter = s.snapshot?.device.adapter
  const quietFan = adapter === 'lan' && ac.sleep
  // Sueño (en el aire real) y Silencioso fijan el ventilador al mínimo: mientras estén
  // activos no se muestra una velocidad que contradiga eso.
  const fanLock = !ac.power ? null : quietFan ? 'sleep' : ac.mute ? 'mute' : null
  const extras = s.snapshot?.device.capabilities.extras ?? []
  const supports = (key: string) => s.preview || extras.includes(key)
  const isLongtime = adapter === 'lan' && !s.preview
  const advancedCount = ['i_feel', 'display', 'mute', 'gentle_wind'].filter(supports).length
  const showPanelLightInExtras = isLongtime && supports('display') && advancedCount === 1
  const minimum = limits.minOn ? limits.min : 16

  const toggleExtra = (k: 'swingV' | 'swingH' | 'eco' | 'turbo' | 'sleep') => {
    const v = !ac[k]
    const p: Partial<Ac> = { [k]: v }
    // Turbo pone el ventilador en Alta, igual que el control físico: la app lo refleja.
    if (v && k === 'turbo') {
      fanBeforeTurbo = ac.fan === 'high' ? 'auto' : ac.fan
      Object.assign(p, { eco: false, sleep: false, mute: false, fan: 'high' })
    }
    // Al quitar Turbo vuelve la velocidad que había antes (o Auto si no se sabe).
    if (!v && k === 'turbo') p.fan = fanBeforeTurbo
    if (v && (k === 'eco' || k === 'sleep')) p.turbo = false
    if (v && adapter === 'lan') {
      if (k === 'eco') Object.assign(p, { target: Math.max(26, minimum), sleep: false })
      if (k === 'sleep') p.eco = false
    }
    update(p)
  }

  const sleepTarget = Math.max(25, minimum)
  const fastTarget = Math.max(18, minimum)
  const ecoTarget = Math.max(26, minimum)
  const scenes = [
    { id: 'sleep', name: 'Dormir', icon: 'moon', desc: `${TT(sleepTarget, u)} · ${supports('sleep') ? `Sueño · ${adapter === 'lan' ? 'Quiet' : 'Baja'}` : 'Baja'}`, note: 'Apaga 06:30', patch: { power: true, mode: 'cool', target: sleepTarget, fan: 'low', sleep: supports('sleep'), turbo: false, eco: false } },
    { id: 'fast', name: 'Enfriar rápido', icon: 'bolt', desc: `${TT(fastTarget, u)} · ${supports('turbo') ? 'Turbo' : 'Alta'}${s.preview ? ' · 20 min' : ''}`, note: 'Luego 24°', patch: { power: true, mode: 'cool', target: fastTarget, fan: 'high', turbo: supports('turbo'), eco: false, sleep: false } },
    { id: 'save', name: 'Ahorro', icon: 'leaf', desc: `${TT(ecoTarget, u)} · ${supports('eco') ? 'Eco · ' : ''}Auto`, note: '≈ −18 % (−12 a −23)', patch: { power: true, mode: 'cool', target: ecoTarget, fan: 'auto', eco: supports('eco'), turbo: false, sleep: false } },
    { id: 'air', name: 'Solo ventilar', icon: 'fan', desc: 'Ventilador · Media', note: 'Sin compresor', patch: { power: true, mode: 'fan', target: Math.max(ac.target, minimum), fan: 'med', turbo: false, eco: false } },
  ] as const

  const sceneOn = activeScene(ac, scenes)

  const timerOpts = [30, 60, 90, 120, 150]
  const timerEnd = s.send.sent.timerEnd
  const timerLeft = timerEnd === null ? 0 : Math.ceil((timerEnd - s.clock) / 60000)
  const timerChanging = (s.send.status === 'pending' || s.send.status === 'sending') && ac.timerEnd !== timerEnd
  const timerDisabled = off || !ac.power
  const customMinutes = roundTimerHours(timerHours)
  const applyTimer = (minutes: number) => {
    s.setTimerPick(minutes)
    update({ timerEnd: s.clock + minutes * 60000 }, { now: true })
    setCustomTimer(false)
  }

  return (
    <div className="space-y-6 px-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pt-2">
        <button type="button" onClick={() => s.setTab('device')} className="min-w-0 text-left">
          <div className="flex items-center gap-1.5 text-[13px]">
            {off ? (
              <span className="flex items-center gap-1.5 text-warn">
                <Icon name="wifiOff" size={14} /> {demo.offline ? 'Sin conexión' : 'Sincronizando'}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-fg3">
                <span className="relative flex h-1.5 w-1.5 text-ok">
                  <span className="anim-ping absolute inset-0 rounded-full bg-current" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-current" />
                </span>
                {s.preview ? 'Demostración' : s.snapshot?.device.adapter === 'simulated' ? 'Simulador' : 'En línea'} · {ago(live.fresh)}
              </span>
            )}
          </div>
          <h1 className="mt-0.5 truncate text-[28px] font-semibold leading-tight tracking-[-0.025em]">{settings.room}</h1>
        </button>
        <div className="flex shrink-0 items-center gap-4">
          <IconBtn icon="sliders" label="Ajustes" onClick={() => s.setTab('settings')} />
          <button
            type="button"
            aria-label={ac.power ? 'Apagar aire acondicionado' : 'Encender aire acondicionado'}
            aria-pressed={ac.power}
            disabled={off}
            onClick={() => update({ power: !ac.power, timerEnd: null }, { now: true })}
            className={`relative flex h-14 w-14 items-center justify-center rounded-full transition-all duration-300 active:scale-90 disabled:opacity-40 ${
              ac.power ? 'bg-accent text-onfg shadow-[0_0_0_6px_color-mix(in_oklab,var(--accent)_16%,transparent),0_12px_30px_-8px_color-mix(in_oklab,var(--accent)_70%,transparent)]' : 'glass text-fg'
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
              <div className="text-[16px] font-semibold">{demo.offline ? 'El dispositivo no responde' : 'Sincronizando el dispositivo'}</div>
              <p className="mt-1 text-[13.5px] leading-snug text-fg2">
                {demo.offline ? 'Los controles volverán al reconectarse.' : 'Los controles estarán disponibles cuando el equipo aplique su configuración.'}
              </p>
              <div className="mt-3 flex gap-2">
                <Btn size="sm" variant="primary" icon="refresh" onClick={() => s.setView('onboarding')}>
                  Revisar conexión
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
            onChange={(v) => update({ target: v }, { now: true })}
            onStep={(v) => update({ target: v }, { wait: 800 })}
            modeLabel={ac.power && s.send.via === 'sensor' ? 'Última temperatura conocida' : `${LABEL_MODE[ac.mode]} · ${quietFan ? 'Quiet' : ac.mute && ac.power ? 'Silencioso' : LABEL_FAN[ac.fan]}${ac.turbo ? ' · Turbo' : ac.eco ? ' · Eco' : ac.sleep ? ' · Sueño' : ''}`}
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
          <SectionLabel right={ac.mode === 'dry'
            ? <span className="text-[12px] text-fg3">En Seco el aire fija velocidad baja</span>
            : ac.turbo && ac.power
              ? <span className="flex items-center gap-1 text-[12px] font-medium text-warm"><Icon name="bolt" size={13} /> Alta por Turbo</span>
              : null}>Velocidad del ventilador</SectionLabel>
          {fanLock ? <Glass className="flex items-center gap-2 px-4 py-2 text-sm">
            <Icon name={fanLock === 'sleep' ? 'moon' : 'mute'} size={18} className="text-est" />
            {fanLock === 'sleep' ? 'Quiet' : 'Mínima'} <span className="text-fg2">· por {fanLock === 'sleep' ? 'Sueño' : 'Silencioso'}</span>
            <button type="button" disabled={off} onClick={() => update(fanLock === 'sleep' ? { sleep: false } : { mute: false })}
              className="ml-auto h-9 rounded-full px-3 text-xs font-medium text-fg2 ring-1 ring-inset ring-line active:scale-95 disabled:opacity-40">
              Quitar {fanLock === 'sleep' ? 'Sueño' : 'Silencioso'}
            </button>
          </Glass> : <Segmented<Fan>
            label="Velocidad del ventilador"
            value={ac.mode === 'dry' ? 'low' : ac.turbo ? 'high' : ac.fan}
            onChange={(f) => {
              // Elegir otra velocidad apaga Turbo (Turbo siempre va en Alta).
              if (ac.turbo && f !== 'high') {
                update({ fan: f, turbo: false })
                s.toast({ tone: 'info', title: 'Turbo desactivado', body: `Ventilador en ${LABEL_FAN[f]}.` })
              } else update({ fan: f })
            }}
            disabled={!ac.power || ac.mode === 'dry'}
            size="sm"
            options={(['auto', 'low', 'med', 'high'] as Fan[]).map((f) => ({ value: f, label: LABEL_FAN[f] }))}
          />}
        </section>

        <section>
          <SectionLabel right={!s.preview && extras.length === 0 ? <span className="text-xs text-fg3">Pendientes de validar</span> : undefined}>Extras</SectionLabel>
          <div className="grid grid-cols-3 gap-2.5">
            <Tile icon="swingV" label="Oscilar" sub="Vertical" active={ac.swingV} onClick={() => toggleExtra('swingV')} disabled={!supports('swing_vertical') || !ac.power} />
            {!isLongtime && <Tile icon="swingH" label="Oscilar" sub="Horizontal" active={ac.swingH} onClick={() => toggleExtra('swingH')} disabled={!supports('swing_horizontal') || !ac.power} />}
            <Tile icon="leaf" label="Eco" sub={ac.turbo ? 'Quita Turbo' : 'Menos consumo'} tone="ok" active={ac.eco} onClick={() => toggleExtra('eco')} disabled={!supports('eco') || !ac.power || ac.mode !== 'cool'} />
            <Tile icon="bolt" label="Turbo" sub={ac.eco || ac.sleep ? 'Quita Eco/Sueño' : adapter === 'lan' ? 'Ventilador en Alta' : 'Máx. potencia'} tone="warm" active={ac.turbo} onClick={() => toggleExtra('turbo')} disabled={!supports('turbo') || !ac.power || ac.mode !== 'cool'} />
            <Tile icon="moon" label="Sueño" sub={adapter === 'lan' ? 'Ventilador Quiet' : '+1° cada 2 h'} tone="est" active={ac.sleep} onClick={() => toggleExtra('sleep')} disabled={!supports('sleep') || !ac.power || (adapter === 'lan' && ac.mode !== 'cool')} />
            {showPanelLightInExtras && <Tile icon="bulb" label="Luz del panel" sub={ac.light ? 'Encendida' : 'Apagada'} active={ac.light} disabled={off} onClick={() => update({ light: !ac.light })} />}
            {!showPanelLightInExtras && (!isLongtime || advancedCount > 0) && <button
              type="button"
              onClick={() => setAdv(true)}
              className="flex min-h-[78px] flex-col items-start justify-between rounded-[22px] bg-fg/[0.04] p-3 text-left text-fg2 ring-1 ring-inset ring-line active:scale-[0.97]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fg/[0.07]">
                <Icon name="layers" size={17} />
              </span>
              <span className="mt-2 block">
                <span className="block text-[14px] font-medium leading-tight">Avanzado</span>
                <span className="mt-0.5 block text-[12px] leading-tight text-fg3">{isLongtime ? (advancedCount === 1 ? '1 función' : `${advancedCount} funciones`) : '5 funciones'}</span>
              </span>
            </button>}
          </div>
        </section>

        <section>
          <SectionLabel>Apagar en</SectionLabel>
          {timerEnd !== null && (
            <Glass className="mb-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-fg/[0.07] text-accent">
                <Icon name="timer" size={18} />
              </span>
              <div>
                <p className="text-sm font-medium leading-snug">Apagado a las <time className="tnum whitespace-nowrap">{hm(timerEnd)}</time></p>
                <p className="mt-0.5 text-xs text-fg2">{timerChanging
                  ? (ac.timerEnd === null ? 'Cancelando…' : 'Cambiando duración…')
                  : timerLeft > 0 ? `Tiempo restante · ${dur(timerLeft)}` : 'Esperando el envío de apagado'}</p>
              </div>
              <button type="button" aria-label="Cancelar temporizador" disabled={off || timerChanging}
                onClick={() => update({ timerEnd: null }, { now: true })}
                className="h-11 rounded-full px-2 text-xs font-medium text-fg2 hover:bg-fg/[0.06] disabled:opacity-40">
                Cancelar
              </button>
            </Glass>
          )}
          <div className="grid grid-cols-3 gap-2">
            {timerOpts.map((m) => {
              const active = timerLeft > 0 && s.timerPick === m
              return (
                <button
                  key={m}
                  type="button"
                  disabled={timerDisabled}
                  aria-pressed={active}
                  onClick={() => applyTimer(m)}
                  className={`tnum h-11 rounded-full text-[14px] font-medium transition active:scale-95 disabled:opacity-40 ${
                    active ? 'bg-fg text-onfg' : 'bg-fg/[0.06] text-fg2 ring-1 ring-inset ring-line'
                  }`}
                >
                  {timerLabel(m)}
                </button>
              )
            })}
            <button
              type="button"
              disabled={timerDisabled}
              aria-haspopup="dialog"
              onClick={() => setCustomTimer(true)}
              className="glass min-h-11 rounded-full px-1 text-xs font-medium text-fg2 transition active:scale-95 disabled:opacity-40"
            >
              Personalizado
            </button>
          </div>
          {timerEnd === null && timerChanging && <p role="status" className="mt-2 text-sm text-fg2">Programando apagado…</p>}
        </section>

        <section>
          <SectionLabel>Escenas</SectionLabel>
          <div className="grid grid-cols-2 gap-3">
            {scenes.map((sc) => {
              const on = sceneOn === sc.id
              const tone = { sleep: 'var(--est)', fast: 'var(--warm)', save: 'var(--ok)', air: 'var(--accent)' }[sc.id]
              return (
              <button
                key={sc.id}
                type="button"
                aria-pressed={on}
                disabled={off}
                style={on ? ({ '--aura': tone } as CSSProperties) : undefined}
                onClick={() => {
                  update(sc.patch as Partial<Ac>, { now: true, via: 'scene' })
                  s.toast({ tone: 'info', title: `Escena «${sc.name}»`, body: adapter === 'simulated' ? 'Enviando al simulador…' : 'Enviando por infrarrojo…' })
                }}
                className={`glass relative flex min-w-0 flex-col rounded-[22px] p-3.5 text-left transition-all duration-300 active:scale-[0.97] disabled:opacity-40 ${on ? 'aura' : ''}`}
              >
                {on && <span className="absolute right-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-semibold text-onfg" style={{ background: tone }}>Activa</span>}
                <span className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${on ? 'text-onfg' : 'bg-fg/[0.08] text-fg'}`}
                  style={on ? { background: tone } : undefined}>
                  <Icon name={sc.icon} size={18} />
                </span>
                <span className="mt-2.5 text-sm font-semibold leading-snug">{sc.name}</span>
                <span className="mt-1 text-[12.5px] leading-snug text-fg2">{sc.desc}</span>
                {s.preview && <span className={`mt-auto pt-2 text-xs ${sc.id === 'save' ? 'text-est' : 'text-fg3'}`}>{sc.note}</span>}
              </button>
              )
            })}
          </div>
        </section>
      </div>

      <Sheet open={customTimer} onClose={() => setCustomTimer(false)} title="Temporizador personalizado">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (customMinutes !== null && !timerDisabled) applyTimer(customMinutes)
          }}
        >
          <label className="block">
            <span className="label mb-2 block">Duración en horas</span>
            <input
              inputMode="decimal"
              value={timerHours}
              onChange={(event) => setTimerHours(event.target.value)}
              placeholder="2,5"
              aria-describedby="custom-timer-duration"
              className="glass h-12 w-full rounded-[16px] px-4 text-base"
            />
          </label>
          <p id="custom-timer-duration" className="text-sm text-fg2" aria-live="polite">
            {customMinutes === null
              ? `De 30 min a ${timerLabel(TIMER_MAX_MINUTES)}, en pasos de 30 min.`
              : `Se apagará en ${timerLabel(customMinutes)}.`}
          </p>
          <Btn type="submit" variant="primary" disabled={customMinutes === null || timerDisabled} className="w-full">
            Activar temporizador
          </Btn>
        </form>
      </Sheet>

      <Sheet open={adv && !showPanelLightInExtras} onClose={() => setAdv(false)} title="Funciones avanzadas" expandable>
        {!s.preview && extras.length === 0 && <p className="mb-3 text-sm text-fg2">Estas funciones están pendientes de validar con tu aire.</p>}
        <Glass className="overflow-hidden">
          {(!isLongtime || supports('i_feel')) && <Row icon="person" title="I Feel" sub="Usa el sensor del control remoto" right={<Toggle label="I Feel" checked={ac.ifeel} disabled={off || !supports('i_feel')} onChange={(v) => update({ ifeel: v })} />} />}
          {(!isLongtime || supports('display')) && <Row icon="bulb" title="Luz del panel" sub="Apágala para dormir a oscuras" right={<Toggle label="Luz del panel" checked={ac.light} disabled={off || !supports('display')} onChange={(v) => update({ light: v })} />} last={isLongtime && !supports('mute') && !supports('gentle_wind')} />}
          {(!isLongtime || supports('mute')) && <Row icon="mute" title="Ventilador silencioso" sub="Reduce la velocidad al mínimo (Mute)" right={<Toggle label="Ventilador silencioso" checked={ac.mute} disabled={off || !supports('mute')} onChange={(v) => update(v ? { mute: true, turbo: false } : { mute: false })} />} last={isLongtime && !supports('gentle_wind')} />}
          {(!isLongtime || supports('gentle_wind')) && <Row icon="feather" title="Viento suave" sub="Flujo indirecto" right={<Toggle label="Viento suave" checked={ac.gentle} disabled={off || !supports('gentle_wind')} onChange={(v) => update({ gentle: v })} />} last={s.preview || isLongtime} />}
          {!s.preview && !isLongtime && <Row icon="shower" title="Autolimpieza" sub="Disponible en la vista de demostración" last />}
        </Glass>
        {s.preview && <Glass className="mt-3 p-4">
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
        </Glass>}
      </Sheet>

      <Sheet open={why} onClose={() => setWhy(false)} title="Cómo sabemos lo que pasa" expandable>
        <p className="text-[14px] leading-relaxed text-fg2">
          El infrarrojo es de una sola vía: el aire nunca responde. Por eso separamos tres capas y nunca las mezclamos.
        </p>
        <div className="mt-4 space-y-3">
          {[
            { c: 'text-fg', g: <span className="h-3 w-3 rounded-full border-[1.5px] border-dashed border-current" />, t: 'Pedido', d: 'Lo que elegiste en la app. Puede no haberse enviado todavía. Si después usas el control físico, el aire obedece al control y aquí lo verás como «cambiado con el control».' },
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
  const { eta, ac, settings, demo, live, snapshot } = useApp()
  if (snapshot?.device.sensors?.length === 0) return null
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
      <div className="tnum mt-1 text-[13px] text-fg3">
        Entre {Math.round(eta.lo)} y {Math.round(eta.hi)} min
      </div>
    </div>
  )
}

function Triad({ onWhy }: { onWhy: () => void }) {
  const s = useApp()
  const { send, live, settings, demo } = s
  const u = settings.unit
  const note = orderNote(s.desired, send.sent, send.via)
  const sentAgo = send.at ? ago((s.clock - send.at) / 1000) : '—'
  const detected = send.via === 'sensor'
  const show = (a: Ac) => (a.power ? (a.mode === 'fan' ? 'Vent.' : TT(a.target, u)) : 'Apagado')

  let line: ReactNode
  const settled = ['idle', 'reported', 'verified', 'unconfirmed'].includes(send.status)
  const st = demo.offline ? 'offline' : detected && settled ? 'detected' : send.status
  switch (st) {
    case 'offline': {
      const lastSeen = s.snapshot?.device.last_seen_at
      line = <span className="text-warn">{cloudMode && lastSeen
        ? `Último contacto con el equipo a las ${hm(Date.parse(lastSeen))}`
        : 'Sin conexión · mostramos el último estado conocido'}</span>
      break
    }
    case 'detected':
      line = <span className="text-fg2">{send.sent.power
        ? 'Encendido según la sonda. Elige una temperatura para fijarla.'
        : 'Apagado según la sonda: dejó de enfriar.'}</span>
      break
    case 'pending':
      line = <span className="text-fg2">Cambio pendiente · se envía al dejar de ajustar</span>
      break
    case 'sending':
      line = (
        <span className="flex items-center gap-2 text-ice">
          <Spinner /> {cloudMode ? 'Esperando la transmisión del equipo…' : 'Enviando por infrarrojo…'}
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
    case 'reported':
      line = <span className="text-fg2">{cloudMode
        ? 'El equipo transmitió la orden por infrarrojo'
        : 'Enviado · sin comprobación térmica para este cambio'}</span>
      break
    case 'idle':
      line = <span className="text-fg2">{send.via === 'remote' ? `Desde el control físico · ${sentAgo}` : 'Cómo sabemos lo que pasa'}</span>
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
          value={s.desired ? show(s.desired) : '—'}
          sub={note}
          highlight={!!s.desired && note !== 'igual a enviado'}
        />
        <Cell
          label={detected ? 'Detectado' : 'Enviado'}
          glyph={<Icon name={detected ? 'thermo' : 'ir'} size={13} stroke={2} />}
          tone="text-ice"
          value={!send.at ? '—' : detected && send.sent.power ? 'Frío' : show(send.sent)}
          sub={send.status === 'sending' ? 'enviando…' : sentAgo}
          border
        />
        <Cell label="Medido" glyph={<span className="h-2.5 w-2.5 rounded-full bg-current" />} tone="text-warm" value={T(live.room, u)} sub={!s.hasReading ? 'sin lectura' : live.stale ? 'última lectura' : 'habitación'} border />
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
              <p className="mt-0.5 text-[13px] leading-snug text-fg2">El dispositivo no reportó una emisión. Puedes volver a intentar.</p>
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

