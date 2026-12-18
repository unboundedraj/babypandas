/**
 * Face geometry for Panda Cam: turns MediaPipe's 478 face landmarks (0..1,
 * relative to the camera frame) into the few measurements the filters need.
 * Plain TypeScript, no browser APIs, so it is unit tested.
 */

/** A point in canvas pixels; `z` is depth on the same scale as x (smaller = nearer the camera). */
export type Point = { x: number; y: number; z?: number };
export type Vec3 = { x: number; y: number; z: number };

/**
 * How the head is turned, from the landmarks' depth. Axes are unit vectors in
 * canvas space (x right, y down, z into the screen): `right` across the face
 * to the right of the picture, `up` to the top of the head, `forward` out of
 * the face towards the camera. `unit` is the face width in pixels whatever
 * way it turns, and `origin` the point between the eyes.
 */
export type Pose = { origin: Vec3; right: Vec3; up: Vec3; forward: Vec3; unit: number; yaw: number; pitch: number };

/** Landmark indices (MediaPipe face mesh). "Right"/"left" are the person's own. */
export const LM = {
  top: 10,
  chin: 152,
  edgeRight: 234,
  edgeLeft: 454,
  noseTip: 4,
  lipTop: 13,
  lipBottom: 14,
  cheekRight: 50,
  cheekLeft: 280,
  eyeRightOuter: 33,
  eyeRightInner: 133,
  eyeLeftOuter: 263,
  eyeLeftInner: 362,
} as const;

export const EYE_RIGHT = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
export const EYE_LEFT = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];

export type Eye = { center: Point; outline: Point[]; width: number };

export type FaceFrame = {
  /** Midpoint between the eyes, in canvas pixels. */
  center: Point;
  /** Unit vector along the eye line, pointing to the right of the picture. */
  right: Point;
  /** Unit vector pointing up the face (top of the head). */
  up: Point;
  /** Head tilt in radians (0 = level). */
  angle: number;
  /** Cheek-to-cheek width and forehead-to-chin height, in pixels. */
  width: number;
  height: number;
  /** Top of the forehead. */
  top: Point;
  nose: Point;
  /** Between the lips. */
  mouth: Point;
  /** Cheeks as they appear on screen (left of the picture, right of the picture). */
  cheeks: [Point, Point];
  /** Eyes as they appear on screen (left of the picture first). */
  eyes: [Eye, Eye];
  /** How open the mouth is, 0 (closed) to 1 (wide open). */
  mouthOpen: number;
  pose: Pose;
};

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Landmarks (0..1) to canvas pixels, flipping x when the picture is mirrored. */
export function toPixels(landmarks: readonly Point[], w: number, h: number, mirror: boolean): Point[] {
  return landmarks.map((p) => ({ x: (mirror ? 1 - p.x : p.x) * w, y: p.y * h, z: (p.z ?? 0) * w }));
}

function eye(points: Point[], outline: number[], outer: number, inner: number): Eye {
  return {
    center: mid(points[outer], points[inner]),
    outline: outline.map((i) => points[i]),
    width: dist(points[outer], points[inner]),
  };
}

/** Builds the frame for one face from its landmarks in canvas pixels. Null if too few points. */
export function faceFrame(points: readonly Point[]): FaceFrame | null {
  if (points.length < 468) return null;
  const pts = points as Point[];
  const eyeR = eye(pts, EYE_RIGHT, LM.eyeRightOuter, LM.eyeRightInner);
  const eyeL = eye(pts, EYE_LEFT, LM.eyeLeftOuter, LM.eyeLeftInner);
  // On screen, whichever eye is further left comes first; the "right" vector
  // runs from it to the other, so mirroring needs no special case.
  const [a, b] = eyeR.center.x <= eyeL.center.x ? [eyeR, eyeL] : [eyeL, eyeR];
  const d = sub(b.center, a.center);
  const len = Math.hypot(d.x, d.y) || 1;
  const right = { x: d.x / len, y: d.y / len };
  const up = { x: right.y, y: -right.x };
  const height = dist(pts[LM.top], pts[LM.chin]);
  const width = dist(pts[LM.edgeRight], pts[LM.edgeLeft]);
  const cheekR = pts[LM.cheekRight];
  const cheekL = pts[LM.cheekLeft];
  const cheeks: [Point, Point] = cheekR.x <= cheekL.x ? [cheekR, cheekL] : [cheekL, cheekR];
  const gap = dist(pts[LM.lipTop], pts[LM.lipBottom]);
  return {
    center: mid(a.center, b.center),
    right,
    up,
    angle: Math.atan2(right.y, right.x),
    width,
    height,
    top: pts[LM.top],
    nose: pts[LM.noseTip],
    mouth: mid(pts[LM.lipTop], pts[LM.lipBottom]),
    cheeks,
    eyes: [a, b],
    mouthOpen: clamp01((gap / (height || 1) - 0.02) / 0.12),
    pose: headPose(pts, a === eyeR),
  };
}

const v3 = (p: Point): Vec3 => ({ x: p.x, y: p.y, z: p.z ?? 0 });
const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot3 = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const scale3 = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const len3 = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const norm3 = (a: Vec3): Vec3 => scale3(a, 1 / (len3(a) || 1));
const cross3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** Head orientation from the face's edges, forehead and chin. */
export function headPose(pts: readonly Point[], personRightOnLeft: boolean): Pose {
  // The face edge on the left of the picture is the person's right edge when
  // their right eye is on the left (not mirrored), and the other way round.
  const leftEdge = v3(pts[personRightOnLeft ? LM.edgeRight : LM.edgeLeft]);
  const rightEdge = v3(pts[personRightOnLeft ? LM.edgeLeft : LM.edgeRight]);
  const across = sub3(rightEdge, leftEdge);
  const right = norm3(across);
  const rawUp = sub3(v3(pts[LM.top]), v3(pts[LM.chin]));
  const up = norm3(sub3(rawUp, scale3(right, dot3(rawUp, right))));
  let forward = cross3(right, up);
  if (forward.z > 0) forward = scale3(forward, -1);
  const eyeA = v3(mid(pts[LM.eyeRightOuter], pts[LM.eyeRightInner]));
  const eyeB = v3(mid(pts[LM.eyeLeftOuter], pts[LM.eyeLeftInner]));
  const zA = (pts[LM.eyeRightOuter].z ?? 0) / 2 + (pts[LM.eyeRightInner].z ?? 0) / 2;
  const zB = (pts[LM.eyeLeftOuter].z ?? 0) / 2 + (pts[LM.eyeLeftInner].z ?? 0) / 2;
  const origin = { x: (eyeA.x + eyeB.x) / 2, y: (eyeA.y + eyeB.y) / 2, z: (zA + zB) / 2 };
  return {
    origin,
    right,
    up,
    forward,
    unit: len3(across) || 1,
    // Turning towards the right of the picture is a positive yaw; looking up a positive pitch.
    yaw: Math.atan2(forward.x, -forward.z),
    pitch: Math.atan2(-forward.y, -forward.z),
  };
}

/**
 * A point on the head, in face widths from the point between the eyes:
 * `r` to the right of the picture, `u` up the head, `d` out towards the camera.
 * Returned in canvas pixels (orthographic, which is close enough at selfie range).
 */
export function project(p: Pose, r: number, u: number, d = 0): Vec3 {
  const k = p.unit;
  return {
    x: p.origin.x + k * (p.right.x * r + p.up.x * u + p.forward.x * d),
    y: p.origin.y + k * (p.right.y * r + p.up.y * u + p.forward.y * d),
    z: p.origin.z + k * (p.right.z * r + p.up.z * u + p.forward.z * d),
  };
}

/**
 * The 2D transform that draws a flat prop lying on the head: local x runs to
 * the right of the picture, local y runs down the head, both in face widths,
 * from the head point (r, u, d). `tilt` leans the prop's top away from the
 * camera (radians). Use as ctx.setTransform(a, b, c, d, e, f).
 */
export function planeTransform(p: Pose, r: number, u: number, d = 0, tilt = 0): [number, number, number, number, number, number] {
  const o = project(p, r, u, d);
  const k = p.unit;
  // "Down" in the prop's plane: minus up, leaned back by `tilt`.
  const down = {
    x: -(p.up.x * Math.cos(tilt) - p.forward.x * Math.sin(tilt)),
    y: -(p.up.y * Math.cos(tilt) - p.forward.y * Math.sin(tilt)),
  };
  return [p.right.x * k, p.right.y * k, down.x * k, down.y * k, o.x, o.y];
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** A point measured from the face's centre: `r` along the eye line, `u` up the face. */
export function along(f: FaceFrame, r: number, u: number): Point {
  return { x: f.center.x + f.right.x * r + f.up.x * u, y: f.center.y + f.right.y * r + f.up.y * u };
}

function centroid(points: readonly Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / (points.length || 1), y: y / (points.length || 1) };
}

/**
 * Smooths landmarks between frames to stop the filters shaking. Each new face
 * is matched to the nearest face from the last frame; a face that moved a long
 * way (or is new) is taken as it is. `keep` is how much of the old position
 * stays (0 = no smoothing).
 */
export function smoothFaces(prev: readonly Point[][], next: readonly Point[][], keep: number): Point[][] {
  if (keep <= 0 || prev.length === 0) return next.map((f) => f.slice());
  const prevCentres = prev.map(centroid);
  const used = new Set<number>();
  return next.map((face) => {
    const c = centroid(face);
    let best = -1;
    let bestD = Infinity;
    prevCentres.forEach((pc, i) => {
      if (used.has(i) || prev[i].length !== face.length) return;
      const d = dist(pc, c);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const span = spread(face);
    if (best < 0 || bestD > span * 0.35) return face.slice();
    used.add(best);
    // Move faster when the face moves faster, so quick turns don't lag.
    const k = keep * Math.max(0, 1 - bestD / (span * 0.35));
    const old = prev[best];
    return face.map((p, i) => ({
      x: old[i].x * k + p.x * (1 - k),
      y: old[i].y * k + p.y * (1 - k),
      z: (old[i].z ?? 0) * k + (p.z ?? 0) * (1 - k),
    }));
  });
}

function spread(points: readonly Point[]): number {
  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  return Math.max(1, maxX - minX);
}
