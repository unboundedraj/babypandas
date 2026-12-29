/** Catalog picture: a bend of track with kerbs, two karts and a boost pad. */
export function BambooRallyThumbnail({ className }: { className?: string }) {
  const kart = (x: number, y: number, a: number, cls: string) => (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <rect x="-9" y="-7" width="5" height="3" className="fill-[var(--br-ink)]" />
      <rect x="-9" y="4" width="5" height="3" className="fill-[var(--br-ink)]" />
      <rect x="4" y="-7" width="5" height="3" className="fill-[var(--br-ink)]" />
      <rect x="4" y="4" width="5" height="3" className="fill-[var(--br-ink)]" />
      <rect x="-10" y="-5" width="20" height="10" rx="4" className={cls} />
      <circle cx="-1" cy="0" r="3.5" className="fill-[var(--br-fur)]" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--br-grass)]" />
      <path d="M-4 84 C30 84 40 30 70 26 S112 40 124 30" strokeWidth="34" className="fill-none stroke-[var(--br-kerb)]" strokeDasharray="8 8" />
      <path d="M-4 84 C30 84 40 30 70 26 S112 40 124 30" strokeWidth="28" className="fill-none stroke-[var(--br-asphalt)]" />
      <path d="M44 50 l6 6 l-6 6 M52 46 l6 6 l-6 6" strokeWidth="3" className="fill-none stroke-[var(--br-boost)]" />
      {kart(30, 78, -20, "fill-[var(--br-kart-you)]")}
      {kart(76, 28, 5, "fill-[var(--br-kart-1)]")}
      <circle cx="102" cy="76" r="10" className="fill-[var(--br-tree)]" />
    </svg>
  );
}
