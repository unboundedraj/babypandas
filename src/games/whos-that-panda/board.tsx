"use client";

import { useState } from "react";
import { Check, Eye, HelpCircle, MessageCircleQuestion, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { classesFor } from "@/games/colors";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import { MAX_QUESTION, cleanQuestion, standing, whoEngine as engine, type Seat, type WhoMove, type WhoState } from "./engine";
import { FACES, QUESTIONS, type Question } from "./faces";
import { PandaFace } from "./panda-face";

type Props = BoardProps<WhoState, WhoMove>;
const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

/**
 * Who is looking at this screen:
 * - online (`me` given): that seat, or -1 for someone watching;
 * - against the bot: the human;
 * - pass and play: whoever must act now (their board stays covered until they tap).
 */
function viewerOf(state: WhoState, players: Props["players"], me: string | undefined): { seat: number; passAndPlay: boolean } {
  if (me !== undefined) return { seat: players.findIndex((p) => p.id === me), passAndPlay: false };
  if (players.some((p) => p.isBot)) return { seat: players.findIndex((p) => !p.isBot), passAndPlay: false };
  const seat = players.findIndex((p) => p.id === engine.currentPlayer(state));
  return { seat: seat >= 0 ? seat : 0, passAndPlay: true };
}

export function WhoBoard({ state, players, onMove, me, interactive = true }: Props) {
  const { seat: viewer, passAndPlay } = viewerOf(state, players, me);
  // Pass and play: whose board is uncovered, and the move count then (a rematch starts at 0 and covers it).
  const [uncovered, setUncovered] = useState<{ seat: number; moves: number } | null>(null);
  const shown = uncovered && state.moves >= uncovered.moves ? uncovered.seat : null;
  const show = (seat: number | null) => setUncovered(seat === null ? null : { seat, moves: state.moves });

  if (state.phase === "over") return <Finished state={state} players={players} viewer={viewer} />;

  if (passAndPlay && shown !== viewer) {
    const last = state.log.at(-1);
    // Right after asking, the asker sees the answer (or that the question is on its way) before passing on.
    if (shown !== null && state.phase === "play" && (state.pending?.by === shown || (last?.by === shown && state.turn !== shown))) {
      return (
        <div className="space-y-4">
          {state.pending ? (
            <Notice icon={<Send />} title="Question sent" text={`“${state.pending.text}” Pass the device to ${players[viewer].name} to answer.`} />
          ) : (
            last && <AnswerCard asked={last} players={players} you={shown as Seat} />
          )}
          <div className="flex justify-center">
            <Button size="lg" onClick={() => show(null)}>
              Pass to {players[viewer].name}
            </Button>
          </div>
        </div>
      );
    }
    const name = players[viewer].name;
    const ask = state.phase === "pick" ? `${name}, pick your secret panda` : state.pending ? `${name}, answer ${players[state.pending.by].name}'s question` : `${name}, it's your turn`;
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-[2rem] border border-border bg-card p-8 text-center shadow-clay-lift">
        <Eye className={cn("size-10", classesFor(players[viewer].color).text)} aria-hidden="true" />
        <p className="font-heading text-2xl font-extrabold">{ask}</p>
        <p className="text-sm text-muted-foreground">Pass the device to {name}. Everyone else looks away.</p>
        <Button size="lg" onClick={() => show(viewer)}>
          Show {name}&rsquo;s Board
        </Button>
      </div>
    );
  }

  if (viewer < 0) return <Watching state={state} players={players} />;
  const seat = viewer as Seat;
  const mayAct = interactive && !players[seat].isBot && engine.canAct!(state, players[seat].id) && (me !== undefined || engine.currentPlayer(state) === players[seat].id);

  if (state.phase === "pick") {
    if (state.secret[seat] === null) return <Pick state={state} disabled={!mayAct} onPick={(face) => onMove({ type: "pick", face })} />;
    return <Notice icon={<Check />} title={`You picked ${FACES[state.secret[seat]!].name}`} text={`Waiting for ${players[other(seat)].name} to pick…`} />;
  }
  if (state.pending && state.pending.by !== seat) {
    return <Answer text={state.pending.text} mine={state.secret[seat]} asker={players[state.pending.by].name} disabled={!mayAct} onAnswer={(yes) => onMove({ type: "answer", yes })} />;
  }
  return <Play state={state} players={players} seat={seat} mayAct={mayAct} onMove={onMove} />;
}

function Pick({ state, disabled, onPick }: { state: WhoState; disabled: boolean; onPick(face: number): void }) {
  const [chosen, setChosen] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <p className="text-center text-sm font-bold text-muted-foreground">Pick the panda your rival must find. Keep it secret.</p>
      <Grid order={state.order} down={[]} selected={chosen} onTap={disabled ? undefined : setChosen} label={(f) => `Choose ${FACES[f].name}`} />
      <div className="flex flex-col justify-center gap-2 sm:flex-row">
        <Button variant="outline" size="lg" disabled={disabled} onClick={() => onPick(state.order[Math.floor(Math.random() * state.order.length)])}>
          Pick for Me
        </Button>
        <Button size="lg" disabled={disabled || chosen === null} onClick={() => chosen !== null && onPick(chosen)}>
          <Check aria-hidden="true" />
          {chosen === null ? "Tap a Panda" : `Pick ${FACES[chosen].name}`}
        </Button>
      </div>
    </div>
  );
}

function Answer({ text, mine, asker, disabled, onAnswer }: { text: string; mine: number | null; asker: string; disabled: boolean; onAnswer(yes: boolean): void }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-[2rem] border border-border bg-card p-6 text-center shadow-clay-lift">
      <p className="text-sm font-bold text-muted-foreground">{asker} asks</p>
      <p className="font-heading text-2xl font-extrabold">“{text}”</p>
      {mine !== null && mine >= 0 && <SecretCard face={mine} title="Your panda" />}
      <p className="text-sm text-muted-foreground">Answer about your panda, honestly.</p>
      <div className="flex justify-center gap-3">
        <Button size="lg" className="min-w-28" disabled={disabled} onClick={() => onAnswer(true)}>
          <Check aria-hidden="true" />
          Yes
        </Button>
        <Button size="lg" variant="outline" className="min-w-28" disabled={disabled} onClick={() => onAnswer(false)}>
          <X aria-hidden="true" />
          No
        </Button>
      </div>
    </div>
  );
}

function Play({ state, players, seat, mayAct, onMove }: { state: WhoState; players: Props["players"]; seat: Seat; mayAct: boolean; onMove(m: WhoMove): void }) {
  const [question, setQuestion] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [guessing, setGuessing] = useState(false);
  const [target, setTarget] = useState<number | null>(null);
  const asked = new Set(state.log.filter((a) => a.by === seat).map((a) => a.q));
  const left = standing(state, seat);
  const secret = state.secret[seat];
  const waiting = state.pending?.by === seat;

  function tap(face: number) {
    if (!mayAct) return;
    if (guessing) {
      if (!state.down[seat].includes(face)) setTarget(face);
    } else onMove({ type: "flip", face });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        {secret !== null && secret >= 0 && <SecretCard face={secret} title="Your panda" />}
        <Log state={state} players={players} you={seat} />
      </div>

      {waiting && <p className="text-center text-sm font-bold text-muted-foreground" aria-live="polite">Waiting for {players[other(seat)].name} to answer…</p>}

      <div>
        <p className="mb-2 text-center text-xs font-bold text-muted-foreground" aria-live="polite">
          {guessing ? "Tap the panda you think they picked." : state.variant === "chat" ? `${left.length} left. Tap a panda to flip it down or back up.` : `${left.length} left. Answers flip pandas down for you; tap to flip one yourself.`}
        </p>
        <Grid
          order={state.order}
          down={state.down[seat]}
          selected={guessing ? target : null}
          onTap={mayAct ? tap : undefined}
          label={(f) => (guessing ? `Guess ${FACES[f].name}` : state.down[seat].includes(f) ? `Flip ${FACES[f].name} back up` : `Flip ${FACES[f].name} down`)}
        />
      </div>

      {mayAct && (
        <div className="space-y-4 rounded-3xl border border-border bg-card p-4 shadow-clay">
          {guessing ? (
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
              <p className="text-sm font-bold">Right wins the game. Wrong loses it.</p>
              <div className="flex gap-2">
                <Button variant="outline" size="lg" onClick={() => (setGuessing(false), setTarget(null))}>
                  Back to Questions
                </Button>
                <Button size="lg" disabled={target === null} onClick={() => target !== null && onMove({ type: "guess", face: target })}>
                  {target === null ? "Pick a Panda" : `It's ${FACES[target].name}`}
                </Button>
              </div>
            </div>
          ) : state.variant === "list" ? (
            <ListAsk asked={asked} value={question} onChange={setQuestion} onAsk={() => question && (onMove({ type: "ask", q: question }), setQuestion(null))} onGuess={() => setGuessing(true)} />
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (cleanQuestion(typed).length < 3) return;
                onMove({ type: "ask", text: typed });
                setTyped("");
              }}
            >
              <label htmlFor="who-question" className="text-sm font-bold">
                Ask a yes or no question
              </label>
              <Input id="who-question" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={MAX_QUESTION} placeholder="Is your panda wearing a scarf?…" autoComplete="off" className="h-11 rounded-full px-4 text-base" />
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" size="lg" onClick={() => setGuessing(true)}>
                  <HelpCircle aria-hidden="true" />
                  Name Their Panda
                </Button>
                <Button type="submit" size="lg" disabled={cleanQuestion(typed).length < 3}>
                  <Send aria-hidden="true" />
                  Ask
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

const GROUPS: Question["group"][] = ["Head", "Face", "Scarf", "Other"];

function ListAsk({ asked, value, onChange, onAsk, onGuess }: { asked: Set<string | undefined>; value: string | null; onChange(id: string): void; onAsk(): void; onGuess(): void }) {
  const q = QUESTIONS.find((x) => x.id === value);
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Question" className="space-y-2">
        {GROUPS.map((g) => (
          <div key={g} className="flex flex-wrap items-center gap-1.5">
            <span className="w-12 text-xs font-bold text-muted-foreground">{g}</span>
            {QUESTIONS.filter((x) => x.group === g).map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={value === x.id}
                disabled={asked.has(x.id)}
                onClick={() => onChange(x.id)}
                className={cn(
                  "min-h-11 rounded-full border-2 px-3 text-sm font-bold outline-none transition-[border-color,background-color] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:line-through disabled:opacity-40",
                  value === x.id ? "border-highlight bg-highlight-soft text-highlight-soft-foreground" : "border-border hover:border-foreground/30",
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <p className="min-h-5 flex-1 text-sm text-muted-foreground">{q ? `“${q.text}”` : "Pick a question."}</p>
        <Button variant="outline" size="lg" onClick={onGuess}>
          <HelpCircle aria-hidden="true" />
          Name Their Panda
        </Button>
        <Button size="lg" disabled={!q} onClick={onAsk}>
          <MessageCircleQuestion aria-hidden="true" />
          Ask
        </Button>
      </div>
    </div>
  );
}

function Grid({ order, down, selected, onTap, label }: { order: number[]; down: number[]; selected: number | null; onTap?: (face: number) => void; label(face: number): string }) {
  return (
    <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      {order.map((f) => {
        const flipped = down.includes(f);
        return (
          <li key={f}>
            <button
              type="button"
              disabled={!onTap}
              aria-pressed={selected === f}
              aria-label={label(f)}
              onClick={() => onTap?.(f)}
              className={cn(
                "group relative flex w-full flex-col items-center rounded-2xl border-2 p-1 pb-1.5 outline-none transition-[transform,border-color,opacity] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50 enabled:hover:-translate-y-0.5 motion-reduce:transition-none",
                selected === f ? "border-highlight bg-highlight-soft" : "border-border bg-card",
                flipped && "bg-muted",
              )}
            >
              <span className={cn("block w-full transition-[transform,opacity] duration-300 motion-reduce:transition-none", flipped && "scale-90 opacity-15 grayscale")}>
                <PandaFace face={FACES[f]} className="w-full" />
              </span>
              <span className={cn("max-w-full truncate text-xs font-bold", flipped && "text-muted-foreground line-through")}>{FACES[f].name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SecretCard({ face, title }: { face: number; title: string }) {
  return (
    <div className="mx-auto flex w-32 flex-col items-center rounded-3xl border-2 border-highlight bg-highlight-soft p-2 text-highlight-soft-foreground shadow-clay">
      <span className="text-xs font-bold">{title}</span>
      <PandaFace face={FACES[face]} className="w-24" />
      <span className="font-heading font-extrabold">{FACES[face].name}</span>
    </div>
  );
}

function Log({ state, players, you }: { state: WhoState; players: Props["players"]; you: number }) {
  const items = state.log.slice(-6).reverse();
  return (
    <div className="min-w-0 rounded-3xl border border-border bg-card p-4 shadow-clay">
      <h2 className="mb-2 text-sm font-bold">Questions so far</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">None yet. {state.variant === "list" ? "Pick one below to start." : "Type one below to start."}</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {items.map((a, i) => (
            <li key={state.log.length - i} className="flex items-start gap-2">
              <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", classesFor(players[a.by].color).bg)} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="font-bold">{a.by === you ? "You" : players[a.by].name}:</span> {a.text}
              </span>
              <span className={cn("shrink-0 rounded-full px-2 text-xs font-black", a.yes ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{a.yes ? "Yes" : "No"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AnswerCard({ asked, players, you }: { asked: WhoState["log"][number]; players: Props["players"]; you: Seat }) {
  return (
    <div className="mx-auto max-w-md rounded-[2rem] border border-border bg-card p-6 text-center shadow-clay-lift" aria-live="polite">
      <p className="text-sm font-bold text-muted-foreground">You asked {players[other(you)].name}</p>
      <p className="mt-1 font-heading text-xl font-extrabold">“{asked.text}”</p>
      <p className={cn("mt-3 font-heading text-4xl font-black", asked.yes ? "text-primary" : "text-highlight")}>{asked.yes ? "Yes" : "No"}</p>
    </div>
  );
}

function Notice({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[2rem] border border-border bg-card p-8 text-center shadow-clay [&_svg]:size-9 [&_svg]:text-primary" aria-live="polite">
      {icon}
      <p className="font-heading text-xl font-extrabold">{title}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function Watching({ state, players }: { state: WhoState; players: Props["players"] }) {
  return (
    <div className="space-y-4">
      <Log state={state} players={players} you={-1} />
      <Grid order={state.order} down={[]} selected={null} label={(f) => FACES[f].name} />
    </div>
  );
}

function Finished({ state, players, viewer }: { state: WhoState; players: Props["players"]; viewer: number }) {
  const g = state.guess!;
  return (
    <div className="space-y-5">
      <p className="text-center text-sm font-bold" aria-live="polite">
        {players[g.by].name} named {FACES[g.face].name}: {g.right ? "right" : `wrong, it was ${FACES[state.secret[other(g.by)]!].name}`}.
      </p>
      <div className="flex flex-wrap justify-center gap-4">
        {([0, 1] as Seat[]).map((s) => state.secret[s] !== null && <SecretCard key={s} face={state.secret[s]!} title={s === viewer ? "Your panda" : `${players[s].name}'s panda`} />)}
      </div>
      <Log state={state} players={players} you={viewer} />
    </div>
  );
}
