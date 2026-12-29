"use client";

import { useEffect, useRef, useState } from "react";
import { Dices, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { playSound } from "@/lib/sound";
import { cn } from "@/lib/utils";

/** A fair whole number from 0 to n - 1 (crypto, no modulo bias). */
function fair(n: number): number {
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= max);
  return buf[0] % n;
}

/* Pip spots on a 3 × 3 grid (0..8, row by row) for each face. */
const PIPS: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Die({ value, rolling, index }: { value: number; rolling: boolean; index: number }) {
  return (
    <div
      className={cn("bp-qt-die grid size-16 grid-cols-3 grid-rows-3 gap-1 rounded-2xl p-2.5 sm:size-18", rolling && "bp-qt-die-roll")}
      style={{ animationDelay: `${index * 70}ms` }}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={cn("m-auto size-full max-h-3.5 max-w-3.5 rounded-full", PIPS[value].includes(i) ? "bp-qt-pip" : "")} />
      ))}
    </div>
  );
}

function DiceTool() {
  const reduced = usePrefersReducedMotion();
  const [count, setCount] = useState(2);
  const [values, setValues] = useState<number[]>([3, 5, 1]);
  const [rolling, setRolling] = useState(false);
  const [rolls, setRolls] = useState(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const roll = () => {
    if (rolling) return;
    const final = Array.from({ length: 3 }, () => fair(6) + 1);
    playSound("tap");
    if (reduced) {
      setValues(final);
      setRolls((r) => r + 1);
      return;
    }
    setRolling(true);
    // Flicker through faces while they tumble, then land.
    for (let i = 0; i < 6; i++) timers.current.push(window.setTimeout(() => setValues(Array.from({ length: 3 }, () => fair(6) + 1)), i * 80));
    timers.current.push(
      window.setTimeout(() => {
        setValues(final);
        setRolling(false);
        setRolls((r) => r + 1);
        playSound("pop");
      }, 560),
    );
  };
  const shown = values.slice(0, count);
  const total = shown.reduce((a, b) => a + b, 0);

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 shadow-clay sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-xl font-extrabold">Roll dice</h3>
          <p className="text-sm text-muted-foreground">For board games at the table, or to pick who goes first.</p>
        </div>
        <div role="radiogroup" aria-label="Number of dice" className="flex shrink-0 gap-1 rounded-full bg-muted p-1">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={count === n}
              aria-label={`${n} ${n === 1 ? "die" : "dice"}`}
              onClick={() => setCount(n)}
              className="inline-flex size-11 items-center justify-center rounded-full text-sm font-bold text-muted-foreground outline-none transition-[color,background-color,box-shadow] duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay"
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-24 items-center justify-center gap-3 sm:gap-4">
        {shown.map((v, i) => (
          <Die key={i} value={v} rolling={rolling} index={i} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {rolls === 0 ? (
            "Tap Roll Dice to roll."
          ) : rolling ? (
            "Rolling…"
          ) : (
            <>
              Rolled{" "}
              <strong className="text-foreground tabular-nums">{shown.join(" + ")}</strong>
              {count > 1 && (
                <>
                  {" "}= <strong className="text-lg text-foreground tabular-nums">{total}</strong>
                </>
              )}
            </>
          )}
        </p>
        <Button onClick={roll} disabled={rolling} size="lg">
          <Dices aria-hidden="true" />
          Roll Dice
        </Button>
      </div>
    </div>
  );
}

function CoinFace({ side }: { side: "heads" | "tails" }) {
  return side === "heads" ? (
    <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
      <circle cx="18" cy="19" r="7" className="fill-[var(--qt-coin-ink)]" />
      <circle cx="46" cy="19" r="7" className="fill-[var(--qt-coin-ink)]" />
      <circle cx="32" cy="35" r="18" className="fill-[var(--qt-coin-light)]" />
      <ellipse cx="24.5" cy="33" rx="4.5" ry="5.5" transform="rotate(-20 24.5 33)" className="fill-[var(--qt-coin-ink)]" />
      <ellipse cx="39.5" cy="33" rx="4.5" ry="5.5" transform="rotate(20 39.5 33)" className="fill-[var(--qt-coin-ink)]" />
      <circle cx="25.5" cy="32" r="1.4" className="fill-[var(--qt-coin-light)]" />
      <circle cx="38.5" cy="32" r="1.4" className="fill-[var(--qt-coin-light)]" />
      <ellipse cx="32" cy="42" rx="3.2" ry="2.2" className="fill-[var(--qt-coin-ink)]" />
    </svg>
  ) : (
    <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
      <rect x="28" y="10" width="8" height="44" rx="3.5" className="fill-[var(--qt-coin-ink)]" />
      <rect x="28" y="24" width="8" height="2.5" className="fill-[var(--qt-coin-light)]" />
      <rect x="28" y="39" width="8" height="2.5" className="fill-[var(--qt-coin-light)]" />
      <path d="M36 25 C44 20 50 22 54 18 C50 26 44 28 36 28 Z" className="fill-[var(--qt-coin-ink)]" />
      <path d="M28 40 C20 35 14 37 10 33 C14 41 20 43 28 43 Z" className="fill-[var(--qt-coin-ink)]" />
    </svg>
  );
}

function CoinTool() {
  const reduced = usePrefersReducedMotion();
  const [side, setSide] = useState<"heads" | "tails">("heads");
  const [spins, setSpins] = useState(0);
  const [flipping, setFlipping] = useState(false);
  const [history, setHistory] = useState<("heads" | "tails")[]>([]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const toss = () => {
    if (flipping) return;
    const next: "heads" | "tails" = fair(2) === 0 ? "heads" : "tails";
    playSound("clink");
    const done = () => {
      setFlipping(false);
      setHistory((h) => [next, ...h].slice(0, 8));
      playSound("tap");
    };
    // Whole turns plus a half turn when it lands on the other side.
    setSpins((s) => {
      const turns = s + 4 * 360;
      const atHeads = Math.round(turns / 180) % 2 === 0;
      return turns + ((next === "heads") === atHeads ? 0 : 180);
    });
    setSide(next);
    if (reduced) return done();
    setFlipping(true);
    timer.current = window.setTimeout(done, 1100);
  };
  const heads = history.filter((h) => h === "heads").length;

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 shadow-clay sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-xl font-extrabold">Toss a coin</h3>
          <p className="text-sm text-muted-foreground">Heads is the panda, tails is the bamboo.</p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setHistory([])}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>
      <div className="flex min-h-24 items-center justify-center [perspective:600px]">
        <div className={cn("bp-qt-coin relative size-20 sm:size-22", flipping && "bp-qt-coin-flip")} style={{ transform: `rotateY(${spins}deg)` }} aria-hidden="true">
          <div className="bp-qt-coin-face absolute inset-0 rounded-full p-3">
            <CoinFace side="heads" />
          </div>
          <div className="bp-qt-coin-face absolute inset-0 rounded-full p-3 [transform:rotateY(180deg)]">
            <CoinFace side="tails" />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-sm text-muted-foreground" aria-live="polite">
          {history.length === 0 ? (
            "Tap Toss Coin to flip."
          ) : flipping ? (
            "In the air…"
          ) : (
            <>
              <strong className="text-lg text-foreground">{side === "heads" ? "Heads" : "Tails"}</strong>
              {history.length > 1 && (
                <span className="block truncate tabular-nums">
                  Last {history.length}: {heads} heads, {history.length - heads} tails
                </span>
              )}
            </>
          )}
        </div>
        <Button onClick={toss} disabled={flipping} size="lg">
          Toss Coin
        </Button>
      </div>
    </div>
  );
}

/** Quick tools for games played at the table: dice and a coin. */
export function QuickTools() {
  return (
    <section aria-labelledby="quick-tools" className="space-y-3">
      <h2 id="quick-tools" className="text-sm font-bold text-muted-foreground">
        Quick tools
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        <DiceTool />
        <CoinTool />
      </div>
    </section>
  );
}
