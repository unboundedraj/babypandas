export function BambooNinjaThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bn-thumb-wall" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: "var(--bn-wood-dark)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--bn-wood)" }} />
          <stop offset="1" style={{ stopColor: "var(--bn-wood-dark)" }} />
        </linearGradient>
        <radialGradient id="bn-thumb-peach" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" style={{ stopColor: "var(--bn-peach-light)" }} />
          <stop offset="1" style={{ stopColor: "var(--bn-peach-dark)" }} />
        </radialGradient>
        <radialGradient id="bn-thumb-flesh" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.3" style={{ stopColor: "var(--bn-peach-flesh-dark)" }} />
          <stop offset="1" style={{ stopColor: "var(--bn-peach-flesh)" }} />
        </radialGradient>
        <clipPath id="bn-thumb-clip">
          <rect x="4" y="6" width="112" height="92" rx="14" />
        </clipPath>
      </defs>
      <g clipPath="url(#bn-thumb-clip)">
        <rect x="4" y="6" width="112" height="92" fill="url(#bn-thumb-wall)" />
        {[20, 36, 52, 68, 84, 100].map((x) => (
          <line key={x} x1={x} y1="6" x2={x} y2="98" className="stroke-[var(--bn-wood-dark)]" strokeWidth="1" />
        ))}
        <circle cx="88" cy="70" r="12" fill="url(#bn-thumb-peach)" />
        {/* A peach cut in two. */}
        <g transform="translate(40 46) rotate(-25)">
          <path d="M-14 -2 A14 14 0 0 1 14 -2 Z" fill="url(#bn-thumb-flesh)" />
          <ellipse cx="0" cy="-4" rx="3.6" ry="4.4" className="fill-[var(--bn-pit)]" />
        </g>
        <g transform="translate(48 58) rotate(-25)">
          <path d="M-14 2 A14 14 0 0 0 14 2 Z" fill="url(#bn-thumb-flesh)" />
          <ellipse cx="0" cy="4" rx="3.6" ry="4.4" className="fill-[var(--bn-pit)]" />
        </g>
        {/* The blade's trail. */}
        <path d="M12 80 Q44 52 106 24" fill="none" className="stroke-[var(--bn-blade-glow)]" strokeWidth="6" strokeLinecap="round" opacity="0.45" />
        <path d="M16 78 Q44 52 106 24" fill="none" className="stroke-[var(--bn-blade)]" strokeWidth="2" strokeLinecap="round" />
        <circle cx="70" cy="34" r="4" className="fill-[var(--bn-juice-peach)]" opacity="0.8" />
        <circle cx="62" cy="40" r="2.4" className="fill-[var(--bn-juice-peach)]" opacity="0.8" />
      </g>
    </svg>
  );
}
