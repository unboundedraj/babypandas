"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Crown,
  Play,
  RotateCcw,
  Trophy,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import {
  ConnectionChip,
  NameGate,
  RoomMessage,
  ShareBox,
  useJoinName,
} from "@/components/rooms/room-ui";
import { Button } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { playerId as getPlayerId, roomCreateKey } from "@/lib/rooms/identity";
import {
  connectRoom,
  roomsEnabled,
  type RoomStatus,
  type RoomTransport,
} from "@/lib/rooms/transport";
import { countPlay } from "@/lib/count-play";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import {
  classesFor,
  confettiHex,
  isPlayerColor,
  PLAYER_COLORS,
} from "../colors";
import { Arena } from "./arena";
import {
  applyPose,
  applyRemoteCrash,
  applySnapshot,
  createWorld,
  hideQuietShips,
  parseCrash,
  parsePose,
  parseShots,
  parseSnapshot,
  poseOf,
  snapshot,
  type World,
} from "./engine";
import { ShipIcon } from "./hud";
import {
  END_GRACE_MS,
  MIN_SHIPS,
  ROCK_MINUTES,
  isRoomCode,
  type RockMinutes,
  type RockRoomView,
} from "./room";
import type { RockCreateInfo } from "./setup";

const PARTY = "rock-room";
const POSE_MS = 80;
const WORLD_MS = 100;
const STALE_MS = 2500;
/** Errors that only mean someone else closed the round first. */
const QUIET_ERRORS = ["No round is on.", "The round isn't over yet."];

type Send = (message: unknown) => void;
type Flight = (message: Record<string, unknown>) => void;

const colorIndex = (color: string) =>
  Math.max(0, PLAYER_COLORS.indexOf(isPlayerColor(color) ? color : "player-1"));
const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function useRockRoom(code: string, name: string | null) {
  const [view, setView] = useState<RockRoomView | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const offsetRef = useRef(0);
  const transport = useRef<RoomTransport | null>(null);
  const flightRef = useRef<Flight | null>(null);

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
      const m = raw as Record<string, unknown>;
      if (m.type === "state" && m.room) {
        const room = m.room as RockRoomView;
        offsetRef.current = room.now - Date.now();
        setView(room);
      } else if (
        m.type === "pose" ||
        m.type === "world" ||
        m.type === "crash"
      ) {
        flightRef.current?.(m);
      } else if (
        m.type === "error" &&
        typeof m.message === "string" &&
        !QUIET_ERRORS.includes(m.message)
      )
        toast.error(m.message);
    });
    return () => {
      offStatus();
      offMessage();
      t.close();
      transport.current = null;
    };
  }, [code, name]);

  const send: Send = useCallback(
    (message) => transport.current?.send(message),
    [],
  );
  return { view, status, offsetRef, send, flightRef };
}

export function RockRoomScreen({ code }: { code: string }) {
  const { name, ready, setName } = useJoinName();
  const room = useRockRoom(code, ready ? name : null);
  const { view, status, send } = room;
  useWakeLock(view?.phase === "playing");

  // The creator's chosen round length, once they are host.
  const configured = useRef(false);
  useEffect(() => {
    if (configured.current || !view?.you?.host || view.phase !== "lobby")
      return;
    configured.current = true;
    let info: RockCreateInfo | null = null;
    try {
      info = JSON.parse(sessionStorage.getItem(roomCreateKey(code)) ?? "null");
      sessionStorage.removeItem(roomCreateKey(code));
    } catch {
      info = null;
    }
    if (info && ROCK_MINUTES.includes(info.minutes))
      send({ type: "settings", minutes: info.minutes });
  }, [code, send, view]);

  if (!roomsEnabled) {
    return (
      <RoomMessage
        title="Rooms aren’t switched on yet"
        text="This copy of babypandas has no room server. You can still play solo."
        href="/games/rock-blaster"
        action="Play Solo"
      />
    );
  }
  if (!isRoomCode(code)) {
    return (
      <RoomMessage
        title="That room code doesn’t look right"
        text="Room codes have 5 letters and numbers, like K7P2Q."
        href="/games"
        action="See All Games"
      />
    );
  }
  if (!name && ready) {
    return (
      <div className="px-4 py-12">
        <NameGate code={code} onJoin={setName} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/games/rock-blaster"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Rock Blaster
        </Link>
        <div className="flex items-center gap-3">
          <ConnectionChip status={status} />
          <p
            className="font-mono text-sm font-black tracking-[0.15em] text-muted-foreground"
            translate="no"
          >
            {code}
          </p>
        </div>
      </div>
      {!view ? (
        <p
          className="py-20 text-center text-muted-foreground"
          aria-live="polite"
        >
          Joining the room…
        </p>
      ) : view.phase === "lobby" ? (
        <Lobby code={code} view={view} send={send} />
      ) : (
        <Match key={view.round} view={view} room={room} />
      )}
    </div>
  );
}

/* ---------------- lobby ---------------- */

function Lobby({
  code,
  view,
  send,
}: {
  code: string;
  view: RockRoomView;
  send: Send;
}) {
  const host = !!view.you?.host;
  const ready = view.seats.filter((s) => s.connected).length >= MIN_SHIPS;
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-clay sm:p-6">
        <div>
          <h1 className="bp-display text-4xl">Pilots</h1>
          <p className="mt-1 text-muted-foreground">
            {!view.you
              ? "This room is full or the round has started."
              : host
                ? "Start when everyone is in. Up to 4 ships."
                : "Waiting for the host to start."}
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {view.seats.map((s) => (
            <li
              key={s.key}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-2xl bg-muted px-3 py-2",
                !s.connected && "opacity-60",
              )}
            >
              <ShipIcon color={s.color} className="size-6" />
              <span className="min-w-0 flex-1 truncate font-bold">
                {s.name}
                {s.key === view.you?.key && (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    (you)
                  </span>
                )}
              </span>
              {s.key === view.hostKey && (
                <Crown className="size-4 text-player-4" aria-label="Host" />
              )}
            </li>
          ))}
          {Array.from(
            { length: Math.max(0, 4 - view.seats.length) },
            (_, i) => (
              <li
                key={`free-${i}`}
                className="flex min-h-12 items-center rounded-2xl border border-dashed border-border px-3 py-2 text-sm text-muted-foreground"
              >
                Open seat
              </li>
            ),
          )}
        </ul>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Round length</legend>
          <div
            role="radiogroup"
            aria-label="Round length"
            className="flex flex-wrap gap-2"
          >
            {ROCK_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={view.minutes === m}
                disabled={!host}
                onClick={() =>
                  send({ type: "settings", minutes: m as RockMinutes })
                }
                className={cn(
                  "min-h-11 rounded-full border border-border px-4 text-sm font-bold outline-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay disabled:pointer-events-none",
                  !host && view.minutes !== m && "opacity-60",
                )}
              >
                {m} min
              </button>
            ))}
          </div>
        </fieldset>
        {host && (
          <Button
            size="lg"
            onClick={() => (countPlay("rock-blaster"), send({ type: "start" }))}
            disabled={!ready}
          >
            <Play aria-hidden="true" />
            {ready ? "Start Round" : "Waiting for Players…"}
          </Button>
        )}
      </div>
      <ShareBox
        code={code}
        shareTitle="Play Rock Blaster with me on babypandas"
      />
    </div>
  );
}

/* ---------------- the match ---------------- */

function Match({
  view,
  room,
}: {
  view: RockRoomView;
  room: ReturnType<typeof useRockRoom>;
}) {
  const { send, offsetRef, flightRef } = room;
  const record = useRecordGame();
  const myKey = view.you?.key ?? null;
  const authority = !!myKey && view.hostKey === myKey;
  const [firstWorld] = useState(() =>
    createWorld({
      seed: view.seed,
      seats: [...view.seats]
        .sort((x, y) => x.key.localeCompare(y.key))
        .map((s) => ({
          id: s.key,
          name: s.name,
          color: colorIndex(s.color),
          local: s.key === myKey,
        })),
      mode: "online",
      authority,
    }),
  );
  const worldRef = useRef<World | null>(firstWorld);
  const lastPose = useRef<Record<string, number>>({});
  const sent = useRef({
    pose: 0,
    world: 0,
    bullets: new Set<number>(),
    ended: false,
  });
  const viewRef = useRef(view);
  const [clockState, setClockState] = useState<{
    phase: "countdown" | "on" | "up";
    left: number;
  }>({ phase: "countdown", left: 3 });
  const [scores, setScores] = useState<Record<string, number>>({});

  useEffect(() => {
    viewRef.current = view;
  });

  // The host role moved to this device: take over the rocks.
  useEffect(() => {
    const w = worldRef.current;
    if (!w || w.authority === authority) return;
    w.authority = authority;
    if (authority) {
      w.saucerIn = 10;
      w.nextId =
        Math.max(
          w.nextId,
          ...w.rocks.map((r) => r.id),
          ...w.bullets.map((b) => b.id),
        ) + 1000;
    }
  }, [authority]);

  // Flight messages from the others.
  useEffect(() => {
    flightRef.current = (m) => {
      const w = worldRef.current;
      if (!w) return;
      const k = typeof m.k === "string" ? m.k : null;
      if (m.type === "pose" && k) {
        const pose = parsePose(m.p);
        const shots = parseShots(m.b);
        if (pose && shots) {
          applyPose(w, k, pose, shots);
          lastPose.current[k] = performance.now();
        }
      } else if (m.type === "world" && !w.authority) {
        const snap = parseSnapshot(m.s);
        if (snap) applySnapshot(w, snap);
      } else if (m.type === "crash" && k && w.authority) {
        const c = parseCrash(m.c);
        if (c) applyRemoteCrash(w, k, c);
      }
    };
    return () => {
      flightRef.current = null;
    };
  }, [flightRef]);

  const onFrame = useCallback(
    (now: number) => {
      const w = worldRef.current;
      const v = viewRef.current;
      if (!w || v.startedAt === null || v.endsAt === null) return;
      const serverNow = Date.now() + offsetRef.current;
      const phase =
        serverNow < v.startedAt
          ? "countdown"
          : serverNow < v.endsAt
            ? "on"
            : "up";
      const left =
        phase === "countdown"
          ? Math.ceil((v.startedAt - serverNow) / 1000)
          : Math.ceil((v.endsAt - serverNow) / 1000);
      setClockState((c) =>
        c.phase === phase && c.left === left ? c : { phase, left },
      );

      const s = sent.current;
      const mine = myKey ? w.ships.find((x) => x.id === myKey) : null;
      if (phase === "on" && mine && now - s.pose >= POSE_MS) {
        s.pose = now;
        const fresh = w.bullets.filter(
          (b) => b.owner === myKey && !s.bullets.has(b.id),
        );
        for (const b of fresh) s.bullets.add(b.id);
        if (s.bullets.size > 200)
          s.bullets = new Set(
            w.bullets.filter((b) => b.owner === myKey).map((b) => b.id),
          );
        send({
          type: "pose",
          p: poseOf(mine),
          b: fresh.length
            ? fresh.map((b) => [
                b.id,
                Math.round(b.x * 10) / 10,
                Math.round(b.y * 10) / 10,
                Math.round(b.vx),
                Math.round(b.vy),
                Math.round(b.life * 100) / 100,
              ])
            : undefined,
        });
      }
      if (phase === "on" && w.authority && now - s.world >= WORLD_MS) {
        s.world = now;
        send({ type: "world", s: snapshot(w) });
      }
      if (w.crashes.length) {
        if (!w.authority)
          for (const c of w.crashes) send({ type: "crash", c: c.crash });
        w.crashes = [];
      }
      hideQuietShips(w, (id) => now - (lastPose.current[id] ?? now) > STALE_MS);
      if (phase === "up" && !s.ended && v.phase === "playing") {
        const late = serverNow >= v.endsAt + END_GRACE_MS + 500;
        if (w.authority || late) {
          s.ended = true;
          send({
            type: "end",
            scores: Object.fromEntries(w.ships.map((x) => [x.id, x.score])),
          });
        }
      }
      const next = Object.fromEntries(w.ships.map((x) => [x.id, x.score]));
      setScores((old) =>
        Object.keys(next).every((k) => old[k] === next[k]) ? old : next,
      );
    },
    [myKey, offsetRef, send],
  );

  // Save the result once, and cheer if this device won.
  const recorded = useRef(false);
  useEffect(() => {
    if (view.phase !== "finished" || !view.results || recorded.current) return;
    recorded.current = true;
    const top = view.results[0]?.score ?? 0;
    const winners = view.seats
      .map((s, i) =>
        (view.results!.find((r) => r.key === s.key)?.score ?? 0) === top
          ? i
          : -1,
      )
      .filter((i) => i >= 0);
    const me = view.seats.findIndex((s) => s.key === myKey);
    const draw = winners.length === view.seats.length;
    if (me >= 0) {
      void record({
        id: newRecordId(),
        slug: "rock-blaster",
        mode: "online",
        playedAt: Date.now(),
        players: view.seats.map((s) => ({ name: s.name })),
        me,
        result: draw ? { status: "draw" } : { status: "win", winners },
        durationMs: view.minutes * 60_000,
        variant: `${view.minutes} min round`,
      });
    }
    if (me >= 0 && !draw && winners.includes(me)) {
      playSound("win");
      const mine = view.seats[me];
      celebrate([
        confettiHex[isPlayerColor(mine.color) ? mine.color : "player-1"],
      ]);
    }
  }, [myKey, record, view]);

  const ranking = [...view.seats].sort(
    (a, b) => (scores[b.key] ?? 0) - (scores[a.key] ?? 0),
  );
  const finished = view.phase === "finished";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="bp-pixel text-xs text-muted-foreground">
            {finished
              ? "Round over"
              : clockState.phase === "countdown"
                ? "Get ready"
                : "Time left"}
          </p>
          <p
            className={cn(
              "font-mono text-2xl font-black tabular-nums",
              clockState.phase === "on" &&
                clockState.left <= 10 &&
                "text-highlight",
            )}
            aria-live="off"
          >
            {finished || clockState.phase === "up"
              ? "0:00"
              : clockState.phase === "countdown"
                ? clock(view.minutes * 60_000)
                : clock(clockState.left * 1000)}
          </p>
        </div>
        <Arena
          worldRef={worldRef}
          localId={myKey}
          running={clockState.phase === "on" && !finished}
          onFrame={onFrame}
          label="Rock Blaster play field, online round"
        >
          {clockState.phase === "countdown" && !finished && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              aria-live="assertive"
            >
              <p
                key={clockState.left}
                className="bp-rb-banner bp-pixel text-6xl text-white"
              >
                {Math.max(1, clockState.left)}
              </p>
            </div>
          )}
          {finished && view.results && <Results view={view} send={send} />}
        </Arena>
      </div>
      <aside
        className="self-start rounded-3xl border border-border bg-card p-4 shadow-clay"
        aria-label="Scores"
      >
        <h2 className="bp-pixel mb-3 text-xs text-muted-foreground">Scores</h2>
        <ol className="space-y-2">
          {ranking.map((s, i) => (
            <li
              key={s.key}
              className={cn(
                "flex items-center gap-3 rounded-2xl px-3 py-2",
                s.key === myKey ? "bg-muted" : "",
                !s.connected && "opacity-60",
              )}
            >
              <span className="w-4 text-sm font-bold text-muted-foreground tabular-nums">
                {i + 1}
              </span>
              <ShipIcon color={s.color} className="size-5" />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate font-bold",
                  classesFor(s.color).text,
                )}
              >
                {s.name}
              </span>
              {!s.connected && (
                <WifiOff
                  className="size-4 text-muted-foreground"
                  aria-label="Disconnected"
                />
              )}
              <span className="font-black tabular-nums">
                {(scores[s.key] ?? 0).toLocaleString("en-US")}
              </span>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}

function Results({ view, send }: { view: RockRoomView; send: Send }) {
  const results = view.results ?? [];
  const top = results[0]?.score ?? 0;
  const host = !!view.you?.host;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-[color-mix(in_oklab,var(--rb-space)_70%,transparent)] p-4 text-center backdrop-blur-[2px]">
      <p className="bp-pixel text-sm text-white/70">Round over</p>
      <ol className="w-full max-w-xs space-y-2">
        {results.map((r, i) => (
          <li
            key={r.key}
            className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 text-white"
          >
            <span className="w-5 font-bold tabular-nums">{i + 1}</span>
            <ShipIcon color={r.color} className="size-5" />
            <span className="min-w-0 flex-1 truncate text-left font-bold">
              {r.name}
            </span>
            {r.score === top && top > 0 && (
              <Trophy
                className="size-4 text-[var(--rb-ship-4)]"
                aria-label="Winner"
              />
            )}
            <span className="font-black tabular-nums">
              {r.score.toLocaleString("en-US")}
            </span>
          </li>
        ))}
      </ol>
      {host ? (
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            size="lg"
            onClick={() => {
              countPlay("rock-blaster");
              send({ type: "again" });
              send({ type: "start" });
            }}
          >
            <RotateCcw aria-hidden="true" />
            Play Again
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="bg-card"
            onClick={() => send({ type: "lobby" })}
          >
            Back to Lobby
          </Button>
        </div>
      ) : (
        <p className="text-sm text-white/70">Waiting for the host…</p>
      )}
    </div>
  );
}
