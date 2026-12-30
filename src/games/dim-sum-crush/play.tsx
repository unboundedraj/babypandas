"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { ArcadeHeader, Overlay, Stat, soloRecord } from "@/components/game/arcade-ui";
import { Button, buttonVariants } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { Piece } from "./art";
import { KINDS, LEVELS, SIZE, adjacent, findMove, newGame, starsFor, swap, type Board, type Game, type Tile } from "./engine";

export const SLUG = "dim-sum-crush";
export const starKey = (level: number) => `${SLUG}-${level}`;
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const STEP_MS = 260;

export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("tracking-tight", className)} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? "text-[var(--dc-gold)]" : "text-muted-foreground/40"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

const nameOf = (t: Tile) => (t.special === "rainbow" ? "Rainbow mooncake" : `${KINDS[t.kind]}${t.special === "row" ? ", striped across" : t.special === "col" ? ", striped down" : t.special === "bomb" ? ", firecracker" : ""}`);

export function DimSumCrushPlay() {
  const params = useSearchParams();
  const n = Number(params.get("level"));
  const level = Number.isInteger(n) && n >= 1 && n <= LEVELS.length ? n : 1;
  const record = useRecordGame();
  const { data: session } = useSession();
  const reduced = usePrefersReducedMotion();

  const [game, setGame] = useState<Game | null>(null);
  const [board, setBoard] = useState<Board>([]);
  const [ghosts, setGhosts] = useState<{ tile: Tile; at: number }[]>([]);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [sel, setSel] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [bad, setBad] = useState<[number, number] | null>(null);
  const [hint, setHint] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [chain, setChain] = useState<{ n: number; key: number } | null>(null);
  const [result, setResult] = useState<{ stars: number; score: number; won: boolean; best: boolean } | null>(null);
  const gameRef = useRef<Game | null>(null);
  const startedAt = useRef(0);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const start = useCallback(() => {
    clearTimers();
    const g = newGame(level, newSeed());
    gameRef.current = g;
    setGame(g);
    setBoard(g.board);
    setGhosts([]);
    setFresh(new Set());
    setSel(null);
    setBad(null);
    setHint(null);
    setBusy(false);
    setChain(null);
    setResult(null);
    startedAt.current = Date.now();
  }, [level]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first board is dealt in the browser
    start();
    return clearTimers;
  }, [start]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __dimSum?: { get: () => Game | null; move: () => [number, number] | null } }).__dimSum = { get: () => gameRef.current, move: () => (gameRef.current ? findMove(gameRef.current.board) : null) };
  }, []);

  const finish = useCallback(
    (g: Game) => {
      const stars = starsFor(g.level, g.score);
      const prev = settings.bestScores.get()[starKey(g.level)] ?? 0;
      if (stars > prev) settings.bestScores.set((all) => ({ ...all, [starKey(g.level)]: stars }));
      const scoreKey = `${starKey(g.level)}-score`;
      const isBest = settings.recordBestScore(scoreKey, g.score);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({ id: newRecordId(), ...soloRecord(SLUG, me, startedAt.current, `Level ${g.level} · ${stars} ${stars === 1 ? "star" : "stars"} · ${g.score.toLocaleString("en-US")} points`, LEVELS[g.level - 1].moves) });
      if (g.phase === "won") {
        playSound("win");
        celebrate(["#f2c14e", "#e86a5a"]);
      } else playSound("lose");
      setResult({ stars, score: g.score, won: g.phase === "won", best: isBest });
    },
    [record, session],
  );

  const trySwap = useCallback(
    (a: number, b: number) => {
      const g = gameRef.current;
      if (!g || busy || g.phase !== "play" || !adjacent(a, b)) return;
      setSel(null);
      setHint(null);
      const r = swap(g, a, b);
      const swapped = g.board.slice();
      [swapped[a], swapped[b]] = [swapped[b], swapped[a]];
      if (!r.ok) {
        playSound("bonk");
        if (reduced) {
          setBad([a, b]);
          later(() => setBad(null), 300);
          return;
        }
        setBusy(true);
        setBoard(swapped);
        later(() => {
          setBoard(g.board);
          setBad([a, b]);
        }, 170);
        later(() => {
          setBad(null);
          setBusy(false);
        }, 470);
        return;
      }
      setBusy(true);
      gameRef.current = r.game;
      setBoard(swapped);
      playSound("swish");
      const step = reduced ? 120 : STEP_MS;
      const t0 = reduced ? 0 : 160;
      let known = new Set(swapped.map((t) => t!.id));
      r.frames.forEach((f, i) => {
        later(() => {
          const ids = new Set(f.board.map((t) => t!.id));
          setFresh(new Set([...ids].filter((id) => !known.has(id))));
          known = ids;
          setGhosts(f.cleared);
          setBoard(f.board);
          if (f.cleared.length) playSound(i === 0 ? "pop" : "power");
          if (i >= 1 && f.cleared.length) setChain({ n: i + 1, key: Date.now() });
          if (i === 0) setGame({ ...r.game, score: g.score + f.points });
          else setGame((cur) => (cur ? { ...cur, score: cur.score + f.points } : cur));
        }, t0 + i * step);
      });
      later(
        () => {
          setGhosts([]);
          setFresh(new Set());
          setGame(r.game);
          setBusy(false);
          setChain(null);
          if (r.game.phase !== "play") finish(r.game);
        },
        t0 + r.frames.length * step + 60,
      );
    },
    [busy, finish, reduced],
  );

  // A hint wiggles after a few idle seconds.
  useEffect(() => {
    if (busy || !game || game.phase !== "play" || hint) return;
    const id = window.setTimeout(() => setHint(findMove(gameRef.current!.board)), 6000);
    return () => window.clearTimeout(id);
  }, [busy, game, hint, sel]);

  const tap = (i: number) => {
    setCursor(i);
    if (busy) return;
    if (sel === null) setSel(i);
    else if (sel === i) setSel(null);
    else if (adjacent(sel, i)) trySwap(sel, i);
    else setSel(i);
  };

  // Drag from a tile toward a neighbour.
  const drag = useRef<{ i: number; x: number; y: number; id: number } | null>(null);
  const onDown = (i: number) => (e: React.PointerEvent) => {
    drag.current = { i, x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const cell = (e.currentTarget as HTMLElement).getBoundingClientRect().width / SIZE;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.35) return;
    drag.current = null;
    const [r, c] = [Math.floor(d.i / SIZE), d.i % SIZE];
    const to = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? (c < SIZE - 1 ? d.i + 1 : -1) : c > 0 ? d.i - 1 : -1) : dy > 0 ? (r < SIZE - 1 ? d.i + SIZE : -1) : r > 0 ? d.i - SIZE : -1;
    if (to >= 0) trySwap(d.i, to);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const dirs: Record<string, number> = { ArrowUp: -SIZE, ArrowDown: SIZE, ArrowLeft: -1, ArrowRight: 1 };
    if (e.key in dirs) {
      e.preventDefault();
      const d = dirs[e.key];
      const to = cursor + d;
      const ok = to >= 0 && to < SIZE * SIZE && adjacent(cursor, to);
      if (!ok) return;
      if (sel === cursor) trySwap(cursor, to);
      setCursor(to);
      (e.currentTarget.querySelector(`[data-cell="${to}"]`) as HTMLElement | null)?.focus();
    } else if (e.key === "Escape") setSel(null);
  };

  if (!game) return <div className="mx-auto min-h-[70svh] w-full max-w-6xl px-4 py-5" aria-busy="true" />;
  const lv = LEVELS[level - 1];
  const stars = starsFor(level, game.score);
  const pos = (at: number) => ({ "--r": Math.floor(at / SIZE), "--c": at % SIZE }) as CSSProperties;
  const progress = Math.min(1, game.score / (lv.target * 2));
  const isBad = (at: number) => bad?.includes(at);
  const isHint = (at: number) => hint?.includes(at);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mx-auto w-full max-w-[34rem]">
        <ArcadeHeader slug={SLUG} name="Dim Sum Crush" phase="playing">
          <Stat label={`Level ${level}`} value={game.score.toLocaleString("en-US")} big />
          <Stat label="Moves" value={String(game.moves)} />
        </ArcadeHeader>
        <div className="mb-3 flex items-center gap-3">
          <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Score toward three stars" aria-valuemin={0} aria-valuemax={lv.target * 2} aria-valuenow={game.score}>
            <div className="h-full rounded-full bg-[var(--dc-gold)] transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
            {[0.5, 0.75].map((m) => (
              <span key={m} className="absolute top-0 h-full w-0.5 bg-foreground/30" style={{ left: `${m * 100}%` }} aria-hidden="true" />
            ))}
          </div>
          <Stars n={stars} className="text-lg" />
          <Button variant="outline" size="icon-lg" aria-label="Restart Level" onClick={start}>
            <RotateCcw aria-hidden="true" />
          </Button>
        </div>
        <p className="mb-2 text-sm text-muted-foreground">
          Target <strong className="tabular-nums text-foreground">{lv.target.toLocaleString("en-US")}</strong> for one star, {(lv.target * 1.5).toLocaleString("en-US")} for two, {(lv.target * 2).toLocaleString("en-US")} for three.
        </p>
        <p className="sr-only" aria-live="polite">
          {result ? `Level over. ${result.score} points, ${result.stars} stars.` : `${game.score} points, ${game.moves} moves left.`}
        </p>
        <div
          className="bp-dc-board relative aspect-square w-full touch-none select-none rounded-[1.6rem] shadow-clay"
          role="grid"
          aria-label="Steamer of dim sum. Pick a piece, then a neighbour to swap them, or drag a piece. Arrow keys move; Space picks; an arrow then swaps."
          onPointerMove={onMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={onKey}
        >
          <div className="bp-dc-grid" aria-hidden="true" />
          {ghosts.map(({ tile, at }) => (
            <div key={`g${tile.id}`} className="bp-dc-tile" data-ghost="" style={pos(at)} aria-hidden="true">
              <div className="bp-dc-face">
                <Piece kind={tile.kind} special={tile.special} />
              </div>
            </div>
          ))}
          {board.map((t, at) =>
            t ? (
              <button
                key={t.id}
                type="button"
                data-cell={at}
                tabIndex={at === cursor ? 0 : -1}
                className="bp-dc-tile outline-none"
                style={pos(at)}
                data-sel={sel === at ? "" : undefined}
                data-fresh={fresh.has(t.id) ? "" : undefined}
                data-bad={isBad(at) ? "" : undefined}
                data-hint={isHint(at) ? "" : undefined}
                aria-label={`${nameOf(t)}, row ${Math.floor(at / SIZE) + 1}, column ${(at % SIZE) + 1}${sel === at ? ", picked" : ""}`}
                onPointerDown={onDown(at)}
                onClick={() => tap(at)}
                onFocus={() => setCursor(at)}
              >
                <span className="bp-dc-face">
                  <Piece kind={t.kind} special={t.special} />
                </span>
              </button>
            ) : null,
          )}
          {chain && (
            <p key={chain.key} className="bp-dc-chain pointer-events-none absolute inset-x-0 top-[42%] text-center" aria-hidden="true">
              Chain ×{chain.n}
            </p>
          )}
          {result && (
            <Overlay className="z-10 rounded-[1.6rem]">
              <p className="bp-pixel text-sm text-muted-foreground">{result.won ? `Level ${level} cleared` : "Out of moves"}</p>
              <Stars n={result.stars} className="text-5xl" />
              <p className="bp-display text-5xl tabular-nums">{result.score.toLocaleString("en-US")}</p>
              {result.best && <p className="rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">Best score on this level</p>}
              {!result.won && <p className="text-sm text-muted-foreground">You needed {lv.target.toLocaleString("en-US")}.</p>}
              <div className="flex flex-wrap justify-center gap-2">
                {result.won && level < LEVELS.length ? (
                  <Link href={`/play/${SLUG}?level=${level + 1}`} className={buttonVariants({ size: "lg" })} autoFocus>
                    Next Level
                  </Link>
                ) : null}
                <Button size="lg" variant={result.won && level < LEVELS.length ? "outline" : "default"} onClick={start} autoFocus={!result.won || level === LEVELS.length}>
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
          Swap neighbours to line up three or more · four makes a striped piece, an L or T a firecracker, five a rainbow mooncake
        </p>
      </div>
    </div>
  );
}
