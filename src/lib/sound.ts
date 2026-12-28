/**
 * Tiny Web Audio synth: no sound files to download or license.
 * Every sound respects the mute setting.
 */
import { settings } from "./settings";

export type SoundName = "tap" | "move" | "moveAlt" | "win" | "draw" | "unmute" | "laser" | "boom" | "boomBig" | "warp" | "life" | "saucer" | "bonk" | "brick" | "clink" | "power" | "lose" | "munch" | "turn" | "swish" | "pop" | "shutter" | "beep" | "boing" | "spring" | "crack" | "whirr" | "slice";

/** `to` slides the pitch; `noise` plays filtered noise at `freq` instead of a tone. */
type Note = { freq: number; at: number; dur: number; type?: OscillatorType; gain?: number; to?: number; noise?: boolean };

const SOUNDS: Record<SoundName, Note[]> = {
  tap: [{ freq: 660, at: 0, dur: 0.06, type: "triangle", gain: 0.12 }],
  move: [{ freq: 520, at: 0, dur: 0.09, type: "triangle" }],
  moveAlt: [{ freq: 390, at: 0, dur: 0.09, type: "triangle" }],
  unmute: [
    { freq: 523, at: 0, dur: 0.08, type: "sine" },
    { freq: 784, at: 0.07, dur: 0.12, type: "sine" },
  ],
  win: [
    { freq: 523, at: 0, dur: 0.12 },
    { freq: 659, at: 0.1, dur: 0.12 },
    { freq: 784, at: 0.2, dur: 0.12 },
    { freq: 1047, at: 0.3, dur: 0.28 },
  ],
  draw: [
    { freq: 440, at: 0, dur: 0.14, type: "sine" },
    { freq: 392, at: 0.13, dur: 0.22, type: "sine" },
  ],
  laser: [{ freq: 1400, to: 380, at: 0, dur: 0.09, type: "square", gain: 0.1 }],
  boom: [{ freq: 900, at: 0, dur: 0.22, noise: true, gain: 0.22 }],
  boomBig: [
    { freq: 500, at: 0, dur: 0.5, noise: true, gain: 0.32 },
    { freq: 120, to: 40, at: 0, dur: 0.4, type: "sine", gain: 0.3 },
  ],
  warp: [{ freq: 200, to: 1600, at: 0, dur: 0.28, type: "sine", gain: 0.12 }],
  life: [
    { freq: 784, at: 0, dur: 0.09, type: "triangle" },
    { freq: 1175, at: 0.08, dur: 0.16, type: "triangle" },
  ],
  bonk: [{ freq: 330, to: 260, at: 0, dur: 0.07, type: "sine", gain: 0.18 }],
  brick: [{ freq: 880, to: 1180, at: 0, dur: 0.06, type: "triangle", gain: 0.13 }],
  clink: [{ freq: 1500, at: 0, dur: 0.05, type: "triangle", gain: 0.08 }],
  power: [
    { freq: 660, at: 0, dur: 0.07, type: "triangle" },
    { freq: 880, at: 0.06, dur: 0.07, type: "triangle" },
    { freq: 1320, at: 0.12, dur: 0.12, type: "triangle" },
  ],
  munch: [
    { freq: 520, to: 720, at: 0, dur: 0.05, type: "triangle", gain: 0.14 },
    { freq: 760, to: 980, at: 0.05, dur: 0.06, type: "triangle", gain: 0.12 },
  ],
  turn: [{ freq: 420, at: 0, dur: 0.03, type: "sine", gain: 0.05 }],
  swish: [{ freq: 900, at: 0, dur: 0.12, noise: true, gain: 0.08 }],
  pop: [
    { freq: 2400, at: 0, dur: 0.08, noise: true, gain: 0.3 },
    { freq: 300, to: 90, at: 0.02, dur: 0.3, type: "sine", gain: 0.2 },
  ],
  shutter: [
    { freq: 3200, at: 0, dur: 0.04, noise: true, gain: 0.22 },
    { freq: 1800, at: 0.07, dur: 0.05, noise: true, gain: 0.16 },
  ],
  beep: [{ freq: 880, at: 0, dur: 0.09, type: "sine", gain: 0.1 }],
  boing: [{ freq: 300, to: 520, at: 0, dur: 0.09, type: "sine", gain: 0.1 }],
  spring: [
    { freq: 260, to: 900, at: 0, dur: 0.22, type: "sine", gain: 0.13 },
    { freq: 520, to: 1300, at: 0.04, dur: 0.2, type: "triangle", gain: 0.05 },
  ],
  crack: [
    { freq: 1900, at: 0, dur: 0.05, noise: true, gain: 0.2 },
    { freq: 700, at: 0.04, dur: 0.12, noise: true, gain: 0.12 },
  ],
  slice: [
    { freq: 3200, at: 0, dur: 0.06, noise: true, gain: 0.13 },
    { freq: 1400, to: 380, at: 0.01, dur: 0.08, type: "triangle", gain: 0.06 },
  ],
  whirr: [
    { freq: 180, to: 420, at: 0, dur: 0.35, type: "sawtooth", gain: 0.04 },
    { freq: 1200, at: 0, dur: 0.35, noise: true, gain: 0.05 },
  ],
  lose: [{ freq: 520, to: 140, at: 0, dur: 0.45, type: "sine", gain: 0.2 }],
  saucer: [
    { freq: 620, to: 760, at: 0, dur: 0.12, type: "triangle", gain: 0.08 },
    { freq: 760, to: 620, at: 0.12, dur: 0.12, type: "triangle", gain: 0.08 },
  ],
};

let noiseBuffer: AudioBuffer | null = null;
function noise(ctx: AudioContext) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  context ??= new Ctor();
  if (context.state === "suspended") void context.resume();
  return context;
}

export function playSound(name: SoundName) {
  if (settings.muted.get()) return;
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + 0.01;
  for (const note of SOUNDS[name]) {
    const gain = ctx.createGain();
    const t = start + note.at;
    const peak = note.gain ?? 0.15;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(note.noise ? peak : peak * (note.type === "square" || !note.type ? 0.4 : 1), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
    gain.connect(ctx.destination);
    if (note.noise) {
      const src = ctx.createBufferSource();
      src.buffer = noise(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(note.freq, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, note.freq / 6), t + note.dur);
      src.connect(filter).connect(gain);
      src.start(t);
      src.stop(t + note.dur + 0.02);
      continue;
    }
    const osc = ctx.createOscillator();
    osc.type = note.type ?? "square";
    osc.frequency.setValueAtTime(note.freq, t);
    if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, t + note.dur);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + note.dur + 0.02);
  }
}
