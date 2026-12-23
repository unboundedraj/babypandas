const HEX = "M0 -13L11.3 -6.5V6.5L0 13L-11.3 6.5V-6.5Z";

export function BambooValleyThumbnail({ className }: { className?: string }) {
  const tiles: [number, number, string, number][] = [
    [48, 30, "fill-[var(--bv-bamboo)]", 8],
    [71, 30, "fill-[var(--bv-tea)]", 5],
    [36, 50, "fill-[var(--bv-clay)]", 10],
    [59, 50, "fill-[var(--bv-rice)]", 6],
    [82, 50, "fill-[var(--bv-stone)]", 4],
    [48, 70, "fill-[var(--bv-tea)]", 9],
    [71, 70, "fill-[var(--bv-bamboo)]", 3],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--bv-sea)]" />
      {tiles.map(([x, y, fill, n]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <path d={HEX} strokeWidth="1.2" className={`${fill} stroke-[var(--bv-edge)]`} />
          <circle r="4.5" className="fill-[var(--bv-token)]" />
          <text y="2.2" fontSize="6.5" fontWeight="900" textAnchor="middle" className={n === 6 || n === 8 ? "fill-[var(--bv-hot)]" : "fill-[var(--bv-ink)]"}>
            {n}
          </text>
        </g>
      ))}
      <path d="M59.6 37.5L70.9 43.5" strokeWidth="3" strokeLinecap="round" className="stroke-player-1" />
      <path d="M57 39.5V36.5L59.6 34.5L62.2 36.5V39.5Z" strokeWidth="0.9" className="fill-player-1 stroke-[var(--bv-ink)]" />
      <path d="M37.3 57.5L48 63.5" strokeWidth="3" strokeLinecap="round" className="stroke-player-2" />
      <path d="M44.4 65L48 62.4L51.6 65ZM45.4 65H50.6V68H45.4ZM45 62.4L48 59.8L51 62.4Z" strokeWidth="0.7" className="fill-player-2 stroke-[var(--bv-ink)]" />
    </svg>
  );
}
