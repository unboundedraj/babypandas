export function SeaBattleThumbnail({ className }: { className?: string }) {
  const misses = [
    [0, 0],
    [3, 1],
    [1, 3],
    [4, 4],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="4" width="112" height="96" rx="14" className="fill-primary/15 stroke-primary/40" strokeWidth={2} />
      {Array.from({ length: 4 }, (_, i) => (
        <g key={i} className="stroke-primary/25" strokeWidth={1.5}>
          <line x1={14 + (i + 1) * 18.4} y1="12" x2={14 + (i + 1) * 18.4} y2="92" />
          <line x1="14" y1={12 + (i + 1) * 16} x2="106" y2={12 + (i + 1) * 16} />
        </g>
      ))}
      {/* a ship, two squares hit */}
      <rect x="35" y="47" width="68" height="11" rx="5.5" className="fill-foreground/70" />
      <circle cx="59" cy="52.5" r="4.5" className="fill-highlight" />
      <circle cx="77.5" cy="52.5" r="4.5" className="fill-highlight" />
      {misses.map(([c, r]) => (
        <circle key={`${c}-${r}`} cx={23 + c * 18.4} cy={20 + r * 16} r="3" className="fill-background stroke-primary/50" strokeWidth={1.5} />
      ))}
    </svg>
  );
}
