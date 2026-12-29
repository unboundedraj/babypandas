"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Eye, Flag, Play, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { ROUNDS, SECONDS, pointsFor, type Rounds, type Seconds, type Stroke } from "./room";
import { Sketch, Tools } from "./sketch";
import { DIFFICULTIES, DIFFICULTY_LABEL, wordChoices, type Difficulty } from "./words";

const SLUG = "panda-scribble";
type Phase = "handoff" | "choose" | "draw" | "reveal" | "over";

export function PandaScribblePlay() {
  const p = useSearchParams();
  const names = p.getAll("name").map((n) => n.trim().slice(0, 20));
  const a = names[0] || "Player 1";
  const b = names[1] || "Player 2";
  const r = Number(p.get("rounds"));
  const sec = Number(p.get("seconds"));
  const rounds: Rounds = (ROUNDS as readonly number[]).includes(r) ? (r as Rounds) : 3;
  const seconds: Seconds = (SECONDS as readonly number[]).includes(sec) ? (sec as Seconds) : 80;
  const d = p.get("difficulty") as Difficulty;
  const difficulty: Difficulty = DIFFICULTIES.includes(d) ? d : "mixed";
  return <Game key={`${a}|${b}|${rounds}|${seconds}|${difficulty}`} names={[a, b]} rounds={rounds} seconds={seconds} difficulty={difficulty} />;
}

function Game({ names, rounds, seconds, difficulty }: { names: [string, string]; rounds: Rounds; seconds: Seconds; difficulty: Difficulty }) {
  const record = useRecordGame();
  const [phase, setPhase] = useState<Phase>("handoff");
  const [turn, setTurn] = useState(0);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [choices, setChoices] = useState<string[]>([]);
  const [word, setWord] = useState("");
  const [used, setUsed] = useState<string[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [peek, setPeek] = useState(false);
  const [last, setLast] = useState<{ word: string; guessed: boolean; points: [number, number] } | null>(null);
  const startedAt = useRef(0);
  useWakeLock(phase === "draw");

  const drawer = turn % 2;
  const guesser = 1 - drawer;
  const total = rounds * 2;
  const left = Math.max(0, endsAt - now);

  const show = () => {
    setChoices(wordChoices(difficulty, Math.random, used));
    setPhase("choose");
    if (!startedAt.current) startedAt.current = Date.now();
  };
  const choose = useCallback(
    (w: string) => {
      setWord(w);
      setUsed((u) => [...u, w]);
      setStrokes([]);
      setColor(0);
      const t = Date.now();
      setNow(t);
      setEndsAt(t + seconds * 1000);
      setPhase("draw");
      playSound("tap");
    },
    [seconds],
  );
  const finishTurn = useCallback(
    (guessed: boolean) => {
      const pts: [number, number] = [0, 0];
      if (guessed) {
        const [g, d] = pointsFor(Math.max(0, endsAt - Date.now()), seconds * 1000);
        pts[guesser] = g;
        pts[drawer] = d;
        playSound("win");
      } else playSound("lose");
      setScores((s) => [s[0] + pts[0], s[1] + pts[1]]);
      setLast({ word, guessed, points: pts });
      setPhase("reveal");
    },
    [drawer, endsAt, guesser, seconds, word],
  );

  // The clock.
  useEffect(() => {
    if (phase !== "draw") return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [phase]);
  useEffect(() => {
    if (phase === "draw" && now >= endsAt && endsAt > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the turn ends when the clock runs out
      finishTurn(false);
    }
  }, [endsAt, finishTurn, now, phase]);

  const next = () => {
    const t = turn + 1;
    if (t >= total) {
      setPhase("over");
      const winners = scores[0] === scores[1] ? [0, 1] : [scores[0] > scores[1] ? 0 : 1];
      if (winners.length === 1) celebrate(["#3b82f6", "#ec4899"]);
      void record({
        id: newRecordId(),
        slug: SLUG,
        mode: "local",
        playedAt: Date.now(),
        players: [{ name: names[0] }, { name: names[1] }],
        me: 0,
        result: winners.length === 2 ? { status: "draw" } : { status: "win", winners },
        durationMs: Date.now() - startedAt.current,
        variant: `${rounds} rounds · ${DIFFICULTY_LABEL[difficulty]}`,
      });
      return;
    }
    setTurn(t);
    setPhase("handoff");
  };
  const again = () => {
    setTurn(0);
    setScores([0, 0]);
    setUsed([]);
    setLast(null);
    startedAt.current = 0;
    setPhase("handoff");
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Link href={`/games/${SLUG}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Panda Scribble
          </Link>
          <div className="flex items-center gap-4">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-2">
                <span className={cn("size-3 rounded-full", i === 0 ? "bg-player-1" : "bg-player-2")} aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="max-w-[8rem] truncate text-sm font-bold">{names[i]}</span>
                  <span className="text-xl font-black leading-none tabular-nums">{scores[i]}</span>
                </div>
              </div>
            ))}
            <span className="bp-pixel text-[10px] text-muted-foreground">
              Turn {Math.min(turn + 1, total)}/{total}
            </span>
          </div>
        </div>

        <p className="sr-only" aria-live="polite">
          {phase === "reveal" && last ? `The word was ${last.word}.` : phase === "handoff" ? `${names[drawer]} draws next.` : ""}
        </p>

        {phase === "draw" && (
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
              <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${(left / (seconds * 1000)) * 100}%` }} />
            </div>
            <span className="w-10 text-right font-black tabular-nums">{Math.ceil(left / 1000)}</span>
          </div>
        )}

        <div className="relative">
          <Sketch
            strokes={strokes}
            canDraw={phase === "draw"}
            color={color}
            label={phase === "draw" ? `${names[drawer]}'s drawing` : "Drawing pad"}
            onStart={(st) => setStrokes((s) => [...s, st])}
            onMore={(pts) => setStrokes((s) => (s.length ? [...s.slice(0, -1), { ...s[s.length - 1], p: [...s[s.length - 1].p, ...pts] }] : s))}
            className="shadow-clay"
          />
          {phase === "handoff" && (
            <Cover>
              <p className="bp-pixel text-xs text-muted-foreground">Turn {turn + 1} of {total}</p>
              <p className="bp-display text-4xl sm:text-5xl">{names[drawer]} draws</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {names[guesser]}, look away. {names[drawer]}, tap to see your three words.
              </p>
              <Button size="lg" onClick={show} autoFocus>
                <Eye aria-hidden="true" />
                Show My Words
              </Button>
            </Cover>
          )}
          {phase === "choose" && (
            <Cover>
              <p className="text-sm font-bold">Pick a word to draw</p>
              <div className="flex flex-wrap justify-center gap-2">
                {choices.map((w, i) => (
                  <Button key={w} size="lg" variant={i === 1 ? "default" : "outline"} onClick={() => choose(w)}>
                    {w}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Easy, medium, hard (left to right) in Mixed.</p>
            </Cover>
          )}
          {phase === "reveal" && last && (
            <Cover>
              <p className="bp-pixel text-xs text-muted-foreground">{last.guessed ? `${names[guesser]} got it` : "Time's up"}</p>
              <p className="bp-display text-5xl">{last.word}</p>
              {last.guessed && (
                <p className="text-sm text-muted-foreground">
                  +{last.points[guesser]} for {names[guesser]}, +{last.points[drawer]} for {names[drawer]}
                </p>
              )}
              <Button size="lg" onClick={next} autoFocus>
                <Play aria-hidden="true" />
                {turn + 1 >= total ? "See Results" : "Next Turn"}
              </Button>
            </Cover>
          )}
          {phase === "over" && (
            <Cover>
              <p className="bp-pixel text-xs text-muted-foreground">Game over</p>
              <p className="bp-display text-5xl">{scores[0] === scores[1] ? "It's a tie" : `${names[scores[0] > scores[1] ? 0 : 1]} wins`}</p>
              <p className="text-xl font-black tabular-nums">
                {scores[0]} – {scores[1]}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={again} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href={`/games/${SLUG}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Back to Game
                </Link>
              </div>
            </Cover>
          )}
        </div>

        {phase === "draw" && (
          <div className="mt-3 space-y-3">
            <Tools color={color} setColor={setColor} onUndo={() => setStrokes((s) => s.slice(0, -1))} onClear={() => setStrokes([])} />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="outline"
                size="lg"
                onPointerDown={() => setPeek(true)}
                onPointerUp={() => setPeek(false)}
                onPointerLeave={() => setPeek(false)}
                onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setPeek(true)}
                onKeyUp={() => setPeek(false)}
              >
                <Eye aria-hidden="true" />
                {peek ? word : "Hold to Peek"}
              </Button>
              <Button size="lg" onClick={() => finishTurn(true)}>
                <Check aria-hidden="true" />
                {names[guesser]} Got It
              </Button>
              <Button size="lg" variant="outline" onClick={() => finishTurn(false)}>
                <Flag aria-hidden="true" />
                Give Up
              </Button>
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {names[guesser]} guesses out loud. Tap “{names[guesser]} Got It” when they say the word.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Cover({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-background/85 p-6 text-center backdrop-blur-sm">{children}</div>;
}
