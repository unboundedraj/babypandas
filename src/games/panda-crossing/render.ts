/**
 * Panda Crossing's look, seen from above: striped meadows with flowers,
 * bamboo clumps and rocks; roads with dashed lines and little rickshaws,
 * vans, cars and buses; rivers with drifting logs and lily pads and moving
 * ripples; railway lines with sleepers, a signal that flashes before a train.
 * The panda hops (squash and stretch, a shadow) and faces where it goes.
 * Lane textures are baked once per theme and size. Browser only; colours
 * from `--pc2-*` tokens.
 */
import { HOP_TIME, T, TRAIN_LEN, VIEW_ROWS, W, moversAt, trainAt, type CrossEvent, type Lane, type State } from "./engine";

export const H = VIEW_ROWS * T;

export interface Palette {
  grass: [string, string];
  flower: [string, string];
  road: string;
  roadLine: string;
  water: [string, string];
  log: [string, string];
  pad: string;
  gravel: string;
  sleeper: string;
  rail: string;
  cars: string[];
  bus: string;
  train: [string, string];
  bamboo: string;
  rock: string;
  ink: string;
  fur: string;
  signal: string;
  gold: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pc2-${n}`).trim() || f;
  return {
    grass: [v("grass", "#9ed46b"), v("grass-alt", "#93cb60")],
    flower: [v("flower", "#ffffff"), v("flower-alt", "#f6c2d6")],
    road: v("road", "#56535f"),
    roadLine: v("road-line", "#f2e7c4"),
    water: [v("water", "#4fb3e0"), v("water-deep", "#3a98c8")],
    log: [v("log", "#9b6b3f"), v("log-dark", "#6e4826")],
    pad: v("pad", "#4f9a3a"),
    gravel: v("gravel", "#b3aca0"),
    sleeper: v("sleeper", "#7a5a3a"),
    rail: v("rail", "#8d939b"),
    cars: [v("car-1", "#e0463c"), v("car-2", "#3f7fe0"), v("car-3", "#f2b33c"), v("car-4", "#8a5ad6")],
    bus: v("bus", "#2f9a6a"),
    train: [v("train", "#f4f2ee"), v("train-stripe", "#d23b4b")],
    bamboo: v("bamboo", "#5f9e3a"),
    rock: v("rock", "#9a958d"),
    ink: v("ink", "#1f1d26"),
    fur: v("fur", "#fbfaf5"),
    signal: v("signal", "#ff4d3d"),
    gold: v("gold", "#f2c14e"),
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

type Ring = { x: number; y: number; life: number };
type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  rings: Ring[] = [];
  popups: Popup[] = [];
  shake = 0;
  hawk = -1;
  consume(events: CrossEvent[], motion: boolean) {
    for (const e of events) {
      if (e.type === "shoot") this.popups.push({ x: e.col * T + T / 2, y: e.row, text: "+5", life: 0 });
      if (e.type === "dead") {
        if (e.why === "splash" || e.why === "swept") for (let i = 0; i < 3; i++) this.rings.push({ x: e.x, y: e.row, life: -i * 0.15 });
        if ((e.why === "car" || e.why === "train") && motion) this.shake = 0.35;
        if (e.why === "hawk") this.hawk = 0;
      }
    }
  }
  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const r of this.rings) r.life += dt;
    this.rings = this.rings.filter((r) => r.life < 1);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 0.9);
    if (this.hawk >= 0) this.hawk += dt;
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private baked: Palette | null = null;
  private tiles: Record<string, HTMLCanvasElement> = {};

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

  /** Lane textures, one row tall and the field wide. */
  private bake(p: Palette) {
    this.baked = p;
    const k = this.k;
    const make = (draw: (g: CanvasRenderingContext2D) => void) => {
      const [c, g] = canvas(W * k, T * k);
      g.scale(k, k);
      draw(g);
      return c;
    };
    for (const alt of [0, 1]) {
      this.tiles[`grass${alt}`] = make((g) => {
        g.fillStyle = p.grass[alt];
        g.fillRect(0, 0, W, T);
        for (let i = 0; i < 40; i++) {
          g.fillStyle = alpha(mix(p.grass[alt], p.ink, 0.25), 0.35);
          const x = hash(i, alt + 1) * W;
          const y = hash(i, alt + 2) * T;
          g.fillRect(x, y, 1.4, 3.5);
          g.fillRect(x + 2, y + 1, 1.2, 3);
        }
        for (let i = 0; i < 5; i++) {
          g.fillStyle = p.flower[i % 2];
          const x = hash(i, alt + 5) * W;
          const y = 6 + hash(i, alt + 6) * (T - 12);
          for (let a = 0; a < 5; a++) {
            g.beginPath();
            g.arc(x + Math.cos((a / 5) * 6.28) * 2.4, y + Math.sin((a / 5) * 6.28) * 2.4, 1.6, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = p.gold;
          g.beginPath();
          g.arc(x, y, 1.3, 0, Math.PI * 2);
          g.fill();
        }
      });
    }
    this.tiles.road = make((g) => {
      g.fillStyle = p.road;
      g.fillRect(0, 0, W, T);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = alpha(hash(i, 9) > 0.5 ? "#ffffff" : p.ink, 0.07);
        g.fillRect(hash(i, 7) * W, hash(i, 8) * T, 1.5, 1.5);
      }
      g.fillStyle = alpha(p.ink, 0.2);
      g.fillRect(0, 0, W, 1.5);
    });
    this.tiles.roadLine = make((g) => {
      g.fillStyle = alpha(p.roadLine, 0.85);
      for (let x = 6; x < W; x += 40) g.fillRect(x, T - 2, 22, 3);
    });
    this.tiles.river = make((g) => {
      const gr = g.createLinearGradient(0, 0, 0, T);
      gr.addColorStop(0, p.water[1]);
      gr.addColorStop(0.5, p.water[0]);
      gr.addColorStop(1, p.water[1]);
      g.fillStyle = gr;
      g.fillRect(0, 0, W, T);
    });
    this.tiles.rail = make((g) => {
      g.fillStyle = p.gravel;
      g.fillRect(0, 0, W, T);
      for (let i = 0; i < 220; i++) {
        g.fillStyle = alpha(hash(i, 3) > 0.5 ? "#ffffff" : p.ink, 0.12);
        g.fillRect(hash(i, 1) * W, hash(i, 2) * T, 2, 2);
      }
      g.fillStyle = p.sleeper;
      for (let x = 2; x < W; x += 14) g.fillRect(x, 5, 7, T - 10);
      g.fillStyle = p.rail;
      g.fillRect(0, 11, W, 3);
      g.fillRect(0, T - 14, W, 3);
      g.fillStyle = alpha("#ffffff", 0.35);
      g.fillRect(0, 11, W, 1);
      g.fillRect(0, T - 14, W, 1);
    });
  }

  private vehicle(g: CanvasRenderingContext2D, x: number, y: number, len: number, look: number, dir: number, p: Palette) {
    const col = look === 4 ? p.bus : p.cars[look % 4];
    const h = T * 0.7;
    const top = y + (T - h) / 2;
    g.fillStyle = alpha(p.ink, 0.25);
    g.beginPath();
    g.roundRect(x + 3, top + 4, len, h, 7);
    g.fill();
    const body = g.createLinearGradient(0, top, 0, top + h);
    body.addColorStop(0, mix(col, "#ffffff", 0.25));
    body.addColorStop(1, mix(col, p.ink, 0.25));
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(x, top, len, h, 7);
    g.fill();
    const front = dir > 0 ? x + len : x;
    g.fillStyle = alpha("#dff3ff", 0.85);
    if (look === 4) {
      for (let wx = x + 8; wx < x + len - 12; wx += 14) g.fillRect(wx, top + 4, 10, h - 8);
    } else if (look === 0) {
      // Rickshaw: a canopy at the back and the driver at the front.
      g.fillStyle = mix(col, p.ink, 0.35);
      g.beginPath();
      g.roundRect(dir > 0 ? x + 2 : x + len - len * 0.5 - 2, top + 2, len * 0.5, h - 4, 6);
      g.fill();
      g.fillStyle = p.gold;
      g.beginPath();
      g.arc(front - dir * 10, y + T / 2, 4.5, 0, Math.PI * 2);
      g.fill();
    } else {
      const wl = len * 0.22;
      g.fillRect(dir > 0 ? front - wl - 8 : front + 8, top + 4, wl, h - 8);
      g.fillStyle = alpha("#ffffff", 0.18);
      g.fillRect(x + 8, top + 3, len - 16, 3);
    }
    // Headlights.
    g.fillStyle = "#fff6c8";
    g.fillRect(front - (dir > 0 ? 3 : 0), top + 3, 3, 5);
    g.fillRect(front - (dir > 0 ? 3 : 0), top + h - 8, 3, 5);
  }

  private panda(g: CanvasRenderingContext2D, s: State, x: number, y: number, p: Palette) {
    const hopT = s.hop ? s.hop.t / HOP_TIME : 1;
    const lift = s.hop ? Math.sin(hopT * Math.PI) * 9 : 0;
    const squash = s.death === "car" ? 0.32 : 1;
    // Shadow.
    g.fillStyle = alpha(p.ink, 0.25);
    g.beginPath();
    g.ellipse(x + 2, y + 8, 12 - lift * 0.3, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(x, y - lift);
    const rot = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[s.facing];
    g.rotate(rot);
    g.scale(1 + (1 - squash) * 0.5, squash * (s.hop ? 1.08 : 1));
    // Body seen from above: limbs, back, head.
    g.fillStyle = p.ink;
    for (const [lx, ly] of [
      [-10, 4],
      [10, 4],
      [-9, -6],
      [9, -6],
    ]) {
      g.beginPath();
      g.ellipse(lx, ly, 4.5, 5, 0, 0, Math.PI * 2);
      g.fill();
    }
    const fur = g.createRadialGradient(-3, -2, 1, 0, 2, 13);
    fur.addColorStop(0, "#ffffff");
    fur.addColorStop(1, mix(p.fur, p.ink, 0.12));
    g.fillStyle = fur;
    g.beginPath();
    g.ellipse(0, 3, 10, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.ink;
    g.beginPath();
    g.ellipse(0, 0, 10.5, 3.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = fur;
    g.beginPath();
    g.arc(0, -9, 8.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.ink;
    g.beginPath();
    g.arc(-6.5, -14, 3.2, 0, Math.PI * 2);
    g.arc(6.5, -14, 3.2, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(-3.2, -11, 2.1, 2.7, 0.3, 0, Math.PI * 2);
    g.ellipse(3.2, -11, 2.1, 2.7, -0.3, 0, Math.PI * 2);
    g.ellipse(0, -15.5, 1.6, 1.1, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  draw(s: State, fx: Effects, p: Palette, time: number, moving: boolean) {
    if (this.baked !== p) this.bake(p);
    const g = this.ctx;
    const k = this.k;
    const sh = fx.shake > 0 ? (Math.random() - 0.5) * 10 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, sh * k, 0);
    const yOf = (row: number) => H - (row + 1 - s.cam) * T;
    const first = Math.max(0, Math.floor(s.cam) - 1);
    const last = Math.min(s.lanes.length - 1, Math.ceil(s.cam + VIEW_ROWS) + 1);
    // Ground before the start.
    if (s.cam < 0) {
      g.fillStyle = p.grass[1];
      g.fillRect(0, yOf(-1), W, H - yOf(-1) + 10);
    }
    for (let r = first; r <= last; r++) {
      const lane = s.lanes[r];
      const y = yOf(r);
      this.lane(g, lane, r, y, s, p, time, moving);
    }
    // The panda (drawn with its lane so later lanes' trains go over it).
    const hopT = s.hop ? Math.min(1, s.hop.t / HOP_TIME) : 1;
    const px = s.hop ? s.hop.fromX + (s.x - s.hop.fromX) * hopT : s.x;
    const prow = s.hop ? s.hop.fromRow + (s.row - s.hop.fromRow) * hopT : s.row;
    const showPanda = !(s.death === "splash" || s.death === "swept" || (s.death === "hawk" && fx.hawk > 0.3));
    if (showPanda) this.panda(g, s, px, yOf(prow) + T / 2, p);
    // Trains on top.
    for (let r = first; r <= last; r++) {
      const lane = s.lanes[r];
      if (lane.kind !== "rail") continue;
      const tr = trainAt(lane, s.time);
      if (tr.x === null) continue;
      const y = yOf(r);
      g.fillStyle = alpha(p.ink, 0.3);
      g.fillRect(tr.x + 4, y + 8, TRAIN_LEN, T - 8);
      for (let c = 0; c < 4; c++) {
        const cx = tr.x + c * (TRAIN_LEN / 4);
        const cw = TRAIN_LEN / 4 - 4;
        g.fillStyle = p.train[0];
        g.beginPath();
        g.roundRect(cx, y + 4, cw, T - 8, c === 0 || c === 3 ? 12 : 4);
        g.fill();
        g.fillStyle = p.train[1];
        g.fillRect(cx, y + T / 2 - 3, cw, 6);
        g.fillStyle = alpha("#bfe6ff", 0.9);
        for (let wx = cx + 10; wx < cx + cw - 10; wx += 16) g.fillRect(wx, y + 7, 9, 5);
      }
    }
    // Splash rings.
    for (const rg of fx.rings) {
      if (rg.life < 0) continue;
      g.strokeStyle = alpha("#ffffff", 0.8 * (1 - rg.life));
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(rg.x, yOf(rg.y) + T / 2, 6 + rg.life * 26, 3 + rg.life * 12, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // The hawk swoops down and off with the panda.
    if (fx.hawk >= 0) {
      const t = fx.hawk;
      const hx = px + (t - 0.4) * 500;
      const hy = yOf(prow) + T / 2 - Math.max(0, t - 0.3) * 600 + Math.max(0, 0.3 - t) * 300;
      g.fillStyle = mix(p.log[1], p.ink, 0.4);
      g.beginPath();
      g.moveTo(hx, hy);
      g.quadraticCurveTo(hx - 30, hy - 26, hx - 62, hy - 6);
      g.quadraticCurveTo(hx - 30, hy - 8, hx, hy + 6);
      g.quadraticCurveTo(hx + 30, hy - 8, hx + 62, hy - 6);
      g.quadraticCurveTo(hx + 30, hy - 26, hx, hy);
      g.fill();
      if (t > 0.3) this.panda(g, { ...s, hop: null, facing: "up", death: null } as State, hx, hy + 18, p);
    }
    // Pop-ups.
    g.textAlign = "center";
    g.font = `900 15px ${p.font}`;
    for (const pp of fx.popups) {
      g.globalAlpha = Math.max(0, 1 - pp.life / 0.9);
      g.fillStyle = alpha(p.ink, 0.5);
      g.fillText(pp.text, pp.x + 1, yOf(pp.y) - pp.life * 26 + 1);
      g.fillStyle = p.gold;
      g.fillText(pp.text, pp.x, yOf(pp.y) - pp.life * 26);
    }
    g.globalAlpha = 1;
    // Edge shade.
    const vg = g.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, alpha(p.ink, 0.18));
    vg.addColorStop(0.15, alpha(p.ink, 0));
    vg.addColorStop(0.9, alpha(p.ink, 0));
    vg.addColorStop(1, alpha(p.ink, 0.22));
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
  }

  private lane(g: CanvasRenderingContext2D, lane: Lane, r: number, y: number, s: State, p: Palette, time: number, moving: boolean) {
    const kh = Math.ceil(T * this.k) / this.k + 0.5;
    if (lane.kind === "grass") {
      g.drawImage(this.tiles[`grass${r % 2}`], 0, y, W, kh);
      for (const c of lane.blocks) {
        const cx = c * T + T / 2;
        const cy = y + T / 2;
        if (hash(r, c) < 0.6) {
          // A bamboo clump seen from above.
          g.fillStyle = alpha(p.ink, 0.22);
          g.beginPath();
          g.ellipse(cx + 3, cy + 4, 15, 11, 0, 0, Math.PI * 2);
          g.fill();
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + r;
            const bx = cx + Math.cos(a) * 8;
            const by = cy + Math.sin(a) * 7;
            g.fillStyle = mix(p.bamboo, "#ffffff", 0.15 + (i % 2) * 0.1);
            g.beginPath();
            g.arc(bx, by, 4.5, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = mix(p.bamboo, p.ink, 0.35);
            g.beginPath();
            g.arc(bx, by, 2, 0, Math.PI * 2);
            g.fill();
          }
          g.fillStyle = mix(p.bamboo, "#ffffff", 0.3);
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + r * 2;
            g.beginPath();
            g.ellipse(cx + Math.cos(a) * 14, cy + Math.sin(a) * 11, 7, 2.4, a, 0, Math.PI * 2);
            g.fill();
          }
        } else {
          g.fillStyle = alpha(p.ink, 0.22);
          g.beginPath();
          g.ellipse(cx + 3, cy + 4, 14, 10, 0, 0, Math.PI * 2);
          g.fill();
          const gr = g.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 15);
          gr.addColorStop(0, mix(p.rock, "#ffffff", 0.35));
          gr.addColorStop(1, mix(p.rock, p.ink, 0.3));
          g.fillStyle = gr;
          g.beginPath();
          g.ellipse(cx, cy, 14, 11, 0.3, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (lane.shoot !== null && !s.taken.has(r)) {
        const cx = lane.shoot * T + T / 2;
        const cy = y + T / 2 + (moving ? Math.sin(time * 4 + r) * 1.5 : 0);
        g.fillStyle = mix(p.bamboo, "#d7f08f", 0.4);
        g.beginPath();
        g.moveTo(cx, cy - 11);
        g.quadraticCurveTo(cx + 7, cy, cx + 5, cy + 9);
        g.lineTo(cx - 5, cy + 9);
        g.quadraticCurveTo(cx - 7, cy, cx, cy - 11);
        g.fill();
        g.strokeStyle = alpha(p.ink, 0.25);
        g.beginPath();
        g.moveTo(cx - 4, cy + 2);
        g.lineTo(cx + 4, cy + 2);
        g.stroke();
      }
      return;
    }
    if (lane.kind === "road") {
      g.drawImage(this.tiles.road, 0, y, W, kh);
      const next = s.lanes[r + 1];
      if (next?.kind === "road") g.drawImage(this.tiles.roadLine, 0, y - T + 1, W, kh);
      for (const m of moversAt(lane, s.time)) this.vehicle(g, m.x, y, m.len, m.look, lane.dir, p);
      return;
    }
    if (lane.kind === "river") {
      g.drawImage(this.tiles.river, 0, y, W, kh);
      g.strokeStyle = alpha("#ffffff", 0.25);
      g.lineWidth = 1.2;
      for (let i = 0; i < 8; i++) {
        const xx = (((hash(r, i) * W + time * lane.dir * lane.speed * 0.6) % W) + W) % W;
        g.beginPath();
        g.moveTo(xx, y + 8 + (i % 3) * 10);
        g.lineTo(xx + 12, y + 8 + (i % 3) * 10);
        g.stroke();
      }
      for (const m of moversAt(lane, s.time)) {
        if (m.look === 1) {
          const cx = m.x + m.len / 2;
          const cy = y + T / 2;
          g.fillStyle = alpha(p.ink, 0.2);
          g.beginPath();
          g.arc(cx + 2, cy + 3, m.len / 2, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = p.pad;
          g.beginPath();
          g.moveTo(cx, cy);
          g.arc(cx, cy, m.len / 2, 0.35, Math.PI * 2 - 0.05);
          g.closePath();
          g.fill();
          g.strokeStyle = alpha(mix(p.pad, p.ink, 0.4), 0.6);
          g.beginPath();
          g.moveTo(cx, cy);
          g.lineTo(cx - m.len / 2 + 4, cy);
          g.stroke();
          if (hash(m.x | 0, r) > 0.97) {
            g.fillStyle = p.flower[1];
            g.beginPath();
            g.arc(cx - 4, cy - 4, 4, 0, Math.PI * 2);
            g.fill();
          }
        } else {
          g.fillStyle = alpha(p.ink, 0.22);
          g.beginPath();
          g.roundRect(m.x + 3, y + 9, m.len, T - 14, 10);
          g.fill();
          const gr = g.createLinearGradient(0, y + 6, 0, y + T - 6);
          gr.addColorStop(0, mix(p.log[0], "#ffffff", 0.2));
          gr.addColorStop(0.6, p.log[0]);
          gr.addColorStop(1, p.log[1]);
          g.fillStyle = gr;
          g.beginPath();
          g.roundRect(m.x, y + 6, m.len, T - 12, 10);
          g.fill();
          g.strokeStyle = alpha(p.log[1], 0.6);
          g.lineWidth = 1;
          for (let lx = m.x + 10; lx < m.x + m.len - 10; lx += 12) {
            g.beginPath();
            g.moveTo(lx, y + 11);
            g.lineTo(lx + 8, y + 11);
            g.moveTo(lx + 4, y + T - 12);
            g.lineTo(lx + 12, y + T - 12);
            g.stroke();
          }
          g.fillStyle = mix(p.log[0], "#f3d9a8", 0.55);
          g.beginPath();
          g.ellipse(m.x + m.len - 4, y + T / 2, 4, (T - 12) / 2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      return;
    }
    // Rail.
    g.drawImage(this.tiles.rail, 0, y, W, kh);
    const tr = trainAt(lane, s.time);
    const sx = lane.dir > 0 ? 6 : W - 14;
    g.fillStyle = p.ink;
    g.fillRect(sx, y + 2, 8, 14);
    const blink = tr.warn && (!moving || Math.floor(time * 6) % 2 === 0);
    g.fillStyle = blink ? p.signal : mix(p.signal, p.ink, 0.7);
    g.beginPath();
    g.arc(sx + 4, y + 6, 2.6, 0, Math.PI * 2);
    g.fill();
    if (blink) {
      const glow = g.createRadialGradient(sx + 4, y + 6, 1, sx + 4, y + 6, 16);
      glow.addColorStop(0, alpha(p.signal, 0.6));
      glow.addColorStop(1, alpha(p.signal, 0));
      g.fillStyle = glow;
      g.fillRect(sx - 12, y - 10, 32, 32);
    }
  }
}

export function soundFor(e: CrossEvent): "tap" | "munch" | "beep" | "bonk" | "boom" | "swish" | "lose" | null {
  switch (e.type) {
    case "hop":
      return "tap";
    case "shoot":
      return "munch";
    case "warn":
      return "beep";
    case "dead":
      return e.why === "car" || e.why === "train" ? "bonk" : e.why === "splash" || e.why === "swept" ? "swish" : "lose";
    default:
      return null;
  }
}
