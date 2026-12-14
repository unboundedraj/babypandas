import type { GameDefinition } from "../types";
import { SeaBattleBoard } from "./board";
import { seaBattleBot } from "./bot";
import { cellName, seaBattleEngine, shipsLeft, type SeaBattleMove, type SeaBattleState } from "./engine";
import { meta } from "./meta";
import { SeaBattleThumbnail } from "./thumbnail";

export const seaBattle: GameDefinition<SeaBattleState, SeaBattleMove> = {
  meta,
  rules: [
    "Each player hides a fleet of five ships on a 10×10 grid (columns A–J, rows 1–10): Carrier (5 squares), Battleship (4), Cruiser (3), Submarine (3) and Destroyer (2).",
    "Ships go across or down and can't overlap. Your rival never sees where they are.",
    "Take turns firing at a square on your rival's grid. It's a hit if part of a ship is there, otherwise a miss.",
    "When every square of a ship has been hit, that ship sinks and its owner says which one.",
    "Sink all five of your rival's ships to win.",
    "On one device, pass it over between turns: each player's board stays covered until they tap to see it.",
  ],
  engine: seaBattleEngine,
  Board: SeaBattleBoard,
  bot: (state, me, level) => seaBattleBot(state, me, level),
  Thumbnail: SeaBattleThumbnail,
  seatDetail: (state, seat) => (state.phase === "placing" ? (state.fleets[seat] ? "Fleet ready" : "Placing ships") : `${shipsLeft(state, seat as 0 | 1)} ${shipsLeft(state, seat as 0 | 1) === 1 ? "ship" : "ships"} left`),
  turnNote: (state, players) => {
    if (state.phase === "placing") return "Hide your five ships, then tap Ready.";
    const shot = state.lastShot;
    if (!shot) return null;
    const by = players[shot.by]?.name ?? "";
    const rival = players[1 - shot.by]?.name ?? "";
    if (shot.sank) return `${by} fired at ${cellName(shot.cell)} and sank ${rival}'s ${shot.sank}`;
    return `${by} fired at ${cellName(shot.cell)}: ${shot.mark === "hit" ? "hit" : "miss"}`;
  },
};
