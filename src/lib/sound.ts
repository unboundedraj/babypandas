/**
 * Tiny Web Audio synth: no sound files to download or license.
 * Every sound respects the mute setting.
 */
import { settings } from "./settings";

export type SoundName = "tap" | "move" | "moveAlt" | "win" | "draw" | "unmute";

type Note = { freq: number; at: number; dur: number; type?: OscillatorType; gain?: number };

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
};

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
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = start + note.at;
    const peak = note.gain ?? 0.15;
    osc.type = note.type ?? "square";
    osc.frequency.setValueAtTime(note.freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak * (note.type === "square" || !note.type ? 0.4 : 1), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + note.dur + 0.02);
  }
}
