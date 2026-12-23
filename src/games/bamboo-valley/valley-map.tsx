"use client";

import { cn } from "@/lib/utils";
import { classesFor } from "@/games/colors";
import type { Player } from "../types";
import { graphOf, type BvState, type Res, type Terrain } from "./engine";

/** One map unit: a hex side is 10. */
const S = 10;
const X = (x: number) => x * 0.8660254 * S;
const Y = (y: number) => y * 0.5 * S;

export type Pick = { kind: "vert"; ids: number[] } | { kind: "edge"; ids: number[] } | { kind: "hex"; ids: number[] } | null;

const TERRAIN_FILL: Record<Terrain, string> = {
  bamboo: "fill-[var(--bv-bamboo)]",
  clay: "fill-[var(--bv-clay)]",
  tea: "fill-[var(--bv-tea)]",
  rice: "fill-[var(--bv-rice)]",
  stone: "fill-[var(--bv-stone)]",
  desert: "fill-[var(--bv-desert)]",
};
export const RES_NAME: Record<Res, string> = { bamboo: "Bamboo", clay: "Clay", tea: "Tea", rice: "Rice", stone: "Stone" };
const HARBOR_LABEL: Record<Res | "any", string> = { any: "3:1", bamboo: "2:1", clay: "2:1", tea: "2:1", rice: "2:1", stone: "2:1" };

/** The valley: tiles, numbers, harbours, paths and buildings, with tappable spots for the current action. */
export function ValleyMap({ state, players, pick, onPick, label }: { state: BvState; players: Player[]; pick: Pick; onPick(id: number): void; label(id: number): string }) {
  const g = graphOf(state);
  const xs = g.verts.map((v) => X(v.x));
  const ys = g.verts.map((v) => Y(v.y));
  const pad = 9;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const w = Math.max(...xs) - minX + pad;
  const h = Math.max(...ys) - minY + pad;
  const colorOf = (seat: number) => classesFor(players[seat]?.color ?? "player-1");
  const vx = (v: number) => X(g.verts[v].x);
  const vy = (v: number) => Y(g.verts[v].y);
  const cx = (minX + w / 2) as number;
  const cy = (minY + h / 2) as number;

  return (
    <svg viewBox={`${minX} ${minY} ${w} ${h}`} className="mx-auto block max-h-[calc(100svh-9rem)] w-full max-w-[40rem] touch-manipulation select-none" role="group" aria-label="The valley">
      <rect x={minX} y={minY} width={w} height={h} rx="8" className="fill-[var(--bv-sea)]" />
      {/* Harbours: a dock reaching out from the coast. */}
      {state.harbors.map((hb, i) => {
        const [a, b] = g.edges[hb.edge];
        const mx = (vx(a) + vx(b)) / 2;
        const my = (vy(a) + vy(b)) / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const l = Math.hypot(dx, dy) || 1;
        const px = mx + (dx / l) * 6;
        const py = my + (dy / l) * 6;
        return (
          <g key={i} aria-hidden="true">
            <path d={`M${vx(a)} ${vy(a)}L${px} ${py}L${vx(b)} ${vy(b)}`} strokeWidth="0.9" strokeDasharray="1 0.8" className="fill-none stroke-[var(--bv-dock)]" />
            <circle cx={px} cy={py} r="3.2" className={hb.kind === "any" ? "fill-[var(--bv-port)]" : TERRAIN_FILL[hb.kind]} strokeWidth="0.5" stroke="var(--bv-dock)" />
            <text x={px} y={py + 1} fontSize="2.5" fontWeight="900" textAnchor="middle" className="fill-[var(--bv-ink)]">
              {HARBOR_LABEL[hb.kind]}
            </text>
          </g>
        );
      })}
      {/* Tiles. */}
      {g.hexes.map((hx, i) => {
        const hex = state.hexes[i];
        const pts = g.hexVerts[i].map((v) => `${vx(v)},${vy(v)}`).join(" ");
        const x = X(hx.x);
        const y = Y(hx.y);
        const hot = hex.num === 6 || hex.num === 8;
        return (
          <g key={i}>
            <polygon points={pts} strokeWidth="0.6" strokeLinejoin="round" className={cn(TERRAIN_FILL[hex.terrain], "stroke-[var(--bv-edge)]")} />
            <TerrainMark terrain={hex.terrain} x={x} y={y - 4.4} />
            {hex.num > 0 && (
              <g aria-hidden="true">
                <circle cx={x} cy={y + 1.6} r="3.3" strokeWidth="0.4" className="fill-[var(--bv-token)] stroke-[var(--bv-edge)]" />
                <text x={x} y={y + 2.6} fontSize={hex.num >= 10 ? 2.8 : 3.1} fontWeight="900" textAnchor="middle" className={hot ? "fill-[var(--bv-hot)]" : "fill-[var(--bv-ink)]"}>
                  {hex.num}
                </text>
                {/* Dots: how likely the number is. */}
                {Array.from({ length: 6 - Math.abs(7 - hex.num) }, (_, k) => (
                  <circle key={k} cx={x + (k - (5 - Math.abs(7 - hex.num)) / 2) * 0.75} cy={y + 3.85} r="0.26" className={hot ? "fill-[var(--bv-hot)]" : "fill-[var(--bv-ink)]"} />
                ))}
              </g>
            )}
            {i === state.raccoon && <Raccoon x={x} y={y + (hex.num ? -0.6 : 1)} />}
          </g>
        );
      })}
      {/* Paths. */}
      {state.paths.map((seat, e) => {
        if (seat < 0) return null;
        const [a, b] = g.edges[e];
        const ax = vx(a) + (vx(b) - vx(a)) * 0.16;
        const ay = vy(a) + (vy(b) - vy(a)) * 0.16;
        const bx = vx(b) + (vx(a) - vx(b)) * 0.16;
        const by = vy(b) + (vy(a) - vy(b)) * 0.16;
        return (
          <g key={e} strokeLinecap="round">
            <line x1={ax} y1={ay} x2={bx} y2={by} strokeWidth="2.1" className="stroke-[var(--bv-ink)]" />
            <line x1={ax} y1={ay} x2={bx} y2={by} strokeWidth="1.3" className={colorOf(seat).stroke} />
          </g>
        );
      })}
      {/* Huts and pagodas. */}
      {state.buildings.map((b) => (
        <g key={b.v} transform={`translate(${vx(b.v)} ${vy(b.v)})`} strokeWidth="0.45" strokeLinejoin="round" className={cn(colorOf(b.seat).fill, "stroke-[var(--bv-ink)]")}>
          {b.pagoda ? (
            <>
              <path d="M-3.4 -0.2L0 -2.4L3.4 -0.2Z" />
              <rect x="-2.2" y="-0.2" width="4.4" height="2.8" />
              <path d="M-2.6 -2.4L0 -4.6L2.6 -2.4Z" />
              <rect x="-1.4" y="-2.5" width="2.8" height="0.6" className="fill-[var(--bv-token)]" />
            </>
          ) : (
            <path d="M-2.2 2.1V-0.4L0 -2.4L2.2 -0.4V2.1Z" />
          )}
        </g>
      ))}
      {/* Spots to tap for the current action. */}
      {pick?.kind === "hex" &&
        pick.ids.map((i) => (
          <g key={i} role="button" tabIndex={0} aria-label={label(i)} onClick={() => onPick(i)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(i))} className="group cursor-pointer outline-none">
            <polygon points={g.hexVerts[i].map((v) => `${vx(v)},${vy(v)}`).join(" ")} strokeWidth="1" strokeDasharray="1.4 1" className="fill-[var(--bv-pick)]/0 stroke-[var(--bv-pick)] group-hover:fill-[var(--bv-pick)]/25 group-focus-visible:fill-[var(--bv-pick)]/40" />
          </g>
        ))}
      {pick?.kind === "edge" &&
        pick.ids.map((e) => {
          const [a, b] = g.edges[e];
          return (
            <g key={e} role="button" tabIndex={0} aria-label={label(e)} onClick={() => onPick(e)} onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), onPick(e))} className="group cursor-pointer outline-none">
              <line x1={vx(a)} y1={vy(a)} x2={vx(b)} y2={vy(b)} strokeWidth="4.5" stroke="transparent" />
              <line x1={vx(a)} y1={vy(a)} x2={vx(b)} y2={vy(b)} strokeWidth="1.1" strokeLinecap="round" strokeDasharray="1.2 1" className="stroke-[var(--bv-pick)] group-hover:[stroke-dasharray:none] group-focus-visible:[stroke-dasharray:none] group-focus-visible:[stroke-width:2]" />
            </g>
          );
        })}
      {pick?.kind === "vert" &&
        pick.ids.map((v) => (
          <g key={v} role="button" tabIndex={0} aria-label={label(v)} onClick={() => onPick(v)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(v))} className="group cursor-pointer outline-none">
            <circle cx={vx(v)} cy={vy(v)} r="3.6" fill="transparent" />
            <circle cx={vx(v)} cy={vy(v)} r="1.6" strokeWidth="0.6" className="fill-[var(--bv-token)] stroke-[var(--bv-pick)] group-hover:[r:2.3] group-focus-visible:fill-[var(--bv-pick)]" />
          </g>
        ))}
    </svg>
  );
}

function Raccoon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-label="The raccoon" role="img">
      <circle cx="-2.3" cy="-2.2" r="1.3" className="fill-[var(--bv-raccoon)]" />
      <circle cx="2.3" cy="-2.2" r="1.3" className="fill-[var(--bv-raccoon)]" />
      <ellipse cx="0" cy="0" rx="3.3" ry="2.8" strokeWidth="0.35" className="fill-[var(--bv-raccoon)] stroke-[var(--bv-ink)]" />
      <path d="M-3 -0.3Q0 -1.4 3 -0.3Q2.6 1 0 0.4Q-2.6 1 -3 -0.3Z" className="fill-[var(--bv-ink)]" />
      <circle cx="-1.2" cy="-0.35" r="0.42" className="fill-[var(--bv-token)]" />
      <circle cx="1.2" cy="-0.35" r="0.42" className="fill-[var(--bv-token)]" />
      <ellipse cx="0" cy="1.5" rx="0.9" ry="0.6" className="fill-[var(--bv-token)]" />
      <circle cx="0" cy="1.3" r="0.35" className="fill-[var(--bv-ink)]" />
    </g>
  );
}

/** A little picture on each tile. */
function TerrainMark({ terrain, x, y }: { terrain: Terrain; x: number; y: number }) {
  const ink = "stroke-[var(--bv-mark)]";
  return (
    <g transform={`translate(${x} ${y})`} strokeWidth="0.55" strokeLinecap="round" className={cn("fill-none", ink)} aria-hidden="true">
      {terrain === "bamboo" && (
        <>
          <path d="M-1.6 2V-2.4M0 2V-3M1.6 2V-2M-1.6 -0.4H-1.6M0 -0.8H0" />
          <path d="M-2.2 0.2H-1M-0.6 -0.6H0.6M1 0.4H2.2" />
          <path d="M1.6 -2Q3 -3 3.4 -2" />
        </>
      )}
      {terrain === "clay" && <path d="M-2.6 1.6H2.6M-2.6 0H2.6M-2.6 -1.6H2.6M-0.6 1.6V0M1.4 0V-1.6M-1.6 0V-1.6" />}
      {terrain === "tea" && <path d="M0 2Q-3 0 0 -2.6Q3 0 0 2ZM0 2V-2" />}
      {terrain === "rice" && <path d="M0 2.2V-2.4M0 -1.6L-1.4 -2.6M0 -0.4L-1.4 -1.4M0 -1.6L1.4 -2.6M0 -0.4L1.4 -1.4" />}
      {terrain === "stone" && <path d="M-2.8 1.8L-1 -1.8L0.4 0.4L1.4 -1L2.8 1.8Z" />}
      {terrain === "desert" && <path d="M-2.6 1.4Q-1.3 0.4 0 1.4T2.6 1.4M-1.6 -0.6Q-0.6 -1.4 0.6 -0.6" />}
    </g>
  );
}
