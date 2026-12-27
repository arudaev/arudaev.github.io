// room.js – a room you can play (03-GAMEPLAY.md; archive/SCOPE.md §2, §3, §7.5, step 3). A place file (lib/place.js) is built into the layers
// (lib/layers.js) and played: harold walks (smoothly – the world's marks step), the quack loosens every big letter its
// ring reaches, loose letters drift on the wind, fall into holes, get pushed and settle onto the grid about three
// seconds after they were last touched, and settled letters that spell a word in the word book become the thing.
// The cast moves by its own rules (Bug runs his loop and skids when a ring meets him head on), the room's events
// happen by its clock, and its exits lead on. Changing room, the next room is built and baked while this one slides out.
//   const sim = WK_ROOM.sim(scene, { demo })   sim.step(dt, input) · sim.state() → what lib/layers.js draws
//   WK_ROOM.attach(scene)                       scene.at(t): the room's demo, replayed deterministically (the compose card)
//   WK_ROOM.card({ rooms, script, base })        a playable card: loads the rooms, bakes, plays, changes rooms
//   WK_ROOM.bench(rooms, { base, onRoom })      bake time and draw time, separately, for every room (the timing card)
// Input: { x, y } the stick (−1…1), a (quack / act), b (switch to malifex) – held, so a press is its first step.
(function () {
  const D = WK_DECISIONS, PL = WK_PLACE, hash = Webkeeper.hash;
  const COLS = 160, ROWS = 45, GR = D.camera.ground;
  const RING = { speed: D.motion.ring.speed * 8, reach: D.motion.ring.reach * 8 };
  const SETTLE = D.motion.settleAfter, STEP3 = [0.6, 0.3, 0];
  const SPEED = 22, VS = 11;                   // step 3 r2: columns a second across, rows a second up and down (on screen, not scaled down)
  const DT = 1 / 60;
  const DIRS = { east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // the six rings, in the order the guests give them (03-GAMEPLAY.md#the-rings), and the solver's key for each (a
  // lowercase letter in a solve string: `s` is a quack with the slow ring – scripts/webkeeper-solve.mjs)
  const RINGS = ['slow', 'echo', 'sight', 'big', 'blueprint', 'guide'];
  const RING_KEY = { s: 'slow', e: 'echo', c: 'sight', w: 'big', p: 'blueprint', g: 'guide' };
  const RK = Object.assign({ hold: 0.5, slow: 3, echo: 3, big: 2, guide: 16 }, D.motion.ring);
  // the UNIClones' orders and the solver's key for each (a lowercase letter in a solve string, played as Malifex: `y` is A
  // held to carry and let go – scripts/webkeeper-solve.mjs)
  const ORDER_KEY = { y: 'carry', u: 'guard', t: 'wait', b: 'bridge', o: 'copy', v: 'paste', f: 'follow' };

  function sim(sc, o = {}) {
    const p = sc.place, demo = (o.script && p.demo && p.demo[o.script]) || p.demo || {}, words = p.words || [];
    // a place with `cells` (the lab's third area; chapter 1 on – 04-PUZZLES.md): every letter sits on a cell and moves
    // one cell per push, a row of them as one; the quack takes a built word back into its letters instead of
    // scattering them; B undoes (when Malifex isn't there to switch to); a letter can be in a word across and one down
    const CELLS = !!p.cells;
    // a place with `step` too (the lab's fifth area, 30 October): Harold and Malifex move a whole cell at a time, the
    // way the letters do – a tap is one cell, held it repeats after a beat – and a step into a letter pushes that one
    // letter, never two. Its `entries` are guestbook lines that close up when a letter leaves them; Malifex's hood
    // lifts what Harold can't push, and the cat's spell swaps two letters (design/couch-games/04-PUZZLES.md#the-lab)
    // a place with `deadEnds`: a push may leave a letter where it can't be got behind again (see pushCell)
    const DEAD_ENDS = !!p.deadEnds;
    const HIDDEN = words.some((w) => w.hidden);   // (only a place with white-on-white letters looks for them under every step)
    // a word with a `size` is big and lies on something (lib/live.js: a plate that turns): its letters are letters of the room
    // like any other, but what they lie on puts them where they are and turns them, a quack doesn't scatter them, and feet go
    // over them. `reads` says what is read there (read(), below). They have no cell, so a room of cells can't have them
    const LYING = words.filter((w) => w.size), READS = p.reads || [];
    if (LYING.length && (CELLS || p.height)) throw new Error(p.place + ': a word with a size can\'t lie in a room of cells');
    const STEP = CELLS && !!p.step, STEP_T = { col: 0.07, row: 0.12, hold: 0.22, undo: 0.45 };
    // three rules still open in design/couch-games/scenes/OPEN.md, each behind its own switch so the other choice is one
    // flag away (lab 10 has them on; lab 5 has none, and plays as it did):
    // `pocket` – Harold carries one letter: "walk" (the proposal), walking into a loose letter puts it in his pocket;
    //   "stuck", only one a push can't move. A facing an empty cell puts it down there. It goes with him over a seam
    // `blind` – see-and-push: letters written white on white are pushed like any (by Harold, who can't see them)
    // `hoodWord` – the hood, second version: thrown onto a built word it carries the word whole, steered cell by cell;
    //   only Harold's quack lets it down (rule 2: the helper can't finish alone). On a lone letter it lifts as before
    const POCKET = CELLS ? (p.pocket === true ? 'walk' : p.pocket || null) : null;
    const BLIND = STEP && !!p.blind, HOODWORD = STEP && !!p.hoodWord, THROW = 4;
    // a place with `height` too (chapter 5's building site, the clocktower's stair – scenes/chapter-5.md, H1–H7, proposed;
    // the lab's eighth area): every cell has a stack – the ground, what's built there (`heights`: [c0, r0, c1, r1, storeys]),
    // a lift's platform, and letters on that, a storey each – and Harold stands on top of it. He climbs one, never two, and
    // drops any height; a step into a letter level with his feet pushes it, and one that won't move he climbs (H4); a
    // letter pushed over a lower cell falls till it lands; a built word is one rigid piece. Its switches, each the other
    // choice one flag away: oneFoot (H2: he stands while either foot is on something – without it his two feet are never
    // more than a storey apart, and stepping across off an edge he steps off whole), climb (H4: false – a letter that
    // won't move is a wall), rideUp (H4: false – a pushed letter never rides up onto a stuck one)
    const HT = STEP && p.height ? { oneFoot: false, climb: true, rideUp: true, ...(typeof p.height === 'object' ? p.height : {}) } : null;
    const HG = new Uint8Array(COLS * ROWS);
    if (HT) for (const [c0, r0, c1, r1, h] of p.heights || []) for (let r = Math.max(0, r0); r < Math.min(ROWS, r1); r++) for (let c = Math.max(0, c0); c < Math.min(COLS, c1); c++) HG[r * COLS + c] = h;
    // a lift (`lifts`: { cells: [c0, r0, c1, r1], lo, hi, wait }): a platform that goes up a storey a beat on the room's
    // clock, waits `wait` beats at the top, comes down and waits again – where it is follows from the clock alone, so undo
    // and `restart the room` put it back with the clock. What stands on it rides
    const LIFTS = HT ? (p.lifts || []).map((x) => ({ ...x, wait: x.wait ?? 8, n: x.hi - x.lo })) : [];
    // a pour (`sets`: [[c0, r0, c1, r1], ..], 5.6): what lands in it sets where it lands – it holds up what's put on it,
    // but nothing pushes it again (undo and `restart the room` lift it out)
    const SETS = HT ? p.sets || [] : [];
    // a crane (`cranes`: { cab: [c0, r0, c1, r1], stops: [[c, r], [c, r]], hook }, 5.3, a smaller one): A with both feet in
    // its cab works it – the hook takes the built word with a letter on the cell under it, carries it whole to the other
    // stop `hook` storeys up, its shadow sliding under it, and sets it down there as itself; with nothing under it, it
    // swings over empty. Not built: the balance by weight, the box, stops worked one at a time
    const CRANES = HT ? p.cranes || [] : [];
    const liftAt = (c, r) => LIFTS.find((L) => c >= L.cells[0] && c < L.cells[2] && r >= L.cells[1] && r < L.cells[3]) || null;
    // Harold stands on two cells side by side – his sprite's width, the box the eye reads as him – not one: the pair his
    // sprite covers most. Walls, pushes and exits are decided by those two (the cast walk on one)
    const footL = (c) => Math.round(c - 0.5);
    const onHarold = (c, r) => Math.round(st.h.r) === r && (c === footL(st.h.c) || c === footL(st.h.c) + 1);
    let st, walkG, occ, holeG, wallG, streamG, script, undos = [];
    const cellsOf = (w) => w.cells || [...w.text].map((_, j) => (w.dir === 'col' ? [w.at[0], w.at[1] + j] : [w.at[0] + j, w.at[1]]));
    const slots = [];
    // streams (cells rooms, "streams" in the place): a letter pushed into one floats a cell at a time towards the word
    // waiting across the water (its x's – the water runs to them from both ends), steers to a free mark of its own
    // letter and locks in there, in any order; a row pushed in comes in one after another. One with no mark left in
    // that stream washes up on the bank. Two streams may cross: a letter keeps to the one it went into
    const STREAMS = CELLS ? (p.streams || []).map((S) => {
      const path = railCells(S.path), f = [Math.sign(path[path.length - 1][0] - path[0][0]), Math.sign(path[path.length - 1][1] - path[0][1])];
      return { ...S, path, f, w: S.w ?? 3, marks: [...S.word].map((ch, j) => ({ ch, c: S.at[0] + (S.dir === 'col' ? 0 : j), r: S.at[1] + (S.dir === 'col' ? j : 0) })).filter((m) => m.ch !== ' ') };
    }) : [];
    // currents (cells rooms, "currents": the 404 sea, chapter 5's belts): a path of arrows, straight runs that may bend
    // (waypoints, as a track's), or a loop. A letter on one moves a cell along its arrow on each tick of its clock and
    // stops against anything – the bank at the path's end, another letter – so letters stack there, the first in
    // deepest; between ticks it's a letter like any other, and a push can take it off. Nobody stands on one (water, or a
    // moving belt: `belt` draws it as a building site's conveyor, = marks). A cell's arrow: where its next cell is
    // lanes ("lanes": the MIDI hall's floor): a path on the ground, walked on like any; a quack sets each letter on it in
    // reach riding – `ride` cells (4), a cell a tick, stopping against anything, so they stack against its end's wall
    const pathOf = (x) => { const cs = railCells(x.loop ? [...x.path, x.path[0]] : x.path); if (x.loop) cs.pop(); return cs; };
    const CURRENTS = CELLS ? (p.currents || []).map((x) => ({ ...x, cells: pathOf(x) })) : [];
    const LANES = CELLS ? (p.lanes || []).map((x) => ({ ...x, cells: pathOf(x), ride: x.ride ?? 4 })) : [];
    const flowMap = (list) => { const m = new Map(); list.forEach((x, k) => x.cells.forEach(([c, r], j) => m.set(r * COLS + c, { k, j, next: x.cells[j + 1] || (x.loop ? x.cells[0] : null) }))); return m; };
    const curG = flowMap(CURRENTS), laneG = flowMap(LANES);
    const currentAt = (c, r) => curG.get(r * COLS + c) || null, laneAt = (c, r) => laneG.get(r * COLS + c) || null;
    // ── pages that move (the lab's twelfth area, 31 October: 07-LOOK.md "Things move"; scenes chapters 2–4). Each is a
    // place key, so a place without them plays as it did; what they move is in st.mv, kept by undo, the save and the solver:
    // `walls` (3.1, 3.2): a band of cells, solid but for its hole rows, that scrolls a row – every `every` beats `dir`
    //   ways, or when a `thumbs` thumb is pushed (its front wall the way it went, its back wall the other). What stands in
    //   a hole rides with it; a wall waits while Harold stands in it, and a letter on one of its `plates` holds it still
    //   (`label`: the number its plates show)
    // `blinks` (4.1): a banner solid only on its lit beats (`on`, `off`); a letter on it is pushed on a lit beat (a push
    //   on a dark one waits for the next – proposed; `waits: false`, it doesn't happen), standing on its part over a hole
    //   when it goes dark drops Harold a floor (`fall`), and its `text` row reading `hold` (NOW) keeps it lit
    // `tides` (4.3): on crowd floor every lone letter drifts a cell a tick towards the nearest letter marked `attract`,
    //   and stops beside it. The attractor is pushed like a crate; a quack that reaches it clicks it, and a clicked one
    //   stops attracting (`still`: banners lying flat, where the crowd leaves a letter be; a word marked `bolt` won't move)
    // `windows` (4.2): a block pushed whole once its title row reads `own` (OWN) – in a place with `own` a whole thing is
    //   pushed only once owned (lab 10b's plank is owned from the start) – and gone once it reads `close` (CLOSE)
    // `skip` (2.3): every `beats` beats the round ends – Harold and whatever is riding jump back (riders to where they
    //   were quacked, `to: 'round'` to where they were when it began); what was pushed stays
    // `scratch` (2.6): a lane's cells where a rider skips back four cells
    // `rests` (2.5): cells nobody walks on, that a lane crosses: a letter left alone there when its ride ends drops back
    //   to where it was quacked; a word across holds. Here a riding letter spells nothing till its ride ends
    // `portals` (3.4, _self): a frame's edge cell; a letter pushed into it comes out at `out`, shoving the row there on
    // (inBox, a cell in a box, is the party's – below)
    const WALLS = CELLS ? (p.walls || []).map((w) => ({ ...w, H: w.cells[3] - w.cells[1], every: w.every || 0, dir: w.dir || -1 })) : [];
    const THUMBS = CELLS ? (p.thumbs || []).map((t) => ({ ...t, front: WALLS.findIndex((w) => w.id === t.front), back: WALLS.findIndex((w) => w.id === t.back) })) : [];
    const BLINKS = CELLS ? (p.blinks || []).map((b) => ({ on: 1, off: 1, phase: 0, ...b })) : [];
    const TIDES = CELLS ? p.tides || [] : [], WINS = CELLS ? p.windows || [] : [], OWN = CELLS && !!p.own;
    const SKIP = CELLS && p.skip ? { beats: 16, to: 'quacked', ...p.skip } : null;
    const SCRATCH = new Set(CELLS ? (p.scratch || []).map(([c, r]) => r * COLS + c) : []);
    const RESTS = CELLS ? p.rests || [] : [], PORTALS = CELLS ? p.portals || [] : [];
    const MOVERS = WALLS.length + BLINKS.length + TIDES.length + WINS.length + RESTS.length + PORTALS.length + SCRATCH.size > 0 || !!SKIP;
    const wallOf = (c, r) => (WALLS.length ? WALLS.findIndex((w) => inBox(w.cells, c, r)) : -1);
    const holeAtRow = (w, s, i) => w.hole.some((h) => (((h + s) % w.H) + w.H) % w.H === i);
    const wallSolid = (c, r) => { const k = wallOf(c, r); return k >= 0 && !holeAtRow(WALLS[k], st.mv.wsh[k], r - WALLS[k].cells[1]); };
    const blinkAt = (c, r) => (BLINKS.length ? BLINKS.find((B) => inBox(B.cells, c, r)) || null : null);
    const lit = (B) => { const n = B.on + B.off; return !!st.mv.held[B.id] || (((st.clock.beat - B.phase) % n) + n) % n < B.on; };
    const restAt = (c, r) => RESTS.length > 0 && RESTS.some((b) => inBox(b, c, r));
    const riding = (x) => RESTS.length > 0 && x.ride > 0;
    // ── the rings (03-GAMEPLAY.md#the-rings; tap and hold, decided 29 October). A tap of A is the plain quack; held, each
    // half second brings the next ring Harold has – a place's `rings`, in the order he got them (the lab gives him all
    // six) – and letting go quacks with it. One ring a quack. A place's `ring: { reach }` (columns) sizes the plain ring
    // for its rooms (scenes chapter 2 and 4's open question: 28 columns sends half a one-cell room flying)
    const HAVE = (p.rings || []).filter((k) => RINGS.includes(k));
    const REACH = p.ring && p.ring.reach ? p.ring.reach * 8 : RING.reach;
    // what a quack does to a lone letter in a one-cell-a-push room (scenes/OPEN.md, proposed 31 October): one verb a page,
    // the place's `quack` – `unmake` (as before, the default: a built word comes apart, a lane's letter rides, the rest
    // hop), `ride` (the same rule, named for the MIDI hall's lanes), `loosen` (what it reaches comes loose for one tick, the
    // page's wind takes it a cell, and it settles on a cell) or `lift` (the 404 sea: what it reaches is lifted out of the
    // water for the click). `quacks: [{ area, quack, clock }]` gives part of a place its own (the lab's stations side by side)
    const QZ = CELLS ? p.quacks || [] : [];
    const zoneAt = (c, r) => QZ.find((z) => c >= z.area[0] && c < z.area[2] && r >= z.area[1] && r < z.area[3]) || null;
    const verbAt = (c, r) => { const z = zoneAt(c, r); return (z && z.quack) || (CELLS && p.quack) || 'unmake'; };
    const clockAt = (c, r) => { const z = zoneAt(c, r); return (z && z.clock) || HAND; };
    // colour sight's words (`sight`: [{ word, at, dir }]): where a word wants to stand, unmarked – the ring grades the
    // letters lying there, Mastermind's way
    const SIGHT = (p.sight || []).map((T) => ({ word: T.word, cells: cellsOf({ ...T, text: T.word }) }));
    // ── the party (lab 11; the audit's N9, N10, N21, N24, N27 – the code is under `the party`, below). A place's `orders`
    // (the UNIClones', given by Malifex), `pads` (held down by a body), `idle` (standing still opens something), and actors
    // with `herd` (Bug, herded and lured) or `loosens` (Patch). None of it is there in a place without them
    const ORDER_LIST = ['carry', 'guard', 'wait', 'bridge', 'copy', 'paste'];
    const ORDERS = STEP ? (p.orders || []).filter((k) => ORDER_LIST.includes(k)) : [];
    const PADS = CELLS ? p.pads || [] : [], IDLES = CELLS ? p.idle || [] : [];
    const PGATES = new Set([...PADS.map((x) => x.id), ...IDLES.map((x) => x.set)]);
    const BUGS = CELLS && (p.actors || []).some((a) => a.herd);
    const PARTY = !!(ORDERS.length || PADS.length || IDLES.length || BUGS || (p.actors || []).some((a) => a.loosens));
    for (const s of p.solve || []) { const tx = PL.solveText(p, s), w = tx && { text: tx }; if (w) [...w.text].forEach((ch, j) => { if (ch !== ' ') slots.push({ ch, c: s.at[0] + (s.dir === 'col' ? 0 : j), r: s.at[1] + (s.dir === 'col' ? j : 0), by: null }); }); }
    function reset() {
      const hero = (p.actors || []).find((a) => a.who === 'harold') || { at: [80, 30] };
      st = { t: 0, h: { who: 'harold', c: hero.at[0], r: hero.at[1], flip: hero.face !== 'west', moving: false, vx: 0, vy: 0, gone: false, still: 0 }, as: 'harold',
        letters: [], rings: [], becomes: [], cast: [], sayings: [], open: new Set(), flags: {}, keep: {}, fired: new Set(), clock: { beat: 0, ph: 0, click: 0 }, cranes: CRANES.map(() => ({ at: 0, sw: -9 })), exit: null, aWas: false, bWas: false, hint: '', hintTill: -1, counter: null, jam: false,
        pocket: null, hooded: null, echoes: [], guide: null, plan: null, wheel: null,
        clip: null, order: ORDERS[0] || null, owheel: null, loud: [], calm: 0 };
      for (const w of words) if (w.size) [...w.text].forEach((ch, j) => { if (ch !== ' ') st.letters.push({ ch, word: w.id, j, on: w.on, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, size: w.size, pitch: w.pitch || w.size * 0.6, home: [-9, -9], cell: [-9, -9], lv: 0, tall: 1, state: 'lies', rest: false, touched: -99 }); });
      else cellsOf(w).forEach(([c, r], j) => {
        const ch = w.text[j]; if (!ch || ch === ' ' || (w.entry && ch === '_')) return;   // (an entry's _ is a blank: no letter)
        st.letters.push({ ch, word: w.id, j, x: (c + 0.5) * 8, y: (r + 0.5) * 16, z: 0, vx: 0, vy: 0, vz: 0, home: [c, r], cell: [c, r], lv: 0, tall: 1,
          state: w.voice ? 'voice' : w.lying ? 'loose' : 'settled', still: !!w.lying, lying: !!w.lying, touched: -99, voice: !!w.voice, hidden: !!w.hidden, wall: !!w.wall, on: w.on, falls: !!w.falls, reveal: 0,
          // (a `stuck` letter is part of the page: it spells, but no push, hood or pocket moves it; a `buried` one is stuck and
          // under the page – it spells nothing either – till Patch digs it out)
          ...(w.stuck || w.buried ? { stuck: true, stuck0: true, buried: !!w.buried } : {}) });
        // a letter on a track (w.rails, one per letter): it sits on the ground, pushed it hops along its track and
        // nowhere else, and the quack doesn't scatter it (04-PUZZLES.md: the player decides where, not the physics)
        const rl = w.rails && w.rails[j];
        if (rl) { const L = st.letters[st.letters.length - 1]; L.rail = railCells([[c, r], ...rl]); L.ri = 0; L.state = 'settled'; L.still = L.lying = false; }
        else if (CELLS && !w.voice) { const L = st.letters[st.letters.length - 1]; L.state = 'settled'; L.still = L.lying = false; if (w.whole) L.obj = w.id; }
        if (STEP) { const L = st.letters[st.letters.length - 1]; if (w.entry) L.entry = w.id; else if (w.in) L.entry = w.in; if (w.shut) L.shut = w.shut; }
      });
      for (const a of p.actors || []) if (a.who !== 'harold') st.cast.push({ who: a.who, id: a.id || a.who, c: a.at[0], r: a.at[1], flip: a.face !== 'west', pose: a.pose || (a.who === 'bug' ? 'calm' : 'idle'),
        route: a.route, speed: a.speed || 0, u: 0, loop: a.loop !== false, gone: !!a.hidden, skid: -9, moving: false, vx: 0, vy: 0,
        steals: !!a.steals, den: a.den || a.at, job: 'home', rest: 0, carry: null, target: null, hold: a.hold || null, eats: a.eats || null, solid: a.solid || null });
      // a letter already settled in its place holds that place (0.6: E and N lie on the doorstep from the start)
      for (const s of slots) s.by = st.letters.find((l) => l.state === 'settled' && l.cell[0] === s.c && l.cell[1] === s.r && l.ch === s.ch) || null;
      walkG = null; occ = null; script = { i: 0, t0: 0, best: 1e9, since: 0 }; undos = [];
      // (step) Malifex walks behind Harold until he's played, and the unicorns behind Malifex
      if (STEP) for (const a of st.cast) { if (a.who === 'malifex') a.tag = true; if (a.who === 'uniclone') a.order = 'follow'; }
      // (the party) Bug herded keeps his own cell (where he is, while he's drawn on his way there); Patch digs `loosens` times
      if (PARTY) for (const a of st.cast) {
        const d = (p.actors || []).find((x) => (x.id || x.who) === a.id) || {};
        if (d.herd && CELLS) { a.herd = { run: d.run ?? 4, home: d.home || null, set: d.set || null, lure: !!d.lure, smell: d.smell ?? 14, pen: d.pen || null, den: d.den || d.at.slice() }; a.cell = [Math.round(a.c), Math.round(a.r)]; a.tw = null; a.went = null; }
        if (d.loosens) { a.loosens = d.loosens === true ? 1 : d.loosens; a.patch = d.area || null; }
        if (a.who === 'uniclone') { a.duty = null; a.at = null; a.goal = null; a.path = null; a.carry = null; }
      }
      if (STEP) entries();
      if (MOVERS) moversReset();
      if (HT) {
        // (height) each letter stands on top of what's under it, in the order the place lists them; a word marked
        // `built` is one already (a rigid piece from the start), quietly
        occ = null; const tops = new Map();
        for (const l of st.letters) { if (l.voice || l.hidden) continue; const k = l.cell[1] * COLS + l.cell[0]; l.lv = tops.get(k) ?? groundH(l.cell[0], l.cell[1]); tops.set(k, l.lv + 1); }
        for (const w of words) if (w.built) { const ls = st.letters.filter((l) => l.word === w.id); const def = PL.bookOf(w.text); if (def && ls.length) build(w.text, ls, w.dir || 'row'); }
        occ = null; gravity(); for (const l of st.letters) { l.lv0 = l.lv; l.fall = null; }
        st.h.zv = hzAt(footL(st.h.c), Math.round(st.h.r));
      } else {
        // a word that stands built from the start (`built`: the lab's ends for the guide, a lamp the big ring reaches) –
        // quietly: no tune, no `solved`, and no flag, since nobody spelled it
        for (const w of words) if (w.built && PL.bookOf(w.text)) {
          const ls = st.letters.filter((l) => l.word === w.id), at = ls[0].cell.slice(), dir = w.dir || 'row';
          for (const l of ls) l.state = 'word';
          st.becomes.push({ text: w.text, at, dir, t: -99, thing: sc.thing(w.text, at, dir), idx: ls.map((l) => st.letters.indexOf(l)), letters: ls.map((l) => ({ ch: l.ch, x: l.x, y: l.y })) });
          occ = null; walkG = null;
        }
      }
    }
    // a track's waypoints (straight runs along a row or a column) as the cells it passes, in order
    function railCells(pts) {
      const out = [pts[0].slice()];
      for (let k = 1; k < pts.length; k++) {
        let [c, r] = out[out.length - 1]; const [tc, tr] = pts[k];
        while (c !== tc || r !== tr) { if (c !== tc) c += Math.sign(tc - c); else r += Math.sign(tr - r); out.push([c, r]); }
      }
      return out;
    }
    // Harold walking into a letter on a track along it: after a short push it hops one cell that way (and on, while he
    // keeps pushing); against the track, or into anything, it doesn't move
    const PUSH_HOLD = 0.14, QUACK_HOPS = 2;   // a quack hops a letter on its track two cells on
    function pushRail(a, c, r, dx, dy) {
      if (a !== st.h) return;
      const l = occupancy().get(r * COLS + c); if (!l || (!l.rail && !CELLS)) return;
      if (!l.hidden) st.aim = { l, t: st.t };   // (drawn bright while he leans on it: which letter a push moves, beyond doubt – never one he can't see)
      if (st.t - (l.pushLast ?? -9) > 0.12) { l.pushT0 = st.t; l.pushed = false; }
      l.pushLast = st.t;   // held through a hop, the push carries on to the next cell without waiting again
      if (l.state !== 'settled') return;
      if (st.t - l.pushT0 < PUSH_HOLD && !l.pushed) return;
      if (!l.rail) { if (nudge(l, dx, dy)) l.pushed = true; return; }
      // aim assist: any push moves it one cell on towards its place; only a push plainly back along the track (the
      // way it came) takes it back. Pushing up into a letter whose track first runs sideways still moves it on.
      const cur = l.rail[l.ri], back = l.rail[l.ri - 1];
      const backward = back && dx * (back[0] - cur[0]) + dy * (back[1] - cur[1]) > 0;
      if (railHop(l, backward ? l.ri - 1 : l.ri + 1)) l.pushed = true;
    }
    // ── the pocket (a place's `pocket`, proposed – scenes/OPEN.md): Harold carries one letter, shown small beside him. In:
    // walking into a loose letter ("walk"), or into one a push can't move ("stuck"); a full pocket leaves pushing as it
    // was. Out: A facing an empty cell puts it down there – into a line's blank too. It's his, not the room's: it goes
    // with him over a seam (take/leave below), and in the save with the area he's in
    const pocketable = (l) => !!POCKET && !st.pocket && (l.state === 'settled' || (STEP && l.state === 'settling')) && !l.entry && !l.hidden && !l.wall && !l.shut && !l.stuck && !l.rail && !l.voice && !l.obj && l.thumb == null && !l.on
      && !locked(l) && !inWater(l.cell[0], l.cell[1]) && !currentAt(l.cell[0], l.cell[1]);
    function pocketIt(l) {
      mark();
      // (where it came from: put down in this room again, it's the same letter, not a copy)
      st.pocket = { ch: l.ch, home: p.place, i: st.letters.indexOf(l) };
      l.state = 'pocket'; l.z = 0; occ = null; walkG = null;
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
      if (!st.flags.pocketed) { st.flags.pocketed = true; hint('in your pocket – {A} facing an empty cell puts it down', 3.4); }
      click();
    }
    // the cell in front of Harold: the one past his leading foot, or above or below the foot on the side he faces
    function frontCell() {
      const h = st.h, f = h.face || [h.flip ? 1 : -1, 0], L = footL(h.c), R = Math.round(h.r);
      return f[0] ? [f[0] > 0 ? L + 2 : L - 1, R] : [h.flip ? L + 1 : L, R + f[1]];
    }
    function dropIt([c, r]) {
      mark();
      const P = st.pocket; let l = P.home === p.place ? st.letters[P.i] : null;
      if (!(l && l.state === 'pocket' && l.ch === P.ch)) { l = { ch: P.ch, word: 'pocket', j: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, home: [-9, -9], cell: [c, r], state: 'settled', touched: -99, reveal: 0, extra: true }; st.letters.push(l); }
      st.pocket = null;
      l.x = (st.h.c + 0.5) * 8; l.y = (st.h.r + 0.5) * 16 - 12;   // (out of his hand, into its cell)
      settleAt(l, c, r, null); l.s0 = st.t - 0.15;
      if (BLANKS.length) entries();
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
      click();
    }
    // walking into a letter (Harold): the pocket, or a push
    function nudge(l, dx, dy) {
      if (POCKET === 'walk' && pocketable(l)) { pocketIt(l); return 'pocket'; }
      const pc = pushCell(l, dx, dy); if (pc) return pc === 'wait' ? 'wait' : 'push';   // (wait: a banner's letter on a dark beat)
      if (POCKET === 'stuck' && pocketable(l)) { pocketIt(l); return 'pocket'; }
      return false;
    }
    // ── cells: a push moves the letter one cell, and the row of letters in front of it with it, if the cell past the
    // last one is free (ground or a hole – never a wall, another word, or Harold). Nothing else moves them
    function cellFree(c, r) {
      if (c < 0 || r < 1 || c >= COLS || r >= ROWS - 1 || occupancy().has(r * COLS + c)) return false;
      if (wallAt((c + 0.5) * 8, (r + 0.5) * 16) || (PARTY && bodyAt(c, r))) return false;
      if (WALLS.length && wallSolid(c, r)) return false;
      return !!(grid()[r * COLS + c] || holeAt(c, r) || streamAt(c, r) >= 0 || currentAt(c, r)) && !onHarold(c, r);
    }
    function pushCell(l, dx, dy) {
      const firm = (x) => x.state === 'settled' || (STEP && x.state === 'settling');   // (step: a line still closing up can be pushed again at once)
      if (!firm(l) || locked(l) || l.shut) return false;
      if (l.stuck) { if (!st.flags.stuckOnce) { st.flags.stuckOnce = true; hint('stuck in the page', 2.2); } return false; }
      if (l.thumb != null) return pushThumb(l, dx, dy);
      if (l.bolt) { hint('bolted down', 1.8); return false; }
      // (a banner's letter on a dark beat: the push waits for the next lit one – nothing timed fails you)
      if (BLINKS.length) { const B = blinkAt(l.cell[0], l.cell[1]); if (B && !lit(B)) { if (B.waits === false) return false; st.mv.q = { i: st.letters.indexOf(l), dx, dy, h: [st.h.c, st.h.r] }; return 'wait'; } }
      if (l.obj) return pushWhole(l, dx, dy, firm);
      // (step) a letter in an entry is written in: it comes out up or down, never along its line, and not into another line
      if (l.entry && dx) { hint('written in – push it up or down', 2.2); return false; }
      const row = [l], O = occupancy();
      let c = l.cell[0] + dx, r = l.cell[1] + dy;
      for (let x = O.get(r * COLS + c); x; x = O.get(r * COLS + c)) {
        if (!firm(x) || locked(x) || x.shut || x.stuck || x.obj || x.thumb != null || x.bolt || row.length >= 8) return false;
        if (STEP && x.entry) { if (!st.flags.wedged) { st.flags.wedged = true; hint('wedged – free it first', 2.6); } return false; }
        row.push(x); c += dx; r += dy;
      }
      // (_self: the cell past the row is a frame's edge – the front letter goes in, and comes out of the frame's copy)
      if (PORTALS.length) { const P = PORTALS.find((q) => q.in[0] === c && q.in[1] === r && q.dir[0] === dx && q.dir[1] === dy); if (P) return portal(P, row, dx, dy); }
      if (!cellFree(c, r)) return false;
      // (a place with `deadEnds` lets it happen: a designed dead end – a letter left in a cove, across a hole – that undo
      // and `restart the room` put right; 03-GAMEPLAY.md's comfort rules hold as long as those always work)
      if ((STREAMS.length || CURRENTS.length) && !DEAD_ENDS && row.some((x) => { const c2 = x.cell[0] + dx, r2 = x.cell[1] + dy; return !inWater(c2, r2) && !currentAt(c2, r2) && !live(c2, r2); })) { hint('not there – you couldn\'t get behind it again', 2.2); return false; }
      mark();
      const was = l.entry ? l.cell.slice() : null;
      for (let k = row.length - 1; k >= 0; k--) { const x = row[k]; settleAt(x, x.cell[0] + dx, x.cell[1] + dy, null); x.s0 = st.t - 0.22; x.touched = st.t; }
      if (was) closeUp(l, was); else if (BLANKS.length) entries();   // (pushed into a line's blank, it's in the line)
      if (!st.flags.pushedCell) { st.flags.pushedCell = true; hint(STEP && mal() ? 'undo: hold {B}' : 'undo: {undo}', 3); }
      click();
      return true;
    }
    // ── objects pushed whole (a word with `whole`: a plank `====`, a window, the cart – chapter 4's OWN): every cell of it
    // moves one cell per push, as one piece, if every cell it moves into is free; nothing in front is shoved along. A
    // cell of it over a hole holds Harold up (a plank across a ditch); you can't push the one you're standing on
    function pushWhole(l, dx, dy, firm) {
      // (a place with `own`: only a thing that's yours moves – a window whose title reads OWN; and what stands on its
      // title row moves with it)
      const Wn = WINS.find((w) => w.id === l.obj);
      if (OWN && !(Wn && st.mv.own[Wn.id])) { if (!st.flags.notOwned) { st.flags.notOwned = true; hint('it isn\'t yours', 2.2); } return false; }
      const grp = [...st.letters.filter((x) => x.obj === l.obj && x.state !== 'gone'), ...(Wn ? titleOf(Wn).ls : [])];
      if (!grp.every(firm)) return false;
      if (grp.some((x) => onHarold(x.cell[0], x.cell[1])) || (Wn && titleOf(Wn).cells.some(([c, r]) => onHarold(c, r)))) { hint('you\'re standing on it', 1.8); return false; }
      const mine = new Set(grp.map((x) => x.cell[1] * COLS + x.cell[0]));
      if (!grp.every((x) => { const c = x.cell[0] + dx, r = x.cell[1] + dy; return mine.has(r * COLS + c) || cellFree(c, r); })) return false;
      mark();
      for (const x of grp) { settleAt(x, x.cell[0] + dx, x.cell[1] + dy, null); x.s0 = st.t - 0.22; x.touched = st.t; }
      occ = null; walkG = null;
      if (!st.flags.pushedWhole) { st.flags.pushedWhole = true; hint('it moves whole', 2.4); }
      click();
      return true;
    }
    // ── (step) entries: a line of a guestbook. A letter that leaves it (pushed out, lifted, carried off) leaves a gap the
    // rest of the line closes up over, the way text does; an entry that reads as it should (`entry`) is legible and
    // lights up, and when every entry of a gate (`gate`) is legible the gate's own letters (`shut`) are gone
    const ENTRIES = STEP ? words.filter((w) => w.entry).map((w) => ({ id: w.id, want: w.entry, gate: w.gate || null })) : [];
    // an entry's blanks (a `_` in its text, `i ____ this page`): cells of the line with no letter yet. A letter that comes
    // to rest on one – pushed in from above or below, or put down there – is part of the line from then on (1.4, 1.8);
    // a line with blanks is a form, so it doesn't close up when a letter leaves it: the blank is there again
    const BLANKS = STEP ? words.filter((w) => w.entry).flatMap((w) => cellsOf(w).map(([c, r], j) => (w.text[j] === '_' ? { id: w.id, c, r, ch: w.entry[j] } : null)).filter(Boolean)) : [];
    const FORMS = new Set(BLANKS.map((B) => B.id));
    const blankAt = (c, r) => BLANKS.find((B) => B.c === c && B.r === r) || null;
    function lineOf(id) {
      const ls = st.letters.filter((x) => x.entry === id && x.state !== 'gone').sort((a, b) => a.cell[0] - b.cell[0]);
      let t = ''; ls.forEach((x, k) => { if (k) t += ' '.repeat(Math.max(0, x.cell[0] - ls[k - 1].cell[0] - 1)); t += x.ch; });
      return { ls, text: t };
    }
    function closeUp(l, [c0, r0]) {
      const id = l.entry; l.entry = null; l.blank = false; if (!id) return;
      if (!FORMS.has(id)) for (const x of lineOf(id).ls) if (x.cell[1] === r0 && x.cell[0] > c0) { settleAt(x, x.cell[0] - 1, r0, null); x.s0 = st.t - 0.12; }
      entries();
    }
    // (step) a place's `tips`: [{ area: [c0, r0, c1, r1], as: 'harold' | 'malifex' | 'cat', text, say, who, set, unless, after }]
    // – shown once, the first time whoever you play stands in its area (unless a flag is already set; after one is)
    function tips() {
      const m = mal(), as = st.as === 'malifex' ? (m && m.cat ? 'cat' : 'malifex') : 'harold', a = st.as === 'malifex' && m ? m : st.h;
      (p.tips || []).forEach((T, k) => {
        const key = 'tip' + k; if (st.flags[key] || (T.as && T.as !== as) || (T.unless && st.flags[T.unless]) || (T.after && !st.flags[T.after])) return;
        const [c0, r0, c1, r1] = T.area; if (a.c < c0 || a.c > c1 || a.r < r0 || a.r > r1) return;
        st.flags[key] = true; if (T.set) st.flags[T.set] = true; if (T.text) hint(T.text, T.for || 3.4); if (T.say) say(T.say, T.who || (m && m.id) || 'malifex', T.for || 2.6);
      });
    }
    function entries() {
      if (!ENTRIES.length) return;
      // (a letter at rest on a blank joins the line – a hidden one too: it counts where it lands, seen or not)
      for (const B of BLANKS) {
        const x = st.letters.find((l) => l.cell[0] === B.c && l.cell[1] === B.r && !l.entry && !l.voice && !l.obj && (l.state === 'settled' || l.state === 'settling'));
        if (x) { x.entry = B.id; x.blank = true; }
      }
      const gates = new Map();
      for (const E of ENTRIES) {
        const { ls, text } = lineOf(E.id), ok = text === E.want;
        if (ok && !E.ok && st.t > 0.1 && window.WK_SOUND && !o.demo) WK_SOUND.word(E.want);
        // a line that reads right is lit, white-on-white letters in it too: what was written in secret shows
        E.ok = ok; for (const x of ls) { x.legible = ok; if (ok && x.blank) x.hidden = false; }
        if (E.gate) gates.set(E.gate, (gates.get(E.gate) ?? true) && ok);
      }
      for (const [g, ok] of gates) {
        const was = st.open.has(g);
        if (ok) st.open.add(g); else st.open.delete(g);
        st.flags[g] = ok || undefined; if (!ok) delete st.flags[g];
        for (const x of st.letters) if (x.shut === g) x.state = ok ? 'gone' : x.state === 'gone' ? 'settled' : x.state;
        if (ok && !was && st.t > 0.1) { st.flags.solved = true; if (window.WK_SOUND && !o.demo) WK_SOUND.solved(); }
      }
      occ = null; walkG = null;
    }
    // undo (cells only): every letter, every word and Harold back to before the last push or quack
    // (a word's flags and the doors it opened go back too, or an undone word would leave its way on open)
    function mark() {
      if (!CELLS) return;
      const m = mal();
      undos.push({ L: st.letters.map((l) => [l.cell[0], l.cell[1], l.state, l.entry || null, !!l.hidden, l.si ?? null, l.ride || 0, l.idle || 0, !!l.blank, l.lv || 0, l.tall || 1, l.hang || 0, l.hold || 0, l.gd || false]), B: st.becomes.slice(), h: [st.h.c, st.h.r], F: { ...st.flags }, O: [...st.open],
        // (what's in Harold's pocket, a letter put down from it – one more letter than there was – and a word in the hood)
        P: st.pocket && { ...st.pocket }, n: st.letters.length, H: st.hooded && { ...st.hooded },
        M: m ? { c: m.c, r: m.r, cat: !!m.cat, carry: m.carry ? st.letters.indexOf(m.carry) : -1 } : null,
        // (the clock where it stood, and the cast: whatever moves by itself goes back with the letters)
        C: { ...st.clock }, A: st.cast.map((a) => [a.c, a.r, a.u, !!a.gone]), K: st.cranes.map((k) => k.at),
        // (and what the rings left going: an echo still to come, the guide's line)
        E: st.echoes.map((E) => ({ ...E })), G: st.guide ? { ...st.guide } : null,
        // (and the party: the unicorns' orders, the clipboard, Bug's cell, what's loud, what Patch dug out)
        ...(PARTY ? { Y: partyMark() } : {}),
        // (and what moves on the page: the walls' rows, the round's start, what's been clicked, a push waiting for a beat)
        ...(MOVERS ? { MV: JSON.parse(JSON.stringify(st.mv)) } : {}) });
      if (undos.length > 64) undos.shift();
    }
    function undo() {
      const u = undos.pop(); if (!u) { hint('nothing to undo', 1.6); return; }
      if (u.n != null) { st.letters.length = Math.min(st.letters.length, u.n); st.pocket = u.P ? { ...u.P } : null; st.hooded = u.H ? { ...u.H } : null; }
      st.letters.forEach((l, k) => { const v = u.L[k]; if (!v) return; l.cell = [v[0], v[1]]; l.x = (v[0] + 0.5) * 8; l.y = (v[1] + 0.5) * 16; l.z = 0; l.vx = l.vy = l.vz = 0; l.state = v[2] === 'settling' ? 'settled' : v[2]; l.s0 = -9; l.si = v[5]; l.ride = v[6]; l.idle = v[7]; l.lv = v[9] ?? 0; l.tall = v[10] ?? 1; l.hang = v[11] || 0; l.hold = v[12] || 0; l.gd = !!v[13]; l.fall = null; l.wt = null; if (l.cur != null) { l.cur = null; if (l.state === 'afloat') l.state = 'settled'; } });
      if (HT) st.h.zv = null;   // (he's put back where he stood, not dropped there)
      st.clock = { ...u.C }; claims = new Map();
      (u.K || []).forEach((at, k) => { if (st.cranes[k]) { st.cranes[k].at = at; st.cranes[k].sw = -9; } });
      for (const l of st.letters) l.crane = null;
      st.echoes = u.E ? u.E.map((E) => ({ ...E })) : []; st.guide = u.G ? { ...u.G } : null; st.plan = null; st.wheel = null;
      st.rings = [];   // (a quack taken back stops its ring too, or it would still reach letters as it spreads)
      st.cast.forEach((a, k) => { const v = u.A[k]; if (v && a !== mal()) { a.c = v[0]; a.r = v[1]; a.u = v[2]; a.gone = v[3]; a.moving = false; } });
      const words = new Set(['solved', ...[...st.becomes, ...u.B].map((b) => b.text.toLowerCase())]);
      st.becomes = u.B; st.h.c = u.h[0]; st.h.r = u.h[1]; occ = null; walkG = null;
      for (const k of words) { if (u.F[k]) st.flags[k] = true; else delete st.flags[k]; }
      st.open = new Set(u.O);
      if (u.Y) partyUndo(u.Y);
      if (STEP) {
        st.letters.forEach((l, k) => { const v = u.L[k]; if (v) { l.entry = v[3]; l.hidden = v[4]; l.blank = v[8]; } });
        for (const k of Object.keys(st.flags)) if (ENTRIES.some((E) => E.gate === k) && !u.F[k]) delete st.flags[k];
        st.h.step = null; const m = mal();
        if (m && u.M) { m.c = u.M.c; m.r = u.M.r; m.cat = u.M.cat; m.carry = u.M.carry >= 0 ? st.letters[u.M.carry] : null; m.step = null; }
        entries();
      }
      if (MOVERS && u.MV) { st.mv = JSON.parse(JSON.stringify(u.MV)); st.mv.q = null; pageRules(); }
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter('z');
    }
    // a built word quacked (cells): back into its letters where they stand; the ones left in a hole or a wall hop to the
    // nearest free cell Harold can reach, so taking a bridge apart behind you never strands its letters
    // (R: the ring that reached it – a quack is one step for undo, whatever it takes apart on its way out)
    function unmake(l, R) {
      const i = st.letters.indexOf(l), bs = st.becomes.filter((b) => b.idx && b.idx.includes(i)); if (!bs.length) return [];
      if (!R || !R.marked) { mark(); if (R) R.marked = true; }
      st.becomes = st.becomes.filter((b) => !bs.includes(b)); occ = null; walkG = null;
      const still = new Set(st.becomes.flatMap((b) => b.idx || [])), freed = [...new Set(bs.flatMap((b) => b.idx))].filter((k) => !still.has(k)).map((k) => st.letters[k]);
      for (const x of freed) x.state = 'settled';
      occ = null;
      // (and with open ground on all four sides, so it can be pushed on any way – dropped against the bank, a letter
      // could never be got behind again)
      const reach = reachable(), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], beside = (c, r) => N4.some(([a, b]) => reach.has((r + b) * COLS + c + a));
      // (a rest beside it is open too: a word taken apart there stays lined up for the next quack – 2.5)
      const open = (c, r) => N4.every(([a, b]) => ground(c + a, r + b) || restAt(c + a, r + b));
      for (const x of freed) {
        const [c, r] = x.cell; if (grid()[r * COLS + c] && !holeAt(c, r) && !inWater(c, r) && beside(c, r) && open(c, r)) continue;
        land(x, reach);
      }
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
      return freed;
    }
    // the cells Harold can walk to from where he stands (letters in the way count as walls)
    function reachable() {
      const out = new Set(), q = [[footL(st.h.c), Math.round(st.h.r)]];
      while (q.length && out.size < COLS * ROWS) {
        const [c, r] = q.pop(), k = r * COLS + c; if (out.has(k) || !walkable(c, r)) continue;
        out.add(k); q.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
      }
      return out;
    }
    // a letter on a track hops to cell k of it, if that's free (not another letter, not Harold): a quick two-step hop
    function railHop(l, k) {
      const nx = l.rail[k]; if (!nx || l.state !== 'settled') return false;
      const o2 = occupancy().get(nx[1] * COLS + nx[0]); if (o2 && o2 !== l) return false;
      if (onHarold(nx[0], nx[1])) return false;
      for (const s of slots) if (s.by === l) s.by = null;
      const end = k === l.rail.length - 1 ? slots.find((s) => s.c === nx[0] && s.r === nx[1] && s.ch === l.ch && !s.by) : null;
      l.ri = k; settleAt(l, nx[0], nx[1], end || null); l.s0 = st.t - 0.22; l.touched = st.t;
      return true;
    }
    // ── the grids: where feet go (the place's, with words become and doors open), where letters can't go, the holes
    const walkState = () => ({ becomes: HT ? [] : st.becomes.map((b) => ({ text: b.text, at: b.at, dir: b.dir, h: b.h })), open: st.open });
    // (kept by the words and open doors it was made for: an undo, a restart or the solver's search finds it again)
    const walkKept = new Map();
    function grid() {
      if (walkG) return walkG;
      const ws = walkState(), k = ws.becomes.map((b) => b.text + b.at + b.dir).join('|') + '/' + [...ws.open].join(',');
      walkG = walkKept.get(k);
      if (!walkG) { if (walkKept.size > 64) walkKept.clear(); walkKept.set(k, (walkG = sc.walk(ws))); }
      return walkG;
    }
    function statics() {
      if (holeG) return;
      const F = sc.G.fields(); if (!F) return;
      holeG = new Uint8Array(COLS * ROWS); wallG = new Uint8Array(COLS * ROWS);
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const tx = Math.floor(((c + 0.5) * 8 - sc.G.x) / F.cw), ty = Math.floor(((r + 0.5) * 16 - sc.G.y) / F.ch);
        if (tx >= 0 && ty >= 0 && ty < F.rows && tx < F.cols && F.hole[ty * F.cols + tx]) holeG[r * COLS + c] = 1;
      }
      for (const [c0, r0, c1, r1] of sc.feet) for (let r = Math.max(0, Math.floor(r0)); r < Math.min(ROWS, Math.ceil(r1)); r++) for (let c = Math.max(0, Math.floor(c0)); c < Math.min(COLS, Math.ceil(c1)); c++) wallG[r * COLS + c] = 1;
      // a stream's cells: the wet ones within its width of its path (+1: none is a stream)
      streamG = new Int8Array(COLS * ROWS);
      // (the band runs on past the path's ends by its width, as the water drawn round it does)
      STREAMS.forEach((S, k) => { const P0 = S.path[0], P1 = S.path[S.path.length - 1], ends = [];
        for (let e = 1; e <= S.w; e++) ends.push([P0[0] - S.f[0] * e, P0[1] - S.f[1] * e], [P1[0] + S.f[0] * e, P1[1] + S.f[1] * e]);
        for (const [pc, pr] of [...S.path, ...ends]) for (let d = -S.w; d <= S.w; d++) {
        const c = pc + (S.f[1] ? d : 0), r = pr + (S.f[0] ? d : 0); if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        // (wet anywhere in the cell, as lib/place.js's walk grid has it: a cell too wet to walk is one to float in)
        const x0 = Math.floor((c * 8 - sc.G.x) / F.cw), x1 = Math.floor(((c + 1) * 8 - 0.01 - sc.G.x) / F.cw), y0 = Math.floor((r * 16 - sc.G.y) / F.ch), y1 = Math.floor(((r + 1) * 16 - 0.01 - sc.G.y) / F.ch);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y >= 0 && x >= 0 && y < F.rows && x < F.cols && F.wet[y * F.cols + x]) streamG[r * COLS + c] = k + 1;
      } });
    }
    // a solve's `draws` box [c0, r0, c1, r1]: loose letters that blow into it drift to their places as they do along a
    // hole's floor (0.2's clearing, where TREE stands: on open grass nothing else would bring them in)
    const DRAWS = (p.solve || []).map((s) => s.draws).filter(Boolean);
    const drawnIn = (c, r) => DRAWS.some((A) => c >= A[0] && c < A[2] && r >= A[1] && r < A[3]);
    const holeAt = (c, r) => { statics(); return holeG && c >= 0 && r >= 0 && c < COLS && r < ROWS ? holeG[r * COLS + c] : 0; };
    const streamAt = (c, r) => { if (!STREAMS.length) return -1; statics(); return streamG && c >= 0 && r >= 0 && c < COLS && r < ROWS ? streamG[r * COLS + c] - 1 : -1; };
    // a letter on a mark of its own letter in a stream's word is locked in: pushes leave it (a quack takes the word apart)
    const markOf = (S, c, r) => S.marks.some((m) => m.c === c && m.r === r);
    // water a letter floats in (a stream's cell, unless a word laid across it – a bridge – made it ground)
    const inWater = (c, r) => streamAt(c, r) >= 0 && !grid()[r * COLS + c];
    const ground = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !!grid()[r * COLS + c] && !holeAt(c, r) && !inWater(c, r) && !currentAt(c, r) && !wallAt((c + 0.5) * 8, (r + 0.5) * 16);
    // where a letter may go, in a room with streams: a cell it can still be pushed on from, all the way into some water
    // (Harold able to stand behind it at every step). Found backwards from the water; a push that would leave a letter
    // anywhere else – a corner, the far side of a hedge – doesn't happen, so no letter is ever lost to a wall
    // (one map for each walk grid: the grids are kept, so an undo or a word taken apart finds its map again)
    const liveOf = new WeakMap();
    function live(c, r) {
      if (!STREAMS.length && !CURRENTS.length) return true;
      const g = grid();
      let liveG = liveOf.get(g);
      if (!liveG) {
        liveG = new Uint8Array(COLS * ROWS); liveOf.set(g, liveG); const q = [];
        for (let i = 0; i < COLS * ROWS; i++) if (inWater(i % COLS, (i / COLS) | 0) || currentAt(i % COLS, (i / COLS) | 0)) { liveG[i] = 1; q.push(i); }
        while (q.length) {
          const i = q.pop(), c0 = i % COLS, r0 = (i / COLS) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const xc = c0 - dx, xr = r0 - dy, j = xr * COLS + xc;   // a letter here, pushed from (xc - dx, xr - dy), lands on a live cell
            // (Harold is two cells wide: pushing across, both stand behind it; up or down, one beside the other)
            const behind = dx ? ground(xc - dx, xr) && ground(xc - 2 * dx, xr) : ground(xc, xr - dy) && (ground(xc - 1, xr - dy) || ground(xc + 1, xr - dy));
            if (xc < 0 || xr < 0 || xc >= COLS || xr >= ROWS || liveG[j] || !ground(xc, xr) || !behind) continue;
            liveG[j] = 1; q.push(j);
          }
        }
      }
      return c >= 0 && r >= 0 && c < COLS && r < ROWS && !!liveG[r * COLS + c];
    }
    const locked = (l) => l.state === 'settled' && STREAMS.some((S) => S.marks.some((m) => m.c === l.cell[0] && m.r === l.cell[1] && m.ch === l.ch));
    const doorShut = (c, r) => sc.doors.some((d) => !st.open.has(d.id) && c >= d.cells[0] && c < d.cells[2] && r >= d.cells[1] && r < d.cells[3]);
    const wallAt = (x, y) => { statics(); const c = Math.floor(x / 8), r = Math.floor(y / 16); if (c < 0 || r < 1 || c >= COLS || r >= ROWS - 1) return true; return (wallG && wallG[r * COLS + c]) || doorShut(c, r); };
    // (keyed by cell and storey – a letter fills one storey, a grown one `tall` of them; without height every letter is on
    // storey 0, so the key is the cell's as it always was. tops: the highest storey a cell's letters reach)
    // (blind: a letter written white on white is in the way of a push like any other – it's there, only not seen)
    const K3 = (c, r, lv = 0) => (lv * ROWS + r) * COLS + c;
    let tops = new Map();
    const occupancy = () => {
      if (!occ) {
        occ = new Map(); tops = new Map();
        for (const l of st.letters) if ((l.state === 'settled' || l.state === 'settling' || l.state === 'afloat' || l.state === 'hooded' || (CELLS && l.state === 'word')) && !l.voice && (!l.hidden || BLIND)) {
          const lv = l.lv || 0, n = l.tall || 1, k = l.cell[1] * COLS + l.cell[0];
          for (let j = 0; j < n; j++) occ.set(K3(l.cell[0], l.cell[1], lv + j), l);
          if (HT && (tops.get(k) || 0) < lv + n) tops.set(k, lv + n);
        }
      }
      return occ;
    };
    const blocksFeet = (l) => l.state === 'settled' || l.state === 'settling' || l.state === 'hooded';   // (a word's letters are its thing now: sc.walk decides)
    function walkable(c, r) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
      // (what a place brings of its own can stand in the way, and stop: lib/live.js)
      if (o.solid && o.solid(c, r)) return false;
      // (the party) a body on a cell is in the way; two unicorns lying across a hole are a cell to walk over
      if (PARTY) { if (bodyAt(c, r)) return false; if (bridgeAt(c, r) && !occupancy().get(r * COLS + c)) return true; }
      // a plank lying over a hole holds you up; on the ground it's in the way (walk into it, it's pushed)
      const ob = occupancy().get(r * COLS + c);
      if (ob && ob.obj) return !!holeAt(c, r) && !wallAt((c + 0.5) * 8, (r + 0.5) * 16);
      // (a line's blank is part of the line: a letter goes in, nobody stands in it)
      if (BLANKS.length && blankAt(c, r)) return false;
      // (a scrolling wall is solid but for its hole; a banner over a hole holds you up only while it's lit)
      if (WALLS.length && wallSolid(c, r)) return false;
      if (BLINKS.length && holeAt(c, r)) { const B = blinkAt(c, r); if (B) { if (!lit(B)) return false; const x = occupancy().get(r * COLS + c); return !(x && blocksFeet(x)); } }
      if (!grid()[r * COLS + c] || currentAt(c, r)) return false;
      // someone sitting (an actor's `solid`: [columns wide, rows tall] up from the feet) is walked round, not through
      for (const a of st.cast) if (a.solid && !a.gone && !a.pull && Math.abs(c - a.c) <= a.solid[0] / 2 && r <= Math.round(a.r) && r > a.r - a.solid[1]) return false;
      if (HT) return !wallAt((c + 0.5) * 8, (r + 0.5) * 16);   // (height: letters are something to stand on – hstand decides)
      const l = occupancy().get(r * COLS + c); if (l && blocksFeet(l)) return false;
      // (step) a letter written white on white is still there: nobody walks through it, though only Malifex sees it
      if (STEP && HIDDEN && st.letters.some((x) => x.hidden && x.state === 'settled' && x.cell[0] === c && x.cell[1] === r)) return false;
      return true;
    }
    const mal = () => st.cast.find((a) => a.who === 'malifex' && !a.gone);
    // whom the stick moves, if it isn't Harold: Malifex (B), or whoever a place lets the player be for a while – st.play, the id of
    // one of its cast. Their A is st.press, a count the place looks at. st.lead = [x, y] walks Harold by itself, as if the stick
    // were held that way; what the stick really says is in st.wish, and A is still his
    const steered = () => (st.play ? st.cast.find((a) => a.id === st.play && !a.gone) : st.as === 'malifex' ? mal() : null) || null;
    // (step: a new line replaces the speaker's last one, so two never print over each other)
    // a line over somebody's head; a new one takes the place of his last. The first one in a place says who he is, and so does
    // any said while somebody else stands so close that it could be either's (lib/layers.js draws it, and finds it a free spot).
    // who: harold, one of the cast by id or who, or somebody a place draws itself: { id, name, x, y } (his feet, in px)
    const speaker = (who) => (typeof who === 'object' ? who : who === 'harold' ? st.h : st.cast.find((x) => x.id === who || x.who === who));
    const say = (text, who, dur = 2.4) => {
      if (!o.fresh) { if (STEP) st.sayings = st.sayings.filter((x) => x.who !== who); st.sayings.push({ text, who, till: st.t + dur }); return; }
      const a = speaker(who), id = a && (a === st.h ? 'harold' : a.id || a.who), at = (q) => (q.x != null && q.c == null ? [q.x, q.y] : [(q.c + 0.5) * 8, (q.r + 1) * 16]);
      const close = a && [st.h, ...st.cast].some((q) => q !== a && !q.gone && Math.abs(at(q)[0] - at(a)[0]) < 64 && Math.abs(at(q)[1] - at(a)[1]) < 48);
      const known = st.named || (st.named = {}), name = a && (close || !known[id]) ? a.name || (typeof who === 'object' ? null : String(a === st.h ? 'harold' : a.who || a.id).replace(/^friend:/, '')) : null; if (a && dur > 0.5) known[id] = true;
      st.sayings = st.sayings.filter((x) => speaker(x.who) !== a || !a); st.sayings.push({ text, who, name, full: a && (a.name || (typeof who === 'object' ? null : String(a === st.h ? 'harold' : a.who || a.id).replace(/^friend:/, ''))), till: st.t + dur });
    };
    const hint = (text, dur = 2.6) => { st.hint = text; st.hintTill = st.t + dur; };
    const exitOk = (e) => !e.needs || st.flags[e.needs];

    // the nearest walkable cell to (c, r), rows counting double (the camera's foreshortening); itself if it's open
    // (wide: for Harold, both his cells – he's put down centred on the pair)
    function openNear(c, r, wide) {
      const ok = (cc, rr) => (wide ? walkable(footL(cc), rr) && walkable(footL(cc) + 1, rr) : walkable(Math.round(cc), rr));
      const c0 = Math.round(c), r0 = Math.round(r), h = wide ? 0.5 : 0;
      if (ok(c, r0)) return [c, r];
      let best = null, bd = 1e9;
      for (let dr = -10; dr <= 10; dr++) for (let dc = -24; dc <= 24; dc++) {
        const d = Math.abs(dc) + Math.abs(dr) * 2; if (d >= bd || !ok(c0 + dc + h, r0 + dr)) continue;
        bd = d; best = [c0 + dc + h, r0 + dr];
      }
      return best || [c, r];
    }
    // ── walking: smooth, decided by the feet's cells (Harold's two, the cast's one – not the sprite); an edge or a door
    // with an exit leads on
    function move(a, dx, dy, dt) {
      if (STEP && (a === st.h || a === mal())) { stepMove(a, dx, dy, dt); return; }
      const m = Math.hypot(dx, dy); a.moving = m > 0.15;
      if (!a.moving) { a.vx = a.vy = 0; return; }
      if (m > 1) { dx /= m; dy /= m; }
      if (Math.abs(dx) > 0.2) a.flip = dx > 0;
      a.head = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'w' : 'e') : (dy < 0 ? 'n' : 's');   // the way he's going, for a squad behind him
      // (cells) Harold keeps to the grid's lines, so a push from where a letter looks level with him lands: walking
      // across, he eases onto a whole row – the row of a letter just ahead at his body's height (one above his feet)
      // if there's one, since that's where the eye puts it – and walking up or down, onto a whole column
      if (CELLS && a === st.h) {
        const L = footL(a.c), rr = Math.round(a.r), O = occupancy();
        if (Math.abs(dx) > Math.abs(dy)) {
          // he walks 22 columns a second and 11 rows: the letter is looked for three columns past his leading cell, and
          // right in front of it he waits for the row before stepping on
          const sx = Math.sign(dx), lead = sx > 0 ? L + 1 : L;
          let tr = rr, k = 1;
          for (; k <= 3; k++) {
            const ahead = lead + sx * k, up = O.get((rr - 1) * COLS + ahead);
            if (O.get(rr * COLS + ahead) || !walkable(L + sx * (k - 1), rr - 1) || !walkable(L + 1 + sx * (k - 1), rr - 1)) break;
            if (up && up.state === 'settled' && !locked(up)) { tr = rr - 1; break; }
          }
          dy = Math.max(-1, Math.min(1, (tr - a.r) * 6));
          if (tr !== rr && k === 1) dx = 0;
        } else if (Math.abs(dy) > 0) dx = Math.max(-1, Math.min(1, (L + 0.5 - a.c) * 6)) * Math.abs(dy);   // square on his two columns
      }
      const c0 = a.c, r0 = a.r, nc = a.c + dx * SPEED * dt, nr = a.r + dy * VS * dt;
      // inside something already (it shouldn't happen, but if it does): he can always walk out
      if (a === st.h) { moveWide(a, dx, dy, c0, r0, nc, nr, dt); return; }
      if (!walkable(Math.round(a.c), Math.round(a.r))) { a.c = nc; a.r = nr; a.vx = (a.c - c0) * 8 / dt; a.vy = (a.r - r0) * 16 / dt; return; }
      if (walkable(Math.round(nc), Math.round(a.r))) a.c = nc; else { edge(a, nc, a.r); if (Math.abs(dx) > 0.3) pushRail(a, Math.round(nc), Math.round(a.r), Math.sign(dx), 0); }
      if (walkable(Math.round(a.c), Math.round(nr))) a.r = nr; else { edge(a, a.c, nr); if (Math.abs(dy) > 0.3) pushRail(a, Math.round(a.c), Math.round(nr), 0, Math.sign(dy)); }
      a.vx = (a.c - c0) * 8 / dt; a.vy = (a.r - r0) * 16 / dt;
      if (a === st.h) for (const e of p.exits || []) if (e.cells && !e.press && exitOk(e)) { const [x0, y0, x1, y1] = e.cells, c = Math.round(a.c), r = Math.round(a.r); if (c >= x0 && c < x1 && r >= y0 && r < y1) st.exit = e; }
    }
    // Harold on his two cells: he stands where both are walkable; walking into a letter, the cell that leads pushes it
    // (walking up or down, a letter under either cell is pushed)
    function moveWide(a, dx, dy, c0, r0, nc, nr, dt) {
      const stand = (c, r) => walkable(footL(c), Math.round(r)) && walkable(footL(c) + 1, Math.round(r));
      if (!stand(a.c, a.r)) { a.c = nc; a.r = nr; }
      else {
        if (stand(nc, a.r)) a.c = nc; else { const lead = dx > 0 ? footL(nc) + 1 : footL(nc); edge(a, lead, a.r); if (Math.abs(dx) > 0.3) pushRail(a, lead, Math.round(a.r), Math.sign(dx), 0); }
        if (stand(a.c, nr)) a.r = nr; else { edge(a, a.c, nr); if (Math.abs(dy) > 0.3) for (const c of [footL(a.c), footL(a.c) + 1]) pushRail(a, c, Math.round(nr), 0, Math.sign(dy)); }
      }
      a.vx = (a.c - c0) * 8 / dt; a.vy = (a.r - r0) * 16 / dt;
      for (const e of p.exits || []) if (e.cells && !e.press && exitOk(e)) { const [x0, y0, x1, y1] = e.cells, c = footL(a.c), r = Math.round(a.r); if (c + 1 >= x0 && c < x1 && r >= y0 && r < y1) st.exit = e; }
    }
    // ── (step) a cell at a time. The direction is the stick's main axis; a new direction moves at once, one cell, and
    // only after a beat does a held one keep going. Walking into a letter pushes it – one letter a step: walking across,
    // the one ahead; walking up or down (Harold is two cells wide), the one in the way, or if both are, the one on the
    // side he faces. The letter a step would push is drawn bright before he takes it (st.aim)
    const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
    function letterAt(c, r) { return occupancy().get(r * COLS + c) || null; }
    function nextPush(a, d) {
      if (a !== st.h || !d) return null;
      if (HT) { const L = footL(a.c), R = Math.round(a.r); return hInWay(L, R, d, hzAt(L, R)); }
      const L = footL(a.c), R = Math.round(a.r);
      if (d[0]) return letterAt(d[0] > 0 ? L + 2 : L - 1, R);
      const f = a.flip ? L + 1 : L, b = a.flip ? L : L + 1;
      return letterAt(f, R + d[1]) || letterAt(b, R + d[1]);
    }
    function snap(a) {
      // (an actor walked freely – Malifex following – comes onto the grid where he stands, or the nearest cell he can)
      const wide = a === st.h, ok = (c, r) => (wide ? walkable(c, r) && walkable(c + 1, r) : walkable(c, r));
      const c0 = wide ? footL(a.c) : Math.round(a.c), r0 = Math.round(a.r);
      for (let k = 0; k < 6; k++) for (let dr = -k; dr <= k; dr++) for (let dc = -k * 2; dc <= k * 2; dc++) if (ok(c0 + dc, r0 + dr)) { a.c = c0 + dc + (wide ? 0.5 : 0); a.r = r0 + dr; return; }
      a.c = c0 + (wide ? 0.5 : 0); a.r = r0;
    }
    function stepMove(a, dx, dy, dt) {
      const S = a.step || (a.step = { dir: null, held: 0, n: 0, tw: null }), wide = a === st.h;
      if (!S.tw && !S.on) { snap(a); S.on = true; }
      const big = Math.max(Math.abs(dx), Math.abs(dy)) > 0.35;
      const d = big ? (Math.abs(dx) >= Math.abs(dy) ? [sgn(dx), 0] : [0, sgn(dy)]) : null;
      if (d && S.dir && d[0] === S.dir[0] && d[1] === S.dir[1]) S.held += dt; else { S.dir = d; S.held = 0; S.n = 0; }
      if (d) { if (d[0]) a.flip = d[0] > 0; a.face = d; a.head = d[0] ? (d[0] < 0 ? 'w' : 'e') : (d[1] < 0 ? 'n' : 's'); }
      const face = a.face || [a.flip ? 1 : -1, 0], pre = nextPush(a, face);
      // (never on a letter he can't see: lit, it would give the white-on-white room away)
      if (pre && pre.state === 'settled' && !pre.shut && !pre.hidden && !HT) st.aim = { l: pre, t: st.t };
      // (height) bright if the step pushes it; its top lit if it won't move and he'd climb it (scenes/chapter-5.md, open question 2)
      if (pre && HT && wide) { const L = footL(a.c), R = Math.round(a.r), hz = hzAt(L, R); st.aim = { l: pre, t: st.t, climb: !hplan(pre, face, hz, L, R) }; }
      if (S.tw) {
        S.tw.u = Math.min(1, S.tw.u + dt / S.tw.dur);
        const k = S.tw.u; a.c = S.tw.c0 + (S.tw.c1 - S.tw.c0) * k; a.r = S.tw.r0 + (S.tw.r1 - S.tw.r0) * k; a.moving = true;
        a.vx = (S.tw.c1 - S.tw.c0) * 8 / S.tw.dur; a.vy = (S.tw.r1 - S.tw.r0) * 16 / S.tw.dur;
        if (k < 1) return;
        a.c = S.tw.c1; a.r = S.tw.r1; S.tw = null;
        arrived(a);
      }
      if (!d) { a.moving = false; a.vx = a.vy = 0; return; }
      if (S.n === 1 && S.held < STEP_T.hold) { a.moving = false; return; }   // one tap, one cell: a held one goes on after a beat
      S.n = Math.min(S.n + 1, 2);
      stepCell(a, d, (c1, r1) => { S.tw = { c0: a.c, r0: a.r, c1, r1, u: 0, dur: d[0] ? STEP_T.col : STEP_T.row }; a.moving = true; });
    }
    // a step of one cell towards d (Harold or Malifex): into the cell, or a push and then into it, off the area's edge,
    // or a bump. go(c, r) takes him there – tweened in play, at once for the solver (press below)
    function stepCell(a, d, go) {
      if (HT && a === st.h) return hstep(d, go);
      const wide = a === st.h, L = wide ? footL(a.c) : Math.round(a.c), R = Math.round(a.r), nc = L + d[0], nr = R + d[1];
      const stand = (c, r) => (wide ? walkable(c, r) && walkable(c + 1, r) : walkable(c, r));
      // (Malifex with a word in his hood: the stick steers the word, and he stays where he threw it from)
      if (!wide && st.hooded && a === mal()) { const how = steer(d); go(a.c, a.r); return how; }
      if (stand(nc, nr)) { go(nc + (wide ? 0.5 : 0), nr); return 'step'; }
      const l = nextPush(a, d), how = l && nudge(l, d[0], d[1]);
      if (how) { occ = null; if (stand(nc, nr)) go(nc + (wide ? 0.5 : 0), nr); else a.moving = false; return how; }
      // off the area's edge: the next area (or an exit)
      const out = (c, r) => c < 0 || c >= COLS || r < 0 || r >= ROWS;
      const lead = d[0] ? (d[0] > 0 ? L + (wide ? 2 : 1) : L - 1) : L;
      if (out(lead, nr)) { edge(a, lead, nr); return 'edge'; }
      a.moving = false; a.bump = st.t;
      if (wide && !st.flags.unseen && st.letters.some((x) => x.hidden && x.state === 'settled' && x.cell[1] === nr && (d[0] ? x.cell[0] === lead : x.cell[0] === L || x.cell[0] === L + 1))) { st.flags.unseen = true; hint('something\'s there you can\'t see', 2.6); }
      return 'bump';
    }
    function arrived(a) {
      if (SKIP && a === st.h) intoRound();
      if (a === st.h) for (const e of p.exits || []) if (e.cells && !e.press && exitOk(e)) { const [x0, y0, x1, y1] = e.cells, c = footL(a.c), r = Math.round(a.r); if (c + 1 >= x0 && c < x1 && r >= y0 && r < y1) st.exit = e; }
    }
    // ── (height) storeys. A cell's top: its ground (what's built there, or a lift's platform) and the letters stacked on it
    function liftLevel(L, beat = st.clock.beat) {
      const P = 2 * (L.wait + L.n), b = (((beat - (L.phase || 0)) % P) + P) % P;
      return b < L.wait ? L.lo : b < L.wait + L.n ? L.lo + b - L.wait + 1 : b < 2 * L.wait + L.n ? L.hi : L.hi - (b - 2 * L.wait - L.n) - 1;
    }
    const groundH = (c, r) => { if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 0; const L = LIFTS.length ? liftAt(c, r) : null; return L ? liftLevel(L) : HG[r * COLS + c]; };
    const topAt = (c, r) => { occupancy(); return Math.max(groundH(c, r), tops.get(r * COLS + c) || 0); };
    const occAt = (c, r, lv) => (c < 0 || r < 0 || c >= COLS || r >= ROWS || lv < 0 ? null : occupancy().get(K3(c, r, lv)) || null);
    const floorAt = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !!grid()[r * COLS + c] && !wallAt((c + 0.5) * 8, (r + 0.5) * 16);
    // Harold's storey: the higher of his two feet's tops (H2)
    const hzAt = (L, R) => Math.max(topAt(L, R), topAt(L + 1, R));
    const isSet = (l, ws) => SETS.some(([c0, r0, c1, r1]) => l.cell[0] >= c0 && l.cell[0] < c1 && l.cell[1] >= r0 && l.cell[1] < r1) && l.lv === under(l, ws);
    const wordOf = (l) => { const i = st.letters.indexOf(l), b = st.becomes.find((x) => x.idx && x.idx.includes(i)); return b ? b.idx.map((k) => st.letters[k]) : null; };
    // what holds a letter up in its cell: the top of the highest thing under it (its own word's letters don't count – a
    // word stands on what's under it, not on itself)
    function under(l, ws) {
      const [c, r] = l.cell, g = groundH(c, r);
      for (let k = l.lv - 1; k >= g; k--) { const x = occAt(c, r, k); if (x && x !== l && !(ws && ws.includes(x))) return k + 1; }
      return g;
    }
    // where a letter is drawn, in storeys: on its way down it falls in steps, faster as it goes, and lands
    function zOf(l) {
      // (on the hook: up from where it lay to the hook, then across at the hook's height)
      if (l.crane) { const u = (st.t - l.crane.t0) / SWING; if (u < 0.25) return l.crane.fz + (l.fall ? l.fall.from - l.crane.fz : 0) * Math.floor(u * 4 * 6) / 6; if (u < 0.75) return l.fall ? l.fall.from : l.lv; }
      const F = l.fall; if (!F) return l.lv;
      const k = Math.max(0, Math.min(1, Math.floor((st.t - F.t0) * 12) / 12 / F.dur));
      if (k >= 1) { l.fall = null; return l.lv; }
      return F.from + (l.lv - F.from) * (F.drop ? k * k : k);
    }
    function fallTo(l, lv) {
      const from = zOf(l); l.lv = lv; occ = null;
      // (after the hop across, if it's still hopping: off the edge first, then down)
      if (from - lv > 0.01) l.fall = { from, t0: st.t + (l.state === 'settling' || l.wt ? 0.18 : 0), dur: 0.12 + 0.07 * (from - lv), drop: true };
    }
    // H5, H6: whatever has nothing under it falls till it lands – a letter onto whatever stack is there, a built word whole,
    // and only once nothing at all holds it up (it stands while any part of it rests on something)
    function gravity() {
      if (!HT) return;
      for (let pass = 0; pass < 64; pass++) {
        let moved = false;
        const loose = st.letters.filter((l) => (l.state === 'settled' || l.state === 'settling') && !l.voice && !l.hidden).sort((a, b) => a.lv - b.lv);
        for (const l of loose) { const s = under(l, null); if (s < l.lv) { fallTo(l, s); moved = true; } }
        for (const b of st.becomes) {
          const ws = (b.idx || []).map((k) => st.letters[k]); if (!ws.length) continue;
          let gap = 1e9; for (const x of ws) gap = Math.min(gap, x.lv - under(x, ws));
          if (gap > 0 && gap < 1e9) { for (const x of ws) fallTo(x, x.lv - gap); moved = true; }
        }
        if (!moved) return;
      }
    }
    // the letter a step meets level with Harold's feet (one that fills the storey he stands at): across, the one ahead;
    // up or down a row, under either new foot – the side he faces first
    function hInWay(L, R, d, hz) {
      if (d[0]) return occAt(d[0] > 0 ? L + 2 : L - 1, R, hz);
      const f = st.h.flip ? L + 1 : L, b = st.h.flip ? L : L + 1;
      return occAt(f, R + d[1], hz) || occAt(b, R + d[1], hz);
    }
    // what a push of l does (H3, H4), or null if it won't move: a row of letters at its level one cell on – each goes level
    // or down, never up – a built word whole, or (stuck) the one pushed up onto the letter in front, if that one's top is
    // one higher. (L, R: where Harold stands – the solver asks for places he isn't)
    function hplan(l, d, hz, L = footL(st.h.c), R = Math.round(st.h.r)) {
      const [dx, dy] = d, onH = (c, r) => r === R && (c === L || c === L + 1);
      if (l.state === 'word') {
        // (pushed by the letter standing level with his feet, as any: standing on a stair, the next one is climbed, not pushed)
        const ws = wordOf(l); if (!ws || l.lv !== hz || ws.some((x) => isSet(x, ws))) return null;
        const room = (x) => { const c = x.cell[0] + dx, r = x.cell[1] + dy; if (!floorAt(c, r) || onH(c, r) || groundH(c, r) > x.lv) return false; for (let k = x.lv; k < x.lv + x.tall; k++) { const y = occAt(c, r, k); if (y && !ws.includes(y)) return false; } return true; };
        return ws.every(room) ? { word: ws } : null;
      }
      if (!(l.state === 'settled' || l.state === 'settling') || l.lv !== hz || isSet(l)) return null;
      const row = [l]; let c = l.cell[0] + dx, r = l.cell[1] + dy, stuck = false;
      for (let x = occAt(c, r, hz); x; x = occAt(c, r, hz)) { if (x.state === 'word' || x.lv !== hz || row.length >= 8 || isSet(x)) { stuck = true; break; } row.push(x); c += dx; r += dy; }
      if (!stuck && floorAt(c, r) && topAt(c, r) <= hz && !onH(c, r)) return { row };
      const fc = l.cell[0] + dx, fr = l.cell[1] + dy, f = occAt(fc, fr, hz);
      if (HT.rideUp && f && f.lv + f.tall === hz + 1 && topAt(fc, fr) === hz + 1 && !onH(fc, fr)) return { ride: l, to: [fc, fr] };
      return null;
    }
    function hdo(P, d, hz) {
      mark();
      const [dx, dy] = d;
      // (a word's letters keep their state: they hop across in steps as a settling letter does)
      const hop = (x, c, r, lv) => { if (x.state === 'word') { x.wt = { fx: x.x, fy: x.y, t0: st.t }; x.cell = [c, r]; } else { settleAt(x, c, r, null); x.s0 = st.t - 0.22; x.touched = st.t; } x.lv = lv; occ = null; };
      if (P.word) for (const x of P.word) hop(x, x.cell[0] + dx, x.cell[1] + dy, x.lv);
      else if (P.row) for (let k = P.row.length - 1; k >= 0; k--) { const x = P.row[k]; hop(x, x.cell[0] + dx, x.cell[1] + dy, hz); }
      else { hop(P.ride, P.to[0], P.to[1], hz + 1); if (!st.flags.rodeUp) { st.flags.rodeUp = true; hint('stuck – it rides up onto the one in front', 2.6); } }
      gravity();
      if (!st.flags.pushedCell) { st.flags.pushedCell = true; hint('undo: {undo}', 3); }
      click();
    }
    // where Harold stands if he steps onto (c, r) from storey hz: { c, r, h }, or null. Climb one, never two (H2); without
    // oneFoot his two feet are never more than a storey apart – stepping across off an edge, he steps off whole
    function hstand(c, r, hz, d) {
      if (!floorAt(c, r) || !floorAt(c + 1, r)) return null;
      const a = topAt(c, r), b = topAt(c + 1, r), h = Math.max(a, b);
      if (h > hz + 1) return null;
      if (HT.oneFoot || Math.abs(a - b) <= 1) return { c, r, h };
      if (d && d[0] && (d[0] > 0 ? b < a : a < b)) { const s = hstand(c + d[0], r, hz, null); return s; }
      return null;
    }
    function hstep(d, go) {
      const h = st.h, L = footL(h.c), R = Math.round(h.r), hz = hzAt(L, R), nL = L + d[0], nR = R + d[1];
      const l = hInWay(L, R, d, hz);
      if (l) {
        const P = hplan(l, d, hz);
        if (P) { hdo(P, d, hz); const s = hstand(nL, nR, hz, d); if (s && s.h <= hz) go(s.c + 0.5, s.r); else h.moving = false; return 'push'; }
        // it won't move: he climbs it (H4) – unless the place says a letter that won't move is a wall
        if (!HT.climb && l.state !== 'word') { h.moving = false; h.bump = st.t; return 'bump'; }
      }
      const s = hstand(nL, nR, hz, d);
      if (s) {
        if (s.h > hz && !st.flags.climbed) { st.flags.climbed = true; hint('up one – never two', 2.4); }
        if (s.h < hz) { if (window.WK_SOUND && !o.demo) WK_SOUND.letter('o'); if (!st.flags.dropped && hz - s.h > 1) { st.flags.dropped = true; hint('plop. down is free', 2.4); } }
        go(s.c + 0.5, s.r); return 'step';
      }
      const lead = d[0] ? (d[0] > 0 ? L + 2 : L - 1) : L;
      if (lead < 0 || lead >= COLS || nR < 0 || nR >= ROWS) { edge(h, lead, nR); return 'edge'; }
      h.moving = false; h.bump = st.t;
      return 'bump';
    }
    // (the solver) where a plain step k takes Harold from (L, R) – no push – or null
    function canStep(L, R, k) {
      const d = KEYS[k], hz = hzAt(L, R), l = hInWay(L, R, d, hz);
      if (l && (hplan(l, d, hz, L, R) || (!HT.climb && l.state !== 'word'))) return null;
      const s = hstand(L + d[0], R + d[1], hz, d);
      return s ? [s.c, s.r] : null;
    }
    // a lift's beat: up or down a storey, and whatever stands on its platform with it
    function lifts() {
      let moved = false;
      for (const L of LIFTS) {
        const was = liftLevel(L, st.clock.beat - 1), now = liftLevel(L), dz = now - was; if (!dz) continue;
        for (const l of st.letters) if (!l.voice && !l.hidden && (l.state === 'settled' || l.state === 'settling' || l.state === 'word') && liftAt(l.cell[0], l.cell[1]) === L) { const z = zOf(l); l.lv += dz; l.fall = { from: z, t0: st.t, dur: Math.min(BEAT, 0.3) }; }
        moved = true;
      }
      if (moved) { occ = null; gravity(); }
      return moved;
    }
    // a word that becomes (or is built from the start) and grows into what it is: STEP's letters into a flight of stairs,
    // the first a storey, each after it one more (`stairs` in the word book). What stood on them is lifted with them
    function grow(b, lift) {
      const def = PL.bookOf(b.text); if (!HT || !def || !def.stairs) return;
      b.idx.forEach((i, j) => { const x = st.letters[i], dz = j + 1 - x.tall; if (!dz) return;
        if (lift) for (const y of st.letters) if (y !== x && y.cell[0] === x.cell[0] && y.cell[1] === x.cell[1] && y.lv >= x.lv + x.tall) y.lv += dz;
        x.tall = j + 1; });
      occ = null;
    }
    function inCab(K) { const [c0, r0, c1, r1] = K.cab, L = footL(st.h.c), R = Math.round(st.h.r); return L >= c0 && L + 1 < c1 && R >= r0 && R < r1; }
    const SWING = 1.2;   // (the swing, drawn: up for a quarter, across, and the rest is the fall onto where its shadow is)
    function crane(k) {
      const K = CRANES[k], S = st.cranes[k], from = K.stops[S.at], to = K.stops[1 - S.at], dc = to[0] - from[0], dr = to[1] - from[1];
      const b = st.becomes.find((x) => (x.idx || []).some((i) => st.letters[i].cell[0] === from[0] && st.letters[i].cell[1] === from[1]));
      const ws = b ? b.idx.map((i) => st.letters[i]) : null;
      if (ws && (ws.some((x) => isSet(x, ws)) || ws.some((x) => { const c = x.cell[0] + dc, r = x.cell[1] + dr; return !floorAt(c, r) || onHarold(c, r) || [...Array(x.tall).keys()].some((j) => occAt(c, r, K.hook + j)); }))) { hint('the hook won\'t set it down there', 2.4); return; }
      mark();
      if (ws) {
        for (const x of ws) { x.crane = { fx: x.x, fy: x.y, fz: zOf(x), t0: st.t }; x.fall = null; x.cell = [x.cell[0] + dc, x.cell[1] + dr]; x.lv = K.hook; }
        occ = null; gravity();
        for (const x of ws) x.fall = { from: K.hook, t0: st.t + SWING * 0.75, dur: 0.12 + 0.07 * (K.hook - x.lv), drop: true };
      }
      S.at = 1 - S.at; S.sw = st.t;
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(ws ? 'h' : 'k');
      click();
    }
    function build(K, ls, dir) {
      for (const l of ls) l.state = 'word';
      const b = { text: K, at: ls[0].cell.slice(), dir, t: -99, thing: null, idx: ls.map((l) => st.letters.indexOf(l)), letters: [] };
      st.becomes.push(b); grow(b, true); occ = null;
    }
    // ── (the solver, scripts/webkeeper-solve.mjs) one input at once, as a tap would do it: a cell's step (no tween) as
    // whoever is played, A or B. It answers what happened: step, push, bump, edge, act, switch
    const KEYS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
    function press(k) {
      st.calm = st.t;
      if (k === 'A') { act(); return 'act'; }
      // (an order's key: A held as Malifex to that order and let go – only one this room has)
      if (ORDER_KEY[k]) { const kind = ORDER_KEY[k], m = mal(); if (st.as !== 'malifex' || !m || m.cat || (kind !== 'follow' && !ORDERS.includes(kind))) return 'none'; st.order = kind; order(kind); return 'act'; }
      // (a ring's key: A held to that ring and let go – only one Harold has)
      if (RING_KEY[k]) { if (!HAVE.includes(RING_KEY[k]) || st.as !== 'harold') return 'none'; act(RING_KEY[k]); return 'act'; }
      if (k === 'B') { toggle(); return 'switch'; }
      const d = KEYS[k], a = st.as === 'malifex' && mal() ? mal() : st.h;
      if (!a.step || !a.step.on || a.step.tw) { snap(a); a.step = { dir: null, held: 0, n: 0, tw: null, on: true }; }
      if (d[0]) a.flip = d[0] > 0; a.face = d; a.head = d[0] ? (d[0] < 0 ? 'w' : 'e') : (d[1] < 0 ? 'n' : 's');
      return stepCell(a, d, (c, r) => { a.c = c; a.r = r; a.moving = false; arrived(a); });
    }
    // nothing still on its way – no letter settling or afloat, no ring spreading, nobody mid-step or walking after
    // Harold: the solver waits for this between inputs
    function idle() {
      if (st.letters.some((l) => l.crane)) return false;   // (a load on the hook is on its way)
      if (st.rings.some((R) => (st.t - R.t0) * R.speed < R.reach + 8)) return false;
      // (a letter afloat that hasn't moved for a while is hemmed in: it waits, it isn't on its way)
      // (on the beat it's on its way while it moves; on clicks, only while it's drawn between cells – then it waits for you)
      for (const l of st.letters) if (['settling', 'loose', 'flying', 'pulled'].includes(l.state) || (l.state === 'afloat' && st.t - (l.moved ?? -9) < (moverHand(l) === 'click' || l.cur != null ? l.gl || 0 : Math.max(1.2, 4 * BEAT)))) return false;
      // (with the party, nobody waits for those walking behind someone – Malifex after the duck, the unicorns after him:
      // where they get to changes nothing until they're told something, and the search would wait on every step)
      for (const a of [st.h, ...st.cast]) if (!a.gone && (a.moving || (a.step && a.step.tw) || a.unpoof) && !(PARTY && a !== st.h && !(st.as === 'malifex' && a === mal()) && (a.tag || (a.who === 'uniclone' && a.order === 'follow' && !a.path)))) return false;
      // (the rings: on the beat, an echo still to come, a letter still hanging, the guide still carrying are on their way;
      // on clicks they wait for you)
      if (st.echoes.some((E) => E.hand === 'beat') || st.letters.some((l) => l.hang > 0 && l.hangHand === 'beat')) return false;
      if (st.guide && st.guide.hand === 'beat' && guideOn().some(([l, nx]) => nx && guideFree(nx))) return false;
      // (a push waiting for a lit beat, and the tide on the beat while it can still carry something, are on their way)
      if (MOVERS && (st.mv.q || TIDES.some((T) => (T.clock || HAND) === 'beat' && tide(T, true)))) return false;
      // (on the beat, a letter a current or a lane can still carry is on its way; on clicks it waits for you)
      if (CURRENTS.length || LANES.length) {
        const O = occupancy();
        for (const l of st.letters) {
          if (l.state !== 'settled' || l.voice || l.hidden) continue;
          const [c, r] = l.cell, q = currentAt(c, r) || (l.ride > 0 && laneAt(c, r));
          if (!q || !q.next || moverHand(l) !== 'beat') continue;
          const [c2, r2] = q.next;
          if (!O.get(r2 * COLS + c2) && !onHarold(c2, r2) && !wallAt((c2 + 0.5) * 8, (r2 + 0.5) * 16) && !(PARTY && bodyAt(c2, r2))) return false;
        }
      }
      return true;
    }
    // the room's whole state as a value, and back (the solver's search): letters, words, flags, the cast and the undos.
    // Shared objects stay shared (a letter in Malifex's hood is the same letter), a word's built thing isn't copied, and
    // nor is a station's line (a voice's letters never change – most of a lab's letters are its signs)
    function copy(v, memo) {
      if (v === null || typeof v !== 'object') return v;
      if (memo.has(v)) return memo.get(v);
      if (v.cv || v.voice === true) return v;
      let out;
      if (Array.isArray(v)) { out = []; memo.set(v, out); for (const x of v) out.push(copy(x, memo)); return out; }
      if (v instanceof Set) { out = new Set(); memo.set(v, out); for (const x of v) out.add(copy(x, memo)); return out; }
      out = {}; memo.set(v, out); for (const k in v) out[k] = copy(v[k], memo);
      return out;
    }
    // (lean: without the undos – the search never undoes, and copying them is most of the cost)
    const freeze = (lean) => { const m = new Map(); return { st: copy(st, m), undos: lean ? null : copy(undos, m), slots: slots.map((s) => st.letters.indexOf(s.by)) }; };
    function thaw(f) {
      const m = new Map(); st = copy(f.st, m); undos = f.undos ? copy(f.undos, m) : [];
      slots.forEach((s, k) => { s.by = st.letters[f.slots[k]] || null; });
      occ = null; walkG = null;
    }
    function edge(a, c, r) {
      if (a !== st.h) return;
      const ci = Math.round(c), ri = Math.round(r), side = ci < 0 ? 'west' : ci >= COLS ? 'east' : ri < 0 ? 'north' : ri >= ROWS ? 'south' : null;
      if (!side) return;
      // the world (step 3 r2): an edge is a seam to the area next door – it may be gated, otherwise the world takes him over
      if (o.world) { const ex = (p.exits || []).find((e) => e.edge === side && e.needs); if (ex && !exitOk(ex)) { hint(ex.wait || 'not yet'); return; } st.cross = { side, c, r }; return; }
      for (const e of p.exits || []) if (e.edge === side && exitOk(e)) { const [x0, x1] = e.rows || e.cols, v = e.rows ? Math.round(a.r) : Math.round(a.c); if (v >= x0 - 1 && v <= x1 + 1) st.exit = e; }
    }
    // ── A: a press exit in reach (the one target), an order as malifex, or the quack
    const nearBox = (a, [c0, r0, c1, r1], k) => a.c > c0 - k && a.c < c1 + k && a.r > r0 - k / 2 && a.r < r1 + k / 2;
    // ── (step) Malifex's two things. In his hood: A lifts the letter in front of him into it – one he alone can see
    // (white on white, in a line), or one lying loose – and A again puts it down in front of him; a letter written into
    // a line he can see, he leaves (that's Harold's push). As the cat (a quack makes him one): A, ba-la-la, swaps the
    // two letters in front of him, and he's himself again
    function ahead(m, k) { const f = m.face || [m.flip ? 1 : -1, 0]; return [Math.round(m.c) + f[0] * k, Math.round(m.r) + f[1] * k]; }
    const cellLetter = (c, r) => st.letters.find((x) => x.cell[0] === c && x.cell[1] === r && (x.state === 'settled' || x.state === 'settling') && !x.voice);
    function hood(m) {
      const [c, r] = ahead(m, 1);
      // (hoodWord) a word in the hood waits for the duck: Malifex can steer it, never let it down (rule 2)
      if (st.hooded) { say('...the duck has to let it down.', m.id, 1.8); hint('{B}: the duck · {A}: quack it down', 2.6); return; }
      // thrown: along the way he faces, over holes and water, at the first letter in line – a built word goes in whole
      if (HOODWORD && !m.carry) for (let k = 1; k <= THROW; k++) {
        const [c2, r2] = ahead(m, k), x = st.letters.find((y) => y.cell[0] === c2 && y.cell[1] === r2 && !y.voice && ['settled', 'settling', 'word'].includes(y.state));
        if (x) { if (x.state === 'word') { throwHood(m, x); return; } break; }
        if (wallAt((c2 + 0.5) * 8, (r2 + 0.5) * 16) || !(grid()[r2 * COLS + c2] || holeAt(c2, r2) || streamAt(c2, r2) >= 0)) break;
      }
      if (m.carry) {
        if (!cellFree(c, r) || cellLetter(c, r)) { say('...not there.', m.id, 1.4); return; }
        mark(); const l = m.carry; m.carry = null; l.state = 'settled'; l.cell = [c, r]; settleAt(l, c, r, null); l.s0 = st.t - 0.1;
        if (BLANKS.length) entries();   // (put down in a line's blank, it's in the line)
        if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch); occ = null; click(); return;
      }
      const l = cellLetter(c, r);
      if (!l || l.wall || l.shut || l.stuck || l.rail || l.obj) { say('...', m.id, 1); return; }
      // (where the duck pushes blind – a place's `blind` – what only Malifex sees stays his to look at: lifted, he could
      // simply write the line himself)
      if (BLIND && l.hidden) { say('...', m.id, 1); hint('only you can see them – {B}: the duck pushes', 3); return; }
      if (l.entry && !l.hidden) { say('...that one\'s written in. the duck pushes.', m.id, 2.2); return; }
      mark(); const was = l.entry ? l.cell.slice() : null;
      l.state = 'carried'; l.hidden = false; m.carry = l; occ = null;
      if (was) closeUp(l, was);
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
      if (!st.flags.hooded) { st.flags.hooded = true; hint('{A} again: put it down', 2.6); }
      click();
    }
    // the hood thrown onto a built word: the word is lifted whole (its thing gone while it's carried – a bridge's deck
    // too, so not with the duck standing on it), and the stick steers it a cell at a time
    function throwHood(m, l) {
      const i = st.letters.indexOf(l), bs = st.becomes.filter((b) => b.idx && b.idx.includes(i));
      // (a word crossed by another holds the other up: one word at a time)
      if (bs.length !== 1 || st.becomes.some((b) => b !== bs[0] && b.idx && b.idx.some((k) => bs[0].idx.includes(k)))) { say('...it\'s holding something up.', m.id, 1.8); return; }
      const b = bs[0], was = st.becomes;
      st.becomes = was.filter((x) => x !== b); walkG = null; occ = null;
      const fl = footL(st.h.c), hr = Math.round(st.h.r);
      if (!st.h.gone && !(walkable(fl, hr) && walkable(fl + 1, hr))) { st.becomes = was; walkG = null; say('...not with the duck on it.', m.id, 1.8); return; }
      st.becomes = was; mark(); st.becomes = was.filter((x) => x !== b);   // (undo puts the word back built)
      for (const k of b.idx) { const x = st.letters[k]; x.state = 'hooded'; x.z = 0; }
      st.hooded = { idx: b.idx.slice(), text: b.text, dir: b.dir };
      occ = null; walkG = null;
      if (window.WK_SOUND && !o.demo) WK_SOUND.poof();
      if (!st.flags.hoodWord) { st.flags.hoodWord = true; hint('steer it · only the duck\'s quack lets it down', 3.4); }
      click();
    }
    // the word in the hood, a cell towards d: through anything a letter could be pushed into (over holes and water too)
    function steer(d) {
      const ls = st.hooded.idx.map((k) => st.letters[k]), mine = new Set(ls.map((x) => x.cell[1] * COLS + x.cell[0]));
      if (!ls.every((x) => { const c = x.cell[0] + d[0], r = x.cell[1] + d[1]; return mine.has(r * COLS + c) || cellFree(c, r); })) return 'bump';
      for (const x of ls) { x.cell = [x.cell[0] + d[0], x.cell[1] + d[1]]; x.x = (x.cell[0] + 0.5) * 8; x.y = (x.cell[1] + 0.5) * 16; }
      occ = null; click();
      return 'steer';
    }
    // Harold's quack reaching a word in the hood: it lands where it hovers, and is its word there
    function dropHood(R) {
      const H = st.hooded; if (!H) return;
      mark();
      const ls = H.idx.map((k) => st.letters[k]);
      for (const x of ls) { x.state = 'settled'; x.z = 0; }
      st.hooded = null; occ = null; walkG = null;
      if (R) for (const k of H.idx) R.hit.add(k);   // (the same ring doesn't take it apart again)
      becomeNow(H.text, PL.WORDS[H.text], ls, H.dir);
    }
    function spell(m) {
      const f = m.face || [m.flip ? 1 : -1, 0], [c1, r1] = ahead(m, 1), [c2, r2] = f[0] ? ahead(m, 2) : [c1 + 1, r1], x = cellLetter(c1, r1), y = cellLetter(c2, r2);
      if (!x || !y || x.wall || y.wall || x.shut || y.shut || x.stuck || y.stuck || x.obj || y.obj) { say('...ba-la-la-- no. two letters.', m.id, 1.8); return; }
      mark();
      const e = x.entry; x.entry = y.entry; y.entry = e; const bl = x.blank; x.blank = y.blank; y.blank = bl;
      settleAt(x, c2, r2, null); settleAt(y, c1, r1, null); x.z = y.z = 10; x.vz = y.vz = 60;
      if (window.WK_SOUND && !o.demo) WK_SOUND.wizard();
      m.unpoof = st.t + 0.9; entries(); click();
    }
    function act(kind) {
      if (st.play) { st.press = (st.press || 0) + 1; return; }
      // (in a room with orders, Malifex's A gives them – the one that's up – and the hood waits for another room)
      if (st.as === 'malifex' && STEP) { const m = mal(); if (m) { if (m.cat) spell(m); else if (ORDERS.length) order(st.order); else hood(m); } return; }
      if (st.as === 'malifex') {
        const m = mal(), u = st.cast.filter((x) => x.who === 'uniclone').sort((x, y) => Math.hypot(x.c - m.c, x.r - m.r) - Math.hypot(y.c - m.c, y.r - m.r))[0];
        // the book: both of them take it, one word each (copy, paste) – and follow exactly as told
        if (u) { for (const x of st.cast) if (x.who === 'uniclone') x.order = 'follow'; say('...follow.', 'malifex', 1.4); say('copy.', u.id, 1.6); const v = st.cast.find((x) => x.who === 'uniclone' && x !== u); if (v) say('paste.', v.id, 1.8); } return;
      }
      for (const e of p.exits || []) if (e.press && nearBox(st.h, e.cells, 6)) { if (exitOk(e)) { st.exit = e; st.h.gone = true; } else hint(e.wait || 'not yet'); return; }
      // a letter in the pocket and an empty cell in front: it's put down there (facing anything else, A is the quack)
      if (st.pocket) { const at = frontCell(); if (cellFree(...at)) { dropIt(at); return; } }
      if (HT) { const k = CRANES.findIndex(inCab); if (k >= 0) { crane(k); return; } }
      // (by water that waits for clicks, A is a plop instead of a quack: a tick, and nothing shaken loose – the 404 sea's
      // `plop.`, chapter 6)
      // (a ring held there quacks all the same: tap to plop, hold for a ring – scenes/OPEN.md, "Hold A")
      if (!kind && plopAt(footL(st.h.c), Math.round(st.h.r))) { mark(); say('plop.', 'harold', 0.8); if (window.WK_SOUND && !o.demo) WK_SOUND.letter('o'); click(); if (!st.flags.plop) { st.flags.plop = true; hint('the water moves when you do', 3); } return; }
      if (st.rings.some((R) => !R.echo && st.t - R.t0 < 0.4)) return;
      st.quacks = (st.quacks || 0) + 1;   // scenes can wait for the first quack (book/02-chapter-0.md, QUACK)
      if (window.WK_SOUND && !o.demo) WK_SOUND.quack();
      if (kind === 'guide') { guide(); return; }
      // a lit fir near him answers every quack: its lights run up to the star (near any of it, foot to star: 23 rows, so from the
      // path beside its crown too)
      if (st.becomes.some((b) => b.text === 'TREE' && st.t - b.t > 0.9 && Math.hypot((b.at[0] + 1.5 - st.h.c) * 8, Math.max(0, st.h.r - b.at[1], b.at[1] - 23 - st.h.r) * 16 * GR) < REACH + 60)) { st.lit = (st.lit || []).filter((q) => st.t - q.t0 < 2.4); st.lit.push({ t0: st.t, x: (st.h.c + 0.5) * 8, k: 1 }); if (window.WK_SOUND && !o.demo) WK_SOUND.lights(); }
      const R = ring(kind, (st.h.c + 0.5) * 8, (st.h.r + 1) * 16 - 20);
      // colour sight and the blueprint are looks: nothing moves, so it's no click and nothing to undo
      if (kind === 'sight') { sight(R); return; }
      if (kind === 'blueprint') { blueprint(R); return; }
      // (where a quack moves things – a click, a lane's riders, a letter loosened or lifted – undo takes it back)
      if (CELLS && (LANES.length || CURRENTS.some((x) => handOf(x) === 'click') || STREAMS.some((x) => handOf(x) === 'click') || HAVE.length || QZ.length || p.quack || PARTY || MOVERS)) { mark(); R.marked = true; }
      // (Bug hears it: what it reaches runs, and where it reached is loud for a while)
      if (BUGS) partyQuack(R, st.h.c, Math.round(st.h.r));
      // (where a lane crosses a rest, every letter on it in reach rides at once, so a train of them leaves as one – 2.5; elsewhere
      // each rides as the ring gets to it)
      if (CELLS) { lift(R); if (RESTS.length) ride(R); click(); }
      // the echo: the same ring again from here on each of the next ticks (three) – of the beat, or of the clicks
      if (kind === 'echo') st.echoes.push({ x: R.x, y: R.y, reach: R.reach, left: RK.echo, hand: clockAt(footL(st.h.c), Math.round(st.h.r)) });
      if (kind && !st.flags['ring-' + kind]) { st.flags['ring-' + kind] = true; hint(RING_HINT[kind], 3.4); }
    }
    const RING_HINT = { slow: 'the slow ring: what it loosens hangs three times as long', echo: 'the echo: the ring comes again on the next three ticks',
      sight: 'colour sight: green is right, beige is in the word', big: 'the big ring: twice as wide', blueprint: 'the blueprint: what these could become', guide: 'the guide: a line between two built things' };
    // a ring going out from (x, y): the big one twice as far
    function ring(kind, x, y) {
      const R = { x, y, t0: st.t, reach: kind === 'big' ? REACH * RK.big : REACH, speed: RING.speed, hit: new Set(), bug: false, kind: kind || null };
      st.rings.push(R); return R;
    }
    // ── (lift) the sea's quack: what it reaches is out of the water for this click, before the click moves anything – the
    // slow ring for three. A built word it reaches comes apart as the ring gets there (loosen, below)
    function lift(R) {
      if (!QZ.length && p.quack !== 'lift') return;
      st.letters.forEach((l, i) => {
        if (l.voice || l.hidden || !(l.state === 'settled' || l.state === 'afloat') || verbAt(l.cell[0], l.cell[1]) !== 'lift') return;
        if (Math.hypot(l.x - R.x, (l.y - R.y) * GR) > R.reach) return;
        R.hit.add(i); l.hold = Math.max(l.hold || 0, R.kind === 'slow' ? RK.slow : 1); l.holdHand = moverHand(l);
      });
    }
    // (an echo's repeat on a lane: each letter on it in reach rides again from here)
    function ride(R) {
      if (!LANES.length) return;
      st.letters.forEach((l, i) => {
        const q = l.state === 'settled' && !l.voice && !l.hidden && laneAt(l.cell[0], l.cell[1]); if (!q || verbAt(l.cell[0], l.cell[1]) === 'loosen' || verbAt(l.cell[0], l.cell[1]) === 'lift') return;
        if (Math.hypot(l.x - R.x, (l.y - R.y) * GR) > R.reach) return;
        R.hit.add(i); l.ride = LANES[q.k].ride; l.qAt = l.cell.slice();
      });
    }
    // ── colour sight (Lex's ring): the letters lying where a word wants to stand, graded – green on its own cell, beige
    // when the word has that letter somewhere else (each letter counted once, Mastermind's way), nothing when it hasn't.
    // It moves nothing; the glow stays on a letter till it moves
    function sight(R) {
      const O = occupancy(); let n = 0;
      for (const T of SIGHT) {
        if (!T.cells.some(([c, r]) => Math.hypot((c + 0.5) * 8 - R.x, ((r + 0.5) * 16 - R.y) * GR) <= R.reach)) continue;
        const on = T.cells.map(([c, r]) => { const l = O.get(r * COLS + c); return l && !l.voice && (l.state === 'settled' || l.state === 'word') ? l : null; });
        const left = {}; [...T.word].forEach((ch, j) => { if (!(on[j] && on[j].ch === ch)) left[ch] = (left[ch] || 0) + 1; });
        on.forEach((l, j) => { if (!l) return; const k = l.ch === T.word[j] ? 'right' : left[l.ch] > 0 ? (left[l.ch]--, 'close') : null; l.glow = k && { k, at: l.cell.join() }; n++; });
      }
      if (!n) hint('colour sight: nothing here to tell', 2.2);
    }
    // ── the blueprint (Pterodactyl's ring): faintly, what the letters in reach could become – words in the word book only
    // – and where they'd stand: each laid out where its letters are fewest pushes from. It loosens nothing
    function blueprint(R) {
      const ls = st.letters.filter((l) => !l.voice && !l.hidden && l.state === 'settled' && Math.hypot(l.x - R.x, (l.y - R.y) * GR) <= R.reach);
      const mine = new Set(ls.map((l) => l.cell[1] * COLS + l.cell[0])), out = [];
      for (const [K, def] of Object.entries(PL.WORDS)) {
        if (!def.settled || K.includes(' ')) continue;
        let best = null;
        for (const l of ls) for (let j = 0; j < K.length; j++) if (K[j] === l.ch) for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const ac = l.cell[0] - j * dx, ar = l.cell[1] - j * dy, used = new Set(), cells = []; let n = 0;
          for (let k = 0; k < K.length && n < 1e9; k++) {
            const c = ac + k * dx, r = ar + k * dy;
            if (c < 0 || r < 1 || c >= COLS || r >= ROWS - 1 || !(grid()[r * COLS + c] || mine.has(r * COLS + c))) { n = 1e9; break; }
            let x = null, d = 1e9;
            for (const y of ls) if (y.ch === K[k] && !used.has(y)) { const e = Math.abs(y.cell[0] - c) + Math.abs(y.cell[1] - r); if (e < d) { d = e; x = y; } }
            if (!x) { n = 1e9; break; }
            used.add(x); n += d; cells.push([c, r]);
          }
          if (n < 1e9 && (!best || n < best.n)) best = { text: K, cells, n };
        }
        if (best && best.n > 0) out.push(best);
      }
      out.sort((a, b) => a.n - b.n);
      st.plan = { words: out.slice(0, 3), t0: st.t, till: st.t + 6 };
      if (!out.length) hint('the blueprint: nothing these could become', 2.4);
    }
    // ── the guide (Pilot's ring, chapter 6): beside something built, facing along a row or a column to something else
    // built, the quack flies out straight and leaves a contrail between them. Anything loose on it – riding water, or
    // hanging – leaves its current and drifts along the line a cell a tick, away from Harold, and stops at the far end or
    // against anything. A ruler, not a pencil: no end, no line. One at a time; it fades after RK.guide ticks
    const builtAt = (c, r) => { const x = occupancy().get(r * COLS + c); return !!x && x.state === 'word'; };
    function guide() {
      const L = footL(st.h.c), R0 = Math.round(st.h.r), f = st.h.face || [st.h.flip ? 1 : -1, 0];
      ring('guide', (st.h.c + 0.5) * 8, (st.h.r + 1) * 16 - 20);
      let beside = false;
      for (let r = R0 - 1; r <= R0 + 1; r++) for (let c = L - 1; c <= L + 2; c++) if (builtAt(c, r)) beside = true;
      if (!beside) { hint('the guide: stand beside something you\'ve built', 2.6); return; }
      // (from the cell in front of him: across, past his leading foot; up or down, the column on the side he faces)
      let [c, r] = f[0] ? [f[0] > 0 ? L + 2 : L - 1, R0] : [st.h.flip ? L + 1 : L, R0 + f[1]];
      const cells = []; let end = false;
      for (let k = 0; k < 48; k++, c += f[0], r += f[1]) {
        if (c < 0 || r < 1 || c >= COLS || r >= ROWS - 1 || wallAt((c + 0.5) * 8, (r + 0.5) * 16)) break;
        if (builtAt(c, r)) { end = true; break; }
        cells.push([c, r]);
      }
      if (!end || !cells.length) { hint('the guide flies out and finds no end', 2.6); return; }
      mark(); st.guide = { cells, hand: clockAt(L, R0), left: RK.guide, t0: st.t };
      if (CELLS) click();
    }
    // what's on the line, front first (the letter furthest along moves first, so a row on it moves as one), each with the
    // cell it would go to next: a letter riding water or hanging is taken up; one it carried keeps going
    function guideOn() {
      const G = st.guide; if (!G) return [];
      const at = new Map(G.cells.map(([c, r], j) => [r * COLS + c, j])), out = [];
      for (const l of st.letters) {
        if (l.voice || l.hidden || !(l.state === 'settled' || l.state === 'afloat')) continue;
        const j = at.get(l.cell[1] * COLS + l.cell[0]); if (j == null) continue;
        if (l.gd || l.hang > 0 || currentAt(l.cell[0], l.cell[1]) || inWater(l.cell[0], l.cell[1])) out.push([l, G.cells[j + 1] || null, j]);
      }
      return out.sort((a, b) => b[2] - a[2]);
    }
    // (any cell of the line but a wall: it runs over water and its wet banks, and only between built things)
    const guideFree = ([c, r]) => c >= 0 && r >= 1 && c < COLS && r < ROWS - 1 && !occupancy().get(r * COLS + c) && !wallAt((c + 0.5) * 8, (r + 0.5) * 16) && !onHarold(c, r);
    function guideTick(hand) {
      const G = st.guide, took = new Set(); if (!G || G.hand !== hand) return took;
      let moved = false;
      for (const [l, nx] of guideOn()) {
        took.add(l);
        if (l.state === 'afloat' && l.cur == null && !l.gd) l.state = 'settled';   // (off its stream: the line has it now)
        if (nx && guideFree(nx)) { glide(l, nx[0], nx[1], tween(hand)); l.state = 'afloat'; l.cur = 1; l.gd = true; l.hang = 0; moved = true; }
      }
      if (--G.left <= 0) { st.guide = null; for (const l of st.letters) l.gd = false; }
      occ = null;
      if (moved) took.moved = true;
      return took;
    }
    // ── (loosen) a letter the quack loosened hangs for its ticks; on each, the page's wind takes it a cell if the cell is
    // free, then it settles where it is – on a cell, as everything in a one-cell room does
    function hangTick(hand) {
      const w = p.wind, d = w && (w.k ?? 1) > 0 ? DIRS[w.toward] : null, A = (w && w.area) || [0, 0, COLS, ROWS];
      let ended = false, moved = false;
      for (const l of st.letters) {
        if (!(l.hang > 0) || l.hangHand !== hand) continue;
        if (l.state !== 'settled') { l.hang = 0; continue; }
        const [c, r] = l.cell;
        if (d && c >= A[0] && c < A[2] && r >= A[1] && r < A[3] && cellFree(c + d[0], r + d[1])) { glide(l, c + d[0], r + d[1], tween(hand)); l.state = 'afloat'; l.cur = 1; moved = true; }
        if (--l.hang <= 0) { l.hang = 0; ended = true; }
      }
      return { ended, moved };
    }
    // (A held only turns the wheel where it would quack: a press spot, a letter to put down from the pocket or a crane's
    // cab act on the press as ever)
    const wheelOk = () => HAVE.length > 0 && st.as === 'harold' && !st.h.gone && !(p.exits || []).some((e) => e.press && nearBox(st.h, e.cells, 6))
      && !(st.pocket && cellFree(...frontCell())) && !(HT && CRANES.some(inCab));
    function toggle() {
      if (!mal()) { if (CELLS) undo(); else hint('malifex isn\'t here yet'); return; }
      st.as = st.as === 'malifex' ? 'harold' : 'malifex'; st.h.moving = false;
      if (STEP) { const m = mal(); if (m) m.step = null; st.h.step = null; }
    }
    // ── the party (lab 11 – 04-PUZZLES.md#the-lab; the audit's N9, N10, N21, N24, N27): what the others do on a page.
    // Everything here waits for the player – nothing is timed – and undo and `restart the room` put all of it back
    const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const inBox = (B, c, r) => !!B && c >= B[0] && c < B[2] && r >= B[1] && r < B[3];
    const unis = () => st.cast.filter((a) => a.who === 'uniclone' && !a.gone);
    const posted = (a) => a.who === 'uniclone' && !a.gone && !!a.duty && !!a.at && !a.path;   // (at her post: there, not on her way)
    // N24, presence: a body on a cell blocks it – to letters, to feet, to Bug – and holds a pad down: a unicorn on guard or
    // waiting, Bug where he is (and the duck, as ever: onHarold). `but`: the body asking
    function bodyAt(c, r, but) {
      for (const a of st.cast) {
        if (a === but || a.gone) continue;
        if (posted(a) && a.duty !== 'bridge' && a.at[0] === c && a.at[1] === r) return a;
        if (a.herd && a.cell[0] === c && a.cell[1] === r) return a;
      }
      return null;
    }
    // two unicorns lying across a hole: one cell the duck walks over
    const bridgeAt = (c, r) => { let n = 0; for (const a of st.cast) if (posted(a) && a.duty === 'bridge' && a.at[0] === c && a.at[1] === r) n++; return n >= 2; };
    const movable = (l) => l.state === 'settled' && !l.voice && !l.hidden && !l.wall && !l.stuck && !l.shut && !l.entry && !l.obj && !l.rail && !l.on && !locked(l);
    const letterOn = (c, r) => st.letters.find((x) => x.cell[0] === c && x.cell[1] === r && !x.voice && !x.hidden && (x.state === 'settled' || x.state === 'word')) || null;

    // ── N9, the UNIClones' orders (03-GAMEPLAY.md: "exactly as worded"; proposed, the place's `orders`). Malifex points: an
    // order goes to the cell in front of him – for carry (with nothing in her arms) and copy, to the first letter along the
    // way he faces, up to four cells off. The nearest unicorn who can (the shortest walk; on a tie the first) walks there a
    // cell at a time, round what's in the way, and does it when she gets there. An order is a click.
    //   carry   at a letter she fetches it, and carries it over her head; again, at an empty cell, she puts it down there
    //   guard   she stands on the cell – ground, a belt, a lane – and nothing passes: letters, Bug, the duck
    //   wait    she stands on the cell and stays: on a pad, it's held down
    //   bridge  the two of them lie across a hole, and the duck walks over that cell (called off, both get up)
    //   copy    she copies the letter onto the clipboard; paste: the other one puts a copy down where he faces, and the
    //           clipboard is empty again – the only way to get two of a letter
    //   follow  (the wheel's last) every one of them back behind him
    const owheelOk = () => ORDERS.length > 0 && st.as === 'malifex' && !!mal() && !mal().cat;
    const ORDER_SAY = { guard: 'no visitors.', wait: 'waiting.', bridge: 'bridge.' };
    const ORDER_HINT = { carry: 'carry: at a letter she fetches it – then point where it goes', guard: 'guard: nothing gets past her', wait: 'wait: she stays where you point',
      bridge: 'bridge: the two of them, across a hole', copy: 'copy: the clipboard has it – now paste', paste: 'paste: a copy where you point' };
    const uniPass = (c, r, a) => walkable(c, r) && !onHarold(c, r) && !bodyAt(c, r, a);
    // her walk: the cells from where she stands to the first one `goal` takes (that one may be a belt or a hole – nothing past
    // it). From the middle of a hedge (behind Malifex she walks through anything) she comes to him first
    function uniPath(a, goal) {
      const m = mal(), pre = [];
      let s = [Math.round(a.c), Math.round(a.r)];
      if (!uniPass(s[0], s[1], a) && !goal(s[0], s[1]) && m) { s = [Math.round(m.c), Math.round(m.r)]; pre.push(s); }
      const from = new Map([[s[1] * COLS + s[0], -1]]), q = [s];
      for (let i = 0; i < q.length; i++) {
        const [c, r] = q[i];
        if (goal(c, r)) { const out = []; for (let j = i; j > 0; j = from.get(q[j][1] * COLS + q[j][0])) out.unshift(q[j]); return [...pre, ...out]; }
        for (const [dx, dy] of N4) {
          const n = [c + dx, r + dy], k = n[1] * COLS + n[0];
          if (n[0] < 0 || n[1] < 0 || n[0] >= COLS || n[1] >= ROWS || from.has(k) || !(goal(n[0], n[1]) || uniPass(n[0], n[1], a))) continue;
          from.set(k, i); q.push(n);
        }
      }
      return null;
    }
    function order(kind) {
      const m = mal(); if (!m) return;
      const us = unis();
      if (!us.length) { say('...there\'s no one to tell.', m.id, 1.6); return; }
      const onBridge = (u) => u.duty === 'bridge' && posted(u) && onHarold(u.at[0], u.at[1]);
      if (kind === 'follow') {
        if (!us.some((u) => u.duty || u.path)) { say('...they are.', m.id, 1.2); return; }
        if (us.some(onBridge)) { say('...not with the duck on them.', m.id, 1.8); return; }
        mark(); for (const u of us) { u.duty = null; u.at = null; u.goal = null; u.path = null; u.order = 'follow'; }
        say('...follow.', m.id, 1.2); click(); return;
      }
      const carrier = us.find((u) => u.carry);
      let T = ahead(m, 1);
      if (kind === 'copy' || (kind === 'carry' && !carrier)) for (let k = 1; k <= THROW; k++) {
        const [c, r] = ahead(m, k); if (letterOn(c, r)) { T = [c, r]; break; }
        if (wallAt((c + 0.5) * 8, (r + 0.5) * 16) || !(grid()[r * COLS + c] || holeAt(c, r) || currentAt(c, r))) break;
      }
      const [tc, tr] = T, L = letterOn(tc, tr), empty = !occupancy().get(tr * COLS + tc) && !wallAt((tc + 0.5) * 8, (tr + 0.5) * 16) && !onHarold(tc, tr) && !bodyAt(tc, tr);
      // what the order needs where he points (onto: she stands on that cell; the rest, beside it)
      let ok, onto = false, no = '...not there.';
      if (kind === 'carry') { ok = carrier ? cellFree(tc, tr) : !!L && movable(L); if (!carrier && !ok) no = '...nothing to carry.'; }
      else if (kind === 'copy') { ok = !!L; no = '...nothing to copy.'; }
      else if (kind === 'paste') { ok = !!st.clip && cellFree(tc, tr); if (!st.clip) no = '...the clipboard is empty.'; }
      else if (kind === 'bridge') { onto = true; ok = !!holeAt(tc, tr) && !occupancy().get(tr * COLS + tc) && !bridgeAt(tc, tr); no = '...only over a hole.'; }
      else { onto = true; ok = empty && (!!grid()[tr * COLS + tc] || (kind === 'guard' && !!(currentAt(tc, tr) || laneAt(tc, tr)))); }
      if (!ok) { say(no, m.id, 1.8); return; }
      // who takes it: whoever's carrying puts down, paste goes to the one who didn't copy; one with nothing to do before one
      // at a post (she leaves it), and nobody with full hands but for a post
      let who = us.filter((u) => !u.carry && !u.duty);
      if (!who.length) who = us.filter((u) => !u.carry);
      if (kind === 'carry' && carrier) who = [carrier];
      else if (kind === 'paste') { const o2 = who.filter((u) => u.id !== st.clip.by); if (o2.length) who = o2; }
      else if ((kind === 'guard' || kind === 'wait') && !who.length) who = us;
      const need = kind === 'bridge' ? 2 : 1;
      if (who.length < need) { say(kind === 'bridge' ? '...it takes two.' : '...their hands are full.', m.id, 1.8); return; }
      const goal = (u) => (onto ? (c, r) => c === tc && r === tr : (c, r) => Math.abs(c - tc) + Math.abs(r - tr) === 1 && uniPass(c, r, u));
      const plans = who.map((u) => ({ u, path: uniPath(u, goal(u)) })).filter((x) => x.path).sort((a, b) => a.path.length - b.path.length);
      if (plans.length < need) { say('...they can\'t get there.', m.id, 1.8); return; }
      const going = plans.slice(0, need);
      if (going.some((x) => onBridge(x.u))) { say('...not with the duck on them.', m.id, 1.8); return; }
      mark();
      for (const { u, path } of going) {
        // (one called off a bridge takes the other with her: one alone is no bridge)
        if (u.duty === 'bridge' && u.at) for (const v of us) if (v !== u && v.duty === 'bridge' && v.at && v.at[0] === u.at[0] && v.at[1] === u.at[1]) { v.duty = null; v.at = null; v.goal = null; v.order = 'follow'; }
        u.duty = kind; u.at = null; u.goal = [tc, tr]; u.path = path; u.order = kind;
      }
      say('...' + kind + '.', m.id, 1.2);
      if (!st.flags['order-' + kind]) { st.flags['order-' + kind] = true; hint(ORDER_HINT[kind], 3.4); }
      click();
    }
    // a unicorn on her way: a cell at a time (16 columns, 8 rows a second); there, the order is done. At her post she stands
    function uniStep(a, dt) {
      if (a.path && a.path.length) {
        const [nc, nr] = a.path[0], dc = nc - a.c, dr = nr - a.r, vc = 16 * dt, vr = 8 * dt;
        a.c += clamp(dc, -vc, vc); a.r += clamp(dr, -vr, vr); a.moving = true; a.pose = 'idle';
        if (Math.abs(dc) > 0.05) a.flip = dc > 0;
        if (Math.abs(nc - a.c) < 1e-6 && Math.abs(nr - a.r) < 1e-6) a.path.shift();
        return;
      }
      a.moving = false;
      if (a.path) { a.path = null; arrive(a); }
      if (a.at) { a.c = a.at[0]; a.r = a.at[1]; }
    }
    function arrive(a) {
      const [tc, tr] = a.goal, k = a.duty, done = () => { a.duty = null; a.at = null; a.goal = null; a.order = 'follow'; };
      if (k === 'guard' || k === 'wait' || k === 'bridge') {
        const free = k === 'bridge' ? holeAt(tc, tr) && !occupancy().get(tr * COLS + tc) : !occupancy().get(tr * COLS + tc) && !onHarold(tc, tr) && !bodyAt(tc, tr, a);
        if (!free) { say('...occupied.', a.id, 1.4); done(); return; }
        a.at = [tc, tr]; a.c = tc; a.r = tr; occ = null;
        say(ORDER_SAY[k], a.id, 1.4); return;
      }
      const L = letterOn(tc, tr);
      if (k === 'carry' && !a.carry) {
        if (L && movable(L)) { L.state = 'carried'; a.carry = L; occ = null; walkG = null; say('carry.', a.id, 1.4); if (window.WK_SOUND && !o.demo) WK_SOUND.letter(L.ch); }
        else say('...it\'s gone.', a.id, 1.4);
      } else if (k === 'carry') {
        if (cellFree(tc, tr)) { const l = a.carry; a.carry = null; l.state = 'settled'; settleAt(l, tc, tr, null); l.s0 = st.t - 0.1; say('there.', a.id, 1.4); if (BLANKS.length) entries(); }
        else say('...not there.', a.id, 1.4);
      } else if (k === 'copy') {
        if (L) { st.clip = { ch: L.ch, by: a.id }; say('copy.', a.id, 1.6); } else say('...it\'s gone.', a.id, 1.4);
      } else if (k === 'paste') {
        if (st.clip && cellFree(tc, tr)) {
          const l = { ch: st.clip.ch, word: 'paste', j: 0, x: (a.c + 0.5) * 8, y: (a.r + 0.5) * 16 - 12, z: 0, vx: 0, vy: 0, vz: 0, home: [-9, -9], cell: [tc, tr], state: 'settled', touched: -99, reveal: 0, extra: true };
          st.letters.push(l); settleAt(l, tc, tr, null); l.s0 = st.t - 0.1; st.clip = null; say('paste.', a.id, 1.6);
          if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
        } else say('...not there.', a.id, 1.4);
      }
      done();
    }

    // ── N10, Bug herded and lured (the chases; proposed – scenes/chapter-1.md's open question 17). He moves on the room's
    // clock, and with "clock": "click" only when you act. Loud: a quack that reaches him sends him straight away from where
    // the duck stands, a cell at a time – each the step that takes him furthest from it, rows counting double as the eye
    // reads them, on a tie the way he was going – for `run` cells (`run: 1` is chapter 1's one stone a quack). He never
    // crosses a body: the duck, a unicorn on guard, a letter, Malifex while he's played – nor leaves his `pen` (boxes: the
    // stepping stones, his field). With no step that takes him further he's cornered, and stops. Quiet (`lure`, chapters 4
    // and 5): he doesn't run from a quack, it sends him back to his den (where he started, or his `den`), and the cells it
    // reached stay loud for the place's `bug.quiet` ticks (3); on every other tick – while the duck is near, in his pen or
    // beside it – he comes a cell nearer the nearest lone letter within `smell`, the shortest way over quiet cells, and
    // stops beside it: a lure, not a chase. In his `home` (a box) its flag `set` is up
    const QUIET = (p.bug && p.bug.quiet) ?? 3;
    function bugPass(c, r, b) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || !grid()[r * COLS + c] || holeAt(c, r) || currentAt(c, r) || wallAt((c + 0.5) * 8, (r + 0.5) * 16)) return false;
      if (occupancy().get(r * COLS + c) || onHarold(c, r) || bodyAt(c, r, b) || (b.herd.pen && !b.herd.pen.some((B) => inBox(B, c, r)))) return false;
      const m = st.as === 'malifex' && mal();
      return !(m && Math.round(m.c) === c && Math.round(m.r) === r);
    }
    function flee(b, qc, qr) {
      const d = (c, r) => Math.hypot(c - qc, (r - qr) * 2), path = [];
      let [c, r] = b.cell, went = b.went;
      for (let k = 0; k < b.herd.run; k++) {
        let best = null, bd = d(c, r) + 1e-6;
        for (const s of went ? [went, ...N4] : N4) { if (!bugPass(c + s[0], r + s[1], b)) continue; const e = d(c + s[0], r + s[1]); if (e > bd + 1e-6) { bd = e; best = s; } }
        if (!best) break;
        c += best[0]; r += best[1]; went = best; path.push([c, r]);
      }
      return { path, went };
    }
    // (where a quack from where Harold stands at (L, R) would send each Bug it reaches, without sending him: the solver)
    function fleeFrom(L, R) {
      const x = (L + 1) * 8, y = (R + 1) * 16 - 20, out = [];
      for (const b of st.cast) if (b.herd && !b.gone && Math.hypot((b.cell[0] + 0.5) * 8 - x, ((b.cell[1] + 0.5) * 16 - y) * GR) <= REACH) { const F = flee(b, L + 0.5, R); out.push(b.id + (F.path.length ? F.path[F.path.length - 1].join(',') : '-')); }
      return out.join(';');
    }
    // (the ring reaches from where it's drawn, his chest; Bug runs from where the duck stands, (hc, hr) – level with his feet)
    function partyQuack(R, hc, hr) {
      st.loud.push({ x: R.x, y: R.y, reach: R.reach, left: QUIET });
      for (const b of st.cast) {
        if (!b.herd || b.gone || Math.hypot((b.cell[0] + 0.5) * 8 - R.x, ((b.cell[1] + 0.5) * 16 - R.y) * GR) > R.reach) continue;
        b.fled = st.clock.click + 1;   // (the click this quack is: he doesn't come back to quiet on it)
        if (b.herd.lure) {
          const [dc, dr] = b.herd.den; if (b.cell[0] === dc && b.cell[1] === dr) continue;
          bugGo(b, bugWay(b, (c, r) => c === dc && r === dr, false) || [[dc, dr]]); b.went = null;
          say('yip!', b.id, 1); if (window.WK_SOUND && !o.demo) WK_SOUND.yip();
          if (!st.flags.sentBack) { st.flags.sentBack = true; hint('loud: he goes back to his den', 2.6); }
          continue;
        }
        const F = flee(b, hc, hr);
        if (!F.path.length) { say('...', b.id, 1); if (!st.flags.cornered) { st.flags.cornered = true; hint('cornered, he stops', 2.4); } continue; }
        bugGo(b, F.path); b.went = F.went;
        say('yip!', b.id, 1); if (window.WK_SOUND && !o.demo) WK_SOUND.yip();
        if (!st.flags.herded) { st.flags.herded = true; hint('he runs from the quack – steer him, don\'t chase him', 3.4); }
      }
    }
    function bugGo(b, path) { b.tw = { path: path.map((x) => x.slice()) }; b.cell = path[path.length - 1].slice(); homeCheck(b); }
    function homeCheck(b) {
      const H = b.herd; if (!H.home || !H.set) return;
      if (inBox(H.home, b.cell[0], b.cell[1])) { if (!st.flags[H.set]) { st.flags[H.set] = true; say('zzz', b.id, 2.4); } } else delete st.flags[H.set];
    }
    // drawn on his way to his cell, a cell at a time; at rest, where he's put (a station's start, a load) is his cell
    function bugStep(a, dt) {
      if (!a.tw) { a.cell = [Math.round(a.c), Math.round(a.r)]; a.moving = false; a.pose = 'calm'; return; }
      const [nc, nr] = a.tw.path[0], dc = nc - a.c, dr = nr - a.r, vc = 20 * dt, vr = 10 * dt;
      a.c += clamp(dc, -vc, vc); a.r += clamp(dr, -vr, vr); a.moving = true; a.pose = 'run';
      if (Math.abs(dc) > 0.05) a.flip = dc > 0;
      if (Math.abs(nc - a.c) < 1e-6 && Math.abs(nr - a.r) < 1e-6) { a.tw.path.shift(); if (!a.tw.path.length) { a.tw = null; a.moving = false; a.pose = 'calm'; } }
    }
    const loudAt = (c, r) => st.loud.some((L) => Math.hypot((c + 0.5) * 8 - L.x, ((r + 0.5) * 16 - L.y) * GR) <= L.reach);
    const nearPen = (b) => { const P = b.herd.pen, L = footL(st.h.c), R = Math.round(st.h.r); return !P || P.some(([c0, r0, c1, r1]) => L + 1 >= c0 - 2 && L < c1 + 2 && R >= r0 - 2 && R < r1 + 2); };
    function bugTick() {
      for (const b of st.cast) if (b.herd && b.herd.lure && !b.gone && b.fled !== st.clock.click && !st.h.gone && nearPen(b)) lureStep(b);
      for (const L of st.loud) L.left--;
      st.loud = st.loud.filter((L) => L.left > 0);
    }
    function lureStep(b) {
      const [bc, br] = b.cell; let bait = null, bd = b.herd.smell + 1;
      for (const l of st.letters) { if (!(l.state === 'settled' || l.state === 'settling') || l.voice || l.hidden || l.wall || l.stuck || l.shut || l.entry || l.obj) continue; const d = Math.abs(l.cell[0] - bc) + Math.abs(l.cell[1] - br); if (d < bd) { bd = d; bait = l; } }
      if (!bait || bd === 1) return;
      const [tc, tr] = bait.cell, way = bugWay(b, (c, r) => Math.abs(c - tc) + Math.abs(r - tr) === 1, true);
      if (!way || !way.length) return;
      const s = way[0]; b.went = [s[0] - bc, s[1] - br]; bugGo(b, [s]);
      if (!st.flags.luredOnce) { st.flags.luredOnce = true; hint('quiet: he comes to it, a cell each time you act', 3.4); }
    }
    // his shortest way to the first cell `goal` takes (over quiet cells only, if `quiet`): the cells after his own, or null
    function bugWay(b, goal, quiet) {
      const [bc, br] = b.cell, from = new Map([[br * COLS + bc, -1]]), q = [[bc, br]];
      for (let i = 0; i < q.length; i++) {
        const [c, r] = q[i];
        if (goal(c, r)) { const out = []; for (let j = i; j > 0; j = from.get(q[j][1] * COLS + q[j][0])) out.unshift(q[j]); return out; }
        for (const [dx, dy] of N4) { const n = [c + dx, r + dy], k = n[1] * COLS + n[0]; if (from.has(k) || !bugPass(n[0], n[1], b) || (quiet && loudAt(n[0], n[1]))) continue; from.set(k, i); q.push(n); }
      }
      return null;
    }

    // ── N21, Patch (1.7, 2.5, 3.5): the first word built where she is (an actor with `loosens`: how many words, 1; and her
    // `area`, the part of the page that's hers – all of it without one) she comes and digs beside it – every stuck letter touching the new word, corners too, comes loose, to be pushed. Once:
    // the next word finds her gone, so which word comes first matters
    function patchDig(ls) {
      const P = st.cast.find((a) => a.loosens > (a.dug || 0) && (!a.patch || inBox(a.patch, ls[0].cell[0], ls[0].cell[1]))); if (!P) return;
      P.dug = (P.dug || 0) + 1;
      const near = (l) => ls.some((x) => Math.abs(x.cell[0] - l.cell[0]) <= 1 && Math.abs(x.cell[1] - l.cell[1]) <= 1);
      const freed = st.letters.filter((l) => l.stuck && near(l));
      for (const l of freed) { l.stuck = false; l.buried = false; l.vz = 70; }
      const [pc, pr] = openNear(ls[0].cell[0] - 2, ls[0].cell[1] + 1, false);
      P.gone = false; P.c = pc; P.r = pr; P.dance = st.t + 1.8; P.thenRoute = null;
      say(freed.length ? 'dig dig dig.' : 'dig?', P.id, 1.6);
      hint(freed.length ? 'patch dug out the ' + freed.map((l) => l.ch).join(' ') : 'patch dug beside it, and found nothing', 3);
      occ = null;
    }

    // ── each frame: what a unicorn carries rides over her head; pads; standing still; the gates they hold open
    const pressed = (P) => {
      const A = P.area, h = st.h, L = footL(h.c), R = Math.round(h.r), m = mal();
      if (!h.gone && (inBox(A, L, R) || inBox(A, L + 1, R))) return true;
      if (m && st.as === 'malifex' && inBox(A, Math.round(m.c), Math.round(m.r))) return true;
      for (const a of st.cast) if (!a.gone && ((posted(a) && inBox(A, a.at[0], a.at[1])) || (a.herd && inBox(A, a.cell[0], a.cell[1])))) return true;
      return st.letters.some((l) => !l.voice && !l.hidden && (l.state === 'settled' || l.state === 'settling' || l.state === 'word') && inBox(A, l.cell[0], l.cell[1]));
    };
    const inGate = (c, r) => { const m = st.as === 'malifex' && mal(); return onHarold(c, r) || !!bodyAt(c, r) || !!(m && Math.round(m.c) === c && Math.round(m.r) === r) || st.letters.some((x) => !x.voice && x.cell[0] === c && x.cell[1] === r && ['settled', 'settling', 'word', 'afloat'].includes(x.state)); };
    function partyFrame() {
      for (const a of st.cast) if (a.carry) { const l = a.carry; l.x = (a.c + 0.5) * 8; l.y = (a.r + 0.5) * 16 - 22; l.z = 0; }
      // N24: a pad (`pads`: { id, area }) is held down while a body is on it – the duck, Malifex while he's played, a
      // unicorn at her post, Bug, a letter pushed onto it: its flag is up, and the letters `shut` by it are gone
      for (const P of PADS) {
        const on = pressed(P); if (!!st.flags[P.id] === on) continue;
        if (on) st.flags[P.id] = true; else delete st.flags[P.id];
        if (window.WK_SOUND && !o.demo) WK_SOUND.letter(on ? 'p' : 'b');
        if (on && !st.flags.padOnce) { st.flags.padOnce = true; hint('held down, it opens – step off and it shuts', 3); }
      }
      // N27: standing still (`idle`: { area, secs, set, text }) – both Harold's feet in the area and no input for `secs`:
      // its flag goes up, for good. It's never wanted in a hurry: nothing in the room is timed
      const h = st.h, L = footL(h.c), R = Math.round(h.r);
      for (const Z of IDLES) if (!st.flags[Z.set] && st.as === 'harold' && !h.gone && inBox(Z.area, L, R) && inBox(Z.area, L + 1, R) && st.t - st.calm >= Z.secs) {
        st.flags[Z.set] = true; if (Z.text) hint(Z.text, 3.4); if (Z.say) say(Z.say, Z.who || 'harold', 2.6);
        if (window.WK_SOUND && !o.demo) WK_SOUND.solved();
      }
      if (PGATES.size) {
        let ch = false;
        for (const l of st.letters) {
          if (!l.shut || !PGATES.has(l.shut)) continue;
          const open = !!st.flags[l.shut];
          if (open && l.state !== 'gone') { l.state = 'gone'; ch = true; }
          // (a gate never shuts on someone standing in it – Malifex too, while he's played – nor on a letter)
          else if (!open && l.state === 'gone' && !inGate(l.cell[0], l.cell[1])) { l.state = 'settled'; ch = true; }
        }
        if (ch) { occ = null; walkG = null; }
      }
    }
    // (undo) the party as it stood: the unicorns' orders and what they carry, the clipboard, Bug's cell, what's loud,
    // what Patch dug out
    function partyMark() {
      return { clip: st.clip && { ...st.clip }, loud: st.loud.map((L) => ({ ...L })), order: st.order, stuck: st.letters.map((l) => (l.buried ? 2 : l.stuck ? 1 : 0)),
        cast: st.cast.map((a) => ({ duty: a.duty || null, at: a.at ? a.at.slice() : null, goal: a.goal ? a.goal.slice() : null, walking: !!a.path, carry: a.carry ? st.letters.indexOf(a.carry) : -1, order: a.order, cell: a.cell ? a.cell.slice() : null, went: a.went || null, dug: a.dug || 0 })) };
    }
    function partyUndo(Y) {
      st.clip = Y.clip && { ...Y.clip }; st.loud = Y.loud.map((L) => ({ ...L })); st.order = Y.order; st.owheel = null;
      st.letters.forEach((l, k) => { if (k < Y.stuck.length) { l.stuck = Y.stuck[k] > 0; l.buried = Y.stuck[k] > 1; } });
      st.cast.forEach((a, k) => {
        const v = Y.cast[k]; if (!v) return;
        a.dug = v.dug;
        if (a.who === 'uniclone') {
          // (one on her way when it was marked gets there at once)
          a.duty = v.duty; a.at = v.at && v.at.slice(); a.goal = v.goal && v.goal.slice(); a.path = v.walking ? [] : null; a.order = v.order; a.carry = v.carry >= 0 ? st.letters[v.carry] : null;
          if (a.at) { a.c = a.at[0]; a.r = a.at[1]; }
        }
        if (a.herd) { a.cell = v.cell.slice(); a.c = a.cell[0]; a.r = a.cell[1]; a.tw = null; a.went = v.went; homeCheck(a); }
      });
      occ = null; walkG = null;
    }
    // (the solver) the party as a key: the unicorns' posts and loads, the clipboard, Bug's cell, what's loud
    const partyKey = () => !PARTY ? '' : st.cast.map((a) => (a.duty ? a.duty[0] + (a.at || a.goal || []).join(',') : '') + (a.carry ? 'c' + st.letters.indexOf(a.carry) : '') + (a.herd ? 'b' + a.cell.join(',') : '') + (a.dug ? 'd' : '')).join(';') + '/' + (st.clip ? st.clip.ch : '') + '/' + st.loud.map((L) => L.x + ',' + L.y + ',' + L.left).join(';') + '/' + PADS.map((P) => (st.flags[P.id] ? 1 : 0)).join('') + IDLES.map((Z) => (st.flags[Z.set] ? 1 : 0)).join('');
    // ── the words that lie: read from left to right where they rest, whatever they lie on, each letter as it is turned. Half
    // round, only a few letters are still one: NO becomes ON. What stands there is a flag for as long as it stands there:
    //   "reads": [{ "reads": "ON", "of": "no", "flag": "open" }]   (of: a word that has to be part of it · in: [x0, y0, x1, y1], px,
    //   where it has to lie · keep: once read, the flag stays · becomes: a word of the word book – its letters flash and it stands
    //   there, for good; at: [c, r] of its first cell, if that is known beforehand, h: how tall)
    // Whoever moves them says when they are at rest (l.rest) and asks for the reading
    const HALF = 'NOSHIXZ';
    const face = (l) => { const a = Math.abs(Math.atan2(Math.sin(l.ang), Math.cos(l.ang))); return a < 0.1 ? l.ch : a > Math.PI - 0.1 && HALF.includes(l.ch) ? l.ch : '?'; };
    function read() {
      const rest = st.letters.filter((l) => l.state === 'lies' && l.rest).sort((a, b) => a.x - b.x), runs = [], taken = new Set();
      for (const l of rest) {
        if (taken.has(l)) continue; const run = [l]; taken.add(l);
        // the next one lies a letter's step to the right, on the same line
        for (let a = l, b; ; a = b) { b = rest.find((x) => { const d = (a.pitch + x.pitch) / 2; return !taken.has(x) && Math.abs(x.y - a.y) < 8 && Math.abs(x.x - a.x - d) < d * 0.37; }); if (!b) break; run.push(b); taken.add(b); }
        runs.push(run);
      }
      const texts = runs.map((run) => run.map(face).join(''));
      for (const R of READS) { let run = null; if (texts.some((t, k) => (run = runs[k]) && t === R.reads && (!R.of || runs[k].some((l) => l.word === R.of)) && (!R.in || runs[k].every((l) => l.x > R.in[0] && l.x < R.in[2] && l.y > R.in[1] && l.y < R.in[3])))) { if (R.becomes && !st.flags[R.flag]) stand(R, run); st.flags[R.flag] = true; } else if (!R.keep && !R.becomes) delete st.flags[R.flag]; }
      return texts;
    }

    // a big word becomes what it says (as a small one does: becomeNow), its letters' middle over the thing's
    function stand(R, run) {
      const K = R.becomes, x = (run[0].x + run[run.length - 1].x) / 2, at = R.at || [Math.round(x / 8 - K.length / 2), Math.round(run[0].y / 16 - 0.5)];
      for (const l of run) { l.state = 'word'; l.rest = false; }
      if (window.WK_SOUND && !o.demo) WK_SOUND.word(K);
      st.becomes.push({ text: K, at, dir: 'row', h: R.h, t: st.t, thing: sc.thing(K, at, 'row', R.h), idx: run.map((l) => st.letters.indexOf(l)), letters: run.map((l) => ({ ch: l.ch, x: l.x, y: l.y, size: l.size })) });
      occ = null; walkG = null;
    }

    // ── letters
    function loosen(l, R, i) {
      if (l.state === 'lies') return;
      // (a look or a line: colour sight, the blueprint and the guide loosen nothing)
      if (R.kind === 'sight' || R.kind === 'blueprint' || R.kind === 'guide') return;
      // a quack at Bug's den sends what he hoarded home; a letter in his mouth comes only from a quack that meets him
      if (l.state === 'den') { giveBack(l); return; }
      if (l.state === 'carried' || l.state === 'flying' || l.state === 'pocket') return;
      // a word in Malifex's hood: the duck's quack lets it down where it hovers
      if (l.state === 'hooded') { dropHood(R); return; }
      // (cells) only a built word comes apart; a lone letter hops where it stands, so the quack is seen to reach it
      if (CELLS) {
        // (the tide's attractor: the quack clicks it, and a clicked one pulls nothing again – 4.3, 4.4)
        if (l.attract) { const i = st.letters.indexOf(l); if (!st.mv.vis.includes(i)) { st.mv.vis.push(i); l.vz = 70; hint('clicked – it stops pulling', 2.4); } return; }
        const verb = verbAt(l.cell[0], l.cell[1]), k = R.kind === 'slow' ? RK.slow : 1;
        // loosen: it hangs a tick (the slow ring three) for the wind to take it a cell; a built word comes apart and its
        // letters hang too (in a room with height a built word is a piece of the building: only a lone letter hangs)
        if (verb === 'loosen' && !l.voice && !l.hidden && (l.state === 'settled' || (l.state === 'word' && !HT)) && !locked(l)) {
          for (const x of l.state === 'word' ? unmake(l, R) : [l]) if (x.state === 'settled') { x.hang = Math.max(x.hang || 0, k); x.hangHand = clockAt(x.cell[0], x.cell[1]); x.vz = 50; }
          if (!st.flags.loosened) { st.flags.loosened = true; hint('loosened, a letter goes where the wind takes it, then settles', 3.4); }
          return;
        }
        // lift: the letters were lifted when the quack went out (lift, above); a built word comes apart
        if (verb === 'lift') { if (l.state === 'word' && !HT) unmake(l, R); return; }
        // (height: a built word is a piece of the building – the quack only makes it hop)
        if (HT && (l.state === 'word' || l.state === 'settled')) { l.vz = 70; return; }
        // (a word the quack takes apart isn't also sent riding by it: the ring reaches each letter once)
        if (l.state === 'word') { for (const x of unmake(l, R)) R.hit.add(st.letters.indexOf(x)); }
        // a letter on a lane rides it (the MIDI hall: 03-GAMEPLAY.md's rings, chapter 2) – from where it was quacked (qAt: a rest or the
        // skip sends it back there)
        else if (l.state === 'settled' && laneAt(l.cell[0], l.cell[1])) { l.ride = LANES[laneAt(l.cell[0], l.cell[1]).k].ride * k; l.qAt = l.cell.slice(); if (!st.flags.rode) { st.flags.rode = true; hint('quacked, a letter rides the lane – on the beat', 3); } }
        // a letter locked on its mark with the word not made (pushed back into the last stream): the quack frees it
        else if (locked(l)) { mark(); if (land(l, reachable())) { walkG = null; if (!st.flags.freed) { st.flags.freed = true; hint('shaken loose', 2); } } }
        else if (l.state === 'settled') { l.vz = 70; if (!st.flags.cellQuack) { st.flags.cellQuack = true; hint('here a quack takes built words apart – walk into a letter to push it', 4); } }
        return;
      }
      // a letter on a track isn't scattered: the quack hops it one cell on towards its place (STOP's wall opens a
      // step at a time; quacks and pushes together walk letters home)
      if (l.rail) { if (l.state === 'settled' && railHop(l, l.ri + 1)) l.more = QUACK_HOPS - 1; return; }
      if (l.voice || l.hidden || l.state === 'word' || l.state === 'gone') return;
      const d = Math.hypot(l.x - R.x, (l.y - R.y) * GR) || 1, h1 = hash(i, Math.floor(R.t0 * 10), 41), h2 = hash(i, 7, Math.floor(R.t0 * 10));
      if (l.state === 'settled' || l.state === 'settling') { for (const s of slots) if (s.by === l) s.by = null; occ = null; }
      l.state = 'loose'; l.still = false; l.touched = st.t; l.slot = null;
      l.slowK = R.kind === 'slow' ? RK.slow : 1;   // (the slow ring: it hangs three times as long before it settles)
      l.vz = 80 + h1 * 40; l.vx += ((l.x - R.x) / d) * 14 + (h1 - 0.5) * (l.wall ? 70 : 16); l.vy += ((l.y - R.y) / d) * 6 + (h2 - 0.5) * (l.wall ? 40 : 8);
      // a sign whose letters fall ("falls": the lab's RAIN, with no wind to carry them): knocked off its board onto the
      // ground below it, about four rows down and a little aside – nudged as the others are, they'd settle straight
      // back onto the sign and the quack would seem to do nothing (chapter 0's signs hop back, or ride the wind)
      if (l.falls && l.cell[0] === l.home[0] && l.cell[1] === l.home[1]) { l.vz = 120 + h1 * 30; l.vy = 95 + h2 * 25; l.vx = Math.sign(l.x - R.x || 1) * 18 + (h1 - 0.5) * 24; }
    }
    const slotFor = (l, rc, rr) => {
      let best = null, bd = 1e9;
      // (a slot another letter is already drifting to is taken too: TREE's two E's came in side by side)
      for (const s of slots) { if (s.ch !== l.ch || (s.by && s.by !== l) || st.letters.some((x) => x !== l && x.slot === s)) continue; const dc = Math.abs(s.c + 0.5 - l.x / 8), dr = Math.abs(s.r + 0.5 - l.y / 16); if (dc <= rc && dr <= rr) { const d = dc + dr * 2; if (d < bd) { bd = d; best = s; } } }
      return best;
    };
    function freeCell(l) {
      const c0 = Math.floor(l.x / 8), r0 = Math.floor(l.y / 16), O = occupancy(), hc = footL(st.h.c) + 0.5, hr = Math.round(st.h.r);
      let best = null, bd = 1e9;
      for (let dr = -4; dr <= 4; dr++) for (let dc = -12; dc <= 12; dc++) {
        const c = c0 + dc, r = r0 + dr, d = Math.abs(dc) + Math.abs(dr) * 2.2; if (d >= bd) continue;
        if (c < 0 || r < 1 || c >= COLS || r >= ROWS - 1 || O.has(r * COLS + c) || wallAt((c + 0.5) * 8, (r + 0.5) * 16)) continue;
        if (!grid()[r * COLS + c] && !holeAt(c, r)) continue;   // never settles where Harold can't reach it
        if (Math.abs(c - hc) < 4 && Math.abs(r - hr) < 1.5) continue;
        if (slots.some((s) => s.c === c && s.r === r && s.ch !== l.ch)) continue;
        bd = d; best = [c, r];
      }
      return best || [c0, r0];
    }
    function settleAt(l, c, r, s) {
      l.state = 'settling'; l.cell = [c, r]; l.fx = l.x; l.fy = l.y; l.s0 = st.t; l.vx = l.vy = l.vz = 0; l.z = 0;
      if (s) s.by = l; l.slot = null; occ = null;   // (its claim ends here: s.by holds the place now)
    }
    function settle(l) {
      // a sign's letters hop and settle back onto the sign, if they haven't gone far
      if (l.on && Math.abs(l.x / 8 - 0.5 - l.home[0]) < 3.5 && Math.abs(l.y / 16 - 0.5 - l.home[1]) < 1.6 && !occupancy().has(l.home[1] * COLS + l.home[0])) { settleAt(l, l.home[0], l.home[1], null); return; }
      const s = slotFor(l, l.lying ? 6.5 : 3.2, l.lying ? 3.2 : 2); if (s) settleAt(l, s.c, s.r, s); else { const [c, r] = freeCell(l); settleAt(l, c, r, null); } }
    // afloat: it moves a cell on each tick of its stream's clock (below), drawn in three steps between cells, bobbing a pixel
    const FLOW = 0.2;
    function stepAfloat(l, i) {
      const tx = (l.cell[0] + 0.5) * 8, ty = (l.cell[1] + 0.5) * 16, age = st.t - (l.s0 ?? -9), dur = l.gl || FLOW;
      if (age < dur) { const a = STEP3[Math.min(2, Math.floor(age / (dur / 3)))]; l.x = tx + ((l.fx ?? tx) - tx) * a; l.y = ty + ((l.fy ?? ty) - ty) * a; l.z = 0; return false; }
      // (on a current or a lane, there it's a letter like any other till the next tick: pushed, or part of a word)
      if (l.cur != null) { l.cur = null; l.state = 'settled'; l.x = tx; l.y = ty; l.z = 0; occ = null; walkG = null; return true; }
      l.x = tx; l.y = ty; l.z = (st.t * 2 + i * 0.37) % 1 < 0.5 ? 1 : 0;
      return false;
    }
    // ── the clock: one for the room, with two hands. Beats come in real time at the place's tempo ("clock": { "beat": 96 },
    // the MIDI hall); clicks come only when the player acts – a push, a quack, Malifex's hood or spell ("clock": "click",
    // the 404 sea: it waits for you). Whatever moves by itself moves on one of them, a cell a tick: streams, currents,
    // lanes – a mover's own `clock` ("beat" or "click") or the place's. Without one, a place's streams tick on a beat of
    // 300 a minute, the 0.2 s they always moved at. Undo and `restart the room` put the clock back with everything on it
    const CLK = typeof p.clock === 'string' ? { hand: p.clock } : p.clock || {};
    const BPM = CLK.beat || 60 / FLOW, BEAT = 60 / BPM, HAND = CLK.hand || 'beat';
    const handOf = (x) => (x && x.clock) || HAND;
    const moverHand = (l) => { const [c, r] = l.cell, q = currentAt(c, r) || laneAt(c, r); if (q) return handOf((currentAt(c, r) ? CURRENTS : LANES)[q.k]); return handOf(STREAMS[l.si ?? streamAt(c, r)]); };
    const tween = (hand) => (hand === 'beat' ? Math.min(BEAT, FLOW) : 0.15);
    let claims = new Map(), rideStop = false;
    function tick(hand) {
      claims = new Map();
      let moved = false, settled = false;
      // an echo's ring again, from where it was quacked (lifting before this tick moves anything, as a quack does)
      // (a repeat is the tick itself: what it reaches is lifted, or set riding, now – so the echo carries a letter the same
      // way whenever in the beat the quack came)
      for (const E of st.echoes) if (E.hand === hand && E.left > 0) { E.left--; const R = ring('echo', E.x, E.y); R.reach = E.reach; R.echo = true; if (CELLS) { lift(R); ride(R); } }
      if (st.echoes.length) st.echoes = st.echoes.filter((E) => E.left > 0);
      // the order in a tick: the guide's line, then the water, then what hangs – a held letter stays where it is
      const took = guideTick(hand); if (took.moved) moved = true;
      st.letters.forEach((l) => { if (l.state === 'afloat' && l.cur == null && STREAMS.length && moverHand(l) === hand && !(l.hold > 0) && !took.has(l)) { const r = flowStream(l); if (r) { moved = true; if (r === 'settled') settled = true; } } });
      rideStop = false;
      if (CURRENTS.length || LANES.length) moved = carry(hand, took) || moved;
      if (rideStop && RESTS.length) settled = true;   // (a ride stopped short: what it spells, and what's left on a rest)
      if (hand === 'beat' && LIFTS.length) lifts();
      if (BUGS && hand === HAND) bugTick();
      if (HAVE.length || QZ.length || p.quack) {
        const hg = hangTick(hand); if (hg.moved) moved = true; if (hg.ended) settled = true;
        for (const l of st.letters) if (l.hold > 0 && l.holdHand === hand) l.hold--;
      }
      if (MOVERS) { const pg = pageTick(hand); if (pg.moved) moved = true; if (pg.settled) settled = true; }
      if (settled) { words2(); if (MOVERS) pageRules(); }
      if (moved && p.clock && !st.h.gone && window.WK_SOUND && !o.demo && WK_SOUND.beat) WK_SOUND.beat(hand === 'beat' && st.clock.beat % 4 === 0);
    }
    const click = () => { st.clock.click++; tick('click'); };
    // Harold (his two cells from column c) beside water that moves on clicks: a stream's or a current's
    const clickWater = (c, r) => { const q = currentAt(c, r); if (q) return handOf(CURRENTS[q.k]) === 'click'; const k = streamAt(c, r); return k >= 0 && inWater(c, r) && handOf(STREAMS[k]) === 'click'; };
    const plopAt = (c, r) => CELLS && [[c - 1, r], [c + 2, r], [c, r - 1], [c + 1, r - 1], [c, r + 1], [c + 1, r + 1]].some(([a, b]) => clickWater(a, b));
    // a stream's letter, on its tick: a cell on towards a free mark of its own letter, or locked in there ('settled'),
    // or after three ticks with no mark for it, ashore. Answers whether it moved
    function flowStream(l) {
      const [c, r] = l.cell;
      // its stream is the one it went into (where two cross, it keeps to its own); out of the water, it's ashore
      if (l.si == null || !STREAMS[l.si]) l.si = streamAt(c, r);
      if (l.si < 0 || (streamAt(c, r) < 0 && !markOf(STREAMS[l.si], c, r))) { l.state = 'settled'; l.z = 0; l.si = null; occ = null; return 'settled'; }
      const S = STREAMS[l.si], O = occupancy(), [fx, fy] = S.f;
      // its mark: the nearest free one of its letter, not already claimed this tick by a letter ahead of it
      let m = null, bd = 1e9;
      for (const x of S.marks) { if (x.ch !== l.ch || claims.has(x)) continue; const y = O.get(x.r * COLS + x.c); if (y && y !== l) continue; const d = Math.abs(x.c - c) + Math.abs(x.r - r); if (d < bd) { bd = d; m = x; } }
      // no mark for it here: it bobs three ticks, then washes up on the bank Harold can reach
      if (!m) { if ((l.idle = (l.idle || 0) + 1) >= 3) { l.idle = 0; ashore(l); return l.state !== 'afloat' && 'settled'; } return false; }
      claims.set(m, l);
      if (m.c === c && m.r === r) { l.state = 'settled'; l.z = 0; l.si = null; occ = null; walkG = null; if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch); return 'settled'; }
      // any water will do on the way (where streams cross), and the cells of its own marks
      const go = (c2, r2) => { if ((streamAt(c2, r2) < 0 && !markOf(S, c2, r2)) || O.get(r2 * COLS + c2)) return false; glide(l, c2, r2, tween(handOf(S))); return true; };
      // the water runs to the marks from both ends: along the stream towards their row, across it towards its own
      const along = (cc, rr) => cc * fx + rr * fy, across = (cc, rr) => cc * fy + rr * fx;
      const da = along(m.c, m.r) - along(c, r), dp = across(m.c, m.r) - across(c, r), sa = Math.sign(da), sp = Math.sign(dp);
      // far off, it keeps going along and steps across when it can; near, it steps across to its own column first. It
      // only enters the marks' row at its own mark, or where there's no mark (where two streams meet, a pool)
      const across1 = () => !!dp && go(c + sp * fy, r + sp * fx);
      const along1 = () => (Math.abs(da) > 1 || (Math.abs(da) === 1 && (!dp || !STREAMS.some((T) => markOf(T, c + sa * fx, r + sa * fy))))) && go(c + sa * fx, r + sa * fy);
      if (Math.abs(da) > 1 ? along1() || across1() : across1() || along1()) return true;
      if (!da && dp && (go(c + fx, r + fy) || go(c - fx, r - fy))) return true;          // in the marks' row, hemmed in: out of it a row to go round
      return false;   // nothing to do: it looks again next tick
    }
    // currents and lanes on a tick: every letter that can moves a cell along its arrow – the ones in front first, so a
    // line of them moves as one – and the rest wait against whatever stops them. A rider's ride ends when it's stopped
    function carry(hand, skip) {
      const O = occupancy(), go = [], dur = tween(hand);
      for (const l of st.letters) {
        if (l.voice || l.hidden || !(l.state === 'settled' || l.state === 'afloat') || l.hold > 0 || (skip && skip.has(l))) continue;
        const [c, r] = l.cell, q = currentAt(c, r), z = !q && l.ride > 0 && laneAt(c, r);
        if ((q && handOf(CURRENTS[q.k]) === hand) || (z && handOf(LANES[z.k]) === hand)) go.push([l, q || z, !!z]);
        else if (l.ride && !z && !laneAt(c, r)) l.ride = 0;   // (pushed off its lane)
      }
      let moved = false, more = true;
      const done = new Set();
      while (more) {
        more = false;
        for (const [l, q, lane] of go) {
          if (done.has(l) || !q.next) continue;
          let [c2, r2] = q.next;
          // (the scratch: a rider that comes to it skips back four cells along its lane – 2.6)
          if (lane && SCRATCH.size && SCRATCH.has(r2 * COLS + c2)) { const bk = LANES[q.k].cells[q.j - 3]; if (!bk) continue; [c2, r2] = bk; st.mv.scratched = (st.mv.scratched || 0) + 1; if (!st.flags.scratched) { st.flags.scratched = true; hint('the scratch – it skipped back', 2.6); } }
          const y = O.get(r2 * COLS + c2);
          if (y || onHarold(c2, r2) || wallAt((c2 + 0.5) * 8, (r2 + 0.5) * 16) || (PARTY && bodyAt(c2, r2))) continue;
          O.delete(l.cell[1] * COLS + l.cell[0]); O.set(r2 * COLS + c2, l); done.add(l); more = moved = true;
          glide(l, c2, r2, dur); l.state = 'afloat'; l.cur = 1;
          if (lane) l.ride--;
        }
      }
      for (const [l, , lane] of go) if (!done.has(l) && lane) { l.ride = 0; rideStop = true; }
      occ = null;
      return moved;
    }
    // a letter carried a cell by what it's on (a stream, a current, a lane), drawn in steps over `dur`
    function glide(l, c, r, dur) { l.fx = l.x; l.fy = l.y; l.cell = [c, r]; l.s0 = l.moved = st.t; l.gl = dur; l.idle = 0; occ = null; }
    // ── pages that move (the keys at the top): their state, rules and ticks
    function moversReset() {
      st.mv = { wsh: WALLS.map(() => 0), held: {}, own: {}, vis: [], q: null, round: null };
      // a thumb and a window's face are letters of a kind: in the way, pushed (a thumb along its rail, a window whole),
      // put back by undo and kept by the save as letters are
      const add = (ch, c, r, id, f) => st.letters.push({ ch, word: id, j: 0, x: (c + 0.5) * 8, y: (r + 0.5) * 16, z: 0, vx: 0, vy: 0, vz: 0, home: [c, r], cell: [c, r], lv: 0, tall: 1, state: 'settled', touched: -99, reveal: 0, ...f });
      THUMBS.forEach((T, k) => add('█', T.rail[0], T.at, T.id, { thumb: k, tint: 'thumb' }));
      for (const Wn of WINS) { const [c0, r0, c1, r1] = Wn.face; for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) add(Wn.glyph || '▒', c, r, Wn.id, { obj: Wn.id, win: Wn.id, tint: 'face' }); }
      for (const w of words) if (w.attract || w.bolt) for (const l of st.letters) if (l.word === w.id) { l.attract = !!w.attract; l.bolt = !!w.bolt; }
      occ = null; walkG = null; pageRules();
    }
    // the words a line of cells reads: its runs of settled letters, left to right, a gap between each
    function runsOf(cells) {
      const out = [], O = occupancy(); let cur = '';
      for (const [c, r] of cells) { const x = O.get(r * COLS + c); if (x && x.state === 'settled' && !x.voice && !x.obj && x.thumb == null) cur += x.ch; else if (cur) { out.push(cur); cur = ''; } }
      if (cur) out.push(cur);
      return out;
    }
    // a window's title row where the window stands now (it moves with the face), and the letters on it
    function titleOf(Wn) {
      const f = st.letters.find((x) => x.win === Wn.id), dc = f ? f.cell[0] - f.home[0] : 0, dr = f ? f.cell[1] - f.home[1] : 0, [c0, c1, r] = Wn.title, cells = [];
      for (let c = c0 + dc; c < c1 + dc; c++) cells.push([c, r + dr]);
      const O = occupancy();
      return { cells, ls: cells.map(([c, rr]) => O.get(rr * COLS + c)).filter((x) => x && !x.voice && !x.obj && x.thumb == null) };
    }
    // what the page's words do, read after anything settles (and after an undo): NOW on a banner holds it lit, OWN on a
    // window's title makes it yours, CLOSE shuts it; a letter alone on a rest drops back. Their flags follow the room
    function pageRules() {
      const F = {};
      for (const B of BLINKS) if (B.hold) {
        const cells = []; for (let c = B.cells[0]; c < B.cells[2]; c++) cells.push([c, B.text]);
        const h = runsOf(cells).includes(B.hold);
        if (h && !st.mv.held[B.id] && st.t > 0.1) { if (window.WK_SOUND && !o.demo) WK_SOUND.word(B.hold); hint('it stays lit', 2.4); }
        st.mv.held[B.id] = h; F[B.hold] = F[B.hold] || h;
      }
      for (const Wn of WINS) {
        const face = st.letters.filter((x) => x.win === Wn.id), open = face.some((x) => x.state !== 'gone'), t = open ? runsOf(titleOf(Wn).cells) : [];
        // (closed, a window folds away: its face is gone and what was written on it stays where it lies)
        if (open && Wn.close && t.includes(Wn.close)) { for (const x of face) x.state = 'gone'; occ = null; walkG = null; if (st.t > 0.1) { if (window.WK_SOUND && !o.demo) WK_SOUND.word(Wn.close); hint('closed', 2); } }
        const shut = face.every((x) => x.state === 'gone');
        st.mv.own[Wn.id] = !shut && !!Wn.own && t.includes(Wn.own);
        if (st.mv.own[Wn.id] && !st.flags.ownHint && st.t > 0.1) { st.flags.ownHint = true; hint('yours now – it moves whole', 2.6); }
        if (Wn.own) F[Wn.own] = F[Wn.own] || st.mv.own[Wn.id];
        if (Wn.close) F[Wn.close] = F[Wn.close] || shut;
      }
      if (RESTS.length) for (const l of st.letters) {
        if (l.state !== 'settled' || l.ride > 0 || l.voice || !restAt(l.cell[0], l.cell[1])) continue;
        const to = l.qAt && cellFree(l.qAt[0], l.qAt[1]) ? l.qAt : null;
        if (to) settleAt(l, to[0], to[1], null); else land(l, reachable());
        if (!st.flags.rested) { st.flags.rested = true; hint('alone on a rest, a letter drops through', 2.8); }
      }
      for (const [K, v] of Object.entries(F)) { const k = K.toLowerCase(); if (v) st.flags[k] = true; else delete st.flags[k]; }
    }
    // a wall is held while Harold stands in it (it waits for you) or a letter lies on its plate
    function wallHeld(k) {
      const w = WALLS[k], L = footL(st.h.c), R = Math.round(st.h.r);
      if (!st.h.gone && (inBox(w.cells, L, R) || inBox(w.cells, L + 1, R))) return true;
      return (w.plates || []).some(([c, r]) => occupancy().get(r * COLS + c));
    }
    // (a wall sounds from as far as the smallest screen shows – 44 × 22 cells – and only while Harold is in this area)
    const heard = ([c0, r0, c1, r1]) => !st.h.gone && st.h.c > c0 - 24 && st.h.c < c1 + 24 && st.h.r > r0 - 14 && st.h.r < r1 + 14;
    // a wall scrolls a row (d: −1 up, 1 down), and what's in its holes with it
    function scrollWall(k, d) {
      if (!d || wallHeld(k)) return false;
      const w = WALLS[k], r0 = w.cells[1], wrap = (r) => r0 + ((((r - r0 + d) % w.H) + w.H) % w.H);
      st.mv.wsh[k] = (((st.mv.wsh[k] + d) % w.H) + w.H) % w.H;
      for (const l of st.letters) {
        if (l.voice || l.state === 'gone' || l.state === 'word' || !inBox(w.cells, l.cell[0], l.cell[1])) continue;
        const r2 = wrap(l.cell[1]);
        if (Math.abs(r2 - l.cell[1]) === 1) { glide(l, l.cell[0], r2, tween('beat')); l.state = 'afloat'; l.cur = 1; } else { l.cell = [l.cell[0], r2]; l.x = (l.cell[0] + 0.5) * 8; l.y = (r2 + 0.5) * 16; }
      }
      occ = null;
      if (heard(w.cells) && window.WK_SOUND && !o.demo) WK_SOUND.letter(d < 0 ? 'u' : 'd');
      return true;
    }
    // a thumb on its rail: pushed up or down a cell, it scrolls its front wall the way it went and its back wall the other
    // (3.2's linked walls: one push, two walls – so the holes' heights always add up the same, till a wall is held)
    function pushThumb(l, dx, dy) {
      const T = THUMBS[l.thumb], [c, a, b] = T.rail, r2 = l.cell[1] + dy;
      if (dx) { hint('it runs up and down', 1.8); return false; }
      if (r2 < a || r2 > b || !cellFree(c, r2)) return false;
      mark();
      settleAt(l, c, r2, null); l.s0 = st.t - 0.22; l.touched = st.t;
      const f = T.front >= 0 && scrollWall(T.front, dy), g = T.back >= 0 && scrollWall(T.back, -dy);
      if (!st.flags.thumbed) { st.flags.thumbed = true; hint('one push, two walls', 2.6); } else if ((f || g) && !(f && g) && !st.flags.jammed) { st.flags.jammed = true; hint('jammed – only one wall moved', 2.6); }
      click();
      return true;
    }
    // _self: the front letter of a row pushed into a frame's edge comes out of the frame's copy of the room at `out`,
    // going `outDir` (the way it went in, unless the place says), and shoves the row it finds there a cell on
    function portal(P, row, dx, dy) {
      const x = row[row.length - 1], O = occupancy(), [oc, or] = P.out, [ex, ey] = P.outDir || P.dir, shove = [];
      let c = oc, r = or;
      for (let y = O.get(r * COLS + c); y; y = O.get(r * COLS + c)) { if (!(y.state === 'settled' || y.state === 'settling') || y.obj || y.thumb != null || shove.length >= 8) return false; shove.push(y); c += ex; r += ey; }
      if (!cellFree(c, r) && (shove.length || !cellFree(oc, or))) return false;
      mark();
      for (let k = shove.length - 1; k >= 0; k--) { const y = shove[k]; settleAt(y, y.cell[0] + ex, y.cell[1] + ey, null); y.s0 = st.t - 0.22; y.touched = st.t; }
      for (let k = row.length - 2; k >= 0; k--) { const y = row[k]; settleAt(y, y.cell[0] + dx, y.cell[1] + dy, null); y.s0 = st.t - 0.22; y.touched = st.t; }
      x.x = (oc - ex + 0.5) * 8; x.y = (or - ey + 0.5) * 16; settleAt(x, oc, or, null); x.touched = st.t;
      occ = null;
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(x.ch);
      if (!st.flags.portal) { st.flags.portal = true; hint('in through the frame, out of its copy of the room', 3); }
      click();
      return true;
    }
    // the tide: from every live attractor in its area, how many steps over its floor (a cell beside it is 1)
    const tideKept = new Map();
    function tideField(T) {
      const at = []; st.letters.forEach((l, i) => { if (l.attract && l.state !== 'gone' && !st.mv.vis.includes(i) && inBox(T.area, l.cell[0], l.cell[1])) at.push(l); });
      const g = grid(), key = at.map((l) => l.cell.join()).join('|'), was = tideKept.get(T);
      if (was && was.key === key && was.g === g) return was.d;
      const d = new Int16Array(COLS * ROWS).fill(-1), q = [];
      for (const l of at) { const i = l.cell[1] * COLS + l.cell[0]; d[i] = 0; q.push(i); }
      for (let h = 0; h < q.length; h++) {
        const i = q[h], c = i % COLS, r = (i / COLS) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const c2 = c + dx, r2 = r + dy, j = r2 * COLS + c2;
          if (!inBox(T.area, c2, r2) || d[j] >= 0 || !g[j] || holeAt(c2, r2) || wallAt((c2 + 0.5) * 8, (r2 + 0.5) * 16)) continue;
          d[j] = d[i] + 1; q.push(j);
        }
      }
      tideKept.set(T, { key, g, d });
      return d;
    }
    // a tick of the tide: every lone letter on its floor a cell down the field – the nearest first, so a line moves as one;
    // along the row first where two ways are as short; it waits while the way is taken, and stops beside the attractor
    function tide(T, dry) {
      const d = tideField(T), O = occupancy(), ls = [];
      for (const l of st.letters) {
        if (l.state !== 'settled' || l.voice || l.hidden || l.attract || l.obj || l.thumb != null || l.ride > 0 || !inBox(T.area, l.cell[0], l.cell[1])) continue;
        if (T.still && T.still.some((b) => inBox(b, l.cell[0], l.cell[1]))) continue;   // (on a banner lying flat: the crowd leaves it)
        const k = d[l.cell[1] * COLS + l.cell[0]]; if (k > 1) ls.push([l, k]);
      }
      ls.sort((a, b) => a[1] - b[1]);
      let moved = false;
      for (const [l, k] of ls) {
        const [c, r] = l.cell, nx = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].find(([c2, r2]) => d[r2 * COLS + c2] === k - 1 && !O.get(r2 * COLS + c2) && !onHarold(c2, r2));
        if (!nx) continue;
        if (dry) return true;
        O.delete(r * COLS + c); O.set(nx[1] * COLS + nx[0], l); glide(l, nx[0], nx[1], tween(T.clock || HAND)); l.state = 'afloat'; l.cur = 1; moved = true;
      }
      occ = null;
      if (moved && !st.flags.tide) { st.flags.tide = true; hint('the crowd takes it – move what they click', 3); }
      return moved;
    }
    // a tick of the page: the walls on the clock, a push waiting for a lit beat, a fall from a dark banner, the round's
    // skip, the tide
    function pageTick(hand) {
      let moved = false, settled = false;
      if (hand === 'beat') {
        WALLS.forEach((w, k) => { if (w.every && st.clock.beat % w.every === 0 && scrollWall(k, w.dir) && heard(w.cells)) moved = true; });   // (moved: what the tick is heard for)
        if (BLINKS.length) {
          const Q = st.mv.q, l = Q && st.letters[Q.i], B = l && blinkAt(l.cell[0], l.cell[1]);
          if (Q && (!B || lit(B))) { st.mv.q = null; if (st.h.c === Q.h[0] && st.h.r === Q.h[1] && pushCell(l, Q.dx, Q.dy) === true) moved = true; }
          const L = footL(st.h.c), R = Math.round(st.h.r), D = !st.h.gone && [L, L + 1].map((c) => blinkAt(c, R) && holeAt(c, R) && !lit(blinkAt(c, R)) && blinkAt(c, R)).find(Boolean);
          if (D) {
            // (undone, he's back on it on its lit beat, with the whole beat to step off)
            mark(); const u = undos[undos.length - 1]; if (u) u.C = { ...u.C, beat: u.C.beat - 1, ph: 0 };
            st.h.c = D.fall[0] + 0.5; st.h.r = D.fall[1]; st.h.step = null; st.h.moving = false;
            say('plop.', 'harold', 1.2); if (window.WK_SOUND && !o.demo) WK_SOUND.letter('o');
            if (!st.flags.fell) { st.flags.fell = true; hint('dark, it doesn\'t hold you – a floor down', 2.8); }
          }
        }
        if (SKIP && st.clock.beat % SKIP.beats === 0) {
          const R0 = st.mv.round; let n = 0;
          if (R0) {
            st.letters.forEach((l, i) => {
              if (!(l.ride > 0) || !inBox(SKIP.area, l.cell[0], l.cell[1])) return;
              const to = SKIP.to === 'round' ? R0.L[i] : l.qAt; l.ride = 0; n++;
              if (to && !occupancy().get(to[1] * COLS + to[0])) { l.cur = null; l.state = 'settled'; l.cell = to.slice(); l.x = (to[0] + 0.5) * 8; l.y = (to[1] + 0.5) * 16; l.gl = 0; occ = null; }
            });
            if (!st.h.gone && inBox(SKIP.area, footL(st.h.c), Math.round(st.h.r))) { const [c, r] = openNear(R0.h[0], R0.h[1], true); st.h.c = c; st.h.r = r; st.h.step = null; st.h.moving = false; n++; }
            if (n) { moved = settled = true; if (window.WK_SOUND && !o.demo) WK_SOUND.letter('z'); if (!st.flags.skipped) { st.flags.skipped = true; hint('the skip – back to the start of the round; what you pushed stays', 3.4); } }
          }
          st.mv.round = { h: [st.h.c, st.h.r], L: SKIP.to === 'round' ? st.letters.map((l) => l.cell.slice()) : null };
        }
      }
      for (const T of TIDES) if ((T.clock || HAND) === hand && tide(T)) moved = true;
      return { moved, settled };
    }
    // (the round began while he was elsewhere: the skip takes him back to where he came in, never out of the room)
    function intoRound() {
      const R0 = st.mv.round, inside = ([c, r]) => inBox(SKIP.area, footL(c), Math.round(r)), at = [st.h.c, st.h.r];
      if (R0 && inside(at) && !inside(R0.h)) R0.h = at;
    }
    // (the solver) what moves in an area, as a key: the walls' rows, the banners lit, what's been clicked, a push that
    // waits – and where the clock is in their period (`all`; without it, only what can be seen)
    function phase(A, all = true) {
      if (!MOVERS) return '';
      const near = (b) => !A || (b[0] < A[2] && b[2] > A[0] && b[1] < A[3] && b[3] > A[1]);
      const gcd = (a, b) => (b ? gcd(b, a % b) : a), lcm = (a, b) => (a * b) / gcd(a, b);
      let P = 1; const out = [];
      WALLS.forEach((w, k) => { if (near(w.cells)) { out.push('w' + st.mv.wsh[k]); if (w.every) P = lcm(P, w.every); } });
      for (const B of BLINKS) if (near(B.cells)) { out.push(lit(B) ? 'L' : 'd'); P = lcm(P, B.on + B.off); }
      // (not the round: it only throws back what's still riding, and sixteen beats of it would make every state sixteen)
      out.push(st.mv.vis.join(','), st.mv.q ? 'q' : '');
      return out.join('/') + (all && P > 1 ? '@' + (st.clock.beat % P) : '');
    }
    // (what layers.js draws for them, under the letters: walls, rails and plates, banners, the crowd's arrows, rests, the
    // scratch, a frame's edges, the round's needle)
    function tiles() {
      const out = [], T = (c, r, ch, col, box) => out.push({ x: (c + 0.5) * 8, y: (r + 0.5) * 16, ch, col, box });
      WALLS.forEach((w, k) => {
        const [c0, r0, c1, r1] = w.cells;
        for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) if (!holeAtRow(w, st.mv.wsh[k], r - r0)) T(c, r, '▒', 'wall', true);
        for (const [c, r] of w.plates || []) T(c, r, String(w.label || k + 1), 'mark', true);   // (a plate shows its wall's number)
      });
      for (const Th of THUMBS) for (let r = Th.rail[1]; r <= Th.rail[2]; r++) T(Th.rail[0], r, '¦', 'dim');
      for (const B of BLINKS) {
        const on = lit(B);
        for (let r = B.cells[1]; r < B.cells[3]; r++) for (let c = B.cells[0]; c < B.cells[2]; c++) if (r !== B.text || holeAt(c, r)) { if (on) T(c, r, '░', 'cloth', true); else if (!holeAt(c, r)) T(c, r, '░', 'dim'); }
      }
      for (const Td of TIDES) {
        const d = tideField(Td), [c0, r0, c1, r1] = Td.area;
        for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
          const k = d[r * COLS + c]; if (k < 2 || (c + r) % 2) continue;
          const nx = [[c + 1, r, '>'], [c - 1, r, '<'], [c, r + 1, 'v'], [c, r - 1, '^']].find(([c2, r2]) => d[r2 * COLS + c2] === k - 1);
          if (nx) T(c, r, nx[2], 'dim');
        }
      }
      for (const b of RESTS) for (let r = b[1]; r < b[3]; r++) for (let c = b[0]; c < b[2]; c++) T(c, r, laneAt(c, r) ? ':' : ' ', 'dim', true);
      for (const i of SCRATCH) T(i % COLS, (i / COLS) | 0, '/', 'lit', true);
      for (const P of PORTALS) { T(P.in[0], P.in[1], P.dir[0] > 0 ? '[' : P.dir[0] < 0 ? ']' : '=', 'mark', true); T(P.out[0], P.out[1], '*', 'dim'); }
      if (SKIP && SKIP.needle) { const [c0, c1, r] = SKIP.needle; T(c0 + Math.floor(((st.clock.beat % SKIP.beats) + st.clock.ph / BEAT) / SKIP.beats * (c1 - c0)), r, '|', 'mark'); }
      return out;
    }
    // out of the water (no mark for it, a word taken apart, a quack at a locked letter): it hops onto ground Harold can
    // reach, with a clear cell all round it if there is one – far enough from the bank to get behind it – and somewhere
    // it can still be pushed into water from
    function land(x, reach) {
      // (first choice: ground two columns either side and a row above and below, and no other letter touching it, so
      // Harold can walk round it and get behind it any way; then just the ground round it; then anywhere live)
      const [c, r] = x.cell, O = occupancy(), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const clear = (c2, r2, w) => { for (let b = -1; b <= 1; b++) for (let a = -w; a <= w; a++) if (!ground(c2 + a, r2 + b)) return false; return true; };
      const apart = (c2, r2) => N4.every(([a, b]) => { const y = O.get((r2 + b) * COLS + c2 + a); return !y || y === x; });
      let best = null;
      for (let pass = 0; pass < 3 && !best; pass++) {
        let bd = 1e9;
        for (let dr = -8; dr <= 8; dr++) for (let dc = -16; dc <= 16; dc++) {
          const c2 = c + dc, r2 = r + dr, d = Math.abs(dc) + Math.abs(dr) * 2.2;
          if (d >= bd || !reach.has(r2 * COLS + c2) || holeAt(c2, r2) || inWater(c2, r2) || !cellFree(c2, r2) || !live(c2, r2)) continue;
          if ((pass === 0 && !(clear(c2, r2, 2) && apart(c2, r2))) || (pass === 1 && !clear(c2, r2, 1))) continue;
          bd = d; best = [c2, r2];
        }
      }
      if (!best) return false;
      x.state = 'settled'; x.z = 0; x.si = null; occ = null; settleAt(x, best[0], best[1], null);
      return true;
    }
    function ashore(l) {
      if (!land(l, reachable())) return;
      if (!st.flags.ashore) { st.flags.ashore = true; hint('no place for the ' + l.ch + ' – the stream left it on the bank', 3); }
    }
    function stepLetter(l, i, dt, pushers) {
      if (l.state === 'carried' || l.state === 'pocket') return false;
      if (l.state === 'hooded') { l.z = 5 + ((st.t * 2 + i * 0.37) % 1 < 0.5 ? 1 : 0); return false; }   // (it hovers, bobbing a pixel)
      // (height) a word on the crane's hook: across in steps between the stops, then down where its shadow is
      if (l.crane) {
        const u = (st.t - l.crane.t0) / SWING, tx = (l.cell[0] + 0.5) * 8, ty = (l.cell[1] + 0.5) * 16, k = Math.max(0, Math.min(1, Math.floor((u - 0.25) / 0.5 * 12) / 12));
        l.x = l.crane.fx + (tx - l.crane.fx) * k; l.y = l.crane.fy + (ty - l.crane.fy) * k;
        if (u >= 1) { l.crane = null; l.x = tx; l.y = ty; }
        return false;
      }
      // (height) a built word's letter pushed a cell: it hops across in steps, still part of its word
      if (l.wt) {
        const s = st.t - l.wt.t0, tx = (l.cell[0] + 0.5) * 8, ty = (l.cell[1] + 0.5) * 16;
        if (s >= 0.3 || l.state !== 'word') { l.x = tx; l.y = ty; l.wt = null; } else { const a = STEP3[Math.floor(s / 0.1)]; l.x = tx + (l.wt.fx - tx) * a; l.y = ty + (l.wt.fy - ty) * a; }
        return false;
      }
      if (l.state === 'afloat') return stepAfloat(l, i);
      if (l.state === 'settled' && STREAMS.length && inWater(l.cell[0], l.cell[1]) && !locked(l)) { l.state = 'afloat'; l.si = streamAt(l.cell[0], l.cell[1]); l.s0 = -9; l.moved = st.t; return false; }   // (after an undo or a load)
      if (l.state === 'settled' && (l.z > 0 || l.vz > 0)) { l.vz -= 440 * dt; l.z = Math.max(0, l.z + l.vz * dt); if (l.z === 0) l.vz = 0; return false; }
      if (l.state === 'settling') {
        const s = st.t - l.s0, tx = (l.cell[0] + 0.5) * 8, ty = (l.cell[1] + 0.5) * 16;
        if (s >= 0.45) { l.state = 'settled'; l.x = tx; l.y = ty; occ = null; walkG = null; if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch); if (l.more > 0) { l.more--; railHop(l, l.ri + 1); } if (inWater(l.cell[0], l.cell[1]) && !locked(l)) { l.state = 'afloat'; l.si = streamAt(l.cell[0], l.cell[1]); l.s0 = l.moved = st.t; l.gl = 0; l.idle = 0; l.fx = l.x; l.fy = l.y; } return true; }
        const u = Math.min(1, s / 0.45), a = window.WK_SMOOTH ? (1 - u) * (1 - u) : STEP3[Math.floor(s / 0.15)];   // (&smooth: glides in, easing out)
        l.x = tx + (l.fx - tx) * a; l.y = ty + (l.fy - ty) * a; return false;
      }
      if (l.state === 'flying') {
        // back from Bug's den, in an arc, to its track (or near where it was taken)
        const tx = (l.to[0] + 0.5) * 8, ty = (l.to[1] + 0.5) * 16, dx = tx - l.x, dy = ty - l.y, d = Math.hypot(dx, dy);
        if (d < 4) { const to = l.rail ? railBack(l) : freeCell({ x: tx, y: ty }); if (l.rail) l.ri = to.k; settleAt(l, to[0] ?? to.c, to[1] ?? to.r, null); return false; }
        const v = Math.min(d / dt, 240); l.x += (dx / d) * v * dt; l.y += (dy / d) * v * dt; l.z = Math.min(16, d / 5); return false;
      }
      if (l.state === 'pulled') {
        const tx = (l.to[0] + 0.5) * 8, ty = (l.to[1] + 0.5) * 16, dx = tx - l.x, dy = ty - l.y, d = Math.hypot(dx, dy);
        if (d < 6) { l.state = 'gone'; return false; }
        const v = Math.min(260, 60 + (st.t - l.touched) * 160); l.x += (dx / d) * v * dt; l.y += (dy / d) * v * dt; l.z = Math.max(0, l.z - 30 * dt); return false;
      }
      if (l.state !== 'loose') return false;
      if (l.z > 0 || l.vz > 0) { l.vz -= 440 * dt; l.z = Math.max(0, l.z + l.vz * dt); if (l.z === 0) l.vz = 0; }
      const c = Math.floor(l.x / 8), r = Math.floor(l.y / 16), inH = (holeAt(c, r) || drawnIn(c, r)) && l.z < 6;
      const w = p.wind;
      if (w && !inH && !l.still) {
        const A = w.area || [0, 0, COLS, ROWS], [dx, dy] = DIRS[w.toward] || [1, 0];
        if (c >= A[0] && c < A[2] && r >= A[1] && r < A[3]) { const k = (w.k ?? 1) * (36 + 130 * Math.max(0, (o.wind || WK_BRUSH.windA)(l.x, l.y, st.t))); l.vx += dx * k * dt; l.vy += dy * k * dt / GR; }
      }
      if (inH) {
        // fallen in: it drifts along the hole's floor to its place in the word, if that place is near and free
        if (!l.slot) l.slot = slotFor(l, 16, 9);
        if (l.slot) {
          const tx = (l.slot.c + 0.5) * 8, ty = (l.slot.r + 0.5) * 16, dx = tx - l.x, dy = ty - l.y, d = Math.hypot(dx, dy);
          if (d < 2) { settleAt(l, l.slot.c, l.slot.r, l.slot); return false; }
          const v = Math.min(80, d * 5); l.vx = (dx / d) * v; l.vy = (dy / d) * v; l.touched = st.t;
        } else { l.vx *= 0.9; l.vy *= 0.9; }
      }
      // pushed: whoever walks into it moves it on, and a little aside
      for (const a of pushers) {
        const ax = (a.c + 0.5) * 8, ay = (a.r + 0.5) * 16, dx = l.x - ax, dy = l.y - ay;
        if (Math.abs(dx) < 20 && Math.abs(dy) < 11 && l.z < 8) {
          const d = Math.hypot(dx / 20, dy / 11) || 0.01;
          l.vx = a.vx * 1.1 + (dx / 20 / d) * 18; l.vy = a.vy * 1.1 + (dy / 11 / d) * 8;
          if (d < 1) { l.x = ax + (dx / d) * 1.0; l.y = ay + (dy / d) * 1.0; }
          l.touched = st.t; l.still = false; l.slot = null;
        }
      }
      if (!inH || !l.slot) { const f = Math.exp(-1.6 * dt); l.vx *= f; l.vy *= f; }
      let nx = l.x + l.vx * dt, ny = l.y + l.vy * dt;
      // a loose letter never goes where Harold can't follow (into a page, a rock, a hedge) – only into holes (the
      // ditch's trench is where BRIDGE settles); one that starts somewhere off the ground (a sign's board) may leave it
      const out = (x, y) => { const c = Math.floor(x / 8), r = Math.floor(y / 16); return c < 0 || r < 0 || c >= COLS || r >= ROWS || (!grid()[r * COLS + c] && !holeAt(c, r)); };
      const stop = (x, y) => wallAt(x, y) || (out(x, y) && !out(l.x, l.y));
      if (stop(nx, l.y)) { l.vx *= -0.3; nx = l.x; }
      if (stop(nx, ny)) { l.vy *= -0.3; ny = l.y; }
      l.x = nx; l.y = ny;
      if (!l.still && st.t - l.touched > SETTLE * (l.slowK || 1) && Math.hypot(l.vx, l.vy) < 16 && l.z === 0) settle(l);
      return false;
    }
    // ── words: settled letters that spell one in a row or a column become the thing (not when they are back home)
    function words2() {
      const O = occupancy();
      const crossed = (x, dir) => { const k = st.letters.indexOf(x); return st.becomes.some((b) => b.dir === dir && b.idx && b.idx.includes(k)); };
      for (const [K, def] of Object.entries(PL.WORDS)) {
        if (!def.settled || (def.stairs && !HT)) continue;   // (STEP is stairs only where there are storeys)
        for (const l of O.values()) {
          if (l.ch !== K[0] || l.hang > 0 || l.buried || riding(l) || !(l.state === 'settled' || (CELLS && l.state === 'word'))) continue;
          for (const dir of ['row', 'col']) {
            const ls = []; let ok = true;
            for (let j = 0; j < K.length && ok; j++) {
              // (height: a word is spelled on one storey)
              const c = l.cell[0] + (dir === 'row' ? j : 0), r = l.cell[1] + (dir === 'col' ? j : 0), x0 = O.get(K3(c, r, l.lv || 0)), x = x0 && (x0.lv || 0) === (l.lv || 0) ? x0 : null;
              // (cells: a letter already in a word can be in a second one, across and down – but not two words the same way)
              if (K[j] === ' ') { if (x) ok = false; } else if (!x || x.ch !== K[j] || x.hang > 0 || x.buried || riding(x) || !(x.state === 'settled' || (CELLS && x.state === 'word' && !crossed(x, dir)))) ok = false; else ls.push(x);
            }
            if (!ok || ls.every((x) => x.state === 'word') || ls.every((x) => x.cell[0] === x.home[0] && x.cell[1] === x.home[1])) continue;
            // letters on tracks spell only from their places at the tracks' ends (moving in step, STOP's letters
            // would spell STOP again one cell over and turn to brick)
            if (ls.some((x) => x.rail && x.ri !== x.rail.length - 1)) continue;
            becomeNow(K, def, ls, dir); words2(); return;   // (another word may be waiting on the same letter)
          }
        }
      }
    }
    function becomeNow(K, def, ls, dir) {
      const at = ls[0].cell.slice();
      for (const l of ls) l.state = 'word';
      if (window.WK_SOUND && !o.demo) WK_SOUND.word(K);
      // (height: a word is its letters, one rigid piece – no thing drawn over them, nothing changed in the walk grid)
      st.becomes.push({ text: K, at, dir, t: st.t, thing: HT ? null : sc.thing(K, at, dir), idx: ls.map((l) => st.letters.indexOf(l)), letters: ls.map((l) => ({ ch: l.ch, x: (l.cell[0] + 0.5) * 8, y: (l.cell[1] + 0.5) * 16, ...(HT ? { lv: l.lv || 0 } : {}) })) });   // (lv only where there are storeys: a letter with one is drawn raised, lib/layers.js)
      if (HT) { grow(st.becomes[st.becomes.length - 1], true); gravity(); }
      if (PARTY) patchDig(ls);
      if (def.opens) { const d = sc.doors.filter((x) => x.opens === K || !x.opens).sort((a, b) => Math.abs((a.cells[0] + a.cells[2]) / 2 - at[0]) - Math.abs((b.cells[0] + b.cells[2]) / 2 - at[0]))[0]; if (d && Math.abs(d.cells[1] - at[1]) < 8) st.open.add(d.id); }
      st.flags.solved = true; st.flags[K.toLowerCase()] = true; occ = null; walkG = null;
    }
    // ── the cast: routes, skids, orders; bug's digit
    function along(route, u, loop) {
      const seg = []; let tot = 0;
      const n = loop ? route.length : route.length - 1;
      for (let i = 0; i < n; i++) { const a = route[i], b = route[(i + 1) % route.length], l = Math.hypot(b[0] - a[0], (b[1] - a[1]) * 3.6); seg.push(l); tot += l; }
      let s = loop ? ((u % tot) + tot) % tot : Math.min(u, tot);
      for (let i = 0; i < n; i++) { if (s <= seg[i] || i === n - 1) { const a = route[i], b = route[(i + 1) % route.length], f = seg[i] ? Math.min(1, s / seg[i]) : 1; return { c: a[0] + (b[0] - a[0]) * f, r: a[1] + (b[1] - a[1]) * f, end: !loop && u >= tot }; } s -= seg[i]; }
      return { c: route[0][0], r: route[0][1], end: true };
    }
    // Malifex, perceived (quacked at, or talked to): he blushes and pulls his hood down. The cat is rare – a scene's own
    // `poof`, three times in the whole night (book/00-the-bible.md) – never a quack's or a talk's
    const SHY = ['...', '...don\'t.', '...stop perceiving me.', '...', '...i\'m fine.'];
    function perceive(a) {
      if (a.cat || a.perc > st.t || a.gone || a.hidden) return;
      a.blush = st.t + 1.6; a.perc = st.t + 4; a.shyAt = st.t + 0.8;
    }
    function perceived(a) {
      if (a.shyAt && st.t >= a.shyAt) { a.shyAt = 0; say(SHY[(a.shys = (a.shys || 0) + 1) % SHY.length], a.id, 1.8); }
    }
    // where the two who follow stand, by the way the leader is going: [columns, rows] from him
    const FORM = { w: [[6, -1.3], [6, 1.3]], e: [[-6, -1.3], [-6, 1.3]], n: [[-5, 1.8], [5, 1.8]], s: [[-5, -1.8], [5, -1.8]] };
    function stepCast(a, dt) {
      if (a.gone) return;
      if (a.herd) { bugStep(a, dt); return; }
      if (a.who === 'uniclone' && (a.path || a.duty)) { uniStep(a, dt); return; }
      if (a.steals) { thief(a, dt); return; }
      if (a.dance) {
        // Patch: she dances on the spot while the theme plays, then runs off (her `then` route) and is gone
        if (st.t < a.dance) { a.pose = 'dance'; a.moving = false; a.flip = Math.floor(st.t * 4) % 2 === 0; return; }
        a.dance = 0; if (a.thenRoute) { a.route = [[a.c, a.r], ...a.thenRoute]; a.speed = 40; a.u = 0; a.loop = false; a.vanish = true; a.thenRoute = null; } else { a.gone = true; return; }
      }
      if (a.pull) {
        const dx = a.pull[0] - a.c, dy = a.pull[1] - a.r, d = Math.hypot(dx, dy * 3.6);
        if (d < 1) { a.gone = true; return; }
        const v = Math.min(40, 8 + (st.t - a.pt) * 30) * dt; a.c += (dx / d) * v; a.r += (dy * 3.6 / d) * v / 3.6; a.moving = true; return;
      }
      if (a.route && a.speed) {
        if (st.t - a.skid < 1.5) { a.pose = 'scared'; a.moving = false; return; }
        const c0 = a.c; a.u += a.speed * dt; const q = along(a.route, a.u, a.loop); a.c = q.c; a.r = q.r;
        // passing what he grabs on his way (Bug and the pizza: { at, hold, set }), he takes it and runs on with it
        if (a.grab && Math.hypot(a.c - a.grab.at[0], (a.r - a.grab.at[1]) * 2) < 2.5) { a.hold = a.grab.hold || null; if (a.grab.set) st.flags[a.grab.set] = true; a.grab = null; }
        a.moving = true; a.pose = a.who === 'bug' ? 'run' : a.pose; if (Math.abs(a.c - c0) > 1e-4) a.flip = a.c > c0;
        a.vx = (a.c - c0) * 8 / dt; a.dir = [a.c - c0, 0];
        if (q.end && a.vanish) a.gone = true;
        if (q.end && a.stopAtEnd) { a.route = null; a.moving = false; a.pose = a.who === 'bug' ? 'calm' : 'idle'; }
        return;
      }
      if (STEP && a.tag && a.who === 'malifex' && (!p.join || st.flags[p.join])) {
        // (step) a few columns behind Harold and a row up, walking (through anything – he's the one who isn't pushed)
        a.step = null;
        const tc = st.h.c + (st.h.flip ? -5 : 5), tr = st.h.r - 1, dx = tc - a.c, dy = tr - a.r, d = Math.hypot(dx, dy * 3.6);
        a.moving = d > 1.2; if (a.moving) { const v = Math.min(d, SPEED * 0.9 * dt); a.c += (dx / d) * v; a.r += (dy * 3.6 / d) * v / 3.6; if (Math.abs(dx) > 0.3) a.flip = dx > 0; }
        if (a.carry) { const l = a.carry; l.x = (a.c + 0.5) * 8; l.y = (a.r + 0.5) * 16 - 18; }
        return;
      }
      if (a.order === 'follow') {
        // two in formation behind him, one each side of the way he's going (west: up and down to his east; north:
        // left and right below him), so they never walk into one spot. No bumping, just walking to their places
        const m = mal(); if (!m) return;
        const sq = st.cast.filter((x) => x.order === 'follow' && !x.gone), side = FORM[m.head || (m.flip ? 'e' : 'w')];
        const s0 = side[0], s1 = side[1], A = sq[0], B = sq[1] || A;
        const d2 = (x, s) => Math.hypot(m.c + s[0] - x.c, (m.r + s[1] - x.r) * 3.6);
        if (m.formT !== st.t) { m.formT = st.t; m.formX = sq.length > 1 && d2(A, s0) + d2(B, s1) > d2(A, s1) + d2(B, s0); }   // once a frame: who takes which side
        const mine = (a === A) !== !!m.formX ? s0 : s1;
        const dx = m.c + mine[0] - a.c, dy = m.r + mine[1] - a.r, d = Math.hypot(dx, dy * 3.6);
        a.moving = d > 0.8; if (a.moving) { const v = Math.min(d, SPEED * (d > 6 ? 1.1 : 0.8) * dt); a.c += (dx / d) * v; a.r += (dy * 3.6 / d) * v / 3.6; if (Math.abs(dx) > 0.3) a.flip = dx > 0; }
        else a.flip = m.flip;
      }
    }
    // ── Bug the thief (Kingdom's night, 04-PUZZLES.md): a bug with a den (actor `steals`, `den`) waits there, and every few
    // seconds runs out for a letter left in the dark – out of every lamp's light (a lamp, a word that glows: the second
    // of the light's three steps, as lib/marks.js draws it) and with Harold not standing by it. He carries it home;
    // quacked head on he skids and drops it, and it hops back. A quack at the den sends home what he hoarded. Once his
    // den is lit he curls up and sleeps.
    const THIEF = { every: 4, speed: 26, guard: 7, reach: 70 };
    function lights() {
      const out = [];
      for (const th of p.things || []) if (th.thing === 'lamp') out.push([(th.foot[0] + 0.5) * 8, (th.foot[1] - 2) * 16, th.rad || 230]);
      for (const b of st.becomes) { const d = PL.bookOf(b.text), gl = d && d.glow && d.glow(b.text.length); if (gl) out.push([(b.at[0] + gl.at[0] + 0.5) * 8, (b.at[1] + gl.at[1] + 0.5) * 16, gl.rad]); }
      return out;
    }
    const litIn = (LS, x, y) => LS.some(([lx, ly, rad]) => Math.hypot(x - lx, (y - ly) * 1.7) < rad * 0.7);
    const stealable = (l) => l && !l.voice && !l.hidden && !l.wall && !l.digit && !l.on && (l.state === 'settled' || l.state === 'loose');
    const guarded = (l) => Math.hypot(l.x / 8 - 0.5 - st.h.c, (l.y / 16 - 0.5 - st.h.r) * 2) < THIEF.guard;
    // where a letter on a track goes back to: the cell it was taken from, or the nearest free one before it
    function railBack(l) {
      let k = Math.max(0, l.rail.findIndex(([c, r]) => c === l.from[0] && r === l.from[1]));
      const O = occupancy(), busy = ([c, r]) => (O.get(r * COLS + c) && O.get(r * COLS + c) !== l) || onHarold(c, r);
      while (k > 0 && busy(l.rail[k])) k--;
      const [c, r] = l.rail[k]; return { c, r, k };
    }
    function giveBack(l) {
      const to = l.rail ? railBack(l) : l.from;
      l.state = 'flying'; l.to = l.rail ? [to.c, to.r] : to; l.touched = st.t;
    }
    function steal(a, l) {
      for (const s of slots) if (s.by === l) s.by = null;
      l.from = l.cell.slice(); l.state = 'carried'; a.carry = l; a.target = null; a.job = 'back'; occ = null; walkG = null;
      say('!', a.id, 0.8); hint('bug took the ' + l.ch + ' – quack ahead of him', 3);
    }
    function hoard(a) {
      const l = a.carry, n = st.letters.filter((x) => x.state === 'den').length;
      a.carry = null; l.state = 'den'; l.z = 0;
      l.x = (a.den[0] + 0.5 + ((n % 4) - 1.5) * 1.3) * 8; l.y = (a.den[1] + 0.5 + Math.floor(n / 4) * 0.5) * 16;
      hint('the ' + l.ch + ' is in bug\'s den – quack there to get it back', 3.4);
    }
    function thief(a, dt) {
      const B = p.bug || {}, den = a.den, LS = lights();
      const run = (to, k = 1) => {
        const dx = to[0] - a.c, dy = (to[1] - a.r) * 3.6, d = Math.hypot(dx, dy); if (d < 0.6) return true;
        const v = Math.min(d, (B.speed || THIEF.speed) * k * dt); a.c += (dx / d) * v; a.r += (dy / d) * v / 3.6;
        if (Math.abs(dx) > 0.3) a.flip = dx > 0; a.moving = true; a.pose = 'run'; return false;
      };
      a.moving = false;
      if (a.carry) { const l = a.carry; l.x = (a.c + 0.5) * 8 + (a.flip ? 8 : -8); l.y = (a.r + 0.5) * 16 - 2; l.z = 6; }
      if (st.t - a.skid < 1.2) { a.pose = 'scared'; return; }
      if (litIn(LS, (den[0] + 0.5) * 8, (den[1] + 0.5) * 16)) {
        if (a.carry || a.job === 'go') { a.job = 'back'; a.target = null; }
        if (run(den, 0.6)) { if (a.carry) hoard(a); if (a.job !== 'sleep') { a.job = 'sleep'; say('zzz', a.id, 3); st.flags.asleep = true; } a.pose = 'calm'; }
        return;
      }
      if (a.job === 'go') {
        const l = a.target;
        if (!stealable(l) || litIn(LS, l.x, l.y) || guarded(l)) { a.target = null; a.job = 'back'; return; }
        if (run([l.x / 8 - 0.5, l.y / 16 - 0.5])) steal(a, l);
        return;
      }
      if (a.job === 'back') { if (run(den)) { if (a.carry) hoard(a); a.job = 'home'; a.rest = st.t; } return; }
      a.pose = 'calm'; a.job = 'home';
      if (st.t - a.rest < (B.every || THIEF.every)) return;
      a.rest = st.t;
      let best = null, bd = B.reach || THIEF.reach;
      for (const l of st.letters) { if (!stealable(l) || litIn(LS, l.x, l.y) || guarded(l)) continue; const d = Math.hypot(l.x / 8 - den[0], (l.y / 16 - den[1]) * 3.6); if (d < bd) { bd = d; best = l; } }
      if (best) { a.target = best; a.job = 'go'; }
    }
    // the digit Bug drops (p.bug.drops): a loose letter of no word, until Harold walks over it
    const digitAt = (ch, x, y) => ({ ch, word: 'digit', j: 0, x, y, z: 0, vx: 0, vy: 0, vz: 0, home: [-9, -9], cell: [0, 0], state: 'loose', touched: st.t, digit: true, reveal: 0 });
    const bugAhead = (b, k) => { const hx = st.h.c - b.c, hy = (st.h.r - b.r) * 3.6, d = Math.hypot(hx, hy), dir = b.flip ? 1 : -1; return d < k && hx * dir > 0; };
    // ── events by the room's clock
    function fire(ev) {
      switch (ev.do) {
        case 'say': say(ev.text, ev.who, ev.for || 2.4); break;
        case 'counter': st.counter = ev.text; st.jam = !!ev.jam; break;
        case 'flag': st.flags[ev.set] = true; break;
        // the book's scenes: who is there, who poofs into a cat, who blushes, who dances, who walks where
        case 'hide': case 'show': for (const a of st.cast) if (a.id === ev.who || a.who === ev.who) { a.gone = ev.do === 'hide'; if (ev.at) { a.c = ev.at[0]; a.r = ev.at[1]; } } break;
        case 'poof': for (const a of st.cast) if (a.id === ev.who) { a.cat = !a.cat; a.poofT = st.t; if (window.WK_SOUND && !o.demo) (a.cat ? WK_SOUND.wizard() : WK_SOUND.poof()); } break;
        case 'blush': for (const a of st.cast) if (a.id === ev.who) a.blush = st.t + (ev.for || 2.5); break;
        case 'perceive': for (const a of st.cast) if (a.id === ev.who) perceive(a); break;
        case 'dance': for (const a of st.cast) if (a.id === ev.who) { a.gone = false; if (ev.at) { a.c = ev.at[0]; a.r = ev.at[1]; } a.dance = st.t + (ev.for || 4); if (ev.then) { a.thenRoute = ev.then; } } break;
        case 'walk': for (const a of st.cast) if (a.id === ev.who) { a.route = [[a.c, a.r], ...ev.to]; a.speed = ev.speed || 22; a.u = 0; a.loop = false; a.vanish = !!ev.vanish; a.stopAtEnd = !ev.vanish; } break;
        case 'appear': { const a = st.cast.find((x) => x.id === ev.who); if (a) { a.gone = false; a.grab = ev.grab || null; if (ev.route) { a.route = ev.route; a.speed = ev.speed || 30; a.u = 0; a.loop = !!ev.loop; a.vanish = !ev.loop; } } break; }
        case 'pull':
          for (const l of st.letters) if ((ev.words || []).includes(l.word)) { l.state = 'pulled'; l.to = ev.to; l.touched = st.t + (hash(l.j, 3, 9) - 0.5) * 0.6; l.z = 4; }
          for (const a of st.cast) if ((ev.who || []).includes(a.id)) { a.pull = ev.to; a.pt = st.t; }
          if (ev.set) st.flags[ev.set] = true;
          break;
      }
    }
    // ── the demo: the room played by a script of walks, waits and presses
    function demoInput() {
      const S = demo.script || [], inp = { x: 0, y: 0, a: false, b: false }, next = () => { script.i++; script.t0 = st.t; script.best = 1e9; script.since = st.t; };
      for (let guard = 0; guard < 8 && script.i < S.length; guard++) {
        const s = S[script.i];
        if (s.wait != null) { if (st.t - script.t0 >= s.wait) { next(); continue; } return inp; }
        if (s.look) { st.look = s.look; next(); continue; }
        if (s.a || s.b) { inp.a = !!s.a; inp.b = !!s.b; next(); return inp; }
        if (s.until) { if (st.flags[s.until] || st.t - script.t0 > (s.giveUp || 12)) { next(); continue; } return inp; }
        if (s.aWhen) { const b = st.cast.find((x) => x.who === 'bug' && !x.gone); if (b && bugAhead(b, s.within || 30)) { inp.a = true; next(); } if (st.t - script.t0 > (s.giveUp || 6)) next(); return inp; }
        if (s.goTo) { const l = st.letters.find((x) => x.digit && x.state !== 'gone'); if (!l) { if (st.flags.digit || st.t - script.t0 > 4) next(); else return inp; continue; } s.go = null; s._to = [l.x / 8 - 0.5, l.y / 16 - 0.5]; }
        if (s.go || s._to) {
          const g2 = s.go || s._to, a = st.as === 'malifex' ? mal() : st.h, dx = g2[0] - a.c, dy = (g2[1] - a.r) * 3.6, d = Math.hypot(dx, dy);
          if (d < 0.5) { next(); continue; }
          if (d < script.best - 0.3) { script.best = d; script.since = st.t; } else if (st.t - script.since > 1.2) { next(); continue; }   // stuck: give up on it
          inp.x = dx / d; inp.y = dy / d; if (d < 2) { inp.x *= d / 2; inp.y *= d / 2; inp.x = Math.sign(inp.x) * Math.max(0.2, Math.abs(inp.x)); }
          return inp;
        }
        next();
      }
      return inp;
    }
    function step(dt, input) {
      st.t += dt;
      let inp = input || (o.demo ? demoInput() : { x: 0, y: 0 }); if (st.lead) { st.wish = [inp.x || 0, inp.y || 0]; inp = { ...inp, x: st.lead[0], y: st.lead[1] }; }
      for (let k = 0; k < (p.events || []).length; k++) if (!st.fired.has(k) && st.t >= p.events[k].at) { st.fired.add(k); fire(p.events[k]); }
      // the clock's beat, in real time (clicks come from the player's own acts: pushCell, act, hood, spell)
      st.clock.ph += dt; while (st.clock.ph >= BEAT) { st.clock.ph -= BEAT; st.clock.beat++; tick('beat'); }
      // played as Malifex when he goes (hidden, pulled, walked off): Harold again – A gave orders from no one (and threw
      // with two uniclones there), and B couldn't switch back without him
      if (st.as === 'malifex' && !mal()) st.as = 'harold';
      if (STEP && mal()) {
        // (step, with Malifex there) B tapped switches who you are; B held undoes, and keeps undoing while held
        if (inp.b && !st.bWas) { st.b0 = st.t; st.bUndo = 0; }
        if (inp.b && st.t - st.b0 >= STEP_T.undo + st.bUndo * 0.35) { undo(); st.bUndo++; }
        if (!inp.b && st.bWas && !st.bUndo) toggle();
      } else if (inp.b && !st.bWas && !st.play && p.swap !== false) toggle();
      // A: a press acts at once – unless Harold has rings and it would be a quack (or a plop), when a tap is the plain one
      // and a hold turns the ring wheel: the next ring he has every half second, round to the plain quack and on
      // (the party) any input at all and he isn't standing still; Malifex with orders: a tap gives the one that's up, held
      // the order wheel turns as Harold's ring wheel does, and letting go gives the one it's on
      if (inp.x || inp.y || inp.a || inp.b || inp.u) st.calm = st.t;
      if (inp.a && !st.aWas) { if (owheelOk()) st.owheel = { t0: st.t, k: -1 }; else if (wheelOk()) st.wheel = { t0: st.t, k: -1 }; else act(); }
      if (st.owheel) {
        const L = [...ORDERS, 'follow'], H = st.t - st.owheel.t0;
        st.owheel.k = H < RK.hold ? -1 : (Math.floor(H / RK.hold) - 1) % L.length;
        if (!inp.a) { const k = st.owheel.k; st.owheel = null; if (k >= 0) st.order = L[k]; order(st.order); }
        else if (!owheelOk()) st.owheel = null;
      }
      if (st.wheel) {
        const H = st.t - st.wheel.t0;
        st.wheel.k = H < RK.hold ? -1 : (Math.floor(H / RK.hold) - 1) % (HAVE.length + 1);
        if (!inp.a) { const k = st.wheel.k; st.wheel = null; act(k >= 0 && k < HAVE.length ? HAVE[k] : null); }
        else if (st.as !== 'harold' || st.h.gone) st.wheel = null;
      }
      if (inp.u && !st.uWas && CELLS) undo();
      st.aWas = !!inp.a; st.bWas = !!inp.b; st.uWas = !!inp.u;
      const who = steered() || st.h;
      if (!st.h.gone) move(who, inp.x || 0, inp.y || 0, dt);
      if (who !== st.h) st.h.moving = false;
      // (height) where Harold is drawn, in storeys: up a step at once, down in steps, falling faster the further he drops
      if (HT) { const hz = hzAt(footL(st.h.c), Math.round(st.h.r)), v = st.h.zv; st.h.zv = v == null || v < hz ? hz : Math.max(hz, v - dt * (6 + (v - hz) * 6)); }
      for (const a of st.cast) { perceived(a); if (a !== who) stepCast(a, dt); }
      // rings: everything they reach comes loose; Bug skids if one meets him head on
      for (const R of st.rings) {
        const front = Math.min((st.t - R.t0) * R.speed, R.reach); if ((st.t - R.t0) * R.speed > R.reach + 40) continue;
        st.letters.forEach((l, i) => { if (!l.voice && !R.hit.has(i) && Math.hypot(l.x - R.x, (l.y - R.y) * GR) <= front) { R.hit.add(i); loosen(l, R, i); } });
        for (const b of st.cast) if (b.who === 'bug' && !b.gone && !R.bug && (b.route || b.steals) && Math.hypot((b.c + 0.5) * 8 - R.x, ((b.r + 0.5) * 16 - R.y) * GR) <= front) {
          R.bug = true;
          if (b.steals && !b.carry && b.job !== 'go') continue;   // at home (or asleep): the quack is for his den
          if (bugAhead(b, 40)) {
            b.skid = st.t; say('yip!', b.id, 1.2); if (window.WK_SOUND && !o.demo) WK_SOUND.yip();
            if (b.steals) { const l = b.carry; b.carry = null; b.target = null; b.job = 'back'; if (l) { giveBack(l); hint('he dropped the ' + l.ch, 2); } continue; }
            if (p.bug && p.bug.drops && !st.flags.dropped) { st.flags.dropped = true; st.letters.push(Object.assign(digitAt(p.bug.drops, (b.c + 0.5) * 8, (b.r + 0.5) * 16), { z: 10, vx: (b.flip ? -1 : 1) * 24, vz: 90 })); hint('he dropped the counter\'s ' + p.bug.drops); }
          } else hint('too late – quack ahead of him');
        }
        // a quack that reaches Mishka: his next hum ends in a mew (lib/world.js reads st.mewNext)
        if (!R.mishka) for (const m of st.cast) if (m.who === 'mishka' && !m.gone && Math.hypot((m.c + 0.5) * 8 - R.x, ((m.r + 0.5) * 16 - R.y) * GR) <= front) { R.mishka = true; st.mewNext = true; }
        // a quack that reaches Malifex (once he's met Harold): perceived
        const M = mal(); if (M && st.flags.met && st.as !== 'malifex' && !R.mal && Math.hypot((M.c + 0.5) * 8 - R.x, ((M.r + 0.5) * 16 - R.y) * GR) <= front) {
          R.mal = true;
          // (step, a place with `spell`) perceived, he poofs into the ba-la-la cat until he's cast one spell
          if (STEP && p.spell && !M.cat) { M.cat = true; M.poofT = st.t; M.blush = st.t + 1.2; if (window.WK_SOUND && !o.demo) WK_SOUND.poof(); say('...oh no.', M.id, 1.6); if (!st.flags.catOnce) { st.flags.catOnce = true; hint('{B}: be the cat · {A}: ba-la-la', 3.4); } }
          else perceive(M);
        }
      }
      st.rings = st.rings.filter((R) => st.t - R.t0 < 2.5);
      const pushers = [st.h, ...st.cast.filter((a) => a.moving && !a.gone && !a.pull)].filter((a) => a.moving && !a.gone);
      let settled = false;
      st.letters.forEach((l, i) => { if (stepLetter(l, i, dt, pushers)) settled = true; });
      if (settled) { words2(); if (MOVERS) pageRules(); }
      // the digit: harold picks it up when he walks over it
      for (const l of st.letters) if (l.digit && l.state !== 'gone' && Math.abs(l.x - (st.h.c + 0.5) * 8) < 16 && Math.abs(l.y - (st.h.r + 0.5) * 16) < 12) { l.state = 'gone'; st.flags.digit = true; st.flags.solved = true; hint('the counter\'s ' + l.ch + ' – the way on is open'); }
      // (step) the letter in the hood rides above it; the cat, his spell cast, is himself again; tips by where you stand
      if (STEP) {
        const mm = mal();
        if (mm && mm.carry) { const l = mm.carry; l.x = (mm.c + 0.5) * 8; l.y = (mm.r + 0.5) * 16 - 18; l.z = 0; }
        if (mm && mm.unpoof && st.t >= mm.unpoof) { mm.unpoof = 0; mm.cat = false; mm.poofT = st.t; mm.blush = st.t + 1.6; if (window.WK_SOUND && !o.demo) WK_SOUND.poof(); say('...we don\'t talk about that.', mm.id, 2); }
        tips();
      }
      if (PARTY) partyFrame();
      // malifex reads what is written in the background's colour, near him
      const m = mal();
      for (const l of st.letters) if (l.hidden) { const d = m && st.as === 'malifex' ? Math.hypot((l.x - (m.c + 0.5) * 8) / 8, (l.y - (m.r + 0.5) * 16) / 16 * 2.2) : 1e9; l.reveal = d < 14 ? 2 : d < 22 ? 1 : 0; if (l.reveal) st.flags.read = true; }
      st.sayings = st.sayings.filter((s) => s.till > st.t);
    }
    function outline() {
      if (st.as === 'malifex') return null;
      for (const e of p.exits || []) if (e.press && nearBox(st.h, e.cells, 6) && exitOk(e)) return e.target || null;
      let best = null, bd = RING.reach;
      for (const l of st.letters) if (l.on && (l.state === 'settled') && l.cell[0] === l.home[0] && l.cell[1] === l.home[1]) { const d = Math.hypot(l.x - (st.h.c + 0.5) * 8, (l.y - (st.h.r + 1) * 16 + 20) * GR); if (d < bd) { bd = d; best = l.on; } }
      return best;
    }
    // what lib/layers.js draws on currents and lanes: an arrow on each water cell (> < ^ v), = on a belt with an arrow
    // every fourth cell, and a lane's dim dots with an arrow every fourth – the way is seen before anything moves on it
    const ARROW = (q) => { const [c, r] = q.cell, [c2, r2] = q.next || q.prev; const dx = q.next ? c2 - c : c - c2, dy = q.next ? r2 - r : r - r2; return dx > 0 ? '>' : dx < 0 ? '<' : dy > 0 ? 'v' : '^'; };
    const FLOWS = [...CURRENTS.map((x) => ['cur', x]), ...LANES.map((x) => ['lane', x])].flatMap(([kind, x]) => x.cells.map((cell, j) => {
      const q = { cell, next: x.cells[j + 1] || (x.loop ? x.cells[0] : null), prev: x.cells[j - 1] }, a = ARROW(q);
      const ch = kind === 'lane' ? (j % 4 === 0 ? a : '.') : x.belt ? (j % 4 === 0 ? a : '=') : a;
      return { i: cell[1] * COLS + cell[0], x: (cell[0] + 0.5) * 8, y: (cell[1] + 0.5) * 16, ch, dim: kind === 'lane' || (x.belt && ch === '=') };
    }));
    // (height) the built cells, to draw: [column, row, storeys, the lowest storey whose face shows (what's built in front
    // covers the rest), whether its top shows, the storey of a lower cell to its right that its shadow falls on]
    const TERRAIN = [];
    if (HT) for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const h = HG[r * COLS + c]; if (!h) continue;
      const f = r + 1 < ROWS ? HG[(r + 1) * COLS + c] : 0, e = c + 1 < COLS ? HG[r * COLS + c + 1] : 0;
      if (f > h) continue;
      TERRAIN.push([c, r, h, Math.min(h, f), f <= h, e < h && !liftAt(c + 1, r) ? [e] : null]);
    }
    function state() {
      const t = st.t, h = st.h, ft = Math.floor(t * 12) / 12;
      const pos = (a) => ({ x: (a.c + 0.5) * 8, y: (a.r + 1) * 16 });
      const sayings = st.sayings.map((s) => { const a = speaker(s.who), P2 = !a ? { x: 640, y: 360 } : a.c == null ? a : pos(a), up = (a && a.up) || (a && { malifex: 128, mishka: o.fresh ? 94 : 72 }[a.who]) || 72; return { text: s.text, name: s.name, full: s.full, who: a === h ? 'harold' : a && a.who, x: P2.x, y: P2.y - up, up, key: s }; });
      // (what a spoken line mustn't lie on: every letter that is in play, big or small)
      // (and the boards of signs, and what a place keeps clear itself: `clear`: [[c0, r0, c1, r1]], or st.clear in px, each frame)
      const taken = !o.fresh || !sayings.length ? [] : [...(p.things || []).filter((q) => q.board).map((q) => [q.board[0], q.board[1], q.board[2] + 1, q.board[3] + 1]), ...(p.clear || [])].map(([a, b, c, d]) => [a * 8, b * 16, c * 8, d * 16]).concat(st.clear || [], st.letters.filter((l) => !l.hidden && !l.buried && !l.wall && l.state !== 'pocket' && l.state !== 'gone').map((l) => { const w = l.size ? (l.pitch || l.size * 0.6) / 2 : 4, d = l.size ? l.size * 0.42 : 8, y = l.y - (l.z || 0); return [l.x - w - 4, y - d - 4, l.x + w + 4, y + d + 4]; }));
      return {
        t, harold: { ...pos(h), c: h.c, r: h.r, ...(HT ? { hz: hzAt(footL(h.c), Math.round(h.r)), zv: h.zv ?? 0 } : {}), feet: CELLS && st.as === 'harold' && !h.gone ? [footL(h.c), Math.round(h.r)] : null, flip: h.flip, moving: h.moving, vx: h.vx, vy: h.vy, gone: h.gone, pose: h.moving ? 'walk' : 'idle' },
        cast: st.cast.map((a) => ({ who: a.cat ? 'malicat' : a.who, id: a.id, ...pos(a), flip: a.flip, pose: a.cat ? 'idle' : a.blush > t ? 'blush' : a.pose, moving: a.moving, vx: a.vx, vy: a.vy, gone: a.gone, poofT: a.poofT, hold: a.hold, eats: a.eats,
          // (the party: the letter on the clipboard, over the one who copied it)
          ...(PARTY && st.clip && st.clip.by === a.id ? { clip: st.clip.ch } : {}) })),
        letters: st.letters.map((l) => ({ ch: l.ch, x: l.x, y: l.y, z: l.z + (l.hang > 0 || l.hold > 0 ? 4 : 0), ok: !!l.legible, tint: l.tint || (l.attract && MOVERS && st.mv.vis.includes(st.letters.indexOf(l)) ? 'dim' : null), glow: l.glow && l.glow.at === l.cell.join() ? l.glow.k : null, state: l.state === 'carried' || l.state === 'hooded' ? 'settled' : l.state === 'pocket' ? 'gone' : l.state, hood: l.state === 'hooded', aim: !!(st.aim && st.aim.l === l && t - st.aim.t < 0.2 && !st.aim.climb), voice: l.voice, hidden: l.hidden, wall: l.wall || l.stuck, buried: l.buried, reveal: l.reveal, on: l.on, rail: l.rail, ri: l.ri,
          // (height) the storey it's drawn at, how many it fills, and on its way down where it lands (its shadow is there)
          ...(HT ? { lv: zOf(l), tall: l.tall, land: l.fall && l.fall.drop ? { lv: l.lv, k: Math.min(1, 1 - (zOf(l) - l.lv) / Math.max(0.01, l.fall.from - l.lv)) } : null, climb: !!(st.aim && st.aim.l === l && t - st.aim.t < 0.2 && st.aim.climb) } : {}),
          ang: l.state === 'loose' || l.state === 'pulled' ? Math.sin(ft * 6 + l.j * 1.7) * 0.32 * Math.min(1, Math.hypot(l.vx || 0, l.vy || 0) / 30 + (l.z > 0 ? 1 : 0.15)) : 0 })),
        marks: STREAMS.flatMap((S) => S.marks.filter((m) => !occupancy().get(m.r * COLS + m.c)).map((m) => ({ x: (m.c + 0.5) * 8, y: (m.r + 0.5) * 16 }))),
        // a line's empty blanks (a faint _ each – one with a hidden letter in it looks empty too); the pocket's letter, and
        // where A would put it down (drawn there, dim, while Harold faces an empty cell)
        blanks: BLANKS.filter((B) => !st.letters.some((l) => l.cell[0] === B.c && l.cell[1] === B.r && l.entry && !l.hidden)).map((B) => ({ x: (B.c + 0.5) * 8, y: (B.r + 0.5) * 16 })),
        pocket: st.pocket ? st.pocket.ch : null, drop: st.pocket && st.as === 'harold' && !h.gone ? (([c, r]) => (cellFree(c, r) ? { x: (c + 0.5) * 8, y: (r + 0.5) * 16 } : null))(frontCell()) : null,
        flows: FLOWS.filter((f) => !occupancy().get(f.i)), tiles: MOVERS ? tiles() : null,
        // (the party) pads, a # a cell – bright while something holds one down
        pads: PADS.length ? PADS.flatMap((P) => { const [c0, r0, c1, r1] = P.area, on = !!st.flags[P.id], out = []; for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) out.push({ x: (c + 0.5) * 8, y: (r + 0.5) * 16, on }); return out; }) : null,
        rings: st.rings, becomes: st.becomes.map((b) => ({ ...b, age: t - b.t })), lit: st.lit || null, say: sayings, taken, fresh: !!o.fresh, open: st.open, solved: !!st.flags.solved, as: st.as,
        height: HT ? { cells: TERRAIN, lifts: LIFTS.map((L) => ({ cells: L.cells, lv: liftLevel(L), lo: L.lo, hi: L.hi })),
          // a crane's hook: where it hangs (between its stops while it swings), how high, and its cab
          cranes: CRANES.map((K, k) => { const S = st.cranes[k], u = Math.max(0, Math.min(1, Math.floor(((t - S.sw) / SWING - 0.25) / 0.5 * 12) / 12)), a = K.stops[1 - S.at], b = K.stops[S.at]; return { c: a[0] + (b[0] - a[0]) * (S.sw < 0 ? 1 : u), r: a[1] + (b[1] - a[1]) * (S.sw < 0 ? 1 : u), hook: K.hook, cab: K.cab, stops: K.stops }; }) } : null,
        // (the rings) the wheel while A is held – the rings Harold has and the plain quack, which one is up, and for the big
        // ring how far it will reach; the guide's line; the blueprint's words, faint, where they'd stand
        wheel: st.owheel && st.owheel.k >= 0 && mal() ? (({ c, r }, list) => ({ list, k: st.owheel.k, kind: list[st.owheel.k], x: (c + 0.5) * 8, y: (r + 1) * 16 - 20, reach: 0, t: t - st.owheel.t0 }))(mal(), [...ORDERS, 'follow'])
          : st.wheel && st.wheel.k >= 0 ? { list: [...HAVE, null], k: st.wheel.k, kind: HAVE[st.wheel.k] || null, x: (h.c + 0.5) * 8, y: (h.r + 1) * 16 - 20, reach: HAVE[st.wheel.k] === 'big' ? REACH * RK.big : REACH, t: t - st.wheel.t0 } : null,
        guide: st.guide ? st.guide.cells.map(([c, r], j) => ({ x: (c + 0.5) * 8, y: (r + 0.5) * 16, ch: st.guide.cells[1] && st.guide.cells[1][1] !== st.guide.cells[0][1] ? '|' : '-', dim: st.guide.left < 4 })) : null,
        plan: st.plan && st.plan.till > t ? st.plan.words.map((w) => ({ text: w.text, cells: w.cells.map(([c, r], j) => ({ x: (c + 0.5) * 8, y: (r + 0.5) * 16, ch: w.text[j] })) })) : null,
        hint: st.hintTill > t ? st.hint : null, outline: outline(), clock: { ...st.clock, bpm: BPM, hand: HAND }, counter: st.counter, jam: st.jam, walkState: walkState(), exit: st.exit, flags: st.flags,
      };
    }
    reset();
    return { step, state, reset, read, get t() { return st.t; }, get exit() { return st.exit; }, clearExit() { st.exit = null; },
      // the world's hooks: is a cell walkable, fire an event now, take harold over from next door or hand him on
      walkable: (c, r) => walkable(Math.round(c), Math.round(r)), fire, say,
      // (the checks and the debug panel) can a letter be left at this cell – could it still be pushed into water from it
      live: (c, r) => live(c, r),
      /** the cells that count as Harold: [column, row, how many columns] */
      feet: () => [footL(st.h.c), Math.round(st.h.r), 2],
      // a save, a jump or the next area's seam may land him inside something solid (a rock's footprint): he goes to
      // the nearest cell he can stand on instead, so he's never stuck
      // (pocket: what he carries in from the area he left – leave() hands it over. Undo belongs to one area, so with a letter
      // carried over a seam it starts afresh on both sides: taken back in one of them, the letter would be there twice, or gone)
      take(c, r, flip, pocket) { const [c2, r2] = openNear(c, r, true); st.h.c = c2; st.h.r = r2; st.h.flip = flip; st.h.gone = false; st.cross = null; if (pocket) { st.pocket = { ...pocket }; undos = []; } },
      leave() { st.h.gone = true; st.h.moving = false; st.cross = null; const pk = st.pocket; st.pocket = null; if (pk) undos = []; return pk; },
      // what the area remembers when it's unloaded or saved: flags, open doors, every letter where it lies, the words
      // that became things, and the cast where they stand (lib/world.js keeps it on the area and in the save)
      snapshot() {
        return { ...(p.remade ? { remade: p.remade } : {}), flags: { ...st.flags }, open: [...st.open], quacks: st.quacks || 0,
          // (what the place's own things keep: lib/live.js)
          ...(Object.keys(st.keep).length ? { keep: JSON.parse(JSON.stringify(st.keep)) } : {}),
          // only the letters that moved, so a save code stays short: [index, column, row, state, place on its track, beats left to ride]
          letters: st.letters.filter((l) => !l.digit && !l.extra).map((l, k) => (l.cell[0] !== l.home[0] || l.cell[1] !== l.home[1] || l.state === 'word' || l.state === 'pocket' || l.state === 'hooded' || (l.rail && l.ri > 0) || (HT && l.lv !== l.lv0) || (l.win && l.state === 'gone')
            ? [k, l.cell[0], l.cell[1], l.state === 'den' || l.state === 'carried' || l.state === 'flying' ? 'settled' : l.state, l.rail ? l.ri : -1, l.ride || 0, ...(HT ? [l.lv] : [])] : null)).filter(Boolean),
          // what Harold carries while he's here, letters put down here from another area's pocket ([letter, column, row,
          // state, line, blank]), and a word in the hood ([its letters, the word, row or col])
          ...(st.pocket ? { pocket: { ...st.pocket } } : {}),
          ...(st.letters.some((l) => l.extra && l.state !== 'gone') ? { extra: st.letters.filter((l) => l.extra).map((l) => [l.ch, l.cell[0], l.cell[1], l.state === 'settling' ? 'settled' : l.state, l.entry || 0, l.blank ? 1 : 0]) } : {}),
          ...(st.hooded ? { hooded: { ...st.hooded } } : {}),
          clock: { ...st.clock }, ...(CRANES.length ? { cranes: st.cranes.map((k) => k.at) } : {}), ...(MOVERS ? { mv: JSON.parse(JSON.stringify({ ...st.mv, q: null })) } : {}),
          becomes: st.becomes.map((b) => ({ text: b.text, at: b.at, dir: b.dir, h: b.h, letters: b.letters, idx: b.idx })),
          // the digit Bug dropped and Harold hasn't picked up yet: `dropped` alone, it would never come back
          digit: st.letters.filter((l) => l.digit && l.state !== 'gone').map((l) => [l.ch, Math.round(l.x), Math.round(l.y)])[0] || null,
          cast: st.cast.map((a) => ({ id: a.id, c: +a.c.toFixed(2), r: +a.r.toFixed(2), gone: !!a.gone, order: a.order || null, flip: !!a.flip, route: a.route || null, speed: a.speed || 0, loop: a.loop !== false, u: a.u || 0, cat: !!a.cat,
            // (the party: a unicorn at her post – one on her way is there; Bug where he is; how often Patch has dug)
            ...(PARTY ? { duty: a.duty && (a.at || a.goal) && ['guard', 'wait', 'bridge'].includes(a.duty) ? [a.duty, ...(a.at || a.goal)] : null, ...(a.herd ? { c: a.cell[0], r: a.cell[1] } : {}), dug: a.dug || 0 } : {}) })),
          // (what's on the clipboard)
          ...(st.clip ? { clip: { ...st.clip } } : {}),
          // (letters Patch dug out)
          ...(st.letters.some((l) => l.stuck0 && !l.stuck) ? { unstuck: st.letters.map((l, k) => (l.stuck0 && !l.stuck ? k : -1)).filter((k) => k >= 0) } : {}),
          // (step) which line each letter is in, and whether it's still white on white
          ...(STEP ? { ent: st.letters.filter((l) => !l.digit && !l.extra).map((l) => [l.entry || 0, l.hidden ? 1 : 0, l.blank ? 1 : 0]) } : {}) };
      },
      restore(m) {
        if (!m) return;
        // (a room built anew has other letters than the save knows: it begins again)
        if ((m.remade || 0) !== (p.remade || 0)) { st.keep = {}; return; }
        Object.assign(st.flags, m.flags || {}); for (const id of m.open || []) st.open.add(id); st.quacks = m.quacks || 0;
        st.keep = JSON.parse(JSON.stringify(m.keep || {}));   // (always a new one: that is how the place's own things see that they are to start from it)
        const base = st.letters.filter((l) => !l.digit && !l.extra);
        if (m.clock) st.clock = { ...m.clock };
        (m.cranes || []).forEach((at, k) => { if (st.cranes[k]) st.cranes[k].at = at; });
        for (const [k, c, r, state, ri, ride, lv] of m.letters || []) {
          const l = base[k]; if (!l) continue;
          // a loose letter is put down where it lay, settled; one still in the air lands
          l.cell = [c, r]; l.x = (c + 0.5) * 8; l.y = (r + 0.5) * 16; l.z = 0; l.vx = l.vy = l.vz = 0;
          l.state = state === 'loose' || state === 'settling' ? 'settled' : state; if (l.rail && ri >= 0) l.ri = ri; l.ride = ride || 0; if (HT && lv != null) { l.lv = lv; l.fall = null; }
        }
        if (m.becomes) st.becomes = [];   // (the words built from the start are in the save too)
        for (const b of m.becomes || []) { st.becomes.push({ ...b, t: -99, thing: HT ? null : sc.thing(b.text, b.at, b.dir, b.h) }); if (HT) { for (const i of b.idx || []) if (st.letters[i]) st.letters[i].tall = 1; grow(st.becomes[st.becomes.length - 1], false); } }
        if (m.digit && !st.letters.some((l) => l.digit)) st.letters.push(digitAt(...m.digit));
        st.pocket = m.pocket ? { ...m.pocket } : null; st.hooded = m.hooded ? { ...m.hooded } : null;
        for (const [ch, c, r, state, entry, blank] of m.extra || []) st.letters.push({ ch, word: 'pocket', j: 0, x: (c + 0.5) * 8, y: (r + 0.5) * 16, z: 0, vx: 0, vy: 0, vz: 0, home: [-9, -9], cell: [c, r], state, touched: -99, reveal: 0, extra: true, entry: entry || null, blank: !!blank });
        for (const s0 of m.cast || []) { const a = st.cast.find((x) => x.id === s0.id); if (a) Object.assign(a, { c: s0.c, r: s0.r, gone: s0.gone, order: s0.order || undefined, flip: s0.flip, route: s0.route, speed: s0.speed, loop: s0.loop, u: s0.u, cat: false }); }   // (Bug keeps running his loop)
        st.clip = m.clip ? { ...m.clip } : null;
        if (PARTY) for (const s0 of m.cast || []) {
          const a = st.cast.find((x) => x.id === s0.id); if (!a) continue;
          a.dug = s0.dug || 0; if (a.herd) { a.cell = [Math.round(a.c), Math.round(a.r)]; a.tw = null; homeCheck(a); }
          if (a.who === 'uniclone') { a.path = null; a.carry = null; a.goal = null; a.duty = s0.duty ? s0.duty[0] : null; a.at = s0.duty ? s0.duty.slice(1) : null; a.order = a.duty || 'follow'; if (a.at) { a.c = a.at[0]; a.r = a.at[1]; } }
        }
        for (const k of m.unstuck || []) if (st.letters[k]) st.letters[k].stuck = st.letters[k].buried = false;
        for (const s2 of slots) s2.by = st.letters.find((l) => l.state === 'settled' && l.cell[0] === s2.c && l.cell[1] === s2.r && l.ch === s2.ch) || null;
        if (STEP && Array.isArray(m.ent)) { base.forEach((l, k) => { const v = m.ent[k]; if (Array.isArray(v)) { l.entry = v[0] || null; l.hidden = !!v[1]; l.blank = !!v[2]; } }); entries(); }
        if (MOVERS && m.mv) st.mv = JSON.parse(JSON.stringify(m.mv));
        occ = null; walkG = null; if (HT) st.h.zv = null;
        if (MOVERS) pageRules();
      },
      get cross() { return st.cross; }, get here() { return !st.h.gone; },
      set demo(v) { o.demo = v; }, get demo() { return o.demo; }, loop: demo.loop || 8, enterAt(c, r, flip) { st.h.c = c; st.h.r = r; st.h.flip = flip; }, st: () => st,
      // (the solver) a tap at once, quiet, the state as a value and back, where a letter may go, which stream a cell is
      // in, the lines as they read
      press, idle, freeze, thaw, free: (c, r) => cellFree(c, r), stream: (c, r) => streamAt(c, r), current: (c, r) => currentAt(c, r), plop: (c, r) => plopAt(c, r), lane: (c, r) => laneAt(c, r), hand: (l) => moverHand(l), lines: () => ENTRIES.map((E) => ({ id: E.id, want: E.want, text: lineOf(E.id).text })),
      // (and for the pocket, the hood and the blanks: a hole, the cell Harold faces, the blanks and what each wants)
      hole: (c, r) => !!holeAt(c, r), front: () => frontCell(), blanks: () => BLANKS.map((B) => ({ ...B, by: st.letters.find((l) => l.entry === B.id && l.cell[0] === B.c && l.cell[1] === B.r) || null })),
      // (the rings) what Harold has here, how far a ring reaches, what a quack does at a cell
      rings: HAVE, reach: (kind) => (kind === 'big' ? REACH * RK.big : REACH), verb: (c, r) => verbAt(c, r),
      // (the party) the orders this room has, a cell's body, a hole, where a quack from (L, R) would send Bug, and the party as a key
      orders: ORDERS, body: (c, r) => !!(PARTY && bodyAt(c, r)), fleeFrom: (L, R) => (BUGS ? fleeFrom(L, R) : ''), partyKey: () => partyKey(),
      // (height) a plain step from (L, R) – where it takes Harold, or null; a cell's top; his storey; the lifts' storeys
      canStep: (L, R, k) => (HT ? canStep(L, R, k) : null), pushes: (L, R, k) => { if (!HT) return false; const d = KEYS[k], hz = hzAt(L, R), l = hInWay(L, R, d, hz); return !!(l && hplan(l, d, hz, L, R)); }, top: (c, r) => topAt(c, r), hz: () => hzAt(footL(st.h.c), Math.round(st.h.r)), lifts: () => LIFTS.map((L) => ({ cells: L.cells, lv: liftLevel(L), lo: L.lo, hi: L.hi })), height: !!HT,
      // (pages that move) what moves in an area, as a key – and only what can be seen, for a wait – and what's there
      phase: (A, all) => phase(A, all), movers: MOVERS, cranes: () => CRANES.map((K, k) => ({ ...K, at: st.cranes[k].at })) };
  }

  // ── the compose card: the room's demo at any time t, replayed from its start (deterministic, so ?shot matches)
  function attach(sc, o = {}) {
    let S = null, tt = 0;
    const L = ((sc.place.demo || {}).loop) || 8;
    sc.at = (t) => {
      if (!sc.ready()) { if (!S) S = sim(sc, { demo: true }); return S.state(); }
      const lt = ((t % L) + L) % L;
      if (!S || S.pending === undefined || lt < tt - 1e-6) { S = sim(sc, { demo: true, script: o.script }); S.pending = 0; tt = 0; }
      while (tt < lt - 1e-9) { const d = Math.min(DT, lt - tt); S.step(d); tt += d; }
      return S.state();
    };
    return sc;
  }

  // ── bake a room in slices: build (paint every op), prepare each canvas, bake each wind step, bake the cast, the far page
  const castOf = (p) => ['harold', ...new Set((p.actors || []).map((a) => a.who).filter((w) => w !== 'harold'))];
  function* bakeSteps(W, place, tier) {
    let sc = null;
    yield ['build', () => { sc = PL.build(place, { tier }); }];
    for (const cv of sc.canvases()) yield ['prep', () => cv.prepare(W)];
    for (const cv of sc.canvases()) { let more = true; while (more) yield ['bake', () => { more = cv.bakeOne(W, 6); }]; }
    yield ['bake', () => { WK_LAYERS.farImage(W, sc); }];
    if (window.WK_ACTORS) for (const [who, pose, fl, f] of WK_ACTORS.pending(castOf(place), W)) yield ['cast', () => { WK_ACTORS.sprite(W, who, pose, fl, f); }];
    return sc;
  }
  function job(W, place, tier) {
    return { gen: bakeSteps(W, place, tier), task: null, done: false, sc: null, rec: { name: place.place + ' ' + place.name, build: 0, prep: 0, bake: 0, cast: 0, frames: 0, worst: 0, t0: performance.now(), wall: 0 } };
  }
  // run a job for up to `budget` ms of this frame; a task the font isn't ready for returns false and waits a frame
  function run(J, budget) {
    const t0 = performance.now();
    while (!J.done && performance.now() - t0 < budget) {
      if (!J.task) { const n = J.gen.next(); if (n.done) { J.done = true; J.sc = n.value; J.rec.wall = performance.now() - J.rec.t0; break; } J.task = n.value; }
      const [kind, fn] = J.task, a = performance.now(), r = fn();
      J.rec[kind] += performance.now() - a;
      if (r === false) break;
      J.task = null;
    }
    const d = performance.now() - t0; J.rec.frames++; J.rec.worst = Math.max(J.rec.worst, d);
    return J.done;
  }
  const ready = (W) => W.fontReady() && document.fonts.check('16px VT323') && document.fonts.check('12px VT323');

  // ── a playable card
  function card(cfg = {}) {
    const q = new URLSearchParams(location.search), base = cfg.base || '../../', tier = q.get('tier') || undefined;
    const W = Webkeeper.screen(document.getElementById('c'), { cell: 16 }), P = Webkeeper.P;
    const SHOT = q.has('shot'), names = q.get('room') ? [q.get('room')] : cfg.rooms, single = names.length === 1;
    const files = {}, stats = (window.__wkRoom = { rooms: [], draw: [] });
    let cur = null, J = null, tr = null, err = null, demoMode = !q.has('play'), loaded = false;
    WK_LAYERS.off(W);
    Promise.all(names.map((n) => PL.load(base + 'places/' + n + '.json').then((p) => { files[n] = p; }))).then(() => { loaded = true; }).catch((e) => { err = String(e.message || e); });
    const idxOf = (id) => names.findIndex((n) => n.startsWith(id + '-') || n === id);
    function begin(name, from) {
      J = job(W, files[name], tier); J.name = name; J.from = from;
    }
    function enter() {
      const sc = J.sc, s = sim(sc, { demo: demoMode, script: cfg.script });
      stats.rooms.push(J.rec);
      // walking in from a room next door: stand just inside the exit that leads back to it
      if (J.from && !demoMode) {
        const e = (sc.place.exits || []).find((x) => x.to === J.from.place) || null;
        if (e && e.edge) { const [a, b] = e.rows || e.cols, m = (a + b) / 2; s.enterAt(e.edge === 'west' ? 2 : e.edge === 'east' ? COLS - 3 : m, e.edge === 'north' ? 2 : e.edge === 'south' ? ROWS - 2 : m, e.edge === 'west'); }
      }
      cur = { name: J.name, sc, sim: s }; J = null; window.__wkCur = cur;
    }
    // ── input: keys, a gamepad-like touch stick on the left half, A and B on the right
    const keys = new Set(); let touch = null, tapA = false, tapB = false;
    const wake = () => { if (demoMode) { demoMode = false; if (cur) cur.sim.demo = false; } };
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(); if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (k === 'r' && cur) { cur.sim.reset(); return; }
      keys.add(k); wake();
    });
    addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    W.canvas.addEventListener('pointerdown', (e) => {
      const p = W.toLocal(e); wake();
      if (p.x < 640) touch = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y };
      else if (p.y < 420) tapB = true; else tapA = true;
    });
    W.canvas.addEventListener('pointermove', (e) => { if (touch && e.pointerId === touch.id) { const p = W.toLocal(e); touch.x = p.x; touch.y = p.y; } });
    addEventListener('pointerup', (e) => { if (touch && e.pointerId === touch.id) touch = null; });
    function input() {
      let x = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      let y = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (touch) { const dx = touch.x - touch.x0, dy = (touch.y - touch.y0) * GR, d = Math.hypot(dx, dy); if (d > 10) { x = dx / Math.max(d, 50); y = dy / Math.max(d, 50); } }
      const a = keys.has(' ') || keys.has('j') || tapA, b = keys.has('shift') || keys.has('k') || tapB;
      return { x, y, a, b };
    }
    // ── the room change: this room slides out in eight steps while the next is built and baked; it slides in once baked
    function startChange(ex) {
      const i = names.indexOf(cur.name), id = ex && ex.to, k = id ? idxOf(id) : -1;
      const next = k >= 0 ? names[k] : names[(i + 1) % names.length];
      const snap = document.createElement('canvas'); snap.width = W.canvas.width; snap.height = W.canvas.height; snap.getContext('2d').drawImage(W.canvas, 0, 0);
      const dir = ex && ex.edge ? DIRS[ex.edge] : [1, 0];
      tr = { snap, dir, k: 0, acc: 0, phase: 'out', from: cur.sc.place };
      begin(next, cur.sc.place); cur = null;
    }
    const night = () => { W.clear(); for (let k = 0; k < 90; k++) { const h = hash(k, 2, 5); if (h < 0.5) W.loose(hash(k, 1, 5) * 1280, hash(k, 3, 5) * 720, h < 0.1 ? '+' : '.', P.tealUp, 0, 12); } };
    function drawChange(dt) {
      tr.acc += dt;
      while (tr.acc >= 1 / 12) { tr.acc -= 1 / 12; if (tr.phase === 'out') { tr.k++; if (tr.k >= 8) tr.phase = 'wait'; } else if (tr.phase === 'in') { tr.k--; if (tr.k <= 0) { tr = null; return; } } }
      if (tr.phase === 'wait' && J && J.done && !tr.into) {
        enter();
        const off = Webkeeper.screen(document.createElement('canvas'), { cell: 16 });
        WK_LAYERS.draw(off, cur.sc, 0, { state: cur.sim.state() });
        tr.into = off.canvas; tr.phase = 'in'; tr.k = 8; cur.hold = true;
      }
      night();
      const f = tr.phase === 'out' ? tr.k / 8 : tr.phase === 'in' ? tr.k / 8 : 1;
      W.reset();
      if (tr.phase === 'out') W.g.drawImage(tr.snap, -tr.dir[0] * 1280 * f, -tr.dir[1] * 720 * f, 1280, 720);
      if (tr.phase === 'in' && tr.into) W.g.drawImage(tr.into, tr.dir[0] * 1280 * f, tr.dir[1] * 720 * f, 1280, 720);
      if (tr.phase === 'wait') { const s = 'the page loads' + '.'.repeat(1 + (Math.floor(performance.now() / 300) % 3)); W.ink(80 - 9, 22, 20, 1); W.text(80 - 8, 22, s, P.beigeDim); }
    }
    function hud() {
      const s = demoMode ? ' demo · press a key or tap to play ' : ' arrows / drag: walk · space / tap right: quack · shift / tap top right: malifex · r: restart ';
      W.ink(Math.max(0, 80 - Math.ceil(s.length / 2)), 44, s.length, 1); W.text(Math.max(0, 80 - Math.ceil(s.length / 2)), 44, s, P.beigeDim);
      if (q.has('ms') && window.__wkMs) { const m = window.__wkMs.toFixed(1) + ' ms'; W.ink(158 - m.length, 0, m.length + 2, 1); W.text(159 - m.length, 0, m, P.beigeDim); }
    }
    let shotT = null;
    function frame(dt) {
      if (err) { W.clear(); W.text(2, 2, 'could not load the rooms – ' + err, P.red); return; }
      if (!loaded || !ready(W)) { W.clear(); W.text(2, 2, 'loading the rooms', P.beigeDim); return; }
      if (!cur && !J && !tr) begin(names[0], null);
      if (J && !J.done) run(J, SHOT ? 1e9 : tr ? 7 : 1e9);
      if (tr) { drawChange(dt); return; }
      if (!cur) { if (J && J.done) enter(); else { W.clear(); W.text(2, 2, 'baking ' + (J ? J.rec.name : ''), P.beigeDim); return; } }
      const s = cur.sim;
      if (SHOT) { const T = shotT ?? 0; if (Math.abs(s.t - T) > 1e-6) { if (s.t > T) s.reset(); while (s.t < T - 1e-9) s.step(Math.min(DT, T - s.t)); } window.__shotAt = s.t; }
      else {
        cur.acc = (cur.acc || 0) + dt;
        while (cur.acc >= DT) { s.step(DT, demoMode ? null : input()); cur.acc -= DT; tapA = false; tapB = false; }
      }
      const a = performance.now();
      WK_LAYERS.draw(W, cur.sc, s.t, { state: s.state(), cache: !SHOT });
      const d = performance.now() - a; stats.draw.push(d); if (stats.draw.length > 600) stats.draw.shift();
      window.__wkMs = window.__wkMs ? window.__wkMs * 0.95 + d * 0.05 : d;
      hud();
      if (SHOT) return;
      // the room's way on: change room; in a demo, when its loop is over
      if (s.exit) { if (single) s.clearExit(); else startChange(s.exit); return; }
      if (demoMode && s.t >= s.loop) { if (single) s.reset(); else startChange(null); }
    }
    if (SHOT) {
      // ?shot&t=: the preview host can replace a t= with its own, so ?at= is read too (the last number wins)
      const tv = [...q.getAll('t'), ...q.getAll('at')].map(Number).filter(Number.isFinite); shotT = tv.length ? tv[tv.length - 1] : 0;
      window.__frame = (t) => { if (Number.isFinite(+t)) shotT = +t; frame(0); return !!cur; };
      // until the room is baked, then replay its demo from the start to t (the ?shot&t= hook), and a few times more
      let n = 0;
      const iv = setInterval(() => { if (cur && cur.sc.ready()) { if (!n) cur.sim.reset(); frame(0); if (++n > 6) { clearInterval(iv); window.__ready = true; } } else frame(0); }, 150);
      return { W };
    }
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!Webkeeper.visible()) return;
      frame(dt);
    };
    requestAnimationFrame(loop);
    return { W, get room() { return cur; } };
  }

  // ── bake time and draw time, separately, for every room: build + prepare + bake in slices, then 8 s of play at
  // 60 frames a second (every fifth frame a step of the world: layers 0–3 and the air redrawn; the rest stamped)
  async function bench(W, names, o = {}) {
    const base = o.base || '../../', out = [], mc = new MessageChannel(), q = [];
    mc.port1.onmessage = () => { const r = q.shift(); if (r) r(); };
    // yield to the browser between frames by a message (timers are clamped in a hidden frame; messages are not)
    const tick = () => new Promise((r) => { q.push(r); mc.port2.postMessage(0); });
    WK_LAYERS.off(W);
    window.__wkBenchAt = 'font';
    while (!ready(W)) await tick();
    const w0 = performance.now(); while (performance.now() - w0 < 400) await tick();
    window.__wkBenchAt = 'loading';
    for (const n of names) {
      const place = await PL.load(base + 'places/' + n + '.json'), J = job(W, place, o.tier), slices = [];
      window.__wkBenchAt = n + ' loaded';
      while (!J.done) { await tick(); const w0 = J.rec.build + J.rec.prep + J.rec.bake + J.rec.cast, a = performance.now(); run(J, 7); const d = performance.now() - a; if (J.rec.build + J.rec.prep + J.rec.bake + J.rec.cast > w0 + 0.01) slices.push(d); window.__wkBenchAt = n + ' baking ' + slices.length; }
      // the room change draws the room's first frame before it slides in; so does the bench, before it times anything
      { const s0 = sim(J.sc, { demo: true }); WK_LAYERS.draw(W, J.sc, 0, { state: s0.state(), cache: true }); WK_LAYERS.draw(W, J.sc, 0.001, { state: s0.state(), cache: true }); }
      const sc = J.sc, s = sim(sc, { demo: true }), b0 = window.__wkBakes || 0, step = [], stamp = [];
      for (let f = 0; f < 480; f++) {
        await tick();
        s.step(DT);
        const a = performance.now(); WK_LAYERS.draw(W, sc, s.t, { state: s.state(), cache: true }); const d = performance.now() - a;
        (f % 5 === 0 ? step : stamp).push(d);
        if (o.onFrame) o.onFrame(n, f);
      }
      const all = [...step, ...stamp].sort((x, y) => x - y), pc = (arr, k) => { const a2 = arr.slice().sort((x, y) => x - y); return a2[Math.min(a2.length - 1, Math.floor(a2.length * k))]; };
      const mean = (arr) => arr.reduce((x, y) => x + y, 0) / arr.length;
      const r = { room: place.place, name: place.name, build: J.rec.build, prep: J.rec.prep, bake: J.rec.bake, cast: J.rec.cast, total: J.rec.build + J.rec.prep + J.rec.bake + J.rec.cast, worstSlice: Math.max(...slices), slices: slices.length,
        mean: mean(all), p90: pc(all, 0.9), worst: all[all.length - 1], stepMean: mean(step), stepWorst: Math.max(...step), stampMean: mean(stamp), bakesInPlay: (window.__wkBakes || 0) - b0, checks: (() => { const c = PL.check(sc); return c.filter((x) => x.ok).length + '/' + c.length; })() };
      out.push(r); if (o.onRoom) o.onRoom(r, out);
    }
    window.__wkRoomBench = out;
    return out;
  }

  window.WK_ROOM = { sim, attach, card, bench, job, run, SPEED, RING, RINGS, RING_KEY, ORDER_KEY };
})();
