import { ROOM_CODE_ALPHABET, isRoomCode } from "@/games/jigsaw/room";

/** A 5-character room code without look-alike letters (no O/0, I/1/L). */
export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes, (b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join("");
}

/** Clean up what someone typed ("abc de" → "ABCDE"); null if it isn't a code. */
export function normaliseRoomCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return isRoomCode(code) ? code : null;
}
