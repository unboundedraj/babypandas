import { Piece } from "./art";

/** Catalog picture: a bamboo steamer with a few rows of dim sum. */
export function DimSumCrushThumbnail({ className }: { className?: string }) {
  const cells: [number, number, number, "none" | "row" | "bomb" | "rainbow"][] = [
    [0, 0, 0, "none"], [1, 0, 1, "none"], [2, 0, 2, "none"], [3, 0, 3, "none"],
    [0, 1, 2, "none"], [1, 1, 4, "row"], [2, 1, 5, "none"], [3, 1, 0, "none"],
    [0, 2, 3, "none"], [1, 2, 0, "none"], [2, 2, -1, "rainbow"], [3, 2, 1, "bomb"],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="16" className="fill-[var(--dc-steamer-dark)]" />
      <rect x="10" y="12" width="100" height="80" rx="12" className="fill-[var(--dc-steamer)]" />
      {cells.map(([c, r, k, s]) => (
        <svg key={`${c}-${r}`} x={14 + c * 23.5} y={16 + r * 24.5} width="23" height="23" viewBox="0 0 48 48">
          <Piece kind={k} special={s} />
        </svg>
      ))}
    </svg>
  );
}
