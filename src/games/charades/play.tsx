"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clapperboard, Eye, Flag, Hand, Pause, Play, RotateCcw, SkipForward, Trophy } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { classesFor, confettiHex, PLAYER_COLORS } from "@/games/colors";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import {
  createGame,
  endGame,
  getResult,
  guessed,
  missed,
  nextTurn,
  parseSettings,
  rematch,
  skip,
  startTurn,
  wordCount,
  type CharadesSettings,
  type CharadesState,
} from "./engine";
import { LIBRARY } from "./library";

const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const colorOf = (team: number) => PLAYER_COLORS[team % PLAYER_COLORS.length];
const originLabel = { bollywood: "Bollywood", hollywood: "Hollywood" } as const;

function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function CharadesPlay() {
  const params = useSearchParams();
  const { settings, teams } = parseSettings(params);
  return <Game key={params.toString()} settings={settings} teams={teams} />;
}

type Timer = { endsAt: number | null; leftMs: number };

function Game({ settings, teams }: { settings: CharadesSettings; teams: string[] }) {
  const record = useRecordGame();
  const [state, setState] = useState<CharadesState>(() => createGame(LIBRARY, teams, settings, newSeed()));
  const [timer, setTimer] = useState<Timer>({ endsAt: null, leftMs: settings.turnSeconds * 1000 });
  const [now, setNow] = useState(0);
  const startedAt = useRef<number | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useWakeLock(state.phase !== "over");

  const totalMs = settings.turnSeconds * 1000;
  const running = timer.endsAt !== null;
  const leftMs = running ? Math.max(0, timer.endsAt! - now) : timer.leftMs;
  const usedSeconds = (totalMs - leftMs) / 1000;

  const finish = useCallback(
    (next: CharadesState) => {
      setState(next);
      if (next.phase !== "over") return;
      const result = getResult(next);
      if (result.status === "playing") return;
      playSound(result.status === "win" ? "win" : "draw");
      if (result.status === "win") celebrate(result.winners.map((w) => confettiHex[colorOf(w)]));
      void record({
        id: newRecordId(),
        slug: "charades",
        mode: "local",
        playedAt: Date.now(),
        players: next.teams.map((name) => ({ name })),
        me: null,
        result,
        moves: next.log.length,
        durationMs: startedAt.current ? Date.now() - startedAt.current : undefined,
        variant: `${next.settings.origins.map((o) => originLabel[o]).join(" + ")} · ${next.log.length ? Math.max(...next.log.map((l) => l.round)) : 0} rounds`,
      });
    },
    [record],
  );

  // Tick while the timer runs; beep over the last five seconds; end the turn at zero.
  const lastBeep = useRef<number | null>(null);
  useEffect(() => {
    if (timer.endsAt === null) return;
    const endsAt = timer.endsAt;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const left = endsAt - t;
      const second = Math.ceil(left / 1000);
      if (second <= 5 && second > 0 && lastBeep.current !== second) {
        lastBeep.current = second;
        playSound("tap");
      }
      if (left <= 0) {
        setTimer({ endsAt: null, leftMs: 0 });
        playSound("draw");
        setState(missed(stateRef.current, stateRef.current.settings.turnSeconds));
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [timer.endsAt]);

  function resetTimer() {
    lastBeep.current = null;
    setTimer({ endsAt: null, leftMs: totalMs });
  }

  function begin() {
    startedAt.current ??= Date.now();
    resetTimer();
    playSound("tap");
    setState(startTurn(state));
  }

  function startClock() {
    const t = Date.now();
    setNow(t);
    setTimer({ endsAt: t + timer.leftMs, leftMs: timer.leftMs });
  }

  function pause() {
    setTimer({ endsAt: null, leftMs });
  }

  function gotIt() {
    setTimer({ endsAt: null, leftMs });
    playSound("move");
    setState(guessed(state, usedSeconds));
  }

  function giveUp() {
    setTimer({ endsAt: null, leftMs });
    playSound("draw");
    setState(missed(state, usedSeconds));
  }

  function skipFilm() {
    playSound("moveAlt");
    setState(skip(state));
  }

  function next() {
    finish(nextTurn(state));
  }

  function playAgain() {
    startedAt.current = null;
    resetTimer();
    setState(rematch(state, newSeed()));
  }

  const color = classesFor(colorOf(state.team));
  const teamName = state.teams[state.team];

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-16 sm:pt-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link href="/games/charades" className={buttonVariants({ variant: "ghost", className: "-ml-3" })}>
          <ArrowLeft aria-hidden="true" />
          Settings
        </Link>
        <span className="bp-pixel rounded-full bg-muted px-3 py-1.5 text-xs">
          {state.phase === "over" ? "Final scores" : `Round ${state.round} of ${settings.rounds}`}
        </span>
      </div>

      <Scores state={state} />

      <div className="mt-5 rounded-[2rem] border border-border bg-card p-5 shadow-clay sm:p-8">
        {state.phase === "ready" && (
          <div className="flex flex-col items-center gap-5 py-4 text-center">
            <p className={cn("bp-display text-4xl sm:text-5xl", color.text)}>{teamName}</p>
            <p className="max-w-sm text-lg text-muted-foreground">
              Choose someone to act. Give them the phone, then tap Start Turn. The film stays hidden until they hold the card.
            </p>
            <Button size="lg" onClick={begin} className="group/arrow">
              Start Turn
              <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
            </Button>
            {state.log.length > 0 && (
              <Button variant="ghost" onClick={() => finish(endGame(state))}>
                <Flag aria-hidden="true" />
                End Game Now
              </Button>
            )}
          </div>
        )}

        {state.phase === "acting" && state.current && (
          <div className="flex flex-col items-center gap-5">
            <TimerRing leftMs={leftMs} totalMs={totalMs} />
            <FilmCard key={state.current.title + state.skipsLeft} film={state.current} />
            {!running && leftMs === totalMs ? (
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
                <Button size="lg" onClick={startClock} className="sm:min-w-48">
                  <Play aria-hidden="true" />
                  Start Timer
                </Button>
                {state.skipsLeft > 0 && (
                  <Button size="lg" variant="outline" onClick={skipFilm}>
                    <SkipForward aria-hidden="true" />
                    Skip Film ({state.skipsLeft} left)
                  </Button>
                )}
              </div>
            ) : (
              <>
                <Button size="lg" onClick={gotIt} className="w-full max-w-sm">
                  <Check aria-hidden="true" />
                  Guessed It
                </Button>
                <div className="flex flex-wrap justify-center gap-2">
                  {running ? (
                    <Button variant="outline" onClick={pause}>
                      <Pause aria-hidden="true" />
                      Pause
                    </Button>
                  ) : (
                    <Button variant="outline" onClick={startClock}>
                      <Play aria-hidden="true" />
                      Resume
                    </Button>
                  )}
                  {state.skipsLeft > 0 && (
                    <Button variant="outline" onClick={skipFilm}>
                      <SkipForward aria-hidden="true" />
                      Skip ({state.skipsLeft} left)
                    </Button>
                  )}
                  <Button variant="ghost" onClick={giveUp}>
                    <Flag aria-hidden="true" />
                    Give Up
                  </Button>
                </div>
              </>
            )}
            <SignsDialog />
          </div>
        )}

        {state.phase === "result" && <TurnResult state={state} onNext={next} />}

        {state.phase === "over" && <Final state={state} onAgain={playAgain} />}
      </div>
    </div>
  );
}

function Scores({ state }: { state: CharadesState }) {
  const cols = state.teams.length === 3 ? "grid-cols-3" : state.teams.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2";
  return (
    <ul className={cn("grid gap-2", cols)} aria-label="Scores">
      {state.teams.map((name, i) => {
        const c = classesFor(colorOf(i));
        const active = state.phase !== "over" && i === state.team;
        return (
          <li
            key={i}
            aria-current={active ? "true" : undefined}
            className={cn(
              "flex min-w-0 flex-col gap-0.5 rounded-2xl border-2 bg-card px-3 py-2.5 transition-[border-color,box-shadow] duration-150 sm:px-4",
              active ? cn(c.border, "shadow-clay") : "border-transparent",
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span className={cn("size-2.5 shrink-0 rounded-full", c.bg)} aria-hidden="true" />
              <span className="truncate text-sm font-bold">{name}</span>
            </span>
            <span className="font-heading text-3xl leading-none font-black tabular-nums">
              {state.scores[i]}
              <span className="sr-only"> points</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function TimerRing({ leftMs, totalMs }: { leftMs: number; totalMs: number }) {
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const share = totalMs ? leftMs / totalMs : 0;
  const urgent = leftMs <= 10_000;
  return (
    <div className="relative size-36" role="timer" aria-label={`${clock(leftMs)} left`}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="fill-none stroke-muted" strokeWidth={10} />
        <circle
          cx="60"
          cy="60"
          r={r}
          className={cn("fill-none transition-[stroke-dashoffset] duration-200 ease-linear motion-reduce:transition-none", urgent ? "stroke-highlight" : "stroke-primary")}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - share)}
        />
      </svg>
      <span className={cn("absolute inset-0 flex items-center justify-center font-heading text-4xl font-black tabular-nums", urgent && "text-highlight")}>
        {clock(leftMs)}
      </span>
    </div>
  );
}

/** The film stays hidden until the actor holds the card (pointer, or Space/Enter held down). */
function FilmCard({ film }: { film: { title: string; year: number; origin: "bollywood" | "hollywood" } }) {
  const [shown, setShown] = useState(false);
  const words = wordCount(film.title);
  const hide = () => setShown(false);
  return (
    <button
      type="button"
      aria-label={shown ? `${film.title}, ${film.year}` : "Hold to see the film"}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setShown(true);
      }}
      onPointerUp={hide}
      onPointerCancel={hide}
      onLostPointerCapture={hide}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          setShown(true);
        }
      }}
      onKeyUp={hide}
      onBlur={hide}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "flex min-h-44 w-full touch-none flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed px-5 py-6 text-center outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring/50",
        shown ? "border-primary bg-primary/10" : "border-border bg-muted hover:border-foreground/25",
      )}
    >
      {shown ? (
        <>
          <span className="bp-display text-4xl leading-tight text-balance sm:text-5xl">{film.title}</span>
          <span className="text-sm font-bold text-muted-foreground">
            {originLabel[film.origin]} · {film.year} · {words} {words === 1 ? "word" : "words"}
          </span>
        </>
      ) : (
        <>
          <Eye className="size-7 text-muted-foreground" aria-hidden="true" />
          <span className="font-heading text-xl font-black">Hold to See the Film</span>
          <span className="text-sm text-muted-foreground">Only the actor looks. Let go to hide it.</span>
        </>
      )}
    </button>
  );
}

const SIGNS: { sign: string; how: string }[] = [
  { sign: "It's a film", how: "Crank an old movie camera beside your eye." },
  { sign: "Number of words", how: "Hold up that many fingers." },
  { sign: "Which word", how: "Hold up fingers again for the word you're acting, e.g. two for the second word." },
  { sign: "Syllables", how: "Lay fingers on your forearm, one per syllable." },
  { sign: "Sounds like", how: "Tug your earlobe, then act a word that rhymes." },
  { sign: "Short word (a, the, of)", how: "Hold your thumb and finger close together." },
  { sign: "The whole title", how: "Sweep both arms in a big circle." },
  { sign: "Close, keep going", how: "Wave the guessers on with both hands." },
  { sign: "Correct", how: "Point at the guesser and tap your nose." },
];

function SignsDialog() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" />}>
        <Hand aria-hidden="true" />
        Charades Signs
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto overscroll-contain rounded-3xl p-6 shadow-clay-lift sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-black">Charades signs</DialogTitle>
          <DialogDescription>No talking or mouthing words. These are the usual gestures.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y divide-border">
          {SIGNS.map((s) => (
            <div key={s.sign} className="grid gap-0.5 py-2.5">
              <dt className="font-bold">{s.sign}</dt>
              <dd className="text-sm text-muted-foreground">{s.how}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

function TurnResult({ state, onNext }: { state: CharadesState; onNext: () => void }) {
  const last = state.log[state.log.length - 1];
  const nextTeam = (state.team + 1) % state.teams.length;
  const lastTurn = nextTeam === state.firstTeam && state.round >= state.settings.rounds;
  const c = classesFor(colorOf(last.team));
  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center" aria-live="polite">
      <p className={cn("bp-pixel text-sm", last.guessed ? c.text : "text-muted-foreground")}>
        {last.guessed ? `+1 to ${state.teams[last.team]}` : "Not guessed"}
      </p>
      <p className="bp-display text-4xl leading-tight text-balance sm:text-5xl">{last.film.title}</p>
      <p className="text-muted-foreground">
        {originLabel[last.film.origin]} · {last.film.year}
        {" · "}
        {last.guessed ? `guessed in ${clock(last.seconds * 1000)}` : last.seconds >= state.settings.turnSeconds ? "time ran out" : "gave up"}
      </p>
      {last.skipped.length > 0 && (
        <p className="text-sm text-muted-foreground">Skipped: {last.skipped.map((m) => m.title).join(", ")}</p>
      )}
      <Button size="lg" onClick={onNext} className="group/arrow mt-2">
        {lastTurn ? (
          <>
            <Trophy aria-hidden="true" />
            See Final Scores
          </>
        ) : (
          <>
            Next: {state.teams[nextTeam]}
            <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
          </>
        )}
      </Button>
    </div>
  );
}

function Final({ state, onAgain }: { state: CharadesState; onAgain: () => void }) {
  const result = getResult(state);
  const winners = result.status === "win" ? result.winners.map((w) => state.teams[w]) : [];
  const headline =
    result.status === "draw"
      ? "It's a draw"
      : winners.length === 1
        ? `${winners[0]} wins`
        : `${winners.slice(0, -1).join(", ")} and ${winners[winners.length - 1]} share the win`;
  const ranked = state.teams.map((name, i) => ({ name, i, score: state.scores[i] })).sort((a, b) => b.score - a.score || a.i - b.i);
  return (
    <div className="flex flex-col items-center gap-5 py-2 text-center">
      <Clapperboard className="size-9 text-highlight" aria-hidden="true" />
      <h1 className="bp-display text-4xl leading-tight text-balance sm:text-5xl" aria-live="polite">
        {headline}
      </h1>
      <ol className="w-full max-w-sm divide-y divide-border text-left">
        {ranked.map((t) => {
          const films = state.log.filter((l) => l.team === t.i && l.guessed).map((l) => l.film.title);
          return (
            <li key={t.i} className="flex items-start justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className={cn("font-bold", classesFor(colorOf(t.i)).text)}>{t.name}</span>
                {films.length > 0 && <span className="block truncate text-sm text-muted-foreground">{films.join(", ")}</span>}
              </span>
              <span className="font-heading text-2xl font-black tabular-nums">{t.score}</span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="lg" onClick={onAgain}>
          <RotateCcw aria-hidden="true" />
          Play Again
        </Button>
        <Link href="/games/charades" className={buttonVariants({ size: "lg", variant: "outline" })}>
          Change Settings
        </Link>
      </div>
    </div>
  );
}
