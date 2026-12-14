/**
 * Games that are planned but not built yet, shown as "Coming soon" cards.
 * When a game is built, add it to the registry and remove it from this list.
 */
import type { GameMeta, GameThumbnail } from "../types";
import { meta as ticTacToe } from "../tic-tac-toe/meta";
import { TicTacToeThumbnail } from "../tic-tac-toe/thumbnail";
import {
  DotsAndBoxesThumbnail,
  FourInARowThumbnail,
  LudoThumbnail,
  SnakesAndLaddersThumbnail,
} from "./thumbnails";

export interface PlannedGame {
  meta: GameMeta;
  Thumbnail?: GameThumbnail;
}

export const plannedGames: PlannedGame[] = [
  { meta: ticTacToe, Thumbnail: TicTacToeThumbnail },
  {
    meta: {
      slug: "four-in-a-row",
      name: "Four-in-a-Row",
      tagline: "Drop discs, connect four.",
      description: "Drop discs into a standing grid. Line up four of your colour in any direction to win.",
      minPlayers: 2,
      maxPlayers: 2,
      modes: ["local", "bot"],
      category: "strategy",
      avgDurationMin: 8,
      featured: true,
    },
    Thumbnail: FourInARowThumbnail,
  },
  {
    meta: {
      slug: "dots-and-boxes",
      name: "Dots & Boxes",
      tagline: "Close a box, take another turn.",
      description: "Take turns joining two dots. Close the fourth side of a box to claim it and move again.",
      minPlayers: 2,
      maxPlayers: 4,
      modes: ["local", "bot"],
      category: "strategy",
      avgDurationMin: 10,
      featured: true,
    },
    Thumbnail: DotsAndBoxesThumbnail,
  },
  {
    meta: {
      slug: "ludo",
      name: "Ludo",
      tagline: "Race four tokens home.",
      description: "Roll the die and race your four tokens around the board. Land on a rival to send them back to start.",
      minPlayers: 2,
      maxPlayers: 4,
      modes: ["local", "bot"],
      category: "board",
      avgDurationMin: 25,
      featured: true,
    },
    Thumbnail: LudoThumbnail,
  },
  {
    meta: {
      slug: "snakes-and-ladders",
      name: "Snakes & Ladders",
      tagline: "Climb ladders, dodge snakes.",
      description: "Roll and move along 100 squares. Ladders lift you up, snakes slide you down.",
      minPlayers: 2,
      maxPlayers: 4,
      modes: ["local"],
      category: "board",
      avgDurationMin: 15,
      featured: true,
    },
    Thumbnail: SnakesAndLaddersThumbnail,
  },
];
