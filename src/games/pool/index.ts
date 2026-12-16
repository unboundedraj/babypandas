import type { GameDefinition } from "../types";
import { PoolBoard } from "./board";
import { poolBot } from "./bot";
import { ballsLeft, lastShotMs, onEight, poolEngine, type PoolMove, type PoolState } from "./engine";
import { meta } from "./meta";

import { PoolThumbnail } from "./thumbnail";

const FOULS = {
  scratch: "potted the white ball",
  "no-hit": "missed every ball",
  "wrong-first": "hit the wrong ball first",
  "no-rail": "sent no ball to a cushion",
} as const;

export const pool: GameDefinition<PoolState, PoolMove> = {
  meta,
  rules: [
    "Break from behind the line. The table stays open until someone pots a ball after the break: that sets who has solids (1–7) and who has stripes (9–15).",
    "Pot one of your balls and you shoot again. Miss, and it's your rival's turn.",
    "A foul gives your rival ball in hand anywhere: potting the white ball, hitting nothing, hitting the wrong ball first, or no ball reaching a cushion after the hit when nothing drops.",
    "Once your group is cleared, call a pocket and sink the 8 there to win.",
    "Potting the 8 early, in another pocket or with a foul loses the game. An 8 potted on the break goes back on its spot.",
    "Drag anywhere on the table to aim (the cue points away from your finger), pull back for power and let go to shoot. Tap the cue ball picker to add follow, draw or side spin.",
  ],
  engine: poolEngine,
  Board: PoolBoard,
  bot: (state, me, level) => poolBot(state, me, level),
  Thumbnail: PoolThumbnail,
  settle: (state) => (state.last ? { key: state.shots, ms: lastShotMs(state) + 200 } : null),
  seatDetail: (state, seat) => {
    const s = seat as 0 | 1;
    const g = state.groups[s];
    if (!g) return "Open table";
    if (onEight(state, s)) return `${g === "solids" ? "Solids" : "Stripes"} · on the 8`;
    const left = ballsLeft(state, s);
    return `${g === "solids" ? "Solids" : "Stripes"} · ${left} left`;
  },
  turnNote: (state, players) => {
    const last = state.last;
    const now = players[state.turn]?.name ?? "";
    if (!last) return `${now} breaks: drag the white ball anywhere behind the line, aim, and shoot.`;
    const by = players[last.by]?.name ?? "";
    if (last.foul) return `Foul: ${by} ${FOULS[last.foul]}. ${now} has ball in hand.`;
    const objs = last.potted.filter((p) => p.n !== 0).map((p) => p.n);
    if (last.assigned) return `${by} takes ${last.assigned} and goes again.`;
    if (last.eight === "respotted") return `The 8 went in on the break and is back on its spot.${last.again ? ` ${by} goes again.` : ""}`;
    if (last.again) return `${by} potted ${objs.join(", ")} and goes again.`;
    if (onEight(state, state.turn)) return `${now} is on the 8: call a pocket.`;
    return null;
  },
};


