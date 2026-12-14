export function FourInARowThumbnail({ className }: { className?: string }) {
  const discs: Record<string, string> = {
    "0-3": "fill-player-2", "1-3": "fill-player-1", "2-3": "fill-player-2", "3-3": "fill-player-1",
    "1-2": "fill-player-2", "2-2": "fill-player-1", "3-2": "fill-player-2",
    "2-1": "fill-player-2", "3-1": "fill-player-1", "3-0": "fill-player-2",
  };
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="4" width="112" height="96" rx="14" className="fill-primary/15 stroke-primary/40" strokeWidth={2} />
      {Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 5 }, (_, col) => (
          <circle
            key={`${row}-${col}`}
            cx={20 + col * 20}
            cy={22 + row * 20}
            r={7.5}
            className={discs[`${col}-${row}`] ?? "fill-background"}
          />
        )),
      )}
    </svg>
  );
}
