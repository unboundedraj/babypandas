/**
 * babypandas rooms: one Durable Object per room code (Cloudflare Workers).
 * The rules live in pure, tested modules (src/games/jigsaw/room.ts for
 * puzzles, src/games/online/room.ts for turn-based games); this file only
 * connects WebSockets to them, saves state, and cleans up.
 *
 * Parties: JigsawRoom → /parties/jigsaw-room/CODE, TurnRoom → /parties/turn-room/CODE,
 * CharadesRoom → /parties/charades-room/CODE, RockRoom → /parties/rock-room/CODE,
 * TankRoom → /parties/tank-room/CODE, ScribbleRoom → /parties/scribble-room/CODE.
 */
import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import {
  MAX_PICTURE_CHARS,
  applyAction,
  disconnect,
  isRoomCode,
  newRoom,
  parseClientAction,
  viewFor,
  type RoomState,
} from "../src/games/jigsaw/room";
import {
  applyCharadesAction,
  charadesViewFor,
  disconnectCharades,
  newCharadesRoom,
  parseCharadesAction,
  type CharadesRoomState,
} from "../src/games/charades/room";
import { applyTurnAction, disconnectTurn, newTurnRoom, parseTurnAction, turnViewFor, type TurnRoomState } from "../src/games/online/room";
import {
  applyRockAction,
  disconnectRock,
  newRockRoom,
  noteScores,
  parseRockAction,
  rockViewFor,
  seatKeyOf,
  type RockRoomState,
} from "../src/games/rock-blaster/room";
import {
  applyTankAction,
  disconnectTank,
  newTankRoom,
  parseTankAction,
  tankSeatOf,
  tankViewFor,
  type TankRoomState,
} from "../src/games/panda-tanks/room";
import {
  applyScribbleAction,
  disconnectScribble,
  isInk,
  newScribbleRoom,
  parseScribbleAction,
  scribbleViewFor,
  type ScribbleState,
} from "../src/games/panda-scribble/room";

type ConnState = { playerId?: string; tokens?: number; refilledAt?: number };

/** Rooms delete themselves (state and any uploaded picture) this long after the last player leaves. */
const IDLE_MS = 15 * 60 * 1000;
/** Per-connection message budget: bursts of 60, refilled at 40 per second. */
const BURST = 60;
const PER_SECOND = 40;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
const open = (c: Connection) => c.readyState === WebSocket.OPEN;

/** What every room shares: origin and code checks, a message budget, and cleanup once empty. */
abstract class BaseRoom extends Server {
  static options = { hibernate: true };

  protected allowedOrigins(): string[] {
    return (this.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  protected originAllowed(origin: string | null) {
    const allowed = this.allowedOrigins();
    return allowed.length === 0 || (origin !== null && allowed.includes(origin));
  }

  onConnect(connection: Connection<ConnState>, ctx: ConnectionContext) {
    if (!isRoomCode(this.name) || !this.originAllowed(ctx.request.headers.get("Origin"))) {
      connection.close(1008, "Not allowed");
      return;
    }
    void this.ctx.storage.deleteAlarm();
  }

  protected send(connection: Connection, message: unknown) {
    if (open(connection)) connection.send(JSON.stringify(message));
  }

  /** Simple token bucket so one client can't flood the room. */
  protected allow(connection: Connection<ConnState>) {
    const now = Date.now();
    const s = connection.state ?? {};
    const tokens = Math.min(BURST, (s.tokens ?? BURST) + ((now - (s.refilledAt ?? now)) / 1000) * PER_SECOND);
    if (tokens < 1) return false;
    connection.setState({ ...s, tokens: tokens - 1, refilledAt: now });
    return true;
  }

  /** Connections still open other than this one. */
  protected others(connection: Connection) {
    return [...this.getConnections<ConnState>()].filter((c) => c.id !== connection.id && open(c));
  }

  /** Starts the clock that deletes an empty room. */
  protected async scheduleCleanup(connection: Connection) {
    if (this.others(connection).length === 0) await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  protected abstract reset(): void;

  async onAlarm() {
    if ([...this.getConnections()].some(open)) return;
    await this.ctx.storage.deleteAll();
    this.reset();
  }
}

export class JigsawRoom extends BaseRoom {
  room!: RoomState;
  picture: string | null = null;

  async onStart() {
    const saved = await this.ctx.storage.get<RoomState>("room");
    this.room = saved ? { ...saved, held: {} } : newRoom(this.name, randomSeed());
    this.picture = (await this.ctx.storage.get<string>("picture")) ?? null;
  }

  protected reset() {
    this.picture = null;
    this.room = newRoom(this.name, randomSeed());
  }

  private sendViews() {
    for (const c of this.getConnections<ConnState>()) {
      const id = c.state?.playerId;
      if (id) this.send(c, { type: "state", room: viewFor(this.room, id) });
    }
  }

  private async save() {
    await this.ctx.storage.put("room", { ...this.room, held: {} });
  }

  async onMessage(connection: Connection<ConnState>, message: WSMessage) {
    if (typeof message !== "string" || message.length > MAX_PICTURE_CHARS + 200) return;
    if (!this.allow(connection)) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const action = parseClientAction(data);
    if (!action) return;
    const now = Date.now();

    if (action.type === "join") {
      connection.setState({ ...(connection.state ?? {}), playerId: action.playerId });
    }
    const by = connection.state?.playerId;
    if (!by) return this.send(connection, { type: "error", message: "Join the room first." });

    // Together: live drag positions go straight to the others (not saved).
    if (action.type === "move") {
      if (this.room.phase === "playing" && this.room.mode === "together" && this.room.held[action.i] === by) {
        for (const c of this.getConnections<ConnState>()) if (c.id !== connection.id) this.send(c, { type: "move", i: action.i, x: action.x, y: action.y, by });
      }
      return;
    }

    // The host's uploaded picture: kept only while the room exists.
    if (action.type === "picture") {
      if (by !== this.room.hostId || this.room.phase !== "lobby") return this.send(connection, { type: "error", message: "Only the host can change the picture in the lobby." });
      this.picture = action.data;
      this.room = { ...this.room, picture: { kind: "upload" } };
      await this.ctx.storage.put("picture", action.data);
      await this.save();
      for (const c of this.getConnections()) this.send(c, { type: "picture", data: action.data });
      this.sendViews();
      return;
    }

    const before = this.room;
    const result = applyAction(this.room, action, by, now, randomSeed);
    this.room = result.state;
    if (result.error) this.send(connection, { type: "error", message: result.error });
    if (result.changed) {
      await this.save();
      this.sendViews();
    } else if (before.held !== this.room.held) {
      for (const c of this.getConnections()) this.send(c, { type: "held", held: this.room.held });
    }
    if (action.type === "join" && this.room.picture.kind === "upload" && this.picture) {
      this.send(connection, { type: "picture", data: this.picture });
    }
  }

  async onClose(connection: Connection<ConnState>) {
    const id = connection.state?.playerId;
    // The same player may still be connected from another tab.
    if (id && !this.others(connection).some((c) => c.state?.playerId === id)) {
      this.room = disconnect(this.room, id, Date.now());
      await this.save();
      this.sendViews();
    }
    await this.scheduleCleanup(connection);
  }
}

/** Tic-Tac-Toe, Four-in-a-Row, Dots & Boxes: moves are checked by the game's engine here. */
export class TurnRoom extends BaseRoom {
  room!: TurnRoomState;

  async onStart() {
    this.room = (await this.ctx.storage.get<TurnRoomState>("room")) ?? newTurnRoom(this.name);
  }

  protected reset() {
    this.room = newTurnRoom(this.name);
  }

  /** GET tells the site which game a code belongs to (for the Join Room box). */
  async onRequest(request: Request) {
    const origin = request.headers.get("Origin");
    const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store", vary: "Origin" };
    if (origin && this.originAllowed(origin)) headers["access-control-allow-origin"] = origin;
    if (request.method !== "GET" || !isRoomCode(this.name)) return new Response("{}", { status: 405, headers });
    const live = this.room.seats.length > 0;
    return new Response(JSON.stringify({ slug: live ? this.room.slug : null, phase: live ? this.room.phase : null }), { headers });
  }

  private sendViews() {
    for (const c of this.getConnections<ConnState>()) {
      const id = c.state?.playerId;
      if (id) this.send(c, { type: "state", room: turnViewFor(this.room, id) });
    }
  }

  async onMessage(connection: Connection<ConnState>, message: WSMessage) {
    if (typeof message !== "string" || message.length > 2000) return;
    if (!this.allow(connection)) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const action = parseTurnAction(data);
    if (!action) return;
    if (action.type === "join") connection.setState({ ...(connection.state ?? {}), playerId: action.playerId });
    const by = connection.state?.playerId;
    if (!by) return this.send(connection, { type: "error", message: "Join the room first." });

    const result = applyTurnAction(this.room, action, by, Date.now());
    this.room = result.state;
    if (result.error) this.send(connection, { type: "error", message: result.error });
    if (result.changed) {
      await this.ctx.storage.put("room", this.room);
      this.sendViews();
    } else if (action.type === "join") {
      // A watcher, or nothing changed: still send this connection the room.
      this.send(connection, { type: "state", room: turnViewFor(this.room, by) });
    }
  }

  async onClose(connection: Connection<ConnState>) {
    const id = connection.state?.playerId;
    if (id && !this.others(connection).some((c) => c.state?.playerId === id)) {
      const next = disconnectTurn(this.room, id);
      if (next !== this.room) {
        this.room = next;
        await this.ctx.storage.put("room", this.room);
        this.sendViews();
      }
    }
    await this.scheduleCleanup(connection);
  }
}

/** Online Dumb Charades: teams, film picks, guesses in the chat, and WebRTC signals for the actor's camera. */
export class CharadesRoom extends BaseRoom {
  room!: CharadesRoomState;

  async onStart() {
    this.room = (await this.ctx.storage.get<CharadesRoomState>("room")) ?? newCharadesRoom(this.name, randomSeed());
  }

  protected reset() {
    this.room = newCharadesRoom(this.name, randomSeed());
  }

  /** GET tells the site whether a code is a charades room (for the Join Room box). */
  async onRequest(request: Request) {
    const origin = request.headers.get("Origin");
    const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store", vary: "Origin" };
    if (origin && this.originAllowed(origin)) headers["access-control-allow-origin"] = origin;
    if (request.method !== "GET" || !isRoomCode(this.name)) return new Response("{}", { status: 405, headers });
    const live = this.room.players.length > 0;
    return new Response(JSON.stringify({ slug: live ? "charades" : null, phase: live ? this.room.phase : null }), { headers });
  }

  private sendViews() {
    const now = Date.now();
    for (const c of this.getConnections<ConnState>()) {
      const id = c.state?.playerId;
      if (id) this.send(c, { type: "state", room: charadesViewFor(this.room, id, now) });
    }
  }

  async onMessage(connection: Connection<ConnState>, message: WSMessage) {
    if (typeof message !== "string" || message.length > 16_000) return;
    if (!this.allow(connection)) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const action = parseCharadesAction(data);
    if (!action) return;
    if (action.type === "join") connection.setState({ ...(connection.state ?? {}), playerId: action.playerId });
    const by = connection.state?.playerId;
    if (!by) return this.send(connection, { type: "error", message: "Join the room first." });

    // Camera set-up messages go straight to one player (not saved).
    if (action.type === "signal") {
      const from = this.room.players.find((p) => p.id === by);
      const to = this.room.players.find((p) => p.key === action.to);
      if (!from || !to) return;
      for (const c of this.getConnections<ConnState>()) {
        if (c.state?.playerId === to.id) this.send(c, { type: "signal", from: from.key, data: action.data });
      }
      return;
    }

    const result = applyCharadesAction(this.room, action, by, Date.now(), randomSeed());
    this.room = result.state;
    if (result.error) this.send(connection, { type: "error", message: result.error });
    if (result.changed) {
      await this.ctx.storage.put("room", this.room);
      this.sendViews();
    } else if (action.type === "join") {
      this.send(connection, { type: "state", room: charadesViewFor(this.room, by, Date.now()) });
    }
  }

  async onClose(connection: Connection<ConnState>) {
    const id = connection.state?.playerId;
    if (id && !this.others(connection).some((c) => c.state?.playerId === id)) {
      const next = disconnectCharades(this.room, id, Date.now());
      if (next !== this.room) {
        this.room = next;
        await this.ctx.storage.put("room", this.room);
        this.sendViews();
      }
    }
    await this.scheduleCleanup(connection);
  }
}

/**
 * Rock Blaster versus: the lobby, round clock and results go through the
 * tested rules; flight messages (poses, the host's world, crashes) are only
 * relayed to the others, never saved.
 */
export class RockRoom extends BaseRoom {
  room!: RockRoomState;

  async onStart() {
    this.room = (await this.ctx.storage.get<RockRoomState>("room")) ?? newRockRoom(this.name, randomSeed());
  }

  protected reset() {
    this.room = newRockRoom(this.name, randomSeed());
  }

  /** GET tells the site whether a code is a Rock Blaster room (for the Join Room box). */
  async onRequest(request: Request) {
    const origin = request.headers.get("Origin");
    const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store", vary: "Origin" };
    if (origin && this.originAllowed(origin)) headers["access-control-allow-origin"] = origin;
    if (request.method !== "GET" || !isRoomCode(this.name)) return new Response("{}", { status: 405, headers });
    const live = this.room.seats.length > 0;
    return new Response(JSON.stringify({ slug: live ? "rock-blaster" : null, phase: live ? this.room.phase : null }), { headers });
  }

  private sendViews() {
    const now = Date.now();
    for (const c of this.getConnections<ConnState>()) {
      const id = c.state?.playerId;
      if (id) this.send(c, { type: "state", room: rockViewFor(this.room, id, now) });
    }
  }

  private relay(from: Connection, message: unknown) {
    const text = JSON.stringify(message);
    for (const c of this.others(from)) c.send(text);
  }

  async onMessage(connection: Connection<ConnState>, message: WSMessage) {
    if (typeof message !== "string" || message.length > 16_000) return;
    if (!this.allow(connection)) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const by = connection.state?.playerId;
    const kind = (data as { type?: unknown } | null)?.type;

    // Flight messages: straight to the others, tagged with the sender's seat.
    if ((kind === "pose" || kind === "world" || kind === "crash") && by && this.room.phase === "playing") {
      const k = seatKeyOf(this.room, by);
      if (!k) return;
      const d = data as Record<string, unknown>;
      if (kind === "pose") return this.relay(connection, { type: "pose", k, p: d.p, b: d.b });
      if (kind === "crash") return this.relay(connection, { type: "crash", k, c: d.c });
      if (by !== this.room.hostId) return;
      const snap = d.s as { scores?: unknown } | undefined;
      this.room = noteScores(this.room, by, snap?.scores);
      return this.relay(connection, { type: "world", s: d.s });
    }

    const action = parseRockAction(data);
    if (!action) return;
    if (action.type === "join") connection.setState({ ...(connection.state ?? {}), playerId: action.playerId });
    const who = connection.state?.playerId;
    if (!who) return this.send(connection, { type: "error", message: "Join the room first." });

    const result = applyRockAction(this.room, action, who, Date.now(), randomSeed());
    this.room = result.state;
    if (result.error) this.send(connection, { type: "error", message: result.error });
    if (result.changed) {
      await this.ctx.storage.put("room", this.room);
      this.sendViews();
    } else if (action.type === "join") {
      this.send(connection, { type: "state", room: rockViewFor(this.room, who, Date.now()) });
    }
  }

  async onClose(connection: Connection<ConnState>) {
    const id = connection.state?.playerId;
    if (id && !this.others(connection).some((c) => c.state?.playerId === id)) {
      const next = disconnectRock(this.room, id);
      if (next !== this.room) {
        this.room = next;
        await this.ctx.storage.put("room", this.room);
        this.sendViews();
      }
    }
    await this.scheduleCleanup(connection);
  }
}

export class TankRoom extends BaseRoom {
  room!: TankRoomState;

  async onStart() {
    this.room = (await this.ctx.storage.get<TankRoomState>("room")) ?? newTankRoom(this.name, randomSeed());
  }

  protected reset() {
    this.room = newTankRoom(this.name, randomSeed());
  }

  /** GET tells the site whether a code is a Panda Tanks room (for the Join Room box). */
  async onRequest(request: Request) {
    const origin = request.headers.get("Origin");
    const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store", vary: "Origin" };
    if (origin && this.originAllowed(origin)) headers["access-control-allow-origin"] = origin;
    if (request.method !== "GET" || !isRoomCode(this.name)) return new Response("{}", { status: 405, headers });
    const live = this.room.seats.length > 0;
    return new Response(JSON.stringify({ slug: live ? "panda-tanks" : null, phase: live ? this.room.phase : null }), { headers });
  }

  private sendViews() {
    const now = Date.now();
    for (const c of this.getConnections<ConnState>()) {
      const id = c.state?.playerId;
      if (id) this.send(c, { type: "state", room: tankViewFor(this.room, id, now) });
    }
  }

  async onMessage(connection: Connection<ConnState>, message: WSMessage) {
    if (typeof message !== "string" || message.length > 8_000) return;
    if (!this.allow(connection)) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const by = connection.state?.playerId;
    const kind = (data as { type?: unknown } | null)?.type;

    // Live match messages: relayed, never saved. Controls go from the guest to the host; snapshots from the host to everyone else.
    if ((kind === "input" || kind === "snap") && by && this.room.phase === "playing") {
      const seat = tankSeatOf(this.room, by);
      if (!seat) return;
      const d = data as Record<string, unknown>;
      const host = by === this.room.hostId;
      if (kind === "input" && !host) {
        const text = JSON.stringify({ type: "input", k: seat.key, q: d.q, i: d.i });
        for (const c of this.others(connection)) if (c.state?.playerId === this.room.hostId) c.send(text);
        return;
      }
      if (kind === "snap" && host) {
        const text = JSON.stringify({ type: "snap", s: d.s, a: d.a, e: d.e });
        for (const c of this.others(connection)) c.send(text);
      }
      return;
    }

    const action = parseTankAction(data);
    if (!action) return;
    if (action.type === "join") connection.setState({ ...(connection.state ?? {}), playerId: action.playerId });
    const who = connection.state?.playerId;
    if (!who) return this.send(connection, { type: "error", message: "Join the room first." });

    const result = applyTankAction(this.room, action, who, Date.now(), randomSeed());
    this.room = result.state;
    if (result.error) this.send(connection, { type: "error", message: result.error });
    if (result.changed) {
      await this.ctx.storage.put("room", this.room);
      this.sendViews();
    } else if (action.type === "join") {
      this.send(connection, { type: "state", room: tankViewFor(this.room, who, Date.now()) });
    }
  }

  async onClose(connection: Connection<ConnState>) {
    const id = connection.state?.playerId;
    if (id && !this.others(connection).some((c) => c.state?.playerId === id)) {
      const next = disconnectTank(this.room, id);
      if (next !== this.room) {
        this.room = next;
        await this.ctx.storage.put("room", this.room);
        this.sendViews();
      }
    }
    await this.scheduleCleanup(connection);
  }
}

export class ScribbleRoom extends BaseRoom {
  room!: ScribbleState;

  async onStart() {
    this.room = (await this.ctx.storage.get<ScribbleState>("room")) ?? newScribbleRoom(this.name, randomSeed());
  }

  protected reset() {
    this.room = newScribbleRoom(this.name, randomSeed());
  }

  /** GET tells the site whether a code is a Panda Scribble room (for the Join Room box). */
  async onRequest(request: Request) {
    const origin = request.headers.get("Origin");
    const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "no-store", vary: "Origin" };
    if (origin && this.originAllowed(origin)) headers["access-control-allow-origin"] = origin;
    if (request.method !== "GET" || !isRoomCode(this.name)) return new Response("{}", { status: 405, headers });
    const live = this.room.seats.length > 0;
    return new Response(JSON.stringify({ slug: live ? "panda-scribble" : null, phase: live ? this.room.phase : null }), { headers });
  }

  private sendViews() {
    const now = Date.now();
    for (const c of this.getConnections<ConnState>()) {
      const id = c.state?.playerId;
      if (id) this.send(c, { type: "state", room: scribbleViewFor(this.room, id, now) });
    }
  }

  async onMessage(connection: Connection<ConnState>, message: WSMessage) {
    if (typeof message !== "string" || message.length > 8_000) return;
    if (!this.allow(connection)) return;
    let data: unknown;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const action = parseScribbleAction(data);
    if (!action) return;
    if (action.type === "join") connection.setState({ ...(connection.state ?? {}), playerId: action.playerId });
    const who = connection.state?.playerId;
    if (!who) return this.send(connection, { type: "error", message: "Join the room first." });

    const result = applyScribbleAction(this.room, action, who, Date.now(), randomSeed());
    this.room = result.state;
    if (result.error) this.send(connection, { type: "error", message: result.error });
    if (!result.changed) {
      if (action.type === "join") this.send(connection, { type: "state", room: scribbleViewFor(this.room, who, Date.now()) });
      return;
    }
    // Drawing is relayed live and kept in memory only (saved with the next real change).
    if (isInk(action)) {
      const text = JSON.stringify({ type: "ink", a: action });
      for (const c of this.others(connection)) c.send(text);
      return;
    }
    await this.ctx.storage.put("room", this.room);
    this.sendViews();
  }

  async onClose(connection: Connection<ConnState>) {
    const id = connection.state?.playerId;
    if (id && !this.others(connection).some((c) => c.state?.playerId === id)) {
      const next = disconnectScribble(this.room, id);
      if (next !== this.room) {
        this.room = next;
        await this.ctx.storage.put("room", this.room);
        this.sendViews();
      }
    }
    await this.scheduleCleanup(connection);
  }
}

export default {
  async fetch(request: Request, env: Cloudflare.Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("babypandas rooms", { status: 404 });
  },
} satisfies ExportedHandler<Cloudflare.Env>;
