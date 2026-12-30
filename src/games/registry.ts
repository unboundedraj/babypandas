/**
 * Central list of playable games. To add a game, create `src/games/<slug>/`
 * and add its definition here (and remove it from `planned/` if listed).
 * Pages never import games directly; they read `catalog.ts`.
 */
import { bambooDefense } from "./bamboo-defense";
import { pandaPutt } from "./panda-putt";
import { pandaPush } from "./panda-push";
import { bambooBlocks } from "./bamboo-blocks";
import { dimSumCrush } from "./dim-sum-crush";
import { pandaDrive } from "./panda-drive";
import { bambooRally } from "./bamboo-rally";
import { pandaRaid } from "./panda-raid";
import { pandaPuck } from "./panda-puck";
import { pandaScribble } from "./panda-scribble";
import { pandaCrossing } from "./panda-crossing";
import { dumplingDrop } from "./dumpling-drop";
import { lanternPop } from "./lantern-pop";
import { pagodaStack } from "./pagoda-stack";
import { bambooMerge } from "./bamboo-merge";
import { pandaTanks } from "./panda-tanks";
import { bambooSweeper } from "./bamboo-sweeper";
import { charades } from "./charades";
import { bambooValley } from "./bamboo-valley";
import { carrom } from "./carrom";
import { checkers } from "./checkers";
import { dotsAndBoxes } from "./dots-and-boxes";
import { fourInARow } from "./four-in-a-row";
import { jigsaw } from "./jigsaw";
import { pandaFloat } from "./panda-float";
import { pandaJump } from "./panda-jump";
import { bambooNinja } from "./bamboo-ninja";
import { pandaMaze } from "./panda-maze";
import { pandaDash } from "./panda-dash";
import { memoryMatch } from "./memory-match";
import { pandaCam } from "./panda-cam";
import { pandaSling } from "./panda-sling";
import { whosThatPanda } from "./whos-that-panda";
import { ludo } from "./ludo";
import { snakesAndLadders } from "./snakes-and-ladders";
import { pandaBowl } from "./panda-bowl";
import { pandaSmash } from "./panda-smash";
import { pandaTrain } from "./panda-train";
import { pool } from "./pool";
import { rockBlaster } from "./rock-blaster";
import { seaBattle } from "./sea-battle";
import { ticTacToe } from "./tic-tac-toe";
import type { AnyGameDefinition } from "./types";

export const games: AnyGameDefinition[] = [ticTacToe, fourInARow, dotsAndBoxes, memoryMatch, checkers, pandaScribble, bambooSweeper, bambooMerge, dimSumCrush, pandaPush, seaBattle, whosThatPanda, pool, carrom, bambooValley, ludo, snakesAndLadders, pandaRaid, bambooDefense, pandaSling, pandaTanks, pandaPuck, pandaBowl, pandaPutt, rockBlaster, pandaSmash, pandaTrain, pandaFloat, pandaJump, bambooNinja, pandaMaze, pandaDash, pagodaStack, bambooBlocks, lanternPop, dumplingDrop, pandaCrossing, bambooRally, pandaDrive, jigsaw, charades, pandaCam];

export function getGame(slug: string): AnyGameDefinition | undefined {
  return games.find((g) => g.meta.slug === slug);
}
