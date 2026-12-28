/**
 * Panda Jump's look: a misty valley in the style of an ink-wash painting,
 * soft clouds, bamboo poles with fibres and nodes, and a shaded panda. Every
 * texture is baked once into an offscreen canvas at the screen's pixel
 * density, then drawn each frame. Browser only (canvas). Colours come from
 * `--pj-*` tokens.
 */
import { H, PANDA_H, POLE_H, PX_PER_M, W, type JumpEvent, type Pole, type State } from "./engine";

export interface Palette {
  /** Sky (top, bottom) at dawn, day, golden hour, dusk and night. */
  sky: [string, string][];
  mist: string;
  mountains: [string, string, string, string];
  grass: string;
  bamboo: [string, string, string];
  dry: [string, string, string];
  leaf: string;
  rope: string;
  cloud: string;
  cloudShade: string;
  fur: string;
  furShade: string;
  ink: string;
  blush: string;
  hornet: string;
  bao: string;
  sun: string;
  moon: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pj-${n}`).trim() || f;
  return {
    sky: [
      [v("dawn-top", "#f6c9a8"), v("dawn-bottom", "#fbeee0")],
      [v("day-top", "#8ec3e6"), v("day-bottom", "#e6f2f6")],
      [v("gold-top", "#e9a86b"), v("gold-bottom", "#f9dcb4")],
      [v("dusk-top", "#4b4a86"), v("dusk-bottom", "#c99aa8")],
      [v("night-top", "#0d1430"), v("night-bottom", "#26305a")],
    ],
    mist: v("mist", "#f4f1ea"),
    mountains: [v("mountain-1", "#b9c3c9"), v("mountain-2", "#8d9ca6"), v("mountain-3", "#5f7480"), v("mountain-4", "#3c5054")],
    grass: v("grass", "#5d7d47"),
    bamboo: [v("bamboo-light", "#b7d97a"), v("bamboo", "#7fae46"), v("bamboo-dark", "#476b26")],
    dry: [v("dry-light", "#e8d39a"), v("dry", "#c7a463"), v("dry-dark", "#8a6a35")],
    leaf: v("leaf", "#5f9a3a"),
    rope: v("rope", "#a8865a"),
    cloud: v("cloud", "#ffffff"),
    cloudShade: v("cloud-shade", "#c9d3df"),
    fur: v("fur", "#fbf9f3"),
    furShade: v("fur-shade", "#d8d1c4"),
    ink: v("ink", "#1d1a20"),
    blush: v("blush", "#f2a0a8"),
    hornet: v("hornet", "#e9a92c"),
    bao: v("bao", "#f6efe2"),
    sun: v("sun", "#fff1cf"),
    moon: v("moon", "#f3f1e4"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

// ------------------------------------------------------------------ helpers

/** A repeatable 0..1 value from integers, for scenery that never flickers. */
function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}

function hexToRgb(c: string): [number, number, number] {
  // CSS tools may shorten #ffffff to #fff.
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c.trim());
  if (short) return [parseInt(short[1] + short[1], 16), parseInt(short[2] + short[2], 16), parseInt(short[3] + short[3], 16)];
  const m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(c.trim());
  if (!m) {
    const r = /rgba?\(([^)]+)\)/i.exec(c);
    if (r) {
      const [a, b, d] = r[1].split(/[\s,/]+/).map(Number);
      return [a, b, d];
    }
    return [128, 128, 128];
  }
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function mix(a: string, b: string, t: number) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * k)}, ${Math.round(x[1] + (y[1] - x[1]) * k)}, ${Math.round(x[2] + (y[2] - x[2]) * k)})`;
}
function alpha(c: string, a: number) {
  const [r, g, b] = hexToRgb(c);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
const smooth = (t: number) => t * t * (3 - 2 * t);

/** The sky at this height: blends through dawn, day, golden hour, dusk and night. */
export function skyAt(pal: Palette, m: number): [string, string] {
  const stops = [0, 250, 650, 1050, 1450];
  let i = 0;
  while (i < stops.length - 2 && m > stops[i + 1]) i++;
  const t = smooth(Math.max(0, Math.min(1, (m - stops[i]) / (stops[i + 1] - stops[i]))));
  return [mix(pal.sky[i][0], pal.sky[i + 1][0], t), mix(pal.sky[i][1], pal.sky[i + 1][1], t)];
}
/** 0 by day, 1 at night. */
const nightAt = (m: number) => smooth(Math.max(0, Math.min(1, (m - 1050) / 400)));

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext("2d")!];
}

// ------------------------------------------------------------------ effects

type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: "leaf" | "dust" | "spark" | "shard"; spin: number; a: number };
type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  particles: Particle[] = [];
  popups: Popup[] = [];
  shake = 0;

  consume(events: JumpEvent[], pal: Palette, motion: boolean) {
    const burst = (x: number, y: number, n: number, kind: Particle["kind"], color: string, speed: number, up = 0) => {
      if (!motion) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + up, life: 0, max: 0.5 + Math.random() * 0.6, size: 2 + Math.random() * 3, color, kind, spin: (Math.random() - 0.5) * 10, a });
      }
    };
    for (const e of events) {
      switch (e.type) {
        case "bounce":
          burst(e.x, e.y + POLE_H / 2, e.kind === "cloud" ? 6 : 3, e.kind === "cloud" ? "dust" : "leaf", e.kind === "cloud" ? pal.cloud : pal.leaf, 90, 60);
          break;
        case "spring":
          burst(e.x, e.y + POLE_H, 12, "leaf", pal.leaf, 220, 120);
          break;
        case "crack":
          burst(e.x, e.y, 10, "shard", pal.dry[1], 160, 40);
          break;
        case "copter":
          burst(e.x, e.y + 20, 10, "spark", pal.sun, 180, 80);
          break;
        case "bao":
          burst(e.x, e.y, 8, "spark", pal.sun, 120, 40);
          this.popups.push({ x: e.x, y: e.y + 20, text: "+25", life: 0 });
          break;
        case "stomp":
          burst(e.x, e.y, 12, "spark", pal.hornet, 200, 0);
          this.popups.push({ x: e.x, y: e.y + 20, text: "+50", life: 0 });
          break;
        case "sting":
          if (motion) this.shake = 0.35;
          burst(e.x, e.y, 10, "spark", pal.hornet, 160, 0);
          break;
        default:
          break;
      }
    }
  }

  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= (p.kind === "dust" ? 40 : 420) * dt;
      p.vx *= 1 - 1.5 * dt;
      p.a += p.spin * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 0.9);
  }
}

// ------------------------------------------------------------------ renderer

const MOUNTAIN_H = 300;
/** Parallax rates for the four mountain ranges, far to near. */
const RANGE_RATES = [0.05, 0.1, 0.17, 0.28];
const CLOUD_CELL = 240;
/** The panda is drawn a little larger than its hit box, for presence. */
const PANDA_SCALE = 1.15;

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  /** Device pixels per field unit. */
  private k = 1;
  private baked: Palette | null = null;
  private ranges: HTMLCanvasElement[] = [];
  private ground: HTMLCanvasElement | null = null;
  private clouds: HTMLCanvasElement[] = [];
  private pillars: HTMLCanvasElement[] = [];
  private grain: CanvasPattern | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private poleCache = new Map<string, HTMLCanvasElement>();
  private pandaCache = new Map<string, HTMLCanvasElement>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(W * k);
    this.canvas.height = Math.round(H * k);
    this.baked = null;
  }

  /** A CSS x position on the canvas to a field x. */
  toField(cssX: number) {
    const css = this.canvas.clientWidth || W;
    return (cssX / css) * W;
  }

  // -------------------------------------------------------------- baking

  private bake(pal: Palette) {
    this.baked = pal;
    this.poleCache.clear();
    this.pandaCache.clear();
    const k = this.k;
    // Four mountain ranges, far and pale to near and dark, with mist at their feet.
    this.ranges = pal.mountains.map((color, i) => {
      const [c, g] = canvas(W * k, MOUNTAIN_H * k);
      g.scale(k, k);
      const base = MOUNTAIN_H * (0.25 + i * 0.12);
      const ridge = (x: number) => {
        let y = base;
        for (let o = 1; o <= 5; o++) {
          const f = (0.006 + i * 0.002) * o * 1.7;
          y += Math.sin(x * f + hash(i, o) * 6.28) * (46 / o) * (1 - i * 0.12);
        }
        // Sharper peaks on the far ranges.
        y -= Math.max(0, Math.sin(x * 0.011 + i * 2)) ** 3 * (60 - i * 12);
        return y;
      };
      const grad = g.createLinearGradient(0, base - 80, 0, MOUNTAIN_H);
      grad.addColorStop(0, color);
      grad.addColorStop(0.55, mix(color, pal.mist, 0.35));
      grad.addColorStop(1, alpha(pal.mist, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, MOUNTAIN_H);
      for (let x = 0; x <= W; x += 3) g.lineTo(x, ridge(x));
      g.lineTo(W, MOUNTAIN_H);
      g.closePath();
      g.fill();
      // Brush texture: faint strokes along the slopes.
      g.globalAlpha = 0.12;
      g.strokeStyle = mix(color, pal.ink, 0.35);
      g.lineWidth = 0.8;
      for (let n = 0; n < 70; n++) {
        const x = hash(i * 31, n) * W;
        const y = ridge(x) + 6 + hash(n, i) * 50;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 8, y + 6, x + 14 + hash(n) * 16, y + 14);
        g.stroke();
      }
      g.globalAlpha = 1;
      // Pine and bamboo silhouettes on the nearer ridges; a pagoda on the second.
      if (i >= 2) {
        g.fillStyle = mix(color, pal.ink, 0.2);
        for (let n = 0; n < 26; n++) {
          const x = hash(n, i * 7) * W;
          const y = ridge(x) + 2;
          const h = 8 + hash(n, 3) * (i === 3 ? 22 : 12);
          g.beginPath();
          g.moveTo(x, y - h);
          g.lineTo(x - h * 0.28, y);
          g.lineTo(x + h * 0.28, y);
          g.closePath();
          g.fill();
        }
      }
      if (i === 1) {
        const px = W * 0.72;
        const py = ridge(px) + 2;
        g.fillStyle = mix(color, pal.ink, 0.25);
        for (let t = 0; t < 4; t++) {
          const y = py - t * 9;
          const w = 22 - t * 4;
          g.fillRect(px - w * 0.32, y - 7, w * 0.64, 7);
          g.beginPath();
          g.moveTo(px - w / 2 - 3, y - 6);
          g.quadraticCurveTo(px, y - 11, px + w / 2 + 3, y - 6);
          g.lineTo(px + w / 2 - 2, y - 8);
          g.quadraticCurveTo(px, y - 13, px - w / 2 + 2, y - 8);
          g.closePath();
          g.fill();
        }
        g.fillRect(px - 0.6, py - 46, 1.2, 10);
      }
      // Mist band.
      const mist = g.createLinearGradient(0, MOUNTAIN_H * 0.55, 0, MOUNTAIN_H);
      mist.addColorStop(0, alpha(pal.mist, 0));
      mist.addColorStop(1, alpha(pal.mist, 0.85));
      g.fillStyle = mist;
      g.fillRect(0, 0, W, MOUNTAIN_H);
      return c;
    });

    // The valley floor where the climb starts: grass and a grove of bamboo.
    {
      const gh = 220;
      const [c, g] = canvas(W * k, gh * k);
      g.scale(k, k);
      for (let n = 0; n < 34; n++) {
        const x = hash(n, 91) * W;
        const w = 5 + hash(n, 2) * 6;
        const top = 10 + hash(n, 5) * 120;
        const shade = hash(n, 9);
        const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
        gr.addColorStop(0, mix(pal.bamboo[2], pal.mist, 0.5 + shade * 0.3));
        gr.addColorStop(0.4, mix(pal.bamboo[1], pal.mist, 0.4 + shade * 0.3));
        gr.addColorStop(1, mix(pal.bamboo[2], pal.mist, 0.55 + shade * 0.3));
        g.fillStyle = gr;
        g.fillRect(x - w / 2, top, w, gh - top);
        g.fillStyle = alpha(pal.ink, 0.12);
        for (let y = top + 18; y < gh; y += 22 + hash(n, y) * 6) g.fillRect(x - w / 2, y, w, 1.4);
        // Leaves.
        g.fillStyle = mix(pal.leaf, pal.mist, 0.45 + shade * 0.3);
        for (let l = 0; l < 4; l++) {
          const ly = top + 8 + l * 26;
          const dir = l % 2 ? 1 : -1;
          g.beginPath();
          g.ellipse(x + dir * 9, ly, 10, 2.4, dir * 0.5, 0, Math.PI * 2);
          g.fill();
        }
      }
      const grass = g.createLinearGradient(0, gh - 46, 0, gh);
      grass.addColorStop(0, alpha(pal.grass, 0));
      grass.addColorStop(0.4, pal.grass);
      grass.addColorStop(1, mix(pal.grass, pal.ink, 0.4));
      g.fillStyle = grass;
      g.fillRect(0, gh - 46, W, 46);
      g.strokeStyle = mix(pal.grass, pal.bamboo[0], 0.4);
      g.lineWidth = 1;
      for (let n = 0; n < 160; n++) {
        const x = hash(n, 17) * W;
        g.beginPath();
        g.moveTo(x, gh);
        g.quadraticCurveTo(x + 2, gh - 8, x + 3 + hash(n) * 4, gh - 14 - hash(n, 4) * 10);
        g.stroke();
      }
      this.ground = c;
    }

    // Soft clouds: a shaded base, then bright puffs lit from above.
    this.clouds = [0, 1, 2, 3, 4].map((n) => {
      const cw = 190;
      const ch = 90;
      const [c, g] = canvas(cw * k, ch * k);
      g.scale(k, k);
      const puffs = 6 + Math.floor(hash(n, 1) * 4);
      const list = Array.from({ length: puffs }, (_, i) => {
        const x = 30 + (i / (puffs - 1)) * (cw - 60) + (hash(n, i) - 0.5) * 14;
        const r = 14 + hash(i, n) * 8 + 14 * Math.sin(((i + 0.5) / puffs) * Math.PI);
        const y = ch * 0.64 - r * 0.45 + (hash(n + 3, i) - 0.5) * 6;
        return { x, y, r };
      });
      // A flat, softly shaded underside.
      const base = g.createLinearGradient(0, ch * 0.5, 0, ch * 0.82);
      base.addColorStop(0, alpha(pal.cloudShade, 0));
      base.addColorStop(1, alpha(pal.cloudShade, 0.55));
      g.fillStyle = base;
      g.beginPath();
      g.ellipse(cw / 2, ch * 0.7, cw * 0.42, ch * 0.13, 0, 0, Math.PI * 2);
      g.fill();
      for (const { x, y, r } of list) {
        const gr = g.createRadialGradient(x - r * 0.25, y - r * 0.35, r * 0.15, x, y, r);
        gr.addColorStop(0, alpha(pal.cloud, 1));
        gr.addColorStop(0.62, alpha(mix(pal.cloud, pal.cloudShade, 0.25), 0.98));
        gr.addColorStop(0.85, alpha(mix(pal.cloud, pal.cloudShade, 0.55), 0.6));
        gr.addColorStop(1, alpha(pal.cloudShade, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      // A bright rim where the light catches the tops.
      g.globalCompositeOperation = "source-atop";
      const rim = g.createLinearGradient(0, 0, 0, ch * 0.6);
      rim.addColorStop(0, alpha("#ffffff", 0.55));
      rim.addColorStop(1, alpha("#ffffff", 0));
      g.fillStyle = rim;
      g.fillRect(0, 0, cw, ch);
      g.globalCompositeOperation = "source-over";
      return c;
    });

    // Stone pillars in the mist, with pines on top (seen far off mid-climb).
    this.pillars = [0, 1, 2].map((n) => {
      const pw = 90;
      const ph = 300;
      const [c, g] = canvas(pw * k, ph * k);
      g.scale(k, k);
      const half = 18 + hash(n, 4) * 14;
      const edge = (side: number, y: number) =>
        pw / 2 + side * (half + Math.sin(y * 0.05 + n * 3 + side) * 4 + Math.sin(y * 0.13 + n) * 2 + (y / ph) * 6);
      const top = 26 + hash(n, 6) * 20;
      const body = g.createLinearGradient(0, top, 0, ph);
      body.addColorStop(0, pal.mountains[2]);
      body.addColorStop(0.45, mix(pal.mountains[2], pal.mist, 0.4));
      body.addColorStop(1, alpha(pal.mist, 0));
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(edge(-1, top), top + 6);
      g.quadraticCurveTo(pw / 2, top - 10, edge(1, top), top + 6);
      for (let y = top + 6; y <= ph; y += 6) g.lineTo(edge(1, y), y);
      for (let y = ph; y >= top + 6; y -= 6) g.lineTo(edge(-1, y), y);
      g.closePath();
      g.fill();
      // Rock strata: faint brush lines across.
      g.strokeStyle = alpha(mix(pal.mountains[3], pal.ink, 0.2), 0.22);
      g.lineWidth = 0.8;
      for (let i = 0; i < 12; i++) {
        const y = top + 14 + i * 16 + hash(i, n) * 6;
        g.beginPath();
        g.moveTo(edge(-1, y) + 2, y);
        g.quadraticCurveTo(pw / 2, y + 3 - hash(n, i) * 6, edge(1, y) - 4 - hash(i) * 10, y + 2);
        g.stroke();
      }
      // Pines on the top.
      g.fillStyle = mix(pal.mountains[3], pal.ink, 0.25);
      for (let i = 0; i < 4; i++) {
        const x = pw / 2 + (hash(i, n + 9) - 0.5) * half * 1.6;
        const h = 10 + hash(n, i + 2) * 12;
        g.fillRect(x - 0.6, top - h * 0.2, 1.2, h * 0.5);
        for (let t = 0; t < 3; t++) {
          const ty = top - h * 0.2 - t * h * 0.28;
          const tw = (3 - t) * 4;
          g.beginPath();
          g.moveTo(x - tw, ty);
          g.quadraticCurveTo(x, ty - 6, x + tw, ty);
          g.closePath();
          g.fill();
        }
      }
      return c;
    });

    // Film grain: a small noise tile, drawn faintly over everything.
    {
      const [c, g] = canvas(128, 128);
      const img = g.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(hash(i, 7) * 255);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      this.grain = this.ctx.createPattern(c, "repeat");
    }
    // A soft vignette.
    {
      const [c, g] = canvas(W * k, H * k);
      const gr = g.createRadialGradient((W * k) / 2, (H * k) * 0.45, (W * k) * 0.35, (W * k) / 2, (H * k) / 2, (H * k) * 0.72);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(1, alpha(pal.ink, 0.32));
      g.fillStyle = gr;
      g.fillRect(0, 0, W * k, H * k);
      this.vignette = c;
    }
  }

  /** A bamboo pole of this kind and width, baked with fibres, nodes and cut ends. */
  private poleTexture(kind: Pole["kind"], w: number, pal: Palette): HTMLCanvasElement {
    const key = `${kind}:${Math.round(w)}`;
    const hit = this.poleCache.get(key);
    if (hit) return hit;
    const k = this.k;
    const pad = 14;
    const [c, g] = canvas((w + pad * 2) * k, (POLE_H + pad * 2) * k);
    g.scale(k, k);
    g.translate(pad, pad);
    if (kind === "cloud") {
      // A small cloud: a flat shaded base with soft puffs on top.
      const base = g.createLinearGradient(0, POLE_H * 0.3, 0, POLE_H + 4);
      base.addColorStop(0, alpha(pal.cloud, 0.95));
      base.addColorStop(1, alpha(pal.cloudShade, 0.9));
      g.fillStyle = base;
      g.beginPath();
      g.roundRect(2, POLE_H * 0.35, w - 4, POLE_H * 0.75, POLE_H * 0.38);
      g.fill();
      const puffs = Math.max(4, Math.round(w / 15));
      for (let i = 0; i < puffs; i++) {
        const x = 9 + (i / (puffs - 1)) * (w - 18);
        const r = 7 + hash(i, w) * 4 + Math.sin(((i + 0.5) / puffs) * Math.PI) * 4;
        const y = POLE_H * 0.5;
        const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.15, x, y, r);
        gr.addColorStop(0, pal.cloud);
        gr.addColorStop(0.75, mix(pal.cloud, pal.cloudShade, 0.25));
        gr.addColorStop(1, alpha(mix(pal.cloud, pal.cloudShade, 0.5), 0));
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      this.poleCache.set(key, c);
      return c;
    }
    const [light, mid, dark] = kind === "crack" ? pal.dry : pal.bamboo;
    const r = POLE_H / 2;
    // Soft shadow under the pole.
    g.fillStyle = alpha(pal.ink, 0.18);
    g.beginPath();
    g.ellipse(w / 2, POLE_H + 3, w / 2, 3.5, 0, 0, Math.PI * 2);
    g.fill();
    // The round body: dark edges, a highlight band, a deep underside.
    const body = g.createLinearGradient(0, 0, 0, POLE_H);
    body.addColorStop(0, dark);
    body.addColorStop(0.18, mid);
    body.addColorStop(0.34, light);
    body.addColorStop(0.5, mid);
    body.addColorStop(0.85, dark);
    body.addColorStop(1, mix(dark, pal.ink, 0.4));
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(0, 0, w, POLE_H, r * 0.5);
    g.fill();
    // Fibres along the stem.
    g.save();
    g.beginPath();
    g.roundRect(0, 0, w, POLE_H, r * 0.5);
    g.clip();
    for (let i = 0; i < w / 3; i++) {
      const y = hash(i, w) * POLE_H;
      const x = hash(w, i) * w;
      const len = 8 + hash(i) * 26;
      g.strokeStyle = hash(i, 3) > 0.5 ? alpha(light, 0.35) : alpha(dark, 0.3);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (hash(i, 9) - 0.5) * 0.8);
      g.stroke();
    }
    // Nodes: a dark groove with a pale ridge beside it.
    const segs = Math.max(2, Math.round(w / 36));
    for (let i = 1; i < segs; i++) {
      const x = (i / segs) * w + (hash(i, w) - 0.5) * 6;
      const ring = g.createLinearGradient(x - 3, 0, x + 3, 0);
      ring.addColorStop(0, alpha(dark, 0));
      ring.addColorStop(0.45, alpha(mix(dark, pal.ink, 0.3), 0.9));
      ring.addColorStop(0.6, alpha(light, 0.9));
      ring.addColorStop(1, alpha(light, 0));
      g.fillStyle = ring;
      g.fillRect(x - 3, 0, 6, POLE_H);
    }
    // Dry poles show cracks.
    if (kind === "crack") {
      g.strokeStyle = alpha(pal.ink, 0.65);
      g.lineWidth = 1.1;
      g.beginPath();
      let x = w * 0.5 - 4;
      g.moveTo(x, 0);
      for (let y = 0; y <= POLE_H; y += 3) {
        x += (hash(y, w) - 0.5) * 6;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
    // Cut ends: the hollow inside of the stem.
    for (const ex of [0, w]) {
      const end = g.createRadialGradient(ex, r, 0.5, ex, r, r);
      end.addColorStop(0, mix(light, "#ffffff", 0.3));
      end.addColorStop(0.55, light);
      end.addColorStop(0.7, dark);
      end.addColorStop(1, mix(dark, pal.ink, 0.3));
      g.fillStyle = end;
      g.beginPath();
      g.ellipse(ex, r, 3.6, r, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Moving poles are lashed with rope at the ends.
    if (kind === "moving") {
      for (const ex of [9, w - 9]) {
        for (let t = 0; t < 3; t++) {
          g.strokeStyle = t % 2 ? mix(pal.rope, pal.ink, 0.25) : pal.rope;
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(ex - 3 + t * 2, -0.5);
          g.lineTo(ex - 1 + t * 2, POLE_H + 0.5);
          g.stroke();
        }
      }
    }
    // A leafy sprig on living bamboo.
    if (kind !== "crack") {
      const lx = hash(w, 5) > 0.5 ? w - 10 : 12;
      const dir = lx > w / 2 ? 1 : -1;
      for (let l = 0; l < 3; l++) {
        const a = -0.6 - l * 0.35;
        const leaf = g.createLinearGradient(lx, 0, lx + dir * 18, -10);
        leaf.addColorStop(0, mix(pal.leaf, pal.ink, 0.15));
        leaf.addColorStop(1, mix(pal.leaf, pal.bamboo[0], 0.4));
        g.fillStyle = leaf;
        g.save();
        g.translate(lx, 1);
        g.rotate(dir * a);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(dir * 8, -5, dir * 18, -1);
        g.quadraticCurveTo(dir * 8, 3, 0, 0);
        g.fill();
        g.restore();
      }
    }
    this.poleCache.set(key, c);
    return c;
  }

  /** The panda: soft shaded fur with fine strokes, in a few poses. */
  private pandaTexture(pose: "up" | "down" | "copter" | "stung", pal: Palette): HTMLCanvasElement {
    const hit = this.pandaCache.get(pose);
    if (hit) return hit;
    const k = this.k * 1.5;
    const SW = 80;
    const SH = 84;
    const [c, g] = canvas(SW * k, SH * k);
    g.scale(k, k);
    g.translate(SW / 2, SH - 10); // feet at the origin
    const fur = (cx: number, cy: number, rx: number, ry: number) => {
      const gr = g.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, rx * 0.1, cx, cy, Math.max(rx, ry) * 1.05);
      gr.addColorStop(0, "#ffffff");
      gr.addColorStop(0.5, pal.fur);
      gr.addColorStop(1, pal.furShade);
      return gr;
    };
    const ink = (cx: number, cy: number, r: number) => {
      const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.1);
      gr.addColorStop(0, mix(pal.ink, "#ffffff", 0.22));
      gr.addColorStop(0.6, pal.ink);
      gr.addColorStop(1, mix(pal.ink, "#000000", 0.3));
      return gr;
    };
    const blob = (cx: number, cy: number, rx: number, ry: number, rot: number, style: string | CanvasGradient) => {
      g.fillStyle = style;
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
      g.fill();
    };
    const strokes = (cx: number, cy: number, rx: number, ry: number, n: number, color: string) => {
      g.save();
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      g.clip();
      g.strokeStyle = color;
      g.lineWidth = 0.5;
      for (let i = 0; i < n; i++) {
        const a = hash(i, rx) * Math.PI * 2;
        const d = Math.sqrt(hash(rx, i));
        const x = cx + Math.cos(a) * rx * d;
        const y = cy + Math.sin(a) * ry * d;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.6);
        g.stroke();
      }
      g.restore();
    };
    const armsUp = pose === "up" || pose === "copter";
    // Legs.
    blob(-9, -6, 7, 8, 0.15, ink(-9, -6, 8));
    blob(9, -6, 7, 8, -0.15, ink(9, -6, 8));
    // Body, with a dark band over the shoulders.
    blob(0, -18, 16, 15, 0, fur(0, -18, 16, 15));
    strokes(0, -18, 16, 15, 70, alpha(pal.furShade, 0.38));
    blob(0, -27, 15, 6, 0, ink(0, -27, 15));
    // Arms.
    if (armsUp) {
      blob(-15, -38, 5.5, 11, -0.5, ink(-15, -38, 10));
      blob(15, -38, 5.5, 11, 0.5, ink(15, -38, 10));
    } else if (pose === "stung") {
      blob(-18, -16, 5.5, 10, 0.9, ink(-18, -16, 10));
      blob(18, -16, 5.5, 10, -0.9, ink(18, -16, 10));
    } else {
      blob(-18, -24, 5.5, 10, 1.25, ink(-18, -24, 10));
      blob(18, -24, 5.5, 10, -1.25, ink(18, -24, 10));
    }
    // Head.
    blob(-11, -49, 6.5, 6.5, 0, ink(-11, -49, 6.5));
    blob(11, -49, 6.5, 6.5, 0, ink(11, -49, 6.5));
    blob(-11, -48.5, 3, 3, 0, alpha(mix(pal.ink, pal.blush, 0.35), 1));
    blob(11, -48.5, 3, 3, 0, alpha(mix(pal.ink, pal.blush, 0.35), 1));
    blob(0, -37, 16, 14.5, 0, fur(0, -37, 16, 14.5));
    strokes(0, -37, 16, 14.5, 90, alpha(pal.furShade, 0.36));
    // Eye patches and eyes (the face looks to the right; flipped for left).
    blob(-6, -38, 4.6, 6.2, 0.55, ink(-6, -38, 6));
    blob(7, -38, 4.6, 6.2, -0.55, ink(7, -38, 6));
    if (pose === "stung") {
      g.strokeStyle = pal.fur;
      g.lineWidth = 1.1;
      for (const ex of [-6, 7]) {
        g.beginPath();
        g.moveTo(ex - 2, -40);
        g.lineTo(ex + 2, -36);
        g.moveTo(ex + 2, -40);
        g.lineTo(ex - 2, -36);
        g.stroke();
      }
    } else {
      for (const ex of [-5.4, 7.6]) {
        blob(ex, -38.6, 1.9, 2.1, 0, "#0b0a0d");
        blob(ex + 0.7, -39.4, 0.75, 0.75, 0, "#ffffff");
      }
    }
    // Muzzle, nose and a small smile.
    blob(1, -31.5, 6, 4.2, 0, alpha("#ffffff", 0.6));
    blob(1, -33, 2.4, 1.7, 0, ink(1, -33, 2.4));
    g.strokeStyle = pal.ink;
    g.lineWidth = 0.8;
    g.beginPath();
    if (pose === "stung") g.arc(1, -28.5, 1.6, Math.PI * 1.1, Math.PI * 1.9);
    else g.arc(1, -31, 2.2, Math.PI * 0.2, Math.PI * 0.8);
    g.stroke();
    blob(-9, -31, 3, 1.8, 0, alpha(pal.blush, 0.55));
    blob(11, -31, 3, 1.8, 0, alpha(pal.blush, 0.55));
    // A faint rim of light from above.
    g.globalCompositeOperation = "source-atop";
    const rim = g.createLinearGradient(0, -52, 0, -10);
    rim.addColorStop(0, "rgba(255,255,255,0.18)");
    rim.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rim;
    g.fillRect(-30, -60, 60, 60);
    g.globalCompositeOperation = "source-over";
    this.pandaCache.set(pose, c);
    return c;
  }

  // -------------------------------------------------------------- drawing

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    if (this.baked !== pal) this.bake(pal);
    const g = this.ctx;
    const k = this.k;
    const cam = s.camera;
    const m = cam / PX_PER_M + 6;
    const night = nightAt(m);
    const shakeX = fx.shake > 0 ? (Math.random() - 0.5) * 8 * fx.shake : 0;
    const shakeY = fx.shake > 0 ? (Math.random() - 0.5) * 8 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, shakeX * k, shakeY * k);
    const sy = (y: number) => H - (y - cam);

    // Sky.
    const [top, bottom] = skyAt(pal, m);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    g.fillStyle = sky;
    g.fillRect(-10, -10, W + 20, H + 20);

    // Stars and the moon at night; the sun low in the morning.
    if (night > 0.02) {
      for (let i = 0; i < 90; i++) {
        const x = hash(i, 1) * W;
        const y = (hash(i, 2) * H * 1.6 + cam * 0.02) % (H * 1.1);
        const tw = 0.6 + 0.4 * Math.sin(time * (1 + hash(i, 3) * 2) + i);
        g.fillStyle = alpha("#ffffff", night * (0.35 + hash(i, 4) * 0.6) * (moving ? tw : 1));
        const r = 0.5 + hash(i, 5) * 1.1;
        g.fillRect(x - r / 2, y - r / 2, r, r);
      }
      const mx = W * 0.76;
      const my = H * 0.16;
      const glow = g.createRadialGradient(mx, my, 6, mx, my, 90);
      glow.addColorStop(0, alpha(pal.moon, 0.35 * night));
      glow.addColorStop(1, alpha(pal.moon, 0));
      g.fillStyle = glow;
      g.fillRect(mx - 90, my - 90, 180, 180);
      const disc = g.createRadialGradient(mx - 6, my - 6, 2, mx, my, 22);
      disc.addColorStop(0, alpha("#ffffff", night));
      disc.addColorStop(1, alpha(pal.moon, night));
      g.fillStyle = disc;
      g.beginPath();
      g.arc(mx, my, 20, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = alpha(mix(pal.moon, pal.ink, 0.25), 0.25 * night);
      for (const [cx, cy, r] of [[-6, -4, 4], [5, 5, 3], [4, -8, 2]] as const) {
        g.beginPath();
        g.arc(mx + cx, my + cy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    const sunUp = Math.max(0, 1 - m / 500);
    if (sunUp > 0) {
      const sx = W * 0.24;
      const syy = H * 0.62 - (1 - sunUp) * 120 + cam * 0.04;
      const glow = g.createRadialGradient(sx, syy, 10, sx, syy, 160);
      glow.addColorStop(0, alpha(pal.sun, 0.55 * sunUp));
      glow.addColorStop(1, alpha(pal.sun, 0));
      g.fillStyle = glow;
      g.fillRect(sx - 160, syy - 160, 320, 320);
      g.fillStyle = alpha(pal.sun, 0.9 * sunUp);
      g.beginPath();
      g.arc(sx, syy, 26, 0, Math.PI * 2);
      g.fill();
    }

    // Mountains, far to near, sliding away slower than the climb.
    this.ranges.forEach((img, i) => {
      const bottomY = H + 40 + cam * RANGE_RATES[i] - i * 24;
      const topY = bottomY - MOUNTAIN_H;
      if (topY > H) return;
      g.globalAlpha = 1 - night * 0.55;
      g.drawImage(img, 0, topY, W, MOUNTAIN_H);
      g.globalAlpha = 1;
    });
    // The valley floor.
    if (this.ground) {
      const gy = sy(-14) - 220;
      if (gy < H) {
        g.drawImage(this.ground, 0, gy + 14, W, 220);
        const earthTop = gy + 14 + 219;
        if (earthTop < H + 20) {
          const earth = g.createLinearGradient(0, earthTop, 0, earthTop + 120);
          earth.addColorStop(0, mix(pal.grass, pal.ink, 0.4));
          earth.addColorStop(1, mix(pal.grass, pal.ink, 0.7));
          g.fillStyle = earth;
          g.fillRect(-10, earthTop, W + 20, H + 30 - earthTop);
        }
      }
    }

    // Stone pillars far off in the mist, mid-climb.
    this.drawPillars(g, cam, m, night);

    // Far clouds, drifting.
    this.drawClouds(g, cam, 0.45, 0.85 - night * 0.55, time, moving, 0.8);

    // Poles and what sits on them.
    for (const q of s.poles) {
      const y = sy(q.y) + q.dip * 4;
      if (y < -40 || y > H + 40) continue;
      const tex = this.poleTexture(q.kind, q.w, pal);
      const tw = tex.width / k;
      const th = tex.height / k;
      const fade = q.kind === "cloud" && q.since > 0 ? Math.max(0, 1 - q.since / 0.6) : 1;
      g.globalAlpha = fade;
      if (q.broken) {
        // Two halves tumbling away.
        const a = q.since * 3;
        for (const side of [-1, 1]) {
          const hx = (side * q.w) / 4;
          g.save();
          g.translate(q.x + hx + side * q.since * 30, y);
          g.rotate(side * a);
          g.beginPath();
          g.rect(side < 0 ? -q.w / 4 - 16 : -q.w / 4, -th / 2, q.w / 2 + 16, th);
          g.clip();
          g.drawImage(tex, -hx - tw / 2, -th / 2, tw, th);
          g.restore();
        }
      } else {
        for (const dx of [0, -W, W]) {
          const x = q.x + dx;
          if (x + q.w / 2 < -20 || x - q.w / 2 > W + 20) continue;
          g.drawImage(tex, x - tw / 2, y - th / 2, tw, th);
        }
      }
      g.globalAlpha = 1;
      if (q.item && !q.broken) this.drawItem(g, q.item, q.x + q.itemX, y - POLE_H / 2, pal, time, moving);
    }

    // Hornets.
    for (const h of s.hornets) {
      const y = sy(h.y);
      if (y < -40 || y > H + 40) continue;
      this.drawHornet(g, h.x, y, pal, time, moving, h.out, Math.cos(s.time * h.speed + h.phase) > 0 ? 1 : -1);
    }

    // The panda.
    this.drawPanda(g, s, pal, time);

    // Near clouds drift past in front, faint.
    this.drawClouds(g, cam, 1.35, 0.4 - night * 0.25, time, moving, 1.3);

    // Particles and points.
    for (const p of fx.particles) {
      const t = p.life / p.max;
      const y = sy(p.y);
      g.globalAlpha = 1 - t;
      g.fillStyle = p.color;
      g.save();
      g.translate(p.x, y);
      g.rotate(p.a);
      if (p.kind === "leaf") {
        g.beginPath();
        g.ellipse(0, 0, p.size * 1.6, p.size * 0.6, 0, 0, Math.PI * 2);
        g.fill();
      } else if (p.kind === "shard") g.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
      else if (p.kind === "spark") {
        g.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          g.lineTo(Math.cos(a) * p.size * 1.4, Math.sin(a) * p.size * 1.4);
          g.lineTo(Math.cos(a + Math.PI / 4) * p.size * 0.4, Math.sin(a + Math.PI / 4) * p.size * 0.4);
        }
        g.fill();
      } else {
        g.beginPath();
        g.arc(0, 0, p.size * (1 + t), 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    g.globalAlpha = 1;
    g.font = `800 18px ${pal.font}`;
    g.textAlign = "center";
    for (const p of fx.popups) {
      const t = p.life / 0.9;
      const y = sy(p.y) - t * 30;
      g.globalAlpha = 1 - t * t;
      g.fillStyle = alpha(pal.ink, 0.35);
      g.fillText(p.text, p.x + 1, y + 1.5);
      g.fillStyle = "#ffffff";
      g.fillText(p.text, p.x, y);
    }
    g.globalAlpha = 1;

    // Finish: vignette and a whisper of grain.
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.vignette) g.drawImage(this.vignette, 0, 0);
    if (this.grain) {
      g.globalAlpha = 0.045;
      g.globalCompositeOperation = "overlay";
      g.fillStyle = this.grain;
      const ox = moving ? Math.floor(hash(Math.floor(time * 24)) * 128) : 0;
      g.translate(-ox, -ox);
      g.fillRect(ox, ox, this.canvas.width, this.canvas.height);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    }
  }

  private drawPillars(g: CanvasRenderingContext2D, cam: number, m: number, night: number) {
    // They rise in from about 120 m and thin out into the night.
    const fade = Math.min(1, Math.max(0, (m - 60) / 120)) * (1 - night * 0.7);
    if (fade <= 0.01) return;
    const rate = 0.3;
    const cell = 330;
    const view = cam * rate;
    const first = Math.floor(view / cell) - 1;
    const last = Math.floor((view + H) / cell) + 1;
    for (let c = first; c <= last; c++) {
      if (c < 2 || hash(c, 41) < 0.3) continue;
      const img = this.pillars[Math.floor(hash(c, 42) * this.pillars.length)];
      const scale = 0.75 + hash(c, 43) * 0.6;
      const w = 90 * scale;
      const h = 300 * scale;
      const x = hash(c, 44) < 0.5 ? hash(c, 45) * W * 0.3 - w * 0.3 : W * 0.7 + hash(c, 45) * W * 0.3 - w * 0.7;
      const y = H - (c * cell - view);
      if (y - h > H || y + h < 0) continue;
      g.globalAlpha = fade * (0.55 + hash(c, 46) * 0.35);
      g.drawImage(img, x, y - h * 0.35, w, h);
    }
    g.globalAlpha = 1;
  }

  private drawClouds(g: CanvasRenderingContext2D, cam: number, rate: number, opacity: number, time: number, moving: boolean, scale: number) {
    if (opacity <= 0.01) return;
    const view = cam * rate;
    const first = Math.floor(view / CLOUD_CELL) - 1;
    const last = Math.floor((view + H) / CLOUD_CELL) + 1;
    for (let c = first; c <= last; c++) {
      if (c < 1) continue;
      if (hash(c, rate * 10) < 0.35) continue;
      const img = this.clouds[Math.floor(hash(c, 2) * this.clouds.length)];
      const drift = moving ? time * (6 + hash(c, 4) * 8) * (rate > 1 ? 2 : 1) : 0;
      const w = 190 * scale * (0.7 + hash(c, 5) * 0.6);
      const h = (w * 90) / 190;
      const x = ((hash(c, 3) * (W + w) + drift) % (W + w)) - w;
      const y = H - (c * CLOUD_CELL - view) + hash(c, 6) * 60;
      if (y < -h || y > H + h) continue;
      g.globalAlpha = opacity;
      g.drawImage(img, x, y - h / 2, w, h);
    }
    g.globalAlpha = 1;
  }

  private drawItem(g: CanvasRenderingContext2D, item: NonNullable<Pole["item"]>, x: number, y: number, pal: Palette, time: number, moving: boolean) {
    g.save();
    g.translate(x, y);
    if (item === "bao") {
      const bob = moving ? Math.sin(time * 3 + x) * 1.5 : 0;
      g.translate(0, -13 + bob);
      g.fillStyle = alpha(pal.ink, 0.15);
      g.beginPath();
      g.ellipse(0, 12 - bob, 10, 2.5, 0, 0, Math.PI * 2);
      g.fill();
      const bun = g.createRadialGradient(-4, -5, 1, 0, 0, 13);
      bun.addColorStop(0, "#ffffff");
      bun.addColorStop(0.6, pal.bao);
      bun.addColorStop(1, mix(pal.bao, pal.dry[1], 0.45));
      g.fillStyle = bun;
      g.beginPath();
      g.moveTo(-12, 6);
      g.bezierCurveTo(-13, -8, -5, -11, 0, -11);
      g.bezierCurveTo(5, -11, 13, -8, 12, 6);
      g.closePath();
      g.fill();
      g.strokeStyle = alpha(mix(pal.bao, pal.dry[2], 0.5), 0.6);
      g.lineWidth = 0.8;
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.moveTo(0, -10);
        g.quadraticCurveTo(i * 3, -6, i * 4.5, -2);
        g.stroke();
      }
      if (moving) {
        g.strokeStyle = alpha("#ffffff", 0.45);
        g.lineWidth = 1.2;
        for (let i = 0; i < 2; i++) {
          const t = (time * 0.6 + i * 0.5) % 1;
          g.globalAlpha = 1 - t;
          g.beginPath();
          g.moveTo(-3 + i * 6, -13 - t * 14);
          g.quadraticCurveTo(-6 + i * 6, -18 - t * 14, -3 + i * 6, -22 - t * 14);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    } else if (item === "spring") {
      // A coiled vine spring under a broad leaf.
      g.strokeStyle = mix(pal.bamboo[2], pal.ink, 0.2);
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        g.lineTo(Math.sin(t * Math.PI * 6) * 6, -t * 12);
      }
      g.stroke();
      const leaf = g.createLinearGradient(-16, -14, 16, -10);
      leaf.addColorStop(0, mix(pal.leaf, pal.ink, 0.15));
      leaf.addColorStop(0.5, mix(pal.leaf, pal.bamboo[0], 0.45));
      leaf.addColorStop(1, mix(pal.leaf, pal.ink, 0.2));
      g.fillStyle = leaf;
      g.beginPath();
      g.moveTo(-18, -13);
      g.quadraticCurveTo(0, -22, 18, -13);
      g.quadraticCurveTo(0, -9, -18, -13);
      g.fill();
      g.strokeStyle = alpha(pal.bamboo[0], 0.7);
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(-16, -13.5);
      g.lineTo(16, -13.5);
      g.stroke();
    } else if (item === "copter") {
      this.drawCopter(g, 0, -16, pal, time, moving, 0.7);
    }
    g.restore();
  }

  /** A bamboo-copter: a stick with a twisted rotor. */
  private drawCopter(g: CanvasRenderingContext2D, x: number, y: number, pal: Palette, time: number, spinning: boolean, speed: number) {
    g.save();
    g.translate(x, y);
    const stick = g.createLinearGradient(-1.5, 0, 1.5, 0);
    stick.addColorStop(0, pal.bamboo[2]);
    stick.addColorStop(0.5, pal.bamboo[0]);
    stick.addColorStop(1, pal.bamboo[2]);
    g.fillStyle = stick;
    g.fillRect(-1.5, -2, 3, 16);
    const a = spinning ? time * 30 * speed : 0.3;
    const span = Math.abs(Math.cos(a)) * 20 + 3;
    const blade = g.createLinearGradient(-span, 0, span, 0);
    blade.addColorStop(0, pal.dry[2]);
    blade.addColorStop(0.5, pal.dry[0]);
    blade.addColorStop(1, pal.dry[2]);
    g.fillStyle = blade;
    g.beginPath();
    g.ellipse(0, -3, span, 2.6, 0, 0, Math.PI * 2);
    g.fill();
    if (spinning) {
      g.fillStyle = alpha(pal.dry[0], 0.22);
      g.beginPath();
      g.ellipse(0, -3, 22, 4, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  private drawHornet(g: CanvasRenderingContext2D, x: number, y: number, pal: Palette, time: number, moving: boolean, out: boolean, face: number) {
    g.save();
    g.translate(x, y);
    if (out) g.rotate(Math.PI * 0.8);
    g.scale(face, 1);
    // Wings, a blur when beating.
    const beat = moving && !out ? Math.sin(time * 60) : 0.5;
    g.fillStyle = alpha("#ffffff", 0.55);
    g.strokeStyle = alpha(pal.ink, 0.25);
    g.lineWidth = 0.6;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(-2 + side * 2, -10 - beat * 2, 9, 4 + beat, side * 0.6 - 0.3, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // Body: amber with dark bands, lit from above.
    const body = g.createRadialGradient(-2, -4, 1, 0, 0, 15);
    body.addColorStop(0, mix(pal.hornet, "#ffffff", 0.45));
    body.addColorStop(0.6, pal.hornet);
    body.addColorStop(1, mix(pal.hornet, pal.ink, 0.4));
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(-3, 0, 13, 8, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.beginPath();
    g.ellipse(-3, 0, 13, 8, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = alpha(pal.ink, 0.85);
    for (const bx of [-10, -4, 2]) g.fillRect(bx, -9, 3, 18);
    g.restore();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.moveTo(-16, 0);
    g.lineTo(-21, 1.5);
    g.lineTo(-16, 3);
    g.fill();
    // Head and eye.
    g.fillStyle = mix(pal.ink, pal.hornet, 0.15);
    g.beginPath();
    g.arc(11, -1, 6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(13, -2.5, 1.6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  private drawPanda(g: CanvasRenderingContext2D, s: State, pal: Palette, time: number) {
    const p = s.panda;
    const pose = p.stung ? "stung" : p.copter > 0 ? "copter" : p.vy > 120 ? "up" : "down";
    const tex = this.pandaTexture(pose, pal);
    const k = this.k * 1.5;
    const tw = tex.width / k;
    const th = tex.height / k;
    // Squash on landing, stretch while rising fast.
    const land = Math.max(0, 1 - p.sinceLand / 0.16);
    const stretch = p.copter > 0 ? 0 : Math.max(-0.08, Math.min(0.1, p.vy / 9000));
    const sx = 1 + land * 0.16 - stretch;
    const syk = 1 - land * 0.16 + stretch;
    const y = H - (p.y - s.camera);
    const spin = p.stung ? s.time * 7 : 0;
    for (const dx of [0, -W, W]) {
      const x = p.x + dx;
      if (x < -40 || x > W + 40) continue;
      g.save();
      g.translate(x, y);
      if (p.stung) {
        g.translate(0, -PANDA_H / 2);
        g.rotate(spin);
        g.translate(0, PANDA_H / 2);
      } else g.rotate(Math.max(-0.2, Math.min(0.2, p.vx / 2600)));
      g.scale(sx * p.face * PANDA_SCALE, syk * PANDA_SCALE);
      g.drawImage(tex, -tw / 2, -(th - 10), tw, th);
      g.restore();
      if (p.copter > 0) this.drawCopter(g, x, y - PANDA_H - 14, pal, time, true, 1);
    }
  }
}

export function soundFor(e: JumpEvent): "boing" | "spring" | "crack" | "whirr" | "munch" | "bonk" | "lose" | "win" | null {
  switch (e.type) {
    case "bounce":
      return "boing";
    case "spring":
      return "spring";
    case "crack":
      return "crack";
    case "copter":
      return "whirr";
    case "bao":
      return "munch";
    case "stomp":
      return "bonk";
    case "sting":
    case "fall":
      return "lose";
    case "milestone":
      return "win";
    default:
      return null;
  }
}
