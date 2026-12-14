"use client";

import type { MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** Deterministic pseudo-random numbers, so the pattern is the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/**
 * A layer of square "pixels" that fill in from the bottom as `progress` goes
 * 0 → 1, in the colour of a CSS variable. Decorative only.
 */
export function PixelDissolve({
  progress,
  colorVar,
  cell = 36,
  className,
}: {
  progress: MotionValue<number>;
  colorVar: string;
  cell?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let cols = 0;
    let rows = 0;
    let thresholds: Float32Array = new Float32Array(0);
    let last = -1;

    function layout() {
      const { width, height } = canvas!.getBoundingClientRect();
      canvas!.width = Math.max(1, Math.round(width));
      canvas!.height = Math.max(1, Math.round(height));
      cols = Math.ceil(width / cell);
      rows = Math.ceil(height / cell);
      const rand = seeded(7);
      thresholds = new Float32Array(cols * rows);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const fromBottom = (rows - 1 - r) / Math.max(1, rows);
          thresholds[r * cols + c] = fromBottom * 0.72 + rand() * 0.26;
        }
      }
      last = -1;
      draw();
    }

    function draw() {
      const t = progress.get();
      if (t === last) return;
      last = t;
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      if (t <= 0) return;
      ctx!.fillStyle = getComputedStyle(canvas!).getPropertyValue(colorVar).trim() || "#000";
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (t > thresholds[r * cols + c]) ctx!.fillRect(c * cell, r * cell, cell + 1, cell + 1);
        }
      }
    }

    const observer = new ResizeObserver(layout);
    observer.observe(canvas);
    const unsubscribe = progress.on("change", draw);
    // Redraw when the theme changes the colour.
    const themeObserver = new MutationObserver(() => {
      last = -1;
      draw();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      unsubscribe();
    };
  }, [cell, colorVar, progress]);

  return <canvas ref={canvasRef} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 size-full", className)} />;
}
