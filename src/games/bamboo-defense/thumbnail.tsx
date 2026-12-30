/** Catalog picture: a dirt path through a meadow, two towers and pests heading for the bamboo. */
export function BambooDefenseThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--bd-grass)]" />
      <path d="M4 30 H50 V74 H96" strokeWidth="14" fill="none" strokeLinejoin="round" className="stroke-[var(--bd-path-edge)]" />
      <path d="M4 30 H50 V74 H96" strokeWidth="11" fill="none" strokeLinejoin="round" className="stroke-[var(--bd-path)]" />
      {[98, 104, 110].map((x, i) => (
        <path key={x} d={`M${x} 86 V${54 - i * 4}`} strokeWidth="3" className="stroke-[var(--bd-bamboo)]" />
      ))}
      <rect x="62" y="40" width="16" height="12" rx="2" className="fill-[var(--bd-wood)]" />
      <circle cx="70" cy="37" r="5" className="fill-[var(--bd-fur)]" />
      <circle cx="30" cy="52" r="8" className="fill-[var(--bd-stone)]" />
      <rect x="29" y="47" width="11" height="6" rx="2" className="fill-[var(--bd-red)]" />
      <ellipse cx="20" cy="30" rx="5" ry="4" className="fill-[#1d2a55]" />
      <ellipse cx="50" cy="56" rx="5" ry="4" className="fill-[#1d2a55]" />
      <ellipse cx="74" cy="74" rx="6" ry="4.5" className="fill-[#6b4a33]" />
    </svg>
  );
}
