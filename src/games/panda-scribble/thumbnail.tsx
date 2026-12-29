/** Catalog picture: a sketch of a panda on paper, a pencil, and a guess bubble. */
export function PandaScribbleThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="8" y="10" width="78" height="62" rx="8" className="fill-[var(--sc-paper)] stroke-[var(--sc-line)]" strokeWidth="2" />
      <g className="fill-none stroke-[var(--sc-ink)]" strokeWidth="2.4" strokeLinecap="round">
        <circle cx="47" cy="44" r="16" />
        <circle cx="34" cy="29" r="5" />
        <circle cx="60" cy="29" r="5" />
        <path d="M40 42 q2 -3 4 0 M50 42 q2 -3 4 0 M44 51 q3 2 6 0" />
      </g>
      <path d="M22 60 q8 -6 14 0" strokeWidth="2.4" strokeLinecap="round" className="fill-none stroke-[var(--sc-pink)]" />
      <g transform="translate(86 56) rotate(35)">
        <rect x="-4" y="-26" width="8" height="30" rx="2" className="fill-[var(--sc-pencil)]" />
        <path d="M-4 4 L0 12 L4 4 Z" className="fill-[var(--sc-wood)]" />
      </g>
      <rect x="62" y="72" width="50" height="22" rx="11" className="fill-[var(--sc-bubble)]" />
      <text x="87" y="87" textAnchor="middle" fontSize="10" fontWeight="800" className="fill-[var(--sc-ink)]">panda?</text>
    </svg>
  );
}
