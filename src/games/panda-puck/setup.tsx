"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Bot, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePlayerNames } from "@/hooks/use-settings";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { TARGETS, type BotLevel, type Target } from "./engine";

type Mode = "bot" | "local";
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

export function PandaPuckSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const saved = usePlayerNames();
  const [mode, setMode] = useState<Mode>("bot");
  const [level, setLevel] = useState<BotLevel>("medium");
  const [target, setTarget] = useState<Target>(7);
  const [typed, setTyped] = useState<[string | null, string | null]>([null, null]);
  const names: [string, string] = [typed[0] ?? saved[0] ?? "", typed[1] ?? saved[1] ?? ""];
  function go(e: React.FormEvent) {
    e.preventDefault();
    const clean = names.map((n) => n.trim().slice(0, 20));
    settings.rememberPlayerNames(clean.filter(Boolean));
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
        <div role="radiogroup" aria-label="Play mode" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          <button type="button" role="radio" aria-checked={mode === "bot"} onClick={() => setMode("bot")} className={segment}>
            <Bot className="size-4" aria-hidden="true" />
            Vs Bot
          </button>
          <button type="button" role="radio" aria-checked={mode === "local"} onClick={() => setMode("local")} className={segment}>
            <Users className="size-4" aria-hidden="true" />
            Pass &amp; Play
          </button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{mode === "bot" ? "Take on Panda Bot." : "Two players on one device: one at each end of the table."}</p>
      </fieldset>
      <div className={mode === "local" ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
        {(mode === "local" ? [0, 1] : [0]).map((i) => (
          <div key={i} className="space-y-1.5">
            <Label htmlFor={`puck-name-${i}`}>{mode === "bot" ? "Your name" : i === 0 ? "Player 1 (bottom, blue)" : "Player 2 (top, pink)"}</Label>
            <Input id={`puck-name-${i}`} value={names[i]} maxLength={20} autoComplete="off" placeholder={mode === "bot" ? "You" : `Player ${i + 1}`} onChange={(e) => setTyped((t) => (i === 0 ? [e.target.value, t[1]] : [t[0], e.target.value]))} className="h-11 rounded-full px-4 text-base" />
          </div>
        ))}
      </div>
      {mode === "bot" && <Choice label="Panda Bot" value={level} options={[{ value: "easy", label: "Easy" }, { value: "medium", label: "Medium" }, { value: "hard", label: "Hard" }]} onChange={setLevel} />}
      <Choice label="First to" value={target} options={TARGETS.map((t) => ({ value: t, label: `${t} goals` }))} onChange={setTarget} />
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Play Panda Puck
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
