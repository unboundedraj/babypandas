"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Crown, Play, RotateCcw, Trophy, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { ConnectionChip, NameGate, RoomMessage, ShareBox, useJoinName } from "@/components/rooms/room-ui";
import { Button } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { countPlay } from "@/lib/count-play";
import { motionReducedNow } from "@/lib/motion";
import { playerId as getPlayerId, roomCreateKey } from "@/lib/rooms/identity";
import { connectRoom, roomsEnabled, type RoomStatus, type RoomTransport } from "@/lib/rooms/transport";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { classesFor, confettiHex, isPlayerColor, type PlayerColor } from "../colors";
import { IDLE, STEP, TARGETS, applySnapshot, driveTank, moveShell, newGame, parseSnapshot, snapshot, step, type Input, type Seat, type State, type TankEvent, type Target } from "./engine";
import { TankPad } from "./pad";
import { Banner, merge, Overlay, readKeys } from "./play";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";
import { isRoomCode, type TankRoomView } from "./room";
import type { TankCreateInfo } from "./setup";

const PARTY = "tank-room";
const SNAP_MS = 50;
const INPUT_MS = 100;
const keyIndex = (k: string): Seat => (k === "p1" ? 1 : 0);
const toBits = (i: Input) => (i.up ? 1 : 0) | (i.down ? 2 : 0) | (i.left ? 4 : 0) | (i.right ? 8 : 0) | (i.fire ? 16 : 0);
const fromBits = (b: number): Input => ({ up: !!(b & 1), down: !!(b & 2), left: !!(b & 4), right: !!(b & 8), fire: !!(b & 16) });
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const KEY_CODES = ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "NumpadEnter", "Slash", "Period"];

type Send = (message: unknown) => void;
type Live = (message: Record<string, unknown>) => void;

function useTankRoom(code: string, name: string | null) {
  const [view, setView] = useState<TankRoomView | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const offsetRef = useRef(0);
  const transport = useRef<RoomTransport | null>(null);
  const liveRef = useRef<Live | null>(null);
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
        const room = m.room as TankRoomView;
        offsetRef.current = room.now - Date.now();
        setView(room);
      } else if (m.type === "input" || m.type === "snap") liveRef.current?.(m);
      else if (m.type === "error" && typeof m.message === "string") toast.error(m.message);
    });
    return () => {
      offStatus();
      offMessage();
      t.close();
      transport.current = null;
    };
  }, [code, name]);
  const send: Send = useCallback((message) => transport.current?.send(message), []);
  return { view, status, offsetRef, send, liveRef };
}

export function TankRoomScreen({ code }: { code: string }) {
  const { name, ready, setName } = useJoinName();
  const room = useTankRoom(code, ready ? name : null);
  const { view, status, send } = room;
  useWakeLock(view?.phase === "playing");

  // The creator's chosen target, once they are host.
  const configured = useRef(false);
  useEffect(() => {
    if (configured.current || !view?.you?.host || view.phase !== "lobby") return;
    configured.current = true;
    let info: TankCreateInfo | null = null;
    try {
      info = JSON.parse(sessionStorage.getItem(roomCreateKey(code)) ?? "null");
      sessionStorage.removeItem(roomCreateKey(code));
    } catch {
      info = null;
    }
    if (info && (TARGETS as readonly number[]).includes(info.target)) send({ type: "settings", target: info.target });
  }, [code, send, view]);

  if (!roomsEnabled)
    return <RoomMessage title="Rooms aren’t switched on yet" text="This copy of babypandas has no room server. You can still play on one device." href="/games/panda-tanks" action="Play on One Device" />;
  if (!isRoomCode(code)) return <RoomMessage title="That room code doesn’t look right" text="Room codes have 5 letters and numbers, like K7P2Q." href="/games" action="See All Games" />;
  if (!name && ready)
    return (
      <div className="px-4 py-12">
        <NameGate code={code} onJoin={setName} />
      </div>
    );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/games/panda-tanks" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Panda Tanks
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
        <Lobby code={code} view={view} send={send} />
      ) : (
        <Match key={view.round} view={view} room={room} />
      )}
    </div>
  );
}

function TankDot({ color }: { color: PlayerColor }) {
  return <span className={cn("size-3.5 rounded-full", classesFor(color).bg)} aria-hidden="true" />;
}

function Lobby({ code, view, send }: { code: string; view: TankRoomView; send: Send }) {
  const host = !!view.you?.host;
  const ready = view.seats.filter((s) => s.connected).length >= 2;
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-clay sm:p-6">
        <div>
          <h1 className="bp-display text-4xl">Tanks</h1>
          <p className="mt-1 text-muted-foreground">{!view.you ? "This room has two tanks already. You can watch the match." : host ? "Start when your rival is in." : "Waiting for the host to start."}</p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(["p0", "p1"] as const).map((k) => {
            const s = view.seats.find((x) => x.key === k);
            return s ? (
              <li key={k} className={cn("flex min-h-12 items-center gap-3 rounded-2xl bg-muted px-3 py-2", !s.connected && "opacity-60")}>
                <TankDot color={s.color} />
                <span className="min-w-0 flex-1 truncate font-bold">
                  {s.name}
                  {s.key === view.you?.key && <span className="font-normal text-muted-foreground"> (you)</span>}
                </span>
                {s.key === view.hostKey && <Crown className="size-4 text-player-4" aria-label="Host" />}
              </li>
            ) : (
              <li key={k} className="flex min-h-12 items-center rounded-2xl border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
                Open seat
              </li>
            );
          })}
        </ul>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">First to</legend>
          <div role="radiogroup" aria-label="First to" className="flex flex-wrap gap-2">
            {TARGETS.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={view.target === t}
                disabled={!host}
                onClick={() => send({ type: "settings", target: t as Target })}
                className={cn(
                  "min-h-11 rounded-full border border-border px-4 text-sm font-bold outline-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay disabled:pointer-events-none",
                  !host && view.target !== t && "opacity-60",
                )}
              >
                {t} hits
              </button>
            ))}
          </div>
        </fieldset>
        {host && (
          <Button size="lg" onClick={() => (countPlay("panda-tanks"), send({ type: "start" }))} disabled={!ready}>
            <Play aria-hidden="true" />
            {ready ? "Start Match" : "Waiting for Your Rival…"}
          </Button>
        )}
      </div>
      <ShareBox code={code} shareTitle="Play Panda Tanks with me on babypandas" />
    </div>
  );
}

type History = { q: number; input: Input; frames: number };

function Match({ view, room }: { view: TankRoomView; room: ReturnType<typeof useTankRoom> }) {
  const { send, offsetRef, liveRef } = room;
  const record = useRecordGame();
  const myKey = view.you?.key ?? null;
  const mySeat: Seat | null = myKey ? keyIndex(myKey) : null;
  const authority = !!myKey && view.hostKey === myKey;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<State>(newGame(view.seed, view.target));
  const viewRef = useRef(view);
  const remote = useRef<{ input: Input; q: number }>({ input: { ...IDLE }, q: 0 });
  const history = useRef<History[]>([]);
  const lastSnap = useRef<{ at: number; state: State } | null>(null);
  const pendingEvents = useRef<TankEvent[]>([]);
  const ended = useRef(false);
  const touch = useRef<Input>({ ...IDLE });
  const down = useRef(new Set<string>());
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [banner, setBanner] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(3);
  const n0 = view.seats.find((s) => s.key === "p0")?.name ?? "Player 1";
  const n1 = view.seats.find((s) => s.key === "p1")?.name ?? "Player 2";
  const c0 = view.seats.find((s) => s.key === "p0")?.color ?? "player-1";
  const c1 = view.seats.find((s) => s.key === "p1")?.color ?? "player-2";
  const names = useMemo<[string, string]>(() => [n0, n1], [n0, n1]);
  const colors = useMemo<[PlayerColor, PlayerColor]>(() => [c0, c1], [c0, c1]);
  const rival = view.seats.find((s) => s.key !== myKey);
  const rivalGone = view.phase === "playing" && !!myKey && !!rival && !rival.connected;

  useEffect(() => {
    viewRef.current = view;
  });

  // Messages during the match.
  useEffect(() => {
    liveRef.current = (m) => {
      if (m.type === "input" && authority) {
        if (typeof m.i === "number" && typeof m.q === "number") remote.current = { input: fromBits(m.i), q: m.q };
      } else if (m.type === "snap" && !authority) {
        const snap = parseSnapshot(m.s);
        if (!snap) return;
        const s = stateRef.current;
        const own = mySeat !== null ? { ...s.tanks[mySeat] } : null;
        applySnapshot(s, snap);
        lastSnap.current = { at: performance.now(), state: structuredClone(s) };
        // Reconcile our own tank: start from the host's pose and replay controls it hasn't seen yet.
        if (mySeat !== null && own) {
          const ack = typeof m.a === "number" ? m.a : 0;
          history.current = history.current.filter((h) => h.q > ack);
          const t = s.tanks[mySeat];
          if (t.alive) {
            for (const h of history.current) for (let f = 0; f < h.frames; f++) driveTank(s.map, t, h.input, s.tanks[mySeat === 0 ? 1 : 0]);
            // Small corrections glide instead of jumping.
            if (Math.hypot(own.x - t.x, own.y - t.y) < 24 && own.alive) {
              t.x = own.x + (t.x - own.x) * 0.25;
              t.y = own.y + (t.y - own.y) * 0.25;
            }
          }
        }
        if (Array.isArray(m.e)) pendingEvents.current.push(...(m.e as TankEvent[]).slice(0, 30));
      }
    };
    return () => {
      liveRef.current = null;
    };
  }, [authority, liveRef, mySeat]);

  // Keys (either layout drives your tank).
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target) || !KEY_CODES.includes(e.code)) return;
      e.preventDefault();
      down.current.add(e.code);
    };
    const ku = (e: KeyboardEvent) => down.current.delete(e.code);
    const blur = () => down.current.clear();
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => setBanner(null), 1300);
    return () => window.clearTimeout(id);
  }, [banner]);

  // The loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    const fx = new Effects();
    let palette: Palette = readPalette(colors);
    const fit = () => renderer.resize(canvas.clientWidth || 300);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette(colors)));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    if (process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_TEST_HOOKS === "1") (window as unknown as { __pandaTanks?: () => State | null }).__pandaTanks = () => stateRef.current;
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let snapAt = 0;
    let inputAt = 0;
    let seq = 0;
    let lastBits = -1;
    let round = 1;
    let shown: [number, number] = [0, 0];
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const v = viewRef.current;
      const serverNow = Date.now() + offsetRef.current;
      const left = v.startedAt ? v.startedAt - serverNow : 0;
      setCountdown((c) => {
        const n = Math.max(0, Math.ceil(left / 1000));
        return c === n ? c : n;
      });
      const live = v.phase === "playing" && left <= 0;
      const mine = merge(readKeys(down.current, "any"), touch.current);
      if (authority && live) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 8) {
          const inputs: [Input, Input] = mySeat === 0 ? [mine, remote.current.input] : [remote.current.input, mine];
          step(s, inputs);
          acc -= STEP;
          n++;
        }
        if (n === 8) acc = 0;
        if (now - snapAt >= SNAP_MS) {
          snapAt = now;
          send({ type: "snap", s: snapshot(s), a: remote.current.q, e: pendingEvents.current.slice(0, 30) });
          pendingEvents.current = [];
        }
        if (s.phase === "over" && s.winner !== null && !ended.current) {
          ended.current = true;
          send({ type: "end", winner: s.winner === 0 ? "p0" : "p1", scores: [s.scores[0], s.scores[1]] });
        }
      } else if (!authority && live && mySeat !== null) {
        // Predict our own tank, and send our controls.
        acc += dt;
        let frames = 0;
        while (acc >= STEP && frames < 8) {
          if (s.phase === "play") driveTank(s.map, s.tanks[mySeat], mine, s.tanks[mySeat === 0 ? 1 : 0]);
          acc -= STEP;
          frames++;
        }
        const bits = toBits(mine);
        const h = history.current;
        if (h.length && h[h.length - 1].q === seq && bits === lastBits) h[h.length - 1].frames += frames;
        else if (frames) h.push({ q: seq, input: mine, frames });
        if (bits !== lastBits || now - inputAt >= INPUT_MS) {
          seq++;
          lastBits = bits;
          inputAt = now;
          send({ type: "input", q: seq, i: bits });
          h.push({ q: seq, input: mine, frames: 0 });
        }
        if (h.length > 120) h.splice(0, h.length - 120);
      }
      // Between snapshots, shells keep flying and the rival glides.
      if (!authority && lastSnap.current) {
        for (const sh of s.shells) moveShell(s.map, sh, dt);
      }
      // Effects and sounds: the host makes events; the others get them with the snapshots.
      const events = authority ? s.events : pendingEvents.current;
      if (authority) {
        pendingEvents.current.push(...events);
        s.events = [];
      } else pendingEvents.current = [];
      if (events.length) {
        fx.consume(events, palette, !motionReducedNow());
        for (const e of events) {
          const name = soundFor(e);
          if (name) playSound(name);
          if (e.type === "round" && s.phase !== "over") setBanner(e.winner === null ? "Both hit: no point" : `${names[e.winner]} scores`);
        }
      }
      if (s.round !== round) {
        round = s.round;
        fx.clear();
        history.current = [];
        setBanner(`Round ${s.round}`);
      }
      if (s.scores[0] !== shown[0] || s.scores[1] !== shown[1]) {
        shown = [s.scores[0], s.scores[1]];
        setScores(shown);
      }
      fx.track(s);
      fx.update(dt);
      renderer.draw(s, fx, palette, now / 1000, !motionReducedNow());
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loop reads the latest view through refs
  }, [authority, mySeat]);

  // Save the result once, and cheer when this device won.
  const saved = useRef(false);
  useEffect(() => {
    if (view.phase !== "finished" || !view.result || saved.current || mySeat === null) return;
    saved.current = true;
    const winner = keyIndex(view.result.winner);
    if (winner === mySeat) celebrate([confettiHex[isPlayerColor(colors[winner]) ? colors[winner] : "player-1"]]);
    void record({
      id: newRecordId(),
      slug: "panda-tanks",
      mode: "online",
      playedAt: Date.now(),
      players: [{ name: names[0] }, { name: names[1] }],
      me: mySeat,
      result: { status: "win", winners: [winner] },
      variant: `First to ${view.target}${view.result.forfeit ? " · forfeit" : ""}`,
    });
  }, [colors, mySeat, names, record, view]);

  const setTouch = useCallback((key: keyof Input, on: boolean) => {
    const t = touch.current;
    touch.current = { ...t, [key]: on };
  }, []);
  const result = view.phase === "finished" ? view.result : null;
  const shownScores = result ? result.scores : scores;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <TankDot color={colors[i]} />
              <div className="flex flex-col">
                <span className="max-w-[9rem] truncate text-sm font-bold">
                  {names[i]}
                  {mySeat === i && <span className="font-normal text-muted-foreground"> (you)</span>}
                </span>
                <span className="text-2xl font-black tabular-nums leading-none">{shownScores[i]}</span>
              </div>
            </div>
          ))}
        </div>
        <span className="bp-pixel text-[10px] text-muted-foreground">First to {view.target}</span>
      </div>
      <p className="sr-only" aria-live="polite">
        {result ? `${names[keyIndex(result.winner)]} wins ${result.scores[keyIndex(result.winner)]} to ${result.scores[1 - keyIndex(result.winner)]}.` : banner ?? ""}
      </p>
      <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--tk-floor)] shadow-clay">
        <canvas ref={canvasRef} role="img" aria-label="Panda Tanks courtyard" className="block aspect-[8/5] w-full touch-none select-none" />
        {view.phase === "playing" && countdown > 0 && (
          <Overlay>
            <p className="bp-display text-7xl tabular-nums">{countdown}</p>
            <p className="text-sm text-muted-foreground">{mySeat === null ? "You’re watching." : `You drive the ${mySeat === 0 ? "first" : "second"} tank (${names[mySeat]}).`}</p>
          </Overlay>
        )}
        {view.phase === "playing" && countdown === 0 && <Banner text={banner} />}
        {rivalGone && (
          <Overlay>
            <WifiOff className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-lg font-bold">{rival?.name} lost the connection.</p>
            <p className="text-sm text-muted-foreground">Wait for them to come back, or take the win.</p>
            <Button size="lg" onClick={() => send({ type: "forfeit" })}>
              <Trophy aria-hidden="true" />
              Take the Win
            </Button>
          </Overlay>
        )}
        {result && (
          <Overlay>
            <p className="bp-pixel text-sm text-muted-foreground">{result.forfeit ? "Won by forfeit" : "Match over"}</p>
            <p className="bp-display text-5xl sm:text-6xl">{names[keyIndex(result.winner)]} wins</p>
            <p className="text-xl font-black tabular-nums">
              {result.scores[0]} – {result.scores[1]}
            </p>
            {view.you?.host ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="lg" onClick={() => (countPlay("panda-tanks"), send({ type: "again" }))} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Button size="lg" variant="outline" onClick={() => send({ type: "lobby" })}>
                  Back to Lobby
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Waiting for the host to start the next match.</p>
            )}
          </Overlay>
        )}
      </div>
      {mySeat !== null && view.phase === "playing" && (
        <div className="mx-auto mt-4 hidden max-w-sm pointer-coarse:block">
          <TankPad label={names[mySeat]} onChange={setTouch} />
        </div>
      )}
      <p className="mt-3 hidden text-center text-sm text-muted-foreground sm:block pointer-coarse:hidden">Arrow keys or W A S D to drive · Space or Enter to fire</p>
    </div>
  );
}
