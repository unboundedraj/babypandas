"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Crown, Play, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { ConnectionChip, NameGate, RoomMessage, ShareBox, useJoinName } from "@/components/rooms/room-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { countPlay } from "@/lib/count-play";
import { playerId as getPlayerId, roomCreateKey } from "@/lib/rooms/identity";
import { connectRoom, roomsEnabled, type RoomStatus, type RoomTransport } from "@/lib/rooms/transport";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { classesFor } from "../colors";
import { ROUNDS, SECONDS, isRoomCode, type Key, type ScribbleView, type Stroke } from "./room";
import { Sketch, Tools } from "./sketch";
import { DIFFICULTIES, DIFFICULTY_LABEL } from "./words";

const PARTY = "scribble-room";
type Send = (message: unknown) => void;
type Ink = (a: Record<string, unknown>) => void;

/** What the creator's browser passes to the new room. */
export interface ScribbleCreateInfo {
  rounds: number;
  seconds: number;
  difficulty: string;
}

function useScribbleRoom(code: string, name: string | null) {
  const [view, setView] = useState<ScribbleView | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [offset, setOffset] = useState(0);
  const transport = useRef<RoomTransport | null>(null);
  const inkRef = useRef<Ink | null>(null);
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
        const room = m.room as ScribbleView;
        setOffset(room.now - Date.now());
        setView(room);
      } else if (m.type === "ink" && m.a) inkRef.current?.(m.a as Record<string, unknown>);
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
  return { view, status, offset, send, inkRef };
}

export function ScribbleRoomScreen({ code }: { code: string }) {
  const { name, ready, setName } = useJoinName();
  const room = useScribbleRoom(code, ready ? name : null);
  const { view, status, send } = room;
  useWakeLock(!!view && view.phase !== "lobby" && view.phase !== "over");

  const configured = useRef(false);
  useEffect(() => {
    if (configured.current || !view?.you?.host || view.phase !== "lobby") return;
    configured.current = true;
    let info: ScribbleCreateInfo | null = null;
    try {
      info = JSON.parse(sessionStorage.getItem(roomCreateKey(code)) ?? "null");
      sessionStorage.removeItem(roomCreateKey(code));
    } catch {
      info = null;
    }
    if (info) send({ type: "settings", settings: { rounds: info.rounds, seconds: info.seconds, difficulty: info.difficulty } });
  }, [code, send, view]);

  if (!roomsEnabled) return <RoomMessage title="Rooms aren’t switched on yet" text="This copy of babypandas has no room server. You can still play on one device." href="/games/panda-scribble" action="Play on One Device" />;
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
        <Link href="/games/panda-scribble" className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Panda Scribble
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
        <Game view={view} room={room} />
      )}
    </div>
  );
}

const chip =
  "min-h-11 rounded-full border border-border px-4 text-sm font-bold outline-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay disabled:pointer-events-none";

function Lobby({ code, view, send }: { code: string; view: ScribbleView; send: Send }) {
  const host = !!view.you?.host;
  const ready = view.seats.filter((s) => s.connected).length >= 2;
  const group = <T extends string | number>(label: string, value: T, options: { value: T; label: string }[], key: string) => (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} disabled={!host} onClick={() => send({ type: "settings", settings: { [key]: o.value } })} className={cn(chip, !host && value !== o.value && "opacity-60")}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5 rounded-3xl border border-border bg-card p-5 shadow-clay sm:p-6">
        <div>
          <h1 className="bp-display text-4xl">Artists</h1>
          <p className="mt-1 text-muted-foreground">{!view.you ? "This room has two players already. You can watch." : host ? "Start when your friend is in." : "Waiting for the host to start."}</p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(["p0", "p1"] as const).map((k) => {
            const s = view.seats.find((x) => x.key === k);
            return s ? (
              <li key={k} className={cn("flex min-h-12 items-center gap-3 rounded-2xl bg-muted px-3 py-2", !s.connected && "opacity-60")}>
                <span className={cn("size-3.5 rounded-full", classesFor(s.color).bg)} aria-hidden="true" />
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
        {group("Rounds each", view.settings.rounds, ROUNDS.map((r) => ({ value: r, label: String(r) })), "rounds")}
        {group("Seconds to draw", view.settings.seconds, SECONDS.map((s) => ({ value: s, label: `${s} s` })), "seconds")}
        {group("Words", view.settings.difficulty, DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] })), "difficulty")}
        {host && (
          <Button size="lg" onClick={() => (countPlay("panda-scribble"), send({ type: "start" }))} disabled={!ready}>
            <Play aria-hidden="true" />
            {ready ? "Start Game" : "Waiting for Your Friend…"}
          </Button>
        )}
      </div>
      <ShareBox code={code} shareTitle="Play Panda Scribble with me on babypandas" />
    </div>
  );
}

function Game({ view, room }: { view: ScribbleView; room: ReturnType<typeof useScribbleRoom> }) {
  const { send, offset, inkRef } = room;
  const record = useRecordGame();
  const me = view.you?.key ?? null;
  const drawing = me === view.drawer && view.phase === "drawing";
  const [strokes, setStrokes] = useState<Stroke[]>(view.strokes);
  const [color, setColor] = useState(0);
  const [text, setText] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const chatEnd = useRef<HTMLDivElement>(null);
  const nameOf = (k: Key) => view.seats.find((s) => s.key === k)?.name ?? (k === "p0" ? "Player 1" : "Player 2");
  const serverNow = now + offset;

  // Fresh views replace the drawing (except while this device is drawing it).
  const lastTurn = useRef(`${view.turn}:${view.phase}`);
  useEffect(() => {
    const key = `${view.turn}:${view.phase}`;
    const turnChanged = key !== lastTurn.current;
    lastTurn.current = key;
    if (!drawing || turnChanged) setStrokes(view.strokes);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the server sends new strokes
  }, [view.strokes, view.turn, view.phase]);
  // Live ink from the drawer.
  useEffect(() => {
    inkRef.current = (a) => {
      if (a.type === "ink") setStrokes((s) => [...s, a.stroke as Stroke]);
      else if (a.type === "inkMore") setStrokes((s) => (s.length ? [...s.slice(0, -1), { ...s[s.length - 1], p: [...s[s.length - 1].p, ...(a.p as number[])] }] : s));
      else if (a.type === "undo") setStrokes((s) => s.slice(0, -1));
      else if (a.type === "clear") setStrokes([]);
    };
    return () => {
      inkRef.current = null;
    };
  }, [inkRef]);

  // The clock: ask the server to move on when time is up, and for fresh hints.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const once = (k: string, msg: unknown) => {
      if (asked.current.has(k)) return;
      asked.current.add(k);
      send(msg);
    };
    const t = `${view.turn}`;
    if (view.phase === "choosing" && view.chooseUntil && serverNow >= view.chooseUntil + 300) once(`c${t}`, { type: "timeup" });
    if (view.phase === "drawing" && view.endsAt && view.startedAt) {
      if (serverNow >= view.endsAt + 300) once(`d${t}`, { type: "timeup" });
      const f = (serverNow - view.startedAt) / (view.endsAt - view.startedAt);
      if (me && me !== view.drawer) {
        if (f >= 0.5) once(`h1${t}`, { type: "tick" });
        if (f >= 0.8) once(`h2${t}`, { type: "tick" });
      }
    }
    if (view.phase === "reveal" && view.revealUntil && serverNow >= view.revealUntil + 200) once(`r${t}`, { type: "next" });
  }, [me, send, serverNow, view]);

  // Sounds and the scroll of the chat.
  const lastChat = useRef(view.chat.length ? view.chat[view.chat.length - 1].id : 0);
  useEffect(() => {
    const newest = view.chat[view.chat.length - 1];
    if (newest && newest.id !== lastChat.current) {
      lastChat.current = newest.id;
      if (newest.kind === "correct") playSound("win");
      else if (newest.kind === "close") playSound("beep");
      else if (newest.kind === "guess") playSound("tap");
    }
    chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [view.chat]);

  // Save the result once.
  const saved = useRef(-1);
  useEffect(() => {
    if (view.phase !== "over" || !me || saved.current === view.turn) return;
    saved.current = view.turn;
    const { p0, p1 } = view.scores;
    const winners = p0 === p1 ? [0, 1] : [p0 > p1 ? 0 : 1];
    if (winners.length === 1 && winners[0] === (me === "p0" ? 0 : 1)) celebrate(["#3b82f6", "#ec4899"]);
    void record({
      id: newRecordId(),
      slug: "panda-scribble",
      mode: "online",
      playedAt: Date.now(),
      players: [{ name: nameOf("p0") }, { name: nameOf("p1") }],
      me: me === "p0" ? 0 : 1,
      result: winners.length === 2 ? { status: "draw" } : { status: "win", winners },
      variant: `${view.settings.rounds} rounds · ${DIFFICULTY_LABEL[view.settings.difficulty]}`,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per finished game
  }, [view.phase]);

  const onStart = useCallback((st: Stroke) => {
    setStrokes((s) => [...s, st]);
    send({ type: "ink", stroke: st });
  }, [send]);
  const onMore = useCallback((p: number[]) => {
    setStrokes((s) => (s.length ? [...s.slice(0, -1), { ...s[s.length - 1], p: [...s[s.length - 1].p, ...p] }] : s));
    send({ type: "inkMore", p });
  }, [send]);

  const left = view.endsAt ? Math.max(0, view.endsAt - serverNow) : 0;
  const total = view.settings.seconds * 1000;
  const chooseLeft = view.chooseUntil ? Math.max(0, Math.ceil((view.chooseUntil - serverNow) / 1000)) : 0;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    send({ type: "guess", text: t });
    setText("");
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            {(["p0", "p1"] as const).map((k) => {
              const s = view.seats.find((x) => x.key === k);
              return (
                <div key={k} className="flex items-center gap-2">
                  <span className={cn("size-3 rounded-full", classesFor(s?.color ?? "player-1").bg)} aria-hidden="true" />
                  <div className="flex flex-col">
                    <span className="max-w-[8rem] truncate text-sm font-bold">
                      {nameOf(k)}
                      {k === view.drawer && view.phase !== "over" && <span className="font-normal text-muted-foreground"> ✎</span>}
                    </span>
                    <span className="text-xl font-black leading-none tabular-nums">{view.scores[k]}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <span className="bp-pixel text-[10px] text-muted-foreground">
            Turn {Math.min(view.turn + 1, view.totalTurns)}/{view.totalTurns}
          </span>
        </div>
        {view.phase === "drawing" && (
          <div className="mb-3 flex items-center gap-3">
            <p className="min-w-0 flex-1 truncate font-mono text-xl font-black tracking-[0.25em]" aria-label={drawing ? `Your word: ${view.word}` : `Word: ${view.hint?.replace(/_/g, " blank").trim()}`}>
              {drawing ? view.word : view.hint}
            </p>
            <div className="h-2.5 w-28 overflow-hidden rounded-full bg-muted sm:w-40" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
              <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(left / total) * 100}%` }} />
            </div>
            <span className="w-8 text-right font-black tabular-nums">{Math.ceil(left / 1000)}</span>
          </div>
        )}
        <div className="relative">
          <Sketch strokes={strokes} canDraw={drawing} color={color} onStart={onStart} onMore={onMore} label={drawing ? "Your drawing" : `${nameOf(view.drawer)}'s drawing`} className="shadow-clay" />
          {view.phase === "choosing" && (
            <Cover>
              {me === view.drawer ? (
                <>
                  <p className="text-sm font-bold">Pick a word to draw</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {view.choices.map((w, i) => (
                      <Button key={w} size="lg" variant={i === 1 ? "default" : "outline"} onClick={() => send({ type: "choose", index: i })}>
                        {w}
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">The first one is picked in {chooseLeft} s.</p>
                </>
              ) : (
                <p className="text-lg font-bold">{nameOf(view.drawer)} is picking a word…</p>
              )}
            </Cover>
          )}
          {view.phase === "reveal" && view.last && (
            <Cover>
              <p className="bp-pixel text-xs text-muted-foreground">{view.last.guessed ? "Guessed it" : "Time's up"}</p>
              <p className="bp-display text-5xl">{view.last.word}</p>
              {view.last.guessed && (
                <p className="text-sm text-muted-foreground">
                  +{view.last.points.p0} {nameOf("p0")} · +{view.last.points.p1} {nameOf("p1")}
                </p>
              )}
            </Cover>
          )}
          {view.phase === "over" && (
            <Cover>
              <p className="bp-pixel text-xs text-muted-foreground">Game over</p>
              <p className="bp-display text-5xl">{view.scores.p0 === view.scores.p1 ? "It's a tie" : `${nameOf(view.scores.p0 > view.scores.p1 ? "p0" : "p1")} wins`}</p>
              <p className="text-xl font-black tabular-nums">
                {view.scores.p0} – {view.scores.p1}
              </p>
              {view.you?.host ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="lg" onClick={() => (countPlay("panda-scribble"), send({ type: "again" }))} autoFocus>
                    <RotateCcw aria-hidden="true" />
                    Play Again
                  </Button>
                  <Button size="lg" variant="outline" onClick={() => send({ type: "lobby" })}>
                    Back to Lobby
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Waiting for the host to start another game.</p>
              )}
            </Cover>
          )}
        </div>
        {drawing && (
          <div className="mt-3">
            <Tools
              color={color}
              setColor={setColor}
              onUndo={() => {
                setStrokes((s) => s.slice(0, -1));
                send({ type: "undo" });
              }}
              onClear={() => {
                setStrokes([]);
                send({ type: "clear" });
              }}
            />
          </div>
        )}
      </div>

      <div className="flex h-[22rem] flex-col rounded-3xl border border-border bg-card p-3 shadow-clay lg:h-auto lg:max-h-[38rem]">
        <p className="px-1 pb-2 text-sm font-bold">{me && me !== view.drawer && view.phase === "drawing" ? "Type your guesses" : "Chat"}</p>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-1" aria-live="polite">
          {view.chat.map((m) => (
            <p
              key={m.id}
              className={cn(
                "text-sm",
                m.kind === "system" && "text-muted-foreground italic",
                m.kind === "correct" && "rounded-lg bg-player-3/20 px-2 py-1 font-bold",
                m.kind === "close" && "rounded-lg bg-player-4/20 px-2 py-1 font-bold",
              )}
            >
              {m.kind === "guess" && <span className="font-bold">{m.name}: </span>}
              {m.text}
            </p>
          ))}
          <div ref={chatEnd} />
        </div>
        {me && (
          <form onSubmit={submit} className="mt-2 flex gap-2">
            <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder={me !== view.drawer && view.phase === "drawing" ? "Your guess…" : "Say something…"} aria-label="Message" autoComplete="off" className="h-11 rounded-full px-4" />
            <Button type="submit" size="icon-lg" aria-label="Send">
              <Send aria-hidden="true" />
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

function Cover({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-background/85 p-6 text-center backdrop-blur-sm">{children}</div>;
}
