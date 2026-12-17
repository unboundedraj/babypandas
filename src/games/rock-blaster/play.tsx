"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, RotateCcw, Trophy } from "lucide-react";
import { FullscreenButton, useFullscreen } from "@/components/game/fullscreen";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { displayName, useSession } from "@/lib/auth-client";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { Arena } from "./arena";
import { createWorld, type World, type WorldEvent } from "./engine";
import { LivesLeft, WaveBanner } from "./hud";

const SLUG = "rock-blaster";
const ME = "me";
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

type Phase = "ready" | "playing" | "paused" | "over";

/** Rocks drifting behind the start screen. */
function demoWorld() {
  const w = createWorld({
    seed: newSeed(),
    seats: [],
    mode: "solo",
    authority: true,
  });
  w.over = true;
  w.events = [];
  return w;
}

export function RockBlasterPlay() {
  const record = useRecordGame();
  const { data: session } = useSession();
  const best = useLocalStore(settings.bestScores)[SLUG] ?? 0;
  const worldRef = useRef<World | null>(null);
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const { ref: fullRef, ...fs } = useFullscreen();
  const [hud, setHud] = useState({ score: 0, lives: 3, wave: 1 });
  const [banner, setBanner] = useState<{ wave: number; key: number } | null>(
    null,
  );
  const [result, setResult] = useState<{ score: number; best: boolean } | null>(
    null,
  );
  useWakeLock(phase === "playing");

  useEffect(() => {
    if (!worldRef.current) worldRef.current = demoWorld();
  }, []);

  const start = useCallback(() => {
    worldRef.current = createWorld({
      seed: newSeed(),
      seats: [{ id: ME, name: "You", color: 0, local: true }],
      mode: "solo",
      authority: true,
    });
    startedAt.current = Date.now();
    setHud({ score: 0, lives: 3, wave: 1 });
    setResult(null);
    setBanner({ wave: 1, key: Date.now() });
    setPhase("playing");
    playSound("unmute");
  }, []);

  const togglePause = useCallback(() => {
    setPhase((p) =>
      p === "playing" ? "paused" : p === "paused" ? "playing" : p,
    );
  }, []);

  // Pause when the tab is hidden.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) setPhase((p) => (p === "playing" ? "paused" : p));
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const onFrame = useCallback(() => {
    const ship = worldRef.current?.ships[0];
    const w = worldRef.current;
    if (!ship || !w) return;
    setHud((h) =>
      h.score === ship.score && h.lives === ship.lives && h.wave === w.wave
        ? h
        : { score: ship.score, lives: ship.lives, wave: w.wave },
    );
  }, []);

  const onEvents = useCallback(
    (events: WorldEvent[]) => {
      for (const e of events) {
        if (e.type === "wave" && e.wave > 1)
          setBanner({ wave: e.wave, key: Date.now() });
        if (e.type === "gameOver") {
          const score = worldRef.current?.ships[0]?.score ?? 0;
          const isBest = settings.recordBestScore(SLUG, score);
          setResult({ score, best: isBest });
          setPhase("over");
          if (isBest) playSound("win");
          void record({
            id: newRecordId(),
            slug: SLUG,
            mode: "solo",
            playedAt: Date.now(),
            players: [
              {
                name: session?.user
                  ? displayName(session.user)
                  : (settings.playerNames.get()[0] ?? "You"),
              },
            ],
            me: 0,
            result: { status: "win", winners: [0] },
            durationMs: Date.now() - startedAt.current,
            variant: `${score.toLocaleString("en-US")} points`,
          });
        }
      }
    },
    [record, session],
  );

  const playing = phase === "playing" || phase === "over";

  return (
    <div
      ref={fullRef}
      className={cn(
        "mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7",
        fs.active &&
          "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background",
      )}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/games/rock-blaster"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Rock Blaster
        </Link>
        <div className="flex items-center gap-4 sm:gap-6">
          <Stat label="Score" value={hud.score.toLocaleString("en-US")} big />
          <Stat
            label="Best"
            value={Math.max(
              best,
              phase === "ready" ? 0 : hud.score,
            ).toLocaleString("en-US")}
          />
          <Stat label="Wave" value={String(hud.wave)} />
          <div className="flex flex-col items-start">
            <span className="bp-pixel text-[10px] text-muted-foreground">
              Ships
            </span>
            <LivesLeft
              count={phase === "ready" ? 3 : hud.lives}
              color="player-1"
            />
          </div>
          {(phase === "playing" || phase === "paused") && (
            <Button
              variant="outline"
              size="icon-lg"
              onClick={togglePause}
              aria-label={phase === "paused" ? "Resume" : "Pause"}
            >
              {phase === "paused" ? (
                <Play aria-hidden="true" />
              ) : (
                <Pause aria-hidden="true" />
              )}
            </Button>
          )}
          <FullscreenButton fs={fs} />
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {phase === "over"
          ? `Game over. Score ${result?.score ?? 0}.`
          : `Score ${hud.score}. Wave ${hud.wave}. ${hud.lives} ships left.`}
      </p>

      <Arena
        worldRef={worldRef}
        localId={playing ? ME : null}
        running={phase !== "paused"}
        onFrame={onFrame}
        onEvents={onEvents}
        onPauseKey={togglePause}
        label="Rock Blaster play field"
        fill={fs.active}
      >
        {banner && phase === "playing" && (
          <WaveBanner key={banner.key} wave={banner.wave} />
        )}
        {phase === "ready" && (
          <Overlay>
            <h1 className="bp-display text-5xl text-white sm:text-6xl">
              Rock Blaster
            </h1>
            <p className="max-w-sm text-white/75">
              Blast the rocks, dodge the saucers, and jump through hyperspace
              when it gets tight. A new ship every 10,000 points.
            </p>
            <Button size="lg" onClick={start} autoFocus>
              <Play aria-hidden="true" />
              Start Game
            </Button>
          </Overlay>
        )}
        {phase === "paused" && (
          <Overlay>
            <p className="bp-pixel text-sm text-white/70">Paused</p>
            <Button size="lg" onClick={togglePause} autoFocus>
              <Play aria-hidden="true" />
              Resume
            </Button>
          </Overlay>
        )}
        {phase === "over" && result && (
          <Overlay>
            <p className="bp-pixel text-sm text-white/70">Game over</p>
            <p className="bp-display text-6xl text-white tabular-nums">
              {result.score.toLocaleString("en-US")}
            </p>
            {result.best ? (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-bold text-highlight-foreground">
                <Trophy className="size-4" aria-hidden="true" />
                New best on this device
              </p>
            ) : (
              <p className="text-white/70">
                Best: {best.toLocaleString("en-US")}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="lg" onClick={start} autoFocus>
                <RotateCcw aria-hidden="true" />
                Play Again
              </Button>
              <Link
                href="/games/rock-blaster"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "bg-card",
                )}
              >
                Change Mode
              </Link>
            </div>
          </Overlay>
        )}
      </Arena>
    </div>
  );
}

function Stat({
  label,
  value,
  big,
}: {
  label: string;
  value: string;
  big?: boolean;
}) {
  return (
    <div className="flex flex-col items-start">
      <span className="bp-pixel text-[10px] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn("font-black tabular-nums", big ? "text-2xl" : "text-lg")}
      >
        {value}
      </span>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[color-mix(in_oklab,var(--rb-space)_55%,transparent)] p-6 text-center backdrop-blur-[2px]">
      {children}
    </div>
  );
}
