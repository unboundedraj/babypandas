/**
 * Online Dumb Charades rules, run by the room server (party/server.ts →
 * CharadesRoom). Pure: no I/O; time and randomness come in as arguments.
 *
 * Flow: lobby (host names teams, players pick one, host sets timings) →
 * choosing (the acting team sends an actor; the rival team picks a film from
 * suggestions or types one) → acting (the actor's camera goes to everyone,
 * no sound; the acting team guesses in the chat) → result → … → over.
 *
 * Secrets: the film is hidden from the acting team (except the actor) and from
 * players without a team. While a team is choosing or acting, other teams'
 * chat is hidden from it, so nobody can leak the answer. Player ids are
 * secret; views use each player's public `key`.
 */
import { filterPool, shuffle, type Difficulty, type Movie, type Origin } from "./engine";
import { LIBRARY } from "./library";

export const ROOM_SECONDS = [60, 90, 120, 180] as const;
export const ROOM_ROUNDS = [2, 3, 4, 5] as const;
export const MIN_ROOM_TEAMS = 2;
export const MAX_ROOM_TEAMS = 4;
export const MIN_TEAM_SIZE = 2;
export const MAX_TEAM_SIZE = 6;
export const MAX_ROOM_PLAYERS = 16;
export const MAX_CHAT = 150;
export const MAX_TEXT = 200;
export const MAX_FILM = 60;
export const MAX_SIGNAL_CHARS = 12_000;
export const DEFAULT_TEAM_NAMES = ["Blue Team", "Pink Team", "Mint Team", "Amber Team"];

export type RoomSeconds = (typeof ROOM_SECONDS)[number];
export type RoomRounds = (typeof ROOM_ROUNDS)[number];
export type CharadesPhase = "lobby" | "choosing" | "acting" | "result" | "over";
export type Outcome = "guessed" | "timeup" | "gaveup";

export interface RoomSettings {
  turnSeconds: RoomSeconds;
  rounds: RoomRounds;
  /** Where the suggested films come from. */
  origins: Origin[];
  difficulty: Difficulty;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = { turnSeconds: 90, rounds: 3, origins: ["bollywood", "hollywood"], difficulty: "mixed" };

export interface RoomPlayer {
  id: string;
  key: string;
  name: string;
  team: number | null;
  connected: boolean;
}

export interface Film {
  title: string;
  year: number | null;
  origin: Origin | null;
}

export interface ChatMessage {
  id: number;
  /** Public key of the sender; null for messages from the game. */
  key: string | null;
  name: string;
  team: number | null;
  text: string;
  at: number;
  kind: "chat" | "guess" | "correct" | "system";
  /** This team (and players without a team) can't see the message. */
  hiddenFrom: number | null;
}

export interface Turn {
  team: number;
  chooser: number;
  actor: string | null;
  /** The actor's camera is on (so viewers know whether to expect video). */
  camera: boolean;
  film: Film | null;
  suggestions: Film[];
  startedAt: number | null;
  endsAt: number | null;
  outcome: Outcome | null;
  guessedBy: string | null;
  seconds: number;
}

export interface TurnRecord {
  round: number;
  team: number;
  actor: string;
  film: string;
  outcome: Outcome;
  guessedBy: string | null;
  seconds: number;
}

export interface CharadesRoomState {
  code: string;
  phase: CharadesPhase;
  hostId: string | null;
  players: RoomPlayer[];
  teams: string[];
  settings: RoomSettings;
  scores: number[];
  round: number;
  firstTeam: number;
  turn: Turn | null;
  chat: ChatMessage[];
  nextMessage: number;
  log: TurnRecord[];
  used: string[];
  startedAt: number | null;
  seed: number;
  version: number;
}

export type CharadesAction =
  | { type: "join"; playerId: string; name: string }
  | { type: "team"; team: number }
  | { type: "assign"; key: string; team: number | null }
  | { type: "teams"; names: string[] }
  | { type: "settings"; settings: Partial<RoomSettings> }
  | { type: "start" }
  | { type: "act" }
  | { type: "unact" }
  | { type: "camera"; on: boolean }
  | { type: "shuffle" }
  | { type: "film"; suggestion: number }
  | { type: "film"; custom: string }
  | { type: "begin" }
  | { type: "chat"; text: string }
  | { type: "confirm"; message: number }
  | { type: "giveUp" }
  | { type: "timeUp" }
  | { type: "next" }
  | { type: "rematch" }
  | { type: "lobby" };

export interface Result {
  state: CharadesRoomState;
  changed: boolean;
  error?: string;
}

export function newCharadesRoom(code: string, seed: number): CharadesRoomState {
  return {
    code,
    phase: "lobby",
    hostId: null,
    players: [],
    teams: DEFAULT_TEAM_NAMES.slice(0, 2),
    settings: DEFAULT_ROOM_SETTINGS,
    scores: [0, 0],
    round: 1,
    firstTeam: 0,
    turn: null,
    chat: [],
    nextMessage: 1,
    log: [],
    used: [],
    startedAt: null,
    seed,
    version: 0,
  };
}

/* ---------------- guesses ---------------- */

const SMALL_WORDS = new Set(["the", "a", "an"]);

/** Lowercase, no accents or punctuation, "&" as "and", without "the", "a", "an". */
export function normalizeTitle(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w && !SMALL_WORDS.has(w))
    .join(" ");
}

/**
 * True when a chat message guesses the title: the same words, or (for titles of
 * two or more words, or five or more letters) the title inside a longer message
 * such as "is it lagaan?".
 */
export function isCorrectGuess(message: string, title: string): boolean {
  const guess = normalizeTitle(message);
  const target = normalizeTitle(title);
  if (!guess || !target) return false;
  if (guess === target) return true;
  const long = target.includes(" ") || target.length >= 5;
  return long && ` ${guess} `.includes(` ${target} `);
}

/* ---------------- helpers ---------------- */

const bump = (s: CharadesRoomState, patch: Partial<CharadesRoomState>): CharadesRoomState => ({ ...s, ...patch, version: s.version + 1 });
const ok = (state: CharadesRoomState): Result => ({ state, changed: true });
const fail = (state: CharadesRoomState, error: string): Result => ({ state, changed: false, error });
const same = (state: CharadesRoomState): Result => ({ state, changed: false });

export const playerById = (s: CharadesRoomState, id: string) => s.players.find((p) => p.id === id);
export const teamMembers = (s: CharadesRoomState, team: number) => s.players.filter((p) => p.team === team);

function addMessage(s: CharadesRoomState, msg: Omit<ChatMessage, "id">): Pick<CharadesRoomState, "chat" | "nextMessage"> {
  const chat = [...s.chat, { ...msg, id: s.nextMessage }];
  return { chat: chat.length > MAX_CHAT ? chat.slice(chat.length - MAX_CHAT) : chat, nextMessage: s.nextMessage + 1 };
}

const system = (s: CharadesRoomState, text: string, at: number) =>
  addMessage(s, { key: null, name: "", team: null, text, at, kind: "system", hiddenFrom: null });

/** Rival team: with two teams the other one; otherwise the team that acted just before. */
export function chooserFor(team: number, teams: number): number {
  return teams === 2 ? 1 - team : (team - 1 + teams) % teams;
}

function suggest(s: CharadesRoomState, seed: number): Film[] {
  const pool = filterPool(LIBRARY, { ...s.settings, eras: [] }).filter((m) => !s.used.includes(m.title.toLowerCase()));
  const source: Movie[] = pool.length >= 3 ? pool : filterPool(LIBRARY, { ...s.settings, eras: [] });
  const { order } = shuffle(source.length, seed);
  return order.slice(0, 3).map((i) => ({ title: source[i].title, year: source[i].year, origin: source[i].origin }));
}

function newTurn(s: CharadesRoomState, team: number, seed: number): Turn {
  return {
    team,
    chooser: chooserFor(team, s.teams.length),
    actor: null,
    camera: false,
    film: null,
    suggestions: suggest(s, seed),
    startedAt: null,
    endsAt: null,
    outcome: null,
    guessedBy: null,
    seconds: 0,
  };
}

/** Teams that can play: every team has at least two players. */
export function startProblem(s: CharadesRoomState): string | null {
  for (let t = 0; t < s.teams.length; t++) {
    if (teamMembers(s, t).length < MIN_TEAM_SIZE) return `${s.teams[t]} needs at least ${MIN_TEAM_SIZE} players.`;
  }
  return null;
}

function endTurn(s: CharadesRoomState, outcome: Outcome, now: number, guessedBy: string | null): CharadesRoomState {
  const turn = s.turn!;
  const seconds = Math.max(0, Math.min(s.settings.turnSeconds, Math.round((now - (turn.startedAt ?? now)) / 1000)));
  const scores = outcome === "guessed" ? s.scores.map((n, i) => (i === turn.team ? n + 1 : n)) : s.scores;
  const actor = s.players.find((p) => p.key === turn.actor);
  const guesser = s.players.find((p) => p.key === guessedBy);
  const film = turn.film!.title;
  const text =
    outcome === "guessed"
      ? `${guesser?.name ?? "Someone"} got it: ${film}. +1 to ${s.teams[turn.team]}.`
      : outcome === "timeup"
        ? `Time's up. The film was ${film}.`
        : `${actor?.name ?? "The actor"} gave up. The film was ${film}.`;
  const log: TurnRecord = { round: s.round, team: turn.team, actor: actor?.name ?? "", film, outcome, guessedBy: guesser?.name ?? null, seconds };
  return bump(s, {
    phase: "result",
    scores,
    turn: { ...turn, outcome, guessedBy, endsAt: null, seconds },
    log: [...s.log, log],
    ...system(s, text, now),
  });
}

/* ---------------- actions ---------------- */

export function applyCharadesAction(s: CharadesRoomState, a: CharadesAction, by: string, now: number, seed: number): Result {
  const me = playerById(s, by);

  if (a.type === "join") {
    const name = a.name.trim().slice(0, 20) || "Player";
    if (me) {
      if (me.connected && me.name === name) return same(s);
      return ok(bump(s, { players: s.players.map((p) => (p.id === by ? { ...p, name, connected: true } : p)) }));
    }
    if (s.players.length >= MAX_ROOM_PLAYERS) return fail(s, "This room is full.");
    let key = `p${(seed >>> 0).toString(36).slice(0, 6)}`;
    while (s.players.some((p) => p.key === key)) key = `${key.slice(0, 6)}${s.players.length}${key.length}`.slice(0, 12);
    const player: RoomPlayer = { id: by, key, name, team: null, connected: true };
    return ok(bump(s, { players: [...s.players, player], hostId: s.hostId ?? by, ...system(s, `${name} joined.`, now) }));
  }
  if (!me) return fail(s, "Join the room first.");
  const isHost = s.hostId === by;
  const turn = s.turn;

  switch (a.type) {
    case "team": {
      if (a.team < 0 || a.team >= s.teams.length) return same(s);
      if (s.phase !== "lobby" && me.team !== null) return fail(s, "Teams are set once the game starts.");
      if (me.team === a.team) return same(s);
      if (teamMembers(s, a.team).length >= MAX_TEAM_SIZE) return fail(s, `${s.teams[a.team]} is full.`);
      return ok(bump(s, { players: s.players.map((p) => (p.id === by ? { ...p, team: a.team } : p)) }));
    }
    case "assign": {
      if (!isHost || s.phase !== "lobby") return fail(s, "Only the host can move players, in the lobby.");
      const target = s.players.find((p) => p.key === a.key);
      if (!target || (a.team !== null && (a.team < 0 || a.team >= s.teams.length))) return same(s);
      if (a.team !== null && target.team !== a.team && teamMembers(s, a.team).length >= MAX_TEAM_SIZE) return fail(s, `${s.teams[a.team]} is full.`);
      return ok(bump(s, { players: s.players.map((p) => (p.key === a.key ? { ...p, team: a.team } : p)) }));
    }
    case "teams": {
      if (!isHost || s.phase !== "lobby") return fail(s, "Only the host can change teams, in the lobby.");
      const count = Math.max(MIN_ROOM_TEAMS, Math.min(MAX_ROOM_TEAMS, a.names.length));
      const teams = Array.from({ length: count }, (_, i) => (a.names[i] ?? "").trim().slice(0, 24) || DEFAULT_TEAM_NAMES[i]);
      return ok(
        bump(s, {
          teams,
          scores: teams.map(() => 0),
          players: s.players.map((p) => (p.team !== null && p.team >= count ? { ...p, team: null } : p)),
        }),
      );
    }
    case "settings": {
      if (!isHost || s.phase !== "lobby") return fail(s, "Only the host can change settings, in the lobby.");
      return ok(bump(s, { settings: { ...s.settings, ...a.settings } }));
    }
    case "start":
    case "rematch": {
      if (!isHost) return fail(s, "Only the host can start.");
      if (a.type === "start" && s.phase !== "lobby") return same(s);
      if (a.type === "rematch" && s.phase !== "over") return same(s);
      const problem = startProblem(s);
      if (problem) return fail(s, problem);
      const firstTeam = a.type === "rematch" ? (s.firstTeam + 1) % s.teams.length : 0;
      const base = { ...s, scores: s.teams.map(() => 0), round: 1, firstTeam, log: [], startedAt: now };
      return ok(bump(base, { phase: "choosing", turn: newTurn(base, firstTeam, seed), ...system(s, a.type === "start" ? "The game has started." : "New game.", now) }));
    }
    case "lobby": {
      if (!isHost) return fail(s, "Only the host can go back to the lobby.");
      if (s.phase === "lobby") return same(s);
      return ok(bump(s, { phase: "lobby", turn: null, scores: s.teams.map(() => 0), log: [], round: 1 }));
    }
    case "act": {
      if (s.phase !== "choosing" || !turn) return same(s);
      if (me.team !== turn.team) return fail(s, "Only the acting team can send an actor.");
      if (turn.actor && turn.actor !== me.key && s.players.find((p) => p.key === turn.actor)?.connected) return fail(s, "Someone is already acting.");
      if (turn.actor === me.key) return same(s);
      return ok(bump(s, { turn: { ...turn, actor: me.key, camera: false } }));
    }
    case "unact": {
      if (s.phase !== "choosing" || !turn || turn.actor !== me.key) return same(s);
      return ok(bump(s, { turn: { ...turn, actor: null, camera: false } }));
    }
    case "camera": {
      if (!turn || turn.actor !== me.key || turn.camera === a.on) return same(s);
      return ok(bump(s, { turn: { ...turn, camera: a.on } }));
    }
    case "shuffle": {
      if (s.phase !== "choosing" || !turn || me.team !== turn.chooser) return same(s);
      return ok(bump(s, { turn: { ...turn, suggestions: suggest(s, seed) } }));
    }
    case "film": {
      if (s.phase !== "choosing" || !turn) return same(s);
      if (me.team !== turn.chooser) return fail(s, "The rival team picks the film.");
      let film: Film | undefined;
      if ("custom" in a) {
        const title = a.custom.replace(/\s+/g, " ").trim().slice(0, MAX_FILM);
        if (!normalizeTitle(title)) return fail(s, "Type a film title.");
        film = { title, year: null, origin: null };
      } else film = turn.suggestions[a.suggestion];
      if (!film) return same(s);
      return ok(bump(s, { turn: { ...turn, film } }));
    }
    case "begin": {
      if (s.phase !== "choosing" || !turn || turn.actor !== me.key) return same(s);
      if (!turn.film) return fail(s, "Wait for the rival team to pick a film.");
      return ok(
        bump(s, {
          phase: "acting",
          used: [...s.used, turn.film.title.toLowerCase()].slice(-500),
          turn: { ...turn, startedAt: now, endsAt: now + s.settings.turnSeconds * 1000 },
          ...system(s, `${me.name} is acting for ${s.teams[turn.team]}.`, now),
        }),
      );
    }
    case "chat": {
      const text = a.text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
      if (!text) return same(s);
      const live = (s.phase === "choosing" || s.phase === "acting") && turn !== null;
      if (live && turn.actor === me.key && (s.phase === "acting" || turn.film)) return fail(s, "Actors can't type while they have the film.");
      if (s.phase === "acting" && turn && me.team === turn.team && turn.film && now < (turn.endsAt ?? 0)) {
        const correct = isCorrectGuess(text, turn.film.title);
        const withGuess = bump(s, addMessage(s, { key: me.key, name: me.name, team: me.team, text, at: now, kind: correct ? "correct" : "guess", hiddenFrom: null }));
        return ok(correct ? endTurn(withGuess, "guessed", now, me.key) : withGuess);
      }
      // While a team chooses or acts, everyone else's messages are hidden from it.
      const hiddenFrom = live && me.team !== turn.team ? turn.team : null;
      return ok(bump(s, addMessage(s, { key: me.key, name: me.name, team: me.team, text, at: now, kind: "chat", hiddenFrom })));
    }
    case "confirm": {
      if (s.phase !== "acting" || !turn || turn.actor !== me.key) return same(s);
      const msg = s.chat.find((m) => m.id === a.message && m.kind === "guess" && m.team === turn.team && m.at >= (turn.startedAt ?? 0));
      if (!msg) return same(s);
      const chat = s.chat.map((m) => (m.id === msg.id ? { ...m, kind: "correct" as const } : m));
      return ok(endTurn({ ...s, chat }, "guessed", now, msg.key));
    }
    case "giveUp": {
      if (s.phase !== "acting" || !turn || turn.actor !== me.key) return same(s);
      return ok(endTurn(s, "gaveup", now, null));
    }
    case "timeUp": {
      if (s.phase !== "acting" || !turn || now < (turn.endsAt ?? Infinity)) return same(s);
      return ok(endTurn(s, "timeup", now, null));
    }
    case "next": {
      if (s.phase !== "result" || !turn) return same(s);
      const team = (turn.team + 1) % s.teams.length;
      const roundOver = team === s.firstTeam;
      if (roundOver && s.round >= s.settings.rounds) {
        const best = Math.max(...s.scores);
        const winners = s.teams.filter((_, i) => s.scores[i] === best);
        const text = winners.length === s.teams.length ? "It's a draw." : `${winners.join(" and ")} ${winners.length > 1 ? "share the win" : "wins"}.`;
        return ok(bump(s, { phase: "over", turn: null, ...system(s, text, now) }));
      }
      const round = roundOver ? s.round + 1 : s.round;
      return ok(bump(s, { phase: "choosing", round, turn: newTurn({ ...s, round }, team, seed) }));
    }
  }
}

/** A player's last connection closed. */
export function disconnectCharades(s: CharadesRoomState, id: string, now: number): CharadesRoomState {
  const me = playerById(s, id);
  if (!me) return s;
  let next: CharadesRoomState;
  if (s.phase === "lobby") {
    const players = s.players.filter((p) => p.id !== id);
    next = bump(s, { players, hostId: s.hostId === id ? (players.find((p) => p.connected)?.id ?? null) : s.hostId });
  } else {
    const players = s.players.map((p) => (p.id === id ? { ...p, connected: false } : p));
    const hostId = s.hostId === id ? (players.find((p) => p.connected)?.id ?? s.hostId) : s.hostId;
    next = bump(s, { players, hostId });
    // The actor left: their team sends someone else, and the turn starts again.
    if (s.turn && s.turn.actor === me.key && (s.phase === "choosing" || s.phase === "acting")) {
      next = bump(next, { phase: "choosing", turn: { ...s.turn, actor: null, camera: false, startedAt: null, endsAt: null } });
    }
  }
  return bump(next, system(next, `${me.name} left.`, now));
}

/* ---------------- views ---------------- */

export interface CharadesView {
  code: string;
  phase: CharadesPhase;
  you: { key: string; name: string; team: number | null; host: boolean } | null;
  players: { key: string; name: string; team: number | null; connected: boolean; host: boolean }[];
  teams: string[];
  settings: RoomSettings;
  scores: number[];
  round: number;
  firstTeam: number;
  turn: (Omit<Turn, "film" | "suggestions"> & { film: Film | null; filmReady: boolean; suggestions: Film[] }) | null;
  chat: ChatMessage[];
  log: TurnRecord[];
  startProblem: string | null;
  now: number;
  version: number;
}

/** What one player may see. `id` null means a viewer who hasn't joined. */
export function charadesViewFor(s: CharadesRoomState, id: string | null, now: number): CharadesView {
  const me = id ? playerById(s, id) : undefined;
  const team = me?.team ?? null;
  const turn = s.turn;
  const live = s.phase === "choosing" || s.phase === "acting";
  const seesFilm = !!turn && (!live || turn.actor === me?.key || (team !== null && team !== turn.team));
  return {
    code: s.code,
    phase: s.phase,
    you: me ? { key: me.key, name: me.name, team, host: s.hostId === me.id } : null,
    players: s.players.map((p) => ({ key: p.key, name: p.name, team: p.team, connected: p.connected, host: s.hostId === p.id })),
    teams: s.teams,
    settings: s.settings,
    scores: s.scores,
    round: s.round,
    firstTeam: s.firstTeam,
    turn: turn
      ? { ...turn, film: seesFilm ? turn.film : null, filmReady: !!turn.film, suggestions: team === turn.chooser && live ? turn.suggestions : [] }
      : null,
    chat: s.chat.filter((m) => m.hiddenFrom === null || (team !== null && m.hiddenFrom !== team)),
    log: s.log,
    startProblem: startProblem(s),
    now,
    version: s.version,
  };
}

/* ---------------- parsing ---------------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : undefined);
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : undefined);

export type SignalAction = { type: "signal"; to: string; data: unknown };

/** Validate a client message into an action (or a WebRTC signal to relay), or null. */
export function parseCharadesAction(raw: unknown): CharadesAction | SignalAction | null {
  if (!isObj(raw) || typeof raw.type !== "string") return null;
  switch (raw.type) {
    case "join": {
      const playerId = str(raw.playerId, 64);
      const name = str(raw.name, 40);
      return playerId && /^[\w-]{8,64}$/.test(playerId) && name !== undefined ? { type: "join", playerId, name } : null;
    }
    case "team": {
      const team = int(raw.team);
      return team !== undefined ? { type: "team", team } : null;
    }
    case "assign": {
      const key = str(raw.key, 16);
      const team = raw.team === null ? null : int(raw.team);
      return key && team !== undefined ? { type: "assign", key, team } : null;
    }
    case "teams":
      return Array.isArray(raw.names) && raw.names.length <= MAX_ROOM_TEAMS && raw.names.every((n) => typeof n === "string" && n.length <= 40)
        ? { type: "teams", names: raw.names as string[] }
        : null;
    case "settings": {
      if (!isObj(raw.settings)) return null;
      const s = raw.settings;
      const out: Partial<RoomSettings> = {};
      if (ROOM_SECONDS.includes(s.turnSeconds as RoomSeconds)) out.turnSeconds = s.turnSeconds as RoomSeconds;
      if (ROOM_ROUNDS.includes(s.rounds as RoomRounds)) out.rounds = s.rounds as RoomRounds;
      if (["easy", "mixed", "hard"].includes(s.difficulty as string)) out.difficulty = s.difficulty as Difficulty;
      if (Array.isArray(s.origins) && s.origins.length >= 1 && s.origins.length <= 2 && s.origins.every((o) => o === "bollywood" || o === "hollywood"))
        out.origins = [...new Set(s.origins as Origin[])];
      return { type: "settings", settings: out };
    }
    case "film": {
      if (typeof raw.custom === "string") return raw.custom.length <= 200 ? { type: "film", custom: raw.custom } : null;
      const suggestion = int(raw.suggestion);
      return suggestion !== undefined ? { type: "film", suggestion } : null;
    }
    case "chat": {
      const text = str(raw.text, 400);
      return text !== undefined ? { type: "chat", text } : null;
    }
    case "camera":
      return typeof raw.on === "boolean" ? { type: "camera", on: raw.on } : null;
    case "confirm": {
      const message = int(raw.message);
      return message !== undefined ? { type: "confirm", message } : null;
    }
    case "signal": {
      const to = str(raw.to, 16);
      return to && raw.data !== undefined && JSON.stringify(raw.data).length <= MAX_SIGNAL_CHARS ? { type: "signal", to, data: raw.data } : null;
    }
    case "start":
    case "act":
    case "unact":
    case "shuffle":
    case "begin":
    case "giveUp":
    case "timeUp":
    case "next":
    case "rematch":
    case "lobby":
      return { type: raw.type };
    default:
      return null;
  }
}
