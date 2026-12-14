import type { GameDefinition } from "../types";
import { TicTacToeBoard } from "./board";
import { ticTacToeBot } from "./bot";
import { markOf, ticTacToeEngine, type TicTacToeMove, type TicTacToeState } from "./engine";
import { meta } from "./meta";
import { TicTacToeThumbnail } from "./thumbnail";

export const ticTacToe: GameDefinition<TicTacToeState, TicTacToeMove> = {
  meta,
  rules: [
    "Players take turns placing their mark, X or O, in an empty square.",
    "X always goes first. In a rematch, the other player starts.",
    "Get three of your marks in a row (across, down or diagonally) to win.",
    "If all nine squares fill up with no row of three, the game is a draw.",
  ],
  engine: ticTacToeEngine,
  Board: TicTacToeBoard,
  bot: (state, me, level) => ticTacToeBot(state, me, level),
  seatLabel: (state, seat) => markOf(state, seat === 1 ? 1 : 0),
  Thumbnail: TicTacToeThumbnail,
};
