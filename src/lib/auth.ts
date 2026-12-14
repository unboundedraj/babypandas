import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { headers } from "next/headers";
import { authStatus } from "./auth-status";
import { mongoClient, mongoDb } from "./db";
import { site } from "./site";
import { USERNAME_MAX, USERNAME_MIN, isValidUsername } from "./username";

function createAuth() {
  const status = authStatus();
  return betterAuth({
    appName: "babypandas",
    baseURL: process.env.BETTER_AUTH_URL || site.url,
    secret: process.env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(mongoDb(), { client: mongoClient() }),
    emailAndPassword: {
      enabled: true,
      // Game stats only: keep sign-up light. Passwords are still hashed (scrypt) by the library.
      minPasswordLength: 6,
      autoSignIn: true,
    },
    socialProviders: status.google
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
          },
        }
      : {},
    plugins: [
      username({
        minUsernameLength: USERNAME_MIN,
        maxUsernameLength: USERNAME_MAX,
        usernameValidator: isValidUsername,
      }),
      nextCookies(), // keep last
    ],
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** null when this deployment has no database/secret: the app runs guest-only. */
export const auth: Auth | null = authStatus().enabled ? createAuth() : null;

export type Session = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;

/** The signed-in session for this request, or null (also when sign-in is off). */
export async function getSession(): Promise<Session | null> {
  if (!auth) return null;
  return auth.api.getSession({ headers: await headers() });
}
