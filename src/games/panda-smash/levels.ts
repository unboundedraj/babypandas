/**
 * Panda Smash levels: 12 columns, one string per row.
 *   .  empty
 *   1–4 blue, pink, mint, amber brick (1 hit)
 *   k w  black and white panda bricks (1 hit)
 *   t  tough brick (2 hits)   T  very tough (3 hits)
 *   x  bamboo block (can't be broken)
 *   *  gift brick (always drops a power-up)
 */
export interface Level {
  name: string;
  rows: string[];
}

export const COLS = 12;

export const LEVELS: Level[] = [
  {
    name: "Hello, panda",
    rows: [
      "............",
      "111111111111",
      "222222222222",
      "333333333333",
      "444444444444",
      "111111111111",
    ],
  },
  {
    name: "Panda face",
    rows: [
      "..kk....kk..",
      ".kkkk..kkkk.",
      "..wwwwwwww..",
      ".wwwwwwwwww.",
      ".wkkwwwwkkw.",
      ".wkkww*wkkw.",
      ".wwwwkkwwww.",
      "..wwwwwwww..",
      "...wwwwww...",
    ],
  },
  {
    name: "Stepping stones",
    rows: [
      "1.1.1.1.1.1.",
      ".2.2.2.2.2.2",
      "3.3.3.3.3.3.",
      ".4.4.*.4.4.4",
      "1.1.1.1.1.1.",
      ".2.2.2.2.2.2",
    ],
  },
  {
    name: "Tough top",
    rows: [
      "tttttttttttt",
      "111111111111",
      "2222*22*2222",
      "333333333333",
      "............",
      "44444..44444",
    ],
  },
  {
    name: "Bamboo grove",
    rows: [
      ".3..3..3..3.",
      ".t..t..t..t.",
      ".3..3..3..3.",
      ".3..3..*..3.",
      ".t..t..t..t.",
      ".3..3..3..3.",
      ".3..3..3..3.",
    ],
  },
  {
    name: "Big heart",
    rows: [
      "..22....22..",
      ".2222..2222.",
      "222222222222",
      "222222*22222",
      ".2222222222.",
      "..22222222..",
      "...222222...",
      "....2222....",
      ".....22.....",
    ],
  },
  {
    name: "Bamboo fence",
    rows: [
      "xxxxx..xxxxx",
      "............",
      "x..........x",
      "x.tttttttt.x",
      "x.11111111.x",
      "x.22*22222.x",
      "x.33333333.x",
      "x..........x",
      "xxxx....xxxx",
    ],
  },
  {
    name: "Diamond",
    rows: [
      ".....11.....",
      "....1221....",
      "...123321...",
      "..12344321..",
      ".1234TT4321.",
      "..12344321..",
      "...123*21...",
      "....1221....",
      ".....11.....",
    ],
  },
  {
    name: "Checkers",
    rows: [
      "t1t1t1t1t1t1",
      "2t2t2t2t2t2t",
      "t3t3t*t3t3t3",
      "4t4t4t4t4t4t",
      "t1t1t1t1t1t1",
    ],
  },
  {
    name: "Twin pandas",
    rows: [
      "kk.kk..kk.kk",
      "wwwww..wwwww",
      "wkwkw..wkwkw",
      "wwwww..wwwww",
      ".www....www.",
      "............",
      "333333*33333",
      "tttttttttttt",
    ],
  },
  {
    name: "Bamboo maze",
    rows: [
      "111111111111",
      "x.xxxxxxxxxx",
      "222222*22222",
      "xxxxxxxxxx.x",
      "333333333333",
      "x.xxxxxxxxxx",
      "444444444444",
    ],
  },
  {
    name: "Pyramid",
    rows: [
      ".....TT.....",
      "....TttT....",
      "...T1111T...",
      "..T222*22T..",
      ".T33333333T.",
      "T4444444444T",
    ],
  },
  {
    name: "Bamboo flower",
    rows: [
      "....3333....",
      "...322223...",
      "..32244223..",
      "..324*4423..",
      "..32244223..",
      "...322223...",
      "....3333....",
      ".....tt.....",
      ".....tt.....",
      "...tttttt...",
    ],
  },
  {
    name: "The great wall",
    rows: [
      "TTTTTTTTTTTT",
      "1*11111111*1",
      "tttttttttttt",
      "222222222222",
      "x.x.x.x.x.x.",
      "333333333333",
      "444444444444",
    ],
  },
  {
    name: "Big panda",
    rows: [
      "kk........kk",
      "kkkwwwwwwkkk",
      ".wwwwwwwwww.",
      "wwTTwwwwTTww",
      "wwTkww*wkTww",
      "wwwwwkkwwwww",
      "wwwwwwwwwwww",
      ".wwwk..kwww.",
      "..wwwkkwww..",
      "xxx......xxx",
    ],
  },
];
