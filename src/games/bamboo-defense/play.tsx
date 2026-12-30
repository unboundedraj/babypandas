"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bell, Bomb, Coins, Crosshair, FastForward, Heart, Lamp, Play, RotateCcw, Trash2, TrendingUp } from "lucide-react";
import { ArcadeHeader, MenuOverlay, Overlay, PausedOverlay, Stat, soloRecord, type ArcadePhase } from "@/components/game/arcade-ui";
import { useFullscreen } from "@/components/game/fullscreen";
import { Button, buttonVariants } from "@/components/ui/button";
import { celebrate } from "@/hooks/use-game-controller";
import { useRecordGame } from "@/hooks/use-record-game";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { displayName, useSession } from "@/lib/auth-client";
import { motionReducedNow } from "@/lib/motion";
import { settings } from "@/lib/settings";
import { playSound } from "@/lib/sound";
import { newRecordId } from "@/lib/stats/types";
import { cn } from "@/lib/utils";
import { COLS, MAPS, ROWS, STEP, TOWERS, WAVES, build, canBuild, newGame, sell, sellValue, sendWave, starsFor, step, upgrade, upgradeCost, type DefenseEvent, type State, type Tower, type TowerKind } from "./engine";
import { Effects, Renderer, readPalette, soundFor, type Palette } from "./render";

export const SLUG = "bamboo-defense";
export const starKey = (map: number) => `${SLUG}-${map}`;
const KINDS: TowerKind[] = ["archer", "mortar", "frost", "gong"];
const ICONS: Record<TowerKind, typeof Crosshair> = { archer: Crosshair, mortar: Bomb, frost: Lamp, gong: Bell };
const BLURB: Record<TowerKind, string> = {
  archer: "Quick shots at one pest",
  mortar: "Blasts a group; can't hit crows",
  frost: "Slows everything nearby",
  gong: "Lightning jumps between pests",
};
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

interface Hud {
  coins: number;
  lives: number;
  wave: number;
  building: boolean;
  towers: Tower[];
  sig: string;
}
const hudOf = (s: State): Hud => ({
  coins: s.coins,
  lives: s.lives,
  wave: s.wave,
  building: s.phase === "build",
  towers: s.towers.map((t) => ({ ...t })),
  sig: `${s.coins}|${s.lives}|${s.wave}|${s.phase}|${s.towers.map((t) => `${t.id}:${t.level}`).join(",")}`,
});

export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn("tracking-tight", className)} aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < n ? "text-[var(--bd-gold)]" : "text-muted-foreground/40"} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

export function BambooDefensePlay() {
  const params = useSearchParams();
  const n = Number(params.get("map"));
  const map = Number.isInteger(n) && n >= 1 && n <= MAPS.length ? n - 1 : 0;
  const record = useRecordGame();
  const { data: session } = useSession();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const stateRef = useRef<State>(newGame(map));
  const phaseRef = useRef<ArcadePhase>("menu");
  const selRef = useRef<{ x: number; y: number } | null>(null);
  const fastRef = useRef(false);
  const startedAt = useRef(0);
  const [phase, setPhase] = useState<ArcadePhase>("menu");
  const [sel, setSel] = useState<{ x: number; y: number } | null>(null);
  const [fast, setFast] = useState(false);
  const [hud, setHud] = useState<Hud>({ coins: 0, lives: 0, wave: 0, building: true, towers: [], sig: "" });
  const [result, setResult] = useState<{ won: boolean; lives: number; wave: number; stars: number; kills: number } | null>(null);
  const { ref: fullRef, ...fs } = useFullscreen();
  useWakeLock(phase === "playing");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    selRef.current = sel;
  }, [sel]);
  useEffect(() => {
    fastRef.current = fast;
  }, [fast]);
  useEffect(() => {
    if (process.env.NODE_ENV === "development") (window as unknown as { __bambooDefense?: () => State }).__bambooDefense = () => stateRef.current;
  }, []);

  const refresh = useCallback(() => setHud(hudOf(stateRef.current)), []);

  const start = useCallback(() => {
    stateRef.current = newGame(map, Math.floor(Math.random() * 2 ** 31));
    startedAt.current = Date.now();
    setResult(null);
    setSel(null);
    setFast(false);
    setPhase("playing");
    refresh();
  }, [map, refresh]);
  const togglePause = useCallback(() => setPhase((p) => (p === "playing" ? "paused" : p === "paused" ? "playing" : p)), []);

  const finish = useCallback(
    (s: State) => {
      const won = s.phase === "won";
      const stars = won ? starsFor(s.lives) : 0;
      if (stars > (settings.bestScores.get()[starKey(map)] ?? 0)) settings.bestScores.set((all) => ({ ...all, [starKey(map)]: stars }));
      const me = session?.user ? displayName(session.user) : (settings.playerNames.get()[0] ?? "You");
      void record({ id: newRecordId(), ...soloRecord(SLUG, me, startedAt.current, `${MAPS[map].name} · ${won ? `saved, ${stars} ${stars === 1 ? "star" : "stars"}` : `fell on wave ${s.wave}`}`) });
      if (won) celebrate(["#7fb24a", "#f2c14e"]);
      setResult({ won, lives: s.lives, wave: s.wave, stars, kills: s.kills });
      setPhase("over");
    },
    [map, record, session],
  );
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  const act = useCallback(
    (fn: (s: State) => boolean) => {
      if (phaseRef.current !== "playing") return false;
      const ok = fn(stateRef.current);
      if (!ok) playSound("bonk");
      refresh();
      return ok;
    },
    [refresh],
  );
  const doBuild = useCallback(
    (kind: TowerKind) => {
      const c = selRef.current;
      if (c) act((s) => build(s, kind, c.x, c.y));
    },
    [act],
  );
  const doUpgrade = useCallback(() => {
    const c = selRef.current;
    const t = c && stateRef.current.towers.find((x) => x.x === c.x && x.y === c.y);
    if (t) act((s) => upgrade(s, t.id));
  }, [act]);
  const doSell = useCallback(() => {
    const c = selRef.current;
    const t = c && stateRef.current.towers.find((x) => x.x === c.x && x.y === c.y);
    if (t) act((s) => sell(s, t.id));
  }, [act]);
  const doSend = useCallback(() => act(sendWave), [act]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const playing = phaseRef.current === "playing";
      if ((e.code === "KeyP" || e.code === "Escape") && (playing || phaseRef.current === "paused")) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (!playing) return;
      const c = selRef.current ?? { x: 0, y: 0 };
      const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (e.code in moves) {
        e.preventDefault();
        const [dx, dy] = moves[e.code];
        setSel(selRef.current ? { x: Math.max(0, Math.min(COLS - 1, c.x + dx)), y: Math.max(0, Math.min(ROWS - 1, c.y + dy)) } : { x: 0, y: 0 });
      } else if (/^Digit[1-4]$/.test(e.code)) {
        e.preventDefault();
        doBuild(KINDS[Number(e.code.slice(5)) - 1]);
      } else if (e.code === "KeyU") doUpgrade();
      else if (e.code === "KeyS" || e.code === "Delete") doSell();
      else if (e.code === "Space" || e.code === "KeyN" || e.code === "Enter") {
        e.preventDefault();
        doSend();
      } else if (e.code === "KeyX") setFast((f) => !f);
    };
    const vis = () => document.hidden && setPhase((p) => (p === "playing" ? "paused" : p));
    window.addEventListener("keydown", kd);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", kd);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [doBuild, doSell, doSend, doUpgrade, togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new Renderer(canvas);
    rendererRef.current = renderer;
    const fx = new Effects();
    let palette: Palette = readPalette();
    const fit = () => renderer.resize(canvas.clientWidth || 320);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const theme = new MutationObserver(() => (palette = readPalette()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let hudAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const playing = phaseRef.current === "playing";
      if (playing) {
        acc += dt * (fastRef.current ? 2 : 1);
        let k = 0;
        while (acc >= STEP && k < 16) {
          step(s);
          acc -= STEP;
          k++;
        }
        if (k === 16) acc = 0;
      } else acc = 0;
      const events: DefenseEvent[] = s.events;
      s.events = [];
      if (events.length) {
        fx.consume(events, !motionReducedNow());
        let shots = 0;
        for (const e of events) {
          if (e.type === "shoot" && ++shots > 2) continue;
          const name = soundFor(e);
          if (name) playSound(name);
          if ((e.type === "won" || e.type === "lost") && phaseRef.current === "playing") {
            phaseRef.current = "over";
            window.setTimeout(() => finishRef.current(s), 600);
          }
        }
      }
      fx.update(playing ? dt : 0);
      const c = selRef.current;
      const t = c && s.towers.find((x) => x.x === c.x && x.y === c.y);
      const selView = c ? { x: c.x, y: c.y, range: t ? TOWERS[t.kind].levels[t.level].range : null, ok: !!t || canBuild(s, c.x, c.y) } : null;
      renderer.draw(s, fx, palette, now / 1000, playing && !motionReducedNow(), playing ? selView : null);
      if (now - hudAt > 120) {
        hudAt = now;
        const next = hudOf(s);
        setHud((o) => (o.sig === next.sig ? o : next));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      theme.disconnect();
    };
  }, []);

  const onTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== "playing") return;
    const r = e.currentTarget.getBoundingClientRect();
    const tile = rendererRef.current!.tileAt(e.clientX - r.left, e.clientY - r.top, r.width);
    if (tile.x < 0 || tile.y < 0 || tile.x >= COLS || tile.y >= ROWS) return;
    setSel((o) => (o && o.x === tile.x && o.y === tile.y ? null : tile));
    playSound("tap");
  };

  const selTower = sel ? hud.towers.find((t) => t.x === sel.x && t.y === sel.y) : undefined;
  const buildable = sel && !selTower ? canBuild({ map, towers: hud.towers } as State, sel.x, sel.y) : false;
  const up = selTower ? upgradeCost(selTower) : null;

  return (
    <div ref={fullRef} className={cn("mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7", fs.active && "flex h-full max-w-none flex-col items-center justify-center overflow-auto bg-background")}>
      <div className={cn("mx-auto w-full", fs.active ? "max-w-[calc((100svh-13rem)*1.6)]" : "max-w-[min(52rem,calc((100svh-16rem)*1.6))]")}>
        <ArcadeHeader slug={SLUG} name="Bamboo Defense" phase={phase} onTogglePause={togglePause} fs={fs}>
          <Stat label="Wave" value={`${hud.wave}/${WAVES}`} big />
          <Stat label="Lives" value={String(hud.lives)} />
          <Stat label="Coins" value={String(hud.coins)} />
        </ArcadeHeader>
        <p className="sr-only" aria-live="polite">
          {phase === "over" && result ? (result.won ? `The grove is saved with ${result.lives} lives.` : `The grove fell on wave ${result.wave}.`) : `Wave ${hud.wave} of ${WAVES}. ${hud.lives} lives, ${hud.coins} coins.`}
        </p>
        <div className="relative overflow-hidden rounded-3xl border border-border bg-[var(--bd-grass)] shadow-clay">
          <canvas ref={canvasRef} role="img" aria-label={`Bamboo Defense map: ${MAPS[map].name}`} className="block aspect-[8/5] w-full touch-none select-none" onPointerDown={onTap} />
          {phase === "menu" && <MenuOverlay title="Bamboo Defense" text={`${MAPS[map].name}. Tap the grass beside the path to build towers, then send the waves. Keep the pests away from the pandas' bamboo for ${WAVES} waves.`} onStart={start} />}
          {phase === "paused" && <PausedOverlay onResume={togglePause} />}
          {phase === "over" && result && (
            <Overlay>
              <p className="bp-pixel text-sm text-muted-foreground">{result.won ? `${MAPS[map].name} saved` : `The grove fell on wave ${result.wave}`}</p>
              {result.won ? <Stars n={result.stars} className="text-5xl" /> : <p className="bp-display text-5xl">So close</p>}
              <p className="text-muted-foreground">
                {result.kills} pests stopped · {result.lives} {result.lives === 1 ? "life" : "lives"} left
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {result.won && map < MAPS.length - 1 && (
                  <Link href={`/play/${SLUG}?map=${map + 2}`} className={buttonVariants({ size: "lg" })}>
                    Next Map
                  </Link>
                )}
                <Button size="lg" variant={result.won && map < MAPS.length - 1 ? "outline" : "default"} onClick={start} autoFocus>
                  <RotateCcw aria-hidden="true" />
                  Play Again
                </Button>
                <Link href={`/games/${SLUG}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  All Maps
                </Link>
              </div>
            </Overlay>
          )}
        </div>

        {/* Command bar: send a wave, speed, and what to do with the picked tile. */}
        <div className="mt-3 flex flex-wrap items-stretch gap-2">
          <Button size="lg" onClick={doSend} disabled={phase !== "playing" || !hud.building || hud.wave >= WAVES}>
            <Play aria-hidden="true" />
            {hud.building ? `Send Wave ${hud.wave + 1}` : `Wave ${hud.wave} Coming`}
          </Button>
          <Button size="lg" variant={fast ? "default" : "outline"} aria-pressed={fast} onClick={() => setFast((f) => !f)} disabled={phase !== "playing"}>
            <FastForward aria-hidden="true" />
            Speed ×2
          </Button>
          <p className="ml-auto flex items-center gap-3 text-sm font-bold">
            <span className="inline-flex items-center gap-1">
              <Heart className="size-4 text-[var(--bd-red)]" aria-hidden="true" />
              {hud.lives}
            </span>
            <span className="inline-flex items-center gap-1">
              <Coins className="size-4 text-[var(--bd-gold)]" aria-hidden="true" />
              {hud.coins}
            </span>
          </p>
        </div>
        <div className="mt-2 min-h-24 rounded-2xl border border-border bg-card p-3 shadow-clay">
          {phase !== "playing" || !sel ? (
            <p className="text-sm text-muted-foreground">Tap a grass tile on the map to build there, or a tower to upgrade or sell it.</p>
          ) : selTower ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="mr-auto">
                <p className="font-black">
                  {TOWERS[selTower.kind].name} · level {selTower.level + 1}
                </p>
                <p className="text-sm text-muted-foreground">{BLURB[selTower.kind]}</p>
              </div>
              <Button onClick={doUpgrade} disabled={up === null || hud.coins < up}>
                <TrendingUp aria-hidden="true" />
                {up === null ? "Fully Upgraded" : `Upgrade · ${up}`}
              </Button>
              <Button variant="outline" onClick={doSell}>
                <Trash2 aria-hidden="true" />
                Sell · {sellValue(selTower)}
              </Button>
            </div>
          ) : buildable ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {KINDS.map((k, i) => {
                const Icon = ICONS[k];
                const cost = TOWERS[k].levels[0].cost;
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={hud.coins < cost}
                    onClick={() => doBuild(k)}
                    className="flex min-h-14 items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-left outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-45 disabled:hover:translate-y-0"
                  >
                    <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-sm font-black leading-tight">{TOWERS[k].name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {cost} coins · key {i + 1}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing can be built on the path or on rocks and ponds.</p>
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          <span className="pointer-coarse:hidden">Click a tile or use the arrow keys · 1–4 build · U upgrade · S sell · Space sends the wave · X speed · P pause</span>
          <span className="hidden pointer-coarse:inline">Tap a tile to build or pick a tower, then send the wave</span>
        </p>
      </div>
    </div>
  );
}
