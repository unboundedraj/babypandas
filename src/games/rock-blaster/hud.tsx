"use client";

import { useEffect, useState } from "react";
import { classesFor } from "../colors";

/** A tiny ship, as drawn in the game (with panda-ear wing tips). */
export function ShipIcon({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  const c = classesFor(color);
  return (
    <svg viewBox="-16 -20 32 36" className={className} aria-hidden="true">
      <path
        d="M0 -17 L11 11 L0 6 L-11 11 Z"
        strokeWidth={2.6}
        strokeLinejoin="round"
        className={`fill-none ${c.stroke}`}
      />
      <circle cx="-11" cy="10" r="3.4" className={c.fill} />
      <circle cx="11" cy="10" r="3.4" className={c.fill} />
    </svg>
  );
}

export function LivesLeft({ count, color }: { count: number; color: string }) {
  const shown = Math.max(0, Math.min(count, 6));
  return (
    <span
      className="flex h-7 items-center gap-0.5"
      aria-label={`${count} ships left`}
    >
      {Array.from({ length: shown }, (_, i) => (
        <ShipIcon key={i} color={color} className="size-5" />
      ))}
      {count > 6 && <span className="text-sm font-bold">+{count - 6}</span>}
      {count === 0 && (
        <span className="text-sm font-bold text-muted-foreground">0</span>
      )}
    </span>
  );
}

/** "Wave 3" across the field for a moment. */
export function WaveBanner({ wave, text }: { wave: number; text?: string }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(false), 1700);
    return () => window.clearTimeout(t);
  }, []);
  if (!shown) return null;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center"
      aria-hidden="true"
    >
      <p className="bp-rb-banner bp-pixel text-2xl text-white sm:text-4xl">
        {text ?? `Wave ${wave}`}
      </p>
    </div>
  );
}
