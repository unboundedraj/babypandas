import type { GameDefinition } from "../types";
import { DotsAndBoxesBoard } from "./board";
import { dotsAndBoxesBot } from "./bot";
import { dotsAndBoxesEngine, scores, type DotsAndBoxesMove, type DotsAndBoxesState } from "./engine";
import { meta } from "./meta";
import { DotsAndBoxesThumbnail } from "./thumbnail";

export const dotsAndBoxes: GameDefinition<DotsAndBoxesState, DotsAndBoxesMove> = {
  meta,
  rules: [
    "Players take turns drawing one line between two neighbouring dots.",
    "Draw the fourth side of a box to claim it, then take another turn.",
    "Try not to draw a box's third side: the next player can close it.",
    "When every line is drawn, the player with the most boxes wins.",
    "Two players use a 4 × 4 grid; three or four players use 5 × 5.",
  ],
  engine: dotsAndBoxesEngine,
  Board: DotsAndBoxesBoard,
  bot: (state, me, level) => dotsAndBoxesBot(state, me, level),
  // Each player's boxes in the current game, under their name on the scoreboard.
  seatDetail: (state, seat) => {
    const n = scores(state)[seat] ?? 0;
    return n === 1 ? "1 box" : `${n} boxes`;
  },
  turnNote: (state, players) => {
    if (state.lastClosed === 0 || state.lastLine === null) return null;
    const name = players[state.turn]?.name ?? "";
    return `${name} closed ${state.lastClosed === 2 ? "two boxes" : "a box"} and goes again`;
  },
  Thumbnail: DotsAndBoxesThumbnail,
};
