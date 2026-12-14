/**
 * Sea Battle bot. It only ever looks at `viewFor(state, me)`, so it knows its
 * own fleet, its shots and sunk ships, never where the rival's ships are.
 *   easy:   random shots
 *   medium: hunt (checkerboard) and target (finish a ship it has hit)
 *   hard:   probability map: counts every way the remaining ships can still fit
 */
import type { BotLevel, PlayerId } from "../types";
import { CELLS, FLEET, SIZE, other, randomFleet, seaBattleEngine, shipCells, type SeaBattleMove, type SeaBattleState, type Seat } from "./engine";

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

function neighbours(cell: number): number[] {
  const row = Math.floor(cell / SIZE);
  const col = cell % SIZE;
  const out: number[] = [];
  if (row > 0) out.push(cell - SIZE);
  if (row < SIZE - 1) out.push(cell + SIZE);
  if (col > 0) out.push(cell - 1);
  if (col < SIZE - 1) out.push(cell + 1);
  return out;
}

/** Hits that don't belong to a ship already sunk (sunk ships are revealed in the view). */
function openHits(view: SeaBattleState, target: Seat): number[] {
  const sunkCells = new Set((view.fleets[target] ?? []).flatMap((s) => s.cells));
  return view.marks[target].flatMap((m, c) => (m === "hit" && !sunkCells.has(c) ? [c] : []));
}

function targetShot(view: SeaBattleState, target: Seat, free: (c: number) => boolean): number | null {
  const hits = openHits(view, target);
  if (hits.length === 0) return null;
  // Two hits in a line: keep going along it.
  for (const h of hits) {
    for (const step of [1, SIZE]) {
      if (!hits.includes(h + step) || (step === 1 && Math.floor(h / SIZE) !== Math.floor((h + 1) / SIZE))) continue;
      const line: number[] = [h];
      let c = h + step;
      while (hits.includes(c)) line.push((c += step) - step);
      const ends = [line[0] - step, line[line.length - 1] + step].filter(
        (e) => e >= 0 && e < CELLS && (step === SIZE || Math.floor(e / SIZE) === Math.floor(h / SIZE)) && free(e),
      );
      if (ends.length) return pick(ends);
    }
  }
  const around = hits.flatMap(neighbours).filter(free);
  return around.length ? pick(around) : null;
}

function probabilityShot(view: SeaBattleState, target: Seat, free: (c: number) => boolean): number {
  const marks = view.marks[target];
  const sunkCells = new Set((view.fleets[target] ?? []).flatMap((s) => s.cells));
  const remaining = FLEET.filter((f) => !view.sunk[target].includes(f.name));
  const hits = new Set(openHits(view, target));
  const score = new Array<number>(CELLS).fill(0);
  for (const spec of remaining) {
    for (let start = 0; start < CELLS; start++) {
      for (const vertical of [false, true]) {
        const cells = shipCells(start, spec.size, vertical);
        if (!cells || cells.some((c) => marks[c] === "miss" || sunkCells.has(c))) continue;
        const covered = cells.filter((c) => hits.has(c)).length;
        const weight = 1 + covered * 30;
        for (const c of cells) if (free(c)) score[c] += weight;
      }
    }
  }
  let best = -1;
  let bestCells: number[] = [];
  for (let c = 0; c < CELLS; c++) {
    if (!free(c)) continue;
    if (score[c] > best) {
      best = score[c];
      bestCells = [c];
    } else if (score[c] === best) bestCells.push(c);
  }
  return pick(bestCells);
}

export function seaBattleBot(state: SeaBattleState, me: PlayerId, level: BotLevel): SeaBattleMove {
  const view = seaBattleEngine.viewFor(state, me);
  const seat = view.players.indexOf(me) as Seat;
  if (view.phase === "placing") return { type: "place", ships: randomFleet() };
  const target = other(seat);
  const free = (c: number) => view.marks[target][c] === null;
  const open = Array.from({ length: CELLS }, (_, c) => c).filter(free);

  if (level === "easy") return { type: "fire", cell: pick(open) };
  if (level === "medium") {
    const aimed = targetShot(view, target, free);
    if (aimed !== null) return { type: "fire", cell: aimed };
    const checker = open.filter((c) => (Math.floor(c / SIZE) + (c % SIZE)) % 2 === 0);
    return { type: "fire", cell: pick(checker.length ? checker : open) };
  }
  return { type: "fire", cell: probabilityShot(view, target, free) };
}
