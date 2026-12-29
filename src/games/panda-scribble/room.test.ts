import { describe, expect, it } from "vitest";
import { CHOOSE_MS, REVEAL_MS, applyScribbleAction, disconnectScribble, hintFor, isClose, isCorrect, newScribbleRoom, parseScribbleAction, pointsFor, scribbleViewFor, type ScribbleAction, type ScribbleState } from "./room";
import { WORDS, wordChoices } from "./words";

const A = "player-aaaa-1111";
const B = "player-bbbb-2222";
const C = "player-cccc-3333";
const clock = 1_000_000;
const act = (s: ScribbleState, a: ScribbleAction, by: string, now = clock) => applyScribbleAction(s, a, by, now, 42);
function started(rounds: 3 | 5 | 8 = 3) {
  let s = newScribbleRoom("ABCDE", 1);
  s = act(s, { type: "join", playerId: A, name: "Ana" }, A).state;
  s = act(s, { type: "join", playerId: B, name: "Ben" }, B).state;
  s = act(s, { type: "settings", settings: { rounds, seconds: 60 } }, A).state;
  return act(s, { type: "start" }, A).state;
}

describe("Panda Scribble words", () => {
  it("has hundreds of words in three levels and offers three different ones", () => {
    expect(WORDS.easy.length + WORDS.medium.length + WORDS.hard.length).toBeGreaterThan(450);
    let x = 0.1;
    const r = () => (x = (x * 9301 + 0.49297) % 1);
    const c = wordChoices("mixed", r);
    expect(new Set(c).size).toBe(3);
    expect(WORDS.easy).toContain(c[0]);
    expect(WORDS.hard).toContain(c[2]);
  });
});

describe("Panda Scribble guessing", () => {
  it("accepts the word ignoring case, spaces, punctuation and a plural", () => {
    expect(isCorrect("Ice Cream!", "ice cream")).toBe(true);
    expect(isCorrect("icecream", "ice cream")).toBe(true);
    expect(isCorrect("apples", "apple")).toBe(true);
    expect(isCorrect("apple pie", "apple")).toBe(false);
    expect(isClose("giraf", "giraffe")).toBe(false);
    expect(isClose("girafe", "giraffe")).toBe(true);
    expect(isClose("cat", "car")).toBe(false);
  });

  it("scores more for a faster guess, and the drawer gets a share", () => {
    const [fast, d] = pointsFor(55_000, 60_000);
    const [slow] = pointsFor(5_000, 60_000);
    expect(fast).toBeGreaterThan(slow);
    expect(d).toBeLessThan(fast);
    expect(pointsFor(0, 60_000)[0]).toBe(50);
  });

  it("shows more letters of the word as time runs down", () => {
    expect(hintFor("giraffe", 0.1, 3)).toBe("_______");
    expect(hintFor("giraffe", 0.6, 3).replace(/_/g, "")).toHaveLength(1);
    expect(hintFor("giraffe", 0.9, 3).replace(/_/g, "")).toHaveLength(2);
    expect(hintFor("ice cream", 0.9, 3)[3]).toBe(" ");
    expect(hintFor("cat", 0.9, 3)).toBe("___");
  });
});

describe("Panda Scribble rooms", () => {
  it("seats two players; a third watches; only the host starts, with two", () => {
    let s = newScribbleRoom("ABCDE", 1);
    s = act(s, { type: "join", playerId: A, name: "Ana" }, A).state;
    expect(act(s, { type: "start" }, A).error).toBeTruthy();
    s = act(s, { type: "join", playerId: B, name: "Ben" }, B).state;
    expect(act(s, { type: "join", playerId: C, name: "Cy" }, C).state.seats).toHaveLength(2);
    expect(act(s, { type: "start" }, B).error).toBeTruthy();
    s = act(s, { type: "start" }, A).state;
    expect(s.phase).toBe("choosing");
    expect(s.drawer).toBe("p0");
  });

  it("gives the choices and the word to the drawer only", () => {
    let s = started();
    expect(scribbleViewFor(s, A, clock).choices).toHaveLength(3);
    expect(scribbleViewFor(s, B, clock).choices).toHaveLength(0);
    expect(act(s, { type: "choose", index: 1 }, B).error).toBeTruthy();
    const word = s.choices[1];
    s = act(s, { type: "choose", index: 1 }, A).state;
    expect(s.phase).toBe("drawing");
    expect(scribbleViewFor(s, A, clock).word).toBe(word);
    const guesser = scribbleViewFor(s, B, clock);
    expect(guesser.word).toBeNull();
    expect(guesser.hint).toHaveLength(word.length);
    expect(JSON.stringify(scribbleViewFor(s, C, clock))).not.toContain(`"${word}"`);
    expect(JSON.stringify(guesser)).not.toContain(`"${word}"`);
  });

  it("lets only the drawer draw, with undo and clear", () => {
    let s = act(started(), { type: "choose", index: 0 }, A).state;
    s = act(s, { type: "ink", stroke: { c: 1, s: 2, p: [10, 10, 20, 20] } }, A).state;
    s = act(s, { type: "inkMore", p: [30, 30] }, A).state;
    expect(s.strokes).toEqual([{ c: 1, s: 2, p: [10, 10, 20, 20, 30, 30] }]);
    expect(act(s, { type: "ink", stroke: { c: 0, s: 0, p: [1, 1] } }, B).changed).toBe(false);
    s = act(s, { type: "ink", stroke: { c: 0, s: 0, p: [1, 1] } }, A).state;
    s = act(s, { type: "undo" }, A).state;
    expect(s.strokes).toHaveLength(1);
    s = act(s, { type: "clear" }, A).state;
    expect(s.strokes).toHaveLength(0);
  });

  it("a right guess scores both and reveals; wrong ones go in the chat; close ones get a private nudge", () => {
    let s = act(started(), { type: "choose", index: 0 }, A, clock).state;
    const word = s.word!;
    s = act(s, { type: "guess", text: "definitely not it" }, B, clock + 1000).state;
    expect(s.chat.some((m) => m.text === "definitely not it")).toBe(true);
    const near = word.length >= 4 ? word.slice(0, -1) + (word.endsWith("z") ? "y" : "z") : null;
    if (near && !near.includes(" ")) {
      s = act(s, { type: "guess", text: near }, B, clock + 2000).state;
      expect(scribbleViewFor(s, B, clock).chat.some((m) => m.kind === "close")).toBe(true);
      expect(scribbleViewFor(s, A, clock).chat.some((m) => m.kind === "close")).toBe(false);
    }
    expect(act(s, { type: "guess", text: word }, A, clock + 2500).error).toBeTruthy();
    s = act(s, { type: "guess", text: word.toUpperCase() }, B, clock + 3000).state;
    expect(s.phase).toBe("reveal");
    expect(s.scores.p1).toBeGreaterThan(s.scores.p0);
    expect(s.scores.p0).toBeGreaterThan(0);
    expect(scribbleViewFor(s, B, clock).word).toBe(word);
  });

  it("times out turns, waits for the reveal, swaps the drawer and ends after every round", () => {
    let s = started(3);
    expect(act(s, { type: "timeup" }, B, clock + 1000).changed).toBe(false);
    s = act(s, { type: "timeup" }, B, clock + CHOOSE_MS).state;
    expect(s.phase).toBe("drawing");
    let t = clock + CHOOSE_MS;
    for (let turn = 0; turn < 6; turn++) {
      if (s.phase === "choosing") s = act(s, { type: "choose", index: 2 }, s.drawer === "p0" ? A : B, t).state;
      expect(s.phase).toBe("drawing");
      t += 61_000;
      s = act(s, { type: "timeup" }, A, t).state;
      expect(s.phase).toBe("reveal");
      expect(act(s, { type: "next" }, A, t + 1000).changed).toBe(false);
      t += REVEAL_MS;
      const before = s.drawer;
      s = act(s, { type: "next" }, B, t).state;
      if (turn < 5) expect(s.drawer).not.toBe(before);
    }
    expect(s.phase).toBe("over");
    s = act(s, { type: "again" }, A, t).state;
    expect(s.phase).toBe("choosing");
    expect(s.drawer).toBe("p1");
    expect(s.scores).toEqual({ p0: 0, p1: 0 });
  });

  it("keeps a seat for a player who drops mid-game and moves the host", () => {
    let s = started();
    s = disconnectScribble(s, A);
    expect(s.seats.find((x) => x.key === "p0")?.connected).toBe(false);
    expect(s.hostId).toBe(B);
    s = act(s, { type: "join", playerId: A, name: "Ana" }, A).state;
    expect(s.seats.find((x) => x.key === "p0")?.connected).toBe(true);
  });

  it("parses only well-formed actions", () => {
    expect(parseScribbleAction({ type: "ink", stroke: { c: 1, s: 1, p: [1, 2] } })).toBeTruthy();
    expect(parseScribbleAction({ type: "ink", stroke: { c: 99, s: 1, p: [1, 2] } })).toBeNull();
    expect(parseScribbleAction({ type: "ink", stroke: { c: 1, s: 1, p: [1, 2, 3] } })).toBeNull();
    expect(parseScribbleAction({ type: "ink", stroke: { c: 1, s: 1, p: [1, 2000] } })).toBeNull();
    expect(parseScribbleAction({ type: "settings", settings: { rounds: 4 } })).toBeNull();
    expect(parseScribbleAction({ type: "guess", text: "  " })).toBeNull();
    expect(parseScribbleAction({ type: "choose", index: 5 })).toBeNull();
    expect(parseScribbleAction({ type: "nope" })).toBeNull();
  });
});
