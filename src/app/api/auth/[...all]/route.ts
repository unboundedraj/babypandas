import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Guest-only mode (no database configured): report "no session" quietly, refuse everything else.
const offGet = () => Response.json(null);
const offPost = () => Response.json({ error: "Sign-in is not set up on this server." }, { status: 503 });

const handlers = auth ? toNextJsHandler(auth) : { GET: offGet, POST: offPost };

export const { GET, POST } = handlers;
