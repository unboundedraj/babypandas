/**
 * Panda Float drawing (browser only): a sky that turns from day to sunset,
 * dusk and night as the panda climbs, drifting clouds, the hill it starts
 * from, a panda hanging from a glossy balloon (its free paw swats), bamboo
 * walls, pinwheels, birds, acorns and stars. Effects: feathers, sparkles,
 * popups, a whoosh for the swat and rubber shreds when the balloon pops.
 */
import {
  BALLOON_R,
  H,
  PANDA_Y,
  PX_PER_M,
  SWAT_R,
  W,
  pinwheelEnds,
  swatCentre,
  type FloatEvent,
  type State,
  type Thing,
} from "./engine";

export interface Palette {
  sky: [string, string][];
  cloud: string;
  hill: string;
  balloon: string;
  bamboo: string;
  bambooDark: string;
  bird: string;
  acorn: string;
  star: string;
  ink: string;
  fur: string;
  pins: string[];
  font: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string, f: string) =>
    css.getPropertyValue(`--pf-${n}`).trim() || f;
  const pv = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
  return {
    sky: [
      [v("day-top", "#8fd0ff"), v("day-bottom", "#e8f7ff")],
      [v("sunset-top", "#ff9d80"), v("sunset-bottom", "#ffe1c7")],
      [v("dusk-top", "#5a4fc8"), v("dusk-bottom", "#c79be0")],
      [v("night-top", "#0f1640"), v("night-bottom", "#2d3279")],
    ],
    cloud: v("cloud", "#ffffff"),
    hill: v("hill", "#8fd17a"),
    balloon: v("balloon", "#ff5fa2"),
    bamboo: v("bamboo", "#78b957"),
    bambooDark: v("bamboo-dark", "#4d8a33"),
    bird: v("bird", "#f2a531"),
    acorn: v("acorn", "#9b6a3c"),
    star: v("star", "#ffc93c"),
    ink: v("ink", "#23252e"),
    fur: v("fur", "#fdfcf8"),
    pins: [
      pv("--ps-brick-1", "#3b7bf0"),
      pv("--ps-brick-2", "#ec5a9e"),
      pv("--ps-brick-3", "#2fb08c"),
      pv("--ps-brick-4", "#f2a531"),
    ],
    font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
  };
}

function hex(c: string): [number, number, number] {
  let m = c.trim().replace("#", "");
  // CSS tools may shorten #ffffff to #fff.
  if (m.length === 3) m = m[0] + m[0] + m[1] + m[1] + m[2] + m[2];
  if (m.length !== 6) return [128, 128, 128];
  return [
    parseInt(m.slice(0, 2), 16),
    parseInt(m.slice(2, 4), 16),
    parseInt(m.slice(4, 6), 16),
  ];
}
function mix(a: string, b: string, t: number) {
  const x = hex(a);
  const y = hex(b);
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * t)},${Math.round(x[1] + (y[1] - x[1]) * t)},${Math.round(x[2] + (y[2] - x[2]) * t)})`;
}

/** Sky colours for a height: day, sunset (300 m), dusk (600 m), night (900 m and up). */
export function skyAt(pal: Palette, metres: number): [string, string] {
  const f = Math.min(metres / 300, 3);
  const i = Math.min(Math.floor(f), 2);
  const t = Math.min(1, f - i);
  const ease = t * t * (3 - 2 * t);
  return [
    mix(pal.sky[i][0], pal.sky[i + 1][0], ease),
    mix(pal.sky[i][1], pal.sky[i + 1][1], ease),
  ];
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  spin: number;
  life: number;
  max: number;
  color: string;
  size: number;
  shape: "dot" | "feather" | "shred";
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

export class Effects {
  bits: Bit[] = [];
  popups: Popup[] = [];
  whoosh = 0;
  shake = 0;
  private seed = 9;
  private rand() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }
  private burst(
    x: number,
    y: number,
    n: number,
    colors: string[],
    speed: number,
    shape: Bit["shape"],
    life: number,
    size: number,
  ) {
    for (let i = 0; i < n && this.bits.length < 400; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.3 + this.rand() * 0.8);
      const l = life * (0.6 + this.rand() * 0.6);
      this.bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        a: this.rand() * 6,
        spin: (this.rand() - 0.5) * 10,
        life: l,
        max: l,
        color: colors[Math.floor(this.rand() * colors.length)],
        size: size * (0.6 + this.rand() * 0.7),
        shape,
      });
    }
  }

  consume(events: FloatEvent[], pal: Palette, allowShake: boolean) {
    for (const e of events) {
      if (e.type === "swat") this.whoosh = 1;
      else if (e.type === "knock") {
        this.burst(
          e.x,
          e.y,
          8,
          e.kind === "bird" ? [pal.bird, pal.fur] : [pal.acorn, pal.fur],
          160,
          e.kind === "bird" ? "feather" : "dot",
          0.7,
          5,
        );
        this.popups.push({
          x: e.x,
          y: e.y - 16,
          text: "+25",
          life: 0.9,
          max: 0.9,
          color: pal.ink,
          big: false,
        });
      } else if (e.type === "star") {
        this.burst(e.x, e.y, 10, [pal.star, "#ffffff"], 140, "dot", 0.5, 4);
        this.popups.push({
          x: e.x,
          y: e.y - 16,
          text: "+10",
          life: 0.9,
          max: 0.9,
          color: pal.star,
          big: false,
        });
      } else if (e.type === "pop") {
        this.burst(
          e.x,
          e.y,
          22,
          [pal.balloon, pal.balloon, "#ffffff"],
          320,
          "shred",
          1.1,
          9,
        );
        this.popups.push({
          x: e.x,
          y: e.y - 30,
          text: "Pop",
          life: 1.2,
          max: 1.2,
          color: pal.balloon,
          big: true,
        });
        if (allowShake) this.shake = 10;
      }
    }
  }

  update(dt: number) {
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += (b.shape === "feather" ? 120 : 520) * dt;
      if (b.shape === "feather") b.vx *= Math.exp(-dt * 2);
      b.a += b.spin * dt;
      b.life -= dt;
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const p of this.popups) {
      p.y -= 34 * dt;
      p.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    this.whoosh = Math.max(0, this.whoosh - dt * 5);
    this.shake *= Math.exp(-dt * 8);
    if (this.shake < 0.1) this.shake = 0;
  }
}

interface Cloud {
  x: number;
  y: number;
  s: number;
  depth: number;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private clouds: Cloud[];
  private nightStars: { x: number; y: number; r: number; tw: number }[];
  scale = 1;
  dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    let seed = 17;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.clouds = Array.from({ length: 9 }, () => ({
      x: rnd() * W,
      y: rnd() * H * 1.4,
      s: 0.6 + rnd() * 0.9,
      depth: 0.25 + rnd() * 0.45,
    }));
    this.nightStars = Array.from({ length: 70 }, () => ({
      x: rnd() * W,
      y: rnd() * H,
      r: 0.6 + rnd() * 1.3,
      tw: rnd() * 6,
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

  toField(cssX: number) {
    return cssX / this.scale;
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    const { ctx } = this;
    const k = this.scale * this.dpr;
    const m = s.height / PX_PER_M;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const [top, bottom] = skyAt(pal, m);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Night stars fade in above 700 m.
    const night = Math.max(0, Math.min(1, (m - 700) / 250));
    if (night > 0) {
      ctx.fillStyle = "#ffffff";
      for (const st of this.nightStars) {
        ctx.globalAlpha = night * (0.45 + 0.4 * Math.sin(time * 2 + st.tw));
        const y = (((st.y + s.height * 0.05) % H) + H) % H;
        ctx.fillRect(st.x, y, st.r, st.r);
      }
      ctx.globalAlpha = 1;
    }

    const sx = fx.shake ? Math.sin(time * 90) * fx.shake : 0;
    const sy = fx.shake ? Math.cos(time * 70) * fx.shake : 0;
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);

    // Clouds drift by more slowly than the obstacles (and fade at night).
    ctx.fillStyle = pal.cloud;
    for (const c of this.clouds) {
      const span = H * 1.4;
      const y = ((((c.y + s.height * c.depth) % span) + span) % span) - H * 0.2;
      const x = moving ? ((c.x + time * 8 * c.depth) % (W + 160)) - 80 : c.x;
      ctx.globalAlpha = (0.22 + c.depth * 0.45) * (1 - night * 0.6);
      this.cloud(x, y, c.s);
    }
    ctx.globalAlpha = 1;

    // The hill the panda took off from.
    const hillY = H - 60 + s.height;
    if (hillY < H + 80) {
      ctx.fillStyle = pal.hill;
      ctx.beginPath();
      ctx.moveTo(0, hillY + 30);
      ctx.quadraticCurveTo(W * 0.3, hillY - 30, W * 0.55, hillY + 10);
      ctx.quadraticCurveTo(W * 0.8, hillY + 40, W, hillY);
      ctx.lineTo(W, hillY + 200);
      ctx.lineTo(0, hillY + 200);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.bamboo;
      for (const bx of [40, 70, 400, 430, 455])
        ctx.fillRect(bx, hillY - 90 + (bx % 3) * 10, 7, 140);
    }

    for (const t of s.things) this.thing(t, pal, time);

    this.panda(s, fx, pal, time);

    for (const b of fx.bits) {
      ctx.globalAlpha = Math.min(1, b.life / b.max + 0.15);
      ctx.fillStyle = b.color;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      if (b.shape === "feather") {
        ctx.beginPath();
        ctx.ellipse(0, 0, b.size, b.size * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.shape === "shred") {
        ctx.beginPath();
        ctx.moveTo(-b.size / 2, -b.size / 4);
        ctx.lineTo(b.size / 2, -b.size / 3);
        ctx.lineTo(b.size / 3, b.size / 3);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, b.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of fx.popups) {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2);
      ctx.font = `900 ${p.big ? 30 : 16}px ${pal.font}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  private cloud(x: number, y: number, s: number) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 26 * s, y - 10 * s, 26 * s, 0, Math.PI * 2);
    ctx.arc(x + 54 * s, y, 20 * s, 0, Math.PI * 2);
    ctx.rect(x, y, 54 * s, 18 * s);
    ctx.fill();
  }

  private thing(t: Thing, pal: Palette, time: number) {
    const { ctx } = this;
    switch (t.kind) {
      case "wall": {
        const left = t.gapX - t.gap / 2;
        const right = t.gapX + t.gap / 2;
        for (const [x, w] of [
          [-10, left + 10],
          [right, W - right + 10],
        ] as const) {
          ctx.beginPath();
          ctx.roundRect(x, t.y, w, t.h, t.h / 2);
          const g = ctx.createLinearGradient(0, t.y, 0, t.y + t.h);
          g.addColorStop(0, pal.bamboo);
          g.addColorStop(1, pal.bambooDark);
          ctx.fillStyle = g;
          ctx.fill();
          ctx.fillStyle = pal.bambooDark;
          for (let nx = x + 34; nx < x + w - 8; nx += 46)
            ctx.fillRect(nx, t.y, 3, t.h);
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x + 6, t.y + 4, Math.max(0, w - 12), 3);
          ctx.globalAlpha = 1;
        }
        // Leaves at the gap's edges.
        ctx.fillStyle = pal.bamboo;
        for (const [x, dir] of [
          [left, -1],
          [right, 1],
        ] as const) {
          ctx.beginPath();
          ctx.ellipse(x - dir * 6, t.y - 6, 12, 4, dir * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case "pinwheel": {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.a);
        const r = t.len / 2;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = pal.pins[i];
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(r, -7);
          ctx.quadraticCurveTo(r + 8, 0, r, 9);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = pal.fur;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        void pinwheelEnds;
        break;
      }
      case "bird": {
        ctx.save();
        ctx.translate(t.x, t.y);
        if (t.knocked) ctx.rotate(t.a);
        if (t.vx < 0) ctx.scale(-1, 1);
        const flap = Math.sin(time * 18 + t.id) * 7;
        ctx.fillStyle = pal.bird;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.quadraticCurveTo(-12, -10 - flap, -20, -4 - flap);
        ctx.quadraticCurveTo(-10, 2, -4, 4);
        ctx.fill();
        ctx.fillStyle = "#ff7a3d";
        ctx.beginPath();
        ctx.moveTo(13, -1);
        ctx.lineTo(21, 2);
        ctx.lineTo(13, 5);
        ctx.fill();
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.arc(6, -3, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case "acorn": {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.a);
        ctx.fillStyle = pal.acorn;
        ctx.beginPath();
        ctx.ellipse(0, 2, 9, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.bambooDark;
        ctx.beginPath();
        ctx.ellipse(0, -6, 11, 6, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(-1.5, -14, 3, 5);
        ctx.restore();
        break;
      }
      case "star": {
        if (t.taken) break;
        const r = 11 + Math.sin(time * 5 + t.id) * 1.5;
        ctx.fillStyle = pal.star;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 ? r * 0.45 : r;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          if (i === 0)
            ctx.moveTo(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr);
          else ctx.lineTo(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
    }
  }

  private panda(s: State, fx: Effects, pal: Palette, time: number) {
    const { ctx } = this;
    const popped = s.phase === "over";
    const fall = popped ? s.fallen * s.fallen * 700 : 0;
    const px = s.panda.x;
    const py = PANDA_Y + fall;
    const tilt = popped
      ? s.fallen * 6
      : Math.max(-0.35, Math.min(0.35, s.panda.vx / 1600));
    const b = s.balloon;

    if (!popped) {
      // String from the raised paw to the balloon.
      ctx.strokeStyle = pal.ink;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + 8, py - 26);
      ctx.quadraticCurveTo(
        (px + b.x) / 2 + Math.sin(time * 3) * 4,
        (py + b.y) / 2,
        b.x,
        b.y + BALLOON_R,
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Balloon, with a gloss and a knot.
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate((b.x - px) / 300);
      ctx.fillStyle = pal.balloon;
      ctx.beginPath();
      ctx.ellipse(0, 0, BALLOON_R - 2, BALLOON_R, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-4, BALLOON_R - 1);
      ctx.lineTo(4, BALLOON_R - 1);
      ctx.lineTo(0, BALLOON_R + 5);
      ctx.fill();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(-9, -10, 6, 10, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();

      // The swatting paw: a quick arc over the balloon.
      const paw = swatCentre(s);
      if (fx.whoosh > 0) {
        ctx.strokeStyle = pal.fur;
        ctx.globalAlpha = fx.whoosh * 0.7;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(
          paw.x,
          paw.y + 20,
          SWAT_R * 0.75,
          Math.PI * 1.1,
          Math.PI * 1.1 + Math.PI * 0.8 * (1 - fx.whoosh * 0.5),
        );
        ctx.stroke();
        ctx.globalAlpha = 1;
        const a = Math.PI * 1.1 + Math.PI * 0.8 * (1 - fx.whoosh);
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.arc(
          paw.x + Math.cos(a) * SWAT_R * 0.75,
          paw.y + 20 + Math.sin(a) * SWAT_R * 0.75,
          8,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);
    // Body and legs.
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(-8, 22, 6, 8, 0.3, 0, Math.PI * 2);
    ctx.ellipse(8, 22, 6, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.ellipse(0, 10, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(0, 4, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Arm up to the string.
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(9, 2);
    ctx.lineTo(popped ? 18 : 8, popped ? -6 : -24);
    ctx.stroke();
    // Head.
    for (const side of [-1, 1]) {
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(side * 11, -20, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.ellipse(0, -10, 16, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = pal.ink;
    ctx.globalAlpha = 0.25;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 6.5, -12, 4.2, 5.4, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    const lookUp = popped ? 1.5 : -1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 6.5, -12 + lookUp, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.ellipse(0, -5, 2.4, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (popped) ctx.arc(0, 1, 3, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(0, -3.5, 3, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.restore();
  }
}

export function soundFor(
  e: FloatEvent,
): "swish" | "clink" | "power" | "pop" | "win" | null {
  switch (e.type) {
    case "swat":
      return "swish";
    case "knock":
      return "clink";
    case "star":
      return "power";
    case "pop":
      return "pop";
    case "milestone":
      return "win";
    default:
      return null;
  }
}
