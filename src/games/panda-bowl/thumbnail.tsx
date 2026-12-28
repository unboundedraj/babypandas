export function PandaBowlThumbnail({ className }: { className?: string }) {
  const pins: [number, number, number][] = [
    [60, 34, 1],
    [52, 26, 0.9],
    [68, 26, 0.9],
    [44, 19, 0.82],
    [60, 19, 0.82],
    [76, 19, 0.82],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--bw-bg-low)]" />
      <path d="M44 10H76L100 98H20Z" className="fill-[var(--bw-lane)]" />
      <path d="M52 66l2 6h-4zM60 66l2 6h-4zM68 66l2 6h-4z" className="fill-[var(--bw-arrow)]" />
      {pins
        .slice()
        .reverse()
        .map(([x, y, s]) => (
          <g key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M-3 8C-6 4-5 0-2 -2C-2 -4-4 -6 0 -8C4 -6 2 -4 2 -2C5 0 6 4 3 8Z" strokeWidth="0.8" className="fill-[var(--bw-pin)] stroke-[var(--bw-pin-ink)]" />
            <circle cx="-2.2" cy="-7.6" r="1.2" className="fill-[var(--bw-pin-ink)]" />
            <circle cx="2.2" cy="-7.6" r="1.2" className="fill-[var(--bw-pin-ink)]" />
            <rect x="-2" y="-2.6" width="4" height="1" className="fill-[var(--bw-pin-band)]" />
          </g>
        ))}
      <circle cx="58" cy="84" r="11" className="fill-[var(--bw-ball)]" />
      <circle cx="54" cy="80" r="4" className="fill-[var(--bw-ball-2)]" opacity="0.6" />
      <circle cx="55" cy="86" r="1.6" className="fill-[var(--bw-shadow)]" />
      <circle cx="61" cy="86" r="1.6" className="fill-[var(--bw-shadow)]" />
    </svg>
  );
}
