import type { GameDefinition } from "../types";
import { CheckersBoard } from "./board";
import { checkersBot } from "./bot";
import {
  checkersEngine,
  countPieces,
  mustCapture,
  type CheckersMove,
  type CheckersState,
} from "./engine";
import { meta } from "./meta";
import { CheckersThumbnail } from "./thumbnail";

export const checkers: GameDefinition<CheckersState, CheckersMove> = {
  meta,
  rules: [
    "Each player starts with 12 pieces on the dark squares. Pieces move one square diagonally forward.",
    "Jump over a rival piece to an empty square behind it to capture it. If you can capture, you must, and you keep jumping while you can.",
    "A piece that reaches the far side is crowned a king and can move and jump backward too.",
    "You win when your rival has no pieces left or can't move. 40 moves each with no capture and only kings moving is a draw.",
    "Tap a piece to see where it can go, then tap a spot. In a rematch, the other player starts.",
  ],
  engine: checkersEngine,
  Board: CheckersBoard,
  bot: (state, me, level) => checkersBot(state, me, level),
  seatDetail: (state, seat) => {
    const { pieces, kings } = countPieces(state, seat as 0 | 1);
    return `${pieces} ${pieces === 1 ? "piece" : "pieces"}${kings ? ` · ${kings} ${kings === 1 ? "king" : "kings"}` : ""}`;
  },
  turnNote: (state, players) => {
    if (checkersEngine.getResult(state).status !== "playing") return null;
    const name = (seat: number) =>
      players.find((p) => p.id === state.players[seat])?.name ?? "Player";
    const last = state.last;
    const parts: string[] = [];
    if (last?.captured.length)
      parts.push(
        `${name(last.by)} took ${last.captured.length === 1 ? "a piece" : `${last.captured.length} pieces`}`,
      );
    if (last?.crowned) parts.push(`${name(last.by)} crowned a king`);
    if (mustCapture(state)) parts.push(`${name(state.turn)} must capture`);
    return parts.length ? parts.join(" · ") : null;
  },
  Thumbnail: CheckersThumbnail,
};
