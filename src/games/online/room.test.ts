import { describe, expect, it } from "vitest";
import { getGame } from "../registry";
import { isCustomGame } from "../types";
import { randomFleet, type SeaBattleState } from "../sea-battle/engine";
import { ONLINE_GAMES } from "./engines";
import { applyTurnAction, disconnectTurn, newTurnRoom, parseTurnAction, turnViewFor, type TurnAction, type TurnRoomState } from "./room";

const A = "player-ana";
const B = "player-ben";
const C = "player-cat";
const T0 = 1_000_000;

function run(s: TurnRoomState, action: TurnAction, by: string) {
  return applyTurnAction(s, action, by, T0);
}
const join = (s: TurnRoomState, id: string, name: string, slug = "tic-tac-toe") => run(s, { type: "join", playerId: id, name, slug }, id).state;

function ready(slug = "tic-tac-toe") {
  let s = newTurnRoom("ABCDE");
  s = join(s, A, "Ana", slug);
  s = join(s, B, "Ben");
  return s;
}
const move = (s: TurnRoomState, by: string, m: unknown) => run(s, { type: "move", move: m }, by);

describe("online turn rooms", () => {
  it("lists every registered game that offers online play", () => {
    for (const slug of Object.keys(ONLINE_GAMES)) {
      const g = getGame(slug);
      expect(g && !isCustomGame(g) && g.meta.modes.includes("online")).toBe(true);
    }
  });

  it("the first join picks the game and becomes host; unknown games are refused", () => {
    const bad = run(newTurnRoom("ABCDE"), { type: "join", playerId: A, name: "Ana", slug: "chess" }, A);
    expect(bad.error).toBeTruthy();
    const s = ready();
    expect(s.slug).toBe("tic-tac-toe");
    expect(turnViewFor(s, A)).toMatchObject({ you: 0, host: 0 });
    expect(turnViewFor(s, B).you).toBe(1);
    expect(s.seats.map((p) => p.color)).toEqual(["player-1", "player-2"]);
  });

  it("a later join can't change the game", () => {
    const s = join(ready(), C, "Cat", "four-in-a-row");
    expect(s.slug).toBe("tic-tac-toe");
  });

  it("extra people watch once the seats are full", () => {
    const s = join(ready(), C, "Cat");
    expect(s.seats).toHaveLength(2);
    expect(turnViewFor(s, C).you).toBeNull();
  });

  it("views never show player ids", () => {
    const json = JSON.stringify(turnViewFor(ready(), A));
    expect(json).not.toContain(A);
    expect(json).not.toContain(B);
  });

  it("only the host starts, and only with enough players", () => {
    let s = join(newTurnRoom("ABCDE"), A, "Ana");
    expect(run(s, { type: "start" }, A).error).toMatch(/at least 2/);
    s = join(s, B, "Ben");
    expect(run(s, { type: "start" }, B).error).toMatch(/host/);
    s = run(s, { type: "start" }, A).state;
    expect(s.phase).toBe("playing");
  });

  it("enforces turns and the engine's rules", () => {
    let s = run(ready(), { type: "start" }, A).state;
    expect(move(s, B, 4).error).toBeTruthy(); // seat 0 moves first
    expect(move(s, A, 9).error).toBeTruthy(); // off the board
    expect(move(s, A, "4").error).toBeTruthy(); // wrong type
    expect(move(s, C, 4).error).toBeTruthy(); // not seated
    s = move(s, A, 4).state;
    expect(s.moves).toBe(1);
    expect(move(s, B, 4).error).toBeTruthy(); // taken
    expect(move(s, A, 0).error).toBeTruthy(); // not Ana's turn
  });

  it("scores a win, then rematch rotates who starts", () => {
    let s = run(ready(), { type: "start" }, A).state;
    for (const [by, m] of [[A, 0], [B, 3], [A, 1], [B, 4], [A, 2]] as const) s = move(s, by, m).state;
    expect(s.phase).toBe("finished");
    expect(s.result).toEqual({ status: "win", winners: ["s0"] });
    expect(s.score.wins).toEqual([1, 0]);
    expect(move(s, B, 5).error).toBeTruthy();
    expect(run(s, { type: "rematch" }, B).error).toMatch(/host/);
    s = run(s, { type: "rematch" }, A).state;
    expect(s.phase).toBe("playing");
    expect(s.round).toBe(1);
    expect(move(s, A, 0).error).toBeTruthy(); // Ben starts round 2
    expect(move(s, B, 0).changed).toBe(true);
  });

  it("counts draws", () => {
    let s = run(ready(), { type: "start" }, A).state;
    // X O X / X O O / O X X
    for (const [by, m] of [[A, 0], [B, 1], [A, 2], [B, 4], [A, 3], [B, 5], [A, 7], [B, 6], [A, 8]] as const) s = move(s, by, m).state;
    expect(s.result).toEqual({ status: "draw" });
    expect(s.score).toEqual({ wins: [0, 0], draws: 1 });
  });

  it("Dots & Boxes seats 3 players and gives an extra turn for a box", () => {
    let s = newTurnRoom("ABCDE");
    s = join(s, A, "Ana", "dots-and-boxes");
    s = join(s, B, "Ben");
    s = join(s, C, "Cat");
    s = run(s, { type: "start" }, A).state;
    expect(s.seats).toHaveLength(3);
    expect((s.game as { rows: number }).rows).toBe(5);
  });

  it("leaving the lobby frees the seat and passes on the host", () => {
    const s = disconnectTurn(ready(), A);
    expect(s.seats.map((p) => p.name)).toEqual(["Ben"]);
    expect(turnViewFor(s, B).host).toBe(0);
  });

  it("leaving mid-game keeps the seat; a reload takes it back", () => {
    let s = run(ready(), { type: "start" }, A).state;
    s = disconnectTurn(s, B);
    expect(s.seats[1].connected).toBe(false);
    expect(run(s, { type: "rematch" }, A).error).toBeTruthy();
    s = join(s, B, "Benjamin");
    expect(s.seats[1]).toMatchObject({ connected: true, name: "Ben" });
  });

  it("the host may end a round only when someone has left; the lobby drops absent players", () => {
    let s = run(ready(), { type: "start" }, A).state;
    expect(run(s, { type: "lobby" }, A).error).toBeTruthy();
    s = disconnectTurn(s, B);
    s = run(s, { type: "lobby" }, A).state;
    expect(s.phase).toBe("lobby");
    expect(s.seats.map((p) => p.name)).toEqual(["Ana"]);
    expect(s.score.wins).toEqual([]);
  });

  it("a host who leaves mid-game hands over to a connected player", () => {
    let s = run(ready(), { type: "start" }, A).state;
    s = disconnectTurn(s, A);
    expect(turnViewFor(s, B).host).toBe(1);
  });

  it("Sea Battle: both place at once, and nobody sees the other's fleet", () => {
    let s = run(ready("sea-battle"), { type: "start" }, A).state;
    const fleet = (seed: number) => {
      let x = seed;
      return randomFleet(() => ((x = (x * 9301 + 49297) % 233280) / 233280));
    };
    s = move(s, B, { type: "place", ships: fleet(7) }).state; // Ben first, though Ana starts
    s = move(s, A, { type: "place", ships: fleet(3) }).state;
    const game = s.game as SeaBattleState;
    expect(game.phase).toBe("battle");
    const anaView = turnViewFor(s, A).game as SeaBattleState;
    const benView = turnViewFor(s, B).game as SeaBattleState;
    expect(anaView.fleets[0]).toHaveLength(5);
    expect(anaView.fleets[1]).toEqual([]);
    expect(benView.fleets[0]).toEqual([]);
    expect((turnViewFor(s, C).game as SeaBattleState).fleets).toEqual([[], []]);
    expect(move(s, B, { type: "fire", cell: 0 }).error).toBeTruthy(); // Ana fires first
    expect(move(s, A, { type: "fire", cell: 0 }).changed).toBe(true);
  });

  it("parses client messages defensively", () => {
    expect(parseTurnAction(null)).toBeNull();
    expect(parseTurnAction({ type: "nope" })).toBeNull();
    expect(parseTurnAction({ type: "join", playerId: 5, name: "x" })).toBeNull();
    expect(parseTurnAction({ type: "move" })).toBeNull();
    expect(parseTurnAction({ type: "move", move: "x".repeat(1200) })).toBeNull();
    expect(parseTurnAction({ type: "move", move: 3 })).toEqual({ type: "move", move: 3 });
    expect(parseTurnAction({ type: "start", extra: 1 })).toEqual({ type: "start" });
  });

  it("never mutates the old state", () => {
    const s = run(ready(), { type: "start" }, A).state;
    const before = JSON.stringify(s);
    move(s, A, 4);
    disconnectTurn(s, B);
    expect(JSON.stringify(s)).toBe(before);
  });

  it("lets only the host pick the way to play, in the lobby, and passes it to the game", () => {
    const s = ready("carrom");
    expect(turnViewFor(s, A).variant).toBe("board");
    expect(run(s, { type: "variant", variant: "points" }, B).error).toBeTruthy();
    expect(run(s, { type: "variant", variant: "nope" }, A).error).toBeTruthy();
    expect(run(ready(), { type: "variant", variant: "points" }, A).error).toBeTruthy();
    const picked = run(s, { type: "variant", variant: "points" }, A).state;
    expect(turnViewFor(picked, B).variant).toBe("points");
    const on = run(picked, { type: "start" }, A).state;
    expect((on.game as { variant: string }).variant).toBe("points");
    expect(run(on, { type: "variant", variant: "board" }, A).error).toBeTruthy();
    expect(parseTurnAction({ type: "variant", variant: 5 })).toBeNull();
  });

  it("won't start carrom with three players", () => {
    const three = join(ready("carrom"), C, "Cat");
    expect(run(three, { type: "start" }, A).error).toMatch(/2 or 4/);
    const four = join(three, "player-dev", "Dev");
    expect(run(four, { type: "start" }, A).state.phase).toBe("playing");
  });
});
