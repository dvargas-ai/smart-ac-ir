import type { ReactNode } from 'react'

const P: Record<string, ReactNode> = {
  power: (
    <>
      <path d="M12 3v8" />
      <path d="M6.3 6.8a8 8 0 1 0 11.4 0" />
    </>
  ),
  snow: (
    <>
      <path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5" />
      <path d="m9.2 4.3 2.8 1.9 2.8-1.9M9.2 19.7l2.8-1.9 2.8 1.9" />
    </>
  ),
  drop: <path d="M12 3.2s6 6.3 6 10.9a6 6 0 0 1-12 0c0-4.6 6-10.9 6-10.9z" />,
  fan: (
    <>
      <circle cx="12" cy="12" r="1.6" />
      <path d="M12 10.4c0-3 1-6.4 3.6-6.4 2 0 2.6 2.4 1 4.2-1.3 1.4-3 2.2-4.6 2.2zM13.6 12c3 0 6.4 1 6.4 3.6 0 2-2.4 2.6-4.2 1-1.4-1.3-2.2-3-2.2-4.6zM12 13.6c0 3-1 6.4-3.6 6.4-2 0-2.6-2.4-1-4.2 1.3-1.4 3-2.2 4.6-2.2zM10.4 12c-3 0-6.4-1-6.4-3.6 0-2 2.4-2.6 4.2-1 1.4 1.3 2.2 3 2.2 4.6z" />
    </>
  ),
  wind: (
    <>
      <path d="M3 8.5h11a3 3 0 1 0-3-3" />
      <path d="M3 12.5h15.5a3 3 0 1 1-3 3" />
      <path d="M3 16.5h7" />
    </>
  ),
  swingV: (
    <>
      <path d="M12 4v16" />
      <path d="m8 7.5 4-3.5 4 3.5M8 16.5l4 3.5 4-3.5" />
    </>
  ),
  swingH: (
    <>
      <path d="M4 12h16" />
      <path d="M7.5 8 4 12l3.5 4M16.5 8 20 12l-3.5 4" />
    </>
  ),
  leaf: (
    <>
      <path d="M5 19.5C5 11 10 5 20 4.5c0 10-6 15-14 15" />
      <path d="M5 19.5c3-4 6-6.6 9.5-8.5" />
    </>
  ),
  bolt: <path d="M13 2.8 5 13.5h6.2L10.5 21.2l8-10.7h-6.2L13 2.8z" />,
  moon: <path d="M20 14.6A8 8 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z" />,
  timer: (
    <>
      <circle cx="12" cy="13.2" r="7.8" />
      <path d="M12 9.2v4.2l2.6 1.8M9.5 2.6h5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  chevR: <path d="m9.5 6 6 6-6 6" />,
  chevL: <path d="m14.5 6-6 6 6 6" />,
  chevD: <path d="m6 9.5 6 6 6-6" />,
  dial: (
    <>
      <path d="M5.6 18.4a9 9 0 1 1 12.8 0" />
      <path d="m12 12 3.6-3.6" />
      <circle cx="12" cy="12" r="1.3" />
    </>
  ),
  pulse: <path d="M2.5 12.5h4l2.6-6.5 5 12.5 2.6-6h4.8" />,
  chart: (
    <>
      <path d="M4 4v16h16.5" />
      <path d="m7.5 14.5 3.8-4 3 2.8 5.2-6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  puck: (
    <>
      <rect x="3" y="7" width="18" height="10" rx="5" />
      <circle cx="8.2" cy="12" r="1.6" />
      <path d="M13 12h4" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7.5h9.5M18.5 7.5H20M4 16.5h3.5M12.5 16.5H20" />
      <circle cx="16" cy="7.5" r="2.4" />
      <circle cx="10" cy="16.5" r="2.4" />
    </>
  ),
  wifi: (
    <>
      <path d="M2.5 9.2a14 14 0 0 1 19 0M5.6 12.7a9.6 9.6 0 0 1 12.8 0M8.7 16.1a5 5 0 0 1 6.6 0" />
      <circle cx="12" cy="19.2" r="1" fill="currentColor" />
    </>
  ),
  wifiOff: (
    <>
      <path d="M2.5 9.2a14 14 0 0 1 19 0M5.6 12.7a9.6 9.6 0 0 1 12.8 0M8.7 16.1a5 5 0 0 1 6.6 0" />
      <path d="M3.5 3.5l17 17" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.2V11a6 6 0 1 1 12 0v5.2l1.6 2.1H4.4L6 16.2z" />
      <path d="M10 20.6a2.1 2.1 0 0 0 4 0" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <circle cx="12" cy="7.8" r=".9" fill="currentColor" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  alert: (
    <>
      <path d="M10.3 4.4 2.9 17.6A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-2.9L13.7 4.4a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4.5" />
      <circle cx="12" cy="17" r=".9" fill="currentColor" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11.5a8 8 0 1 0-2.4 5.7" />
      <path d="M20.2 4.5v7h-7" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  thermo: (
    <>
      <path d="M10 4.6a2 2 0 1 1 4 0v9.2a4 4 0 1 1-4 0V4.6z" />
      <path d="M12 9v7" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  remote: (
    <>
      <rect x="7.5" y="2.5" width="9" height="19" rx="3" />
      <circle cx="12" cy="7" r="1.5" />
      <path d="M10 12.2h.01M14 12.2h.01M10 15.6h.01M14 15.6h.01" strokeWidth="2.4" />
    </>
  ),
  sparkle: (
    <>
      <path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7L11 3.5z" />
      <path d="M18.5 15.5v5M16 18h5" />
    </>
  ),
  filter: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="7.3" r="3.3" />
      <path d="M5.5 20.2a6.5 6.5 0 0 1 13 0" />
    </>
  ),
  bulb: (
    <>
      <path d="M9.2 17.6h5.6M10.2 21h3.6" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </>
  ),
  shower: (
    <>
      <path d="M6.5 4h11M8 4v3.5a4 4 0 0 0 8 0V4" />
      <path d="M9 15v1.5M12 15v4.5M15 15v1.5" />
    </>
  ),
  feather: (
    <>
      <path d="M19.5 4.5C13 4.5 8 8.5 7 16.5l-2.5 3" />
      <path d="M19.5 4.5c0 7-4.2 11.4-11.6 12" />
      <path d="M11 12.5h5.5" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
    </>
  ),
  shield: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6L12 3z" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  cloudOff: (
    <>
      <path d="M7 18.5h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.3 9.4 4.6 4.6 0 0 0 7 18.5z" />
      <path d="M3.5 3.5l17 17" />
    </>
  ),
  ir: (
    <>
      <path d="M3.5 12h3.5" />
      <path d="M10.5 7.5a6.4 6.4 0 0 1 0 9M14.3 5a10 10 0 0 1 0 14M18 2.8a13.5 13.5 0 0 1 0 18.4" />
    </>
  ),
  compressor: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M12 3.4v6M19.4 16.3l-5.2-3M4.6 16.3l5.2-3" />
    </>
  ),
  arrowDown: <path d="M12 5v14M7 14l5 5 5-5" />,
  arrowUp: <path d="M12 19V5M7 10l5-5 5 5" />,
  palette: (
    <>
      <path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-.9 2-1.9 0-1.4-1.2-1.8-1.2-3 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z" />
      <circle cx="7.6" cy="11" r="1" fill="currentColor" />
      <circle cx="10.5" cy="7.2" r="1" fill="currentColor" />
      <circle cx="15" cy="7.6" r="1" fill="currentColor" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5z" />
      <path d="M9.5 20.5V14h5v6.5" />
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.8" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3.5 3 8.5l9 5 9-5-9-5z" />
      <path d="m3 12.5 9 5 9-5M3 16.5l9 5 9-5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  play: <path d="M8 5.5v13l10.5-6.5L8 5.5z" />,
}

export type IconName = keyof typeof P

export default function Icon({
  name,
  size = 22,
  className = '',
  stroke = 1.7,
}: {
  name: string
  size?: number
  className?: string
  stroke?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {P[name]}
    </svg>
  )
}
