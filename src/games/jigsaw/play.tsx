"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, ImageIcon, RotateCcw, Timer, Trophy } from "lucide-react";
import { formatDuration } from "@/components/account/stats-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { PuzzleBoard, peekHandlers } from "./board";
import { createPuzzle, dropPiece, elapsed, isPieceCount, placedCount, type JigsawState, type PieceCount, type Point } from "./engine";
import { PICTURES, UPLOAD_ID, UPLOAD_STORAGE_KEY, pictureById } from "./pictures";
import { usePieces } from "./use-pieces";

const ME = "me";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export function celebrate() {
  if (motionReducedNow()) return;
  void import("canvas-confetti").then(({ default: confetti }) => {
    const base = { particleCount: 90, spread: 75, startVelocity: 46, ticks: 190, colors: ["#2f6bea", "#e0468f", "#2fb39a", "#f0a23b", "#ffffff"], zIndex: 70 };
    confetti({ ...base, origin: { x: 0.2, y: 0.7 }, angle: 60 });
    confetti({ ...base, origin: { x: 0.8, y: 0.7 }, angle: 120 });
  });
}

export function JigsawPlay() {
  const params = useSearchParams();
  const raw = Number(params.get("pieces"));
  const pieces: PieceCount = isPieceCount(raw) ? raw : 35;
  const ghost = params.get("ghost") !== "0";
  const imgId = params.get("img") ?? PICTURES[0].id;
  return <Puzzle key={params.toString()} imgId={imgId} pieces={pieces} ghost={ghost} />;
}

function useSource(imgId: string) {
  // Uploaded pictures wait in sessionStorage (this tab only); built-ins are static files.
  const [source, setSource] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let value: string | null;
    if (imgId === UPLOAD_ID) {
      try {
        value = sessionStorage.getItem(UPLOAD_STORAGE_KEY);
      } catch {
        value = null;
      }
    } else value = (pictureById(imgId) ?? PICTURES[0]).src;
    const id = window.setTimeout(() => setSource(value), 0);
    return () => window.clearTimeout(id);
  }, [imgId]);
  return source;
}

export function Clock({ state }: { state: JigsawState }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.startedAt === null || state.finishedAt !== null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.startedAt, state.finishedAt]);
  return <span className="tabular-nums">{formatDuration(elapsed(state, now))}</span>;
}

function Puzzle({ imgId, pieces, ghost }: { imgId: string; pieces: PieceCount; ghost: boolean }) {
  const source = useSource(imgId);
  const record = useRecordGame();
  const { data: session } = useSession();
  const [state, setState] = useState<JigsawState>(() => createPuzzle(pieces, newSeed()));
  const { urls, failed } = usePieces(source, pieces, state.seed);
  const [peek, setPeek] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [finish, setFinish] = useState<{ ms: number; best: boolean } | null>(null);
  const stateRef = useRef(state);

  const pictureName = imgId === UPLOAD_ID ? "Your picture" : (pictureById(imgId) ?? PICTURES[0]).name;

  const commit = useCallback(
    (next: JigsawState, i: number) => {
      const prev = stateRef.current;
      stateRef.current = next;
      setState(next);
      if (next === prev) return;
      if (prev.placedBy[i] === null && next.placedBy[i] !== null) {
        playSound("move");
        setAnnounce(`Piece placed. ${placedCount(next)} of ${next.pieces}.`);
      }
      if (next.finishedAt !== null && prev.finishedAt === null) {
        const ms = elapsed(next, next.finishedAt);
        const best = settings.recordPuzzleTime(String(next.pieces), ms);
        setFinish({ ms, best });
        playSound("win");
        celebrate();
        void record({
          id: newRecordId(),
          slug: "jigsaw",
          mode: "solo",
          playedAt: Date.now(),
          players: [{ name: session?.user ? displayName(session.user) : "You" }],
          me: 0,
          result: { status: "win", winners: [0] },
          moves: next.moves,
          durationMs: ms,
          variant: `${next.pieces} pieces`,
        });
      }
    },
    [record, session],
  );

  const drop = useCallback((i: number, to: Point) => commit(dropPiece(stateRef.current, i, to, ME, Date.now()), i), [commit]);

  function restart() {
    const fresh = createPuzzle(pieces, newSeed());
    stateRef.current = fresh;
    setState(fresh);
    setFinish(null);
  }

  const placed = placedCount(state);
  if (source === null || failed) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
        <ImageIcon className="size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-heading text-2xl font-black">This picture isn&rsquo;t available</h1>
        <p className="text-muted-foreground">
          {failed ? "The picture couldn’t be opened." : "Uploaded pictures only stay in the tab you chose them in."} Pick it again to play.
        </p>
        <Link href="/games/jigsaw" className={buttonVariants({ size: "lg" })}>
          Choose a Picture
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/games/jigsaw" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Jigsaw Puzzle
        </Link>
        <h1 className="sr-only">
          Jigsaw puzzle: {pictureName}, {pieces} pieces
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-2 text-secondary-foreground">
            <Timer className="size-4" aria-hidden="true" />
            <Clock state={state} />
          </span>
          <span className="rounded-full bg-secondary px-3 py-2 text-secondary-foreground tabular-nums">
            {placed} / {pieces}
          </span>
          <Button
            variant="outline"
            className="h-10"
            aria-pressed={peek}
            {...peekHandlers(setPeek)}
          >
            <Eye aria-hidden="true" />
            Hold to Peek
          </Button>
          <Button variant="outline" className="h-10" onClick={restart}>
            <RotateCcw aria-hidden="true" />
            Restart
          </Button>
        </div>
      </div>

      <p className="mb-3 text-sm text-muted-foreground">
        Drag pieces into the box: close to the right spot, they snap in and stay. You can also tap a piece, then tap where it goes, or use the arrow keys.
      </p>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <PuzzleBoard state={state} urls={urls} source={source ?? null} ghost={ghost} peek={peek} onDrop={drop} />

      {finish && (
        <div className="bp-pop-in mx-auto mt-6 flex max-w-xl flex-col items-center gap-4 rounded-3xl border border-border bg-card p-6 text-center shadow-clay-lift">
          <Trophy className="size-8 text-player-4" aria-hidden="true" />
          <h2 className="bp-display text-4xl">Solved in {formatDuration(finish.ms)}</h2>
          <p className="text-muted-foreground">
            {pieces} pieces, {state.moves} moves.{" "}
            {finish.best ? <strong className="text-highlight">New best time for {pieces} pieces.</strong> : `Your best for ${pieces} pieces is ${formatDuration(settings.puzzleBest.get()[String(pieces)])}.`}
          </p>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Link href="/games/jigsaw" className={buttonVariants({ variant: "outline", size: "lg" })}>
              New Picture
            </Link>
            <Button size="lg" onClick={restart} ref={(el) => el?.focus({ preventScroll: true })}>
              <RotateCcw aria-hidden="true" />
              Play Again
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
