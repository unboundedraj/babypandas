/**
 * The setup chosen on /games/[slug], carried to /play/[slug] in the URL:
 *   ?mode=local&name=Ana&name=Ben&color=player-1&color=player-2
 *   ?mode=bot&name=Ana&color=player-1&level=hard
 * Parsing never throws: anything missing or invalid falls back to a default.
 */
import { cleanName } from "@/lib/settings";
import { PLAYER_COLORS, isPlayerColor, type PlayerColor } from "./colors";
import { playerCounts, variantOf, type BotLevel, type GameMeta, type GameMode, type Player } from "./types";

export const BOT_LEVELS: readonly BotLevel[] = ["easy", "medium", "hard"];
export const BOT_NAME = "Panda Bot";

export interface PlaySetup {
  mode: Exclude<GameMode, "online" | "solo">;
  /** Seats in order. In bot mode, seat 0 is the human and the rest are bots. */
  players: Player[];
  level: BotLevel;
  /** Seat of this device's player, for stats. */
  me: number;
  /** The chosen way to play, for games with `meta.variants`. */
  variant?: string;
}

export interface SetupParams {
  get(name: string): string | null;
  getAll(name: string): string[];
}

function uniqueColors(wanted: (string | undefined)[], count: number): PlayerColor[] {
  const result: PlayerColor[] = [];
  for (let i = 0; i < count; i++) {
    const want = wanted[i];
    if (isPlayerColor(want) && !result.includes(want)) result.push(want);
    else result.push(PLAYER_COLORS.find((c) => !result.includes(c) && !wanted.slice(i + 1).includes(c)) ?? PLAYER_COLORS.find((c) => !result.includes(c))!);
  }
  return result;
}

export function parsePlaySetup(params: SetupParams, meta: GameMeta): PlaySetup {
  const modeParam = params.get("mode");
  const mode: PlaySetup["mode"] = modeParam === "bot" && meta.modes.includes("bot") ? "bot" : "local";
  const level = BOT_LEVELS.includes(params.get("level") as BotLevel) ? (params.get("level") as BotLevel) : "medium";
  const names = params.getAll("name").map(cleanName);
  const wantedColors = params.getAll("color");

  let count: number;
  if (mode === "bot") count = Math.max(2, meta.minPlayers);
  else {
    count = Math.min(meta.maxPlayers, Math.max(meta.minPlayers, names.length));
    // Round up to a count the game allows (three names in carrom make a game of four).
    count = playerCounts(meta).find((n) => n >= count) ?? meta.maxPlayers;
  }

  const colors = uniqueColors(wantedColors, count);
  const players: Player[] = Array.from({ length: count }, (_, i) => {
    const isBot = mode === "bot" && i > 0;
    const name = isBot ? (count > 2 ? `${BOT_NAME} ${i}` : BOT_NAME) : names[i] || (i === 0 && mode === "bot" ? "You" : `Player ${i + 1}`);
    return { id: `p${i + 1}`, name, color: colors[i], ...(isBot ? { isBot: true } : {}) };
  });
  const variant = variantOf(meta, params.get("variant"), mode);
  return { mode, players, level, me: 0, ...(variant ? { variant } : {}) };
}

export function playHref(slug: string, setup: { mode: PlaySetup["mode"]; names: string[]; colors: string[]; level?: BotLevel; variant?: string }): string {
  const q = new URLSearchParams();
  q.set("mode", setup.mode);
  for (const n of setup.names) q.append("name", n);
  for (const c of setup.colors) q.append("color", c);
  if (setup.mode === "bot" && setup.level) q.set("level", setup.level);
  if (setup.variant) q.set("variant", setup.variant);
  return `/play/${slug}?${q.toString()}`;
}
