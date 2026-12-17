export default function Logo({ size = 40, glass = true }: { size?: number; glass?: boolean }) {
  const svg = (
    <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62} fill="none" aria-hidden>
      <defs>
        <linearGradient id="brisaLogo" x1="4" y1="6" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--est)" />
        </linearGradient>
      </defs>
      <path d="M4.5 12.5h14a4.2 4.2 0 1 0-4.2-4.2" stroke="url(#brisaLogo)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M4.5 18.5h18.5a4.2 4.2 0 1 1-4.2 4.2" stroke="url(#brisaLogo)" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M4.5 24.5h6.5" stroke="url(#brisaLogo)" strokeWidth="2.8" strokeLinecap="round" opacity=".6" />
    </svg>
  )
  if (!glass) return svg
  return (
    <span className="glass inline-flex shrink-0 items-center justify-center rounded-[32%]" style={{ width: size, height: size }}>
      {svg}
    </span>
  )
}
