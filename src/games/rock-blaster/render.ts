/**
 * Rock Blaster drawing (browser only): a neon look on deep space. Glow comes
 * from layered strokes with additive blending, explosions are particles,
 * shock rings and score popups, and the camera shakes on big hits. The game
 * world is W×H units, scaled to fit the canvas.
 */
import { H, ROCK_R, SHIP_R, W, type World, type WorldEvent } from "./engine";

export interface Palette {
  space: string;
  space2: string;
  nebula1: string;
  nebula2: string;
  star: string;
  ships: string[];
  rocks: string[];
  saucer: string;
  shot: string;
  enemyShot: string;
  flame: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) =>
    css.getPropertyValue(`--rb-${name}`).trim() || fallback;
  return {
    space: v("space", "#060a19"),
    space2: v("space-2", "#101a3d"),
    nebula1: v("nebula-1", "#2f5bea"),
    nebula2: v("nebula-2", "#d23f8a"),
    star: v("star", "#e8eeff"),
    ships: [1, 2, 3, 4].map((i) => v(`ship-${i}`, "#5aa9ff")),
    rocks: [1, 2, 3, 4].map((i) => v(`rock-${i}`, "#8f9bff")),
    saucer: v("saucer", "#c8ff5a"),
    shot: v("shot", "#fff3bf"),
    enemyShot: v("enemy-shot", "#ff5d5d"),
    flame: v("flame", "#ffb347"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

/* ---------------- shapes ---------------- */

const VERTS = 11;
const shapeCache = new Map<number, number[]>();
/** The same bumpy outline for a rock id on every device. */
export function rockShape(id: number): number[] {
  let shape = shapeCache.get(id);
  if (shape) return shape;
  let h = (id * 2654435761) >>> 0;
  shape = [];
  for (let i = 0; i < VERTS; i++) {
    h = (h ^ (h << 13)) >>> 0;
    h = (h ^ (h >>> 17)) >>> 0;
    h = (h ^ (h << 5)) >>> 0;
    shape.push(0.74 + ((h % 1000) / 1000) * 0.38);
  }
  if (shapeCache.size > 4000) shapeCache.clear();
  shapeCache.set(id, shape);
  return shape;
}

/* ---------------- effects ---------------- */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  to: number;
  life: number;
  max: number;
  color: string;
  width: number;
}
interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  spin: number;
  len: number;
  life: number;
  max: number;
  color: string;
}
interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

const MAX_PARTICLES = 700;

export class Effects {
  particles: Particle[] = [];
  rings: Ring[] = [];
  shards: Shard[] = [];
  popups: Popup[] = [];
  shake = 0;
  flash = 0;
  /** Stars drift against the local ship's motion. */
  drift = { x: 0, y: 0 };
  private seed = 12345;

  private rand() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  burst(
    x: number,
    y: number,
    count: number,
    colors: string[],
    speed: number,
    life: number,
    size = 2,
  ) {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.25 + this.rand() * 0.9);
      const l = life * (0.5 + this.rand() * 0.7);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: l,
        max: l,
        color: colors[Math.floor(this.rand() * colors.length)],
        size: size * (0.6 + this.rand() * 0.8),
      });
    }
  }

  ring(
    x: number,
    y: number,
    to: number,
    color: string,
    life = 0.4,
    width = 2.5,
  ) {
    this.rings.push({ x, y, r: 2, to, life, max: life, color, width });
  }

  /** Turn world events into fireworks. `shake` is off when motion is turned down. */
  consume(
    events: WorldEvent[],
    world: World,
    pal: Palette,
    allowShake: boolean,
    localId: string | null,
  ) {
    const shipColor = (id: string | null) => {
      const s = id ? world.ships.find((x) => x.id === id) : undefined;
      return s ? pal.ships[s.color % 4] : pal.shot;
    };
    for (const e of events) {
      switch (e.type) {
        case "rock": {
          const c = pal.rocks[e.hue % 4];
          const r = ROCK_R[e.size];
          this.burst(
            e.x,
            e.y,
            [0, 10, 18, 30][e.size],
            [c, c, "#ffffff"],
            60 + r * 3.2,
            0.55 + e.size * 0.15,
            1.6 + e.size * 0.4,
          );
          this.ring(
            e.x,
            e.y,
            r * 1.7,
            c,
            0.32 + e.size * 0.06,
            1.5 + e.size * 0.6,
          );
          if (e.points > 0)
            this.popups.push({
              x: e.x,
              y: e.y,
              text: `+${e.points}`,
              life: 0.9,
              color: shipColor(e.by),
            });
          if (allowShake)
            this.shake = Math.max(this.shake, [0, 1.5, 3.5, 6][e.size]);
          break;
        }
        case "ship": {
          const c = pal.ships[e.color % 4];
          this.burst(e.x, e.y, 46, [c, c, pal.flame, "#ffffff"], 230, 1.1, 2.6);
          this.ring(e.x, e.y, 70, c, 0.5, 3);
          this.ring(e.x, e.y, 36, "#ffffff", 0.25, 2);
          for (let i = 0; i < 6; i++) {
            const a = this.rand() * Math.PI * 2;
            const v = 40 + this.rand() * 90;
            this.shards.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * v,
              vy: Math.sin(a) * v,
              a: this.rand() * 6,
              spin: (this.rand() - 0.5) * 9,
              len: 6 + this.rand() * 8,
              life: 1.3,
              max: 1.3,
              color: c,
            });
          }
          if (e.id === localId) this.flash = 0.45;
          if (allowShake)
            this.shake = Math.max(this.shake, e.id === localId ? 12 : 6);
          break;
        }
        case "saucer": {
          this.burst(
            e.x,
            e.y,
            36,
            [pal.saucer, pal.saucer, "#ffffff"],
            200,
            0.9,
            2.4,
          );
          this.ring(e.x, e.y, 60, pal.saucer, 0.45, 3);
          if (e.points > 0)
            this.popups.push({
              x: e.x,
              y: e.y - 10,
              text: `+${e.points}`,
              life: 1.2,
              color: shipColor(e.by),
            });
          if (allowShake) this.shake = Math.max(this.shake, 7);
          break;
        }
        case "fire":
          this.burst(
            e.x,
            e.y,
            3,
            [
              e.owner === "saucer" ? pal.enemyShot : shipColor(e.owner),
              "#ffffff",
            ],
            70,
            0.15,
            1.4,
          );
          break;
        case "warp": {
          const c = shipColor(e.id);
          this.rings.push({
            x: e.fromX,
            y: e.fromY,
            r: 40,
            to: 0,
            life: 0.3,
            max: 0.3,
            color: c,
            width: 2.5,
          });
          this.burst(e.fromX, e.fromY, 14, [c, "#ffffff"], 120, 0.4, 1.6);
          this.ring(e.toX, e.toY, 46, c, 0.45, 2.5);
          break;
        }
        case "life": {
          const s = world.ships.find((x) => x.id === e.id);
          if (s)
            this.popups.push({
              x: s.x,
              y: s.y - 24,
              text: "+1 ship",
              life: 1.4,
              color: pal.ships[s.color % 4],
            });
          break;
        }
        default:
          break;
      }
    }
  }

  /** Flame puffs behind thrusting ships. */
  exhaust(world: World, pal: Palette, dt: number) {
    for (const s of world.ships) {
      if (!s.alive || !s.thrusting || s.warp > 0) continue;
      if (this.rand() > dt * 45) continue;
      const back = s.a + Math.PI + (this.rand() - 0.5) * 0.5;
      const v = 80 + this.rand() * 70;
      if (this.particles.length >= MAX_PARTICLES) continue;
      this.particles.push({
        x: s.x - Math.cos(s.a) * 9,
        y: s.y - Math.sin(s.a) * 9,
        vx: s.vx * 0.4 + Math.cos(back) * v,
        vy: s.vy * 0.4 + Math.sin(back) * v,
        life: 0.35,
        max: 0.35,
        color: this.rand() < 0.5 ? pal.flame : pal.ships[s.color % 4],
        size: 2.2,
      });
    }
  }

  update(dt: number, localShip: { vx: number; vy: number } | null) {
    const drag = Math.exp(-dt * 1.8);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) {
      r.life -= dt;
      const t = 1 - r.life / r.max;
      r.r = r.to === 0 ? 40 * (1 - t) : r.to * (1 - (1 - t) * (1 - t));
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const s of this.shards) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.a += s.spin * dt;
      s.life -= dt;
    }
    this.shards = this.shards.filter((s) => s.life > 0);
    for (const p of this.popups) {
      p.y -= 32 * dt;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.1) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt);
    const vx = localShip?.vx ?? 8;
    const vy = localShip?.vy ?? 3;
    this.drift.x -= vx * dt;
    this.drift.y -= vy * dt;
  }
}

/* ---------------- the renderer ---------------- */

interface Star {
  x: number;
  y: number;
  r: number;
  depth: number;
  twinkle: number;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private bgKey = "";
  private stars: Star[];
  scale = 1;
  dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    let seed = 99;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.stars = Array.from({ length: 120 }, () => ({
      x: rnd() * W,
      y: rnd() * H,
      r: 0.4 + rnd() * 1.3,
      depth: [0.02, 0.05, 0.1][Math.floor(rnd() * 3)],
      twinkle: rnd() * 6,
    }));
  }

  /** Fit W×H into `cssWidth` (the height follows the 10:7 shape). */
  resize(cssWidth: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = cssWidth / W;
    const pw = Math.round(cssWidth * this.dpr);
    const ph = Math.round(((cssWidth * H) / W) * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  private background(pal: Palette) {
    const key = `${this.canvas.width}x${this.canvas.height}:${pal.space}${pal.nebula1}`;
    if (this.bg && this.bgKey === key) return this.bg;
    const bg = document.createElement("canvas");
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext("2d")!;
    const k = this.scale * this.dpr;
    g.setTransform(k, 0, 0, k, 0, 0);
    const base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, pal.space2);
    base.addColorStop(1, pal.space);
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    const blob = (
      x: number,
      y: number,
      r: number,
      color: string,
      alpha: number,
    ) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, color);
      grad.addColorStop(1, "transparent");
      g.globalAlpha = alpha;
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    blob(W * 0.2, H * 0.25, 380, pal.nebula1, 0.22);
    blob(W * 0.85, H * 0.75, 420, pal.nebula2, 0.16);
    blob(W * 0.6, H * 0.15, 260, pal.nebula2, 0.08);
    g.globalAlpha = 1;
    this.bg = bg;
    this.bgKey = key;
    return bg;
  }

  draw(
    world: World,
    fx: Effects,
    pal: Palette,
    time: number,
    localId: string | null,
  ) {
    const { ctx } = this;
    const k = this.scale * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(this.background(pal), 0, 0);

    const sx = fx.shake
      ? (Math.sin(time * 91) + Math.sin(time * 57)) * 0.5 * fx.shake
      : 0;
    const sy = fx.shake
      ? (Math.cos(time * 83) + Math.sin(time * 61)) * 0.5 * fx.shake
      : 0;
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);

    // Stars, three layers of parallax.
    ctx.fillStyle = pal.star;
    for (const s of this.stars) {
      const x = (((s.x + fx.drift.x * s.depth) % W) + W) % W;
      const y = (((s.y + fx.drift.y * s.depth) % H) + H) % H;
      ctx.globalAlpha =
        0.35 +
        0.45 * (0.5 + 0.5 * Math.sin(time * 1.7 + s.twinkle)) * (s.depth * 8);
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    ctx.globalCompositeOperation = "lighter";
    for (const r of world.rocks)
      this.wrapped(r.x, r.y, ROCK_R[r.size] * 1.2, (x, y) =>
        this.rock(x, y, r.id, r.size, r.a, pal.rocks[r.hue % 4], pal.space),
      );
    if (world.saucer)
      this.saucer(
        world.saucer.x,
        world.saucer.y,
        world.saucer.small,
        pal,
        time,
      );
    for (const b of world.bullets) {
      const owner =
        b.owner === "saucer" ? null : world.ships.find((s) => s.id === b.owner);
      this.bullet(
        b.x,
        b.y,
        b.vx,
        b.vy,
        b.owner === "saucer"
          ? pal.enemyShot
          : owner
            ? pal.ships[owner.color % 4]
            : pal.shot,
      );
    }
    for (const s of world.ships) {
      if (!s.alive || s.warp > 0) continue;
      const color = pal.ships[s.color % 4];
      this.wrapped(s.x, s.y, 26, (x, y) =>
        this.ship(x, y, s.a, color, pal, s.thrusting, time),
      );
      if (s.shield > 0) {
        const blink = s.shield < 0.8 ? (Math.sin(time * 30) > 0 ? 1 : 0.2) : 1;
        ctx.globalAlpha = (0.35 + 0.25 * Math.sin(time * 8)) * blink;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, SHIP_R + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // Effects.
    for (const p of fx.particles) {
      const t = p.life / p.max;
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      const size = p.size * (0.5 + t * 0.7);
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    for (const r of fx.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.max);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width;
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.5, r.r), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineCap = "round";
    for (const s of fx.shards) {
      ctx.globalAlpha = s.life / s.max;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(
        s.x - (Math.cos(s.a) * s.len) / 2,
        s.y - (Math.sin(s.a) * s.len) / 2,
      );
      ctx.lineTo(
        s.x + (Math.cos(s.a) * s.len) / 2,
        s.y + (Math.sin(s.a) * s.len) / 2,
      );
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 17px ${pal.font}`;
    for (const p of fx.popups) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    if (fx.flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = fx.flash * 0.5;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
    void localId;
  }

  /** Draw something near an edge on both sides of the wrap. */
  private wrapped(
    x: number,
    y: number,
    r: number,
    paint: (x: number, y: number) => void,
  ) {
    const xs = [x];
    const ys = [y];
    if (x < r) xs.push(x + W);
    if (x > W - r) xs.push(x - W);
    if (y < r) ys.push(y + H);
    if (y > H - r) ys.push(y - H);
    for (const px of xs) for (const py of ys) paint(px, py);
  }

  /** Three strokes, wide and faint to thin and bright: a cheap neon glow. */
  private glowStroke(color: string, width: number) {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = width * 4.5;
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = width * 2.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  private rock(
    x: number,
    y: number,
    id: number,
    size: 1 | 2 | 3,
    a: number,
    color: string,
    space: string,
  ) {
    const { ctx } = this;
    const r = ROCK_R[size];
    const shape = rockShape(id);
    ctx.beginPath();
    for (let i = 0; i < VERTS; i++) {
      const ang = a + (i / VERTS) * Math.PI * 2;
      const rr = r * shape[i];
      if (i === 0) ctx.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
      else ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
    }
    ctx.closePath();
    // A dark body with a soft tinted core.
    ctx.globalCompositeOperation = "source-over";
    const grad = ctx.createRadialGradient(
      x - r * 0.3,
      y - r * 0.3,
      r * 0.1,
      x,
      y,
      r,
    );
    grad.addColorStop(0, color);
    grad.addColorStop(1, space);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    this.glowStroke(color, size === 3 ? 2 : 1.6);
    // Two craters.
    if (size > 1) {
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(a + 1) * r * 0.35,
        y + Math.sin(a + 1) * r * 0.35,
        r * 0.16,
        0,
        Math.PI * 2,
      );
      ctx.moveTo(
        x + Math.cos(a + 3.6) * r * 0.42 + r * 0.1,
        y + Math.sin(a + 3.6) * r * 0.42,
      );
      ctx.arc(
        x + Math.cos(a + 3.6) * r * 0.42,
        y + Math.sin(a + 3.6) * r * 0.42,
        r * 0.1,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  private ship(
    x: number,
    y: number,
    a: number,
    color: string,
    pal: Palette,
    thrusting: boolean,
    time: number,
  ) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    if (thrusting) {
      const len = 12 + Math.sin(time * 60) * 3 + Math.sin(time * 37) * 2;
      const grad = ctx.createLinearGradient(-8, 0, -8 - len, 0);
      grad.addColorStop(0, pal.flame);
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-7, -5);
      ctx.lineTo(-8 - len, 0);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: an arrow with a notch.
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-11, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = pal.space;
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    this.glowStroke(color, 2);
    // Panda ears on the wing tips, and a cockpit.
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(-9, side * 11, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(3, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
  }

  private saucer(
    x: number,
    y: number,
    small: boolean,
    pal: Palette,
    time: number,
  ) {
    const { ctx } = this;
    const s = small ? 0.62 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.ellipse(0, 3, 24, 8, 0, 0, Math.PI * 2);
    this.glowStroke(pal.saucer, 2);
    ctx.beginPath();
    ctx.ellipse(0, -3, 11, 9, 0, Math.PI, 0);
    this.glowStroke(pal.saucer, 1.6);
    for (let i = 0; i < 3; i++) {
      const on = Math.floor(time * 8) % 3 === i;
      ctx.globalAlpha = on ? 1 : 0.35;
      ctx.fillStyle = on ? "#ffffff" : pal.saucer;
      ctx.beginPath();
      ctx.arc(-12 + i * 12, 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private bullet(x: number, y: number, vx: number, vy: number, color: string) {
    const { ctx } = this;
    const sp = Math.sqrt(vx * vx + vy * vy) || 1;
    const tail = 14;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - (vx / sp) * tail, y - (vy / sp) * tail);
    ctx.lineCap = "round";
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/** Sounds for world events. */
export function soundFor(
  e: WorldEvent,
  localId: string | null,
): "laser" | "boom" | "boomBig" | "warp" | "life" | "saucer" | null {
  switch (e.type) {
    case "fire":
      return e.owner === localId || e.owner === "saucer" ? "laser" : null;
    case "rock":
      return e.size === 3 ? "boomBig" : "boom";
    case "ship":
    case "saucer":
      return "boomBig";
    case "warp":
      return e.id === localId ? "warp" : null;
    case "life":
      return "life";
    case "saucerIn":
      return "saucer";
    default:
      return null;
  }
}
