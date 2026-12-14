"use client";

import { useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { PixelDissolve } from "./pixel-dissolve";

/**
 * A strip of pixels that build up from the bottom as it scrolls into view,
 * leading into the dark section below it. Decorative only.
 */
export function PixelBand() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end 60%"] });
  const fill = useTransform(scrollYProgress, (p) => (reduce ? 0.55 : 0.08 + p * 0.82));
  return (
    <div ref={ref} aria-hidden="true" className="relative h-40 sm:h-56">
      <PixelDissolve progress={fill} colorVar="--foreground" />
    </div>
  );
}
