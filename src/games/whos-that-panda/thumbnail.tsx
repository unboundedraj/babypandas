import { FACES } from "./faces";
import { PandaFace } from "./panda-face";

export function WhosThatPandaThumbnail({ className }: { className?: string }) {
  const shown = [FACES[1], FACES[6], FACES[11], FACES[14], FACES[19], FACES[21]];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-muted" />
      {shown.map((f, i) => {
        const x = 10 + (i % 3) * 35;
        const y = 12 + Math.floor(i / 3) * 42;
        const down = i === 1 || i === 3;
        return (
          <g key={f.id}>
            <rect x={x} y={y} width="31" height="38" rx="6" className={down ? "fill-background/40" : "fill-card stroke-highlight"} strokeWidth={i === 4 ? 2.5 : 0} />
            <svg x={x + 2} y={y + 3} width="27" height="27" opacity={down ? 0.2 : 1}>
              <PandaFace face={f} />
            </svg>
          </g>
        );
      })}
    </svg>
  );
}
