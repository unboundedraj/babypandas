/**
 * 3D geometry for Panda Cam's filters, plain TypeScript (no WebGL here, so it
 * is unit tested):
 * - texture coordinates for the face mesh, from the face turned to the front,
 *   so face paint stays on the skin as the head turns and the face moves;
 * - lighting normals for the mesh;
 * - props (ears, glasses, bamboo, nightcap) built in head space and placed on
 *   the head with its pose, as triangles with a colour each.
 * Positions are canvas pixels with depth (z grows away from the camera).
 */
import type { Point, Pose, Vec3 } from "./face";

/** A texture coordinate for every landmark, 0–1, the face seen square on. */
export function faceUV(points: readonly Point[], pose: Pose): Float32Array {
  const uv = new Float32Array(points.length * 2);
  points.forEach((p, i) => {
    const dx = p.x - pose.origin.x;
    const dy = p.y - pose.origin.y;
    const dz = (p.z ?? 0) - pose.origin.z;
    const r = (dx * pose.right.x + dy * pose.right.y + dz * pose.right.z) / pose.unit;
    const u = (dx * pose.up.x + dy * pose.up.y + dz * pose.up.z) / pose.unit;
    uv[i * 2] = 0.5 + r / 1.3;
    uv[i * 2 + 1] = (0.62 - u) / 1.62;
  });
  return uv;
}

/** Vertex normals for a triangle mesh, pointing towards the camera. */
export function meshNormals(points: readonly Point[], tris: readonly number[]): Float32Array {
  const n = new Float32Array(points.length * 3);
  for (let k = 0; k < tris.length; k += 3) {
    const a = points[tris[k]];
    const b = points[tris[k + 1]];
    const c = points[tris[k + 2]];
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = (b.z ?? 0) - (a.z ?? 0);
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = (c.z ?? 0) - (a.z ?? 0);
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    // Face the camera (towards smaller z).
    if (nz > 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    for (const i of [tris[k], tris[k + 1], tris[k + 2]]) {
      n[i * 3] += nx;
      n[i * 3 + 1] += ny;
      n[i * 3 + 2] += nz;
    }
  }
  for (let i = 0; i < points.length; i++) {
    const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
    n[i * 3] /= l;
    n[i * 3 + 1] /= l;
    n[i * 3 + 2] /= l;
  }
  return n;
}

export type RGBA = [number, number, number, number];
type V3 = [number, number, number];

/** Triangles for props: position (pixels + depth), normal and colour per vertex. */
export class Props {
  pos: number[] = [];
  norm: number[] = [];
  col: number[] = [];
  constructor(private pose: Pose) {}

  /** Head space (face widths: r right, u up, d towards the camera) to canvas space. */
  private toWorld([r, u, d]: V3): V3 {
    const p = this.pose;
    const k = p.unit;
    return [
      p.origin.x + k * (p.right.x * r + p.up.x * u + p.forward.x * d),
      p.origin.y + k * (p.right.y * r + p.up.y * u + p.forward.y * d),
      p.origin.z + k * (p.right.z * r + p.up.z * u + p.forward.z * d),
    ];
  }
  private toWorldDir([r, u, d]: V3): V3 {
    const p = this.pose;
    return [p.right.x * r + p.up.x * u + p.forward.x * d, p.right.y * r + p.up.y * u + p.forward.y * d, p.right.z * r + p.up.z * u + p.forward.z * d];
  }

  /** A surface given by f(s, t) → [position, normal] in head space, s and t in 0–1. */
  surface(f: (s: number, t: number) => [V3, V3], segS: number, segT: number, color: RGBA) {
    const at = (i: number, j: number) => f(i / segS, j / segT);
    for (let i = 0; i < segS; i++) {
      for (let j = 0; j < segT; j++) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          this.pos.push(...this.toWorld(q[k][0]));
          this.norm.push(...this.toWorldDir(q[k][1]));
          this.col.push(...color);
        }
      }
    }
  }

  /** An ellipsoid at `c` with radii `rad`, turned by `m` (a 3×3 rotation in head space). */
  ellipsoid(c: V3, rad: V3, color: RGBA, m: Mat = IDENTITY, seg = 14) {
    this.surface(
      (s, t) => {
        const th = s * Math.PI * 2;
        const ph = t * Math.PI;
        const n: V3 = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
        const p = mul(m, [n[0] * rad[0], n[1] * rad[1], n[2] * rad[2]]);
        const nn = mul(m, norm3([n[0] / rad[0], n[1] / rad[1], n[2] / rad[2]]));
        return [add(c, p), nn];
      },
      seg,
      Math.ceil(seg / 2),
      color,
    );
  }

  /** A ring (torus) facing along `m`'s third axis. */
  torus(c: V3, ring: number, tube: number, color: RGBA, m: Mat = IDENTITY, seg = 20) {
    this.surface(
      (s, t) => {
        const a = s * Math.PI * 2;
        const b = t * Math.PI * 2;
        const centre: V3 = [Math.cos(a) * ring, Math.sin(a) * ring, 0];
        const n: V3 = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
        return [add(c, mul(m, add(centre, scale(n, tube)))), mul(m, n)];
      },
      seg,
      8,
      color,
    );
  }

  /** A tube from `a` to `b` with radius `ra` at a and `rb` at b (a cone when rb is 0). */
  tube(a: V3, b: V3, ra: number, rb: number, color: RGBA, seg = 10) {
    const axis = sub(b, a);
    const len = Math.hypot(...axis) || 1;
    const w = scale(axis, 1 / len);
    const helper: V3 = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = norm3(cross(w, helper));
    const v = cross(w, u);
    const slope = (ra - rb) / len;
    this.surface(
      (s, t) => {
        const ang = s * Math.PI * 2;
        const dir = add(scale(u, Math.cos(ang)), scale(v, Math.sin(ang)));
        const r = ra + (rb - ra) * t;
        return [add(add(a, scale(axis, t)), scale(dir, r)), norm3(add(dir, scale(w, slope)))];
      },
      seg,
      1,
      color,
    );
  }

  /** A flat disc facing along `m`'s third axis (lenses). */
  disc(c: V3, r: number, color: RGBA, m: Mat = IDENTITY, seg = 20) {
    this.surface((s, t) => [add(c, mul(m, [Math.cos(s * Math.PI * 2) * r * t, Math.sin(s * Math.PI * 2) * r * t, 0])), mul(m, [0, 0, 1])], seg, 1, color);
  }

  get count() {
    return this.pos.length / 3;
  }
}

export type Mat = [V3, V3, V3];
export const IDENTITY: Mat = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
/** Turn about the head's forward axis (a tilt seen from the front). */
export const rollM = (a: number): Mat => [
  [Math.cos(a), -Math.sin(a), 0],
  [Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
];
/** Turn about the head's right axis (lean back). */
export const pitchM = (a: number): Mat => [
  [1, 0, 0],
  [0, Math.cos(a), -Math.sin(a)],
  [0, Math.sin(a), Math.cos(a)],
];
export const mulM = (a: Mat, b: Mat): Mat => [0, 1, 2].map((i) => [0, 1, 2].map((j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j])) as Mat;
const mul = (m: Mat, v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: V3): V3 => scale(a, 1 / (Math.hypot(...a) || 1));

export type { Vec3 };
