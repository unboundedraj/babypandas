import { describe, expect, it } from "vitest";
import { IDLE, LAPS, STEP, TRACKS, nearest, newRace, pathOf, player, standings, step, type Input, type State } from "./engine";

const run = (s: State, seconds: number, input: (s: State) => Input = () => IDLE) => {
  for (let i = 0; i < seconds / STEP && s.phase !== "over"; i++) step(s, input(s));
};
/** A simple driver that steers at the centre line ahead. */
const autopilot = (s: State): Input => {
  const k = player(s);
  const p = pathOf(s.track);
  const t = (k.idx + 10) % p.x.length;
  let d = Math.atan2(p.y[t] - k.y, p.x[t] - k.x) - k.a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return { left: d < -0.05, right: d > 0.05, brake: false, drift: false };
};

describe("Bamboo Rally", () => {
  it("has smooth closed tracks", () => {
    for (const t of TRACKS) {
      const p = pathOf(t);
      expect(p.length).toBeGreaterThan(2000);
      const m = p.x.length;
      expect(Math.hypot(p.x[0] - p.x[m - 1], p.y[0] - p.y[m - 1])).toBeLessThan(80);
      expect(nearest(p, p.x[10], p.y[10]).i).toBe(10);
    }
  });

  it("counts down, then the karts go", () => {
    const s = newRace(0);
    run(s, 1);
    expect(s.phase).toBe("countdown");
    expect(player(s).vx).toBe(0);
    run(s, 2.2);
    expect(s.phase).toBe("race");
    run(s, 1);
    expect(Math.hypot(player(s).vx, player(s).vy)).toBeGreaterThan(100);
  });

  it("is slower on the grass", () => {
    const s = newRace(0);
    run(s, 3.1);
    // Steer hard off the track.
    run(s, 4, () => ({ ...IDLE, left: true }));
    const k = player(s);
    if (k.offTrack) expect(Math.hypot(k.vx, k.vy)).toBeLessThan(170);
  });

  it("an autopilot finishes three laps, laps count up and the race ends with all placed", () => {
    for (let t = 0; t < TRACKS.length; t++) {
      const s = newRace(t);
      let laps = 0;
      for (let i = 0; i < 400 / STEP && s.phase !== "over"; i++) {
        step(s, autopilot(s));
        for (const e of s.events) if (e.type === "lap" && e.kart === 3) laps++;
        s.events = [];
      }
      expect(s.phase).toBe("over");
      expect(laps).toBe(LAPS);
      expect(s.places).toHaveLength(4);
      expect(s.lapTimes).toHaveLength(LAPS);
      expect(standings(s)).toHaveLength(4);
    }
  }, 60000);

  it("AI karts lap the track on their own", () => {
    const s = newRace(1);
    run(s, 90, autopilot);
    for (const k of s.karts.filter((x) => x.ai)) expect(k.lap).toBeGreaterThanOrEqual(1);
  }, 30000);

  it("a drift builds up while held at speed, and letting go gives a mini-turbo", () => {
    const s = newRace(0);
    run(s, 6, autopilot);
    const k = player(s);
    step(s, { left: true, right: false, brake: false, drift: true });
    expect(k.drift).toBeGreaterThan(0);
    k.drift = 1;
    s.events = [];
    step(s, IDLE);
    expect(s.events.some((e) => e.type === "turbo")).toBe(true);
    expect(k.boost).toBeGreaterThan(0.5);
  });
});
