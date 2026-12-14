"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Eye, ImageIcon, RotateCcw, Timer, Trophy } from "lucide-react";
import { formatDuration } from "@/components/account/stats-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { AREA, BOARD, cellSize, createPuzzle, dropPiece, elapsed, isPieceCount, placedCount, tabSize, type JigsawState, type PieceCount, type Point } from "./engine";
import { PICTURES, UPLOAD_ID, UPLOAD_STORAGE_KEY, pictureById } from "./pictures";
import { cutPieces, loadPicture } from "./render";

const AREA_W = AREA.x1 - AREA.x0;
const AREA_H = AREA.y1 - AREA.y0;
const ME = "me";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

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

function Clock({ state }: { state: JigsawState }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.startedAt === null || state.finishedAt !== null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.startedAt, state.finishedAt]);
  return <span className="tabular-nums">{formatDuration(elapsed(state, now))}</span>;
}

interface PieceProps {
  i: number;
  url: string;
  x: number;
  y: number;
  z: number;
  placed: boolean;
  selected: boolean;
  scale: number;
  w: number;
  h: number;
  t: number;
  onPointerDown(i: number, e: React.PointerEvent<HTMLButtonElement>): void;
  onPointerMove(e: React.PointerEvent<HTMLButtonElement>): void;
  onPointerUp(e: React.PointerEvent<HTMLButtonElement>): void;
  onClick(i: number, e: React.MouseEvent<HTMLButtonElement>): void;
  onKeyDown(i: number, e: React.KeyboardEvent<HTMLButtonElement>): void;
}

const Piece = memo(function Piece({ i, url, x, y, z, placed, selected, scale, w, h, t, ...handlers }: PieceProps) {
  return (
    <button
      type="button"
      aria-label={placed ? `Piece ${i + 1}, placed` : `Piece ${i + 1}${selected ? ", selected" : ""}`}
      aria-disabled={placed || undefined}
      tabIndex={placed ? -1 : 0}
      onPointerDown={(e) => handlers.onPointerDown(i, e)}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerUp}
      onClick={(e) => handlers.onClick(i, e)}
      onKeyDown={(e) => handlers.onKeyDown(i, e)}
      className={cn(
        "absolute top-0 left-0 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/70",
        placed ? "pointer-events-none" : "cursor-grab touch-none active:cursor-grabbing",
        selected && "ring-4 ring-primary ring-offset-2 ring-offset-transparent",
      )}
      style={{
        width: (w + 2 * t) * scale,
        height: (h + 2 * t) * scale,
        transform: `translate(${(x - t - AREA.x0) * scale}px, ${(y - t - AREA.y0) * scale}px)`,
        zIndex: placed ? 1 : z,
        filter: placed ? undefined : "drop-shadow(0 3px 4px rgb(0 0 0 / 0.25))",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" draggable={false} className={cn("pointer-events-none size-full select-none", placed && "bp-snap")} />
    </button>
  );
});

function Puzzle({ imgId, pieces, ghost }: { imgId: string; pieces: PieceCount; ghost: boolean }) {
  const source = useSource(imgId);
  const record = useRecordGame();
  const { data: session } = useSession();
  const [state, setState] = useState<JigsawState>(() => createPuzzle(pieces, newSeed()));
  const [urls, setUrls] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [z, setZ] = useState<number[]>(() => Array(pieces).fill(10));
  const [drag, setDrag] = useState<{ i: number; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [finish, setFinish] = useState<{ ms: number; best: boolean } | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  const dragRef = useRef<{ i: number; pointerId: number; sx: number; sy: number; origin: Point; moved: boolean } | null>(null);
  /** Ignore the click that follows a drag (only briefly, in case that click never comes). */
  const suppressClickUntil = useRef(0);
  const zTop = useRef(10);

  const { w, h } = cellSize(state);
  const t = tabSize(state);
  const pictureName = imgId === UPLOAD_ID ? "Your picture" : (pictureById(imgId) ?? PICTURES[0]).name;

  // Cut the picture into pieces (again after a restart, since the shapes change).
  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    let made: string[] = [];
    loadPicture(source)
      .then((canvas) => cutPieces(canvas, state))
      .then((list) => {
        made = list;
        if (cancelled) list.forEach((u) => URL.revokeObjectURL(u));
        else setUrls(list);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // Only the shapes matter (seed and size), not piece positions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, state.seed, state.pieces]);

  // Scale board units to the available width.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / AREA_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [urls]);

  const commit = useCallback(
    (next: JigsawState, i: number) => {
      const prev = stateRef.current;
      stateRef.current = next;
      setState(next);
      if (next === prev) return;
      const wasPlaced = prev.placedBy[i] === null && next.placedBy[i] !== null;
      if (wasPlaced) {
        playSound("move");
        setSelected(null);
        setAnnounce(`Piece placed. ${placedCount(next)} of ${next.pieces}.`);
      }
      if (next.finishedAt !== null && prev.finishedAt === null) {
        const ms = elapsed(next, next.finishedAt);
        const best = settings.recordPuzzleTime(String(next.pieces), ms);
        setFinish({ ms, best });
        playSound("win");
        if (!motionReducedNow()) {
          void import("canvas-confetti").then(({ default: confetti }) => {
            const base = { particleCount: 90, spread: 75, startVelocity: 46, ticks: 190, colors: ["#2f6bea", "#e0468f", "#2fb39a", "#f0a23b", "#ffffff"], zIndex: 70 };
            confetti({ ...base, origin: { x: 0.2, y: 0.7 }, angle: 60 });
            confetti({ ...base, origin: { x: 0.8, y: 0.7 }, angle: 120 });
          });
        }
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

  const bringToFront = useCallback((i: number) => {
    zTop.current += 1;
    const top = zTop.current;
    setZ((prev) => {
      const next = prev.slice();
      next[i] = top;
      return next;
    });
  }, []);

  const onPointerDown = useCallback(
    (i: number, e: React.PointerEvent<HTMLButtonElement>) => {
      if (stateRef.current.placedBy[i] !== null || e.button > 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { i, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, origin: stateRef.current.pos[i], moved: false };
      bringToFront(i);
    },
    [bringToFront],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) playSound("tap");
      d.moved = true;
      setDrag({ i: d.i, x: d.origin.x + dx / scale, y: d.origin.y + dy / scale });
    },
    [scale],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      dragRef.current = null;
      setDrag(null);
      if (!d.moved || e.type === "pointercancel") return;
      suppressClickUntil.current = performance.now() + 250;
      drop(d.i, { x: d.origin.x + (e.clientX - d.sx) / scale, y: d.origin.y + (e.clientY - d.sy) / scale });
    },
    [drop, scale],
  );

  // A click without dragging selects the piece (tap, then tap where it goes).
  const onPieceClick = useCallback((i: number, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (performance.now() < suppressClickUntil.current) return;
    setSelected((s) => (s === i ? null : i));
  }, []);

  const onPieceKey = useCallback(
    (i: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
      const step = e.shiftKey ? null : 6;
      const s = stateRef.current;
      const { w: cw, h: ch } = cellSize(s);
      const delta: Record<string, Point> = {
        ArrowLeft: { x: -(step ?? cw), y: 0 },
        ArrowRight: { x: step ?? cw, y: 0 },
        ArrowUp: { x: 0, y: -(step ?? ch) },
        ArrowDown: { x: 0, y: step ?? ch },
      };
      const d = delta[e.key];
      if (!d) return;
      e.preventDefault();
      bringToFront(i);
      drop(i, { x: s.pos[i].x + d.x, y: s.pos[i].y + d.y });
    },
    [bringToFront, drop],
  );

  function onAreaClick(e: React.MouseEvent<HTMLDivElement>) {
    if (selected === null || !areaRef.current) return;
    const rect = areaRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale + AREA.x0 - w / 2;
    const y = (e.clientY - rect.top) / scale + AREA.y0 - h / 2;
    bringToFront(selected);
    drop(selected, { x, y });
  }

  function restart() {
    const fresh = createPuzzle(pieces, newSeed());
    stateRef.current = fresh;
    setState(fresh);
    setUrls(null);
    setSelected(null);
    setFinish(null);
    setZ(Array(pieces).fill(10));
  }

  const placed = placedCount(state);
  const boardStyle = useMemo(
    () => ({ left: -AREA.x0 * scale, top: -AREA.y0 * scale, width: BOARD.w * scale, height: BOARD.h * scale }),
    [scale],
  );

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
            onPointerDown={() => setPeek(true)}
            onPointerUp={() => setPeek(false)}
            onPointerLeave={() => setPeek(false)}
            onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setPeek(true)}
            onKeyUp={() => setPeek(false)}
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

      <div className="mx-auto" style={{ maxWidth: `min(100%, calc((100svh - 13rem) * ${AREA_W / AREA_H}))` }}>
        <div
          ref={areaRef}
          onClick={onAreaClick}
          className="relative w-full touch-pan-y overflow-hidden rounded-[2rem] border border-border bg-muted/50 shadow-clay select-none"
          style={{ aspectRatio: `${AREA_W} / ${AREA_H}` }}
        >
          {/* the box */}
          <div className="absolute rounded-lg border-2 border-dashed border-foreground/25 bg-card" style={boardStyle}>
            {ghost && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={source ?? undefined} alt="" className="size-full rounded-md object-cover opacity-20" draggable={false} />
            )}
          </div>

          {urls && source
            ? state.pos.map((p, i) => {
                const pos = drag?.i === i ? drag : p;
                return (
                  <Piece
                    key={`${state.seed}-${i}`}
                    i={i}
                    url={urls[i]}
                    x={pos.x}
                    y={pos.y}
                    z={z[i]}
                    placed={state.placedBy[i] !== null}
                    selected={selected === i}
                    scale={scale}
                    w={w}
                    h={h}
                    t={t}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onClick={onPieceClick}
                    onKeyDown={onPieceKey}
                  />
                );
              })
            : (
              <p className="absolute inset-x-0 bottom-[20%] text-center text-sm font-bold text-muted-foreground" aria-live="polite">
                Cutting the pieces…
              </p>
            )}

          {peek && source && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={source} alt="The finished picture" className="pointer-events-none absolute z-[9999] rounded-lg object-cover shadow-clay-lift" style={boardStyle} />
          )}
        </div>
      </div>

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
