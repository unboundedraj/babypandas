export function PandaDashThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pd-thumb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--pd-sunset-top)" }} />
          <stop offset="1" style={{ stopColor: "var(--pd-sunset-bottom)" }} />
        </linearGradient>
        <clipPath id="pd-thumb-clip">
          <rect x="4" y="6" width="112" height="92" rx="14" />
        </clipPath>
      </defs>
      <g clipPath="url(#pd-thumb-clip)">
        <rect x="4" y="6" width="112" height="92" fill="url(#pd-thumb-sky)" />
        <circle cx="86" cy="36" r="10" className="fill-[var(--pd-sun)]" />
        <path d="M4 70 L24 52 L40 62 L60 44 L80 60 L98 50 L116 60 L116 98 L4 98 Z" className="fill-[var(--pd-far)]" opacity="0.8" />
        {[14, 30, 96, 108].map((x) => (
          <rect key={x} x={x} y="40" width="4" height="40" className="fill-[var(--pd-bamboo-dark)]" opacity="0.55" />
        ))}
        <rect x="4" y="78" width="112" height="20" className="fill-[var(--pd-dirt)]" />
        <rect x="4" y="76" width="112" height="4" className="fill-[var(--pd-grass)]" />
        {/* A rock ahead. */}
        <path d="M78 78 Q78 66 86 64 Q96 64 96 78 Z" className="fill-[var(--pd-stone)]" />
        {/* The panda, mid-leap. */}
        <g transform="translate(46 56)">
          <ellipse cx="-6" cy="8" rx="3" ry="5" transform="rotate(40 -6 8)" className="fill-[var(--pd-ink)]" />
          <ellipse cx="6" cy="8" rx="3" ry="5" transform="rotate(-30 6 8)" className="fill-[var(--pd-ink)]" />
          <ellipse cx="0" cy="0" rx="11" ry="8.5" className="fill-[var(--pd-fur)]" />
          <ellipse cx="-1" cy="-3" rx="5" ry="6.5" transform="rotate(20 -1 -3)" className="fill-[var(--pd-ink)]" />
          <circle cx="8" cy="-14" r="3" className="fill-[var(--pd-ink)]" />
          <circle cx="10" cy="-8" r="8" className="fill-[var(--pd-fur)]" />
          <ellipse cx="12" cy="-9" rx="2.4" ry="3.2" transform="rotate(-30 12 -9)" className="fill-[var(--pd-ink)]" />
          <circle cx="17.5" cy="-7" r="1.6" className="fill-[var(--pd-ink)]" />
        </g>
        <path d="M22 72 h10 M18 66 h8" className="stroke-[var(--pd-fur)]" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
      </g>
    </svg>
  );
}
