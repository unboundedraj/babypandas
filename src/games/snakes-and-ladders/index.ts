import type { GameDefinition } from "../types";
import { HOP_MS, SLIDE_MS, SnlBoard } from "./board";
import { snlBot, snlEngine, type SnlMove, type SnlState } from "./engine";
import { meta } from "./meta";
import { SnakesAndLaddersThumbnail } from "./thumbnail";

export const snakesAndLadders: GameDefinition<SnlState, SnlMove> = {
  meta,
  rules: [
    "Everyone starts off the board. Take turns rolling the die and moving that many squares.",
    "Land at the foot of a ladder to climb it. Land on a snake's head and slide down to its tail.",
    "Roll a 6 and you roll again (up to three times in a row).",
    "Land exactly on 100 to win. If the roll would take you past it, you stay where you are.",
  ],
  engine: snlEngine,
  Board: SnlBoard,
  bot: snlBot,
  Thumbnail: SnakesAndLaddersThumbnail,
  settle: (state) => (state.last ? { key: state.moves, ms: (state.last.landed - state.last.from) * HOP_MS + (state.last.via ? SLIDE_MS : 0) + 260 } : null),
  settleText: "Moving…",
  seatDetail: (state, seat) => (state.at[seat] ? `On ${state.at[seat]}` : "At the start"),
  turnNote: (state, players) => {
    const last = state.last;
    if (!last) return `${players[state.turn]?.name ?? ""} rolls first.`;
    const by = players[last.by]?.name ?? "";
    const again = last.again ? " Roll again." : "";
    if (last.over) return `${by} rolled ${last.die}: too far, so they stay on ${last.from}.${again}`;
    if (last.via === "ladder") return `${by} rolled ${last.die} and climbed a ladder from ${last.landed} to ${last.to}.${again}`;
    if (last.via === "snake") return `${by} rolled ${last.die} and slid down a snake from ${last.landed} to ${last.to}.${again}`;
    return `${by} rolled ${last.die} and moved to ${last.to}.${again}`;
  },
};
