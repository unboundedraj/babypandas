/** Pictures for games that are planned but not built yet. */

export function LudoThumbnail({ className }: { className?: string }) {
  const corners = [
    { x: 6, y: 6, base: "fill-player-1/25", token: "fill-player-1" },
    { x: 70, y: 6, base: "fill-player-2/25", token: "fill-player-2" },
    { x: 70, y: 70, base: "fill-player-3/25", token: "fill-player-3" },
    { x: 6, y: 70, base: "fill-player-4/25", token: "fill-player-4" },
  ];
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <rect x="2" y="2" width="116" height="116" rx="16" className="fill-card stroke-foreground/15" strokeWidth={2} />
      <path d="M50 6h20v108H50zM6 50h108v20H6z" className="fill-foreground/8" />
      {corners.map(({ x, y, base, token }) => (
        <g key={token}>
          <rect x={x} y={y} width={44} height={44} rx={12} className={base} />
          <circle cx={x + 15} cy={y + 15} r={6} className={token} />
          <circle cx={x + 29} cy={y + 29} r={6} className={token} />
        </g>
      ))}
      <path d="M60 60 50 50h20zM60 60l10-10v20zM60 60l10 10H50zM60 60 50 70V50z" className="fill-foreground/20" />
    </svg>
  );
}

export function SnakesAndLaddersThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" fill="none" strokeLinecap="round">
      {Array.from({ length: 25 }, (_, i) => (
        <rect
          key={i}
          x={10 + (i % 5) * 20}
          y={10 + Math.floor(i / 5) * 20}
          width={20}
          height={20}
          className={(i + Math.floor(i / 5)) % 2 ? "fill-foreground/8" : "fill-card"}
        />
      ))}
      <g className="stroke-player-4" strokeWidth={4}>
        <path d="M30 100 50 30M44 104l20-70" />
        <path d="M33 88h14M37 74h14M41 60h14M45 46h14" strokeWidth={3} />
      </g>
      <path d="M92 22c-22 6 4 24-16 34s10 26-12 40" className="stroke-player-3" strokeWidth={7} />
      <circle cx="92" cy="22" r="6" className="fill-player-3" />
    </svg>
  );
}
