/**
 * Panda Puck's look: a glossy air-hockey table seen from above (ice-white
 * surface with a grid of air holes, painted lines and creases, a rail
 * around it), glossy mallets in the players' colours with a panda face on
 * the knob, a puck with a glow trail, sparks on hits and a flash on goals.
 * The table is baked once per theme and size. Browser only; colours from
 * `--pk-*` tokens and the player colours.
 */
import { GOAL_W, H, MALLET_R, PUCK_R, W, type PuckEvent, type State } from "./engine";

export interface Palette {
  surface: string;
  surfaceEdge: string;
  hole: string;
  line: string;
  blue: string;
  rail: string;
  railLight: string;
  goal: string;
  puck: string;
  ink: string;
  fur: string;
  players: [string, string];
  font: string;
}

function toHex(color: string, fallback: string): string {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const g = c.getContext("2d")!;
  g.fillStyle = fallback;
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  return `#${[r, gg, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pk-${n}`).trim() || f;
  return {
    surface: v("surface", "#f3f8fc"),
    surfaceEdge: v("surface-edge", "#d6e6f2"),
    hole: v("hole", "#b9cddd"),
    line: v("line", "#e0465a"),
    blue: v("blue", "#3f7fe0"),
    rail: v("rail", "#2b2f3d"),
    railLight: v("rail-light", "#545b70"),
    goal: v("goal", "#10121a"),
    puck: v("puck", "#22242e"),
    ink: v("ink", "#1d1b24"),
    fur: v("fur", "#fbfaf5"),
    players: [toHex(css.getPropertyValue("--player-1").trim(), "#3b82f6"), toHex(css.getPropertyValue("--player-2").trim(), "#ec4899")],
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

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string };

export class Effects {
  sparks: Spark[] = [];
  trail: { x: number; y: number }[] = [];
  flash = 0;
  flashSeat = 0;
  shake = 0;
  consume(events: PuckEvent[], s: State, pal: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "hit" && motion && e.speed > 300) {
        const n = Math.min(10, Math.floor(e.speed / 180));
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 80 + Math.random() * 200;
          this.sparks.push({ x: s.puck.x, y: s.puck.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.3 + Math.random() * 0.2, color: pal.players[e.seat] });
        }
      }
      if (e.type === "goal") {
        this.flash = 1;
        this.flashSeat = e.seat;
        if (motion) this.shake = 0.35;
        this.trail = [];
      }
    }
  }
  update(dt: number, s: State) {
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt * 1.5);
    for (const p of this.sparks) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    this.sparks = this.sparks.filter((p) => p.life < p.max);
    if (s.phase === "play") {
      this.trail.push({ x: s.puck.x, y: s.puck.y });
      if (this.trail.length > 10) this.trail.shift();
    }
  }
}

const RAIL = 14;

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private table: HTMLCanvasElement | null = null;
  private baked: Palette | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  /** The canvas shows the table plus its rail. */
  static readonly FULL_W = W + RAIL * 2;
  static readonly FULL_H = H + RAIL * 2;

  resize(cssWidth: number) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / Renderer.FULL_W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(Renderer.FULL_W * k);
    this.canvas.height = Math.round(Renderer.FULL_H * k);
    this.baked = null;
  }

  private bake(p: Palette) {
    this.baked = p;
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d")!;
    g.scale(this.k, this.k);
    // Rail.
    const rail = g.createLinearGradient(0, 0, Renderer.FULL_W, Renderer.FULL_H);
    rail.addColorStop(0, p.railLight);
    rail.addColorStop(1, p.rail);
    g.fillStyle = rail;
    g.beginPath();
    g.roundRect(0, 0, Renderer.FULL_W, Renderer.FULL_H, 30);
    g.fill();
    g.translate(RAIL, RAIL);
    // Surface.
    const surf = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.75);
    surf.addColorStop(0, p.surface);
    surf.addColorStop(1, p.surfaceEdge);
    g.fillStyle = surf;
    g.beginPath();
    g.roundRect(0, 0, W, H, 22);
    g.fill();
    // Air holes.
    g.fillStyle = alpha(p.hole, 0.55);
    for (let y = 14; y < H; y += 20) for (let x = 14 + ((y / 20) % 2) * 10; x < W; x += 20) g.fillRect(x, y, 1.6, 1.6);
    // Lines: centre line and circle, blue lines, goal creases.
    g.lineWidth = 4;
    g.strokeStyle = alpha(p.line, 0.85);
    g.beginPath();
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, H / 2, 56, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = alpha(p.line, 0.85);
    g.beginPath();
    g.arc(W / 2, H / 2, 7, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = alpha(p.blue, 0.7);
    for (const y of [H * 0.28, H * 0.72]) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    g.lineWidth = 3;
    g.strokeStyle = alpha(p.line, 0.7);
    g.fillStyle = alpha(p.blue, 0.08);
    for (const [y, dir] of [
      [0, 1],
      [H, -1],
    ]) {
      g.beginPath();
      g.arc(W / 2, y, GOAL_W * 0.62, dir > 0 ? 0 : Math.PI, dir > 0 ? Math.PI : Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // Goal slots in the rail.
    g.fillStyle = p.goal;
    g.fillRect(W / 2 - GOAL_W / 2, -RAIL, GOAL_W, RAIL + 3);
    g.fillRect(W / 2 - GOAL_W / 2, H - 3, GOAL_W, RAIL + 3);
    // A soft sheen.
    const sheen = g.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, "rgba(255,255,255,0.35)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0)");
    g.fillStyle = sheen;
    g.beginPath();
    g.roundRect(0, 0, W, H, 22);
    g.fill();
    this.table = c;
  }

  private mallet(g: CanvasRenderingContext2D, x: number, y: number, color: string, p: Palette) {
    g.fillStyle = alpha(p.ink, 0.25);
    g.beginPath();
    g.ellipse(x + 4, y + 6, MALLET_R, MALLET_R * 0.92, 0, 0, Math.PI * 2);
    g.fill();
    const body = g.createRadialGradient(x - 9, y - 10, 3, x, y, MALLET_R);
    body.addColorStop(0, mix(color, "#ffffff", 0.45));
    body.addColorStop(0.6, color);
    body.addColorStop(1, mix(color, p.ink, 0.35));
    g.fillStyle = body;
    g.beginPath();
    g.arc(x, y, MALLET_R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = alpha(mix(color, p.ink, 0.4), 0.8);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, MALLET_R - 6, 0, Math.PI * 2);
    g.stroke();
    // A panda face on the knob.
    g.fillStyle = p.ink;
    g.beginPath();
    g.arc(x - 8, y - 9, 4.5, 0, Math.PI * 2);
    g.arc(x + 8, y - 9, 4.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.fur;
    g.beginPath();
    g.arc(x, y, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.ink;
    g.beginPath();
    g.ellipse(x - 4.3, y - 1, 2.6, 3.4, -0.4, 0, Math.PI * 2);
    g.ellipse(x + 4.3, y - 1, 2.6, 3.4, 0.4, 0, Math.PI * 2);
    g.ellipse(x, y + 5, 2, 1.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.beginPath();
    g.ellipse(x - 10, y - 14, 7, 4, -0.6, 0, Math.PI * 2);
    g.fill();
  }

  draw(s: State, fx: Effects, p: Palette) {
    if (this.baked !== p) this.bake(p);
    const g = this.ctx;
    const k = this.k;
    const sx = fx.shake > 0 ? (Math.random() - 0.5) * 10 * fx.shake : 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.table) g.drawImage(this.table, sx * k, 0);
    g.setTransform(k, 0, 0, k, (RAIL + sx) * k, RAIL * k);
    // Scores painted on the ice.
    g.font = `900 64px ${p.font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = alpha(p.players[1], 0.13);
    g.fillText(String(s.scores[1]), W / 2, H * 0.36);
    g.fillStyle = alpha(p.players[0], 0.13);
    g.fillText(String(s.scores[0]), W / 2, H * 0.64);
    // Goal flash.
    if (fx.flash > 0) {
      const y = fx.flashSeat === 0 ? 0 : H;
      const gr = g.createRadialGradient(W / 2, y, 10, W / 2, y, 260);
      gr.addColorStop(0, alpha(p.players[fx.flashSeat], 0.6 * fx.flash));
      gr.addColorStop(1, alpha(p.players[fx.flashSeat], 0));
      g.fillStyle = gr;
      g.fillRect(0, y === 0 ? 0 : H - 260, W, 260);
    }
    // Puck trail, puck.
    const tr = fx.trail;
    for (let i = 1; i < tr.length; i++) {
      g.strokeStyle = alpha(p.blue, (i / tr.length) * 0.25);
      g.lineWidth = PUCK_R * 2 * (i / tr.length);
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(tr[i - 1].x, tr[i - 1].y);
      g.lineTo(tr[i].x, tr[i].y);
      g.stroke();
    }
    if (s.phase !== "over" && (s.phase === "play" || fx.flash < 0.6)) {
      const pk = s.puck;
      g.fillStyle = alpha(p.ink, 0.25);
      g.beginPath();
      g.ellipse(pk.x + 3, pk.y + 4, PUCK_R, PUCK_R * 0.9, 0, 0, Math.PI * 2);
      g.fill();
      const pg = g.createRadialGradient(pk.x - 5, pk.y - 5, 1, pk.x, pk.y, PUCK_R);
      pg.addColorStop(0, mix(p.puck, "#ffffff", 0.35));
      pg.addColorStop(1, p.puck);
      g.fillStyle = pg;
      g.beginPath();
      g.arc(pk.x, pk.y, PUCK_R, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha("#ffffff", 0.25);
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(pk.x, pk.y, PUCK_R - 4, 0, Math.PI * 2);
      g.stroke();
    }
    this.mallet(g, s.mallets[1].x, s.mallets[1].y, p.players[1], p);
    this.mallet(g, s.mallets[0].x, s.mallets[0].y, p.players[0], p);
    for (const sp of fx.sparks) {
      g.fillStyle = alpha(sp.color, 1 - sp.life / sp.max);
      g.beginPath();
      g.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** Canvas pixel to table coordinates. */
  toTable(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((clientX - r.left) / r.width) * Renderer.FULL_W - RAIL, ((clientY - r.top) / r.height) * Renderer.FULL_H - RAIL];
  }
}

export function soundFor(e: PuckEvent): "clink" | "tap" | "win" | "boom" | null {
  switch (e.type) {
    case "hit":
      return e.speed > 250 ? "clink" : null;
    case "wall":
      return "tap";
    case "goal":
      return "boom";
    case "over":
      return "win";
  }
}
