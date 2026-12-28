import type { GameDefinition } from "../types";
import { MemoryBoard } from "./board";
import { memoryBot } from "./bot";
import { memoryEngine, type MemoryMove, type MemoryState } from "./engine";
import { meta } from "./meta";
import { MemoryMatchThumbnail } from "./thumbnail";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const memoryMatch: GameDefinition<MemoryState, MemoryMove> = {
  meta,
  rules: [
    "All the cards start face down. On your turn, turn over two of them.",
    "If they match, the pair is yours and you go again. If they don't, look closely: they turn back over and the next player goes.",
    "When every pair has been found, the player with the most pairs wins. Leaders share the win.",
    "On your own, try to clear the table in as few turns as you can.",
  ],
  engine: memoryEngine,
  Board: MemoryBoard,
  bot: memoryBot,
  Thumbnail: MemoryMatchThumbnail,
  // Two different cards stay up for a moment before they turn back.
  settle: (state) => (state.revealed ? { key: state.revealed.key, ms: 1150 } : null),
  settleText: "Have a good look…",
  seatDetail: (state, seat) =>
    state.players.length === 1
      ? `${plural(state.pairs[seat], "pair")} · ${plural(state.turns[seat], "turn")}`
      : plural(state.pairs[seat], "pair"),
  turnNote: (state, players) => {
    if (state.lastPair) return `${players[state.turn]?.name ?? ""} found a pair and goes again.`;
    if (state.flipped.length === 1) return "One more card to turn over.";
    return null;
  },
};
