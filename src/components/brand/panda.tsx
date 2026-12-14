import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const INK = "fill-[oklch(0.21_0.012_265)]";
const FUR = "fill-[oklch(0.99_0.004_85)]";

/**
 * The babypandas panda head. Fixed panda colours in both themes; in dark mode
 * the black parts get a faint outline so they stay visible.
 * `crop` cuts the chin off (for peeking over an edge).
 */
export function PandaHead({ className, style, crop = false }: { className?: string; style?: CSSProperties; crop?: boolean }) {
  return (
    <svg viewBox={crop ? "0 0 200 112" : "0 0 200 134"} className={className} style={style} aria-hidden="true">
      <g className="stroke-[oklch(1_0_0/0)] dark:stroke-[oklch(1_0_0/0.25)]" strokeWidth={2}>
        <circle cx="52" cy="34" r="22" className={INK} />
        <circle cx="148" cy="34" r="22" className={INK} />
      </g>
      <ellipse cx="100" cy="74" rx="66" ry="56" className={cn(FUR, "stroke-[oklch(0.21_0.012_265/0.12)]")} strokeWidth={2} />
      <ellipse cx="74" cy="70" rx="15" ry="19" transform="rotate(-28 74 70)" className={INK} />
      <ellipse cx="126" cy="70" rx="15" ry="19" transform="rotate(28 126 70)" className={INK} />
      <circle cx="77" cy="67" r="6" className={FUR} />
      <circle cx="123" cy="67" r="6" className={FUR} />
      <circle cx="78.5" cy="68" r="3" className={INK} />
      <circle cx="121.5" cy="68" r="3" className={INK} />
      <ellipse cx="62" cy="92" rx="9" ry="5.5" className="fill-player-2/35" />
      <ellipse cx="138" cy="92" rx="9" ry="5.5" className="fill-player-2/35" />
      <ellipse cx="100" cy="88" rx="8" ry="5.5" className={INK} />
      <path d="M92 98q8 7 16 0" fill="none" strokeWidth={3} strokeLinecap="round" className="stroke-[oklch(0.21_0.012_265)]" />
    </svg>
  );
}
