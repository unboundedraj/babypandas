/**
 * Dumpling Drop's look: a bamboo steamer lined with parchment, seen from the
 * front; steam drifts up; chopsticks hold the next piece over the top. Each
 * of the eleven dim sum is painted once into a sprite (pea, edamame, sesame
 * ball, shumai, har gow, soup dumpling, bao, lotus bun, custard tart,
 * mooncake, panda bun) and drawn turned by its roll. Browser only; colours
 * from `--dd-*` tokens.
 */
import { DROP_Y, H, KINDS, LINE, W, radius, type DropEvent, type State } from "./engine";

export interface Palette {
  table: string;
  bamboo: string;
  bambooDark: string;
  paper: string;
  ink: string;
  dough: string;
  doughShade: string;
  green: string;
  greenDark: string;
  gold: string;
  brown: string;
  pink: string;
  red: string;
  custard: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--dd-${n}`).trim() || f;
  return {
    table: v("table", "#6b4a2e"),
    bamboo: v("bamboo", "#d8b26e"),
    bambooDark: v("bamboo-dark", "#9c773c"),
    paper: v("paper", "#f4ead6"),
    ink: v("ink", "#1f1d26"),
    dough: v("dough", "#fbf6ec"),
    doughShade: v("dough-shade", "#e3d6bd"),
    green: v("green", "#7cc04f"),
    greenDark: v("green-dark", "#4f8a2c"),
    gold: v("gold", "#e0a040"),
    brown: v("brown", "#a8652e"),
    pink: v("pink", "#f2a58e"),
    red: v("red", "#d83c3c"),
    custard: v("custard", "#f6cf4a"),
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
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext("2d")!];
}
const ball = (g: CanvasRenderingContext2D, r: number, base: string, light: string, dark: string) => {
  const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  gr.addColorStop(0, light);
  gr.addColorStop(0.55, base);
  gr.addColorStop(1, dark);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
};
const shine = (g: CanvasRenderingContext2D, r: number, a = 0.5) => {
  g.fillStyle = `rgba(255,255,255,${a})`;
  g.beginPath();
  g.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
  g.fill();
};
const pleats = (g: CanvasRenderingContext2D, r: number, n: number, color: string, twist = 0.35) => {
  g.strokeStyle = color;
  g.lineWidth = Math.max(1, r * 0.05);
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12);
    g.quadraticCurveTo(Math.cos(a + twist) * r * 0.55, Math.sin(a + twist) * r * 0.55, Math.cos(a + twist * 1.6) * r * 0.86, Math.sin(a + twist * 1.6) * r * 0.86);
    g.stroke();
  }
};

/** Paints one kind, centred at 0,0 with radius r. */
function paint(g: CanvasRenderingContext2D, level: number, r: number, p: Palette) {
  switch (level) {
    case 0:
      ball(g, r, p.green, mix(p.green, "#ffffff", 0.5), p.greenDark);
      shine(g, r, 0.6);
      break;
    case 1: {
      ball(g, r, mix(p.green, p.greenDark, 0.2), mix(p.green, "#ffffff", 0.35), p.greenDark);
      g.fillStyle = mix(p.green, "#ffffff", 0.25);
      for (const k of [-0.48, 0, 0.48]) {
        g.beginPath();
        g.ellipse(k * r, k * r * 0.4, r * 0.3, r * 0.26, 0.4, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = alpha(p.greenDark, 0.7);
      g.lineWidth = r * 0.06;
      g.beginPath();
      g.moveTo(-r * 0.8, -r * 0.2);
      g.quadraticCurveTo(0, r * 0.3, r * 0.8, r * 0.25);
      g.stroke();
      shine(g, r, 0.35);
      break;
    }
    case 2: {
      ball(g, r, p.gold, mix(p.gold, "#fff2c4", 0.6), p.brown);
      g.fillStyle = mix(p.dough, "#ffffff", 0.4);
      for (let i = 0; i < 26; i++) {
        const a = hash(i, 1) * Math.PI * 2;
        const d = Math.sqrt(hash(i, 2)) * r * 0.85;
        g.save();
        g.translate(Math.cos(a) * d, Math.sin(a) * d);
        g.rotate(hash(i, 3) * 3);
        g.beginPath();
        g.ellipse(0, 0, r * 0.08, r * 0.04, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      shine(g, r, 0.4);
      break;
    }
    case 3: {
      // Shumai: a yellow wrapper with a frilly rim and an orange dot of roe.
      g.fillStyle = mix(p.custard, p.gold, 0.4);
      g.beginPath();
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const rr = r * (0.9 + (i % 2) * 0.1);
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.fill();
      ball(g, r * 0.72, mix(p.pink, p.brown, 0.25), mix(p.pink, "#ffffff", 0.4), mix(p.brown, p.ink, 0.1));
      g.fillStyle = "#f08a2a";
      g.beginPath();
      g.arc(0, -r * 0.05, r * 0.22, 0, Math.PI * 2);
      g.fill();
      shine(g, r * 0.7, 0.45);
      break;
    }
    case 4: {
      // Har gow: translucent wrapper, a pink shrimp showing through, pleats along the top.
      ball(g, r, mix(p.dough, p.pink, 0.15), "#ffffff", mix(p.doughShade, p.pink, 0.2));
      g.fillStyle = alpha(p.pink, 0.55);
      g.beginPath();
      g.ellipse(0, r * 0.1, r * 0.55, r * 0.38, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha(p.doughShade, 0.95);
      g.lineWidth = r * 0.06;
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.arc(i * r * 0.18, -r * 0.55, r * 0.16, Math.PI * 0.1, Math.PI * 0.9, true);
        g.stroke();
      }
      shine(g, r, 0.6);
      break;
    }
    case 5:
      ball(g, r, p.dough, "#ffffff", p.doughShade);
      pleats(g, r, 14, alpha(p.doughShade, 0.95));
      g.fillStyle = p.doughShade;
      g.beginPath();
      g.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      g.fill();
      shine(g, r, 0.6);
      break;
    case 6:
      ball(g, r, p.dough, "#ffffff", p.doughShade);
      pleats(g, r, 9, alpha(p.doughShade, 0.8), 0.5);
      shine(g, r, 0.6);
      break;
    case 7:
      ball(g, r, mix(p.dough, p.custard, 0.12), "#ffffff", p.doughShade);
      g.fillStyle = p.red;
      g.beginPath();
      g.arc(0, -r * 0.05, r * 0.14, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = alpha(p.doughShade, 0.6);
      g.lineWidth = r * 0.04;
      g.beginPath();
      g.arc(0, 0, r * 0.7, 0, Math.PI * 2);
      g.stroke();
      shine(g, r, 0.55);
      break;
    case 8: {
      // Custard tart: a fluted golden crust round a glossy custard top.
      g.fillStyle = p.gold;
      g.beginPath();
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const rr = r * (0.94 + (i % 2) * 0.06);
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.fill();
      g.strokeStyle = alpha(p.brown, 0.5);
      g.lineWidth = r * 0.03;
      g.stroke();
      ball(g, r * 0.78, p.custard, "#fff3b8", mix(p.custard, p.brown, 0.3));
      g.fillStyle = alpha(p.brown, 0.45);
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.ellipse((hash(i, 4) - 0.5) * r, (hash(i, 5) - 0.5) * r, r * 0.12, r * 0.07, hash(i, 6) * 3, 0, Math.PI * 2);
        g.fill();
      }
      shine(g, r * 0.78, 0.55);
      break;
    }
    case 9: {
      // Mooncake: a pressed pattern on golden-brown pastry.
      ball(g, r, mix(p.brown, p.gold, 0.45), mix(p.gold, "#ffffff", 0.3), mix(p.brown, p.ink, 0.2));
      g.strokeStyle = alpha(mix(p.brown, p.ink, 0.3), 0.6);
      g.lineWidth = r * 0.04;
      g.beginPath();
      g.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.14, r * 0.07, a, 0, Math.PI * 2);
        g.stroke();
      }
      g.beginPath();
      g.arc(0, 0, r * 0.25, 0, Math.PI * 2);
      g.stroke();
      shine(g, r, 0.3);
      break;
    }
    default: {
      // Panda bun.
      ball(g, r, p.dough, "#ffffff", p.doughShade);
      g.fillStyle = p.ink;
      g.beginPath();
      g.arc(-r * 0.62, -r * 0.62, r * 0.24, 0, Math.PI * 2);
      g.arc(r * 0.62, -r * 0.62, r * 0.24, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(-r * 0.3, -r * 0.05, r * 0.17, r * 0.23, -0.4, 0, Math.PI * 2);
      g.ellipse(r * 0.3, -r * 0.05, r * 0.17, r * 0.23, 0.4, 0, Math.PI * 2);
      g.ellipse(0, r * 0.22, r * 0.1, r * 0.07, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(-r * 0.27, -r * 0.09, r * 0.05, 0, Math.PI * 2);
      g.arc(r * 0.33, -r * 0.09, r * 0.05, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = alpha(p.pink, 0.6);
      g.beginPath();
      g.ellipse(-r * 0.55, r * 0.25, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
      g.ellipse(r * 0.55, r * 0.25, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
      g.fill();
      shine(g, r, 0.5);
    }
  }
}

type Ring = { x: number; y: number; r: number; life: number };
type Popup = { x: number; y: number; text: string; life: number; big: boolean };
type Puff = { x: number; y: number; r: number; life: number; max: number };

export class Effects {
  rings: Ring[] = [];
  popups: Popup[] = [];
  puffs: Puff[] = [];
  shake = 0;
  consume(events: DropEvent[], motion: boolean) {
    for (const e of events) {
      if (e.type === "merge") {
        this.rings.push({ x: e.x, y: e.y, r: radius(e.level), life: 0 });
        this.popups.push({ x: e.x, y: e.y - radius(e.level), text: `+${e.points}`, life: 0, big: e.level >= 7 });
        if (motion) for (let i = 0; i < 4; i++) this.puffs.push({ x: e.x + (Math.random() - 0.5) * 20, y: e.y, r: 8 + Math.random() * 10, life: 0, max: 0.9 });
      }
      if (e.type === "panda") {
        this.rings.push({ x: e.x, y: e.y, r: 120, life: 0 });
        this.popups.push({ x: e.x, y: e.y, text: `+${e.points}`, life: 0, big: true });
        if (motion) this.shake = 0.3;
      }
    }
  }
  update(dt: number) {
    this.shake = Math.max(0, this.shake - dt);
    for (const r of this.rings) r.life += dt;
    this.rings = this.rings.filter((r) => r.life < 0.45);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 1);
    for (const p of this.puffs) {
      p.life += dt;
      p.y -= 40 * dt;
      p.r += 18 * dt;
    }
    this.puffs = this.puffs.filter((p) => p.life < p.max);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  private baked: Palette | null = null;
  private sprites: HTMLCanvasElement[] = [];
  private bg: HTMLCanvasElement | null = null;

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

  private bake(p: Palette) {
    this.baked = p;
    const k = this.k;
    this.sprites = KINDS.map((kind, level) => {
      const s = kind.r * 2 + 8;
      const [c, g] = canvas(s * k, s * k);
      g.scale(k, k);
      g.translate(s / 2, s / 2);
      paint(g, level, kind.r, p);
      return c;
    });
    // The steamer: parchment floor, woven bamboo walls.
    const [c, g] = canvas(W * k, H * k);
    g.scale(k, k);
    const back = g.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, mix(p.bamboo, "#ffffff", 0.25));
    back.addColorStop(1, p.bamboo);
    g.fillStyle = back;
    g.fillRect(0, 0, W, H);
    // Woven strips.
    for (let y = 0; y < H; y += 14) {
      for (let x = (y / 14) % 2 ? -14 : 0; x < W; x += 28) {
        g.fillStyle = alpha("#ffffff", 0.08);
        g.fillRect(x, y, 14, 7);
        g.fillStyle = alpha(p.bambooDark, 0.14);
        g.fillRect(x + 14, y + 7, 14, 7);
      }
    }
    // Parchment lining over the lower part, with a few steam holes.
    const lin = g.createLinearGradient(0, H * 0.25, 0, H);
    lin.addColorStop(0, alpha(p.paper, 0));
    lin.addColorStop(0.25, alpha(p.paper, 0.75));
    lin.addColorStop(1, p.paper);
    g.fillStyle = lin;
    g.fillRect(0, H * 0.25, W, H * 0.75);
    g.fillStyle = alpha(p.bambooDark, 0.25);
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.arc(20 + (i % 9) * 40, H - 40 - Math.floor(i / 9) * 60, 3, 0, Math.PI * 2);
      g.fill();
    }
    // Rim shading at the sides.
    for (const [x0, x1] of [
      [0, 18],
      [W, W - 18],
    ]) {
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, alpha(p.bambooDark, 0.6));
      gr.addColorStop(1, alpha(p.bambooDark, 0));
      g.fillStyle = gr;
      g.fillRect(Math.min(x0, x1), 0, 18, H);
    }
    this.bg = c;
  }

  private piece(g: CanvasRenderingContext2D, level: number, x: number, y: number, rot: number, scale = 1) {
    const img = this.sprites[level];
    if (!img) return;
    const s = (KINDS[level].r * 2 + 8) * scale;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(img, -s / 2, -s / 2, s, s);
    g.restore();
  }

  draw(s: State, fx: Effects, p: Palette, time: number, moving: boolean) {
    if (this.baked !== p) this.bake(p);
    const g = this.ctx;
    const k = this.k;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bg) g.drawImage(this.bg, 0, 0);
    const sh = fx.shake > 0 ? (Math.random() - 0.5) * 8 * fx.shake : 0;
    g.setTransform(k, 0, 0, k, sh * k, 0);
    // Steam rising from the bottom.
    if (moving)
      for (let i = 0; i < 7; i++) {
        const t = (time * 0.12 + hash(i, 1)) % 1;
        const x = W * (0.1 + 0.8 * hash(i, 2)) + Math.sin(time + i) * 10;
        const y = H - t * H * 0.9;
        g.fillStyle = alpha("#ffffff", 0.12 * Math.sin(t * Math.PI));
        g.beginPath();
        g.ellipse(x, y, 26, 40, 0, 0, Math.PI * 2);
        g.fill();
      }
    // The line (a red string), redder while in danger.
    const danger = Math.min(1, s.danger / 2);
    g.setLineDash([8, 6]);
    g.strokeStyle = alpha(p.red, 0.35 + danger * 0.6);
    g.lineWidth = 2 + danger * 2;
    g.beginPath();
    g.moveTo(0, LINE);
    g.lineTo(W, LINE);
    g.stroke();
    g.setLineDash([]);
    // Shadows, then pieces.
    for (const pc of s.pieces) {
      const r = radius(pc.level);
      g.fillStyle = alpha(p.ink, 0.12);
      g.beginPath();
      g.ellipse(pc.x + 3, pc.y + r * 0.85, r * 0.85, r * 0.2, 0, 0, Math.PI * 2);
      g.fill();
    }
    for (const pc of s.pieces) this.piece(g, pc.level, pc.x, pc.y, pc.rot);
    // Merge rings and steam puffs.
    for (const r of fx.rings) {
      const f = 1 - r.life / 0.45;
      g.strokeStyle = alpha("#ffffff", 0.8 * f);
      g.lineWidth = 3 * f + 0.5;
      g.beginPath();
      g.arc(r.x, r.y, r.r * (1 + (1 - f) * 0.6), 0, Math.PI * 2);
      g.stroke();
    }
    for (const pf of fx.puffs) {
      g.fillStyle = alpha("#ffffff", 0.4 * (1 - pf.life / pf.max));
      g.beginPath();
      g.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
      g.fill();
    }
    // The dropper: chopsticks holding the waiting piece, and a guide line.
    if (s.phase === "play") {
      const r = radius(s.current);
      const ready = s.cooldown <= 0;
      g.strokeStyle = alpha(p.ink, 0.15);
      g.lineWidth = 1.5;
      g.setLineDash([3, 6]);
      g.beginPath();
      g.moveTo(s.aimX, DROP_Y + r);
      g.lineTo(s.aimX, H);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = ready ? 1 : 0.45;
      this.piece(g, s.current, s.aimX, DROP_Y, 0);
      g.globalAlpha = 1;
      g.strokeStyle = p.bambooDark;
      g.lineCap = "round";
      for (const side of [-1, 1]) {
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(s.aimX + side * (r + 2), DROP_Y);
        g.lineTo(s.aimX + side * (r + 26), DROP_Y - 44);
        g.stroke();
      }
    }
    // Pop-ups.
    g.textAlign = "center";
    for (const pp of fx.popups) {
      g.globalAlpha = Math.max(0, 1 - pp.life);
      g.font = `900 ${pp.big ? 22 : 15}px ${p.font}`;
      g.fillStyle = alpha(p.ink, 0.45);
      g.fillText(pp.text, pp.x + 1, pp.y - pp.life * 30 + 1);
      g.fillStyle = p.red;
      g.fillText(pp.text, pp.x, pp.y - pp.life * 30);
    }
    g.globalAlpha = 1;
  }

  /** A small picture of a kind for the HUD. */
  icon(level: number): string | null {
    const img = this.sprites[level];
    return img ? img.toDataURL() : null;
  }
}

export function soundFor(e: DropEvent): "tap" | "pop" | "power" | "win" | "lose" | null {
  switch (e.type) {
    case "drop":
      return "tap";
    case "merge":
      return e.level >= 7 ? "power" : "pop";
    case "panda":
      return "win";
    case "over":
      return "lose";
    default:
      return null;
  }
}
