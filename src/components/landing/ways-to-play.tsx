import { ModeIcon } from "@/components/game/mode-icon";
import type { GameMode } from "@/games/types";
import { Section } from "./section";

const ways: { mode: GameMode; title: string; text: string; tint: string; soon?: boolean }[] = [
  {
    mode: "local",
    title: "Pass and play",
    text: "Everyone shares one phone, tablet or laptop and hands it over each turn.",
    tint: "bg-player-1/15 text-player-1",
  },
  {
    mode: "bot",
    title: "Play the computer",
    text: "Practise alone against a bot set to Easy, Medium or Hard.",
    tint: "bg-player-2/15 text-player-2",
  },
  {
    mode: "online",
    title: "Online rooms",
    text: "Share a room code or link, and each friend plays from their own device.",
    tint: "bg-player-3/15 text-player-3",
    soon: true,
  },
];

export function WaysToPlay() {
  return (
    <Section id="ways-to-play" title="Ways to play" lead="Each game supports pass and play first. Bots and online rooms follow, game by game.">
      <ul className="grid gap-4 md:grid-cols-3 lg:gap-5">
        {ways.map(({ mode, title, text, tint, soon }) => (
          <li key={mode} className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6">
            <div className="flex items-start justify-between gap-3">
              <span className={`flex size-12 items-center justify-center rounded-2xl ${tint}`}>
                <ModeIcon mode={mode} className="size-6" />
              </span>
              {soon && (
                <span className="rounded-full bg-highlight-soft px-2.5 py-1 text-xs font-bold text-highlight-soft-foreground">
                  Coming soon
                </span>
              )}
            </div>
            <h3 className="font-heading text-xl leading-tight font-extrabold">{title}</h3>
            <p className="text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
