"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Eye, RotateCw, Shuffle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { classesFor } from "../colors";
import type { BoardProps } from "../types";
import {
  CELLS,
  COLUMNS,
  FLEET,
  SIZE,
  cellName,
  other,
  randomFleet,
  seaBattleEngine as engine,
  shipCells,
  type SeaBattleMove,
  type SeaBattleState,
  type Seat,
  type Ship,
  type ShipName,
} from "./engine";

type Props = BoardProps<SeaBattleState, SeaBattleMove>;

/**
 * Who is looking at this screen:
 * - online (`me` given): that seat, or -1 for someone watching;
 * - against the bot: the human;
 * - pass and play: whoever must act now (their board stays covered until they tap).
 */
function viewerOf(state: SeaBattleState, players: Props["players"], me: string | undefined): { seat: number; passAndPlay: boolean } {
  if (me !== undefined) return { seat: players.findIndex((p) => p.id === me), passAndPlay: false };
  const human = players.findIndex((p) => !p.isBot);
  if (players.some((p) => p.isBot)) return { seat: human, passAndPlay: false };
  const current = engine.currentPlayer(state);
  const seat = players.findIndex((p) => p.id === current);
  return { seat: seat >= 0 ? seat : 0, passAndPlay: true };
}

export function SeaBattleBoard({ state, players, onMove, me, interactive = true }: Props) {
  const { seat: viewer, passAndPlay } = viewerOf(state, players, me);
  // Pass and play: the seat whose board is uncovered, and the move count then
  // (a rematch starts again from 0 moves, which covers the board again).
  const [uncovered, setUncovered] = useState<{ seat: number; moves: number } | null>(null);
  const shown = uncovered && state.moves >= uncovered.moves ? uncovered.seat : null;
  const setShown = (seat: number | null) => setUncovered(seat === null ? null : { seat, moves: state.moves });
  const over = state.phase === "over";

  if (over) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {([0, 1] as Seat[]).map((s) => (
          <OceanGrid key={s} title={`${players[s].name}'s fleet`} state={state} seat={s} players={players} showShips="all" />
        ))}
      </div>
    );
  }

  if (passAndPlay && shown !== viewer) {
    const last = state.lastShot;
    // Right after a shot, the shooter sees where it landed before passing the device on.
    if (shown !== null && state.phase === "battle" && last && last.by === shown) {
      return (
        <div className="space-y-4">
          <Battle state={state} players={players} viewer={shown as Seat} canFire={false} onFire={() => {}} />
          <div className="flex justify-center">
            <Button size="lg" onClick={() => setShown(null)}>
              Pass to {players[viewer].name}
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-[2rem] border border-border bg-card p-8 text-center shadow-clay-lift">
        <Eye className={cn("size-10", classesFor(players[viewer].color).text)} aria-hidden="true" />
        <p className="font-heading text-2xl font-extrabold">
          {state.phase === "placing" ? `${players[viewer].name}, hide your fleet` : `${players[viewer].name}, it's your shot`}
        </p>
        <p className="text-sm text-muted-foreground">Pass the device to {players[viewer].name}. Everyone else looks away.</p>
        <Button size="lg" onClick={() => setShown(viewer)}>
          Show {players[viewer].name}&rsquo;s Board
        </Button>
      </div>
    );
  }

  if (viewer < 0) {
    // Watching an online room: both grids, ships hidden until sunk.
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        {([0, 1] as Seat[]).map((s) => (
          <OceanGrid key={s} title={`${players[s].name}'s waters`} state={state} seat={s} players={players} showShips="sunk" />
        ))}
      </div>
    );
  }

  const seat = viewer as Seat;
  if (state.phase === "placing") {
    if (state.fleets[seat] === null) {
      // Online both place at once; on one device (or against the bot) players place in turn.
      const mayAct = me !== undefined ? engine.canAct(state, players[seat].id) : engine.currentPlayer(state) === players[seat].id;
      const canPlace = interactive && mayAct && !players[seat].isBot;
      return <Placement key={seat} color={players[seat].color} disabled={!canPlace} onReady={(ships) => onMove({ type: "place", ships })} />;
    }
    return (
      <div className="space-y-3">
        <p className="text-center text-sm font-bold text-muted-foreground" aria-live="polite">
          Your fleet is hidden. Waiting for {players[other(seat)].name}…
        </p>
        <OceanGrid title="Your fleet" state={state} seat={seat} players={players} showShips="all" className="max-w-[26rem]" />
      </div>
    );
  }

  const current = engine.currentPlayer(state);
  const canFire = interactive && current === players[seat].id && !players[seat].isBot;
  return <Battle state={state} players={players} viewer={seat} canFire={canFire} onFire={(cell) => onMove({ type: "fire", cell })} />;
}

function Battle({ state, players, viewer, canFire, onFire }: { state: SeaBattleState; players: Props["players"]; viewer: Seat; canFire: boolean; onFire(cell: number): void }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
      <OceanGrid title={`${players[other(viewer)].name}'s waters`} state={state} seat={other(viewer)} players={players} showShips="sunk" onFire={canFire ? onFire : undefined} />
      <OceanGrid title="Your fleet" state={state} seat={viewer} players={players} showShips="all" className="max-w-[22rem]" />
    </div>
  );
}

/** Labels A–J and 1–10 around a 10×10 grid. */
function GridFrame({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="grid grid-cols-[1.1rem_1fr] grid-rows-[1.1rem_1fr] gap-1 sm:grid-cols-[1.4rem_1fr] sm:grid-rows-[1.4rem_1fr]" aria-label={label} role="group">
      <span />
      <div className="grid grid-cols-10 text-center text-[0.65rem] font-bold text-muted-foreground sm:text-xs" aria-hidden="true">
        {COLUMNS.split("").map((c) => (
          <span key={c} className="self-end">
            {c}
          </span>
        ))}
      </div>
      <div className="grid grid-rows-10 text-right text-[0.65rem] font-bold text-muted-foreground sm:text-xs" aria-hidden="true">
        {Array.from({ length: SIZE }, (_, r) => (
          <span key={r} className="self-center pr-0.5 tabular-nums">
            {r + 1}
          </span>
        ))}
      </div>
      {children}
    </div>
  );
}

/** Arrow keys move focus around a 10×10 grid of buttons (one tab stop). */
function useGridKeys(count = CELLS) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [focus, setFocus] = useState(0);
  function onKeyDown(e: React.KeyboardEvent) {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIZE, ArrowDown: SIZE };
    if (!(e.key in step)) return;
    e.preventDefault();
    const d = step[e.key];
    const next = focus + d;
    if ((d === 1 || d === -1) && Math.floor(next / SIZE) !== Math.floor(focus / SIZE)) return;
    if (next < 0 || next >= count) return;
    setFocus(next);
    refs.current[next]?.focus();
  }
  return { refs, focus, setFocus, onKeyDown };
}

function OceanGrid({
  title,
  state,
  seat,
  players,
  showShips,
  onFire,
  className,
}: {
  title: string;
  state: SeaBattleState;
  seat: Seat;
  players: Props["players"];
  showShips: "all" | "sunk";
  onFire?: (cell: number) => void;
  className?: string;
}) {
  const keys = useGridKeys();
  const owner = classesFor(players[seat].color);
  const marks = state.marks[seat];
  const shipAt = useMemo(() => {
    const map = new Map<number, Ship>();
    for (const ship of state.fleets[seat] ?? []) {
      if (showShips === "sunk" && !state.sunk[seat].includes(ship.name)) continue;
      for (const c of ship.cells) map.set(c, ship);
    }
    return map;
  }, [seat, showShips, state.fleets, state.sunk]);
  const last = state.lastShot && other(state.lastShot.by) === seat ? state.lastShot.cell : null;

  return (
    <section className={cn("mx-auto w-full", className)}>
      <h2 className="mb-2 flex items-center gap-2 font-heading font-extrabold">
        <span className={cn("size-3 rounded-full", owner.bg)} aria-hidden="true" />
        {title}
      </h2>
      <GridFrame label={title}>
        <div className="grid aspect-square grid-cols-10 grid-rows-10 gap-[3px] rounded-2xl bg-primary/15 p-1 sm:gap-1" onKeyDown={onFire ? keys.onKeyDown : undefined}>
          {Array.from({ length: CELLS }, (_, c) => {
            const mark = marks[c];
            const ship = shipAt.get(c);
            const sunk = ship && state.sunk[seat].includes(ship.name);
            const fireable = Boolean(onFire) && mark === null;
            const label = `${cellName(c)}: ${mark === "hit" ? (sunk ? `hit, ${ship!.name} sunk` : ship ? `hit, ${ship.name}` : "hit") : mark === "miss" ? "miss" : ship ? ship.name : onFire ? "not fired at" : "water"}`;
            return (
              <button
                key={c}
                ref={(el) => {
                  keys.refs.current[c] = el;
                }}
                type="button"
                tabIndex={onFire ? (keys.focus === c ? 0 : -1) : -1}
                aria-label={label}
                aria-disabled={!fireable || undefined}
                onFocus={() => keys.setFocus(c)}
                onClick={() => fireable && onFire!(c)}
                className={cn(
                  "relative flex items-center justify-center rounded-[22%] outline-none transition-[background-color,transform] duration-150 focus-visible:ring-3 focus-visible:ring-ring/60",
                  ship ? cn(owner.bg, sunk ? "opacity-55" : "opacity-90") : "bg-foreground/10",
                  fireable ? "cursor-crosshair hover:bg-primary/25 active:scale-95" : "cursor-default",
                  c === last && "ring-2 ring-foreground/70",
                )}
              >
                {mark === "hit" && <span className="bp-pop size-[62%] rounded-full bg-highlight shadow-[0_0_0_2px_var(--card)]" aria-hidden="true" />}
                {mark === "miss" && <span className="bp-pop size-[28%] rounded-full bg-muted-foreground/55" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </GridFrame>
    </section>
  );
}

/** Hiding the fleet: pick a ship, tap where it starts; tap a placed ship to move it. */
function Placement({ color, disabled, onReady }: { color: string; disabled: boolean; onReady(ships: Ship[]): void }) {
  const [ships, setShips] = useState<Ship[]>([]);
  const [selected, setSelected] = useState<ShipName | null>(FLEET[0].name);
  const [vertical, setVertical] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const keys = useGridKeys();
  const cls = classesFor(color);

  const used = useMemo(() => new Map(ships.flatMap((s) => s.cells.map((c) => [c, s.name] as const))), [ships]);
  const spec = FLEET.find((f) => f.name === selected) ?? null;
  const preview = spec && hover !== null ? shipCells(hover, spec.size, vertical) : null;
  const previewOk = preview !== null && preview.every((c) => !used.has(c));
  const done = ships.length === FLEET.length;
  const nextUnplaced = (list: Ship[]) => FLEET.find((f) => !list.some((s) => s.name === f.name))?.name ?? null;

  function place(cell: number) {
    if (disabled) return;
    const at = used.get(cell);
    if (at) {
      // Pick the ship back up.
      const ship = ships.find((s) => s.name === at)!;
      setShips((list) => list.filter((s) => s.name !== at));
      setSelected(at);
      setVertical(ship.cells.length > 1 && ship.cells[1] - ship.cells[0] === SIZE);
      return;
    }
    if (!spec) return;
    const cells = shipCells(cell, spec.size, vertical);
    if (!cells || cells.some((c) => used.has(c))) return;
    const next = [...ships.filter((s) => s.name !== spec.name), { name: spec.name, cells }];
    setShips(next);
    setSelected(nextUnplaced(next));
  }

  return (
    <div
      className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]"
      onKeyDown={(e) => {
        if (e.key === "r" || e.key === "R") setVertical((v) => !v);
      }}
    >
      <section className="mx-auto w-full max-w-[30rem]">
        <h2 className="mb-2 font-heading font-extrabold">Your fleet</h2>
        <GridFrame label="Your fleet">
          <div className="grid aspect-square grid-cols-10 grid-rows-10 gap-[3px] rounded-2xl bg-primary/15 p-1 sm:gap-1" onKeyDown={keys.onKeyDown} onPointerLeave={() => setHover(null)}>
            {Array.from({ length: CELLS }, (_, c) => {
              const name = used.get(c);
              const inPreview = preview?.includes(c);
              return (
                <button
                  key={c}
                  ref={(el) => {
                    keys.refs.current[c] = el;
                  }}
                  type="button"
                  tabIndex={keys.focus === c ? 0 : -1}
                  disabled={disabled}
                  aria-label={`${cellName(c)}: ${name ?? "water"}`}
                  onFocus={() => {
                    keys.setFocus(c);
                    setHover(c);
                  }}
                  onPointerEnter={() => setHover(c)}
                  onClick={() => place(c)}
                  className={cn(
                    "rounded-[22%] outline-none transition-[background-color] duration-100 focus-visible:ring-3 focus-visible:ring-ring/60 disabled:cursor-default",
                    name ? cn(cls.bg, "opacity-90") : "bg-foreground/10",
                    inPreview && (previewOk ? cn(cls.bg, "opacity-45") : "bg-destructive/35"),
                  )}
                />
              );
            })}
          </div>
        </GridFrame>
      </section>

      <div className="space-y-4">
        <div role="radiogroup" aria-label="Ships" className="space-y-2">
          {FLEET.map((f) => {
            const placed = ships.some((s) => s.name === f.name);
            return (
              <button
                key={f.name}
                type="button"
                role="radio"
                aria-checked={selected === f.name}
                disabled={disabled}
                onClick={() => {
                  setSelected(f.name);
                  setShips((list) => list.filter((s) => s.name !== f.name));
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2 text-left outline-none transition-[border-color,box-shadow] duration-150 hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary aria-checked:shadow-clay"
              >
                <span className="flex w-16 gap-0.5" aria-hidden="true">
                  {Array.from({ length: f.size }, (_, i) => (
                    <span key={i} className={cn("size-3 rounded-sm", placed ? cls.bg : "bg-muted-foreground/30")} />
                  ))}
                </span>
                <span className="flex-1 font-bold">{f.name}</span>
                <span className="text-xs font-bold text-muted-foreground tabular-nums">{f.size}</span>
                {placed && <Check className="size-4 text-primary" aria-label="Placed" />}
              </button>
            );
          })}
        </div>
        <p className="text-sm text-muted-foreground">Pick a ship, then tap the square where it starts. Tap a placed ship to move it.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11" disabled={disabled} onClick={() => setVertical((v) => !v)} aria-pressed={vertical}>
            <RotateCw aria-hidden="true" />
            {vertical ? "Down" : "Across"}
          </Button>
          <Button
            variant="outline"
            className="h-11"
            disabled={disabled}
            onClick={() => {
              setShips(randomFleet());
              setSelected(null);
            }}
          >
            <Shuffle aria-hidden="true" />
            Random Fleet
          </Button>
          <Button
            variant="outline"
            className="h-11"
            disabled={disabled || ships.length === 0}
            onClick={() => {
              setShips([]);
              setSelected(FLEET[0].name);
            }}
          >
            <Trash2 aria-hidden="true" />
            Clear
          </Button>
        </div>
        <Button size="lg" className="w-full" disabled={disabled || !done} onClick={() => onReady(ships)}>
          <Check aria-hidden="true" />
          Ready
        </Button>
      </div>
    </div>
  );
}
