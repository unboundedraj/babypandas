/** Pictures for games that are planned but not built yet. */

export function FourInARowThumbnail({ className }: { className?: string }) {
  const discs: Record<string, string> = {
    "0-3": "fill-player-2", "1-3": "fill-player-1", "2-3": "fill-player-2", "3-3": "fill-player-1",
    "1-2": "fill-player-2", "2-2": "fill-player-1", "3-2": "fill-player-2",
    "2-1": "fill-player-2", "3-1": "fill-player-1", "3-0": "fill-player-2",
  };
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="4" width="112" height="96" rx="14" className="fill-primary/15 stroke-primary/40" strokeWidth={2} />
      {Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 5 }, (_, col) => (
          <circle
            key={`${row}-${col}`}
            cx={20 + col * 20}
            cy={22 + row * 20}
            r={7.5}
            className={discs[`${col}-${row}`] ?? "fill-background"}
          />
        )),
      )}
    </svg>
  );
}

export function DotsAndBoxesThumbnail({ className }: { className?: string }) {
  const p = (i: number) => 16 + i * 29;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" strokeLinecap="round">
      <rect x={p(0)} y={p(0)} width={29} height={29} className="fill-player-1/25" />
      <rect x={p(1)} y={p(1)} width={29} height={29} className="fill-player-2/25" />
      <rect x={p(2)} y={p(1)} width={29} height={29} className="fill-player-2/25" />
      <g strokeWidth={5} fill="none">
        <path className="stroke-player-1" d={`M${p(0)} ${p(0)}H${p(1)}V${p(1)}H${p(0)}Z`} />
        <path className="stroke-player-2" d={`M${p(1)} ${p(1)}H${p(3)}V${p(2)}H${p(1)}Z M${p(2)} ${p(1)}V${p(2)}`} />
        <path className="stroke-player-3" d={`M${p(2)} ${p(0)}H${p(3)} M${p(0)} ${p(2)}V${p(3)}H${p(1)}`} />
      </g>
      {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => <circle key={`${r}${c}`} cx={p(c)} cy={p(r)} r={5} className="fill-foreground/70" />))}
    </svg>
  );
}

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
