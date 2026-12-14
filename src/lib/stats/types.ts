/**
 * One finished game, from the point of view of this device's player ("me").
 * Same shape on the device (guests) and in MongoDB (signed-in players).
 */
import { GAME_MODES, type BotLevel, type GameMode } from "@/games/types";

export interface GamePlayerRecord {
  name: string;
  /** Set when this seat was a computer player. */
  bot?: BotLevel;
}

export type GameRecordResult = { status: "win"; winners: number[] } | { status: "draw" };

export interface GameRecord {
  /** Random id, so the same game is never saved twice. */
  id: string;
  slug: string;
  mode: GameMode;
  /** Milliseconds since epoch. */
  playedAt: number;
  players: GamePlayerRecord[];
  /** Seat index of this device's player, or null when nobody is "me" (e.g. pass and play with friends only). */
  me: number | null;
  result: GameRecordResult;
  moves?: number;
  durationMs?: number;
  /** Variant played, e.g. "35 pieces". */
  variant?: string;
}

export type Outcome = "won" | "lost" | "drawn" | "played";

const MODES: readonly GameMode[] = GAME_MODES;
const LEVELS: readonly BotLevel[] = ["easy", "medium", "hard"];

/** Validate anything (stored JSON, a request body) into a GameRecord, or undefined. */
export function parseGameRecord(raw: unknown): GameRecord | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !/^[\w-]{6,64}$/.test(r.id)) return undefined;
  if (typeof r.slug !== "string" || !/^[a-z0-9-]{1,40}$/.test(r.slug)) return undefined;
  if (!MODES.includes(r.mode as GameMode)) return undefined;
  if (typeof r.playedAt !== "number" || !Number.isFinite(r.playedAt)) return undefined;
  if (!Array.isArray(r.players) || r.players.length < 1 || r.players.length > 8) return undefined;
  const players: GamePlayerRecord[] = [];
  for (const p of r.players) {
    if (!p || typeof p !== "object") return undefined;
    const { name, bot } = p as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim() || name.length > 40) return undefined;
    if (bot !== undefined && !LEVELS.includes(bot as BotLevel)) return undefined;
    players.push(bot ? { name: name.trim(), bot: bot as BotLevel } : { name: name.trim() });
  }
  const me = r.me === null ? null : typeof r.me === "number" && Number.isInteger(r.me) && r.me >= 0 && r.me < players.length ? r.me : undefined;
  if (me === undefined) return undefined;
  const res = r.result as Record<string, unknown> | null;
  let result: GameRecordResult;
  if (res?.status === "draw") result = { status: "draw" };
  else if (
    res?.status === "win" &&
    Array.isArray(res.winners) &&
    res.winners.length > 0 &&
    res.winners.every((w) => Number.isInteger(w) && (w as number) >= 0 && (w as number) < players.length)
  )
    result = { status: "win", winners: [...new Set(res.winners as number[])] };
  else return undefined;
  const record: GameRecord = { id: r.id, slug: r.slug, mode: r.mode as GameMode, playedAt: r.playedAt, players, me, result };
  if (typeof r.moves === "number" && Number.isInteger(r.moves) && r.moves >= 0) record.moves = r.moves;
  if (typeof r.durationMs === "number" && Number.isFinite(r.durationMs) && r.durationMs >= 0) record.durationMs = r.durationMs;
  if (typeof r.variant === "string" && r.variant.trim() && r.variant.length <= 40) record.variant = r.variant.trim();
  return record;
}

export function outcomeFor(record: GameRecord): Outcome {
  if (record.me === null) return "played";
  if (record.result.status === "draw") return "drawn";
  return record.result.winners.includes(record.me) ? "won" : "lost";
}

/** Names of everyone except me (or everyone, when there is no "me"). */
export function opponents(record: GameRecord): GamePlayerRecord[] {
  return record.players.filter((_, i) => i !== record.me);
}

export interface Tally {
  played: number;
  won: number;
  lost: number;
  drawn: number;
}

export interface StatsSummary {
  total: Tally;
  bySlug: Record<string, Tally>;
}

const emptyTally = (): Tally => ({ played: 0, won: 0, lost: 0, drawn: 0 });

export function summarize(records: GameRecord[]): StatsSummary {
  const total = emptyTally();
  const bySlug: Record<string, Tally> = {};
  for (const record of records) {
    const tally = (bySlug[record.slug] ??= emptyTally());
    const outcome = outcomeFor(record);
    for (const t of [total, tally]) {
      t.played += 1;
      if (outcome === "won") t.won += 1;
      if (outcome === "lost") t.lost += 1;
      if (outcome === "drawn") t.drawn += 1;
    }
  }
  return { total, bySlug };
}

/** Wins as a share of decided-or-drawn games where I played, 0–100, or null if none. */
export function winRate(t: Tally): number | null {
  const counted = t.won + t.lost + t.drawn;
  return counted ? Math.round((t.won / counted) * 100) : null;
}

export function newRecordId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
