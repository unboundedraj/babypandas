import type { GameDefinition } from "../types";
import { whoBot } from "./bot";
import { WhoBoard } from "./board";
import { standing, whoEngine, type Seat, type WhoMove, type WhoState } from "./engine";
import { meta } from "./meta";
import { WhosThatPandaThumbnail } from "./thumbnail";

export const whosThatPanda: GameDefinition<WhoState, WhoMove> = {
  meta,
  rules: [
    "Each player secretly picks one of the 24 pandas. Your rival never sees which.",
    "Take turns. On your turn ask one yes or no question about your rival's panda, or name it.",
    "Question List: pick a question and the game answers truthfully, flipping down the pandas it rules out.",
    "Ask Anything: type your own question and your rival taps Yes or No. Flip pandas down yourself by tapping them.",
    "Name the right panda to win. Name the wrong one and you lose, so be sure.",
    "On one device, pass it over between turns: each player's board stays covered until they tap to see it.",
  ],
  engine: whoEngine,
  Board: WhoBoard,
  bot: whoBot,
  Thumbnail: WhosThatPandaThumbnail,
  seatDetail: (state, seat) => {
    if (state.phase === "pick") return state.secret[seat] !== null ? "Picked" : "Picking";
    const n = standing(state, seat as Seat).length;
    return `${n} ${n === 1 ? "panda" : "pandas"} left`;
  },
  turnNote: (state, players) => {
    if (state.phase === "pick") return "Both players pick a secret panda.";
    if (state.pending) return `${players[1 - state.pending.by]?.name ?? ""} must answer: “${state.pending.text}”`;
    const last = state.log.at(-1);
    if (!last) return null;
    return `${players[last.by]?.name ?? ""} asked: “${last.text}” ${last.yes ? "Yes" : "No"}.`;
  },
};
