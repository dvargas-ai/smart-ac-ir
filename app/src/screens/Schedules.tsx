import { useState } from 'react'
import Icon from '../components/Icon'
import { Btn, Glass, LargeTitle, Row, SectionLabel, Segmented, Sheet, Stepper, Toggle } from '../components/ui'
import { DAYS_NAME, dur, hm, TT } from '../lib/format'
import { LABEL_FAN, LABEL_MODE, nextRun, useApp, type Fan, type Mode, type Rule } from '../store'
import { cloudMode } from '../lib/cloud'
import { daysText, groupRoutines, offIsNextDay, routineDays, routineSpan, shiftDays, type Routine } from '../lib/routines'

const ORDER = [1, 2, 3, 4, 5, 6, 0]
const LETTER = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
/** El ESP32 guarda hasta 8 horarios: 4 rutinas con encendido y apagado. */
const MAX_RULES = 8

export default function Schedules() {
  const s = useApp()
  const { rules, setRules, limits, setLimits, settings, clock, demo } = s
  const u = settings.unit
  const [edit, setEdit] = useState<Routine | null>(null)
  const routines = groupRoutines(rules)
  const off = demo.offline
  const canSchedule = s.preview || cloudMode || s.snapshot?.device.adapter !== 'lan'
  const configuration = s.snapshot?.configuration

  const upcoming = rules
    .filter((r) => r.enabled)
    .map((r) => ({ r, at: s.preview ? nextRun(r, clock) : r.nextAt ?? nextRun(r, clock) }))
    .filter((x) => x.at !== null)
    .sort((a, b) => a.at! - b.at!)
  const next = upcoming[0]
  const dayWord = (t: number) => {
    const a = new Date(clock)
    const b = new Date(t)
    const diff = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86400000)
    return diff === 0 ? 'hoy' : diff === 1 ? 'mañana' : DAYS_NAME[b.getDay()]
  }

  // Guarda una rutina: reemplaza sus horarios viejos por los nuevos (encender y/o apagar).
  const save = (old: Routine, next: Rule[]) => {
    const oldIds = [old.on?.id, old.off?.id].filter(Boolean)
    setRules((rs) => {
      const kept = rs.filter((x) => !oldIds.includes(x.id) || next.some((n) => n.id === x.id))
      return [...kept.map((x) => next.find((n) => n.id === x.id) ?? x), ...next.filter((n) => !rs.some((x) => x.id === n.id))]
    })
    setEdit(null)
    if (s.preview) s.toast({ tone: 'ok', title: 'Rutina guardada en el dispositivo', body: 'Funcionará aunque tu teléfono esté apagado.' })
  }
  const remove = (g: Routine) => {
    setRules((rs) => rs.filter((x) => x.id !== g.on?.id && x.id !== g.off?.id))
    setEdit(null)
  }
  const newRoutine = (): Routine => {
    let name = 'Mi rutina'
    for (let i = 2; routines.some((g) => g.name === name); i++) name = `Mi rutina ${i}`
    return { key: 'new', name }
  }

  return (
    <div className="space-y-6 px-5">
      <LargeTitle
        title="Horarios"
        sub={canSchedule ? 'Se ejecutan en el dispositivo' : undefined}
        right={canSchedule &&
          <button
            type="button"
            aria-label="Nueva rutina"
            disabled={off || rules.length >= MAX_RULES}
            onClick={() => setEdit(newRoutine())}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-fg text-onfg active:scale-95 disabled:opacity-40"
          >
            <Icon name="plus" size={20} stroke={2.2} />
          </button>
        }
      />

      {canSchedule ? <>
      <Glass className="overflow-hidden p-5">
        <div className="flex items-center justify-between">
          <span className="label">Próxima ejecución</span>
          {off || (!s.preview && configuration?.sync_status !== 'applied') ? (
            <span className="flex items-center gap-1 text-[12px] text-warn">
              <Icon name="wifiOff" size={13} /> sin sincronizar
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[12px] text-fg3">
              <Icon name="check" size={13} className="text-ok" stroke={2.2} /> sincronizado
            </span>
          )}
        </div>
        {next ? (
          <>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="tnum text-[54px] font-[200] leading-none tracking-[-0.04em]">{next.r.time}</span>
              <span className="text-[16px] text-fg2">{dayWord(next.at!)}</span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-[14.5px]">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full ${next.r.action === 'on' ? 'bg-ice text-onfg' : 'bg-fg/10 text-fg'}`}>
                <Icon name="power" size={13} stroke={2.4} />
              </span>
              {next.r.action === 'on' ? `Encender · ${TT(next.r.target, u)} · ${LABEL_MODE[next.r.mode]}` : 'Apagar el aire'}
              <span className="text-fg3">· en {dur((next.at! - clock) / 60000)}</span>
            </div>
          </>
        ) : (
          <div className="mt-3 text-[16px] text-fg2">{rules.some(r => r.enabled)
            ? 'Consulta la hora de cada regla en la lista' : 'No hay horarios activos'}</div>
        )}
        <div className="mt-4 flex gap-2.5 rounded-[18px] bg-fg/[0.05] p-3 text-[12.5px] leading-snug text-fg2">
          <Icon name="puck" size={18} className="mt-0.5 shrink-0 text-ice" />
          Se guardan en el equipo: funcionan aunque tu teléfono o el internet estén apagados.
        </div>
      </Glass>

      <section>
        <SectionLabel right={<span className="text-[12px] text-fg3">{routines.length} {routines.length === 1 ? 'rutina' : 'rutinas'} · {rules.length} de {MAX_RULES} horarios</span>}>Rutinas</SectionLabel>
        <div className="space-y-2.5">
          {routines.length === 0 && <Glass className="p-4 text-sm text-fg2">Crea una rutina con el botón +: elige a qué hora encender, a qué hora apagar y qué días.</Glass>}
          {routines.map((g) => {
            const enabled = Boolean(g.on?.enabled || g.off?.enabled)
            const times = [g.on, g.off].filter(Boolean).map((r) => (r!.enabled ? (s.preview ? nextRun(r!, clock) : r!.nextAt ?? nextRun(r!, clock)) : null)).filter((t): t is number => t !== null)
            const at = times.length ? Math.min(...times) : null
            const nextDay = g.on && g.off && offIsNextDay(g.on.time, g.off.time)
            const span = g.on && g.off ? routineSpan(g.on.time, g.off.time) : null
            const slot = (r: Rule | undefined, kind: 'on' | 'off') => (
              <div className={`min-w-0 ${r ? '' : 'opacity-40'}`}>
                <div className={`flex items-center gap-1 text-[12px] font-medium ${kind === 'on' ? 'text-ice' : 'text-fg2'}`}>
                  <Icon name="power" size={12} stroke={2.4} />{kind === 'on' ? 'Enciende' : 'Apaga'}
                </div>
                <div className="tnum mt-0.5 text-[30px] font-light leading-none tracking-[-0.03em]">{r ? r.time : '--:--'}</div>
                <div className="mt-1 h-4 truncate text-[11.5px] text-fg3">{r ? (kind === 'off' && nextDay ? 'día siguiente' : '') : kind === 'on' ? 'no enciende' : 'no se apaga sola'}</div>
              </div>
            )
            return (
              <Glass key={g.key} className={`transition-opacity ${enabled ? '' : 'opacity-60'}`}>
                <div className="flex items-center gap-3 px-4 pt-4">
                  <button type="button" disabled={off} onClick={() => setEdit(g)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-[16px] font-medium">{g.name}</div>
                    <div className="truncate text-[12.5px] text-fg3">{daysText(routineDays(g))}</div>
                  </button>
                  <Toggle label={`Activar ${g.name}`} checked={enabled} disabled={off} onChange={(v) => setRules((rs) => rs.map((x) => (x.id === g.on?.id || x.id === g.off?.id ? { ...x, enabled: v } : x)))} />
                </div>
                <button type="button" disabled={off} onClick={() => setEdit(g)} aria-label={`Editar ${g.name}`} className="block w-full px-4 pb-4 pt-3 text-left">
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-[18px] bg-fg/[0.05] px-3.5 py-3">
                    {slot(g.on, 'on')}
                    <div className="flex flex-col items-center gap-1 text-fg3">
                      <Icon name="chevR" size={16} />
                      {span !== null && <span className="whitespace-nowrap text-[11px]">{dur(span)}</span>}
                    </div>
                    <div className="justify-self-end text-right [&>div>div:first-child]:justify-end">{slot(g.off, 'off')}</div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-3 px-1 text-[12.5px]">
                    <span className="truncate text-fg2">
                      {g.on ? `${TT(g.on.target, u)} · ${LABEL_MODE[g.on.mode]} · ${LABEL_FAN[g.on.fan]}${g.on.sleep ? ' · Sueño' : ''}${g.on.eco ? ' · Eco' : ''}` : 'Solo apaga el aire'}
                    </span>
                    <span className="shrink-0 text-fg3">{at ? `Próxima: ${dayWord(at)} ${hm(at)}` : enabled ? '' : 'Desactivada'}</span>
                  </div>
                </button>
              </Glass>
            )
          })}
        </div>
      </section>
      </> : <Glass className="p-5">
        <p className="text-sm text-fg2">Los horarios estarán disponibles cuando el ESP32 pueda guardar y ejecutar las rutinas.</p>
      </Glass>}

      <section>
        <SectionLabel>Límites de seguridad</SectionLabel>
        <Glass className="overflow-hidden">
          <Row
            icon="shield"
            tone="text-ice"
            title="Temperatura mínima"
            sub={canSchedule ? 'La app, las escenas y los horarios no bajarán de aquí' : 'Temperatura mínima para órdenes desde Brisa'}
            right={<Toggle label="Temperatura mínima" checked={limits.minOn} disabled={off} onChange={(v) => setLimits({ ...limits, minOn: v })} />}
          />
          {limits.minOn && (
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <span className="text-[14px] text-fg2">Mínimo</span>
              <Stepper label="temperatura mínima" disabled={off} value={TT(limits.min, u)} onDec={() => setLimits({ ...limits, min: Math.max(16, limits.min - 1) })} onInc={() => setLimits({ ...limits, min: Math.min(26, limits.min + 1) })} />
            </div>
          )}
          <Row
            icon="timer"
            tone="text-ice"
            title="Apagado automático"
            sub={limits.autoOffOn ? 'Por si te olvidas de apagarlo · también corta las rutinas' : 'Desactivado: solo apagan tus rutinas y el temporizador'}
            right={<Toggle label="Apagado automático" checked={limits.autoOffOn} disabled={off} onChange={(v) => setLimits({ ...limits, autoOffOn: v })} />}
            last={!limits.autoOffOn}
          />
          {limits.autoOffOn && (
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-[14px] text-fg2">Después de</span>
              <Stepper label="horas" disabled={off} value={`${limits.hours} h`} onDec={() => setLimits({ ...limits, hours: Math.max(1, limits.hours - 1) })} onInc={() => setLimits({ ...limits, hours: Math.min(24, limits.hours + 1) })} />
            </div>
          )}
        </Glass>
        {canSchedule && <p className="mt-2.5 px-1 text-[12.5px] leading-snug text-fg3">
          Ojo: el apagado automático cuenta desde que se enciende y manda sobre las rutinas. Si una rutina dura más (por ejemplo 21:00 → 03:00), súbelo por encima de esas horas o desactívalo. El control remoto físico no se puede bloquear.
        </p>}
      </section>

      {edit && <RoutineEditor routine={edit} others={routines.filter((g) => g.key !== edit.key)} freeSlots={MAX_RULES - rules.length + (edit.on ? 1 : 0) + (edit.off ? 1 : 0)}
        onClose={() => setEdit(null)} onSave={(next) => save(edit, next)} onDelete={() => remove(edit)} isNew={!edit.on && !edit.off} />}
    </div>
  )
}

function RoutineEditor({ routine, others, freeSlots, onClose, onSave, onDelete, isNew }: {
  routine: Routine; others: Routine[]; freeSlots: number; onClose: () => void; onSave: (rules: Rule[]) => void; onDelete: () => void; isNew: boolean
}) {
  const { settings, limits } = useApp()
  const minT = limits.minOn ? limits.min : 16
  const base = routine.on ?? routine.off
  const [name, setName] = useState(routine.name)
  const [days, setDays] = useState<number[]>(routineDays(routine).length ? routineDays(routine) : [1, 2, 3, 4, 5])
  const [useOn, setUseOn] = useState(isNew || Boolean(routine.on))
  const [useOff, setUseOff] = useState(isNew || Boolean(routine.off))
  const [onTime, setOnTime] = useState(routine.on?.time ?? '21:00')
  const [offTime, setOffTime] = useState(routine.off?.time ?? '06:30')
  const [cfg, setCfg] = useState({
    target: Math.max(minT, routine.on?.target ?? 24), mode: routine.on?.mode ?? ('cool' as Mode), fan: routine.on?.fan ?? ('auto' as Fan),
    sleep: routine.on?.sleep ?? false, eco: routine.on?.eco ?? false,
  })
  const [changedDay, setChangedDay] = useState<number | null>(null)
  const set = (p: Partial<typeof cfg>) => setCfg((x) => ({ ...x, ...p }))
  const nextDay = useOn && useOff && offIsNextDay(onTime, offTime)
  const lasts = useOn && useOff ? routineSpan(onTime, offTime) : null
  const cutShort = lasts !== null && limits.autoOffOn && lasts > limits.hours * 60
  const trimmed = name.trim()
  const duplicate = others.some((g) => g.name === trimmed)
  const needed = Number(useOn) + Number(useOff)
  const problem = !trimmed ? 'Ponle un nombre a la rutina'
    : duplicate ? 'Ya tienes una rutina con ese nombre'
    : needed === 0 ? 'Activa al menos encender o apagar'
    : days.length === 0 ? 'Elige al menos un día'
    : needed > freeSlots ? 'El equipo guarda hasta 8 horarios: borra o simplifica otra rutina'
    : null

  const build = (): Rule[] => {
    const enabled = base?.enabled ?? true
    const out: Rule[] = []
    if (useOn) out.push({ ...(routine.on ?? {}), id: routine.on?.id ?? `r${Date.now()}on`, name: trimmed, time: onTime, days, action: 'on', ...cfg, enabled })
    // Si se apaga después de medianoche, el apagado corre al día siguiente.
    if (useOff) out.push({ ...(routine.off ?? {}), id: routine.off?.id ?? `r${Date.now()}off`, name: trimmed, time: offTime,
      days: nextDay ? shiftDays(days, 1) : days, action: 'off', target: cfg.target, mode: cfg.mode, fan: cfg.fan, sleep: false, eco: false, enabled })
    return out
  }

  const timeInput = (value: string, onChange: (v: string) => void, label: string) => (
    <input type="time" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}
      className="glass tnum h-16 w-full rounded-[20px] px-3 text-center text-[34px] font-[200] tracking-tight outline-none focus:ring-2 focus:ring-ice/60 [&::-webkit-calendar-picker-indicator]:opacity-50" />
  )

  return (
    <Sheet
      open
      expandable
      onClose={onClose}
      title={isNew ? 'Nueva rutina' : 'Editar rutina'}
      footer={
        <div className="space-y-2">
          {problem && <p role="status" className="px-1 text-center text-[12.5px] text-warn">{problem}</p>}
          <div className="flex gap-2">
            {!isNew && <Btn variant="danger" icon="trash" onClick={onDelete} className="w-14 !px-0" />}
            <Btn variant="primary" className="flex-1" onClick={() => onSave(build())} disabled={Boolean(problem)}>
              Guardar en el dispositivo
            </Btn>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <label className="block">
          <span className="label mb-2 block px-1">Nombre</span>
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="glass h-12 w-full rounded-[16px] px-4 text-[16px] outline-none focus:ring-2 focus:ring-ice/60" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className={`label ${useOn ? 'text-ice' : ''}`}>Encender</span>
              <Toggle label="Encender" checked={useOn} onChange={setUseOn} />
            </div>
            <div className={useOn ? '' : 'pointer-events-none opacity-35'}>{timeInput(onTime, setOnTime, 'Hora de encender')}</div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="label">Apagar</span>
              <Toggle label="Apagar" checked={useOff} onChange={setUseOff} />
            </div>
            <div className={useOff ? '' : 'pointer-events-none opacity-35'}>{timeInput(offTime, setOffTime, 'Hora de apagar')}</div>
          </div>
        </div>
        {useOn && useOff && <p className="-mt-2 rounded-[14px] bg-fg/[0.05] px-3 py-2 text-[12.5px] leading-snug text-fg2">
          Enciende a las {onTime} y se apaga a las {offTime}{nextDay ? ' del día siguiente' : ''}. Dura {dur(lasts!)}.
        </p>}
        {cutShort && <p role="alert" className="-mt-2 rounded-[14px] bg-warn/10 px-3 py-2 text-[12.5px] leading-snug text-warn">
          Esta rutina dura {Math.floor(lasts! / 60)} h{lasts! % 60 ? ` ${lasts! % 60} min` : ''}, pero el apagado automático está en {limits.hours} h: el aire se apagaría antes. Cámbialo en Límites de seguridad.
        </p>}

        <div>
          <span className="label mb-2 block px-1">Días</span>
          <div className="grid grid-cols-7 gap-1">
            {ORDER.map((d) => {
              const on = days.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={DAYS_NAME[d]}
                  onClick={() => {
                    setChangedDay(d)
                    setDays(on ? days.filter((x) => x !== d) : [...days, d])
                  }}
                  className={`relative flex h-11 w-full max-w-11 items-center justify-center justify-self-center rounded-full text-[14px] font-medium transition active:scale-90 ${on ? 'bg-fg text-onfg' : 'bg-fg/[0.06] text-fg2 ring-1 ring-inset ring-line'}`}
                >
                  {changedDay === d && <span key={String(on)} aria-hidden className="liquid-sweep" />}
                  <span className="relative">{LETTER[d]}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-2 px-1 text-[12.5px] text-fg3">{days.length ? `${daysText(days)}${useOn ? ' · días en que enciende' : ''}` : 'Elige al menos un día'}</div>
        </div>

        {useOn && (
          <div>
            <span className="label mb-2 block px-1">Al encender</span>
            <Glass className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-4 py-2">
                <span className="text-[15px]">Temperatura</span>
                <Stepper liquid label="temperatura" value={TT(cfg.target, settings.unit)} onDec={() => set({ target: Math.max(minT, cfg.target - 1) })} onInc={() => set({ target: Math.min(31, cfg.target + 1) })} />
              </div>
              <div className="space-y-3 border-b border-line p-4">
                <Segmented<Mode> label="Modo" size="sm" value={cfg.mode} onChange={(v) => set({ mode: v, ...(v !== 'cool' ? { eco: false, sleep: false } : {}) })} options={(['cool', 'dry', 'fan'] as Mode[]).map((m) => ({ value: m, label: LABEL_MODE[m] }))} />
                <Segmented<Fan> label="Ventilador" size="sm" value={cfg.fan} onChange={(v) => set({ fan: v })} options={(['auto', 'low', 'med', 'high'] as Fan[]).map((fan) => ({ value: fan, label: LABEL_FAN[fan] }))} />
              </div>
              <Row icon="moon" title="Sueño" right={<Toggle liquid label="Sueño" checked={cfg.sleep} disabled={cfg.mode !== 'cool'} onChange={(v) => set({ sleep: v, ...(v ? { eco: false } : {}) })} />} />
              <Row icon="leaf" title="Eco" right={<Toggle liquid label="Eco" checked={cfg.eco} disabled={cfg.mode !== 'cool'} onChange={(v) => set({ eco: v, ...(v ? { sleep: false } : {}) })} />} last />
            </Glass>
          </div>
        )}
      </div>
    </Sheet>
  )
}
