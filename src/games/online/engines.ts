/**
 * Turn-based games that can be played in an online room. Server-safe: only
 * engines and metadata (no React), so the room server can import this file.
 */
import { carromEngine } from "../carrom/engine";
import { meta as carromMeta } from "../carrom/meta";
import { checkersEngine } from "../checkers/engine";
import { meta as checkersMeta } from "../checkers/meta";
import { dotsAndBoxesEngine } from "../dots-and-boxes/engine";
import { meta as dotsAndBoxesMeta } from "../dots-and-boxes/meta";
import { fourInARowEngine } from "../four-in-a-row/engine";
import { meta as fourInARowMeta } from "../four-in-a-row/meta";
import { slingEngine } from "../panda-sling/engine";
import { meta as slingMeta } from "../panda-sling/meta";
import { whoEngine } from "../whos-that-panda/engine";
import { meta as whoMeta } from "../whos-that-panda/meta";
import { memoryEngine } from "../memory-match/engine";
import { meta as memoryMeta } from "../memory-match/meta";
import { ludoEngine } from "../ludo/engine";
import { meta as ludoMeta } from "../ludo/meta";
import { snlEngine } from "../snakes-and-ladders/engine";
import { meta as snlMeta } from "../snakes-and-ladders/meta";
import { bowlEngine } from "../panda-bowl/engine";
import { meta as bowlMeta } from "../panda-bowl/meta";
import { poolEngine } from "../pool/engine";
import { meta as poolMeta } from "../pool/meta";
import { seaBattleEngine } from "../sea-battle/engine";
import { meta as seaBattleMeta } from "../sea-battle/meta";
import { ticTacToeEngine } from "../tic-tac-toe/engine";
import { meta as ticTacToeMeta } from "../tic-tac-toe/meta";
import type { GameEngine, GameMeta } from "../types";

export interface OnlineGame {
  meta: GameMeta;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  engine: GameEngine<any, any>;
}

export const ONLINE_GAMES: Record<string, OnlineGame> = {
  [ticTacToeMeta.slug]: { meta: ticTacToeMeta, engine: ticTacToeEngine },
  [fourInARowMeta.slug]: { meta: fourInARowMeta, engine: fourInARowEngine },
  [dotsAndBoxesMeta.slug]: { meta: dotsAndBoxesMeta, engine: dotsAndBoxesEngine },
  [seaBattleMeta.slug]: { meta: seaBattleMeta, engine: seaBattleEngine },
  [poolMeta.slug]: { meta: poolMeta, engine: poolEngine },
  [slingMeta.slug]: { meta: slingMeta, engine: slingEngine },
  [whoMeta.slug]: { meta: whoMeta, engine: whoEngine },
  [ludoMeta.slug]: { meta: ludoMeta, engine: ludoEngine },
  [snlMeta.slug]: { meta: snlMeta, engine: snlEngine },
  [bowlMeta.slug]: { meta: bowlMeta, engine: bowlEngine },
  [checkersMeta.slug]: { meta: checkersMeta, engine: checkersEngine },
  [carromMeta.slug]: { meta: carromMeta, engine: carromEngine },
  [memoryMeta.slug]: { meta: memoryMeta, engine: memoryEngine },
};

export const onlineGame = (slug: string | null | undefined): OnlineGame | null =>
  slug && Object.prototype.hasOwnProperty.call(ONLINE_GAMES, slug) ? ONLINE_GAMES[slug] : null;
