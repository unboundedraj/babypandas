export function PandaSlingThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--sl-sky-low)]" />
      <circle cx="26" cy="26" r="8" className="fill-[var(--sl-sun)]" />
      <path d="M4 66Q34 50 62 64T116 58V84H4Z" className="fill-[var(--sl-hill)]" />
      <path d="M4 82H116V84A14 14 0 0 1 102 98H18A14 14 0 0 1 4 84Z" className="fill-[var(--sl-grass)]" />
      <path d="M36 50Q52 20 72 34" strokeWidth="2.5" strokeDasharray="1 6" strokeLinecap="round" className="fill-none stroke-[var(--sl-aim)]" />
      <path d="M28 82V66M21 52Q21 64 28 66Q35 64 35 52" strokeWidth="5" strokeLinecap="round" className="fill-none stroke-[var(--sl-sling-edge)]" />
      <circle cx="76" cy="38" r="6" strokeWidth="2" className="fill-[var(--sl-rock)] stroke-[var(--sl-rock-edge)]" />
      <g strokeWidth="1.5">
        <rect x="72" y="62" width="7" height="20" rx="1.5" className="fill-[var(--sl-stone)] stroke-[var(--sl-stone-edge)]" />
        <rect x="101" y="62" width="7" height="20" rx="1.5" className="fill-[var(--sl-stone)] stroke-[var(--sl-stone-edge)]" />
        <rect x="68" y="55" width="44" height="7" rx="1.5" className="fill-[var(--sl-wood)] stroke-[var(--sl-wood-edge)]" />
      </g>
      {[
        [90, 73],
        [94, 46],
      ].map(([x, y]) => (
        <g key={y} className="fill-[var(--sl-ink)]">
          <circle cx={x - 6} cy={y - 6} r="3" />
          <circle cx={x + 6} cy={y - 6} r="3" />
          <circle cx={x} cy={y} r="8.6" className="fill-[var(--sl-fur)] stroke-[var(--sl-ink)]" />
          <ellipse cx={x - 3.2} cy={y - 0.5} rx="2" ry="2.6" />
          <ellipse cx={x + 3.2} cy={y - 0.5} rx="2" ry="2.6" />
          <ellipse cx={x} cy={y + 3} rx="1.4" ry="1" />
        </g>
      ))}
    </svg>
  );
}
