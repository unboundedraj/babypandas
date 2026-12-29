/**
 * Panda Dash's lighting pass, in plain WebGL 2 (no library). The 2D renderer
 * draws the scene into layers (sky, scenery, the path and its things, a
 * material layer, pop-ups); one fragment shader then lights the path and its
 * things per pixel and finishes the frame:
 *
 * - normals from the things' silhouettes, from the painted detail and from a
 *   procedural noise normal map (fur strands on the panda, grit on the path),
 *   with a roughness map from the same noise;
 * - GGX specular, Fresnel rim light, subsurface scattering in thin, back-lit
 *   parts (ears, leaves, buns), screen-space ambient occlusion;
 * - soft directional shadows cast along the path towards the sun or moon;
 * - puddles with a planar reflection, ripples and moving caustics;
 * - layered volumetric mist and light shafts through the bamboo;
 * - ACES filmic tone mapping, vignette and grain.
 *
 * Browser only.
 */
import { GROUND, H, W } from "./engine";
import type { Puddle, Vec3 } from "./lighting";

const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSky, uScene, uFg, uMat, uUi, uNoise;
uniform vec2 uWorld, uTexel, uSun;
uniform float uDist, uTime, uGround, uQuality, uUiOn, uFog, uShafts, uShadow, uExposure;
uniform vec3 uLightDir, uLightCol, uAmb, uMist;
uniform vec4 uPud[4];
uniform int uPudN;

const float PI = 3.14159265;
vec3 toLin(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec4 unpre(vec4 c) { return c.a > 0.0001 ? vec4(c.rgb / c.a, c.a) : vec4(0.0); }
vec2 uvOf(vec2 p) { return p / uWorld; }
float objA(vec2 p, float lod) { return textureLod(uMat, uvOf(p), lod).a; }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 background(vec2 p) {
  vec3 sky = toLin(texture(uSky, uvOf(p)).rgb);
  vec4 sc = unpre(texture(uScene, uvOf(p)));
  return mix(sky, toLin(sc.rgb), sc.a);
}
// The scene as a mirror sees it (things lit only roughly).
vec3 reflected(vec2 p) {
  vec4 f = unpre(texture(uFg, uvOf(p)));
  return mix(background(p), toLin(f.rgb) * (uAmb + uLightCol * 0.55) * 0.9, f.a);
}
// Bright filaments of light under moving water.
float caustic(vec2 q, float t) {
  float a = sin(q.x * 1.9 + sin(q.y * 1.3 + t) * 1.6 + t * 0.6);
  float b = sin(q.y * 2.3 + sin(q.x * 1.7 - t * 0.9) * 1.4 - t * 0.4);
  float c = sin((q.x + q.y) * 1.3 + sin(q.x * 0.7 + t * 0.5) * 2.0 + t * 0.3);
  return pow(clamp(1.0 - abs(a + b + c) * 0.75, 0.0, 1.0), 5.0);
}

void main() {
  vec2 p = vUv * uWorld;
  vec4 fg = unpre(texture(uFg, vUv));
  vec4 m = textureLod(uMat, vUv, 0.0);
  float oa = m.a;
  vec3 mat = oa > 0.002 ? m.rgb / oa : vec3(0.95, 0.0, 0.0);
  float cls = mat.b;
  bool fur = oa > 0.3 && cls > 0.12 && cls < 0.4;
  bool glossy = oa > 0.3 && cls >= 0.4;
  vec3 L = normalize(uLightDir);
  vec3 bg = background(p);
  vec3 col = bg;

  if (fg.a > 0.002) {
    bool ground = oa < 0.5;
    vec2 wp = p + vec2(uDist, 0.0);
    vec2 nuv = fur ? vec2(p.x / 20.0, p.y / 64.0) : ground ? vec2(wp.x / 96.0, p.y / 24.0) : wp / 56.0;
    vec4 nz = texture(uNoise, nuv);
    vec4 nz2 = texture(uNoise, nuv * 3.1 + 0.37);
    float rough = clamp(mix(0.95, mat.r, clamp(oa, 0.0, 1.0)) * mix(0.8, 1.2, nz.a), 0.08, 1.0);
    float sss = mat.g * oa;

    // Normal: rounded silhouettes, painted relief, procedural detail.
    float e = 2.5;
    float hx = objA(p + vec2(e, 0.0), 2.0) - objA(p - vec2(e, 0.0), 2.0);
    float hy = objA(p + vec2(0.0, e), 2.0) - objA(p - vec2(0.0, e), 2.0);
    float lx = lum(texture(uFg, vUv + vec2(uTexel.x, 0.0)).rgb) - lum(texture(uFg, vUv - vec2(uTexel.x, 0.0)).rgb);
    float ly = lum(texture(uFg, vUv + vec2(0.0, uTexel.y)).rgb) - lum(texture(uFg, vUv - vec2(0.0, uTexel.y)).rgb);
    vec2 nn = (nz.rg * 2.0 - 1.0) * 0.7 + (nz2.rg * 2.0 - 1.0) * 0.3;
    float bump = fur ? 0.75 : ground ? 0.6 : 0.45 * rough;
    vec3 base = ground ? vec3(0.0, 0.55, 0.84) : vec3(0.0, 0.0, 1.0);
    vec3 N = normalize(base + vec3(-hx * 2.4 - lx * 1.6 + nn.x * bump, hy * 2.4 + ly * 1.6 + nn.y * bump, 0.0));

    // Ambient occlusion from the things' coverage around this pixel.
    float h0 = objA(p, 1.5);
    float occ = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398 + 0.4;
      vec2 o = vec2(cos(a), sin(a)) * (5.0 + float(i % 2) * 6.0);
      occ += max(0.0, objA(p + o, 2.0) - h0);
    }
    float ao = 1.0 - clamp(occ * 0.28, 0.0, 0.6);
    if (!ground) ao *= mix(0.6, 1.0, smoothstep(0.0, 14.0, uGround - p.y + 2.0));
    else ao *= mix(0.55, 1.0, smoothstep(0.0, 0.5, 1.0 - objA(p + vec2(0.0, -3.0), 1.0)));

    // Soft shadow along the path, marching towards the light.
    float sh = 1.0;
    if (ground && p.y > uGround - 14.0) {
      // Along the path away from the light, a little towards the viewer; longer when the light is low.
      vec2 dir = normalize(vec2(L.x, -max(0.32, L.y * 0.5)) + vec2(0.0001));
      float stepLen = clamp(3.2 / max(L.y, 0.12), 4.0, 10.0);
      float steps = uQuality > 0.5 ? 14.0 : 7.0;
      float s = 0.0;
      for (int i = 1; i <= 14; i++) {
        if (float(i) > steps) break;
        float t = float(i) * stepLen * (14.0 / steps);
        vec2 q = p + dir * t;
        float o = textureLod(uMat, uvOf(q), 0.6 + t / 16.0).a;
        s = max(s, o * (1.0 - t / (stepLen * 15.0)));
      }
      sh = 1.0 - clamp(s * 1.7, 0.0, 1.0) * uShadow;
    }

    vec3 alb = toLin(fg.rgb);

    // Puddles: wet ground around them, water inside.
    float water = 0.0;
    float wet = 0.0;
    vec3 waterCol = vec3(0.0);
    if (ground) {
      for (int i = 0; i < 4; i++) {
        if (i >= uPudN) break;
        vec4 pd = uPud[i];
        vec2 q = (p - pd.xy) / pd.zw;
        float r = length(q) + (nz.b - 0.5) * 0.4;
        if (r < 1.42) wet = max(wet, smoothstep(1.42, 1.0, r));
        if (r < 1.0 && water == 0.0) {
          water = smoothstep(1.0, 0.84, r);
          vec2 wq = vec2((p.x + uDist) / 30.0, p.y / 9.0);
          vec2 rip = (texture(uNoise, wq * 0.7 + vec2(uTime * 0.05, 0.0)).rg - 0.5) + (texture(uNoise, wq * 1.3 - vec2(0.0, uTime * 0.07)).rg - 0.5);
          float top = pd.y - pd.w;
          vec2 rp = vec2(p.x + rip.x * 6.0, uGround - 1.0 - (p.y - top) * 3.4 + rip.y * 4.0);
          vec3 refl = reflected(rp);
          float near = clamp((p.y - top) / (2.0 * pd.w), 0.0, 1.0);
          float F = mix(0.82, 0.42, near);
          float cst = caustic(vec2((p.x + uDist) / 8.0, p.y / 2.6), uTime * 1.7);
          vec3 bed = alb * 0.42 * (uAmb * 0.9 + uLightCol * (0.45 + cst * 1.8));
          vec3 nw = normalize(vec3(rip * 0.9, 1.0));
          vec3 R = reflect(-L, nw);
          vec3 glint = uLightCol * pow(max(R.z, 0.0), 90.0) * 3.5;
          waterCol = mix(bed, refl, F) + glint;
        }
      }
    }
    if (wet > 0.0) {
      alb *= mix(1.0, 0.62, wet);
      rough = mix(rough, 0.22, wet);
    }

    // GGX specular with Schlick Fresnel.
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 Hh = normalize(L + V);
    float NdotL = max(dot(N, L), 0.0);
    float NdotV = max(N.z, 0.001);
    float NdotH = max(dot(N, Hh), 0.0);
    float VdotH = max(dot(V, Hh), 0.0);
    float a = rough * rough;
    float a2 = a * a;
    float dd = NdotH * NdotH * (a2 - 1.0) + 1.0;
    float D = a2 / (PI * dd * dd);
    float kk = (rough + 1.0) * (rough + 1.0) / 8.0;
    float G = (NdotL / (NdotL * (1.0 - kk) + kk)) * (NdotV / (NdotV * (1.0 - kk) + kk));
    vec3 F0 = vec3(glossy ? 0.07 : 0.04);
    vec3 Fs = F0 + (1.0 - F0) * pow(1.0 - VdotH, 5.0);
    vec3 spec = D * G * Fs / (4.0 * NdotL * NdotV + 0.001) * NdotL;

    vec3 lit = alb * (uAmb * ao + uLightCol * NdotL * sh) * 0.9 + spec * uLightCol * sh;

    // Fresnel rim light on the things' edges.
    vec2 nxy = N.xy + vec2(1e-5);
    vec2 lxy = normalize(L.xy + vec2(1e-5));
    float facing = max(dot(normalize(nxy), lxy), 0.0);
    float fr = pow(1.0 - NdotV, 3.0) * smoothstep(0.1, 0.6, oa);
    lit += fr * (uLightCol * facing * (fur ? 1.3 : 0.6) + uAmb * 0.45) * (0.55 + 0.45 * sh);

    // Subsurface scattering: thin parts glow when the light is behind them.
    float thick = textureLod(uMat, vUv, 3.2).a;
    float back = 0.3 + 0.7 * max(dot(normalize(nxy), -lxy), 0.0);
    float wrap = max((dot(N, L) + 0.5) / 1.5, 0.0);
    vec3 tint = fur ? vec3(1.0, 0.58, 0.5) : vec3(0.95, 1.1, 0.62);
    lit += alb * tint * uLightCol * sss * (pow(clamp(1.0 - thick, 0.0, 1.0), 1.4) * back * 1.1 + wrap * 0.2);

    if (water > 0.0) lit = mix(lit, waterCol, water);
    col = mix(bg, lit, fg.a);
  }

  // Layered volumetric mist: slices in front of what this pixel shows.
  float depth = fg.a > 0.5 ? 0.12 : (texture(uScene, vUv).a > 0.5 ? 0.55 : 1.0);
  float fog = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    if (0.06 + fi * 0.22 > depth) break;
    float par = 0.9 - fi * 0.2;
    vec2 q = vec2((p.x + uDist * par * 0.5 + uTime * (5.0 + fi * 4.0)) / (250.0 - fi * 30.0), (p.y + fi * 17.0) / (75.0 - fi * 8.0));
    float n = texture(uNoise, q).b;
    float line = uGround + 6.0 - fi * 42.0;
    float band = exp(-abs(p.y - line) / (34.0 + fi * 16.0));
    fog += smoothstep(0.35, 0.9, n) * band * (fi == 0.0 ? 0.14 : 0.22);
  }
  fog = clamp(fog * uFog, 0.0, 0.6);
  float phase = exp(-distance(p, uSun) / 240.0);
  vec3 fogLit = uMist * (uAmb * 0.9 + uLightCol * 0.3) + uLightCol * phase * 0.45;
  col = mix(col, fogLit, fog);

  // Light shafts: march towards the sun through the scenery and things.
  if (uShafts > 0.01) {
    float steps = uQuality > 0.5 ? 22.0 : 10.0;
    vec2 st = (uSun - p) * (0.7 / steps);
    // Start a random fraction of a step in, so the steps don't band.
    vec2 q = p + st * fract(sin(dot(gl_FragCoord.xy, vec2(41.3, 289.1))) * 7613.7);
    float acc = 0.0;
    float w = 1.0;
    float wsum = 0.0;
    for (int i = 0; i < 22; i++) {
      if (float(i) >= steps) break;
      q += st;
      vec2 uq = uvOf(q);
      float open = (1.0 - textureLod(uScene, uq, 3.0).a) * (1.0 - textureLod(uMat, uq, 2.0).a);
      acc += open * w;
      wsum += w;
      w *= 0.92;
    }
    acc /= wsum;
    float falloff = exp(-distance(p, uSun) / 360.0);
    col += uLightCol * acc * falloff * uShafts * (0.35 + fog);
  }

  col = toSrgb(aces(col * uExposure));
  vec2 c = vUv - 0.5;
  col *= mix(0.74, 1.0, smoothstep(0.82, 0.25, length(c * vec2(1.0, 0.8))));
  float gr = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 7.0) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
  col += (gr - 0.5) * 0.028;
  if (uUiOn > 0.5) {
    vec4 u = texture(uUi, vUv);
    col = u.rgb + col * (1.0 - u.a);
  }
  outColor = vec4(col, 1.0);
}`;

/** A tileable procedural noise map: rg = detail normal, b = height (fbm), a = roughness variation. */
function noiseMap(size = 256): Uint8Array {
  const lattice = (n: number, seed: number) => {
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) {
      const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      a[i] = x - Math.floor(x);
    }
    return a;
  };
  const fbm = (seed: number) => {
    const out = new Float32Array(size * size);
    let amp = 0.5;
    let total = 0;
    for (let o = 0, cells = 8; o < 5; o++, cells *= 2) {
      const lat = lattice(cells, seed + o * 7);
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * cells;
        const y0 = Math.floor(fy);
        const ty = fy - y0;
        const sy = ty * ty * (3 - 2 * ty);
        const r0 = (y0 % cells) * cells;
        const r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * cells;
          const x0 = Math.floor(fx);
          const tx = fx - x0;
          const sx = tx * tx * (3 - 2 * tx);
          const c0 = x0 % cells;
          const c1 = (x0 + 1) % cells;
          const top = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
          const bot = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
          out[y * size + x] += (top + (bot - top) * sy) * amp;
        }
      }
      total += amp;
      amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  };
  const h = fbm(1);
  const r = fbm(5);
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 9;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 9;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round(Math.max(0, Math.min(1, (h[y * size + x] - 0.5) * 1.8 + 0.5)) * 255);
      data[i + 3] = Math.round(Math.max(0, Math.min(1, (r[y * size + x] - 0.5) * 1.8 + 0.5)) * 255);
    }
  }
  return data;
}

export type LayerName = "sky" | "scene" | "fg" | "mat" | "ui";
const UNITS: Record<LayerName | "noise", number> = { sky: 0, scene: 1, fg: 2, mat: 3, ui: 4, noise: 5 };
const MIPPED: LayerName[] = ["scene", "mat"];

export interface FrameUniforms {
  dist: number;
  time: number;
  quality: number;
  ui: boolean;
  sun: [number, number];
  light: Vec3;
  lightColor: Vec3;
  ambient: Vec3;
  mist: Vec3;
  fog: number;
  shafts: number;
  shadow: number;
  exposure: number;
  puddles: Puddle[];
}

export class DashGL {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram | null = null;
  private tex = new Map<string, WebGLTexture>();
  private sizes = new Map<string, string>();
  private loc = new Map<string, WebGLUniformLocation | null>();
  private noise: Uint8Array | null = null;
  lost = false;

  private constructor(private canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.tex.clear();
      this.sizes.clear();
      this.loc.clear();
      this.lost = !this.init();
    });
  }

  /** WebGL 2 on this canvas, or null when the device can't (the 2D renderer is used then). */
  static create(canvas: HTMLCanvasElement): DashGL | null {
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
    } catch {
      gl = null;
    }
    if (!gl) return null;
    const d = new DashGL(canvas, gl);
    return d.init() ? d : null;
  }

  private init(): boolean {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        if (process.env.NODE_ENV === "development") console.warn("Panda Dash shader:", gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    this.prog = prog;
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    for (const name of ["sky", "scene", "fg", "mat", "ui", "noise"] as const) {
      const t = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + UNITS[name]);
      gl.bindTexture(gl.TEXTURE_2D, t);
      const wrap = name === "noise" ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      const mip = name === "noise" || (MIPPED as string[]).includes(name);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      this.tex.set(name, t);
      gl.uniform1i(gl.getUniformLocation(prog, `u${name[0].toUpperCase()}${name.slice(1)}`), UNITS[name]);
    }
    this.noise ??= noiseMap();
    gl.activeTexture(gl.TEXTURE0 + UNITS.noise);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.noise);
    gl.generateMipmap(gl.TEXTURE_2D);
    return true;
  }

  /** Uploads one layer (a 2D canvas with premultiplied alpha). */
  upload(name: LayerName, src: HTMLCanvasElement) {
    if (this.lost) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + UNITS[name]);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.get(name)!);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const size = `${src.width}x${src.height}`;
    if (this.sizes.get(name) === size) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      this.sizes.set(name, size);
    }
    if ((MIPPED as string[]).includes(name)) gl.generateMipmap(gl.TEXTURE_2D);
  }

  private u(name: string) {
    if (!this.loc.has(name)) this.loc.set(name, this.gl.getUniformLocation(this.prog!, name));
    return this.loc.get(name)!;
  }

  render(f: FrameUniforms, fgSize: [number, number]) {
    if (this.lost || !this.prog) return;
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.u("uWorld"), W, H);
    gl.uniform2f(this.u("uTexel"), 1 / fgSize[0], 1 / fgSize[1]);
    gl.uniform2f(this.u("uSun"), f.sun[0], f.sun[1]);
    gl.uniform1f(this.u("uDist"), f.dist);
    gl.uniform1f(this.u("uTime"), f.time);
    gl.uniform1f(this.u("uGround"), GROUND);
    gl.uniform1f(this.u("uQuality"), f.quality);
    gl.uniform1f(this.u("uUiOn"), f.ui ? 1 : 0);
    gl.uniform1f(this.u("uFog"), f.fog);
    gl.uniform1f(this.u("uShafts"), f.shafts);
    gl.uniform1f(this.u("uShadow"), f.shadow);
    gl.uniform1f(this.u("uExposure"), f.exposure);
    gl.uniform3fv(this.u("uLightDir"), f.light);
    gl.uniform3fv(this.u("uLightCol"), f.lightColor);
    gl.uniform3fv(this.u("uAmb"), f.ambient);
    gl.uniform3fv(this.u("uMist"), f.mist);
    const pud = new Float32Array(16);
    f.puddles.slice(0, 4).forEach((p, i) => pud.set([p.x, p.y, p.rx, p.ry], i * 4));
    gl.uniform4fv(this.u("uPud"), pud);
    gl.uniform1i(this.u("uPudN"), Math.min(4, f.puddles.length));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
