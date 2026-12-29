/**
 * Panda Maze's look: a moonlit garden of stone flagstones and clipped
 * hedges, bamboo shoots to munch, paper lanterns that light the stones, a
 * lacquered gate to the critters' den, and the panda and four night
 * critters drawn with eyes that look where they're going. The garden is
 * baked once into an offscreen canvas at the screen's pixel density.
 * Browser only. Colours come from `--pm-*` tokens.
 */
import { COLS, MAZE, PEACH_TILE, ROWS, posOf, type Critter, type CritterName, type MazeEvent, type State } from "./engine";

export const T = 26;
export const W = COLS * T;
export const H = ROWS * T;

export interface Palette {
  stone: [string, string, string];
  mortar: string;
  moss: string;
  hedge: [string, string, string];
  shoot: [string, string];
  lantern: string;
  glow: string;
  gold: string;
  lacquer: string;
  wood: string;
  moon: string;
  ink: string;
  fur: string;
  furShade: string;
  blush: string;
  fox: [string, string];
  raccoon: [string, string];
  badger: [string, string];
  hedgehog: [string, string];
  scared: [string, string];
  peach: [string, string];
  leaf: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pm-${n}`).trim() || f;
  return {
    stone: [v("stone-light", "#5d6474"), v("stone", "#434958"), v("stone-dark", "#2c303b")],
    mortar: v("mortar", "#1a1d25"),
    moss: v("moss", "#4c6b3a"),
    hedge: [v("hedge-light", "#5f9a48"), v("hedge", "#356b2c"), v("hedge-dark", "#1c3d1a")],
    shoot: [v("shoot-light", "#c9e88a"), v("shoot", "#7fbf4a")],
    lantern: v("lantern", "#e0503a"),
    glow: v("glow", "#ffc27a"),
    gold: v("gold", "#f0c45a"),
    lacquer: v("lacquer", "#b5322a"),
    wood: v("wood", "#6b4528"),
    moon: v("moon", "#cfe0ff"),
    ink: v("ink", "#14121a"),
    fur: v("fur", "#f8f5ee"),
    furShade: v("fur-shade", "#cfc8bc"),
    blush: v("blush", "#f39aa8"),
    fox: [v("fox", "#ec7a2c"), v("fox-dark", "#a8461a")],
    raccoon: [v("raccoon", "#9aa0ad"), v("raccoon-dark", "#5a5f6b")],
    badger: [v("badger", "#e9e4da"), v("badger-dark", "#2a2730")],
    hedgehog: [v("hedgehog", "#b98a5a"), v("hedgehog-dark", "#6e4a2a")],
    scared: [v("scared", "#8fa8e8"), v("scared-dark", "#4d62b0")],
    peach: [v("peach", "#f7a07c"), v("peach-dark", "#d8545a")],
    leaf: v("leaf", "#6aa844"),
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

function hash(a: number, b = 0) {
  const x = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453;
  return x - Math.floor(x);
}
function rgb(c: string): [number, number, number] {
  const t = c.trim();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(t);
  if (short) return [parseInt(short[1] + short[1], 16), parseInt(short[2] + short[2], 16), parseInt(short[3] + short[3], 16)];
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
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * t)}, ${Math.round(x[1] + (y[1] - x[1]) * t)}, ${Math.round(x[2] + (y[2] - x[2]) * t)})`;
};
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext("2d")!];
}
const isWall = (x: number, y: number) => (y < 0 || y >= ROWS || x < 0 || x >= COLS ? true : MAZE[y][x] === "#");

type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  popups: Popup[] = [];
  flash = 0;
  consume(events: MazeEvent[]) {
    for (const e of events) {
      if (e.type === "catch" || e.type === "peach") this.popups.push({ x: (e.x + 0.5) * T, y: (e.y + 0.5) * T, text: `${e.points}`, life: 0 });
      if (e.type === "clear") this.flash = 2.2;
    }
  }
  update(dt: number) {
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 1);
    this.flash = Math.max(0, this.flash - dt);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private baked: Palette | null = null;
  private garden: HTMLCanvasElement | null = null;
  private shoot: HTMLCanvasElement | null = null;
  private grain: CanvasPattern | null = null;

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
    const [c, g] = canvas(W * k, H * k);
    g.scale(k, k);

    // Flagstones: rows of irregular stones with dark mortar, speckles and moss.
    g.fillStyle = pal.mortar;
    g.fillRect(0, 0, W, H);
    const rowH = T * 0.75;
    for (let r = 0, y = 0; y < H; r++, y += rowH) {
      let x = -hash(r, 1) * T;
      for (let i = 0; x < W; i++) {
        const w = T * (0.8 + hash(r, i) * 0.9);
        const sx = x + 1.2;
        const sy = y + 1.2;
        const sw = w - 2.4;
        const sh = rowH - 2.4;
        const tone = hash(i, r + 5);
        const gr = g.createLinearGradient(sx, sy, sx + sw, sy + sh);
        gr.addColorStop(0, mix(pal.stone[0], pal.stone[1], tone * 0.6));
        gr.addColorStop(1, mix(pal.stone[1], pal.stone[2], 0.4 + tone * 0.5));
        g.fillStyle = gr;
        g.beginPath();
        g.roundRect(sx, sy, sw, sh, 3);
        g.fill();
        // Speckles.
        for (let s = 0; s < 6; s++) {
          g.fillStyle = alpha(hash(s, i + r) > 0.5 ? pal.stone[0] : pal.stone[2], 0.6);
          g.fillRect(sx + hash(s, i * 3 + r) * sw, sy + hash(i, s + r * 7) * sh, 1, 1);
        }
        // Moss in some cracks.
        if (hash(i, r * 3) > 0.72) {
          g.fillStyle = alpha(pal.moss, 0.55);
          for (let m = 0; m < 5; m++) {
            g.beginPath();
            g.arc(sx + sw + (hash(m, i) - 0.5) * 3, sy + hash(i, m) * sh, 1 + hash(m) * 1.5, 0, Math.PI * 2);
            g.fill();
          }
        }
        x += w;
      }
    }

    // The den: a little wooden floor behind the gate.
    g.fillStyle = pal.wood;
    g.fillRect(8 * T, 9 * T + 3, 3 * T, T - 6);
    g.strokeStyle = alpha(pal.ink, 0.4);
    g.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      g.beginPath();
      g.moveTo(8 * T + (i * 3 * T) / 6, 9 * T + 3);
      g.lineTo(8 * T + (i * 3 * T) / 6, 10 * T - 3);
      g.stroke();
    }

    // Hedges: build their shape, cast a shadow, then fill it with leaves.
    const [m, mg] = canvas(W * k, H * k);
    mg.scale(k, k);
    mg.fillStyle = "#000";
    const inset = 3.5;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if (!isWall(x, y)) continue;
        const up = isWall(x, y - 1);
        const down = isWall(x, y + 1);
        const left = isWall(x - 1, y);
        const right = isWall(x + 1, y);
        const x0 = x * T + (left ? 0 : inset);
        const y0 = y * T + (up ? 0 : inset);
        const x1 = (x + 1) * T - (right ? 0 : inset);
        const y1 = (y + 1) * T - (down ? 0 : inset);
        const rr = 7;
        mg.beginPath();
        mg.roundRect(x0, y0, x1 - x0, y1 - y0, [!up && !left ? rr : 0, !up && !right ? rr : 0, !down && !right ? rr : 0, !down && !left ? rr : 0]);
        mg.fill();
      }
    // The shadow on the stones.
    g.save();
    g.globalAlpha = 0.55;
    g.filter = `blur(${3 * k}px)`;
    g.setTransform(1, 0, 0, 1, 2.5 * k, 3.5 * k);
    g.drawImage(m, 0, 0);
    g.restore();
    // Leaves.
    const [hc, hg] = canvas(W * k, H * k);
    hg.drawImage(m, 0, 0);
    hg.globalCompositeOperation = "source-in";
    hg.scale(k, k);
    hg.fillStyle = pal.hedge[1];
    hg.fillRect(0, 0, W, H);
    hg.globalCompositeOperation = "source-atop";
    for (let i = 0; i < (W * H) / 9; i++) {
      const x = hash(i, 1) * W;
      const y = hash(2, i) * H;
      const t = hash(i, 3);
      hg.fillStyle = t < 0.3 ? pal.hedge[2] : t < 0.75 ? mix(pal.hedge[1], pal.hedge[0], hash(i, 4)) : pal.hedge[0];
      hg.beginPath();
      hg.ellipse(x, y, 2.6, 1.4, hash(i, 5) * Math.PI, 0, Math.PI * 2);
      hg.fill();
    }
    // Light from above-left on the top edges, depth on the bottom edges.
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if (!isWall(x, y)) continue;
        if (!isWall(x, y - 1)) {
          const gr = hg.createLinearGradient(0, y * T + inset, 0, y * T + inset + 7);
          gr.addColorStop(0, alpha(pal.hedge[0], 0.85));
          gr.addColorStop(1, alpha(pal.hedge[0], 0));
          hg.fillStyle = gr;
          hg.fillRect(x * T, y * T, T, 10);
        }
        if (!isWall(x, y + 1)) {
          const gr = hg.createLinearGradient(0, (y + 1) * T - inset - 7, 0, (y + 1) * T - inset);
          gr.addColorStop(0, alpha(pal.hedge[2], 0));
          gr.addColorStop(1, alpha(pal.hedge[2], 0.9));
          hg.fillStyle = gr;
          hg.fillRect(x * T, (y + 1) * T - 10, T, 10);
        }
      }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(hc, 0, 0);
    g.restore();

    // The den's gate: red lacquer and gold.
    const gx = 9 * T;
    const gy = 8 * T;
    g.fillStyle = pal.lacquer;
    g.fillRect(gx - 2, gy + T / 2 - 3, T + 4, 6);
    g.fillStyle = pal.gold;
    g.fillRect(gx - 2, gy + T / 2 - 3, T + 4, 1.5);
    for (const px of [gx - 3, gx + T]) {
      g.fillStyle = pal.lacquer;
      g.fillRect(px, gy + 3, 3, T - 6);
    }

    // Moonlight from the top right, and a soft vignette.
    const moon = g.createRadialGradient(W * 0.85, -H * 0.1, 20, W * 0.7, H * 0.3, H * 0.9);
    moon.addColorStop(0, alpha(pal.moon, 0.16));
    moon.addColorStop(1, alpha(pal.moon, 0));
    g.fillStyle = moon;
    g.fillRect(0, 0, W, H);
    const vig = g.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, H * 0.75);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, alpha(pal.ink, 0.55));
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
    this.garden = c;

    // A bamboo shoot.
    {
      const [sc, sg] = canvas(12 * k, 14 * k);
      sg.scale(k, k);
      sg.fillStyle = alpha(pal.ink, 0.35);
      sg.beginPath();
      sg.ellipse(6, 12.5, 3.5, 1.2, 0, 0, Math.PI * 2);
      sg.fill();
      const stem = sg.createLinearGradient(4.5, 0, 7.5, 0);
      stem.addColorStop(0, mix(pal.shoot[1], pal.ink, 0.25));
      stem.addColorStop(0.5, pal.shoot[0]);
      stem.addColorStop(1, mix(pal.shoot[1], pal.ink, 0.3));
      sg.fillStyle = stem;
      sg.beginPath();
      sg.moveTo(4.5, 12.5);
      sg.lineTo(5.3, 3);
      sg.quadraticCurveTo(6, 1, 6.7, 3);
      sg.lineTo(7.5, 12.5);
      sg.closePath();
      sg.fill();
      sg.fillStyle = pal.shoot[1];
      sg.beginPath();
      sg.moveTo(6, 7);
      sg.quadraticCurveTo(9.5, 4, 11, 5);
      sg.quadraticCurveTo(9, 7.5, 6, 8);
      sg.fill();
      sg.beginPath();
      sg.moveTo(6, 9);
      sg.quadraticCurveTo(2.5, 6.5, 1, 7.5);
      sg.quadraticCurveTo(3, 10, 6, 10);
      sg.fill();
      this.shoot = sc;
    }
    {
      const [nc, ng] = canvas(96, 96);
      const img = ng.createImageData(96, 96);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(hash(i, 9) * 255);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      ng.putImageData(img, 0, 0);
      this.grain = this.ctx.createPattern(nc, "repeat");
    }
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    if (this.baked !== pal) this.bake(pal);
    const g = this.ctx;
    const k = this.k;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.garden) g.drawImage(this.garden, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);

    // A level cleared: the hedges glow in pulses.
    if (fx.flash > 0) {
      const on = Math.floor(fx.flash * 4) % 2 === 0;
      if (on) {
        g.fillStyle = alpha(pal.moon, 0.18);
        g.fillRect(0, 0, W, H);
      }
    }

    // Lantern light pools on the stones (drawn additively under everything else).
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if (s.food[y][x] !== "o") continue;
        const flick = moving ? 0.85 + Math.sin(time * 6 + x) * 0.08 + Math.sin(time * 13 + y) * 0.05 : 0.9;
        const cx = (x + 0.5) * T;
        const cy = (y + 0.5) * T;
        const glow = g.createRadialGradient(cx, cy, 2, cx, cy, T * 2.2);
        glow.addColorStop(0, alpha(pal.glow, 0.32 * flick));
        glow.addColorStop(1, alpha(pal.glow, 0));
        g.fillStyle = glow;
        g.fillRect(cx - T * 2.2, cy - T * 2.2, T * 4.4, T * 4.4);
      }
    g.restore();

    // Shoots and lanterns.
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const f = s.food[y][x];
        if (f === "." && this.shoot) g.drawImage(this.shoot, (x + 0.5) * T - 6, (y + 0.5) * T - 8, 12, 14);
        if (f === "o") this.drawLantern(g, (x + 0.5) * T, (y + 0.5) * T, pal, time, moving);
      }
    if (s.peach) this.drawPeach(g, (PEACH_TILE.x + 0.5) * T, (PEACH_TILE.y + 0.5) * T, pal, time, moving);

    // The critters.
    for (const c of s.critters) {
      const p = posOf(c);
      for (const dx of p.x < 1 ? [0, COLS] : p.x > COLS - 2 ? [0, -COLS] : [0]) {
        const x = (p.x + dx + 0.5) * T;
        const y = (p.y + 0.5) * T;
        const bob = moving ? Math.sin(time * 10 + c.name.length) * 0.8 : 0;
        const ending = s.scared > 0 && s.scared < 2 && Math.floor(time * 6) % 2 === 0;
        this.drawCritter(g, c, x, y + bob, pal, c.scared ? (ending ? "flash" : "scared") : c.mode === "eyes" ? "eyes" : "normal", moving ? time : 0);
      }
    }

    // The panda.
    const pp = posOf(s.panda);
    for (const dx of pp.x < 1 ? [0, COLS] : pp.x > COLS - 2 ? [0, -COLS] : [0]) {
      const x = (pp.x + dx + 0.5) * T;
      const y = (pp.y + 0.5) * T;
      const chomp = s.phase === "play" && s.panda.moving && moving ? (Math.sin(time * 22) + 1) / 2 : s.phase === "ready" ? 0.3 : 0.15;
      const dying = s.phase === "dying" ? 1 - s.pause / 2 : 0;
      this.drawPanda(g, x, y, s.panda.dir, chomp, dying, pal);
    }

    // Points.
    g.textAlign = "center";
    g.font = `800 13px ${pal.font}`;
    for (const p of fx.popups) {
      g.globalAlpha = 1 - p.life;
      g.fillStyle = alpha(pal.ink, 0.6);
      g.fillText(p.text, p.x + 1, p.y - p.life * 16 + 1);
      g.fillStyle = pal.gold;
      g.fillText(p.text, p.x, p.y - p.life * 16);
    }
    g.globalAlpha = 1;

    // A whisper of grain.
    if (this.grain) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 0.05;
      g.globalCompositeOperation = "overlay";
      g.fillStyle = this.grain;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    }
  }

  private drawLantern(g: CanvasRenderingContext2D, x: number, y: number, pal: Palette, time: number, moving: boolean) {
    const sway = moving ? Math.sin(time * 2 + x) * 0.08 : 0;
    g.save();
    g.translate(x, y - 1);
    g.rotate(sway);
    const body = g.createRadialGradient(-2, -2, 1, 0, 0, 9);
    body.addColorStop(0, mix(pal.glow, "#ffffff", 0.4));
    body.addColorStop(0.45, pal.lantern);
    body.addColorStop(1, mix(pal.lantern, pal.ink, 0.45));
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0, 0, 7.5, 8.5, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = alpha(mix(pal.lantern, pal.ink, 0.5), 0.6);
    g.lineWidth = 0.7;
    for (const dx of [-3.5, 0, 3.5]) {
      g.beginPath();
      g.moveTo(dx * 0.4, -8);
      g.quadraticCurveTo(dx * 1.2, 0, dx * 0.4, 8);
      g.stroke();
    }
    g.fillStyle = pal.gold;
    g.fillRect(-3.5, -10, 7, 2.5);
    g.fillRect(-3.5, 7.5, 7, 2.5);
    g.strokeStyle = pal.gold;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, 10);
    g.lineTo(0, 13);
    g.stroke();
    g.restore();
  }

  private drawPeach(g: CanvasRenderingContext2D, x: number, y: number, pal: Palette, time: number, moving: boolean) {
    const bob = moving ? Math.sin(time * 3) * 1.2 : 0;
    g.save();
    g.translate(x, y + bob);
    const gr = g.createRadialGradient(-3, -3, 1, 0, 0, 10);
    gr.addColorStop(0, "#fff1e0");
    gr.addColorStop(0.45, pal.peach[0]);
    gr.addColorStop(1, pal.peach[1]);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 1, 9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = alpha(pal.peach[1], 0.7);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -7);
    g.quadraticCurveTo(-3, 1, 0, 9);
    g.stroke();
    g.fillStyle = pal.leaf;
    g.beginPath();
    g.ellipse(4, -8, 5, 2.2, -0.5, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  private drawPanda(g: CanvasRenderingContext2D, x: number, y: number, dir: string, chomp: number, dying: number, pal: Palette) {
    g.save();
    g.translate(x, y);
    if (dying > 0) {
      g.rotate(dying * Math.PI * 4);
      const sc = Math.max(0, 1 - dying * 1.1);
      g.scale(sc, sc);
    }
    const face = dir === "left" ? -1 : 1;
    const look = dir === "up" ? -1.2 : dir === "down" ? 1.2 : 0;
    g.scale(face, 1);
    // Soft shadow.
    g.fillStyle = alpha(pal.ink, 0.35);
    g.beginPath();
    g.ellipse(1.5, 11, 10, 3, 0, 0, Math.PI * 2);
    g.fill();
    const ink = (cx: number, cy: number, r: number) => {
      const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0.5, cx, cy, r * 1.1);
      gr.addColorStop(0, mix(pal.ink, "#ffffff", 0.25));
      gr.addColorStop(1, pal.ink);
      return gr;
    };
    g.fillStyle = ink(-7, -9, 4.5);
    g.beginPath();
    g.arc(-7, -9, 4.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ink(7, -9, 4.5);
    g.beginPath();
    g.arc(7, -9, 4.3, 0, Math.PI * 2);
    g.fill();
    const head = g.createRadialGradient(-3, -4, 1, 0, 0, 12.5);
    head.addColorStop(0, "#ffffff");
    head.addColorStop(0.6, pal.fur);
    head.addColorStop(1, pal.furShade);
    g.fillStyle = head;
    g.beginPath();
    g.ellipse(0, 0, 11.5, 10.5, 0, 0, Math.PI * 2);
    g.fill();
    // Eye patches and eyes, looking the way it's going.
    for (const [ex, rot] of [[-4.2, 0.5], [4.6, -0.5]] as const) {
      g.fillStyle = ink(ex, -1.5, 3.5);
      g.beginPath();
      g.ellipse(ex + 0.6, -1.2, 2.8, 3.8, rot, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(ex + 1.2, -1.8 + look, 1.3, 0, Math.PI * 2);
      g.fill();
    }
    // The munching mouth, opening towards the front.
    g.fillStyle = mix(pal.ink, pal.lacquer, 0.35);
    g.beginPath();
    g.ellipse(3.5, 5, 2.6, 0.6 + chomp * 2.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.ink;
    g.beginPath();
    g.ellipse(3.2, 2.4, 1.8, 1.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = alpha(pal.blush, 0.6);
    g.beginPath();
    g.ellipse(-6.5, 3.5, 2.2, 1.3, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  private drawCritter(g: CanvasRenderingContext2D, c: Critter, x: number, y: number, pal: Palette, look: "normal" | "scared" | "flash" | "eyes", time = 0) {
    const dir = c.dir;
    const scared = look === "scared" || look === "flash";
    const lx = scared ? 0 : dir === "left" ? -1.3 : dir === "right" ? 1.3 : 0;
    const ly = scared ? 0.6 : dir === "up" ? -1.3 : dir === "down" ? 1.3 : 0;
    g.save();
    // Scared critters tremble; caught ones go see-through and dazed on the way home.
    g.translate(x + (scared ? Math.sin(time * 60) * 0.7 : 0), y);
    if (look === "eyes") g.globalAlpha = 0.45;
    const eyes = (sx: number, sy: number, gap: number) => {
      for (const side of [-1, 1]) {
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.ellipse(sx + side * gap, sy, 2.7, 3.1, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = pal.ink;
        g.beginPath();
        g.arc(sx + side * gap + lx, sy + ly, scared ? 0.9 : 1.5, 0, Math.PI * 2);
        g.fill();
      }
    };
    g.fillStyle = alpha(pal.ink, 0.35);
    g.beginPath();
    g.ellipse(1.5, 11, 10, 3, 0, 0, Math.PI * 2);
    g.fill();
    const [main, dark] = look === "flash" ? [pal.fur, pal.furShade] : scared ? pal.scared : pal[c.name as CritterName];
    const fur = (rx: number, ry: number) => {
      const gr = g.createRadialGradient(-3, -4, 1, 0, 0, Math.max(rx, ry) * 1.1);
      gr.addColorStop(0, mix(main, "#ffffff", 0.3));
      gr.addColorStop(0.6, main);
      gr.addColorStop(1, dark);
      return gr;
    };
    switch (c.name) {
      case "fox": {
        g.fillStyle = dark;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(s * 4, -8);
          g.lineTo(s * 10.5, -14);
          g.lineTo(s * 10, -4);
          g.fill();
        }
        g.fillStyle = fur(11, 10);
        g.beginPath();
        g.moveTo(-11, -3);
        g.quadraticCurveTo(-10, -10, 0, -10);
        g.quadraticCurveTo(10, -10, 11, -3);
        g.quadraticCurveTo(8, 8, 0, 10);
        g.quadraticCurveTo(-8, 8, -11, -3);
        g.fill();
        g.fillStyle = pal.fur;
        g.beginPath();
        g.moveTo(-10, 0);
        g.quadraticCurveTo(-4, 2, 0, 10);
        g.quadraticCurveTo(4, 2, 10, 0);
        g.quadraticCurveTo(6, 9, 0, 10.5);
        g.quadraticCurveTo(-6, 9, -10, 0);
        g.fill();
        eyes(0, -2.5, 4);
        g.fillStyle = pal.ink;
        g.beginPath();
        g.arc(0, 7.5, 1.5, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case "raccoon": {
        g.fillStyle = dark;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(s * 8, -8, 4, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = fur(11, 10);
        g.beginPath();
        g.ellipse(0, 0, 11.5, 10, 0, 0, Math.PI * 2);
        g.fill();
        // The mask.
        g.fillStyle = pal.ink;
        g.beginPath();
        g.ellipse(0, -2.5, 10, 3.6, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = pal.fur;
        g.beginPath();
        g.ellipse(0, 5, 5.5, 4, 0, 0, Math.PI * 2);
        g.fill();
        eyes(0, -2.5, 4);
        g.fillStyle = pal.ink;
        g.beginPath();
        g.arc(0, 4, 1.4, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case "badger": {
        g.fillStyle = fur(11, 10);
        g.beginPath();
        g.ellipse(0, 0, 11, 10.5, 0, 0, Math.PI * 2);
        g.fill();
        // Dark stripes either side of a white blaze.
        g.fillStyle = dark;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(s * 5.2, -1, 3.2, 9, s * 0.15, 0, Math.PI * 2);
          g.fill();
        }
        eyes(0, -1.5, 5);
        g.fillStyle = pal.ink;
        g.beginPath();
        g.arc(0, 6.5, 1.6, 0, Math.PI * 2);
        g.fill();
        break;
      }
      case "hedgehog": {
        // Spines all round, then a soft face.
        g.fillStyle = dark;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          g.beginPath();
          g.moveTo(Math.cos(a - 0.25) * 9, Math.sin(a - 0.25) * 9);
          g.lineTo(Math.cos(a) * 13.5, Math.sin(a) * 13.5);
          g.lineTo(Math.cos(a + 0.25) * 9, Math.sin(a + 0.25) * 9);
          g.fill();
        }
        g.fillStyle = fur(10, 10);
        g.beginPath();
        g.arc(0, 0, 10, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = mix(main, pal.fur, 0.6);
        g.beginPath();
        g.ellipse(0, 3, 6.5, 5.5, 0, 0, Math.PI * 2);
        g.fill();
        eyes(0, -1.5, 3.6);
        g.fillStyle = pal.ink;
        g.beginPath();
        g.arc(0, 4, 1.6, 0, Math.PI * 2);
        g.fill();
        break;
      }
    }
    if (scared) {
      // A worried, wobbly mouth and a bead of sweat.
      g.strokeStyle = pal.ink;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-3.5, 7.5);
      for (let i = 1; i <= 4; i++) g.lineTo(-3.5 + i * 1.75, 7.5 + (i % 2 ? -1 : 0));
      g.stroke();
      g.fillStyle = alpha(pal.moon, 0.95);
      g.beginPath();
      g.moveTo(9, -10);
      g.quadraticCurveTo(11.5, -6, 9, -5);
      g.quadraticCurveTo(6.5, -6, 9, -10);
      g.fill();
    }
    if (look === "eyes") {
      g.globalAlpha = 1;
      g.fillStyle = pal.gold;
      for (let i = 0; i < 3; i++) {
        const a = time * 5 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 9;
        const sy = -12 + Math.sin(a) * 3;
        g.beginPath();
        for (let k = 0; k < 5; k++) {
          const r = k % 2 ? 0.9 : 2.2;
          const ang = (k * Math.PI) / 2.5 - Math.PI / 2;
          g.lineTo(sx + Math.cos(ang) * r, sy + Math.sin(ang) * r);
        }
        g.closePath();
        g.fill();
      }
    }
    g.restore();
  }
}

export function soundFor(e: MazeEvent): "munch" | "power" | "bonk" | "lose" | "win" | "life" | null {
  switch (e.type) {
    case "munch":
      return "munch";
    case "lantern":
      return "power";
    case "catch":
      return "bonk";
    case "peach":
      return "life";
    case "caught":
      return "lose";
    case "clear":
      return "win";
    default:
      return null;
  }
}
