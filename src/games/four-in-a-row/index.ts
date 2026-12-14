import type { GameDefinition } from "../types";
import { FourInARowBoard } from "./board";
import { fourInARowBot } from "./bot";
import { fourInARowEngine, type FourInARowMove, type FourInARowState } from "./engine";
import { meta } from "./meta";
import { FourInARowThumbnail } from "./thumbnail";

export const fourInARow: GameDefinition<FourInARowState, FourInARowMove> = {
  meta,
  rules: [
    "Players take turns dropping a disc into one of the seven columns.",
    "The disc falls to the lowest free space in that column.",
    "Line up four of your discs across, down or diagonally to win.",
    "If the board fills up with no line of four, the game is a draw.",
    "In a rematch, the other player goes first.",
  ],
  engine: fourInARowEngine,
  Board: FourInARowBoard,
  bot: (state, me, level) => fourInARowBot(state, me, level),
  Thumbnail: FourInARowThumbnail,
};
