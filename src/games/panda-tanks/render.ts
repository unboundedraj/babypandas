/**
 * Panda Tanks' look: a sunlit sandstone courtyard with walls of bound
 * bamboo bundles that cast soft shadows, two little tanks (treads that roll,
 * a riveted hull in the player's colour, a panda peeking out of the turret),
 * glowing shells with trails, tread marks, sparks and explosions. The arena
 * (floor, shadows, walls) is baked once per map and theme into an offscreen
 * canvas. Browser only. Colours come from `--tk-*` tokens and the player
 * colours.
 */
import { CELL, COLS, H, ROWS, TANK_R, W, wallAt, type Seat, type State, type TankEvent } from "./engine";

export interface Palette {
  floor: string;
  floorDark: string;
  grout: string;
  moss: string;
  bamboo: string;
  bambooLight: string;
  bambooDark: string;
  rope: string;
  shadow: string;
  ink: string;
  fur: string;
  tread: string;
  barrel: string;
  spark: string;
  smoke: string;
  players: [string, string];
}

/** Any CSS colour (oklch, hsl, …) as #rrggbb, by painting one pixel. */
function toHex(color: string, fallback: string): string {
  const [, g] = canvas(1, 1);
  g.fillStyle = fallback;
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  return `#${[r, gg, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function readPalette(colors: [string, string]): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--tk-${n}`).trim() || f;
  const pc = (c: string, f: string) => toHex(css.getPropertyValue(`--${c}`).trim() || f, f);
  return {
    floor: v("floor", "#d8c39c"),
    floorDark: v("floor-dark", "#bfa77c"),
    grout: v("grout", "#a48b62"),
    moss: v("moss", "#7f9a4a"),
    bamboo: v("bamboo", "#8fb04f"),
    bambooLight: v("bamboo-light", "#c4dc7f"),
    bambooDark: v("bamboo-dark", "#4f7128"),
    rope: v("rope", "#b48a4f"),
    shadow: v("shadow", "rgba(40, 26, 10, 0.34)"),
    ink: v("ink", "#1d1b22"),
    fur: v("fur", "#f8f5ee"),
    tread: v("tread", "#3a3540"),
    barrel: v("barrel", "#4a4352"),
    spark: v("spark", "#ffd36b"),
    smoke: v("smoke", "#6d6459"),
    players: [pc(colors[0], "#3b82f6"), pc(colors[1], "#ec4899")],
  };
}

function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}
function rgb(c: string): [number, number, number] {
  const t = c.trim();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(t);
  if (short) return [1, 2, 3].map((i) => parseInt(short[i] + short[i], 16)) as [number, number, number];
  const m = /^#([0-9a-f]{6})/i.exec(t);
  if (m) {
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  const f = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(t);
  if (f) return [Number(f[1]), Number(f[2]), Number(f[3])];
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

type Particle = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; color: string; kind: "spark" | "smoke" | "debris" | "ring" | "flash" };
type Mark = { x: number; y: number; a: number; life: number };

export class Effects {
  parts: Particle[] = [];
  marks: Mark[] = [];
  trails = new Map<number, { x: number; y: number }[]>();
  shake = 0;
  private lastTread: [number, number] = [0, 0];

  consume(events: TankEvent[], pal: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "fire") {
        this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, r: 10, life: 0, max: 0.09, color: pal.spark, kind: "flash" });
        if (motion)
          for (let i = 0; i < 4; i++) {
            const a = e.a + (Math.random() - 0.5) * 0.8;
            this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, r: 4 + Math.random() * 3, life: 0, max: 0.45, color: pal.smoke, kind: "smoke" });
          }
      }
      if (e.type === "bounce" && motion)
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2;
          this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 1.5, life: 0, max: 0.22, color: pal.spark, kind: "spark" });
        }
      if (e.type === "fizzle") this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, r: 6, life: 0, max: 0.25, color: pal.smoke, kind: "smoke" });
      if (e.type === "hit") {
        this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, r: 8, life: 0, max: 0.5, color: pal.spark, kind: "ring" });
        this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, r: 30, life: 0, max: 0.16, color: pal.spark, kind: "flash" });
        if (motion) {
          this.shake = 0.4;
          for (let i = 0; i < 26; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 60 + Math.random() * 220;
            this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.5 + Math.random() * 2.5, life: 0, max: 0.4 + Math.random() * 0.5, color: i % 3 ? pal.spark : pal.players[e.seat], kind: i % 3 ? "spark" : "debris" });
          }
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, r: 8 + Math.random() * 8, life: 0, max: 0.9 + Math.random() * 0.6, color: pal.smoke, kind: "smoke" });
          }
        }
      }
    }
  }

  /** Lays tread marks behind moving tanks and keeps shell trails. */
  track(s: State) {
    s.tanks.forEach((t, i) => {
      if (!t.alive) return;
      if (Math.abs(t.tread - this.lastTread[i]) > 7) {
        this.lastTread[i] = t.tread;
        this.marks.push({ x: t.x, y: t.y, a: t.a, life: 0 });
        if (this.marks.length > 260) this.marks.shift();
      }
    });
    const seen = new Set<number>();
    for (const sh of s.shells) {
      seen.add(sh.id);
      const tr = this.trails.get(sh.id) ?? [];
      tr.push({ x: sh.x, y: sh.y });
      if (tr.length > 9) tr.shift();
      this.trails.set(sh.id, tr);
    }
    for (const id of this.trails.keys()) if (!seen.has(id)) this.trails.delete(id);
  }

  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.parts) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const drag = p.kind === "smoke" ? 0.9 : 0.94;
      p.vx *= Math.pow(drag, dt * 60);
      p.vy *= Math.pow(drag, dt * 60);
      if (p.kind === "smoke") p.r += 14 * dt;
      if (p.kind === "ring") p.r += 160 * dt;
    }
    this.parts = this.parts.filter((p) => p.life < p.max);
    for (const m of this.marks) m.life += dt;
    this.marks = this.marks.filter((m) => m.life < 9);
  }

  clear() {
    this.parts = [];
    this.marks = [];
    this.trails.clear();
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private baked: { pal: Palette; map: number; k: number; c: HTMLCanvasElement } | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(W * k);
    this.canvas.height = Math.round(H * k);
    this.baked = null;
  }

  /** Floor, wall shadows and walls for one map. */
  private arena(pal: Palette, map: number): HTMLCanvasElement {
    if (this.baked && this.baked.pal === pal && this.baked.map === map && this.baked.k === this.k) return this.baked.c;
    const k = this.k;
    const [c, g] = canvas(W * k, H * k);
    g.scale(k, k);
    // Sandstone paving: slabs in staggered rows with grout, grain and a little moss.
    g.fillStyle = pal.grout;
    g.fillRect(0, 0, W, H);
    const slabH = 40;
    for (let row = 0; row < H / slabH; row++) {
      const off = row % 2 ? 30 : 0;
      for (let x = -off; x < W; x += 60) {
        const tone = hash(row, x) * 0.5;
        const gr = g.createLinearGradient(x, row * slabH, x + 60, row * slabH + slabH);
        gr.addColorStop(0, mix(pal.floor, "#ffffff", 0.08 + tone * 0.1));
        gr.addColorStop(1, mix(pal.floor, pal.floorDark, 0.3 + tone * 0.5));
        g.fillStyle = gr;
        g.beginPath();
        g.roundRect(x + 1.2, row * slabH + 1.2, 57.6, slabH - 2.4, 3);
        g.fill();
      }
    }
    // Grain speckles and a few cracks.
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = hash(i, 3) > 0.5 ? alpha("#ffffff", 0.08) : alpha(pal.floorDark, 0.28);
      g.fillRect(hash(i, 1) * W, hash(i, 2) * H, 1 + hash(i, 4) * 1.5, 1 + hash(i, 5) * 1.5);
    }
    g.strokeStyle = alpha(pal.grout, 0.55);
    g.lineWidth = 0.8;
    for (let i = 0; i < 26; i++) {
      let x = hash(i, 6) * W;
      let y = hash(i, 7) * H;
      g.beginPath();
      g.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        x += (hash(i, j + 8) - 0.5) * 22;
        y += (hash(j, i + 8) - 0.5) * 22;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      g.fillStyle = alpha(pal.moss, 0.25 + hash(i, 9) * 0.3);
      g.beginPath();
      g.ellipse(hash(i, 10) * W, hash(i, 11) * H, 2 + hash(i, 12) * 6, 1.5 + hash(i, 13) * 3, hash(i, 14) * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Soft shadows of the walls, cast down and to the right.
    g.save();
    g.filter = `blur(${Math.max(1, 4 * k)}px)`;
    g.fillStyle = pal.shadow;
    for (let cy = 0; cy < ROWS; cy++)
      for (let cx = 0; cx < COLS; cx++) if (wallAt(map, cx, cy)) g.fillRect(cx * CELL + 7, cy * CELL + 9, CELL, CELL);
    g.restore();
    // Walls: bundles of bamboo stalks bound with rope, lit from the top left.
    for (let cy = 0; cy < ROWS; cy++)
      for (let cx = 0; cx < COLS; cx++) {
        if (!wallAt(map, cx, cy)) continue;
        const x = cx * CELL;
        const y = cy * CELL;
        const vertical = (wallAt(map, cx, cy - 1) || wallAt(map, cx, cy + 1)) && !(wallAt(map, cx - 1, cy) || wallAt(map, cx + 1, cy));
        g.save();
        g.beginPath();
        g.rect(x, y, CELL, CELL);
        g.clip();
        g.fillStyle = pal.bambooDark;
        g.fillRect(x, y, CELL, CELL);
        const n = 5;
        for (let i = 0; i < n; i++) {
          const w = CELL / n;
          const p = i * w;
          const gr = vertical ? g.createLinearGradient(x + p, 0, x + p + w, 0) : g.createLinearGradient(0, y + p, 0, y + p + w);
          gr.addColorStop(0, pal.bambooLight);
          gr.addColorStop(0.45, pal.bamboo);
          gr.addColorStop(1, pal.bambooDark);
          g.fillStyle = gr;
          if (vertical) g.fillRect(x + p + 0.6, y, w - 1.2, CELL);
          else g.fillRect(x, y + p + 0.6, CELL, w - 1.2);
          // Nodes.
          g.fillStyle = alpha(pal.bambooDark, 0.75);
          const node = ((hash(cx * 7 + i, cy) * 0.6 + 0.2) * CELL) | 0;
          if (vertical) g.fillRect(x + p + 0.6, y + node, w - 1.2, 1.6);
          else g.fillRect(x + node, y + p + 0.6, 1.6, w - 1.2);
        }
        // Rope binding.
        g.fillStyle = pal.rope;
        if (vertical) g.fillRect(x, y + CELL / 2 - 2.5, CELL, 5);
        else g.fillRect(x + CELL / 2 - 2.5, y, 5, CELL);
        g.fillStyle = alpha(pal.ink, 0.25);
        for (let j = 0; j < 5; j++) {
          if (vertical) g.fillRect(x + j * 8 + 2, y + CELL / 2 - 2.5, 1, 5);
          else g.fillRect(x + CELL / 2 - 2.5, y + j * 8 + 2, 5, 1);
        }
        g.restore();
        // Bevel: lit top-left edges, shaded bottom-right where the wall ends.
        if (!wallAt(map, cx, cy - 1)) {
          g.fillStyle = alpha("#ffffff", 0.28);
          g.fillRect(x, y, CELL, 2);
        }
        if (!wallAt(map, cx - 1, cy)) {
          g.fillStyle = alpha("#ffffff", 0.18);
          g.fillRect(x, y, 2, CELL);
        }
        if (!wallAt(map, cx, cy + 1)) {
          g.fillStyle = alpha(pal.ink, 0.35);
          g.fillRect(x, y + CELL - 3, CELL, 3);
        }
        if (!wallAt(map, cx + 1, cy)) {
          g.fillStyle = alpha(pal.ink, 0.25);
          g.fillRect(x + CELL - 2, y, 2, CELL);
        }
      }
    // Warm light from the top left, a vignette at the corners.
    const light = g.createRadialGradient(W * 0.3, H * 0.2, 40, W * 0.5, H * 0.5, W * 0.75);
    light.addColorStop(0, alpha("#fff4d8", 0.16));
    light.addColorStop(1, alpha(pal.ink, 0.22));
    g.fillStyle = light;
    g.fillRect(0, 0, W, H);
    this.baked = { pal, map, k, c };
    return c;
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    const g = this.ctx;
    const k = this.k;
    const sx = fx.shake > 0 ? (Math.random() - 0.5) * 12 * fx.shake : 0;
    const sy = fx.shake > 0 ? (Math.random() - 0.5) * 12 * fx.shake : 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.arena(pal, s.map), sx * k, sy * k);
    g.setTransform(k, 0, 0, k, sx * k, sy * k);

    // Tread marks.
    for (const m of fx.marks) {
      g.save();
      g.translate(m.x, m.y);
      g.rotate(m.a);
      g.fillStyle = alpha(pal.ink, 0.13 * (1 - m.life / 9));
      g.fillRect(-3, -TANK_R + 1, 6, 5);
      g.fillRect(-3, TANK_R - 6, 6, 5);
      g.restore();
    }

    // Shells with glowing trails.
    for (const sh of s.shells) {
      const color = pal.players[sh.owner];
      const tr = fx.trails.get(sh.id);
      if (tr && tr.length > 1) {
        g.lineCap = "round";
        for (let i = 1; i < tr.length; i++) {
          g.strokeStyle = alpha(color, (i / tr.length) * 0.45);
          g.lineWidth = 2 + (i / tr.length) * 3;
          g.beginPath();
          g.moveTo(tr[i - 1].x, tr[i - 1].y);
          g.lineTo(tr[i].x, tr[i].y);
          g.stroke();
        }
      }
      const glow = g.createRadialGradient(sh.x, sh.y, 1, sh.x, sh.y, 13);
      glow.addColorStop(0, alpha(color, 0.55));
      glow.addColorStop(1, alpha(color, 0));
      g.fillStyle = glow;
      g.fillRect(sh.x - 13, sh.y - 13, 26, 26);
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(sh.x, sh.y, 3.2, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 1.4;
      g.stroke();
    }

    s.tanks.forEach((t, i) => this.drawTank(g, t, i as Seat, pal));
    void time;
    void moving;

    // Particles.
    for (const p of fx.parts) {
      const f = 1 - p.life / p.max;
      if (p.kind === "smoke") {
        g.fillStyle = alpha(p.color, 0.35 * f);
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g.fill();
      } else if (p.kind === "ring") {
        g.strokeStyle = alpha(p.color, 0.7 * f);
        g.lineWidth = 3 * f + 0.5;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === "flash") {
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        gr.addColorStop(0, alpha("#ffffff", 0.9 * f));
        gr.addColorStop(0.4, alpha(p.color, 0.6 * f));
        gr.addColorStop(1, alpha(p.color, 0));
        g.fillStyle = gr;
        g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      } else {
        g.fillStyle = alpha(p.color, f);
        if (p.kind === "debris") g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 1.4);
        else {
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  private drawTank(g: CanvasRenderingContext2D, t: State["tanks"][number], seat: Seat, pal: Palette) {
    const color = pal.players[seat];
    g.save();
    g.translate(t.x, t.y);
    if (!t.alive) {
      // A scorched wreck.
      g.rotate(t.a);
      g.fillStyle = alpha(pal.ink, 0.35);
      g.beginPath();
      g.ellipse(2, 3, 19, 15, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = mix(color, pal.ink, 0.65);
      g.beginPath();
      g.roundRect(-13, -11, 26, 22, 5);
      g.fill();
      g.restore();
      return;
    }
    // Shadow.
    g.fillStyle = alpha(pal.ink, 0.28);
    g.beginPath();
    g.ellipse(3, 5, 19, 16, t.a, 0, Math.PI * 2);
    g.fill();
    g.rotate(t.a);
    // Treads with rolling links.
    for (const side of [-1, 1]) {
      const ty = side * 11.5;
      g.fillStyle = pal.tread;
      g.beginPath();
      g.roundRect(-17, ty - 5, 34, 10, 4);
      g.fill();
      g.save();
      g.beginPath();
      g.roundRect(-17, ty - 5, 34, 10, 4);
      g.clip();
      g.fillStyle = alpha("#ffffff", 0.18);
      const off = (((t.tread * (side === 1 ? 1 : 1)) % 5) + 5) % 5;
      for (let x = -19 + off; x < 18; x += 5) g.fillRect(x, ty - 5, 1.6, 10);
      g.restore();
    }
    // Hull.
    const hull = g.createLinearGradient(-12, -10, 10, 12);
    hull.addColorStop(0, mix(color, "#ffffff", 0.35));
    hull.addColorStop(0.55, color);
    hull.addColorStop(1, mix(color, pal.ink, 0.35));
    g.fillStyle = hull;
    g.beginPath();
    g.roundRect(-14, -9, 28, 18, 5);
    g.fill();
    g.strokeStyle = alpha(pal.ink, 0.35);
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = alpha(pal.ink, 0.3);
    for (const [rx, ry] of [[-11, -6], [-11, 6], [11, -6], [11, 6]]) {
      g.beginPath();
      g.arc(rx, ry, 1.1, 0, Math.PI * 2);
      g.fill();
    }
    // Barrel.
    g.fillStyle = pal.barrel;
    g.beginPath();
    g.roundRect(4, -2.6, 20, 5.2, 2);
    g.fill();
    g.fillStyle = alpha("#ffffff", 0.2);
    g.fillRect(6, -2.2, 16, 1.4);
    g.fillStyle = mix(pal.barrel, pal.ink, 0.3);
    g.fillRect(21, -3.2, 3.5, 6.4);
    // Turret: a panda's head peeking out, looking where the tank aims.
    g.fillStyle = mix(color, pal.ink, 0.2);
    g.beginPath();
    g.arc(-1, 0, 9.5, 0, Math.PI * 2);
    g.fill();
    const fur = g.createRadialGradient(-3, -2, 1, -1, 0, 8);
    fur.addColorStop(0, "#ffffff");
    fur.addColorStop(1, pal.fur);
    g.fillStyle = pal.ink;
    g.beginPath();
    g.arc(-4, -6.2, 2.8, 0, Math.PI * 2);
    g.arc(-4, 6.2, 2.8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = fur;
    g.beginPath();
    g.arc(-1, 0, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.ellipse(2, -2.6, 2.2, 1.6, 0.4, 0, Math.PI * 2);
    g.ellipse(2, 2.6, 2.2, 1.6, -0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(2.6, -2.6, 0.6, 0, Math.PI * 2);
    g.arc(2.6, 2.6, 0.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.arc(5, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

/** Sound for an event. */
export function soundFor(e: TankEvent): "pop" | "clink" | "boomBig" | "tap" | "win" | null {
  switch (e.type) {
    case "fire":
      return "pop";
    case "bounce":
      return "clink";
    case "hit":
      return "boomBig";
    case "fizzle":
      return "tap";
    case "over":
      return "win";
    default:
      return null;
  }
}

