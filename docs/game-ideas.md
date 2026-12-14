# Game ideas

The list of games planned or being considered for babypandas, in rough build order. Games are built one at a time. When one ships, it moves from here (and from `src/games/planned/`) into the registry.

Status: **next** (being built next), **planned** (decided, has a "Coming soon" card on the site), **idea** (being considered, not shown on the site).

| # | Game | Status | Players | Modes |
|---|------|--------|---------|-------|
| 1 | Ludo | next | 2–4 | pass and play, bot, online |
| 2 | Snakes & Ladders | planned | 2–4 | pass and play, online |
| 3 | Sea Battle (Battleship-style) | idea | 2 | pass and play, bot, online |
| 4 | 8-Ball Pool | idea | 2 | pass and play, bot, online |
| 5 | Dumb Charades assistant | idea | 2+ teams, one device | offline |

Already built: Tic-Tac-Toe, Four-in-a-Row, Dots & Boxes, Jigsaw Puzzle (all with online rooms).

---

## Ludo (next)

Roll the die and race four tokens around the board; landing on a rival sends it back to start. 2–4 players. Needs a die roll that the online room server makes (so nobody can fake a six).

## Snakes & Ladders (planned)

Roll and move along 100 squares; ladders lift you up, snakes slide you down. 2–4 players. Pure luck, so no bot levels needed.

## Sea Battle (idea)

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

## Dumb Charades assistant (idea)

An offline party helper on one device: it picks a movie for the actor, runs the timer and keeps score.

**Build notes**
- **Teams:** 2 or more teams with names; turns rotate through the teams.
- **Movie picks:** a large built-in movie library, drawn without repeats in a session. The actor sees the title with a hold-to-reveal screen so the guessers can't peek.
- **Turn:** a countdown timer (e.g. 60, 90 or 120 seconds) with a sound when time runs out. **Guessed** scores a point, **Skip** moves to the next title (maybe with a limited number of skips).
- **Scoring:** a running scoreboard per team; the game ends after a set number of rounds or a target score.
- **Works offline:** the whole library ships with the site, so no connection is needed during play.
- **Open questions:**
  - Which films: Hollywood, Bollywood, or both, with filters by decade and difficulty?
  - Roughly how many titles?
  - Where the list comes from: it must be free to use, for example built from Wikidata (CC0).
