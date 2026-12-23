"use client";

import { useState } from "react";
import { ArrowLeftRight, Dices, Eye, Hammer, Minus, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { classesFor } from "@/games/colors";
import { cn } from "@/lib/utils";
import type { BoardProps } from "../types";
import {
  COSTS,
  RESOURCES,
  bvEngine as engine,
  canHut,
  canPath,
  graphOf,
  piecesLeft,
  publicPoints,
  rateFor,
  resIndex,
  total,
  victims,
  type BvMove,
  type BvState,
  type Card,
  type Hand,
  type Res,
} from "./engine";
import { RES_NAME, ValleyMap, type Pick } from "./valley-map";

type Props = BoardProps<BvState, BvMove>;
type Action = "path" | "hut" | "pagoda" | null;

const CARD_INFO: Record<Card, { name: string; text: string }> = {
  guard: { name: "Guard Panda", text: "Move the raccoon and take a card from a neighbour. Counts towards Biggest Patrol." },
  lantern: { name: "Lantern", text: "Worth 1 point. Kept hidden until the end." },
  builders: { name: "Builders", text: "Build 2 paths for free." },
  harvest: { name: "Harvest", text: "Take any 2 resources from the bank." },
  market: { name: "Market Day", text: "Name a resource: everyone gives you all of theirs." },
};
const RES_CHIP: Record<Res, string> = {
  bamboo: "bg-[var(--bv-bamboo)]",
  clay: "bg-[var(--bv-clay)]",
  tea: "bg-[var(--bv-tea)]",
  rice: "bg-[var(--bv-rice)]",
  stone: "bg-[var(--bv-stone)]",
};
const ZERO: Hand = [0, 0, 0, 0, 0];

/** Who looks at the screen: the online seat (-1 watching), else whoever must act (shared device). */
function viewerOf(state: BvState, players: Props["players"], me: string | undefined) {
  if (me !== undefined) return { seat: players.findIndex((p) => p.id === me), shared: false };
  const seat = players.findIndex((p) => p.id === engine.currentPlayer(state));
  return { seat: seat >= 0 ? seat : 0, shared: true };
}

export function ValleyBoard({ state, players, onMove, me, interactive = true }: Props) {
  const { seat: viewer, shared } = viewerOf(state, players, me);
  const [uncovered, setUncovered] = useState<{ seat: number; moves: number } | null>(null);
  const shown = uncovered && state.moves >= uncovered.moves ? uncovered.seat : null;
  const [action, setAction] = useState<Action>(null);
  const [actionKey, setActionKey] = useState(state.moves);
  if (actionKey !== state.moves) {
    // Any move clears a half-chosen build.
    setActionKey(state.moves);
    if (action && state.phase !== "main" && state.phase !== "extra") setAction(null);
  }

  // A shared device covers the hand when it changes hands (setup has nothing secret yet).
  if (shared && state.phase !== "setup" && state.phase !== "over" && shown !== viewer) {
    const name = players[viewer]?.name ?? "";
    const why = state.phase === "discard" ? "give back cards" : state.phase === "respond" ? "answer a trade" : state.phase === "extra" ? "build between turns" : "take your turn";
    return (
      <div className="space-y-4">
        <ValleyMap state={state} players={players} pick={null} onPick={() => {}} label={() => ""} />
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[2rem] border border-border bg-card p-6 text-center shadow-clay-lift">
          <Eye className={cn("size-9", classesFor(players[viewer].color).text)} aria-hidden="true" />
          <p className="font-heading text-2xl font-extrabold">
            {name}, {why}
          </p>
          <p className="text-sm text-muted-foreground">Pass the device to {name}. Your cards stay hidden until you tap.</p>
          <Button size="lg" onClick={() => setUncovered({ seat: viewer, moves: state.moves })}>
            Show {name}&rsquo;s Hand
          </Button>
        </div>
      </div>
    );
  }

  const seat = viewer;
  const watching = seat < 0;
  const g = graphOf(state);
  const id = watching ? "" : players[seat].id;
  const mayAct = !watching && interactive && !players[seat].isBot && engine.canAct!(state, id) && (me !== undefined || engine.currentPlayer(state) === id);
  const send = (m: BvMove) => {
    if (engine.isValidMove(state, m, id)) onMove(m);
  };

  // Spots to tap on the map.
  let pick: Pick = null;
  let onPick: (id: number) => void = () => {};
  let label: (id: number) => string = () => "";
  if (mayAct) {
    if (state.phase === "setup") {
      if (state.needPath) {
        pick = { kind: "edge", ids: g.edges.map((_, e) => e).filter((e) => canPath(state, seat, e)) };
        onPick = (e) => send({ type: "path", e });
        label = () => "Put a path here";
      } else {
        pick = { kind: "vert", ids: g.verts.map((_, v) => v).filter((v) => canHut(state, seat, v)) };
        onPick = (v) => send({ type: "place", v });
        label = () => "Put a hut here";
      }
    } else if (state.phase === "raccoon") {
      pick = { kind: "hex", ids: state.hexes.map((_, i) => i).filter((i) => i !== state.raccoon) };
      onPick = (hex) => send({ type: "raccoon", hex });
      label = (i) => `Move the raccoon to the ${state.hexes[i].terrain} ${state.hexes[i].num || ""}`.trim();
    } else if (action === "path") {
      pick = { kind: "edge", ids: g.edges.map((_, e) => e).filter((e) => engine.isValidMove(state, { type: "build", what: "path", at: e }, id)) };
      onPick = (at) => send({ type: "build", what: "path", at });
      label = () => "Build a path here";
    } else if (action === "hut" || action === "pagoda") {
      const what = action;
      pick = { kind: "vert", ids: g.verts.map((_, v) => v).filter((v) => engine.isValidMove(state, { type: "build", what, at: v }, id)) };
      onPick = (at) => send({ type: "build", what, at });
      label = () => (what === "hut" ? "Build a hut here" : "Turn this hut into a pagoda");
    }
  }

  return (
    <div className="space-y-4">
      <ValleyMap state={state} players={players} pick={pick} onPick={onPick} label={label} />
      {!watching && <Hand hand={state.hands[seat]} />}
      {mayAct && <Controls state={state} players={players} seat={seat} send={send} action={action} setAction={setAction} />}
      <Table state={state} players={players} />
    </div>
  );
}

function Hand({ hand }: { hand: Hand }) {
  return (
    <ul className="grid grid-cols-5 gap-1.5" aria-label="Your cards">
      {RESOURCES.map((r, i) => (
        <li key={r} className={cn("flex flex-col items-center rounded-2xl px-1 py-2 text-[var(--bv-ink)]", RES_CHIP[r])}>
          <span className="font-heading text-2xl font-black tabular-nums">{hand[i]}</span>
          <span className="text-xs font-bold">{RES_NAME[r]}</span>
        </li>
      ))}
    </ul>
  );
}

function Controls({ state, players, seat, send, action, setAction }: { state: BvState; players: Props["players"]; seat: number; send(m: BvMove): void; action: Action; setAction(a: Action): void }) {
  const hand = state.hands[seat];
  const id = players[seat].id;
  const can = (m: BvMove) => engine.isValidMove(state, m, id);
  const box = "space-y-3 rounded-3xl border border-border bg-card p-4 shadow-clay";
  const [trade, setTrade] = useState(false);

  if (state.phase === "setup") return <p className={cn(box, "text-center text-sm font-bold")}>{state.needPath ? "Tap a glowing side next to your new hut to put a path there." : `Tap a glowing corner for your ${state.step < players.length ? "first" : "second"} hut. ${state.step < players.length ? "" : "It pays one of each resource around it."}`}</p>;
  if (state.phase === "discard") return <Discard hand={hand} owe={state.owe[seat]} onDone={(h) => send({ type: "discard", hand: h })} />;
  if (state.phase === "raccoon") return <p className={cn(box, "text-center text-sm font-bold")}>Tap a tile to move the raccoon there. It stops that tile paying out.</p>;
  if (state.phase === "steal")
    return (
      <div className={box}>
        <p className="text-sm font-bold">Take a random card from:</p>
        <div className="flex flex-wrap gap-2">
          {victims(state, state.raccoon, seat).map((s) => (
            <Button key={s} variant="outline" size="lg" onClick={() => send({ type: "steal", from: s })}>
              {players[s].name} ({total(state.hands[s])} cards)
            </Button>
          ))}
        </div>
      </div>
    );
  if (state.phase === "respond") {
    const o = state.offer!;
    return (
      <div className={box}>
        <p className="text-sm font-bold">{players[o.from].name} offers you a trade:</p>
        <p className="text-sm">
          You get <Cards hand={o.give} />. You give <Cards hand={o.get} />.
        </p>
        <div className="flex gap-2">
          <Button size="lg" disabled={!can({ type: "reply", accept: true }) || !RESOURCES.every((_, i) => hand[i] >= o.get[i])} onClick={() => send({ type: "reply", accept: true })}>
            Accept Trade
          </Button>
          <Button size="lg" variant="outline" onClick={() => send({ type: "reply", accept: false })}>
            <X aria-hidden="true" />
            Say No
          </Button>
        </div>
      </div>
    );
  }
  if (state.phase === "roll") {
    return (
      <div className={cn(box, "flex flex-wrap items-center justify-center gap-2")}>
        <Button size="lg" onClick={() => send({ type: "roll" })}>
          <Dices aria-hidden="true" />
          Roll Dice
        </Button>
        {can({ type: "play", card: "guard" }) && (
          <Button size="lg" variant="outline" onClick={() => send({ type: "play", card: "guard" })}>
            Play Guard Panda First
          </Button>
        )}
      </div>
    );
  }

  const between = state.phase === "extra";
  const left = piecesLeft(state, seat);
  const builds: { what: Exclude<Action, null>; name: string; cost: Hand; left: number }[] = [
    { what: "path", name: state.freePaths ? `Path (free ×${state.freePaths})` : "Path", cost: state.freePaths ? ZERO : COSTS.path, left: left.path },
    { what: "hut", name: "Hut", cost: COSTS.hut, left: left.hut },
    { what: "pagoda", name: "Pagoda", cost: COSTS.pagoda, left: left.pagoda },
  ];
  return (
    <div className={box}>
      {between && <p className="text-sm font-bold">Your chance to build before the next turn. No trading now.</p>}
      <div className="grid gap-2 sm:grid-cols-4">
        {builds.map((b) => {
          const able = b.left > 0 && (b.cost === ZERO || RESOURCES.every((_, i) => hand[i] >= b.cost[i]));
          return (
            <button
              key={b.what}
              type="button"
              aria-pressed={action === b.what}
              disabled={!able}
              onClick={() => setAction(action === b.what ? null : b.what)}
              className={cn(
                "flex min-h-14 flex-col items-start justify-center rounded-2xl border-2 px-3 py-2 text-left outline-none transition-[border-color,background-color] focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-45",
                action === b.what ? "border-highlight bg-highlight-soft text-highlight-soft-foreground" : "border-border hover:border-foreground/30",
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <Hammer className="size-3.5" aria-hidden="true" />
                {b.name} <span className="font-normal text-muted-foreground">({b.left} left)</span>
              </span>
              <Cards hand={b.cost} />
            </button>
          );
        })}
        <Button variant="outline" className="h-auto min-h-14 flex-col items-start rounded-2xl" disabled={!can({ type: "buy" })} onClick={() => send({ type: "buy" })}>
          <span className="flex items-center gap-1.5">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Fortune Card
          </span>
          <Cards hand={COSTS.card} />
        </Button>
      </div>
      {action && <p className="text-center text-sm font-bold text-muted-foreground">Tap a glowing spot on the map.</p>}
      {!between && <Fortune state={state} seat={seat} send={send} can={can} />}
      {!between && (trade ? <Trade state={state} players={players} seat={seat} send={send} onClose={() => setTrade(false)} /> : null)}
      <div className="flex flex-wrap justify-end gap-2">
        {!between && !trade && (
          <Button variant="outline" size="lg" onClick={() => setTrade(true)}>
            <ArrowLeftRight aria-hidden="true" />
            Trade
          </Button>
        )}
        <Button size="lg" onClick={() => (setAction(null), send({ type: "end" }))}>
          {between ? "Done Building" : "End Turn"}
        </Button>
      </div>
    </div>
  );
}

function Fortune({ state, seat, send, can }: { state: BvState; seat: number; send(m: BvMove): void; can(m: BvMove): boolean }) {
  const [take, setTake] = useState<[Res, Res]>(["bamboo", "clay"]);
  const [res, setRes] = useState<Res>("tea");
  const mine = state.cards[seat];
  const fresh = state.fresh[seat];
  if (!mine.length && !fresh.length) return null;
  const kinds = [...new Set(mine)];
  return (
    <div className="space-y-2 rounded-2xl bg-muted p-3">
      <p className="text-sm font-bold">
        Fortune cards{state.cardPlayed ? " (one played this turn)" : ""}
        {fresh.length > 0 && <span className="font-normal text-muted-foreground"> · {fresh.length} new, playable from your next turn</span>}
      </p>
      <ul className="space-y-2">
        {kinds.map((c) => (
          <li key={c} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 flex-1">
              <strong>
                {CARD_INFO[c].name} ×{mine.filter((x) => x === c).length}
              </strong>{" "}
              <span className="text-muted-foreground">{CARD_INFO[c].text}</span>
            </span>
            {c === "harvest" && (
              <>
                <ResSelect value={take[0]} onChange={(r) => setTake([r, take[1]])} label="First resource" />
                <ResSelect value={take[1]} onChange={(r) => setTake([take[0], r])} label="Second resource" />
              </>
            )}
            {c === "market" && <ResSelect value={res} onChange={setRes} label="Resource to collect" />}
            {c !== "lantern" && (
              <Button
                size="sm"
                disabled={!can(c === "harvest" ? { type: "play", card: c, take } : c === "market" ? { type: "play", card: c, res } : { type: "play", card: c })}
                onClick={() => send(c === "harvest" ? { type: "play", card: c, take } : c === "market" ? { type: "play", card: c, res } : { type: "play", card: c })}
              >
                Play
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Trade({ state, players, seat, send, onClose }: { state: BvState; players: Props["players"]; seat: number; send(m: BvMove): void; onClose(): void }) {
  const hand = state.hands[seat];
  const [give, setGive] = useState<Res>(RESOURCES.find((r) => hand[resIndex(r)] >= rateFor(state, seat, r)) ?? "bamboo");
  const [get, setGet] = useState<Res>("stone");
  const [offerGive, setOfferGive] = useState<Hand>(ZERO);
  const [offerGet, setOfferGet] = useState<Hand>(ZERO);
  const [to, setTo] = useState((seat + 1) % players.length);
  const rate = rateFor(state, seat, give);
  const id = players[seat].id;
  const bank: BvMove = { type: "bank", give, get };
  const offer: BvMove = { type: "offer", to, give: offerGive, get: offerGet };
  return (
    <div className="space-y-4 rounded-2xl bg-muted p-3">
      <div className="flex items-center justify-between">
        <p className="font-bold">Trade</p>
        <Button variant="ghost" size="icon" aria-label="Close trade" onClick={onClose}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold">With the bank:</span> give {rate}
        <ResSelect value={give} onChange={setGive} label="Resource to give" /> for 1
        <ResSelect value={get} onChange={setGet} label="Resource to get" />
        <Button size="sm" disabled={!engine.isValidMove(state, bank, id)} onClick={() => send(bank)}>
          Trade with Bank
        </Button>
      </div>
      <div className="space-y-2 text-sm">
        <p className="font-bold">Offer a player a deal:</p>
        <div className="flex flex-wrap items-center gap-2">
          To
          <select value={to} onChange={(e) => setTo(Number(e.target.value))} className="h-10 rounded-full border border-border bg-background px-3 font-bold" aria-label="Player to offer">
            {players.map((p, i) => i !== seat && <option key={i} value={i}>{p.name}</option>)}
          </select>
        </div>
        <Stepper title="You give" value={offerGive} max={hand} onChange={setOfferGive} />
        <Stepper title="You get" value={offerGet} max={[9, 9, 9, 9, 9]} onChange={setOfferGet} />
        <Button size="sm" disabled={!engine.isValidMove(state, offer, id)} onClick={() => send(offer)}>
          Offer to {players[to]?.name}
        </Button>
      </div>
    </div>
  );
}

function Stepper({ title, value, max, onChange }: { title: string; value: Hand; max: Hand; onChange(h: Hand): void }) {
  const set = (i: number, d: number) => onChange(value.map((n, k) => (k === i ? Math.max(0, Math.min(max[k], n + d)) : n)) as Hand);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-16 font-bold">{title}</span>
      {RESOURCES.map((r, i) => (
        <span key={r} className={cn("flex items-center gap-0.5 rounded-full py-0.5 pr-1 pl-2 text-[var(--bv-ink)]", RES_CHIP[r])}>
          <span className="w-12 text-xs font-bold">
            {RES_NAME[r]} {value[i]}
          </span>
          <button type="button" aria-label={`One less ${RES_NAME[r]}`} onClick={() => set(i, -1)} className="flex size-7 items-center justify-center rounded-full bg-white/60 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Minus className="size-3.5" aria-hidden="true" />
          </button>
          <button type="button" aria-label={`One more ${RES_NAME[r]}`} onClick={() => set(i, 1)} className="flex size-7 items-center justify-center rounded-full bg-white/60 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
    </div>
  );
}

function Discard({ hand, owe, onDone }: { hand: Hand; owe: number; onDone(h: Hand): void }) {
  const [give, setGive] = useState<Hand>(ZERO);
  const chosen = total(give);
  const auto = () => {
    const h = hand.slice() as Hand;
    const out: Hand = [0, 0, 0, 0, 0];
    for (let k = 0; k < owe; k++) {
      const r = h.indexOf(Math.max(...h));
      h[r]--;
      out[r]++;
    }
    setGive(out);
  };
  return (
    <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-clay">
      <p className="text-sm font-bold">
        A 7 was rolled and you hold {total(hand)} cards: give back {owe}. Chosen: {chosen}
      </p>
      <Stepper title="Give" value={give} max={hand} onChange={setGive} />
      <div className="flex gap-2">
        <Button variant="outline" size="lg" onClick={auto}>
          Choose for Me
        </Button>
        <Button size="lg" disabled={chosen !== owe} onClick={() => onDone(give)}>
          Give Back {owe}
        </Button>
      </div>
    </div>
  );
}

function ResSelect({ value, onChange, label }: { value: Res; onChange(r: Res): void; label: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Res)} aria-label={label} className="h-10 rounded-full border border-border bg-background px-3 font-bold">
      {RESOURCES.map((r) => (
        <option key={r} value={r}>
          {RES_NAME[r]}
        </option>
      ))}
    </select>
  );
}

/** Small resource dots, e.g. a cost. */
function Cards({ hand }: { hand: Hand }) {
  if (total(hand) === 0) return <span className="text-xs text-muted-foreground">Free</span>;
  return (
    <span className="inline-flex flex-wrap gap-0.5 align-middle" aria-label={RESOURCES.filter((_, i) => hand[i]).map((r) => `${hand[resIndex(r)]} ${RES_NAME[r]}`).join(", ")} role="img">
      {RESOURCES.flatMap((r, i) => Array.from({ length: hand[i] }, (_, k) => <span key={`${r}${k}`} className={cn("size-3 rounded-sm ring-1 ring-black/20", RES_CHIP[r])} />))}
    </span>
  );
}

/** Everyone at a glance: cards held, fortune cards and bonuses. */
function Table({ state, players }: { state: BvState; players: Props["players"] }) {
  return (
    <ul className="grid gap-2 text-sm sm:grid-cols-2">
      {players.map((p, s) => (
        <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-muted px-3 py-2">
          <span className={cn("size-3 rounded-full", classesFor(p.color).bg)} aria-hidden="true" />
          <span className="font-bold">{p.name}</span>
          <span className="text-muted-foreground">
            {publicPoints(state, s)} pts · {total(state.hands[s])} {total(state.hands[s]) === 1 ? "card" : "cards"} · {state.cards[s].length + state.fresh[s].length} fortune
          </span>
          {state.longest?.seat === s && <span className="rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">Longest Path</span>}
          {state.army?.seat === s && <span className="rounded-full bg-highlight px-2 text-xs font-bold text-white">Biggest Patrol</span>}
        </li>
      ))}
    </ul>
  );
}
