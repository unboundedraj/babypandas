/** Username rules, shared by the server plugin and the forms. */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

const PATTERN = /^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*$/;

export function usernameProblem(value: string): string | null {
  const name = value.trim();
  if (name.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (name.length > USERNAME_MAX) return `Use at most ${USERNAME_MAX} characters.`;
  if (!PATTERN.test(name)) return "Use letters, numbers, underscores and single dots (not at the start or end).";
  return null;
}

export const isValidUsername = (value: string) => usernameProblem(value) === null;

/** A starting suggestion from a display name or email: "Ana Lopez" → "ana_lopez". */
export function suggestUsername(source: string): string {
  const base = source
    .split("@")[0]
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, USERNAME_MAX);
  return base.length >= USERNAME_MIN ? base : `${base || "panda"}${"123".slice(0, USERNAME_MIN - base.length || 3)}`;
}
