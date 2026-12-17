/**
 * Face geometry for Panda Cam: turns MediaPipe's 478 face landmarks (0..1,
 * relative to the camera frame) into the few measurements the filters need.
 * Plain TypeScript, no browser APIs, so it is unit tested.
 */

export type Point = { x: number; y: number };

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
};

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Landmarks (0..1) to canvas pixels, flipping x when the picture is mirrored. */
export function toPixels(landmarks: readonly Point[], w: number, h: number, mirror: boolean): Point[] {
  return landmarks.map((p) => ({ x: (mirror ? 1 - p.x : p.x) * w, y: p.y * h }));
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
  };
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
    return face.map((p, i) => ({ x: old[i].x * k + p.x * (1 - k), y: old[i].y * k + p.y * (1 - k) }));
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
