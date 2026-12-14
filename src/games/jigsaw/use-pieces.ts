"use client";

import { useEffect, useState } from "react";
import { createPuzzle, type PieceCount } from "./engine";
import { cutPieces, loadPicture } from "./render";

/**
 * Piece images for a picture and puzzle shape (pieces + seed). Shapes depend
 * only on those, so every player with the same seed gets identical pieces.
 */
export function usePieces(source: string | null | undefined, pieces: PieceCount, seed: number) {
  const [result, setResult] = useState<{ key: string; urls: string[] } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = `${source?.slice(0, 64)}|${pieces}|${seed}`;

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    let made: string[] = [];
    loadPicture(source)
      .then((canvas) => cutPieces(canvas, createPuzzle(pieces, seed)))
      .then((urls) => {
        made = urls;
        if (cancelled) urls.forEach((u) => URL.revokeObjectURL(u));
        else setResult({ key, urls });
      })
      .catch(() => !cancelled && setFailedKey(key));
    return () => {
      cancelled = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [source, pieces, seed, key]);

  return { urls: result?.key === key ? result.urls : null, failed: failedKey === key };
}
