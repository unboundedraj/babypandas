"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Plus, Smartphone, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { classesFor, PLAYER_COLORS } from "@/games/colors";
import { useJoinName } from "@/components/rooms/room-ui";
import { newRoomCode } from "@/lib/rooms/code";
import { roomsEnabled } from "@/lib/rooms/transport";
import { MAX_NAME_LENGTH, settings as stored } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { GameMeta } from "../types";
import { useCharadesOnline } from "./use-online";
import {
  DEFAULT_SETTINGS,
  ERAS,
  MAX_TEAMS,
  MIN_TEAMS,
  ROUND_OPTIONS,
  SKIP_OPTIONS,
  TURN_SECONDS,
  filterPool,
  settingsToParams,
  type CharadesSettings,
  type Difficulty,
  type Era,
  type Origin,
} from "./engine";
import { LIBRARY } from "./library";

export const TEAM_NAMES = ["Blue Team", "Pink Team", "Mint Team", "Amber Team"];

type Films = "both" | Origin;
const filmOptions: { value: Films; label: string; text: string }[] = [
  { value: "both", label: "Both", text: "Bollywood and Hollywood" },
  { value: "bollywood", label: "Bollywood", text: "Hindi films" },
  { value: "hollywood", label: "Hollywood", text: "English-language films" },
];
const levelOptions: { value: Difficulty; label: string; text: string }[] = [
  { value: "easy", label: "Easy", text: "Films most people know" },
  { value: "mixed", label: "Mixed", text: "A bit of everything" },
  { value: "hard", label: "Hard", text: "Lesser-known films" },
];
export const eraLabels: Record<Era, string> = { classic: "Before 1990", nineties: "1990–2009", modern: "2010 on" };

const option =
  "flex min-h-11 flex-col justify-center gap-0.5 rounded-2xl border border-border bg-background/60 px-3 py-2.5 text-left outline-none transition-[border-color,background-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:bg-card aria-checked:shadow-clay aria-pressed:border-primary aria-pressed:bg-card aria-pressed:shadow-clay";

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  format,
  className,
}: {
  label: string;
  value: T;
  options: readonly T[] | { value: T; label: string; text?: string }[];
  onChange: (value: T) => void;
  format?: (value: T) => string;
  className?: string;
}) {
  const items = options.map((o) => (typeof o === "object" ? o : { value: o, label: format ? format(o) : String(o), text: undefined }));
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div role="radiogroup" aria-label={label} className={cn("grid gap-2", className)}>
        {items.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={option}>
            <span className="font-bold">{o.label}</span>
            {o.text && <span className="text-xs text-muted-foreground">{o.text}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const modes = [
  { value: "local", label: "One Device", text: "Pass the phone; it picks films and keeps time.", Icon: Smartphone },
  { value: "online", label: "Online Room", text: "Each player on their own device, with the actor on camera.", Icon: Video },
] as const;

export function CharadesSetup({ meta }: { meta: GameMeta }) {
  const [mode, setMode] = useState<"local" | "online">("local");
  return (
    <div className="space-y-7">
      {roomsEnabled && (
        <div role="radiogroup" aria-label="Mode" className="grid grid-cols-2 gap-2">
          {modes.map(({ value, label, text, Icon }) => (
            <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)} className={cn(option, "gap-1 p-3")}>
              <span className="flex items-center gap-2 font-bold">
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </span>
              <span className="text-xs text-muted-foreground">{text}</span>
            </button>
          ))}
        </div>
      )}
      {mode === "online" ? <OnlineSetup slug={meta.slug} /> : <LocalSetup meta={meta} />}
    </div>
  );
}

function OnlineSetup({ slug }: { slug: string }) {
  const online = useCharadesOnline();
  if (online === false) {
    return (
      <div className="rounded-3xl bg-muted p-5 text-center">
        <p className="font-heading text-lg font-black">Online Dumb Charades is back next month</p>
        <p className="mt-1 text-sm text-muted-foreground">This month&rsquo;s free video allowance is used up. You can still play on one device.</p>
      </div>
    );
  }
  return <OnlineForm slug={slug} />;
}

function OnlineForm({ slug }: { slug: string }) {
  const router = useRouter();
  const { name } = useJoinName();
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? name ?? "";
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const n = value.trim() || "Player";
        stored.rememberPlayerNames([n]);
        router.push(`/room/${newRoomCode()}?game=${slug}`);
      }}
    >
      <p className="text-muted-foreground">
        Create a room and send the link. In the room you name the teams (2 to 4, up to 6 players each), set the time per act and the rounds, and everyone picks a team. You need a camera to act; no sound is sent.
      </p>
      <div>
        <label htmlFor="online-name" className="mb-2 block text-sm font-bold">
          Your name
        </label>
        <Input id="online-name" value={value} onChange={(e) => setTyped(e.target.value)} maxLength={MAX_NAME_LENGTH} placeholder="Your name…" autoComplete="nickname" className="h-11 rounded-full px-4 text-base" />
      </div>
      <Button type="submit" size="lg" className="group/arrow w-full">
        Create Room
        <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
      </Button>
    </form>
  );
}

function LocalSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const [teams, setTeams] = useState<string[]>(TEAM_NAMES.slice(0, 2));
  const [films, setFilms] = useState<Films>("both");
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_SETTINGS.difficulty);
  const [eras, setEras] = useState<Era[]>([]);
  const [turnSeconds, setTurnSeconds] = useState(DEFAULT_SETTINGS.turnSeconds);
  const [rounds, setRounds] = useState(DEFAULT_SETTINGS.rounds);
  const [skips, setSkips] = useState(DEFAULT_SETTINGS.skips);

  const settings: CharadesSettings = {
    origins: films === "both" ? ["bollywood", "hollywood"] : [films],
    difficulty,
    eras,
    turnSeconds,
    rounds,
    skips,
  };
  const matching = useMemo(
    () => filterPool(LIBRARY, { origins: films === "both" ? ["bollywood", "hollywood"] : [films], difficulty, eras }).length,
    [films, difficulty, eras],
  );

  function toggleEra(era: Era) {
    setEras((all) => {
      const next = all.includes(era) ? all.filter((e) => e !== era) : [...all, era];
      return next.length === ERAS.length ? [] : ERAS.filter((e) => next.includes(e));
    });
  }

  function start(event: React.FormEvent) {
    event.preventDefault();
    const names = teams.map((t, i) => t.trim() || TEAM_NAMES[i]);
    router.push(`/play/${meta.slug}?${settingsToParams(settings, names)}`);
  }

  return (
    <form onSubmit={start} className="space-y-7">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Teams</legend>
        {teams.map((name, i) => (
          <div key={i} className="flex items-center gap-3 rounded-3xl border border-border bg-background/60 p-3">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full font-heading font-black text-white dark:text-[oklch(0.17_0.02_265)]",
                classesFor(PLAYER_COLORS[i]).bg,
              )}
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <label htmlFor={`team-${i}`} className="sr-only">
              Team {i + 1} name
            </label>
            <Input
              id={`team-${i}`}
              name={`team-${i}`}
              value={name}
              onChange={(e) => setTeams((all) => all.map((t, j) => (j === i ? e.target.value : t)))}
              maxLength={24}
              placeholder={`${TEAM_NAMES[i]}…`}
              autoComplete="off"
              spellCheck={false}
              className="h-11 min-w-0 flex-1 rounded-full px-4 text-base"
            />
            {teams.length > MIN_TEAMS && (
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label={`Remove ${name.trim() || TEAM_NAMES[i]}`}
                onClick={() => setTeams((all) => all.filter((_, j) => j !== i))}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        {teams.length < MAX_TEAMS && (
          <Button type="button" variant="outline" onClick={() => setTeams((all) => [...all, TEAM_NAMES[all.length]])}>
            <Plus aria-hidden="true" />
            Add Team
          </Button>
        )}
      </fieldset>

      <Choice label="Films" value={films} options={filmOptions} onChange={setFilms} className="grid-cols-3" />
      <Choice label="Difficulty" value={difficulty} options={levelOptions} onChange={setDifficulty} className="grid-cols-1 sm:grid-cols-3" />

      <fieldset>
        <legend className="mb-2 text-sm font-bold">Years</legend>
        <div className="grid grid-cols-3 gap-2">
          {ERAS.map((era) => (
            <button key={era} type="button" aria-pressed={eras.includes(era)} onClick={() => toggleEra(era)} className={cn(option, "font-bold")}>
              {eraLabels[era]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
          {eras.length === 0 ? "All years. " : ""}
          <span className="font-bold text-foreground tabular-nums">{matching.toLocaleString("en")}</span> films match.
        </p>
      </fieldset>

      <div className="grid gap-7 sm:grid-cols-3">
        <Choice label="Time per turn" value={turnSeconds} options={TURN_SECONDS} onChange={setTurnSeconds} format={(s) => `${s}s`} className="grid-cols-3" />
        <Choice label="Rounds" value={rounds} options={ROUND_OPTIONS} onChange={setRounds} className="grid-cols-3" />
        <Choice label="Skips per turn" value={skips} options={SKIP_OPTIONS} onChange={setSkips} className="grid-cols-3" />
      </div>

      <Button type="submit" size="lg" className="group/arrow w-full">
        Start Game
        <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
      </Button>
      <p className="text-center text-sm text-muted-foreground">Plays on this device. The film list is built in, so it works offline once the page is open.</p>
    </form>
  );
}
