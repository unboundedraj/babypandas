"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair } from "lucide-react";
import type { Input } from "./engine";

type Key = keyof Input;

/** On-screen controls for one tank: turn, drive, and a big Fire button. Hold to keep going. */
export function TankPad({ label, onChange, flip = false }: { label: string; onChange: (key: Key, on: boolean) => void; flip?: boolean }) {
  const hold = (key: Key, text: string, Icon: typeof ArrowUp, className = "") => (
    <button
      type="button"
      aria-label={`${label}: ${text}`}
      className={`flex items-center justify-center rounded-2xl border border-border bg-card text-foreground shadow-puffy outline-none select-none touch-none transition-[transform,background-color] duration-75 active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 ${className}`}
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // Holding still works without capture.
        }
        onChange(key, true);
      }}
      onPointerUp={() => onChange(key, false)}
      onPointerCancel={() => onChange(key, false)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onChange(key, true);
      }}
      onKeyUp={() => onChange(key, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon className="size-6" aria-hidden="true" />
    </button>
  );
  const dpad = (
    <div className="grid grid-cols-3 grid-rows-3 gap-1.5" key="dpad">
      <span />
      {hold("up", "Drive forward", ArrowUp, "size-12")}
      <span />
      {hold("left", "Turn left", ArrowLeft, "size-12")}
      <span />
      {hold("right", "Turn right", ArrowRight, "size-12")}
      <span />
      {hold("down", "Reverse", ArrowDown, "size-12")}
      <span />
    </div>
  );
  const fire = (
    <div key="fire" className="flex items-center">
      {hold("fire", "Fire", Crosshair, "size-18 rounded-full")}
    </div>
  );
  return (
    <div className="flex items-center justify-between gap-4" role="group" aria-label={`${label} controls`}>
      {flip ? [fire, dpad] : [dpad, fire]}
    </div>
  );
}
