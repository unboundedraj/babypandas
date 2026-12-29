/**
 * Panda Dash's look: a forest path through a bamboo valley, in parallax
 * layers (far ink-wash mountains, misty hills, a near bamboo grove, a
 * textured dirt path), under a sky that turns from day to sunset to night to
 * dawn as the score climbs. The panda runs in side view with a run cycle.
 * Layers and obstacles are baked into offscreen canvases at the screen's
 * pixel density. Browser only. Colours come from `--pd-*` tokens.
 */
import { GROUND, H, PANDA_X, W, score, type DashEvent, type State, type Thing } from "./engine";
import { puddlesAt, sunArc } from "./lighting";

export interface Palette {
  sky: [string, string][];
  sun: string;
  moon: string;
  mist: string;
  far: string;
  mid: string;
  bamboo: [string, string, string];
  leaf: string;
  dirt: [string, string];
  grass: [string, string];
  stone: [string, string];
  moss: string;
  bark: [string, string];
  wood: string;
  crow: [string, string];
  beak: string;
  fur: string;
  furShade: string;
  ink: string;
  blush: string;
  bao: [string, string];
  gold: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pd-${n}`).trim() || f;
  return {
    sky: [
      [v("day-top", "#86c0e8"), v("day-bottom", "#e8f3f5")],
      [v("sunset-top", "#e7845c"), v("sunset-bottom", "#fbd6a0")],
      [v("night-top", "#0c1330"), v("night-bottom", "#2a3462")],
      [v("dawn-top", "#8c88c8"), v("dawn-bottom", "#f6c7b0")],
    ],
    sun: v("sun", "#fff3cf"),
    moon: v("moon", "#eef0e2"),
    mist: v("mist", "#eef0ea"),
    far: v("far", "#9fb0bd"),
    mid: v("mid", "#6f8f7a"),
    bamboo: [v("bamboo-light", "#b8d97c"), v("bamboo", "#78a948"), v("bamboo-dark", "#3f6a24")],
    leaf: v("leaf", "#5e9a3a"),
    dirt: [v("dirt", "#a07a52"), v("dirt-dark", "#6e5034")],
    grass: [v("grass", "#7fb04c"), v("grass-dark", "#4e7d2e")],
    stone: [v("stone", "#9a9a98"), v("stone-dark", "#5f6064")],
    moss: v("moss", "#6f9a42"),
    bark: [v("bark", "#7a5332"), v("bark-dark", "#4a2f1a")],
    wood: v("wood", "#d8b07a"),
    crow: [v("crow", "#2c2c3a"), v("crow-shine", "#5a5f86")],
    beak: v("beak", "#e7a93a"),
    fur: v("fur", "#f9f6ef"),
    furShade: v("fur-shade", "#d2cabd"),
    ink: v("ink", "#1b1a20"),
    blush: v("blush", "#f2a0a8"),
    bao: [v("bao", "#fbf5ea"), v("bao-shade", "#dfd1b8")],
    gold: v("gold", "#f2c14e"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}
function rgb(c: string): [number, number, number] {
  const t = c.trim();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(t);
  if (short) return [parseInt(short[1] + short[1], 16), parseInt(short[2] + short[2], 16), parseInt(short[3] + short[3], 16)];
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
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * k)}, ${Math.round(x[1] + (y[1] - x[1]) * k)}, ${Math.round(x[2] + (y[2] - x[2]) * k)})`;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext("2d")!];
}

/** Where we are in the day: 0..1 over every 700 points (day, sunset, night, dawn). */
export function dayPhase(points: number) {
  return (points / 700) % 1;
}
/** Sky colours and how dark it is (0 day, 1 night) at this point of the day. */
export function skyAt(pal: Palette, t: number): { top: string; bottom: string; night: number } {
  // Day until 0.45, sunset to 0.58, night to 0.88, dawn to 1.
  const stops: [number, number][] = [[0, 0], [0.45, 0], [0.52, 1], [0.62, 2], [0.86, 2], [0.94, 3], [1, 0]];
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, a] = stops[i];
  const [t1, b] = stops[i + 1];
  const k = smooth(t1 > t0 ? (t - t0) / (t1 - t0) : 0);
  const night = (x: number) => (x === 2 ? 1 : x === 1 || x === 3 ? 0.35 : 0);
  return { top: mix(pal.sky[a][0], pal.sky[b][0], k), bottom: mix(pal.sky[a][1], pal.sky[b][1], k), night: night(a) + (night(b) - night(a)) * k };
}

type Puff = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; color: string };
type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  puffs: Puff[] = [];
  popups: Popup[] = [];
  shake = 0;
  consume(events: DashEvent[], pal: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "land" && motion) {
        for (let i = 0; i < 6; i++) this.puffs.push({ x: PANDA_X - 10 + Math.random() * 20, y: GROUND - 2, vx: -80 - Math.random() * 120, vy: -20 - Math.random() * 40, r: 3 + Math.random() * 4, life: 0, max: 0.5, color: pal.dirt[0] });
      }
      if (e.type === "bao") this.popups.push({ x: e.x, y: e.y, text: "+50", life: 0 });
      if (e.type === "crash" && motion) this.shake = 0.35;
    }
  }
  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.puffs) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 10 * dt;
    }
    this.puffs = this.puffs.filter((p) => p.life < p.max);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 0.9);
  }
}

const TILE = W * 2;

/** Materials for the lit renderer, written into its material layer as rgb: roughness, subsurface, class. */
export const MATERIALS = {
  rock: [0.78, 0.03, 0],
  log: [0.7, 0.1, 0],
  stumps: [0.42, 0.42, 0],
  branch: [0.6, 0.75, 0],
  bao: [0.55, 0.8, 0],
  crow: [0.26, 0, 0.55],
  panda: [0.86, 0.5, 0.25],
} as const;
const matColor = (m: readonly number[]) => `rgb(${m.map((v) => Math.round(v * 255)).join(", ")})`;

export type SkyNow = ReturnType<typeof skyAt>;

export class Renderer {
  private ctx: CanvasRenderingContext2D | null;
  private k = 1;
  /** Draw soft blob shadows under things (off when the lit renderer casts real shadows). */
  soft = true;
  private matSprites = new Map<string, HTMLCanvasElement>();
  private baked: Palette | null = null;
  private far: HTMLCanvasElement | null = null;
  private mid: HTMLCanvasElement | null = null;
  private grove: HTMLCanvasElement | null = null;
  private ground: HTMLCanvasElement | null = null;
  private clouds: HTMLCanvasElement[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private grain: CanvasPattern | null = null;

  constructor(private canvas: HTMLCanvasElement | null) {
    this.ctx = canvas ? canvas.getContext("2d") : null;
  }

  /** Sets the pixel density the textures are baked at (the lit renderer sizes its own layers). */
  setScale(k: number) {
    if (Math.abs(k - this.k) < 0.001 && this.baked) return;
    this.k = k;
    this.baked = null;
  }
  /** Bakes the textures if the theme or size changed. */
  prepare(pal: Palette) {
    if (this.baked !== pal) this.bake(pal);
  }

  resize(cssWidth: number) {
    if (!this.canvas) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(W * k);
    this.canvas.height = Math.round(H * k);
    this.baked = null;
  }

  private bake(pal: Palette) {
    this.baked = pal;
    this.sprites.clear();
    this.matSprites.clear();
    const k = this.k;
    // Far mountains: ink-wash ridges fading into mist (tile repeats across).
    this.far = (() => {
      const [c, g] = canvas(TILE * k, 200 * k);
      g.scale(c.width / TILE, k);
      for (let layer = 0; layer < 2; layer++) {
        const base = 70 + layer * 40;
        const ridge = (x: number) => {
          let y = base;
          for (let o = 1; o <= 4; o++) y += Math.sin(((x / TILE) * Math.PI * 2 * (o + 1) + hash(layer, o) * 6.28)) * (34 / o);
          return y;
        };
        const gr = g.createLinearGradient(0, base - 40, 0, 200);
        gr.addColorStop(0, mix(pal.far, pal.mist, layer ? 0.1 : 0.4));
        gr.addColorStop(1, alpha(pal.mist, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(0, 200);
        for (let x = 0; x <= TILE; x += 4) g.lineTo(x, ridge(x));
        g.lineTo(TILE, 200);
        g.fill();
      }
      return c;
    })();
    // Misty hills with bamboo along the tops.
    this.mid = (() => {
      const [c, g] = canvas(TILE * k, 180 * k);
      g.scale(c.width / TILE, k);
      const ridge = (x: number) => 70 + Math.sin((x / TILE) * Math.PI * 6 + 1) * 22 + Math.sin((x / TILE) * Math.PI * 14) * 8;
      const gr = g.createLinearGradient(0, 40, 0, 180);
      gr.addColorStop(0, pal.mid);
      gr.addColorStop(1, alpha(mix(pal.mid, pal.mist, 0.5), 0.2));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, 180);
      for (let x = 0; x <= TILE; x += 4) g.lineTo(x, ridge(x));
      g.lineTo(TILE, 180);
      g.fill();
      g.strokeStyle = mix(pal.mid, pal.ink, 0.25);
      for (let i = 0; i < 140; i++) {
        const x = hash(i, 3) * TILE;
        const top = ridge(x) - 6 - hash(i, 4) * 26;
        g.lineWidth = 1 + hash(i, 5) * 1.5;
        g.beginPath();
        g.moveTo(x, ridge(x) + 6);
        g.lineTo(x + (hash(i, 6) - 0.5) * 3, top);
        g.stroke();
      }
      return c;
    })();
    // A near bamboo grove: lit stalks with nodes and leaves.
    this.grove = (() => {
      const gh = 280;
      const [c, g] = canvas(TILE * k, gh * k);
      g.scale(c.width / TILE, k);
      for (let i = 0; i < 28; i++) {
        const x = hash(i, 11) * TILE;
        const w = 6 + hash(i, 12) * 6;
        const top = hash(i, 13) * 70;
        const shade = 0.55 + hash(i, 14) * 0.35;
        const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
        gr.addColorStop(0, mix(pal.bamboo[2], pal.mist, shade * 0.6));
        gr.addColorStop(0.35, mix(pal.bamboo[0], pal.mist, shade * 0.6));
        gr.addColorStop(1, mix(pal.bamboo[2], pal.mist, shade * 0.6 + 0.05));
        g.fillStyle = gr;
        g.fillRect(x - w / 2, top, w, gh - top);
        g.fillStyle = alpha(pal.ink, 0.12);
        for (let y = top + 24; y < gh; y += 30 + hash(i, y) * 10) g.fillRect(x - w / 2, y, w, 1.6);
        g.fillStyle = mix(pal.leaf, pal.mist, shade * 0.6);
        for (let l = 0; l < 5; l++) {
          const ly = top + 16 + l * 34 + hash(l, i) * 10;
          const dir = (l + i) % 2 ? 1 : -1;
          g.beginPath();
          g.ellipse(x + dir * 12, ly, 14, 3, dir * 0.45, 0, Math.PI * 2);
          g.fill();
        }
      }
      return c;
    })();
    // The path: packed earth with pebbles, a grassy edge with tufts.
    this.ground = (() => {
      const gh = H - GROUND + 10;
      const [c, g] = canvas(TILE * k, gh * k);
      g.scale(c.width / TILE, k);
      const dirt = g.createLinearGradient(0, 0, 0, gh);
      dirt.addColorStop(0, pal.dirt[0]);
      dirt.addColorStop(1, pal.dirt[1]);
      g.fillStyle = dirt;
      g.fillRect(0, 8, TILE, gh);
      for (let i = 0; i < 260; i++) {
        const x = hash(i, 21) * TILE;
        const y = 14 + hash(i, 22) * (gh - 18);
        const r = 0.8 + hash(i, 23) * 2.6;
        g.fillStyle = hash(i, 24) > 0.5 ? alpha(pal.stone[0], 0.8) : alpha(pal.dirt[1], 0.7);
        g.beginPath();
        g.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = alpha(pal.dirt[1], 0.35);
      g.lineWidth = 1;
      for (let i = 0; i < 30; i++) {
        const y = 20 + hash(i, 25) * (gh - 26);
        const x = hash(i, 26) * TILE;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 30 + hash(i) * 60, y + (hash(i, 27) - 0.5) * 2);
        g.stroke();
      }
      const grass = g.createLinearGradient(0, 0, 0, 14);
      grass.addColorStop(0, pal.grass[0]);
      grass.addColorStop(1, pal.grass[1]);
      g.fillStyle = grass;
      g.beginPath();
      g.moveTo(0, 12);
      for (let x = 0; x <= TILE; x += 6) g.lineTo(x, 6 + Math.sin(x * 0.07) * 1.5 + hash(x) * 2);
      g.lineTo(TILE, 12);
      g.fill();
      g.strokeStyle = pal.grass[0];
      for (let i = 0; i < 220; i++) {
        const x = hash(i, 28) * TILE;
        const h = 4 + hash(i, 29) * 8;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, 9);
        g.quadraticCurveTo(x + 1, 9 - h * 0.6, x + 2 + hash(i, 30) * 2, 9 - h);
        g.stroke();
      }
      return c;
    })();
    this.clouds = [0, 1, 2].map((n) => {
      const [c, g] = canvas(160 * k, 60 * k);
      g.scale(k, k);
      for (let i = 0; i < 7; i++) {
        const x = 24 + i * 19 + hash(n, i) * 6;
        const r = 12 + Math.sin(((i + 0.5) / 7) * Math.PI) * 14;
        const gr = g.createRadialGradient(x - 4, 30 - r * 0.4, 2, x, 36, r);
        gr.addColorStop(0, alpha("#ffffff", 0.95));
        gr.addColorStop(0.8, alpha(pal.mist, 0.8));
        gr.addColorStop(1, alpha(pal.mist, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, 38 - r * 0.3, r, 0, Math.PI * 2);
        g.fill();
      }
      return c;
    });
    {
      const [nc, ng] = canvas(96, 96);
      const img = ng.createImageData(96, 96);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(hash(i, 9) * 255);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      ng.putImageData(img, 0, 0);
      this.grain = this.ctx ? this.ctx.createPattern(nc, "repeat") : null;
    }
  }

  /** An obstacle's picture, baked once per kind and size. */
  private sprite(t: Thing, pal: Palette): HTMLCanvasElement {
    const key = `${t.kind}:${t.w}:${t.h}:${t.n}:${this.soft ? 1 : 0}`;
    const hit = this.sprites.get(key);
    if (hit) return hit;
    const k = this.k;
    const pad = 12;
    const [c, g] = canvas((t.w + pad * 2) * k, (t.h + pad * 2 + (t.kind === "branch" ? GROUND : 0)) * k);
    g.scale(k, k);
    g.translate(pad, pad + (t.kind === "branch" ? GROUND : 0));
    const { w, h } = t;
    if (t.kind === "rock") {
      if (this.soft) {
        g.fillStyle = alpha(pal.ink, 0.25);
        g.beginPath();
        g.ellipse(w / 2, h + 1, w * 0.55, 4, 0, 0, Math.PI * 2);
        g.fill();
      }
      const gr = g.createRadialGradient(w * 0.35, h * 0.25, 2, w / 2, h / 2, w * 0.7);
      gr.addColorStop(0, mix(pal.stone[0], "#ffffff", 0.25));
      gr.addColorStop(0.6, pal.stone[0]);
      gr.addColorStop(1, pal.stone[1]);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, h);
      g.bezierCurveTo(-2, h * 0.4, w * 0.2, 0, w * 0.55, 0);
      g.bezierCurveTo(w * 0.9, 0, w + 2, h * 0.5, w, h);
      g.closePath();
      g.fill();
      g.strokeStyle = alpha(pal.stone[1], 0.8);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(w * 0.45, h * 0.15);
      g.lineTo(w * 0.5, h * 0.5);
      g.lineTo(w * 0.62, h * 0.7);
      g.stroke();
      g.fillStyle = alpha(pal.moss, 0.85);
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.arc(w * (0.2 + hash(i, w) * 0.4), h * (0.05 + hash(w, i) * 0.25), 1.6 + hash(i) * 2, 0, Math.PI * 2);
        g.fill();
      }
    } else if (t.kind === "log") {
      if (this.soft) {
        g.fillStyle = alpha(pal.ink, 0.25);
        g.beginPath();
        g.ellipse(w / 2, h + 1, w * 0.52, 4, 0, 0, Math.PI * 2);
        g.fill();
      }
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, mix(pal.bark[0], "#ffffff", 0.15));
      gr.addColorStop(0.5, pal.bark[0]);
      gr.addColorStop(1, pal.bark[1]);
      g.fillStyle = gr;
      g.beginPath();
      g.roundRect(0, 0, w - h * 0.3, h, h / 2);
      g.fill();
      g.strokeStyle = alpha(pal.bark[1], 0.8);
      g.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        const y = 4 + i * (h - 8) / 5;
        g.beginPath();
        g.moveTo(4 + hash(i) * 6, y);
        g.lineTo(w * 0.7 - hash(i, 2) * 10, y + (hash(i, 3) - 0.5) * 3);
        g.stroke();
      }
      // The cut end with rings.
      const cx = w - h * 0.32;
      const end = g.createRadialGradient(cx, h / 2, 1, cx, h / 2, h / 2);
      end.addColorStop(0, mix(pal.wood, "#ffffff", 0.2));
      end.addColorStop(0.85, pal.wood);
      end.addColorStop(1, pal.bark[1]);
      g.fillStyle = end;
      g.beginPath();
      g.ellipse(cx, h / 2, h * 0.32, h / 2, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha(pal.bark[0], 0.5);
      g.lineWidth = 0.8;
      for (const r of [0.2, 0.42, 0.66]) {
        g.beginPath();
        g.ellipse(cx, h / 2, h * 0.32 * r, (h / 2) * r, 0, 0, Math.PI * 2);
        g.stroke();
      }
      // A sprig of leaves.
      g.fillStyle = pal.leaf;
      g.beginPath();
      g.ellipse(w * 0.3, -3, 8, 2.6, -0.4, 0, Math.PI * 2);
      g.fill();
    } else if (t.kind === "stumps") {
      for (let i = 0; i < t.n; i++) {
        const x = i * 24;
        const sh = h - (i % 2) * 8;
        const y = h - sh;
        if (this.soft) {
          g.fillStyle = alpha(pal.ink, 0.22);
          g.beginPath();
          g.ellipse(x + 10, h + 1, 12, 3, 0, 0, Math.PI * 2);
          g.fill();
        }
        const gr = g.createLinearGradient(x, 0, x + 20, 0);
        gr.addColorStop(0, pal.bamboo[2]);
        gr.addColorStop(0.35, pal.bamboo[0]);
        gr.addColorStop(1, pal.bamboo[2]);
        g.fillStyle = gr;
        g.fillRect(x, y + 4, 20, sh - 4);
        g.fillStyle = alpha(pal.ink, 0.25);
        g.fillRect(x, y + sh * 0.5, 20, 2);
        // The slanted cut top, hollow inside.
        g.fillStyle = mix(pal.wood, "#ffffff", 0.2);
        g.beginPath();
        g.moveTo(x, y + 8);
        g.lineTo(x + 20, y);
        g.lineTo(x + 20, y + 5);
        g.lineTo(x, y + 12);
        g.closePath();
        g.fill();
        g.fillStyle = alpha(pal.ink, 0.55);
        g.beginPath();
        g.ellipse(x + 10, y + 5.5, 6, 2.2, -0.38, 0, Math.PI * 2);
        g.fill();
      }
    } else if (t.kind === "branch") {
      // A bough reaching in from the trees above, low enough to duck under.
      const trunk = g.createLinearGradient(w - 24, 0, w, 0);
      trunk.addColorStop(0, pal.bark[1]);
      trunk.addColorStop(0.4, pal.bark[0]);
      trunk.addColorStop(1, pal.bark[1]);
      g.fillStyle = trunk;
      g.fillRect(w - 22, -GROUND - 4, 18, GROUND + h * 0.5);
      g.strokeStyle = pal.bark[1];
      g.lineWidth = 9;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(w - 14, h * 0.35);
      g.quadraticCurveTo(w * 0.5, h * 0.62, 4, h * 0.5);
      g.stroke();
      g.strokeStyle = pal.bark[0];
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(w - 14, h * 0.33);
      g.quadraticCurveTo(w * 0.5, h * 0.58, 6, h * 0.46);
      g.stroke();
      // Leaves hanging down.
      for (let i = 0; i < 14; i++) {
        const x = 6 + (i / 13) * (w - 26);
        const y = h * 0.5 + Math.sin(i) * 3;
        const lg = g.createLinearGradient(x, y, x, y + 18);
        lg.addColorStop(0, mix(pal.leaf, pal.ink, 0.2));
        lg.addColorStop(1, mix(pal.leaf, pal.bamboo[0], 0.4));
        g.fillStyle = lg;
        g.save();
        g.translate(x, y);
        g.rotate(0.3 + (hash(i, w) - 0.5) * 0.6);
        g.beginPath();
        g.ellipse(0, 9, 3.4, 10, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    } else if (t.kind === "bao") {
      const gr = g.createRadialGradient(w * 0.35, h * 0.2, 1, w / 2, h / 2, w * 0.7);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.6, pal.bao[0]);
      gr.addColorStop(1, pal.bao[1]);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, h);
      g.bezierCurveTo(-1, h * 0.2, w * 0.3, 0, w / 2, 0);
      g.bezierCurveTo(w * 0.7, 0, w + 1, h * 0.2, w, h);
      g.quadraticCurveTo(w / 2, h + 3, 0, h);
      g.fill();
      g.strokeStyle = alpha(pal.bao[1], 0.9);
      g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.moveTo(w / 2, 2);
        g.quadraticCurveTo(w / 2 + i * 2.5, h * 0.35, w / 2 + i * 5, h * 0.6);
        g.stroke();
      }
    }
    this.sprites.set(key, c);
    return c;
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    const g = this.ctx;
    if (!g) return;
    this.prepare(pal);
    const k = this.k;
    const sx = fx.shake > 0 ? (Math.random() - 0.5) * 10 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, sx * k, 0);
    const t = dayPhase(score(s));
    const sky = skyAt(pal, t);
    this.paintSky(g, s, pal, sky, t, time, moving);
    this.paintScenery(g, s, pal, sky);
    this.paintGround(g, s, pal, sky, true);
    this.paintThings(g, s, fx, pal, time, moving);
    // Night over the panda's world too, lighter.
    if (sky.night > 0) {
      g.fillStyle = alpha(pal.sky[2][0], sky.night * 0.18);
      g.fillRect(0, GROUND - 10, W, H - GROUND + 10);
    }
    this.paintPopups(g, fx, pal);

    g.setTransform(1, 0, 0, 1, 0, 0);
    const vig = g.createRadialGradient((W * k) / 2, (H * k) / 2, W * k * 0.3, (W * k) / 2, (H * k) / 2, W * k * 0.65);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, alpha(pal.ink, 0.35));
    g.fillStyle = vig;
    g.fillRect(0, 0, W * k, H * k);
    if (this.grain && this.canvas) {
      g.globalAlpha = 0.045;
      g.globalCompositeOperation = "overlay";
      g.fillStyle = this.grain;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    }
  }

  /** A scenery layer that repeats, sliding at `rate` of the running speed. */
  private tile(g: CanvasRenderingContext2D, img: HTMLCanvasElement | null, s: State, rate: number, y: number, h: number) {
    if (!img) return;
    this.repeat(g, img, (s.dist * rate) % TILE, y, h);
  }

  /** Two copies of a repeating texture, meeting on a whole screen pixel so no seam shows. */
  private repeat(g: CanvasRenderingContext2D, img: HTMLCanvasElement, off: number, y: number, h: number) {
    const m = g.getTransform();
    const snap = (x: number) => (Math.round(m.a * x + m.e) - m.e) / m.a;
    const x0 = snap(-off);
    const x1 = snap(TILE - off);
    const x2 = snap(2 * TILE - off);
    g.drawImage(img, x0, y, x1 - x0, h);
    g.drawImage(img, x1, y, x2 - x1, h);
  }

  /** The sky: gradient, stars, the sun or moon, clouds. */
  paintSky(g: CanvasRenderingContext2D, s: State, pal: Palette, sky: SkyNow, t: number, time: number, moving: boolean) {
    const gr = g.createLinearGradient(0, 0, 0, GROUND);
    gr.addColorStop(0, sky.top);
    gr.addColorStop(1, sky.bottom);
    g.fillStyle = gr;
    g.fillRect(-10, 0, W + 20, H);
    if (sky.night > 0.05) {
      for (let i = 0; i < 70; i++) {
        const tw = moving ? 0.6 + 0.4 * Math.sin(time * (1 + hash(i, 2) * 3) + i) : 1;
        g.fillStyle = alpha("#ffffff", sky.night * tw * (0.3 + hash(i, 3) * 0.7));
        g.fillRect(hash(i, 4) * W, hash(i, 5) * GROUND * 0.7, 1.4, 1.4);
      }
    }
    // The sun by day, the moon by night, crossing the sky.
    const p = sunArc(t);
    if (!p.moon) {
      const glow = g.createRadialGradient(p.x, p.y, 6, p.x, p.y, 90);
      glow.addColorStop(0, alpha(pal.sun, 0.6));
      glow.addColorStop(1, alpha(pal.sun, 0));
      g.fillStyle = glow;
      g.fillRect(p.x - 90, p.y - 90, 180, 180);
      g.fillStyle = pal.sun;
      g.beginPath();
      g.arc(p.x, p.y, 20, 0, Math.PI * 2);
      g.fill();
    } else {
      const glow = g.createRadialGradient(p.x, p.y, 4, p.x, p.y, 70);
      glow.addColorStop(0, alpha(pal.moon, 0.35 * sky.night));
      glow.addColorStop(1, alpha(pal.moon, 0));
      g.fillStyle = glow;
      g.fillRect(p.x - 70, p.y - 70, 140, 140);
      g.fillStyle = alpha(pal.moon, Math.max(0.3, sky.night));
      g.beginPath();
      g.arc(p.x, p.y, 15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = alpha(mix(pal.moon, pal.ink, 0.25), 0.3 * sky.night);
      g.beginPath();
      g.arc(p.x - 4, p.y - 3, 3, 0, Math.PI * 2);
      g.arc(p.x + 5, p.y + 4, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 0.85 - sky.night * 0.6;
    for (let i = 0; i < 5; i++) {
      const img = this.clouds[i % this.clouds.length];
      const x = ((hash(i, 7) * (W + 200) - s.dist * 0.08 - (moving ? time * 6 : 0)) % (W + 200) + W + 200) % (W + 200) - 160;
      g.drawImage(img, x, 20 + hash(i, 8) * 80, 160, 60);
    }
    g.globalAlpha = 1;
  }

  /** Mountains, hills, mist and the near bamboo grove, with night falling over them. */
  paintScenery(g: CanvasRenderingContext2D, s: State, pal: Palette, sky: SkyNow) {
    this.tile(g, this.far, s, 0.06, GROUND - 220, 200);
    this.tile(g, this.mid, s, 0.2, GROUND - 160, 180);
    const mist = g.createLinearGradient(0, GROUND - 120, 0, GROUND);
    mist.addColorStop(0, alpha(pal.mist, 0));
    mist.addColorStop(1, alpha(pal.mist, 0.45 - sky.night * 0.25));
    g.fillStyle = mist;
    g.fillRect(0, GROUND - 120, W, 120);
    this.tile(g, this.grove, s, 0.45, GROUND - 270, 280);
    if (sky.night > 0) {
      g.fillStyle = alpha(pal.sky[2][0], sky.night * 0.45);
      g.fillRect(0, 0, W, GROUND);
    }
  }

  /** The path; `puddles` draws simple puddles (the lit renderer draws its own water). */
  paintGround(g: CanvasRenderingContext2D, s: State, pal: Palette, sky: SkyNow, puddles: boolean) {
    if (this.ground) {
      this.repeat(g, this.ground, s.dist % TILE, GROUND - 10, H - GROUND + 10);
    }
    if (!puddles) return;
    for (const pd of puddlesAt(s.dist)) {
      g.fillStyle = alpha(pal.dirt[1], 0.55);
      g.beginPath();
      g.ellipse(pd.x, pd.y + 0.8, pd.rx + 3, pd.ry + 2, 0, 0, Math.PI * 2);
      g.fill();
      const gr = g.createLinearGradient(0, pd.y - pd.ry, 0, pd.y + pd.ry);
      gr.addColorStop(0, mix(sky.bottom, pal.dirt[1], 0.25));
      gr.addColorStop(1, mix(sky.top, pal.dirt[1], 0.45));
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha("#ffffff", 0.45 - sky.night * 0.25);
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(pd.x - pd.rx * 0.15, pd.y - pd.ry * 0.2, pd.rx * 0.55, pd.ry * 0.35, 0, Math.PI * 1.1, Math.PI * 1.7);
      g.stroke();
    }
  }

  private thingY(th: Thing, time: number, moving: boolean) {
    const pad = 12;
    const bob = th.kind === "bao" && moving ? Math.sin(time * 4 + th.id) * 2 : 0;
    return th.y - pad - (th.kind === "branch" ? GROUND : 0) + bob;
  }

  /** Obstacles, buns, dust and the panda. */
  paintThings(g: CanvasRenderingContext2D, s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    const k = this.k;
    for (const th of s.things) {
      if (th.kind === "crow") {
        this.drawCrow(g, th, pal, time, moving);
        continue;
      }
      if (th.kind === "bao" && th.taken) continue;
      const img = this.sprite(th, pal);
      g.drawImage(img, th.x - 12, this.thingY(th, time, moving), img.width / k, img.height / k);
    }
    for (const p of fx.puffs) {
      g.fillStyle = alpha(p.color, 0.5 * (1 - p.life / p.max));
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.fill();
    }
    this.drawPanda(g, s, pal, time, moving);
  }

  /**
   * The material layer for the lit renderer: each thing's silhouette in its
   * material colour (rgb = roughness, subsurface, class). `scratch` is a
   * canvas of the same size, used to tint the crows and the panda.
   */
  paintMaterials(g: CanvasRenderingContext2D, scratch: CanvasRenderingContext2D, s: State, pal: Palette, time: number, moving: boolean) {
    const k = this.k;
    for (const th of s.things) {
      if (th.kind === "crow" || (th.kind === "bao" && th.taken)) continue;
      const img = this.matSprite(th, pal);
      g.drawImage(img, th.x - 12, this.thingY(th, time, moving), img.width / k, img.height / k);
    }
    const tinted = (draw: () => void, m: readonly number[]) => {
      const c = scratch.canvas;
      const tr = g.getTransform();
      scratch.setTransform(1, 0, 0, 1, 0, 0);
      scratch.clearRect(0, 0, c.width, c.height);
      scratch.setTransform(tr);
      draw();
      scratch.setTransform(1, 0, 0, 1, 0, 0);
      scratch.globalCompositeOperation = "source-in";
      scratch.fillStyle = matColor(m);
      scratch.fillRect(0, 0, c.width, c.height);
      scratch.globalCompositeOperation = "source-over";
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(c, 0, 0);
      g.restore();
    };
    if (s.things.some((t) => t.kind === "crow")) {
      tinted(() => {
        for (const th of s.things) if (th.kind === "crow") this.drawCrow(scratch, th, pal, time, moving);
      }, MATERIALS.crow);
    }
    tinted(() => this.drawPanda(scratch, s, pal, time, moving), MATERIALS.panda);
  }

  private matSprite(t: Thing, pal: Palette): HTMLCanvasElement {
    const key = `${t.kind}:${t.w}:${t.h}:${t.n}:${this.soft ? 1 : 0}`;
    const hit = this.matSprites.get(key);
    if (hit) return hit;
    const src = this.sprite(t, pal);
    const [c, g] = canvas(src.width, src.height);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = matColor(MATERIALS[t.kind as Exclude<Thing["kind"], "crow">]);
    g.fillRect(0, 0, c.width, c.height);
    this.matSprites.set(key, c);
    return c;
  }

  /** The "+50" pop-ups. */
  paintPopups(g: CanvasRenderingContext2D, fx: Effects, pal: Palette) {
    g.textAlign = "center";
    g.font = `800 16px ${pal.font}`;
    for (const p of fx.popups) {
      g.globalAlpha = 1 - p.life / 0.9;
      g.fillStyle = alpha(pal.ink, 0.5);
      g.fillText(p.text, p.x + 1, p.y - p.life * 30 + 1);
      g.fillStyle = pal.gold;
      g.fillText(p.text, p.x, p.y - p.life * 30);
    }
    g.globalAlpha = 1;
  }

  private drawCrow(g: CanvasRenderingContext2D, t: Thing, pal: Palette, time: number, moving: boolean) {
    const flap = moving ? Math.sin(time * 14 + t.id) : 0.3;
    g.save();
    g.translate(t.x + t.w / 2, t.y + t.h / 2);
    // Shadow on the path below.
    if (this.soft) {
      g.fillStyle = alpha(pal.ink, 0.15);
      g.beginPath();
      g.ellipse(0, GROUND - t.y - t.h / 2 + 2, 16, 3, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Far wing.
    g.fillStyle = mix(pal.crow[0], pal.ink, 0.3);
    g.beginPath();
    g.moveTo(-2, -2);
    g.quadraticCurveTo(6, -6 - flap * 16, 18, -4 - flap * 18);
    g.quadraticCurveTo(10, 0, 4, 2);
    g.fill();
    // Body with a blue sheen.
    const body = g.createLinearGradient(0, -10, 0, 10);
    body.addColorStop(0, pal.crow[1]);
    body.addColorStop(0.4, pal.crow[0]);
    body.addColorStop(1, mix(pal.crow[0], pal.ink, 0.4));
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(2, 0, 16, 8, -0.05, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(16, -2);
    g.lineTo(26, -6);
    g.lineTo(24, 4);
    g.fill();
    // Head, eye and beak (facing left, towards the panda).
    g.beginPath();
    g.arc(-14, -3, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.beak;
    g.beginPath();
    g.moveTo(-20, -4);
    g.lineTo(-28, -1);
    g.lineTo(-20, 0);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(-16, -5, 1.6, 0, Math.PI * 2);
    g.fill();
    // Near wing.
    g.fillStyle = mix(pal.crow[0], pal.crow[1], 0.3);
    g.beginPath();
    g.moveTo(-4, -2);
    g.quadraticCurveTo(2, -8 - flap * 20, 14, -6 - flap * 22);
    g.quadraticCurveTo(8, 2, 0, 3);
    g.fill();
    g.restore();
  }

  /** The panda in side view: running, jumping or ducking. */
  private drawPanda(g: CanvasRenderingContext2D, s: State, pal: Palette, time: number, moving: boolean) {
    const p = s.panda;
    const duck = p.ducking && !p.air;
    const run = s.phase === "play" && !p.air && moving ? s.dist / 26 : 0;
    const bob = s.phase === "play" && !p.air && moving ? Math.abs(Math.sin(run)) * 3 : 0;
    g.save();
    g.translate(PANDA_X, p.y - bob);
    if (s.phase === "over") g.rotate(-0.25);
    const ink = (cx: number, cy: number, r: number) => {
      const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.4, 0.5, cx, cy, r * 1.2);
      gr.addColorStop(0, mix(pal.ink, "#ffffff", 0.22));
      gr.addColorStop(1, pal.ink);
      return gr;
    };
    const fur = (cx: number, cy: number, rx: number, ry: number) => {
      const gr = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, 1, cx, cy, Math.max(rx, ry) * 1.1);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.6, pal.fur);
      gr.addColorStop(1, pal.furShade);
      return gr;
    };
    const blob = (cx: number, cy: number, rx: number, ry: number, rot: number, style: string | CanvasGradient) => {
      g.fillStyle = style;
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
      g.fill();
    };
    // Ground shadow.
    if (this.soft) {
    g.save();
    g.translate(0, bob + (GROUND - p.y));
    blob(0, 1, duck ? 30 : 22, 4, 0, alpha(pal.ink, Math.max(0.08, 0.28 - (GROUND - p.y) / 600)));
    g.restore();
    }

    if (duck) {
      // Low and long: belly to the ground, head forward.
      const step = Math.sin(run) * 4;
      blob(-14 + step, -6, 6, 5, 0, ink(-14, -6, 6));
      blob(12 - step, -6, 6, 5, 0, ink(12, -6, 6));
      blob(-2, -15, 26, 13, 0, fur(-2, -15, 26, 13));
      blob(-4, -19, 10, 12, 0, ink(-4, -19, 11));
      blob(-26, -18, 4, 4, 0, ink(-26, -18, 4));
      this.head(g, 24, -18, 0.85, pal, ink, fur, blob);
    } else {
      const legA = p.air ? 0.8 : Math.sin(run);
      const legB = p.air ? -0.4 : Math.sin(run + Math.PI);
      // Far legs, then body, then near legs.
      const leg = (x: number, swing: number, far: boolean) => {
        g.save();
        g.translate(x, -20);
        g.rotate(swing * 0.6);
        blob(0, 10, 6, 11, 0, far ? mix(pal.ink, "#000000", 0.3) : ink(0, 10, 8));
        g.restore();
      };
      leg(-10, legB, true);
      leg(10, legA, true);
      blob(-20, -32, 4.5, 4.5, 0, ink(-20, -32, 4.5)); // tail
      blob(0, -30, 19, 15, 0, fur(0, -30, 19, 15));
      blob(-2, -36, 9, 12, 0.3, ink(-2, -36, 10)); // shoulder band
      leg(-8, legA, false);
      leg(12, legB, false);
      // An arm swinging.
      g.save();
      g.translate(8, -34);
      g.rotate(p.air ? -1.2 : Math.sin(run + Math.PI) * 0.8);
      blob(0, 8, 5, 10, 0, ink(0, 8, 8));
      g.restore();
      this.head(g, 16, -48, 1, pal, ink, fur, blob, s.phase === "over");
    }
    g.restore();
  }

  private head(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    pal: Palette,
    ink: (cx: number, cy: number, r: number) => CanvasGradient,
    fur: (cx: number, cy: number, rx: number, ry: number) => CanvasGradient,
    blob: (cx: number, cy: number, rx: number, ry: number, rot: number, style: string | CanvasGradient) => void,
    dazed = false,
  ) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    blob(-8, -12, 5.5, 5.5, 0, ink(-8, -12, 5.5));
    blob(5, -14, 5, 5, 0, ink(5, -14, 5));
    blob(0, 0, 15, 13, 0, fur(0, 0, 15, 13));
    // Snout forward.
    blob(11, 4, 7, 5.5, 0, fur(11, 4, 7, 5.5));
    blob(16.5, 2.5, 2.6, 2, 0, ink(16.5, 2.5, 2.6));
    blob(4, -2, 4.4, 5.6, -0.5, ink(4, -2, 5));
    if (dazed) {
      g.strokeStyle = pal.fur;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(3, -4);
      g.lineTo(6, -1);
      g.moveTo(6, -4);
      g.lineTo(3, -1);
      g.stroke();
    } else {
      blob(5, -2.5, 1.7, 2, 0, "#ffffff");
      blob(5.6, -2.3, 1, 1.3, 0, pal.ink);
    }
    blob(2, 6, 3, 1.8, 0, alpha(pal.blush, 0.6));
    g.restore();
  }
}

export function soundFor(e: DashEvent): "boing" | "munch" | "beep" | "bonk" | null {
  switch (e.type) {
    case "jump":
      return "boing";
    case "bao":
      return "munch";
    case "milestone":
      return "beep";
    case "crash":
      return "bonk";
    default:
      return null;
  }
}
