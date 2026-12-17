import { useState } from 'react'
import Icon from '../components/Icon'
import { Btn, Glass, LargeTitle, Row, SectionLabel, Segmented, Sheet, Stepper, Toggle } from '../components/ui'
import { DAYS_NAME, dur, hm, TT } from '../lib/format'
import { LABEL_FAN, LABEL_MODE, nextRun, useApp, type Fan, type Mode, type Rule } from '../store'

const ORDER = [1, 2, 3, 4, 5, 6, 0]
const LETTER = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

function daysText(d: number[]) {
  if (d.length === 7) return 'Todos los días'
  if (d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x))) return 'Lunes a viernes'
  if (d.length === 2 && d.includes(0) && d.includes(6)) return 'Fines de semana'
  return ORDER.filter((x) => d.includes(x)).map((x) => DAYS_NAME[x]).join(', ')
}

export default function Schedules() {
  const s = useApp()
  const { rules, setRules, limits, setLimits, settings, clock, demo } = s
  const u = settings.unit
  const [edit, setEdit] = useState<Rule | null>(null)
  const off = demo.offline

  const upcoming = rules
    .filter((r) => r.enabled)
    .map((r) => ({ r, at: nextRun(r, clock) }))
    .filter((x) => x.at !== null)
    .sort((a, b) => a.at! - b.at!)
  const next = upcoming[0]
  const dayWord = (t: number) => {
    const a = new Date(clock)
    const b = new Date(t)
    const diff = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86400000)
    return diff === 0 ? 'hoy' : diff === 1 ? 'mañana' : DAYS_NAME[b.getDay()]
  }

  const save = (r: Rule) => {
    setRules((rs) => (rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [...rs, r]))
    setEdit(null)
    s.toast({ tone: 'ok', title: 'Horario guardado en el dispositivo', body: 'Funcionará aunque tu teléfono esté apagado.' })
  }

  return (
    <div className="space-y-6 px-5">
      <LargeTitle
        title="Horarios"
        sub="Se ejecutan en el dispositivo"
        right={
          <button
            type="button"
            aria-label="Nuevo horario"
            disabled={off}
            onClick={() =>
              setEdit({ id: `r${Date.now()}`, name: 'Nuevo horario', time: '21:00', days: [1, 2, 3, 4, 5], action: 'on', target: 24, mode: 'cool', fan: 'auto', sleep: false, eco: false, enabled: true })
            }
            className="flex h-11 w-11 items-center justify-center rounded-full bg-fg text-onfg active:scale-95 disabled:opacity-40"
          >
            <Icon name="plus" size={20} stroke={2.2} />
          </button>
        }
      />

      {/* Next run hero */}
      <Glass className="overflow-hidden p-5">
        <div className="flex items-center justify-between">
          <span className="label">Próxima ejecución</span>
          {off ? (
            <span className="flex items-center gap-1 text-[12px] text-warn">
              <Icon name="wifiOff" size={13} /> sin sincronizar
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[12px] text-fg3">
              <Icon name="check" size={13} className="text-ok" stroke={2.2} /> sincronizado hace 2 min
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
          <div className="mt-3 text-[16px] text-fg2">No hay horarios activos</div>
        )}
        <div className="mt-4 flex gap-2.5 rounded-[18px] bg-fg/[0.05] p-3 text-[12.5px] leading-snug text-fg2">
          <Icon name="puck" size={18} className="mt-0.5 shrink-0 text-ice" />
          Los horarios viven en el dispositivo: funcionan aunque tu teléfono, el internet o el servidor estén apagados. Solo necesita corriente.
        </div>
      </Glass>

      <section>
        <SectionLabel right={<span className="text-[12px] text-fg3">{rules.filter((r) => r.enabled).length} de {rules.length} activos</span>}>Reglas</SectionLabel>
        <div className="space-y-2.5">
          {rules.map((r) => {
            const at = r.enabled ? nextRun(r, clock) : null
            return (
              <Glass key={r.id} className={`transition-opacity ${r.enabled ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-3 p-4">
                  <button type="button" disabled={off} onClick={() => setEdit(r)} className="min-w-0 flex-1 text-left">
                    <div className="flex items-baseline gap-2.5">
                      <span className="tnum text-[30px] font-light leading-none tracking-[-0.03em]">{r.time}</span>
                      <span className={`text-[13px] font-medium ${r.action === 'on' ? 'text-ice' : 'text-fg2'}`}>{r.action === 'on' ? 'Encender' : 'Apagar'}</span>
                    </div>
                    <div className="mt-1.5 truncate text-[14px]">{r.name}</div>
                    <div className="mt-0.5 truncate text-[12.5px] text-fg3">
                      {r.action === 'on' ? `${TT(r.target, u)} · ${LABEL_MODE[r.mode]} · ${LABEL_FAN[r.fan]}${r.sleep ? ' · Sueño' : ''}${r.eco ? ' · Eco' : ''}` : 'Apaga sin importar el estado'}
                    </div>
                  </button>
                  <Toggle label={`Activar ${r.name}`} checked={r.enabled} disabled={off} onChange={(v) => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, enabled: v } : x)))} />
                </div>
                <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
                  <div className="flex gap-1">
                    {ORDER.map((d) => (
                      <span key={d} className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10.5px] ${r.days.includes(d) ? 'bg-fg/12 text-fg' : 'text-fg3/70'}`}>
                        {LETTER[d]}
                      </span>
                    ))}
                  </div>
                  <span className="text-[12px] text-fg3">{at ? `${dayWord(at)} ${hm(at)}` : 'desactivado'}</span>
                </div>
              </Glass>
            )
          })}
        </div>
      </section>

      <section>
        <SectionLabel>Límites de seguridad</SectionLabel>
        <Glass className="overflow-hidden">
          <Row
            icon="shield"
            tone="text-ice"
            title="Temperatura mínima"
            sub="La app, las escenas y los horarios no bajarán de aquí"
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
            sub="Si el aire lleva encendido sin pausa"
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
        <p className="mt-2.5 px-1 text-[12.5px] leading-snug text-fg3">
          El control remoto físico no se puede bloquear: si alguien elige 18 °C con él, lo registramos y el apagado automático igual aplica.
        </p>
      </section>

      {edit && <RuleEditor rule={edit} onClose={() => setEdit(null)} onSave={save} onDelete={() => { setRules((rs) => rs.filter((x) => x.id !== edit.id)); setEdit(null) }} isNew={!rules.some((x) => x.id === edit.id)} />}
    </div>
  )
}

function RuleEditor({ rule, onClose, onSave, onDelete, isNew }: { rule: Rule; onClose: () => void; onSave: (r: Rule) => void; onDelete: () => void; isNew: boolean }) {
  const { settings, limits } = useApp()
  const [r, setR] = useState(rule)
  const set = (p: Partial<Rule>) => setR((x) => ({ ...x, ...p }))
  const minT = limits.minOn ? limits.min : 16
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Nuevo horario' : 'Editar horario'}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Btn variant="danger" icon="trash" onClick={onDelete} className="w-14 !px-0" />
          )}
          <Btn variant="primary" className="flex-1" onClick={() => onSave(r)} disabled={r.days.length === 0}>
            Guardar en el dispositivo
          </Btn>
        </div>
      }
    >
      <div className="space-y-5">
        <label className="block">
          <span className="label mb-2 block px-1">Nombre</span>
          <input value={r.name} onChange={(e) => set({ name: e.target.value })} className="glass h-12 w-full rounded-[16px] px-4 text-[16px] outline-none focus:ring-2 focus:ring-ice/60" />
        </label>
        <div>
          <span className="label mb-2 block px-1">Hora</span>
          <input
            type="time"
            value={r.time}
            onChange={(e) => set({ time: e.target.value })}
            aria-label="Hora"
            className="glass tnum h-20 w-full rounded-[22px] px-4 text-center text-[44px] font-[200] tracking-tight outline-none focus:ring-2 focus:ring-ice/60 [&::-webkit-calendar-picker-indicator]:opacity-50"
          />
        </div>
        <div>
          <span className="label mb-2 block px-1">Días</span>
          <div className="flex justify-between">
            {ORDER.map((d) => {
              const on = r.days.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={DAYS_NAME[d]}
                  onClick={() => set({ days: on ? r.days.filter((x) => x !== d) : [...r.days, d] })}
                  className={`flex h-11 w-11 items-center justify-center rounded-full text-[14px] font-medium transition active:scale-90 ${on ? 'bg-fg text-onfg' : 'bg-fg/[0.06] text-fg2 ring-1 ring-inset ring-line'}`}
                >
                  {LETTER[d]}
                </button>
              )
            })}
          </div>
          <div className="mt-2 px-1 text-[12.5px] text-fg3">{r.days.length ? daysText(r.days) : 'Elige al menos un día'}</div>
        </div>
        <div>
          <span className="label mb-2 block px-1">Acción</span>
          <Segmented<'on' | 'off'> label="Acción" value={r.action} onChange={(v) => set({ action: v })} options={[{ value: 'on', label: 'Encender', icon: 'power' }, { value: 'off', label: 'Apagar' }]} />
        </div>
        {r.action === 'on' && (
          <Glass className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <span className="text-[15px]">Temperatura</span>
              <Stepper label="temperatura" value={TT(r.target, settings.unit)} onDec={() => set({ target: Math.max(minT, r.target - 1) })} onInc={() => set({ target: Math.min(31, r.target + 1) })} />
            </div>
            <div className="space-y-3 border-b border-line p-4">
              <Segmented<Mode> label="Modo" size="sm" value={r.mode} onChange={(v) => set({ mode: v })} options={(['cool', 'dry', 'fan'] as Mode[]).map((m) => ({ value: m, label: LABEL_MODE[m] }))} />
              <Segmented<Fan> label="Ventilador" size="sm" value={r.fan} onChange={(v) => set({ fan: v })} options={(['auto', 'low', 'med', 'high'] as Fan[]).map((m) => ({ value: m, label: LABEL_FAN[m] }))} />
            </div>
            <Row icon="moon" title="Sueño" right={<Toggle label="Sueño" checked={r.sleep} onChange={(v) => set({ sleep: v })} />} />
            <Row icon="leaf" title="Eco" right={<Toggle label="Eco" checked={r.eco} onChange={(v) => set({ eco: v })} />} last />
          </Glass>
        )}
      </div>
    </Sheet>
  )
}
