export function PandaJumpThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pj-thumb-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--pj-dawn-top)" }} />
          <stop offset="1" style={{ stopColor: "var(--pj-dawn-bottom)" }} />
        </linearGradient>
        <linearGradient id="pj-thumb-pole" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--pj-bamboo-dark)" }} />
          <stop offset="0.35" style={{ stopColor: "var(--pj-bamboo-light)" }} />
          <stop offset="1" style={{ stopColor: "var(--pj-bamboo-dark)" }} />
        </linearGradient>
        <clipPath id="pj-thumb-clip">
          <rect x="4" y="6" width="112" height="92" rx="14" />
        </clipPath>
      </defs>
      <g clipPath="url(#pj-thumb-clip)">
        <rect x="4" y="6" width="112" height="92" fill="url(#pj-thumb-sky)" />
        <circle cx="30" cy="40" r="9" className="fill-[var(--pj-sun)]" />
        <path d="M4 74 L22 56 L34 64 L50 46 L66 62 L80 52 L98 66 L116 54 L116 98 L4 98 Z" className="fill-[var(--pj-mountain-1)]" />
        <path d="M4 84 L18 74 L36 80 L56 66 L74 78 L92 70 L116 80 L116 98 L4 98 Z" className="fill-[var(--pj-mountain-3)]" />
        <rect x="14" y="80" width="40" height="7" rx="3.5" fill="url(#pj-thumb-pole)" />
        <rect x="70" y="58" width="36" height="7" rx="3.5" fill="url(#pj-thumb-pole)" />
        <rect x="30" y="30" width="30" height="7" rx="3.5" fill="url(#pj-thumb-pole)" />
        <path d="M44 81 v-9 M36 80 l-2 -8" className="stroke-[var(--pj-cloud)]" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
        {/* The panda mid-jump. */}
        <g transform="translate(58 50)">
          <ellipse cx="-6" cy="8" rx="4" ry="4.5" className="fill-[var(--pj-ink)]" />
          <ellipse cx="6" cy="8" rx="4" ry="4.5" className="fill-[var(--pj-ink)]" />
          <ellipse cx="0" cy="1" rx="9" ry="8.5" className="fill-[var(--pj-fur)]" />
          <ellipse cx="-9" cy="-7" rx="3" ry="6" transform="rotate(-30 -9 -7)" className="fill-[var(--pj-ink)]" />
          <ellipse cx="9" cy="-7" rx="3" ry="6" transform="rotate(30 9 -7)" className="fill-[var(--pj-ink)]" />
          <circle cx="-6" cy="-17" r="3.6" className="fill-[var(--pj-ink)]" />
          <circle cx="6" cy="-17" r="3.6" className="fill-[var(--pj-ink)]" />
          <circle cx="0" cy="-10" r="9" className="fill-[var(--pj-fur)]" />
          <ellipse cx="-3.5" cy="-10.5" rx="2.6" ry="3.4" transform="rotate(30 -3.5 -10.5)" className="fill-[var(--pj-ink)]" />
          <ellipse cx="3.5" cy="-10.5" rx="2.6" ry="3.4" transform="rotate(-30 3.5 -10.5)" className="fill-[var(--pj-ink)]" />
          <ellipse cx="0" cy="-6.5" rx="1.5" ry="1" className="fill-[var(--pj-ink)]" />
        </g>
      </g>
    </svg>
  );
}
