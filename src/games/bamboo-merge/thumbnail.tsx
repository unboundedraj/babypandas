/** Catalog picture: a corner of the tray, from a sprout to a panda. */
export function BambooMergeThumbnail({ className }: { className?: string }) {
  const tile = (x: number, y: number, cls: string, child: React.ReactNode) => (
    <g transform={`translate(${x} ${y})`}>
      <rect width="40" height="40" rx="9" className={cls} />
      {child}
    </g>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="10" y="4" width="100" height="96" rx="16" className="fill-[var(--bm-tray)]" />
      {tile(16, 10, "fill-[var(--bm-2)]", (
        <>
          <rect x="19" y="16" width="2.4" height="16" rx="1" className="fill-[var(--bm-stalk)]" />
          <path d="M20 20 c-6 0 -10 -4 -10 -8 c5 0 9 3 10 8 z M20 18 c5 0 9 -3 10 -7 c-5 0 -9 2 -10 7 z" className="fill-[var(--bm-leaf)]" />
        </>
      ))}
      {tile(64, 10, "fill-[var(--bm-5)]", <rect x="16" y="6" width="8" height="28" rx="3" className="fill-[var(--bm-stalk)]" />)}
      {tile(16, 56, "fill-[var(--bm-8)]", <path d="M6 30 C6 18 13 12 20 12 C27 12 34 18 34 30 Z" className="fill-[var(--bm-bao)]" />)}
      {tile(64, 56, "fill-[var(--bm-11)]", (
        <>
          <circle cx="11" cy="11" r="5" className="fill-[var(--bm-ink)]" />
          <circle cx="29" cy="11" r="5" className="fill-[var(--bm-ink)]" />
          <circle cx="20" cy="22" r="12" className="fill-[var(--bm-fur)]" />
          <ellipse cx="15" cy="21" rx="3" ry="4" className="fill-[var(--bm-ink)]" />
          <ellipse cx="25" cy="21" rx="3" ry="4" className="fill-[var(--bm-ink)]" />
          <ellipse cx="20" cy="27" rx="2" ry="1.4" className="fill-[var(--bm-ink)]" />
        </>
      ))}
    </svg>
  );
}
