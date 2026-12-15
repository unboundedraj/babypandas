"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, CameraOff, Check, Crown, Flag, Hand, Plus, RotateCcw, Send, Shuffle, Trophy, Users, VideoOff, WifiOff, X } from "lucide-react";
import { toast } from "sonner";
import { ConnectionChip, NameGate, RoomMessage, ShareBox, useJoinName } from "@/components/rooms/room-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { classesFor, confettiHex, PLAYER_COLORS } from "@/games/colors";
import { isRoomCode } from "@/games/jigsaw/room";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { playerId as getPlayerId } from "@/lib/rooms/identity";
import { getIceServers } from "@/lib/rooms/relay";
import { connectRoom, roomsEnabled, type RoomStatus, type RoomTransport } from "@/lib/rooms/transport";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import type { Difficulty, Origin } from "./engine";
import {
  DEFAULT_TEAM_NAMES,
  MAX_FILM,
  MAX_ROOM_TEAMS,
  MAX_TEXT,
  MIN_ROOM_TEAMS,
  ROOM_ROUNDS,
  ROOM_SECONDS,
  type CharadesView,
  type ChatMessage,
  type RoomSettings,
} from "./room";
import { STUN_ONLY } from "./relay";
import { useCharadesOnline } from "./use-online";
import { useCamera, useReceiveVideo, useSendVideo, type Signal } from "./use-actor-video";

const PARTY = "charades-room";
const colorOf = (team: number) => PLAYER_COLORS[team % PLAYER_COLORS.length];
const originLabel: Record<Origin, string> = { bollywood: "Bollywood", hollywood: "Hollywood" };

type Send = (message: unknown) => void;
type Subscribe = (listener: (from: string, data: unknown) => void) => () => void;

function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Live connection to a charades room, plus the server clock offset and WebRTC signals. */
function useCharadesRoom(code: string, name: string | null) {
  const [view, setView] = useState<CharadesView | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [offset, setOffset] = useState(0);
  const transport = useRef<RoomTransport | null>(null);
  const signalListeners = useRef(new Set<(from: string, data: unknown) => void>());

  useEffect(() => {
    if (!name || !roomsEnabled) return;
    const me = getPlayerId();
    const t = connectRoom(PARTY, code);
    transport.current = t;
    const offStatus = t.onStatus((s) => {
      setStatus(s);
      if (s === "open") t.send({ type: "join", playerId: me, name });
    });
    const offMessage = t.onMessage((raw) => {
      const m = raw as { type?: string; room?: CharadesView; message?: string; from?: string; data?: unknown };
      if (m.type === "state" && m.room) {
        setView(m.room);
        setOffset(m.room.now - Date.now());
      } else if (m.type === "signal" && typeof m.from === "string") {
        signalListeners.current.forEach((l) => l(m.from!, m.data));
      } else if (m.type === "error" && typeof m.message === "string") toast.error(m.message);
    });
    return () => {
      offStatus();
      offMessage();
      t.close();
      transport.current = null;
    };
  }, [code, name]);

  const send: Send = useCallback((message) => transport.current?.send(message), []);
  const signal = useCallback((to: string, data: Signal) => transport.current?.send({ type: "signal", to, data }), []);
  const subscribe: Subscribe = useCallback((listener) => {
    signalListeners.current.add(listener);
    return () => signalListeners.current.delete(listener);
  }, []);
  return { view, status, offset, send, signal, subscribe };
}

export function PausedMessage() {
  return (
    <RoomMessage
      title="Online Dumb Charades is back next month"
      text="This month's free video allowance is used up, so online rooms are paused until next month. You can still play on one device."
      href="/games/charades"
      action="Play on One Device"
    />
  );
}

/** ICE servers for this player's video calls, refreshed before the relay login runs out. */
function useIceServers() {
  const ref = useRef<RTCIceServer[]>(STUN_ONLY);
  useEffect(() => {
    let stopped = false;
    const load = () => void getIceServers().then((servers) => !stopped && (ref.current = servers));
    load();
    const id = window.setInterval(load, 45 * 60 * 1000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, []);
  return ref;
}

export function CharadesRoomScreen({ code }: { code: string }) {
  const { name, ready, setName } = useJoinName();
  const online = useCharadesOnline();
  const room = useCharadesRoom(code, ready && online !== false ? name : null);
  const { view, status } = room;
  useWakeLock(!!view && view.phase !== "lobby");

  if (!roomsEnabled) {
    return <RoomMessage title="Rooms aren’t switched on yet" text="This copy of babypandas has no room server. You can still play on one device." href="/games/charades" action="Play on One Device" />;
  }
  if (!isRoomCode(code)) {
    return <RoomMessage title="That room code doesn’t look right" text="Room codes have 5 letters and numbers, like K7P2Q." href="/games" action="See All Games" />;
  }
  if (online === false) return <PausedMessage />;
  if (!name && ready) {
    return (
      <div className="px-4 py-12">
        <NameGate code={code} onJoin={setName} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/games/charades" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Dumb Charades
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
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-5">
            {view.phase === "lobby" ? <Lobby code={code} view={view} send={room.send} /> : <Game view={view} room={room} />}
          </div>
          <Chat view={view} send={room.send} />
        </div>
      )}
    </div>
  );
}

/* ---------------- lobby ---------------- */

const choice =
  "min-h-11 rounded-2xl border border-border bg-background/60 px-3 py-2 text-left text-sm font-bold outline-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay disabled:pointer-events-none";

function Options<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
  format = String,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange(v: T): void;
  disabled: boolean;
  format?: (v: T) => string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={String(o)} type="button" role="radio" aria-checked={value === o} disabled={disabled} onClick={() => onChange(o)} className={cn(choice, disabled && value !== o && "opacity-60")}>
            {format(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Lobby({ code, view, send }: { code: string; view: CharadesView; send: Send }) {
  const host = !!view.you?.host;
  const [names, setNames] = useState<string[] | null>(null);
  const teamNames = names ?? view.teams;
  const unassigned = view.players.filter((p) => p.team === null);
  const setSettings = (settings: Partial<RoomSettings>) => send({ type: "settings", settings });
  const films = view.settings.origins.length === 2 ? "both" : view.settings.origins[0];

  function saveNames(next: string[]) {
    setNames(next);
    send({ type: "teams", names: next });
  }

  return (
    <>
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-clay">
          <h1 className="bp-display text-4xl">Pick a team</h1>
          <p className="mt-1 text-muted-foreground">
            {host ? "Name the teams, then start when every team has at least two players." : "Join a team. The host starts the game."}
          </p>
        </div>
        <ShareBox code={code} shareTitle="Play Dumb Charades with me on babypandas" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {view.teams.map((team, t) => {
          const c = classesFor(colorOf(t));
          const members = view.players.filter((p) => p.team === t);
          const mine = view.you?.team === t;
          return (
            <section key={t} className={cn("space-y-3 rounded-3xl border-2 bg-card p-4 shadow-clay", mine ? c.border : "border-transparent")} aria-label={team}>
              <div className="flex items-center gap-2">
                <span className={cn("size-3 shrink-0 rounded-full", c.bg)} aria-hidden="true" />
                {host ? (
                  <>
                    <label htmlFor={`team-name-${t}`} className="sr-only">
                      Team {t + 1} name
                    </label>
                    <Input
                      id={`team-name-${t}`}
                      value={teamNames[t] ?? ""}
                      maxLength={24}
                      onChange={(e) => setNames(teamNames.map((n, i) => (i === t ? e.target.value : n)))}
                      onBlur={() => saveNames(teamNames)}
                      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
                      autoComplete="off"
                      className="h-10 min-w-0 flex-1 rounded-full px-3 font-bold"
                    />
                    {view.teams.length > MIN_ROOM_TEAMS && (
                      <Button variant="ghost" size="icon-lg" aria-label={`Remove ${team}`} onClick={() => saveNames(teamNames.filter((_, i) => i !== t))}>
                        <X aria-hidden="true" />
                      </Button>
                    )}
                  </>
                ) : (
                  <h2 className={cn("font-heading text-lg font-black", c.text)}>{team}</h2>
                )}
              </div>
              <ul className="min-h-10 space-y-1">
                {members.map((p) => (
                  <PlayerRow key={p.key} view={view} player={p} send={send} />
                ))}
                {members.length === 0 && <li className="text-sm text-muted-foreground">No players yet</li>}
              </ul>
              {!mine && (
                <Button variant="outline" className="w-full" onClick={() => send({ type: "team", team: t })}>
                  Join {team}
                </Button>
              )}
            </section>
          );
        })}
      </div>
      {host && view.teams.length < MAX_ROOM_TEAMS && (
        <Button variant="outline" onClick={() => saveNames([...teamNames, DEFAULT_TEAM_NAMES[teamNames.length]])}>
          <Plus aria-hidden="true" />
          Add Team
        </Button>
      )}
      {unassigned.length > 0 && (
        <div className="rounded-3xl border border-dashed border-border p-4">
          <p className="mb-2 text-sm font-bold text-muted-foreground">Not on a team yet</p>
          <ul className="space-y-1">
            {unassigned.map((p) => (
              <PlayerRow key={p.key} view={view} player={p} send={send} />
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-clay">
        <h2 className="font-heading text-lg font-black">Game settings</h2>
        {!host && <p className="-mt-3 text-sm text-muted-foreground">Only the host can change these.</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          <Options label="Time per act" value={view.settings.turnSeconds} options={ROOM_SECONDS} format={(s) => (s >= 120 ? `${s / 60} min` : `${s}s`)} onChange={(turnSeconds) => setSettings({ turnSeconds })} disabled={!host} />
          <Options label="Rounds (every team acts once a round)" value={view.settings.rounds} options={ROOM_ROUNDS} onChange={(rounds) => setSettings({ rounds })} disabled={!host} />
          <Options
            label="Suggested films"
            value={films}
            options={["both", "bollywood", "hollywood"] as const}
            format={(f) => (f === "both" ? "Both" : originLabel[f])}
            onChange={(f) => setSettings({ origins: f === "both" ? ["bollywood", "hollywood"] : [f] })}
            disabled={!host}
          />
          <Options<Difficulty>
            label="Difficulty"
            value={view.settings.difficulty}
            options={["easy", "mixed", "hard"]}
            format={(d) => d[0].toUpperCase() + d.slice(1)}
            onChange={(difficulty) => setSettings({ difficulty })}
            disabled={!host}
          />
        </div>
      </div>

      {host ? (
        <div className="space-y-2">
          <Button size="lg" className="w-full" disabled={!!view.startProblem} onClick={() => send({ type: "start" })}>
            Start Game
            <ArrowRight aria-hidden="true" />
          </Button>
          {view.startProblem && <p className="text-center text-sm text-muted-foreground">{view.startProblem}</p>}
        </div>
      ) : (
        <p className="text-center text-muted-foreground">Waiting for {view.players.find((p) => p.host)?.name ?? "the host"} to start…</p>
      )}
    </>
  );
}

function PlayerRow({ view, player, send }: { view: CharadesView; player: CharadesView["players"][number]; send: Send }) {
  const host = !!view.you?.host;
  const you = view.you?.key === player.key;
  return (
    <li className="flex min-h-10 items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={cn("truncate font-bold", !player.connected && "text-muted-foreground")}>{player.name}</span>
        {you && <span className="text-sm text-muted-foreground">(you)</span>}
        {player.host && <Crown className="size-4 shrink-0 text-player-4" aria-label="Host" />}
        {!player.connected && <WifiOff className="size-4 shrink-0 text-muted-foreground" aria-label="Offline" />}
      </span>
      {host && view.phase === "lobby" && (
        <select
          aria-label={`Team for ${player.name}`}
          value={player.team ?? ""}
          onChange={(e) => send({ type: "assign", key: player.key, team: e.target.value === "" ? null : Number(e.target.value) })}
          className="h-9 max-w-32 rounded-full border border-border bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">No team</option>
          {view.teams.map((t, i) => (
            <option key={i} value={i}>
              {t}
            </option>
          ))}
        </select>
      )}
    </li>
  );
}

/* ---------------- game ---------------- */

type Room = ReturnType<typeof useCharadesRoom>;

function Scores({ view }: { view: CharadesView }) {
  const cols = view.teams.length === 3 ? "grid-cols-3" : view.teams.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2";
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="bp-pixel rounded-full bg-muted px-3 py-1.5 text-xs">{view.phase === "over" ? "Final scores" : `Round ${view.round} of ${view.settings.rounds}`}</span>
        {view.you?.team != null && <span className="text-sm text-muted-foreground">You&rsquo;re on {view.teams[view.you.team]}</span>}
      </div>
      <ul className={cn("grid gap-2", cols)} aria-label="Scores">
        {view.teams.map((name, i) => {
          const c = classesFor(colorOf(i));
          const active = view.turn?.team === i && view.phase !== "over";
          return (
            <li key={i} aria-current={active ? "true" : undefined} className={cn("flex min-w-0 flex-col gap-0.5 rounded-2xl border-2 bg-card px-3 py-2.5 sm:px-4", active ? cn(c.border, "shadow-clay") : "border-transparent")}>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={cn("size-2.5 shrink-0 rounded-full", c.bg)} aria-hidden="true" />
                <span className="truncate text-sm font-bold">{name}</span>
              </span>
              <span className="font-heading text-3xl leading-none font-black tabular-nums">
                {view.scores[i]}
                <span className="sr-only"> points</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Game({ view, room }: { view: CharadesView; room: Room }) {
  const record = useRecordGame();
  const turn = view.turn;
  const me = view.you;
  const amActor = !!turn && turn.actor === me?.key;
  const live = view.phase === "choosing" || view.phase === "acting";
  const camera = useCamera(amActor && live);
  const ice = useIceServers();
  // Tell the room whether the actor's camera is on, so viewers know what to expect.
  const cameraOn = camera.state === "on";
  const reported = amActor && live ? turn?.camera : undefined;
  useEffect(() => {
    if (reported !== undefined && reported !== cameraOn) room.send({ type: "camera", on: cameraOn });
  }, [reported, cameraOn, room]);
  useSendVideo(amActor && view.phase === "acting" ? camera.stream : null, ice, room.signal, room.subscribe);
  const watching = view.phase === "acting" && !!turn?.actor && !!turn?.camera && !amActor;
  const remote = useReceiveVideo(watching ? turn!.actor : null, watching, ice, room.signal, room.subscribe);

  // Sounds, confetti and the saved record, once per change.
  const seen = useRef<{ version: number; phase: string; outcome: string | null } | null>(null);
  useEffect(() => {
    const prev = seen.current;
    seen.current = { version: view.version, phase: view.phase, outcome: turn?.outcome ?? null };
    if (!prev) return;
    if (prev.phase === "acting" && view.phase === "result") playSound(turn?.outcome === "guessed" ? "win" : "draw");
    if (prev.phase !== "over" && view.phase === "over") {
      const best = Math.max(...view.scores);
      const winners = view.teams.flatMap((_, i) => (view.scores[i] === best ? [i] : []));
      const myTeam = me?.team ?? null;
      if (myTeam !== null && winners.includes(myTeam)) celebrate(winners.map((w) => confettiHex[colorOf(w)]));
      if (myTeam !== null) {
        void record({
          id: newRecordId(),
          slug: "charades",
          mode: "online",
          playedAt: Date.now(),
          players: view.teams.map((name) => ({ name })),
          me: myTeam,
          result: winners.length === view.teams.length ? { status: "draw" } : { status: "win", winners },
          moves: view.log.length,
          variant: `${view.teams.length} teams · ${view.settings.rounds} rounds`,
        });
      }
    }
  }, [view, turn, me, record]);

  return (
    <>
      <Scores view={view} />
      <div className="rounded-[2rem] border border-border bg-card p-5 shadow-clay sm:p-6">
        {view.phase === "choosing" && turn && <Choosing view={view} send={room.send} camera={camera} />}
        {view.phase === "acting" && turn && <Acting view={view} room={room} camera={camera} remote={remote} amActor={amActor} />}
        {view.phase === "result" && turn && <TurnResult view={view} send={room.send} />}
        {view.phase === "over" && <Final view={view} send={room.send} />}
      </div>
    </>
  );
}

function TeamName({ view, team }: { view: CharadesView; team: number }) {
  return <span className={cn("font-bold", classesFor(colorOf(team)).text)}>{view.teams[team]}</span>;
}

function Video({ stream, mirrored, label }: { stream: MediaStream | null; mirrored?: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted aria-label={label} className={cn("aspect-[4/3] w-full rounded-3xl bg-foreground object-cover", mirrored && "-scale-x-100")} />;
}

function CameraBox({ camera }: { camera: ReturnType<typeof useCamera> }) {
  if (camera.state === "on") return <Video stream={camera.stream} mirrored label="Your camera" />;
  return (
    <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 rounded-3xl bg-muted p-5 text-center">
      {camera.state === "blocked" ? (
        <>
          <CameraOff className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="max-w-xs text-sm text-muted-foreground">The camera is blocked. Allow it in your browser&rsquo;s site settings, or act anyway: your team still guesses in the chat.</p>
          <Button variant="outline" onClick={camera.start}>
            Try Again
          </Button>
        </>
      ) : (
        <>
          <Camera className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="max-w-xs text-sm text-muted-foreground">Everyone sees your camera while you act. No sound is sent.</p>
          <Button onClick={camera.start} disabled={camera.state === "asking"}>
            <Camera aria-hidden="true" />
            Turn On Camera
          </Button>
        </>
      )}
    </div>
  );
}

function Choosing({ view, send, camera }: { view: CharadesView; send: Send; camera: ReturnType<typeof useCamera> }) {
  const turn = view.turn!;
  const me = view.you;
  const actor = view.players.find((p) => p.key === turn.actor);
  const onActingTeam = me?.team === turn.team;
  const choosing = me?.team === turn.chooser;
  const amActor = turn.actor === me?.key;
  const [custom, setCustom] = useState("");

  return (
    <div className="space-y-5">
      <p className="text-lg">
        <TeamName view={view} team={turn.team} /> acts next. <TeamName view={view} team={turn.chooser} /> picks the film.
      </p>

      {onActingTeam && !turn.actor && (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-muted p-6 text-center">
          <Hand className="size-8 text-primary" aria-hidden="true" />
          <p className="font-bold">Who&rsquo;s acting for your team?</p>
          <Button size="lg" onClick={() => send({ type: "act" })}>
            I&rsquo;ll Act
          </Button>
        </div>
      )}
      {onActingTeam && actor && !amActor && (
        <p className="rounded-3xl bg-muted p-5 text-center">
          <b>{actor.name}</b> is acting. {turn.filmReady ? "The film is picked." : "Waiting for the film…"} Guess in the chat once the timer starts.
        </p>
      )}

      {amActor && (
        <div className="space-y-4">
          <CameraBox camera={camera} />
          {turn.film ? (
            <div className="rounded-3xl border-2 border-dashed border-primary bg-primary/10 p-5 text-center">
              <p className="bp-pixel text-xs text-muted-foreground">Your film</p>
              <p className="bp-display mt-1 text-4xl leading-tight text-balance">{turn.film.title}</p>
              {turn.film.year && (
                <p className="text-sm text-muted-foreground">
                  {turn.film.origin ? originLabel[turn.film.origin] : ""} · {turn.film.year}
                </p>
              )}
            </div>
          ) : (
            <p className="text-center text-muted-foreground">Waiting for <TeamName view={view} team={turn.chooser} /> to pick your film…</p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="lg" disabled={!turn.film} onClick={() => send({ type: "begin" })}>
              Start Acting
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button variant="ghost" onClick={() => send({ type: "unact" })}>
              Let Someone Else Act
            </Button>
          </div>
        </div>
      )}

      {choosing && (
        <div className="space-y-4">
          <p className="font-bold">
            Pick a film for {actor ? actor.name : <TeamName view={view} team={turn.team} />}
            {turn.film && <span className="font-normal text-muted-foreground"> · picked: {turn.film.title}</span>}
          </p>
          <div role="radiogroup" aria-label="Suggested films" className="grid gap-2 sm:grid-cols-3">
            {turn.suggestions.map((f, i) => (
              <button
                key={f.title}
                type="button"
                role="radio"
                aria-checked={turn.film?.title === f.title}
                onClick={() => send({ type: "film", suggestion: i })}
                className={cn(choice, "flex flex-col gap-0.5 p-3")}
              >
                <span className="font-heading text-lg leading-tight font-black">{f.title}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {f.origin ? originLabel[f.origin] : ""} · {f.year}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => send({ type: "shuffle" })}>
              <Shuffle aria-hidden="true" />
              Shuffle
            </Button>
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!custom.trim()) return;
                send({ type: "film", custom });
                setCustom("");
              }}
            >
              <label htmlFor="custom-film" className="sr-only">
                Or type any film
              </label>
              <Input id="custom-film" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={MAX_FILM} placeholder="Or type any film…" autoComplete="off" className="h-10 min-w-0 flex-1 rounded-full px-4" />
              <Button type="submit" variant="outline" disabled={!custom.trim()}>
                Use It
              </Button>
            </form>
          </div>
          <p className="text-sm text-muted-foreground">Your team&rsquo;s chat is hidden from <TeamName view={view} team={turn.team} /> until their turn ends.</p>
        </div>
      )}

      {!onActingTeam && !choosing && (
        <p className="rounded-3xl bg-muted p-5 text-center text-muted-foreground">
          {me?.team == null ? "Join a team from the chat panel to play. " : ""}
          Waiting for the actor and the film…
        </p>
      )}
    </div>
  );
}

function Countdown({ endsAt, offset, onZero }: { endsAt: number; offset: number; onZero(): void }) {
  const [now, setNow] = useState(0);
  const fired = useRef(false);
  const lastBeep = useRef<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const t = Date.now() + offset;
      setNow(t);
      const left = endsAt - t;
      const second = Math.ceil(left / 1000);
      if (second <= 5 && second > 0 && lastBeep.current !== second) {
        lastBeep.current = second;
        playSound("tap");
      }
      if (left <= 0 && !fired.current) {
        fired.current = true;
        onZero();
      }
    };
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 250);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [endsAt, offset, onZero]);
  const left = now ? endsAt - now : endsAt - endsAt;
  const urgent = now !== 0 && left <= 10_000;
  return (
    <p role="timer" aria-label={`${clock(left)} left`} className={cn("font-heading text-4xl font-black tabular-nums", urgent && "text-highlight")}>
      {now ? clock(left) : "…"}
    </p>
  );
}

function Acting({
  view,
  room,
  camera,
  remote,
  amActor,
}: {
  view: CharadesView;
  room: Room;
  camera: ReturnType<typeof useCamera>;
  remote: ReturnType<typeof useReceiveVideo>;
  amActor: boolean;
}) {
  const turn = view.turn!;
  const actor = view.players.find((p) => p.key === turn.actor);
  const guessing = view.you?.team === turn.team && !amActor;
  const timeUp = useCallback(() => room.send({ type: "timeUp" }), [room]);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p>
          <b>{actor?.name ?? "The actor"}</b> acts for <TeamName view={view} team={turn.team} />
        </p>
        <Countdown endsAt={turn.endsAt!} offset={room.offset} onZero={timeUp} />
      </div>
      {amActor ? (
        <CameraBox camera={camera} />
      ) : !turn.camera ? (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-3xl bg-muted p-5 text-center text-muted-foreground">
          <VideoOff className="size-8" aria-hidden="true" />
          <p className="max-w-xs text-sm">{actor?.name ?? "The actor"} is acting without a camera. Guess from the chat.</p>
        </div>
      ) : remote.state === "playing" ? (
        <Video stream={remote.stream} label={`${actor?.name ?? "The actor"}'s camera`} />
      ) : (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-3xl bg-muted p-5 text-center text-muted-foreground">
          {remote.state === "failed" ? <VideoOff className="size-8" aria-hidden="true" /> : <Camera className="size-8 animate-pulse motion-reduce:animate-none" aria-hidden="true" />}
          <p className="max-w-xs text-sm">{remote.state === "failed" ? "Video couldn’t connect on this network. Keep guessing in the chat." : "Connecting to the actor’s camera…"}</p>
        </div>
      )}
      {turn.film && (
        <p className="text-center">
          {amActor ? "Act out " : "The film is "}
          <b className="bp-display text-2xl">{turn.film.title}</b>
        </p>
      )}
      {guessing && <p className="text-center text-sm text-muted-foreground">Type your guesses in the chat. The right title scores at once.</p>}
      {amActor && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-center text-sm text-muted-foreground">No talking. Tap Correct on a guess in the chat if it&rsquo;s close enough.</p>
          <Button variant="ghost" onClick={() => room.send({ type: "giveUp" })}>
            <Flag aria-hidden="true" />
            Give Up
          </Button>
        </div>
      )}
    </div>
  );
}

function TurnResult({ view, send }: { view: CharadesView; send: Send }) {
  const turn = view.turn!;
  const guesser = view.players.find((p) => p.key === turn.guessedBy);
  const next = (turn.team + 1) % view.teams.length;
  const last = next === view.firstTeam && view.round >= view.settings.rounds;
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center" aria-live="polite">
      <p className={cn("bp-pixel text-sm", turn.outcome === "guessed" ? classesFor(colorOf(turn.team)).text : "text-muted-foreground")}>
        {turn.outcome === "guessed" ? `+1 to ${view.teams[turn.team]}` : "Not guessed"}
      </p>
      <p className="bp-display text-4xl leading-tight text-balance sm:text-5xl">{turn.film?.title}</p>
      <p className="text-muted-foreground">
        {turn.outcome === "guessed" ? `${guesser?.name ?? "Someone"} got it in ${clock(turn.seconds * 1000)}` : turn.outcome === "timeup" ? "Time ran out" : "The actor gave up"}
      </p>
      <Button size="lg" className="mt-2" onClick={() => send({ type: "next" })}>
        {last ? (
          <>
            <Trophy aria-hidden="true" />
            See Final Scores
          </>
        ) : (
          <>
            Next: {view.teams[next]}
            <ArrowRight aria-hidden="true" />
          </>
        )}
      </Button>
    </div>
  );
}

function Final({ view, send }: { view: CharadesView; send: Send }) {
  const best = Math.max(...view.scores);
  const winners = view.teams.filter((_, i) => view.scores[i] === best);
  const headline = winners.length === view.teams.length ? "It's a draw" : winners.length === 1 ? `${winners[0]} wins` : `${winners.join(" and ")} share the win`;
  const ranked = view.teams.map((name, i) => ({ name, i, score: view.scores[i] })).sort((a, b) => b.score - a.score || a.i - b.i);
  return (
    <div className="flex flex-col items-center gap-5 py-2 text-center">
      <h1 className="bp-display text-4xl leading-tight text-balance sm:text-5xl">{headline}</h1>
      <ol className="w-full max-w-sm divide-y divide-border text-left">
        {ranked.map((t) => (
          <li key={t.i} className="flex items-start justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className={cn("font-bold", classesFor(colorOf(t.i)).text)}>{t.name}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {view.log
                  .filter((l) => l.team === t.i && l.outcome === "guessed")
                  .map((l) => l.film)
                  .join(", ")}
              </span>
            </span>
            <span className="font-heading text-2xl font-black tabular-nums">{t.score}</span>
          </li>
        ))}
      </ol>
      {view.you?.host ? (
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="lg" onClick={() => send({ type: "rematch" })}>
            <RotateCcw aria-hidden="true" />
            Play Again
          </Button>
          <Button size="lg" variant="outline" onClick={() => send({ type: "lobby" })}>
            <Users aria-hidden="true" />
            Back to Lobby
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground">The host can start another game.</p>
      )}
    </div>
  );
}

/* ---------------- chat ---------------- */

function Chat({ view, send }: { view: CharadesView; send: Send }) {
  const [text, setText] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const turn = view.turn;
  const me = view.you;
  const amActor = !!turn && turn.actor === me?.key;
  const live = view.phase === "choosing" || view.phase === "acting";
  const guessing = view.phase === "acting" && me?.team === turn?.team && !amActor;
  const muted = live && amActor && (view.phase === "acting" || turn!.filmReady);
  const turnStart = turn?.startedAt ?? Infinity;
  const last = view.chat.at(-1)?.id;

  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);

  const placeholder = muted ? "You're acting: no typing" : guessing ? "Type your guess…" : "Message everyone…";
  const notice =
    live && turn && me?.team === turn.team
      ? "Other teams' messages are hidden from your team during your turn."
      : live && turn && me?.team != null
        ? `${view.teams[turn.team]} can't see your messages this turn.`
        : null;

  return (
    <aside className="flex h-[28rem] flex-col rounded-3xl border border-border bg-card shadow-clay lg:sticky lg:top-24 lg:h-[calc(100dvh-11rem)]" aria-label="Chat">
      <div className="border-b border-border px-4 py-3">
        <h2 className="font-heading font-black">Chat</h2>
        {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
        {view.phase !== "lobby" && me?.team == null && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {view.teams.map((t, i) => (
              <Button key={i} size="sm" variant="outline" onClick={() => send({ type: "team", team: i })}>
                Join {t}
              </Button>
            ))}
          </div>
        )}
      </div>
      <ol ref={list} className="flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-3" aria-live="polite">
        {view.chat.map((m) => (
          <Message key={m.id} m={m} view={view} canConfirm={amActor && view.phase === "acting" && m.kind === "guess" && m.team === turn?.team && m.at >= turnStart} send={send} />
        ))}
      </ol>
      <form
        className="flex gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          send({ type: "chat", text });
          setText("");
        }}
      >
        <label htmlFor="chat-text" className="sr-only">
          {guessing ? "Your guess" : "Message"}
        </label>
        <Input id="chat-text" value={text} onChange={(e) => setText(e.target.value)} disabled={muted} maxLength={MAX_TEXT} placeholder={placeholder} autoComplete="off" className="h-11 min-w-0 flex-1 rounded-full px-4" />
        <Button type="submit" size="icon-lg" aria-label="Send" disabled={muted || !text.trim()}>
          <Send aria-hidden="true" />
        </Button>
      </form>
    </aside>
  );
}

function Message({ m, view, canConfirm, send }: { m: ChatMessage; view: CharadesView; canConfirm: boolean; send: Send }) {
  if (m.kind === "system") return <li className="text-center text-xs font-bold text-muted-foreground">{m.text}</li>;
  const c = m.team !== null ? classesFor(colorOf(m.team)) : null;
  return (
    <li className={cn("rounded-2xl px-3 py-2", m.kind === "correct" ? "bg-player-3/15" : "bg-muted")}>
      <span className="flex items-center justify-between gap-2">
        <span className={cn("text-xs font-bold", c?.text ?? "text-muted-foreground")}>
          {m.name}
          {m.key === view.you?.key && " (you)"}
          {m.kind !== "chat" && <span className="font-normal text-muted-foreground"> · guess</span>}
        </span>
        {m.kind === "correct" && <Check className="size-4 text-player-3" aria-label="Correct" />}
      </span>
      <span className="block text-sm break-words">{m.text}</span>
      {canConfirm && (
        <Button size="sm" variant="outline" className="mt-1.5" onClick={() => send({ type: "confirm", message: m.id })}>
          <Check aria-hidden="true" />
          Correct
        </Button>
      )}
    </li>
  );
}
