"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Flag, Shovel, RotateCcw, Trophy } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { LEVELS, LEVEL_LABEL, chord, dig, newBoard, pitsLeft, toggleFlag, type Board, type DigResult, type Level } from "./engine";

const SLUG = "bamboo-sweeper";
export const bestKey = (level: Level) => `${SLUG}-${level}`;
/** m:ss */
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
type Mode = "dig" | "mark";

export function BambooSweeperPlay() {
  const params = useSearchParams();
  const raw = params.get("level");
  const level: Level = LEVELS.includes(raw as Level) ? (raw as Level) : "easy";
  return <Game key={level} level={level} />;
}

function leafConfetti() {
  if (motionReducedNow()) return;
  void import("canvas-confetti").then(({ default: confetti }) => {
    const css = getComputedStyle(document.documentElement);
    const colors = ["--bs-leaf", "--bs-leaf-light", "--bs-mat-light", "--bs-ribbon"].map((v) => css.getPropertyValue(v).trim() || "#7fa34a");
    const base = { particleCount: 70, spread: 70, startVelocity: 42, ticks: 220, colors, disableForReducedMotion: true, scalar: 1.1 };
    confetti({ ...base, origin: { x: 0.2, y: 0.7 }, angle: 60 });
    confetti({ ...base, origin: { x: 0.8, y: 0.7 }, angle: 120 });
  });
}

function Game({ level }: { level: Level }) {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestTimes)[bestKey(level)];
  const [board, setBoard] = useState<Board | null>(null);
  const [mode, setMode] = useState<Mode>("dig");
  const [fresh, setFresh] = useState<Map<number, number>>(new Map());
  const [focus, setFocus] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ won: boolean; ms: number; best: boolean } | null>(null);
  const startedAt = useRef(0);
  const recorded = useRef(false);
  const press = useRef<{ timer: number; done: boolean } | null>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

  const start = useCallback(() => {
    const portrait = typeof matchMedia === "function" && matchMedia("(max-width: 640px)").matches;
    setBoard(newBoard(level, newSeed(), portrait));
    setFresh(new Map());
    setElapsed(0);
    setResult(null);
    setFocus(0);
    recorded.current = false;
  }, [level]);
  // The board is made in the browser only (random pits, and the phone's shape).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first board after mount
    start();
  }, [start]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development")
      (window as unknown as { __bambooSweeper?: { board: Board | null; set: (b: Board) => void } }).__bambooSweeper = { board, set: setBoard };
  }, [board]);

  // The clock runs from the first dig until the patch is cleared or lost.
  const playing = board?.status === "play";
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setElapsed(Date.now() - startedAt.current), 250);
    return () => window.clearInterval(id);
  }, [playing]);

  const finish = useCallback(
    (b: Board) => {
      if (recorded.current) return;
      recorded.current = true;
      const ms = Date.now() - startedAt.current;
      setElapsed(ms);
      const won = b.status === "won";
      const isBest = won && settings.recordBestTime(bestKey(level), ms);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: won ? [{ name: me }] : [{ name: me }, { name: "Mud pits", bot: level }],
        me: 0,
        result: { status: "win", winners: [won ? 0 : 1] },
        moves: b.moves,
        durationMs: ms,
        variant: won ? `${LEVEL_LABEL[level]} · ${clock(ms)}` : LEVEL_LABEL[level],
      });
      if (won) {
        playSound("win");
        leafConfetti();
        setResult({ won, ms, best: isBest });
      } else {
        playSound("boom");
        window.setTimeout(() => setResult({ won, ms, best: false }), 700);
      }
    },
    [level, record, session],
  );

  const apply = useCallback(
    (res: DigResult, from: number) => {
      const { board: next, opened } = res;
      if (!board || next === board) return;
      if (board.status === "ready") startedAt.current = Date.now();
      // Tiles open in a ripple outward from the dug tile.
      const fx = from % next.w;
      const fy = Math.floor(from / next.w);
      const delays = new Map<number, number>();
      for (const i of opened) delays.set(i, Math.min(520, Math.hypot((i % next.w) - fx, Math.floor(i / next.w) - fy) * 34));
      setFresh(delays);
      setBoard(next);
      if (next.status === "won" || next.status === "lost") finish(next);
      else if (opened.length) playSound(opened.length > 6 ? "swish" : "tap");
    },
    [board, finish],
  );

  const act = useCallback(
    (i: number, flagIt: boolean) => {
      if (!board || board.status === "won" || board.status === "lost") return;
      const c = board.cover[i];
      if (flagIt) {
        if (c === "open") return;
        setBoard(toggleFlag(board, i));
        playSound("pop");
        return;
      }
      if (c === "hidden") apply(dig(board, i), i);
      else if (c === "open") apply(chord(board, i), i);
    },
    [board, apply],
  );

  const move = (i: number) => {
    setFocus(i);
    cells.current[i]?.focus();
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (!board) return;
    const x = i % board.w;
    const y = Math.floor(i / board.w);
    const go: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (go[e.key]) {
      e.preventDefault();
      const nx = Math.max(0, Math.min(board.w - 1, x + go[e.key][0]));
      const ny = Math.max(0, Math.min(board.h - 1, y + go[e.key][1]));
      move(ny * board.w + nx);
    } else if (e.key === "Home") {
      e.preventDefault();
      move(y * board.w);
    } else if (e.key === "End") {
      e.preventDefault();
      move(y * board.w + board.w - 1);
    } else if (e.key === "f" || e.key === "F" || e.key === "m" || e.key === "M") {
      e.preventDefault();
      act(i, true);
    }
  };

  if (!board) return <div className="mx-auto min-h-[60svh] w-full max-w-6xl px-4 py-5" aria-busy="true" />;
  const over = board.status === "won" || board.status === "lost";
  const shown = over ? elapsed : board.status === "play" ? elapsed : 0;
  const cellSize = `clamp(30px, calc((min(100vw, 64rem) - 4.5rem) / ${board.w}), 44px)`;

  const label = (i: number) => {
    const row = Math.floor(i / board.w) + 1;
    const col = (i % board.w) + 1;
    const c = board.cover[i];
    let what = "hidden";
    if (board.status === "lost" && board.pit[i] && c !== "flag") what = i === board.boom ? "mud pit, stepped in" : "mud pit";
    else if (c === "flag") what = board.status === "lost" && !board.pit[i] ? "marker, no pit here" : "marked";
    else if (c === "open") what = board.near[i] ? `${board.near[i]} ${board.near[i] === 1 ? "pit" : "pits"} nearby` : "clear";
    return `Row ${row}, column ${col}: ${what}`;
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mx-auto w-fit max-w-full">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <Link
            href="/games/bamboo-sweeper"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Bamboo Sweeper · {LEVEL_LABEL[level]}
          </Link>
          <div className="flex items-center gap-5">
            <Stat label="Pits left" value={String(pitsLeft(board))} />
            <Stat label="Time" value={clock(shown)} big />
            <Stat label="Best" value={best ? clock(best) : "–"} />
            <Button variant="outline" size="icon-lg" onClick={start} aria-label="New Patch">
              <RotateCcw aria-hidden="true" />
            </Button>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">
          {board.status === "won" ? `Patch cleared in ${clock(elapsed)}.` : board.status === "lost" ? "You stepped in a mud pit." : ""}
        </p>

        {result && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3 shadow-clay">
            <div>
              <p className="bp-pixel text-xs text-muted-foreground">{result.won ? "Patch cleared" : "Stepped in the mud"}</p>
              <p className="text-lg font-black">
                {result.won ? (
                  <>
                    <span className="tabular-nums">{clock(result.ms)}</span> on {LEVEL_LABEL[level]}
                  </>
                ) : (
                  "Every pit is shown now. Try another patch."
                )}
              </p>
              {result.best && (
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-0.5 text-sm font-bold text-highlight-foreground">
                  <Trophy className="size-4" aria-hidden="true" />
                  New best on this device
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" onClick={start} autoFocus>
                <RotateCcw aria-hidden="true" />
                Play Again
              </Button>
              <Link href="/games/bamboo-sweeper" className={buttonVariants({ variant: "outline", size: "lg" })}>
                Back to Game
              </Link>
            </div>
          </div>
        )}

        <div className="max-w-full overflow-x-auto overscroll-x-contain pb-1">
          <div
            className="bp-bs-frame mx-auto w-fit shadow-clay"
            data-shake={board.status === "lost" ? "" : undefined}
            style={{ "--bs-cell": cellSize } as CSSProperties}
          >
            <div
              role="grid"
              aria-label={`Bamboo patch, ${board.w} by ${board.h}`}
              aria-rowcount={board.h}
              aria-colcount={board.w}
              className="bp-bs-grid"
              style={{ gridTemplateColumns: `repeat(${board.w}, var(--bs-cell))` }}
              onContextMenu={(e) => e.preventDefault()}
            >
              {Array.from({ length: board.h }, (_, y) => (
                <div role="row" key={y} className="contents">
                  {Array.from({ length: board.w }, (_, x) => {
                    const i = y * board.w + x;
                    const c = board.cover[i];
                    const lostPit = board.status === "lost" && board.pit[i] && c !== "flag";
                    const wrong = board.status === "lost" && c === "flag" && !board.pit[i];
                    const delay = fresh.get(i);
                    return (
                      <div role="gridcell" key={x} className="contents">
                        <button
                          ref={(el) => {
                            cells.current[i] = el;
                          }}
                          type="button"
                          tabIndex={i === focus ? 0 : -1}
                          aria-label={label(i)}
                          className="bp-bs-cell"
                          data-cover={lostPit ? "pit" : c}
                          data-alt={(x + y) % 2 ? "" : undefined}
                          data-n={c === "open" && !board.pit[i] ? board.near[i] : undefined}
                          data-boom={i === board.boom ? "" : undefined}
                          data-wrong={wrong ? "" : undefined}
                          data-fresh={delay !== undefined ? "" : undefined}
                          style={delay !== undefined ? ({ "--d": `${Math.round(delay)}ms` } as CSSProperties) : undefined}
                          onFocus={() => setFocus(i)}
                          onKeyDown={(e) => onKey(e, i)}
                          onPointerDown={(e) => {
                            if (e.pointerType === "mouse") return;
                            const timer = window.setTimeout(() => {
                              if (press.current) press.current.done = true;
                              act(i, true);
                              if (navigator.vibrate) navigator.vibrate(18);
                            }, 380);
                            press.current = { timer, done: false };
                          }}
                          onPointerUp={() => press.current && window.clearTimeout(press.current.timer)}
                          onPointerLeave={() => press.current && window.clearTimeout(press.current.timer)}
                          onPointerCancel={() => press.current && window.clearTimeout(press.current.timer)}
                          onClick={() => {
                            if (press.current?.done) {
                              press.current = null;
                              return;
                            }
                            press.current = null;
                            act(i, mode === "mark" && c !== "open");
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType !== "mouse") return;
                            act(i, true);
                          }}
                        >
                          {c === "open" && !board.pit[i] && board.near[i] > 0 && <span aria-hidden="true">{board.near[i]}</span>}
                          {(c === "flag" || wrong) && <Marker wrong={wrong} />}
                          {lostPit && <Mud />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mx-auto mt-4 flex max-w-sm flex-col items-center gap-2">
          <div role="radiogroup" aria-label="Tap to" className="grid w-full grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {(["dig", "mark"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay"
              >
                {m === "dig" ? <Shovel className="size-4" aria-hidden="true" /> : <Flag className="size-4" aria-hidden="true" />}
                {m === "dig" ? "Dig" : "Mark"}
              </button>
            ))}
          </div>
          <p className="text-center text-sm text-muted-foreground">
            <span className="pointer-coarse:hidden">Right-click to mark a pit · arrow keys move · Enter digs · F marks</span>
            <span className="hidden pointer-coarse:inline">Long-press a tile to mark a pit</span>
          </p>
        </div>
      </div>
    </div>
  );
}

/** A bamboo stake with a red ribbon. */
function Marker({ wrong }: { wrong?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className="bp-bs-marker" aria-hidden="true">
      <ellipse cx="16" cy="27.5" rx="7" ry="2" className="fill-black/20" />
      <rect x="13.6" y="5" width="3.6" height="23" rx="1.6" className="fill-[var(--bs-stake)]" />
      <rect x="13.6" y="13" width="3.6" height="1.4" className="fill-black/25" />
      <rect x="14.2" y="5.6" width="1.2" height="21" rx="0.6" className="fill-white/35" />
      <path className="bp-bs-ribbon fill-[var(--bs-ribbon)]" d="M17 6.5 C21 5.5 24 8 28 7 C26.5 9 27 11 28.5 12.6 C24.5 13.6 21.5 11.4 17 12.4 Z" />
      {wrong && <path d="M8 8 L24 24 M24 8 L8 24" strokeWidth="3" strokeLinecap="round" className="stroke-[var(--bs-n3)]" />}
    </svg>
  );
}

/** A mud pit with bubbles. */
function Mud() {
  return (
    <svg viewBox="0 0 32 32" className="bp-bs-mud" aria-hidden="true">
      <ellipse cx="16" cy="17" rx="12" ry="9" className="fill-[var(--bs-mud)]" />
      <ellipse cx="14" cy="15" rx="8" ry="5" className="fill-[var(--bs-mud-light)]" />
      <circle cx="11" cy="14" r="2.2" className="fill-[var(--bs-mud)]" />
      <circle cx="18.5" cy="16.5" r="1.6" className="fill-[var(--bs-mud)]" />
      <circle cx="10.4" cy="13.3" r="0.7" className="fill-white/50" />
      <circle cx="18" cy="15.9" r="0.5" className="fill-white/50" />
    </svg>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex flex-col items-start">
      <span className="bp-pixel text-[10px] text-muted-foreground">{label}</span>
      <span className={cn("font-black tabular-nums", big ? "text-2xl" : "text-lg")}>{value}</span>
    </div>
  );
}
