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
