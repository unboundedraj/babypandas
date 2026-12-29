import { describe, expect, it } from "vitest";
import { GROUND, W } from "./engine";
import { acesFilm, lightAt, puddlesAt, sunArc } from "./lighting";

const len = (v: number[]) => Math.hypot(...v);
const lum = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

describe("Panda Dash light", () => {
  it("moves the sun by day and the moon by night across the sky", () => {
    expect(sunArc(0.1).moon).toBe(false);
    expect(sunArc(0.7).moon).toBe(true);
    for (let t = 0; t < 1; t += 0.05) {
      const a = sunArc(t);
      expect(a.x).toBeGreaterThan(0);
      expect(a.x).toBeLessThan(W);
      expect(a.y).toBeLessThan(GROUND);
    }
  });

  it("points the light at the sun, with unit length and always from above", () => {
    for (let t = 0; t < 1; t += 0.02) {
      const l = lightAt(t);
      expect(len(l.dir)).toBeCloseTo(1, 5);
      expect(l.dir[1]).toBeGreaterThan(0);
      expect(l.dir[2]).toBeGreaterThan(0);
    }
    expect(lightAt(0.05).dir[0]).toBeLessThan(0); // morning sun on the left
    expect(lightAt(0.55).dir[0]).toBeGreaterThan(0); // evening sun on the right
  });

  it("is bright and white at noon, warm at sunset and dim and blue at night", () => {
    const noon = lightAt(0.3).color;
    const sunset = lightAt(0.54).color;
    const night = lightAt(0.75).color;
    expect(lum(noon)).toBeGreaterThan(lum(night) * 2.5);
    expect(sunset[0] / sunset[2]).toBeGreaterThan(noon[0] / noon[2]);
    expect(night[2]).toBeGreaterThan(night[0]);
    expect(lightAt(0.75).shadow).toBeLessThan(lightAt(0.3).shadow);
  });

  it("fades the light at the hand-over from sun to moon", () => {
    expect(lum(lightAt(0.6).color)).toBeLessThan(lum(lightAt(0.3).color) * 0.5);
  });

  it("tone maps with the ACES curve: 0 stays black, bright values roll off below 1", () => {
    expect(acesFilm(0)).toBe(0);
    expect(acesFilm(1)).toBeGreaterThan(0.7);
    expect(acesFilm(1)).toBeLessThan(0.85);
    expect(acesFilm(10)).toBeLessThanOrEqual(1);
    for (let x = 0; x < 4; x += 0.1) expect(acesFilm(x + 0.1)).toBeGreaterThanOrEqual(acesFilm(x));
  });
});

describe("Panda Dash puddles", () => {
  it("lie on the path and scroll with it", () => {
    let seen = 0;
    for (let d = 0; d < 20000; d += 37) {
      for (const p of puddlesAt(d)) {
        seen++;
        expect(p.y - p.ry).toBeGreaterThan(GROUND);
        expect(p.x + p.rx).toBeGreaterThan(-10);
        expect(p.x - p.rx).toBeLessThan(W + 10);
      }
    }
    expect(seen).toBeGreaterThan(100);
    const a = puddlesAt(5000);
    const b = puddlesAt(5010);
    if (a.length && b.length) expect(b[0].x).toBeCloseTo(a[0].x - 10, 5);
  });

  it("never overlap and never more than four at once", () => {
    for (let d = 0; d < 20000; d += 53) {
      const ps = puddlesAt(d).sort((x, y) => x.x - y.x);
      expect(ps.length).toBeLessThanOrEqual(4);
      for (let i = 1; i < ps.length; i++) expect(ps[i].x - ps[i].rx).toBeGreaterThan(ps[i - 1].x + ps[i - 1].rx);
    }
  });
});
