"use client";

import { usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Same-origin client: talks to /api/auth on this site. */
export const authClient = createAuthClient({
  plugins: [usernameClient()],
});

export const { useSession, signIn, signUp, signOut } = authClient;

/** What to call a signed-in player. */
export function displayName(user: { username?: string | null; displayUsername?: string | null; name?: string | null; email?: string | null }) {
  return user.displayUsername || user.username || user.name || user.email?.split("@")[0] || "Player";
}
