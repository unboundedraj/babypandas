/**
 * Bamboo Ninja's look: a dark walnut dojo wall under a warm light, paper
 * lanterns, fruit and bamboo with real-looking skins and cut faces, juice
 * that splashes the wall, and a glowing blade trail. Textures are baked once
 * into offscreen canvases at the screen's pixel density. Browser only.
 * Colours come from `--bn-*` tokens.
 */
import { H, KINDS, W, type Kind, type NinjaEvent, type State } from "./engine";

export interface Palette {
  wood: [string, string, string];
  grain: string;
  light: string;
  lantern: string;
  lanternGlow: string;
  blade: string;
  bladeGlow: string;
  frost: string;
  gold: string;
  ink: string;
  cream: string;
  peach: [string, string, string];
  peachFlesh: [string, string];
  pit: string;
  bamboo: [string, string, string];
  bambooInside: string;
  lychee: [string, string];
  lycheeFlesh: string;
  seed: string;
  dragon: [string, string];
  dragonScale: string;
  mango: [string, string, string];
  mangoFlesh: string;
  bao: [string, string];
  filling: string;
  golden: [string, string];
  lotus: [string, string];
  lotusRoot: string;
  firecracker: [string, string];
  juice: Record<Kind, string>;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--bn-${n}`).trim() || f;
  return {
    wood: [v("wood-light", "#5a3b28"), v("wood", "#3d2618"), v("wood-dark", "#22140c")],
    grain: v("grain", "#7a5236"),
    light: v("light", "#ffd9a0"),
    lantern: v("lantern", "#d9452f"),
    lanternGlow: v("lantern-glow", "#ffb36b"),
    blade: v("blade", "#ffffff"),
    bladeGlow: v("blade-glow", "#9fd8ff"),
    frost: v("frost", "#bfe6ff"),
    gold: v("gold", "#f2c14e"),
    ink: v("ink", "#120c09"),
    cream: v("cream", "#fff7e8"),
    peach: [v("peach-light", "#ffd3a8"), v("peach", "#f59a6c"), v("peach-dark", "#d9534f")],
    peachFlesh: [v("peach-flesh", "#ffc46b"), v("peach-flesh-dark", "#f08a3c")],
    pit: v("pit", "#7a3b22"),
    bamboo: [v("bamboo-light", "#c6e48b"), v("bamboo", "#7fb24a"), v("bamboo-dark", "#3f6b22")],
    bambooInside: v("bamboo-inside", "#f3e7b8"),
    lychee: [v("lychee", "#e2475b"), v("lychee-dark", "#9e2236")],
    lycheeFlesh: v("lychee-flesh", "#f6f1e6"),
    seed: v("seed", "#4a2614"),
    dragon: [v("dragon", "#e8338f"), v("dragon-dark", "#a3155f")],
    dragonScale: v("dragon-scale", "#8fc24a"),
    mango: [v("mango-light", "#ffd35c"), v("mango", "#f7a531"), v("mango-dark", "#7fa83a")],
    mangoFlesh: v("mango-flesh", "#ffc038"),
    bao: [v("bao", "#fbf5ea"), v("bao-shade", "#e3d6c0")],
    filling: v("filling", "#a8432a"),
    golden: [v("golden-light", "#fff2b3"), v("golden", "#e8b23a")],
    lotus: [v("lotus-light", "#f4fbff"), v("lotus", "#a9d6f2")],
    lotusRoot: v("lotus-root", "#f5ecdc"),
    firecracker: [v("firecracker", "#d8352a"), v("firecracker-dark", "#8e1a14")],
    juice: {
      peach: v("juice-peach", "#ffa94d"),
      bamboo: v("juice-bamboo", "#c8e07a"),
      lychee: v("juice-lychee", "#f5eee0"),
      dragonfruit: v("juice-dragon", "#ff4fa3"),
      mango: v("juice-mango", "#ffc23d"),
      bao: v("juice-bao", "#f4e6cc"),
      golden: v("juice-golden", "#ffe27a"),
      lotus: v("juice-lotus", "#cfeeff"),
      firecracker: v("juice-firecracker", "#ffcf6b"),
    },
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

// ------------------------------------------------------------------ helpers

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
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * t)}, ${Math.round(x[1] + (y[1] - x[1]) * t)}, ${Math.round(x[2] + (y[2] - x[2]) * t)})`;
};
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext("2d")!];
}

// ------------------------------------------------------------------ effects

type Half = { kind: Kind; x: number; y: number; vx: number; vy: number; a: number; spin: number; side: 1 | -1; life: number };
type Drop = { x: number; y: number; vx: number; vy: number; r: number; color: string; life: number; max: number };
type Splat = { x: number; y: number; color: string; blobs: [number, number, number][]; drips: [number, number, number][]; life: number };
type Popup = { x: number; y: number; text: string; sub: string; life: number; big: boolean };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; smoke: boolean; r: number };

export class Effects {
  halves: Half[] = [];
  drops: Drop[] = [];
  splats: Splat[] = [];
  popups: Popup[] = [];
  sparks: Spark[] = [];
  flash = 0;
  shake = 0;

  consume(events: NinjaEvent[], pal: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "slice") {
        // Two halves, pushed apart across the cut.
        const nx = -Math.sin(e.angle);
        const ny = Math.cos(e.angle);
        for (const side of [-1, 1] as const) {
          this.halves.push({ kind: e.kind, x: e.x, y: e.y, vx: e.vx * 0.6 + nx * side * 110, vy: Math.min(e.vy, 0) * 0.5 + ny * side * 110 - 80, a: e.angle, spin: side * (2 + Math.random() * 3), side, life: 0 });
        }
        const color = pal.juice[e.kind];
        const n = motion ? 16 : 6;
        for (let i = 0; i < n; i++) {
          const a = e.angle + (Math.random() - 0.5) * 1.2 + (i % 2 ? Math.PI : 0);
          const sp = 120 + Math.random() * 300;
          this.drops.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, r: 2 + Math.random() * 4, color, life: 0, max: 0.5 + Math.random() * 0.5 });
        }
        // A splash on the wall that lingers and fades.
        const blobs: [number, number, number][] = [];
        const size = KINDS[e.kind].r;
        // A wet core, then smaller drops thrown out along the cut.
        for (let i = 0; i < 6; i++) blobs.push([(Math.random() - 0.5) * size * 0.8, (Math.random() - 0.5) * size * 0.6, size * (0.18 + Math.random() * 0.22)]);
        for (let i = 0; i < 14; i++) {
          const a = e.angle + (Math.random() - 0.5) * 0.9 + (i % 2 ? Math.PI : 0);
          const d = size * (0.6 + Math.random() * 1.4);
          blobs.push([Math.cos(a) * d, Math.sin(a) * d, 1.5 + Math.random() * size * 0.08]);
        }
        const drips: [number, number, number][] = [];
        for (let i = 0; i < 4; i++) drips.push([(Math.random() - 0.5) * 50, 10 + Math.random() * 40, 2 + Math.random() * 3]);
        this.splats.push({ x: e.x, y: e.y, color, blobs, drips, life: 0 });
        if (this.splats.length > 18) this.splats.shift();
        if (e.points > 1) this.popups.push({ x: e.x, y: e.y - 30, text: `+${e.points}`, sub: "", life: 0, big: false });
      } else if (e.type === "combo") {
        this.popups.push({ x: Math.min(W - 170, Math.max(170, e.x)), y: Math.min(H - 120, Math.max(110, e.y - 40)), text: `${e.count} Slice Combo`, sub: `+${e.bonus}`, life: 0, big: true });
      } else if (e.type === "boom") {
        this.flash = 1;
        if (motion) this.shake = 0.6;
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 100 + Math.random() * 520;
          const smoke = i % 3 === 0;
          this.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp * (smoke ? 0.3 : 1), vy: Math.sin(a) * sp * (smoke ? 0.3 : 1), life: 0, max: smoke ? 1.6 : 0.7, color: smoke ? pal.ink : i % 2 ? pal.gold : pal.lanternGlow, smoke, r: smoke ? 14 + Math.random() * 16 : 2 + Math.random() * 3 });
        }
      }
    }
  }

  update(dt: number) {
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt);
    for (const h of this.halves) {
      h.life += dt;
      h.vy += 900 * dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.a += h.spin * dt;
    }
    this.halves = this.halves.filter((h) => h.y < H + 120 && h.life < 4);
    for (const d of this.drops) {
      d.life += dt;
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    this.drops = this.drops.filter((d) => d.life < d.max);
    for (const s of this.splats) s.life += dt;
    this.splats = this.splats.filter((s) => s.life < 5);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < (p.big ? 1.3 : 0.8));
    for (const s of this.sparks) {
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 2 * dt;
      s.vy = s.vy * (1 - 2 * dt) + (s.smoke ? -40 : 300) * dt;
    }
    this.sparks = this.sparks.filter((s) => s.life < s.max);
  }
}

/** A point of the blade trail, in field units, with its age in seconds. */
export type TrailPoint = { x: number; y: number; t: number };

// ------------------------------------------------------------------ renderer

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private baked: Palette | null = null;
  private wall: HTMLCanvasElement | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private whole = new Map<Kind, HTMLCanvasElement>();
  private inside = new Map<Kind, HTMLCanvasElement>();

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

  /** A CSS position on the canvas to field units. */
  toField(cssX: number, cssY: number): [number, number] {
    const w = this.canvas.clientWidth || W;
    return [(cssX / w) * W, (cssY / w) * W];
  }

  private bake(pal: Palette) {
    this.baked = pal;
    const k = this.k;
    // The wall: vertical walnut planks with grain, knots and seams.
    {
      const [c, g] = canvas(W * k, H * k);
      g.scale(k, k);
      const planks = 7;
      const pw = W / planks;
      for (let p = 0; p < planks; p++) {
        const x0 = p * pw;
        const tone = hash(p, 1);
        const base = g.createLinearGradient(x0, 0, x0 + pw, 0);
        base.addColorStop(0, mix(pal.wood[1], pal.wood[2], 0.35 + tone * 0.2));
        base.addColorStop(0.5, mix(pal.wood[1], pal.wood[0], 0.2 + tone * 0.35));
        base.addColorStop(1, mix(pal.wood[1], pal.wood[2], 0.4 + tone * 0.2));
        g.fillStyle = base;
        g.fillRect(x0, 0, pw, H);
        // Grain: long wavy lines down the plank.
        g.save();
        g.beginPath();
        g.rect(x0, 0, pw, H);
        g.clip();
        for (let l = 0; l < 26; l++) {
          const lx = x0 + hash(p, l + 3) * pw;
          const amp = 2 + hash(l, p) * 6;
          const freq = 0.004 + hash(p * 3, l) * 0.01;
          g.strokeStyle = alpha(hash(l, p + 9) > 0.5 ? pal.grain : pal.wood[2], 0.12 + hash(l, 2) * 0.16);
          g.lineWidth = 0.6 + hash(p, l * 2) * 1.4;
          g.beginPath();
          for (let y = -10; y <= H + 10; y += 8) {
            const x = lx + Math.sin(y * freq + l) * amp + Math.sin(y * 0.03 + p) * 1.5;
            if (y === -10) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }
        // A knot or two, with grain swirling round it.
        for (let n = 0; n < 2; n++) {
          if (hash(p, n + 20) < 0.45) continue;
          const kx = x0 + pw * (0.3 + hash(p, n + 21) * 0.4);
          const ky = hash(n, p + 22) * H;
          for (let r = 3; r < 22; r += 3.5) {
            g.strokeStyle = alpha(pal.wood[2], 0.35 - r * 0.012);
            g.lineWidth = 1.2;
            g.beginPath();
            g.ellipse(kx, ky, r * 0.7, r * 1.6, 0, 0, Math.PI * 2);
            g.stroke();
          }
          g.fillStyle = alpha(pal.wood[2], 0.75);
          g.beginPath();
          g.ellipse(kx, ky, 3, 6, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        // The seam between planks: a dark groove with a lit edge.
        g.fillStyle = alpha(pal.ink, 0.7);
        g.fillRect(x0 - 1, 0, 2, H);
        g.fillStyle = alpha(pal.wood[0], 0.35);
        g.fillRect(x0 + 1, 0, 1, H);
      }
      // A warm pool of light from above.
      const light = g.createRadialGradient(W / 2, -60, 40, W / 2, H * 0.3, H * 0.85);
      light.addColorStop(0, alpha(pal.light, 0.34));
      light.addColorStop(0.5, alpha(pal.light, 0.1));
      light.addColorStop(1, alpha(pal.light, 0));
      g.fillStyle = light;
      g.fillRect(0, 0, W, H);
      // A rail along the bottom.
      const rail = g.createLinearGradient(0, H - 34, 0, H);
      rail.addColorStop(0, mix(pal.wood[0], pal.light, 0.15));
      rail.addColorStop(0.2, pal.wood[1]);
      rail.addColorStop(1, pal.wood[2]);
      g.fillStyle = rail;
      g.fillRect(0, H - 30, W, 30);
      g.fillStyle = alpha(pal.ink, 0.45);
      g.fillRect(0, H - 32, W, 2);
      this.wall = c;
    }
    {
      const [c, g] = canvas(W * k, H * k);
      const gr = g.createRadialGradient((W * k) / 2, (H * k) * 0.42, (W * k) * 0.3, (W * k) / 2, (H * k) * 0.5, (H * k) * 0.75);
      gr.addColorStop(0, "rgba(0,0,0,0)");
      gr.addColorStop(1, alpha(pal.ink, 0.6));
      g.fillStyle = gr;
      g.fillRect(0, 0, W * k, H * k);
      this.vignette = c;
    }
    this.whole.clear();
    this.inside.clear();
    for (const kind of Object.keys(KINDS) as Kind[]) {
      this.whole.set(kind, this.bakeWhole(kind, pal));
      this.inside.set(kind, this.bakeInside(kind, pal));
    }
  }

  /** The outside of each thing, centred in a square canvas. */
  private bakeWhole(kind: Kind, pal: Palette): HTMLCanvasElement {
    const r = KINDS[kind].r;
    const size = r * 2 + 30;
    const k = this.k;
    const [c, g] = canvas(size * k, size * k);
    g.scale(k, k);
    g.translate(size / 2, size / 2);
    const shine = (x: number, y: number, rx: number, ry: number, a = 0.5) => {
      const s = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      s.addColorStop(0, alpha("#ffffff", a));
      s.addColorStop(1, alpha("#ffffff", 0));
      g.fillStyle = s;
      g.beginPath();
      g.ellipse(x, y, rx, ry, -0.5, 0, Math.PI * 2);
      g.fill();
    };
    const ball = (cols: string[], rx = r, ry = r) => {
      const gr = g.createRadialGradient(-rx * 0.35, -ry * 0.4, r * 0.1, 0, 0, Math.max(rx, ry) * 1.05);
      cols.forEach((col, i) => gr.addColorStop(i / (cols.length - 1), col));
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    const leaf = (x: number, y: number, a: number, len: number, col: string) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      const lg = g.createLinearGradient(0, -4, len, 4);
      lg.addColorStop(0, mix(col, pal.ink, 0.25));
      lg.addColorStop(1, col);
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -len * 0.35, len, 0);
      g.quadraticCurveTo(len * 0.5, len * 0.25, 0, 0);
      g.fill();
      g.strokeStyle = alpha(pal.cream, 0.35);
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(1, 0);
      g.lineTo(len * 0.9, 0);
      g.stroke();
      g.restore();
    };
    switch (kind) {
      case "peach":
      case "golden": {
        const cols = kind === "golden" ? [pal.golden[0], pal.golden[1], mix(pal.golden[1], pal.ink, 0.35)] : [pal.peach[0], pal.peach[1], pal.peach[2]];
        ball(cols);
        // The cleft.
        g.strokeStyle = alpha(mix(cols[2], pal.ink, 0.3), 0.5);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-2, -r * 0.92);
        g.bezierCurveTo(-r * 0.32, -r * 0.3, -r * 0.18, r * 0.45, -2, r * 0.95);
        g.stroke();
        // Fine fuzz.
        g.fillStyle = alpha(pal.cream, 0.08);
        for (let i = 0; i < 120; i++) {
          const a = hash(i, 3) * Math.PI * 2;
          const d = Math.sqrt(hash(3, i)) * r * 0.95;
          g.fillRect(Math.cos(a) * d, Math.sin(a) * d, 0.8, 0.8);
        }
        shine(-r * 0.35, -r * 0.4, r * 0.35, r * 0.22, kind === "golden" ? 0.8 : 0.45);
        g.strokeStyle = pal.pit;
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(0, -r * 0.9);
        g.lineTo(3, -r * 1.12);
        g.stroke();
        leaf(3, -r * 1.05, -0.5, r * 0.75, pal.bamboo[1]);
        if (kind === "golden") {
          g.fillStyle = alpha("#ffffff", 0.9);
          for (const [x, y, s] of [[-r * 0.6, -r * 0.1, 4], [r * 0.45, r * 0.3, 3], [r * 0.1, -r * 0.6, 2.5]] as const) {
            g.beginPath();
            g.moveTo(x, y - s * 2);
            g.lineTo(x + s * 0.5, y - s * 0.5);
            g.lineTo(x + s * 2, y);
            g.lineTo(x + s * 0.5, y + s * 0.5);
            g.lineTo(x, y + s * 2);
            g.lineTo(x - s * 0.5, y + s * 0.5);
            g.lineTo(x - s * 2, y);
            g.lineTo(x - s * 0.5, y - s * 0.5);
            g.closePath();
            g.fill();
          }
        }
        break;
      }
      case "bamboo": {
        const w = r * 0.72;
        const h = r * 1.9;
        const body = g.createLinearGradient(-w, 0, w, 0);
        body.addColorStop(0, pal.bamboo[2]);
        body.addColorStop(0.3, pal.bamboo[0]);
        body.addColorStop(0.55, pal.bamboo[1]);
        body.addColorStop(1, mix(pal.bamboo[2], pal.ink, 0.3));
        g.fillStyle = body;
        g.beginPath();
        g.roundRect(-w, -h / 2, w * 2, h, 6);
        g.fill();
        g.save();
        g.beginPath();
        g.roundRect(-w, -h / 2, w * 2, h, 6);
        g.clip();
        for (let i = 0; i < 30; i++) {
          g.strokeStyle = alpha(hash(i, 5) > 0.5 ? pal.bamboo[0] : pal.bamboo[2], 0.3);
          g.lineWidth = 0.6;
          const x = -w + hash(i, 6) * w * 2;
          const y = -h / 2 + hash(6, i) * h;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 0.4, y + 8 + hash(i) * 18);
          g.stroke();
        }
        for (const ny of [-h * 0.12]) {
          g.fillStyle = alpha(mix(pal.bamboo[2], pal.ink, 0.3), 0.9);
          g.fillRect(-w, ny - 2, w * 2, 3);
          g.fillStyle = alpha(pal.bamboo[0], 0.9);
          g.fillRect(-w, ny + 1, w * 2, 2);
        }
        g.restore();
        // Cut ends at top and bottom.
        for (const ey of [-h / 2, h / 2]) {
          const e = g.createRadialGradient(0, ey, 1, 0, ey, w);
          e.addColorStop(0, pal.ink);
          e.addColorStop(0.55, mix(pal.bambooInside, pal.ink, 0.4));
          e.addColorStop(0.7, pal.bambooInside);
          e.addColorStop(1, pal.bamboo[1]);
          g.fillStyle = e;
          g.beginPath();
          g.ellipse(0, ey, w, w * 0.32, 0, 0, Math.PI * 2);
          g.fill();
        }
        leaf(w * 0.6, -h * 0.12, -0.4, r * 0.9, pal.bamboo[1]);
        break;
      }
      case "lychee": {
        ball([mix(pal.lychee[0], pal.cream, 0.25), pal.lychee[0], pal.lychee[1]]);
        // Bumpy skin.
        for (let i = 0; i < 70; i++) {
          const a = hash(i, 7) * Math.PI * 2;
          const d = Math.sqrt(hash(7, i)) * r * 0.92;
          const x = Math.cos(a) * d;
          const y = Math.sin(a) * d;
          g.fillStyle = alpha(pal.lychee[1], 0.45);
          g.beginPath();
          g.arc(x, y, 1.8, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = alpha(pal.cream, 0.18);
          g.beginPath();
          g.arc(x - 0.6, y - 0.6, 0.8, 0, Math.PI * 2);
          g.fill();
        }
        shine(-r * 0.35, -r * 0.4, r * 0.3, r * 0.2, 0.35);
        g.strokeStyle = pal.pit;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, -r * 0.95);
        g.lineTo(-2, -r * 1.25);
        g.stroke();
        break;
      }
      case "dragonfruit": {
        ball([mix(pal.dragon[0], pal.cream, 0.25), pal.dragon[0], pal.dragon[1]], r * 0.86, r);
        // Green-tipped scales.
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * Math.PI * 2 + 0.3;
          const d = r * (0.45 + (i % 3) * 0.15);
          const x = Math.cos(a) * d * 0.86;
          const y = Math.sin(a) * d;
          g.save();
          g.translate(x, y);
          g.rotate(a + Math.PI / 2);
          const sc = g.createLinearGradient(0, 0, 0, -16);
          sc.addColorStop(0, pal.dragon[0]);
          sc.addColorStop(1, pal.dragonScale);
          g.fillStyle = sc;
          g.beginPath();
          g.moveTo(-6, 4);
          g.quadraticCurveTo(-3, -10, 2, -16);
          g.quadraticCurveTo(4, -6, 6, 4);
          g.closePath();
          g.fill();
          g.restore();
        }
        shine(-r * 0.3, -r * 0.45, r * 0.3, r * 0.2, 0.35);
        break;
      }
      case "mango": {
        g.rotate(0.5);
        const gr = g.createRadialGradient(-r * 0.3, -r * 0.4, 2, 0, 0, r * 1.1);
        gr.addColorStop(0, pal.mango[0]);
        gr.addColorStop(0.55, pal.mango[1]);
        gr.addColorStop(1, pal.mango[2]);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(0, -r);
        g.bezierCurveTo(r * 0.9, -r, r * 0.95, r * 0.6, r * 0.2, r * 0.95);
        g.bezierCurveTo(-r * 0.6, r * 1.1, -r, r * 0.1, -r * 0.7, -r * 0.55);
        g.bezierCurveTo(-r * 0.5, -r * 0.9, -r * 0.25, -r, 0, -r);
        g.fill();
        shine(-r * 0.3, -r * 0.45, r * 0.32, r * 0.2, 0.45);
        g.fillStyle = pal.pit;
        g.fillRect(-1.5, -r - 5, 3, 7);
        break;
      }
      case "bao": {
        const gr = g.createRadialGradient(-r * 0.3, -r * 0.5, 2, 0, 0, r * 1.1);
        gr.addColorStop(0, "#ffffff");
        gr.addColorStop(0.6, pal.bao[0]);
        gr.addColorStop(1, pal.bao[1]);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(-r, r * 0.45);
        g.bezierCurveTo(-r * 1.05, -r * 0.6, -r * 0.4, -r * 0.95, 0, -r * 0.95);
        g.bezierCurveTo(r * 0.4, -r * 0.95, r * 1.05, -r * 0.6, r, r * 0.45);
        g.quadraticCurveTo(0, r * 0.75, -r, r * 0.45);
        g.fill();
        g.strokeStyle = alpha(pal.bao[1], 0.9);
        g.lineWidth = 1.3;
        for (let i = -3; i <= 3; i++) {
          g.beginPath();
          g.moveTo(0, -r * 0.85);
          g.quadraticCurveTo(i * r * 0.1, -r * 0.5, i * r * 0.22, -r * 0.15);
          g.stroke();
        }
        g.fillStyle = pal.bao[1];
        g.beginPath();
        g.arc(0, -r * 0.85, 3, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case "lotus": {
        for (const [a, len, w] of [[-1.2, 0.95, 0.34], [1.2, 0.95, 0.34], [-0.6, 1.05, 0.4], [0.6, 1.05, 0.4], [0, 1.15, 0.42]] as const) {
          g.save();
          g.rotate(a);
          const pg = g.createLinearGradient(0, r * 0.4, 0, -r * len);
          pg.addColorStop(0, pal.lotus[1]);
          pg.addColorStop(1, pal.lotus[0]);
          g.fillStyle = pg;
          g.beginPath();
          g.moveTo(0, r * 0.4);
          g.bezierCurveTo(-r * w * 1.4, 0, -r * w * 0.6, -r * len * 0.8, 0, -r * len);
          g.bezierCurveTo(r * w * 0.6, -r * len * 0.8, r * w * 1.4, 0, 0, r * 0.4);
          g.fill();
          g.strokeStyle = alpha("#ffffff", 0.5);
          g.lineWidth = 0.8;
          g.stroke();
          g.restore();
        }
        g.fillStyle = pal.gold;
        g.beginPath();
        g.ellipse(0, r * 0.15, r * 0.22, r * 0.1, 0, 0, Math.PI * 2);
        g.fill();
        // Frost sparkles.
        g.fillStyle = alpha("#ffffff", 0.9);
        for (let i = 0; i < 6; i++) g.fillRect(Math.cos(i) * r * 0.7 - 1, Math.sin(i * 1.7) * r * 0.6 - 1, 2, 2);
        break;
      }
      case "firecracker": {
        const w = r * 0.62;
        const h = r * 1.8;
        const body = g.createLinearGradient(-w, 0, w, 0);
        body.addColorStop(0, pal.firecracker[1]);
        body.addColorStop(0.35, mix(pal.firecracker[0], pal.cream, 0.25));
        body.addColorStop(0.6, pal.firecracker[0]);
        body.addColorStop(1, pal.firecracker[1]);
        g.fillStyle = body;
        g.beginPath();
        g.roundRect(-w, -h / 2, w * 2, h, 5);
        g.fill();
        const gold = g.createLinearGradient(-w, 0, w, 0);
        gold.addColorStop(0, mix(pal.gold, pal.ink, 0.35));
        gold.addColorStop(0.4, mix(pal.gold, pal.cream, 0.4));
        gold.addColorStop(1, mix(pal.gold, pal.ink, 0.35));
        g.fillStyle = gold;
        for (const y of [-h / 2 + 4, h / 2 - 8]) g.fillRect(-w, y, w * 2, 4);
        // A gold knot motif in the middle.
        g.strokeStyle = pal.gold;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, -8);
        g.lineTo(7, 0);
        g.lineTo(0, 8);
        g.lineTo(-7, 0);
        g.closePath();
        g.stroke();
        g.beginPath();
        g.arc(0, 0, 2.5, 0, Math.PI * 2);
        g.stroke();
        // Fuse.
        g.strokeStyle = mix(pal.cream, pal.ink, 0.45);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, -h / 2);
        g.quadraticCurveTo(6, -h / 2 - 6, 3, -h / 2 - 13);
        g.stroke();
        break;
      }
    }
    return c;
  }

  /** The cut face of each thing: what's inside, as a disc. */
  private bakeInside(kind: Kind, pal: Palette): HTMLCanvasElement {
    const r = KINDS[kind].r;
    const size = r * 2 + 8;
    const k = this.k;
    const [c, g] = canvas(size * k, size * k);
    g.scale(k, k);
    g.translate(size / 2, size / 2);
    const disc = (rr: number, fill: string | CanvasGradient) => {
      g.fillStyle = fill;
      g.beginPath();
      g.arc(0, 0, rr, 0, Math.PI * 2);
      g.fill();
    };
    const radial = (stops: [number, string][], rr = r) => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rr);
      for (const [o, col] of stops) gr.addColorStop(o, col);
      return gr;
    };
    switch (kind) {
      case "peach":
      case "golden": {
        disc(r, kind === "golden" ? pal.golden[1] : pal.peach[2]);
        disc(r * 0.92, radial([[0, pal.peach[2]], [0.3, pal.peachFlesh[1]], [0.7, kind === "golden" ? pal.golden[0] : pal.peachFlesh[0]], [1, pal.peachFlesh[0]]], r * 0.92));
        const pit = g.createRadialGradient(-3, -4, 1, 0, 0, r * 0.32);
        pit.addColorStop(0, mix(pal.pit, pal.cream, 0.25));
        pit.addColorStop(1, pal.pit);
        g.fillStyle = pit;
        g.beginPath();
        g.ellipse(0, 0, r * 0.26, r * 0.34, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = alpha(pal.ink, 0.35);
        g.lineWidth = 0.8;
        for (let i = 0; i < 5; i++) {
          g.beginPath();
          g.moveTo(-r * 0.18, -r * 0.2 + i * r * 0.1);
          g.quadraticCurveTo(0, -r * 0.24 + i * r * 0.1, r * 0.18, -r * 0.2 + i * r * 0.1);
          g.stroke();
        }
        break;
      }
      case "bamboo":
        disc(r * 0.72, pal.bamboo[1]);
        disc(r * 0.64, radial([[0.6, pal.bambooInside], [1, mix(pal.bambooInside, pal.bamboo[2], 0.3)]], r * 0.64));
        disc(r * 0.4, radial([[0, pal.ink], [1, mix(pal.ink, pal.bambooInside, 0.35)]], r * 0.4));
        break;
      case "lychee":
        disc(r, pal.lychee[1]);
        disc(r * 0.88, radial([[0, "#ffffff"], [0.6, pal.lycheeFlesh], [1, mix(pal.lycheeFlesh, pal.lychee[0], 0.15)]], r * 0.88));
        g.fillStyle = pal.seed;
        g.beginPath();
        g.ellipse(0, 0, r * 0.3, r * 0.42, 0.3, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = alpha("#ffffff", 0.3);
        g.beginPath();
        g.ellipse(-r * 0.08, -r * 0.12, r * 0.08, r * 0.14, 0.3, 0, Math.PI * 2);
        g.fill();
        break;
      case "dragonfruit":
        disc(r, pal.dragon[0]);
        disc(r * 0.88, radial([[0, "#ffffff"], [1, pal.cream]], r * 0.88));
        g.fillStyle = pal.ink;
        for (let i = 0; i < 90; i++) {
          const a = hash(i, 11) * Math.PI * 2;
          const d = Math.sqrt(hash(11, i)) * r * 0.82;
          g.beginPath();
          g.ellipse(Math.cos(a) * d, Math.sin(a) * d, 1.1, 0.8, a, 0, Math.PI * 2);
          g.fill();
        }
        break;
      case "mango":
        disc(r, pal.mango[2]);
        disc(r * 0.92, radial([[0, pal.mango[0]], [1, pal.mangoFlesh]], r * 0.92));
        g.fillStyle = alpha(pal.cream, 0.85);
        g.beginPath();
        g.ellipse(0, 0, r * 0.22, r * 0.55, 0.4, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = alpha(pal.mango[1], 0.5);
        g.lineWidth = 0.7;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          g.beginPath();
          g.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
          g.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
          g.stroke();
        }
        break;
      case "bao":
        disc(r, pal.bao[1]);
        disc(r * 0.9, radial([[0, "#ffffff"], [1, pal.bao[0]]], r * 0.9));
        disc(r * 0.5, radial([[0, mix(pal.filling, pal.cream, 0.25)], [1, pal.filling]], r * 0.5));
        g.fillStyle = alpha("#ffffff", 0.25);
        g.beginPath();
        g.ellipse(-r * 0.15, -r * 0.15, r * 0.18, r * 0.08, -0.5, 0, Math.PI * 2);
        g.fill();
        break;
      case "lotus":
        // A slice of lotus root: pale, with a ring of holes.
        disc(r, mix(pal.lotusRoot, pal.ink, 0.15));
        disc(r * 0.94, radial([[0, "#ffffff"], [1, pal.lotusRoot]], r * 0.94));
        g.fillStyle = alpha(mix(pal.lotusRoot, pal.ink, 0.55), 0.9);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          g.beginPath();
          g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.14, r * 0.18, a, 0, Math.PI * 2);
          g.fill();
        }
        g.beginPath();
        g.arc(0, 0, r * 0.14, 0, Math.PI * 2);
        g.fill();
        break;
      case "firecracker":
        disc(r * 0.62, pal.firecracker[1]);
        disc(r * 0.5, pal.gold);
        break;
    }
    return c;
  }

  draw(s: State, fx: Effects, pal: Palette, trail: TrailPoint[], time: number, moving: boolean) {
    if (this.baked !== pal) this.bake(pal);
    const g = this.ctx;
    const k = this.k;
    const sx = fx.shake > 0 ? (Math.random() - 0.5) * 14 * fx.shake : 0;
    const sy = fx.shake > 0 ? (Math.random() - 0.5) * 14 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, sx * k, sy * k);
    if (this.wall) g.drawImage(this.wall, -10, -10, W + 20, H + 20);

    // Paper lanterns in the top corners, swaying a little.
    for (const [x, ph] of [[56, 0], [W - 56, 1.7]] as const) this.drawLantern(g, x, moving ? Math.sin(time * 0.9 + ph) * 0.05 : 0, pal, time);

    // Juice on the wall.
    for (const sp of fx.splats) {
      const a = Math.max(0, 1 - sp.life / 5) * 0.5;
      g.fillStyle = alpha(sp.color, a);
      for (const [bx, by, br] of sp.blobs) {
        g.beginPath();
        g.arc(sp.x + bx, sp.y + by, br, 0, Math.PI * 2);
        g.fill();
      }
      for (const [dx, len, w] of sp.drips) {
        const l = Math.min(1, sp.life / 2) * len;
        g.fillRect(sp.x + dx - w / 2, sp.y, w, l);
        g.beginPath();
        g.arc(sp.x + dx, sp.y + l, w * 0.8, 0, Math.PI * 2);
        g.fill();
      }
    }

    // What's in the air.
    for (const it of s.items) {
      const img = this.whole.get(it.kind);
      if (!img) continue;
      const size = img.width / k;
      g.save();
      g.translate(it.x, it.y);
      // Soft shadow on the wall behind.
      g.fillStyle = alpha(pal.ink, 0.25);
      g.beginPath();
      g.ellipse(10, 14, KINDS[it.kind].r * 0.9, KINDS[it.kind].r * 0.75, 0, 0, Math.PI * 2);
      g.fill();
      g.rotate(it.a);
      g.drawImage(img, -size / 2, -size / 2, size, size);
      g.restore();
      if (it.kind === "firecracker") this.drawFuse(g, it.x, it.y, it.a, pal, time, moving);
    }

    // Halves tumbling away: the cut face, edged with skin.
    for (const h of fx.halves) {
      const img = this.inside.get(h.kind);
      const outer = this.whole.get(h.kind);
      if (!img || !outer) continue;
      const r = KINDS[h.kind].r;
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.a);
      g.beginPath();
      g.rect(-r - 20, h.side < 0 ? -r - 20 : 0, r * 2 + 40, r + 20);
      g.clip();
      const os = outer.width / k;
      g.globalAlpha = 0.9;
      g.drawImage(outer, -os / 2, -os / 2, os, os);
      g.globalAlpha = 1;
      const is = img.width / k;
      g.scale(1, 0.92);
      g.drawImage(img, -is / 2, -is / 2, is, is);
      g.restore();
    }

    // Juice drops.
    for (const d of fx.drops) {
      g.fillStyle = alpha(d.color, 1 - d.life / d.max);
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      g.fill();
    }

    // Explosion sparks and smoke.
    for (const sp of fx.sparks) {
      const t = sp.life / sp.max;
      g.fillStyle = alpha(sp.color, sp.smoke ? 0.35 * (1 - t) : 1 - t);
      g.beginPath();
      g.arc(sp.x, sp.y, sp.r * (sp.smoke ? 1 + t : 1), 0, Math.PI * 2);
      g.fill();
    }

    // The blade.
    this.drawTrail(g, trail, pal);

    // Points and combos.
    g.textAlign = "center";
    for (const p of fx.popups) {
      const t = p.life / (p.big ? 1.3 : 0.8);
      const y = p.y - t * 24;
      g.globalAlpha = 1 - t * t;
      if (p.big) {
        g.font = `italic 700 30px ${pal.font}`;
        g.fillStyle = alpha(pal.ink, 0.5);
        g.fillText(p.text, p.x + 2, y + 2);
        g.fillStyle = pal.gold;
        g.fillText(p.text, p.x, y);
        g.font = `800 22px ${pal.font}`;
        g.fillStyle = pal.cream;
        g.fillText(p.sub, p.x, y + 26);
      } else {
        g.font = `800 20px ${pal.font}`;
        g.fillStyle = alpha(pal.ink, 0.5);
        g.fillText(p.text, p.x + 1.5, y + 1.5);
        g.fillStyle = pal.gold;
        g.fillText(p.text, p.x, y);
      }
    }
    g.globalAlpha = 1;

    // Slow time frosts the edges; double points warms them.
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.vignette) g.drawImage(this.vignette, 0, 0);
    const edge = (color: string, a: number) => {
      const cw = W * k;
      const ch = H * k;
      const gr = g.createRadialGradient(cw / 2, ch / 2, cw * 0.32, cw / 2, ch / 2, ch * 0.72);
      gr.addColorStop(0, alpha(color, 0));
      gr.addColorStop(1, alpha(color, a));
      g.fillStyle = gr;
      g.fillRect(0, 0, cw, ch);
    };
    if (s.slow > 0) edge(pal.frost, Math.min(1, s.slow) * 0.55);
    if (s.double > 0) edge(pal.gold, Math.min(1, s.double) * 0.35);
    if (fx.flash > 0) {
      g.fillStyle = alpha(pal.cream, fx.flash * 0.85);
      g.fillRect(0, 0, W * k, H * k);
    }
  }

  private drawLantern(g: CanvasRenderingContext2D, x: number, sway: number, pal: Palette, time: number) {
    g.save();
    g.translate(x, -4);
    g.rotate(sway);
    g.strokeStyle = alpha(pal.ink, 0.8);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 26);
    g.stroke();
    const flicker = 0.85 + Math.sin(time * 7.3) * 0.05 + Math.sin(time * 3.1) * 0.05;
    const glow = g.createRadialGradient(0, 56, 4, 0, 56, 90);
    glow.addColorStop(0, alpha(pal.lanternGlow, 0.35 * flicker));
    glow.addColorStop(1, alpha(pal.lanternGlow, 0));
    g.fillStyle = glow;
    g.fillRect(-90, -34, 180, 180);
    const body = g.createRadialGradient(-6, 48, 2, 0, 56, 30);
    body.addColorStop(0, mix(pal.lanternGlow, pal.cream, 0.4));
    body.addColorStop(0.5, pal.lantern);
    body.addColorStop(1, mix(pal.lantern, pal.ink, 0.45));
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0, 56, 24, 28, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = alpha(mix(pal.lantern, pal.ink, 0.5), 0.6);
    g.lineWidth = 1;
    for (const dx of [-14, -6, 2, 10]) {
      g.beginPath();
      g.moveTo(dx * 0.5, 30);
      g.quadraticCurveTo(dx * 1.5, 56, dx * 0.5, 82);
      g.stroke();
    }
    g.fillStyle = pal.wood[2];
    g.fillRect(-10, 26, 20, 6);
    g.fillRect(-10, 80, 20, 6);
    g.strokeStyle = pal.gold;
    g.lineWidth = 1.2;
    for (const dx of [-4, 0, 4]) {
      g.beginPath();
      g.moveTo(dx, 86);
      g.lineTo(dx + Math.sin(time * 2 + dx) * 1.5, 100);
      g.stroke();
    }
    g.restore();
  }

  private drawFuse(g: CanvasRenderingContext2D, x: number, y: number, a: number, pal: Palette, time: number, moving: boolean) {
    const r = KINDS.firecracker.r;
    const h = r * 1.8;
    const tipX = x + Math.cos(a - Math.PI / 2) * (h / 2 + 13) + Math.cos(a) * 3;
    const tipY = y + Math.sin(a - Math.PI / 2) * (h / 2 + 13) + Math.sin(a) * 3;
    const glow = g.createRadialGradient(tipX, tipY, 0, tipX, tipY, 16);
    glow.addColorStop(0, alpha(pal.cream, 0.95));
    glow.addColorStop(0.3, alpha(pal.lanternGlow, 0.7));
    glow.addColorStop(1, alpha(pal.lanternGlow, 0));
    g.fillStyle = glow;
    g.beginPath();
    g.arc(tipX, tipY, 16, 0, Math.PI * 2);
    g.fill();
    if (moving) {
      g.strokeStyle = pal.gold;
      g.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        const sa = hash(Math.floor(time * 30), i) * Math.PI * 2;
        const len = 5 + hash(i, Math.floor(time * 30)) * 9;
        g.beginPath();
        g.moveTo(tipX, tipY);
        g.lineTo(tipX + Math.cos(sa) * len, tipY + Math.sin(sa) * len);
        g.stroke();
      }
    }
  }

  private drawTrail(g: CanvasRenderingContext2D, trail: TrailPoint[], pal: Palette) {
    if (trail.length < 2) return;
    const life = 0.16;
    const pts = trail.filter((p) => p.t < life);
    if (pts.length < 2) return;
    // A tapered ribbon: thin at the tail, full at the blade.
    const ribbon = (width: number) => {
      const left: [number, number][] = [];
      const right: [number, number][] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[Math.min(pts.length - 1, i + 1)];
        const o = pts[Math.max(0, i - 1)];
        let dx = q.x - o.x;
        let dy = q.y - o.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const w = width * (1 - p.t / life) * (i === pts.length - 1 ? 0.3 : 1);
        left.push([p.x - dy * w, p.y + dx * w]);
        right.push([p.x + dy * w, p.y - dx * w]);
      }
      g.beginPath();
      g.moveTo(left[0][0], left[0][1]);
      for (const [x, y] of left) g.lineTo(x, y);
      for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
      g.closePath();
      g.fill();
    };
    g.save();
    g.globalCompositeOperation = "lighter";
    g.fillStyle = alpha(pal.bladeGlow, 0.35);
    ribbon(9);
    g.fillStyle = alpha(pal.blade, 0.95);
    ribbon(3.2);
    g.restore();
  }
}

export function soundFor(e: NinjaEvent): "slice" | "boomBig" | "power" | "win" | "lose" | "warp" | null {
  switch (e.type) {
    case "slice":
      return "slice";
    case "combo":
      return "win";
    case "boom":
      return "boomBig";
    case "slow":
      return "warp";
    case "double":
      return "power";
    case "drop":
      return "lose";
    default:
      return null;
  }
}
