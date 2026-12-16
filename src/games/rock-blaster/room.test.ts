import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_MS,
  END_GRACE_MS,
  applyRockAction,
  disconnectRock,
  newRockRoom,
  noteScores,
  parseRockAction,
  rockViewFor,
  type RockAction,
  type RockRoomState,
} from "./room";

const ANA = "ana-player-id";
const BEN = "ben-player-id";
const CAT = "cat-player-id";

function act(state: RockRoomState, action: RockAction, by: string, now = 1000) {
  return applyRockAction(state, action, by, now, 99);
}
function lobby(...ids: string[]) {
  let s = newRockRoom("K7P2Q", 1);
  for (const id of ids)
    s = act(s, { type: "join", playerId: id, name: id.slice(0, 3) }, id).state;
  return s;
}

describe("lobby", () => {
  it("seats players in join order with their own keys and colours; the first is host", () => {
    const s = lobby(ANA, BEN, CAT);
    expect(s.seats.map((x) => [x.key, x.color])).toEqual([
      ["p0", "player-1"],
      ["p1", "player-2"],
      ["p2", "player-3"],
    ]);
    expect(s.hostId).toBe(ANA);
  });

  it("holds at most 4 ships", () => {
    let s = lobby(ANA, BEN, CAT, "dan-player-id");
    const r = act(
      s,
      { type: "join", playerId: "eve-player-id", name: "Eve" },
      "eve-player-id",
    );
    expect(r.error).toMatch(/full/);
    s = r.state;
    expect(s.seats.length).toBe(4);
  });

  it("only the host changes the round length or starts, and needs two players", () => {
    let s = lobby(ANA);
    expect(act(s, { type: "start" }, ANA).error).toMatch(/one more/);
    s = lobby(ANA, BEN);
    expect(act(s, { type: "settings", minutes: 5 }, BEN).error).toBeTruthy();
    s = act(s, { type: "settings", minutes: 5 }, ANA).state;
    expect(s.minutes).toBe(5);
    expect(act(s, { type: "start" }, BEN).error).toBeTruthy();
    s = act(s, { type: "start" }, ANA, 10_000).state;
    expect(s.phase).toBe("playing");
    expect(s.startedAt).toBe(10_000 + COUNTDOWN_MS);
    expect(s.endsAt).toBe(10_000 + COUNTDOWN_MS + 5 * 60_000);
    expect(s.seed).toBe(99);
  });

  it("late joiners wait for the next round", () => {
    let s = lobby(ANA, BEN);
    s = act(s, { type: "start" }, ANA).state;
    expect(
      act(s, { type: "join", playerId: CAT, name: "Cat" }, CAT).error,
    ).toMatch(/started/);
  });
});

describe("the round", () => {
  const playing = () =>
    act(lobby(ANA, BEN, CAT), { type: "start" }, ANA, 0).state;

  it("the host ends it when time is up, with results ranked by score", () => {
    const s = playing();
    const scores = { p0: 400, p1: 1200, p2: 50 };
    expect(act(s, { type: "end", scores }, ANA, 10_000).error).toMatch(
      /isn't over/,
    );
    expect(act(s, { type: "end", scores }, BEN, s.endsAt!).error).toMatch(
      /isn't over/,
    );
    const done = act(s, { type: "end", scores }, ANA, s.endsAt!).state;
    expect(done.phase).toBe("finished");
    expect(done.results!.map((r) => [r.name, r.score])).toEqual([
      ["ben", 1200],
      ["ana", 400],
      ["cat", 50],
    ]);
  });

  it("anyone can close a round the host never ended, with the last scores the host sent", () => {
    let s = playing();
    s = noteScores(s, BEN, { p1: 9999 });
    expect(s.scores).toEqual({});
    s = noteScores(s, ANA, { p0: 300, p1: 100 });
    const done = act(
      s,
      { type: "end", scores: { p1: 99999 } },
      CAT,
      s.endsAt! + END_GRACE_MS,
    ).state;
    expect(done.results![0]).toMatchObject({ key: "p0", score: 300 });
  });

  it("the host role moves on when the host leaves mid-round, and a reload keeps the seat", () => {
    let s = playing();
    s = disconnectRock(s, ANA);
    expect(s.hostId).toBe(BEN);
    expect(s.seats.find((x) => x.id === ANA)!.connected).toBe(false);
    s = act(s, { type: "join", playerId: ANA, name: "Ana" }, ANA).state;
    expect(s.seats.find((x) => x.id === ANA)!.connected).toBe(true);
    expect(s.hostId).toBe(BEN);
    expect(rockViewFor(s, ANA, 0).you).toEqual({ key: "p0", host: false });
  });

  it("leaving the lobby frees the seat", () => {
    const s = disconnectRock(lobby(ANA, BEN), ANA);
    expect(s.seats.map((x) => x.id)).toEqual([BEN]);
    expect(s.hostId).toBe(BEN);
  });

  it("the host goes back to the lobby for another round", () => {
    let s = playing();
    expect(act(s, { type: "again" }, ANA).error).toBeTruthy();
    s = act(s, { type: "end", scores: {} }, ANA, s.endsAt!).state;
    s = act(s, { type: "again" }, ANA).state;
    expect(s.phase).toBe("lobby");
    expect(s.results).toBeNull();
  });
});

describe("views and messages", () => {
  it("views never show player ids", () => {
    const view = rockViewFor(lobby(ANA, BEN), BEN, 5);
    expect(JSON.stringify(view)).not.toContain("player-id");
    expect(view.you).toEqual({ key: "p1", host: false });
    expect(view.hostKey).toBe("p0");
    expect(rockViewFor(lobby(ANA), "someone-else", 5).you).toBeNull();
  });

  it("checks incoming actions", () => {
    expect(parseRockAction({ type: "settings", minutes: 7 })).toBeNull();
    expect(parseRockAction({ type: "end", scores: { p0: -5 } })).toBeNull();
    expect(parseRockAction({ type: "end", scores: { x: 5 } })).toBeNull();
    expect(
      parseRockAction({ type: "join", playerId: "short", name: "A" }),
    ).toBeNull();
    expect(parseRockAction({ type: "start" })).toEqual({ type: "start" });
    expect(parseRockAction({ type: "pose" })).toBeNull();
  });
});
