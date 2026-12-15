import { describe, expect, it } from "vitest";
import {
  applyCharadesAction,
  charadesViewFor,
  chooserFor,
  disconnectCharades,
  isCorrectGuess,
  newCharadesRoom,
  normalizeTitle,
  parseCharadesAction,
  type CharadesAction,
  type CharadesRoomState,
} from "./room";

let clock = 1_000_000;
let seed = 1;
function act(s: CharadesRoomState, by: string, a: CharadesAction) {
  return applyCharadesAction(s, a, by, (clock += 1000), seed++);
}
function run(s: CharadesRoomState, by: string, a: CharadesAction) {
  const r = act(s, by, a);
  if (r.error) throw new Error(`${by} ${a.type}: ${r.error}`);
  return r.state;
}
const keyOf = (s: CharadesRoomState, id: string) => s.players.find((p) => p.id === id)!.key;

/** Host "ana-00000" plus three others; Blue = ana, ben; Pink = cat, dev. */
function lobby() {
  let s = newCharadesRoom("ABCDE", 7);
  for (const [id, name] of [
    ["ana-00000", "Ana"],
    ["ben-00000", "Ben"],
    ["cat-00000", "Cat"],
    ["dev-00000", "Dev"],
  ]) s = run(s, id, { type: "join", playerId: id, name });
  s = run(s, "ana-00000", { type: "team", team: 0 });
  s = run(s, "ben-00000", { type: "team", team: 0 });
  s = run(s, "cat-00000", { type: "team", team: 1 });
  s = run(s, "dev-00000", { type: "team", team: 1 });
  return s;
}

/** Started; Ben acts for Blue, Cat picks the custom film "Lagaan" for Pink. */
function acting(film = "Lagaan") {
  let s = run(lobby(), "ana-00000", { type: "start" });
  s = run(s, "ben-00000", { type: "act" });
  s = run(s, "cat-00000", { type: "film", custom: film });
  s = run(s, "ben-00000", { type: "begin" });
  return s;
}

describe("guess matching", () => {
  it("ignores capitals, punctuation, accents and small words", () => {
    expect(normalizeTitle("The Lord of the Rings: The Return of the King")).toBe("lord of rings return of king");
    expect(isCorrectGuess("lagaan", "Lagaan")).toBe(true);
    expect(isCorrectGuess("is it lagaan?", "Lagaan")).toBe(true);
    expect(isCorrectGuess("kabhi khushi kabhie gham", "Kabhi Khushi Kabhie Gham...")).toBe(true);
    expect(isCorrectGuess("fast and furious", "Fast & Furious")).toBe(true);
    expect(isCorrectGuess("Amelie", "Amélie")).toBe(true);
    expect(isCorrectGuess("lagan", "Lagaan")).toBe(false);
  });
  it("short titles must match exactly", () => {
    expect(isCorrectGuess("her", "Her")).toBe(true);
    expect(isCorrectGuess("look at her hair", "Her")).toBe(false);
    expect(isCorrectGuess("up", "Up")).toBe(true);
  });
});

describe("charades room", () => {
  it("first join hosts; players pick teams", () => {
    const s = lobby();
    expect(s.hostId).toBe("ana-00000");
    expect(s.players.map((p) => p.team)).toEqual([0, 0, 1, 1]);
    const v = charadesViewFor(s, "cat-00000", clock);
    expect(JSON.stringify(v)).not.toContain("ana-00000");
    expect(v.you).toMatchObject({ name: "Cat", team: 1, host: false });
  });

  it("only the host renames teams and changes settings", () => {
    let s = lobby();
    expect(act(s, "ben-00000", { type: "teams", names: ["X", "Y"] }).error).toBeTruthy();
    s = run(s, "ana-00000", { type: "teams", names: ["Lions", "", "Owls"] });
    expect(s.teams).toEqual(["Lions", "Pink Team", "Owls"]);
    s = run(s, "ana-00000", { type: "teams", names: ["Lions"] });
    expect(s.teams).toHaveLength(2);
    s = run(s, "ana-00000", { type: "settings", settings: { turnSeconds: 60, rounds: 2 } });
    expect(s.settings).toMatchObject({ turnSeconds: 60, rounds: 2 });
  });

  it("needs two players on every team to start", () => {
    let s = lobby();
    s = run(s, "ana-00000", { type: "assign", key: keyOf(s, "dev-00000"), team: null });
    expect(act(s, "ana-00000", { type: "start" }).error).toMatch(/Pink Team needs/);
    s = run(s, "ana-00000", { type: "assign", key: keyOf(s, "dev-00000"), team: 1 });
    expect(run(s, "ana-00000", { type: "start" }).phase).toBe("choosing");
  });

  it("the acting team sends an actor and the rival team picks the film", () => {
    let s = run(lobby(), "ana-00000", { type: "start" });
    expect(s.turn).toMatchObject({ team: 0, chooser: 1 });
    expect(act(s, "cat-00000", { type: "act" }).error).toBeTruthy();
    s = run(s, "ben-00000", { type: "act" });
    expect(act(s, "ana-00000", { type: "act" }).error).toMatch(/already acting/);
    expect(act(s, "ana-00000", { type: "film", custom: "Sholay" }).error).toMatch(/rival team/);
    expect(act(s, "ben-00000", { type: "begin" }).error).toMatch(/pick a film/);
    // Suggestions go only to the rival team.
    expect(charadesViewFor(s, "cat-00000", clock).turn!.suggestions).toHaveLength(3);
    expect(charadesViewFor(s, "ana-00000", clock).turn!.suggestions).toHaveLength(0);
    s = run(s, "dev-00000", { type: "film", suggestion: 1 });
    expect(s.turn!.film).toEqual(s.turn!.suggestions[1]);
    s = run(s, "ben-00000", { type: "begin" });
    expect(s.phase).toBe("acting");
    expect(s.turn!.endsAt! - s.turn!.startedAt!).toBe(90_000);
  });

  it("hides the film from the guessing team, but not from the actor or rivals", () => {
    const s = acting();
    expect(charadesViewFor(s, "ana-00000", clock).turn!.film).toBeNull();
    expect(charadesViewFor(s, "ana-00000", clock).turn!.filmReady).toBe(true);
    expect(charadesViewFor(s, "ben-00000", clock).turn!.film!.title).toBe("Lagaan");
    expect(charadesViewFor(s, "dev-00000", clock).turn!.film!.title).toBe("Lagaan");
    expect(JSON.stringify(charadesViewFor(s, "ana-00000", clock))).not.toContain("Lagaan");
  });

  it("a correct guess in the chat scores for the acting team", () => {
    let s = acting();
    s = run(s, "ana-00000", { type: "chat", text: "Sholay?" });
    expect(s.phase).toBe("acting");
    s = run(s, "ana-00000", { type: "chat", text: "is it LAGAAN!" });
    expect(s.phase).toBe("result");
    expect(s.scores).toEqual([1, 0]);
    expect(s.turn).toMatchObject({ outcome: "guessed", guessedBy: keyOf(s, "ana-00000") });
    expect(s.chat.at(-1)!.text).toMatch(/Ana got it: Lagaan/);
  });

  it("rivals' guesses never score, and their messages are hidden from the acting team", () => {
    let s = acting();
    s = run(s, "cat-00000", { type: "chat", text: "Lagaan lol" });
    expect(s.phase).toBe("acting");
    expect(charadesViewFor(s, "ana-00000", clock).chat.some((m) => m.text.includes("lol"))).toBe(false);
    expect(charadesViewFor(s, "dev-00000", clock).chat.some((m) => m.text.includes("lol"))).toBe(true);
  });

  it("the actor can't type, but can confirm a near miss", () => {
    let s = acting();
    expect(act(s, "ben-00000", { type: "chat", text: "Lagaan" }).error).toMatch(/Actors can't type/);
    s = run(s, "ana-00000", { type: "chat", text: "lagan" });
    const id = s.chat.at(-1)!.id;
    expect(act(s, "ana-00000", { type: "confirm", message: id }).changed).toBe(false);
    s = run(s, "ben-00000", { type: "confirm", message: id });
    expect(s.scores).toEqual([1, 0]);
  });

  it("time up only counts once the clock has run out", () => {
    let s = acting();
    expect(act(s, "cat-00000", { type: "timeUp" }).changed).toBe(false);
    clock += 100_000;
    s = run(s, "cat-00000", { type: "timeUp" });
    expect(s.turn!.outcome).toBe("timeup");
    expect(s.scores).toEqual([0, 0]);
    expect(act(s, "ana-00000", { type: "chat", text: "Lagaan" }).state.scores).toEqual([0, 0]);
  });

  it("turns alternate, rounds count up, and the game ends after the set rounds", () => {
    let s = run(lobby(), "ana-00000", { type: "settings", settings: { rounds: 2 } });
    s = run(s, "ana-00000", { type: "start" });
    const order: string[] = [];
    const actorOf = (team: number) => (team === 0 ? "ben-00000" : "dev-00000");
    const pickerOf = (team: number) => (team === 0 ? "ana-00000" : "cat-00000");
    while (s.phase !== "over") {
      const t = s.turn!.team;
      order.push(`${s.round}:${t}`);
      s = run(s, actorOf(t), { type: "act" });
      s = run(s, pickerOf(s.turn!.chooser), { type: "film", suggestion: 0 });
      s = run(s, actorOf(t), { type: "begin" });
      s = run(s, actorOf(t), { type: "giveUp" });
      s = run(s, "cat-00000", { type: "next" });
    }
    expect(order).toEqual(["1:0", "1:1", "2:0", "2:1"]);
    expect(s.chat.at(-1)!.text).toBe("It's a draw.");
    s = run(s, "ana-00000", { type: "rematch" });
    expect(s.turn!.team).toBe(1);
  });

  it("with three teams, the team that just acted picks the next film", () => {
    expect([0, 1, 2].map((t) => chooserFor(t, 3))).toEqual([2, 0, 1]);
    expect([0, 1].map((t) => chooserFor(t, 2))).toEqual([1, 0]);
  });

  it("the actor reports the camera; nobody else can", () => {
    let s = acting();
    expect(s.turn!.camera).toBe(false);
    expect(act(s, "ana-00000", { type: "camera", on: true }).changed).toBe(false);
    s = run(s, "ben-00000", { type: "camera", on: true });
    expect(charadesViewFor(s, "cat-00000", clock).turn!.camera).toBe(true);
  });

  it("an actor who leaves sends the turn back to choosing", () => {
    let s = acting();
    s = disconnectCharades(s, "ben-00000", clock);
    expect(s.phase).toBe("choosing");
    expect(s.turn!.actor).toBeNull();
    expect(s.players.find((p) => p.id === "ben-00000")!.connected).toBe(false);
    s = run(s, "ben-00000", { type: "join", playerId: "ben-00000", name: "Ben" });
    expect(s.players.filter((p) => p.name === "Ben")).toHaveLength(1);
  });

  it("lobby leavers are removed and the host moves on", () => {
    const s = disconnectCharades(lobby(), "ana-00000", clock);
    expect(s.players).toHaveLength(3);
    expect(s.hostId).toBe("ben-00000");
  });

  it("late joiners without a team see neither the film nor hidden chat", () => {
    let s = acting();
    s = run(s, "cat-00000", { type: "chat", text: "secret" });
    s = run(s, "eve-00000", { type: "join", playerId: "eve-00000", name: "Eve" });
    const v = charadesViewFor(s, "eve-00000", clock);
    expect(v.turn!.film).toBeNull();
    expect(v.chat.some((m) => m.text === "secret")).toBe(false);
    s = run(s, "eve-00000", { type: "team", team: 1 });
    expect(act(s, "eve-00000", { type: "team", team: 0 }).error).toMatch(/Teams are set/);
  });

  it("parses actions and rejects junk", () => {
    expect(parseCharadesAction({ type: "chat", text: "hi" })).toEqual({ type: "chat", text: "hi" });
    expect(parseCharadesAction({ type: "film", suggestion: 2 })).toEqual({ type: "film", suggestion: 2 });
    expect(parseCharadesAction({ type: "settings", settings: { turnSeconds: 7, rounds: 3, origins: ["x"] } })).toEqual({ type: "settings", settings: { rounds: 3 } });
    expect(parseCharadesAction({ type: "signal", to: "pabc", data: { sdp: "x".repeat(20_000) } })).toBeNull();
    expect(parseCharadesAction({ type: "join", playerId: "short", name: "A" })).toBeNull();
    expect(parseCharadesAction({ type: "nope" })).toBeNull();
    expect(parseCharadesAction("chat")).toBeNull();
  });

  it("never changes the old state", () => {
    const s = acting();
    const before = JSON.stringify(s);
    act(s, "ana-00000", { type: "chat", text: "Lagaan" });
    disconnectCharades(s, "ben-00000", clock);
    expect(JSON.stringify(s)).toBe(before);
  });
});
