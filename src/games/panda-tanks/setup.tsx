"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bot, Globe, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlayerNames } from "@/hooks/use-settings";
import { newRoomCode } from "@/lib/rooms/code";
import { roomCreateKey } from "@/lib/rooms/identity";
import { roomsEnabled } from "@/lib/rooms/transport";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import type { BotLevel } from "./bot";
import { TARGETS, type Target } from "./engine";

type Mode = "local" | "bot" | "online";
const MODES: { value: Mode; label: string; text: string; Icon: typeof Users }[] = [
  { value: "local", label: "Pass & Play", text: "Two players on one keyboard or one tablet.", Icon: Users },
  { value: "bot", label: "Vs Bot", text: "Take on Panda Bot.", Icon: Bot },
  { value: "online", label: "Online", text: "Send a code or link to a friend; each plays on their own device.", Icon: Globe },
];
const LEVELS: { value: BotLevel; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];
const segment =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

/** What the room creator's browser passes to the new room. */
export interface TankCreateInfo {
  target: Target;
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold">{label}</legend>
      <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-full bg-muted p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={segment}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function PandaTanksSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const saved = usePlayerNames();
  const [mode, setMode] = useState<Mode>("local");
  const [target, setTarget] = useState<Target>(5);
  const [level, setLevel] = useState<BotLevel>("medium");
  const [typed, setTyped] = useState<[string | null, string | null]>([null, null]);
  const names: [string, string] = [typed[0] ?? saved[0] ?? "", typed[1] ?? saved[1] ?? ""];
  const modes = MODES.filter((m) => m.value !== "online" || roomsEnabled);

  function go(e: React.FormEvent) {
    e.preventDefault();
    const clean = names.map((n) => n.trim().slice(0, 20));
    settings.rememberPlayerNames(clean.filter(Boolean));
    if (mode === "online") {
      const code = newRoomCode();
      const info: TankCreateInfo = { target };
      sessionStorage.setItem(roomCreateKey(code), JSON.stringify(info));
      router.push(`/room/${code}?game=${meta.slug}`);
      return;
    }
    const q = new URLSearchParams({ mode, target: String(target) });
    if (clean[0]) q.append("name", clean[0]);
    if (mode === "local" && clean[1]) q.append("name", clean[1]);
    if (mode === "bot") q.set("level", level);
    router.push(`/play/${meta.slug}?${q}`);
  }

  return (
    <form onSubmit={go} className="space-y-6">
      <fieldset>
        <legend className="mb-2 text-sm font-bold">How do you want to play?</legend>
        <div role="radiogroup" aria-label="Play mode" className="grid gap-1 rounded-full bg-muted p-1" style={{ gridTemplateColumns: `repeat(${modes.length}, minmax(0, 1fr))` }}>
          {modes.map(({ value, label, Icon }) => (
            <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)} className={segment}>
              <Icon className="size-4" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{MODES.find((m) => m.value === mode)?.text}</p>
      </fieldset>

      {mode !== "online" && (
        <div className={mode === "local" ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
          {(mode === "local" ? [0, 1] : [0]).map((i) => (
            <div key={i} className="space-y-1.5">
              <Label htmlFor={`tank-name-${i}`}>{mode === "bot" ? "Your name" : `Player ${i + 1} (${i === 0 ? "blue" : "pink"})`}</Label>
              <Input
                id={`tank-name-${i}`}
                value={names[i]}
                maxLength={20}
                autoComplete="off"
                placeholder={mode === "bot" ? "You" : `Player ${i + 1}`}
                onChange={(e) => setTyped((t) => (i === 0 ? [e.target.value, t[1]] : [t[0], e.target.value]))}
                className="h-11 rounded-full px-4 text-base"
              />
            </div>
          ))}
        </div>
      )}
      {mode === "bot" && <Choice label="Panda Bot" value={level} options={LEVELS} onChange={setLevel} />}
      <Choice label="First to" value={target} options={TARGETS.map((t) => ({ value: t, label: `${t} hits` }))} onChange={setTarget} />
      {mode === "online" && <p className="text-sm text-muted-foreground">You get a code and a link to send. The room is for two tanks; anyone else who joins watches.</p>}

      <Button type="submit" size="lg" className="w-full sm:w-auto">
        {mode === "online" ? "Create Room" : "Play Panda Tanks"}
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
