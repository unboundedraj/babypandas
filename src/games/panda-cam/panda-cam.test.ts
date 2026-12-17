import { describe, expect, it } from "vitest";
import {
  EYE_LEFT,
  EYE_RIGHT,
  LM,
  along,
  faceFrame,
  smoothFaces,
  toPixels,
  type Point,
} from "./face";
import {
  MAX_PARTICLES,
  clipClock,
  extensionFor,
  fileName,
  particleAlpha,
  pickClipType,
  rng,
  spawn,
  stepParticles,
  type Particle,
} from "./capture";

/**
 * A pretend face in landmark space (0..1), as the camera sees it (not
 * mirrored): the person's right eye appears on the left of the picture.
 */
function fakeLandmarks({ cx = 0.5, cy = 0.5, size = 0.2, tilt = 0, mouth = 0 } = {}): Point[] {
  const pts: Point[] = Array.from({ length: 478 }, () => ({ x: cx, y: cy }));
  const rot = (dx: number, dy: number): Point => ({
    x: cx + (dx * Math.cos(tilt) - dy * Math.sin(tilt)) * size,
    y: cy + (dx * Math.sin(tilt) + dy * Math.cos(tilt)) * size,
  });
  pts[LM.eyeRightOuter] = rot(-0.45, 0);
  pts[LM.eyeRightInner] = rot(-0.15, 0);
  pts[LM.eyeLeftInner] = rot(0.15, 0);
  pts[LM.eyeLeftOuter] = rot(0.45, 0);
  for (const i of EYE_RIGHT.slice(1, 8)) pts[i] = rot(-0.3, 0.05);
  for (const i of EYE_LEFT.slice(1, 8)) pts[i] = rot(0.3, 0.05);
  pts[LM.top] = rot(0, -0.6);
  pts[LM.chin] = rot(0, 0.9);
  pts[LM.edgeRight] = rot(-0.75, 0.1);
  pts[LM.edgeLeft] = rot(0.75, 0.1);
  pts[LM.noseTip] = rot(0, 0.3);
  pts[LM.cheekRight] = rot(-0.45, 0.35);
  pts[LM.cheekLeft] = rot(0.45, 0.35);
  pts[LM.lipTop] = rot(0, 0.55);
  pts[LM.lipBottom] = rot(0, 0.55 + mouth);
  return pts;
}

describe("face geometry", () => {
  it("measures a level face", () => {
    const f = faceFrame(toPixels(fakeLandmarks(), 1000, 1000, false))!;
    expect(f.center.x).toBeCloseTo(500);
    expect(f.center.y).toBeCloseTo(500);
    expect(f.angle).toBeCloseTo(0);
    expect(f.up.x).toBeCloseTo(0);
    expect(f.up.y).toBeCloseTo(-1);
    expect(f.width).toBeCloseTo(300);
    expect(f.height).toBeCloseTo(300);
    // On screen order: left of the picture first.
    expect(f.eyes[0].center.x).toBeLessThan(f.eyes[1].center.x);
    expect(f.cheeks[0].x).toBeLessThan(f.cheeks[1].x);
  });

  it("keeps the screen order when the picture is mirrored", () => {
    const f = faceFrame(toPixels(fakeLandmarks({ cx: 0.3 }), 1000, 1000, true))!;
    expect(f.center.x).toBeCloseTo(700);
    expect(f.angle).toBeCloseTo(0);
    expect(f.up.y).toBeCloseTo(-1);
    expect(f.eyes[0].center.x).toBeLessThan(f.eyes[1].center.x);
  });

  it("follows a tilted head", () => {
    const tilt = 0.4;
    const f = faceFrame(toPixels(fakeLandmarks({ tilt }), 1000, 1000, false))!;
    expect(f.angle).toBeCloseTo(tilt);
    // "Up" stays at right angles to the eye line.
    expect(f.up.x * f.right.x + f.up.y * f.right.y).toBeCloseTo(0);
    // A point straight up the face lands near the forehead.
    const p = along(f, 0, 120);
    expect(Math.hypot(p.x - f.top.x, p.y - f.top.y)).toBeLessThan(5);
  });

  it("reads an open mouth", () => {
    const closed = faceFrame(toPixels(fakeLandmarks(), 1000, 1000, false))!;
    const open = faceFrame(toPixels(fakeLandmarks({ mouth: 0.25 }), 1000, 1000, false))!;
    expect(closed.mouthOpen).toBe(0);
    expect(open.mouthOpen).toBeGreaterThan(0.8);
  });

  it("refuses too few landmarks", () => {
    expect(faceFrame([{ x: 0, y: 0 }])).toBeNull();
  });
});

describe("smoothing", () => {
  const face = (cx: number) => toPixels(fakeLandmarks({ cx }), 1000, 1000, false);

  it("eases a small move and leaves the input alone", () => {
    const a = face(0.5);
    const b = face(0.505);
    const before = JSON.stringify(b);
    const [s] = smoothFaces([a], [b], 0.6);
    expect(s[LM.top].x).toBeGreaterThan(500);
    expect(s[LM.top].x).toBeLessThan(505);
    expect(JSON.stringify(b)).toBe(before);
  });

  it("jumps straight to a face that moved far, and to new faces", () => {
    const [s] = smoothFaces([face(0.2)], [face(0.8)], 0.6);
    expect(s[LM.top].x).toBeCloseTo(800);
    const two = smoothFaces([face(0.5)], [face(0.5), face(0.1)], 0.6);
    expect(two).toHaveLength(2);
    expect(two[1][LM.top].x).toBeCloseTo(100);
  });

  it("matches faces to their own previous position", () => {
    const prev = [face(0.2), face(0.7)];
    const next = [face(0.702), face(0.198)];
    const [s0, s1] = smoothFaces(prev, next, 0.6);
    expect(s0[LM.top].x).toBeGreaterThan(690);
    expect(s1[LM.top].x).toBeLessThan(210);
  });
});

describe("capture", () => {
  it("prefers MP4, then WebM, and gives up when nothing records", () => {
    expect(pickClipType((t) => t.startsWith("video/webm"))).toBe("video/webm;codecs=vp9");
    expect(pickClipType(() => true)).toBe("video/mp4;codecs=avc1");
    expect(pickClipType(() => false)).toBeNull();
    expect(
      pickClipType((t) => {
        if (t.includes("mp4")) throw new Error("unknown");
        return t === "video/webm";
      }),
    ).toBe("video/webm");
  });

  it("names files by type and time", () => {
    const when = new Date(2026, 11, 18, 9, 5, 7);
    expect(fileName("image/jpeg", when)).toBe("panda-cam-20261218-090507.jpg");
    expect(fileName("video/mp4;codecs=avc1", when)).toBe("panda-cam-20261218-090507.mp4");
    expect(fileName("video/webm;codecs=vp8", when)).toBe("panda-cam-20261218-090507.webm");
    expect(extensionFor("image/png")).toBe("jpg");
  });

  it("formats the clip clock", () => {
    expect(clipClock(0)).toBe("0:00");
    expect(clipClock(7400)).toBe("0:07");
    expect(clipClock(10_000)).toBe("0:10");
  });
});

describe("particles", () => {
  it("float up, fade and disappear", () => {
    let list: Particle[] = [];
    spawn(list, "heart", 100, 100, 300, rng(1));
    expect(list).toHaveLength(1);
    list = stepParticles(list, 0.5);
    expect(list[0].y).toBeLessThan(100);
    expect(particleAlpha(list[0])).toBeGreaterThan(0);
    list = stepParticles(list, 5);
    expect(list).toHaveLength(0);
  });

  it("never keep more than the limit", () => {
    const list: Particle[] = [];
    const r = rng(2);
    for (let i = 0; i < MAX_PARTICLES + 20; i++) spawn(list, "z", 0, 0, 300, r);
    expect(list).toHaveLength(MAX_PARTICLES);
  });
});
