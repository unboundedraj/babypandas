@AGENTS.md

# babypandas

Free, no-signup multiplayer web games for 2, 3 and 4+ players. Players type names in a short form and play. Games are added **one at a time**; a full UI polish of the whole app comes later.

## Hard rules
- **Everything must be free.** Only free tiers, open-source libraries, CC0/MIT assets. No paid services or paid fonts. If anything might cost money or need a credit card, **stop and ask the user first**.
- Confirm with the user before anything that touches an account, API key or billing.
- **No accounts.** Player names, recent games, theme and mute are saved in `localStorage`.
- **No database in phases 1–2.**
- Work in phases. **Stop after each phase**, summarize, and wait for the go-ahead. Ask when a decision is the user's to make. Ask before big design or architecture changes.
- Commit at the end of each phase with clear messages (conventional style, e.g. `feat: ...`, `chore: ...`).
- English only.

## Stack
- Next.js 16 (App Router, TypeScript, `src/`, `@/*` alias). **Read `node_modules/next/dist/docs/` before using Next APIs** (see AGENTS.md).
- Tailwind CSS v4, shadcn/ui (style `base-nova`, built on `@base-ui/react`, not Radix; `cn` comes from the `cn` package via `@/lib/utils`).
- `next-themes`, `motion` (Framer Motion), `lucide-react`, `canvas-confetti`, `sonner`.
- Tests: Vitest (`npm test`). Type check: `npm run typecheck`. Lint: `npm run lint`.
- Hosting: Vercel Hobby (free). Package manager: npm.

## Theme and design
- Light ("panda white") and dark ("panda black"); defaults to the system setting (`next-themes`, class attribute) with a header toggle.
- **All colours are CSS variables in `src/app/globals.css`** (shadcn tokens). Don't hard-code colours in components.
  - `primary` = **blue**: main buttons and actions; Player 1.
  - `highlight` (+ `highlight-soft`) = **pink**: highlights and celebrations; Player 2.
  - `player-1..4` = blue, pink, mint, amber (Tailwind: `bg-player-3`, `text-player-4`, …).
  - Contrast was checked to WCAG AA in both modes; recheck after changing colours.
- Font: **Nunito** (`--font-nunito`, used for `font-sans` and `font-heading`), Geist Mono for monospace. Both via `next/font/google`.
- Panda touches: rounded shapes (`--radius: 0.875rem`), small ear details, playful but professional.
- No logo yet: text wordmark "babypandas" with a small panda-ear detail.
- Respect `prefers-reduced-motion` for animations and confetti (a global CSS rule exists; also check it in JS before running confetti or `motion` animations).
- Sounds: on by default, mute toggle saved in `localStorage`. Web Audio API or CC0 sounds (e.g. Kenney).
- Mobile-first.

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
2. Landing page: header (wordmark, Games, How it works, theme + mute toggles), hero (*Play now* → `/games`, *Join a room* disabled "coming soon", subtle animated visual), featured games from the registry plus "coming soon" placeholder cards (Four-in-a-Row, Dots & Boxes, Ludo, Snakes & Ladders), how it works, ways to play, footer, metadata/OG/favicon.
3. Tic-Tac-Toe: engine and tests, board, setup form, bot (Easy random, Medium mixed, Hard minimax), move sounds, winning-line highlight, confetti, rematch, running score.
4. Online rooms layer. Favourite: PartyKit on Cloudflare's free tier; fallback: Upstash Redis (free) with TTL plus a free push service or polling. Check current free limits before deciding.
5. Then one game at a time. MongoDB Atlas M0 (free) only once there's something lasting to store (stats, leaderboards).
