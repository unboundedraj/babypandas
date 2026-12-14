/**
 * The four player colours. Tailwind classes are written out in full so the
 * compiler can see them; never build them from strings.
 */
export const PLAYER_COLORS = ["player-1", "player-2", "player-3", "player-4"] as const;
export type PlayerColor = (typeof PLAYER_COLORS)[number];

export const colorNames: Record<PlayerColor, string> = {
  "player-1": "Blue",
  "player-2": "Pink",
  "player-3": "Mint",
  "player-4": "Amber",
};

export const colorClasses: Record<PlayerColor, { text: string; bg: string; soft: string; stroke: string; fill: string; ring: string; border: string; lineHover: string }> = {
  "player-1": { text: "text-player-1", bg: "bg-player-1", soft: "bg-player-1/15", stroke: "stroke-player-1", fill: "fill-player-1", ring: "ring-player-1", border: "border-player-1", lineHover: "group-hover/line:bg-player-1/60" },
  "player-2": { text: "text-player-2", bg: "bg-player-2", soft: "bg-player-2/15", stroke: "stroke-player-2", fill: "fill-player-2", ring: "ring-player-2", border: "border-player-2", lineHover: "group-hover/line:bg-player-2/60" },
  "player-3": { text: "text-player-3", bg: "bg-player-3", soft: "bg-player-3/15", stroke: "stroke-player-3", fill: "fill-player-3", ring: "ring-player-3", border: "border-player-3", lineHover: "group-hover/line:bg-player-3/60" },
  "player-4": { text: "text-player-4", bg: "bg-player-4", soft: "bg-player-4/15", stroke: "stroke-player-4", fill: "fill-player-4", ring: "ring-player-4", border: "border-player-4", lineHover: "group-hover/line:bg-player-4/60" },
};

/** Fixed hex values for canvas-confetti (it can't read CSS variables). */
export const confettiHex: Record<PlayerColor, string> = {
  "player-1": "#2f6bea",
  "player-2": "#e0468f",
  "player-3": "#2fb39a",
  "player-4": "#f0a23b",
};

export const isPlayerColor = (value: unknown): value is PlayerColor => PLAYER_COLORS.includes(value as PlayerColor);

export const classesFor = (color: string) => colorClasses[isPlayerColor(color) ? color : "player-1"];
