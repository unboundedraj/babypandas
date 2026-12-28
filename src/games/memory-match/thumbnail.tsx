export function MemoryMatchThumbnail({ className }: { className?: string }) {
  const back = (x: number, y: number, r: number) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x="-15" y="-20" width="30" height="40" rx="4" className="fill-[var(--mm-back)]" />
      <rect x="-12" y="-17" width="24" height="34" rx="2.5" fill="none" className="stroke-[var(--mm-gold)]" strokeWidth="1" />
      <circle r="6" fill="none" className="stroke-[var(--mm-gold)]" strokeWidth="1" />
    </g>
  );
  const front = (x: number, y: number, r: number) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x="-15" y="-20" width="30" height="40" rx="4" className="fill-[var(--mm-paper)] stroke-[var(--mm-paper-edge)]" strokeWidth="1" />
      <rect x="-12" y="-17" width="24" height="34" rx="2.5" fill="none" className="stroke-[var(--mm-gold)]" strokeWidth="0.7" />
      {/* A little panda face. */}
      <circle cx="-5.5" cy="-7" r="3" className="fill-[var(--mm-ink)]" />
      <circle cx="5.5" cy="-7" r="3" className="fill-[var(--mm-ink)]" />
      <ellipse cx="0" cy="0" rx="8.5" ry="7.5" className="fill-[var(--mm-fur)] stroke-[var(--mm-paper-edge)]" strokeWidth="0.6" />
      <ellipse cx="-3" cy="-0.5" rx="2" ry="2.8" transform="rotate(30 -3 -0.5)" className="fill-[var(--mm-ink)]" />
      <ellipse cx="3" cy="-0.5" rx="2" ry="2.8" transform="rotate(-30 3 -0.5)" className="fill-[var(--mm-ink)]" />
      <ellipse cx="0" cy="3" rx="1.4" ry="1" className="fill-[var(--mm-ink)]" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      {back(24, 34, -8)}
      {back(60, 30, 4)}
      {front(96, 36, 8)}
      {front(30, 74, 6)}
      {back(64, 72, -4)}
      {back(98, 76, -10)}
    </svg>
  );
}
