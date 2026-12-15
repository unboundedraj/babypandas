# Game ideas

The list of games planned or being considered for babypandas, in rough build order. Games are built one at a time. When one ships, it moves from here (and from `src/games/planned/`) into the registry.

Status: **next** (being built next), **planned** (decided, has a "Coming soon" card on the site), **idea** (being considered, not shown on the site).

| # | Game | Status | Players | Modes |
|---|------|--------|---------|-------|
| 1 | Ludo | next | 2–4 | pass and play, bot, online |
| 2 | Snakes & Ladders | planned | 2–4 | pass and play, online |
| 3 | 8-Ball Pool | idea | 2 | pass and play, bot, online |

Already built: Tic-Tac-Toe, Four-in-a-Row, Dots & Boxes, Sea Battle, Jigsaw Puzzle (all with online rooms), and Dumb Charades (one device, and online rooms with the actor on camera).

---

## Ludo (next)

Roll the die and race four tokens around the board; landing on a rival sends it back to start. 2–4 players. Needs a die roll that the online room server makes (so nobody can fake a six).

## Snakes & Ladders (planned)

Roll and move along 100 squares; ladders lift you up, snakes slide you down. 2–4 players. Pure luck, so no bot levels needed.

## Sea Battle (built)

The classic grid game of hidden fleets. Two players take turns calling out grid coordinates to find and sink each other's hidden ships before losing their own.

**Name:** "Battleship" is a trademarked board game name, so we'd ship it under our own name (working title "Sea Battle") with our own look. The pencil-and-paper game it comes from is public.

**1. Secret setup**
- Each player has two 10×10 grids, labelled A–J across and 1–10 down: one to hide their own ships, one to track their shots at the opponent.
- Each player secretly places a fleet of 5 ships, horizontally or vertically, without overlapping:
  - Carrier: 5 spaces
  - Battleship: 4 spaces
  - Cruiser: 3 spaces
  - Submarine: 3 spaces
  - Destroyer: 2 spaces

**2. Taking turns**
- On your turn, call a coordinate (like B-4) to fire at your opponent's grid.
- The opponent checks that square and replies:
  - **Miss** if it's empty (marked with a white peg or an O).
  - **Hit** if part of a ship is there (marked with a red peg or an X).
- When every square of a ship has been hit, its owner announces "You sank my [ship name]!"

**3. Winning**
- Play goes back and forth until one player sinks all 5 of the opponent's ships and wins.

**Build notes**
- Placement screen: drag or tap ships onto the grid, rotate, and a Random Fleet button.
- Pass and play needs a "hand the device over" screen between turns, so neither player sees the other's fleet.
- Online needs hidden information: today a room sends the whole game state to every player. This game needs the engine to give each seat its own view (own fleet plus shots fired, never the rival's ships), and the room server to send views per seat.
- Bot: Easy fires at random; Medium hunts around a hit; Hard also uses a probability map of where ships can still fit.

## 8-Ball Pool (idea)

Two players pot their group (solids or stripes), then the 8-ball, on a top-down table.

**Build notes**
- The biggest build so far: 2D ball physics (cushions, pockets, spin) written as plain TypeScript in the engine, drawn on a canvas.
- The engine works out a whole shot from aim, power and spin, the same on every device. Online then only sends the shot, and the room server replays it to check the result.
- Rules to cover: the break, choosing groups after the first pot, fouls (scratch, wrong ball first, no rail) giving ball in hand, and potting the 8-ball early losing the game.
- Bot: tries many angles and powers in the engine and picks the best result; levels add aim error.
- Controls must work by touch: drag back from the cue ball to aim and set power.

## Dumb Charades (built)

An offline party helper on one device (`src/games/charades/`, a `kind: "custom"` game): it picks a film for the actor, runs the timer and keeps score.

- **Teams:** 2–4 named teams (team colours player-1..4); turns rotate, and the same team starts every round.
- **Films:** about 1,000 Bollywood (Hindi, India) and 1,000 Hollywood (English, US) titles in `movies.json`, built from Wikidata (CC0) by `scripts/build-charades-movies.mjs`. The most viewed 40% on English Wikipedia over the last 12 months are "easy". Rerun the script to refresh the list.
- **Setup:** films (Bollywood, Hollywood, Both), difficulty (Easy, Mixed, Hard), years (before 1990, 1990–2009, 2010 on), 60/90/120 seconds, 3/5/10 rounds, 0/1/2 skips per turn. Settings travel in the URL.
- **Turn:** one film per turn. Hold the card to see it (pointer, or hold Space or Enter); Start Timer; Guessed It (1 point), Skip, Pause/Resume, Give Up. Beeps over the last five seconds; time up ends the turn. No repeats until the pool runs out.
- **Extras:** a Charades Signs card with the usual gestures; the screen stays on during play (Wake Lock, where supported).
- **End:** after the set rounds (or End Game Now); the highest score wins, ties share. Saved to stats with `me: null`.

**Online rooms** (`room.ts`, `room-screen.tsx`, `use-actor-video.ts`; party `charades-room`)
- **Lobby:** the host names 2–4 teams; players join one (up to 6 a team, 16 a room); the host can move players and sets the time per act (60s, 90s, 2 or 3 min), rounds (2–5; every team acts once a round), suggested films (Bollywood, Hollywood, both) and difficulty. Every team needs 2 players to start.
- **Choosing:** someone on the acting team taps I'll Act and turns on their camera. The rival team (the other team; with 3–4 teams, the team that just acted) picks one of 3 suggested films, shuffles, or types any title. The actor sees the film and taps Start Acting.
- **Acting:** everyone sees the actor's camera, with no sound. The acting team guesses in the chat: a message matching the title (ignoring capitals, punctuation, accents and "the/a/an"; longer titles may sit inside a sentence) scores 1 point at once, and the actor can tap Correct on a near miss. The actor can't type. Other teams' messages are hidden from the acting team while it chooses and acts. Time up or Give Up ends the turn.
- **Results:** anyone taps Next; after the last round the scores show, and the host can play again (the other team starts) or go back to the lobby.
- **Video relay (off):** activating Cloudflare Realtime asks for a card, so the relay is not switched on and video uses free STUN only. The code is ready: Cloudflare TURN for networks where direct video fails, capped at 900 GB over any 31 days (free allowance 1,000 GB a month) so it never costs anything; at the cap, online rooms say "back next month". See CLAUDE.md, Rooms.
