"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowRight, Check, Flag, ImageUp, User, Users } from "lucide-react";
import { formatDuration } from "@/components/account/stats-view";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { settings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { GameMeta } from "../types";
import { GRID, PIECE_OPTIONS, type PieceCount } from "./engine";
import { PICTURES, UPLOAD_ID, UPLOAD_STORAGE_KEY } from "./pictures";
import { prepareUpload } from "./render";
import type { RoomCreateInfo } from "./room-screen";
import { roomCreateKey } from "@/lib/rooms/identity";
import { newRoomCode } from "@/lib/rooms/code";
import { roomsEnabled } from "@/lib/rooms/transport";

type PlayMode = "solo" | "together" | "race";
const playModes: { value: PlayMode; label: string; text: string; Icon: typeof User }[] = [
  { value: "solo", label: "Solo", text: "Just you, at your own pace.", Icon: User },
  { value: "together", label: "Together", text: "Friends join with a link; everyone works on one board.", Icon: Users },
  { value: "race", label: "Race", text: "Everyone gets the same puzzle; the fastest finisher wins.", Icon: Flag },
];

const tile =
  "group/tile relative overflow-hidden rounded-2xl border-2 bg-muted text-left outline-none transition-[border-color,transform,box-shadow] duration-150 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:shadow-clay";

export function JigsawSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.puzzleBest);
  const fileInput = useRef<HTMLInputElement>(null);
  const [picture, setPicture] = useState<string>(PICTURES[0].id);
  const [upload, setUpload] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pieces, setPieces] = useState<PieceCount>(35);
  const [ghost, setGhost] = useState(true);
  const [playMode, setPlayMode] = useState<PlayMode>("solo");

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await prepareUpload(file);
      sessionStorage.setItem(UPLOAD_STORAGE_KEY, dataUrl);
      setUpload(dataUrl);
      setPicture(UPLOAD_ID);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open that picture.");
    } finally {
      setBusy(false);
    }
  }

  function start(event: React.FormEvent) {
    event.preventDefault();
    if (playMode !== "solo") {
      const code = newRoomCode();
      const info: RoomCreateInfo = {
        mode: playMode,
        pieces,
        ghost,
        picture: picture === UPLOAD_ID ? { kind: "upload" } : { kind: "builtin", id: picture },
      };
      sessionStorage.setItem(roomCreateKey(code), JSON.stringify(info));
      router.push(`/room/${code}?game=jigsaw`);
      return;
    }
    const q = new URLSearchParams({ img: picture, pieces: String(pieces), ghost: ghost ? "1" : "0" });
    router.push(`/play/${meta.slug}?${q}`);
  }

  return (
    <form onSubmit={start} className="space-y-7">
      {roomsEnabled && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">How do you want to play?</legend>
          <div role="radiogroup" aria-label="Play mode" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
            {playModes.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={playMode === value}
                onClick={() => setPlayMode(value)}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay"
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{playModes.find((m) => m.value === playMode)?.text}</p>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-bold">Picture</legend>
        <div role="radiogroup" aria-label="Picture" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PICTURES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={picture === p.id} onClick={() => setPicture(p.id)} className={cn(tile, "border-transparent")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" width={240} height={180} className="aspect-[4/3] w-full object-cover" />
              <span className="block px-3 py-2 text-sm font-bold">{p.name}</span>
              {picture === p.id && (
                <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
                  <Check className="size-4" strokeWidth={3} />
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={picture === UPLOAD_ID}
            onClick={() => (upload ? setPicture(UPLOAD_ID) : fileInput.current?.click())}
            className={cn(tile, "border-dashed border-border")}
          >
            {upload ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={upload} alt="" width={240} height={180} className="aspect-[4/3] w-full object-cover" />
            ) : (
              <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                <ImageUp className="size-7" aria-hidden="true" />
                <span className="text-xs font-bold">{busy ? "Opening…" : "JPG, PNG, WebP"}</span>
              </span>
            )}
            <span className="block px-3 py-2 text-sm font-bold">{upload ? "Your picture" : "Upload your own"}</span>
          </button>
        </div>
        <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p aria-live="polite" className={cn(error && "font-bold text-destructive")}>
            {error ?? (playMode === "solo" ? "Your photo stays on this device. It's cropped to 4:3." : "Your photo is shared with your room only and deleted when the room closes.")}
          </p>
          {upload && (
            <button type="button" onClick={() => fileInput.current?.click()} className="min-h-11 rounded-md font-bold text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
              Choose Another Photo
            </button>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">Pieces</legend>
        <div role="radiogroup" aria-label="Pieces" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PIECE_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={pieces === n}
              onClick={() => setPieces(n)}
              className="flex flex-col gap-0.5 rounded-2xl border border-border bg-background/60 p-3 text-left outline-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay"
            >
              <span className="font-heading text-2xl font-black tabular-nums">{n}</span>
              <span className="text-sm font-bold text-muted-foreground">{GRID[n].label}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{best[String(n)] ? `Best ${formatDuration(best[String(n)])}` : "No best yet"}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-bold">Faint picture in the box</p>
          <p className="text-sm text-muted-foreground">A light copy of the picture to line pieces up against.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={ghost}
          aria-label="Faint picture in the box"
          onClick={() => setGhost((g) => !g)}
          className="group/switch relative inline-flex h-8 w-14 shrink-0 items-center rounded-full bg-input p-1 transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-primary"
        >
          <span className="size-6 rounded-full bg-white shadow-sm transition-transform duration-150 group-aria-checked/switch:translate-x-6" />
        </button>
      </div>

      <Button type="submit" size="lg" className="group/arrow w-full" disabled={busy}>
        {playMode === "solo" ? "Start Puzzle" : "Create Room"}
        <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
      </Button>
      {!roomsEnabled && (
        <p className="flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <Users className="size-4" aria-hidden="true" />
          Together and Race rooms are coming soon.
        </p>
      )}
    </form>
  );
}
