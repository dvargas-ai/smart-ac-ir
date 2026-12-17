import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

export function Glass({ className = '', children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div className={`glass rounded-[28px] ${className}`} onClick={onClick}>
      {children}
    </div>
  )
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex min-h-5 items-end justify-between px-1">
      <h3 className="label">{children}</h3>
      {right}
    </div>
  )
}

export function LargeTitle({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 px-1 pb-1 pt-2">
      <div className="min-w-0">
        {sub && <div className="mb-1 text-[13px] text-fg3">{sub}</div>}
        <h1 className="text-[32px] font-semibold leading-none tracking-[-0.025em]">{title}</h1>
      </div>
      {right}
    </header>
  )
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
  tone = 'ice',
  liquid = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  label: string
  tone?: 'ice' | 'ok'
  liquid?: boolean
}) {
  const [animate, setAnimate] = useState(false)
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => { setAnimate(true); onChange(!checked) }}
      className="group -m-1.5 flex h-11 w-[62px] shrink-0 items-center justify-center disabled:opacity-40"
    >
      <span
        className={`relative block h-[30px] w-[50px] rounded-full transition-colors duration-300 ${
          checked ? (tone === 'ok' ? 'bg-ok' : 'bg-accent') : 'bg-fg/15'
        }`}
      >
        {liquid && animate && <span key={String(checked)} aria-hidden className="liquid-sweep" />}
        <span
          className={`absolute left-0 top-[3px] block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.35)] transition-transform duration-300 [transition-timing-function:cubic-bezier(.3,1.4,.5,1)] ${
            checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
          }`}
        />
      </span>
    </button>
  )
}

export function LiquidIndicator({ index, count, animate, navigation = false }: {
  index: number
  count: number
  animate: boolean
  navigation?: boolean
}) {
  return (
    <span
      aria-hidden
      className={`liquid-indicator ${navigation ? 'liquid-indicator-nav' : ''}`}
      style={{ width: `calc((100% - 2 * var(--indicator-inset)) / ${count})`, transform: `translateX(${index * 100}%)` }}
    >
      <span key={index} className={`liquid-indicator-body ${animate ? 'liquid-indicator-motion' : ''}`}>
        {animate && <span className="liquid-indicator-rim" />}
      </span>
    </span>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
  size = 'md',
  label,
}: {
  options: { value: T; label: string; icon?: string }[]
  value: T
  onChange: (v: T) => void
  disabled?: boolean
  size?: 'md' | 'sm'
  label: string
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value))
  const [animate, setAnimate] = useState(false)
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`glass relative flex rounded-[20px] p-1 ${disabled ? 'opacity-45' : ''}`}
    >
      <LiquidIndicator index={idx} count={options.length} animate={animate} />
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => {
              if (!active) setAnimate(true)
              onChange(o.value)
            }}
            className={`relative z-10 flex min-w-0 flex-1 items-center justify-center rounded-[16px] font-medium transition-colors duration-300 ${
              size === 'md' ? 'h-12 text-[15px]' : 'h-11 text-[14px]'
            } ${active ? 'text-onfg' : 'text-fg2'}`}
          >
            <span className="relative flex items-center justify-center gap-1.5">
              {o.icon && <Icon name={o.icon} size={18} />}
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function Tile({
  active,
  onClick,
  icon,
  label,
  sub,
  disabled,
  tone = 'ice',
}: {
  active: boolean
  onClick: () => void
  icon: string
  label: string
  sub?: string
  disabled?: boolean
  tone?: 'ice' | 'ok' | 'warm' | 'est'
}) {
  const toneBg = { ice: 'bg-accent', ok: 'bg-ok', warm: 'bg-warm', est: 'bg-est' }[tone]
  const toneVar = { ice: 'var(--accent)', ok: 'var(--ok)', warm: 'var(--warm)', est: 'var(--est)' }[tone]
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      style={active ? ({ '--aura': toneVar } as CSSProperties) : undefined}
      className={`relative flex min-h-[78px] flex-col items-start justify-between overflow-hidden rounded-[22px] p-3 text-left transition-all duration-300 active:scale-[0.97] disabled:opacity-40 ${
        active ? 'glass aura text-fg' : 'bg-fg/[0.04] text-fg2 ring-1 ring-inset ring-line'
      }`}
    >
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
          active ? `${toneBg} text-onfg` : 'bg-fg/[0.07]'
        }`}
      >
        <Icon name={icon} size={17} stroke={1.9} />
      </span>
      <span className="mt-2 block">
        <span className="block text-[14px] font-medium leading-tight">{label}</span>
        {sub && <span className="mt-0.5 block text-[12px] leading-tight text-fg3">{sub}</span>}
      </span>
    </button>
  )
}

export function Pill({
  tone = 'neutral',
  children,
  dot,
  pulse,
  className = '',
}: {
  tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'ice' | 'est' | 'warm'
  children: ReactNode
  dot?: boolean
  pulse?: boolean
  className?: string
}) {
  const c = {
    neutral: 'text-fg2 bg-fg/[0.07]',
    ok: 'text-ok bg-ok/12',
    warn: 'text-warn bg-warn/14',
    bad: 'text-bad bg-bad/14',
    ice: 'text-ice bg-ice/12',
    est: 'text-est bg-est/14',
    warm: 'text-warm bg-warm/14',
  }[tone]
  return (
    <span className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium ${c} ${className}`}>
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && <span className="anim-ping absolute inset-0 rounded-full bg-current" />}
          <span className="relative h-1.5 w-1.5 rounded-full bg-current" />
        </span>
      )}
      {children}
    </span>
  )
}

export function Btn({
  variant = 'glass',
  icon,
  children,
  onClick,
  disabled,
  className = '',
  size = 'md',
  type = 'button',
}: {
  variant?: 'primary' | 'glass' | 'ghost' | 'danger' | 'ice'
  icon?: string
  children?: ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
  size?: 'md' | 'sm' | 'lg'
  type?: 'button' | 'submit'
}) {
  const v = {
    primary: 'bg-fg text-onfg shadow-[0_10px_30px_-12px_var(--shadow)]',
    ice: 'bg-accent text-onfg shadow-[0_10px_30px_-10px_color-mix(in_oklab,var(--accent)_60%,transparent)]',
    glass: 'glass text-fg',
    ghost: 'text-fg2 hover:bg-fg/5',
    danger: 'bg-bad/12 text-bad',
  }[variant]
  const s = { sm: 'h-11 px-4 text-[14px]', md: 'h-12 px-5 text-[15px]', lg: 'h-14 px-6 text-[16px]' }[size]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${v} ${s} ${className}`}
    >
      {icon && <Icon name={icon} size={18} stroke={1.9} />}
      {children}
    </button>
  )
}

export function IconBtn({
  icon,
  label,
  onClick,
  className = '',
  active,
}: {
  icon: string
  label: string
  onClick?: () => void
  className?: string
  active?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`glass flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95 ${active ? 'text-accent' : 'text-fg'} ${className}`}
    >
      <Icon name={icon} size={20} />
    </button>
  )
}

/** A modelled value: always shown with "≈" and its p10–p90 interval. */
export function Estimate({
  value,
  lo,
  hi,
  className = '',
  big,
}: {
  value: string
  lo: string
  hi: string
  className?: string
  big?: boolean
}) {
  return (
    <span className={`inline-flex flex-col ${className}`}>
      <span className={`tnum font-medium text-est ${big ? 'text-[26px] leading-none tracking-tight' : 'text-[17px]'}`}>
        <span className="mr-0.5 font-normal opacity-70">≈</span>
        {value}
      </span>
      <span className="tnum mt-1 font-mono text-[11px] text-fg3">
        {lo} – {hi}
      </span>
    </span>
  )
}

export function Row({
  icon,
  title,
  sub,
  right,
  onClick,
  tone,
  last,
}: {
  icon?: string
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  onClick?: () => void
  tone?: string
  last?: boolean
}) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left ${onClick ? 'transition active:bg-fg/5' : ''} ${
        last ? '' : 'border-b border-line'
      }`}
    >
      {icon && (
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-fg/[0.07] ${tone ?? 'text-fg2'}`}>
          <Icon name={icon} size={17} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug">{title}</span>
        {sub && <span className="mt-0.5 block text-[12.5px] leading-snug text-fg3">{sub}</span>}
      </span>
      {right}
      {onClick && !right && <Icon name="chevR" size={18} className="text-fg3" />}
    </Comp>
  )
}

export function Stepper({
  value,
  onDec,
  onInc,
  label,
  disabled,
  liquid = false,
}: {
  value: ReactNode
  onDec: () => void
  onInc: () => void
  label: string
  disabled?: boolean
  liquid?: boolean
}) {
  const [animate, setAnimate] = useState(false)
  return (
    <div className={`flex items-center gap-1 ${disabled ? 'opacity-40' : ''}`}>
      <button
        type="button"
        aria-label={`Bajar ${label}`}
        onClick={() => { setAnimate(true); onDec() }}
        disabled={disabled}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-fg/[0.07] active:scale-95"
      >
        <Icon name="minus" size={18} />
      </button>
      <span className="tnum relative min-w-[58px] rounded-full text-center text-[16px] font-medium">
        {liquid && animate && typeof value === 'string' && <span key={value} aria-hidden className="liquid-sweep" />}
        <span className="relative">{value}</span>
      </span>
      <button
        type="button"
        aria-label={`Subir ${label}`}
        onClick={() => { setAnimate(true); onInc() }}
        disabled={disabled}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-fg/[0.07] active:scale-95"
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  )
}

export const SheetHost = createContext<HTMLDivElement | null>(null)

type SheetProps = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  expandable?: boolean
}

export function Sheet({ open, ...props }: SheetProps) {
  const host = useContext(SheetHost)
  return open && host ? createPortal(<SheetPanel {...props} host={host} />, host) : null
}

function SheetPanel({ onClose, title, children, footer, expandable, host }: Omit<SheetProps, 'open'> & { host: HTMLDivElement }) {
  const panel = useRef<HTMLDivElement>(null)
  const firstControl = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: number; start: number } | null>(null)
  const skipClick = useRef(false)
  const [expanded, setExpanded] = useState(false)
  const [offset, setOffset] = useState<number | null>(null)
  const [closing, setClosing] = useState(false)
  const close = () => {
    if (expandable) setClosing(true)
    else onClose()
  }

  useLayoutEffect(() => {
    const previousFocus = document.activeElement
    const siblings = Array.from(host.parentElement?.children ?? [])
      .filter((node): node is HTMLElement => node instanceof HTMLElement && node !== host && !node.inert)
    siblings.forEach((node) => { node.inert = true })
    firstControl.current?.focus({ preventScroll: true })
    return () => {
      siblings.forEach((node) => { node.inert = false })
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true })
      }
    }
  }, [host])

  const height = expanded ? '94%' : '58%'
  return (
    <div
      className="pointer-events-auto absolute inset-0 flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          close()
        }
        if (event.key !== 'Tab') return
        const controls = Array.from(panel.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ) ?? []).filter((control) => control.getClientRects().length > 0)
        const first = controls[0]
        const last = controls.at(-1)
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }}
    >
      <button type="button" tabIndex={-1} aria-label="Cerrar aviso" className={`absolute inset-0 bg-black/45 ${closing ? 'sheet-backdrop-out' : 'anim-fade'}`} onClick={close} />
      <div
        ref={panel}
        className={`glass glass-strong relative flex flex-col rounded-t-[34px] pb-[max(env(safe-area-inset-bottom),16px)] ${closing ? 'sheet-out pointer-events-none' : 'anim-sheet'} ${expandable ? 'max-h-[94%]' : 'max-h-[90%]'} ${offset === null && !closing ? 'motion-safe:transition-[height,translate] motion-safe:duration-200' : ''}`}
        onAnimationEnd={(event) => {
          if (closing && event.target === event.currentTarget && event.animationName === 'sheet-down') onClose()
        }}
        style={expandable ? {
          height: offset !== null && offset < 0 ? `min(94%, calc(${height} + ${-offset}px))` : height,
          translate: offset !== null && offset > 0 ? `0 ${offset}px` : undefined,
        } : undefined}
      >
        {expandable ? (
          <button
            ref={firstControl}
            type="button"
            aria-label={expanded ? 'Reducir aviso' : 'Ampliar aviso'}
            aria-expanded={expanded}
            className="flex h-11 shrink-0 touch-none select-none items-center justify-center"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return
              skipClick.current = false
              drag.current = { id: event.pointerId, start: event.clientY }
              event.currentTarget.setPointerCapture(event.pointerId)
              setOffset(0)
            }}
            onPointerMove={(event) => {
              if (drag.current?.id === event.pointerId) setOffset(event.clientY - drag.current.start)
            }}
            onPointerUp={(event) => {
              if (drag.current?.id !== event.pointerId) return
              const distance = event.clientY - drag.current.start
              skipClick.current = Math.abs(distance) > 8
              drag.current = null
              if (distance > 48) {
                setOffset(distance)
                close()
              } else {
                setOffset(null)
                if (distance < -40) setExpanded(true)
              }
            }}
            onLostPointerCapture={() => {
              if (drag.current) {
                drag.current = null
                setOffset(null)
              }
            }}
            onClick={(event) => {
              if (event.detail === 0 || !skipClick.current) setExpanded((value) => !value)
            }}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
              event.preventDefault()
              if (event.key === 'ArrowDown') close()
              else setExpanded(true)
            }}
          >
            <span aria-hidden className="h-1.5 w-10 rounded-full bg-fg/30" />
          </button>
        ) : (
          <div className="flex justify-center pt-2.5">
            <span className="h-1.5 w-10 rounded-full bg-fg/20" />
          </div>
        )}
        <div className={`flex shrink-0 items-center justify-between px-5 pb-2 ${expandable ? '' : 'pt-2'}`}>
          <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
          {!expandable && <button
            ref={firstControl}
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-fg/[0.07] text-fg2"
          >
            <Icon name="x" size={18} />
          </button>}
        </div>
        <div className="no-scrollbar min-h-0 overflow-y-auto overscroll-contain px-5 pb-3">{children}</div>
        {footer && <div className="shrink-0 px-5 pt-2">{footer}</div>}
      </div>
    </div>
  )
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(320)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    setW(ref.current.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export function StaleTag({ show, label = 'desactualizado' }: { show: boolean; label?: string }) {
  if (!show) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warn/14 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-warn">
      <Icon name="clock" size={11} stroke={2} />
      {label}
    </span>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`anim-spin inline-block h-3.5 w-3.5 rounded-full border-2 border-current border-r-transparent ${className}`} />
}
