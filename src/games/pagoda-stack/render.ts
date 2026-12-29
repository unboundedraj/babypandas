/**
 * Pagoda Stack's look: a side view of the tower on a stone plinth among
 * misty hills. Each storey has red lacquered pillars, lattice panels and a
 * tiled roof with upturned eaves and little lanterns; roof colours cycle.
 * The camera rises with the tower and the sky turns from day to sunset to a
 * starry night. Broken-off pieces tumble away. Browser only; colours from
 * `--ps2-*` tokens.
 */
import { FLOOR_H, W, type State, type StackEvent } from "./engine";

export const VIEW_H = 600;
const GROUND_Y = VIEW_H - 64;

export interface Palette {
  roofs: string[];
  pillar: string;
  wall: string;
  lattice: string;
  stone: string;
  stoneDark: string;
  gold: string;
  ink: string;
  hill: string;
  hillFar: string;
  grass: string;
  glow: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--ps2-${n}`).trim() || f;
  return {
    roofs: [v("roof-1", "#3f8f6b"), v("roof-2", "#c8452f"), v("roof-3", "#3a4a8c"), v("roof-4", "#d8a23a"), v("roof-5", "#8a3f6b"), v("roof-6", "#2f7f86")],
    pillar: v("pillar", "#b8352a"),
    wall: v("wall", "#f3e6cc"),
    lattice: v("lattice", "#7a4a2a"),
    stone: v("stone", "#a9a39a"),
    stoneDark: v("stone-dark", "#77716a"),
    gold: v("gold", "#f2c14e"),
    ink: v("ink", "#1f1d26"),
    hill: v("hill", "#7fa37a"),
    hillFar: v("hill-far", "#a9c2b0"),
    grass: v("grass", "#6f9a4a"),
    glow: v("glow", "#ffcf73"),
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
  return [128, 128, 128];
}
const alpha = (c: string, a: number) => {
  const [r, g, b] = rgb(c);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};
const mix = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(", ")})`;
};

/** Sky colours by height: day, sunset, dusk, night. */
const SKY: [number, string, string][] = [
  [0, "#8cc6ea", "#e6f2f2"],
  [1400, "#e58a5e", "#fbd7a2"],
  [2600, "#5b4a8c", "#d78a8a"],
  [3800, "#0d1430", "#2b3566"],
];
export function skyAt(height: number): { top: string; bottom: string; night: number } {
  let i = 0;
  while (i < SKY.length - 2 && height > SKY[i + 1][0]) i++;
  const [h0, t0, b0] = SKY[i];
  const [h1, t1, b1] = SKY[i + 1];
  const k = Math.max(0, Math.min(1, (height - h0) / (h1 - h0)));
  return { top: mix(t0, t1, k), bottom: mix(b0, b1, k), night: Math.max(0, Math.min(1, (height - 2600) / 1200)) };
}

type Piece = { x: number; y: number; w: number; hue: number; vx: number; vy: number; rot: number; vr: number; life: number };
type Popup = { text: string; x: number; y: number; life: number };
type Ring = { x: number; y: number; w: number; life: number };

export class Effects {
  pieces: Piece[] = [];
  popups: Popup[] = [];
  rings: Ring[] = [];
  shake = 0;
  consume(events: StackEvent[], s: State, motion: boolean) {
    for (const e of events) {
      if (e.type === "cut" || e.type === "miss")
        this.pieces.push({ x: e.x, y: e.y, w: e.w, hue: e.hue, vx: e.type === "cut" ? e.dir * 40 : 0, vy: 0, rot: 0, vr: e.type === "cut" ? e.dir * 1.6 : 0.6, life: 0 });
      if (e.type === "place" && e.perfect) {
        const f = s.floors[e.floor];
        this.rings.push({ x: f.x, y: e.floor * FLOOR_H, w: f.w, life: 0 });
        this.popups.push({ text: e.streak >= 3 ? `Perfect ×${e.streak}` : "Perfect", x: f.x + f.w / 2, y: (e.floor + 1) * FLOOR_H + 14, life: 0 });
      }
      if (e.type === "grow") {
        const f = s.floors[s.floors.length - 1];
        this.popups.push({ text: "Wider", x: f.x + f.w / 2, y: s.floors.length * FLOOR_H + 34, life: 0.1 });
      }
      if (e.type === "miss" && motion) this.shake = 0.35;
    }
  }
  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.pieces) {
      p.life += dt;
      p.vy -= 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.pieces = this.pieces.filter((p) => p.life < 3);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 1.1);
    for (const r of this.rings) r.life += dt;
    this.rings = this.rings.filter((r) => r.life < 0.5);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  camY = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(W * k);
    this.canvas.height = Math.round(VIEW_H * k);
  }

  /** One storey: walls with pillars and lattice, then the roof with upturned eaves. `y` is its bottom (world units up). */
  private storey(g: CanvasRenderingContext2D, x: number, y: number, w: number, hue: number, pal: Palette, night: number, top: boolean) {
    const sy = (wy: number) => GROUND_Y - (wy - this.camY);
    const base = sy(y);
    const wallH = 19;
    const roofH = FLOOR_H - wallH;
    const inset = Math.min(8, w * 0.08);
    // Walls.
    g.fillStyle = mix(pal.wall, pal.ink, night * 0.35);
    g.fillRect(x + inset, base - wallH, w - inset * 2, wallH);
    // Lattice panels (lit from inside at night).
    const bays = Math.max(1, Math.round((w - inset * 2) / 26));
    const bw = (w - inset * 2) / bays;
    for (let i = 0; i < bays; i++) {
      const bx = x + inset + i * bw;
      g.fillStyle = night > 0.05 ? alpha(pal.glow, 0.35 + night * 0.5) : alpha(pal.lattice, 0.16);
      g.fillRect(bx + 3.5, base - wallH + 4, bw - 7, wallH - 7);
      g.strokeStyle = alpha(pal.lattice, 0.8);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(bx + bw / 2, base - wallH + 4);
      g.lineTo(bx + bw / 2, base - 3);
      g.moveTo(bx + 3.5, base - wallH / 2 - 1);
      g.lineTo(bx + bw - 3.5, base - wallH / 2 - 1);
      g.stroke();
      // Pillar.
      g.fillStyle = mix(pal.pillar, pal.ink, night * 0.3);
      g.fillRect(bx - 1.6, base - wallH, 3.2, wallH);
    }
    g.fillStyle = mix(pal.pillar, pal.ink, night * 0.3);
    g.fillRect(x + w - inset - 1.6, base - wallH, 3.2, wallH);
    // Roof: a tiled slope with upturned eaves past the walls.
    const roof = pal.roofs[hue % pal.roofs.length];
    const over = 9;
    const rt = base - wallH - roofH;
    const rb = base - wallH + 1;
    const gr = g.createLinearGradient(0, rt, 0, rb);
    gr.addColorStop(0, mix(roof, "#ffffff", 0.18));
    gr.addColorStop(1, mix(roof, pal.ink, 0.25 + night * 0.25));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - over, rb - 4);
    g.quadraticCurveTo(x - over + 4, rb - 1, x + inset, rb);
    g.lineTo(x + w - inset, rb);
    g.quadraticCurveTo(x + w + over - 4, rb - 1, x + w + over, rb - 4);
    g.quadraticCurveTo(x + w + 2, rb - 6, x + w - 6, rt + 2);
    g.lineTo(x + 6, rt + 2);
    g.quadraticCurveTo(x - 2, rb - 6, x - over, rb - 4);
    g.closePath();
    g.fill();
    g.strokeStyle = alpha(pal.ink, 0.18);
    g.lineWidth = 0.8;
    for (let tx = x + 4; tx < x + w - 4; tx += 6) {
      g.beginPath();
      g.moveTo(tx, rt + 3);
      g.lineTo(tx + (tx - (x + w / 2)) * 0.06, rb - 1);
      g.stroke();
    }
    // Ridge.
    g.fillStyle = mix(roof, pal.ink, 0.45);
    g.fillRect(x + 4, rt, w - 8, 2.6);
    // Lanterns under the eaves.
    for (const lx of [x - over + 3, x + w + over - 3]) {
      g.strokeStyle = alpha(pal.ink, 0.5);
      g.beginPath();
      g.moveTo(lx, rb - 3);
      g.lineTo(lx, rb + 2);
      g.stroke();
      if (night > 0.05) {
        const glow = g.createRadialGradient(lx, rb + 5, 1, lx, rb + 5, 14);
        glow.addColorStop(0, alpha(pal.glow, 0.55 * night));
        glow.addColorStop(1, alpha(pal.glow, 0));
        g.fillStyle = glow;
        g.fillRect(lx - 14, rb - 9, 28, 28);
      }
      g.fillStyle = pal.pillar;
      g.beginPath();
      g.ellipse(lx, rb + 5, 2.6, 3.4, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (top) {
      // A golden finial on the top storey.
      g.fillStyle = pal.gold;
      g.fillRect(x + w / 2 - 1.2, rt - 12, 2.4, 12);
      g.beginPath();
      g.arc(x + w / 2, rt - 13, 3, 0, Math.PI * 2);
      g.fill();
    }
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean, dt: number) {
    const g = this.ctx;
    const k = this.k;
    const height = s.floors.length * FLOOR_H;
    const target = Math.max(0, height - VIEW_H * 0.5);
    this.camY += (target - this.camY) * Math.min(1, dt * 4);
    const sx = fx.shake > 0 ? (Math.random() - 0.5) * 10 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, sx * k, 0);
    const sky = skyAt(this.camY + VIEW_H / 2);
    const gr = g.createLinearGradient(0, 0, 0, VIEW_H);
    gr.addColorStop(0, sky.top);
    gr.addColorStop(1, sky.bottom);
    g.fillStyle = gr;
    g.fillRect(-10, 0, W + 20, VIEW_H);
    if (sky.night > 0) {
      for (let i = 0; i < 90; i++) {
        const tw = moving ? 0.6 + 0.4 * Math.sin(time * (1 + hash(i, 1) * 3) + i) : 1;
        g.fillStyle = alpha("#ffffff", sky.night * tw * (0.3 + hash(i, 2) * 0.7));
        const yy = ((hash(i, 3) * VIEW_H * 2 + this.camY * 0.05) % (VIEW_H * 1.2)) - 20;
        g.fillRect(hash(i, 4) * W, yy, 1.4, 1.4);
      }
      // The moon.
      g.fillStyle = alpha("#f3f1e2", sky.night);
      g.beginPath();
      g.arc(W * 0.78, 80, 16, 0, Math.PI * 2);
      g.fill();
    } else {
      const sunY = 90 + Math.min(1, this.camY / 1400) * 160;
      const glow = g.createRadialGradient(W * 0.8, sunY, 6, W * 0.8, sunY, 80);
      glow.addColorStop(0, alpha("#fff4d0", 0.7));
      glow.addColorStop(1, alpha("#fff4d0", 0));
      g.fillStyle = glow;
      g.fillRect(W * 0.8 - 80, sunY - 80, 160, 160);
      g.fillStyle = "#fff6db";
      g.beginPath();
      g.arc(W * 0.8, sunY, 18, 0, Math.PI * 2);
      g.fill();
    }
    // Clouds drift past as the camera climbs.
    for (let i = 0; i < 7; i++) {
      const wy = 260 + i * 420 + hash(i, 5) * 160;
      const y = GROUND_Y - (wy - this.camY * 0.6);
      if (y < -60 || y > VIEW_H + 40) continue;
      const x = ((hash(i, 6) * (W + 200) + (moving ? time * 8 : 0) * (0.5 + hash(i, 7))) % (W + 200)) - 100;
      g.fillStyle = alpha("#ffffff", 0.75 - sky.night * 0.5);
      for (let j = 0; j < 4; j++) {
        g.beginPath();
        g.ellipse(x + j * 22, y - Math.sin(j * 1.3) * 6, 22, 13, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Hills (parallax) near the ground.
    const hills = (color: string, rate: number, base: number, amp: number, seed: number) => {
      const y0 = GROUND_Y + this.camY * rate;
      if (y0 - base - amp > VIEW_H + 10) return;
      g.fillStyle = mix(color, sky.top, 0.15 + sky.night * 0.4);
      g.beginPath();
      g.moveTo(-10, VIEW_H + 10);
      for (let x = -10; x <= W + 10; x += 10) g.lineTo(x, y0 - base - Math.sin(x / 70 + seed) * amp - Math.sin(x / 23 + seed * 2) * amp * 0.25);
      g.lineTo(W + 10, VIEW_H + 10);
      g.fill();
    };
    hills(pal.hillFar, 0.5, 150, 26, 1);
    hills(pal.hill, 0.8, 70, 18, 3);
    // Ground and plinth.
    const gy = GROUND_Y + this.camY;
    if (gy < VIEW_H + 40) {
      g.fillStyle = mix(pal.grass, pal.ink, sky.night * 0.5);
      g.fillRect(-10, gy, W + 20, VIEW_H);
      const base = s.floors[0];
      for (let st = 0; st < 3; st++) {
        g.fillStyle = mix(st % 2 ? pal.stone : pal.stoneDark, pal.ink, sky.night * 0.4);
        g.fillRect(base.x - 26 + st * 6, gy - 6 + st * 0 + 6 - (3 - st) * 6, base.w + 52 - st * 12, 6);
      }
    }
    // The tower (only storeys on screen).
    const night = sky.night;
    for (let i = 0; i < s.floors.length; i++) {
      const y = i * FLOOR_H;
      const scr = GROUND_Y - (y - this.camY);
      if (scr < -FLOOR_H * 2 || scr - FLOOR_H > VIEW_H + 10) continue;
      const f = s.floors[i];
      if (i === 0) {
        // The base: a stone podium.
        g.fillStyle = mix(pal.stone, pal.ink, night * 0.4);
        g.fillRect(f.x, scr - FLOOR_H, f.w, FLOOR_H);
        g.fillStyle = alpha(pal.ink, 0.15);
        for (let r = 0; r < 3; r++) for (let c = 0; c < f.w / 24; c++) g.fillRect(f.x + c * 24 + (r % 2) * 12, scr - FLOOR_H + r * 11, 1, 11);
        continue;
      }
      this.storey(g, f.x, y, f.w, f.hue, pal, night, i === s.floors.length - 1 && s.phase === "over");
    }
    // The sliding storey, with its shadow on the top.
    if (s.phase === "play") {
      const m = s.moving;
      const y = s.floors.length * FLOOR_H;
      this.storey(g, m.x, y, m.w, m.hue, pal, night, false);
    }
    // Rings for perfect drops.
    for (const r of fx.rings) {
      const f = 1 - r.life / 0.5;
      g.strokeStyle = alpha("#ffffff", 0.8 * f);
      g.lineWidth = 2.5;
      const scr = GROUND_Y - (r.y - this.camY);
      g.strokeRect(r.x - 10 * (1 - f), scr - FLOOR_H - 4 * (1 - f), r.w + 20 * (1 - f), FLOOR_H + 8 * (1 - f));
    }
    // Broken-off pieces.
    for (const p of fx.pieces) {
      const scr = GROUND_Y - (p.y - this.camY);
      g.save();
      g.translate(p.x + p.w / 2, scr - FLOOR_H / 2);
      g.rotate(p.rot);
      g.translate(-(p.x + p.w / 2), -(scr - FLOOR_H / 2));
      g.globalAlpha = Math.max(0, 1 - p.life / 3);
      this.storey(g, p.x, p.y, p.w, p.hue, pal, night, false);
      g.restore();
    }
    // Pop-ups.
    g.textAlign = "center";
    g.font = `900 16px ${pal.font}`;
    for (const p of fx.popups) {
      const scr = GROUND_Y - (p.y - this.camY) - p.life * 26;
      g.globalAlpha = Math.max(0, 1 - p.life / 1.1);
      g.fillStyle = alpha(pal.ink, 0.45);
      g.fillText(p.text, p.x + 1, scr + 1);
      g.fillStyle = pal.gold;
      g.fillText(p.text, p.x, scr);
    }
    g.globalAlpha = 1;
  }
}

export function soundFor(e: StackEvent): "tap" | "beep" | "crack" | "power" | "lose" | null {
  switch (e.type) {
    case "place":
      return e.perfect ? "beep" : "tap";
    case "cut":
      return "crack";
    case "grow":
      return "power";
    case "miss":
      return "lose";
    default:
      return null;
  }
}
