import { describe, expect, it } from "vitest";
import { applyTankAction, disconnectTank, newTankRoom, parseTankAction, tankViewFor, type TankAction, type TankRoomState } from "./room";

const A = "player-aaaa-1111";
const B = "player-bbbb-2222";
const C = "player-cccc-3333";
const act = (s: TankRoomState, a: TankAction, by: string, now = 1000) => applyTankAction(s, a, by, now, 42);
function lobby() {
  let s = newTankRoom("ABCDE", 1);
  s = act(s, { type: "join", playerId: A, name: "Ana" }, A).state;
  s = act(s, { type: "join", playerId: B, name: "Ben" }, B).state;
  return s;
}

describe("Panda Tanks rooms", () => {
  it("seats two players in order; the first is host; a third watches", () => {
    let s = lobby();
    expect(s.seats.map((x) => [x.key, x.name])).toEqual([["p0", "Ana"], ["p1", "Ben"]]);
    expect(s.hostId).toBe(A);
    const r = act(s, { type: "join", playerId: C, name: "Cy" }, C);
    expect(r.changed).toBe(false);
    s = r.state;
    expect(s.seats).toHaveLength(2);
    expect(tankViewFor(s, C, 0).you).toBeNull();
    expect(tankViewFor(s, B, 0).you).toEqual({ key: "p1", host: false });
  });

  it("only the host changes settings and starts, and only with two players", () => {
    let s = newTankRoom("ABCDE", 1);
    s = act(s, { type: "join", playerId: A, name: "Ana" }, A).state;
    expect(act(s, { type: "start" }, A).error).toBeTruthy();
    s = act(s, { type: "join", playerId: B, name: "Ben" }, B).state;
    expect(act(s, { type: "settings", target: 3 }, B).error).toBeTruthy();
    s = act(s, { type: "settings", target: 3 }, A).state;
    expect(s.target).toBe(3);
    expect(act(s, { type: "start" }, B).error).toBeTruthy();
    s = act(s, { type: "start" }, A, 5000).state;
    expect(s.phase).toBe("playing");
    expect(s.seed).toBe(42);
    expect(s.startedAt).toBe(8000);
  });

  it("accepts a finished result from the host only", () => {
    let s = act(lobby(), { type: "start" }, A).state;
    expect(act(s, { type: "end", winner: "p1", scores: [2, 5] }, B).error).toBeTruthy();
    expect(act(s, { type: "end", winner: "p1", scores: [2, 4] }, A).error).toBeTruthy();
    expect(act(s, { type: "end", winner: "p1", scores: [5, 5] }, A).error).toBeTruthy();
    s = act(s, { type: "end", winner: "p1", scores: [2, 5] }, A).state;
    expect(s.phase).toBe("finished");
    expect(s.result).toEqual({ winner: "p1", scores: [2, 5], forfeit: false });
    // Play Again starts the next match straight away.
    s = act(s, { type: "again" }, A, 9000).state;
    expect(s.phase).toBe("playing");
    expect(s.round).toBe(2);
    expect(s.result).toBeNull();
  });

  it("gives the match to the player who stays when the other leaves mid-match", () => {
    let s = act(lobby(), { type: "start" }, A).state;
    expect(act(s, { type: "forfeit" }, B).error).toBeTruthy();
    s = disconnectTank(s, A);
    expect(s.seats.find((x) => x.id === A)?.connected).toBe(false);
    expect(s.hostId).toBe(B);
    s = act(s, { type: "forfeit" }, B).state;
    expect(s.result).toEqual({ winner: "p1", scores: [0, 5], forfeit: true });
  });

  it("frees a seat in the lobby, and a returning player keeps theirs mid-match", () => {
    let s = disconnectTank(lobby(), B);
    expect(s.seats).toHaveLength(1);
    s = act(s, { type: "join", playerId: B, name: "Ben" }, B).state;
    s = act(s, { type: "start" }, A).state;
    s = disconnectTank(s, B);
    s = act(s, { type: "join", playerId: B, name: "Ben" }, B).state;
    expect(s.seats.find((x) => x.id === B)).toMatchObject({ key: "p1", connected: true });
  });

  it("parses only well-formed actions", () => {
    expect(parseTankAction({ type: "join", playerId: A, name: "Ana" })).toBeTruthy();
    expect(parseTankAction({ type: "join", playerId: "x", name: "Ana" })).toBeNull();
    expect(parseTankAction({ type: "settings", target: 4 })).toBeNull();
    expect(parseTankAction({ type: "end", winner: "p2", scores: [5, 1] })).toBeNull();
    expect(parseTankAction({ type: "end", winner: "p0", scores: [5, 1.5] })).toBeNull();
    expect(parseTankAction({ type: "end", winner: "p0", scores: [5, 1] })).toEqual({ type: "end", winner: "p0", scores: [5, 1] });
    expect(parseTankAction({ type: "hack" })).toBeNull();
  });
});
