/**
 * Panda Putt's look: a garden course seen from above. Each green is mown in
 * stripes inside wooden rails; sand has grain, water ripples, slopes show
 * drifting chevrons, bumpers are red lacquer drums with gold rims, and the
 * windmill is a bamboo pole on a hub. A flag waves over the cup and a panda
 * caddie sits by the green and cheers. Static layers are baked per hole.
 * Browser only; colours from `--pg-*` tokens.
 */
import { BALL_R, CUP_R, HOLES, barEnds, type PuttEvent, type State, type Vec } from "./engine";
import type { SoundName } from "@/lib/sound";

export const VIEW_W = 300;
export const VIEW_H = 480;

export interface Palette {
  rough: string;
  roughDark: string;
  green: string;
  greenLight: string;
  rail: string;
  railLight: string;
  railDark: string;
  sand: string;
  sandDark: string;
  water: string;
  waterLight: string;
  slope: string;
  bumper: string;
  gold: string;
  flag: string;
  ink: string;
  fur: string;
  text: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pg-${n}`).trim() || f;
  return {
    rough: v("rough", "#5d8a47"),
    roughDark: v("rough-dark", "#456b35"),
    green: v("green", "#7cc35a"),
    greenLight: v("green-light", "#8fd26c"),
    rail: v("rail", "#a8743f"),
    railLight: v("rail-light", "#d39b5d"),
    railDark: v("rail-dark", "#6b4423"),
    sand: v("sand", "#e8d29a"),
    sandDark: v("sand-dark", "#c9ad6b"),
    water: v("water", "#3f8fc9"),
    waterLight: v("water-light", "#8fd0f2"),
    slope: v("slope", "#5aa244"),
    bumper: v("bumper", "#c8452f"),
    gold: v("gold", "#f2c14e"),
    flag: v("flag", "#e75a8f"),
    ink: v("ink", "#23212a"),
    fur: v("fur", "#fbfaf6"),
    text: v("text", "#ffffff"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}
function rgb(c: string): [number, number, number] {
  const t = c.trim();
  const s = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(t);
  if (s) return [1, 2, 3].map((i) => parseInt(s[i] + s[i], 16)) as [number, number, number];
  const m = /^#([0-9a-f]{6})/i.exec(t);
  if (m) {
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const r = /rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(t);
  return r ? [Number(r[1]), Number(r[2]), Number(r[3])] : [128, 128, 128];
}
const alpha = (c: string, a: number) => `rgba(${rgb(c).join(",")},${a})`;

export class Effects {
  trail: Vec[] = [];
  flashes: { x: number; y: number; r: number; t: number }[] = [];
  splash: { x: number; y: number; t: number } | null = null;
  cheer = 0;
  text: { text: string; t: number } | null = null;

  consume(events: PuttEvent[], s: State, animate: boolean) {
    const h = HOLES[s.hole];
    for (const e of events) {
      if (e.type === "bumper" && animate) {
        let best = h.bumpers[0];
        for (const b of h.bumpers) if (Math.hypot(b.x - s.ball.x, b.y - s.ball.y) < Math.hypot(best.x - s.ball.x, best.y - s.ball.y)) best = b;
        if (best) this.flashes.push({ x: best.x, y: best.y, r: best.r, t: 0.25 });
      } else if (e.type === "water") {
        if (animate) this.splash = { x: s.ball.x, y: s.ball.y, t: 0.7 };
        this.text = { text: "Splash · +1 stroke", t: 1.4 };
        this.trail = [];
      } else if (e.type === "sink") {
        const d = e.strokes - e.par;
        const word = e.strokes === 1 ? "Hole in one" : d <= -3 ? "Albatross" : d === -2 ? "Eagle" : d === -1 ? "Birdie" : d === 0 ? "Par" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : `${e.strokes} strokes`;
        this.text = { text: word, t: 2 };
        this.cheer = 1.6;
        this.trail = [];
      } else if (e.type === "pickup") {
        this.text = { text: "Picked up", t: 1.8 };
        this.trail = [];
      } else if (e.type === "putt") this.trail = [];
    }
  }

  update(dt: number, s: State) {
    if (s.phase === "rolling") {
      this.trail.push({ ...s.ball });
      if (this.trail.length > 18) this.trail.shift();
    } else if (this.trail.length) this.trail.shift();
    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter((f) => f.t > 0);
    if (this.splash) {
      this.splash.t -= dt;
      if (this.splash.t <= 0) this.splash = null;
    }
    this.cheer = Math.max(0, this.cheer - dt);
    if (this.text) {
      this.text.t -= dt;
      if (this.text.t <= 0) this.text = null;
    }
  }
}

export function soundFor(e: PuttEvent): SoundName | null {
  switch (e.type) {
    case "putt":
      return "clink";
    case "wall":
      return e.speed > 80 ? "bonk" : "tap";
    case "bumper":
      return "boing";
    case "water":
      return "swish";
    case "lip":
      return "turn";
    case "sink":
      return e.strokes <= e.par ? "win" : "pop";
    case "pickup":
      return "lose";
    default:
      return null;
  }
}

/** The caddie sits in the rough, outside the green, near the bottom. */
function caddieSpot(h: (typeof HOLES)[number]): Vec {
  const inside = (x: number, y: number) => {
    let c = false;
    const p = h.outline;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) c = !c;
    return c;
  };
  for (const [x, y] of [
    [272, 440],
    [28, 440],
    [272, 70],
    [28, 70],
  ])
    if (!inside(x, y) && !inside(x - 16, y) && !inside(x + 16, y) && !inside(x, y + 18) && !inside(x, y - 20)) return { x, y };
  return { x: 280, y: 465 };
}

export class Renderer {
  private g: CanvasRenderingContext2D;
  private scale = 1;
  private baked: HTMLCanvasElement | null = null;
  private key = "";

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = (cssWidth * dpr) / VIEW_W;
    this.canvas.width = Math.round(VIEW_W * this.scale);
    this.canvas.height = Math.round(VIEW_H * this.scale);
    this.key = "";
  }

  /** Converts a point in CSS pixels to course units. */
  toCourse(cssX: number, cssY: number, cssWidth: number): Vec {
    const k = VIEW_W / cssWidth;
    return { x: cssX * k, y: cssY * k };
  }

  private bake(hole: number, pal: Palette) {
    const key = `${hole}|${JSON.stringify(pal)}|${this.scale}`;
    if (key === this.key) return;
    this.key = key;
    const h = HOLES[hole];
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d")!;
    g.scale(this.scale, this.scale);
    // The rough: grass with darker tufts, stones and bamboo clumps.
    g.fillStyle = pal.rough;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = alpha(hash(i, 1) > 0.5 ? pal.roughDark : "#ffffff", hash(i, 1) > 0.5 ? 0.35 : 0.06);
      const x = hash(i, 2) * VIEW_W;
      const y = hash(i, 3) * VIEW_H;
      g.fillRect(x, y, 1.2, 2.6);
    }
    for (let i = 0; i < 10; i++) {
      const x = hash(i, 11) * VIEW_W;
      const y = hash(i, 12) * VIEW_H;
      const r = 3 + hash(i, 13) * 5;
      g.fillStyle = alpha("#000000", 0.18);
      g.beginPath();
      g.ellipse(x + 1.5, y + 2, r, r * 0.7, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#b4ad9f";
      g.beginPath();
      g.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2);
      g.fill();
    }
    // The green, mown in stripes.
    g.save();
    g.beginPath();
    h.outline.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.shadowColor = alpha("#000000", 0.35);
    g.shadowBlur = 10;
    g.shadowOffsetY = 3;
    g.fillStyle = pal.green;
    g.fill();
    g.shadowColor = "transparent";
    g.clip();
    for (let y = 0; y < VIEW_H; y += 24) {
      g.fillStyle = alpha(pal.greenLight, 0.55);
      g.fillRect(0, y, VIEW_W, 12);
    }
    for (let i = 0; i < 700; i++) {
      g.fillStyle = alpha("#000000", 0.05);
      g.fillRect(hash(i, 21) * VIEW_W, hash(i, 22) * VIEW_H, 1, 1.6);
    }
    // Sand.
    for (const z of h.sand) {
      g.beginPath();
      g.roundRect(z.x, z.y, z.w, z.h, 10);
      g.fillStyle = pal.sand;
      g.fill();
      g.save();
      g.clip();
      for (let i = 0; i < (z.w * z.h) / 18; i++) {
        g.fillStyle = alpha(pal.sandDark, 0.55);
        g.fillRect(z.x + hash(i, z.x) * z.w, z.y + hash(i, z.y) * z.h, 1, 1);
      }
      g.strokeStyle = alpha(pal.sandDark, 0.5);
      g.lineWidth = 0.8;
      for (let k = 6; k < z.h; k += 7) {
        g.beginPath();
        g.moveTo(z.x, z.y + k);
        g.bezierCurveTo(z.x + z.w * 0.33, z.y + k - 3, z.x + z.w * 0.66, z.y + k + 3, z.x + z.w, z.y + k);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = alpha(pal.sandDark, 0.9);
      g.lineWidth = 1.5;
      g.stroke();
    }
    // Slopes: a slightly darker patch.
    for (const z of h.slopes) {
      const grad = g.createLinearGradient(z.x + z.w / 2 - z.dx * z.w / 2, z.y + z.h / 2 - z.dy * z.h / 2, z.x + z.w / 2 + z.dx * z.w / 2, z.y + z.h / 2 + z.dy * z.h / 2);
      grad.addColorStop(0, alpha("#ffffff", 0.1));
      grad.addColorStop(1, alpha(pal.slope, 0.45));
      g.fillStyle = grad;
      g.fillRect(z.x, z.y, z.w, z.h);
    }
    // Water bed.
    for (const w of h.water) {
      g.beginPath();
      g.roundRect(w.x, w.y, w.w, w.h, 12);
      const wg = g.createLinearGradient(0, w.y, 0, w.y + w.h);
      wg.addColorStop(0, pal.water);
      wg.addColorStop(1, alpha(pal.water, 0.85));
      g.fillStyle = wg;
      g.fill();
      g.strokeStyle = alpha("#2b5f86", 0.8);
      g.lineWidth = 2;
      g.stroke();
      // Lily pads.
      for (let i = 0; i < 3; i++) {
        const lx = w.x + 14 + hash(i, w.x) * (w.w - 28);
        const ly = w.y + 12 + hash(i, w.y) * (w.h - 24);
        g.fillStyle = "#4f9a3e";
        g.beginPath();
        g.arc(lx, ly, 6, 0.3, Math.PI * 2 - 0.3);
        g.lineTo(lx, ly);
        g.fill();
      }
    }
    g.restore();
    // Rails.
    const rail = (a: Vec, b: Vec) => {
      g.lineCap = "round";
      g.strokeStyle = pal.railDark;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(a.x, a.y + 1.5);
      g.lineTo(b.x, b.y + 1.5);
      g.stroke();
      g.strokeStyle = pal.rail;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.strokeStyle = alpha(pal.railLight, 0.8);
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(a.x, a.y - 1.2);
      g.lineTo(b.x, b.y - 1.2);
      g.stroke();
    };
    for (let i = 0; i < h.outline.length; i++) rail(h.outline[i], h.outline[(i + 1) % h.outline.length]);
    for (const [a, b] of h.walls) rail(a, b);
    // Tee mat.
    g.fillStyle = alpha("#ffffff", 0.25);
    g.beginPath();
    g.roundRect(h.tee.x - 12, h.tee.y - 8, 24, 16, 4);
    g.fill();
    // The cup.
    g.fillStyle = alpha("#000000", 0.25);
    g.beginPath();
    g.ellipse(h.cup.x, h.cup.y + 1, CUP_R + 2, CUP_R + 1.5, 0, 0, Math.PI * 2);
    g.fill();
    const cg = g.createRadialGradient(h.cup.x, h.cup.y - 2, 1, h.cup.x, h.cup.y, CUP_R);
    cg.addColorStop(0, "#0d0f0c");
    cg.addColorStop(1, "#2a2f27");
    g.fillStyle = cg;
    g.beginPath();
    g.arc(h.cup.x, h.cup.y, CUP_R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = alpha("#ffffff", 0.7);
    g.lineWidth = 1;
    g.stroke();
    this.baked = c;
  }

  private panda(x: number, y: number, cheer: number, t: number, pal: Palette) {
    const g = this.g;
    const hop = cheer > 0 ? Math.abs(Math.sin(t * 14)) * 6 : 0;
    g.save();
    g.translate(x, y - hop);
    g.fillStyle = alpha("#000000", 0.25);
    g.beginPath();
    g.ellipse(0, 14 + hop, 12, 3.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.fur;
    g.beginPath();
    g.ellipse(0, 6, 10, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    const arm = cheer > 0 ? -8 : 4;
    g.beginPath();
    g.ellipse(-9, arm, 3.2, 5, cheer > 0 ? 0.5 : 0, 0, Math.PI * 2);
    g.ellipse(9, arm, 3.2, 5, cheer > 0 ? -0.5 : 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(-7, -12, 3.5, 0, Math.PI * 2);
    g.arc(7, -12, 3.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.fur;
    g.beginPath();
    g.arc(0, -6, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.ellipse(-3.6, -6.5, 2.3, 3, -0.4, 0, Math.PI * 2);
    g.ellipse(3.6, -6.5, 2.3, 3, 0.4, 0, Math.PI * 2);
    g.ellipse(0, -2.5, 1.5, 1, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(-3.3, -7, 0.9, 0, Math.PI * 2);
    g.arc(3.9, -7, 0.9, 0, Math.PI * 2);
    g.fill();
    // A little visor.
    g.fillStyle = pal.flag;
    g.beginPath();
    g.ellipse(0, -13, 8, 2.4, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.restore();
  }

  draw(s: State, fx: Effects, pal: Palette, t: number, animate: boolean, aim: { angle: number; power: number } | null) {
    const h = HOLES[s.hole];
    this.bake(s.hole, pal);
    const g = this.g;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.drawImage(this.baked!, 0, 0, VIEW_W, VIEW_H);

    // Water ripples.
    for (const w of h.water) {
      g.save();
      g.beginPath();
      g.roundRect(w.x, w.y, w.w, w.h, 12);
      g.clip();
      g.strokeStyle = alpha(pal.waterLight, 0.45);
      g.lineWidth = 1.2;
      for (let k = 0; k < 6; k++) {
        const y = w.y + 10 + k * (w.h / 6);
        g.beginPath();
        for (let x = w.x; x <= w.x + w.w; x += 6) {
          const yy = y + Math.sin(x * 0.08 + (animate ? t * 2 : 0) + k) * 1.6;
          if (x === w.x) g.moveTo(x, yy);
          else g.lineTo(x, yy);
        }
        g.stroke();
      }
      g.restore();
    }
    // Slope chevrons drift the way the ground falls.
    for (const z of h.slopes) {
      const len = Math.hypot(z.dx, z.dy) || 1;
      const ux = z.dx / len;
      const uy = z.dy / len;
      const ang = Math.atan2(uy, ux);
      const drift = animate ? (t * 14) % 26 : 0;
      g.save();
      g.beginPath();
      g.rect(z.x, z.y, z.w, z.h);
      g.clip();
      g.strokeStyle = alpha("#ffffff", 0.35);
      g.lineWidth = 2;
      g.lineCap = "round";
      for (let gx = z.x + 13; gx < z.x + z.w; gx += 26)
        for (let gy = z.y + 13; gy < z.y + z.h; gy += 26) {
          const cx = gx + ux * drift;
          const cy = gy + uy * drift;
          g.save();
          g.translate(cx, cy);
          g.rotate(ang);
          g.beginPath();
          g.moveTo(-4, -5);
          g.lineTo(2, 0);
          g.lineTo(-4, 5);
          g.stroke();
          g.restore();
        }
      g.restore();
    }
    // Bumpers.
    for (const b of h.bumpers) {
      const flash = fx.flashes.find((f) => f.x === b.x && f.y === b.y);
      const grow = flash ? 1 + flash.t * 0.6 : 1;
      g.fillStyle = alpha("#000000", 0.28);
      g.beginPath();
      g.ellipse(b.x + 1.5, b.y + 3, b.r, b.r * 0.9, 0, 0, Math.PI * 2);
      g.fill();
      const bg = g.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, 1, b.x, b.y, b.r * grow);
      bg.addColorStop(0, "#ff9a7a");
      bg.addColorStop(0.5, pal.bumper);
      bg.addColorStop(1, "#7a1f14");
      g.fillStyle = bg;
      g.beginPath();
      g.arc(b.x, b.y, b.r * grow, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = pal.gold;
      g.lineWidth = 2.2;
      g.stroke();
      g.fillStyle = alpha(pal.gold, 0.9);
      g.beginPath();
      g.arc(b.x, b.y, b.r * 0.28, 0, Math.PI * 2);
      g.fill();
      if (flash) {
        g.strokeStyle = alpha("#ffffff", flash.t * 3);
        g.lineWidth = 3;
        g.beginPath();
        g.arc(b.x, b.y, b.r * grow + 4, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // The windmill bar.
    const bar = barEnds(h, s.time);
    if (bar && h.bar) {
      const [a, b] = bar;
      g.lineCap = "round";
      g.strokeStyle = alpha("#000000", 0.25);
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(a.x + 2, a.y + 4);
      g.lineTo(b.x + 2, b.y + 4);
      g.stroke();
      const bg = g.createLinearGradient(a.x, a.y, b.x, b.y);
      bg.addColorStop(0, "#7fb24a");
      bg.addColorStop(0.5, "#a9d46a");
      bg.addColorStop(1, "#7fb24a");
      g.strokeStyle = bg;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      // Bamboo nodes.
      g.strokeStyle = "#4f7a2a";
      g.lineWidth = 1.5;
      for (const k of [0.15, 0.32, 0.68, 0.85]) {
        const x = a.x + (b.x - a.x) * k;
        const y = a.y + (b.y - a.y) * k;
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const nl = Math.hypot(nx, ny) || 1;
        g.beginPath();
        g.moveTo(x - (nx / nl) * 3.5, y - (ny / nl) * 3.5);
        g.lineTo(x + (nx / nl) * 3.5, y + (ny / nl) * 3.5);
        g.stroke();
      }
      g.fillStyle = pal.railDark;
      g.beginPath();
      g.arc(h.bar.x, h.bar.y, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = pal.gold;
      g.beginPath();
      g.arc(h.bar.x, h.bar.y, 3, 0, Math.PI * 2);
      g.fill();
    }

    // Aim: a dotted line and an arrow sized by power.
    if (aim && s.phase === "aim") {
      const len = 24 + aim.power * 120;
      const cx = Math.cos(aim.angle);
      const cy = Math.sin(aim.angle);
      const col = aim.power < 0.5 ? "#ffffff" : aim.power < 0.8 ? pal.gold : pal.bumper;
      g.fillStyle = alpha(col, 0.9);
      for (let d = BALL_R + 6; d < len; d += 7) {
        g.beginPath();
        g.arc(s.ball.x + cx * d, s.ball.y + cy * d, 1.6, 0, Math.PI * 2);
        g.fill();
      }
      g.save();
      g.translate(s.ball.x + cx * len, s.ball.y + cy * len);
      g.rotate(aim.angle);
      g.beginPath();
      g.moveTo(5, 0);
      g.lineTo(-4, -4.5);
      g.lineTo(-4, 4.5);
      g.closePath();
      g.fill();
      g.restore();
      // Power ring.
      g.strokeStyle = alpha("#000000", 0.25);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(s.ball.x, s.ball.y, BALL_R + 7, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = col;
      g.beginPath();
      g.arc(s.ball.x, s.ball.y, BALL_R + 7, -Math.PI / 2, -Math.PI / 2 + aim.power * Math.PI * 2);
      g.stroke();
    }

    // The ball, unless it has dropped.
    if (s.phase !== "sunk" && s.phase !== "done") {
      for (let i = 0; i < fx.trail.length; i++) {
        const p = fx.trail[i];
        g.fillStyle = alpha("#ffffff", (i / fx.trail.length) * 0.25);
        g.beginPath();
        g.arc(p.x, p.y, BALL_R * (0.4 + (i / fx.trail.length) * 0.5), 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = alpha("#000000", 0.3);
      g.beginPath();
      g.ellipse(s.ball.x + 1.5, s.ball.y + 2.5, BALL_R, BALL_R * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      const bg = g.createRadialGradient(s.ball.x - 1.8, s.ball.y - 1.8, 0.5, s.ball.x, s.ball.y, BALL_R);
      bg.addColorStop(0, "#ffffff");
      bg.addColorStop(0.7, "#eeeeea");
      bg.addColorStop(1, "#b9b9b2");
      g.fillStyle = bg;
      g.beginPath();
      g.arc(s.ball.x, s.ball.y, BALL_R, 0, Math.PI * 2);
      g.fill();
    }
    // Splash rings.
    if (fx.splash) {
      const k = 1 - fx.splash.t / 0.7;
      g.strokeStyle = alpha("#ffffff", 1 - k);
      g.lineWidth = 2;
      for (const r of [6, 12, 18]) {
        g.beginPath();
        g.arc(fx.splash.x, fx.splash.y, r * (0.4 + k), 0, Math.PI * 2);
        g.stroke();
      }
    }
    // Flag: pole, waving pennant (lifted out while the ball is close).
    const near = s.phase === "rolling" && Math.hypot(s.ball.x - h.cup.x, s.ball.y - h.cup.y) < 40;
    if (!near && s.phase !== "sunk" && s.phase !== "done") {
      g.strokeStyle = alpha("#000000", 0.25);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(h.cup.x, h.cup.y);
      g.lineTo(h.cup.x + 14, h.cup.y + 6);
      g.stroke();
      g.strokeStyle = "#f4f1e8";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(h.cup.x, h.cup.y);
      g.lineTo(h.cup.x, h.cup.y - 34);
      g.stroke();
      const wave = animate ? Math.sin(t * 5) * 2.5 : 0;
      g.fillStyle = pal.flag;
      g.beginPath();
      g.moveTo(h.cup.x + 1, h.cup.y - 34);
      g.quadraticCurveTo(h.cup.x + 10, h.cup.y - 33 + wave, h.cup.x + 19, h.cup.y - 29 + wave);
      g.quadraticCurveTo(h.cup.x + 10, h.cup.y - 26 - wave, h.cup.x + 1, h.cup.y - 23);
      g.closePath();
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(h.cup.x + 8, h.cup.y - 29 + wave * 0.5, 2, 0, Math.PI * 2);
      g.fill();
    }
    const c = caddieSpot(h);
    this.panda(c.x, c.y, animate ? fx.cheer : 0, t, pal);

    // Hole card and call-outs.
    g.textAlign = "left";
    g.textBaseline = "top";
    g.fillStyle = alpha("#000000", 0.35);
    g.beginPath();
    g.roundRect(6, 6, 118, 34, 8);
    g.fill();
    g.fillStyle = pal.text;
    g.font = `900 13px ${pal.font}`;
    g.fillText(`Hole ${s.hole + 1} · Par ${h.par}`, 13, 10);
    g.font = `700 10px ${pal.font}`;
    g.fillStyle = alpha(pal.text, 0.8);
    g.fillText(h.name, 13, 26);
    if (fx.text) {
      const a = Math.min(1, fx.text.t * 2);
      g.globalAlpha = a;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `900 30px ${pal.font}`;
      g.lineWidth = 5;
      g.strokeStyle = alpha("#000000", 0.5);
      g.strokeText(fx.text.text, VIEW_W / 2, VIEW_H * 0.45);
      g.fillStyle = pal.gold;
      g.fillText(fx.text.text, VIEW_W / 2, VIEW_H * 0.45);
      g.globalAlpha = 1;
    }
  }
}
