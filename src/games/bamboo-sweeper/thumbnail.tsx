/** Catalog picture: a corner of the bamboo patch, a few tiles open with numbers, and a marker. */
export function BambooSweeperThumbnail({ className }: { className?: string }) {
  // 4 × 3 tiles: "h" hidden mat, a digit = open with that number, "0" open and clear, "m" marker.
  const tiles = ["0", "1", "h", "h", "0", "2", "m", "h", "0", "1", "3", "h"];
  const num: Record<string, string> = { "1": "fill-[var(--bs-n1)]", "2": "fill-[var(--bs-n2)]", "3": "fill-[var(--bs-n3)]" };
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--bs-frame)]" />
      {tiles.map((t, i) => {
        const x = 12 + (i % 4) * 25;
        const y = 14 + Math.floor(i / 4) * 25;
        const open = t !== "h" && t !== "m";
        return (
          <g key={i}>
            <rect x={x} y={y} width="23" height="23" rx="4" className={open ? "fill-[var(--bs-soil)]" : "fill-[var(--bs-mat)]"} />
            {!open && (
              <>
                <rect x={x} y={y} width="23" height="5" rx="3" className="fill-white/25" />
                <rect x={x} y={y + 10.5} width="23" height="1.6" className="fill-black/15" />
              </>
            )}
            {num[t] && (
              <text x={x + 11.5} y={y + 17.5} textAnchor="middle" fontSize="16" fontWeight="900" className={num[t]}>
                {t}
              </text>
            )}
            {t === "m" && (
              <>
                <rect x={x + 10} y={y + 3} width="3" height="17" rx="1.4" className="fill-[var(--bs-stake)]" />
                <path d={`M${x + 13} ${y + 4} c4 -1 6 1 9 0 c-1 2 -1 4 0 5 c-3 1 -5 -1 -9 0 z`} className="fill-[var(--bs-ribbon)]" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
