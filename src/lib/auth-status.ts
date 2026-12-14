/** Which sign-in features this deployment has keys for. Server-only (reads secrets' presence, never values). */
export function authStatus() {
  const enabled = Boolean(process.env.MONGODB_URI && process.env.BETTER_AUTH_SECRET);
  return {
    enabled,
    google: enabled && Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  };
}
