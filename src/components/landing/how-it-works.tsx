import { Gamepad2, Share2, UserRoundPen } from "lucide-react";

const STEPS = [
  { Icon: Gamepad2, title: "Pick a game", text: "Each game shows how many can play and how long a round takes.", tint: "bg-player-1/15 text-player-1" },
  { Icon: UserRoundPen, title: "Add your names", text: "Type a name for each player. This device remembers them for next time.", tint: "bg-player-2/15 text-player-2" },
  {
    Icon: Share2,
    title: "Play on one device or share a link",
    text: "Pass the phone between turns, play the computer, or send a room link to friends on their own devices.",
    tint: "bg-player-3/15 text-player-3",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="py-20 sm:py-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-10 space-y-2">
          <p className="bp-pixel text-xs text-muted-foreground">Three steps</p>
          <h2 id="how-title" className="bp-display text-5xl sm:text-7xl">
            How it works
          </h2>
        </div>
        <ol className="grid gap-4 md:grid-cols-3 lg:gap-5">
          {STEPS.map(({ Icon, title, text, tint }, i) => (
            <li key={title} className="relative flex min-h-[19rem] flex-col gap-4 overflow-hidden rounded-[2rem] border border-border bg-card p-6 shadow-clay">
              <span aria-hidden="true" className="bp-pixel pointer-events-none absolute -right-2 -bottom-6 text-[7rem] leading-none text-foreground/[0.05]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="flex items-center gap-3">
                <span className={`flex size-12 items-center justify-center rounded-2xl ${tint}`}>
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <span className="bp-pixel text-xs text-muted-foreground">Step {i + 1} of 3</span>
              </div>
              <h3 className="bp-display text-4xl">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
