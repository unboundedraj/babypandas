/** Draws Panda Sling: scenery, castles, pandas, the sling and the effects. Canvas paths only. */
import { GRAVITY, GROUND, MATERIALS, SLING_H, STEP, WORLD_W, launchSpeed, slingAt, type Ammo, type Body, type Side, type SimEvent } from "./physics";

/** The part of the world on screen: x 0–WORLD_W, y VIEW_TOP–VIEW_TOP + VIEW_H. */
export const VIEW_TOP = -8;
export const VIEW_H = 96;

const TOKENS = [
  "sky-top", "sky-low", "sun", "cloud", "hill-far", "hill", "grass", "grass-edge", "dirt",
  "bamboo", "bamboo-edge", "wood", "wood-edge", "stone", "stone-edge",
  "ink", "fur", "blush", "sling", "sling-edge", "band", "rock", "rock-edge", "spark", "aim",
] as const;
export type SlingColors = Record<(typeof TOKENS)[number], string> & { sides: [string, string]; dark: boolean };

export function readSlingColors(sides: string[]): SlingColors {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim() || "#888";
  return {
    ...(Object.fromEntries(TOKENS.map((t) => [t, v(`--sl-${t}`)])) as Record<(typeof TOKENS)[number], string>),
    sides: [v(`--${sides[0]}`), v(`--${sides[1]}`)],
    dark: document.documentElement.classList.contains("dark"),
  };
}

type Ctx = CanvasRenderingContext2D;

export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  color: string;
  shape: "chip" | "dust" | "star" | "flash";
  born: number;
  life: number;
}

/** What flies about when something happens in the shot, `now` in ms. */
export function puffsFor(e: SimEvent, c: SlingColors, now: number): Puff[] {
  const many = (n: number, make: (i: number) => Partial<Puff> & Pick<Puff, "shape" | "color">): Puff[] =>
    Array.from({ length: n }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const v = 6 + Math.random() * 20;
      return { x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, size: 0.7 + Math.random() * 1.1, spin: (Math.random() - 0.5) * 14, born: now, life: 500 + Math.random() * 500, ...make(i) };
    });
  if (e.kind === "break") return many(9, () => ({ shape: "chip", color: c[e.mat ?? "wood"] }));
  if (e.kind === "ko") return [...many(6, () => ({ shape: "dust", color: c.fur, size: 2 + Math.random() * 2, vy: -4 - Math.random() * 8 })), ...many(6, () => ({ shape: "star", color: c.spark, size: 1.2 + Math.random() }))];
  if (e.kind === "boom") return [...many(1, () => ({ shape: "flash", color: c.spark, size: 15, vx: 0, vy: 0, life: 260 })), ...many(16, (i) => ({ shape: i % 2 ? "star" : "dust", color: i % 2 ? c.spark : c["rock-edge"], size: 1.5 + Math.random() * 2 }))];
  if (e.kind === "split") return many(5, () => ({ shape: "star", color: c.spark, size: 0.9 }));
  if (e.speed > 24) return many(3, () => ({ shape: "dust", color: c.cloud, size: 1 + Math.random(), life: 350 }));
  return [];
}

export function drawPuffs(ctx: Ctx, puffs: Puff[], now: number) {
  for (const p of puffs) {
    const t = (now - p.born) / 1000;
    const k = (now - p.born) / p.life;
    if (k < 0 || k >= 1) continue;
    ctx.save();
    ctx.translate(p.x + p.vx * t, Math.min(GROUND, p.y + p.vy * t + (p.shape === "chip" ? 30 * t * t : 0)));
    ctx.rotate(p.spin * t);
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = p.color;
    if (p.shape === "chip") ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
    else if (p.shape === "star") star(ctx, p.size);
    else disc(ctx, 0, 0, p.size * (p.shape === "flash" ? 0.5 + k : 0.6 + k));
    ctx.restore();
  }
}

export function drawScenery(ctx: Ctx, c: SlingColors) {
  const sky = ctx.createLinearGradient(0, VIEW_TOP, 0, GROUND);
  sky.addColorStop(0, c["sky-top"]);
  sky.addColorStop(1, c["sky-low"]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, VIEW_TOP, WORLD_W, VIEW_H);
  if (c.dark) {
    ctx.fillStyle = c.sun;
    for (let i = 0; i < 40; i++) {
      ctx.globalAlpha = 0.25 + ((i * 7) % 10) / 16;
      disc(ctx, (i * 53.7) % WORLD_W, VIEW_TOP + ((i * 31.3) % 52), 0.18 + (i % 3) * 0.09);
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = c.sun;
  disc(ctx, 75, 9, 5.5);
  if (c.dark) {
    // A crescent moon.
    ctx.fillStyle = c["sky-top"];
    disc(ctx, 77.4, 7.6, 4.8);
  }
  ctx.fillStyle = c.cloud;
  for (const [x, y, s] of [
    [24, 10, 1],
    [52, 22, 0.7],
    [112, 14, 1.1],
  ]) {
    disc(ctx, x, y, 3 * s);
    disc(ctx, x + 4 * s, y - 1.4 * s, 4 * s);
    disc(ctx, x + 8.5 * s, y, 3.1 * s);
    ctx.fillRect(x, y, 8.5 * s, 3.05 * s);
  }
  hill(ctx, c["hill-far"], 60, 7, 0.055, 0.4);
  hill(ctx, c.hill, 69, 5, 0.075, 2.1);
  // Bamboo far behind the gap.
  ctx.strokeStyle = c.hill;
  ctx.lineCap = "round";
  for (const [x, h] of [
    [66, 34],
    [70, 41],
    [79, 38],
    [84, 30],
  ]) {
    ctx.lineWidth = 1.2;
    line(ctx, x, GROUND, x + (x - 75) * 0.12, GROUND - h);
    ctx.lineWidth = 0.8;
    for (let k = 0; k < 4; k++) line(ctx, x + (x - 75) * 0.1, GROUND - h + k * 4, x + (k % 2 ? 4 : -4), GROUND - h + k * 4 + 2);
  }
  ctx.lineCap = "butt";
  ctx.fillStyle = c.dirt;
  ctx.fillRect(0, GROUND, WORLD_W, VIEW_H);
  ctx.fillStyle = c.grass;
  ctx.fillRect(0, GROUND, WORLD_W, 3);
  ctx.fillStyle = c["grass-edge"];
  for (let x = 0; x < WORLD_W; x += 3) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND + 3);
    ctx.lineTo(x + 1.5, GROUND + 4.2);
    ctx.lineTo(x + 3, GROUND + 3);
    ctx.fill();
  }
}

function hill(ctx: Ctx, color: string, y: number, amp: number, freq: number, phase: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, GROUND);
  for (let x = 0; x <= WORLD_W; x += 3) ctx.lineTo(x, y + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3) * amp * 0.3);
  ctx.lineTo(WORLD_W, GROUND);
  ctx.fill();
}

export function drawBody(ctx: Ctx, c: SlingColors, b: Body, look: { x: number; y: number } | null, now: number, ammo?: Ammo) {
  ctx.save();
  ctx.transform(b.c, b.s, -b.s, b.c, b.x, b.y);
  if (b.kind === "block") block(ctx, c, b);
  else if (b.kind === "rock") rock(ctx, c, b.w, ammo ?? "boulder", now);
  else panda(ctx, c, b, look);
  ctx.restore();
}

function block(ctx: Ctx, c: SlingColors, b: Body) {
  const mat = b.mat!;
  const { w, h } = b;
  const tall = h > w;
  ctx.fillStyle = c[`${mat}-edge`];
  ctx.beginPath();
  ctx.roundRect(-w, -h, w * 2, h * 2, 0.7);
  ctx.fill();
  const g = tall ? ctx.createLinearGradient(-w, 0, w, 0) : ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, c[mat]);
  g.addColorStop(0.35, c[mat]);
  g.addColorStop(1, c[`${mat}-edge`]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(-w + 0.35, -h + 0.35, w * 2 - 0.7, h * 2 - 0.7, 0.45);
  ctx.fill();
  ctx.strokeStyle = c[`${mat}-edge`];
  ctx.lineWidth = 0.32;
  const long = tall ? h : w;
  const wide = tall ? w : h;
  /** Draws across or along the block, whichever way it lies. */
  const stroke = (a1: number, t1: number, a2: number, t2: number) => (tall ? line(ctx, t1, a1, t2, a2) : line(ctx, a1, t1, a2, t2));
  if (mat === "bamboo") for (let a = -long + 3; a < long - 1; a += 3.6) stroke(a, -wide, a, wide);
  else if (mat === "wood") {
    ctx.globalAlpha = 0.55;
    stroke(-long + 1, -wide * 0.25, long - 1.6, -wide * 0.32);
    stroke(-long + 2, wide * 0.35, long - 1, wide * 0.3);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 0.6;
    for (let a = -long + 4.4; a < long - 1; a += 4.4) stroke(a, -wide, a, wide);
    ctx.globalAlpha = 1;
  }
  const hurt = 1 - b.hp / MATERIALS[mat].hp;
  if (hurt > 0.3) {
    ctx.strokeStyle = c.ink;
    ctx.globalAlpha = Math.min(0.8, hurt);
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(-w * 0.7, -h * 0.8);
    ctx.lineTo(-w * 0.1, -h * 0.2);
    ctx.lineTo(-w * 0.35, h * 0.15);
    ctx.lineTo(w * 0.4, h * 0.75);
    if (hurt > 0.6) {
      ctx.moveTo(-w * 0.1, -h * 0.2);
      ctx.lineTo(w * 0.7, -h * 0.5);
    }
    ctx.stroke();
  }
}

function panda(ctx: Ctx, c: SlingColors, b: Body, look: { x: number; y: number } | null) {
  const r = b.w;
  ctx.fillStyle = c.ink;
  for (const s of [-1, 1]) disc(ctx, s * r * 0.68, -r * 0.72, r * 0.36);
  disc(ctx, 0, 0, r);
  ctx.fillStyle = c.fur;
  disc(ctx, 0, 0, r * 0.93);
  // Headband in the player's colour.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = c.sides[b.side];
  ctx.fillRect(-r, -r * 0.72, r * 2, r * 0.32);
  ctx.restore();
  // Eyes follow the stone, in the panda's own turned frame.
  let ex = b.side === 0 ? 0.5 : -0.5;
  let ey = -0.2;
  let near = 99;
  if (look) {
    const dx = look.x - b.x;
    const dy = look.y - b.y;
    near = Math.hypot(dx, dy) || 1;
    ex = (dx * b.c + dy * b.s) / near;
    ey = (-dx * b.s + dy * b.c) / near;
  }
  for (const s of [-1, 1]) {
    ctx.fillStyle = c.ink;
    ctx.save();
    ctx.translate(s * r * 0.4, -r * 0.02);
    ctx.rotate(s * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.25, r * 0.31, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = c.fur;
    disc(ctx, s * r * 0.38 + ex * r * 0.07, -r * 0.05 + ey * r * 0.07, r * 0.1);
    ctx.fillStyle = c.blush;
    ctx.globalAlpha = 0.6;
    disc(ctx, s * r * 0.62, r * 0.38, r * 0.14);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = c.ink;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.26, r * 0.13, r * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = r * 0.07;
  if (near < 28) disc(ctx, 0, r * 0.54, r * 0.13);
  else {
    ctx.beginPath();
    if (b.hp < 60) ctx.arc(0, r * 0.68, r * 0.18, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(0, r * 0.38, r * 0.18, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  if (b.hp < 60) {
    // A plaster.
    ctx.fillStyle = c.sling;
    ctx.translate(r * 0.5, -r * 0.2);
    ctx.rotate(0.7);
    ctx.fillRect(-r * 0.28, -r * 0.09, r * 0.56, r * 0.18);
  }
}

function rock(ctx: Ctx, c: SlingColors, r: number, ammo: Ammo, now: number) {
  ctx.fillStyle = c["rock-edge"];
  disc(ctx, 0, 0, r);
  ctx.fillStyle = ammo === "cracker" ? c.band : c.rock;
  disc(ctx, 0, 0, r * 0.84);
  ctx.fillStyle = c.fur;
  ctx.globalAlpha = 0.35;
  disc(ctx, -r * 0.3, -r * 0.32, r * 0.26);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = c["rock-edge"];
  ctx.lineWidth = r * 0.14;
  if (ammo === "triple") {
    for (const a of [0, 2.09, 4.19]) line(ctx, 0, 0, Math.sin(a) * r * 0.84, -Math.cos(a) * r * 0.84);
  } else if (ammo === "cracker") {
    line(ctx, 0, -r * 0.8, r * 0.3, -r * 1.4);
    ctx.fillStyle = c.spark;
    ctx.translate(r * 0.3, -r * 1.45);
    ctx.rotate(now / 90);
    star(ctx, r * 0.45);
  }
}

/** The slingshot; `pull` draws a loaded stone held back along the aim. */
export function drawSling(ctx: Ctx, c: SlingColors, side: Side, pull: { dx: number; dy: number; amount: number; ammo: Ammo } | null, now: number) {
  const at = slingAt(side);
  const base = at.y + SLING_H;
  const px = pull ? at.x - pull.dx * pull.amount * 9 : at.x;
  const py = pull ? at.y - pull.dy * pull.amount * 9 : at.y + 1.5;
  ctx.lineCap = "round";
  const band = (x: number) => {
    ctx.strokeStyle = c.band;
    ctx.lineWidth = 1;
    line(ctx, x, at.y - 0.5, px, py);
  };
  band(at.x + 2.6);
  for (const [color, width] of [
    [c["sling-edge"], 2.5],
    [c.sling, 1.6],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(at.x, base);
    ctx.lineTo(at.x, at.y + 5.5);
    ctx.moveTo(at.x - 2.8, at.y - 1);
    ctx.quadraticCurveTo(at.x - 2.6, at.y + 4.5, at.x, at.y + 5.5);
    ctx.quadraticCurveTo(at.x + 2.6, at.y + 4.5, at.x + 2.8, at.y - 1);
    ctx.stroke();
  }
  // A knot in the player's colour.
  ctx.strokeStyle = c.sides[side];
  ctx.lineWidth = 1.7;
  line(ctx, at.x - 0.6, at.y + 6.6, at.x + 0.6, at.y + 6.6);
  if (pull) {
    ctx.save();
    ctx.translate(px, py);
    rock(ctx, c, pull.ammo === "boulder" ? 2.5 : 2.2, pull.ammo, now);
    ctx.restore();
  }
  band(at.x - 2.6);
  ctx.lineCap = "butt";
}

/** The first part of the stone's path, as dots. */
export function drawPath(ctx: Ctx, c: SlingColors, side: Side, dx: number, dy: number, power: number) {
  const at = slingAt(side);
  const v = launchSpeed(power);
  let x = at.x;
  let y = at.y;
  const vx = dx * v;
  let vy = dy * v;
  ctx.fillStyle = c.aim;
  for (let i = 1; i <= 75; i++) {
    vy += GRAVITY * STEP;
    x += vx * STEP;
    y += vy * STEP;
    if (y > GROUND) break;
    if (i % 5) continue;
    ctx.globalAlpha = 0.95 - i / 95;
    disc(ctx, x, y, 0.75 - i / 220);
  }
  ctx.globalAlpha = 1;
}

/** An arrow at the top edge while the stone is above the picture. */
export function drawAbove(ctx: Ctx, c: SlingColors, x: number) {
  const cx = Math.max(3, Math.min(WORLD_W - 3, x));
  ctx.fillStyle = c.aim;
  ctx.beginPath();
  ctx.moveTo(cx, VIEW_TOP + 1.5);
  ctx.lineTo(cx + 2, VIEW_TOP + 5);
  ctx.lineTo(cx - 2, VIEW_TOP + 5);
  ctx.fill();
}

function disc(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  ctx.fill();
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function star(ctx: Ctx, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.sin(a) * d, -Math.cos(a) * d);
  }
  ctx.fill();
}
