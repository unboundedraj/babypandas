/** Catalog picture: a little pagoda with a storey sliding in. */
export function PagodaStackThumbnail({ className }: { className?: string }) {
  const storey = (x: number, y: number, w: number, roof: string) => (
    <g>
      <rect x={x + 4} y={y + 7} width={w - 8} height="9" className="fill-[var(--ps2-wall)]" />
      <rect x={x + 4} y={y + 7} width="2" height="9" className="fill-[var(--ps2-pillar)]" />
      <rect x={x + w - 6} y={y + 7} width="2" height="9" className="fill-[var(--ps2-pillar)]" />
      <path d={`M${x - 5} ${y + 7} Q${x} ${y + 8} ${x + 4} ${y + 8} L${x + w - 4} ${y + 8} Q${x + w} ${y + 8} ${x + w + 5} ${y + 7} L${x + w - 3} ${y} L${x + 3} ${y} Z`} className={roof} />
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--ps2-sky)]" />
      <rect x="30" y="84" width="60" height="10" className="fill-[var(--ps2-stone)]" />
      {storey(34, 68, 52, "fill-[var(--ps2-roof-1)]")}
      {storey(37, 52, 46, "fill-[var(--ps2-roof-2)]")}
      {storey(37, 36, 46, "fill-[var(--ps2-roof-3)]")}
      {storey(62, 18, 46, "fill-[var(--ps2-roof-4)]")}
      <path d="M58 26 h-8 M58 22 h-12" strokeWidth="2" strokeLinecap="round" className="stroke-[var(--ps2-ink)] opacity-30" />
    </svg>
  );
}
