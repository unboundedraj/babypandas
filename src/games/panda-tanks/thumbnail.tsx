/** Catalog picture: a courtyard corner, two tanks and a shell bouncing off a bamboo wall. */
export function PandaTanksThumbnail({ className }: { className?: string }) {
  const tank = (x: number, y: number, a: number, fill: string) => (
    <g transform={`translate(${x} ${y}) rotate(${a})`}>
      <rect x="-15" y="-13" width="30" height="7" rx="3" className="fill-[var(--tk-tread)]" />
      <rect x="-15" y="6" width="30" height="7" rx="3" className="fill-[var(--tk-tread)]" />
      <rect x="-12" y="-8" width="24" height="16" rx="4" className={fill} />
      <rect x="4" y="-2" width="17" height="4" rx="2" className="fill-[var(--tk-barrel)]" />
      <circle cx="-4" cy="-5.5" r="2.4" className="fill-[var(--tk-ink)]" />
      <circle cx="-4" cy="5.5" r="2.4" className="fill-[var(--tk-ink)]" />
      <circle cx="-1" cy="0" r="6" className="fill-[var(--tk-fur)]" />
      <ellipse cx="2" cy="-2.2" rx="1.8" ry="1.3" className="fill-[var(--tk-ink)]" />
      <ellipse cx="2" cy="2.2" rx="1.8" ry="1.3" className="fill-[var(--tk-ink)]" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--tk-floor)]" />
      <rect x="52" y="20" width="14" height="44" rx="3" className="fill-[var(--tk-bamboo)]" />
      <rect x="52" y="40" width="14" height="4" className="fill-[var(--tk-rope)]" />
      <path d="M30 70 L59 74 L86 40" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" className="fill-none stroke-[var(--tk-ink)] opacity-40" />
      <circle cx="86" cy="40" r="3.5" className="fill-white stroke-[var(--player-1)]" strokeWidth="1.5" />
      {tank(26, 72, -8, "fill-player-1")}
      {tank(92, 30, 150, "fill-player-2")}
    </svg>
  );
}
