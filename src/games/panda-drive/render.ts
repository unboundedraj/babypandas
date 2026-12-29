/**
 * Panda Drive's look: a side view that follows the buggy over grassy hills.
 * Sky with sun and clouds, parallax mountains and bamboo-topped hills, the
 * ground in layered earth with a thick grass edge and pebbles, spinning
 * bamboo coins and red fuel cans, and the buggy: a bamboo frame on springy
 * struts, spoked wheels and a panda driver with a scarf. Dust trails, coin
 * sparkles, a dizzy panda on a crash. Browser only; colours from `--pv-*`
 * tokens.
 */
import { WHEEL_R, ground, head, tilt, type DriveEvent, type State } from "./engine";

export const VIEW_W = 800;
export const VIEW_H = 450;

export interface Palette {
  skyTop: string;
  skyBottom: string;
  far: string;
  mid: string;
  grass: string;
  grassLight: string;
  dirt: string;
  dirtDark: string;
  bamboo: string;
  bambooDark: string;
  gold: string;
  red: string;
  ink: string;
  fur: string;
  scarf: string;
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) => css.getPropertyValue(`--pv-${n}`).trim() || f;
  return {
    skyTop: v("sky-top", "#8ccdf0"),
    skyBottom: v("sky-bottom", "#e9f6f6"),
    far: v("far", "#a7bfd4"),
    mid: v("mid", "#8fb98a"),
    grass: v("grass", "#6fb04a"),
    grassLight: v("grass-light", "#a6d86b"),
    dirt: v("dirt", "#a87a4c"),
    dirtDark: v("dirt-dark", "#6e4a2c"),
    bamboo: v("bamboo", "#9cc95a"),
    bambooDark: v("bamboo-dark", "#5e8a2e"),
    gold: v("gold", "#f2c14e"),
    red: v("red", "#e0463c"),
    ink: v("ink", "#1d1b24"),
    fur: v("fur", "#fbfaf5"),
    scarf: v("scarf", "#3f7fe0"),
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

type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; r: number };
type Popup = { x: number; y: number; text: string; life: number };

export class Effects {
  bits: Bit[] = [];
  popups: Popup[] = [];
  shake = 0;
  consume(events: DriveEvent[], p: Palette, motion: boolean) {
    for (const e of events) {
      if (e.type === "coin") {
        this.popups.push({ x: e.x, y: e.y, text: "+5", life: 0 });
        if (motion) for (let i = 0; i < 6; i++) this.bits.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 160, life: 0, max: 0.5, color: p.gold, r: 2.5 });
      }
      if (e.type === "milestone") this.popups.push({ x: 0, y: 0, text: `${e.m} m`, life: 0 });
      if (e.type === "land" && motion && e.speed > 9) this.shake = Math.min(0.3, e.speed / 40);
      if (e.type === "crash" && e.why === "head" && motion) this.shake = 0.4;
    }
  }
  update(dt: number, s: State, p: Palette, motion: boolean) {
    this.shake = Math.max(0, this.shake - dt);
    if (motion)
      for (const w of [0, 1] as const) {
        const pt = s.pts[w];
        const v = pt.x - pt.px;
        if (s.onGround[w] && Math.abs(v) > 3 && Math.random() < 0.5) this.bits.push({ x: pt.x - Math.sign(v) * 10, y: pt.y + WHEEL_R - 2, vx: -v * 20 + (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 40, life: 0, max: 0.6, color: p.dirt, r: 3 + Math.random() * 3 });
      }
    for (const b of this.bits) {
      b.life += dt;
      b.vy += 300 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.life < b.max);
    for (const q of this.popups) q.life += dt;
    this.popups = this.popups.filter((q) => q.life < 1.1);
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private k = 1;
  camX = 0;
  camY = 260;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssWidth: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = (cssWidth * dpr) / VIEW_W;
    if (Math.abs(k - this.k) < 0.01 && this.canvas.width > 1) return;
    this.k = k;
    this.canvas.width = Math.round(VIEW_W * k);
    this.canvas.height = Math.round(VIEW_H * k);
  }

  draw(s: State, fx: Effects, p: Palette, time: number) {
    const g = this.ctx;
    const k = this.k;
    const mid = (s.pts[0].x + s.pts[1].x) / 2;
    const midY = (s.pts[0].y + s.pts[1].y) / 2;
    this.camX += (mid + 140 - this.camX) * 0.15;
    this.camY += (midY - 40 - this.camY) * 0.08;
    const sh = fx.shake > 0 ? (Math.random() - 0.5) * 10 * fx.shake : 0;
    const left = this.camX - VIEW_W / 2;
    const top = this.camY - VIEW_H / 2;
    g.setTransform(k, 0, 0, k, sh * k, 0);
    // Sky.
    const sky = g.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, p.skyTop);
    sky.addColorStop(1, p.skyBottom);
    g.fillStyle = sky;
    g.fillRect(-10, 0, VIEW_W + 20, VIEW_H);
    const sun = g.createRadialGradient(640, 80, 10, 640, 80, 90);
    sun.addColorStop(0, "rgba(255,248,214,0.95)");
    sun.addColorStop(0.3, "rgba(255,248,214,0.5)");
    sun.addColorStop(1, "rgba(255,248,214,0)");
    g.fillStyle = sun;
    g.fillRect(540, -20, 200, 200);
    // Clouds.
    for (let i = 0; i < 6; i++) {
      const x = ((hash(i, 1) * 1400 - left * 0.08 - time * 6) % 1400 + 1400) % 1400 - 200;
      const y = 40 + hash(i, 2) * 110;
      g.fillStyle = "rgba(255,255,255,0.85)";
      for (let j = 0; j < 4; j++) {
        g.beginPath();
        g.ellipse(x + j * 24, y - Math.sin(j * 1.4) * 8, 26, 14, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Parallax ranges.
    const range = (color: string, rate: number, baseY: number, amp: number, freq: number, bamboo: boolean) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-10, VIEW_H);
      const shift = left * rate;
      for (let x = -10; x <= VIEW_W + 10; x += 10) {
        const wx = x + shift;
        g.lineTo(x, baseY - top * rate * 0.3 - Math.sin(wx / freq) * amp - Math.sin(wx / (freq * 0.37)) * amp * 0.3);
      }
      g.lineTo(VIEW_W + 10, VIEW_H);
      g.fill();
      if (bamboo) {
        g.strokeStyle = mix(color, p.ink, 0.2);
        for (let i = 0; i < 40; i++) {
          const wx = Math.floor(shift / 50) * 50 + i * 50 + hash(Math.floor(shift / 50) + i, 3) * 20;
          const x = wx - shift;
          const y = baseY - top * rate * 0.3 - Math.sin(wx / freq) * amp - Math.sin(wx / (freq * 0.37)) * amp * 0.3;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(x, y + 4);
          g.lineTo(x + 2, y - 26 - hash(i, 9) * 14);
          g.stroke();
        }
      }
    };
    range(p.far, 0.15, 250, 50, 170, false);
    range(p.mid, 0.4, 320, 26, 120, true);
    // The ground.
    g.translate(-left, -top);
    const gx0 = Math.floor(left / 8) * 8 - 16;
    const gx1 = left + VIEW_W + 16;
    g.beginPath();
    g.moveTo(gx0, top + VIEW_H + 40);
    for (let x = gx0; x <= gx1; x += 8) g.lineTo(x, ground(s.seed, x));
    g.lineTo(gx1, top + VIEW_H + 40);
    g.closePath();
    const dirt = g.createLinearGradient(0, top + 150, 0, top + VIEW_H);
    dirt.addColorStop(0, p.dirt);
    dirt.addColorStop(1, p.dirtDark);
    g.fillStyle = dirt;
    g.fill();
    // Pebbles and strata.
    for (let x = Math.floor(left / 40) * 40; x < gx1; x += 40) {
      for (let j = 0; j < 3; j++) {
        const px = x + hash(x, j) * 40;
        const py = ground(s.seed, px) + 22 + hash(j, x) * 120;
        g.fillStyle = alpha(j % 2 ? "#ffffff" : p.dirtDark, 0.25);
        g.beginPath();
        g.ellipse(px, py, 3 + hash(x + j, 7) * 5, 2 + hash(x, j + 2) * 3, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Grass edge.
    g.lineJoin = "round";
    g.strokeStyle = p.grass;
    g.lineWidth = 14;
    g.beginPath();
    for (let x = gx0; x <= gx1; x += 8) g[x === gx0 ? "moveTo" : "lineTo"](x, ground(s.seed, x) + 4);
    g.stroke();
    g.strokeStyle = p.grassLight;
    g.lineWidth = 3;
    g.beginPath();
    for (let x = gx0; x <= gx1; x += 8) g[x === gx0 ? "moveTo" : "lineTo"](x, ground(s.seed, x) - 1);
    g.stroke();
    // Distance markers every 100 m.
    for (let m = Math.ceil(left / 3000) * 100; m * 30 < gx1; m += 100) {
      const x = m * 30 + 124;
      if (x < gx0) continue;
      const y = ground(s.seed, x);
      g.fillStyle = p.bambooDark;
      g.fillRect(x - 2, y - 50, 4, 50);
      g.fillStyle = p.fur;
      g.beginPath();
      g.roundRect(x - 26, y - 70, 52, 22, 6);
      g.fill();
      g.fillStyle = p.ink;
      g.font = `800 13px ${p.font}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(`${m} m`, x, y - 59);
    }
    // Pickups.
    for (const pk of s.pickups) {
      if (pk.taken || pk.x < gx0 || pk.x > gx1) continue;
      if (pk.kind === "coin") {
        const w = Math.abs(Math.cos(time * 3 + pk.id)) * 11 + 2;
        g.fillStyle = mix(p.gold, p.ink, 0.25);
        g.beginPath();
        g.ellipse(pk.x + 1, pk.y + 1, w, 11, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = p.gold;
        g.beginPath();
        g.ellipse(pk.x, pk.y, w, 11, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = mix(p.bambooDark, p.gold, 0.3);
        g.fillRect(pk.x - Math.min(2, w / 3), pk.y - 7, Math.min(4, w / 1.5), 14);
      } else {
        g.save();
        g.translate(pk.x, pk.y);
        g.rotate(Math.sin(time * 2) * 0.1);
        g.fillStyle = p.red;
        g.beginPath();
        g.roundRect(-11, -14, 22, 28, 4);
        g.fill();
        g.fillStyle = mix(p.red, p.ink, 0.35);
        g.fillRect(-4, -19, 8, 6);
        g.fillStyle = p.fur;
        g.font = `900 12px ${p.font}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("F", 0, 1);
        g.restore();
      }
    }
    this.buggy(g, s, p, time);
    for (const b of fx.bits) {
      g.fillStyle = alpha(b.color, 1 - b.life / b.max);
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }
    g.textAlign = "center";
    for (const q of fx.popups) {
      g.globalAlpha = Math.max(0, 1 - q.life / 1.1);
      const big = q.text.endsWith(" m");
      g.font = `900 ${big ? 34 : 16}px ${p.font}`;
      const x = big ? this.camX : q.x;
      const y = (big ? top + 110 : q.y) - q.life * 30;
      g.fillStyle = alpha(p.ink, 0.45);
      g.fillText(q.text, x + 1.5, y + 1.5);
      g.fillStyle = big ? "#ffffff" : p.gold;
      g.fillText(q.text, x, y);
    }
    g.globalAlpha = 1;
  }

  private buggy(g: CanvasRenderingContext2D, s: State, p: Palette, time: number) {
    const [w0, w1, a, b] = s.pts;
    // Struts.
    g.strokeStyle = p.ink;
    g.lineWidth = 3;
    for (const [w, c] of [
      [w0, a],
      [w1, b],
    ] as const) {
      g.beginPath();
      g.moveTo(w.x, w.y);
      g.lineTo(c.x * 0.7 + w.x * 0.3, c.y * 0.7 + w.y * 0.3);
      g.stroke();
    }
    // Body: a bamboo frame.
    const ang = tilt(s);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    g.fillStyle = alpha(p.ink, 0.15);
    g.beginPath();
    g.roundRect(-len / 2 - 4, -2, len + 8, 20, 8);
    g.fill();
    const pole = (y: number, w: number) => {
      const gr = g.createLinearGradient(0, y - w / 2, 0, y + w / 2);
      gr.addColorStop(0, mix(p.bamboo, "#ffffff", 0.3));
      gr.addColorStop(0.5, p.bamboo);
      gr.addColorStop(1, p.bambooDark);
      g.fillStyle = gr;
      g.beginPath();
      g.roundRect(-len / 2 - 6, y - w / 2, len + 12, w, w / 2);
      g.fill();
      g.fillStyle = alpha(p.bambooDark, 0.8);
      for (const nx of [-len / 4, len / 6, len / 2 - 4]) g.fillRect(nx, y - w / 2, 2, w);
    };
    pole(-2, 8);
    pole(10, 9);
    // Seat back and the panda driver.
    g.fillStyle = p.bambooDark;
    g.fillRect(-len / 2 + 6, -26, 5, 26);
    g.restore();
    const hd = head(s);
    const over = s.phase === "over" && s.why === "head";
    // Body of the panda.
    g.save();
    g.translate((mx + hd.x) / 2, (my + hd.y) / 2 + 4);
    g.rotate(ang);
    g.fillStyle = p.ink;
    g.beginPath();
    g.ellipse(0, 0, 11, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.fur;
    g.beginPath();
    g.ellipse(2, 1, 7, 7, 0, 0, Math.PI * 2);
    g.fill();
    // Arms to the steering.
    g.strokeStyle = p.ink;
    g.lineWidth = 5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(4, -2);
    g.lineTo(16, 4);
    g.stroke();
    g.restore();
    g.save();
    g.translate(hd.x, hd.y);
    g.rotate(ang);
    g.fillStyle = p.ink;
    g.beginPath();
    g.arc(-7, -9, 4.5, 0, Math.PI * 2);
    g.arc(7, -9, 4.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.fur;
    g.beginPath();
    g.arc(0, 0, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.scarf;
    g.fillRect(-10, 9, 20, 4);
    g.fillStyle = p.ink;
    if (over) {
      g.strokeStyle = p.ink;
      g.lineWidth = 1.6;
      for (const ex of [-4, 4]) {
        g.beginPath();
        g.moveTo(ex - 2.5, -3);
        g.lineTo(ex + 2.5, 1);
        g.moveTo(ex + 2.5, -3);
        g.lineTo(ex - 2.5, 1);
        g.stroke();
      }
    } else {
      g.beginPath();
      g.ellipse(-4, -1, 2.6, 3.4, -0.3, 0, Math.PI * 2);
      g.ellipse(4.5, -1, 2.6, 3.4, 0.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(-3.4, -1.8, 1, 0, Math.PI * 2);
      g.arc(5.1, -1.8, 1, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = p.ink;
    g.beginPath();
    g.ellipse(1, 5, 2.2, 1.5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    if (over) {
      for (let i = 0; i < 4; i++) {
        const a2 = time * 4 + (i / 4) * Math.PI * 2;
        g.fillStyle = p.gold;
        g.beginPath();
        g.arc(hd.x + Math.cos(a2) * 16, hd.y - 18 + Math.sin(a2) * 5, 2.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Wheels with spokes.
    for (const w of [0, 1] as const) {
      const pt = s.pts[w];
      g.fillStyle = p.ink;
      g.beginPath();
      g.arc(pt.x, pt.y, WHEEL_R, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = mix(p.ink, "#ffffff", 0.25);
      g.beginPath();
      g.arc(pt.x, pt.y, WHEEL_R - 5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = p.gold;
      g.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const sa = s.spin[w] + (i / 4) * Math.PI;
        g.beginPath();
        g.moveTo(pt.x - Math.cos(sa) * (WHEEL_R - 6), pt.y - Math.sin(sa) * (WHEEL_R - 6));
        g.lineTo(pt.x + Math.cos(sa) * (WHEEL_R - 6), pt.y + Math.sin(sa) * (WHEEL_R - 6));
        g.stroke();
      }
      g.fillStyle = p.gold;
      g.beginPath();
      g.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
}

export function soundFor(e: DriveEvent): "munch" | "power" | "bonk" | "lose" | "beep" | null {
  switch (e.type) {
    case "coin":
      return "munch";
    case "fuel":
      return "power";
    case "land":
      return e.speed > 9 ? "bonk" : null;
    case "crash":
      return "lose";
    case "milestone":
      return "beep";
  }
}
