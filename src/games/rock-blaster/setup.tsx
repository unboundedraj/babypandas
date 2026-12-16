"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Globe, Trophy, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocalStore } from "@/hooks/use-local-store";
import { newRoomCode } from "@/lib/rooms/code";
import { roomCreateKey } from "@/lib/rooms/identity";
import { roomsEnabled } from "@/lib/rooms/transport";
import { settings } from "@/lib/settings";
import type { GameMeta } from "../types";
import { ROCK_MINUTES, type RockMinutes } from "./room";

type Mode = "solo" | "online";
const modes: { value: Mode; label: string; text: string; Icon: typeof User }[] =
  [
    {
      value: "solo",
      label: "Solo",
      text: "Three ships, endless waves. Chase your best score.",
      Icon: User,
    },
    {
      value: "online",
      label: "Online",
      text: "2–4 ships in one field. Most points when the clock runs out wins.",
      Icon: Globe,
    },
  ];

const segment =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-bold text-muted-foreground transition-[color,background-color,box-shadow] duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-card aria-checked:text-foreground aria-checked:shadow-clay";

/** Info the room creator's browser passes to the new room. */
export interface RockCreateInfo {
  minutes: RockMinutes;
}

export function RockBlasterSetup({ meta }: { meta: GameMeta }) {
  const router = useRouter();
  const best = useLocalStore(settings.bestScores)[meta.slug] ?? 0;
  const [mode, setMode] = useState<Mode>("solo");
  const [minutes, setMinutes] = useState<RockMinutes>(3);

  function start(event: React.FormEvent) {
    event.preventDefault();
    if (mode === "online") {
      const code = newRoomCode();
      const info: RockCreateInfo = { minutes };
      sessionStorage.setItem(roomCreateKey(code), JSON.stringify(info));
      router.push(`/room/${code}?game=${meta.slug}`);
      return;
    }
    router.push(`/play/${meta.slug}`);
  }

  return (
    <form onSubmit={start} className="space-y-7">
      {roomsEnabled && (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">
            How do you want to play?
          </legend>
          <div
            role="radiogroup"
            aria-label="Play mode"
            className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1"
          >
            {modes.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={segment}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {modes.find((m) => m.value === mode)?.text}
          </p>
        </fieldset>
      )}

      {mode === "solo" ? (
        <p className="flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm">
          <Trophy className="size-4 text-highlight" aria-hidden="true" />
          {best > 0 ? (
            <span>
              Your best on this device:{" "}
              <strong className="tabular-nums">
                {best.toLocaleString("en-US")}
              </strong>
            </span>
          ) : (
            <span>No best score yet on this device.</span>
          )}
        </p>
      ) : (
        <fieldset>
          <legend className="mb-2 text-sm font-bold">Round length</legend>
          <div
            role="radiogroup"
            aria-label="Round length"
            className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1"
          >
            {ROCK_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={minutes === m}
                onClick={() => setMinutes(m)}
                className={segment}
              >
                {m} min
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            You get a code and a link to send. Rocks are 20 to 100 points,
            saucers 200 or 1,000, and a rival ship 300.
          </p>
        </fieldset>
      )}

      <Button type="submit" size="lg" className="w-full sm:w-auto">
        {mode === "online" ? "Create Room" : "Play Solo"}
        <ArrowRight aria-hidden="true" />
      </Button>
    </form>
  );
}
