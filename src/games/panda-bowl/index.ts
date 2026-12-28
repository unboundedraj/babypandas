import type { GameDefinition } from "../types";
import { BowlBoard } from "./board";
import { bowlBot } from "./bot";
import { bowlEngine, frames, lastRollMs, position, type BowlState } from "./engine";
import { meta } from "./meta";
import type { Roll } from "./physics";
import { PandaBowlThumbnail } from "./thumbnail";

export const pandaBowl: GameDefinition<BowlState, Roll> = {
  meta,
  rules: [
    "Ten frames each, with two rolls to knock down the ten panda pins in each frame.",
    "Pick your spot on the line, then press anywhere and pull down to set the power. Pull to one side to aim, and set a curve to hook the ball into the pins.",
    "A strike (all ten with the first roll) scores 10 plus your next two rolls. A spare (all ten with two) scores 10 plus your next roll.",
    "A strike or spare in the tenth frame earns one or two extra rolls. The best possible score is 300.",
    "Players bowl whole frames in turn. The highest total wins.",
  ],
  engine: bowlEngine,
  Board: BowlBoard,
  bot: bowlBot,
  Thumbnail: PandaBowlThumbnail,
  settle: (state) => (state.last ? { key: state.shots, ms: lastRollMs(state) + 850 } : null),
  settleText: "Rolling…",
  seatDetail: (state, seat) => {
    const f = frames(state.rolls[seat]);
    return f.done ? `${f.total} · finished` : `${f.total} · frame ${position(state.rolls[seat]).frame + 1}`;
  },
  turnNote: (state, players) => {
    const last = state.last;
    if (!last) return `${players[state.turn]?.name ?? ""} bowls first.`;
    const by = players[last.by]?.name ?? "";
    if (last.mark === "strike") return `${by} rolled a strike.`;
    if (last.mark === "spare") return `${by} picked up the spare.`;
    if (last.gutter) return `${by} rolled into the gutter.`;
    return `${by} knocked down ${last.knocked.length === 0 ? "nothing" : last.knocked.length === 1 ? "1 pin" : `${last.knocked.length} pins`}.`;
  },
};
