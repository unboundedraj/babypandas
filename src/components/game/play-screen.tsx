"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft, Cloud, HardDrive, RotateCcw, Settings2 } from "lucide-react";
import { PandaHead } from "@/components/brand/panda";
import { Button, buttonVariants } from "@/components/ui/button";
import { classesFor } from "@/games/colors";
import { getGame } from "@/games/registry";
import { parsePlaySetup, type PlaySetup } from "@/games/setup";
import { isCustomGame, type AnyTurnGame, type Player } from "@/games/types";
import { useAuthStatus } from "@/components/account/auth-status-provider";
import { useGameController } from "@/hooks/use-game-controller";
import { useHydrated } from "@/hooks/use-hydrated";
import { countPlay } from "@/lib/count-play";
import { cn } from "@/lib/utils";

/** Focus the rematch button for keyboard players, without scrolling the board away. */
const focusWithoutScroll = (el: HTMLButtonElement | null) => el?.focus({ preventScroll: true });

export function PlayScreen({ slug }: { slug: string }) {
  const params = useSearchParams();
  const hydrated = useHydrated();
  const game = getGame(slug);
  if (!game) return null;
  if (isCustomGame(game)) return <CustomPlay slug={slug} Play={game.Play} />;
  // Opening positions can be random (a dealt valley, a castle, a dice seed), so
  // they are made in the browser only; the server sends a placeholder.
  if (!hydrated) return <MatchPlaceholder />;
  const setup = parsePlaySetup(params, game.meta);
  // A new setup in the URL starts a fresh match.
  return <Match key={params.toString()} game={game} setup={setup} />;
}

function MatchPlaceholder() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6" aria-busy="true">
      <div className="mb-6 h-24 rounded-3xl bg-muted/60" />
      <div className="mx-auto aspect-square w-full max-w-[26rem] rounded-3xl bg-muted/60" />
    </div>
  );
}

/** Games with their own screens count a play when the screen opens. */
function CustomPlay({ slug, Play }: { slug: string; Play: React.ComponentType }) {
  useEffect(() => countPlay(slug), [slug]);
  return <Play />;
}

function Match({ game, setup }: { game: AnyTurnGame; setup: PlaySetup }) {
  const { enabled: accountsOn } = useAuthStatus();
  const c = useGameController(game, setup);
  const { Board } = game;
  const players = setup.players;
  const finished = c.result.status !== "playing";
  const winners = c.result.status === "win" ? c.result.winners.map(c.seatOf) : [];
  const setupHref = `/games/${game.meta.slug}`;

  const status = (() => {
    if (c.result.status === "draw") return "It's a draw";
    if (c.result.status === "win") {
      const names = winners.map((i) => players[i].name);
      const humanLost = setup.mode === "bot" && winners.every((i) => players[i].isBot);
      return humanLost ? `${names.join(" & ")} wins this one` : `${names.join(" & ")} wins`;
    }
    if (c.settling) return game.settleText ?? "Balls rolling…";
    if (!c.current) return "";
    if (c.current.isBot) return `${c.current.name} is thinking…`;
    return setup.mode === "bot" ? "Your turn" : `${c.current.name}'s turn`;
  })();

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 flex items-center justify-between gap-3">
        <Link href={setupHref} className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {game.meta.name}
        </Link>
        <p className="text-sm font-bold text-muted-foreground tabular-nums">Round {c.round + 1}</p>
      </div>

      <h1 className="sr-only">
        {game.meta.name}: {players.map((p) => p.name).join(" vs ")}
      </h1>

      <Scoreboard
        players={players}
        wins={c.score.wins}
        draws={c.score.draws}
        activeSeat={finished ? -1 : c.currentSeat}
        winners={winners}
        labelFor={(seat) => game.seatLabel?.(c.state, seat)}
        detailFor={(seat) => game.seatDetail?.(c.state, seat)}
      />

      <p
        aria-live="polite"
        className={cn(
          "my-5 flex min-h-8 items-center justify-center gap-2 text-center font-heading text-xl font-extrabold sm:text-2xl",
          c.current && !finished && !c.settling && classesFor(c.current.color).text,
        )}
      >
        {c.botTurn && <PandaHead className="bp-bounce w-7" />}
        {status}
      </p>
      {!finished && !c.settling && game.turnNote?.(c.state, players) && (
        <p className="-mt-3 mb-4 text-center text-sm font-bold text-muted-foreground">{game.turnNote(c.state, players)}</p>
      )}

      <Board state={c.state} players={players} onMove={c.play} interactive={!c.settling} />

      <div className="mt-6 min-h-32">
        {finished && (
          <div className="bp-pop-in flex flex-col items-center gap-4 rounded-3xl border border-border bg-card p-5 text-center shadow-clay sm:flex-row sm:justify-between sm:text-left">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {c.savedTo === "account" ? (
                <>
                  <Cloud className="size-4" aria-hidden="true" /> Saved to your stats.
                </>
              ) : c.savedTo === "device" ? (
                <>
                  <HardDrive className="size-4" aria-hidden="true" /> Saved on this device.
                  {accountsOn && (
                    <Link href="/sign-in?next=/me" className="font-bold text-foreground underline-offset-4 hover:underline">
                      Sign in to keep it
                    </Link>
                  )}
                </>
              ) : (
                "Saving…"
              )}
            </p>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <Link href={setupHref} className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
                <Settings2 aria-hidden="true" />
                Change Setup
              </Link>
              <Button size="lg" onClick={c.rematch} ref={focusWithoutScroll}>
                <RotateCcw aria-hidden="true" />
                Play Again
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Scoreboard({
  players,
  wins,
  draws,
  activeSeat,
  winners,
  labelFor,
  detailFor,
}: {
  players: Player[];
  wins: number[];
  draws: number;
  activeSeat: number;
  winners: number[];
  labelFor: (seat: number) => string | undefined;
  detailFor: (seat: number) => string | undefined;
}) {
  const two = players.length === 2;
  if (!two) {
    // Three to six players: compact one-line cards so the board stays on screen.
    return (
      <div className="space-y-2">
        <div className={cn("grid gap-2", players.length === 3 || players.length > 4 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4")}>
          {players.map((p, seat) => {
            const cls = classesFor(p.color);
            const label = labelFor(seat);
            const detail = detailFor(seat);
            return (
              <div
                key={p.id}
                className={cn(
                  "flex min-w-0 items-center gap-2 rounded-2xl border-2 bg-card p-2.5 shadow-clay transition-[border-color,transform] duration-200",
                  seat === activeSeat ? cn(cls.border, "-translate-y-0.5") : "border-transparent",
                  winners.includes(seat) && "border-highlight",
                )}
              >
                <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full font-heading text-sm font-black text-white dark:text-[oklch(0.17_0.02_265)]", cls.bg)} aria-hidden="true">
                  {label ?? seat + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="truncate font-bold">{p.name}</span>
                  {detail && <span className="text-xs font-bold text-muted-foreground tabular-nums">{detail}</span>}
                </span>
                <span className="font-heading text-2xl font-black tabular-nums" aria-label={`${p.name}: ${wins[seat]} ${wins[seat] === 1 ? "win" : "wins"}`}>
                  {wins[seat]}
                </span>
              </div>
            );
          })}
        </div>
        <p className="text-center text-xs font-bold text-muted-foreground tabular-nums">Draws: {draws}</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:gap-3">
      {players.map((p, seat) => {
        const cls = classesFor(p.color);
        const active = seat === activeSeat;
        const label = labelFor(seat);
        const card = (
          <div
            key={p.id}
            className={cn(
              "relative flex min-w-0 flex-col gap-1 rounded-3xl border-2 bg-card p-3 shadow-clay transition-[border-color,transform] duration-200 sm:p-4",
              active ? cn(cls.border, "-translate-y-0.5") : "border-transparent",
              winners.includes(seat) && "border-highlight",
              seat === 1 && "items-end text-right",
            )}
          >
            <div className={cn("flex min-w-0 items-center gap-2", seat === 1 && "flex-row-reverse")}>
              <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full font-heading text-sm font-black text-white dark:text-[oklch(0.17_0.02_265)]", cls.bg)} aria-hidden="true">
                {label ?? seat + 1}
              </span>
              <span className="truncate font-bold">{p.name}</span>
            </div>
            {detailFor(seat) && <span className="text-xs font-bold text-muted-foreground tabular-nums">{detailFor(seat)}</span>}
            <span className="font-heading text-3xl font-black tabular-nums sm:text-4xl" aria-label={`${p.name}: ${wins[seat]} ${wins[seat] === 1 ? "win" : "wins"}`}>
              {wins[seat]}
            </span>
          </div>
        );
        if (seat === 1) {
          return [
            <div key="draws" className="flex flex-col items-center justify-center px-1 text-center">
              <span className="text-xs font-bold text-muted-foreground">Draws</span>
              <span className="font-heading text-2xl font-black text-muted-foreground tabular-nums">{draws}</span>
            </div>,
            card,
          ];
        }
        return card;
      })}
    </div>
  );
}
