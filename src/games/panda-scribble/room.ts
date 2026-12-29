/**
 * Panda Scribble online (1v1): pure room rules, no I/O. The room server
 * (party/server.ts, class ScribbleRoom) keeps this state; drawing messages
 * change it in memory and are relayed live without being saved each time.
 *
 * Two seats ("p0", "p1") take turns: the drawer picks one of three words and
 * draws it; the other guesses in the chat. A right guess scores for both,
 * more the faster it comes. Letters of the word show as hints while time
 * runs down. The guesser (and anyone watching) never receives the word until
 * the turn ends.
 */
import { PLAYER_COLORS, type PlayerColor } from "../colors";
import { isRoomCode } from "../jigsaw/room";
import { DIFFICULTIES, wordChoices, type Difficulty } from "./words";

export { isRoomCode };

export type ScribblePhase = "lobby" | "choosing" | "drawing" | "reveal" | "over";
export type Key = "p0" | "p1";
export const ROUNDS = [3, 5, 8] as const;
export const SECONDS = [60, 80, 100] as const;
export type Rounds = (typeof ROUNDS)[number];
export type Seconds = (typeof SECONDS)[number];
export const CHOOSE_MS = 15_000;
export const REVEAL_MS = 4_500;
export const COLORS = ["#1f1d26", "#e0463c", "#f08a2a", "#f2c14e", "#4caf50", "#3f7fe0", "#8a5ad6", "#8b5a2b", "#fbfaf5"] as const;
export const SIZES = [3, 7, 14, 26] as const;
/** Stroke points are stored as whole numbers from 0 to 1000 (the pad is 4:3). */
export const PAD_MAX = 1000;
const MAX_STROKES = 500;
const MAX_POINTS = 24_000;
const MAX_CHAT = 80;
const MAX_TEXT = 60;
const MAX_NAME = 20;

export interface Stroke {
  c: number;
  s: number;
  /** Flat list: x0, y0, x1, y1, … */
  p: number[];
}

export interface Seat {
  id: string;
  key: Key;
  name: string;
  color: PlayerColor;
  connected: boolean;
}

export interface ChatMessage {
  id: number;
  key: Key | null;
  name: string;
  text: string;
  kind: "guess" | "close" | "correct" | "system";
  /** Only this seat sees it (used for "close!"). */
  only?: Key;
}

export interface Settings {
  rounds: Rounds;
  seconds: Seconds;
  difficulty: Difficulty;
}

export interface ScribbleState {
  code: string;
  phase: ScribblePhase;
  hostId: string | null;
  seats: Seat[];
  settings: Settings;
  match: number;
  turn: number;
  drawer: Key;
  choices: string[];
  word: string | null;
  chooseUntil: number | null;
  startedAt: number | null;
  endsAt: number | null;
  revealUntil: number | null;
  scores: Record<Key, number>;
  strokes: Stroke[];
  chat: ChatMessage[];
  nextMessage: number;
  used: string[];
  seed: number;
  last: { word: string; guessed: boolean; points: Record<Key, number> } | null;
}

export type ScribbleAction =
  | { type: "join"; playerId: string; name: string }
  | { type: "settings"; settings: Partial<Settings> }
  | { type: "start" }
  | { type: "choose"; index: number }
  | { type: "ink"; stroke: Stroke }
  | { type: "inkMore"; p: number[] }
  | { type: "undo" }
  | { type: "clear" }
  | { type: "guess"; text: string }
  | { type: "timeup" }
  /** Asks for fresh views (the hint letters appear as time passes). */
  | { type: "tick" }
  | { type: "next" }
  | { type: "again" }
  | { type: "lobby" };

export interface Result {
  state: ScribbleState;
  changed: boolean;
  error?: string;
}

const other = (k: Key): Key => (k === "p0" ? "p1" : "p0");
const ok = (state: ScribbleState): Result => ({ state, changed: true });
const fail = (state: ScribbleState, error: string): Result => ({ state, changed: false, error });
const same = (state: ScribbleState): Result => ({ state, changed: false });

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newScribbleRoom(code: string, seed: number): ScribbleState {
  return {
    code,
    phase: "lobby",
    hostId: null,
    seats: [],
    settings: { rounds: 3, seconds: 80, difficulty: "mixed" },
    match: 0,
    turn: 0,
    drawer: "p0",
    choices: [],
    word: null,
    chooseUntil: null,
    startedAt: null,
    endsAt: null,
    revealUntil: null,
    scores: { p0: 0, p1: 0 },
    strokes: [],
    chat: [],
    nextMessage: 1,
    used: [],
    seed,
    last: null,
  };
}

/** Lower case, letters and digits only, single spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isCorrect(guess: string, word: string): boolean {
  const g = normalize(guess);
  const w = normalize(word);
  if (!g || !w) return false;
  return g === w || g.replace(/ /g, "") === w.replace(/ /g, "") || g === `${w}s` || `${g}s` === w;
}

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Almost right (one letter off, for words of four letters or more). */
export function isClose(guess: string, word: string): boolean {
  const g = normalize(guess).replace(/ /g, "");
  const w = normalize(word).replace(/ /g, "");
  return w.length >= 4 && Math.abs(g.length - w.length) <= 1 && distance(g, w) === 1;
}

/** Points for a right guess with `left` of `total` ms remaining: [guesser, drawer]. */
export function pointsFor(left: number, total: number): [number, number] {
  const guesser = 50 + Math.round(250 * Math.max(0, Math.min(1, left / total)));
  return [guesser, Math.round(guesser * 0.6)];
}

/** The word with only some letters shown (more as time runs down). */
export function hintFor(word: string, elapsed: number, seed: number): string {
  const letters = [...word].map((ch, i) => ({ ch, i })).filter((x) => x.ch !== " ");
  const show = letters.length < 4 ? 0 : elapsed >= 0.8 ? 2 : elapsed >= 0.5 ? 1 : 0;
  const r = rng(seed ^ letters.length);
  const picked = new Set<number>();
  while (picked.size < show) picked.add(letters[Math.floor(r() * letters.length)].i);
  return [...word].map((ch, i) => (ch === " " ? " " : picked.has(i) ? ch : "_")).join("");
}

function addChat(s: ScribbleState, msg: Omit<ChatMessage, "id">): ScribbleState {
  const chat = [...s.chat, { ...msg, id: s.nextMessage }];
  return { ...s, chat: chat.slice(-MAX_CHAT), nextMessage: s.nextMessage + 1 };
}
const system = (s: ScribbleState, text: string) => addChat(s, { key: null, name: "", text, kind: "system" });

const totalTurns = (s: ScribbleState) => s.settings.rounds * 2;

function beginTurn(s: ScribbleState, now: number): ScribbleState {
  const r = rng(s.seed + s.turn * 7919 + s.match * 104729);
  const choices = wordChoices(s.settings.difficulty, r, s.used);
  return { ...s, phase: "choosing", choices, word: null, chooseUntil: now + CHOOSE_MS, startedAt: null, endsAt: null, revealUntil: null, strokes: [], last: null };
}

function pick(s: ScribbleState, index: number, now: number): ScribbleState {
  const word = s.choices[index] ?? s.choices[0];
  const next = { ...s, phase: "drawing" as const, word, choices: [], chooseUntil: null, startedAt: now, endsAt: now + s.settings.seconds * 1000, strokes: [], used: [...s.used, word] };
  const drawer = s.seats.find((x) => x.key === s.drawer);
  return system(next, `${drawer?.name ?? "The drawer"} is drawing.`);
}

function reveal(s: ScribbleState, guessed: boolean, now: number, points: Record<Key, number>): ScribbleState {
  const scores = { p0: s.scores.p0 + points.p0, p1: s.scores.p1 + points.p1 };
  const next = { ...s, phase: "reveal" as const, scores, revealUntil: now + REVEAL_MS, endsAt: null, last: { word: s.word ?? "", guessed, points } };
  return system(next, guessed ? `The word was “${s.word}”.` : `Time's up. The word was “${s.word}”.`);
}

const validPoints = (p: unknown): p is number[] => Array.isArray(p) && p.length % 2 === 0 && p.length <= 400 && p.every((n) => Number.isInteger(n) && n >= 0 && n <= PAD_MAX);

export function parseScribbleAction(raw: unknown): ScribbleAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  switch (a.type) {
    case "join":
      return typeof a.playerId === "string" && /^[\w-]{8,64}$/.test(a.playerId) && typeof a.name === "string" && a.name.length <= 60 ? { type: "join", playerId: a.playerId, name: a.name } : null;
    case "settings": {
      const s = (a.settings ?? {}) as Record<string, unknown>;
      const out: Partial<Settings> = {};
      if (s.rounds !== undefined) {
        if (!(ROUNDS as readonly unknown[]).includes(s.rounds)) return null;
        out.rounds = s.rounds as Rounds;
      }
      if (s.seconds !== undefined) {
        if (!(SECONDS as readonly unknown[]).includes(s.seconds)) return null;
        out.seconds = s.seconds as Seconds;
      }
      if (s.difficulty !== undefined) {
        if (!(DIFFICULTIES as unknown[]).includes(s.difficulty)) return null;
        out.difficulty = s.difficulty as Difficulty;
      }
      return { type: "settings", settings: out };
    }
    case "choose":
      return Number.isInteger(a.index) && (a.index as number) >= 0 && (a.index as number) < 3 ? { type: "choose", index: a.index as number } : null;
    case "ink": {
      const st = a.stroke as Record<string, unknown> | undefined;
      if (!st || !Number.isInteger(st.c) || (st.c as number) < 0 || (st.c as number) >= COLORS.length) return null;
      if (!Number.isInteger(st.s) || (st.s as number) < 0 || (st.s as number) >= SIZES.length || !validPoints(st.p) || (st.p as number[]).length < 2) return null;
      return { type: "ink", stroke: { c: st.c as number, s: st.s as number, p: st.p as number[] } };
    }
    case "inkMore":
      return validPoints(a.p) && (a.p as number[]).length >= 2 ? { type: "inkMore", p: a.p as number[] } : null;
    case "guess":
      return typeof a.text === "string" && a.text.trim().length > 0 && a.text.length <= 200 ? { type: "guess", text: a.text.trim().slice(0, MAX_TEXT) } : null;
    case "start":
    case "undo":
    case "clear":
    case "timeup":
    case "tick":
    case "next":
    case "again":
    case "lobby":
      return { type: a.type };
    default:
      return null;
  }
}

/** Ink actions change only the drawing (the server keeps them in memory and relays them). */
export const isInk = (a: ScribbleAction) => a.type === "ink" || a.type === "inkMore" || a.type === "undo" || a.type === "clear";

export function applyScribbleAction(s: ScribbleState, a: ScribbleAction, by: string, now: number, seed: number): Result {
  const seat = s.seats.find((x) => x.id === by);
  const host = by === s.hostId;
  switch (a.type) {
    case "join": {
      const name = a.name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) || "Player";
      if (seat) {
        const seats = s.seats.map((x) => (x.id === by ? { ...x, name, connected: true } : x));
        const hostId = s.hostId && s.seats.some((x) => x.id === s.hostId && x.connected) ? s.hostId : by;
        return ok({ ...s, seats, hostId });
      }
      if (s.phase !== "lobby" || s.seats.length >= 2) return same(s);
      const key: Key = s.seats.some((x) => x.key === "p0") ? "p1" : "p0";
      const color = PLAYER_COLORS.find((c) => !s.seats.some((x) => x.color === c)) ?? PLAYER_COLORS[0];
      const seats = [...s.seats, { id: by, key, name, color, connected: true }].sort((x, y) => x.key.localeCompare(y.key));
      return ok({ ...s, seats, hostId: s.hostId ?? by });
    }
    case "settings":
      if (!host) return fail(s, "Only the host can change the settings.");
      if (s.phase !== "lobby") return fail(s, "Change the settings in the lobby.");
      return ok({ ...s, settings: { ...s.settings, ...a.settings } });
    case "start":
    case "again": {
      if (!host) return fail(s, "Only the host can start.");
      if (a.type === "start" && s.phase !== "lobby") return fail(s, "The game has already started.");
      if (a.type === "again" && s.phase !== "over") return fail(s, "The game is still on.");
      if (s.seats.filter((x) => x.connected).length < 2) return fail(s, "Wait for the other player.");
      const match = s.match + 1;
      const fresh: ScribbleState = { ...s, seed, match, turn: 0, drawer: match % 2 === 1 ? "p0" : "p1", scores: { p0: 0, p1: 0 }, used: [], chat: [], last: null };
      return ok(beginTurn(system(fresh, "New game. Good luck!"), now));
    }
    case "choose":
      if (s.phase !== "choosing") return fail(s, "No word to choose now.");
      if (seat?.key !== s.drawer) return fail(s, "It's the other player's turn to draw.");
      return ok(pick(s, a.index, now));
    case "ink":
    case "inkMore":
    case "undo":
    case "clear": {
      if (s.phase !== "drawing" || seat?.key !== s.drawer) return same(s);
      if (a.type === "clear") return ok({ ...s, strokes: [] });
      if (a.type === "undo") return ok({ ...s, strokes: s.strokes.slice(0, -1) });
      const points = s.strokes.reduce((n, st) => n + st.p.length, 0);
      if (a.type === "ink") {
        if (s.strokes.length >= MAX_STROKES || points + a.stroke.p.length > MAX_POINTS) return same(s);
        return ok({ ...s, strokes: [...s.strokes, a.stroke] });
      }
      if (!s.strokes.length || points + a.p.length > MAX_POINTS) return same(s);
      const last = s.strokes[s.strokes.length - 1];
      return ok({ ...s, strokes: [...s.strokes.slice(0, -1), { ...last, p: [...last.p, ...a.p] }] });
    }
    case "guess": {
      if (!seat) return fail(s, "Only players can chat.");
      if (s.phase === "drawing" && s.word) {
        if (seat.key === s.drawer) {
          if (normalize(a.text).includes(normalize(s.word).split(" ")[0])) return fail(s, "No giving the word away.");
          return ok(addChat(s, { key: seat.key, name: seat.name, text: a.text, kind: "guess" }));
        }
        if (isCorrect(a.text, s.word)) {
          const [g, d] = pointsFor((s.endsAt ?? now) - now, s.settings.seconds * 1000);
          const points = { p0: 0, p1: 0 };
          points[seat.key] = g;
          points[s.drawer] = d;
          const said = addChat(s, { key: seat.key, name: seat.name, text: `${seat.name} guessed the word!`, kind: "correct" });
          return ok(reveal(said, true, now, points));
        }
        if (isClose(a.text, s.word)) {
          const withGuess = addChat(s, { key: seat.key, name: seat.name, text: a.text, kind: "guess" });
          return ok(addChat(withGuess, { key: null, name: "", text: `“${a.text}” is close!`, kind: "close", only: seat.key }));
        }
      }
      return ok(addChat(s, { key: seat.key, name: seat.name, text: a.text, kind: "guess" }));
    }
    case "tick":
      return s.phase === "drawing" ? ok(s) : same(s);
    case "timeup":
      if (s.phase === "choosing" && s.chooseUntil !== null && now >= s.chooseUntil) return ok(pick(s, 0, now));
      if (s.phase === "drawing" && s.endsAt !== null && now >= s.endsAt) return ok(reveal(s, false, now, { p0: 0, p1: 0 }));
      return same(s);
    case "next": {
      if (s.phase !== "reveal" || s.revealUntil === null || now < s.revealUntil) return same(s);
      const turn = s.turn + 1;
      if (turn >= totalTurns(s)) {
        const { p0, p1 } = s.scores;
        const a0 = s.seats.find((x) => x.key === "p0")?.name ?? "Player 1";
        const a1 = s.seats.find((x) => x.key === "p1")?.name ?? "Player 2";
        return ok(system({ ...s, phase: "over", turn, revealUntil: null }, p0 === p1 ? "It's a tie!" : `${p0 > p1 ? a0 : a1} wins!`));
      }
      return ok(beginTurn({ ...s, turn, drawer: other(s.drawer) }, now));
    }
    case "lobby":
      if (!host) return fail(s, "Only the host can do that.");
      if (s.phase === "lobby") return same(s);
      return ok({ ...s, phase: "lobby", seats: s.seats.filter((x) => x.connected), word: null, choices: [], strokes: [], chooseUntil: null, endsAt: null, revealUntil: null, last: null });
  }
}

export function disconnectScribble(s: ScribbleState, id: string): ScribbleState {
  const seat = s.seats.find((x) => x.id === id);
  if (!seat) return s;
  const seats = s.phase === "lobby" ? s.seats.filter((x) => x.id !== id) : s.seats.map((x) => (x.id === id ? { ...x, connected: false } : x));
  const hostId = s.hostId === id ? (seats.find((x) => x.connected)?.id ?? null) : s.hostId;
  return { ...s, seats, hostId };
}

export interface ScribbleView {
  code: string;
  phase: ScribblePhase;
  you: { key: Key; host: boolean } | null;
  hostKey: Key | null;
  seats: Omit<Seat, "id">[];
  settings: Settings;
  turn: number;
  totalTurns: number;
  drawer: Key;
  /** Only the drawer gets the choices and the word while the turn is on. */
  choices: string[];
  word: string | null;
  hint: string | null;
  chooseUntil: number | null;
  startedAt: number | null;
  endsAt: number | null;
  revealUntil: number | null;
  scores: Record<Key, number>;
  strokes: Stroke[];
  chat: ChatMessage[];
  last: ScribbleState["last"];
  now: number;
}

export function scribbleViewFor(s: ScribbleState, id: string | null, now: number): ScribbleView {
  const me = id ? s.seats.find((x) => x.id === id) : undefined;
  const drawing = me?.key === s.drawer;
  const open = s.phase === "reveal" || s.phase === "over";
  const hostSeat = s.seats.find((x) => x.id === s.hostId);
  const elapsed = s.startedAt !== null && s.endsAt !== null ? (now - s.startedAt) / (s.endsAt - s.startedAt) : 0;
  return {
    code: s.code,
    phase: s.phase,
    you: me ? { key: me.key, host: me.id === s.hostId } : null,
    hostKey: hostSeat?.key ?? null,
    seats: s.seats.map(({ key, name, color, connected }) => ({ key, name, color, connected })),
    settings: s.settings,
    turn: s.turn,
    totalTurns: totalTurns(s),
    drawer: s.drawer,
    choices: drawing && s.phase === "choosing" ? s.choices : [],
    word: drawing || open ? (s.word ?? s.last?.word ?? null) : null,
    hint: s.phase === "drawing" && s.word && !drawing ? hintFor(s.word, elapsed, s.seed + s.turn) : null,
    chooseUntil: s.chooseUntil,
    startedAt: s.startedAt,
    endsAt: s.endsAt,
    revealUntil: s.revealUntil,
    scores: s.scores,
    strokes: s.strokes,
    chat: s.chat.filter((m) => !m.only || m.only === me?.key),
    last: s.last,
    now,
  };
}
