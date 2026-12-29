"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Globe, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlayerNames } from "@/hooks/use-settings";
import { newRoomCode } from "@/lib/rooms/code";
import { roomCreateKey } from "@/lib/rooms/identity";
import { roomsEnabled } from "@/lib/rooms/transport";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { ROUNDS, SECONDS, type Rounds, type Seconds } from "./room";
import type { ScribbleCreateInfo } from "./room-screen";
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from "./words";

type Mode = "online" | "local";
const segment =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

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

export function PandaScribbleSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const saved = usePlayerNames();
  const [mode, setMode] = useState<Mode>(roomsEnabled ? "online" : "local");
  const [rounds, setRounds] = useState<Rounds>(3);
  const [seconds, setSeconds] = useState<Seconds>(80);
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [typed, setTyped] = useState<[string | null, string | null]>([null, null]);
  const names: [string, string] = [typed[0] ?? saved[0] ?? "", typed[1] ?? saved[1] ?? ""];

  function go(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "online") {
      const code = newRoomCode();
      const info: ScribbleCreateInfo = { rounds, seconds, difficulty };
      sessionStorage.setItem(roomCreateKey(code), JSON.stringify(info));
      router.push(`/room/${code}?game=${meta.slug}`);
      return;
    }
    const clean = names.map((n) => n.trim().slice(0, 20));
    settings.rememberPlayerNames(clean.filter(Boolean));
    const q = new URLSearchParams({ rounds: String(rounds), seconds: String(seconds), difficulty });
    for (const n of clean) if (n) q.append("name", n);
    router.push(`/play/${meta.slug}?${q}`);
  }

  return (
    <form onSubmit={go} className="space-y-6">
      {roomsEnabled && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">How do you want to play?</legend>
          <div role="radiogroup" aria-label="Play mode" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            <button type="button" role="radio" aria-checked={mode === "online"} onClick={() => setMode("online")} className={segment}>
              <Globe className="size-4" aria-hidden="true" />
              Online
            </button>
            <button type="button" role="radio" aria-checked={mode === "local"} onClick={() => setMode("local")} className={segment}>
              <Users className="size-4" aria-hidden="true" />
              Pass &amp; Play
            </button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "online" ? "Each on your own device: one draws, the other types guesses. Send a code or a link." : "On one device: the drawer draws, the other guesses out loud."}
          </p>
        </fieldset>
      )}
      {mode === "local" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-1.5">
              <Label htmlFor={`scribble-name-${i}`}>Player {i + 1}</Label>
              <Input
                id={`scribble-name-${i}`}
                value={names[i]}
                maxLength={20}
                autoComplete="off"
                placeholder={`Player ${i + 1}`}
                onChange={(e) => setTyped((t) => (i === 0 ? [e.target.value, t[1]] : [t[0], e.target.value]))}
                className="h-11 rounded-full px-4 text-base"
              />
            </div>
          ))}
        </div>
      )}
      <Choice label="Rounds each" value={rounds} options={ROUNDS.map((r) => ({ value: r, label: String(r) }))} onChange={setRounds} />
      <Choice label="Seconds to draw" value={seconds} options={SECONDS.map((s) => ({ value: s, label: `${s} s` }))} onChange={setSeconds} />
      <Choice label="Words" value={difficulty} options={DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }))} onChange={setDifficulty} />
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        {mode === "online" ? "Create Room" : "Play Panda Scribble"}
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
