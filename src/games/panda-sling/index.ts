import type { GameDefinition } from "../types";
import { SlingBoard } from "./board";
import { slingBot } from "./bot";
import { CASTLES } from "./castles";
import { PANDAS, SHOTS_EACH, SPECIALS, lastShotMs, pandasLeft, shotsLeft, slingEngine, type SlingMove, type SlingState } from "./engine";
import { meta } from "./meta";
import type { Side } from "./physics";
import { PandaSlingThumbnail } from "./thumbnail";

const count = (n: number) => (n === 1 ? "one panda" : n === 2 ? "two pandas" : "three pandas");

export const pandaSling: GameDefinition<SlingState, SlingMove> = {
  meta,
  rules: [
    "Both sides get the same castle with three pandas in it. Each round picks one of four castles.",
    "Take turns. Press anywhere, pull back and let go to launch. The dots show the first part of the flight.",
    "Bamboo breaks easily, wood takes a few hits and stone hardly breaks, but it can be pushed over.",
    `Boulders never run out. You also have ${SPECIALS} Triples, which split in three on the way down, and ${SPECIALS} Crackers, which burst where they land.`,
    "A panda is out after a hard hit. Falls and tumbling blocks hurt too, and hurt pandas wear a plaster.",
    `Knock out all ${PANDAS} rival pandas to win. After ${SHOTS_EACH} shots each, whoever has more pandas left wins.`,
  ],
  engine: slingEngine,
  Board: SlingBoard,
  bot: slingBot,
  Thumbnail: PandaSlingThumbnail,
  settle: (state) => (state.last ? { key: state.shots, ms: lastShotMs(state) + 250 } : null),
  settleText: "Look out…",
  seatDetail: (state, seat) => {
    const n = pandasLeft(state, seat as Side);
    return `${n} ${n === 1 ? "panda" : "pandas"} left`;
  },
  turnNote: (state, players) => {
    const last = state.last;
    if (!last) return `${CASTLES[state.castle].name}: ${players[state.turn]?.name ?? ""} shoots first.`;
    const by = players[last.by]?.name ?? "";
    const rival = last.by === 0 ? 1 : 0;
    const left = shotsLeft(state);
    const end = left <= 6 ? ` ${left} ${left === 1 ? "shot" : "shots"} to go.` : "";
    if (last.kos[rival]) return `${by} knocked out ${count(last.kos[rival])}.${end}`;
    if (last.kos[last.by]) return `Oops: ${by} knocked out ${count(last.kos[last.by])} of their own.${end}`;
    if (last.broken) return `${by} broke ${last.broken} ${last.broken === 1 ? "block" : "blocks"}.${end}`;
    return `${by}'s shot did no harm.${end}`;
  },
};
