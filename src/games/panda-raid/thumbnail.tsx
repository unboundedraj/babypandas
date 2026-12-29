/** Catalog picture: a walled fort with a pagoda hall, a cannon, and pandas charging in. */
export function PandaRaidThumbnail({ className }: { className?: string }) {
  const panda = (x: number, y: number, kit: string) => (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="-3.5" cy="-4" r="2" className="fill-[var(--pr-ink)]" />
      <circle cx="3.5" cy="-4" r="2" className="fill-[var(--pr-ink)]" />
      <circle r="5" className="fill-[var(--pr-fur)]" />
      <rect x="-4" y="3.5" width="8" height="2" className={kit} />
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--pr-grass)]" />
      <rect x="40" y="22" width="56" height="56" rx="4" strokeWidth="5" className="fill-none stroke-[var(--pr-stone)]" />
      <path d="M56 54 q4 -3 6 -8 h12 q2 5 6 8 z M60 46 q3 -3 5 -7 h6 q2 4 5 7 z" className="fill-[var(--pr-roof)]" />
      <rect x="58" y="54" width="20" height="10" className="fill-[var(--pr-stone)]" />
      <circle cx="68" cy="37" r="2.5" className="fill-[var(--pr-gold)]" />
      <circle cx="86" cy="68" r="6" className="fill-[var(--pr-stone-dark)]" />
      <rect x="86" y="65" width="10" height="5" rx="2" transform="rotate(200 86 68)" className="fill-[var(--pr-bronze)]" />
      {panda(18, 40, "fill-[var(--pr-blue)]")}
      {panda(24, 58, "fill-[var(--pr-green)]")}
      {panda(16, 76, "fill-[var(--pr-blue)]")}
    </svg>
  );
}
