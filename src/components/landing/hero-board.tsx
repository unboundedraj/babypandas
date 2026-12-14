import type { CSSProperties } from "react";
import { PandaHead } from "@/components/brand/panda";

/** A finished game, drawn move by move: X takes the centre, forks and wins down the left column. */
const MOVES: { cell: number; mark: "x" | "o" }[] = [
  { cell: 4, mark: "x" },
  { cell: 1, mark: "o" },
  { cell: 0, mark: "x" },
  { cell: 8, mark: "o" },
  { cell: 6, mark: "x" },
  { cell: 2, mark: "o" },
  { cell: 3, mark: "x" },
];
const WIN = [0, 3, 6];
const START = 700;
const STEP = 420;
const END = START + MOVES.length * STEP;

const cellOrigin = (i: number) => ({ x: 6 + (i % 3) * 100, y: 6 + Math.floor(i / 3) * 100 });
const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export function HeroBoard() {
  return (
    <div className="relative mx-auto w-full max-w-[22rem] sm:max-w-sm">
      <PandaHead crop className="bp-peek relative mx-auto -mb-5 w-44 sm:w-52" style={delay(150)} />
      <div className="relative rounded-[2rem] border border-border bg-card p-4 shadow-clay-lift sm:p-5">
        {/* paws over the top edge */}
        <div aria-hidden="true" className="bp-peek absolute -top-3 left-1/2 flex -translate-x-1/2 gap-16" style={delay(150)}>
          <span className="h-6 w-9 rounded-full bg-[oklch(0.21_0.012_265)] dark:ring-2 dark:ring-white/25" />
          <span className="h-6 w-9 rounded-full bg-[oklch(0.21_0.012_265)] dark:ring-2 dark:ring-white/25" />
        </div>
        <svg viewBox="0 0 300 300" className="block w-full" role="img" aria-label="Tic-Tac-Toe board where X wins down the left column">
          {Array.from({ length: 9 }, (_, i) => {
            const { x, y } = cellOrigin(i);
            return <rect key={i} x={x} y={y} width={88} height={88} rx={20} className="fill-muted" />;
          })}
          {WIN.map((i) => {
            const { x, y } = cellOrigin(i);
            return <rect key={`w${i}`} x={x} y={y} width={88} height={88} rx={20} className="bp-fade fill-highlight-soft" style={delay(END)} />;
          })}
          {MOVES.map(({ cell, mark }, n) => {
            const { x, y } = cellOrigin(cell);
            const cx = x + 44;
            const cy = y + 44;
            const style = delay(START + n * STEP);
            return mark === "x" ? (
              <path
                key={cell}
                d={`M${cx - 20} ${cy - 20}l40 40M${cx + 20} ${cy - 20}l-40 40`}
                className="bp-pop stroke-player-1"
                strokeWidth={12}
                strokeLinecap="round"
                style={style}
              />
            ) : (
              <circle key={cell} cx={cx} cy={cy} r={22} fill="none" className="bp-pop stroke-player-2" strokeWidth={11} style={style} />
            );
          })}
          <path
            d="M50 22V278"
            pathLength={1}
            className="bp-draw stroke-highlight"
            strokeWidth={7}
            strokeLinecap="round"
            style={delay(END + 150)}
          />
        </svg>
        <p className="bp-fade mt-3 flex items-center justify-center gap-2 text-sm font-bold" style={delay(END + 400)} aria-hidden="true">
          <span className="size-2.5 rounded-full bg-player-1" />
          X wins in 7 moves
        </p>
      </div>
    </div>
  );
}
