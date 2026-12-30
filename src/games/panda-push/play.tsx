"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { RotateCcw, Undo2 } from "lucide-react";
import { ArcadeHeader, Overlay, Stat, soloRecord } from "@/components/game/arcade-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { Basket, Mat, Panda } from "./art";
import { LEVELS, levelAt, newGame, pathTo, solved, starsFor, step, type Dir, type Game } from "./engine";

export const SLUG = "panda-push";
export const bestKey = (level: number) => `${SLUG}-${level}`;
const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("tracking-tight", className)} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? "text-[var(--pp-gold)]" : "text-muted-foreground/40"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

export function PandaPushPlay() {
  const params = useSearchParams();
  const n = Number(params.get("level"));
  const level = Number.isInteger(n) && n >= 1 && n <= LEVELS.length ? n : 1;
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestTimes)[bestKey(level)];
  const L = levelAt(level);

  const [game, setGame] = useState<Game>(() => newGame(level));
  const history = useRef<Game[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [result, setResult] = useState<{ moves: number; stars: number; best: boolean } | null>(null);
  const gameRef = useRef(game);
  const walking = useRef<number | null>(null);
  const startedAt = useRef(0);

  const stopWalk = () => {
    if (walking.current !== null) window.clearInterval(walking.current);
    walking.current = null;
  };
  const start = useCallback(() => {
    stopWalk();
    const g = newGame(level);
    gameRef.current = g;
    setGame(g);
    history.current = [];
    setCanUndo(false);
    setResult(null);
    startedAt.current = Date.now();
  }, [level]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new level from the URL starts fresh
    start();
    return stopWalk;
  }, [start]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __pandaPush?: () => Game }).__pandaPush = () => gameRef.current;
  }, []);

  const finish = useCallback(
    (g: Game) => {
      const stars = starsFor(g.level, g.moves);
      const isBest = settings.recordBestTime(bestKey(g.level), g.moves);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({ id: newRecordId(), ...soloRecord(SLUG, me, startedAt.current, `Level ${g.level} · ${g.moves} moves · ${stars} ${stars === 1 ? "star" : "stars"}`, g.moves) });
      playSound("win");
      celebrate(["#f2c14e", "#7fc06a"]);
      window.setTimeout(() => setResult({ moves: g.moves, stars, best: isBest }), 450);
    },
    [record, session],
  );

  const go = useCallback(
    (dir: Dir): boolean => {
      const g = gameRef.current;
      if (solved(g)) return false;
      const r = step(g, dir);
      if (r.game === g) return false;
      gameRef.current = r.game;
      setGame(r.game);
      if (r.game.moves === g.moves) return false;
      history.current = [...history.current.slice(-499), g];
      setCanUndo(true);
      if (r.pushed !== null) {
        const onMat = L.goals.includes(r.game.boxes[r.pushed]);
        playSound(onMat ? "clink" : "move");
      } else playSound("tap");
      if (solved(r.game)) {
        stopWalk();
        finish(r.game);
      }
      return true;
    },
    [L, finish],
  );

  const undo = useCallback(() => {
    stopWalk();
    const h = history.current;
    if (!h.length || solved(gameRef.current)) return;
    const prev = h[h.length - 1];
    history.current = h.slice(0, -1);
    gameRef.current = prev;
    setGame(prev);
    setCanUndo(h.length > 1);
    playSound("swish");
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const d = KEYS[e.code];
      if (d) {
        e.preventDefault();
        stopWalk();
        go(d);
      } else if (e.code === "KeyZ" || e.code === "KeyU" || e.code === "Backspace") {
        e.preventDefault();
        undo();
      } else if (e.code === "KeyR") {
        e.preventDefault();
        start();
      }
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [go, start, undo]);

  // Tap a cell: walk there, or push a basket the panda stands next to.
  const tapCell = (i: number) => {
    stopWalk();
    const g = gameRef.current;
    const px = g.player % L.w;
    const py = Math.floor(g.player / L.w);
    const x = i % L.w;
    const y = Math.floor(i / L.w);
    if (g.boxes.includes(i)) {
      if (Math.abs(px - x) + Math.abs(py - y) === 1) go(x > px ? "right" : x < px ? "left" : y > py ? "down" : "up");
      return;
    }
    const path = pathTo(g, i);
    if (!path?.length) return;
    let k = 0;
    walking.current = window.setInterval(() => {
      if (k >= path.length || !go(path[k++])) stopWalk();
    }, 95);
  };

  // Swipe on the garden for one step.
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onUp = (e: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    e.preventDefault();
    stopWalk();
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const pos = (i: number) => ({ "--x": i % L.w, "--y": Math.floor(i / L.w) }) as CSSProperties;
  const onMats = game.boxes.filter((b) => L.goals.includes(b)).length;
  const def = LEVELS[level - 1];
  const live = starsFor(level, Math.max(game.moves, 1));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mx-auto w-full max-w-[34rem]">
        <ArcadeHeader slug={SLUG} name="Panda Push" phase="playing">
          <Stat label={`Level ${level}`} value={String(game.moves)} big />
          <Stat label="Par" value={String(def.par)} />
        </ArcadeHeader>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">{def.name}</strong> · baskets home {onMats} of {L.goals.length}
            {best !== undefined && <> · best {best} moves</>}
          </p>
          <div className="flex items-center gap-2">
            <Stars n={game.moves === 0 ? 3 : live} className="text-lg" />
            <Button variant="outline" size="icon-lg" aria-label="Undo" disabled={!canUndo || !!result} onClick={undo}>
              <Undo2 aria-hidden="true" />
            </Button>
            <Button variant="outline" size="icon-lg" aria-label="Restart Level" onClick={start}>
              <RotateCcw aria-hidden="true" />
            </Button>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {result ? `Level solved in ${result.moves} moves, ${result.stars} stars.` : `${onMats} of ${L.goals.length} baskets on mats, ${game.moves} moves.`}
        </p>
        <div className="relative rounded-[1.6rem] bg-[var(--pp-ground)] p-3 shadow-clay">
          <div
            className="bp-pp-board relative mx-auto touch-none select-none"
            style={{ "--w": L.w, "--h": L.h, aspectRatio: `${L.w} / ${L.h}`, maxHeight: "min(70svh, 34rem)" } as CSSProperties}
            role="grid"
            aria-label="Garden. Arrow keys or swipes move the panda; tap a spot to walk there; tap a basket next to the panda to push it."
            onPointerDown={onDown}
            onPointerUp={onUp}
            onPointerCancel={() => (swipe.current = null)}
          >
            {L.walls.map((w, i) =>
              w ? (
                <div key={`w${i}`} className="bp-pp-cell bp-pp-wall" style={pos(i)} aria-hidden="true" />
              ) : L.inside[i] ? (
                <button key={`f${i}`} type="button" tabIndex={-1} className="bp-pp-cell bp-pp-floor" style={pos(i)} aria-label={`Walk to row ${Math.floor(i / L.w) + 1}, column ${(i % L.w) + 1}`} onClick={() => tapCell(i)} />
              ) : null,
            )}
            {L.goals.map((gi) => (
              <div key={`m${gi}`} className="bp-pp-cell pointer-events-none" style={pos(gi)} aria-hidden="true">
                <Mat />
              </div>
            ))}
            {game.boxes.map((b, k) => (
              <button
                key={`b${k}`}
                type="button"
                tabIndex={-1}
                className="bp-pp-cell bp-pp-piece"
                data-home={L.goals.includes(b) ? "" : undefined}
                style={pos(b)}
                aria-label={`Basket${L.goals.includes(b) ? " on a mat" : ""}, row ${Math.floor(b / L.w) + 1}, column ${(b % L.w) + 1}`}
                onClick={() => tapCell(b)}
              >
                <Basket home={L.goals.includes(b)} />
              </button>
            ))}
            <div className="bp-pp-cell bp-pp-piece bp-pp-panda pointer-events-none" style={pos(game.player)} aria-hidden="true">
              <Panda facing={game.facing} />
            </div>
          </div>
          {result && (
            <Overlay className="z-10 rounded-[1.6rem]">
              <p className="bp-pixel text-sm text-muted-foreground">Level {level} solved</p>
              <Stars n={result.stars} className="text-5xl" />
              <p className="bp-display text-5xl tabular-nums">{result.moves} moves</p>
              {result.best ? (
                <p className="rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">Fewest moves on this level</p>
              ) : (
                <p className="text-sm text-muted-foreground">Par is {def.par}.</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                {level < LEVELS.length && (
                  <Link href={`/play/${SLUG}?level=${level + 1}`} className={buttonVariants({ size: "lg" })} autoFocus>
                    Next Level
                  </Link>
                )}
                <Button size="lg" variant={level < LEVELS.length ? "outline" : "default"} onClick={start} autoFocus={level === LEVELS.length}>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href={`/games/${SLUG}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  All Levels
                </Link>
              </div>
            </Overlay>
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">Arrow keys or W A S D move · Z undoes · R restarts · or click a spot to walk there</span>
          <span className="hidden pointer-coarse:inline">Swipe to step, or tap a spot to walk there and a basket to push it</span>
        </p>
      </div>
    </div>
  );
}
