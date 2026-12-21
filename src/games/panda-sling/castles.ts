/** The castles: every round both sides get the same one, mirrored. */
import { GROUND, MATERIALS, PANDA_HP, PANDA_R, WORLD_W, type Body, type Material, type Side } from "./physics";

/** x of the middle (towards the rival is positive), height of the bottom, width, height. */
type Block = [Material, number, number, number, number];
interface Castle {
  name: string;
  blocks: Block[];
  /** x and height of the feet; three pandas each. */
  pandas: [number, number][];
}

export const CASTLES: readonly Castle[] = [
  {
    name: "The Gate",
    blocks: [
      ["stone", -10, 0, 4, 13],
      ["stone", 10, 0, 4, 13],
      ["wood", 0, 13, 28, 3],
      ["bamboo", -8, 16, 3, 10],
      ["bamboo", 8, 16, 3, 10],
      ["bamboo", 0, 26, 22, 3],
    ],
    pandas: [
      [0, 0],
      [0, 16],
      [0, 29],
    ],
  },
  {
    name: "Twin Towers",
    blocks: [
      ["wood", -11, 0, 9, 9],
      ["wood", 11, 0, 9, 9],
      ["wood", -11, 9, 9, 9],
      ["wood", 11, 9, 9, 9],
      ["bamboo", 0, 18, 18, 3],
      ["stone", 0, 0, 4, 8],
    ],
    pandas: [
      [-12, 18],
      [12, 18],
      [0, 21],
    ],
  },
  {
    name: "Pagoda",
    blocks: [
      ["stone", 0, 0, 32, 4],
      ["wood", -13, 4, 3.5, 11],
      ["wood", 0, 4, 3.5, 11],
      ["wood", 13, 4, 3.5, 11],
      ["wood", 0, 15, 32, 3],
      ["bamboo", -7, 18, 3, 9],
      ["bamboo", 7, 18, 3, 9],
      ["bamboo", 0, 27, 20, 3],
    ],
    pandas: [
      [-6.5, 4],
      [6.5, 4],
      [0, 18],
    ],
  },
  {
    name: "The Wall",
    blocks: [
      ["stone", 14, 0, 5, 12],
      ["bamboo", 14, 12, 5, 7],
      ["wood", 6, 0, 3, 12],
      ["wood", -6, 0, 3, 12],
      ["wood", 0, 12, 17, 3],
      ["wood", -15, 0, 9, 8],
      ["bamboo", 5, 15, 3, 9],
      ["bamboo", -5, 15, 3, 9],
      ["bamboo", 0, 24, 15, 3],
    ],
    pandas: [
      [0, 0],
      [0, 15],
      [-15, 8],
    ],
  },
];

/** Both castles of a round, ready for the physics. */
export function buildCastles(index: number): Body[] {
  const castle = CASTLES[index % CASTLES.length];
  const out: Body[] = [];
  for (const side of [0, 1] as Side[]) {
    const mid = side === 0 ? 20 : WORLD_W - 20;
    const dir = side === 0 ? 1 : -1;
    for (const [mat, x, up, w, h] of castle.blocks) {
      out.push({ id: out.length, kind: "block", side, mat, x: mid + dir * x, y: GROUND - up - h / 2, c: 1, s: 0, w: w / 2, h: h / 2, hp: MATERIALS[mat].hp });
    }
    for (const [x, up] of castle.pandas) {
      out.push({ id: out.length, kind: "panda", side, x: mid + dir * x, y: GROUND - up - PANDA_R, c: 1, s: 0, w: PANDA_R, h: PANDA_R, hp: PANDA_HP });
    }
  }
  return out;
}
