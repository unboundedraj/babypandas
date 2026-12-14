"use client";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect } from "react";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

const INK = "#20222a";
const FUR = "#fbfaf6";

/** The panda in the middle of the hero wordmark. Its eyes follow the pointer. */
export function HeroPanda({ className }: { className?: string }) {
  const reduce = usePrefersReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 120, damping: 18 });
  const sy = useSpring(my, { stiffness: 120, damping: 18 });
  const pupilX = useTransform(sx, [-1, 1], [-3.2, 3.2]);
  const pupilY = useTransform(sy, [-1, 1], [-2.4, 2.4]);
  const tilt = useTransform(sx, [-1, 1], [-7, 7]);

  useEffect(() => {
    if (reduce) return;
    function onMove(e: PointerEvent) {
      mx.set((e.clientX / window.innerWidth) * 2 - 1);
      my.set((e.clientY / window.innerHeight) * 2 - 1);
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [mx, my, reduce]);

  return (
    <motion.svg viewBox="0 0 200 180" className={className} style={{ rotate: reduce ? 0 : tilt }} aria-hidden="true">
      <g className="stroke-[oklch(1_0_0/0)] dark:stroke-[oklch(1_0_0/0.3)]" strokeWidth={3}>
        <circle cx="46" cy="44" r="30" fill={INK} />
        <circle cx="154" cy="44" r="30" fill={INK} />
      </g>
      <ellipse cx="100" cy="102" rx="84" ry="74" fill={FUR} stroke={INK} strokeOpacity={0.12} strokeWidth={3} />
      <ellipse cx="66" cy="98" rx="20" ry="26" transform="rotate(-28 66 98)" fill={INK} />
      <ellipse cx="134" cy="98" rx="20" ry="26" transform="rotate(28 134 98)" fill={INK} />
      <circle cx="69" cy="94" r="8.5" fill={FUR} />
      <circle cx="131" cy="94" r="8.5" fill={FUR} />
      <motion.circle cx="69" cy="94" r="4.4" fill={INK} style={{ x: pupilX, y: pupilY }} />
      <motion.circle cx="131" cy="94" r="4.4" fill={INK} style={{ x: pupilX, y: pupilY }} />
      <ellipse cx="50" cy="126" rx="12" ry="7" fill="#e0468f" fillOpacity={0.32} />
      <ellipse cx="150" cy="126" rx="12" ry="7" fill="#e0468f" fillOpacity={0.32} />
      <ellipse cx="100" cy="122" rx="10" ry="7" fill={INK} />
      <path d="M90 134q10 9 20 0" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
    </motion.svg>
  );
}
