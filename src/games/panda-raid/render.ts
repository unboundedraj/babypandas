/**
 * Panda Raid's look: a grassy field seen from above at a slight angle. The
 * fort: a tiered pagoda town hall, cannons that turn to aim, wooden archer
 * towers, stone mortars, storage stacks, huts and stone walls that join up.
 * Fallen buildings leave rubble and smoke. Troops are little pandas in
 * their kit (sword, bow, a big armoured one, a firecracker). Shots fly:
 * cannonballs, arrows, arcing mortar shells. Browser only; colours from
 * `--pr-*` tokens.
 */
import { BUILDINGS, N, TROOPS, canDeploy, type Building, type RaidEvent, type State, type Troop, type TroopKind } from "./engine";

export const T = 30;
export const SIZE = N * T;

export interface Palette {
  grass: [string, string];
  dirt: string;
  stone: string;
  stoneDark: string;
  wood: string;
  woodDark: string;
  roof: string;
  gold: string;
  bronze: string;
  ink: string;
  fur: string;
  red: string;
  blue: string;
  green: string;
  orange: string;
  hp: string;
  hpEnemy: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pr-${n}`).trim() || f;
  return {
    grass: [v("grass", "#8cc35a"), v("grass-alt", "#82ba50")],
    dirt: v("dirt", "#c9a56a"),
    stone: v("stone", "#b8b2a7"),
    stoneDark: v("stone-dark", "#7d776d"),
    wood: v("wood", "#b07a45"),
    woodDark: v("wood-dark", "#6e4826"),
    roof: v("roof", "#c8452f"),
    gold: v("gold", "#f2c14e"),
    bronze: v("bronze", "#8a6a3a"),
    ink: v("ink", "#1d1b24"),
    fur: v("fur", "#fbfaf5"),
    red: v("red", "#e0463c"),
    blue: v("blue", "#3f7fe0"),
    green: v("green", "#4caf50"),
    orange: v("orange", "#f08a2a"),
    hp: v("hp", "#5fd35f"),
    hpEnemy: v("hp-enemy", "#ff6b5e"),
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
function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}

type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number; smoke: boolean };
type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  bits: Bit[] = [];
  popups: Popup[] = [];
  shake = 0;
  consume(events: RaidEvent[], p: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "hit") {
        const n = motion ? (e.big ? 10 : 3) : 1;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (e.big ? 3 : 1.5) * (0.5 + Math.random());
          this.bits.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.4, color: e.big ? p.orange : p.gold, r: e.big ? 3 : 2, smoke: false });
        }
        if (e.big && motion) this.shake = Math.max(this.shake, 0.15);
      }
      if (e.type === "destroyed") {
        for (let i = 0; i < (motion ? 12 : 3); i++) {
          const a = Math.random() * Math.PI * 2;
          this.bits.push({ x: e.x, y: e.y, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.6 - 0.4, life: 0, max: 1.4, color: p.stoneDark, r: 6 + Math.random() * 6, smoke: true });
        }
        if (e.kind !== "wall" && motion) this.shake = Math.max(this.shake, 0.3);
      }
      if (e.type === "deploy") for (let i = 0; i < 4; i++) this.bits.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, life: 0, max: 0.4, color: p.dirt, r: 3, smoke: true });
      if (e.type === "star") this.popups.push({ x: N / 2, y: N / 2 - 2, text: "★".repeat(e.stars), life: 0 });
    }
  }
  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const b of this.bits) {
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.smoke) b.r += 6 * dt;
    }
    this.bits = this.bits.filter((b) => b.life < b.max);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 1.4);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private ground: HTMLCanvasElement | null = null;
  private baked: Palette | null = null;
  /** The troop kind about to be deployed (shows where you can't drop). */
  selected: TroopKind | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / SIZE;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(SIZE * k);
    this.canvas.height = Math.round(SIZE * k);
    this.baked = null;
  }

  private bake(p: Palette) {
    this.baked = p;
    const c = document.createElement("canvas");
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext("2d")!;
    g.scale(this.k, this.k);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        g.fillStyle = p.grass[(x + y) % 2];
        g.fillRect(x * T, y * T, T, T);
      }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = alpha(hash(i, 3) > 0.5 ? "#ffffff" : p.ink, 0.07);
      g.fillRect(hash(i, 1) * SIZE, hash(i, 2) * SIZE, 2, 3);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = alpha(i % 2 ? "#ffffff" : p.gold, 0.7);
      g.beginPath();
      g.arc(hash(i, 5) * SIZE, hash(i, 6) * SIZE, 1.6, 0, Math.PI * 2);
      g.fill();
    }
    this.ground = c;
  }

  private bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, f: number, color: string) {
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(x - w / 2, y, w, 4);
    g.fillStyle = color;
    g.fillRect(x - w / 2 + 0.5, y + 0.5, (w - 1) * Math.max(0, f), 3);
  }

  private building(g: CanvasRenderingContext2D, b: Building, s: State, p: Palette) {
    const size = BUILDINGS[b.kind].size;
    const x = b.x * T;
    const y = b.y * T;
    const w = size * T;
    const cx = x + w / 2;
    const cy = y + w / 2;
    if (b.hp <= 0) {
      // Rubble.
      g.fillStyle = alpha(p.ink, 0.25);
      g.beginPath();
      g.ellipse(cx, cy + 3, w * 0.42, w * 0.32, 0, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 4 + size * 2; i++) {
        g.fillStyle = mix(p.stoneDark, p.stone, hash(b.id, i));
        g.beginPath();
        g.arc(x + w * (0.2 + hash(i, b.id) * 0.6), y + w * (0.25 + hash(b.id + 3, i) * 0.55), 2 + hash(i, 9) * w * 0.08, 0, Math.PI * 2);
        g.fill();
      }
      return;
    }
    // Shadow.
    g.fillStyle = alpha(p.ink, 0.22);
    g.fillRect(x + 4, y + 6, w - 4, w - 4);
    if (b.kind === "wall") {
      const has = (dx: number, dy: number) => s.buildings.some((o) => o.kind === "wall" && o.hp > 0 && o.x === b.x + dx && o.y === b.y + dy);
      g.fillStyle = mix(p.stone, "#ffffff", 0.1);
      g.beginPath();
      g.roundRect(x + 4, y + 2, T - 8, T - 6, 4);
      g.fill();
      if (has(1, 0)) g.fillRect(x + T / 2, y + 5, T, T - 12);
      if (has(0, 1)) g.fillRect(x + 6, y + T / 2, T - 12, T);
      g.fillStyle = alpha(p.ink, 0.25);
      g.fillRect(x + 4, y + T - 8, T - 8, 3);
    } else if (b.kind === "hall") {
      g.fillStyle = p.stone;
      g.fillRect(x + 3, y + w * 0.45, w - 6, w * 0.5);
      for (let tier = 0; tier < 3; tier++) {
        const tw = w * (0.98 - tier * 0.22);
        const ty = y + w * (0.52 - tier * 0.2);
        g.fillStyle = mix(p.roof, p.ink, tier * 0.08);
        g.beginPath();
        g.moveTo(cx - tw / 2, ty);
        g.quadraticCurveTo(cx - tw / 2 + 4, ty - 6, cx - tw * 0.3, ty - 10);
        g.lineTo(cx + tw * 0.3, ty - 10);
        g.quadraticCurveTo(cx + tw / 2 - 4, ty - 6, cx + tw / 2, ty);
        g.closePath();
        g.fill();
        g.fillStyle = alpha("#ffffff", 0.2);
        g.fillRect(cx - tw * 0.3, ty - 10, tw * 0.6, 2);
      }
      g.fillStyle = p.gold;
      g.beginPath();
      g.arc(cx, y + w * 0.02, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = mix(p.wood, p.ink, 0.4);
      g.fillRect(cx - 6, y + w * 0.72, 12, w * 0.23);
    } else if (b.kind === "cannon") {
      g.fillStyle = p.stone;
      g.beginPath();
      g.roundRect(x + 3, y + 3, w - 6, w - 6, 8);
      g.fill();
      g.fillStyle = p.stoneDark;
      g.beginPath();
      g.arc(cx, cy, w * 0.28, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.translate(cx, cy);
      g.rotate(b.aim);
      const bg = g.createLinearGradient(0, -6, 0, 6);
      bg.addColorStop(0, mix(p.bronze, "#ffffff", 0.35));
      bg.addColorStop(1, mix(p.bronze, p.ink, 0.3));
      g.fillStyle = bg;
      g.beginPath();
      g.roundRect(-6, -6, w * 0.55, 12, 5);
      g.fill();
      g.fillStyle = p.ink;
      g.beginPath();
      g.arc(w * 0.55 - 6, 0, 3.5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    } else if (b.kind === "tower") {
      g.fillStyle = p.woodDark;
      for (const [ox, oy] of [
        [6, 6],
        [w - 10, 6],
        [6, w - 10],
        [w - 10, w - 10],
      ])
        g.fillRect(x + ox, y + oy, 5, 5);
      g.fillStyle = p.wood;
      g.beginPath();
      g.roundRect(x + 5, y + 4, w - 10, w - 14, 4);
      g.fill();
      g.strokeStyle = alpha(p.woodDark, 0.7);
      g.lineWidth = 1.2;
      for (let i = 1; i < 4; i++) {
        g.beginPath();
        g.moveTo(x + 5 + (i * (w - 10)) / 4, y + 4);
        g.lineTo(x + 5 + (i * (w - 10)) / 4, y + w - 10);
        g.stroke();
      }
      // The archer on top.
      this.pandaHead(g, cx, y + w * 0.38, 7, p, p.green);
    } else if (b.kind === "mortar") {
      g.fillStyle = p.stone;
      g.beginPath();
      g.arc(cx, cy, w * 0.42, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = mix(p.stoneDark, p.ink, 0.3);
      g.beginPath();
      g.arc(cx, cy - 2, w * 0.26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p.ink;
      g.beginPath();
      g.arc(cx, cy - 2, w * 0.16, 0, Math.PI * 2);
      g.fill();
    } else if (b.kind === "storage") {
      for (let i = 0; i < 4; i++) {
        const bx = x + 8 + (i % 2) * (w - 24);
        const by = y + 8 + Math.floor(i / 2) * (w - 26);
        g.fillStyle = p.wood;
        g.beginPath();
        g.roundRect(bx, by, 16, 18, 4);
        g.fill();
        g.fillStyle = p.woodDark;
        g.fillRect(bx, by + 5, 16, 2);
        g.fillRect(bx, by + 12, 16, 2);
      }
      g.fillStyle = p.gold;
      g.beginPath();
      g.arc(cx, cy, 7, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = mix(p.dirt, "#ffffff", 0.2);
      g.beginPath();
      g.moveTo(x + 3, y + w - 4);
      g.lineTo(cx, y + 2);
      g.lineTo(x + w - 3, y + w - 4);
      g.closePath();
      g.fill();
      g.fillStyle = p.woodDark;
      g.fillRect(cx - 3, y + w - 11, 6, 7);
    }
    if (b.hp < b.max && b.kind !== "wall") this.bar(g, cx, y - 6, Math.max(20, w * 0.7), b.hp / b.max, p.hpEnemy);
    if (b.hp < b.max && b.kind === "wall") this.bar(g, cx, y - 4, 16, b.hp / b.max, p.hpEnemy);
  }

  private pandaHead(g: CanvasRenderingContext2D, x: number, y: number, r: number, p: Palette, scarf: string) {
    g.fillStyle = p.ink;
    g.beginPath();
    g.arc(x - r * 0.7, y - r * 0.7, r * 0.38, 0, Math.PI * 2);
    g.arc(x + r * 0.7, y - r * 0.7, r * 0.38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.fur;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.ink;
    g.beginPath();
    g.ellipse(x - r * 0.35, y - r * 0.05, r * 0.22, r * 0.3, -0.4, 0, Math.PI * 2);
    g.ellipse(x + r * 0.35, y - r * 0.05, r * 0.22, r * 0.3, 0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = scarf;
    g.fillRect(x - r * 0.8, y + r * 0.7, r * 1.6, r * 0.35);
  }

  private troop(g: CanvasRenderingContext2D, t: Troop, p: Palette, time: number) {
    const x = t.x * T;
    const y = t.y * T;
    const bob = Math.sin(time * 10 + t.id) * 1.2;
    const big = t.kind === "giant";
    const r = big ? 11.5 : 8;
    g.fillStyle = alpha(p.ink, 0.25);
    g.beginPath();
    g.ellipse(x + 2, y + r * 0.9, r, r * 0.45, 0, 0, Math.PI * 2);
    g.fill();
    if (t.kind === "firecracker") {
      g.save();
      g.translate(x, y + bob);
      g.rotate(0.5);
      g.fillStyle = p.red;
      g.beginPath();
      g.roundRect(-4, -9, 8, 16, 3);
      g.fill();
      g.fillStyle = p.gold;
      g.fillRect(-4, -2, 8, 2.5);
      g.restore();
      g.fillStyle = Math.floor(time * 12) % 2 ? p.gold : p.orange;
      g.beginPath();
      g.arc(x + 5, y - 9 + bob, 2.2, 0, Math.PI * 2);
      g.fill();
    } else {
      const kit = t.kind === "warrior" ? p.blue : t.kind === "archer" ? p.green : p.orange;
      g.fillStyle = big ? mix(p.orange, p.stoneDark, 0.3) : p.ink;
      g.beginPath();
      g.ellipse(x, y + 3 + bob, r * 0.9, r * 0.8, 0, 0, Math.PI * 2);
      g.fill();
      this.pandaHead(g, x, y - r * 0.4 + bob, r * 0.85, p, kit);
      if (t.kind === "warrior") {
        g.strokeStyle = p.stone;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + 6, y + 4 + bob);
        g.lineTo(x + 11, y - 5 + bob);
        g.stroke();
      } else if (t.kind === "archer") {
        g.strokeStyle = p.woodDark;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(x + 6, y + bob, 6, -1.2, 1.2);
        g.stroke();
      }
    }
    if (t.hp < t.max) this.bar(g, x, y - r - 9, big ? 22 : 14, t.hp / t.max, p.hp);
  }

  draw(s: State, fx: Effects, p: Palette, time: number) {
    if (this.baked !== p) this.bake(p);
    const g = this.ctx;
    const k = this.k;
    const sh = fx.shake > 0 ? (Math.random() - 0.5) * 8 * fx.shake : 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.ground) g.drawImage(this.ground, sh * k, 0);
    g.setTransform(k, 0, 0, k, sh * k, 0);
    // Where you can't drop troops (while one is selected).
    if (this.selected && s.phase !== "over") {
      g.fillStyle = alpha(p.red, 0.16);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!canDeploy(s, x + 0.5, y + 0.5)) g.fillRect(x * T, y * T, T, T);
    }
    // Buildings, top to bottom so lower ones overlap.
    const order = [...s.buildings].sort((a, b) => a.y + BUILDINGS[a.kind].size - (b.y + BUILDINGS[b.kind].size));
    for (const b of order) this.building(g, b, s, p);
    for (const t of [...s.troops].sort((a, b) => a.y - b.y)) this.troop(g, t, p, time);
    // Shots.
    for (const shot of s.shots) {
      const f = Math.min(1, shot.t / shot.dur);
      const x = (shot.x + (shot.tx - shot.x) * f) * T;
      const y = (shot.y + (shot.ty - shot.y) * f) * T;
      if (shot.from === "mortar") {
        const lift = Math.sin(f * Math.PI) * 60;
        g.fillStyle = alpha(p.ink, 0.2);
        g.beginPath();
        g.ellipse(x, y, 5, 2.5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = p.ink;
        g.beginPath();
        g.arc(x, y - lift, 5, 0, Math.PI * 2);
        g.fill();
      } else if (shot.from === "cannon") {
        g.fillStyle = p.ink;
        g.beginPath();
        g.arc(x, y, 3.5, 0, Math.PI * 2);
        g.fill();
      } else {
        const a = Math.atan2(shot.ty - shot.y, shot.tx - shot.x);
        g.strokeStyle = shot.from === "tower" ? p.woodDark : p.wood;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x - Math.cos(a) * 7, y - Math.sin(a) * 7);
        g.lineTo(x, y);
        g.stroke();
      }
    }
    for (const b of fx.bits) {
      const f = 1 - b.life / b.max;
      g.fillStyle = alpha(b.color, b.smoke ? 0.4 * f : f);
      g.beginPath();
      g.arc(b.x * T, b.y * T, b.r, 0, Math.PI * 2);
      g.fill();
    }
    g.textAlign = "center";
    for (const pp of fx.popups) {
      g.globalAlpha = Math.max(0, 1 - pp.life / 1.4);
      g.font = `900 46px ${p.font}`;
      g.fillStyle = alpha(p.ink, 0.4);
      g.fillText(pp.text, pp.x * T + 2, pp.y * T - pp.life * 30 + 2);
      g.fillStyle = p.gold;
      g.fillText(pp.text, pp.x * T, pp.y * T - pp.life * 30);
    }
    g.globalAlpha = 1;
  }

  /** Canvas pixel to field tiles. */
  toField(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [((clientX - r.left) / r.width) * N, ((clientY - r.top) / r.height) * N];
  }
}

export function soundFor(e: RaidEvent): "tap" | "pop" | "boom" | "boomBig" | "win" | "lose" | "clink" | null {
  switch (e.type) {
    case "deploy":
      return "tap";
    case "shoot":
      return e.from === "mortar" ? "pop" : null;
    case "destroyed":
      return e.kind === "wall" ? "clink" : e.kind === "hall" ? "boomBig" : "boom";
    case "star":
      return "win";
    case "end":
      return e.stars > 0 ? "win" : "lose";
    default:
      return null;
  }
}

export const TROOP_LABEL = (k: TroopKind) => TROOPS[k].name;
