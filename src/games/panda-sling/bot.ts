/**
 * Panda Bot for Panda Sling. It works out the low and high arcs that reach
 * each rival panda, tries them in the real physics, and keeps the best
 * outcome. Levels change how many it tries and how far its aim wobbles.
 */
import type { BotLevel, PlayerId } from "../types";
import { ammoLeft, slingEngine, type SlingMove, type SlingState } from "./engine";
import { GRAVITY, facing, launchSpeed, simulate, slingAt, type Ammo } from "./physics";

const LEVELS = {
  easy: { powers: [0.75], ammo: ["boulder"], wobble: 8, power: 0.1 },
  medium: { powers: [0.7, 0.9], ammo: ["boulder"], wobble: 5, power: 0.06 },
  hard: { powers: [0.75, 1], ammo: ["boulder", "triple", "cracker"], wobble: 2.6, power: 0.035 },
} as const satisfies Record<BotLevel, { powers: readonly number[]; ammo: readonly Ammo[]; wobble: number; power: number }>;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export function slingBot(state: SlingState, me: PlayerId, level: BotLevel): SlingMove {
  const L = LEVELS[level];
  const side = state.turn;
  const rival = side === 0 ? 1 : 0;
  const dir = facing(side);
  const from = slingAt(side);
  const targets = state.bodies.filter((b) => b.side === rival && b.kind === "panda");
  const hpBefore = targets.reduce((sum, b) => sum + b.hp, 0);

  let best: { move: SlingMove; value: number } | null = null;
  for (const t of targets) {
    const x = (t.x - from.x) * dir;
    const up = from.y - t.y;
    for (const power of L.powers) {
      const v2 = launchSpeed(power) ** 2;
      const root = v2 * v2 - GRAVITY * (GRAVITY * x * x + 2 * up * v2);
      if (root < 0) continue;
      for (const sign of [-1, 1]) {
        const angle = Math.atan((v2 + sign * Math.sqrt(root)) / (GRAVITY * x));
        for (const ammo of L.ammo) {
          if (ammoLeft(state, side, ammo) <= 0) continue;
          const move: SlingMove = { dx: Math.cos(angle) * dir, dy: -Math.sin(angle), power, ammo };
          const sim = simulate(state.bodies, { side, ...move });
          const hpAfter = sim.bodies.reduce((sum, b) => sum + (b.side === rival && b.kind === "panda" ? b.hp : 0), 0);
          // Specials are worth keeping unless they do clearly better.
          const value = sim.kos[rival] * 100 - sim.kos[side] * 130 + (hpBefore - hpAfter) * 0.3 + sim.broken * 4 - (ammo === "boulder" ? 0 : 18);
          if (!best || value > best.value) best = { move, value };
        }
      }
    }
  }
  const pick = best?.move ?? { dx: dir, dy: -0.8, power: 0.8, ammo: "boulder" as const };
  const a = ((Math.random() + Math.random() + Math.random() - 1.5) * L.wobble * Math.PI) / 180;
  const move: SlingMove = {
    ...pick,
    dx: pick.dx * Math.cos(a) - pick.dy * Math.sin(a),
    dy: pick.dx * Math.sin(a) + pick.dy * Math.cos(a),
    power: Math.min(1, Math.max(0.1, pick.power + rand(-L.power, L.power))),
  };
  return slingEngine.isValidMove(state, move, me) ? move : pick;
}
