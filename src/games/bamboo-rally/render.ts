/**
 * Bamboo Rally's look: a top-down view that follows your kart over a big
 * baked world: grass with flowers, trees and bamboo clumps, the track in
 * asphalt with red and white kerbs, a chequered start line. Boost pads glow
 * and pulse. Karts have panda drivers, shadows, skid marks, drift sparks and
 * boost flames. A minimap sits in the corner. Browser only; colours from
 * `--br-*` tokens.
 */
import { pathOf, type Kart, type RallyEvent, type State } from "./engine";

export const VIEW_W = 720;
export const VIEW_H = 450;

export interface Palette {
  grass: [string, string];
  asphalt: string;
  line: string;
  kerb: [string, string];
  tree: string;
  treeDark: string;
  bamboo: string;
  boost: string;
  ink: string;
  fur: string;
  karts: string[];
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--br-${n}`).trim() || f;
  return {
    grass: [v("grass", "#7fbf55"), v("grass-alt", "#76b54d")],
    asphalt: v("asphalt", "#4a4853"),
    line: v("line", "#f2ead2"),
    kerb: [v("kerb", "#e0463c"), v("kerb-alt", "#f8f5ee")],
    tree: v("tree", "#3f8f45"),
    treeDark: v("tree-dark", "#2a6a33"),
    bamboo: v("bamboo", "#8cc04f"),
    boost: v("boost", "#4fd1ff"),
    ink: v("ink", "#1d1b24"),
    fur: v("fur", "#fbfaf5"),
    karts: [v("kart-1", "#e0463c"), v("kart-2", "#f2b33c"), v("kart-3", "#8a5ad6"), v("kart-you", "#3f7fe0")],
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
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
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(", ")})`;
};
function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}

type Mark = { x: number; y: number; a: number; life: number };
type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number };

export class Effects {
  marks: Mark[] = [];
  bits: Bit[] = [];
  shake = 0;
  consume(events: RallyEvent[], s: State, p: Palette, motion: boolean) {
    for (const e of events) {
      if ((e.type === "boost" || e.type === "turbo") && motion) {
        const k = s.karts[e.kart];
        for (let i = 0; i < 8; i++) this.bits.push({ x: k.x, y: k.y, vx: (Math.random() - 0.5) * 120 - k.vx * 0.3, vy: (Math.random() - 0.5) * 120 - k.vy * 0.3, life: 0, max: 0.4, color: p.boost, r: 3 });
      }
      if (e.type === "bump" && motion) this.shake = Math.max(this.shake, 0.12);
    }
  }
  update(dt: number, s: State, p: Palette, motion: boolean) {
    this.shake = Math.max(0, this.shake - dt);
    for (const k of s.karts) {
      const sp = Math.hypot(k.vx, k.vy);
      const side = Math.abs(-k.vx * Math.sin(k.a) + k.vy * Math.cos(k.a));
      if ((k.drift > 0 || side > 60) && sp > 120) {
        this.marks.push({ x: k.x, y: k.y, a: k.a, life: 0 });
        if (this.marks.length > 500) this.marks.shift();
        if (motion && k.drift > 0.7 && Math.random() < 0.6) this.bits.push({ x: k.x - Math.cos(k.a) * 10, y: k.y - Math.sin(k.a) * 10, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0, max: 0.25, color: k.drift > 1.4 ? "#ff8a3d" : p.boost, r: 2 });
      }
      if (k.offTrack && sp > 60 && motion && Math.random() < 0.3) this.bits.push({ x: k.x, y: k.y, vx: -k.vx * 0.2, vy: -k.vy * 0.2, life: 0, max: 0.5, color: "#b89a6a", r: 4 });
    }
    for (const m of this.marks) m.life += dt;
    this.marks = this.marks.filter((m) => m.life < 6);
    for (const b of this.bits) {
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.life < b.max);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private world: HTMLCanvasElement | null = null;
  private worldK = 1;
  private baked: { p: Palette; track: string } | null = null;
  private bounds = { x: 0, y: 0, w: 1, h: 1 };
  camX = 0;
  camY = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / VIEW_W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(VIEW_W * k);
    this.canvas.height = Math.round(VIEW_H * k);
  }

  private bake(s: State, p: Palette) {
    this.baked = { p, track: s.track.id };
    const path = pathOf(s.track);
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (let i = 0; i < path.x.length; i++) {
      x0 = Math.min(x0, path.x[i]);
      y0 = Math.min(y0, path.y[i]);
      x1 = Math.max(x1, path.x[i]);
      y1 = Math.max(y1, path.y[i]);
    }
    const pad = 420;
    this.bounds = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
    const wk = Math.min(1.25, this.k);
    this.worldK = wk;
    const c = document.createElement("canvas");
    c.width = Math.ceil(this.bounds.w * wk);
    c.height = Math.ceil(this.bounds.h * wk);
    const g = c.getContext("2d")!;
    g.scale(wk, wk);
    g.translate(-this.bounds.x, -this.bounds.y);
    // Grass in soft stripes, with tufts and flowers.
    for (let y = this.bounds.y; y < this.bounds.y + this.bounds.h; y += 60) {
      g.fillStyle = p.grass[Math.floor((y - this.bounds.y) / 60) % 2];
      g.fillRect(this.bounds.x, y, this.bounds.w, 60);
    }
    const r = (i: number, j: number) => hash(i + s.track.seed * 101, j);
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = alpha(r(i, 3) > 0.5 ? "#ffffff" : p.ink, 0.08);
      g.fillRect(this.bounds.x + r(i, 1) * this.bounds.w, this.bounds.y + r(i, 2) * this.bounds.h, 2, 4);
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = r(i, 7) > 0.5 ? "#ffffff" : "#f6c2d6";
      g.beginPath();
      g.arc(this.bounds.x + r(i, 5) * this.bounds.w, this.bounds.y + r(i, 6) * this.bounds.h, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    // The track: kerbs, asphalt, centre dashes.
    const trace = () => {
      g.beginPath();
      g.moveTo(path.x[0], path.y[0]);
      for (let i = 1; i < path.x.length; i++) g.lineTo(path.x[i], path.y[i]);
      g.closePath();
    };
    g.lineJoin = "round";
    g.lineCap = "round";
    g.strokeStyle = alpha(p.ink, 0.18);
    g.lineWidth = s.track.width + 28;
    trace();
    g.stroke();
    g.setLineDash([22, 22]);
    g.strokeStyle = p.kerb[0];
    g.lineWidth = s.track.width + 16;
    trace();
    g.stroke();
    g.lineDashOffset = 22;
    g.strokeStyle = p.kerb[1];
    trace();
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = p.asphalt;
    g.lineWidth = s.track.width;
    trace();
    g.stroke();
    g.setLineDash([26, 30]);
    g.strokeStyle = alpha(p.line, 0.7);
    g.lineWidth = 3;
    trace();
    g.stroke();
    g.setLineDash([]);
    // Start line: a chequered band across the track.
    const a = Math.atan2(path.y[1] - path.y[0], path.x[1] - path.x[0]);
    g.save();
    g.translate(path.x[0], path.y[0]);
    g.rotate(a);
    const w = s.track.width;
    for (let i = 0; i < 2; i++) for (let j = 0; j < w / 10; j++) {
      g.fillStyle = (i + j) % 2 ? "#ffffff" : p.ink;
      g.fillRect(-10 + i * 10, -w / 2 + j * 10, 10, 10);
    }
    g.restore();
    // Scenery away from the track: trees and bamboo clumps.
    for (let i = 0; i < 260; i++) {
      const x = this.bounds.x + r(i, 11) * this.bounds.w;
      const y = this.bounds.y + r(i, 12) * this.bounds.h;
      let near = Infinity;
      for (let j = 0; j < path.x.length; j += 6) near = Math.min(near, Math.hypot(path.x[j] - x, path.y[j] - y));
      if (near < s.track.width / 2 + 50) continue;
      if (r(i, 13) < 0.6) {
        const rad = 16 + r(i, 14) * 16;
        g.fillStyle = alpha(p.ink, 0.22);
        g.beginPath();
        g.ellipse(x + 8, y + 10, rad, rad * 0.8, 0, 0, Math.PI * 2);
        g.fill();
        const tg = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 2, x, y, rad);
        tg.addColorStop(0, mix(p.tree, "#ffffff", 0.25));
        tg.addColorStop(1, p.treeDark);
        g.fillStyle = tg;
        g.beginPath();
        g.arc(x, y, rad, 0, Math.PI * 2);
        g.fill();
      } else {
        for (let j = 0; j < 6; j++) {
          const bx = x + Math.cos(j) * 8;
          const by = y + Math.sin(j) * 8;
          g.fillStyle = mix(p.bamboo, "#ffffff", 0.15 * (j % 2));
          g.beginPath();
          g.arc(bx, by, 5, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = mix(p.bamboo, p.ink, 0.35);
          g.beginPath();
          g.arc(bx, by, 2, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    this.world = c;
  }

  private kart(g: CanvasRenderingContext2D, k: Kart, p: Palette, time: number) {
    const color = p.karts[k.id];
    g.save();
    g.translate(k.x, k.y);
    g.fillStyle = alpha(p.ink, 0.3);
    g.beginPath();
    g.ellipse(3, 5, 17, 11, k.a, 0, Math.PI * 2);
    g.fill();
    g.rotate(k.a);
    if (k.boost > 0) {
      const f = 0.7 + Math.sin(time * 40) * 0.3;
      g.fillStyle = alpha("#ffb347", 0.9);
      g.beginPath();
      g.moveTo(-14, -4);
      g.lineTo(-14 - 16 * f, 0);
      g.lineTo(-14, 4);
      g.fill();
      g.fillStyle = alpha(p.boost, 0.8);
      g.beginPath();
      g.moveTo(-14, -2.5);
      g.lineTo(-14 - 9 * f, 0);
      g.lineTo(-14, 2.5);
      g.fill();
    }
    // Wheels.
    g.fillStyle = p.ink;
    for (const [wx, wy] of [
      [-9, -9],
      [-9, 9],
      [8, -9],
      [8, 9],
    ])
      g.fillRect(wx - 3.5, wy - 2.5, 7, 5);
    // Body.
    const body = g.createLinearGradient(0, -8, 0, 8);
    body.addColorStop(0, mix(color, "#ffffff", 0.35));
    body.addColorStop(1, mix(color, p.ink, 0.25));
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-13, -7.5, 26, 15, 6);
    g.fill();
    g.fillStyle = alpha("#ffffff", 0.3);
    g.fillRect(4, -5, 6, 10);
    // Panda driver.
    g.fillStyle = p.ink;
    g.beginPath();
    g.arc(-4, -5, 2.2, 0, Math.PI * 2);
    g.arc(-4, 5, 2.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.fur;
    g.beginPath();
    g.arc(-2, 0, 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.ink;
    g.beginPath();
    g.ellipse(0.5, -1.8, 1.4, 1.1, 0, 0, Math.PI * 2);
    g.ellipse(0.5, 1.8, 1.4, 1.1, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  draw(s: State, fx: Effects, p: Palette, time: number) {
    if (!this.baked || this.baked.p !== p || this.baked.track !== s.track.id) this.bake(s, p);
    const g = this.ctx;
    const me = s.karts[3];
    // Camera leads a little ahead of the kart.
    const tx = me.x + me.vx * 0.35;
    const ty = me.y + me.vy * 0.35;
    this.camX += (tx - this.camX) * 0.12;
    this.camY += (ty - this.camY) * 0.12;
    if (s.phase === "countdown" && s.time === 0) {
      this.camX = tx;
      this.camY = ty;
    }
    const sh = fx.shake > 0 ? (Math.random() - 0.5) * 8 * fx.shake : 0;
    const left = this.camX - VIEW_W / 2 + sh;
    const top = this.camY - VIEW_H / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = p.grass[0];
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.world) {
      const wk = this.worldK;
      g.imageSmoothingEnabled = true;
      g.drawImage(this.world, (left - this.bounds.x) * wk, (top - this.bounds.y) * wk, VIEW_W * wk, VIEW_H * wk, 0, 0, this.canvas.width, this.canvas.height);
    }
    g.setTransform(this.k, 0, 0, this.k, -left * this.k, -top * this.k);
    // Boost pads.
    const path = pathOf(s.track);
    for (const f of s.track.boosts) {
      const along = f * path.length;
      let i = 0;
      while (i < path.x.length - 1 && path.dist[i] < along) i++;
      const j = (i + 1) % path.x.length;
      const a = Math.atan2(path.y[j] - path.y[i], path.x[j] - path.x[i]);
      g.save();
      g.translate(path.x[i], path.y[i]);
      g.rotate(a);
      const pulse = 0.55 + Math.sin(time * 6) * 0.25;
      g.fillStyle = alpha(p.boost, 0.3);
      g.beginPath();
      g.roundRect(-24, -22, 48, 44, 8);
      g.fill();
      g.strokeStyle = alpha(p.boost, pulse + 0.2);
      g.lineWidth = 5;
      g.lineJoin = "round";
      for (const dx of [-12, 2, 16]) {
        g.beginPath();
        g.moveTo(dx - 8, -12);
        g.lineTo(dx, 0);
        g.lineTo(dx - 8, 12);
        g.stroke();
      }
      g.restore();
    }
    // Skid marks.
    for (const m of fx.marks) {
      g.fillStyle = alpha(p.ink, 0.18 * (1 - m.life / 6));
      g.save();
      g.translate(m.x, m.y);
      g.rotate(m.a);
      g.fillRect(-10, -10, 4, 3);
      g.fillRect(-10, 7, 4, 3);
      g.restore();
    }
    for (const k of [...s.karts].sort((a, b) => (a.id === 3 ? 1 : b.id === 3 ? -1 : 0))) this.kart(g, k, p, time);
    for (const b of fx.bits) {
      g.fillStyle = alpha(b.color, 1 - b.life / b.max);
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }
    // Minimap.
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    const mw = 130;
    const scale = mw / this.bounds.w;
    const mh = this.bounds.h * scale;
    const mx = VIEW_W - mw - 10;
    const my = 10;
    g.fillStyle = alpha(p.ink, 0.35);
    g.beginPath();
    g.roundRect(mx - 4, my - 4, mw + 8, mh + 8, 10);
    g.fill();
    g.strokeStyle = alpha("#ffffff", 0.75);
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < path.x.length; i += 4) {
      const x = mx + (path.x[i] - this.bounds.x) * scale;
      const y = my + (path.y[i] - this.bounds.y) * scale;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.stroke();
    for (const k of s.karts) {
      g.fillStyle = p.karts[k.id];
      g.beginPath();
      g.arc(mx + (k.x - this.bounds.x) * scale, my + (k.y - this.bounds.y) * scale, k.id === 3 ? 4.5 : 3.5, 0, Math.PI * 2);
      g.fill();
    }
    // Countdown.
    if (s.phase === "countdown") {
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `900 90px ${p.font}`;
      const n = Math.ceil(s.countdown);
      g.fillStyle = alpha(p.ink, 0.4);
      g.fillText(String(n), VIEW_W / 2 + 3, VIEW_H / 2 + 3);
      g.fillStyle = "#ffffff";
      g.fillText(String(n), VIEW_W / 2, VIEW_H / 2);
    }
  }
}

export function soundFor(e: RallyEvent): "beep" | "power" | "win" | "bonk" | "swish" | null {
  switch (e.type) {
    case "go":
      return "beep";
    case "boost":
    case "turbo":
      return e.kart === 3 ? "power" : null;
    case "lap":
      return e.kart === 3 ? "swish" : null;
    case "finish":
      return e.kart === 3 ? "win" : null;
    case "bump":
      return "bonk";
  }
}
