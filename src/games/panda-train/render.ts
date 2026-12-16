/**
 * Panda Train drawing (browser only): a checkered meadow inside a bamboo
 * fence, a train of baby pandas holding paws that glides between cells, the
 * leader in a blue scarf, bamboo shoots, golden bamboo and bao buns, and
 * rocks. Effects: crumbs, popups, a chomp, dizzy eyes and a shake on a crash.
 */
import {
  COLS,
  ROWS,
  progress,
  type Cell,
  type State,
  type TrainEvent,
} from "./engine";

export const CELL = 36;
export const SIZE = COLS * CELL;

export interface Palette {
  grass1: string;
  grass2: string;
  fence: string;
  fenceDark: string;
  rock: string;
  rockDark: string;
  shoot: string;
  gold: string;
  slow: string;
  ink: string;
  fur: string;
  scarf: string;
  text: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) =>
    css.getPropertyValue(`--pt-${n}`).trim() || f;
  return {
    grass1: v("grass-1", "#cdebb8"),
    grass2: v("grass-2", "#c2e4ab"),
    fence: v("fence", "#78b957"),
    fenceDark: v("fence-dark", "#4d8a33"),
    rock: v("rock", "#a7a29a"),
    rockDark: v("rock-dark", "#7d786f"),
    shoot: v("shoot", "#3f9a4a"),
    gold: v("gold", "#f4b52b"),
    slow: v("slow", "#39b8a0"),
    ink: v("ink", "#23252e"),
    fur: v("fur", "#fdfcf8"),
    scarf: v("scarf", "#2f6bea"),
    text: v("text", "#23252e"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

const center = (c: Cell) => ({ x: (c.x + 0.5) * CELL, y: (c.y + 0.5) * CELL });

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}
interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  color: string;
}

export class Effects {
  bits: Bit[] = [];
  popups: Popup[] = [];
  rings: {
    x: number;
    y: number;
    r: number;
    life: number;
    max: number;
    color: string;
  }[] = [];
  shake = 0;
  chomp = 0;
  dizzy = false;
  private seed = 31;
  private rand() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  consume(events: TrainEvent[], pal: Palette, allowShake: boolean) {
    for (const e of events) {
      if (e.type === "eat") {
        const { x, y } = center(e);
        const color =
          e.kind === "gold"
            ? pal.gold
            : e.kind === "slow"
              ? pal.slow
              : pal.shoot;
        for (let i = 0; i < (e.kind === "food" ? 9 : 18); i++) {
          const a = this.rand() * Math.PI * 2;
          const v = 60 + this.rand() * 120;
          const l = 0.4 + this.rand() * 0.4;
          this.bits.push({
            x,
            y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 40,
            life: l,
            max: l,
            color: this.rand() < 0.3 ? pal.fur : color,
            size: 3 + this.rand() * 3,
          });
        }
        this.popups.push({
          x,
          y: y - 10,
          text: `+${e.points}`,
          life: 0.9,
          max: 0.9,
          color: e.kind === "gold" ? pal.gold : pal.text,
        });
        if (e.kind !== "food")
          this.rings.push({ x, y, r: 6, life: 0.45, max: 0.45, color });
        this.chomp = 1;
      } else if (e.type === "crash") {
        this.dizzy = true;
        if (allowShake) this.shake = 9;
      }
    }
  }

  update(dt: number) {
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 380 * dt;
      b.life -= dt;
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const p of this.popups) {
      p.y -= 36 * dt;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    for (const r of this.rings) {
      r.life -= dt;
      r.r = 6 + (1 - r.life / r.max) * 40;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    this.shake *= Math.exp(-dt * 8);
    if (this.shake < 0.1) this.shake = 0;
    this.chomp = Math.max(0, this.chomp - dt * 5);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private bgKey = "";
  scale = 1;
  dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = cssWidth / SIZE;
    const px = Math.round(cssWidth * this.dpr);
    if (this.canvas.width !== px || this.canvas.height !== px) {
      this.canvas.width = px;
      this.canvas.height = px;
    }
  }

  private background(pal: Palette) {
    const key = `${this.canvas.width}:${pal.grass1}`;
    if (this.bg && this.bgKey === key) return this.bg;
    const bg = document.createElement("canvas");
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext("2d")!;
    const k = this.scale * this.dpr;
    g.setTransform(k, 0, 0, k, 0, 0);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        g.fillStyle = (x + y) % 2 ? pal.grass2 : pal.grass1;
        g.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    // A few flowers and grass tufts.
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const x = rnd() * SIZE;
      const y = rnd() * SIZE;
      g.globalAlpha = 0.35;
      g.strokeStyle = pal.fenceDark;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x - 3, y + 3);
      g.lineTo(x - 1, y - 3);
      g.moveTo(x + 1, y + 3);
      g.lineTo(x + 3, y - 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    // Bamboo fence around the edge.
    const rail = 5;
    g.fillStyle = pal.fence;
    g.fillRect(0, 0, SIZE, rail);
    g.fillRect(0, SIZE - rail, SIZE, rail);
    g.fillRect(0, 0, rail, SIZE);
    g.fillRect(SIZE - rail, 0, rail, SIZE);
    g.fillStyle = pal.fenceDark;
    for (let p = CELL; p < SIZE; p += CELL * 2) {
      g.fillRect(p, 0, 2, rail);
      g.fillRect(p, SIZE - rail, 2, rail);
      g.fillRect(0, p, rail, 2);
      g.fillRect(SIZE - rail, p, rail, 2);
    }
    this.bg = bg;
    this.bgKey = key;
    return bg;
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    const { ctx } = this;
    const k = this.scale * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.background(pal), 0, 0);
    const sx = fx.shake ? Math.sin(time * 90) * fx.shake : 0;
    const sy = fx.shake ? Math.cos(time * 71) * fx.shake : 0;
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);

    for (const r of s.rocks) this.rock(r, pal);
    this.shoot(s.food, pal, time, moving);
    if (s.bonus)
      this.bonus(s.bonus, s.bonus.kind, s.bonus.movesLeft, pal, time, moving);

    // Where each panda is right now, gliding from its last cell.
    const t = progress(s);
    const eased = t * t * (3 - 2 * t);
    const pts = s.train.map((c, i) => {
      const from = center(s.prev[i] ?? c);
      const to = center(c);
      return {
        x: from.x + (to.x - from.x) * eased,
        y: from.y + (to.y - from.y) * eased,
      };
    });
    // Paws holding: a soft link between neighbours.
    ctx.lineCap = "round";
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    pts.forEach((p, i) =>
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y),
    );
    ctx.stroke();
    ctx.globalAlpha = 1;
    const dir = s.dir;
    const look = {
      x: dir === "left" ? -1 : dir === "right" ? 1 : 0,
      y: dir === "up" ? -1 : dir === "down" ? 1 : 0,
    };
    for (let i = pts.length - 1; i >= 0; i--) {
      const bob =
        moving && s.phase === "play" ? Math.sin(time * 12 - i * 0.7) * 1.4 : 0;
      this.panda(
        pts[i].x,
        pts[i].y + bob,
        i === 0 ? 15.5 + fx.chomp * 1.5 : 12.5 - Math.min(i, 12) * 0.12,
        look,
        i === 0,
        pal,
        i === 0 && fx.dizzy,
      );
    }

    for (const b of fx.bits) {
      ctx.globalAlpha = b.life / b.max;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size);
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
    ctx.font = `900 16px ${pal.font}`;
    for (const p of fx.popups) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = pal.grass1;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  private panda(
    x: number,
    y: number,
    r: number,
    look: { x: number; y: number },
    leader: boolean,
    pal: Palette,
    dizzy: boolean,
  ) {
    const { ctx } = this;
    // Shadow.
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.85, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Ears.
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * r * 0.66, y - r * 0.66, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    // Face.
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = pal.ink;
    ctx.globalAlpha = 0.3;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (leader) {
      // Scarf.
      ctx.fillStyle = pal.scarf;
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.82, r * 0.78, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + r * 0.35, y + r * 0.8, r * 0.22, r * 0.5);
    }
    // Eye patches and eyes, looking where the train is going.
    const ox = look.x * r * 0.12;
    const oy = look.y * r * 0.1;
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(
        x + side * r * 0.38 + ox,
        y - r * 0.02 + oy,
        r * 0.24,
        r * 0.32,
        side * 0.55,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    if (dizzy) {
      ctx.strokeStyle = pal.fur;
      ctx.lineWidth = 1.6;
      for (const side of [-1, 1]) {
        const ex = x + side * r * 0.38 + ox;
        const ey = y + oy;
        ctx.beginPath();
        ctx.moveTo(ex - 2.5, ey - 2.5);
        ctx.lineTo(ex + 2.5, ey + 2.5);
        ctx.moveTo(ex + 2.5, ey - 2.5);
        ctx.lineTo(ex - 2.5, ey + 2.5);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "#ffffff";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          x + side * r * 0.38 + ox * 1.6,
          y - r * 0.04 + oy * 1.6,
          r * 0.11,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(
      x + ox * 0.6,
      y + r * 0.38 + oy * 0.6,
      r * 0.14,
      r * 0.1,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  private shoot(c: Cell, pal: Palette, time: number, moving: boolean) {
    const { ctx } = this;
    const { x, y } = center(c);
    const sway = moving ? Math.sin(time * 3) * 0.08 : 0;
    ctx.save();
    ctx.translate(x, y + 10);
    ctx.rotate(sway);
    ctx.fillStyle = pal.shoot;
    ctx.beginPath();
    ctx.roundRect(-3.5, -22, 7, 24, 3);
    ctx.fill();
    ctx.fillStyle = pal.fenceDark;
    ctx.fillRect(-4, -13, 8, 2);
    ctx.fillStyle = pal.shoot;
    ctx.beginPath();
    ctx.ellipse(7, -18, 8, 3, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-7, -10, 7, 2.6, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private bonus(
    c: Cell,
    kind: "gold" | "slow",
    movesLeft: number,
    pal: Palette,
    time: number,
    moving: boolean,
  ) {
    const { ctx } = this;
    const { x, y } = center(c);
    const color = kind === "gold" ? pal.gold : pal.slow;
    // Time left as a ring.
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(
      x,
      y,
      16,
      -Math.PI / 2,
      -Math.PI / 2 + (Math.PI * 2 * movesLeft) / 40,
    );
    ctx.stroke();
    ctx.globalAlpha = 1;
    const pulse = moving ? 1 + Math.sin(time * 8) * 0.06 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    if (kind === "gold") {
      ctx.fillStyle = pal.gold;
      ctx.beginPath();
      ctx.roundRect(-4, -11, 8, 22, 3.5);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.fillRect(-4.5, -2, 9, 2);
      ctx.fillRect(-2, -9, 1.6, 16);
      const tw = moving ? 0.5 + 0.5 * Math.sin(time * 6) : 1;
      ctx.globalAlpha = tw;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 ? 1.5 : 4.5;
        const a = (i / 8) * Math.PI * 2;
        const px = 8 + Math.cos(a) * rr;
        const py = -9 + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      // A bao bun: a full belly slows the train.
      ctx.fillStyle = pal.fur;
      ctx.beginPath();
      ctx.ellipse(0, 2, 11, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.slow;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      for (const a of [-0.9, -0.3, 0.3, 0.9]) {
        ctx.moveTo(Math.sin(a) * 3, -5);
        ctx.lineTo(Math.sin(a) * 8, 0);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private rock(c: Cell, pal: Palette) {
    const { ctx } = this;
    const { x, y } = center(c);
    ctx.fillStyle = pal.rockDark;
    ctx.beginPath();
    ctx.ellipse(x, y + 3, 15, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.rock;
    ctx.beginPath();
    ctx.ellipse(x - 1, y, 14, 11, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(x - 5, y - 4, 5, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

export function soundFor(
  e: TrainEvent,
): "munch" | "power" | "lose" | "turn" | "clink" | null {
  switch (e.type) {
    case "eat":
      return e.kind === "food" ? "munch" : "power";
    case "crash":
      return "lose";
    case "turn":
      return "turn";
    case "bonus":
      return "clink";
    default:
      return null;
  }
}
