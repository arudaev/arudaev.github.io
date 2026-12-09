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
    const STEP = CELLS && !!p.step, STEP_T = { col: 0.07, row: 0.12, hold: 0.22, undo: 0.45 };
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
    for (const s of p.solve || []) { const tx = PL.solveText(p, s), w = tx && { text: tx }; if (w) [...w.text].forEach((ch, j) => { if (ch !== ' ') slots.push({ ch, c: s.at[0] + (s.dir === 'col' ? 0 : j), r: s.at[1] + (s.dir === 'col' ? j : 0), by: null }); }); }
    function reset() {
      const hero = (p.actors || []).find((a) => a.who === 'harold') || { at: [80, 30] };
      st = { t: 0, h: { who: 'harold', c: hero.at[0], r: hero.at[1], flip: hero.face !== 'west', moving: false, vx: 0, vy: 0, gone: false, still: 0 }, as: 'harold',
        letters: [], rings: [], becomes: [], cast: [], sayings: [], open: new Set(), flags: {}, fired: new Set(), exit: null, aWas: false, bWas: false, hint: '', hintTill: -1, counter: null, jam: false };
      for (const w of words) cellsOf(w).forEach(([c, r], j) => {
        const ch = w.text[j]; if (!ch || ch === ' ') return;
        st.letters.push({ ch, word: w.id, j, x: (c + 0.5) * 8, y: (r + 0.5) * 16, z: 0, vx: 0, vy: 0, vz: 0, home: [c, r], cell: [c, r],
          state: w.voice ? 'voice' : w.lying ? 'loose' : 'settled', still: !!w.lying, lying: !!w.lying, touched: -99, voice: !!w.voice, hidden: !!w.hidden, wall: !!w.wall, on: w.on, falls: !!w.falls, reveal: 0 });
        // a letter on a track (w.rails, one per letter): it sits on the ground, pushed it hops along its track and
        // nowhere else, and the quack doesn't scatter it (04-PUZZLES.md: the player decides where, not the physics)
        const rl = w.rails && w.rails[j];
        if (rl) { const L = st.letters[st.letters.length - 1]; L.rail = railCells([[c, r], ...rl]); L.ri = 0; L.state = 'settled'; L.still = L.lying = false; }
        else if (CELLS && !w.voice) { const L = st.letters[st.letters.length - 1]; L.state = 'settled'; L.still = L.lying = false; }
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
      if (STEP) entries();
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
      st.aim = { l, t: st.t };   // (drawn bright while he leans on it: which letter a push moves, beyond doubt)
      if (st.t - (l.pushLast ?? -9) > 0.12) { l.pushT0 = st.t; l.pushed = false; }
      l.pushLast = st.t;   // held through a hop, the push carries on to the next cell without waiting again
      if (l.state !== 'settled') return;
      if (st.t - l.pushT0 < PUSH_HOLD && !l.pushed) return;
      if (!l.rail) { if (pushCell(l, dx, dy)) l.pushed = true; return; }
      // aim assist: any push moves it one cell on towards its place; only a push plainly back along the track (the
      // way it came) takes it back. Pushing up into a letter whose track first runs sideways still moves it on.
      const cur = l.rail[l.ri], back = l.rail[l.ri - 1];
      const backward = back && dx * (back[0] - cur[0]) + dy * (back[1] - cur[1]) > 0;
      if (railHop(l, backward ? l.ri - 1 : l.ri + 1)) l.pushed = true;
    }
    // ── cells: a push moves the letter one cell, and the row of letters in front of it with it, if the cell past the
    // last one is free (ground or a hole – never a wall, another word, or Harold). Nothing else moves them
    function cellFree(c, r) {
      if (c < 0 || r < 1 || c >= COLS || r >= ROWS - 1 || occupancy().has(r * COLS + c)) return false;
      if (wallAt((c + 0.5) * 8, (r + 0.5) * 16)) return false;
      return !!(grid()[r * COLS + c] || holeAt(c, r) || streamAt(c, r) >= 0) && !onHarold(c, r);
    }
    function pushCell(l, dx, dy) {
      const firm = (x) => x.state === 'settled' || (STEP && x.state === 'settling');   // (step: a line still closing up can be pushed again at once)
      if (!firm(l) || locked(l) || l.shut) return false;
      // (step) a letter in an entry is written in: it comes out up or down, never along its line, and not into another line
      if (l.entry && dx) { hint('written in – push it up or down', 2.2); return false; }
      const row = [l], O = occupancy();
      let c = l.cell[0] + dx, r = l.cell[1] + dy;
      for (let x = O.get(r * COLS + c); x; x = O.get(r * COLS + c)) {
        if (!firm(x) || locked(x) || x.shut || row.length >= 8) return false;
        if (STEP && x.entry) { if (!st.flags.wedged) { st.flags.wedged = true; hint('wedged – free it first', 2.6); } return false; }
        row.push(x); c += dx; r += dy;
      }
      if (!cellFree(c, r)) return false;
      if (STREAMS.length && row.some((x) => { const c2 = x.cell[0] + dx, r2 = x.cell[1] + dy; return !inWater(c2, r2) && !live(c2, r2); })) { hint('not there – you couldn\'t get behind it again', 2.2); return false; }
      mark();
      const was = l.entry ? l.cell.slice() : null;
      for (let k = row.length - 1; k >= 0; k--) { const x = row[k]; settleAt(x, x.cell[0] + dx, x.cell[1] + dy, null); x.s0 = st.t - 0.22; x.touched = st.t; }
      if (was) closeUp(l, was);
      if (!st.flags.pushedCell) { st.flags.pushedCell = true; hint(STEP && mal() ? 'undo: hold {B}' : 'undo: {undo}', 3); }
      return true;
    }
    // ── (step) entries: a line of a guestbook. A letter that leaves it (pushed out, lifted, carried off) leaves a gap the
    // rest of the line closes up over, the way text does; an entry that reads as it should (`entry`) is legible and
    // lights up, and when every entry of a gate (`gate`) is legible the gate's own letters (`shut`) are gone
    const ENTRIES = STEP ? words.filter((w) => w.entry).map((w) => ({ id: w.id, want: w.entry, gate: w.gate || null })) : [];
    function lineOf(id) {
      const ls = st.letters.filter((x) => x.entry === id && x.state !== 'gone').sort((a, b) => a.cell[0] - b.cell[0]);
      let t = ''; ls.forEach((x, k) => { if (k) t += ' '.repeat(Math.max(0, x.cell[0] - ls[k - 1].cell[0] - 1)); t += x.ch; });
      return { ls, text: t };
    }
    function closeUp(l, [c0, r0]) {
      const id = l.entry; l.entry = null; if (!id) return;
      for (const x of lineOf(id).ls) if (x.cell[1] === r0 && x.cell[0] > c0) { settleAt(x, x.cell[0] - 1, r0, null); x.s0 = st.t - 0.12; }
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
      const gates = new Map();
      for (const E of ENTRIES) {
        const { ls, text } = lineOf(E.id), ok = text === E.want;
        if (ok && !E.ok && st.t > 0.1 && window.WK_SOUND && !o.demo) WK_SOUND.word(E.want);
        E.ok = ok; for (const x of ls) x.legible = ok;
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
      undos.push({ L: st.letters.map((l) => [l.cell[0], l.cell[1], l.state, l.entry || null, !!l.hidden]), B: st.becomes.slice(), h: [st.h.c, st.h.r], F: { ...st.flags }, O: [...st.open],
        M: m ? { c: m.c, r: m.r, cat: !!m.cat, carry: m.carry ? st.letters.indexOf(m.carry) : -1 } : null });
      if (undos.length > 64) undos.shift();
    }
    function undo() {
      const u = undos.pop(); if (!u) { hint('nothing to undo', 1.6); return; }
      st.letters.forEach((l, k) => { const v = u.L[k]; if (!v) return; l.cell = [v[0], v[1]]; l.x = (v[0] + 0.5) * 8; l.y = (v[1] + 0.5) * 16; l.z = 0; l.vx = l.vy = l.vz = 0; l.state = v[2] === 'settling' ? 'settled' : v[2]; l.s0 = -9; });
      const words = new Set(['solved', ...[...st.becomes, ...u.B].map((b) => b.text.toLowerCase())]);
      st.becomes = u.B; st.h.c = u.h[0]; st.h.r = u.h[1]; occ = null; walkG = null;
      for (const k of words) { if (u.F[k]) st.flags[k] = true; else delete st.flags[k]; }
      st.open = new Set(u.O);
      if (STEP) {
        st.letters.forEach((l, k) => { const v = u.L[k]; if (v) { l.entry = v[3]; l.hidden = v[4]; } });
        for (const k of Object.keys(st.flags)) if (ENTRIES.some((E) => E.gate === k) && !u.F[k]) delete st.flags[k];
        st.h.step = null; const m = mal();
        if (m && u.M) { m.c = u.M.c; m.r = u.M.r; m.cat = u.M.cat; m.carry = u.M.carry >= 0 ? st.letters[u.M.carry] : null; m.step = null; }
        entries();
      }
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter('z');
    }
    // a built word quacked (cells): back into its letters where they stand; the ones left in a hole or a wall hop to the
    // nearest free cell Harold can reach, so taking a bridge apart behind you never strands its letters
    function unmake(l) {
      const i = st.letters.indexOf(l), bs = st.becomes.filter((b) => b.idx && b.idx.includes(i)); if (!bs.length) return;
      mark();
      st.becomes = st.becomes.filter((b) => !bs.includes(b)); occ = null; walkG = null;
      const still = new Set(st.becomes.flatMap((b) => b.idx || [])), freed = [...new Set(bs.flatMap((b) => b.idx))].filter((k) => !still.has(k)).map((k) => st.letters[k]);
      for (const x of freed) x.state = 'settled';
      occ = null;
      // (and with open ground on all four sides, so it can be pushed on any way – dropped against the bank, a letter
      // could never be got behind again)
      const reach = reachable(), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], beside = (c, r) => N4.some(([a, b]) => reach.has((r + b) * COLS + c + a));
      const open = (c, r) => N4.every(([a, b]) => ground(c + a, r + b));
      for (const x of freed) {
        const [c, r] = x.cell; if (grid()[r * COLS + c] && !holeAt(c, r) && !inWater(c, r) && beside(c, r) && open(c, r)) continue;
        land(x, reach);
      }
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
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
    const walkState = () => ({ becomes: st.becomes.map((b) => ({ text: b.text, at: b.at, dir: b.dir })), open: st.open });
    const grid = () => walkG || (walkG = sc.walk(walkState()));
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
    const ground = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && !!grid()[r * COLS + c] && !holeAt(c, r) && !inWater(c, r) && !wallAt((c + 0.5) * 8, (r + 0.5) * 16);
    // where a letter may go, in a room with streams: a cell it can still be pushed on from, all the way into some water
    // (Harold able to stand behind it at every step). Found backwards from the water; a push that would leave a letter
    // anywhere else – a corner, the far side of a hedge – doesn't happen, so no letter is ever lost to a wall
    let liveG = null, liveFor = null;
    function live(c, r) {
      if (!STREAMS.length) return true;
      const g = grid();
      if (liveFor !== g) {
        liveFor = g; liveG = new Uint8Array(COLS * ROWS); const q = [];
        for (let i = 0; i < COLS * ROWS; i++) if (inWater(i % COLS, (i / COLS) | 0)) { liveG[i] = 1; q.push(i); }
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
    const occupancy = () => { if (!occ) { occ = new Map(); for (const l of st.letters) if ((l.state === 'settled' || l.state === 'settling' || l.state === 'afloat' || (CELLS && l.state === 'word')) && !l.voice && !l.hidden) occ.set(l.cell[1] * COLS + l.cell[0], l); } return occ; };
    const blocksFeet = (l) => l.state === 'settled' || l.state === 'settling';   // (a word's letters are its thing now: sc.walk decides)
    function walkable(c, r) {
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || !grid()[r * COLS + c]) return false;
      // someone sitting (an actor's `solid`: [columns wide, rows tall] up from the feet) is walked round, not through
      for (const a of st.cast) if (a.solid && !a.gone && !a.pull && Math.abs(c - a.c) <= a.solid[0] / 2 && r <= Math.round(a.r) && r > a.r - a.solid[1]) return false;
      const l = occupancy().get(r * COLS + c); if (l && blocksFeet(l)) return false;
      // (step) a letter written white on white is still there: nobody walks through it, though only Malifex sees it
      if (STEP && st.letters.some((x) => x.hidden && x.state === 'settled' && x.cell[0] === c && x.cell[1] === r)) return false;
      return true;
    }
    const mal = () => st.cast.find((a) => a.who === 'malifex' && !a.gone);
    // (step: a new line replaces the speaker's last one, so two never print over each other)
    const say = (text, who, dur = 2.4) => { if (STEP) st.sayings = st.sayings.filter((x) => x.who !== who); st.sayings.push({ text, who, till: st.t + dur }); };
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
      if (pre && pre.state === 'settled' && !pre.shut) st.aim = { l: pre, t: st.t };
      if (S.tw) {
        S.tw.u = Math.min(1, S.tw.u + dt / S.tw.dur);
        const k = S.tw.u; a.c = S.tw.c0 + (S.tw.c1 - S.tw.c0) * k; a.r = S.tw.r0 + (S.tw.r1 - S.tw.r0) * k; a.moving = true;
        a.vx = (S.tw.c1 - S.tw.c0) * 8 / S.tw.dur; a.vy = (S.tw.r1 - S.tw.r0) * 16 / S.tw.dur;
        if (k < 1) return;
        a.c = S.tw.c1; a.r = S.tw.r1; S.tw = null;
        if (wide) for (const e of p.exits || []) if (e.cells && !e.press && exitOk(e)) { const [x0, y0, x1, y1] = e.cells, c = footL(a.c), r = Math.round(a.r); if (c + 1 >= x0 && c < x1 && r >= y0 && r < y1) st.exit = e; }
      }
      if (!d) { a.moving = false; a.vx = a.vy = 0; return; }
      if (S.n === 1 && S.held < STEP_T.hold) { a.moving = false; return; }   // one tap, one cell: a held one goes on after a beat
      S.n = Math.min(S.n + 1, 2);
      const L = wide ? footL(a.c) : Math.round(a.c), R = Math.round(a.r), nc = L + d[0], nr = R + d[1];
      const stand = (c, r) => (wide ? walkable(c, r) && walkable(c + 1, r) : walkable(c, r));
      const go = () => { S.tw = { c0: a.c, r0: a.r, c1: nc + (wide ? 0.5 : 0), r1: nr, u: 0, dur: d[0] ? STEP_T.col : STEP_T.row }; a.moving = true; };
      if (stand(nc, nr)) { go(); return; }
      const l = nextPush(a, d);
      if (l && pushCell(l, d[0], d[1])) { occ = null; if (stand(nc, nr)) go(); else a.moving = false; return; }
      // off the area's edge: the next area (or an exit)
      const out = (c, r) => c < 0 || c >= COLS || r < 0 || r >= ROWS;
      const lead = d[0] ? (d[0] > 0 ? L + (wide ? 2 : 1) : L - 1) : L;
      if (out(lead, nr)) { edge(a, lead, nr); return; }
      a.moving = false; a.bump = st.t;
      if (wide && !st.flags.unseen && st.letters.some((x) => x.hidden && x.state === 'settled' && x.cell[1] === nr && (d[0] ? x.cell[0] === lead : x.cell[0] === L || x.cell[0] === L + 1))) { st.flags.unseen = true; hint('something\'s there you can\'t see', 2.6); }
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
      if (m.carry) {
        if (!cellFree(c, r) || cellLetter(c, r)) { say('...not there.', m.id, 1.4); return; }
        mark(); const l = m.carry; m.carry = null; l.state = 'settled'; l.cell = [c, r]; settleAt(l, c, r, null); l.s0 = st.t - 0.1;
        if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch); occ = null; return;
      }
      const l = cellLetter(c, r);
      if (!l || l.wall || l.shut || l.rail) { say('...', m.id, 1); return; }
      if (l.entry && !l.hidden) { say('...that one\'s written in. the duck pushes.', m.id, 2.2); return; }
      mark(); const was = l.entry ? l.cell.slice() : null;
      l.state = 'carried'; l.hidden = false; m.carry = l; occ = null;
      if (was) closeUp(l, was);
      if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch);
      if (!st.flags.hooded) { st.flags.hooded = true; hint('{A} again: put it down', 2.6); }
    }
    function spell(m) {
      const f = m.face || [m.flip ? 1 : -1, 0], [c1, r1] = ahead(m, 1), [c2, r2] = f[0] ? ahead(m, 2) : [c1 + 1, r1], x = cellLetter(c1, r1), y = cellLetter(c2, r2);
      if (!x || !y || x.wall || y.wall || x.shut || y.shut) { say('...ba-la-la-- no. two letters.', m.id, 1.8); return; }
      mark();
      const e = x.entry; x.entry = y.entry; y.entry = e;
      settleAt(x, c2, r2, null); settleAt(y, c1, r1, null); x.z = y.z = 10; x.vz = y.vz = 60;
      if (window.WK_SOUND && !o.demo) WK_SOUND.wizard();
      m.unpoof = st.t + 0.9; entries();
    }
    function act() {
      if (st.as === 'malifex' && STEP) { const m = mal(); if (m) (m.cat ? spell : hood)(m); return; }
      if (st.as === 'malifex') {
        const m = mal(), u = st.cast.filter((x) => x.who === 'uniclone').sort((x, y) => Math.hypot(x.c - m.c, x.r - m.r) - Math.hypot(y.c - m.c, y.r - m.r))[0];
        // the book: both of them take it, one word each (copy, paste) – and follow exactly as told
        if (u) { for (const x of st.cast) if (x.who === 'uniclone') x.order = 'follow'; say('...follow.', 'malifex', 1.4); say('copy.', u.id, 1.6); const v = st.cast.find((x) => x.who === 'uniclone' && x !== u); if (v) say('paste.', v.id, 1.8); } return;
      }
      for (const e of p.exits || []) if (e.press && nearBox(st.h, e.cells, 6)) { if (exitOk(e)) { st.exit = e; st.h.gone = true; } else hint(e.wait || 'not yet'); return; }
      if (st.rings.some((R) => st.t - R.t0 < 0.4)) return;
      st.rings.push({ x: (st.h.c + 0.5) * 8, y: (st.h.r + 1) * 16 - 20, t0: st.t, reach: RING.reach, speed: RING.speed, hit: new Set(), bug: false });
      st.quacks = (st.quacks || 0) + 1;   // scenes can wait for the first quack (book/02-chapter-0.md, QUACK)
      if (window.WK_SOUND && !o.demo) WK_SOUND.quack();
    }
    function toggle() {
      if (!mal()) { if (CELLS) undo(); else hint('malifex isn\'t here yet'); return; }
      st.as = st.as === 'malifex' ? 'harold' : 'malifex'; st.h.moving = false;
      if (STEP) { const m = mal(); if (m) m.step = null; st.h.step = null; }
    }
    // ── letters
    function loosen(l, R, i) {
      // a quack at Bug's den sends what he hoarded home; a letter in his mouth comes only from a quack that meets him
      if (l.state === 'den') { giveBack(l); return; }
      if (l.state === 'carried' || l.state === 'flying') return;
      // (cells) only a built word comes apart; a lone letter hops where it stands, so the quack is seen to reach it
      if (CELLS) {
        if (l.state === 'word') unmake(l);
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
    // afloat: one cell every FLOW seconds, drawn in three steps between cells, bobbing a pixel
    const FLOW = 0.2;
    let claims = new Map(), claimT = -1;
    function stepAfloat(l, i) {
      const tx = (l.cell[0] + 0.5) * 8, ty = (l.cell[1] + 0.5) * 16, age = st.t - (l.s0 ?? -9);
      if (age < FLOW) { const a = STEP3[Math.min(2, Math.floor(age / (FLOW / 3)))]; l.x = tx + ((l.fx ?? tx) - tx) * a; l.y = ty + ((l.fy ?? ty) - ty) * a; l.z = 0; return false; }
      l.x = tx; l.y = ty; l.z = (st.t * 2 + i * 0.37) % 1 < 0.5 ? 1 : 0;
      const [c, r] = l.cell;
      // its stream is the one it went into (where two cross, it keeps to its own); out of the water, it's ashore
      if (l.si == null || !STREAMS[l.si]) l.si = streamAt(c, r);
      if (l.si < 0 || (streamAt(c, r) < 0 && !markOf(STREAMS[l.si], c, r))) { l.state = 'settled'; l.z = 0; l.si = null; occ = null; return true; }
      const S = STREAMS[l.si], O = occupancy(), [fx, fy] = S.f;
      if (claimT !== st.t) { claims = new Map(); claimT = st.t; }
      // its mark: the nearest free one of its letter, not already claimed this frame by a letter ahead of it
      let m = null, bd = 1e9;
      for (const x of S.marks) { if (x.ch !== l.ch || claims.has(x)) continue; const y = O.get(x.r * COLS + x.c); if (y && y !== l) continue; const d = Math.abs(x.c - c) + Math.abs(x.r - r); if (d < bd) { bd = d; m = x; } }
      // no mark for it here: it bobs a moment, then washes up on the bank Harold can reach
      if (!m) { if (age > 0.6) ashore(l); return false; }
      claims.set(m, l);
      if (m.c === c && m.r === r) { l.state = 'settled'; l.z = 0; l.si = null; occ = null; walkG = null; if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch); return true; }
      // any water will do on the way (where streams cross), and the cells of its own marks
      const go = (c2, r2) => { if ((streamAt(c2, r2) < 0 && !markOf(S, c2, r2)) || O.get(r2 * COLS + c2)) return false; l.fx = l.x; l.fy = l.y; l.cell = [c2, r2]; l.s0 = st.t; occ = null; return true; };
      // the water runs to the marks from both ends: along the stream towards their row, across it towards its own
      const along = (cc, rr) => cc * fx + rr * fy, across = (cc, rr) => cc * fy + rr * fx;
      const da = along(m.c, m.r) - along(c, r), dp = across(m.c, m.r) - across(c, r), sa = Math.sign(da), sp = Math.sign(dp);
      // far off, it keeps going along and steps across when it can; near, it steps across to its own column first. It
      // only enters the marks' row at its own mark, or where there's no mark (where two streams meet, a pool)
      const across1 = () => !!dp && go(c + sp * fy, r + sp * fx);
      const along1 = () => (Math.abs(da) > 1 || (Math.abs(da) === 1 && (!dp || !STREAMS.some((T) => markOf(T, c + sa * fx, r + sa * fy))))) && go(c + sa * fx, r + sa * fy);
      if (Math.abs(da) > 1 ? along1() || across1() : across1() || along1()) return false;
      if (!da && dp && (go(c + fx, r + fy) || go(c - fx, r - fy))) return false;          // in the marks' row, hemmed in: out of it a row to go round
      l.s0 = st.t - FLOW + 0.05;   // nothing to do: look again in a moment
      return false;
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
      if (!land(l, reachable())) { l.s0 = st.t; return; }
      if (!st.flags.ashore) { st.flags.ashore = true; hint('no place for the ' + l.ch + ' – the stream left it on the bank', 3); }
    }
    function stepLetter(l, i, dt, pushers) {
      if (l.state === 'carried') return false;
      if (l.state === 'afloat') return stepAfloat(l, i);
      if (l.state === 'settled' && STREAMS.length && inWater(l.cell[0], l.cell[1]) && !locked(l)) { l.state = 'afloat'; l.si = streamAt(l.cell[0], l.cell[1]); l.s0 = -9; return false; }   // (after an undo or a load)
      if (l.state === 'settled' && (l.z > 0 || l.vz > 0)) { l.vz -= 440 * dt; l.z = Math.max(0, l.z + l.vz * dt); if (l.z === 0) l.vz = 0; return false; }
      if (l.state === 'settling') {
        const s = st.t - l.s0, tx = (l.cell[0] + 0.5) * 8, ty = (l.cell[1] + 0.5) * 16;
        if (s >= 0.45) { l.state = 'settled'; l.x = tx; l.y = ty; occ = null; walkG = null; if (window.WK_SOUND && !o.demo) WK_SOUND.letter(l.ch); if (l.more > 0) { l.more--; railHop(l, l.ri + 1); } if (inWater(l.cell[0], l.cell[1]) && !locked(l)) { l.state = 'afloat'; l.si = streamAt(l.cell[0], l.cell[1]); l.s0 = st.t; l.fx = l.x; l.fy = l.y; } return true; }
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
      if (!l.still && st.t - l.touched > SETTLE && Math.hypot(l.vx, l.vy) < 16 && l.z === 0) settle(l);
      return false;
    }
    // ── words: settled letters that spell one in a row or a column become the thing (not when they are back home)
    function words2() {
      const O = occupancy();
      const crossed = (x, dir) => { const k = st.letters.indexOf(x); return st.becomes.some((b) => b.dir === dir && b.idx && b.idx.includes(k)); };
      for (const [K, def] of Object.entries(PL.WORDS)) {
        if (!def.settled) continue;
        for (const l of O.values()) {
          if (l.ch !== K[0] || !(l.state === 'settled' || (CELLS && l.state === 'word'))) continue;
          for (const dir of ['row', 'col']) {
            const ls = []; let ok = true;
            for (let j = 0; j < K.length && ok; j++) {
              const c = l.cell[0] + (dir === 'row' ? j : 0), r = l.cell[1] + (dir === 'col' ? j : 0), x = O.get(r * COLS + c);
              // (cells: a letter already in a word can be in a second one, across and down – but not two words the same way)
              if (K[j] === ' ') { if (x) ok = false; } else if (!x || x.ch !== K[j] || !(x.state === 'settled' || (CELLS && x.state === 'word' && !crossed(x, dir)))) ok = false; else ls.push(x);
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
      st.becomes.push({ text: K, at, dir, t: st.t, thing: sc.thing(K, at, dir), idx: ls.map((l) => st.letters.indexOf(l)), letters: ls.map((l) => ({ ch: l.ch, x: (l.cell[0] + 0.5) * 8, y: (l.cell[1] + 0.5) * 16 })) });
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
      const inp = input || (o.demo ? demoInput() : { x: 0, y: 0 });
      for (let k = 0; k < (p.events || []).length; k++) if (!st.fired.has(k) && st.t >= p.events[k].at) { st.fired.add(k); fire(p.events[k]); }
      // played as Malifex when he goes (hidden, pulled, walked off): Harold again – A gave orders from no one (and threw
      // with two uniclones there), and B couldn't switch back without him
      if (st.as === 'malifex' && !mal()) st.as = 'harold';
      if (STEP && mal()) {
        // (step, with Malifex there) B tapped switches who you are; B held undoes, and keeps undoing while held
        if (inp.b && !st.bWas) { st.b0 = st.t; st.bUndo = 0; }
        if (inp.b && st.t - st.b0 >= STEP_T.undo + st.bUndo * 0.35) { undo(); st.bUndo++; }
        if (!inp.b && st.bWas && !st.bUndo) toggle();
      } else if (inp.b && !st.bWas) toggle();
      if (inp.a && !st.aWas) act();
      if (inp.u && !st.uWas && CELLS) undo();
      st.aWas = !!inp.a; st.bWas = !!inp.b; st.uWas = !!inp.u;
      const M = mal(), who = st.as === 'malifex' && M ? M : st.h;
      if (!st.h.gone) move(who, inp.x || 0, inp.y || 0, dt);
      if (who !== st.h) st.h.moving = false;
      for (const a of st.cast) { perceived(a); if (a !== who) stepCast(a, dt); }
      // rings: everything they reach comes loose; Bug skids if one meets him head on
      for (const R of st.rings) {
        const front = Math.min((st.t - R.t0) * R.speed, R.reach); if ((st.t - R.t0) * R.speed > R.reach + 40) continue;
        st.letters.forEach((l, i) => { if (!R.hit.has(i) && Math.hypot(l.x - R.x, (l.y - R.y) * GR) <= front) { R.hit.add(i); loosen(l, R, i); } });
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
      if (settled) words2();
      // the digit: harold picks it up when he walks over it
      for (const l of st.letters) if (l.digit && l.state !== 'gone' && Math.abs(l.x - (st.h.c + 0.5) * 8) < 16 && Math.abs(l.y - (st.h.r + 0.5) * 16) < 12) { l.state = 'gone'; st.flags.digit = true; st.flags.solved = true; hint('the counter\'s ' + l.ch + ' – the way on is open'); }
      // (step) the letter in the hood rides above it; the cat, his spell cast, is himself again; tips by where you stand
      if (STEP) {
        const mm = mal();
        if (mm && mm.carry) { const l = mm.carry; l.x = (mm.c + 0.5) * 8; l.y = (mm.r + 0.5) * 16 - 18; l.z = 0; }
        if (mm && mm.unpoof && st.t >= mm.unpoof) { mm.unpoof = 0; mm.cat = false; mm.poofT = st.t; mm.blush = st.t + 1.6; if (window.WK_SOUND && !o.demo) WK_SOUND.poof(); say('...we don\'t talk about that.', mm.id, 2); }
        tips();
      }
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
    function state() {
      const t = st.t, h = st.h, ft = Math.floor(t * 12) / 12;
      const pos = (a) => ({ x: (a.c + 0.5) * 8, y: (a.r + 1) * 16 });
      const sayings = st.sayings.map((s) => { const a = s.who === 'harold' ? h : st.cast.find((x) => x.id === s.who || x.who === s.who); const P2 = a ? pos(a) : { x: 640, y: 360 }; return { text: s.text, x: P2.x, y: P2.y - (a && a.who === 'malifex' ? 128 : 72) }; });
      return {
        t, harold: { ...pos(h), c: h.c, r: h.r, feet: CELLS && st.as === 'harold' && !h.gone ? [footL(h.c), Math.round(h.r)] : null, flip: h.flip, moving: h.moving, vx: h.vx, vy: h.vy, gone: h.gone, pose: h.moving ? 'walk' : 'idle' },
        cast: st.cast.map((a) => ({ who: a.cat ? 'malicat' : a.who, id: a.id, ...pos(a), flip: a.flip, pose: a.cat ? 'idle' : a.blush > t ? 'blush' : a.pose, moving: a.moving, vx: a.vx, vy: a.vy, gone: a.gone, poofT: a.poofT, hold: a.hold, eats: a.eats })),
        letters: st.letters.map((l) => ({ ch: l.ch, x: l.x, y: l.y, z: l.z, ok: !!l.legible, state: l.state === 'carried' ? 'settled' : l.state, aim: !!(st.aim && st.aim.l === l && t - st.aim.t < 0.2), voice: l.voice, hidden: l.hidden, wall: l.wall, reveal: l.reveal, on: l.on, rail: l.rail, ri: l.ri,
          ang: l.state === 'loose' || l.state === 'pulled' ? Math.sin(ft * 6 + l.j * 1.7) * 0.32 * Math.min(1, Math.hypot(l.vx || 0, l.vy || 0) / 30 + (l.z > 0 ? 1 : 0.15)) : 0 })),
        marks: STREAMS.flatMap((S) => S.marks.filter((m) => !occupancy().get(m.r * COLS + m.c)).map((m) => ({ x: (m.c + 0.5) * 8, y: (m.r + 0.5) * 16 }))),
        rings: st.rings, becomes: st.becomes.map((b) => ({ ...b, age: t - b.t })), say: sayings, open: st.open, solved: !!st.flags.solved, as: st.as,
        hint: st.hintTill > t ? st.hint : null, outline: outline(), counter: st.counter, jam: st.jam, walkState: walkState(), exit: st.exit, flags: st.flags,
      };
    }
    reset();
    return { step, state, reset, get t() { return st.t; }, get exit() { return st.exit; }, clearExit() { st.exit = null; },
      // the world's hooks: is a cell walkable, fire an event now, take harold over from next door or hand him on
      walkable: (c, r) => walkable(Math.round(c), Math.round(r)), fire, say,
      // (the checks and the debug panel) can a letter be left at this cell – could it still be pushed into water from it
      live: (c, r) => live(c, r),
      /** the cells that count as Harold: [column, row, how many columns] */
      feet: () => [footL(st.h.c), Math.round(st.h.r), 2],
      // a save, a jump or the next area's seam may land him inside something solid (a rock's footprint): he goes to
      // the nearest cell he can stand on instead, so he's never stuck
      take(c, r, flip) { const [c2, r2] = openNear(c, r, true); st.h.c = c2; st.h.r = r2; st.h.flip = flip; st.h.gone = false; st.cross = null; },
      leave() { st.h.gone = true; st.h.moving = false; st.cross = null; },
      // what the area remembers when it's unloaded or saved: flags, open doors, every letter where it lies, the words
      // that became things, and the cast where they stand (lib/world.js keeps it on the area and in the save)
      snapshot() {
        return { flags: { ...st.flags }, open: [...st.open], quacks: st.quacks || 0,
          // only the letters that moved, so a save code stays short: [index, column, row, state, place on its track]
          letters: st.letters.filter((l) => !l.digit).map((l, k) => (l.cell[0] !== l.home[0] || l.cell[1] !== l.home[1] || l.state === 'word' || (l.rail && l.ri > 0)
            ? [k, l.cell[0], l.cell[1], l.state === 'den' || l.state === 'carried' || l.state === 'flying' ? 'settled' : l.state, l.rail ? l.ri : -1] : null)).filter(Boolean),
          becomes: st.becomes.map((b) => ({ text: b.text, at: b.at, dir: b.dir, letters: b.letters, idx: b.idx })),
          // the digit Bug dropped and Harold hasn't picked up yet: `dropped` alone, it would never come back
          digit: st.letters.filter((l) => l.digit && l.state !== 'gone').map((l) => [l.ch, Math.round(l.x), Math.round(l.y)])[0] || null,
          cast: st.cast.map((a) => ({ id: a.id, c: +a.c.toFixed(2), r: +a.r.toFixed(2), gone: !!a.gone, order: a.order || null, flip: !!a.flip, route: a.route || null, speed: a.speed || 0, loop: a.loop !== false, u: a.u || 0, cat: !!a.cat })),
          // (step) which line each letter is in, and whether it's still white on white
          ...(STEP ? { ent: st.letters.filter((l) => !l.digit).map((l) => [l.entry || 0, l.hidden ? 1 : 0]) } : {}) };
      },
      restore(m) {
        if (!m) return;
        Object.assign(st.flags, m.flags || {}); for (const id of m.open || []) st.open.add(id); st.quacks = m.quacks || 0;
        const base = st.letters.filter((l) => !l.digit);
        for (const [k, c, r, state, ri] of m.letters || []) {
          const l = base[k]; if (!l) continue;
          // a loose letter is put down where it lay, settled; one still in the air lands
          l.cell = [c, r]; l.x = (c + 0.5) * 8; l.y = (r + 0.5) * 16; l.z = 0; l.vx = l.vy = l.vz = 0;
          l.state = state === 'loose' || state === 'settling' ? 'settled' : state; if (l.rail && ri >= 0) l.ri = ri;
        }
        for (const b of m.becomes || []) st.becomes.push({ ...b, t: -99, thing: sc.thing(b.text, b.at, b.dir) });
        if (m.digit && !st.letters.some((l) => l.digit)) st.letters.push(digitAt(...m.digit));
        for (const s0 of m.cast || []) { const a = st.cast.find((x) => x.id === s0.id); if (a) Object.assign(a, { c: s0.c, r: s0.r, gone: s0.gone, order: s0.order || undefined, flip: s0.flip, route: s0.route, speed: s0.speed, loop: s0.loop, u: s0.u, cat: false }); }   // (Bug keeps running his loop)
        for (const s2 of slots) s2.by = st.letters.find((l) => l.state === 'settled' && l.cell[0] === s2.c && l.cell[1] === s2.r && l.ch === s2.ch) || null;
        if (STEP && Array.isArray(m.ent)) { base.forEach((l, k) => { const v = m.ent[k]; if (Array.isArray(v)) { l.entry = v[0] || null; l.hidden = !!v[1]; } }); entries(); }
        occ = null; walkG = null;
      },
      get cross() { return st.cross; }, get here() { return !st.h.gone; },
      set demo(v) { o.demo = v; }, get demo() { return o.demo; }, loop: demo.loop || 8, enterAt(c, r, flip) { st.h.c = c; st.h.r = r; st.h.flip = flip; }, st: () => st };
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

  window.WK_ROOM = { sim, attach, card, bench, job, run, SPEED, RING };
})();
