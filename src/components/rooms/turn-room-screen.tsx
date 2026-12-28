"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Cloud, Crown, Eye, HardDrive, LogOut, Play, RotateCcw, Users, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { useAuthStatus } from "@/components/account/auth-status-provider";
import { Scoreboard } from "@/components/game/play-screen";
import { ConnectionChip, NameGate, RoomMessage, ShareBox, useJoinName } from "@/components/rooms/room-ui";
import { Button } from "@/components/ui/button";
import { classesFor, confettiHex, isPlayerColor } from "@/games/colors";
import { isRoomCode } from "@/games/jigsaw/room";
import { enginePlayers, seatId, type TurnRoomView } from "@/games/online/room";
import { getGame } from "@/games/registry";
import { canAct, isCustomGame, playerCounts, variantsFor, type AnyTurnGame, type GameResult } from "@/games/types";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useSettling } from "@/hooks/use-settling";
import { playerId as getPlayerId } from "@/lib/rooms/identity";
import { connectRoom, roomsEnabled, type RoomStatus, type RoomTransport } from "@/lib/rooms/transport";
import { playSound } from "@/lib/sound";
import { VariantPicker } from "@/components/game/variant-picker";
import { countPlay } from "@/lib/count-play";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";

const PARTY = "turn-room";

/** Live connection to one turn-based room. `onError` lets the screen drop a move the server refused. */
function useTurnRoom(code: string, name: string | null, slug: string, onError: () => void) {
  const [view, setView] = useState<TurnRoomView | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const transport = useRef<RoomTransport | null>(null);
  const errorRef = useRef(onError);
  useEffect(() => {
    errorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!name || !roomsEnabled) return;
    const me = getPlayerId();
    const t = connectRoom(PARTY, code);
    transport.current = t;
    const offStatus = t.onStatus((s) => {
      setStatus(s);
      if (s === "open") t.send({ type: "join", playerId: me, name, slug });
    });
    const offMessage = t.onMessage((raw) => {
      const m = raw as { type?: string; room?: TurnRoomView; message?: string };
      if (m.type === "state" && m.room) setView(m.room);
      else if (m.type === "error" && typeof m.message === "string") {
        errorRef.current();
        toast.error(m.message);
      }
    });
    return () => {
      offStatus();
      offMessage();
      t.close();
      transport.current = null;
    };
  }, [code, name, slug]);

  const send = useCallback((message: unknown) => transport.current?.send(message), []);
  return { view, status, send };
}

export function TurnRoomScreen({ code, slug }: { code: string; slug: string }) {
  const { name, ready, setName } = useJoinName();
  // A move shown at once, until the server's next state (the same move, or a refusal) arrives.
  const [pending, setPending] = useState<{ version: number; game: unknown } | null>(null);
  const clearPending = useCallback(() => setPending(null), []);
  const { view, status, send } = useTurnRoom(code, ready ? name : null, slug, clearPending);
  const found = getGame(view?.slug ?? slug);
  const game = found && !isCustomGame(found) ? found : null;

  if (!roomsEnabled) {
    return <RoomMessage title="Rooms aren’t switched on yet" text="This copy of babypandas has no room server. You can still play on one device." href="/games" action="See All Games" />;
  }
  if (!isRoomCode(code)) {
    return <RoomMessage title="That room code doesn’t look right" text="Room codes have 5 letters and numbers, like K7P2Q." href="/games" action="See All Games" />;
  }
  if (!game) return <RoomMessage title="This room doesn’t exist" text="Ask for a new link, or create a room yourself." href="/games" action="See All Games" />;
  if (!name && ready) {
    return (
      <div className="px-4 py-12">
        <NameGate code={code} onJoin={setName} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/games/${game.meta.slug}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {game.meta.name}
        </Link>
        <div className="flex items-center gap-3">
          <ConnectionChip status={status} />
          <p className="font-mono text-sm font-black tracking-[0.15em] text-muted-foreground" translate="no">
            {code}
          </p>
        </div>
      </div>
      {!view ? (
        <p className="py-20 text-center text-muted-foreground" aria-live="polite">
          Joining the room…
        </p>
      ) : view.phase === "lobby" ? (
        <Lobby game={game} view={view} send={send} />
      ) : (
        <Match game={game} view={view} send={send} status={status} pending={pending} setPending={setPending} />
      )}
    </div>
  );
}

function Lobby({ game, view, send }: { game: AnyTurnGame; view: TurnRoomView; send(m: unknown): void }) {
  const isHost = view.you !== null && view.you === view.host;
  const connected = view.seats.filter((s) => s.connected).length;
  const counts = playerCounts(game.meta);
  // Players still needed for the next count this game allows (carrom: three need one more).
  const missing = (counts.find((n) => n >= connected) ?? connected) - connected;
  const variant = game.meta.variants?.find((v) => v.id === view.variant);
  const host = view.seats[view.host];
  return (
    <div className="space-y-6">
      <h1 className="bp-display text-4xl sm:text-5xl">{game.meta.name} room</h1>
      <div className="grid gap-5 sm:grid-cols-2">
        <ShareBox code={view.code} shareTitle={`Play ${game.meta.name} on babypandas`} />
        <div className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-clay">
          <h2 className="flex items-center gap-2 font-heading font-extrabold">
            <Users className="size-4" aria-hidden="true" />
            Players ({view.seats.length}/{view.maxPlayers})
          </h2>
          <ul className="space-y-2">
            {view.seats.map((p, i) => (
              <li key={i} className={cn("flex items-center gap-3 rounded-2xl border border-border bg-background/60 px-3 py-2.5", !p.connected && "opacity-50")}>
                <span className={cn("size-3 shrink-0 rounded-full", classesFor(p.color).bg)} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-bold">
                  {p.name}
                  {i === view.you && <span className="font-normal text-muted-foreground"> (you)</span>}
                </span>
                {i === view.host && <Crown className="size-4 text-player-4" aria-label="Host" />}
                {!p.connected && <WifiOff className="size-4 text-muted-foreground" aria-label="Offline" />}
              </li>
            ))}
          </ul>
          {view.you === null && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Eye className="size-4" aria-hidden="true" /> This room is full, so you&rsquo;re watching.
            </p>
          )}
        </div>
      </div>
      {game.meta.variants &&
        (isHost ? (
          <VariantPicker variants={variantsFor(game.meta, "online")!} value={view.variant ?? game.meta.variants[0].id} onChange={(v) => send({ type: "variant", variant: v })} />
        ) : (
          variant && (
            <p className="rounded-3xl border border-border bg-card p-4 text-center text-sm shadow-clay">
              <strong>{variant.name}:</strong> {variant.description}
            </p>
          )
        ))}
      <div className="flex flex-col items-center gap-2 text-center">
        {isHost ? (
          <>
            <Button size="lg" className="w-full sm:w-auto" disabled={missing > 0} onClick={() => (countPlay(game.meta.slug), send({ type: "start" }))}>
              <Play aria-hidden="true" />
              Start Game
            </Button>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {missing > 0
                ? `Waiting for ${missing === 1 ? "1 more player" : `${missing} more players`}. Send them the link.`
                : view.seats.length < view.maxPlayers
                  ? game.meta.playerCounts
                    ? `${counts.join(" or ")} can play. Start when everyone is in.`
                    : `Up to ${view.maxPlayers} can play. Start when everyone is in.`
                  : "Everyone is in."}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground" aria-live="polite">
            {missing > 0 ? `Waiting for ${missing === 1 ? "1 more player" : `${missing} more players`}…` : `Waiting for ${host?.name ?? "the host"} to start…`}
          </p>
        )}
      </div>
    </div>
  );
}

function Match({
  game,
  view,
  send,
  status,
  pending,
  setPending,
}: {
  game: AnyTurnGame;
  view: TurnRoomView;
  send(m: unknown): void;
  status: RoomStatus;
  pending: { version: number; game: unknown } | null;
  setPending(p: { version: number; game: unknown } | null): void;
}) {
  const { enabled: accountsOn } = useAuthStatus();
  const record = useRecordGame();
  const [savedTo, setSavedTo] = useState<"account" | "device" | null>(null);
  const { engine, Board } = game;
  const players = useMemo(() => enginePlayers(view.seats), [view.seats]);
  // Show this device's move straight away; the server's state replaces it.
  const state = pending && pending.version === view.version ? pending.game : view.game;
  // While the last move is still being shown (pool balls rolling), wait to show the result or the next turn.
  const settling = useSettling(game, state);
  const result: GameResult = settling ? { status: "playing" } : engine.getResult(state);
  const finished = view.phase === "finished" && !settling;
  const currentId = engine.currentPlayer(state);
  const currentSeat = players.findIndex((p) => p.id === currentId);
  const current = currentSeat >= 0 ? view.seats[currentSeat] : null;
  // Some games let several players act at once (Sea Battle: both place their fleets).
  const myTurn = !finished && !settling && view.you !== null && status === "open" && canAct(engine, state, seatId(view.you));
  // Games with secrets get a partial state, so a move can't be predicted here: wait for the server.
  const predictable = !engine.viewFor;
  const isHost = view.you !== null && view.you === view.host;
  const someoneLeft = view.seats.some((s) => !s.connected);
  const winners = result.status === "win" ? result.winners.map((w) => players.findIndex((p) => p.id === w)) : [];

  // Sounds for other players' moves (this device's own move already played one).
  const heard = useRef(view.version);
  useEffect(() => {
    if (view.version === heard.current) return;
    const mine = pending !== null;
    heard.current = view.version;
    if (pending) setPending(null);
    if (view.phase === "playing" && view.moves > 0 && !mine) playSound("moveAlt");
  }, [pending, setPending, view.moves, view.phase, view.version]);

  // If the server never confirms a move (a dropped message), let the player try again.
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(null), 10_000 + (game.settle?.(pending.game)?.ms ?? 0));
    return () => window.clearTimeout(timer);
  }, [game, pending, setPending]);

  // Celebrate and save each finished round once.
  const recorded = useRef<number | null>(view.phase === "finished" ? view.version : null);
  useEffect(() => {
    if (view.phase !== "finished" || settling || recorded.current === view.version || !view.result) return;
    recorded.current = view.version;
    setSavedTo(null);
    const final = view.result;
    const winSeats = final.status === "win" ? final.winners.map((w) => Number(w.slice(1))) : [];
    const iWon = view.you !== null && winSeats.includes(view.you);
    if (final.status === "draw" || !iWon) playSound("draw");
    else {
      playSound("win");
      celebrate(winSeats.map((i) => view.seats[i]?.color).filter(isPlayerColor).map((c) => confettiHex[c]));
    }
    if (view.you === null) return;
    void record({
      id: newRecordId(),
      slug: game.meta.slug,
      mode: "online",
      playedAt: Date.now(),
      players: view.seats.map((p) => ({ name: p.name })),
      me: view.you,
      result: final.status === "win" ? { status: "win", winners: winSeats } : { status: "draw" },
      moves: view.moves,
      durationMs: view.startedAt ? Date.now() - view.startedAt : undefined,
    }).then(setSavedTo);
  }, [game.meta.slug, record, settling, view]);

  function onMove(move: unknown) {
    if (!myTurn || pending || view.you === null) return;
    const id = seatId(view.you);
    if (!engine.isValidMove(state, move, id)) return;
    setPending({ version: view.version, game: predictable ? engine.applyMove(state, move, id) : state });
    playSound("move");
    send({ type: "move", move });
  }

  const statusText = (() => {
    if (result.status === "draw") return "It's a draw";
    if (result.status === "win") {
      const names = winners.map((i) => (i === view.you ? "You" : view.seats[i]?.name));
      return names.length === 1 && winners[0] === view.you ? "You win" : `${names.join(" & ")} ${names.length === 1 ? "wins" : "win"}`;
    }
    if (settling) return game.settleText ?? "Balls rolling…";
    if (!current) return "";
    if (!current.connected) return `Waiting for ${current.name} to come back…`;
    return myTurn || currentSeat === view.you ? "Your turn" : `${current.name}'s turn`;
  })();
  const note = !finished && !settling ? game.turnNote?.(state, players) : null;
  const hostName = view.seats[view.host]?.name ?? "the host";

  return (
    <div>
      <h1 className="sr-only">
        {game.meta.name}: {view.seats.map((p) => p.name).join(" vs ")}
      </h1>
      <p className="mb-4 text-center text-sm font-bold text-muted-foreground tabular-nums">Round {view.round + 1}</p>
      <Scoreboard
        players={players}
        wins={view.score.wins}
        draws={view.score.draws}
        activeSeat={finished ? -1 : currentSeat}
        winners={winners}
        labelFor={(seat) => game.seatLabel?.(state, seat)}
        detailFor={(seat) => {
          const detail = game.seatDetail?.(state, seat);
          const tag = seat === view.you ? "You" : !view.seats[seat]?.connected ? "Offline" : null;
          return [tag, detail].filter(Boolean).join(" · ") || undefined;
        }}
      />
      <p
        aria-live="polite"
        className={cn("my-5 flex min-h-8 items-center justify-center gap-2 text-center font-heading text-xl font-extrabold sm:text-2xl", current && !finished && !settling && classesFor(current.color).text)}
      >
        {current && !current.connected && !finished && <WifiOff className="size-5" aria-hidden="true" />}
        {statusText}
      </p>
      {note && <p className="-mt-3 mb-4 text-center text-sm font-bold text-muted-foreground">{note}</p>}

      {/* One move at a time: wait for the server to confirm before the next (e.g. a Dots & Boxes extra turn). */}
      <Board state={state} players={players} me={view.you !== null ? seatId(view.you) : "watching"} onMove={onMove} interactive={myTurn && !pending} />

      <div className="mt-6 min-h-32">
        {finished ? (
          <div className="bp-pop-in flex flex-col items-center gap-4 rounded-3xl border border-border bg-card p-5 text-center shadow-clay sm:flex-row sm:justify-between sm:text-left">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {view.you === null ? (
                <>
                  <Eye className="size-4" aria-hidden="true" /> You&rsquo;re watching this room.
                </>
              ) : savedTo === "account" ? (
                <>
                  <Cloud className="size-4" aria-hidden="true" /> Saved to your stats.
                </>
              ) : savedTo === "device" ? (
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
            {isHost ? (
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <Button variant="outline" size="lg" onClick={() => send({ type: "lobby" })}>
                  <LogOut aria-hidden="true" />
                  Back to Lobby
                </Button>
                <Button size="lg" disabled={someoneLeft} onClick={() => (countPlay(game.meta.slug), send({ type: "rematch" }))}>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
              </div>
            ) : (
              <p className="text-sm font-bold" aria-live="polite">
                Waiting for {hostName} to start the next round…
              </p>
            )}
          </div>
        ) : (
          isHost &&
          someoneLeft && (
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-5 text-center shadow-clay sm:flex-row sm:justify-between sm:text-left">
              <p className="text-sm text-muted-foreground">Someone has left. Wait for them, or go back to the lobby.</p>
              <Button variant="outline" size="lg" onClick={() => send({ type: "lobby" })}>
                <LogOut aria-hidden="true" />
                Back to Lobby
              </Button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
