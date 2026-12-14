import { describe, expect, it } from "vitest";
import { homeOf } from "./engine";
import { COUNTDOWN_MS, applyAction, disconnect, newRoom, parseClientAction, viewFor, type ClientAction, type RoomState } from "./room";

const seed = () => 1234;
const ids = { ana: "player-ana", ben: "player-ben", cy: "player-cy" };

function act(s: RoomState, by: string, action: ClientAction, now = 1000) {
  return applyAction(s, action, by, now, seed);
}
function joined(...names: (keyof typeof ids)[]) {
  let s = newRoom("ABCDE", 1);
  names.forEach((n, k) => (s = act(s, ids[n], { type: "join", playerId: ids[n], name: n }, 100 + k).state));
  return s;
}
const started = (s: RoomState) => act(s, s.hostId!, { type: "start" }, 1000).state;
const afterCountdown = 1000 + COUNTDOWN_MS + 1;

describe("joining and the host", () => {
  it("makes the first player host and gives everyone a different colour", () => {
    const s = joined("ana", "ben", "cy");
    expect(s.hostId).toBe(ids.ana);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(3);
  });

  it("rejoining keeps the seat and updates the name", () => {
    let s = joined("ana");
    s = disconnect(s, ids.ana, 200);
    s = act(s, ids.ana, { type: "join", playerId: ids.ana, name: "Ana B" }).state;
    expect(s.players).toHaveLength(1);
    expect(s.players[0]).toMatchObject({ name: "Ana B", connected: true });
  });

  it("hands the host role on when the host leaves, and back if they're the only one", () => {
    let s = joined("ana", "ben");
    s = disconnect(s, ids.ana, 300);
    expect(s.hostId).toBe(ids.ben);
  });

  it("rejects a 9th player and bad ids", () => {
    let s = newRoom("ABCDE", 1);
    for (let k = 0; k < 8; k++) s = act(s, `player-${k}xx`, { type: "join", playerId: `player-${k}xx`, name: `P${k}` }).state;
    expect(act(s, "player-9xx", { type: "join", playerId: "player-9xx", name: "P9" }).error).toMatch(/full/);
    expect(act(newRoom("ABCDE", 1), "x", { type: "join", playerId: "x", name: "X" }).error).toBeTruthy();
    expect(act(newRoom("ABCDE", 1), ids.ana, { type: "join", playerId: ids.ben, name: "X" }).error).toBeTruthy();
  });
});

describe("lobby settings", () => {
  it("only the host can configure, only in the lobby", () => {
    const s = joined("ana", "ben");
    expect(act(s, ids.ben, { type: "configure", pieces: 12 }).error).toMatch(/host/);
    const c = act(s, ids.ana, { type: "configure", mode: "race", pieces: 63, picture: { kind: "builtin", id: "night-sky" }, ghost: false }).state;
    expect(c).toMatchObject({ mode: "race", pieces: 63, picture: { kind: "builtin", id: "night-sky" }, ghost: false });
    expect(act(c, ids.ana, { type: "configure", pieces: 50 }).error).toMatch(/piece/);
    expect(act(started(c), ids.ana, { type: "configure", pieces: 12 }).error).toMatch(/lobby/);
  });
});

describe("together", () => {
  it("shares one board; pieces lock for everyone and credit the placer", () => {
    let s = started(joined("ana", "ben"));
    expect(s.phase).toBe("playing");
    expect(act(s, ids.ana, { type: "drop", i: 0, x: 0, y: 0 }, 1500).error).toMatch(/countdown/);
    const home = homeOf(s.shared!, 3);
    s = act(s, ids.ben, { type: "drop", i: 3, ...home }, afterCountdown).state;
    expect(s.shared!.placedBy[3]).toBe(ids.ben);
    // Ana can't move it away
    const again = act(s, ids.ana, { type: "drop", i: 3, x: -100, y: 400 }, afterCountdown + 1);
    expect(again.changed).toBe(false);
    expect(viewFor(s, ids.ana).progress[ids.ben]).toBe(1);
  });

  it("lets only one player hold a piece at a time", () => {
    let s = started(joined("ana", "ben"));
    s = act(s, ids.ana, { type: "grab", i: 5 }, afterCountdown).state;
    expect(s.held[5]).toBe(ids.ana);
    expect(act(s, ids.ben, { type: "grab", i: 5 }, afterCountdown).error).toMatch(/holding/);
    expect(act(s, ids.ben, { type: "drop", i: 5, x: 0, y: 0 }, afterCountdown).error).toMatch(/holding/);
    s = disconnect(s, ids.ana, afterCountdown);
    expect(s.held[5]).toBeUndefined();
  });

  it("finishes when the shared picture is complete", () => {
    let s = started(joined("ana", "ben"));
    const n = s.shared!.pos.length;
    for (let i = 0; i < n; i++) s = act(s, i % 2 ? ids.ben : ids.ana, { type: "drop", i, ...homeOf(s.shared!, i) }, afterCountdown + i).state;
    expect(s.phase).toBe("finished");
    expect(s.endedAt).toBe(afterCountdown + n - 1);
  });
});

describe("race", () => {
  const raceRoom = () => started(act(joined("ana", "ben", "cy"), ids.ana, { type: "configure", mode: "race", pieces: 12 }).state);

  it("gives every player the same puzzle on their own board", () => {
    const s = raceRoom();
    expect(Object.keys(s.boards)).toHaveLength(3);
    expect(s.boards[ids.ana].pos).toEqual(s.boards[ids.ben].pos);
    const ana = act(s, ids.ana, { type: "drop", i: 0, ...homeOf(s.boards[ids.ana], 0) }, afterCountdown).state;
    expect(ana.boards[ids.ana].placedBy[0]).toBe(ids.ana);
    expect(ana.boards[ids.ben].placedBy[0]).toBeNull();
    const view = viewFor(ana, ids.ben);
    expect(view.board).toBe(ana.boards[ids.ben]);
    expect(view.progress).toEqual({ [ids.ana]: 1, [ids.ben]: 0, [ids.cy]: 0 });
  });

  it("ranks finishers by time and ends when everyone connected is done", () => {
    let s = raceRoom();
    const solve = (st: RoomState, who: string, t0: number) => {
      for (let i = 0; i < 12; i++) st = act(st, who, { type: "drop", i, ...homeOf(st.boards[who], i) }, t0 + i).state;
      return st;
    };
    s = solve(s, ids.ben, afterCountdown + 1000);
    s = solve(s, ids.ana, afterCountdown + 5000);
    expect(s.results.map((r) => r.playerId)).toEqual([ids.ben, ids.ana]);
    expect(s.results[0].ms).toBe(afterCountdown + 1011 - (1000 + COUNTDOWN_MS));
    expect(s.phase).toBe("playing");
    s = disconnect(s, ids.cy, afterCountdown + 9000); // the last runner leaves
    expect(s.phase).toBe("finished");
  });

  it("gives late joiners their own board", () => {
    let s = raceRoom();
    s = act(s, "player-dee", { type: "join", playerId: "player-dee", name: "Dee" }, afterCountdown).state;
    expect(s.boards["player-dee"].pos).toEqual(s.boards[ids.ana].pos);
  });
});

describe("rematch and parsing", () => {
  it("returns to the lobby for a rematch (host only)", () => {
    const s = started(joined("ana", "ben"));
    expect(act(s, ids.ben, { type: "rematch" }).error).toMatch(/host/);
    const lobby = act(s, ids.ana, { type: "rematch" }).state;
    expect(lobby).toMatchObject({ phase: "lobby", shared: null, results: [], round: 1 });
  });

  it("parses only well-formed messages", () => {
    expect(parseClientAction({ type: "drop", i: 2, x: 1.5, y: 3 })).toEqual({ type: "drop", i: 2, x: 1.5, y: 3 });
    expect(parseClientAction({ type: "drop", i: "2", x: 1, y: 3 })).toBeNull();
    expect(parseClientAction({ type: "drop", i: 2, x: Infinity, y: 3 })).toBeNull();
    expect(parseClientAction({ type: "picture", data: "data:image/png;base64,AAA" })).toBeNull();
    expect(parseClientAction({ type: "picture", data: "data:image/jpeg;base64,AAA" })).toEqual({ type: "picture", data: "data:image/jpeg;base64,AAA" });
    expect(parseClientAction({ type: "nope" })).toBeNull();
    expect(parseClientAction(null)).toBeNull();
  });
});
