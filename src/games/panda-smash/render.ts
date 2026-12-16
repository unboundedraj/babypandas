/**
 * Panda Smash drawing (browser only): a bamboo forest, clay-like bricks, a
 * bamboo paddle with a panda riding it (its eyes follow the ball), and a
 * panda-face ball. Effects: brick chunks, sparks, leaves, score popups and a
 * small shake. Field units are W×H, scaled to the canvas.
 */
import {
  BALL_R,
  BRICK_H,
  BRICK_W,
  H,
  PADDLE_H,
  PADDLE_Y,
  W,
  type BrickColor,
  type GameEvent,
  type PowerKind,
  type State,
} from "./engine";

export interface Palette {
  skyTop: string;
  skyBottom: string;
  stalk: string;
  stalkDark: string;
  leaf: string;
  bricks: Record<BrickColor, string>;
  ink: string;
  fur: string;
  bamboo: string;
  bambooDark: string;
  honey: string;
  text: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) =>
    css.getPropertyValue(`--ps-${n}`).trim() || f;
  return {
    skyTop: v("sky-top", "#e6f5ea"),
    skyBottom: v("sky-bottom", "#fbf5e8"),
    stalk: v("stalk", "#a9d6b2"),
    stalkDark: v("stalk-dark", "#79b989"),
    leaf: v("leaf", "#6fbf86"),
    bricks: {
      "1": v("brick-1", "#3b7bf0"),
      "2": v("brick-2", "#ec5a9e"),
      "3": v("brick-3", "#2fb08c"),
      "4": v("brick-4", "#f2a531"),
      k: v("ink", "#23252e"),
      w: v("fur", "#fdfcf8"),
    },
    ink: v("ink", "#23252e"),
    fur: v("fur", "#fdfcf8"),
    bamboo: v("bamboo", "#78b957"),
    bambooDark: v("bamboo-dark", "#4d8a33"),
    honey: v("honey", "#f5b43a"),
    text: v("text", "#23252e"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

export const POWER_LOOK: Record<
  PowerKind,
  { label: string; glyph: string; color: (p: Palette) => string }
> = {
  wide: { label: "Wide paddle", glyph: "↔", color: (p) => p.bricks["1"] },
  multi: { label: "Three balls", glyph: "3", color: (p) => p.bricks["2"] },
  slow: { label: "Slow ball", glyph: "S", color: (p) => p.bricks["3"] },
  sticky: { label: "Catch", glyph: "C", color: (p) => p.honey },
  life: { label: "Extra life", glyph: "♥", color: (p) => p.bricks["2"] },
};

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  spin: number;
  size: number;
  life: number;
  max: number;
  color: string;
  kind: "chunk" | "spark" | "leaf";
}
interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  color: string;
  big: boolean;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  to: number;
  life: number;
  max: number;
  color: string;
}

export class Effects {
  bits: Bit[] = [];
  popups: Popup[] = [];
  rings: Ring[] = [];
  shake = 0;
  /** Paddle squash after a hit (0–1). */
  squash = 0;
  /** The panda on the paddle looks sad for a moment after a lost ball. */
  sad = 0;
  private seed = 777;
  private rand() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  private spray(
    x: number,
    y: number,
    n: number,
    color: string,
    speed: number,
    kind: Bit["kind"],
    life = 0.8,
    size = 5,
  ) {
    for (let i = 0; i < n && this.bits.length < 500; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.3 + this.rand() * 0.8);
      const l = life * (0.6 + this.rand() * 0.6);
      this.bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.3,
        a: this.rand() * 6,
        spin: (this.rand() - 0.5) * 12,
        size: size * (0.5 + this.rand() * 0.7),
        life: l,
        max: l,
        color,
        kind,
      });
    }
  }

  consume(
    events: GameEvent[],
    state: State,
    pal: Palette,
    allowShake: boolean,
  ) {
    for (const e of events) {
      switch (e.type) {
        case "brick": {
          const c = pal.bricks[e.color];
          if (e.broke) {
            this.spray(
              e.x,
              e.y,
              e.kind === "tough" ? 14 : 10,
              c,
              220,
              "chunk",
              0.9,
              7,
            );
            this.spray(e.x, e.y, 6, "#ffffff", 160, "spark", 0.35, 3);
            if (allowShake && e.kind === "tough")
              this.shake = Math.max(this.shake, 3);
          } else this.spray(e.x, e.y, 6, "#ffffff", 180, "spark", 0.3, 3);
          this.popups.push({
            x: e.x,
            y: e.y,
            text: `+${e.points}`,
            life: 0.8,
            max: 0.8,
            color: pal.text,
            big: false,
          });
          break;
        }
        case "bamboo":
          this.spray(e.x, e.y, 3, pal.leaf, 120, "leaf", 1, 6);
          break;
        case "paddle":
          this.squash = 1;
          this.spray(e.x, PADDLE_Y, 4, pal.bamboo, 90, "spark", 0.3, 3);
          break;
        case "power": {
          const look = POWER_LOOK[e.kind];
          this.rings.push({
            x: e.x,
            y: e.y,
            r: 10,
            to: 80,
            life: 0.45,
            max: 0.45,
            color: look.color(pal),
          });
          this.popups.push({
            x: e.x,
            y: e.y - 40,
            text: look.label,
            life: 1.3,
            max: 1.3,
            color: look.color(pal),
            big: true,
          });
          break;
        }
        case "lost":
          this.sad = 1.6;
          if (allowShake) this.shake = Math.max(this.shake, 8);
          break;
        case "clear":
          for (let i = 0; i < 40; i++)
            this.spray(
              this.rand() * W,
              -10,
              1,
              this.rand() < 0.5 ? pal.leaf : pal.bamboo,
              60,
              "leaf",
              2.6,
              9,
            );
          this.popups.push({
            x: W / 2,
            y: H * 0.45,
            text: "Level clear",
            life: 2,
            max: 2,
            color: pal.text,
            big: true,
          });
          break;
        default:
          break;
      }
    }
    void state;
  }

  update(dt: number) {
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += (b.kind === "leaf" ? 60 : 620) * dt;
      if (b.kind === "leaf") b.vx += Math.sin(b.life * 5) * 40 * dt;
      b.a += b.spin * dt;
      b.life -= dt;
    }
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < H + 40);
    for (const p of this.popups) {
      p.y -= (p.big ? 18 : 40) * dt;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    for (const r of this.rings) {
      r.life -= dt;
      const t = 1 - r.life / r.max;
      r.r = r.to * (1 - (1 - t) * (1 - t));
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    this.shake *= Math.exp(-dt * 9);
    if (this.shake < 0.1) this.shake = 0;
    this.squash = Math.max(0, this.squash - dt * 6);
    this.sad = Math.max(0, this.sad - dt);
  }
}

const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

interface Leaf {
  x: number;
  y: number;
  a: number;
  speed: number;
  sway: number;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private bgKey = "";
  private leaves: Leaf[];
  private trails = new Map<number, { x: number; y: number }[]>();
  private spin = 0;
  scale = 1;
  dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    let seed = 42;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.leaves = Array.from({ length: 9 }, () => ({
      x: rnd() * W,
      y: rnd() * H,
      a: rnd() * 6,
      speed: 14 + rnd() * 18,
      sway: rnd() * 6,
    }));
  }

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

  /** Field units from a pointer's offset in CSS pixels. */
  toField(cssX: number) {
    return cssX / this.scale;
  }

  private background(pal: Palette) {
    const key = `${this.canvas.width}x${this.canvas.height}:${pal.skyTop}`;
    if (this.bg && this.bgKey === key) return this.bg;
    const bg = document.createElement("canvas");
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext("2d")!;
    const k = this.scale * this.dpr;
    g.setTransform(k, 0, 0, k, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(1, pal.skyBottom);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // Back row of bamboo, faint; front stalks at the edges.
    const stalk = (
      x: number,
      w: number,
      color: string,
      node: string,
      alpha: number,
    ) => {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.fillRect(x, 0, w, H);
      g.fillStyle = node;
      for (let y = 40 + (x % 50); y < H; y += 90 + (x % 23))
        g.fillRect(x - 1, y, w + 2, 4);
      // A few leaves.
      g.fillStyle = color;
      for (let y = 120 + (x % 70); y < H; y += 230) {
        g.beginPath();
        g.ellipse(x + w + 14, y, 18, 5, -0.5, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(x - 14, y + 26, 18, 5, 0.5, 0, Math.PI * 2);
        g.fill();
      }
    };
    for (const x of [70, 190, 300, 420, 540])
      stalk(x, 10, pal.stalk, pal.stalkDark, 0.35);
    stalk(-6, 18, pal.stalk, pal.stalkDark, 0.8);
    stalk(W - 12, 18, pal.stalk, pal.stalkDark, 0.8);
    g.globalAlpha = 1;
    this.bg = bg;
    this.bgKey = key;
    return bg;
  }

  draw(
    state: State,
    fx: Effects,
    pal: Palette,
    time: number,
    dt: number,
    moving: boolean,
  ) {
    const { ctx } = this;
    const k = this.scale * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.background(pal), 0, 0);
    const sx = fx.shake ? Math.sin(time * 97) * fx.shake : 0;
    const sy = fx.shake ? Math.cos(time * 79) * fx.shake : 0;
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);

    // Drifting leaves (still when motion is turned down).
    ctx.fillStyle = pal.leaf;
    for (const l of this.leaves) {
      if (moving) {
        l.y += l.speed * dt;
        l.x += Math.sin(time * 0.8 + l.sway) * 12 * dt;
        l.a += dt * 0.8;
        if (l.y > H + 10) {
          l.y = -10;
          l.x = (l.x + 211) % W;
        }
      }
      ctx.globalAlpha = 0.35;
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    for (const b of state.bricks)
      this.brick(b.x, b.y, b.kind, b.color, b.hp, b.maxHp, b.gift, pal, time);
    for (const d of state.drops) this.drop(d.x, d.y, d.kind, pal, time);
    this.paddle(state, fx, pal);

    // Ball trails and balls.
    this.spin += dt * 4;
    const seen = new Set<number>();
    state.balls.forEach((b, i) => {
      seen.add(i);
      const trail = this.trails.get(i) ?? [];
      if (!b.stuck && moving) {
        trail.push({ x: b.x, y: b.y });
        if (trail.length > 7) trail.shift();
      } else trail.length = 0;
      this.trails.set(i, trail);
      trail.forEach((p, j) => {
        ctx.globalAlpha = ((j + 1) / trail.length) * 0.22;
        ctx.fillStyle = pal.fur;
        ctx.beginPath();
        ctx.arc(
          p.x,
          p.y,
          BALL_R * (0.5 + (j / trail.length) * 0.4),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      this.ball(b.x, b.y, b.stuck ? 0 : this.spin, pal, state.timers.slow > 0);
    });
    for (const key of [...this.trails.keys()])
      if (!seen.has(key)) this.trails.delete(key);

    // Effects.
    for (const b of fx.bits) {
      ctx.globalAlpha = Math.min(1, b.life / b.max + 0.2);
      ctx.fillStyle = b.color;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      if (b.kind === "leaf") {
        ctx.beginPath();
        ctx.ellipse(0, 0, b.size, b.size * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === "spark")
        ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size);
      else {
        roundRect(ctx, -b.size / 2, -b.size / 3, b.size, b.size * 0.66, 1.5);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const r of fx.rings) {
      ctx.globalAlpha = r.life / r.max;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of fx.popups) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2.5);
      ctx.font = `900 ${p.big ? 26 : 15}px ${pal.font}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = pal.skyBottom;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  private brick(
    x: number,
    y: number,
    kind: string,
    color: BrickColor,
    hp: number,
    maxHp: number,
    gift: boolean,
    pal: Palette,
    time: number,
  ) {
    const { ctx } = this;
    const pad = 2;
    const bx = x + pad;
    const by = y + pad;
    const bw = BRICK_W - pad * 2;
    const bh = BRICK_H - pad * 2;
    if (kind === "bamboo") {
      roundRect(ctx, bx, by, bw, bh, 5);
      const g = ctx.createLinearGradient(0, by, 0, by + bh);
      g.addColorStop(0, pal.bamboo);
      g.addColorStop(1, pal.bambooDark);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.fillStyle = pal.bambooDark;
      ctx.fillRect(bx + bw / 2 - 1.5, by, 3, bh);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx + 4, by + 3, bw - 8, 3);
      ctx.globalAlpha = 1;
      return;
    }
    const c = pal.bricks[color];
    roundRect(ctx, bx, by, bw, bh, 6);
    ctx.fillStyle = c;
    ctx.fill();
    // Clay light on top, shade below.
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(bx, by, bw, bh * 0.3);
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = "#000000";
    ctx.fillRect(bx, by + bh * 0.72, bw, bh * 0.28);
    ctx.restore();
    ctx.globalAlpha = 1;
    if (color === "w" || color === "k") {
      ctx.strokeStyle = color === "w" ? pal.ink : pal.fur;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 1.2;
      roundRect(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (kind === "tough") {
      // Rivets for each hit left, cracks for each hit taken.
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < hp; i++) {
        ctx.beginPath();
        ctx.arc(
          bx + bw / 2 + (i - (hp - 1) / 2) * 9,
          by + bh / 2,
          2.4,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      const cracks = maxHp - hp;
      if (cracks > 0) {
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.2, by + 2);
        ctx.lineTo(bx + bw * 0.32, by + bh * 0.55);
        ctx.lineTo(bx + bw * 0.24, by + bh - 2);
        if (cracks > 1) {
          ctx.moveTo(bx + bw * 0.78, by + 2);
          ctx.lineTo(bx + bw * 0.66, by + bh * 0.5);
          ctx.lineTo(bx + bw * 0.8, by + bh - 2);
        }
        ctx.stroke();
      }
    }
    if (gift) {
      const tw = 0.6 + 0.4 * Math.sin(time * 5 + x);
      ctx.globalAlpha = tw;
      ctx.fillStyle = "#ffffff";
      const cx = bx + bw / 2;
      const cy = by + bh / 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 2.2 : 6.5;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private drop(
    x: number,
    y: number,
    kind: PowerKind,
    pal: Palette,
    time: number,
  ) {
    const { ctx } = this;
    const look = POWER_LOOK[kind];
    const bob = Math.sin(time * 6 + x) * 1.5;
    roundRect(ctx, x - 20, y - 11 + bob, 40, 22, 11);
    ctx.fillStyle = look.color(pal);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 15px ${pal.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(look.glyph, x, y + bob + 1);
  }

  private paddle(state: State, fx: Effects, pal: Palette) {
    const { ctx } = this;
    const p = state.paddle;
    const squash = fx.squash * 3;
    const x = p.x - p.w / 2;
    const y = PADDLE_Y + squash;
    const h = PADDLE_H - squash;
    // Bamboo stalk.
    roundRect(ctx, x, y, p.w, h, h / 2);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, pal.bamboo);
    g.addColorStop(1, pal.bambooDark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = pal.bambooDark;
    for (let nx = x + 22; nx < x + p.w - 10; nx += 30)
      ctx.fillRect(nx, y, 2.5, h);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + 8, y + 3, p.w - 16, 2.5);
    ctx.globalAlpha = 1;
    if (state.timers.sticky > 0) {
      ctx.fillStyle = pal.honey;
      for (let i = 0; i < 4; i++) {
        const hx = x + 14 + (i * (p.w - 28)) / 3;
        ctx.beginPath();
        ctx.ellipse(hx, y + h + 2, 4, 5 + (i % 2) * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      roundRect(ctx, x + 4, y - 2, p.w - 8, 5, 2.5);
      ctx.fill();
    }
    // The panda riding the paddle.
    const cx = p.x;
    const cy = y - 14;
    const sad = fx.sad > 0;
    const target = state.balls[0];
    const look = target ? Math.max(-1, Math.min(1, (target.x - cx) / 140)) : 0;
    const lookY = target ? Math.max(-1, Math.min(1, (target.y - cy) / 200)) : 0;
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * 11, cy - 10, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 16, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = pal.ink;
    ctx.globalAlpha = 0.25;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        cx + side * 6.5,
        cy - 1,
        4.2,
        5.4,
        side * 0.5,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        cx + side * 6.5 + look * 1.6,
        cy - 1 + (sad ? 1.5 : lookY * 1.6),
        1.7,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 5, 2.4, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (sad) ctx.arc(cx, cy + 11, 3, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(cx, cy + 6.5, 3, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }

  private ball(
    x: number,
    y: number,
    spin: number,
    pal: Palette,
    slow: boolean,
  ) {
    const { ctx } = this;
    if (slow) {
      ctx.strokeStyle = pal.bricks["3"];
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(x, y, BALL_R + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(spin) * 0.5);
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 5.5, -6.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 3.4, -0.5, 2.2, 2.9, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 3.6, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Sounds for game events. */
export function soundFor(
  e: GameEvent,
): "bonk" | "brick" | "clink" | "power" | "lose" | "tap" | "win" | null {
  switch (e.type) {
    case "paddle":
      return "bonk";
    case "brick":
      return e.broke ? "brick" : "clink";
    case "bamboo":
      return "clink";
    case "wall":
      return null;
    case "power":
      return "power";
    case "lost":
      return "lose";
    case "clear":
      return "win";
    case "launch":
      return "tap";
    default:
      return null;
  }
}
