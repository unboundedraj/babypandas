/**
 * Lantern Pop's look: a lantern festival at night. Glowing paper lanterns
 * (ribbed, with gold caps and tassels) are baked once per colour; the
 * background (indigo sky, soft bokeh lights, misty hills, a temple roofline)
 * is baked once per size and theme. A panda works a bamboo launcher at the
 * bottom. Pops burst into sparks and paper bits; cut-loose lanterns fall.
 * Browser only; colours from `--lp-*` tokens.
 */
import { DANGER, H, LAUNCH, R, W, cellCenter, rowCells, trace, type LanternEvent, type State } from "./engine";

export interface Palette {
  lanterns: string[];
  skyTop: string;
  skyBottom: string;
  hill: string;
  roof: string;
  gold: string;
  ink: string;
  fur: string;
  bamboo: string;
  rope: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--lp-${n}`).trim() || f;
  return {
    lanterns: [v("red", "#e2483d"), v("gold", "#f0b53c"), v("jade", "#3fb38a"), v("blue", "#4a83e0"), v("pink", "#e865a5"), v("violet", "#8d63d6")],
    skyTop: v("sky-top", "#0d1233"),
    skyBottom: v("sky-bottom", "#3b2a5c"),
    hill: v("hill", "#231c3d"),
    roof: v("roof", "#120f22"),
    gold: v("trim", "#f6d27a"),
    ink: v("ink", "#1d1b24"),
    fur: v("fur", "#f8f5ee"),
    bamboo: v("bamboo", "#7fae45"),
    rope: v("rope", "#c99a5a"),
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
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(", ")})`;
};
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext("2d")!];
}

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; paper: boolean; rot: number };
type Faller = { x: number; y: number; vx: number; vy: number; color: number; rot: number; vr: number; life: number };
type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  sparks: Spark[] = [];
  fallers: Faller[] = [];
  popups: Popup[] = [];
  shake = 0;
  consume(events: LanternEvent[], s: State, pal: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "pop") {
        let sx = 0;
        let sy = 0;
        for (const c of e.cells) {
          const p = cellCenter(s, c.r, c.c);
          sx += p.x;
          sy += p.y;
          const n = motion ? 9 : 3;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 60 + Math.random() * 200;
            this.sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: 0.5 + Math.random() * 0.5, color: i % 3 === 0 ? pal.gold : pal.lanterns[c.color], size: 2 + Math.random() * 3, paper: i % 2 === 0, rot: Math.random() * 6 });
          }
        }
        this.popups.push({ x: sx / e.cells.length, y: sy / e.cells.length, text: `+${e.cells.length * 10}`, life: 0 });
      }
      if (e.type === "drop") {
        for (const c of e.cells) {
          const p = cellCenter(s, c.r, c.c);
          this.fallers.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 80, vy: -60 - Math.random() * 80, color: c.color, rot: 0, vr: (Math.random() - 0.5) * 6, life: 0 });
        }
        const n = e.cells.length;
        const p = cellCenter(s, e.cells[0].r, e.cells[0].c);
        this.popups.push({ x: p.x, y: p.y + 20, text: `+${n * 20 * (1 + Math.floor(n / 6))}`, life: 0.05 });
      }
      if (e.type === "lower" && motion) this.shake = 0.25;
      if (e.type === "clear") this.popups.push({ x: W / 2, y: H / 2, text: `Level ${e.level}`, life: 0 });
    }
  }
  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.sparks) {
      p.life += dt;
      p.vy += (p.paper ? 120 : 260) * dt;
      p.vx *= p.paper ? 0.97 : 0.99;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += dt * 6;
    }
    this.sparks = this.sparks.filter((p) => p.life < p.max);
    for (const f of this.fallers) {
      f.life += dt;
      f.vy += 900 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.vr * dt;
    }
    this.fallers = this.fallers.filter((f) => f.y < H + 60);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 1);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private bg: HTMLCanvasElement | null = null;
  private sprites: HTMLCanvasElement[] = [];
  private baked: Palette | null = null;
  aim = Math.PI / 2;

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

  private bake(pal: Palette) {
    this.baked = pal;
    const k = this.k;
    // Background.
    const [c, g] = canvas(W * k, H * k);
    g.scale(k, k);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(1, pal.skyBottom);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = alpha("#ffffff", 0.2 + hash(i, 1) * 0.5);
      g.fillRect(hash(i, 2) * W, hash(i, 3) * H * 0.7, 1.2, 1.2);
    }
    // Distant lanterns, out of focus.
    for (let i = 0; i < 26; i++) {
      const x = hash(i, 4) * W;
      const y = H * 0.35 + hash(i, 5) * H * 0.45;
      const r = 4 + hash(i, 6) * 10;
      const col = pal.lanterns[i % pal.lanterns.length];
      const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.2);
      gr.addColorStop(0, alpha(mix(col, "#ffffff", 0.3), 0.35));
      gr.addColorStop(1, alpha(col, 0));
      g.fillStyle = gr;
      g.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
    }
    // Misty hills and a temple roofline at the bottom.
    g.fillStyle = alpha(pal.hill, 0.9);
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, H - 120 - Math.sin(x / 60) * 14 - Math.sin(x / 23) * 5);
    g.lineTo(W, H);
    g.fill();
    g.fillStyle = pal.roof;
    g.beginPath();
    g.moveTo(-10, H);
    g.lineTo(-10, H - 70);
    g.quadraticCurveTo(30, H - 76, 60, H - 92);
    g.lineTo(110, H - 92);
    g.quadraticCurveTo(140, H - 76, 170, H - 70);
    g.lineTo(226, H - 70);
    g.quadraticCurveTo(256, H - 76, 286, H - 92);
    g.lineTo(336, H - 92);
    g.quadraticCurveTo(366, H - 76, W + 10, H - 70);
    g.lineTo(W + 10, H);
    g.fill();
    // Warm windows in the temple.
    for (let i = 0; i < 9; i++) {
      g.fillStyle = alpha(pal.gold, 0.5);
      g.fillRect(20 + i * 42, H - 52, 10, 14);
    }
    this.bg = c;
    // Lantern sprites, one per colour.
    this.sprites = pal.lanterns.map((col) => {
      const s = R * 2 + 16;
      const [lc, lg] = canvas(s * k, s * k);
      lg.scale(k, k);
      const cx = s / 2;
      const cy = s / 2;
      const glow = lg.createRadialGradient(cx, cy, R * 0.4, cx, cy, s / 2);
      glow.addColorStop(0, alpha(col, 0.45));
      glow.addColorStop(1, alpha(col, 0));
      lg.fillStyle = glow;
      lg.fillRect(0, 0, s, s);
      const body = lg.createRadialGradient(cx - R * 0.25, cy - R * 0.3, 1, cx, cy, R);
      body.addColorStop(0, mix(col, "#fff6d6", 0.7));
      body.addColorStop(0.55, col);
      body.addColorStop(1, mix(col, pal.ink, 0.35));
      lg.fillStyle = body;
      lg.beginPath();
      lg.ellipse(cx, cy, R * 0.98, R * 0.86, 0, 0, Math.PI * 2);
      lg.fill();
      lg.strokeStyle = alpha(mix(col, pal.ink, 0.4), 0.55);
      lg.lineWidth = 1;
      for (const f of [-0.6, -0.25, 0.25, 0.6]) {
        lg.beginPath();
        lg.ellipse(cx, cy, Math.abs(f) * R, R * 0.86, 0, 0, Math.PI * 2);
        lg.stroke();
      }
      lg.fillStyle = pal.gold;
      lg.fillRect(cx - R * 0.45, cy - R * 0.98, R * 0.9, 4);
      lg.fillRect(cx - R * 0.45, cy + R * 0.98 - 4, R * 0.9, 4);
      lg.fillStyle = alpha(pal.gold, 0.9);
      lg.fillRect(cx - 1, cy + R * 0.98, 2, 6);
      lg.fillStyle = alpha("#ffffff", 0.35);
      lg.beginPath();
      lg.ellipse(cx - R * 0.38, cy - R * 0.35, R * 0.18, R * 0.3, -0.4, 0, Math.PI * 2);
      lg.fill();
      return lc;
    });
  }

  private lantern(g: CanvasRenderingContext2D, x: number, y: number, color: number, scale = 1, rot = 0) {
    const img = this.sprites[color % this.sprites.length];
    if (!img) return;
    const s = (R * 2 + 16) * scale;
    if (rot) {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.drawImage(img, -s / 2, -s / 2, s, s);
      g.restore();
    } else g.drawImage(img, x - s / 2, y - s / 2, s, s);
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    if (this.baked !== pal) this.bake(pal);
    const g = this.ctx;
    const k = this.k;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bg) g.drawImage(this.bg, 0, 0);
    const shake = fx.shake > 0 ? (Math.random() - 0.5) * 8 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, shake * k, 0);
    // The string the top row hangs from.
    g.strokeStyle = alpha(pal.rope, 0.8);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 3);
    for (let x = 0; x <= W; x += 12) g.lineTo(x, 3 + Math.sin(x / 30 + (moving ? time : 0)) * 1.2);
    g.stroke();
    // The cluster (gently swaying).
    for (let r = 0; r < s.grid.length; r++)
      for (let c = 0; c < rowCells(s, r); c++) {
        const v = s.grid[r][c];
        if (v < 0) continue;
        const p = cellCenter(s, r, c);
        const sway = moving ? Math.sin(time * 1.6 + r * 0.7 + c * 0.4) * 0.04 : 0;
        this.lantern(g, p.x, p.y, v, 1, sway);
      }
    // The line the cluster must not cross.
    const low = s.grid.reduce((m, row, r) => (row.some((v) => v >= 0) ? r : m), -1);
    const near = low >= 0 ? Math.max(0, 1 - (DANGER - (cellCenter(s, low, 0).y + R)) / 90) : 0;
    g.setLineDash([6, 6]);
    g.strokeStyle = alpha(near > 0.5 ? "#ff6b5e" : "#ffffff", 0.25 + near * 0.5);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, DANGER);
    g.lineTo(W, DANGER);
    g.stroke();
    g.setLineDash([]);
    // Aim line.
    if (s.phase === "play" && !s.shot) {
      const pts = trace(s, this.aim, 700);
      g.fillStyle = alpha("#ffffff", 0.55);
      let dist = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const seg = Math.hypot(b.x - a.x, b.y - a.y);
        for (let d = (14 - (dist % 14)) % 14; d < seg; d += 14) {
          const t = d / seg;
          g.beginPath();
          g.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2, 0, Math.PI * 2);
          g.fill();
        }
        dist += seg;
      }
    }
    // The shot in flight.
    if (s.shot) this.lantern(g, s.shot.x, s.shot.y, s.shot.color);
    // Falling lanterns.
    for (const f of fx.fallers) this.lantern(g, f.x, f.y, f.color, 1, f.rot);
    // The launcher: a panda behind a bamboo tube.
    this.launcher(g, s, pal);
    // Sparks and paper bits.
    for (const p of fx.sparks) {
      const a = 1 - p.life / p.max;
      g.fillStyle = alpha(p.color, a);
      if (p.paper) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
        g.restore();
      } else {
        g.beginPath();
        g.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.textAlign = "center";
    for (const p of fx.popups) {
      g.globalAlpha = Math.max(0, 1 - p.life);
      g.font = `900 ${p.text.startsWith("Level") ? 30 : 16}px ${pal.font}`;
      g.fillStyle = alpha(pal.ink, 0.5);
      g.fillText(p.text, p.x + 1, p.y - p.life * 30 + 1);
      g.fillStyle = pal.gold;
      g.fillText(p.text, p.x, p.y - p.life * 30);
    }
    g.globalAlpha = 1;
  }

  private launcher(g: CanvasRenderingContext2D, s: State, pal: Palette) {
    const { x, y } = LAUNCH;
    // Tube pointing along the aim.
    g.save();
    g.translate(x, y);
    g.rotate(-this.aim + Math.PI / 2);
    const tube = g.createLinearGradient(-9, 0, 9, 0);
    tube.addColorStop(0, mix(pal.bamboo, pal.ink, 0.3));
    tube.addColorStop(0.4, mix(pal.bamboo, "#ffffff", 0.25));
    tube.addColorStop(1, mix(pal.bamboo, pal.ink, 0.35));
    g.fillStyle = tube;
    g.beginPath();
    g.roundRect(-9, -44, 18, 44, 5);
    g.fill();
    g.fillStyle = alpha(pal.ink, 0.25);
    g.fillRect(-9, -26, 18, 2.5);
    g.restore();
    // Loaded lantern at the base.
    if (s.phase === "play" && !s.shot) this.lantern(g, x, y, s.current, 0.9);
    // The panda, to the left, and the next lantern in its paws.
    const px = x - 70;
    const py = y + 24;
    g.fillStyle = pal.ink;
    g.beginPath();
    g.arc(px - 13, py - 30, 7, 0, Math.PI * 2);
    g.arc(px + 13, py - 30, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.fur;
    g.beginPath();
    g.ellipse(px, py, 24, 20, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(px, py - 20, 17, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.ellipse(px - 6.5, py - 21, 4, 5.2, -0.4, 0, Math.PI * 2);
    g.ellipse(px + 6.5, py - 21, 4, 5.2, 0.4, 0, Math.PI * 2);
    g.ellipse(px, py - 13, 2.6, 1.8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(px - 5.5 + Math.cos(this.aim) * 1.4, py - 22, 1.2, 0, Math.PI * 2);
    g.arc(px + 7.5 + Math.cos(this.aim) * 1.4, py - 22, 1.2, 0, Math.PI * 2);
    g.fill();
    this.lantern(g, px + 18, py + 2, s.next, 0.62);
    g.fillStyle = pal.ink;
    g.beginPath();
    g.ellipse(px + 10, py + 6, 7, 5, 0.3, 0, Math.PI * 2);
    g.ellipse(px + 26, py + 8, 6, 5, -0.3, 0, Math.PI * 2);
    g.fill();
  }
}

export function soundFor(e: LanternEvent): "swish" | "clink" | "tap" | "pop" | "power" | "bonk" | "win" | "lose" | null {
  switch (e.type) {
    case "fire":
      return "swish";
    case "bounce":
      return "clink";
    case "stick":
      return "tap";
    case "pop":
      return "pop";
    case "drop":
      return "power";
    case "lower":
      return "bonk";
    case "clear":
      return "win";
    case "over":
      return "lose";
  }
}
