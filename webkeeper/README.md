# Webkeeper – the couch game, in the repo

The game on the couch's TV (design: [`design/couch-games/`](../../design/couch-games/README.md)). It started in
Claude Design (the Webkeeper Design System project, synced from here by `design/build-wk-bundle.sh` –
[DESIGN-SYSTEM.md](../../design/couch-games/DESIGN-SYSTEM.md)); since 27 October 2026 it's built here, where it can be
run, measured and fixed on real devices. The project's handback it came from is kept unchanged in
[`design/exports/2026-10-26-webkeeper-r2/`](../../design/exports/2026-10-26-webkeeper-r2/).

## Run it

- **On its own:** `npm run dev`, then <http://localhost:5173/webkeeper/index.html>.
- **Straight into the landing:** <http://localhost:5173/webkeeper/index.html?landing> – no title, no scene, and this
  device's save is neither read nor written. For a phone in the same Wi-Fi: `node scripts/webkeeper-serve.mjs 5186`.
- **Three new places, to choose from:** <http://localhost:5173/webkeeper/new/index.html?1>, `?2`, `?3` – keys `1` `2` `3` or the
  buttons change, every change starts the place afresh, no save is read or written. `?0` is the room with the two proofs
  (a woven ground, a bell), `?4` a room made only of its place file. The places are `places/new-0.json` … `new-3.json`; `new-1` is the Offline Fair (`lib/live-fair.js`), `new-2` Click here (`lib/live-crowd.js`), `new-3` the Frozen Page (`lib/live-ice.js`).
- **On the couch:** <http://localhost:5173/#/couch> – Harold climbs aboard, the TV shows the title, and the
  first time he leans in by himself; `[ start ]` plays, full screen (after `sit back`, START on the TV leans
  him in again).
- **The lab:** <http://localhost:5173/webkeeper/index.html?lab>, or `puzzle lab` in the game's menu on its own page: a list
  (`lib/lab.js`), one line for each place. Arrows and Space or a tap choose; in a place Esc goes back to the list, P is its menu.
  The twelve test benches of the puzzles are there as before (`?lab=5` is the fifth on its own, `?lab=1` all of them in a row),
  and as an archive what was built after the meadow: the fair (`?lab=fair`), `noon`, `market`, `ice`, three test pieces of
  shelved stories, `keeper`, `back-soon`, `help`, and last the other meadow, put away (`?lab=meadow`). Every place opens
  straight and its way out is the list. They have names over the lines and a near camera (`fresh: true`, `lib/world.js`);
  nothing in them is saved. What each test bench holds: [04 – Puzzles](../../design/couch-games/04-PUZZLES.md#the-lab).
- **Height:** <http://localhost:5173/webkeeper/index.html?lab=8> – lab 8, storeys seen from Harold's eye (chapter 5): climb
  one and never two, drop any; a push moves what's level with his feet and what won't move he climbs; a letter pushed off an
  edge falls till it lands; a built word is one rigid piece; four letters as a flight of stairs; a lift on the clock; one foot
  over the edge; a crane that carries a word whole.
- **The colours:** <http://localhost:5173/webkeeper/index.html?lab=7> – lab 7, one room (ground, grass, a path, stone, a
  pool that mirrors, a lamp, mist, trees, a sign with loose letters, Harold) and a row of signs along the top, one per page:
  A at a sign paints the whole room in that page's grade, and the line at the top names the page and the screenshot it has
  to pass ([07 – The look](../../design/couch-games/07-LOOK.md#each-pages-colours)).
- **Debug panel:** `debug: on` in the game's menu on its own page (the device remembers it, so it stays on across
  a reload and the lab), or add `?debug` (on its own) or `?wkdebug` (on the couch, since `?debug` is Voyager's own
  debug mode; there Voyager's settings have `debug mode`). On a phone too: that's the point.

## What's here

| file | what it is |
| --- | --- |
| `index.html` | the page: loads the scripts below in order and starts the meadow |
| `lib/webkeeper.js` | the base: palette, the glyph atlas, `screen()` (a canvas in cells), the visible-page check |
| `lib/decisions.js` | the numbers decided in design: grid, motion rate, wind, the ring; each page's colours (`grades`) |
| `lib/brushes.js` | every brush: grass, flowers, water, stone, soil, light; the wind field; `grade()`, a page's colours resolved into the brushes' tints |
| `lib/tree.js`, `lib/cast/*.js` | the trees, and the cast's sprites (Harold, Bug, Mishka, Malifex, the UNIClones, friends) |
| `lib/actors.js` | the cast baked into sprites |
| `lib/bear.js` | Mishka, as the sketch drew him: a small 3D bear in characters, humming |
| `lib/layers.js` | the nine layers, their baking and caching |
| `lib/place.js` | place files → layers (build in slices) |
| `lib/room.js` | one area's simulation: walking, the ring, words becoming things |
| `lib/marks.js` | every grass, flower and leaf mark drawn on the GPU (WebGL2), the wind in its vertex shader |
| `lib/field.js` | what pushes in the meadow: a calm breath, one big gust about every ten seconds, Harold's weight and hops, a quack. It moves the picture only – letters keep `windW`, which TREE and BRIDGE are tuned to |
| `lib/alive.js` | the camera without the tremble, Harold's hop, and each tree's branches on springs of their own. Not in the party room (0.1) and not in the lab |
| `lib/live.js` | what moves in a place and no brush paints (`"live"` in its file, each with its settings): `sheet`, a ground that gives · `bell`, a thing with a weight · `plate`, a round plate that a quack turns by half, with the words and the duck on it, and another plate if you like; once a flag is set it can run by itself · `look`, a point that holds the camera · `bar`, shut until its flag is set. It also says who answers a quack, and gathers the letters of all of them into one batch per depth. Its top tells how a kind is made |
| `lib/live-fair.js`, `live-crowd.js`, `live-ice.js` | what is still the three new places' own code. The fair's gate, ride and switch are the engine's, and only its picture is its own; the crowd and the ice aren't the engine's yet ([the plan](../../design/couch-games/ENGINE-PLACES.md)) |
| `lib/world.js` | the meadow: areas joined at their edges (east and west in the list's order; north and south where a place names its `north` or `south`), the camera, input, the title and menu, the frame loop |
| `lib/host.js` | the bridge to Voyager on the couch (messages, both ways – the list is at its top) |
| `lib/debug.js` | the debug panel (only loaded with `?debug` or the menu's `debug: on`) |
| (scenes) | a place's `scenes`: the book's scripts (`design/couch-games/book`), run by `lib/world.js` – lines, bubbles, waits, room events, thoughts in the sky, title cards |
| `lib/sound.js` | the sound, synthesized but for one sample: letters are notes (a pentatonic scale, so any order sounds right and a word is a tune), a word chimes when it becomes, the quack, Mishka's hum, Harold's theme on NES-style voices (two pulse waves, a triangle, noise); on the couch it follows Voyager's sound setting |
| `sounds/mew-1.wav`, `mew-2.wav` | Mishka's mews: the two mews in a real cat's recording, "Cat purr & meow" by Kerzoven on OpenGameArt (CC0), each cut out and crushed to 8 bits at 8 kHz (2 KB each) |
| `places/*.json` | the place files: `0.1-couch.json`, the prologue: the party round the TV (the couch, four beanbags and the snack table, framed as one picture); one per area of chapter 0 (0.2–0.7, and 0.6i, the room inside the yard's homepage: its door leads in, Bug's tunnel leads on to 0.7, the hermit's clearing), `lab.json` + `lab-2.json` … `lab-6.json`, the puzzle lab's first six, `lab-7.json`, the colours, `lab-8.json`, height (`"height"`: every cell a stack of storeys, with `"heights"` built, `"lifts"` on the clock, a pour that `"sets"`, `"cranes"`, words already `"built"`, and the switches `oneFoot`, `climb`, `rideUp`), `lab-9.json`, the rings (the `"rings"` Harold has – held A turns the ring wheel –, a `"ring"` reach, what a quack does on the page: `"quack"`, or `"quacks"` for part of it – unmake, ride, loosen, lift –, colour sight's words in `"sight"`, and words `"built"` from the start), and `lab-10.json` + `lab-10b.json`, carrying (`lab-3` on have `"cells": true`: letters one cell per push, undo, unmaking, crossings, and `"streams"` that carry letters to their x's; `lab-6` adds a `"clock"`, `"currents"`, `"lanes"` and `"deadEnds"` – lib/room.js; `lab-10.json` names `lab-10b.json` as its `"south"`, the area under it, and has the switches `"pocket"`, `"blind"` and `"hoodWord"`, entries with `_` blanks and a `"whole"` plank; `lab-11.json`, the party: the UNIClones' `"orders"` Malifex gives – carry, guard, wait, bridge, copy, paste –, `"pads"` a body holds down, `"idle"` spots where standing still opens something, actors with `"herd"` (Bug: `run`, `pen`, `home`, `lure`) and `"loosens"` (Patch), and letters `"stuck"` or `"buried"`; each lab file marks its `"stations"` with a stored `solve`); `lab-12.json` + `lab-12b.json`, pages that move: `"walls"` that scroll a row on the clock or when a `"thumbs"` thumb is pushed (two walls, opposite ways; a letter on a plate holds one), `"blinks"` solid only on their lit beats (`hold`: the word that keeps one lit), `"tides"` that drift lone letters to the nearest letter marked `attract`, `"windows"` that move whole once their title reads `own` and shut when it reads `close` (the switch `own`: nothing moves whole till it's owned), a round that `"skip"`s back, `"rests"`, a `"scratch"` and `"portals"` (`_self`); and `cast.json`, the cast at size in the world – a test place for the Webkeeper Design System's card (`cards/cast/world.html`), not loaded by the game |
| `fonts/vt323.woff2` | VT323 (SIL Open Font License), served from here so the game never waits on another site |

### Big words, and doors to other places

A word with a `size` lies on something: `{ "id": "no", "text": "NO", "on": "gate", "size": 50, "pitch": 36, "thick": 6 }`. Its letters are letters of the
room, but they have no cell, no quack scatters them, and feet go over them. What they lie on moves them. Whenever they are at rest the room reads them, from left to right, each as it is turned,
and across two things if they stand side by side (only N O S H I X Z are still a letter upside down). `"reads": [{ "reads": "ON", "of": "no", "flag": "open" }]`
sets a flag for as long as that stands there (`in`: only where it lies in that box, in px; `keep`: for good); exits (`needs`), scenes (`on: { flag }`), a `bar` and the word's own colours (`inks`) listen to it. A room of cells can't have such words.
In `live` the order counts: what stands first is drawn under what follows, and a plate comes after the one it lies on. Of two that lie on each other the upper one answers a quack. `places/new-4.json` (`/webkeeper/new/?4`) is a room made of nothing else.

A word can also lie on the ground and slide: give it `px`, its middle, instead of `on`, and put `{ "kind": "slide" }` in `live`. A quack pushes the word he is at away from him, all of it. `loose` names
a letter that hangs loose: the quack knocks it out, what is left closes up, and the letter is a word of its own. Pushed against another word it joins it if the two say something the place's `reads`
know; if not, Harold says what it would be, and it hops off. A word without room round it leaps to the nearest place that has some. A rule can end in a thing:
`{ "reads": "TREE", "flag": "tree", "becomes": "TREE", "at": [49, 26], "h": 18 }` – the letters flash and it stands there, painted beforehand if `at` is given. `{ "kind": "fire" }` burns where such a word lies. `{ "kind": "doorway" }` is light in an opening, a way in one sees from afar.
`places/0.2-home.json` is made of these; `0.2-landing.json`, the landing before it, stays beside it. A place built anew gets a `remade` number, so that an old save doesn't put old letters into it.

An exit with `cells`, `to` and a `file` is a door to a place that stands apart: it is loaded with the area its door is in, built once somebody plays there, and seen alone. Its `hint` stays till he quacks there. With `"afresh": true` it begins from the start
whenever he comes in or the page is loaded again: nothing in it is saved, no flag, no scene played.

**The hour** can follow a flag: `"lights": [{ "needs": "up", "dim": [0.45, 0.5, 0.6], "secs": 1.2 }, …]`. The last one whose
flag stands is what every mark (ground, grass, trees, what stands in front) is multiplied by; over 1 is paler. People,
signs, big words and lines stay as they are. A kind can move small lamps in it, set each frame: `room.st().lamps =
[{ x, y, rad, k }]` in the place's px; where one reaches, the marks are bright and warm.

**Spoken lines** (a scene's `bubble`, or `room.say(text, who, secs)` from a kind) need no setting: the first one in a
place has the speaker's name over it, and so has any said while somebody else stands close. The line goes over the head,
or to the nearest free spot: never on a letter in play, a sign, a face,
another line or what the place keeps clear (`"clear": [[c0, r0, c1, r1]]`), and whole inside the picture. Somebody a
place draws itself speaks with `who` as `{ id, name, x, y, up }`, his feet in px. `arrive` is where Harold lands when he comes back through it. The first two lead from 0.2: from the upper end of the path to the fair, and from its west end to NOON.
`?fair=dense` shows the fair with a second ground (`places/new-1-dense.json`), to choose from; without it the fair is the one Alexander played.

**One camera:** the whole night and every place behind it are seen equally near (`camera.near` in `lib/decisions.js`: the columns and rows of big cells that have to fit in, on whole device pixels). Only the
party has a picture of its own (`fit`), and the lab its old view. A phone held sideways gets fewer rows (`camera.low`), so that Harold is as large as
upright. For something tall a `look` can ask for `far` rows: the camera draws back until they fit in and stays there as long as it holds. Between two nearnesses the picture goes dark for a moment.

Plain scripts, each setting one global (`WK_WORLD`, `WK_BRUSH`, …) – how Claude Design wrote them. They're
served as they are, not bundled, and loaded only when Harold sits down, so the sea's own load doesn't grow.

## Each page's colours

A place's `grade` names its page (`couch`, `meadow`, `camp`, `guestbook`, `midi`, `frames`, `bazaar`, `den`, `site`,
`sea`, `tower`; `night` is the meadow, and `indoors` keeps chapter 0's colours until the couch's grade is judged). The
table is `grades` in `lib/decisions.js`: the five roles of [07 – The look](../../design/couch-games/07-LOOK.md#each-pages-colours),
a `map` that re-keys the palette keys the brushes are written in (the grass's `phosphorDeep`, the moonlight's `tealHi` …),
per-surface overrides, what the layers draw (sign frames, letters at rest, a lamp's flame and halo, fireflies) and the
light (ambient, pools, glow, blinking). `WK_BRUSH.grade(name)` resolves it once; every canvas of the place paints from
its tables, and the sky, the mist, the water's reflections, the prints, the falling leaves and the GPU's lamp glow take
it too. It is done at the source rather than by recolouring the finished frame, so Harold, Mishka, the cast's own
colours and the UI never pass through it, and every tint is still a mix of the palette. The meadow re-keys nothing:
chapter 0 and the prologue are pixel for pixel what they were before the grade was read.

## The debug panel

Everything it shows is measured on the device it runs on:

- **frames:** frames a second; each frame's bake and draw time (median, p90, worst over the last 4 s); a graph
  with the 60 and 30 a second lines; how many frames took over 33 ms
- **the world:** mode, clock, area, Harold's cell, the view in big cells, the zoom, device pixels, GPU marks or
  not, baked memory
- **the areas:** built or not, how long each took, the worst slice, and what's in it (trees, bushes, water,
  reeds, flowers, lamps, light pools, fireflies, the light) counted from its place file
- **the clock:** pause, one frame, ¼× to 4×
- **Harold:** to the start of any area (its name is a button; one not built yet is built first, then he goes)
- **overlays:** the big-cell grid, where Harold can walk (in rooms with streams, the cells a letter can't be left on in red), the area seams, Harold's box and cells – his feet's
  cells in green (two side by side: his sprite's width) (walls, pushes and exits are decided there, not by the sprite) and the grass his walk parts in grey
- **save:** a picture of the canvas; the whole report as JSON (copy or save) – send it with a bug
- **errors:** every error and warning as it happens

` (backquote) folds it away.

## The solver

```bash
node scripts/webkeeper-solve.mjs            # every lab station: searched, and its stored solve replayed
node scripts/webkeeper-solve.mjs --area lab-6 --station loop
node scripts/webkeeper-solve.mjs --replay   # only the stored solves (seconds)
node scripts/webkeeper-solve.mjs --area lab-8 --station foot --height '{"oneFoot":false}'   # a station with a switch flipped
node --test scripts/check-webkeeper-moving.test.mjs   # the clock, currents, lanes, undo, dead ends
node --test scripts/check-webkeeper-carrying.test.mjs # seams top to bottom, the pocket, blind pushes, the hood's word, planks
node --test scripts/check-webkeeper-height.test.mjs   # storeys, H4 both ways, falling, rigid words, the lift, oneFoot, the crane
node --test scripts/check-webkeeper-party.test.mjs    # the orders, pads, Bug herded and lured, loud cells, standing still, Patch
node --test scripts/check-webkeeper-pages.test.mjs    # walls, thumbs, banners, the tide, OWN and CLOSE, the skip, the scratch, rests, _self
```

No browser: `scripts/webkeeper-node.mjs` runs `lib/room.js` (and `lib/place.js`, which paints the room, so water and
holes are where the game has them) in node with a tiny window shim. For each station marked `"puzzle": true` in a cells
room, the solver tries every push, quack, plop and switch, waiting after each for everything to come to rest, and
prints the solution it finds (`U D L R` a cell's step – a step into a letter pushes it – `A`, `B`, `W` to wait for the
lift to reach its other end, to stand still till a spot opens, or on a page that moves for its walls or banners to change, a lowercase letter a ring or, as Malifex, an order – `y`
carry, `u` guard, `t` wait, `b` bridge, `o` copy, `v` paste, `f` follow –, a number after a letter repeats it). In a room with height Harold walks by the game's own
step (up one, down any) and a letter's storey is part of the state. Walking between actions is free; with nothing to steer by the search is breadth first and the
answer the shortest, otherwise best first and short. Each search is bounded (`--states`, `--depth`, `--time`, and it
says so). A station fails – and the run exits with 1 – when it isn't solved and its stored `solve` doesn't replay, or
when its stored `solve` no longer finishes it; `--write` stores the solutions found. CI runs both in the `check` job.

The stored solves only play the lab. `scripts/check-webkeeper-meadow.test.mjs` holds each room of the meadow by a fingerprint of its demo; `check-webkeeper-places.test.mjs` draws the fair beside the
version Alexander played (`scripts/played/`), letter by letter; `check-webkeeper-words.test.mjs` checks big words, their memory and places behind doors.

Stations in `lab` and `lab-2` (loose letters, wind, tracks, Bug) are listed but not searched.

## The clock

One per room, two hands (`lib/room.js`): **beats** in real time at the place's tempo (`"clock": { "beat": 96 }`), and
**clicks** that only come when the player acts – a push, a quack, Malifex's hood or spell, or `A` by water that waits
(a plop: a tick, nothing shaken loose). A place's `"clock": "click"` makes clicks its default; a stream, current or lane
can take its own `"clock"`. Without one, streams tick on a beat of 300 a minute, as fast as they always moved. Undo and
`restart the room` put back the clock and everything on it; the theme plays at a room's beat.

## The headless check

```bash
npm run build && npx vite preview --port 4173 &
node scripts/webkeeper-check.mjs --url http://localhost:4173            # the game on its own
node scripts/webkeeper-check.mjs --url http://localhost:4173 --couch    # through the couch
```

Six screen shapes (desk, very wide, phone and tablet both ways): the time to the title, a walk east of a few game
seconds, the debug panel's numbers, every console error, and a picture of each step, written to
`design/couch-games/checks/latest/` (`report.md`, `report.json`, `sheet.png`). It needs Playwright with its
Chromium (`npm i --no-save playwright`, or `PW=/path/to/node_modules/playwright`).

A shape fails – and the run exits with 1 – when a step times out, the page throws, or PLAY on a fresh night doesn't
start on the couch (0.1). CI (`.github/workflows/check.yml`, the `webkeeper` job) runs it on the phone shape for every
PR; software WebGL builds the desk-sized rooms too slowly there to wait for.

Headless Chromium draws WebGL in software, so its frame rate is a slow machine's, not a phone's: it catches
errors, broken flows and layout, and compares one change with the next. Speed is judged with the debug panel on
real devices.
