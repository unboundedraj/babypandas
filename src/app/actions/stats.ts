"use server";

import { getSession } from "@/lib/auth";
import { saveGameRecords } from "@/lib/stats/server";
import { parseGameRecord, type GameRecord } from "@/lib/stats/types";

const MAX_PER_CALL = 200;

export type SaveResult = { ok: true; saved: number } | { ok: false; reason: "signed-out" | "invalid" | "error" };

/** Save finished games to the signed-in player's account (also used to import a guest's history). */
export async function saveGames(input: unknown): Promise<SaveResult> {
  const session = await getSession();
  if (!session) return { ok: false, reason: "signed-out" };
  if (!Array.isArray(input) || input.length > MAX_PER_CALL) return { ok: false, reason: "invalid" };
  const records: GameRecord[] = [];
  for (const raw of input) {
    const record = parseGameRecord(raw);
    if (!record) return { ok: false, reason: "invalid" };
    records.push(record);
  }
  try {
    return { ok: true, saved: await saveGameRecords(session.user.id, records) };
  } catch (error) {
    console.error("saveGames failed", error);
    return { ok: false, reason: "error" };
  }
}
