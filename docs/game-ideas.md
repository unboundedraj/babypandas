# Game ideas

The list of games planned or being considered for babypandas, in rough build order. Games are built one at a time. When one ships, it moves from here (and from `src/games/planned/`) into the registry.

Status: **next** (being built next), **planned** (decided, has a "Coming soon" card on the site), **idea** (being considered, not shown on the site).

| # | Game | Status | Players | Modes |
|---|------|--------|---------|-------|
| 1 | UNO-style card game | idea | 2–4 | bot, online |
| 2 | Bamboo Valley step 2 (online, then a bot) | next | 2–6 | online, bot |

More ideas are in "Idea bank" at the end of this file. My shortlist from it: Spy among us, Rummy, a daily word guess, Panda Kart; then Draw & guess, Mini golf.

Already built: Tic-Tac-Toe, Four-in-a-Row, Dots & Boxes, Memory Match, Checkers, Sea Battle, 8-Ball Pool, Carrom, Panda Sling, Who's That Panda?, Bamboo Valley (pass and play so far), Ludo, Snakes & Ladders, Panda Bowl, Panda Tanks, Rock Blaster, Jigsaw Puzzle (all with online rooms), Panda Smash, Panda Train, Panda Float, Panda Jump, Bamboo Ninja, Panda Maze, Panda Dash, Bamboo Sweeper and Bamboo Merge (solo; also Pagoda Stack), and Dumb Charades (one device, and online rooms with the actor on camera).

---

## Bamboo Defense (built)

A tower-defence game, solo (`src/games/bamboo-defense/`, category `strategy`).
- **Rules:** pests (beetle, rabbit, boar, crow that flies, badger boss) walk a path to the pandas' bamboo grove; each that arrives costs lives (boar 2, boss 5) out of 20. Build on grass beside the path: Bamboo Archer (fast single shots), Firecracker Mortar (splash, can't hit crows), Frost Lantern (slows everything in range), Thunder Gong (lightning chains). Two upgrades each; selling refunds 70%. Kills pay coins; each cleared wave pays a bonus. Send waves when ready; 15 waves, bosses on 10 and 15, pest health ×1.22 a wave.
- **Maps and stars:** three maps (Meadow Bend, River Switchback, Mountain Spiral); saving one opens the next. Stars by lives left (18+ three, 10+ two). Stars in `settings.bestScores` as `bamboo-defense-<map index>`.
- **Balance:** tests check that a plain build-and-upgrade strategy saves every map, and that three archers with no upgrades lose.
- **Controls:** tap or click a tile, then the build panel (or 1–4), U upgrade, S sell, Space sends the wave, X doubles the speed, arrows move the picked tile.
- **Look:** canvas meadow with a worn dirt path, rocks and ponds, a bamboo grove with a munching panda; towers with panda crews (watchtower, stone mortar, paper lantern, bronze gong) and level pips; bobbing pests with health bars; arrows, arcing shells and blasts, lightning, frost rings and coin pops. Colours are `--bd-*` tokens (dusk in dark mode).

## Panda Putt (built)

Top-down garden mini golf, solo, nine holes (`src/games/panda-putt/`, category `arcade`).
- **Course:** nine holes of our own in `holes.ts` (300 × 480 course units): a straight lane, a dogleg, a bumper grove, sand, a lily pond, a sideways slope, a turning bamboo windmill bar, a zigzag and a mixed finale; par 27.
- **Physics:** fixed step (1/120 s), rails as segments with sub-stepping, springy drum bumpers, sand slows, slopes push, water returns the ball to where it was hit with a stroke added, the cup takes a slow ball and a fast one lips out once a pass; picked up after nine strokes. A test runs a beam search over putts on every hole and checks each can be holed within one over par.
- **Controls:** press anywhere, pull back and let go (power by pull length); ← → aim, ↑ ↓ power, Space putts, Shift for fine aim.
- **Saving:** best round (fewest strokes) in `settings.bestTimes` as `panda-putt`; the scorecard shows each hole against par.
- **Look:** mown stripes inside wooden rails, stones in the rough, sand with grain and rake lines, rippling water with lily pads, drifting slope chevrons, lacquer drums with gold rims, a waving flag, a ball trail and a panda caddie in a visor who cheers. Colours are `--pg-*` tokens (dusk in dark mode).

## Panda Push (built)

A box-pushing puzzle with our own name and levels, solo (`src/games/panda-push/`, category `classic`).
- **Rules:** the panda pushes bamboo baskets (one at a time, never pulls) onto lotus mats; every mat covered solves the level. Undo as far back as you like (Z), restart (R).
- **Levels:** 17 in `levels.ts`, written in the usual text form. The wall layouts are ours; baskets and mats were placed by a search that kept the hardest solvable arrangement on each. `solve()` (breadth-first over panda and baskets, skipping dead corners) finds each level's par, and a test checks every level solves in exactly its par.
- **Stars:** par moves for three, up to 1.5 × par for two, otherwise one. Fewest moves per level in `settings.bestTimes` as `panda-push-<n>` (lower is better). Solving a level opens the next.
- **Controls:** arrows or W A S D, swipes on phones, tap a spot to walk there (path search around baskets), tap a basket next to the panda to push it.
- **Look:** a DOM board: mossy stone walls, sandy flagstones, lotus-pad mats, woven baskets that turn gold on a mat, a panda in a green scarf facing the way it walks. Colours are `--pp-*` tokens (moonlit in dark mode).

## Bamboo Blocks (built)

A falling-blocks puzzle with our own name and look, solo (`src/games/bamboo-blocks/`, category `arcade`).
- **Rules:** seven shapes of four blocks fall into a 10 × 20 well (two hidden rows above); full rows clear. Shapes come from a shuffled bag of seven, turn with standard wall kicks, and lock 0.5 s after landing (moves on the ground reset that up to 15 times). Hold once per shape; the next five show.
- **Scoring:** 100/300/500/800 × level for 1–4 rows; T-spins 400 (no rows), 800/1200/1600; two big clears in a row ×1.5; combo 50 × combo × level; clearing the whole well adds a bonus. Soft drop 1 a row, hard drop 2 a row. Every 10 rows a level, with the usual speed curve. Best score in `settings.bestScores`.
- **Controls:** ← → (auto-repeat), ↑/X and Z turn, ↓ faster, Space drop, C/Shift hold, P pause, F full screen. Phones: drag to move, tap to turn, flick down to drop, plus a button row.
- **Look:** a misty bamboo grove (night in dark mode) behind a carved wooden well with brass corners; jade and lacquer tiles baked once per colour (grain, bevel, gloss); rows flash and shatter into shards and leaves; ghost outline; the top of the well glows red when the stack is high. Colours are `--bb-*` tokens.

## Dim Sum Crush (built)

A match-three puzzle in a bamboo steamer, solo (`src/games/dim-sum-crush/`, category `classic`).
- **Rules:** swap two neighbours to line up three or more of a kind (dumpling, bao, egg tart, sesame ball, shumai, spring roll); a swap with no line springs back. Cleared pieces score, the rest fall and new ones drop in; chains score more.
- **Specials:** four in a row makes a striped piece (clears a row or column), an L or T makes a firecracker (clears the 3×3 around it), five in a row makes a rainbow mooncake (swap it with any piece to clear that kind). Specials set each other off.
- **Levels:** 15, each with moves and a target; one star at the target, two at 1.5×, three at 2×. A star opens the next level. Stars in `settings.bestScores` as `dim-sum-crush-<n>`, best score per level as `dim-sum-crush-<n>-score`. A board with no moves is shuffled.
- **Controls:** pick a piece then a neighbour, drag a piece, or arrow keys (Space picks, an arrow swaps). A hint wiggles after six idle seconds.
- **Engine:** pure and seeded; a move returns each clear-and-fall step so the DOM board animates them (tiles keep ids). Colours are `--dc-*` tokens, the same in both themes.

## Panda Drive (built)

`src/games/panda-drive/`, solo, category `arcade`: a physics hill-climb driving game with our own name and art. A panda drives a bamboo buggy over endless hills.
- `engine.ts`: the buggy is four points (two hubs, two body corners) joined by sticks (a rigid body, slightly soft struts as suspension), moved by Verlet integration with gravity; wheels collide with a seeded height-field ground along its normal; on the ground gas and brake drive the wheels along the slope (brake reverses slowly), in the air they tip the body. Fuel burns (faster with gas) and fuel cans (about every 250 m) fill it; bamboo coins in rows of five. The run ends if the panda's head (above the body) touches the ground, or when out of fuel and stopped. Score = metres + 5 per coin. Hills grow with distance.
- `render.ts`: a follow camera; sky with sun and clouds, parallax mountains and bamboo-topped hills, layered earth with pebbles and a thick grass edge, distance posts every 100 m, spinning coins, fuel cans, the buggy (bamboo poles with nodes, struts, spoked wheels that spin, a panda with a scarf and dizzy eyes and stars on a crash), dust and coin sparkles, landing shake. Colours are `--pv-*` tokens.
- Controls: → / D / ↑ / W / Space gas, ← / A / ↓ / S brake; phones: Gas and Brake pedals or pressing the right / left half of the field. A fuel meter above the field. In development, `window.__pandaDrive()` returns the live state.

## Bamboo Rally (built)

`src/games/bamboo-rally/`, solo, category `arcade`: top-down kart racing with our own name, tracks and art. Three laps against three AI panda racers on three tracks (Meadow Loop, Lantern Town, Mountain Pass); best time per track in `settings.bestTimes` (`bamboo-rally-<track id>`).
- `engine.ts`: tracks are closed loops of control points smoothed with Catmull-Rom (`pathOf`, cumulative distance), with a width and boost pads at lap fractions. Karts accelerate on their own; steering grows with speed; grip removes sideways slip (less while drifting); grass caps the speed; a drift held through a turn gives a mini-turbo on release; boost pads; karts bump. Laps count when crossing the start line forwards after the half-way mark; standings by finish time, then progress. AI karts steer at a point ahead on their own lane and slow for bends by their skill. The race ends when you finish (the rest are placed in their current order).
- `render.ts`: a follow camera over a world baked once per track and theme (striped grass, tufts, flowers, trees and bamboo clumps away from the track, kerbs in red and white, asphalt, centre dashes, a chequered start line); pulsing boost chevrons; karts with panda drivers, shadows, boost flames; skid marks, drift sparks, grass dust; a minimap; the countdown. Colours are `--br-*` tokens.
- Controls: ← → / A D steer, ↓ / S brake, Space or Shift to drift; on phones Left, Right, Drift and Brake hold buttons. In development, `window.__bambooRally()` returns the race and `window.__bambooRallyPath` the path helper.

## Panda Raid (built)

`src/games/panda-raid/`, solo, category `strategy`: a raid game inspired by base-attack strategy games (Clash of Clans' idea of deploying troops at a fort), with our own name, units and art. Campaign of 12 forts; stars in `settings.bestScores` (`panda-raid-1` … = stars 1–3); a star opens the next fort.
- `engine.ts`: 20 × 20 tile field, 30 Hz, seeded forts (`buildFort(level)`: town hall, cannons, archer towers, mortars, storages, huts; wall rings with gaps that close as levels rise, an inner ring from fort 7). Troops: warrior (melee), archer (range 3.3), big panda (lots of hit points, goes for defences), firecracker (runs at walls and blows them up). Army grows with the level (`armyFor`). Pathing is a cost map (Dijkstra on the grid) where walls are passable at a cost of 9 tiles, so troops go round walls when that's short and stop to break the wall in their path when it isn't; diagonal corner-cutting is blocked; failed paths retry after a second. Defences: cannon (single target), tower (fast arrows), mortar (slow arcing splash, minimum range). Deploy only more than 1.2 tiles from standing buildings. Stars: 50%, town hall, 100%. Ends at 2:30, when the army is gone, at 100%, or on End Battle.
- `render.ts`: grass field, a tiered pagoda hall, cannons that turn to aim, wooden archer towers with a panda archer, stone mortars, storage stacks, huts, walls that join up, rubble and smoke for fallen buildings, health bars, panda troops in their kit, cannonballs, arrows and arcing mortar shells with shadows, hit sparks, a red overlay where you can't deploy while a troop is selected. Colours are `--pr-*` tokens.
- `setup.tsx` is the campaign map; `play.tsx` the battle (troop tray, tap or hold-and-drag to deploy, stars, percent, clock, result with Next Fort). In development, `window.__pandaRaid()` returns the live battle.

## Panda Puck (built)

`src/games/panda-puck/`, 1–2 players, category `arcade`: air hockey with our own name and look. Modes: vs Panda Bot and pass and play on one device (no online yet).
- `engine.ts`: portrait table 400 × 640, goals 150 wide, puck r 15, mallets r 27, 60 Hz with 4 sub-steps. Mallets chase where their player points (capped at 1,700 px/s) inside their own half and pass their speed to the puck; rails bounce (0.88), light friction, puck speed capped. The player who conceded serves. First to 5, 7 or 10. Bot (seat 1, top): guards in front of its goal, meets an incoming puck where it will cross, or comes from behind a puck in its half to strike towards the goal; levels differ by top speed (380 / 650 / 1,100 px/s) and aim error.
- `render.ts`: table baked per theme and size (rail, ice-white surface with air holes, centre line and circle, blue lines, goal creases, slots, sheen); glossy mallets in the player colours with a panda knob; puck with a glow trail; sparks on hard hits; goal flash and shake; scores painted on the ice. Colours are `--pk-*` tokens.
- Controls: vs bot, the mouse / a finger / arrow keys move your mallet; pass and play, each touch belongs to the half it starts in (two fingers at once), keyboard arrows (bottom) and W A S D (top). In development, `window.__pandaPuck()` returns the live state.

## Panda Scribble (built)

`src/games/panda-scribble/`, 2 players, category `party`: a 1v1 draw-and-guess game with our own name and words. Players take turns; the drawer picks one of three words (easy, medium, hard in Mixed) and draws; the other guesses. 3, 5 or 8 rounds each, 60/80/100 s to draw.
- `words.ts`: about 540 drawable words written for the game, in Easy / Medium / Hard.
- `room.ts` (pure, tested): seats p0/p1 (later joiners watch), host settings, start / again, choose (15 s, then the first word), ink (`ink` new stroke, `inkMore` points, `undo`, `clear`; drawer only; strokes are whole numbers 0–1000 on a 4:3 pad, capped), guesses (right: 50–300 for the guesser by speed and 60% of that for the drawer; one letter off: a private "close!"; the drawer can't type the word), letter hints at 50% and 80% of the time (`hintFor`), `timeup` / `tick` / `next` sent by clients and checked against the server clock. Views never contain the word for the guesser or watchers until the reveal.
- Room server: `ScribbleRoom` (party `scribble-room`, migration `v8`). Drawing actions change the state in memory and are relayed to the others as `ink` messages without a storage write each time (saved with the next real change), to stay inside the free plan's write allowance. `GET /parties/scribble-room/CODE` returns `{ slug: "panda-scribble" }`.
- `sketch.tsx`: the shared pad (paper, smoothed strokes, 8 colours and an eraser, one brush, undo, clear; points batched every 50 ms; callbacks held in refs so a re-render never drops a stroke). `room-screen.tsx`: lobby, word choice, live pad with hint and timer, chat, reveal, results, Play Again. `play.tsx`: pass and play on one device (hand-off screen, pick a word, hold-to-peek, "Got It" / "Give Up").

## Panda Crossing (built)

`src/games/panda-crossing/`, solo, category `arcade`: an endless lane-hopping game (the road-crossing idea) with our own name and look, seen from above.
- `engine.ts`: 11 tiles of 40 px, 16 rows in view, seeded, 60 Hz. Lanes are generated as the panda goes (meadows with bamboo clumps, rocks and bamboo shoots; roads; rivers with logs or lily pads; railway lines), never more than four hard lanes in a row, harder further on. Moving things are placed from the clock alone (`moversAt`, `trainAt`: a train every 5–10 s after a 1.4 s warning). Hops take 0.11 s and queue one ahead; logs carry the panda. Deaths: traffic, water, swept off the edge, train, and a hawk if the panda falls behind the view, which creeps forward faster with distance. Score = furthest row + 5 per shoot.
- `render.ts`: lane textures baked per theme and size (striped meadows with flowers, speckled asphalt with dashed lines, water, gravel with sleepers and rails); vehicles from above (rickshaws, cars, vans, buses with windows and headlights), logs with bark and end rings, lily pads, a long train, a flashing signal, bamboo clumps and rocks, a top-down panda that hops (shadow, stretch) and faces its way, splash rings, a hawk that swoops off with the panda. Colours are `--pc2-*` tokens.
- Controls: arrow keys / WASD (Space hops forward); on phones tap to hop forward, swipe any way, or the arrow pad. In development, `window.__pandaCrossing()` returns the live state.

## Dumpling Drop (built)

`src/games/dumpling-drop/`, solo, category `arcade`: a drop-and-merge physics game (the fruit-merging idea) with our own name and dim sum. Drop pieces into a bamboo steamer; two of a kind that touch merge into the next: pea, edamame, sesame ball, shumai, har gow, soup dumpling, bao bun, lotus bun, custard tart, mooncake, panda bun (two panda buns clear for 500).
- `engine.ts`: our own circle physics (gravity 1500, walls and floor, 3 sub-steps × 4 contact iterations with mass-weighted push-apart, a little bounce and tangential friction so pieces roll), 360 × 560, seeded. The chopsticks hold only the five smallest kinds (weighted to small), 0.55 s between drops. Merges score (n+1)(n+2)/2 for the new kind. Settled pieces above the red line for 2 s end the round.
- `render.ts`: each kind painted once into a sprite (shading, seeds, pleats, roe, fluted crust, pressed mooncake pattern, a panda face) and drawn turned by its roll; a woven steamer with parchment and steam holes, drifting steam, shadows, a dashed red string that thickens in danger, merge rings, steam puffs and pop-ups; chopsticks with a guide line. Colours are `--dd-*` tokens.
- Controls: mouse aims and click drops; phones drag to aim and lift to drop; ← → / A D aim, Space / ↓ / Enter drop. In development, `window.__dumplingDrop()` returns the live state.

## Lantern Pop (built)

`src/games/lantern-pop/`, solo, category `arcade`: a match-three shooter (the bubble-shooter idea) with our own name and look: paper lanterns at a night festival.
- `engine.ts`: hex grid 11 wide (alternate rows shifted by a radius; `parity` flips when the ceiling comes down), R 18, field 396 × 640, 60 Hz with sub-steps. Shots bounce off the sides and snap to the nearest free cell on touch; 3+ of a colour pop (10 each), lanterns no longer hanging from the top drop (20 each, more for big drops). Only colours still on the board are loaded; Swap trades current and next. After `perRow` shots without a pop (8 down to 4 with level) a new row comes in at the top; a lantern past the line ends the game; clearing the board scores a bonus and starts a level with more rows and colours. `trace` gives the aim line (with wall bounces).
- `render.ts`: background baked (indigo sky, stars, out-of-focus festival lanterns, hills, a temple roofline with lit windows); lantern sprites baked per colour (glow, ribbed paper, gold caps, tassel, highlight) and swaying gently; dotted aim line; a panda beside a bamboo launcher holding the next lantern; sparks and paper bits on pops, dropped lanterns tumble; the line turns red when the cluster is close. Colours are `--lp-*` tokens.
- Controls: mouse aims and click fires; on phones drag to aim and lift to fire; ← → / A D aim, Space / ↑ fire, X / ↓ swap, and a Swap button. In development, `window.__lanternPop()` returns the live state.

## Pagoda Stack (built)

`src/games/pagoda-stack/`, solo, category `arcade`: a stacking timing game with our own name and look. Each pagoda storey slides in from alternating sides; drop it and only the overlap stays, the overhang breaks off and tumbles.
- `engine.ts`: field 420 wide, storeys 32 tall, 60 Hz. Speed rises with height (150 to 400). A drop within 5 px is perfect (snaps, full width); three perfects in a row widen the next storey by 12 (up to the start width). A complete miss ends the run; score = storeys.
- `render.ts`: side view; each storey has lacquered pillars, lattice panels (lit at night), a tiled roof with upturned eaves, ridge and lanterns; roof colours cycle. The camera rises; the sky goes from day (sun) to sunset to dusk to a starry night (moon), with clouds and parallax hills. Perfect rings, "Perfect ×n" pop-ups, broken pieces fall and spin, a shake on the miss. Colours are `--ps2-*` tokens.
- Controls: tap or click the canvas, Space, Enter or ↓. Full screen and pause. In development, `window.__pagodaStack()` returns the live state.

## Bamboo Merge (built)

`src/games/bamboo-merge/`, solo, category `classic`: a sliding-merge puzzle (the 2048 idea) with our own name, stages and art. A 4 × 4 bamboo tray; two tiles of the same stage merge into the next: seed, sprout, shoot, stalk, leaf, cane, grove, bao, red panda, baby panda, giant panda (level 11, the goal; "Keep Going" after), then crowned pandas.
- `engine.ts`: pure and immutable, seeded; tiles keep ids so slides animate; each pair merges once per move; a new seed (10% a sprout) after every real move; points double each stage; over when full with no merges.
- `play.tsx`: DOM tiles positioned with CSS transforms (slide 120 ms, merge pop, new-tile appear), absorbed tiles slide in then vanish, arrow keys / WASD / swipes, one Undo, New Game, best score, confetti for the giant panda. `art.tsx` draws each stage. Colours are `--bm-*` tokens (the same in both themes). Shared solo screen parts live in `src/components/game/arcade-ui.tsx`. In development, `window.__bambooMerge` gets and sets the game for browser tests.

## Panda Tanks (built)

`src/games/panda-tanks/`, 2 players, category `arcade`: a real-time top-down tank duel with our own name and look. Two tanks with pandas in the turrets in a walled bamboo courtyard; shells bounce off the walls.
- `engine.ts`: 960 × 600, 40 px grid, 60 Hz, deterministic, changes the state in place. Four hand-made arenas, each built from its top half turned round (point symmetry, so both sides are fair); the arena changes every round. Tanks drive, reverse and turn (circle against wall cells and each other); up to 5 shells each, 0.38 s apart, fading after 6 s or 8 bounces; own shells hit their tank after 0.14 s; shells that meet cancel out. A hit wins the round (both at once: no point); 1.8 s pause, then the next round; first to 3, 5 or 7. `snapshot`/`applySnapshot`/`parseSnapshot` for online.
- `bot.ts`: simulates shells to find a shot (straight; Medium also off one wall, Hard off two), turns and fires; otherwise follows a breadth-first path to the rival; dodges shells about to hit it (Medium sometimes, Hard always); after a few misses it drives somewhere new for a moment. Hard beats Easy most of the time.
- `render.ts`: arena baked once per map (sandstone slabs with grout, grain, cracks and moss; bamboo-bundle walls with nodes and rope bindings, bevels and blurred shadows; warm light). Tanks: rolling treads, a riveted hull in the player colour, a barrel, a panda's head in the turret. Shells glow with trails; tread marks, muzzle flashes, sparks on bounces, explosions with debris, smoke and a shock ring, screen shake. Player colours are read as CSS and converted to hex by painting a pixel (they are `oklch`).
- Controls: pass and play on one keyboard (W A S D + Space, arrows + Enter); against the bot either layout. Touch pads (turn, drive, Fire) on phones, two stacked in pass and play. Full screen and pause.
- Online (`room.ts`, `room-screen.tsx`, party `tank-room`): lobby with two seats and the target; the host's browser runs the world and sends snapshots every 50 ms with the events (sounds and effects) and the last control number it used; the guest sends its controls when they change and every 100 ms, predicts its own tank and replays controls the host hasn't seen (small corrections glide). If a player drops mid-match the other may take the win. If the host reloads mid-match the match restarts at 0–0 (known limit). In development (or a build with `NEXT_PUBLIC_TEST_HOOKS=1`), `window.__pandaTanks()` returns the live world.

## Bamboo Sweeper (built)

`src/games/bamboo-sweeper/`, solo, category `classic`: the mine-finding puzzle with our own name and look (not a copy of any product). Clear a bamboo patch without stepping into a hidden mud pit.
- `engine.ts`: pure and immutable. Easy 9 × 9 (10 pits), Medium 16 × 16 (40), Hard 30 × 16 (99; upright 16 × 30 on phones). Pits are placed on the first dig, never on it or next to it (seeded), so the first dig opens an area. Flood fill for clear tiles, markers, chording (dig an open number's other neighbours when its markers match), win when every safe tile is open (the pits get markers), loss on a pit.
- `play.tsx`: the board is real buttons in a `role="grid"` with roving tabindex (arrow keys, Home/End, Enter digs or chords, F or M marks). Right-click or long-press marks; a Dig/Mark switch for taps. Tiles open in a ripple from the dug tile; a marker is a bamboo stake with a fluttering red ribbon; a lost board shows every pit (mud with bubbles), wrong markers crossed out, and shakes. Leaf confetti on a win. Clock from the first dig; best time per level in `settings.bestTimes` (`bamboo-sweeper-easy` …). Records: a win is `winners: [0]`; a loss records "Mud pits" (bot at that level) as the winner. Tiles stay at least 30 px, so Medium and Hard scroll sideways inside their frame on phones.
- Look: hidden tiles are woven bamboo mat (strips alternate direction tile by tile, with a node band and a bevel); open tiles are packed earth with a noise texture, sunk below the mat; a walnut frame. Colours are `--bs-*` tokens (light and dark), with number colours checked for contrast on the soil. In development, `window.__bambooSweeper.board` is the live board for browser tests.

## Panda Dash (built)

`src/games/panda-dash/`, solo, category `arcade`: an endless runner with our own name and art. A panda runs a forest path through a bamboo valley, faster and faster.
- `engine.ts`: field 720 × 360, y down, the path at `GROUND`, 60 Hz, seeded. Jump on a fresh press (holding it lightens gravity for 0.2 s: a higher jump); ducking in the air drops fast. Obstacles: rocks, logs, bamboo stumps (1–3), low branches (from 1,800 px; duck), crows at three heights (from 3,500 px; jump the low, duck the middle, run under the high). The gap to the next obstacle always leaves room to land and jump again (`speed × 0.78…1.38`). Steamed buns 50. Score = distance × 0.025 + buns.
- `render.ts`: parallax layers baked once and repeated (far ink-wash mountains, misty hills with bamboo, a thin near grove, a dirt path with pebbles and a grassy edge), clouds, a sky that cycles every 700 points through day, sunset, night (moon, stars) and dawn with the sun and moon crossing it. Obstacles baked as sprites (mossy rocks, a log with rings, cut bamboo stumps, a leafy branch, a bun); crows flap live. The panda runs in side view (legs and arm swing, jump and duck poses, dust on landing). Colours are `--pd-*` tokens.
- Lighting (WebGL 2, hand-written, no library; the user allowed plain WebGL here as in Panda Cam): `lit.ts` has the 2D renderer paint five layers (sky, scenery, the path with its things, a material layer, pop-ups) and `gl.ts` lights them in one fragment shader. The material layer holds each thing's silhouette in rgb = roughness, subsurface, class (`MATERIALS` in `render.ts`; class picks fur or glossy). Per pixel: normals from the blurred silhouettes, the painted detail and a procedural noise normal map (fur strands on the panda, grit on the path), a roughness map from the same noise, GGX specular with Schlick Fresnel, a Fresnel rim light, subsurface scattering in thin back-lit parts, screen-space ambient occlusion, soft directional shadows marched along the path towards the sun or moon (`lighting.ts` gives its direction and colour through the day), puddles on the path (`puddlesAt`, cosmetic) with a planar reflection, ripples and moving caustics, layered volumetric mist with light shafts through the bamboo, and ACES filmic tone mapping with vignette and grain. Phones (coarse pointer) take fewer samples, and the resolution drops step by step (to half) when frames run slow. Without WebGL 2 the 2D renderer draws everything (with simple puddles). The canvas has `data-renderer` = `webgl` or `2d`.
- Controls: Space/↑/W jump (hold for higher), ↓/S duck; on phones tap the path to jump, swipe down to duck, or hold the Jump and Duck buttons. In development, `window.__pandaDash()` returns the live state for browser tests.

## Panda Maze (built)

`src/games/panda-maze/`, solo, category `arcade`: a maze-chase game with our own name, maze, characters and looks (not a copy of any arcade game). A panda munches bamboo shoots through a moonlit hedge garden (`MAZE`, 19 × 21, our own layout with a tunnel on row 9 and a den behind a lacquered gate).
- `engine.ts`: tile movement with progress `p` between tiles, turns asked early wait for the next opening, turning back works mid-tile. Four critters, each with its own target: fox (the panda), raccoon (three tiles ahead), badger (the far side of the panda from the fox), hedgehog (follows from more than six tiles away, otherwise goes home). Scatter and chase waves, then chase. A paper lantern scares them (7 s, shorter each level): catches score 200, 400, 800, 1,600 and the caught one runs home. A peach under the den twice a level (100 × level). Three lives; clearing the garden starts a faster level. Seeded.
- `render.ts`: baked once: stone flagstones with mortar, speckles and moss; hedges built from the wall tiles (rounded outer corners), with a blurred shadow, leaf texture, a lit top edge and a shaded bottom edge; the den's wooden floor and gate; moonlight and a vignette. Live: lanterns sway with warm light pools, shoots, the peach, the panda (munching, facing its way, spinning away when caught) and the critters (eyes look ahead). Scared critters keep their faces but turn frosty blue, tremble and sweat; caught ones go see-through with circling stars. Colours are `--pm-*` tokens (the same in both themes).
- Controls: arrow keys or WASD, swipes, and an arrow pad on phones. In development, `window.__pandaMaze()` returns the live state for browser tests.

## Bamboo Ninja (built)

`src/games/bamboo-ninja/`, solo, category `arcade`: swipe to slice what's tossed up (our own game in the slicing genre). Classic (three lives; a dropped fruit costs one; cutting a firecracker ends the run) and Zen (90 seconds, no firecrackers), each with its own best score (`?style=classic|zen`).
- `engine.ts`: field 640 × 760, y down, 60 Hz, seeded. Throws aim up and back to the middle; waves get bigger and faster over three minutes. Input is the blade's path as line segments plus a swipe id; a segment within an item's radius slices it. Three or more in one swipe (pausing no longer than 0.28 s) is a combo worth its count. Golden peach: 10 points and double points for 6 s. Frost lotus: the world runs at 45% for 4 s.
- `render.ts`: baked once: a walnut plank wall (grain, knots, seams, a warm light), and for each kind its outside and its cut face (peach and pit, hollow bamboo rings, lychee flesh and seed, dragon fruit seeds, mango stone, bun filling, lotus-root holes, firecracker with a lit fuse). Halves tumble apart, juice drops fly and splash the wall (fading over five seconds), the blade leaves a tapered glowing trail, lanterns sway and flicker, frost and gold edges show the power-ups, a firecracker flashes, sparks and shakes. Colours are `--bn-*` tokens (the same in both themes).
- Mouse: hold the button and swipe (so moving the mouse doesn't slice). Touch: one finger slices. In development, `window.__bambooNinja()` returns the live state for browser tests.

## Memory Match (built)

`src/games/memory-match/`: 1–4 players (one player is solo, counting turns); pass and play, bot, online through `TurnRoom`. Variants: 24 Cards (default, 6 × 4), 16 Cards (4 × 4), 36 Cards (6 × 6).
- Turn over two cards: a pair scores and you go again; a miss stays up for a moment (`revealed` + `settle`, 1.15 s, "Have a good look…") and the next player goes. Most pairs wins; leaders share; an all-way tie is a draw.
- Hidden information: `viewFor` replaces the face of every face-down card with `HIDDEN`, so online players only ever receive faces that are showing.
- Bot: reads the full state but only "remembers" cards that have been shown (`seen`), recalling each with a chance by level (Easy 0.3, Medium 0.65, Hard 0.96). Hard beats Easy in over 70% of games.
- Art (`art.tsx`): 18 hand-drawn SVG pictures (panda, bamboo, lantern, bao, koi, lotus, plum blossom, teapot, fan, moon, mountain, red panda, crane, peach, kite, drum, umbrella, ginkgo) with shared gradients (`CardDefs`, once per page); ivory paper fronts with a gold frame, deep jade backs with a gold lattice and a panda medallion; paper grain from a tiny SVG noise image. Cards flip in 3D (CSS, still when animations are off); a found pair shimmers once and carries the finder's colour dot. Colours are `--mm-*` tokens, the same in both themes.

## Panda Jump (built)

`src/games/panda-jump/`, solo, category `arcade`: a panda bounces up a misty valley from bamboo pole to bamboo pole (our own game; the genre of endless jumpers).
- `engine.ts`: world y up, fixed 60 Hz step, seeded (mulberry32). Jump 980 px/s (about 250 px), springs about 700 px, a bamboo-copter flies 2.6 s. Poles: bamboo, moving (rope-tied, sliding), cracked (one bounce, then break) and cloud (holds once, fades). The climbing path is always reachable (`pathGap` grows from 96 to 210 px, below the jump height); extra poles off the path are the tricky ones. Hornets from 120 m: land on one for 50, touch one any other way and it stings. Bao buns 25. Score = metres (40 px each) + bonus; falling off the bottom ends the run.
- `render.ts`: everything baked once into offscreen canvases at the screen's pixel density: four ink-wash mountain ranges with brush strokes, pines and a pagoda; the bamboo grove and grass at the start; stone pillars in the mist mid-climb; lit clouds; poles with fibres, nodes, cut ends, leaves and rope; a shaded panda with fur strokes in four poses (squash and stretch when drawn). The sky blends dawn → day → golden hour → dusk → night (stars, moon) with height. A soft vignette and faint film grain on top. Colours are `--pj-*` tokens (deeper in dark mode).
- Controls: the panda heads for the mouse or a finger; arrow keys or A/D. Best score per device; games are saved like the other arcade games. In development, `window.__pandaJump()` returns the live state for browser tests.

## Panda Bowl (built)

`src/games/panda-bowl/`: ten-pin bowling for 1–4 (one player is solo), pass and play, bot, online through `TurnRoom`. Panda pins, real scoring (strikes, spares, the tenth frame's bonus balls, up to 300); players bowl whole frames in turn.
- `physics.ts`: a top-down lane in centimetres, deterministic like pool (fixed step, sqrt only). The ball curves only on the dry back of the lane (`hook`); a pin falls once hit faster than `KNOCK`; wide balls drop into the gutter and hit nothing. About 0.4 ms a roll.
- Drawn in perspective (`render.ts`: `project()` maps lane points onto a narrowing lane; pins and ball are drawn 1.7× so they read far away). Controls: Spot, Aim, Curve and Power sliders; press anywhere and pull down (to one side to aim); keyboard A/D, arrows, Q/E, Enter.
- Bot: tries rolls in the real physics and wobbles; Hard averages about 140, Easy about 80. Colours are `--bw-*` tokens.

## UNO-style card game (idea)

Shedding cards by matching colour or number, with skip, reverse, draw two, wild and wild draw four; call out when you're down to one card.

- **Name and art:** "UNO" is a Mattel trademark and its card design is theirs, so ours needs its own name (for example "Panda Cards" or "Last Card") and our own deck look; the matching-and-shedding rules (like the public-domain game Crazy Eights) are fine to use.
- Hidden hands: each player sees only their own cards (`viewFor`); the room server shuffles and deals so nobody can see the deck.
- Players: 2–4, vs bots and online; pass and play is awkward with hidden hands (it would need a hand-over screen between turns, as Sea Battle does).
- Rules to settle: the "one card left" call (a button, with a penalty if someone catches you), stacking draw cards or not, and points across rounds or single games.
- Bot: plays a matching card, saving wilds; picks the colour it holds most of.

## Ludo (built)

`src/games/ludo/`: 2–4 players (two sit in opposite corners), pass and play, bot, online through `TurnRoom`. Roll a 6 to bring a token out; a 6, a capture or getting home rolls again; three 6s lose the turn; landing on a rival sends it home except on the star and start squares; the centre needs the exact roll. The die comes from a seed in the state (`viewFor` hides it), so the server rolls online. Board: an SVG 15×15 grid built from one corner's track and turned for the others; tokens slide square by square (`settle`). Bot: Easy random; Medium and Hard weigh captures, getting home, leaving base, safe squares and danger. Colours are `--lu-*` tokens.

## Snakes & Ladders (built)

`src/games/snakes-and-ladders/`: 2–4 players, pass and play, bot (it just rolls), online through `TurnRoom`. Our own layout of 7 ladders and 9 snakes (`LADDERS`, `SNAKES` in `engine.ts`); a 6 rolls again (up to three in a row); land exactly on 100 to win. The token hops square by square, then climbs or slides along the snake's curve. Colours are `--sn-*` tokens.

## Bamboo Valley (step 1 built: pass and play)

`src/games/bamboo-valley/`: a hex-island building and trading game for 2–6 (our own name, theme and art; nothing from Catan). Resources: bamboo, clay, tea, rice, stone. Huts (1 point), pagodas (2), paths; a raccoon blocks a tile and steals; fortune cards (Guard Panda, Lantern, Builders, Harvest, Market Day); Longest Path and Biggest Patrol; harbours 3:1 and 2:1; trade offers to one player at a time (`offer` then `reply`). First to 10 on your own turn.
- `board-graph.ts`: hexes in doubled integer coordinates, so corners and sides have exact keys; 19 tiles for 2–4, 30 for 5–6. Six player colours (`player-5` violet, `player-6` red).
- 5–6 players: the bigger valley, and an "extra" phase after each turn where the others may build (no trading).
- Dice, the card deck and steals come from a seed in the state (`viewFor` hides it, the deck and others' hands), so the room server can referee online play.
- Pass and play covers each player's hand when the device changes hands (not during setup).
- Next (step 2): online rooms (`"online"` in `meta.modes`, the engine in `ONLINE_GAMES`, a worker deploy, testing with 2–6 browsers), then a bot.

## Who's That Panda? (built)

`src/games/whos-that-panda/`: a face-guessing game for two (our own name and 24 pandas drawn in code, nothing from Guess Who?); pass and play, bot, online through `TurnRoom`.
- Two game types (`meta.variants`): **Question List** (pick from 16 questions; the game answers truthfully and flips ruled-out pandas down) and **Ask Anything** (type a question, the rival taps Yes or No, players flip pandas themselves). Ask Anything is offered for pass and play and online only (`GameVariant.modes`), since the bot can't read typed questions.
- Both players pick a secret panda at the same time online (`canAct`); `viewFor` hides the rival's panda (shown as -1) until the end, so the online screen waits for the server instead of predicting.
- On your turn ask one question or name their panda: right wins, wrong loses.
- Pass and play covers each player's board between turns (as in Sea Battle), and shows the asker the answer before passing on.
- Bot (Question List only): keeps the pandas the answers allow and asks the question that splits them most evenly; Easy asks at random, Hard guesses early when a coin flip beats waiting. Hard beats Easy about 3 games in 4.

## Panda Sling (built)

`src/games/panda-sling/`: a slingshot castle duel for two (own name, characters, castles and art); pass and play, bot, online through `TurnRoom`.
- Both sides get the same castle, mirrored (four in `castles.ts`, picked at random each round), with three pandas. Knock out all three to win; after 12 shots each, more pandas left wins, level is a draw.
- Stones: Boulder (unlimited), Triple (splits in three on the way down, 2 a round), Cracker (bursts on landing, 2 a round).
- `physics.ts`: a small deterministic rigid-body solver (boxes and circles, fixed step, only + - * / and sqrt; turns kept as cos/sin pairs). Castles sleep until hit. A shot takes about 2-4 ms, which matters for the room server. `TUMBLE` sets how much falls hurt pandas (raise it for shorter games).
- The bot aims both arcs at each panda in the real physics; `wobble` in `bot.ts` sets the difficulty.

## Carrom (built)

`src/games/carrom/`: 2 players, or 4 in two teams (partners opposite); pass and play, bot, online through `TurnRoom`.
- Two game types (`meta.variants`): **One Board** (clear your men with the queen covered) and **Points to 25** (each board's winner scores the rival men left, plus 3 for the queen while under 22; the break moves one seat on each board).
- Casual rules: the opening team is white. Pocket your own to go again; a rival's man stays in but ends the turn. The queen needs one of your own in first, then a cover in the same or next shot. The last man comes back if the queen isn't covered. Pocketing the striker returns that shot's men plus one.
- `physics.ts` is deterministic like pool's (fixed step, no sin/cos/hypot), with a striker 2.7 times heavier than the men.
- Controls: drag the striker along the line; press anywhere else and pull back to flick. Keyboard: A/D slide, arrows aim and set power, Enter shoots. The board turns so your line is at the bottom (on a shared device, the shooter's).
- Bot: straight shots tried in the real physics; Hard takes under 50 ms a move.

## Checkers (built)

American / English draughts on 8×8 (`src/games/checkers/`): pass and play, Panda Bot and online rooms (`TurnRoom`).

- **Rules** (`engine.ts`): men move one square diagonally forward, kings both ways; captures are compulsory and a capturing piece keeps jumping (a man crowned mid-jump stops); no legal move loses; 40 moves each with no capture and no man moving (80 plies) is a draw. A move is the list of squares the piece visits. Pieces carry stable ids so the board can slide them.
- **Bot** (`bot.ts`): Easy random; Medium 3 plies, sometimes a slightly weaker move; Hard alpha-beta with iterative deepening (up to 10 plies, 50,000 positions, about 0.2 s a move), searching on through captures, valuing kings, advancing men, the centre and the back row.
- **Board** (`board.tsx`, `--ck-*` tokens): wooden squares, glossy pieces in the players' colours with a crown for kings; tap a piece to see its landing spots (and the hops of a multi-jump), tap a spot to move; the piece slides hop by hop, captured pieces fade, movable pieces glow when a capture is forced, the last move is highlighted. Online, seat 1 sees the board turned round. Dark squares are buttons with labels and arrow-key focus.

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

## 8-Ball Pool (built)

Two players pot their group (solids or stripes), then call a pocket and sink the 8, on a top-down table (`src/games/pool/`). Pass and play, Panda Bot and online rooms.

- **Physics** (`physics.ts`): 200 × 100 cloth, fixed 1/180 s steps (split into up to 4 while a ball moves fast, so a break can reach about real break speed), cushions as segments with pocket jaws. Straight shots only (no spin, at the user's request); the white ball rolls on a little after a full hit. Only + − × ÷ and `Math.sqrt`, so every device and the room server get exactly the same shot; the board replays a shot from `last.before` and `last.move`, and always shows the balls rolling (even with animations turned down: the motion is the game). A full break costs about 1.3 ms.
- **Rules** (`engine.ts`, casual): break from behind the head line; the 8 potted on the break is respotted; groups set by the first legal pot after the break; fouls (scratch, no hit, wrong ball first, no cushion after contact with nothing potted) give ball in hand anywhere; pot your own to go again; call a pocket for the 8; the 8 early, in another pocket or with a foul loses.
- **Controls**: drag anywhere to aim (the cue points away from the finger), pull back for power, let go to shoot; or turn the aim with the arrow buttons, set power with the slider and Take Shot. Ball in hand: drag the white ball. On the 8: tap a pocket or pick one below the table. Keyboard: Left/Right aim (Shift for fine), Up/Down power, Enter shoots. Phones show the table standing up.
- **Bot** (`bot.ts`): ghost-ball shots at its balls into each pocket, tried in the real engine; Hard also tries more powers and looks at its next shot; levels change aim wobble. Hard beat Easy in 7 of 8 test games; a move takes up to about 0.1 s.
- **Waiting for a shot**: `GameDefinition.settle` tells the controller and online rooms how long the last shot rolls, so the next turn, the bot and the result wait for it (`useSettling`, which never skips the wait).

## Rock Blaster (built)

A space shooter in the drifting-rocks genre with our own name, look and code (`src/games/rock-blaster/`; the user pointed at an open-source copy of the arcade classic, which we did not copy). Solo and online versus.

- **Engine** (`engine.ts`): a 1000 × 700 field that wraps, fixed 1/60 s steps, seeded randomness. Ship turns, thrusts with drag, fires (5 bullets at most), hyperspace (random clear spot, short invisibility, cooldown). Rocks 3 sizes (20/50/100 points) split in two; waves of 4 + wave rocks (max 11); big and small saucers (200/1,000) that shoot, the small one aims. Shield after a respawn. Solo: 3 ships, one more every 10,000. `step` updates the world in place (it runs 60 times a second); nothing else is touched.
- **Look** (`render.ts`, `--rb-*` tokens in globals.css, the same in both themes): deep-space gradient with two nebula glows, three parallax star layers, neon strokes drawn three times with additive blending for the glow, panda-ear wing tips on the ships, particle bursts, shock rings, ship shards, score popups, a white flash and screen shake when your ship goes (no shake with animations off). Wave banner in Silkscreen.
- **Controls** (`arena.tsx`): arrows or WASD, Space fire, Down or Shift hyperspace, P pause (solo; also Lantern Pop). Phones and tablets (`pointer-coarse`) get thumb buttons: turn left, turn right, thrust; hyperspace and a big fire button.
- **Online versus** (`room.ts`, `RockRoom` party `rock-room`): 2–4 ships, rounds of 2, 3 or 5 minutes after a 3-2-1 countdown; rival ship 300; most points wins. Each browser flies its own ship and sends its pose and new bullets about 12 times a second; the host's browser runs the rocks and saucers, decides hits and scores, and sends a snapshot 10 times a second; a downed ship reports what hit it so the host can break the rock or score the rival. The room server keeps the lobby, clock and results and only relays the flight messages. If the host leaves, the next player takes over the rocks. Costs: about 3–4 billed requests a second for a 4-player room (incoming WebSocket messages count 20 to 1), well inside the free plan.
- Best score per device in `settings.bestScores`; games save as `solo` ("3,000 points") or `online` ("3 min round").

## Panda Smash (built)

A brick breaker with a panda theme (`src/games/panda-smash/`, solo only at the user's request). The user pointed at an open-source Arkanoid-style game; we wrote our own rules, levels and art (that repo's art is partly a paid pack, so nothing was taken from it).

- **Engine** (`engine.ts`): 640 × 800 field, 1/120 s steps, the ball moves in sub-steps of at most 3 units so it never skips a brick. Paddle angle by hit position (up to 62°); the ball speeds up a little on every paddle hit; a ball never goes flat. Bricks: normal (50), tough 2 or 3 hits (20 a hit, 100/150 to break), bamboo blocks that never break, gift bricks that always drop a power-up (others drop one 13% of the time). Power-ups: wide paddle, three balls (up to 8), slow ball, catch (sticky paddle), extra life. Level clear: 1,000 + 200 per life. 3 lives; after level 15 the levels loop, faster.
- **Levels** (`levels.ts`): 15 hand-made 12-column levels (panda face, bamboo grove, heart, bamboo fence, twin pandas, maze, big panda, …), one string per row.
- **Look** (`render.ts`, `--ps-*` tokens: a bamboo forest by day, by night in dark mode): clay bricks with a light top and shaded bottom, rivets and cracks on tough bricks, sparkling gift bricks, a bamboo paddle with a panda riding it whose eyes follow the ball (sad for a moment when a ball is lost), a panda-face ball with a soft trail, drifting leaves, brick chunks, score popups, power-up rings, a leaf shower on level clear.
- **Controls**: the paddle follows the mouse, or a finger dragging anywhere on the field; click, tap or Space launches; arrows or A/D steer; P pauses (also when the tab is hidden). A served ball launches by itself after 6 seconds.
- Best score in `settings.bestScores`; games save as `solo` ("Level 4 · 6,250 points").

## Panda Train (built)

Snake with a line of baby pandas (`src/games/panda-train/`, solo only at the user's request). The user pointed at a Snake remake; we wrote our own (that repo's music, fonts and some libraries carry other licences, and it uses a company's name and logo, so nothing was taken).

- **Engine** (`engine.ts`): 18 × 18 meadow with a fence (no wrap). The train moves one cell per interval (Chill 0.17 s, Normal 0.125 s, Fast 0.088 s), down to 68% as it grows. Turns queue (up to two) so quick presses make tight corners; a turn straight back is ignored; the first turn starts the run. Bamboo 10 points and one panda; every fifth bite brings a bonus for 40 moves: golden bamboo (50, two pandas) or a bao bun (20, slow motion for 45 moves). Every 8 bites adds two small rock clumps (never ahead of the train, never on the edge lane). `prev` keeps each panda's last cell so the board glides them.
- **Look** (`render.ts`, `--pt-*` tokens: meadow by day, by night in dark mode): checkered grass and tufts, bamboo fence, pandas holding paws (eyes look where the train is going, a blue scarf on the leader, a little bob), bamboo shoots that sway, golden bamboo with a sparkle and a time-left ring, a bao bun, rocks; crumbs and popups when eating, a chomp, dizzy eyes and a shake on a crash.
- **Controls**: arrows or WASD, a swipe on the field (keep the finger down to swipe again), and an arrow pad on phones; Space or P pauses (also when the tab is hidden).
- Best score per speed in `settings.bestScores` (`panda-train-normal`, …); games save as `solo` ("Fast · 340 points").

## Panda Float (built)

A panda floats up holding a balloon (`src/games/panda-float/`, solo). The user remembered a balloon-climbing game and asked for "both": steer the panda, and swat things with a paw. Our own game and art; nothing from avabranch, the repo the user also linked.

- **Engine** (`engine.ts`): a 480 × 780 view, 1/60 s steps; the panda stays low in the view and the world scrolls down as it climbs (95 px/s rising to 250 px/s). The panda glides toward the pointer (or moves with the keys); the balloon follows on a 74 px string like a damped spring, so it swings. Patterns, harder with height (gaps narrow from 170 to 120 by 1,000 m): bamboo walls with a gap (some slide), zigzag pairs, spinning pinwheels, birds crossing, acorns dropping, stars to collect (10). The paw swat (0.2 s, 0.5 s between swats, a fresh press each time) knocks birds and acorns away for 25; walls and pinwheels can't be swatted. Anything touching the balloon or the panda ends the run. Score = metres + stars + swats.
- **Look** (`render.ts`, `--pf-*` tokens): the sky blends from day to sunset (300 m), dusk (600 m) and night (900 m, stars fade in); drifting clouds at different depths, the starting hill with bamboo, a glossy pink balloon with a knot, a panda that tilts as it moves and looks up at its balloon, bamboo walls with leaves at the gap, four-colour pinwheels, flapping birds, acorns, twinkling stars; feathers, sparkles, popups, a swat arc, and rubber shreds and a fall when the balloon pops.
- **Controls**: mouse to steer and click to swat; ← → and Space; on phones drag to steer and tap (or tap with a second finger) to swat; P pauses.
- Best score in `settings.bestScores`; games save as `solo` ("420 m · 515 points").

## Panda Cam (built)

A camera with panda filters, in the catalog under the new **Fun** category (`src/games/panda-cam/`, `kind: "custom"`, mode `solo`, 1–4 faces).
- Face tracking: MediaPipe Face Landmarker (Apache-2.0) in the browser, up to 4 faces, GPU with a CPU fallback. The WASM files are copied from `node_modules` into `public/mediapipe/` by `scripts/copy-mediapipe.mjs` (postinstall, predev, prebuild; git-ignored); the model is `public/models/face_landmarker.task`. Nothing is fetched from Google at run time and the picture never leaves the device.
- Filters (canvas paths, no image files): Panda (ears, eye patches with the eyes cut out, nose, blush), Panda Shades, Bamboo Crown, Sleepy Panda (nightcap, floating Zs), Hearts (an open mouth sends out hearts), No Filter. Tints: Natural, Black & White, Warm, Bamboo, Blossom.
- Capture: photos (JPEG) and clips up to 10 seconds (MP4 where the browser records it, otherwise WebM; silent, the microphone is never asked for), 3-second timer, front/back camera switch, flash and shutter sound. Shots stay in the tab (object URLs) with Download, Share (where the browser can share files) and Delete.
- 3D props: `face.ts` works out the head pose (right/up/forward axes and the true face width) from the landmarks' depth; `project` and `planeTransform` place ears, shades, crown and nightcap on the head so they turn and tilt with it (shades get arms that show when the head turns). The 2D versions are kept as the fallback for devices without WebGL.
- 3D filters (plain WebGL 1, no library, only in Panda Cam): `gl.ts` draws, per face, (1) the face mesh into the depth buffer only, so props behind the head are hidden, (2) the props, lit with a light from the top left (`props3d.ts`: furry ears as ellipsoids, round glasses as tori with lenses and arms, a bamboo crown of tubes with joints and leaves, a nightcap cone with a fluffy brim and pompom; shapes from `mesh3d.ts`), then (3) the face paint on the mesh (`paint.ts`: white fur, eye patches, a rounded nose with a shine, blush or heart blush, bamboo leaves), so it wraps the face and follows expressions, while the real eyes and mouth show through the mesh's holes. Texture coordinates come from the face seen square on (`faceUV`, retaken once the face looks at the camera). The WebGL canvas is drawn onto the camera canvas each frame, so photos and clips include it; heart eyes and particles stay 2D on top. The triangle list (`mesh-triangles.ts`) is MediaPipe's `FACE_LANDMARKS_TESSELATION` edges taken three at a time (`node -e` with `@mediapipe/tasks-vision`; 852 triangles).
- Bouncy parts: `physics.ts` damped springs pushed by head motion (ears, the nightcap's pompom).
- Expression triggers: the tracker also returns MediaPipe's expression scores; `expressions.ts` reads blink, smile, mouth open, raised eyebrows and kiss, and fires each once per rise (with a cooldown). Panda: eyebrows perk the ears, mouth open throws bamboo leaves, blinks and smiles sparkle. Shades: eyebrows push them up, a smile sweeps a glint. Bamboo Crown: eyebrows grow the bamboo, mouth open showers leaves. Sleepy: closed eyes speed up the Zs, a yawn sends big Zs and swings the pompom. Hearts: a smile gives heart eyes, a kiss or open mouth sends hearts. Each filter shows its hint under the camera.
- Pure, tested helpers: `face.ts` (face frame, head pose, smoothing), `expressions.ts`, `physics.ts` and `capture.ts` (clip format choice, file names, particles with bursts, gravity and spin).
- Not recorded in stats: there is no result to save.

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
- **Video:** free STUN only, no relay (Cloudflare's relay asks for a card). On networks that block direct connections, viewers keep guessing in the chat without the video.

---

## Idea bank (not decided)

Possible games, grouped by kind. Anything modelled on a branded game gets our own name and art (the rules are fine to use; names, card designs and art are not).

### Party (groups, online or one phone)
| Game | Players | Idea |
|------|---------|------|
| Draw & guess (Pictionary-style, own name) | 3–8 online | One player draws, others guess in chat; reuses the charades chat guessing |
| Secret word teams (Codenames-style, own name) | 4–8 | Clue-givers link words on a grid for their team |
| Trivia quiz | 2–8 | Free question list, e.g. Open Trivia DB (CC BY-SA, credit it) |
| Spy among us | 4–10 | Everyone gets the same secret place except one spy who must blend in; vote |
| Word chain | 2–8 | Each word starts with the last letter of the one before, against a timer |
| Two truths and a lie | 3–10 | Type three statements; others vote on the lie |
| Would you rather | 2–10 | Vote on silly choices, results live |
| Emoji movie guess | 2–8 | Guess the film from emojis, using the charades film list |
| Hot potato | 3–10 | A word category and a hidden timer; whoever holds it when it goes off loses |
| Fake definitions (Balderdash-style) | 3–8 | Invent a meaning for a rare word; points for fooling others |
| Night village (Werewolf/Mafia-style) | 5–12 | Hidden roles: the village finds the wolves |

### Board and strategy
| Game | Players | Idea |
|------|---------|------|
| Chess | 2 | Bot and online; Easy and Medium bots are enough to start |
| Reversi (own name; "Othello" is a trademark) | 2 | Flip discs; quick to build, good bot |
| Mancala | 2 | Sow seeds round the pits; calm, good with a bot |
| Five in a Row (Gomoku) | 2 | Quick to build, a step up from Tic-Tac-Toe |
| Nine Men's Morris | 2 | Make rows of three to remove pieces |
| Chinese checkers | 2–6 | Star board, hop across to the far side |
| Go (9×9) | 2 | Small board, quick games |
| Hex | 2 | Connect your two sides of a diamond board |
| Blokus-style tiles (own name) | 2–4 | Place shapes corner to corner |
| Quoridor-style (own name) | 2–4 | Race across while placing walls |
| Stratego-style (own name) | 2 | Hidden ranks, capture the flag |
| Backgammon | 2 | Dice and strategy, bot and online |
| Yahtzee-style dice (own name) | 1–4 | Score combinations over 13 rounds; reuses the Ludo dice |

### Cards
| Game | Players | Idea |
|------|---------|------|
| Rummy | 2–6 | Build sets and runs; very popular in India |
| Teen Patti | 3–6 | Indian three-card game, points only (never money) |
| Hearts | 4 | Avoid hearts and the queen of spades |
| Memory match | 1–4 | Flip pairs of panda cards |
| Exploding-style cards (own name and art) | 2–5 | Avoid the bomb card |
| Go Fish / Old Maid | 2–5 | Simple, good for kids |

### Words and puzzles
| Game | Players | Idea |
|------|---------|------|
| Daily word guess (Wordle-style, own name) | 1 | 5 letters in 6 tries; one word a day |
| Word search race | 1–4 | Same grid for everyone, fastest wins |
| Boggle-style (own name) | 1–8 | Find words in a 4×4 letter grid in 2 minutes |
| Crossword tiles (Scrabble-style, own name) | 2–4 | Place letter tiles for points |
| Sudoku | 1 | Daily and practice puzzles |
| Minesweeper | 1 | Built as Bamboo Sweeper |
| 2048-style (own name) | 1 | Slide and merge tiles |
| Nonogram | 1 | Picture logic puzzles |
| Sliding puzzle | 1 | Uses the jigsaw pictures |

### Arcade and action
| Game | Players | Idea |
|------|---------|------|
| Mini golf | 1–4 | Reuses the pool and bowling aiming and physics |
| Air hockey | 1v1 one device or online | Fast and fun on phones |
| Panda Kart (top-down racing) | 1–4 online | Short laps, item boxes |
| Bamboo Ninja (slicing) | 1 | Swipe to slice bamboo, avoid bombs |
| Panda Jump | 1 | Endless jumping between platforms |
| Bubble shooter | 1 | Match three colours |
| Tank duel | 2 | Built as Panda Tanks |
| Paddle duel (Pong-style) | 2 | Quick 1v1 on one phone, a player at each end |
| Rhythm tap | 1 | Tap to the beat; music made with Web Audio |
| Tower defence | 1 | Pandas defend the bamboo grove |

### Site extras
- Coin toss, dice and spinner tools (to pick who goes first in real games).
- Daily challenge: one puzzle a day with a streak, guests included.
- Leaderboards for the arcade games' best scores (MongoDB, already in place).
