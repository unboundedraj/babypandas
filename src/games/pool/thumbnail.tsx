export function PoolThumbnail({ className }: { className?: string }) {
  const balls: [number, number, string][] = [
    [74, 52, "fill-[var(--pool-ball-1)]"],
    [81, 48, "fill-[var(--pool-ball-3)]"],
    [81, 56, "fill-[var(--pool-ball-2)]"],
    [88, 44, "fill-[var(--pool-ball-5)]"],
    [88, 52, "fill-[var(--pool-ball-8)]"],
    [88, 60, "fill-[var(--pool-ball-6)]"],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="14" width="112" height="76" rx="12" className="fill-[var(--pool-rail)]" />
      <rect x="12" y="22" width="96" height="60" rx="4" className="fill-[var(--pool-felt)]" />
      {[
        [12, 22],
        [60, 20],
        [108, 22],
        [12, 82],
        [60, 84],
        [108, 82],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" className="fill-[var(--pool-pocket)]" />
      ))}
      <line x1="30" y1="52" x2="68" y2="52" strokeWidth={1.5} strokeDasharray="3 3" className="stroke-white/70" />
      <line x1="6" y1="60" x2="24" y2="54" strokeWidth={3} strokeLinecap="round" className="stroke-[var(--pool-stick)]" />
      <circle cx="30" cy="52" r="4" className="fill-[var(--pool-cue)]" />
      {balls.map(([x, y, cls]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4" className={cls} />
      ))}
    </svg>
  );
}
