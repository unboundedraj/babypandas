/**
 * Bamboo Blocks' look: a misty bamboo grove behind a carved wooden well.
 * Tiles are polished jade and lacquer, baked once per colour into small
 * canvases (stone grain, bevel, gloss). Cleared rows flash and shatter into
 * shards and leaves; hard drops leave a streak. Hold and the next shapes sit
 * in panels either side. Browser only; colours from `--bb-*` tokens.
 */
import { H, HIDDEN, KIND_NAMES, W, cellsOf, ghostY, pieceCells, type BlockEvent, type Kind, type State } from "./engine";
import type { SoundName } from "@/lib/sound";

/** Logical units: one cell is C; the canvas is 18 × 21 cells. */
export const C = 30;
export const VIEW_W = 18 * C;
export const VIEW_H = 21 * C;
const BX = 4 * C;
const BY = 0.5 * C;

export interface Palette {
  kinds: string[];
  bgTop: string;
  bgBottom: string;
  bamboo: string;
  frame: string;
  frameDark: string;
  well: string;
  grid: string;
  text: string;
  muted: string;
  gold: string;
  danger: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--bb-${n}`).trim() || f;
  return {
    kinds: ["", v("i", "#3fb8a8"), v("o", "#f2c14e"), v("t", "#9b6ad6"), v("s", "#62b04f"), v("z", "#d8483c"), v("j", "#3f6fd0"), v("l", "#e98a35")],
    bgTop: v("bg-top", "#1b2a26"),
    bgBottom: v("bg-bottom", "#0d1513"),
    bamboo: v("bamboo", "#2c4a3c"),
    frame: v("frame", "#7a5232"),
    frameDark: v("frame-dark", "#4a2f1b"),
    well: v("well", "#121a18"),
    grid: v("grid", "#1f2b28"),
    text: v("text", "#f3ead7"),
    muted: v("muted", "#a9b8ad"),
    gold: v("gold", "#f2c14e"),
    danger: v("danger", "#e0533f"),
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
const mix = (a: string, b: string, k: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`;
};
const alpha = (c: string, a: number) => `rgba(${rgb(c).join(",")},${a})`;
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  life: number;
  max: number;
  size: number;
  color: string;
  leaf: boolean;
}
interface Banner {
  text: string;
  sub: string;
  t: number;
}

export class Effects {
  particles: Particle[] = [];
  flashes: { rows: number[]; t: number }[] = [];
  trails: { cells: [number, number][]; to: [number, number][]; kind: Kind; t: number }[] = [];
  banner: Banner | null = null;
  shake = 0;
  locks: { cells: [number, number][]; t: number }[] = [];

  consume(events: BlockEvent[], s: State, pal: Palette, animate: boolean) {
    for (const e of events) {
      if (e.type === "clear") {
        const label = e.rows.length === 0 ? "T-spin" : e.tspin ? `T-spin ${["", "single", "double", "triple"][e.rows.length]}` : e.rows.length === 4 ? "Four rows" : "";
        const sub = [e.b2b ? "Back to back" : "", e.combo > 0 ? `Combo ×${e.combo + 1}` : "", e.perfect ? "Clear well" : "", `+${e.points.toLocaleString("en-US")}`].filter(Boolean).join(" · ");
        if (label || e.combo > 0 || e.perfect) this.banner = { text: label || (e.perfect ? "Clear well" : `Combo ×${e.combo + 1}`), sub, t: 1.4 };
        if (!animate) continue;
        this.flashes.push({ rows: e.rows, t: 0.28 });
        for (const y of e.rows)
          for (let x = 0; x < W; x++) {
            const k = s.grid[y * W + x] || 1;
            for (let n = 0; n < 2; n++)
              this.particles.push({
                x: BX + (x + 0.5) * C,
                y: BY + (y - HIDDEN + 0.5) * C,
                vx: (Math.random() - 0.5) * 260 + (x - 4.5) * 18,
                vy: -Math.random() * 240 - 60,
                rot: Math.random() * 6,
                vr: (Math.random() - 0.5) * 12,
                life: 0.9 + Math.random() * 0.5,
                max: 1.4,
                size: n ? 5 + Math.random() * 4 : 7 + Math.random() * 5,
                color: n ? pal.kinds[k] : mix(pal.kinds[k], "#ffffff", 0.35),
                leaf: n === 1 && Math.random() < 0.6,
              });
          }
        if (e.rows.length >= 4 || e.tspin) this.shake = Math.max(this.shake, 0.3);
      } else if (e.type === "hardDrop" && animate && e.cells > 1) {
        this.trails.push({ cells: e.from, to: [], kind: e.kind, t: 0.22 });
        this.shake = Math.max(this.shake, 0.12);
      } else if (e.type === "lock" && animate) {
        this.locks.push({ cells: e.cells, t: 0.18 });
      } else if (e.type === "level") {
        this.banner = { text: `Level ${e.level}`, sub: "Faster now", t: 1.4 };
      }
    }
  }

  update(dt: number) {
    for (const p of this.particles) {
      p.vy += 620 * dt;
      p.vx *= 1 - dt * 0.8;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter((f) => f.t > 0);
    for (const t of this.trails) t.t -= dt;
    this.trails = this.trails.filter((t) => t.t > 0);
    for (const l of this.locks) l.t -= dt;
    this.locks = this.locks.filter((l) => l.t > 0);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    this.shake = Math.max(0, this.shake - dt);
  }
}

export function soundFor(e: BlockEvent): SoundName | null {
  switch (e.type) {
    case "move":
      return "tap";
    case "rotate":
      return "turn";
    case "hardDrop":
      return "bonk";
    case "lock":
      return "clink";
    case "hold":
      return "swish";
    case "clear":
      return e.rows.length >= 4 || e.tspin ? "power" : e.rows.length ? "pop" : null;
    case "level":
      return "life";
    case "over":
      return "lose";
    default:
      return null;
  }
}

export class Renderer {
  private g: CanvasRenderingContext2D;
  private scale = 1;
  private tiles = new Map<string, HTMLCanvasElement>();
  private bg: HTMLCanvasElement | null = null;
  private frameTex: HTMLCanvasElement | null = null;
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

  private bake(pal: Palette) {
    const key = JSON.stringify(pal) + this.scale;
    if (key === this.key) return;
    this.key = key;
    this.tiles.clear();
    const px = Math.ceil(C * this.scale);
    for (let k = 1; k <= 7; k++) this.tiles.set(String(k), this.tile(pal.kinds[k], px, k));
    this.bg = this.background(pal);
    this.frameTex = this.frame(pal);
  }

  /** One polished tile: stone grain, bevelled edges, a soft gloss. */
  private tile(color: string, px: number, seed: number) {
    const c = document.createElement("canvas");
    c.width = c.height = px;
    const g = c.getContext("2d")!;
    const s = px / C;
    g.scale(s, s);
    const m = 1.2;
    const grad = g.createLinearGradient(0, 0, C, C);
    grad.addColorStop(0, mix(color, "#ffffff", 0.22));
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, mix(color, "#000000", 0.32));
    rr(g, m, m, C - 2 * m, C - 2 * m, 5);
    g.fillStyle = grad;
    g.fill();
    g.save();
    g.clip();
    // Stone grain: soft veins and flecks.
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      const y0 = hash(seed, i) * C;
      g.moveTo(-2, y0);
      g.bezierCurveTo(C * 0.3, y0 + (hash(seed, i + 9) - 0.5) * 16, C * 0.7, y0 + (hash(seed, i + 17) - 0.5) * 16, C + 2, y0 + (hash(seed, i + 25) - 0.5) * 10);
      g.strokeStyle = alpha(i % 2 ? "#ffffff" : "#000000", 0.07 + hash(seed, i + 3) * 0.06);
      g.lineWidth = 0.8 + hash(seed, i + 5) * 1.6;
      g.stroke();
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = alpha(hash(seed, i + 40) > 0.5 ? "#ffffff" : "#000000", 0.08);
      g.fillRect(hash(seed, i + 60) * C, hash(seed, i + 80) * C, 1, 1);
    }
    // Bevel: light top-left, dark bottom-right.
    g.lineWidth = 2.4;
    g.strokeStyle = alpha("#ffffff", 0.38);
    g.beginPath();
    g.moveTo(m + 2, C - m - 4);
    g.lineTo(m + 2, m + 2);
    g.lineTo(C - m - 4, m + 2);
    g.stroke();
    g.strokeStyle = alpha("#000000", 0.32);
    g.beginPath();
    g.moveTo(C - m - 2, m + 4);
    g.lineTo(C - m - 2, C - m - 2);
    g.lineTo(m + 4, C - m - 2);
    g.stroke();
    // Gloss.
    const gl = g.createRadialGradient(C * 0.32, C * 0.28, 0, C * 0.32, C * 0.28, C * 0.5);
    gl.addColorStop(0, alpha("#ffffff", 0.45));
    gl.addColorStop(1, alpha("#ffffff", 0));
    g.fillStyle = gl;
    g.fillRect(0, 0, C, C);
    // A small carved bamboo node in the middle.
    g.strokeStyle = alpha("#000000", 0.18);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(C * 0.32, C * 0.52);
    g.quadraticCurveTo(C * 0.5, C * 0.46, C * 0.68, C * 0.52);
    g.stroke();
    g.strokeStyle = alpha("#ffffff", 0.2);
    g.beginPath();
    g.moveTo(C * 0.32, C * 0.56);
    g.quadraticCurveTo(C * 0.5, C * 0.5, C * 0.68, C * 0.56);
    g.stroke();
    g.restore();
    rr(g, m, m, C - 2 * m, C - 2 * m, 5);
    g.strokeStyle = alpha(mix(color, "#000000", 0.55), 0.8);
    g.lineWidth = 1;
    g.stroke();
    return c;
  }

  /** The grove: a mist gradient with layers of bamboo stems and leaves. */
  private background(pal: Palette) {
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d")!;
    g.scale(this.scale, this.scale);
    const sky = g.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, pal.bgTop);
    sky.addColorStop(1, pal.bgBottom);
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let layer = 0; layer < 3; layer++) {
      const col = mix(pal.bamboo, pal.bgTop, 0.55 - layer * 0.25);
      for (let i = 0; i < 9; i++) {
        const x = hash(i, layer + 1) * VIEW_W;
        const w = 6 + layer * 4 + hash(i, layer + 7) * 5;
        const lean = (hash(i, layer + 3) - 0.5) * 30;
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x, VIEW_H + 4);
        g.lineTo(x + lean, -4);
        g.lineTo(x + lean + w, -4);
        g.lineTo(x + w, VIEW_H + 4);
        g.fill();
        // Nodes.
        g.strokeStyle = mix(col, "#000000", 0.25);
        g.lineWidth = 2;
        for (let y = hash(i, 11) * 80; y < VIEW_H; y += 70 + layer * 20) {
          const xx = x + (lean * (VIEW_H - y)) / VIEW_H;
          g.beginPath();
          g.moveTo(xx - 1, y);
          g.lineTo(xx + w + 1, y);
          g.stroke();
          if (hash(i, y) > 0.55) {
            // A spray of leaves.
            g.fillStyle = mix(col, "#000000", 0.1);
            for (let l = 0; l < 3; l++) {
              g.save();
              g.translate(xx + w / 2, y);
              g.rotate((hash(i, y + l) - 0.5) * 2 + (hash(i, y) > 0.8 ? Math.PI : 0));
              g.beginPath();
              g.ellipse(18, 0, 18, 3.2, 0.25, 0, Math.PI * 2);
              g.fill();
              g.restore();
            }
          }
        }
      }
    }
    // Mist bands.
    for (let i = 0; i < 4; i++) {
      const y = VIEW_H * (0.25 + i * 0.22);
      const m = g.createLinearGradient(0, y - 40, 0, y + 40);
      m.addColorStop(0, alpha(pal.bgTop, 0));
      m.addColorStop(0.5, alpha(mix(pal.bgTop, "#ffffff", 0.25), 0.18));
      m.addColorStop(1, alpha(pal.bgTop, 0));
      g.fillStyle = m;
      g.fillRect(0, y - 40, VIEW_W, 80);
    }
    // Side panels: dark lacquer trays.
    for (const [x, h] of [
      [0.3 * C, 13 * C],
      [14.3 * C, 16.4 * C],
    ] as const) {
      rr(g, x, BY, 3.4 * C, h, 12);
      g.fillStyle = alpha("#000000", 0.38);
      g.fill();
      g.strokeStyle = alpha(pal.frame, 0.7);
      g.lineWidth = 2;
      g.stroke();
    }
    return c;
  }

  /** The carved wooden frame of the well, with grain and corner caps. */
  private frame(pal: Palette) {
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d")!;
    g.scale(this.scale, this.scale);
    const x = BX - 10;
    const y = BY - 10;
    const w = W * C + 20;
    const h = H * C + 20;
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, 12);
    g.roundRect(BX - 1, BY - 1, W * C + 2, H * C + 2, 4);
    g.clip("evenodd");
    const wood = g.createLinearGradient(x, 0, x + w, 0);
    wood.addColorStop(0, pal.frameDark);
    wood.addColorStop(0.08, pal.frame);
    wood.addColorStop(0.92, pal.frame);
    wood.addColorStop(1, pal.frameDark);
    g.fillStyle = wood;
    g.fillRect(x, y, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = alpha(i % 3 ? "#000000" : "#ffffff", 0.06 + hash(i, 3) * 0.06);
      g.lineWidth = 0.6 + hash(i, 5);
      g.beginPath();
      const yy = y + hash(i, 1) * h;
      g.moveTo(x, yy);
      g.bezierCurveTo(x + w * 0.3, yy + (hash(i, 2) - 0.5) * 12, x + w * 0.7, yy + (hash(i, 4) - 0.5) * 12, x + w, yy);
      g.stroke();
    }
    g.restore();
    rr(g, x, y, w, h, 12);
    g.strokeStyle = alpha("#000000", 0.5);
    g.lineWidth = 2;
    g.stroke();
    rr(g, BX - 1, BY - 1, W * C + 2, H * C + 2, 4);
    g.strokeStyle = alpha("#000000", 0.6);
    g.stroke();
    // Brass corner caps.
    for (const [cx, cy] of [
      [x + 6, y + 6],
      [x + w - 6, y + 6],
      [x + 6, y + h - 6],
      [x + w - 6, y + h - 6],
    ]) {
      const b = g.createRadialGradient(cx - 1, cy - 1, 0, cx, cy, 6);
      b.addColorStop(0, "#fff2c4");
      b.addColorStop(0.5, pal.gold);
      b.addColorStop(1, mix(pal.gold, "#000000", 0.5));
      g.fillStyle = b;
      g.beginPath();
      g.arc(cx, cy, 5, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }

  private drawTile(kind: number, x: number, y: number, size = C, a = 1) {
    const t = this.tiles.get(String(kind));
    if (!t) return;
    const g = this.g;
    g.globalAlpha = a;
    g.drawImage(t, x, y, size, size);
    g.globalAlpha = 1;
  }

  private mini(kind: Kind, cx: number, cy: number, size: number) {
    const cells = cellsOf(kind, 0);
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const w = Math.max(...xs) - Math.min(...xs) + 1;
    const h = Math.max(...ys) - Math.min(...ys) + 1;
    for (const [x, y] of cells) this.drawTile(kind, cx + (x - Math.min(...xs) - w / 2) * size, cy + (y - Math.min(...ys) - h / 2) * size, size);
  }

  draw(s: State, fx: Effects, pal: Palette, t: number, animate: boolean) {
    this.bake(pal);
    const g = this.g;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.drawImage(this.bg!, 0, 0, VIEW_W, VIEW_H);
    const shake = animate && fx.shake > 0 ? fx.shake * 14 : 0;
    g.save();
    if (shake) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    // The well.
    g.fillStyle = pal.well;
    g.fillRect(BX, BY, W * C, H * C);
    const glow = g.createLinearGradient(0, BY, 0, BY + H * C);
    glow.addColorStop(0, alpha("#000000", 0.35));
    glow.addColorStop(0.3, alpha("#000000", 0));
    g.fillStyle = glow;
    g.fillRect(BX, BY, W * C, H * C);
    g.strokeStyle = pal.grid;
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 1; x < W; x++) {
      g.moveTo(BX + x * C, BY);
      g.lineTo(BX + x * C, BY + H * C);
    }
    for (let y = 1; y < H; y++) {
      g.moveTo(BX, BY + y * C);
      g.lineTo(BX + W * C, BY + y * C);
    }
    g.stroke();

    // Danger: the stack is near the top.
    let top = H;
    for (let y = HIDDEN; y < H + HIDDEN; y++) if (s.grid.slice(y * W, y * W + W).some(Boolean)) {
      top = y - HIDDEN;
      break;
    }
    if (top < 5 && !s.over) {
      const d = g.createLinearGradient(0, BY, 0, BY + 6 * C);
      d.addColorStop(0, alpha(pal.danger, 0.28 + (animate ? Math.sin(t * 6) * 0.08 : 0)));
      d.addColorStop(1, alpha(pal.danger, 0));
      g.fillStyle = d;
      g.fillRect(BX, BY, W * C, 6 * C);
    }

    g.save();
    g.beginPath();
    g.rect(BX, BY, W * C, H * C);
    g.clip();
    // Locked tiles (a cleared row fades as it flashes).
    const clearing = s.clearing ? s.clearing.rows : [];
    for (let y = HIDDEN; y < H + HIDDEN; y++)
      for (let x = 0; x < W; x++) {
        const k = s.grid[y * W + x];
        if (!k) continue;
        const fade = clearing.includes(y) && s.clearing ? Math.max(0, s.clearing.t / 0.28) : 1;
        this.drawTile(k, BX + x * C, BY + (y - HIDDEN) * C, C, fade);
      }
    for (const f of fx.flashes)
      for (const y of f.rows) {
        g.fillStyle = alpha("#ffffff", Math.min(0.75, f.t * 3));
        g.fillRect(BX, BY + (y - HIDDEN) * C, W * C, C);
      }
    // Hard-drop streaks.
    for (const tr of fx.trails) {
      const a = tr.t / 0.22;
      for (const [x, y] of tr.cells) {
        const gy = BY + (y - HIDDEN) * C;
        const streak = g.createLinearGradient(0, gy, 0, gy + C * 5);
        streak.addColorStop(0, alpha(pal.kinds[tr.kind], 0));
        streak.addColorStop(1, alpha(pal.kinds[tr.kind], 0.35 * a));
        g.fillStyle = streak;
        g.fillRect(BX + x * C + 4, gy, C - 8, C * 5);
      }
    }
    // Ghost and the falling shape.
    if (s.cur && !s.over) {
      const gy = ghostY(s);
      for (const [x, y] of pieceCells({ ...s.cur, y: gy })) {
        if (y < HIDDEN) continue;
        rr(g, BX + x * C + 3, BY + (y - HIDDEN) * C + 3, C - 6, C - 6, 4);
        g.fillStyle = alpha(pal.kinds[s.cur.kind], 0.12);
        g.fill();
        g.strokeStyle = alpha(pal.kinds[s.cur.kind], 0.55);
        g.lineWidth = 1.5;
        g.stroke();
      }
      for (const [x, y] of pieceCells(s.cur)) if (y >= HIDDEN - 1) this.drawTile(s.cur.kind, BX + x * C, BY + (y - HIDDEN) * C);
      // A gentle glow while it waits to lock on the ground.
      if (s.lockTimer > 0) {
        for (const [x, y] of pieceCells(s.cur)) {
          g.fillStyle = alpha("#ffffff", Math.min(0.3, s.lockTimer * 0.6));
          rr(g, BX + x * C + 1, BY + (y - HIDDEN) * C + 1, C - 2, C - 2, 5);
          g.fill();
        }
      }
    }
    for (const l of fx.locks)
      for (const [x, y] of l.cells) {
        g.fillStyle = alpha("#ffffff", l.t * 2);
        rr(g, BX + x * C + 1, BY + (y - HIDDEN) * C + 1, C - 2, C - 2, 5);
        g.fill();
      }
    g.restore();
    g.drawImage(this.frameTex!, 0, 0, VIEW_W, VIEW_H);

    // Particles: shards and leaves.
    for (const p of fx.particles) {
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, p.life / 0.5));
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = p.color;
      if (p.leaf) {
        g.beginPath();
        g.ellipse(0, 0, p.size, p.size * 0.28, 0, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.moveTo(-p.size / 2, -p.size / 3);
        g.lineTo(p.size / 2, -p.size / 2);
        g.lineTo(p.size / 3, p.size / 2);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
    g.restore();

    // Panels.
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    const label = (text: string, x: number, y: number) => {
      g.font = `800 ${C * 0.4}px ${pal.font}`;
      g.fillStyle = pal.muted;
      g.fillText(text.toUpperCase(), x, y);
    };
    const value = (text: string, x: number, y: number) => {
      g.font = `900 ${C * 0.72}px ${pal.font}`;
      g.fillStyle = pal.text;
      g.fillText(text, x, y);
    };
    const lx = 2 * C;
    label("Hold", lx, BY + 0.8 * C);
    if (s.hold) {
      g.globalAlpha = s.holdUsed ? 0.4 : 1;
      this.mini(s.hold, lx, BY + 2.3 * C, C * 0.7);
      g.globalAlpha = 1;
    }
    label("Level", lx, BY + 5 * C);
    value(String(s.level), lx, BY + 5.9 * C);
    label("Rows", lx, BY + 7.5 * C);
    value(String(s.lines), lx, BY + 8.4 * C);
    label("Score", lx, BY + 10 * C);
    g.font = `900 ${C * (s.score >= 100000 ? 0.48 : 0.6)}px ${pal.font}`;
    g.fillStyle = pal.gold;
    g.fillText(s.score.toLocaleString("en-US"), lx, BY + 10.8 * C);
    const rx = 16 * C;
    label("Next", rx, BY + 0.8 * C);
    s.queue.slice(0, 5).forEach((k, i) => this.mini(k, rx, BY + (2.3 + i * 3) * C, i === 0 ? C * 0.75 : C * 0.58));

    // Banner.
    if (fx.banner) {
      const b = fx.banner;
      const a = Math.min(1, b.t * 3);
      const y = BY + H * C * 0.38;
      g.globalAlpha = a;
      g.font = `900 ${C * 1.05}px ${pal.font}`;
      g.lineWidth = 6;
      g.strokeStyle = alpha("#000000", 0.55);
      g.strokeText(b.text, BX + (W * C) / 2, y);
      g.fillStyle = pal.gold;
      g.fillText(b.text, BX + (W * C) / 2, y);
      g.font = `800 ${C * 0.48}px ${pal.font}`;
      g.lineWidth = 4;
      g.strokeText(b.sub, BX + (W * C) / 2, y + C * 0.85);
      g.fillStyle = pal.text;
      g.fillText(b.sub, BX + (W * C) / 2, y + C * 0.85);
      g.globalAlpha = 1;
    }
  }

  /** Canvas point (CSS px) to a column of the well, or null outside it. */
  columnAt(cssX: number, cssWidth: number) {
    const x = (cssX / cssWidth) * VIEW_W - BX;
    return x < 0 || x > W * C ? null : Math.floor(x / C);
  }

  /** CSS pixels per cell. */
  cellPx(cssWidth: number) {
    return (cssWidth / VIEW_W) * C;
  }
}

export const shapeName = (k: Kind) => KIND_NAMES[k];
