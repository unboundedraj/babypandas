/** Hand-drawn stage pictures for Bamboo Merge tiles (viewBox 48 × 48, theme-free colours set in CSS tokens). */

const ink = "fill-[var(--bm-ink)]";
const fur = "fill-[var(--bm-fur)]";
const leaf = "fill-[var(--bm-leaf)]";
const stalk = "fill-[var(--bm-stalk)]";

function PandaFace({ scale = 1, blush = false, crown, glow }: { scale?: number; blush?: boolean; crown?: "gold" | "moon" | "star" | "king" | "legend"; glow?: boolean }) {
  return (
    <g transform={`translate(24 26) scale(${scale}) translate(-24 -26)`}>
      {glow && <circle cx="24" cy="26" r="21" className="fill-[var(--bm-glow)] opacity-60" />}
      <circle cx="13" cy="14" r="6" className={ink} />
      <circle cx="35" cy="14" r="6" className={ink} />
      <circle cx="24" cy="27" r="15" className={fur} />
      <ellipse cx="17.5" cy="25.5" rx="4" ry="5.2" transform="rotate(-25 17.5 25.5)" className={ink} />
      <ellipse cx="30.5" cy="25.5" rx="4" ry="5.2" transform="rotate(25 30.5 25.5)" className={ink} />
      <circle cx="18.4" cy="24.4" r="1.4" className={fur} />
      <circle cx="29.6" cy="24.4" r="1.4" className={fur} />
      <ellipse cx="24" cy="32" rx="2.6" ry="1.8" className={ink} />
      <path d="M21 35 Q24 37.5 27 35" strokeWidth="1.3" strokeLinecap="round" className="fill-none stroke-[var(--bm-ink)]" />
      {blush && (
        <>
          <ellipse cx="14.5" cy="32" rx="2.6" ry="1.6" className="fill-[var(--bm-blush)]" />
          <ellipse cx="33.5" cy="32" rx="2.6" ry="1.6" className="fill-[var(--bm-blush)]" />
        </>
      )}
      {crown === "gold" && <path d="M15 10 L18 4 L21 9 L24 3 L27 9 L30 4 L33 10 Z" className="fill-[var(--bm-gold)]" />}
      {crown === "moon" && <path d="M31 3 A7 7 0 1 0 38 11 A5.5 5.5 0 1 1 31 3 Z" className="fill-[var(--bm-gold)]" />}
      {crown === "star" && <path d="M24 1 L26.4 6.4 L32 6.8 L27.7 10.4 L29 16 L24 13 L19 16 L20.3 10.4 L16 6.8 L21.6 6.4 Z" className="fill-[var(--bm-gold)]" />}
      {(crown === "king" || crown === "legend") && (
        <>
          <path d="M13 12 L15 3 L20 8 L24 1 L28 8 L33 3 L35 12 Z" className="fill-[var(--bm-gold)]" />
          <circle cx="24" cy="8" r="1.6" className="fill-[var(--bm-blush)]" />
        </>
      )}
    </g>
  );
}

export function StageArt({ level }: { level: number }) {
  switch (level) {
    case 1:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M24 12 C31 20 32 30 24 36 C16 30 17 20 24 12 Z" className="fill-[var(--bm-seed)]" />
          <path d="M24 16 C27 21 27 28 24 32" strokeWidth="1.5" strokeLinecap="round" className="fill-none stroke-white/40" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <ellipse cx="24" cy="38" rx="12" ry="3.5" className="fill-[var(--bm-seed)] opacity-70" />
          <rect x="22.8" y="20" width="2.4" height="18" rx="1.2" className={stalk} />
          <path d="M24 24 C17 24 12 19 12 14 C18 14 23 18 24 24 Z" className={leaf} />
          <path d="M24 21 C30 21 35 17 36 12 C30 12 25 15 24 21 Z" className={leaf} />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M24 6 C30 16 33 28 31 40 L17 40 C15 28 18 16 24 6 Z" className={stalk} />
          <path d="M18 30 C22 27 26 27 30.5 30 M17.5 22 C21 19 27 19 30 22" strokeWidth="1.6" className="fill-none stroke-black/20" />
          <path d="M24 10 C20 6 15 6 12 8 C16 11 20 12 24 10 Z" className={leaf} />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <rect x="19" y="4" width="10" height="40" rx="4" className={stalk} />
          {[14, 26, 38].map((y) => (
            <rect key={y} x="18.5" y={y} width="11" height="2.4" rx="1.2" className="fill-black/20" />
          ))}
          <rect x="21" y="6" width="2.2" height="36" rx="1.1" className="fill-white/35" />
          <path d="M29 15 C35 12 40 13 43 10 C40 17 34 18 29 17 Z" className={leaf} />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          {[-38, -12, 14, 40].map((a, i) => (
            <path key={i} d="M24 40 C21 30 21 16 24 6 C27 16 27 30 24 40 Z" transform={`rotate(${a} 24 40)`} className={leaf} />
          ))}
          <circle cx="24" cy="40" r="2.5" className={stalk} />
        </svg>
      );
    case 6:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          {[12, 21, 30].map((x, i) => (
            <g key={x}>
              <rect x={x} y={6 + (i % 2) * 4} width="7" height={36 - (i % 2) * 4} rx="3" className={stalk} />
              <rect x={x} y="22" width="7" height="2" className="fill-black/20" />
            </g>
          ))}
          <rect x="10" y="30" width="29" height="4" rx="2" className="fill-[var(--bm-rope)]" />
        </svg>
      );
    case 7:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <ellipse cx="24" cy="41" rx="20" ry="4" className="fill-[var(--bm-seed)] opacity-60" />
          {[8, 15, 22, 29, 36].map((x, i) => (
            <g key={x}>
              <rect x={x} y={4 + (i % 3) * 5} width="4.5" height={37 - (i % 3) * 5} rx="2" className={stalk} />
              <path d={`M${x + 4.5} ${14 + (i % 3) * 5} c4 -3 7 -3 9 -5 c-2 5 -6 6 -9 6 z`} className={leaf} />
            </g>
          ))}
        </svg>
      );
    case 8:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <ellipse cx="24" cy="38" rx="17" ry="4" className="fill-black/15" />
          <path d="M7 34 C7 19 15 12 24 12 C33 12 41 19 41 34 C41 38 7 38 7 34 Z" className="fill-[var(--bm-bao)]" />
          {[-2, -1, 0, 1, 2].map((k) => (
            <path key={k} d={`M24 13 Q${24 + k * 3} 20 ${24 + k * 6} 26`} strokeWidth="1.3" strokeLinecap="round" className="fill-none stroke-black/15" />
          ))}
          <ellipse cx="18" cy="20" rx="4" ry="2.2" className="fill-white/50" />
        </svg>
      );
    case 9:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M8 12 L16 8 L18 18 Z M40 12 L32 8 L30 18 Z" className="fill-[var(--bm-redpanda)]" />
          <ellipse cx="24" cy="27" rx="16" ry="14" className="fill-[var(--bm-redpanda)]" />
          <path d="M11 27 C14 34 19 37 24 37 C29 37 34 34 37 27 C33 31 28 30 24 33 C20 30 15 31 11 27 Z" className={fur} />
          <ellipse cx="17" cy="20" rx="4" ry="3" className="fill-white/90" />
          <ellipse cx="31" cy="20" rx="4" ry="3" className="fill-white/90" />
          <circle cx="18" cy="25" r="2" className={ink} />
          <circle cx="30" cy="25" r="2" className={ink} />
          <ellipse cx="24" cy="30" rx="2.4" ry="1.7" className={ink} />
        </svg>
      );
    case 10:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <PandaFace scale={0.82} blush />
        </svg>
      );
    case 11:
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <PandaFace blush />
        </svg>
      );
    default: {
      const crowns = ["gold", "moon", "star", "king", "legend"] as const;
      return (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <PandaFace crown={crowns[Math.min(crowns.length - 1, level - 12)]} glow />
        </svg>
      );
    }
  }
}
