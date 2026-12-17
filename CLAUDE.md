@AGENTS.md

# babypandas

Free, no-signup multiplayer web games for 2, 3 and 4+ players. Players type names in a short form and play. Games are added **one at a time**; a full UI polish of the whole app comes later.

## Hard rules
- **Everything must be free.** Only free tiers, open-source libraries, CC0/MIT assets. No paid services or paid fonts. If anything might cost money or need a credit card, **stop and ask the user first**.
- Confirm with the user before anything that touches an account, API key or billing.
- **Accounts are optional.** Guests can play everything; never gate a game behind sign-in. Guests' settings, names and finished games (`settings.history`) live in `localStorage`. Signed-in players' finished games go to MongoDB.
- Database: MongoDB Atlas M0 (free), used only for accounts and game history. Setup steps for the user are in `docs/setup-accounts.md`.
- Work in phases. **Stop after each phase**, summarize, and wait for the go-ahead. Ask when a decision is the user's to make. Ask before big design or architecture changes.
- Commit at the end of each phase with clear messages (conventional style, e.g. `feat: ...`, `chore: ...`). Remote: `origin` = https://github.com/unboundedraj/babypandas (branch `main`).
- English only.

## Stack
- Next.js 16 (App Router, TypeScript, `src/`, `@/*` alias). **Read `node_modules/next/dist/docs/` before using Next APIs** (see AGENTS.md).
- Tailwind CSS v4, shadcn/ui (style `base-nova`, built on `@base-ui/react`, not Radix; `cn` comes from the `cn` package via `@/lib/utils`).
- `next-themes`, `motion` (Framer Motion), `lucide-react`, `canvas-confetti`, `sonner`.
- Tests: Vitest (`npm test`, config `vitest.config.mts`). Type check: `npm run typecheck`. Lint: `npm run lint`.
- `next.config.ts` has `cacheComponents` on: request data (`params`, `searchParams`, `cookies`) must sit inside `<Suspense>`. A page must not `await params` at its top level: render `<Suspense fallback>` and await inside a child (see `/games/[slug]`, `/play/[slug]`), or the dev server reports "URL data … accessed outside of Suspense"; `Date.now()`/random values need `"use cache"` or `connection()`. Read `node_modules/next/dist/docs/app/getting-started/caching.md`.
- shadcn components are Base UI: compose with the `render` prop (`<DropdownMenuTrigger render={<Button … />} />`), not `asChild`. Style a `<Link>` as a button with `buttonVariants()`.
- Hosting: Vercel Hobby (free). Package manager: npm.

## Theme and design
- Light ("panda white") and dark ("panda black"); defaults to the system setting (`next-themes`, class attribute) with a header toggle.
- **All colours are CSS variables in `src/app/globals.css`** (shadcn tokens). Don't hard-code colours in components.
  - `primary` = **blue**: main buttons and actions; Player 1.
  - `highlight` (+ `highlight-soft`) = **pink**: highlights and celebrations; Player 2.
  - `player-1..4` = blue, pink, mint, amber (Tailwind: `bg-player-3`, `text-player-4`, …).
  - Contrast was checked to WCAG AA in both modes; recheck after changing colours.
- **Landing page (inspired by digitalpanda.com, not copied):** `src/app/page.tsx` = `Hero` (giant "baby" + eye-tracking `HeroPanda` + "pandas" wordmark; it hides the header wordmark while visible via `html[data-hero-mark]` + `.bp-header-mark`, and fades on scroll; ends with the **panda play zone**, `src/components/landing/play-zone/`: 2D SVG pandas (`PandaFigure`, poses stand/sit/sleep, player-colour scarves) on a floor strip. Roamers wander via a small rAF loop that writes transforms and `data-state` (walk/idle/wave/jump; CSS in globals.css under "Panda play zone"), hop on tap, and pause off-screen. A pair plays Tic-Tac-Toe at a table, one panda sleeps, and the die rolls on tap. Still under reduced motion.) → `HowItWorks` (3 step cards, `#how-it-works`) → `PixelBand` (scroll-driven pixels building into the dark section) → `Statement` (dark `bg-foreground`; lines wipe from pixel type to serif, then dissolve out) → `FeaturedCoverflow` (pinned 3D coverflow on `lg`; swipe row on smaller screens) → `WaysToPlay` (tag pills drop into piles). `PixelDissolve` (`src/components/landing/pixel-dissolve.tsx`) is the shared canvas pixel effect.
- **Motion has one switch:** `<html data-reduce-motion>`, set before first paint by `motionBootScript` (a `next/script` with `strategy="beforeInteractive"` in the root layout; never a raw `<script>` tag, which React warns about) and kept in step by `MotionSync`, from **Settings → Animations** (`settings.motion`: On (the default, so animations play even where the device asks for less motion), Auto = follow the device's `prefers-reduced-motion`, Off; `src/lib/motion.ts`). CSS uses `html[data-reduce-motion] …` (never `@media (prefers-reduced-motion)`); Tailwind `motion-reduce:`/`motion-safe:` are redefined to read the attribute; JS uses `usePrefersReducedMotion()` (hydration-safe, reads the attribute) or `motionReducedNow()`. Never use motion's `useReducedMotion` (hydration errors, ignores the setting). Every animated piece needs a still version. (Windows with "Animate controls and elements inside windows" off reports reduced motion, hence On as the default.)
- No 3D/WebGL libraries: a three.js scene was tried and removed at the user's request.
- Display type: `.bp-display` (Instrument Serif) for big section titles; `.bp-pixel` (Silkscreen, uppercase) for small labels and the statement. Both via `next/font/google` (OFL). Nunito stays for UI and body text.
- Font: **Nunito** (`--font-nunito`, used for `font-sans` and `font-heading`), Geist Mono for monospace. Both via `next/font/google`.
- Panda touches: rounded shapes (`--radius: 0.875rem`), small ear details, playful but professional.
- No logo yet: text wordmark "babypandas" with a small panda-ear detail.
- Respect reduced motion through the single switch described under "Motion has one switch".
- Sounds: on by default, mute toggle saved in `localStorage`. Web Audio API or CC0 sounds (e.g. Kenney).
- Mobile-first.
- Buttons are pills (`rounded-full`); sizes `default` h-10, `lg` h-12, `icon-lg` 44px. Controls outside running text are at least 44px tall on phones.
- **Title Case for button labels and button-like chips** ("Play Now", "See All Games", "Pass & Play"). Headings, labels and body text stay in sentence case.
- Depth: soft "clay" shadows from tokens in `globals.css`: `shadow-clay` on cards and panels, `shadow-clay-lift` on hover or for raised items, `shadow-puffy` on solid buttons. They are tuned separately for light and dark. Don't add one-off shadows.
- Layout: bento grids (tiles of different sizes) where a section has one lead item, e.g. "Ways to play". (Ideas taken from bergside/awesome-design-skills: claymorphism and bento. Only the ideas, not its palettes or fonts.)
- Footer (inspired by antigravity.google's structure, not copied): a call-to-action card (`bg-foreground`, so it is dark in light mode and light in dark mode, with a peeking panda); the tagline plus **Games** (generated from the catalog: linked when available, "Soon" otherwise) and **Explore** columns; a giant "babypandas" wordmark with ears whose letters hop on hover (font-size `calc((min(100vw, 73rem) - 4rem) / 5.4)`, measured to fit); a bottom row with ©, the centred credit "Created with love by unboundedraj" (linked to https://github.com/unboundedraj) and Back to top. Keep the credit.
- Page transitions: `src/components/layout/route-transition.tsx` shows a blue and a pink panda (`PandaFigure` from `src/components/brand/panda-figure.tsx`) giving each other a high five while the card turns one full circle (CSS `.bp-hf*` in globals.css; raised arms are separate elements drawn in front of the heads) from a link click, or Back/Forward to another page, until the new page is in (at least 1150ms, one whole high five). It never shows for query-only changes. Under reduced motion it stands still. Note: Windows with "Animation effects" off reports reduced motion.
- Tagline: "Your online free gaming hangout zone" (hero pill above the h1, footer blurb).
- Header, right side: mute toggle, theme menu, (mobile) nav menu, then the **settings** gear. It opens `src/components/settings/settings-dialog.tsx` (sound, theme, saved names, recent games, Reset All). Destructive actions there offer Undo in a toast.

### Design and copy rules (from the installed skills)
Skills are installed project-locally from `skills-lock.json` (`npx skills install`; the `.claude/skills/` folder is gitignored):
- **web-design-guidelines** (Vercel): apply its checklist (`.claude/skills/web-design-guidelines/references/command.md`) to every UI change: aria-labels on icon buttons, visible focus rings, `…` not `...`, no `transition: all`, URL holds filter state, reduced motion, touch targets, `color-scheme`/`theme-color`.
- **design-taste-frontend** (taste-skill): used **selectively**. Keep: its copy rules (plain words that name the thing, no filler words, no exclamation marks, no invented stats, reviews or testimonials, buttons are a verb plus an object), hero entrance once on load, nothing fades in on scroll, hover layer (linked card lifts 2px, button steps up 1px and presses down), its `copy-lint.mjs` on rendered HTML. **Skip:** its dealt palettes and fonts (our theme is fixed), stock photographs, shader effects, static export and the finish gate, unless the user asks.
- Run copy-lint: `node .claude/skills/design-taste-frontend/scripts/copy-lint.mjs page.html --kind gaming` on HTML saved from the running app.
- Verify UI by screenshots in light and dark at 390 and 1440 wide (headless Chrome with emulated `prefers-color-scheme`), plus a console-error check.

## Modes (eventually for every game)
- `local`: pass and play on one device
- `bot`: vs the computer (levels `easy` | `medium` | `hard`)
- `online`: room code or share link (later phase)

## Architecture
Games are plug-ins:
- Each game lives in `src/games/<slug>/` (engine, board, bot, meta, tests).
- `src/games/registry.ts` is the **only** list of games. Adding a game must **never** require editing landing page or catalog code; they read from the registry.
- Types are in `src/games/types.ts` (`Player`, `GameMeta`, `GameEngine<S, M>`, `GameDefinition<S, M>`, `GameResult`).
- **Engines are plain TypeScript**: no React, no browser APIs, no side effects. `applyMove` returns a new state and never mutates the old one. The same engine code will run on the online room server.
- The UI of all modes goes through **one game controller hook** (in `src/hooks/`), so local, bot and online play share the board and rules.
- Online connection goes behind a `RoomTransport` interface so PartyKit or Upstash can be swapped.
- Every engine gets Vitest unit tests (`src/games/<slug>/*.test.ts`): wins, draws, invalid moves, turn order.

- `src/games/catalog.ts` merges registered games (`status: "available"`) with `src/games/planned/` (`"coming-soon"` cards with thumbnails). Landing and `/games` read **only** the catalog. When a game ships: add it to the registry, remove it from `planned/` (Tic-Tac-Toe's meta and thumbnail already live in `src/games/tic-tac-toe/`).
- A game may export a `Thumbnail` (SVG using theme tokens such as `stroke-player-1`; Tailwind class names must be literal, never built from strings).
- Display labels (modes, categories, player counts) live in `src/games/labels.ts`.
- Games are either turn-based (`GameDefinition`, the default) or `kind: "custom"` (`CustomGameDefinition` with `Setup` and `Play` components); `/games/[slug]` and `/play/[slug]` pick the right screens (`isCustomGame`). Modes: `solo | local | bot | online`.
- Optional engine extras: `canAct(state, by)` when players may act at the same time (use the `canAct(engine, state, by)` helper, never `currentPlayer === by` directly), and `viewFor(state, by | null)` for hidden information (online rooms send only that; the online screen then waits for the server instead of predicting moves). Boards get `me` online (a seat id, or a non-seat value when watching).
- `GameDefinition` also has `settle(state)` (a move that takes time to show, e.g. a pool shot: the next turn, bot and result wait; `useSettling`), `rules: string[]` (shown on `/games/[slug]`), an optional `seatLabel(state, seat)` (badge, e.g. "X"/"O"), `seatDetail(state, seat)` (a live line under the name, e.g. "3 boxes") and `turnNote(state, players)` (a line under the status). `setup(players, { firstSeat })`: the controller rotates `firstSeat` on every rematch.
- Player colours: `src/games/colors.ts` (`player-1..4`, literal class maps, confetti hex values). `Player.color` holds the token name.
- Setup → play: `SetupForm` (`src/components/game/setup-form.tsx`, generic and driven by `meta`) builds `/play/<slug>?mode=…&name=…&color=…&level=…` via `playHref`; `parsePlaySetup` (`src/games/setup.ts`) reads it, never throws, and defaults anything invalid. In bot mode seat 0 is the human.
- **Game controller:** `useGameController(game, setup)` (`src/hooks/use-game-controller.ts`) is the only place moves are applied. It handles bot turns (420–820ms pause), the running score, rematch rotation, sounds, confetti (only when a human wins; `disableForReducedMotion`) and saving each finished game via `useRecordGame`. `PlayScreen` (`src/components/game/play-screen.tsx`) renders the scoreboard, a live status line, `game.Board` and the result panel for any game.
- Arcade games (Rock Blaster, Panda Smash, Panda Train, Panda Float) offer full screen: `useFullscreen()` and `FullscreenButton` (`src/components/game/fullscreen.tsx`, the browser Fullscreen API on the play area, F toggles it; hidden where the browser can't do it, e.g. iPhone Safari). In full screen the field reserves less height (literal `max-w-[calc((100svh-7rem)…)]` classes).
- Boards get `BoardProps` (`state`, `players`, `onMove`, `interactive`); they allow input only when `interactive` (default true) and the current player is not a bot, use real `<button>`s with labels, and support arrow keys.

### Accounts and stats
- **Better Auth** (MIT, `better-auth`) in `src/lib/auth.ts`: MongoDB adapter (`better-auth/adapters/mongodb`), email and password (min 6 chars, scrypt hashing built in, no email verification), Google (only when `GOOGLE_CLIENT_ID`/`SECRET` are set), the `username` plugin (3–20 chars, rules in `src/lib/username.ts`), and `nextCookies()` last. Telemetry off.
- **Guest-only mode:** without `MONGODB_URI` + `BETTER_AUTH_SECRET`, `auth` is `null`, `/api/auth/get-session` returns `null`, and the sign-in UI hides (`authStatus()` → `AuthStatusProvider` → `useAuthStatus()`). Pages are prerendered, so env changes need a rebuild or redeploy.
- Flow: `/sign-in` (Google or email; "Play as a guest") → `/welcome` (pick a username, offer to import device history) → `next` (default `/me`). `/welcome?edit=1` changes the username. `/me` shows account stats when signed in and device stats for guests.
- Header: `AccountMenu` (Sign In button, or an avatar menu with Your Stats, Change Username and Sign Out). Mute and theme icons hide below `sm` (they're also in Settings).
- **Game records** (`src/lib/stats/types.ts`): `GameRecord { id, slug, mode, playedAt, players[{name, bot?}], me (seat index or null), result, moves?, durationMs? }`, validated by `parseGameRecord`. Summaries via `summarize`/`outcomeFor`/`winRate`. Saving: `useRecordGame()` sends to the account (server action `saveGames` in `src/app/actions/stats.ts`, idempotent by `id`, max 200 per call), otherwise it saves to the device. Mongo collection `games` (`src/lib/stats/server.ts`).
- Every game must call `useRecordGame()` once when a game finishes, with `me` = the seat of this device's player (the human in bot mode; Player 1 in pass and play unless the setup says otherwise).
- Env vars: see `.env.example` (`.env.local` is git-ignored; never commit secrets).

### Rooms (real time)
- **Server:** `party/` is a separate Cloudflare Worker (PartyServer on Durable Objects, free Workers plan), live at `babypandas-rooms.unboundedraj.workers.dev`. `party/server.ts` only wires sockets to pure, tested rules. A shared `BaseRoom` hibernates, rejects other origins (`ALLOWED_ORIGINS` in `party/wrangler.jsonc`) and bad codes, rate-limits each connection, and deletes a room 15 minutes after the last player leaves.
  - `JigsawRoom` (party `jigsaw-room`) → `src/games/jigsaw/room.ts` (`applyAction`, `disconnect`, `viewFor`, `parseClientAction`). Saves on real changes only (not drags); keeps an uploaded picture only while the room exists.
  - `TurnRoom` (party `turn-room`) → `src/games/online/room.ts` (`applyTurnAction`, `disconnectTurn`, `turnViewFor`, `parseTurnAction`) for every turn-based game in `src/games/online/engines.ts` (server-safe: engines and meta only, no React). The server runs the game's engine, so it is the referee. Engines see seat ids (`s0`, `s1`, …); secret player ids never appear in views. The first join picks the game; seats fill in join order (colours `player-1..4`); later joiners watch. Host starts (needs `minPlayers`), rematch rotates the first seat, a player who drops mid-game keeps the seat (reload takes it back), and the host may go back to the lobby when someone has left. `GET /parties/turn-room/CODE` returns `{ slug }` for the Join Room box.
  - `RockRoom` (party `rock-room`) → `src/games/rock-blaster/room.ts` (`applyRockAction`, `disconnectRock`, `rockViewFor`, `noteScores`): Rock Blaster versus. Lobby, round clock and results go through the rules; `pose`, `world` (host only) and `crash` messages are relayed to the others with the sender's seat key and never saved. `GET /parties/rock-room/CODE` returns `{ slug: "rock-blaster" }`.
  - `CharadesRoom` (party `charades-room`) → `src/games/charades/room.ts` (`applyCharadesAction`, `disconnectCharades`, `charadesViewFor`, `parseCharadesAction`): online Dumb Charades. Host names 2–4 teams (up to 6 players each, 16 a room); the acting team sends an actor; the rival team (the other team, or with 3–4 teams the one that just acted) picks a film from 3 suggestions or types one; guesses are chat messages from the acting team (`isCorrectGuess`, the actor can tap Correct on near misses). The film is hidden from the acting team; other teams' chat is hidden from the team that is choosing or acting. It also relays WebRTC `signal` messages between two players (not saved). `GET /parties/charades-room/CODE` returns `{ slug: "charades" }`.
  - Adding a turn-based game online: add `"online"` to its `meta.modes` and its engine to `ONLINE_GAMES`, then redeploy the worker (`npm run rooms:deploy`). New Durable Object classes need a new `migrations` tag in `wrangler.jsonc`.
- Scripts: `npm run rooms:dev` (local emulator on 127.0.0.1:1999, no account needed), `npm run rooms:deploy`, `npm run rooms:typecheck`. Root tsconfig excludes `party/`.
- **Actor video (charades):** `src/games/charades/use-actor-video.ts`. The actor's camera (video only, never the microphone, about 350 kbps) goes straight to each viewer's browser over WebRTC; viewers say `hello`, the actor offers, viewers answer. ICE: free public STUN only (Cloudflare, Google). **No TURN relay:** Cloudflare Realtime asks for a card, so the user chose to go without one (Dec 2026); the relay-budget code was removed. On networks that block direct connections the viewer sees "Video couldn't connect" and keeps guessing in the chat. Never add a relay or any service that needs a card without asking. (The `v5` migration in `wrangler.jsonc` deletes the old `RelayBudget` class; keep it.)
- **Client:** `src/lib/rooms/transport.ts` (`RoomTransport` over PartySocket; `roomsEnabled` = `NEXT_PUBLIC_PARTY_HOST` set), `identity.ts` (anonymous player id in localStorage), `code.ts` (5-character codes without look-alikes), `lookup.ts` (asks `turn-room` which game a code plays).
  - `/room/[code]` renders `RoomRouter` (`src/components/rooms/room-router.tsx`): `?game=slug` from the creator's link picks the screen; otherwise it looks the code up in `turn-room` and `charades-room` (neither → jigsaw). Shared pieces (name step, share box, connection chip, messages, `useJoinName`) live in `src/components/rooms/room-ui.tsx`.
  - `TurnRoomScreen` (`src/components/rooms/turn-room-screen.tsx`): name step → lobby → match (the play screen's `Scoreboard` and the game's own `Board` with `interactive` only on your turn; your move shows at once and waits for the server before the next) → result (host: Play Again / Back to Lobby).
  - `SetupForm` shows an **Online** tab when the game lists `"online"` and rooms are on: your name, then **Create Room** → `/room/CODE?game=slug`. The jigsaw setup offers Solo / Together / Race. The hero's Join Room box opens `/room/CODE` for any game.
- `PuzzleBoard` (`src/games/jigsaw/board.tsx`) is shared by solo and rooms (pieces held by others carry the holder's name; live remote drags; pending drops stay put until the server answers). The board's outer box needs `w-full` inside grids.
- Online games save with `mode: "online"` (jigsaw also with a variant such as "35 pieces · Race"); `me` is this device's seat, and watchers save nothing.

### Visit counter
- Footer shows site-wide visits (`VisitorCounter`, `src/components/layout/visitor-counter.tsx`). The first page of a browser session POSTs `/api/visits` (atomic `$inc` in Mongo collection `counters`); later pages GET. Same-origin POSTs only. One document per environment (`visits:production` / `preview` / `development`, `src/lib/visits.ts`), so local runs never touch the live count. Hidden without `MONGODB_URI`.

### Device storage
- `src/lib/storage.ts`: `createLocalStore` (JSON, validated on read, in-memory fallback, cross-tab sync) for `useSyncExternalStore`.
- `src/lib/settings.ts`: `settings.muted`, `settings.playerNames`, `settings.recentGames`, `settings.history` (guest game records), plus `rememberPlayerNames()`, `addRecentGame()`, `addToHistory()`, `forgetPlayerName()` and `resetAll()`. Keys are prefixed `babypandas:`; the theme is `babypandas:theme` (next-themes).
- Hooks in `src/hooks/use-settings.ts` (`useMuted`, `usePlayerNames`, `useRecentGames`).
- `src/lib/sound.ts`: `playSound(name)` synthesises sounds with Web Audio (no files) and stays silent when muted.

Folders: `src/games/`, `src/components/{ui,layout,landing,game}/`, `src/lib/`, `src/hooks/`.

### Routes
| Route | Purpose |
|---|---|
| `/` | Landing page: featured games only (`meta.featured`) |
| `/games` | Full catalog; filter by player count (2 / 3 / 4+), mode, category |
| `/games/[slug]` | Rules, then setup form (names, colours, mode, bot difficulty) |
| `/play/[slug]` | Local or bot game in progress (setup via URL or state) |
| `/room/[code]` | Online room: lobby → game → rematch (later phase) |

## Roadmap
1. Setup (done)
2. Landing page (done): header (wordmark, Games, How it works, theme + mute toggles), hero (*Play now* → `/games`, *Join a room* disabled "coming soon", subtle animated visual), featured games from the registry plus "coming soon" placeholder cards (Four-in-a-Row, Dots & Boxes, Ludo, Snakes & Ladders), how it works, ways to play, footer, metadata/OG/favicon.
3. Tic-Tac-Toe (done): engine and tests, board, setup form, bot (Easy random, Medium mixed, Hard minimax), move sounds, winning-line highlight, confetti, rematch, running score.
4. Online rooms layer (next). Favourite: PartyKit on Cloudflare's free tier; fallback: Upstash Redis (free) with TTL plus a free push service or polling. Check current free limits before deciding.
5. Four-in-a-Row (done): engine (7×6, `lastCell` for the drop animation, `winningCells`), bot (Easy centre-weighted random; Medium wins, blocks 80% of the time, otherwise depth-3 or random; Hard alpha-beta negamax depth 7 with precomputed windows, about 0.1s a move), SVG board (discs behind a frame with holes, so they fall through the column; column buttons with arrow keys, Home and End).
6. Dots & Boxes (done): 2–4 players (4×4 boxes for two, 5×5 for three or four); closing a box scores it and gives another turn (the controller handles repeat turns, including the bot's); leaders share the win, an all-way tie is a draw. Bot: Easy random (half the time takes a box); Medium takes boxes, otherwise draws a safe line; Hard also gives away the fewest boxes when it must (no double-dealing yet). Board: HTML line buttons with roving tabindex and nearest-line arrow keys. `seatDetail` shows live box counts and `turnNote` shows "closed a box and goes again". 3–4 player games use a compact scoreboard.
7. Jigsaw Puzzle (solo done): a `kind: "custom"` game with its own `Setup`/`Play` screens (`src/games/jigsaw/`). Pure engine (`engine.ts`: 12/35/63/108 pieces on a 4:3 board in board units, seeded interlocking `edgesFor`, `piecePath`, scatter around the box, `dropPiece` snaps within `snapDistance` and locks, recording `placedBy`, ready for rooms). `render.ts` cover-crops a picture to 1200×900 and cuts piece images with Path2D. Four original built-in pictures in `public/puzzles/*.svg`. Uploads stay in sessionStorage (this tab only). Drag with pointer capture, tap-to-select then tap a spot, arrow keys to nudge; Hold to Peek; faint picture in the box (optional). Solo records use `mode: "solo"` and `variant` ("35 pieces"); best times in `settings.puzzleBest`.
8. Jigsaw rooms (done): Together (one shared board, pieces lock for everyone, one holder per piece, live drags) and Race (same seed per player, finish order by time from the countdown). See "Rooms" below.
9. Online play for Tic-Tac-Toe, Four-in-a-Row and Dots & Boxes (done): one `TurnRoom` for all turn-based games.
10. Sea Battle (done): the classic hidden-fleet game (our own name; "Battleship" is a trademark). The first game with secrets: engines may add `viewFor(state, by)` (rooms send each player only their view; the bot also reads only its view) and `canAct(state, by)` (both players place fleets at once online). Pass and play covers each player's board until they tap; after a shot the shooter sees the result, then passes the device. Bot: Easy random, Medium hunt/target, Hard probability map.
11. Dumb Charades (done): one device (`kind: "custom"`, modes `local` and `online`, category party): 2–4 teams, a built-in film library (`src/games/charades/movies.json`, about 1,000 Bollywood and 1,000 Hollywood titles from Wikidata, CC0; rebuild with `node scripts/build-charades-movies.mjs`), hold-to-see film card, timer, skips, rounds and a signs card. Online rooms (`CharadesRoom`, see Rooms) with the actor on camera and guesses in a team chat. Details in `docs/game-ideas.md`.
12. 8-Ball Pool (done): `src/games/pool/` (deterministic physics in `physics.ts`, casual rules in `engine.ts`, canvas board with drag-to-shoot, straight shots only (the user removed spin), ball in hand and pocket calls; the shot always plays out on screen, even with animations turned down, because the rolling is the game; bot; online through `TurnRoom`, where the server replays each shot). Table colours are `--pool-*` tokens in globals.css. Shots take time to roll, so `GameDefinition.settle(state)` makes the controller and `TurnRoomScreen` wait (`src/hooks/use-settling.ts`). Details in `docs/game-ideas.md`.
13. Rock Blaster (done): a drifting-rocks space shooter with our own name and neon look (`src/games/rock-blaster/`, `kind: "custom"`, category `arcade`, modes `solo` and `online`). Real-time online versus through `RockRoom` (party `rock-room`): each browser flies its own ship, the host's browser runs the rocks and scores, the server keeps lobby, clock and results and relays flight messages. Colours are `--rb-*` tokens. Details in `docs/game-ideas.md`.
14. Panda Smash (done): a panda-themed brick breaker, solo only (`src/games/panda-smash/`, category `arcade`): 15 hand-made levels, classic power-ups (wide, three balls, slow, catch, extra life), bamboo paddle with a panda riding it. Colours are `--ps-*` tokens (day forest, night forest in dark mode). Details in `docs/game-ideas.md`.
15. Panda Train (done): Snake with a train of baby pandas, solo only (`src/games/panda-train/`, category `arcade`): Chill/Normal/Fast with a best score each, bonus snacks (golden bamboo, bao bun), rocks every 8 bites, gliding movement and queued turns, swipes and an arrow pad on phones. Colours are `--pt-*` tokens. Details in `docs/game-ideas.md`.
16. Panda Float (done): a panda floating up on a balloon, solo (`src/games/panda-float/`, category `arcade`): steer through bamboo walls and past pinwheels, swat birds and acorns with a paw, collect stars; the sky turns from day to night with height. Colours are `--pf-*` tokens. Details in `docs/game-ideas.md`.
17. Checkers (done): American 8×8 draughts with compulsory captures and multi-jumps (`src/games/checkers/`): pass and play, bot (Hard alpha-beta, about 0.2 s a move), online through `TurnRoom` (seat 1 sees the board turned round). Colours are `--ck-*` tokens.
18. Then one game at a time: Ludo next, then Snakes & Ladders. **The full list of planned games and ideas (with rules and build notes) is `docs/game-ideas.md`; keep it up to date** when the user adds an idea or a game ships. Optional accounts and stats are built (Better Auth + MongoDB Atlas M0); leaderboards can come later.
