/**
 * Panda Cam's WebGL renderer for the 3D filters: the face mesh with painted,
 * lit face paint, and lit 3D props that the head hides where they go behind
 * it. Draws into its own canvas, which the camera canvas then draws on top
 * of the picture (so photos and clips include it). Plain WebGL 1, no library.
 */
import type { FaceFrame, Point } from "./face";
import { faceUV, meshNormals } from "./mesh3d";
import { FACE_TRIANGLES } from "./mesh-triangles";
import { TEX, paintFace } from "./paint";
import { buildProps, rgba, type PropColors } from "./props3d";
import type { CamColors, FaceFx, FilterId } from "./render";

const VERT = `
attribute vec3 a_pos;
attribute vec3 a_norm;
attribute vec2 a_uv;
attribute vec4 a_col;
uniform vec2 u_size;
uniform float u_depth;
varying vec3 v_norm;
varying vec2 v_uv;
varying vec4 v_col;
void main() {
  gl_Position = vec4(a_pos.x / u_size.x * 2.0 - 1.0, 1.0 - a_pos.y / u_size.y * 2.0, clamp(a_pos.z / u_depth, -0.99, 0.99), 1.0);
  v_norm = a_norm;
  v_uv = a_uv;
  v_col = a_col;
}`;

const FRAG = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_useTex;
varying vec3 v_norm;
varying vec2 v_uv;
varying vec4 v_col;
void main() {
  // The texture is uploaded premultiplied; prop colours are premultiplied here.
  vec4 base = u_useTex > 0.5 ? texture2D(u_tex, v_uv) : vec4(v_col.rgb * v_col.a, v_col.a);
  vec3 n = normalize(v_norm);
  // Light from the top left, in front; z grows away from the camera.
  vec3 l = normalize(vec3(-0.45, -0.6, -0.65));
  float diff = max(dot(n, l), 0.0);
  float spec = pow(max(dot(reflect(-l, n), vec3(0.0, 0.0, -1.0)), 0.0), 24.0);
  vec3 lit = base.rgb * (0.5 + 0.62 * diff) + vec3(spec * (u_useTex > 0.5 ? 0.12 : 0.35) * base.a);
  gl_FragColor = vec4(min(lit, vec3(base.a)), base.a);
}`;

export interface Face3D {
  points: Point[];
  frame: FaceFrame;
  fx: FaceFx;
}

export class FaceRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private buf: Record<"pos" | "norm" | "uv" | "col" | "index", WebGLBuffer>;
  private loc: Record<"pos" | "norm" | "uv" | "col", number>;
  private uni: Record<"size" | "depth" | "tex" | "useTex", WebGLUniformLocation | null>;
  private textures: WebGLTexture[] = [];
  private paintCanvas: HTMLCanvasElement;
  /** Per face slot: texture coordinates, whether they came from a front-on view, and what was painted. */
  private uvs: (Float32Array | null)[] = [];
  private fromFront: boolean[] = [];
  private painted: string[] = [];
  private lastCount = 0;

  /** Throws when WebGL isn't available; the caller falls back to the 2D filters. */
  constructor() {
    this.canvas = document.createElement("canvas");
    const gl = this.canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true, preserveDrawingBuffer: false });
    if (!gl) throw new Error("WebGL is not available");
    this.gl = gl;
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "program");
    this.prog = prog;
    this.buf = { pos: gl.createBuffer()!, norm: gl.createBuffer()!, uv: gl.createBuffer()!, col: gl.createBuffer()!, index: gl.createBuffer()! };
    this.loc = { pos: gl.getAttribLocation(prog, "a_pos"), norm: gl.getAttribLocation(prog, "a_norm"), uv: gl.getAttribLocation(prog, "a_uv"), col: gl.getAttribLocation(prog, "a_col") };
    this.uni = { size: gl.getUniformLocation(prog, "u_size"), depth: gl.getUniformLocation(prog, "u_depth"), tex: gl.getUniformLocation(prog, "u_tex"), useTex: gl.getUniformLocation(prog, "u_useTex") };
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buf.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(FACE_TRIANGLES), gl.STATIC_DRAW);
    this.paintCanvas = document.createElement("canvas");
    this.paintCanvas.width = TEX;
    this.paintCanvas.height = TEX;
  }

  /** Forget the faces' texture coordinates (a new camera, or the faces changed). */
  reset() {
    this.uvs = [];
    this.fromFront = [];
    this.painted = [];
  }

  /** Draw the filter for these faces at this canvas size; returns the canvas to draw on top. */
  render(faces: Face3D[], filter: FilterId, w: number, h: number, colors: CamColors): HTMLCanvasElement {
    const gl = this.gl;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (faces.length !== this.lastCount) {
      this.reset();
      this.lastCount = faces.length;
    }
    if (filter === "none" || !faces.length) return this.canvas;
    gl.useProgram(this.prog);
    gl.uniform2f(this.uni.size, w, h);
    gl.uniform1f(this.uni.depth, w * 1.2);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const pc = propColors(colors);

    faces.forEach((face, slot) => {
      const { points, frame } = face;
      // Texture coordinates from the face seen square on: taken once, when it faces the camera.
      const front = Math.abs(frame.pose.yaw) < 0.3 && Math.abs(frame.pose.pitch) < 0.3;
      let uv = this.uvs[slot];
      if (!uv || (front && !this.fromFront[slot])) {
        uv = faceUV(points, frame.pose);
        this.uvs[slot] = uv;
        this.fromFront[slot] = front;
        this.painted[slot] = "";
      }
      const key = `${filter}:${Math.round(face.fx.smile * 4)}`;
      if (this.painted[slot] !== key) {
        this.paintTexture(slot, filter, uv, colors, face.fx.smile);
        this.painted[slot] = key;
      }
      const pos = new Float32Array(points.length * 3);
      points.forEach((p, i) => {
        pos[i * 3] = p.x;
        pos[i * 3 + 1] = p.y;
        pos[i * 3 + 2] = p.z ?? 0;
      });
      const norm = meshNormals(points, FACE_TRIANGLES);

      // 1. The head's depth only, so props behind it are hidden.
      gl.colorMask(false, false, false, false);
      this.drawMesh(pos, norm, uv, slot);
      gl.colorMask(true, true, true, true);
      // 2. The props.
      const props = buildProps(filter, frame, face.fx, pc);
      if (props.count) this.drawProps(new Float32Array(props.pos), new Float32Array(props.norm), new Float32Array(props.col), props.count);
      // 3. The face paint on the skin.
      gl.depthFunc(gl.LEQUAL);
      this.drawMesh(pos, norm, uv, slot);
      gl.depthFunc(gl.LESS);
    });
    return this.canvas;
  }

  private attrib(name: "pos" | "norm" | "uv" | "col", data: Float32Array, size: number) {
    const gl = this.gl;
    const loc = this.loc[name];
    if (loc < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[name]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  private drawMesh(pos: Float32Array, norm: Float32Array, uv: Float32Array, slot: number) {
    const gl = this.gl;
    this.attrib("pos", pos, 3);
    this.attrib("norm", norm, 3);
    this.attrib("uv", uv, 2);
    if (this.loc.col >= 0) {
      gl.disableVertexAttribArray(this.loc.col);
      gl.vertexAttrib4f(this.loc.col, 1, 1, 1, 1);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[slot]);
    gl.uniform1i(this.uni.tex, 0);
    gl.uniform1f(this.uni.useTex, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buf.index);
    gl.drawElements(gl.TRIANGLES, FACE_TRIANGLES.length, gl.UNSIGNED_SHORT, 0);
  }

  private drawProps(pos: Float32Array, norm: Float32Array, col: Float32Array, count: number) {
    const gl = this.gl;
    this.attrib("pos", pos, 3);
    this.attrib("norm", norm, 3);
    this.attrib("col", col, 4);
    if (this.loc.uv >= 0) {
      gl.disableVertexAttribArray(this.loc.uv);
      gl.vertexAttrib2f(this.loc.uv, 0, 0);
    }
    gl.uniform1f(this.uni.useTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  private paintTexture(slot: number, filter: FilterId, uv: Float32Array, colors: CamColors, smile: number) {
    const gl = this.gl;
    const ctx = this.paintCanvas.getContext("2d")!;
    paintFace(ctx, filter, uv, colors, smile);
    if (!this.textures[slot]) this.textures[slot] = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.textures[slot]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.paintCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}

function propColors(c: CamColors): PropColors {
  return {
    black: rgba(c.black),
    fur: rgba(c.fur),
    inner: rgba(c.inner),
    innerLight: rgba(c.innerLight),
    white: rgba(c.white),
    lens: rgba(c.black, 0.62),
    bamboo: rgba(c.bamboo),
    bambooDark: rgba(c.bambooDark),
    leaf: rgba(c.leaf),
    cap: rgba(c.cap),
    capDark: rgba(c.capDark),
    glint: rgba(c.glint, 0.7),
  };
}
