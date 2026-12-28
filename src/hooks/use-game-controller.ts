"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { confettiHex, isPlayerColor } from "@/games/colors";
import type { PlaySetup } from "@/games/setup";
import type { GameDefinition, GameResult, PlayerId } from "@/games/types";
import { countPlay } from "@/lib/count-play";
import { motionReducedNow } from "@/lib/motion";
import { playSound } from "@/lib/sound";
import { newRecordId, type GameRecord } from "@/lib/stats/types";
import { useRecordGame } from "./use-record-game";
import { useSettling } from "./use-settling";

export interface Score {
  /** Wins per seat. */
  wins: number[];
  draws: number;
}

export type SavedTo = "account" | "device" | null;

const BOT_DELAY_MS = [420, 820] as const;

export function celebrate(colors: string[]) {
  if (motionReducedNow()) return;
  void import("canvas-confetti").then(({ default: confetti }) => {
    const palette = [...colors, "#e0468f", "#ffffff"];
    const base = { particleCount: 70, spread: 70, startVelocity: 45, ticks: 180, colors: palette, zIndex: 70 };
    confetti({ ...base, origin: { x: 0.2, y: 0.7 }, angle: 60 });
    confetti({ ...base, origin: { x: 0.8, y: 0.7 }, angle: 120 });
  });
}

/**
 * Runs one game for every mode: applies moves through the engine, plays the
 * bot's turns, keeps the score across rematches, celebrates, and saves each
 * finished game. Online play will reuse this with moves arriving from a room.
 */
export function useGameController<S, M>(game: GameDefinition<S, M>, setup: PlaySetup) {
  const { engine } = game;
  const { players } = setup;
  const record = useRecordGame();

  const [round, setRound] = useState(0);
  const [state, setState] = useState<S>(() => engine.setup(players, { firstSeat: 0, variant: setup.variant }));
  const [score, setScore] = useState<Score>(() => ({ wins: players.map(() => 0), draws: 0 }));
  const [savedTo, setSavedTo] = useState<SavedTo>(null);
  const stateRef = useRef(state);
  const moves = useRef(0);
  const startedAt = useRef(0);

  // While a move is still being shown (pool balls rolling), the game waits.
  const settling = useSettling(game, state);
  const finalResult: GameResult = engine.getResult(state);
  const result: GameResult = settling ? { status: "playing" } : finalResult;
  const currentId = engine.currentPlayer(state);
  const current = players.find((p) => p.id === currentId) ?? null;
  const botTurn = !settling && result.status === "playing" && Boolean(current?.isBot) && Boolean(game.bot);
  const seatOf = useCallback((id: PlayerId) => players.findIndex((p) => p.id === id), [players]);

  const finish = useCallback(
    (final: Exclude<GameResult, { status: "playing" }>) => {
      const winners = final.status === "win" ? final.winners.map(seatOf) : [];
      setScore((s) =>
        final.status === "draw" ? { ...s, draws: s.draws + 1 } : { ...s, wins: s.wins.map((w, i) => (winners.includes(i) ? w + 1 : w)) },
      );
      const humanWon = winners.some((i) => !players[i]?.isBot);
      if (final.status === "draw") playSound("draw");
      else if (humanWon) {
        playSound("win");
        celebrate(winners.map((i) => players[i].color).filter(isPlayerColor).map((c) => confettiHex[c]));
      } else playSound("draw");

      const entry: GameRecord = {
        id: newRecordId(),
        slug: game.meta.slug,
        mode: setup.mode,
        playedAt: Date.now(),
        players: players.map((p) => (p.isBot ? { name: p.name, bot: setup.level } : { name: p.name })),
        me: setup.me,
        result: final.status === "draw" ? { status: "draw" } : { status: "win", winners },
        moves: moves.current,
        durationMs: startedAt.current ? Date.now() - startedAt.current : undefined,
      };
      void record(entry).then(setSavedTo);
    },
    [game.meta.slug, players, record, seatOf, setup.level, setup.me, setup.mode],
  );

  const apply = useCallback(
    (move: M, by: PlayerId) => {
      const prev = stateRef.current;
      if (!engine.isValidMove(prev, move, by)) return false;
      const next = engine.applyMove(prev, move, by);
      if (moves.current === 0) {
        startedAt.current = Date.now();
        countPlay(game.meta.slug);
      }
      moves.current += 1;
      stateRef.current = next;
      setState(next);
      if (engine.getResult(next).status === "playing" || game.settle) playSound(seatOf(by) % 2 === 0 ? "move" : "moveAlt");
      return true;
    },
    [engine, game.meta.slug, game.settle, seatOf],
  );

  // Each finished round counts once, after its last move has played out.
  const finishedRound = useRef(-1);
  useEffect(() => {
    if (settling || finalResult.status === "playing" || finishedRound.current === round) return;
    finishedRound.current = round;
    finish(finalResult);
  }, [finalResult, finish, round, settling]);

  /** A human move from the board. Ignored when it isn't a human's turn. */
  const play = useCallback(
    (move: M) => {
      const by = engine.currentPlayer(stateRef.current);
      const player = players.find((p) => p.id === by);
      if (!by || !player || player.isBot) return false;
      return apply(move, by);
    },
    [apply, engine, players],
  );

  // Bot turns, after a short "thinking" pause.
  useEffect(() => {
    if (!botTurn || !game.bot) return;
    const delay = BOT_DELAY_MS[0] + Math.random() * (BOT_DELAY_MS[1] - BOT_DELAY_MS[0]);
    const timer = window.setTimeout(() => {
      const s = stateRef.current;
      const by = engine.currentPlayer(s);
      if (!by) return;
      apply(game.bot!(s, by, setup.level), by);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [apply, botTurn, engine, game.bot, setup.level, state]);

  /** Start the next round; the first seat rotates so everyone gets to start. */
  const rematch = useCallback(() => {
    const nextRound = round + 1;
    const fresh = engine.setup(players, { firstSeat: nextRound % players.length, variant: setup.variant });
    stateRef.current = fresh;
    moves.current = 0;
    startedAt.current = 0;
    setRound(nextRound);
    setState(fresh);
    setSavedTo(null);
  }, [engine, players, round, setup.variant]);

  return { state, result, current, currentSeat: current ? seatOf(current.id) : -1, botTurn, settling, score, round, savedTo, play, rematch, seatOf };
}
