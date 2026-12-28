import { describe, expect, it } from "vitest";
import type { Pose } from "./face";
import { FACE_TRIANGLES } from "./mesh-triangles";
import { Props, faceUV, meshNormals } from "./mesh3d";
import { buildProps, rgba, type PropColors } from "./props3d";
import { QUIET_FX } from "./render";

// A face square on to the camera: 100 px wide, centred at (200, 200), z 0.
const POSE: Pose = {
  origin: { x: 200, y: 200, z: 0 },
  right: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: -1, z: 0 },
  forward: { x: 0, y: 0, z: -1 },
  unit: 100,
  yaw: 0,
  pitch: 0,
};

const C = rgba("#808080");
const COLORS: PropColors = { black: C, fur: C, inner: C, innerLight: C, white: C, lens: C, bamboo: C, bambooDark: C, leaf: C, cap: C, capDark: C, glint: C };

describe("panda cam 3D", () => {
  it("has a whole triangle list over the 468 face landmarks", () => {
    expect(FACE_TRIANGLES.length % 3).toBe(0);
    expect(FACE_TRIANGLES.length / 3).toBeGreaterThan(800);
    expect(Math.max(...FACE_TRIANGLES)).toBeLessThan(468);
    expect(Math.min(...FACE_TRIANGLES)).toBeGreaterThanOrEqual(0);
  });

  it("maps the point between the eyes to the middle of the texture, up the face to the top", () => {
    const uv = faceUV([{ x: 200, y: 200, z: 0 }, { x: 250, y: 200, z: 0 }, { x: 200, y: 150, z: 0 }], POSE);
    expect(uv[0]).toBeCloseTo(0.5);
    expect(uv[2]).toBeGreaterThan(uv[0]);
    expect(uv[5]).toBeLessThan(uv[1]);
    for (const v of uv) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("keeps texture coordinates when the head turns", () => {
    const turn = 0.5;
    const pose: Pose = { ...POSE, right: { x: Math.cos(turn), y: 0, z: Math.sin(turn) }, forward: { x: Math.sin(turn), y: 0, z: -Math.cos(turn) } };
    const cheek = { x: 200 + 30 * Math.cos(turn), y: 200, z: 30 * Math.sin(turn) };
    const a = faceUV([{ x: 230, y: 200, z: 0 }], POSE);
    const b = faceUV([cheek], pose);
    expect(b[0]).toBeCloseTo(a[0]);
  });

  it("points mesh normals at the camera", () => {
    const pts = [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 10, z: 0 }];
    for (const tri of [[0, 1, 2], [0, 2, 1]]) {
      const n = meshNormals(pts, tri);
      expect(n[2]).toBeCloseTo(-1);
    }
  });

  it("places props on the head with its pose", () => {
    const p = new Props(POSE);
    p.ellipsoid([0, 1, 0], [0.1, 0.1, 0.1], C);
    expect(p.count).toBeGreaterThan(0);
    expect(p.pos.length).toBe(p.count * 3);
    expect(p.col.length).toBe(p.count * 4);
    // One face width up the head is 100 px higher on the canvas.
    let y = 0;
    for (let i = 1; i < p.pos.length; i += 3) y += p.pos[i];
    expect(y / p.count).toBeCloseTo(100, 0);
  });

  it("builds props for every filter, none for No Filter", () => {
    const frame = { pose: POSE, eyes: [{ center: { x: 170, y: 200 } }, { center: { x: 230, y: 200 } }] } as never;
    for (const id of ["panda", "shades", "bamboo", "sleepy", "hearts"] as const) {
      expect(buildProps(id, frame, QUIET_FX, COLORS).count, id).toBeGreaterThan(100);
    }
    expect(buildProps("none", frame, QUIET_FX, COLORS).count).toBe(0);
    // Ears sit above the eyes, partly behind the face.
    const ears = buildProps("panda", frame, QUIET_FX, COLORS);
    expect(Math.min(...ears.pos.filter((_, i) => i % 3 === 1))).toBeLessThan(150);
    expect(Math.max(...ears.pos.filter((_, i) => i % 3 === 2))).toBeGreaterThan(0);
  });

  it("reads theme colours as RGBA", () => {
    expect(rgba("#ff0000")).toEqual([1, 0, 0, 1]);
    expect(rgba("#fff")).toEqual([1, 1, 1, 1]);
    expect(rgba("rgba(10, 8, 14, 0.5)", 0.5)).toEqual([10 / 255, 8 / 255, 14 / 255, 0.25]);
  });
});
