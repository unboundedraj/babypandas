"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { ArcadeHeader, Overlay, ResultOverlay, Stat } from "@/components/game/arcade-ui";
import { Button } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { StageArt } from "./art";
import { GOAL, STAGES, move, newGame, type Dir, type Game, type Tile } from "./engine";

const SLUG = "bamboo-merge";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const KEYS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export function BambooMergePlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const [game, setGame] = useState<Game | null>(null);
  const [gone, setGone] = useState<Tile[]>([]);
  const [undo, setUndo] = useState<Game | null>(null);
  const [goalSeen, setGoalSeen] = useState(false);
  const [showGoal, setShowGoal] = useState(false);
  const [result, setResult] = useState<{ score: number; best: boolean; top: number } | null>(null);
  const startedAt = useRef(0);
  const gameRef = useRef<Game | null>(null);

  const start = useCallback(() => {
    const g = newGame(newSeed());
    setGame(g);
    gameRef.current = g;
    setGone([]);
    setUndo(null);
    setGoalSeen(false);
    setShowGoal(false);
    setResult(null);
    startedAt.current = Date.now();
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first tray is dealt in the browser
    start();
  }, [start]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __bambooMerge?: { get: () => Game | null; set: (g: Game) => void } }).__bambooMerge = { get: () => gameRef.current, set: (g) => ((gameRef.current = g), setGame(g)) };
  }, []);

  const finish = useCallback(
    (g: Game) => {
      const isBest = settings.recordBestScore(SLUG, g.score);
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "solo",
        playedAt: Date.now(),
        players: [{ name: me }],
        me: 0,
        result: { status: "win", winners: [0] },
        moves: g.moves,
        durationMs: Date.now() - startedAt.current,
        variant: `${g.score.toLocaleString("en-US")} points · ${STAGES[g.top]}`,
      });
      playSound("lose");
      window.setTimeout(() => setResult({ score: g.score, best: isBest, top: g.top }), 500);
    },
    [record, session],
  );

  const slide = useCallback(
    (dir: Dir) => {
      const g = gameRef.current;
      if (!g || g.over || showGoal) return;
      const r = move(g, dir);
      if (!r.moved) return;
      setUndo(g);
      gameRef.current = r.game;
      setGame(r.game);
      setGone(r.gone);
      const merged = r.game.tiles.filter((t) => t.merged);
      if (merged.length) playSound(Math.max(...merged.map((t) => t.level)) >= 8 ? "power" : "pop");
      else playSound("swish");
      if (r.game.won && !goalSeen) {
        setGoalSeen(true);
        setShowGoal(true);
        playSound("win");
        celebrate(["#7fc06a", "#f2c14e"]);
      }
      if (r.game.over) finish(r.game);
    },
    [finish, goalSeen, showGoal],
  );
  // Absorbed tiles slide in, then go.
  useEffect(() => {
    if (!gone.length) return;
    const id = window.setTimeout(() => setGone([]), 140);
    return () => window.clearTimeout(id);
  }, [gone]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const d = KEYS[e.code];
      if (!d) return;
      e.preventDefault();
      slide(d);
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [slide]);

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
    slide(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  if (!game) return <div className="mx-auto min-h-[70svh] w-full max-w-6xl px-4 py-5" aria-busy="true" />;
  const pos = (t: Tile) => ({ "--r": t.r, "--c": t.c }) as CSSProperties;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mx-auto w-full max-w-[32rem]">
        <ArcadeHeader slug={SLUG} name="Bamboo Merge" phase="playing">
          <Stat label="Score" value={game.score.toLocaleString("en-US")} big />
          <Stat label="Best" value={Math.max(best, game.score).toLocaleString("en-US")} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {game.over ? `No more moves. ${game.score} points.` : `Top stage: ${STAGES[game.top]}.`}
        </p>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Top stage: <strong className="text-foreground">{STAGES[game.top]}</strong>
            {game.top < GOAL && <> · goal: {STAGES[GOAL]}</>}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon-lg"
              aria-label="Undo"
              disabled={!undo || game.over}
              onClick={() => {
                if (!undo) return;
                gameRef.current = undo;
                setGame(undo);
                setUndo(null);
                setGone([]);
              }}
            >
              <Undo2 aria-hidden="true" />
            </Button>
            <Button variant="outline" size="icon-lg" aria-label="New Game" onClick={start}>
              <RotateCcw aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div
          className="bp-bm-tray relative aspect-square w-full touch-none select-none rounded-[1.6rem] shadow-clay"
          role="grid"
          aria-label="Bamboo tray. Swipe or use the arrow keys to slide the tiles."
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerCancel={() => (swipe.current = null)}
        >
          {Array.from({ length: 16 }, (_, i) => (
            <div key={i} className="bp-bm-cell" style={{ "--r": Math.floor(i / 4), "--c": i % 4 } as CSSProperties} aria-hidden="true" />
          ))}
          {gone.map((t) => (
            <div key={`g${t.id}`} className="bp-bm-tile" data-level={Math.min(t.level, 12)} style={pos(t)} aria-hidden="true">
              <div className="bp-bm-face">
                <StageArt level={t.level} />
              </div>
            </div>
          ))}
          {game.tiles.map((t) => (
            <div key={t.id} className="bp-bm-tile" data-level={Math.min(t.level, 12)} data-merged={t.merged ? "" : undefined} data-fresh={t.fresh ? "" : undefined} style={pos(t)} role="img" aria-label={STAGES[t.level]}>
              <div className="bp-bm-face">
                <StageArt level={t.level} />
                <span className="bp-bm-level">{t.level}</span>
              </div>
            </div>
          ))}
          {showGoal && (
            <Overlay className="rounded-[1.6rem]">
              <p className="bp-pixel text-sm text-muted-foreground">You grew a</p>
              <p className="bp-display text-5xl">Giant Panda</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={() => setShowGoal(false)} autoFocus>
                  Keep Going
                </Button>
                <Button size="lg" variant="outline" onClick={start}>
                  New Game
                </Button>
              </div>
            </Overlay>
          )}
          {result && (
            <ResultOverlay
              slug={SLUG}
              why={`No more moves · top stage ${STAGES[result.top]}`}
              value={result.score.toLocaleString("en-US")}
              isBest={result.best}
              bestText={`Best: ${best.toLocaleString("en-US")}`}
              onAgain={start}
            />
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">Arrow keys or W A S D slide every tile</span>
          <span className="hidden pointer-coarse:inline">Swipe on the tray to slide every tile</span>
          {" "}· two of the same stage merge into the next
        </p>
      </div>
    </div>
  );
}
