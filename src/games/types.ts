/**
 * Core game plug-in contract. Engines must be plain TypeScript (no React, no
 * browser APIs) so the same code can later run on the online room server.
 */
import type { ComponentType } from "react";

export type PlayerId = string;

export interface Player {
  id: PlayerId;
  name: string;
  color: string;
  isBot?: boolean;
}

export type GameMode = "solo" | "local" | "bot" | "online";
export const GAME_MODES: readonly GameMode[] = ["solo", "local", "bot", "online"];
export type GameCategory = "classic" | "strategy" | "party" | "board" | "card" | "word" | "arcade" | "fun";
export type BotLevel = "easy" | "medium" | "hard";

/** One way to play a game (e.g. a single board, or points over several). */
export interface GameVariant {
  id: string;
  name: string;
  description: string;
  /** Only offered for these ways to play (default: all). */
  modes?: GameMode[];
}

export interface GameMeta {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  /** The exact player counts allowed, when not every number between min and max works (carrom: 2 or 4). */
  playerCounts?: number[];
  /** Ways to play to choose from; the first is the default. Passed to the engine as `options.variant`. */
  variants?: GameVariant[];
  modes: GameMode[];
  category: GameCategory;
  avgDurationMin: number;
  featured?: boolean;
  thumbnail?: string;
}

export type GameResult =
  | { status: "playing" }
  | { status: "win"; winners: PlayerId[] }
  | { status: "draw" };

/** Options every engine understands; games may accept more. */
export interface SetupOptions {
  /** Seat that moves first (the controller rotates it each rematch). */
  firstSeat?: number;
  /** The chosen `GameMeta.variants` id. */
  variant?: string;
}

/** The player counts a game allows, smallest first. */
export function playerCounts(meta: Pick<GameMeta, "minPlayers" | "maxPlayers" | "playerCounts">): number[] {
  return meta.playerCounts ?? Array.from({ length: meta.maxPlayers - meta.minPlayers + 1 }, (_, i) => meta.minPlayers + i);
}

/** `id` if it is one of the game's variants, else the default (undefined when the game has none). */
export function variantOf(meta: Pick<GameMeta, "variants">, id: string | null | undefined, mode?: GameMode): string | undefined {
  const allowed = meta.variants?.filter((v) => !mode || !v.modes || v.modes.includes(mode));
  return allowed?.find((v) => v.id === id)?.id ?? allowed?.[0]?.id;
}

/** The game's variants offered for this way to play. */
export const variantsFor = (meta: Pick<GameMeta, "variants">, mode: GameMode) => meta.variants?.filter((v) => !v.modes || v.modes.includes(mode));

export interface GameEngine<S, M> {
  setup(players: Player[], options?: SetupOptions): S;
  currentPlayer(state: S): PlayerId | null;
  isValidMove(state: S, move: M, by: PlayerId): boolean;
  /** Pure: no side effects, never mutates `state`. */
  applyMove(state: S, move: M, by: PlayerId): S;
  getResult(state: S): GameResult;
  /** Used by bots. */
  getValidMoves?(state: S, by: PlayerId): M[];
  /**
   * Whether `by` may move now. Defaults to `currentPlayer(state) === by`; a game
   * where players act at the same time (e.g. placing fleets) answers itself.
   */
  canAct?(state: S, by: PlayerId): boolean;
  /**
   * Hidden information: the state as `by` may see it (null: a watcher). Online
   * rooms send each player only this. Games without secrets leave it out.
   */
  viewFor?(state: S, by: PlayerId | null): S;
}

/** Whether `by` may move now (see `GameEngine.canAct`). */
export function canAct<S, M>(engine: GameEngine<S, M>, state: S, by: PlayerId): boolean {
  return engine.canAct ? engine.canAct(state, by) : engine.currentPlayer(state) === by;
}

export interface BoardProps<S, M> {
  state: S;
  me?: PlayerId;
  onMove(move: M): void;
  players: Player[];
  /** False while this device must wait (online: another player's turn). Defaults to true. */
  interactive?: boolean;
}

/** Small decorative picture of the game, drawn with theme colours. */
export type GameThumbnail = ComponentType<{ className?: string }>;

export interface GameDefinition<S, M> {
  kind?: "turns";
  meta: GameMeta;
  /** How to play, one short sentence per item. */
  rules: string[];
  engine: GameEngine<S, M>;
  Board: ComponentType<BoardProps<S, M>>;
  Thumbnail?: GameThumbnail;
  bot?: (state: S, me: PlayerId, level: BotLevel) => M;
  /** Short mark for a seat in this state, e.g. "X" / "O", shown in the scoreboard badge. */
  seatLabel?: (state: S, seat: number) => string;
  /** A live detail for a seat in this game, e.g. "3 boxes", shown under the name. */
  seatDetail?: (state: S, seat: number) => string;
  /** Extra line under the turn status, e.g. "Ana closed a box and goes again". */
  turnNote?: (state: S, players: Player[]) => string | null;
  /**
   * A move that takes time to show (a pool shot rolling): `key` changes with
   * each such move and `ms` is how long its animation runs. The next turn, the
   * bot and the result wait until it has played out (see `useSettling`).
   */
  settle?: (state: S) => { key: number; ms: number } | null;
  /** Status line while a move plays out. Defaults to "Balls rolling…". */
  settleText?: string;
}

/**
 * A game with its own setup and play screens (e.g. the jigsaw, which has no
 * turns). Its rules still live in a pure engine module inside the game folder.
 */
export interface CustomGameDefinition {
  kind: "custom";
  meta: GameMeta;
  rules: string[];
  Thumbnail?: GameThumbnail;
  /** Rendered on /games/[slug] in place of the standard setup form. */
  Setup: ComponentType<{ meta: GameMeta }>;
  /** Rendered on /play/[slug] (inside Suspense, so it may read search params). */
  Play: ComponentType;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTurnGame = GameDefinition<any, any>;
export type AnyGameDefinition = AnyTurnGame | CustomGameDefinition;

export const isCustomGame = (g: AnyGameDefinition): g is CustomGameDefinition => g.kind === "custom";
