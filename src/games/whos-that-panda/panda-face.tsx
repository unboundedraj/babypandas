import { cn } from "@/lib/utils";
import type { Face } from "./faces";

/** Scarves use the player colours (literal class names, so Tailwind keeps them). */
const SCARF: Record<Exclude<Face["scarf"], "none">, string> = {
  blue: "fill-player-1",
  pink: "fill-player-2",
  mint: "fill-player-3",
  amber: "fill-player-4",
};

/** One panda, drawn from its traits. The colours are `--wp-*` tokens. */
export function PandaFace({ face, className }: { face: Face; className?: string }) {
  const { hat, scarf, mood, glasses, freckles, bamboo } = face;
  return (
    <svg viewBox="0 0 100 100" className={cn("block", className)} aria-hidden="true">
      {/* Ears */}
      <circle cx="24" cy="26" r="12" className="fill-[var(--wp-ink)]" />
      <circle cx="76" cy="26" r="12" className="fill-[var(--wp-ink)]" />
      {/* Body peeking up from the bottom, with the scarf */}
      <ellipse cx="50" cy="98" rx="34" ry="16" className="fill-[var(--wp-ink)]" />
      {scarf !== "none" && (
        <g className={SCARF[scarf]}>
          <rect x="22" y="78" width="56" height="10" rx="5" />
          <rect x="58" y="82" width="9" height="16" rx="3" />
        </g>
      )}
      {/* Head */}
      <ellipse cx="50" cy="52" rx="34" ry="31" className="fill-[var(--wp-fur)] stroke-[var(--wp-ink)]" strokeWidth="2" />
      {/* Eye patches, slanting down and out */}
      <ellipse cx="36" cy="50" rx="9" ry="11.5" transform="rotate(28 36 50)" className="fill-[var(--wp-ink)]" />
      <ellipse cx="64" cy="50" rx="9" ry="11.5" transform="rotate(-28 64 50)" className="fill-[var(--wp-ink)]" />
      {mood === "sleepy" ? (
        <g className="fill-none stroke-[var(--wp-fur)]" strokeWidth="2.4" strokeLinecap="round">
          <path d="M31 50Q36 54 41 50" />
          <path d="M59 50Q64 54 69 50" />
        </g>
      ) : (
        <g className="fill-[var(--wp-fur)]">
          <circle cx="37" cy="49" r={mood === "surprised" ? 4.6 : 3.6} />
          <circle cx="63" cy="49" r={mood === "surprised" ? 4.6 : 3.6} />
          <circle cx="38.2" cy="50.2" r="1.7" className="fill-[var(--wp-ink)]" />
          <circle cx="61.8" cy="50.2" r="1.7" className="fill-[var(--wp-ink)]" />
        </g>
      )}
      {glasses && (
        <g className="fill-none stroke-[var(--wp-frame)]" strokeWidth="2.6">
          <circle cx="36" cy="49" r="11" />
          <circle cx="64" cy="49" r="11" />
          <path d="M47 48Q50 45 53 48" />
        </g>
      )}
      {/* Nose and mouth */}
      <ellipse cx="50" cy="62" rx="4.6" ry="3.2" className="fill-[var(--wp-ink)]" />
      {mood === "happy" && <path d="M43 67Q50 74 57 67" strokeWidth="2.2" strokeLinecap="round" className="fill-none stroke-[var(--wp-ink)]" />}
      {mood === "sleepy" && <path d="M46 69H54" strokeWidth="2.2" strokeLinecap="round" className="stroke-[var(--wp-ink)]" />}
      {mood === "surprised" && <ellipse cx="50" cy="70" rx="3.2" ry="4" className="fill-[var(--wp-ink)]" />}
      {/* Cheeks */}
      <ellipse cx="27" cy="64" rx="5" ry="3" className="fill-[var(--wp-blush)]" opacity="0.7" />
      <ellipse cx="73" cy="64" rx="5" ry="3" className="fill-[var(--wp-blush)]" opacity="0.7" />
      {freckles && (
        <g className="fill-[var(--wp-freckle)]">
          <circle cx="24" cy="61" r="1.2" />
          <circle cx="28" cy="59" r="1.2" />
          <circle cx="30" cy="63" r="1.2" />
          <circle cx="76" cy="61" r="1.2" />
          <circle cx="72" cy="59" r="1.2" />
          <circle cx="70" cy="63" r="1.2" />
        </g>
      )}
      {mood === "sleepy" && (
        <text x="78" y="20" fontSize="13" fontWeight="900" className="fill-[var(--wp-frame)]">
          z
        </text>
      )}
      {/* Headwear */}
      {hat === "beanie" && (
        <g>
          <path d="M22 34Q24 8 50 7Q76 8 78 34Z" className="fill-[var(--wp-beanie)]" />
          <rect x="19" y="29" width="62" height="9" rx="4.5" className="fill-[var(--wp-beanie-band)]" />
          <circle cx="50" cy="6" r="5" className="fill-[var(--wp-beanie-band)]" />
        </g>
      )}
      {hat === "bow" && (
        <g className="fill-[var(--wp-bow)]">
          <path d="M50 22L34 13V31Z" />
          <path d="M50 22L66 13V31Z" />
          <circle cx="50" cy="22" r="4.5" />
        </g>
      )}
      {hat === "leaf" && (
        <g>
          <path d="M50 22Q49 14 52 8" strokeWidth="2" className="fill-none stroke-[var(--wp-leaf-dark)]" />
          <path d="M51 10Q64 2 74 9Q63 18 51 10Z" className="fill-[var(--wp-leaf)]" />
          <path d="M51 10Q63 8 72 9" strokeWidth="1" className="fill-none stroke-[var(--wp-leaf-dark)]" />
        </g>
      )}
      {bamboo && (
        <g>
          <rect x="80" y="54" width="7" height="46" rx="3" className="fill-[var(--wp-leaf)] stroke-[var(--wp-leaf-dark)]" strokeWidth="1.2" />
          <path d="M80 70H87M80 86H87" strokeWidth="1.5" className="stroke-[var(--wp-leaf-dark)]" />
          <path d="M86 58Q96 50 99 56Q92 61 86 58Z" className="fill-[var(--wp-leaf)]" />
          <ellipse cx="79" cy="82" rx="7" ry="6" className="fill-[var(--wp-ink)]" />
        </g>
      )}
    </svg>
  );
}
