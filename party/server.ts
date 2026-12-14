/**
 * babypandas rooms: one Durable Object per room code (Cloudflare Workers).
 * The rules live in src/games/jigsaw/room.ts (pure, tested); this file only
 * connects WebSockets to them, saves state, and cleans up.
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

type ConnState = { playerId?: string; tokens?: number; refilledAt?: number };

/** Rooms delete themselves (state and any uploaded picture) this long after the last player leaves. */
const IDLE_MS = 15 * 60 * 1000;
/** Per-connection message budget: bursts of 60, refilled at 40 per second. */
const BURST = 60;
const PER_SECOND = 40;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
const open = (c: Connection) => c.readyState === WebSocket.OPEN;

export class JigsawRoom extends Server {
  static options = { hibernate: true };

  room!: RoomState;
  picture: string | null = null;

  async onStart() {
    const saved = await this.ctx.storage.get<RoomState>("room");
    this.room = saved ? { ...saved, held: {} } : newRoom(this.name, randomSeed());
    this.picture = (await this.ctx.storage.get<string>("picture")) ?? null;
  }

  onConnect(connection: Connection<ConnState>, ctx: ConnectionContext) {
    const origin = ctx.request.headers.get("Origin");
    const allowed = (this.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!isRoomCode(this.name) || (allowed.length > 0 && (!origin || !allowed.includes(origin)))) {
      connection.close(1008, "Not allowed");
      return;
    }
    void this.ctx.storage.deleteAlarm();
  }

  private send(connection: Connection, message: unknown) {
    if (open(connection)) connection.send(JSON.stringify(message));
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

  /** Simple token bucket so one client can't flood the room. */
  private allow(connection: Connection<ConnState>) {
    const now = Date.now();
    const s = connection.state ?? {};
    const tokens = Math.min(BURST, (s.tokens ?? BURST) + ((now - (s.refilledAt ?? now)) / 1000) * PER_SECOND);
    if (tokens < 1) return false;
    connection.setState({ ...s, tokens: tokens - 1, refilledAt: now });
    return true;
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
    const others = [...this.getConnections<ConnState>()].filter((c) => c.id !== connection.id && open(c));
    // The same player may still be connected from another tab.
    if (id && !others.some((c) => c.state?.playerId === id)) {
      this.room = disconnect(this.room, id, Date.now());
      await this.save();
      this.sendViews();
    }
    if (others.length === 0) await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
  }

  async onAlarm() {
    if ([...this.getConnections()].some(open)) return;
    await this.ctx.storage.deleteAll();
    this.picture = null;
    this.room = newRoom(this.name, randomSeed());
  }
}

export default {
  async fetch(request: Request, env: Cloudflare.Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("babypandas rooms", { status: 404 });
  },
} satisfies ExportedHandler<Cloudflare.Env>;
