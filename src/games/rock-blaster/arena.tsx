"use client";

import { useEffect, useRef } from "react";
import {
  ChevronsUp,
  Crosshair,
  RotateCcw,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { motionReducedNow } from "@/lib/motion";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import {
  NO_INPUT,
  STEP,
  step,
  type Input,
  type World,
  type WorldEvent,
} from "./engine";
import {
  Effects,
  Renderer,
  readPalette,
  soundFor,
  type Palette,
} from "./render";

type Control = keyof Input;

const KEYS: Record<string, Control> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "thrust",
  KeyW: "thrust",
  Space: "fire",
  KeyK: "fire",
  KeyJ: "fire",
  ArrowDown: "hyper",
  KeyS: "hyper",
  ShiftLeft: "hyper",
  ShiftRight: "hyper",
};

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

/**
 * The play field: runs the world at a fixed rate while `running`, draws it
 * every frame, plays sounds, and reads the keyboard and the touch buttons.
 * `onFrame` runs once per frame after the steps (network sends, HUD updates).
 */
export function Arena({
  worldRef,
  localId,
  running,
  onFrame,
  onEvents,
  onPauseKey,
  label,
  fill = false,
  children,
}: {
  worldRef: React.RefObject<World | null>;
  localId: string | null;
  running: boolean;
  onFrame?: (now: number) => void;
  onEvents?: (events: WorldEvent[]) => void;
  onPauseKey?: () => void;
  label: string;
  /** Full screen: use more of the height. */
  fill?: boolean;
  children?: React.ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const held = useRef<Record<Control, boolean>>({ ...NO_INPUT });
  const touch = useRef<Record<Control, boolean>>({ ...NO_INPUT });
  const runningRef = useRef(running);
  const callbacks = useRef({ onFrame, onEvents, onPauseKey });
  useEffect(() => {
    runningRef.current = running;
    callbacks.current = { onFrame, onEvents, onPauseKey };
  });

  // Keyboard.
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        (e.code === "KeyP" || e.code === "Escape") &&
        callbacks.current.onPauseKey
      ) {
        callbacks.current.onPauseKey();
        return;
      }
      const c = KEYS[e.code];
      if (!c || !runningRef.current) return;
      e.preventDefault();
      held.current[c] = true;
    }
    function up(e: KeyboardEvent) {
      const c = KEYS[e.code];
      if (c) held.current[c] = false;
    }
    function blur() {
      held.current = { ...NO_INPUT };
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // The loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    const onTheme = new MutationObserver(() => (palette = readPalette()));
    onTheme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    let last = performance.now();
    let acc = 0;
    let frame = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const world = worldRef.current;
      if (!world) return;
      if (runningRef.current) {
        acc += dt;
        const input: Input = {
          left: held.current.left || touch.current.left,
          right: held.current.right || touch.current.right,
          thrust: held.current.thrust || touch.current.thrust,
          fire: held.current.fire || touch.current.fire,
          hyper: held.current.hyper || touch.current.hyper,
        };
        let steps = 0;
        while (acc >= STEP && steps < 8) {
          step(world, localId ? { [localId]: input } : {});
          acc -= STEP;
          steps++;
        }
        if (steps === 8) acc = 0;
      } else acc = 0;

      const events = world.events;
      world.events = [];
      if (events.length) {
        fx.consume(events, world, palette, !motionReducedNow(), localId);
        let sounds = 0;
        for (const e of events) {
          const s = soundFor(e, localId);
          if (s && sounds < 3) {
            playSound(s);
            sounds++;
          }
        }
        callbacks.current.onEvents?.(events);
      }
      if (runningRef.current) fx.exhaust(world, palette, dt);
      const me = localId ? world.ships.find((s) => s.id === localId) : null;
      fx.update(dt, me?.alive ? me : null);
      renderer.draw(world, fx, palette, now / 1000, localId);
      callbacks.current.onFrame?.(now);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      onTheme.disconnect();
    };
  }, [worldRef, localId]);

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-[280px]",
        fill
          ? "max-w-[calc((100svh-8rem)*10/7)]"
          : "max-w-[calc((100svh-13rem)*10/7)]",
      )}
    >
      <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--rb-space)] shadow-clay">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={label}
          className="block aspect-[10/7] w-full touch-none select-none"
        />
        {children}
      </div>
      <TouchPad state={touch} />
      <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">
        ← → turn · ↑ thrust · Space fire · ↓ or Shift hyperspace
        {onPauseKey ? " · P pause · F full screen" : ""}
      </p>
    </div>
  );
}

const pad =
  "flex size-16 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-puffy outline-none select-none touch-none transition-[transform,background-color] duration-75 active:scale-95 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 [-webkit-touch-callout:none]";

/** Thumb buttons for phones and tablets: hold to turn, thrust or fire. */
function TouchPad({
  state,
}: {
  state: React.RefObject<Record<Control, boolean>>;
}) {
  const bind = (c: Control) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      state.current[c] = true;
    },
    onPointerUp: () => (state.current[c] = false),
    onPointerCancel: () => (state.current[c] = false),
    onLostPointerCapture: () => (state.current[c] = false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  return (
    <div className="mt-4 hidden items-center justify-between gap-3 pointer-coarse:flex">
      <div className="flex gap-2">
        <button
          type="button"
          aria-label="Turn left"
          className={pad}
          {...bind("left")}
        >
          <RotateCcw className="size-7" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Turn right"
          className={pad}
          {...bind("right")}
        >
          <RotateCw className="size-7" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Thrust"
          className={pad}
          {...bind("thrust")}
        >
          <ChevronsUp className="size-8" aria-hidden="true" />
        </button>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label="Hyperspace"
          className={cn(pad, "size-14")}
          {...bind("hyper")}
        >
          <Sparkles className="size-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Fire"
          className={cn(
            pad,
            "size-20 border-primary bg-primary text-primary-foreground active:bg-primary/85",
          )}
          {...bind("fire")}
        >
          <Crosshair className="size-9" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
