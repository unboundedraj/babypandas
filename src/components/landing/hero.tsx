import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { HeroBoard } from "./hero-board";

const enter = (ms: number) => ({ "--enter-delay": `${ms}ms` }) as React.CSSProperties;

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-32 -left-32 size-[28rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute top-1/4 -right-32 size-[24rem] rounded-full bg-highlight/10 blur-3xl" />
      </div>
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-10 pb-16 sm:px-6 sm:pt-16 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[1.15fr_1fr] lg:py-16">
        <div className="max-w-xl space-y-6">
          <p className="bp-enter inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-bold shadow-clay">
            <span aria-hidden="true" className="flex gap-0.5">
              <span className="size-2 rounded-full bg-player-1" />
              <span className="size-2 rounded-full bg-player-2" />
              <span className="size-2 rounded-full bg-player-3" />
              <span className="size-2 rounded-full bg-player-4" />
            </span>
            Your online free gaming hangout zone
          </p>
          <h1 id="hero-title" className="bp-enter font-heading text-4xl leading-[1.05] font-black tracking-tight sm:text-5xl lg:text-6xl">
            Play with friends in seconds. <span className="text-primary">No signup.</span>
          </h1>
          <p className="bp-enter text-lg text-muted-foreground sm:text-xl" style={enter(120)}>
            Free board and party games for 2 to 4 players. Type your names, then pass one device around or play
            against the computer.
          </p>
          <div className="bp-enter flex flex-col gap-6" style={enter(240)}>
            <Link href="/games" className={cn(buttonVariants({ size: "lg" }), "group/arrow w-full sm:w-fit")}>
              Play Now
              <ArrowRight className="transition-transform duration-150 group-hover/arrow:translate-x-[3px]" aria-hidden="true" />
            </Link>
            <div className="space-y-2">
              <label htmlFor="room-code" className="text-sm font-bold">
                Join a room
              </label>
              <div className="flex max-w-sm gap-2">
                <Input
                  id="room-code"
                  name="room-code"
                  placeholder="e.g. PANDA4…"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled
                  aria-describedby="room-code-note"
                  className="h-11 rounded-full px-4 font-mono"
                />
                <Button variant="secondary" disabled className="h-11 px-5">
                  Join Room
                </Button>
              </div>
              <p id="room-code-note" className="text-sm text-muted-foreground">
                Online rooms are coming soon.
              </p>
            </div>
          </div>
        </div>
        <div className="bp-enter" style={enter(200)}>
          <HeroBoard />
        </div>
      </div>
    </section>
  );
}
