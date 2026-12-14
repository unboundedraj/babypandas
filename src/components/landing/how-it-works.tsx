import { Gamepad2, Share2, UserRoundPen } from "lucide-react";
import { Section } from "./section";

const steps = [
  {
    Icon: Gamepad2,
    title: "Pick a game",
    text: "Each game shows how many can play and how long a round takes.",
    tint: "bg-player-1/15 text-player-1",
  },
  {
    Icon: UserRoundPen,
    title: "Add your names",
    text: "Type a name for each player. This device remembers them for next time.",
    tint: "bg-player-2/15 text-player-2",
  },
  {
    Icon: Share2,
    title: "Play on one device or share a link",
    text: "Pass the phone between turns, play the computer, or send a room link to friends elsewhere (rooms are coming soon).",
    tint: "bg-player-3/15 text-player-3",
  },
];

export function HowItWorks() {
  return (
    <Section
      id="how-it-works"
      title="How it works"
      lead="No account, no download and no email. A game starts from the browser you already have open."
      className="bg-muted/50 dark:bg-muted/30"
    >
      <ol className="grid gap-4 md:grid-cols-3 lg:gap-5">
        {steps.map(({ Icon, title, text, tint }, i) => (
          <li key={title} className="relative flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 shadow-clay">
            <div className="flex items-center gap-3">
              <span className={`flex size-12 items-center justify-center rounded-2xl ${tint}`}>
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <span className="font-heading text-sm font-black text-muted-foreground tabular-nums">Step {i + 1}</span>
            </div>
            <h3 className="font-heading text-xl leading-tight font-extrabold">{title}</h3>
            <p className="text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
