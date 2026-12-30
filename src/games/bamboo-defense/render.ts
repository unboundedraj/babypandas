/**
 * Bamboo Defense's look: a top-down meadow with a worn dirt path from the
 * forest edge to the pandas' bamboo grove, where a panda munches away. Towers
 * are small built things with panda crews (a bamboo watchtower, a stone
 * mortar, a paper lantern, a bronze gong); pests waddle with a bob and wear
 * health bars. Shots, blasts, lightning, frost rings and coin pops are drawn
 * live; the ground is baked once per map. Browser only; `--bd-*` tokens.
 */
import { COLS, MAPS, PESTS, ROWS, TOWERS, pathOf, pointAt, type DefenseEvent, type PestKind, type State, type TowerKind } from "./engine";
import type { SoundName } from "@/lib/sound";

export const T = 40;
export const VIEW_W = COLS * T;
export const VIEW_H = ROWS * T;

export interface Palette {
  grass: string;
  grassDark: string;
  path: string;
  pathEdge: string;
  rock: string;
  water: string;
  bamboo: string;
  bambooDark: string;
  wood: string;
  woodDark: string;
  stone: string;
  red: string;
  gold: string;
  frost: string;
  bronze: string;
  ink: string;
  fur: string;
  text: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--bd-${n}`).trim() || f;
  return {
    grass: v("grass", "#86b95a"),
    grassDark: v("grass-dark", "#6c9c45"),
    path: v("path", "#d6b77d"),
    pathEdge: v("path-edge", "#a88653"),
    rock: v("rock", "#9a958b"),
    water: v("water", "#4f9bd0"),
    bamboo: v("bamboo", "#7fb24a"),
    bambooDark: v("bamboo-dark", "#4f7a2a"),
    wood: v("wood", "#a8743f"),
    woodDark: v("wood-dark", "#6b4423"),
    stone: v("stone", "#8f8a80"),
    red: v("red", "#d8483c"),
    gold: v("gold", "#f2c14e"),
    frost: v("frost", "#8fd8f2"),
    bronze: v("bronze", "#c8893a"),
    ink: v("ink", "#23212a"),
    fur: v("fur", "#fbfaf6"),
    text: v("text", "#ffffff"),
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
const alpha = (c: string, a: number) => `rgba(${rgb(c).join(",")},${a})`;

interface Fx {
  kind: "boom" | "zap" | "frost" | "coin" | "muzzle" | "leak";
  x: number;
  y: number;
  r: number;
  t: number;
  max: number;
  points?: [number, number][];
  text?: string;
}

export class Effects {
  list: Fx[] = [];
  banner: { text: string; t: number } | null = null;
  shake = 0;

  consume(events: DefenseEvent[], animate: boolean) {
    for (const e of events) {
      if (e.type === "wave") this.banner = { text: `Wave ${e.wave}`, t: 1.6 };
      else if (e.type === "cleared") this.banner = { text: `Wave ${e.wave} cleared · +${e.bonus}`, t: 1.8 };
      else if (e.type === "kill") this.list.push({ kind: "coin", x: e.x, y: e.y, r: 0, t: 0.9, max: 0.9, text: `+${e.coins}` });
      if (!animate) continue;
      if (e.type === "boom") {
        this.list.push({ kind: "boom", x: e.x, y: e.y, r: e.r, t: 0.4, max: 0.4 });
        this.shake = Math.max(this.shake, 0.08);
      } else if (e.type === "zap") this.list.push({ kind: "zap", x: 0, y: 0, r: 0, t: 0.18, max: 0.18, points: e.points });
      else if (e.type === "frost") this.list.push({ kind: "frost", x: e.x, y: e.y, r: e.r, t: 0.45, max: 0.45 });
      else if (e.type === "shoot" && e.kind === "mortar") this.list.push({ kind: "muzzle", x: e.x, y: e.y, r: 0.4, t: 0.2, max: 0.2 });
      else if (e.type === "leak") {
        this.list.push({ kind: "leak", x: 0, y: 0, r: 0, t: 0.5, max: 0.5 });
        this.shake = Math.max(this.shake, 0.15);
      }
    }
  }

  update(dt: number) {
    for (const f of this.list) f.t -= dt;
    this.list = this.list.filter((f) => f.t > 0);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    this.shake = Math.max(0, this.shake - dt);
  }
}

export function soundFor(e: DefenseEvent): SoundName | null {
  switch (e.type) {
    case "build":
    case "upgrade":
      return "clink";
    case "sell":
      return "swish";
    case "shoot":
      return e.kind === "archer" ? null : e.kind === "mortar" ? "laser" : null;
    case "boom":
      return "boom";
    case "zap":
      return "power";
    case "kill":
      return "pop";
    case "leak":
      return "bonk";
    case "wave":
      return "beep";
    case "cleared":
      return "life";
    case "won":
      return "win";
    case "lost":
      return "lose";
    default:
      return null;
  }
}

export class Renderer {
  private g: CanvasRenderingContext2D;
  private scale = 1;
  private ground: HTMLCanvasElement | null = null;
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

  /** CSS pixels to a tile. */
  tileAt(cssX: number, cssY: number, cssWidth: number) {
    const k = VIEW_W / cssWidth;
    return { x: Math.floor((cssX * k) / T), y: Math.floor((cssY * k) / T) };
  }

  private bake(map: number, pal: Palette) {
    const key = `${map}|${JSON.stringify(pal)}|${this.scale}`;
    if (key === this.key) return;
    this.key = key;
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d")!;
    g.scale(this.scale, this.scale);
    // Grass in soft checks with tufts and flowers.
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        g.fillStyle = (x + y) % 2 ? pal.grass : alpha(pal.grassDark, 0.55);
        g.fillRect(x * T, y * T, T, T);
        if ((x + y) % 2 === 0) {
          g.fillStyle = alpha(pal.grass, 0.5);
          g.fillRect(x * T, y * T, T, T);
        }
      }
    for (let i = 0; i < 520; i++) {
      g.fillStyle = alpha(pal.grassDark, 0.6);
      g.fillRect(hash(i, 1) * VIEW_W, hash(i, 2) * VIEW_H, 1.2, 3);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = ["#ffffff", "#f6d36b", "#f2a3c1"][i % 3];
      g.beginPath();
      g.arc(hash(i, 7) * VIEW_W, hash(i, 8) * VIEW_H, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    // The path: an edged, worn dirt track.
    const pts = MAPS[map].path.map(([x, y]) => [x * T + T / 2, y * T + T / 2]);
    const line = (w: number, col: string) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.lineCap = "square";
      g.lineJoin = "round";
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    };
    line(T * 0.98, pal.pathEdge);
    line(T * 0.84, pal.path);
    g.save();
    g.beginPath();
    for (const cell of pathOf(map).cells) {
      const [x, y] = cell.split(",").map(Number);
      g.rect(x * T, y * T, T, T);
    }
    g.clip();
    for (let i = 0; i < 700; i++) {
      g.fillStyle = alpha(i % 3 ? pal.pathEdge : "#ffffff", i % 3 ? 0.4 : 0.25);
      g.fillRect(hash(i, 31) * VIEW_W, hash(i, 32) * VIEW_H, 1.5, 1.5);
    }
    // Footprints down the middle.
    g.fillStyle = alpha(pal.pathEdge, 0.35);
    for (let d = 0.5; d < pathOf(map).length; d += 0.5) {
      const [x, y] = pointAt(map, d);
      g.beginPath();
      g.ellipse(x * T + (Math.floor(d * 2) % 2 ? 4 : -4), y * T, 2, 3, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // Rocks and ponds on the blocked tiles.
    MAPS[map].blocked.forEach(([x, y], i) => {
      const cx = x * T + T / 2;
      const cy = y * T + T / 2;
      if (i % 3 === 2) {
        g.fillStyle = alpha("#2b5f86", 0.6);
        g.beginPath();
        g.ellipse(cx, cy + 1, T * 0.44, T * 0.36, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = pal.water;
        g.beginPath();
        g.ellipse(cx, cy, T * 0.42, T * 0.34, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#4f9a3e";
        g.beginPath();
        g.arc(cx - 6, cy - 3, 5, 0.3, Math.PI * 2 - 0.3);
        g.lineTo(cx - 6, cy - 3);
        g.fill();
      } else {
        g.fillStyle = alpha("#000000", 0.25);
        g.beginPath();
        g.ellipse(cx + 2, cy + 6, T * 0.38, T * 0.22, 0, 0, Math.PI * 2);
        g.fill();
        const rg = g.createLinearGradient(cx - 14, cy - 14, cx + 14, cy + 14);
        rg.addColorStop(0, "#c9c4b9");
        rg.addColorStop(1, pal.rock);
        g.fillStyle = rg;
        g.beginPath();
        g.moveTo(cx - 15, cy + 8);
        g.lineTo(cx - 12, cy - 8);
        g.lineTo(cx - 2, cy - 14);
        g.lineTo(cx + 12, cy - 9);
        g.lineTo(cx + 16, cy + 6);
        g.lineTo(cx + 4, cy + 12);
        g.closePath();
        g.fill();
        g.fillStyle = alpha("#6f9a4a", 0.7);
        g.beginPath();
        g.ellipse(cx - 4, cy - 9, 6, 3, -0.3, 0, Math.PI * 2);
        g.fill();
      }
    });
    // The grove at the path's end.
    const [ex, ey] = MAPS[map].path[MAPS[map].path.length - 1];
    const gx = Math.min(COLS - 0.5, Math.max(0.5, ex + 0.5)) * T;
    const gy = (ey + 0.5) * T;
    for (let i = 0; i < 7; i++) {
      const sx = gx - 18 + hash(i, map) * 36;
      const top = gy - 34 - hash(i, 3) * 14;
      g.strokeStyle = i % 2 ? pal.bamboo : pal.bambooDark;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(sx, gy + 14);
      g.lineTo(sx + 2, top);
      g.stroke();
      g.fillStyle = pal.bamboo;
      g.beginPath();
      g.ellipse(sx + 8, top + 6, 9, 2.6, 0.4, 0, Math.PI * 2);
      g.ellipse(sx - 6, top + 10, 8, 2.4, -0.4, 0, Math.PI * 2);
      g.fill();
    }
    // An arrow where the pests come in.
    g.fillStyle = alpha("#ffffff", 0.7);
    const ay = (MAPS[map].path[0][1] + 0.5) * T;
    g.beginPath();
    g.moveTo(6, ay - 7);
    g.lineTo(18, ay);
    g.lineTo(6, ay + 7);
    g.fill();
    this.ground = c;
  }

  private tower(kind: TowerKind, level: number, x: number, y: number, aim: number, pal: Palette, t: number) {
    const g = this.g;
    const cx = x * T + T / 2;
    const cy = y * T + T / 2;
    g.fillStyle = alpha("#000000", 0.25);
    g.beginPath();
    g.ellipse(cx + 2, cy + 12, 15, 6, 0, 0, Math.PI * 2);
    g.fill();
    if (kind === "archer") {
      // A bamboo platform with a panda archer.
      g.fillStyle = pal.wood;
      g.strokeStyle = pal.woodDark;
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(cx - 14, cy - 6, 28, 18, 3);
      g.fill();
      g.stroke();
      g.strokeStyle = pal.bambooDark;
      for (const k of [-9, -3, 3, 9]) {
        g.beginPath();
        g.moveTo(cx + k, cy - 6);
        g.lineTo(cx + k, cy + 12);
        g.stroke();
      }
      this.pandaHead(cx, cy - 8, 7.5, pal);
      g.save();
      g.translate(cx, cy - 8);
      g.rotate(aim);
      g.strokeStyle = pal.woodDark;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(9, 0, 7, -1.2, 1.2);
      g.stroke();
      g.strokeStyle = "#f4f1e8";
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(9 + Math.cos(-1.2) * 7, Math.sin(-1.2) * 7);
      g.lineTo(9 + Math.cos(1.2) * 7, Math.sin(1.2) * 7);
      g.stroke();
      g.restore();
    } else if (kind === "mortar") {
      const sg = g.createRadialGradient(cx - 4, cy - 2, 2, cx, cy + 2, 16);
      sg.addColorStop(0, "#c9c4b9");
      sg.addColorStop(1, pal.stone);
      g.fillStyle = sg;
      g.beginPath();
      g.arc(cx, cy + 2, 15, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha("#000000", 0.25);
      g.lineWidth = 1;
      for (let a = 0; a < 6; a++) {
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 9, cy + 2 + Math.sin(a) * 9);
        g.lineTo(cx + Math.cos(a) * 15, cy + 2 + Math.sin(a) * 15);
        g.stroke();
      }
      g.save();
      g.translate(cx, cy);
      g.rotate(aim);
      g.fillStyle = pal.red;
      g.beginPath();
      g.roundRect(-2, -6, 20, 12, 4);
      g.fill();
      g.fillStyle = pal.gold;
      g.fillRect(4, -6, 3, 12);
      g.fillRect(12, -6, 3, 12);
      g.restore();
      g.fillStyle = pal.woodDark;
      g.beginPath();
      g.arc(cx, cy, 6, 0, Math.PI * 2);
      g.fill();
    } else if (kind === "frost") {
      g.strokeStyle = pal.woodDark;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx, cy + 14);
      g.lineTo(cx, cy - 12);
      g.lineTo(cx + 8, cy - 12);
      g.stroke();
      const glow = 0.5 + Math.sin(t * 3 + x) * 0.15;
      const lg = g.createRadialGradient(cx + 8, cy - 2, 1, cx + 8, cy - 2, 18);
      lg.addColorStop(0, alpha(pal.frost, glow));
      lg.addColorStop(1, alpha(pal.frost, 0));
      g.fillStyle = lg;
      g.beginPath();
      g.arc(cx + 8, cy - 2, 18, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#e9f8ff";
      g.strokeStyle = pal.frost;
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(cx + 8, cy - 2, 7, 9, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = alpha(pal.frost, 0.8);
      g.lineWidth = 0.8;
      for (const k of [-4, 0, 4]) {
        g.beginPath();
        g.moveTo(cx + 8 - 6, cy - 2 + k);
        g.lineTo(cx + 8 + 6, cy - 2 + k);
        g.stroke();
      }
      g.fillStyle = pal.red;
      g.fillRect(cx + 5, cy - 12, 6, 2);
      g.fillRect(cx + 5, cy + 6, 6, 2);
    } else {
      // Gong on a wooden frame.
      g.strokeStyle = pal.woodDark;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(cx - 14, cy + 14);
      g.lineTo(cx - 14, cy - 14);
      g.lineTo(cx + 14, cy - 14);
      g.lineTo(cx + 14, cy + 14);
      g.stroke();
      const bg = g.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 11);
      bg.addColorStop(0, "#ffe2a0");
      bg.addColorStop(0.6, pal.bronze);
      bg.addColorStop(1, "#7a4a1a");
      g.fillStyle = bg;
      g.beginPath();
      g.arc(cx, cy + 1, 11, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha("#000000", 0.3);
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy + 1, 6, 0, Math.PI * 2);
      g.stroke();
    }
    // Level pips.
    for (let i = 0; i <= level; i++) {
      g.fillStyle = pal.gold;
      g.beginPath();
      g.arc(cx - 6 + i * 6, cy + 17, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  private pandaHead(x: number, y: number, r: number, pal: Palette) {
    const g = this.g;
    g.fillStyle = pal.ink;
    g.beginPath();
    g.arc(x - r * 0.7, y - r * 0.7, r * 0.38, 0, Math.PI * 2);
    g.arc(x + r * 0.7, y - r * 0.7, r * 0.38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.fur;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.ellipse(x - r * 0.38, y - r * 0.05, r * 0.24, r * 0.32, -0.4, 0, Math.PI * 2);
    g.ellipse(x + r * 0.38, y - r * 0.05, r * 0.24, r * 0.32, 0.4, 0, Math.PI * 2);
    g.ellipse(x, y + r * 0.35, r * 0.15, r * 0.1, 0, 0, Math.PI * 2);
    g.fill();
  }

  private pest(kind: PestKind, x: number, y: number, dir: number, slow: boolean, t: number, id: number, pal: Palette) {
    const g = this.g;
    const px = x * T;
    const py = y * T;
    const r = PESTS[kind].r * T;
    const bob = Math.sin(t * 12 + id) * 1.5;
    const flying = PESTS[kind].flying;
    g.fillStyle = alpha("#000000", flying ? 0.15 : 0.25);
    g.beginPath();
    g.ellipse(px + (flying ? 6 : 1), py + r * 0.7 + (flying ? 10 : 2), r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(px, py + (flying ? -4 : bob * 0.4));
    g.rotate(dir);
    if (kind === "beetle") {
      g.strokeStyle = "#1b1820";
      g.lineWidth = 1.2;
      for (const k of [-0.5, 0, 0.5]) {
        g.beginPath();
        g.moveTo(r * k, -r * 0.9 - bob * 0.3);
        g.lineTo(r * k + 2, r * 0.9 + bob * 0.3);
        g.stroke();
      }
      const bg = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
      bg.addColorStop(0, "#5b7cc9");
      bg.addColorStop(1, "#1d2a55");
      g.fillStyle = bg;
      g.beginPath();
      g.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha("#000000", 0.5);
      g.beginPath();
      g.moveTo(-r * 0.2, -r * 0.8);
      g.lineTo(-r * 0.2, r * 0.8);
      g.stroke();
      g.fillStyle = "#1b1820";
      g.beginPath();
      g.arc(r * 0.9, 0, r * 0.38, 0, Math.PI * 2);
      g.fill();
    } else if (kind === "rabbit") {
      g.fillStyle = "#c9c2b6";
      g.beginPath();
      g.ellipse(-r * 0.2, 0, r, r * 0.75, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(-r * 1.1, 0, r * 0.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#d8d1c4";
      g.beginPath();
      g.arc(r * 0.75, 0, r * 0.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#b8b0a2";
      g.beginPath();
      g.ellipse(r * 0.4, -r * 0.45, r * 0.6, r * 0.18, -0.3, 0, Math.PI * 2);
      g.ellipse(r * 0.4, r * 0.45, r * 0.6, r * 0.18, 0.3, 0, Math.PI * 2);
      g.fill();
    } else if (kind === "boar") {
      g.fillStyle = "#6b4a33";
      g.beginPath();
      g.ellipse(0, 0, r * 1.1, r * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#4a3222";
      g.beginPath();
      g.ellipse(-r * 0.1, 0, r * 0.8, r * 0.25, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#8a6449";
      g.beginPath();
      g.ellipse(r * 1.05, 0, r * 0.4, r * 0.32, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#f4ecd8";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(r * 1.1, -r * 0.3);
      g.lineTo(r * 1.4, -r * 0.5);
      g.moveTo(r * 1.1, r * 0.3);
      g.lineTo(r * 1.4, r * 0.5);
      g.stroke();
    } else if (kind === "crow") {
      const flap = Math.sin(t * 16 + id) * 0.6;
      g.fillStyle = "#1e1c24";
      for (const sgn of [-1, 1]) {
        g.save();
        g.rotate(sgn * (0.9 + flap));
        g.beginPath();
        g.ellipse(0, sgn * r * 0.9, r * 0.45, r * 1.1, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.beginPath();
      g.ellipse(0, 0, r * 0.9, r * 0.45, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#e0a33a";
      g.beginPath();
      g.moveTo(r * 1.2, 0);
      g.lineTo(r * 0.75, -r * 0.15);
      g.lineTo(r * 0.75, r * 0.15);
      g.fill();
    } else {
      // Badger boss: a big striped beast.
      g.fillStyle = "#3a3640";
      g.beginPath();
      g.ellipse(0, 0, r * 1.1, r * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f2efe8";
      g.beginPath();
      g.ellipse(r * 0.2, 0, r * 1.0, r * 0.16, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f2efe8";
      g.beginPath();
      g.arc(r * 1.0, 0, r * 0.42, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1e1c24";
      g.beginPath();
      g.ellipse(r * 1.0, -r * 0.2, r * 0.36, r * 0.1, 0, 0, Math.PI * 2);
      g.ellipse(r * 1.0, r * 0.2, r * 0.36, r * 0.1, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = pal.gold;
      g.beginPath();
      g.moveTo(-r * 0.2, -r * 0.7);
      g.lineTo(0, -r * 1.05);
      g.lineTo(r * 0.2, -r * 0.7);
      g.fill();
    }
    g.restore();
    if (slow) {
      g.fillStyle = alpha(pal.frost, 0.35);
      g.beginPath();
      g.arc(px, py, r * 1.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  draw(s: State, fx: Effects, pal: Palette, t: number, animate: boolean, sel: { x: number; y: number; range: number | null; ok: boolean } | null) {
    this.bake(s.map, pal);
    const g = this.g;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (animate && fx.shake > 0) g.translate((Math.random() - 0.5) * fx.shake * 30, (Math.random() - 0.5) * fx.shake * 30);
    g.drawImage(this.ground!, 0, 0, VIEW_W, VIEW_H);

    // The panda munching at the grove.
    const path = MAPS[s.map].path;
    const [ex, ey] = path[path.length - 1];
    const gx = Math.min(COLS - 0.5, Math.max(0.5, ex + 0.5)) * T;
    const gy = (ey + 0.5) * T;
    this.pandaHead(gx - 4, gy + 4 + (animate ? Math.sin(t * 4) * 1.2 : 0), 9, pal);
    const leak = fx.list.find((f) => f.kind === "leak");
    if (leak) {
      g.fillStyle = alpha(pal.red, leak.t);
      g.beginPath();
      g.arc(gx, gy, 26, 0, Math.PI * 2);
      g.fill();
    }

    // Selection and range.
    if (sel) {
      g.fillStyle = alpha(sel.ok ? "#ffffff" : pal.red, 0.3);
      g.fillRect(sel.x * T, sel.y * T, T, T);
      g.strokeStyle = alpha("#ffffff", 0.9);
      g.lineWidth = 2;
      g.strokeRect(sel.x * T + 1, sel.y * T + 1, T - 2, T - 2);
      if (sel.range) {
        g.fillStyle = alpha("#ffffff", 0.12);
        g.strokeStyle = alpha("#ffffff", 0.7);
        g.setLineDash([5, 5]);
        g.beginPath();
        g.arc((sel.x + 0.5) * T, (sel.y + 0.5) * T, sel.range * T, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.setLineDash([]);
      }
    }

    for (const tw of s.towers) this.tower(tw.kind, tw.level, tw.x, tw.y, tw.aim, pal, t);
    // Frost rings under the pests.
    for (const f of fx.list)
      if (f.kind === "frost") {
        const k = 1 - f.t / f.max;
        g.strokeStyle = alpha(pal.frost, 1 - k);
        g.lineWidth = 3;
        g.beginPath();
        g.arc(f.x * T, f.y * T, f.r * T * (0.3 + 0.7 * k), 0, Math.PI * 2);
        g.stroke();
      }
    // Pests, ground first, then flyers.
    const sorted = s.pests.slice().sort((a, b) => Number(!!PESTS[a.kind].flying) - Number(!!PESTS[b.kind].flying));
    for (const p of sorted) {
      const [ax, ay] = pointAt(s.map, p.d + 0.05);
      const dir = Math.atan2(ay - p.y, ax - p.x);
      this.pest(p.kind, p.x, p.y, dir, p.slow > 0, animate ? t : 0, p.id, pal);
      if (p.hp < p.max) {
        const w = 24;
        const bx = p.x * T - w / 2;
        const by = p.y * T - PESTS[p.kind].r * T - 10;
        g.fillStyle = alpha("#000000", 0.5);
        g.fillRect(bx - 1, by - 1, w + 2, 5);
        g.fillStyle = p.hp / p.max > 0.5 ? "#7fd35a" : p.hp / p.max > 0.25 ? pal.gold : pal.red;
        g.fillRect(bx, by, (w * p.hp) / p.max, 3);
      }
    }
    // Shots.
    for (const sh of s.shots) {
      if (sh.kind === "arrow") {
        const a = Math.atan2(sh.ty - sh.sy, sh.tx - sh.sx);
        g.strokeStyle = pal.woodDark;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(sh.x * T - Math.cos(a) * 9, sh.y * T - Math.sin(a) * 9);
        g.lineTo(sh.x * T, sh.y * T);
        g.stroke();
        g.fillStyle = "#e9e4d6";
        g.beginPath();
        g.arc(sh.x * T, sh.y * T, 1.6, 0, Math.PI * 2);
        g.fill();
      } else {
        const k = Math.min(1, sh.t / sh.dur);
        const h = Math.sin(k * Math.PI) * 28;
        g.fillStyle = alpha("#000000", 0.25);
        g.beginPath();
        g.ellipse(sh.x * T, sh.y * T + 4, 5, 2.5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = pal.red;
        g.beginPath();
        g.arc(sh.x * T, sh.y * T - h, 5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = pal.gold;
        g.beginPath();
        g.arc(sh.x * T + 2, sh.y * T - h - 4, 1.8 + Math.random(), 0, Math.PI * 2);
        g.fill();
      }
    }
    // Blasts, lightning and coins.
    for (const f of fx.list) {
      const k = 1 - f.t / f.max;
      if (f.kind === "boom") {
        const r = f.r * T * (0.4 + k * 0.8);
        const bg = g.createRadialGradient(f.x * T, f.y * T, 1, f.x * T, f.y * T, r);
        bg.addColorStop(0, alpha("#fff3c4", 1 - k));
        bg.addColorStop(0.4, alpha(pal.gold, (1 - k) * 0.9));
        bg.addColorStop(1, alpha(pal.red, 0));
        g.fillStyle = bg;
        g.beginPath();
        g.arc(f.x * T, f.y * T, r, 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === "zap" && f.points) {
        g.strokeStyle = alpha("#fff6c4", 1 - k * 0.5);
        g.lineWidth = 2.5;
        g.shadowColor = pal.gold;
        g.shadowBlur = 8;
        g.beginPath();
        f.points.forEach(([x, y], i) => {
          if (i === 0) g.moveTo(x * T, y * T);
          else {
            const [px, py] = f.points![i - 1];
            const mx = ((px + x) / 2) * T + (Math.random() - 0.5) * 10;
            const my = ((py + y) / 2) * T + (Math.random() - 0.5) * 10;
            g.lineTo(mx, my);
            g.lineTo(x * T, y * T);
          }
        });
        g.stroke();
        g.shadowBlur = 0;
      } else if (f.kind === "muzzle") {
        g.fillStyle = alpha("#ffffff", f.t * 3);
        g.beginPath();
        g.arc(f.x * T, f.y * T, 14 * (1 - f.t), 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === "coin" && f.text) {
        g.globalAlpha = Math.min(1, f.t * 2);
        g.font = `900 12px ${pal.font}`;
        g.textAlign = "center";
        g.lineWidth = 3;
        g.strokeStyle = alpha("#000000", 0.5);
        g.strokeText(f.text, f.x * T, f.y * T - 14 - k * 18);
        g.fillStyle = pal.gold;
        g.fillText(f.text, f.x * T, f.y * T - 14 - k * 18);
        g.globalAlpha = 1;
      }
    }
    // Banner.
    if (fx.banner) {
      g.globalAlpha = Math.min(1, fx.banner.t * 2);
      g.font = `900 26px ${pal.font}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = 5;
      g.strokeStyle = alpha("#000000", 0.5);
      g.strokeText(fx.banner.text, VIEW_W / 2, 36);
      g.fillStyle = pal.text;
      g.fillText(fx.banner.text, VIEW_W / 2, 36);
      g.globalAlpha = 1;
    }
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
  }
}

export const towerName = (k: TowerKind) => TOWERS[k].name;
