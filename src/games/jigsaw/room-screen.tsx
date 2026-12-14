"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Crown, Eye, Flag, ImageUp, Link2, Medal, Share2, Timer, Trophy, Users, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { formatDuration } from "@/components/account/stats-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlayerNames } from "@/hooks/use-settings";
import { useRecordGame } from "@/hooks/use-record-game";
import { displayName, useSession } from "@/lib/auth-client";
import { playerId as getPlayerId, roomCreateKey } from "@/lib/rooms/identity";
import { connectRoom, roomsEnabled, type RoomStatus, type RoomTransport } from "@/lib/rooms/transport";
import { MAX_NAME_LENGTH, settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { classesFor } from "../colors";
import { PuzzleBoard, peekHandlers, type Holder } from "./board";
import { GRID, PIECE_OPTIONS, placedCount, type PieceCount, type Point } from "./engine";
import { celebrate } from "./play";
import { PICTURES, UPLOAD_STORAGE_KEY, pictureById } from "./pictures";
import { prepareUpload } from "./render";
import { isRoomCode, type RoomMode, type RoomPicture, type RoomView } from "./room";
import { usePieces } from "./use-pieces";

const PARTY = "jigsaw-room";
const MOVE_EVERY_MS = 50;

export interface RoomCreateInfo {
  mode: RoomMode;
  pieces: PieceCount;
  picture: RoomPicture;
  ghost: boolean;
}

const modeInfo: Record<RoomMode, { label: string; text: string }> = {
  together: { label: "Together", text: "One shared board. Everyone places pieces; a placed piece locks for all." },
  race: { label: "Race", text: "Same picture, your own board. The fastest finisher wins." },
};

const placeLabel = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

/** Live connection to one room. */
function useRoom(code: string, name: string | null) {
  const [view, setView] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<RoomStatus>("connecting");
  const [picture, setPicture] = useState<string | null>(null);
  const [remote, setRemote] = useState<Record<number, Point & { by: string }>>({});
  const transport = useRef<RoomTransport | null>(null);
  const me = useMemo(() => (typeof window === "undefined" ? "" : getPlayerId()), []);

  useEffect(() => {
    if (!name || !roomsEnabled) return;
    const t = connectRoom(PARTY, code);
    transport.current = t;
    const offStatus = t.onStatus((s) => {
      setStatus(s);
      if (s === "open") t.send({ type: "join", playerId: me, name });
    });
    const offMessage = t.onMessage((raw) => {
      const m = raw as { type?: string } & Record<string, unknown>;
      if (m.type === "state") {
        const room = m.room as RoomView;
        setView(room);
        // live drags only matter while someone is holding the piece
        setRemote((prev) => Object.fromEntries(Object.entries(prev).filter(([i]) => room.held[Number(i)])));
      } else if (m.type === "picture" && typeof m.data === "string") setPicture(m.data);
      else if (m.type === "held") setView((v) => (v ? { ...v, held: m.held as Record<number, string> } : v));
      else if (m.type === "move") setRemote((prev) => ({ ...prev, [m.i as number]: { x: m.x as number, y: m.y as number, by: m.by as string } }));
      else if (m.type === "error" && typeof m.message === "string") toast.error(m.message);
    });
    return () => {
      offStatus();
      offMessage();
      t.close();
      transport.current = null;
    };
  }, [code, me, name]);

  const send = useCallback((message: unknown) => transport.current?.send(message), []);
  return { view, status, picture, remote, send, me };
}

function NameGate({ code, onJoin }: { code: string; onJoin(name: string): void }) {
  const saved = usePlayerNames();
  const { data: session } = useSession();
  const suggestion = session?.user ? displayName(session.user) : (saved[0] ?? "");
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? suggestion;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const name = value.trim() || "Player";
        settings.rememberPlayerNames([name]);
        onJoin(name);
      }}
      className="mx-auto flex max-w-sm flex-col gap-4 rounded-[2rem] border border-border bg-card p-6 shadow-clay-lift"
    >
      <h1 className="bp-display text-4xl">Join room {code}</h1>
      <label htmlFor="room-name" className="text-sm font-bold">
        Your name
      </label>
      <Input id="room-name" value={value} onChange={(e) => setTyped(e.target.value)} maxLength={MAX_NAME_LENGTH} autoComplete="nickname" placeholder="Your name…" className="h-12 rounded-full px-4 text-base" />
      <Button type="submit" size="lg">
        Join Room
      </Button>
    </form>
  );
}

function ShareBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? `/room/${code}` : `${window.location.origin}/room/${code}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied. Send it to your friends.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it instead.");
    }
  }
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-clay">
      <p className="bp-pixel text-xs text-muted-foreground">Room code</p>
      <p className="font-mono text-4xl font-black tracking-[0.2em]" translate="no">
        {code}
      </p>
      <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
        <Link2 className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{link}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-11" onClick={copy}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? "Copied" : "Copy Link"}
        </Button>
        {canShare && (
          <Button variant="outline" className="h-11" onClick={() => navigator.share({ title: "Play a jigsaw on babypandas", url: link }).catch(() => {})}>
            <Share2 aria-hidden="true" />
            Share Link
          </Button>
        )}
      </div>
    </div>
  );
}

function PlayerList({ view, extra }: { view: RoomView; extra?: (id: string) => React.ReactNode }) {
  return (
    <ul className="space-y-2">
      {view.players.map((p) => (
        <li key={p.id} className={cn("flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5", !p.connected && "opacity-50")}>
          <span className={cn("size-3 shrink-0 rounded-full", classesFor(p.color).bg)} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate font-bold">
            {p.name}
            {p.id === view.you && <span className="font-normal text-muted-foreground"> (you)</span>}
          </span>
          {p.id === view.hostId && <Crown className="size-4 text-player-4" aria-label="Host" />}
          {!p.connected && <WifiOff className="size-4 text-muted-foreground" aria-label="Offline" />}
          {extra?.(p.id)}
        </li>
      ))}
    </ul>
  );
}

function Lobby({ view, send, picture }: { view: RoomView; send(m: unknown): void; picture: string | null }) {
  const isHost = view.you === view.hostId;
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const disabled = !isHost;
  const seg =
    "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none enabled:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      send({ type: "picture", data: await prepareUpload(file) });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't open that picture.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <div className="space-y-6">
        <ShareBox code={view.code} />
        <section aria-labelledby="players-title" className="space-y-3">
          <h2 id="players-title" className="flex items-center gap-2 font-heading text-lg font-extrabold">
            <Users className="size-5" aria-hidden="true" /> Players ({view.players.filter((p) => p.connected).length}/8)
          </h2>
          <PlayerList view={view} />
        </section>
      </div>

      <section aria-labelledby="settings-title" className="space-y-6 rounded-[2rem] border border-border bg-card p-5 shadow-clay-lift sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 id="settings-title" className="font-heading text-2xl font-black">
            Game settings
          </h2>
          {!isHost && <span className="text-sm text-muted-foreground">The host chooses</span>}
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-bold">Mode</legend>
          <div role="radiogroup" aria-label="Mode" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {(Object.keys(modeInfo) as RoomMode[]).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={view.mode === m} disabled={disabled} onClick={() => send({ type: "configure", mode: m })} className={seg}>
                {modeInfo[m].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{modeInfo[view.mode].text}</p>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-bold">Pieces</legend>
          <div role="radiogroup" aria-label="Pieces" className="grid grid-cols-4 gap-1 rounded-full bg-muted p-1">
            {PIECE_OPTIONS.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={view.pieces === n} disabled={disabled} onClick={() => send({ type: "configure", pieces: n })} className={cn(seg, "px-2 tabular-nums")}>
                {n}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{GRID[view.pieces].label}</p>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-bold">Picture</legend>
          <div role="radiogroup" aria-label="Picture" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {PICTURES.map((p) => {
              const on = view.picture.kind === "builtin" && view.picture.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={p.name}
                  disabled={disabled}
                  onClick={() => send({ type: "configure", picture: { kind: "builtin", id: p.id } })}
                  className="overflow-hidden rounded-xl border-2 border-transparent outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default aria-checked:border-primary"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt="" width={120} height={90} className="aspect-[4/3] w-full object-cover" />
                </button>
              );
            })}
            <button
              type="button"
              role="radio"
              aria-checked={view.picture.kind === "upload"}
              aria-label="Uploaded picture"
              disabled={disabled || uploading}
              onClick={() => fileInput.current?.click()}
              className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-border text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default aria-checked:border-solid aria-checked:border-primary"
            >
              {view.picture.kind === "upload" && picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={picture} alt="" className="size-full object-cover" />
              ) : (
                <ImageUp className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
          <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
          <p className="mt-2 text-sm text-muted-foreground">
            {uploading ? "Sending the picture…" : isHost ? "An uploaded photo is shared with this room only and deleted when the room closes." : "Everyone builds the same picture."}
          </p>
        </fieldset>

        <div className="flex items-center justify-between gap-4">
          <p className="font-bold">Faint picture in the box</p>
          <button
            type="button"
            role="switch"
            aria-checked={view.ghost}
            aria-label="Faint picture in the box"
            disabled={disabled}
            onClick={() => send({ type: "configure", ghost: !view.ghost })}
            className="group/switch relative inline-flex h-8 w-14 shrink-0 items-center rounded-full bg-input p-1 transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default aria-checked:bg-primary"
          >
            <span className="size-6 rounded-full bg-white shadow-sm transition-transform duration-150 group-aria-checked/switch:translate-x-6" />
          </button>
        </div>

        {isHost ? (
          <Button size="lg" className="w-full" onClick={() => send({ type: "start" })} disabled={view.picture.kind === "upload" && !picture}>
            <Flag aria-hidden="true" />
            Start {modeInfo[view.mode].label}
          </Button>
        ) : (
          <p className="rounded-2xl bg-muted px-4 py-3 text-center text-sm font-bold text-muted-foreground">Waiting for the host to start…</p>
        )}
      </section>
    </div>
  );
}

function Countdown({ startsAt }: { startsAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.ceil((startsAt - now) / 1000);
  if (left <= 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center" aria-live="assertive">
      <span key={left} className="bp-pop-in rounded-[2rem] bg-card/90 px-10 py-6 font-heading text-8xl font-black tabular-nums shadow-clay-lift backdrop-blur">
        {left}
      </span>
    </div>
  );
}

function RoomClock({ startsAt, endedAt }: { startsAt: number | null; endedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endedAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [endedAt]);
  const ms = startsAt ? Math.max(0, (endedAt ?? now) - startsAt) : 0;
  return <span className="tabular-nums">{formatDuration(ms)}</span>;
}

function Leaderboard({ view }: { view: RoomView }) {
  const total = view.pieces;
  const placeOf = (id: string) => view.results.findIndex((r) => r.playerId === id) + 1;
  const sorted = [...view.players].sort((a, b) => {
    const pa = placeOf(a.id) || 99;
    const pb = placeOf(b.id) || 99;
    return pa - pb || (view.progress[b.id] ?? 0) - (view.progress[a.id] ?? 0);
  });
  return (
    <ol className="space-y-2" aria-label="Leaderboard">
      {sorted.map((p) => {
        const place = placeOf(p.id);
        const result = view.results.find((r) => r.playerId === p.id);
        const done = view.progress[p.id] ?? 0;
        return (
          <li key={p.id} className={cn("rounded-2xl border border-border bg-card px-3 py-2.5", !p.connected && "opacity-50")}>
            <div className="flex items-center gap-2 text-sm">
              <span className={cn("size-3 shrink-0 rounded-full", classesFor(p.color).bg)} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-bold">
                {p.name}
                {p.id === view.you && <span className="font-normal text-muted-foreground"> (you)</span>}
              </span>
              {result ? (
                <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                  <Medal className={cn("size-4", place === 1 ? "text-player-4" : "text-muted-foreground")} aria-hidden="true" />
                  {placeLabel(place)} · {formatDuration(result.ms)}
                </span>
              ) : (
                <span className="text-muted-foreground tabular-nums">
                  {done}/{total}
                </span>
              )}
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className={cn("h-full rounded-full transition-[width] duration-300", classesFor(p.color).bg)} style={{ width: `${(done / total) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Results({ view, send }: { view: RoomView; send(m: unknown): void }) {
  const isHost = view.you === view.hostId;
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "Player";
  const duration = view.startsAt && view.endedAt ? view.endedAt - view.startsAt : 0;
  return (
    <div className="bp-pop-in mx-auto max-w-xl space-y-5 rounded-[2rem] border border-border bg-card p-6 text-center shadow-clay-lift">
      <Trophy className="mx-auto size-9 text-player-4" aria-hidden="true" />
      {view.mode === "race" ? (
        <>
          <h2 className="bp-display text-4xl">{view.results[0] ? `${nameOf(view.results[0].playerId)} wins` : "Race over"}</h2>
          <ol className="space-y-2 text-left">
            {view.results.map((r, k) => (
              <li key={r.playerId} className={cn("flex items-center gap-3 rounded-2xl px-4 py-3", k === 0 ? "bg-highlight-soft" : "bg-muted")}>
                <span className="w-10 font-heading text-xl font-black">{placeLabel(k + 1)}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{nameOf(r.playerId)}</span>
                <span className="font-bold tabular-nums">{formatDuration(r.ms)}</span>
              </li>
            ))}
            {view.players
              .filter((p) => !view.results.some((r) => r.playerId === p.id))
              .map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-muted-foreground">
                  <span className="w-10">–</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                  <span>Didn&rsquo;t finish</span>
                </li>
              ))}
          </ol>
        </>
      ) : (
        <>
          <h2 className="bp-display text-4xl">Solved together in {formatDuration(duration)}</h2>
          <p className="text-muted-foreground">Pieces placed by each player:</p>
          <PlayerList view={view} extra={(id) => <span className="font-bold tabular-nums">{view.progress[id] ?? 0}</span>} />
        </>
      )}
      {isHost ? (
        <Button size="lg" onClick={() => send({ type: "rematch" })} ref={(el) => el?.focus({ preventScroll: true })}>
          Play Again
        </Button>
      ) : (
        <p className="text-sm font-bold text-muted-foreground">The host can start another round.</p>
      )}
    </div>
  );
}

function Game({ view, send, picture, remote }: { view: RoomView; send(m: unknown): void; picture: string | null; remote: Record<number, Point & { by: string }> }) {
  const [peek, setPeek] = useState(false);
  const source = view.picture.kind === "upload" ? picture : (pictureById(view.picture.id) ?? PICTURES[0]).src;
  const { urls } = usePieces(source, view.pieces, view.seed);
  const lastMove = useRef(0);
  const board = view.board;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!view.startsAt || Date.now() >= view.startsAt) return;
    const id = window.setTimeout(() => setNow(Date.now()), view.startsAt - Date.now() + 20);
    return () => window.clearTimeout(id);
  }, [view.startsAt]);
  const waiting = view.startsAt !== null && now < view.startsAt;
  const myResult = view.results.find((r) => r.playerId === view.you);

  const holders = useMemo(() => {
    const out: Record<number, Holder | undefined> = {};
    for (const [i, id] of Object.entries(view.held)) {
      if (id === view.you) continue;
      const p = view.players.find((x) => x.id === id);
      if (p) out[Number(i)] = { name: p.name, color: p.color };
    }
    return out;
  }, [view.held, view.players, view.you]);

  const remotePos = useMemo(() => Object.fromEntries(Object.entries(remote).filter(([, r]) => r.by !== view.you)), [remote, view.you]);

  // Sound when a piece locks in (mine louder than others').
  const prevPlaced = useRef(board ? placedCount(board) : 0);
  useEffect(() => {
    if (!board) return;
    const n = placedCount(board);
    if (n > prevPlaced.current) playSound("move");
    prevPlaced.current = n;
  }, [board]);

  if (!board) return <p className="py-20 text-center text-muted-foreground">Joining the race…</p>;
  const together = view.mode === "together";
  const finishedMe = Boolean(myResult) || board.finishedAt !== null;

  return (
    <div className="space-y-4">
      {view.startsAt && waiting && <Countdown startsAt={view.startsAt} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-heading text-xl font-extrabold">
          {modeInfo[view.mode].label}
          {finishedMe && !together && myResult && (
            <span className="ml-2 text-highlight">
              You finished {placeLabel(view.results.indexOf(myResult) + 1)}! Waiting for the others…
            </span>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-2 text-secondary-foreground">
            <Timer className="size-4" aria-hidden="true" />
            <RoomClock startsAt={view.startsAt} endedAt={together ? view.endedAt : (myResult ? (view.startsAt ?? 0) + myResult.ms : null)} />
          </span>
          <span className="rounded-full bg-secondary px-3 py-2 text-secondary-foreground tabular-nums">
            {placedCount(board)} / {view.pieces}
          </span>
          <Button variant="outline" className="h-10" aria-pressed={peek} {...peekHandlers(setPeek)}>
            <Eye aria-hidden="true" />
            Hold to Peek
          </Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
        <PuzzleBoard
          state={board}
          urls={urls}
          source={source}
          ghost={view.ghost}
          peek={peek}
          disabled={waiting || finishedMe}
          loadingLabel={source ? undefined : "Waiting for the picture…"}
          heldBy={together ? holders : undefined}
          remote={together ? remotePos : undefined}
          onGrab={together ? (i) => send({ type: "grab", i }) : undefined}
          onDragMove={
            together
              ? (i, to) => {
                  const t = performance.now();
                  if (t - lastMove.current < MOVE_EVERY_MS) return;
                  lastMove.current = t;
                  send({ type: "move", i, x: to.x, y: to.y });
                }
              : undefined
          }
          onDrop={(i, to) => send({ type: "drop", i, x: to.x, y: to.y })}
        />
        <aside className="space-y-3">
          <h2 className="font-heading text-lg font-extrabold">{together ? "Pieces placed" : "Leaderboard"}</h2>
          {together ? <PlayerList view={view} extra={(id) => <span className="font-bold tabular-nums">{view.progress[id] ?? 0}</span>} /> : <Leaderboard view={view} />}
        </aside>
      </div>
    </div>
  );
}

export function JigsawRoomScreen({ code }: { code: string }) {
  const [name, setName] = useState<string | null>(null);
  const saved = usePlayerNames();
  const { data: session, isPending } = useSession();
  const auto = session?.user ? displayName(session.user) : saved[0];
  const joinName = name ?? auto ?? null;
  const { view, status, picture, remote, send } = useRoom(code, isPending && !name ? null : joinName);
  const record = useRecordGame();
  const recordedRound = useRef(0);
  const configured = useRef(false);

  // The creator's chosen settings (from the setup page), applied once they are host.
  useEffect(() => {
    if (!view || configured.current || view.you !== view.hostId || view.phase !== "lobby") return;
    configured.current = true;
    let info: RoomCreateInfo | null = null;
    try {
      info = JSON.parse(sessionStorage.getItem(roomCreateKey(code)) ?? "null");
      sessionStorage.removeItem(roomCreateKey(code));
    } catch {
      info = null;
    }
    if (!info) return;
    send({ type: "configure", mode: info.mode, pieces: info.pieces, ghost: info.ghost, picture: info.picture.kind === "builtin" ? info.picture : undefined });
    if (info.picture.kind === "upload") {
      const data = sessionStorage.getItem(UPLOAD_STORAGE_KEY);
      if (data) send({ type: "picture", data });
    }
  }, [code, send, view]);

  // Celebrate and save each finished round once.
  useEffect(() => {
    if (!view || view.phase !== "finished" || recordedRound.current === view.round) return;
    recordedRound.current = view.round;
    const meIndex = view.players.findIndex((p) => p.id === view.you);
    if (meIndex < 0) return;
    const myResult = view.results.find((r) => r.playerId === view.you);
    const won = view.mode === "together" || view.results[0]?.playerId === view.you;
    playSound(won ? "win" : "draw");
    if (won) celebrate();
    const winnerIndex = view.results[0] ? view.players.findIndex((p) => p.id === view.results[0].playerId) : -1;
    void record({
      id: newRecordId(),
      slug: "jigsaw",
      mode: "online",
      playedAt: Date.now(),
      players: view.players.map((p) => ({ name: p.name })),
      me: meIndex,
      result:
        view.mode === "together"
          ? { status: "win", winners: view.players.map((_, k) => k) }
          : winnerIndex >= 0
            ? { status: "win", winners: [winnerIndex] }
            : { status: "draw" },
      durationMs: view.mode === "together" ? (view.endedAt ?? 0) - (view.startsAt ?? 0) : myResult?.ms,
      variant: `${view.pieces} pieces · ${modeInfo[view.mode].label}`,
    });
  }, [record, view]);

  if (!roomsEnabled) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="bp-display mb-3 text-4xl">Rooms aren&rsquo;t switched on yet</h1>
        <p className="mb-6 text-muted-foreground">This copy of babypandas has no room server. Solo puzzles still work.</p>
        <Link href="/games/jigsaw" className={buttonVariants({ size: "lg" })}>
          Play Solo
        </Link>
      </div>
    );
  }
  if (!isRoomCode(code)) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="bp-display mb-3 text-4xl">That room code doesn&rsquo;t look right</h1>
        <p className="mb-6 text-muted-foreground">Room codes have 5 letters and numbers, like K7P2Q.</p>
        <Link href="/games/jigsaw" className={buttonVariants({ size: "lg" })}>
          Create a Room
        </Link>
      </div>
    );
  }
  if (!joinName && !isPending) {
    return (
      <div className="px-4 py-12">
        <NameGate code={code} onJoin={setName} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="bp-display text-4xl sm:text-5xl">
          Jigsaw room <span className="font-mono text-3xl font-black tracking-[0.15em] sm:text-4xl">{code}</span>
        </h1>
        {status !== "open" && (
          <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm font-bold text-muted-foreground" aria-live="polite">
            <WifiOff className="size-4" aria-hidden="true" />
            {status === "connecting" ? "Connecting…" : "Disconnected"}
          </span>
        )}
      </div>
      {!view ? (
        <p className="py-20 text-center text-muted-foreground" aria-live="polite">
          Joining the room…
        </p>
      ) : view.phase === "lobby" ? (
        <Lobby view={view} send={send} picture={picture} />
      ) : view.phase === "playing" ? (
        <Game view={view} send={send} picture={picture} remote={remote} />
      ) : (
        <Results view={view} send={send} />
      )}
    </div>
  );
}
