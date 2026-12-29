/**
 * The lit renderer: the 2D renderer paints each layer into its own canvas,
 * and `DashGL` lights and finishes the frame on the visible canvas. Drops its
 * resolution step by step when frames run slow. Browser only.
 */
import { H, W, score, type State } from "./engine";
import { DashGL, type LayerName } from "./gl";
import { lightAt, puddlesAt, sunArc, type Vec3 } from "./lighting";
import { Renderer, dayPhase, skyAt, type Effects, type Palette } from "./render";

/** Each layer's size relative to the path layer. */
const SCALE: Record<LayerName, number> = { sky: 0.5, scene: 0.75, fg: 1, mat: 0.5, ui: 0.75 };

type Layer = { c: HTMLCanvasElement; g: CanvasRenderingContext2D; k: number };

function hexLinear(c: string): Vec3 {
  const t = c.trim();
  let r = 128,
    g = 128,
    b = 128;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(t);
  const long = /^#([0-9a-f]{6})/i.exec(t);
  const rgb = /^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(t);
  if (short) [r, g, b] = [1, 2, 3].map((i) => parseInt(short[i] + short[i], 16));
  else if (long) {
    const v = parseInt(long[1], 16);
    [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  } else if (rgb) [r, g, b] = [1, 2, 3].map((i) => Number(rgb[i]));
  return [r, g, b].map((v) => Math.pow(v / 255, 2.2)) as Vec3;
}

export class LitRenderer {
  private r = new Renderer(null);
  private layers = {} as Record<LayerName, Layer>;
  private scratch: Layer;
  private css = 300;
  private scale = 1;
  private avg = 1 / 60;
  private frames = 0;
  private last = 0;
  private uiShown = false;
  readonly quality: number;

  private constructor(private canvas: HTMLCanvasElement, private gl: DashGL) {
    this.r.soft = false;
    const make = (): Layer => {
      const c = document.createElement("canvas");
      return { c, g: c.getContext("2d")!, k: 1 };
    };
    for (const n of Object.keys(SCALE) as LayerName[]) this.layers[n] = make();
    this.scratch = make();
    const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.quality = coarse ? 0 : 1;
    canvas.dataset.renderer = "webgl";
  }

  /** The lit renderer on this canvas, or null without WebGL 2. */
  static create(canvas: HTMLCanvasElement): LitRenderer | null {
    const gl = DashGL.create(canvas);
    return gl ? new LitRenderer(canvas, gl) : null;
  }

  resize(cssWidth: number) {
    this.css = cssWidth;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = ((cssWidth * dpr) / W) * this.scale;
    const w = Math.round(W * k);
    if (this.canvas.width === w && this.layers.fg.c.width === w) return;
    this.canvas.width = w;
    this.canvas.height = Math.round(H * k);
    for (const n of Object.keys(SCALE) as LayerName[]) {
      const l = this.layers[n];
      l.k = k * SCALE[n];
      l.c.width = Math.max(1, Math.round(W * l.k));
      l.c.height = Math.max(1, Math.round(H * l.k));
    }
    this.scratch.k = this.layers.mat.k;
    this.scratch.c.width = this.layers.mat.c.width;
    this.scratch.c.height = this.layers.mat.c.height;
    this.r.setScale(k);
  }

  draw(s: State, fx: Effects, pal: Palette, time: number, moving: boolean) {
    if (this.gl.lost) return;
    this.watchSpeed(time);
    this.r.prepare(pal);
    const t = dayPhase(score(s));
    const sky = skyAt(pal, t);
    const sx = fx.shake > 0 ? (Math.random() - 0.5) * 10 * fx.shake : 0;
    const begin = (n: LayerName | "scratch", clear: boolean) => {
      const l = n === "scratch" ? this.scratch : this.layers[n];
      l.g.setTransform(1, 0, 0, 1, 0, 0);
      if (clear) l.g.clearRect(0, 0, l.c.width, l.c.height);
      l.g.setTransform(l.k, 0, 0, l.k, sx * l.k, 0);
      return l.g;
    };
    this.r.paintSky(begin("sky", false), s, pal, sky, t, time, moving);
    this.r.paintScenery(begin("scene", true), s, pal, sky);
    const fg = begin("fg", true);
    this.r.paintGround(fg, s, pal, sky, false);
    this.r.paintThings(fg, s, fx, pal, time, moving);
    begin("scratch", true);
    this.r.paintMaterials(begin("mat", true), this.scratch.g, s, pal, time, moving);
    const ui = fx.popups.length > 0;
    if (ui || this.uiShown) this.r.paintPopups(begin("ui", true), fx, pal);
    for (const n of ["sky", "scene", "fg", "mat"] as const) this.gl.upload(n, this.layers[n].c);
    if (ui || this.uiShown) this.gl.upload("ui", this.layers.ui.c);
    this.uiShown = ui;

    const light = lightAt(t);
    const top = hexLinear(sky.top);
    const bottom = hexLinear(sky.bottom);
    const ambient = [0, 1, 2].map((i) => (top[i] * 0.4 + bottom[i] * 0.6) * 0.62 + 0.025) as Vec3;
    const sun = sunArc(t);
    this.gl.render(
      {
        dist: s.dist,
        time: moving ? time : 0,
        quality: this.quality,
        ui,
        sun: [sun.x, sun.y],
        light: light.dir,
        lightColor: light.color,
        ambient,
        mist: hexLinear(pal.mist),
        fog: light.fog,
        shafts: light.shafts,
        shadow: light.shadow,
        exposure: 1.05,
        puddles: puddlesAt(s.dist),
      },
      [this.layers.fg.c.width, this.layers.fg.c.height],
    );
  }

  /** Lowers the resolution when frames take too long (down to half). */
  private watchSpeed(time: number) {
    const dt = this.last ? time - this.last : 1 / 60;
    this.last = time;
    if (dt <= 0 || dt > 0.25) return;
    this.avg = this.avg * 0.95 + dt * 0.05;
    if (++this.frames > 120 && this.avg > 1 / 40 && this.scale > 0.55) {
      this.scale = Math.max(0.5, this.scale * 0.8);
      this.frames = 0;
      this.avg = 1 / 60;
      this.resize(this.css);
    }
  }
}
