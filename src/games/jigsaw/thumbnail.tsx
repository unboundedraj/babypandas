import { edgesFor, piecePath } from "./engine";

/** Four interlocking pieces in the player colours, one lifted out. */
export function JigsawThumbnail({ className }: { className?: string }) {
  const edges = edgesFor(2, 2, 4);
  const fills = ["fill-player-1", "fill-player-2", "fill-player-3", "fill-player-4"];
  const w = 44;
  const t = 11;
  return (
    <svg viewBox="0 0 140 120" className={className} aria-hidden="true">
      {edges.map((e, i) => {
        const x = 14 + (i % 2) * w + (i === 3 ? 18 : 0);
        const y = 10 + Math.floor(i / 2) * w + (i === 3 ? 10 : 0);
        return (
          <g key={i} transform={`translate(${x - t} ${y - t})${i === 3 ? " rotate(8 55 55)" : ""}`}>
            <path d={piecePath(e, w, w, t)} className={fills[i]} stroke="currentColor" strokeOpacity={0.25} strokeWidth={2} />
          </g>
        );
      })}
    </svg>
  );
}
