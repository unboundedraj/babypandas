import { cn } from "@/lib/utils";

const INK = "#20222a";
const FUR = "#fbfaf6";

export type PandaPose = "stand" | "sit" | "sleep";

/** Scarf colours by player colour token (fixed hex so the SVG reads well on both themes). */
export const scarfHex = {
  "player-1": "#2f6bea",
  "player-2": "#e0468f",
  "player-3": "#2fb39a",
  "player-4": "#f0a23b",
} as const;
export type ScarfColor = keyof typeof scarfHex;

/**
 * A full-body cartoon panda facing right. Limbs carry classes the CSS
 * animates per state (see "Panda play zone" in globals.css).
 */
export function PandaFigure({
  scarf,
  pose = "stand",
  prop,
  className,
}: {
  scarf: ScarfColor;
  pose?: PandaPose;
  prop?: "phone";
  className?: string;
}) {
  const color = scarfHex[scarf];
  const sitting = pose !== "stand";
  return (
    <svg viewBox="0 0 100 120" className={cn("bp-panda-svg overflow-visible dark:[filter:drop-shadow(0_0_1px_rgb(255_255_255/0.5))]", className)} aria-hidden="true">
      <ellipse cx="50" cy="116" rx="28" ry="4" fill="#000" fillOpacity={0.12} />
      <g className="bp-panda-bob">
        {sitting ? (
          <>
            <rect x="26" y="100" width="18" height="12" rx="6" fill={INK} />
            <rect x="58" y="100" width="18" height="12" rx="6" fill={INK} />
          </>
        ) : (
          <>
            <rect className="bp-leg bp-leg-back" x="31" y="90" width="14" height="22" rx="7" fill={INK} />
            <rect className="bp-leg bp-leg-front" x="55" y="90" width="14" height="22" rx="7" fill={INK} />
          </>
        )}
        <rect className="bp-arm bp-arm-back" x="22" y="62" width="11" height="27" rx="5.5" fill={INK} />
        <ellipse cx="50" cy={sitting ? 86 : 80} rx="27" ry={sitting ? 22 : 24} fill={FUR} stroke={INK} strokeOpacity={0.12} strokeWidth={1.5} />
        <rect x="29" y="56" width="44" height="9" rx="4.5" fill={color} />
        <path d="M62 61l7 12-6 2-5-12z" fill={color} />
        <g className="bp-arm bp-arm-front">
          <rect x="66" y="62" width="11" height="27" rx="5.5" fill={INK} />
          {prop === "phone" && <rect x="70" y="80" width="9" height="15" rx="2" fill="#cfe0ff" stroke={INK} strokeWidth={2} />}
        </g>
        <g className="bp-panda-head">
          <circle cx="32" cy="17" r="9" fill={INK} />
          <circle cx="72" cy="17" r="9" fill={INK} />
          <circle cx="52" cy="39" r="26" fill={FUR} stroke={INK} strokeOpacity={0.12} strokeWidth={1.5} />
          <ellipse cx="43" cy="39" rx="7" ry="9" transform="rotate(-25 43 39)" fill={INK} />
          <ellipse cx="63" cy="39" rx="7" ry="9" transform="rotate(25 63 39)" fill={INK} />
          {pose === "sleep" ? (
            <>
              <path d="M39 40q4 3 8 0" fill="none" stroke={FUR} strokeWidth={2} strokeLinecap="round" />
              <path d="M59 40q4 3 8 0" fill="none" stroke={FUR} strokeWidth={2} strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="44" cy="38" r="3.2" fill={FUR} />
              <circle cx="62" cy="38" r="3.2" fill={FUR} />
              <circle cx="45" cy="38.4" r="1.7" fill={INK} />
              <circle cx="63" cy="38.4" r="1.7" fill={INK} />
            </>
          )}
          <ellipse cx="54" cy="49" rx="3.6" ry="2.6" fill={INK} />
          <path d="M50 53.5q4 3 8 0" fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
          <ellipse cx="35" cy="49" rx="4" ry="2.5" fill="#e0468f" fillOpacity={0.35} />
          <ellipse cx="70" cy="49" rx="4" ry="2.5" fill="#e0468f" fillOpacity={0.35} />
        </g>
      </g>
    </svg>
  );
}
