export function CarromThumbnail({ className }: { className?: string }) {
  const men: [number, number, string][] = [
    [60, 38, "fill-[var(--cr-white)] stroke-[var(--cr-white-edge)]"],
    [73, 45, "fill-[var(--cr-black)] stroke-[var(--cr-black-edge)]"],
    [73, 60, "fill-[var(--cr-white)] stroke-[var(--cr-white-edge)]"],
    [60, 67, "fill-[var(--cr-black)] stroke-[var(--cr-black-edge)]"],
    [47, 60, "fill-[var(--cr-white)] stroke-[var(--cr-white-edge)]"],
    [47, 45, "fill-[var(--cr-black)] stroke-[var(--cr-black-edge)]"],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="10" y="2" width="100" height="100" rx="10" className="fill-[var(--cr-frame)]" />
      <rect x="17" y="9" width="86" height="86" rx="3" className="fill-[var(--cr-wood)]" />
      {[
        [22, 14],
        [98, 14],
        [22, 90],
        [98, 90],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" className="fill-[var(--cr-pocket)]" />
      ))}
      <path d="M36 82h48M36 88h48" strokeWidth="1" className="stroke-[var(--cr-line)]" />
      <circle cx="60" cy="52" r="24" strokeWidth="1" className="fill-none stroke-[var(--cr-line)]" />
      {men.map(([x, y, cls]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="6" strokeWidth="1.5" className={cls} />
      ))}
      <circle cx="60" cy="52.5" r="6" strokeWidth="1.5" className="fill-[var(--cr-queen)] stroke-[var(--cr-queen-edge)]" />
      <circle cx="78" cy="85" r="8" strokeWidth="2" className="fill-[var(--cr-striker)] stroke-[var(--cr-striker-edge)]" />
    </svg>
  );
}
