/** Catalog picture: glowing lanterns hanging in a cluster, one flying up. */
export function LanternPopThumbnail({ className }: { className?: string }) {
  const cols = ["fill-[var(--lp-red)]", "fill-[var(--lp-gold)]", "fill-[var(--lp-jade)]", "fill-[var(--lp-blue)]", "fill-[var(--lp-pink)]"];
  const l = (x: number, y: number, i: number) => (
    <g key={`${x}-${y}`}>
      <ellipse cx={x} cy={y} rx="8.5" ry="7.5" className={cols[i % cols.length]} />
      <rect x={x - 4} y={y - 9} width="8" height="2.5" className="fill-[var(--lp-trim)]" />
      <rect x={x - 4} y={y + 6.5} width="8" height="2.5" className="fill-[var(--lp-trim)]" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--lp-sky-top)]" />
      {[0, 1, 2, 3, 4, 5].map((c) => l(20 + c * 16, 20, c))}
      {[0, 1, 2, 3, 4].map((c) => l(28 + c * 16, 34, c + 2))}
      {[1, 2, 3].map((c) => l(20 + c * 16, 48, c + 1))}
      {l(66, 78, 3)}
      <path d="M66 70 L58 56" strokeWidth="2" strokeDasharray="2 3" strokeLinecap="round" className="stroke-white/60" />
    </svg>
  );
}
