/**
 * Expressions for Panda Cam's triggers, from MediaPipe's face "blendshape"
 * scores (0..1 each): blinking, smiling, mouth open, eyebrows raised, kiss.
 * Plain TypeScript, unit tested.
 */

export type Expr = {
  blink: number;
  smile: number;
  jaw: number;
  brows: number;
  pucker: number;
};

export const NEUTRAL: Expr = { blink: 0, smile: 0, jaw: 0, brows: 0, pucker: 0 };

const get = (b: Record<string, number>, name: string) => {
  const v = b[name];
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
};

/**
 * Reads the scores we use. `mouthOpen` (from the landmarks) stands in for the
 * jaw when the tracker gives no scores.
 */
export function readExpr(blend: Record<string, number>, mouthOpen = 0): Expr {
  const has = Object.keys(blend).length > 0;
  return {
    blink: (get(blend, "eyeBlinkLeft") + get(blend, "eyeBlinkRight")) / 2,
    smile: (get(blend, "mouthSmileLeft") + get(blend, "mouthSmileRight")) / 2,
    jaw: has ? get(blend, "jawOpen") : mouthOpen,
    brows: Math.max(get(blend, "browInnerUp"), (get(blend, "browOuterUpLeft") + get(blend, "browOuterUpRight")) / 2),
    pucker: get(blend, "mouthPucker"),
  };
}

/** Eases from the last reading towards the new one (`keep` of the old stays). */
export function smoothExpr(prev: Expr, next: Expr, keep: number): Expr {
  const m = (a: number, b: number) => a * keep + b * (1 - keep);
  return {
    blink: m(prev.blink, next.blink),
    smile: m(prev.smile, next.smile),
    jaw: m(prev.jaw, next.jaw),
    brows: m(prev.brows, next.brows),
    pucker: m(prev.pucker, next.pucker),
  };
}

/** A trigger fires once when a score rises past `on`, and re-arms when it falls below `off`. */
export type Trigger = { armed: boolean; lastFired: number };
export const newTrigger = (): Trigger => ({ armed: true, lastFired: -Infinity });

export type TriggerRule = { on: number; off: number; cooldownMs: number };

export const RULES = {
  jaw: { on: 0.45, off: 0.25, cooldownMs: 350 },
  smile: { on: 0.55, off: 0.35, cooldownMs: 600 },
  brows: { on: 0.5, off: 0.3, cooldownMs: 400 },
  blink: { on: 0.6, off: 0.35, cooldownMs: 500 },
  pucker: { on: 0.55, off: 0.35, cooldownMs: 500 },
} satisfies Record<keyof Expr, TriggerRule>;

export function stepTrigger(t: Trigger, value: number, now: number, rule: TriggerRule): { t: Trigger; fired: boolean } {
  if (t.armed && value >= rule.on && now - t.lastFired >= rule.cooldownMs) {
    return { t: { armed: false, lastFired: now }, fired: true };
  }
  if (!t.armed && value <= rule.off) return { t: { ...t, armed: true }, fired: false };
  return { t, fired: false };
}

/** Moves `current` towards `target` at `rate` per second, for smooth 0..1 animations. */
export function approach(current: number, target: number, rate: number, dt: number): number {
  const step = rate * dt;
  if (Math.abs(target - current) <= step) return target;
  return current + Math.sign(target - current) * step;
}
