/**
 * Springy wobble for Panda Cam's ears, pompom and leaves: each part swings
 * on a damped spring, pushed by how the head moves. Plain TypeScript, unit
 * tested.
 */
import type { Pose } from "./face";

export type Spring = { angle: number; vel: number };
export const restSpring = (): Spring => ({ angle: 0, vel: 0 });

export type SpringOpts = { stiffness: number; damping: number; limit: number };
export const EAR: SpringOpts = { stiffness: 140, damping: 7, limit: 0.55 };
export const POMPOM: SpringOpts = { stiffness: 45, damping: 3.2, limit: 1.1 };

/** One step of a damped spring pulled back to 0 and pushed by `drive` (rad/s²). */
export function stepSpring(s: Spring, drive: number, dt: number, o: SpringOpts): Spring {
  const h = Math.min(dt, 1 / 30);
  const acc = -o.stiffness * s.angle - o.damping * s.vel + drive;
  const vel = s.vel + acc * h;
  let angle = s.angle + vel * h;
  let v = vel;
  if (angle > o.limit) {
    angle = o.limit;
    v = Math.min(0, v);
  } else if (angle < -o.limit) {
    angle = -o.limit;
    v = Math.max(0, v);
  }
  return { angle, vel: v };
}

/** How a head is moving: velocity and acceleration in face widths per second (and per s²). */
export type Motion = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  roll: number;
  rollRate: number;
  ready: boolean;
};
export const stillMotion = (): Motion => ({ x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, roll: 0, rollRate: 0, ready: false });

/** Updates the head's motion from its new pose. The first reading only sets the start. */
export function stepMotion(m: Motion, pose: Pose, dt: number): Motion {
  const x = pose.origin.x / pose.unit;
  const y = pose.origin.y / pose.unit;
  const roll = Math.atan2(pose.right.y, pose.right.x);
  if (!m.ready || dt <= 0) return { x, y, vx: 0, vy: 0, ax: 0, ay: 0, roll, rollRate: 0, ready: true };
  const vx = (x - m.x) / dt;
  const vy = (y - m.y) / dt;
  let dr = roll - m.roll;
  if (dr > Math.PI) dr -= 2 * Math.PI;
  if (dr < -Math.PI) dr += 2 * Math.PI;
  // Ease the acceleration so one noisy frame doesn't fling the ears.
  const ax = m.ax * 0.5 + ((vx - m.vx) / dt) * 0.5;
  const ay = m.ay * 0.5 + ((vy - m.vy) / dt) * 0.5;
  return { x, y, vx, vy, ax, ay, roll, rollRate: m.rollRate * 0.5 + (dr / dt) * 0.5, ready: true };
}

/**
 * The push on a part hanging from or standing on the head: sideways
 * acceleration swings it the other way (inertia), and turning the head
 * (roll) drags it behind.
 */
export function swingDrive(m: Motion, gain = 1): number {
  const clamp = (v: number, k: number) => Math.max(-k, Math.min(k, v));
  return clamp(-m.ax * 2.2 * gain - m.rollRate * 9 * gain, 260);
}
