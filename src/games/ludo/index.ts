import type { GameDefinition } from "../types";
import { LudoBoard } from "./board";
import { ludoBot } from "./bot";
import { HOME, homeCount, ludoEngine, type LudoMove, type LudoState } from "./engine";
import { meta } from "./meta";
import { LudoThumbnail } from "./thumbnail";

export const ludo: GameDefinition<LudoState, LudoMove> = {
  meta,
  rules: [
    "Each player has four tokens at home. Roll the die, then move one token that many squares.",
    "You need a 6 to bring a token out onto your start square.",
    "A 6, knocking out a rival, or getting a token home gives you another roll. Three 6s in a row lose your turn.",
    "Land on a rival's token to send it back home, except on the star and start squares, which are safe.",
    "Go once round the board, then up your own coloured column. The centre needs the exact roll.",
    "First to get all four tokens to the centre wins.",
  ],
  engine: ludoEngine,
  Board: LudoBoard,
  bot: ludoBot,
  Thumbnail: LudoThumbnail,
  settle: (state) => {
    const last = state.last;
    if (!last) return null;
    if (last.kind === "roll") return { key: state.moves, ms: 480 };
    const steps = last.from < 0 ? 1 : last.to - last.from;
    return { key: state.moves, ms: steps * 110 + 180 };
  },
  settleText: "Moving…",
  seatDetail: (state, seat) => {
    const home = homeCount(state, seat);
    const out = state.tokens[seat].filter((p) => p >= 0 && p < HOME).length;
    return `${home} home · ${out} out`;
  },
  turnNote: (state, players) => {
    const last = state.last;
    if (!last) return `${players[state.turn]?.name ?? ""} rolls first.`;
    const by = players[last.by]?.name ?? "";
    if (last.kind === "roll") {
      if (last.threeSixes) return `${by} rolled a third 6 in a row and loses the turn.`;
      if (last.stuck) return last.die === 6 ? `${by} rolled a 6 but can't move, so rolls again.` : `${by} rolled ${last.die} and can't move.`;
      return `${by} rolled ${last.die}.`;
    }
    if (last.captured.length) return `${by} knocked ${last.captured.map((c) => players[c.seat]?.name).join(" and ")} back home and rolls again.`;
    if (last.home) return `${by} got a token home${state.phase === "over" ? "" : " and rolls again"}.`;
    if (last.from < 0) return `${by} brought a token out.`;
    return null;
  },
};
