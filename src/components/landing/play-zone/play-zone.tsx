"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { PandaFigure, type ScarfColor } from "@/components/brand/panda-figure";

type State = "walk" | "idle" | "wave" | "jump";

interface RoamerConfig {
  scarf: ScarfColor;
  colorName: string;
  /** Starting spot as a share of the zone width. */
  start: number;
  speed: number;
  /** 0 = front lane, 1 = back lane (higher up, smaller, behind). */
  lane: 0 | 1;
  prop?: "phone";
  /** Also shown on small phones (the strip is narrow there). */
  phone?: boolean;
}

const ROAMERS: RoamerConfig[] = [
  { scarf: "player-1", colorName: "blue", start: 0.18, speed: 44, lane: 0, phone: true },
  { scarf: "player-2", colorName: "pink", start: 0.42, speed: 32, lane: 1, prop: "phone" },
  { scarf: "player-4", colorName: "amber", start: 0.82, speed: 52, lane: 0 },
];

const rand = (min: number, max: number) => min + Math.random() * (max - min);

interface Sim {
  x: number;
  dir: 1 | -1;
  state: State;
  until: number;
  resume: State;
}

/** Roaming pandas: a tiny loop moves them by writing transforms, no React re-renders. */
function useRoamers(zone: React.RefObject<HTMLDivElement | null>, still: boolean) {
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const sims = useRef<Sim[]>([]);

  useEffect(() => {
    const root = zone.current;
    if (!root) return;
    let width = root.clientWidth;
    const now = () => performance.now();
    sims.current = ROAMERS.map((r, i) => ({
      x: r.start * width,
      dir: i % 2 ? -1 : 1,
      state: still ? "idle" : "walk",
      until: now() + rand(2500, 6000),
      resume: "walk",
    }));

    const write = (i: number) => {
      const el = els.current[i];
      const s = sims.current[i];
      if (!el || !s) return;
      el.style.transform = `translate3d(${Math.round(s.x)}px,0,0)`;
      el.style.opacity = "1";
      if (el.dataset.state !== s.state) el.dataset.state = s.state;
      if (el.dataset.dir !== String(s.dir)) el.dataset.dir = String(s.dir);
    };
    ROAMERS.forEach((_, i) => write(i));
    if (still) return;

    let running = false;
    let visible = true;
    let frame = 0;
    let last = now();

    const tick = () => {
      const t = now();
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      sims.current.forEach((s, i) => {
        const el = els.current[i];
        const size = el?.offsetWidth ?? 80;
        const max = Math.max(0, width - size);
        if (s.state === "walk") {
          s.x += s.dir * ROAMERS[i].speed * dt;
          if (s.x <= 0) [s.x, s.dir] = [0, 1];
          if (s.x >= max) [s.x, s.dir] = [max, -1];
          if (t > s.until) {
            s.state = Math.random() < 0.35 ? "wave" : "idle";
            s.until = t + rand(1400, 3000);
          }
        } else if (t > s.until) {
          s.state = s.state === "jump" ? s.resume : "walk";
          if (s.state === "walk" && Math.random() < 0.5) s.dir = s.dir === 1 ? -1 : 1;
          s.until = t + rand(3000, 7000);
        }
        write(i);
      });
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      const shouldRun = visible && document.visibilityState === "visible";
      if (shouldRun && !running) {
        running = true;
        last = now();
        frame = requestAnimationFrame(tick);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(root);
    const ro = new ResizeObserver(() => {
      width = root.clientWidth;
    });
    ro.observe(root);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      cancelAnimationFrame(frame);
    };
  }, [still, zone]);

  /** Tap: hop (with a heart), then carry on. */
  const hop = (i: number) => {
    const s = sims.current[i];
    if (!s) return;
    playSound("tap");
    if (s.state !== "jump") s.resume = s.state === "wave" ? "walk" : s.state;
    s.state = "jump";
    s.until = performance.now() + 700;
    const el = els.current[i];
    if (el) {
      // Restart the hop animation even if it is already running.
      el.dataset.state = "idle";
      void el.offsetWidth;
      el.dataset.state = "jump";
    }
  };

  return { els, hop };
}

/** Two pandas playing Tic-Tac-Toe: they take turns placing marks until X wins, then reset. */
const GAME = [4, 1, 0, 8, 6, 2, 3];
const STEP_MS = 1500;

function TablePair({ still }: { still: boolean }) {
  const [step, setStep] = useState(still ? GAME.length : 0);
  useEffect(() => {
    if (still) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % (GAME.length + 3)), STEP_MS);
    return () => window.clearInterval(id);
  }, [still]);
  const placed = Math.min(step, GAME.length);
  const won = step >= GAME.length;
  // The player whose mark is placed next reaches for the board.
  const reaching = !still && step < GAME.length ? step % 2 : -1;

  return (
    <div className="pointer-events-none absolute bottom-[1.1rem] left-[52%] flex -translate-x-1/2 items-end sm:left-[60%]" aria-hidden="true">
      <div className="bp-sitter relative z-10 w-[4.6rem] sm:w-[7.4rem]" data-reach={reaching === 0}>
        <PandaFigure scarf="player-3" pose="sit" />
      </div>
      <svg viewBox="0 0 120 70" className="-mx-3 w-[7rem] shrink-0 sm:-mx-4 sm:w-[12rem]">
        <ellipse cx="60" cy="66" rx="46" ry="4" fill="#000" fillOpacity={0.1} />
        <rect x="18" y="36" width="6" height="30" rx="3" fill="#d9cfbf" />
        <rect x="96" y="36" width="6" height="30" rx="3" fill="#d9cfbf" />
        <rect x="6" y="28" width="108" height="11" rx="5.5" fill="#efe9df" stroke="#20222a" strokeOpacity={0.12} />
        {/* board seen from the front: a flat 3x3 mat on the table */}
        <g transform="translate(36 4)">
          <rect width="48" height="24" rx="4" fill="#ffffff" stroke="#20222a" strokeOpacity={0.15} />
          <path d="M16 3v18M32 3v18M3 8h42M3 16h42" stroke="#c8ccd8" strokeWidth={1.4} />
          {GAME.slice(0, placed).map((cell, k) => {
            const cx = 8 + (cell % 3) * 16;
            const cy = 4 + Math.floor(cell / 3) * 8;
            return k % 2 === 0 ? (
              <path key={cell} className="bp-pop" d={`M${cx - 3} ${cy - 2.2}l6 4.4M${cx + 3} ${cy - 2.2}l-6 4.4`} stroke="#2f6bea" strokeWidth={2} strokeLinecap="round" />
            ) : (
              <ellipse key={cell} className="bp-pop" cx={cx} cy={cy} rx="3.2" ry="2.4" fill="none" stroke="#e0468f" strokeWidth={1.8} />
            );
          })}
          {won && <path className="bp-draw" d="M8 1.5V22.5" pathLength={1} stroke="#e0468f" strokeWidth={1.6} strokeLinecap="round" />}
        </g>
      </svg>
      <div className="bp-sitter relative z-10 w-[4.6rem] -scale-x-100 sm:w-[7.4rem]" data-reach={reaching === 1}>
        <PandaFigure scarf="player-2" pose="sit" />
      </div>
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[30, 30], [70, 70]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[30, 30], [70, 30], [30, 70], [70, 70]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[30, 26], [70, 26], [30, 50], [70, 50], [30, 74], [70, 74]],
};

function Die() {
  const [face, setFace] = useState(5);
  const [rolling, setRolling] = useState(0);
  function roll() {
    playSound("move");
    setRolling((r) => r + 1);
    window.setTimeout(() => setFace(1 + Math.floor(Math.random() * 6)), 260);
  }
  return (
    <button
      type="button"
      onClick={roll}
      aria-label={`Roll the die (showing ${face})`}
      className="absolute bottom-[1.2rem] left-[22%] z-10 hidden size-16 cursor-pointer rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:block"
    >
      <svg key={rolling} viewBox="0 0 100 100" className={cn("size-full drop-shadow-[0_4px_0_rgb(0_0_0/0.12)]", rolling > 0 && "bp-tumble")} aria-hidden="true">
        <rect x="4" y="4" width="92" height="92" rx="22" fill="#ffffff" stroke="#20222a" strokeOpacity={0.18} strokeWidth={3} />
        {PIPS[face].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="8" fill="#20222a" />
        ))}
      </svg>
    </button>
  );
}

function Pawns() {
  const colors = ["#2f6bea", "#e0468f", "#2fb39a", "#f0a23b"];
  return (
    <svg viewBox="0 0 90 46" className="pointer-events-none absolute right-[3%] bottom-[1.1rem] hidden w-32 md:block" aria-hidden="true">
      {colors.map((c, i) => (
        <g key={c} transform={`translate(${6 + i * 20} ${i % 2 ? 6 : 0})`}>
          <ellipse cx="9" cy="38" rx="9" ry="3" fill="#000" fillOpacity={0.1} />
          <path d="M2 37q7-4 14 0l-3-16h-8z" fill={c} />
          <circle cx="9" cy="15" r="6" fill={c} />
        </g>
      ))}
    </svg>
  );
}

function Sleeper() {
  return (
    <div className="pointer-events-none absolute bottom-[1rem] left-[3%] hidden w-[6.4rem] md:block" aria-hidden="true">
      <div className="bp-sitter origin-bottom -rotate-6">
        <PandaFigure scarf="player-1" pose="sleep" />
      </div>
      {[0, 1, 2].map((i) => (
        <span key={i} className="bp-z bp-pixel absolute top-1 right-0 text-sm text-muted-foreground" style={{ animationDelay: `${i}s` }}>
          z
        </span>
      ))}
    </div>
  );
}

/** A strip of floor where pandas hang out: decorative, with a few tappable pandas and a die. */
export function PlayZone({ className }: { className?: string }) {
  const zone = useRef<HTMLDivElement>(null);
  const still = usePrefersReducedMotion();
  const { els, hop } = useRoamers(zone, still);

  return (
    <div role="group" aria-label="Panda play zone" className={cn("relative h-44 w-full select-none sm:h-64", className)}>
      {/* floor */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-14 rounded-t-[2.5rem] bg-secondary/70 shadow-[inset_0_2px_0_oklch(1_0_0/0.5)] dark:bg-secondary/40 dark:shadow-none">
        <div className="absolute inset-0 rounded-t-[2.5rem] bg-[radial-gradient(circle,oklch(0.5_0.05_260/0.12)_1.2px,transparent_1.5px)] bg-[length:18px_18px]" />
      </div>
      <Sleeper />
      <Die />
      <Pawns />
      <TablePair still={still} />
      <div ref={zone} className="absolute inset-x-[4%] bottom-0 h-full">
        {ROAMERS.map((r, i) => (
          <button
            key={r.scarf}
            ref={(el) => {
              els.current[i] = el;
            }}
            type="button"
            onClick={() => hop(i)}
            aria-label={`Panda in a ${r.colorName} scarf: tap to make it hop`}
            data-state="idle"
            data-dir="1"
            className={cn(
              "bp-roamer absolute left-0 cursor-pointer rounded-2xl opacity-0 outline-none will-change-transform focus-visible:ring-3 focus-visible:ring-ring/50",
              r.lane === 0 ? "bottom-[0.9rem] z-20 w-[4.6rem] sm:w-28" : "bottom-[2.4rem] z-0 w-[3.8rem] sm:w-[5.6rem]",
              !r.phone && "hidden sm:block",
            )}
          >
            <span className="bp-roamer-hop block">
              <span className="bp-roamer-flip">
                <PandaFigure scarf={r.scarf} prop={r.prop} />
              </span>
            </span>
            <span aria-hidden="true" className="bp-roamer-heart pointer-events-none absolute -top-2 left-1/2 text-lg text-highlight opacity-0">
              ♥
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
