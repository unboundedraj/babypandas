import { describe, expect, it } from "vitest";
import {
  EYE_LEFT,
  EYE_RIGHT,
  LM,
  along,
  faceFrame,
  planeTransform,
  project,
  smoothFaces,
  toPixels,
  type Point,
} from "./face";
import {
  MAX_PARTICLES,
  burst,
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
import { NEUTRAL, approach, newTrigger, readExpr, smoothExpr, stepTrigger } from "./expressions";
import { EAR, restSpring, stepMotion, stepSpring, stillMotion, swingDrive } from "./physics";

/**
 * A pretend face in landmark space (0..1), as the camera sees it (not
 * mirrored): the person's right eye appears on the left of the picture.
 */
function fakeLandmarks({ cx = 0.5, cy = 0.5, size = 0.2, tilt = 0, mouth = 0, yaw = 0 } = {}): Point[] {
  const pts: Point[] = Array.from({ length: 478 }, () => ({ x: cx, y: cy, z: 0 }));
  // Turning the head (yaw) about the vertical axis: x shrinks, depth changes.
  const rot = (dx: number, dy: number): Point => {
    const x3 = dx * Math.cos(yaw);
    const z3 = dx * Math.sin(yaw);
    return {
      x: cx + (x3 * Math.cos(tilt) - dy * Math.sin(tilt)) * size,
      y: cy + (x3 * Math.sin(tilt) + dy * Math.cos(tilt)) * size,
      z: z3 * size,
    };
  };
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

describe("head pose", () => {
  it("faces the camera when level", () => {
    const f = faceFrame(toPixels(fakeLandmarks(), 1000, 1000, false))!;
    expect(f.pose.yaw).toBeCloseTo(0);
    expect(f.pose.forward.z).toBeLessThan(-0.99);
    expect(f.pose.up.y).toBeCloseTo(-1);
    expect(f.pose.unit).toBeCloseTo(300);
  });

  it("keeps the true face width when the head turns", () => {
    const f = faceFrame(toPixels(fakeLandmarks({ yaw: 0.6 }), 1000, 1000, false))!;
    expect(f.width).toBeLessThan(260);
    expect(f.pose.unit).toBeCloseTo(300, 0);
    expect(Math.abs(f.pose.yaw)).toBeCloseTo(0.6, 1);
  });

  it("turns the other way when mirrored", () => {
    const a = faceFrame(toPixels(fakeLandmarks({ yaw: 0.5 }), 1000, 1000, false))!;
    const b = faceFrame(toPixels(fakeLandmarks({ yaw: 0.5 }), 1000, 1000, true))!;
    expect(Math.sign(a.pose.yaw)).toBe(-Math.sign(b.pose.yaw));
  });

  it("places props on the head and foreshortens them when it turns", () => {
    const level = faceFrame(toPixels(fakeLandmarks(), 1000, 1000, false))!;
    const top = project(level.pose, 0, 0.6, 0);
    expect(top.x).toBeCloseTo(500);
    expect(top.y).toBeCloseTo(500 - 180);
    const turned = faceFrame(toPixels(fakeLandmarks({ yaw: 0.8 }), 1000, 1000, false))!;
    const [a] = planeTransform(level.pose, 0, 0.6);
    const [a2] = planeTransform(turned.pose, 0, 0.6);
    expect(Math.abs(a2)).toBeLessThan(Math.abs(a) * 0.8);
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
  it("bursts outwards, and leaves fall while hearts rise", () => {
    let leaves: Particle[] = [];
    burst(leaves, "leaf", 0, 0, 6, 300, rng(3));
    let hearts: Particle[] = [];
    burst(hearts, "heart", 0, 0, 6, 300, rng(3));
    expect(leaves).toHaveLength(6);
    for (let i = 0; i < 40; i++) {
      leaves = stepParticles(leaves, 0.025);
      hearts = stepParticles(hearts, 0.025);
    }
    const avg = (l: Particle[]) => l.reduce((s, p) => s + p.vy, 0) / l.length;
    expect(avg(leaves)).toBeGreaterThan(avg(hearts));
  });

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

describe("expressions", () => {
  it("reads scores, falling back to the mouth for the jaw", () => {
    const e = readExpr({ eyeBlinkLeft: 1, eyeBlinkRight: 0.5, mouthSmileLeft: 0.4, mouthSmileRight: 0.6, jawOpen: 0.3, browInnerUp: 0.7 });
    expect(e.blink).toBeCloseTo(0.75);
    expect(e.smile).toBeCloseTo(0.5);
    expect(e.jaw).toBeCloseTo(0.3);
    expect(e.brows).toBeCloseTo(0.7);
    expect(readExpr({}, 0.8).jaw).toBe(0.8);
    expect(readExpr({ jawOpen: Number.NaN }).jaw).toBe(0);
  });

  it("fires once per rise, re-arms after falling, and respects the cooldown", () => {
    const rule = { on: 0.5, off: 0.3, cooldownMs: 300 };
    let t = newTrigger();
    let r = stepTrigger(t, 0.6, 0, rule);
    expect(r.fired).toBe(true);
    t = r.t;
    r = stepTrigger(t, 0.9, 50, rule);
    expect(r.fired).toBe(false);
    t = stepTrigger(r.t, 0.1, 100, rule).t;
    r = stepTrigger(t, 0.7, 150, rule);
    expect(r.fired).toBe(false);
    r = stepTrigger(r.t, 0.7, 400, rule);
    expect(r.fired).toBe(true);
  });

  it("eases values and steps towards targets", () => {
    expect(smoothExpr(NEUTRAL, { ...NEUTRAL, smile: 1 }, 0.5).smile).toBeCloseTo(0.5);
    expect(approach(0, 1, 4, 0.1)).toBeCloseTo(0.4);
    expect(approach(0.9, 1, 4, 0.1)).toBe(1);
  });
});

describe("springs", () => {
  it("swing when pushed and settle back", () => {
    let s = restSpring();
    s = stepSpring(s, 200, 1 / 60, EAR);
    expect(s.angle).toBeGreaterThan(0);
    for (let i = 0; i < 400; i++) s = stepSpring(s, 0, 1 / 60, EAR);
    expect(Math.abs(s.angle)).toBeLessThan(0.01);
  });

  it("never swing past their limit", () => {
    let s = restSpring();
    for (let i = 0; i < 60; i++) s = stepSpring(s, 5000, 1 / 60, EAR);
    expect(s.angle).toBeLessThanOrEqual(EAR.limit);
  });

  it("are pushed the opposite way to a head that jerks sideways", () => {
    const pose = (x: number) => faceFrame(toPixels(fakeLandmarks({ cx: x }), 1000, 1000, false))!.pose;
    let m = stepMotion(stillMotion(), pose(0.5), 1 / 60);
    m = stepMotion(m, pose(0.5), 1 / 60);
    m = stepMotion(m, pose(0.52), 1 / 60);
    expect(m.vx).toBeGreaterThan(0);
    expect(swingDrive(m)).toBeLessThan(0);
  });
});
