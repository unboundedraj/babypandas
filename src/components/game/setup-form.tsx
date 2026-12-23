"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { PandaHead } from "@/components/brand/panda";
import { ModeIcon } from "@/components/game/mode-icon";
import { VariantPicker } from "@/components/game/variant-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PLAYER_COLORS, classesFor, colorNames, type PlayerColor } from "@/games/colors";
import { modeLabels } from "@/games/labels";
import { BOT_LEVELS, BOT_NAME, playHref, type PlaySetup } from "@/games/setup";
import { newRoomCode } from "@/lib/rooms/code";
import { roomsEnabled } from "@/lib/rooms/transport";
import { playerCounts, variantOf, variantsFor, type BotLevel, type GameMeta } from "@/games/types";
import { usePlayerNames } from "@/hooks/use-settings";
import { displayName, useSession } from "@/lib/auth-client";
import { MAX_NAME_LENGTH, settings } from "@/lib/settings";
import { cn } from "@/lib/utils";

const levelInfo: Record<BotLevel, string> = {
  easy: "Plays at random. Good for warming up.",
  medium: "Sometimes sharp, sometimes careless.",
  hard: "Thinks ahead and rarely slips.",
};

const segment =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

type SetupMode = PlaySetup["mode"] | "online";

export function SetupForm({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const saved = usePlayerNames();
  const { data: session } = useSession();
  const modes = meta.modes.filter((m): m is SetupMode => m === "local" || m === "bot" || (m === "online" && roomsEnabled));

  const [mode, setMode] = useState<SetupMode>(modes[0] ?? "local");
  const online = mode === "online";
  const [count, setCount] = useState(meta.minPlayers);
  const [typed, setTyped] = useState<(string | undefined)[]>([]);
  const [colors, setColors] = useState<PlayerColor[]>(PLAYER_COLORS.slice(0, meta.maxPlayers));
  const [chosenVariant, setVariant] = useState(variantOf(meta, null));
  const [level, setLevel] = useState<BotLevel>("medium");

  const offered = mode === "online" ? undefined : variantsFor(meta, mode);
  const variant = mode === "online" ? undefined : variantOf(meta, chosenVariant, mode);
  const humans = mode === "local" ? count : 1;
  const seats = mode === "bot" ? Math.max(2, meta.minPlayers) : mode === "online" ? 1 : count;

  // Suggestions until the player types: their username, then names saved on this device.
  const suggestions = useMemo(() => {
    const own = session?.user ? displayName(session.user) : null;
    const list = own ? [own, ...saved.filter((n) => n.toLowerCase() !== own.toLowerCase())] : saved;
    return list;
  }, [saved, session]);
  const nameAt = (i: number) => typed[i] ?? suggestions[i] ?? "";

  function setName(i: number, value: string) {
    setTyped((t) => {
      const next = [...t];
      next[i] = value;
      return next;
    });
  }

  function pickColor(seat: number, color: PlayerColor) {
    setColors((current) => {
      const next = [...current];
      const other = next.indexOf(color);
      if (other >= 0 && other !== seat) next[other] = next[seat];
      next[seat] = color;
      return next;
    });
  }

  function start(event: React.FormEvent) {
    event.preventDefault();
    const names = Array.from({ length: humans }, (_, i) => nameAt(i).trim());
    settings.rememberPlayerNames(names.filter(Boolean));
    if (online) {
      // The room screen joins with the name just saved; colours are handed out in the room.
      router.push(`/room/${newRoomCode()}?game=${meta.slug}`);
      return;
    }
    settings.addRecentGame({ slug: meta.slug, mode, players: names.map((n, i) => n || `Player ${i + 1}`), playedAt: Date.now() });
    router.push(playHref(meta.slug, { mode, names, colors: colors.slice(0, seats), level, variant }));
  }

  return (
    <form onSubmit={start} className="space-y-7">
      {modes.length > 1 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-bold">How do you want to play?</legend>
          <div role="radiogroup" aria-label="Mode" className={cn("grid gap-1 rounded-full bg-muted p-1", modes.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {modes.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={segment}>
                <ModeIcon mode={m} className="size-4" />
                {modeLabels[m]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {mode === "local" && meta.maxPlayers > meta.minPlayers && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Players</legend>
          <div role="radiogroup" aria-label="Number of players" className="inline-flex gap-1 rounded-full bg-muted p-1">
            {playerCounts(meta).map((n) => (
              <button key={n} type="button" role="radio" aria-checked={count === n} onClick={() => setCount(n)} className={cn(segment, "w-14 tabular-nums")}>
                {n}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {/* Online, the host picks this in the room's lobby. */}
      {offered && variant && <VariantPicker variants={offered} value={variant} onChange={setVariant} />}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-bold">{mode === "bot" ? "You and the bot" : online ? "Your name" : "Names and colours"}</legend>
        {online && (
          <p className="-mt-1 text-sm text-muted-foreground">
            You&rsquo;ll get a room code and a link to send. {meta.maxPlayers > 2 ? `Up to ${meta.maxPlayers} players` : "Your friend"} can join from any device.
          </p>
        )}
        {Array.from({ length: seats }, (_, seat) => {
          const isBot = mode === "bot" && seat > 0;
          const color = colors[seat];
          return (
            <div key={seat} className="flex flex-col gap-3 rounded-3xl border border-border bg-background/60 p-4 sm:flex-row sm:items-center">
              {isBot ? (
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", classesFor(color).soft)} aria-hidden="true">
                  <PandaHead className="w-8" />
                </span>
              ) : (
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full font-heading font-black text-white dark:text-[oklch(0.17_0.02_265)]", classesFor(color).bg)} aria-hidden="true">
                  {seat + 1}
                </span>
              )}
              <div className="min-w-0 flex-1">
                {isBot ? (
                  <p className="flex h-11 items-center font-bold">{BOT_NAME}</p>
                ) : (
                  <>
                    <label htmlFor={`name-${seat}`} className="sr-only">
                      {mode !== "local" ? "Your name" : `Player ${seat + 1} name`}
                    </label>
                    <Input
                      id={`name-${seat}`}
                      name={`name-${seat}`}
                      value={nameAt(seat)}
                      onChange={(e) => setName(seat, e.target.value)}
                      maxLength={MAX_NAME_LENGTH}
                      placeholder={mode !== "local" ? "Your name…" : `Player ${seat + 1}…`}
                      autoComplete="off"
                      spellCheck={false}
                      list="saved-player-names"
                      className="h-11 rounded-full px-4 text-base"
                    />
                  </>
                )}
              </div>
              {!online && (
                <div role="radiogroup" aria-label={`Colour for ${isBot ? BOT_NAME : `player ${seat + 1}`}`} className="flex gap-1.5">
                  {PLAYER_COLORS.slice(0, Math.max(4, meta.maxPlayers)).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={color === c}
                      aria-label={colorNames[c]}
                      onClick={() => pickColor(seat, c)}
                      className={cn(
                        "flex size-11 items-center justify-center rounded-full outline-none transition-transform duration-150 hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50",
                      )}
                    >
                      <span className={cn("flex size-7 items-center justify-center rounded-full text-white ring-offset-2 dark:text-[oklch(0.17_0.02_265)] ring-offset-card", classesFor(c).bg, color === c && "ring-2 " + classesFor(c).ring)}>
                        {color === c && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <datalist id="saved-player-names">
          {saved.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </fieldset>

      {mode === "bot" && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Bot difficulty</legend>
          <div role="radiogroup" aria-label="Bot difficulty" className="grid gap-2 sm:grid-cols-3">
            {BOT_LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={level === l}
                onClick={() => setLevel(l)}
                className="flex flex-col gap-1 rounded-3xl border border-border bg-background/60 p-4 text-left transition-[border-color,background-color,box-shadow] duration-150 outline-none hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay"
              >
                <span className="font-heading font-extrabold capitalize">{l}</span>
                <span className="text-sm text-muted-foreground">{levelInfo[l]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <Button type="submit" size="lg" className="group/arrow w-full">
        {online ? "Create Room" : "Start Game"}
        <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
      </Button>
    </form>
  );
}
