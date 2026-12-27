// live-market.js – the market round the square (places/market-*.json, /webkeeper/market/): the other four screens of Click here.
// The walk and why: design/couch-games/CLICK-HERE.md. The crowd itself, its word and the square are in lib/live-crowd.js, which
// calls what is returned here (MK there). All px are the market's: the square lies at 0 to 1280, the lane before it, the pop-up
// yard, the canal and the last page after it.
//
// Two ways for a pointer to know where it belongs, both of which come to rest:
//   a seat   given out once, when what the crowd follows has stopped (seat() in live-crowd.js)
//   a pose   its place in a figure – round the window, in the arrow, in the bridge, at the house: a.pose = { x, y, a, … }
(function () {
  const { P, hash } = Webkeeper, { tints, letters, tone, clamp, GR, REACH } = WK_LIVE, TAU = Math.PI * 2, LATE = 41;
  const LANE = -1280, YARD = 1280, CANAL = 2560, PAGE = 3840, END = 5120;
  // the ground one can walk on, west to east: [from, to, its back edge, its front edge]. Between two of them lies the way
  const BANDS = [[-1280, 150, 226, 434], [150, 312, 418, 446], [312, 968, 226, 434], [968, 1104, 418, 446], [1104, 1304, 368, 440], [1304, 3120, 226, 434], [3120, 3240, 366, 404], [3240, END, 226, 434]];
  const WET = BANDS[6], bandAt = (x) => BANDS.findIndex((b) => x < b[1]) < 0 ? BANDS.length - 1 : BANDS.findIndex((b) => x < b[1]);
  const PENTA = [0, 2, 4, 7, 9], note = (k, base = 220) => base * 2 ** ((PENTA[((k % 5) + 5) % 5] + 12 * Math.floor(k / 5)) / 12);
  const SKIN = { won: tints([['ink', 'phosphor', 0.3], ['ink', 'phosphor', 0.62], ['phosphor', 'beige', 0.25]], 14), wet: tints(['ink', 'ocean', 'tealHi'], 14), duck: tints([['ink', 'yellowDim', 0.4], 'yellowDim', 'yellow'], 14) };

  window.WK_MARKET = (C) => {
    const { A, N, main, dist, T_, sway, b } = C, D = (x, y) => dist(x, y, C.H.x, C.H.y);
    let V = [0, 0, 1280, 720], jobs = [], lead = 0, lean = 0, low = 0, lastX = null, T = 0, hm = false, stillFor = 0, bed = 0, ticked = -9, struck = [];
    const inView = (x, w = 80) => x > V[0] - w && x < V[2] + w;
    const later = (s, f) => jobs.push({ at: T + s, f });
    const release = (a, wait = 0) => { a.pose = null; a.held = false; a.rest = false; a.wake = T + wait; };
    const regroup = () => { main.moved = 1; main.still = 0; };
    const tick = (v = 0.012) => { if (T - ticked < 0.045) return; ticked = T; tone('square', 1500, 900, 0.014, v); };
    const solved = (base = 220) => [0, 2, 4, 5, 7].forEach((k, i) => tone('triangle', note(k, base), note(k, base), 0.9, 0.09, i * 0.09, 0.01));

    // ── the lane: WHERE, and the twenty-two who don't know
    const SIGN = { x: -981, y: 326 }, SONG = -640;
    const L = {
      word: C.newWord(-970, 329, [-1268, -440, 226, 430]), moved: 0, still: 0, lost: true, done: false, n: 0,
      goal: () => ({ x: L.word.x, y: L.word.y }),
      free: (g) => (L.lost ? SPOTS.map((s) => ({ ...s })) : C.seats(g.x, g.y, C.H.x, C.H.y, false, (x, y) => x > -1266 && x < -150 && y > 226 && y < 434 && dist(x, y, SIGN.x, SIGN.y) > 13)),
      // at the stall that sells songs everyone who arrives is one note of one
      arrive(a) { if (Math.abs(L.word.x - SONG) < 118 && L.word.y < 318 && !L.lost) sing(a); else tick(); },
    };
    const TUNE = [0, 2, 3, 5, 3, 2, 4, 3, 2, 0, 1, 2, 5, 7, 6, 5, 3, 4, 5, 3, 2, 0]; let sung = 0, sungAt = -9;
    function sing(a) { if (T - sungAt > 2.5) sung = 0; const wait = Math.max(0, sungAt + 0.13 - T); sungAt = T + wait; const f = note(TUNE[sung++ % TUNE.length], 330); tone('square', f, f, 0.16, 0.035, wait); tone('triangle', f, f, 0.4, 0.07, wait); later(wait, () => { a.vz = 62; a.clicked = T; }); }
    const SPOTS = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const x = -1118 + i * 118 + (j % 2) * 52 + (hash(i, j, 41) - 0.5) * 30, y = 244 + j * 42 + (hash(i, j, 42) - 0.5) * 14; if (dist(x, y, -970, 322) < 78 || dist(x, y, -1148, 384) < 40) continue; SPOTS.push({ x, y, d: 0 }); }
    const W = { x: -1024, y: 329, z: 24, vx: 0, vy: 0, vz: 0, a: -0.16, up: true };
    A.forEach((a) => { if (a.i < 38) return; a.crew = L; const s = SPOTS[(a.i - 38) % SPOTS.length]; a.x = a.sx = s.x; a.y = a.sy = s.y; a.a = facing(a); a.rest = true; });
    function facing(a) { return hash(Math.round(a.sx), Math.round(a.sy), 43) * TAU - Math.PI; }
    function lane(dt) {
      const w = L.word; C.slide(dt, w, L);
      if (W.fall) { W.vz -= 420 * dt; W.z = Math.max(0, W.z + W.vz * dt); W.x += W.vx * dt; W.y += W.vy * dt; W.a += (-0.3 - W.a) * Math.min(1, dt * 6); W.x = clamp(W.x, -1262, -140); if (W.z === 0) { W.vx *= Math.exp(-6 * dt); W.vy *= Math.exp(-6 * dt); if (Math.abs(W.vx) < 1) W.fall = false; if (!W.landed) { W.landed = true; C.thud(0.7); } } }
      if (W.snap) { const k = 1 - Math.exp(-14 * dt); w.x += (W.x + 54 - w.x) * k; w.y += (W.y - w.y) * k; W.a += (-0.12 - W.a) * k; if (Math.abs(W.x + 54 - w.x) < 0.3) W.snap = false; }
      if (L.moved) {
        L.still = Math.hypot(w.vx, w.vy) > 6 || w.hop ? 0 : L.still + dt;
        if (L.still > 0.12) {
          L.moved = 0;
          // it has come to lie against the W: WHERE again, and nobody knows
          if (!L.lost && !W.fall && Math.hypot(w.x - W.x - 54, (w.y - W.y) * GR) < 46) { L.lost = true; W.snap = true; tone('triangle', 330, 311, 0.5, 0.09); tone('triangle', 262, 247, 0.7, 0.08, 0.14); }
          C.seat(L); for (const a of A) if (a.crew === L) { a.rest = false; a.wake = T + a.u * 0.4; }
        }
      }
      // on to the square: they are there before him, as they always were
      if (!L.done && C.H.x > -150) { L.done = true; for (const a of A) if (a.crew) { a.crew = null; a.rest = false; a.wake = T + a.u * 0.5; } C.seat(main); }
    }
    function quackLane(q) {
      const w = L.word, d = dist(w.x, w.y, q.x, q.y); if (d > REACH) return;
      later(Math.min(0.9, d / 208), () => {
        const joined = L.lost; L.lost = false; W.snap = false; C.knock(q, w, L); if (!joined) return;
        W.fall = true; W.landed = W.z <= 0; W.vz = W.up ? 40 : 70; W.vx = W.up ? -34 : -46; W.vy = W.up ? 26 : 8; W.up = false; tone('square', 520, 260, 0.09, 0.05);
      });
    }

    // ── the yard: a flat window, and sixty who can lift it with a duck on it
    const win = { x: 1400, y: 404, w: 172, h: 76, z: 0, on: false, up: 0, toss: 0, vz: 0, n: 0, dip: 0, vd: 0, flap: -9 }, RING = [];
    for (let i = 0; i < 28; i++) { const u = (i / 28) * 2 * (win.w + win.h), [x, y] = u < win.w ? [u - win.w / 2, -win.h / 2] : u < win.w + win.h ? [win.w / 2, u - win.w - win.h / 2] : u < 2 * win.w + win.h ? [win.w * 1.5 + win.h - u, win.h / 2] : [-win.w / 2, win.w * 2 + win.h * 1.5 - u]; RING.push({ x: x * 1.05, y: y * 1.06, near: true }); }
    for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; RING.push({ x: Math.cos(a) * (132 + (i % 2) * 26), y: Math.sin(a) * (62 + (i % 2) * 15) }); }
    const pop = (x, y, w, h, name, more) => ({ x, y, w, h, name, more, t: -1, born: -9 }), POPS = [pop(1800, 322, 108, 82, 'FREE', 0), pop(2150, 316, 136, 106, 'WIN', 2)];
    let hat = -1, cleared = false;
    const onWin = (x, y) => Math.abs(x - win.x) < win.w / 2 + 4 && Math.abs(y - 4 - win.y) < win.h / 2 + 3;
    const lifted = () => (win.on ? win.z + win.dip : 0) + win.toss;
    function yard(dt) {
      const h = C.H, aboard = onWin(h.x, h.y);
      if (!win.on && C.follow && aboard && win.toss <= 0 && !bridge.on) {
        win.on = true; win.n = 0; const free = RING.map((r, i) => ({ ...r, i }));
        for (const a of [...A].sort((p, q) => dist(p.x, p.y, win.x, win.y) - dist(q.x, q.y, win.x, win.y))) { let k = 0, bd = 1e9; free.forEach((r, i) => { const d = dist(a.x, a.y, win.x + r.x, win.y + r.y) + (r.near ? 0 : 60); if (d < bd) { bd = d; k = i; } }); const r = free.splice(k, 1)[0]; a.pose = { r, x: 0, y: 0, tight: r.near ? 16 : 5 + 3 * a.u, near: r.near }; a.held = a.rest = false; a.wake = T + a.u * 0.25; }
      }
      if (win.on) {
        const got = A.filter((a) => a.pose && a.pose.near && a.held).length; if (got >= 24 && !win.up) { win.up = 1; tone('sine', 90, 180, 0.35, 0.16); for (const a of A) if (a.pose && a.pose.near) a.clicked = T; }
        win.z += ((win.up ? 12 : 0) - win.z) * (1 - Math.exp(-7 * dt));
        if (win.up) { win.x = clamp(clamp(win.x, h.x - 46, h.x + 46), 1400, 2400); win.y = clamp(clamp(win.y, h.y - 20, h.y + 8), 292, 404); }
        for (const a of A) if (a.pose && a.pose.r) { a.pose.x = clamp(win.x + a.pose.r.x, 1112, 3090); a.pose.y = clamp(win.y + a.pose.r.y, a.pose.x < 1312 ? 372 : 228, 446); a.pose.a = Math.atan2(win.x - a.pose.x, -(win.y - a.pose.y) * GR); }
        if (win.toss > 0 || win.vz > 0) {
          win.vz -= 520 * dt; win.toss += win.vz * dt;
          if (win.toss <= 0) { win.toss = 0; win.vz = 0; if (aboard) { win.vd = -70; C.thud(1.1); for (const a of A) if (a.pose && a.pose.near) a.vz = 26; } }
        }
        win.vd += (-160 * win.dip - 16 * win.vd) * dt; win.dip = clamp(win.dip + win.vd * dt, -9, 9);
        if (!aboard && win.toss <= 0) { win.on = false; win.up = 0; win.n = 0; for (const a of A) if (a.pose && a.pose.r) release(a, a.u * 0.3); regroup(); }
      } else { win.z *= Math.exp(-7 * dt); if (win.z < 0.1) win.z = 0; if (win.toss > 0) { win.vz -= 520 * dt; win.toss = Math.max(0, win.toss + win.vz * dt); if (!win.toss) win.vz = 0; } }
      // his beak, up there, clicks what it meets
      if (win.toss > 4) for (const p of POPS) if (p.t < 0 && T - p.born > 0.35 && h.y > p.y - 8 && Math.hypot(h.x - (p.x + p.w / 2 - 12), h.y - lifted() - 20 - (p.y - p.h + 10)) < 42) close(p);
    }
    function close(p) {
      p.t = T; tone('square', 1400, 1000, 0.03, 0.09); [0, 1, 2, 3].forEach((i) => tone('square', 700 - i * 110, 640 - i * 110, 0.05, 0.05, 0.06 + i * 0.08));
      if (p.name === 'FREE' && hat < 0) hat = T + 0.25;
      if (p.more) later(0.5, () => { for (const s of [-1, 1]) { const x = p.x + s * 74, q = pop(Math.abs(C.H.x - x) < 64 ? x + s * 70 : x, p.y + 6, 92, 74, 'WIN', 0); q.born = T; POPS.push(q); } tone('square', 420, 840, 0.09, 0.06); tone('square', 420, 840, 0.09, 0.06, 0.13); });
      else if (!cleared && POPS.length > 2 && POPS.every((q) => q.t >= 0)) { cleared = true; later(0.5, () => { solved(); for (const a of A) a.vz = 50 + 40 * a.u; }); }
    }
    function quackYard() {
      if (win.on && win.up && win.z > 9 && win.toss <= 0) { win.n = Math.min(2, win.n + 1); win.vz = Math.sqrt(2 * 520 * [0, 62, 130][win.n]); win.toss = 0.01; win.vd = 60; for (const a of A) if (a.pose && a.pose.r) a.vz = 70 + 30 * a.u; tone('sine', 140, 420 + 120 * win.n, 0.3, 0.2); }
      else if (!win.on && D(win.x, win.y) < 150) { win.flap = T; tone('triangle', 210, 170, 0.12, 0.06); }
    }

    // ── the canal: the T of THERE, and a bridge of friends
    const FAR = { x: 3302, y: 338 }, HX = 3308, TT = { x: 3254, y: 341, z: 24, a: 0.34, st: 0, t: 0, vx: 0, vz: 0 }, bridge = { on: false, ready: false, up: null, s: 1, slots: [], at: -1, off: 0 };
    for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) bridge.slots.push({ x: 3133 + c * 24, y: 370 + r * 10.5 });
    const ARROW = []; for (let c = 0; c < 5; c++) for (let r = -c; r <= c; r++) ARROW.push([-c * 21, r * 15.5]); for (let c = 0; ARROW.length < N; c++) for (const r of [-1, 0, 1]) ARROW.push([-(c + 5) * 22, r * 15.5]);
    let arrow = false, over = false;
    const side = (x) => (x < 3180 ? -1 : 1), overWater = (x) => x > WET[0] - 4 && x < WET[1] + 4;
    function canal(dt) {
      const h = C.H; over = overWater(h.x);
      if (TT.st === 1) { TT.vz -= 420 * dt; TT.z += TT.vz * dt; TT.x += TT.vx * dt; TT.y += 6 * dt; TT.a += dt * 1.6; if (TT.z <= -4) { TT.st = 2; TT.t = T; TT.z = 0; tone('sine', 300, 70, 0.4, 0.2); tone('sine', 700, 300, 0.12, 0.06, 0.05); } }
      // nobody can go over: they show him the letter that is wrong there
      if (C.follow && !TT.st && !arrow && h.x > 2830 && stillFor > 0.45 && !win.on) { arrow = true; const free = ARROW.map(([x, y]) => ({ x: 3096 + x, y: 340 + y })); for (const a of [...A].sort((p, q) => q.x - p.x)) { let k = 0, bd = 1e9; free.forEach((s, i) => { const d = dist(a.x, a.y, s.x, s.y); if (d < bd) { bd = d; k = i; } }); const s = free.splice(k, 1)[0]; a.pose = { ...s, a: Math.PI / 2, cap: 170 }; a.held = a.rest = false; a.wake = T + a.u * 0.3; } }
      if (arrow && (h.x < 2700 || (TT.st === 2 && T - TT.t > 0.5))) { arrow = false; for (const a of A) release(a, a.u * 0.3); regroup(); }
      if (TT.st < 2 || T - TT.t < 0.7 || !C.follow || win.on || arrow) return;
      const s = over ? 0 : side(h.x), apart = s && A.some((a) => !a.pose && !overWater(a.x) && side(a.x) !== s), near = h.x > WET[0] - 125 && h.x < WET[1] + 125, want = near || over || apart;
      if (want) bridge.off = 0; else bridge.off += dt;
      if (want && !bridge.on) {
        bridge.on = true; bridge.ready = false; const from = A.filter((a) => side(a.x) < 0).length > N / 2 ? -1 : 1, crew = [...A].filter((a) => !a.pose && a.i !== LATE).sort((p, q) => dist(p.x, p.y, 3180, 386) - dist(q.x, q.y, 3180, 386)).slice(0, 19); crew.push(A[LATE]);
        // the far planks first, the last one at his feet
        const slots = [...bridge.slots].sort((p, q) => (from < 0 ? q.x - p.x : p.x - q.x)); crew.forEach((a, i) => { a.pose = { ...slots[i], a: Math.PI / 2, free: true, plank: i, cap: 230 }; a.held = a.rest = false; a.wake = T + 0.25 + i * 0.05; });
      }
      if (bridge.up) {
        const x = bridge.up[0].pose.x; if (!A.some((a) => !a.pose && overWater(a.x) && (a.x - x) * bridge.s < 10)) while (bridge.up.length && Math.abs(bridge.up[0].pose.x - x) < 6) release(bridge.up.shift());
        if (!bridge.up.length) { bridge.up = null; bridge.on = false; regroup(); }
      } else if (bridge.on) {
        const crew = A.filter((a) => a.pose && a.pose.plank != null); const all = crew.length === 20 && crew.every((a) => a.held);
        if (all && !bridge.ready) { bridge.ready = true; solved(165); }
        if (!want && bridge.ready && bridge.off > 0.3 && !A.some((a) => !a.pose && overWater(a.x))) { bridge.ready = false; bridge.up = crew.sort((p, q) => (p.x - q.x) * s); bridge.s = s; regroup(); }
        // each back gives a little, and has its own note
        let k = -1, bd = 26; if (over) for (const a of crew) { const d = Math.hypot(a.x - h.x, (a.y - h.y + 6) * 1.2); if (d < bd) { bd = d; k = a.pose.plank; } }
        for (const a of crew) { const to = over && Math.abs(a.x - h.x) < 22 ? 2.5 : 0; a.sink = (a.sink || 0) + (to - (a.sink || 0)) * Math.min(1, dt * 9); }
        const col = k < 0 ? -1 : Math.floor(k / 4); if (col !== bridge.at && col >= 0) { const f = note(col + 2, 262); tone('triangle', f, f, 0.5, 0.11); tone('square', f * 2, f * 2, 0.05, 0.02); } bridge.at = col;
      }
    }

    // ── the last page: NOWHERE, and a house nobody ever came to
    const NW = { x: PAGE + 226, y: 322, open: -1, gap: 0 }, EDGE = PAGE + 122, HOUSE = { x: PAGE + 760, y: 240, w: 190 }, home = { n: 0, shown: 0, next: 0, line: null, lit: 0, nod: -9, nodAt: null, full: -1 };
    const HOME = []; for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) HOME.push({ x: HOUSE.x + s * (62 + i * 25 + (j % 2) * 12), y: 282 + j * 19 + (hash(i, j, 44 + s) - 0.5) * 4 });
    HOME.sort((p, q) => p.y - q.y || Math.abs(p.x - HOUSE.x) - Math.abs(q.x - HOUSE.x));
    const atHome = () => home.n > 0 && C.H.x > PAGE + 400;
    function page(dt) {
      const h = C.H; if (NW.open >= 0) { NW.gap += (24 - NW.gap) * (1 - Math.exp(-9 * dt)); home.lit += (1 - home.lit) * (1 - Math.exp(-0.9 * dt)); }
      home.shown += clamp(home.n - home.shown, 0, dt * 6); if (Math.abs(home.n - home.shown) < 0.004) home.shown = home.n;
      if (!home.n) return;
      const here = atHome();
      if (!here) { let any = false; for (const a of A) if (a.pose && a.pose.home) { any = true; release(a, a.u * 0.4); } if (any) regroup(); home.line = null; return; }
      if (!home.line) {
        // those already counted go back to their places, the others wait their turn
        home.line = A.filter((a) => !a.been).sort((p, q) => (p.i === LATE) - (q.i === LATE) || dist(p.x, p.y, HOUSE.x, HOUSE.y) - dist(q.x, q.y, HOUSE.x, HOUSE.y)); home.next = T + 0.9;
      }
      for (const a of A) if (a.been && !a.pose) { a.pose = { ...a.been, home: true }; a.held = a.rest = false; a.wake = T + a.u * 0.4; }
      if (home.line.length && T > home.next && A.filter((a) => a.pose && a.pose.door).length < 9) { const a = home.line[0]; if (!a.pose && side(a.x) > 0) { home.line.shift(); home.next = T + (home.line.length === 0 ? 0.2 : home.line.length === 1 ? 0.9 : 0.17); a.pose = { x: HOUSE.x, y: HOUSE.y + 14, home: true, door: true, cap: 215 }; a.held = a.rest = false; a.wake = T; } else home.line.push(home.line.shift()); }   // (one of them is still a plank: the next, then)
      for (const a of A) if (a.pose && a.pose.door && dist(a.x, a.y, a.pose.x, a.pose.y) < 20) {
        a.been = HOME[A.filter((q) => q.been).length]; a.pose = { ...a.been, home: true, cap: 215 }; a.held = a.rest = false; a.vz = 46; a.clicked = T; home.n++; const k = home.n - 2, f = note((k % 10) + 5 * Math.floor(k / 20), 196); tone('triangle', f, f, 0.3, 0.05); tick(0.02);
        if ((home.n - 1) % 10 === 0) tone('sine', note((home.n - 1) / 10, 98), note((home.n - 1) / 10, 98), 1.6, 0.16, 0, 0.02);
        if (home.n === N + 1) { home.full = T; later(0.5, () => solved(131)); }
      }
      for (const a of A) if (a.pose && a.pose.home && !a.pose.door) a.pose.a = h.x > PAGE + 1000 ? Math.atan2(h.x - a.x, -(h.y - a.y)) : Math.atan2(HOUSE.x - a.x, -(HOUSE.y - 90 - a.y));
    }
    function quackPage(q) {
      if (NW.open < 0 && dist(NW.x, NW.y, q.x, q.y) < REACH) { later(dist(NW.x, NW.y, q.x, q.y) / 208, () => { if (NW.open >= 0) return; NW.open = T; C.thud(0.9); solved(196); regroup(); for (const a of A) if (!a.pose) { a.rest = false; a.wake = T + 0.35 + a.u * 0.7; } }); return; }
      const d = dist(HOUSE.x, HOUSE.y + 80, q.x, q.y); if (d > REACH) return;
      if (NW.open < 0) { home.nod = T; home.nodAt = q; tone('triangle', 147, 139, 0.3, 0.07); }   // (its letters nod; nobody else dares to come yet)
      else if (!home.n) later(d / 208, () => { if (home.n) return; home.n = 1; tone('sine', 98, 98, 2.2, 0.24, 0, 0.02); tone('triangle', 196, 196, 1.4, 0.08, 0.02, 0.02); });
      else { home.nod = T; home.nodAt = q; }
    }

    // ── the way: a pointer never runs through a stall. From one piece of ground to the next it goes by the opening between them
    function way(a, gx, gy) {
      if (!C.follow) gx = a.crew ? clamp(gx, -1268, -150) : clamp(gx, 306, 974);
      else { gx = clamp(gx, -1262, limit()); if (!a.pose) { const s = over ? side(a.x) : side(C.H.x); if (over || gx > WET[0] - 14 && gx < WET[1] + 14 || side(gx) !== s) gx = s < 0 ? Math.min(gx, WET[0] - 16) : Math.max(gx, WET[1] + 16); } }
      if (C.follow && !a.pose && a.x > YARD && a.x < CANAL) for (const p of POPS) if (p.t < 0 && Math.abs(a.x - p.x) < p.w / 2 + 60 && (a.y - p.y) * (gy - p.y) < 0) { const u = (p.y - a.y) / (gy - a.y), x = a.x + (gx - a.x) * u; if (Math.abs(x - p.x) < p.w / 2 + 8) return { x: p.x + (a.x < p.x ? -1 : 1) * (p.w / 2 + 14), y: p.y + Math.sign(gy - p.y) * 3, left: Math.hypot(gx - a.x, gy - a.y) / 2 }; }
      if (a.x > PAGE && Math.abs(a.x - HOUSE.x) < 122) gy = Math.max(gy, HOUSE.y + 16);
      const i = bandAt(a.x), j = bandAt(gx), B = BANDS[i]; if (i === j || (Math.abs(gx - a.x) < 24 && B !== WET && BANDS[j] !== WET && a.y > BANDS[j][2] - 4 && a.y < BANDS[j][3] + 4)) return { x: gx, y: a.pose ? gy : clamp(gy, BANDS[j][2] - 2, BANDS[j][3] + 2), left: 0 };
      const s = Math.sign(j - i), next = BANDS[i + s], edge = s > 0 ? B[1] : B[0], y0 = Math.max(B[2], next[2]) + 3, y1 = Math.min(B[3], next[3]) - 3, y = clamp(a.y, y0, y1), far = Math.abs(gx - a.x);
      // the bridge isn't there yet: they wait on the bank
      if (next === WET && !bridge.ready) return { x: edge - s * (16 + 40 * a.u), y: clamp(gy, B[2], B[3]), left: 0 };
      const slack = a.thru ? 10 : 1; a.thru = a.y >= y0 - slack && a.y <= y1 + slack;   // (once in the opening, on through it)
      return !a.thru ? { x: edge - s * 16, y, left: Math.min(far, 200) } : { x: edge + s * 12, y, left: Math.min(far, 200) };
    }
    const limit = () => (!TT.st || TT.st < 2 ? WET[0] - 14 : NW.open < 0 ? EDGE : END - 24);
    function stand(x, y) {
      const i = bandAt(x), B = BANDS[i]; if (x < -1262 || B === WET || y < B[2] || y > B[3] || x > limit() || (x > WET[0] - 14 && x < WET[1] + 14)) return false;
      if (side(x) !== side(C.H.x)) return false; if (Math.abs(x - win.x) < win.w / 2 + 14 && Math.abs(y - win.y) < win.h / 2 + 8) return false;
      for (const p of MK.posts) if (dist(x, y, p[0], p[1]) < 15) return false; for (const p of POPS) if (p.t < 0 && Math.abs(x - p.x) < p.w / 2 + 10 && Math.abs(y - p.y) < 13) return false;
      return !(Math.abs(x - HOUSE.x) < 118 && y < HOUSE.y + 14);
    }

    function step(dt, env) {
      T = C.T; const h = env.harold; hm = h.moving; stillFor = hm ? 0 : stillFor + dt; const due = jobs.filter((j) => j.at <= T); jobs = jobs.filter((j) => j.at > T); for (const j of due) j.f();
      lane(dt); yard(dt); canal(dt); page(dt); height(dt);
      if (h.x > END - 26 && !MK.out) { MK.out = true; window.dispatchEvent(new Event('wk-market-out')); }
      if (h.x < END - 60) MK.out = false;
      // underneath: far clicks, like the first drops on a roof, and a low chord that comes and goes. At 999,999 there is nothing
      if (T > bed && !C.quiet) { const k = Math.floor(T * 40), quietPage = h.x > PAGE + 100; bed = T + (quietPage ? 0.7 : 0.16) + hash(k, 1, 45) * (quietPage ? 1.4 : 0.42); tone('square', 1700 + hash(k, 2, 45) * 1500, 1200, 0.01, 0.0035 + 0.004 * hash(k, 3, 45)); if (hash(k, 4, 45) < 0.07) for (const f of quietPage ? [98, 147] : [73.4, 110, 164.8]) tone('sine', f, f, 5, 0.02, 0, 2); }
    }

    // ── drawing
    const LIGHTS = { '-1': [[-1120, 230], [-900, 250], [-640, 226], [-420, 260], [-160, 240], [-760, 420], [-250, 420]], 0: [[60, 330], [1180, 400]], 1: [[1440, 380], [1620, 230], [1860, 250], [2100, 230], [2360, 250], [1960, 420], [2480, 400]], 2: [[2640, 240], [2880, 250], [3080, 330], [3290, 330], [3480, 240], [3700, 270]], 3: [] };
    const STONE = {}; for (const at of [-1, 0, 1, 2, 3]) {
      const out = (STONE[at] = []), ox = at * 1280;
      const lights = Object.values(LIGHTS).flat(); for (let j = 0; j < 30; j++) for (let n = Math.ceil((ox - 6) / 11); 6 + n * 11 < ox + 1280; n++) {
        const i = n - at * 116, x = 6 + n * 11 + (j % 2) * 5.5, y = 168 + j * 11; if (at === 0 && x > 222 && x < 1088) continue; if (x > WET[0] - 6 && x < WET[1] + 6) continue;
        let l = 0.16; for (const [p, q] of lights) l += 0.5 * Math.max(0, 1 - dist(x, y, p, q) / 210);
        const mix = (hash(i + at * 131, j, 3) - 0.5) * 0.16, far = clamp((x - PAGE) / 260, 0, 1), dim = far ? 1 - 0.45 * far : 1, hearth = at === 3 ? 0.55 * Math.max(0, 1 - dist(x, y, HOUSE.x, HOUSE.y + 30) / 330) : 0;
        if (far > 0.9 && hash(i, j, 46) < 0.22) continue;   // (out here some stones are missing)
        out.push({ x, y, ch: 'nuoc'[Math.floor(hash(i + at * 131, j, 2) * 4)], l: clamp(l * dim * (y > 448 ? 0.6 : 1) + mix * (at === 3 ? 0.6 : 1), 0.03, 1), warm: hearth });
      }
    }
    function ground(W2, v, at) {
      V = v; const put = shift(letters(W2), at);
      for (const s of STONE[at]) {
        if (s.x < v[0] - 10 || s.x > v[2] + 10 || s.y > v[3] + 10) continue; let z = 0;
        for (const R of C.rings) { const q = dist(s.x, s.y, R.x, R.y), f = (T - R.t) * 208; if (q < REACH && Math.abs(q - f) < 30) z += 6 * (1 - Math.abs(q - f) / 30) * (1 - (q / REACH) * 0.5); }
        put(s.ch, b(T_.stone, s.l + s.warm * (0.45 + 0.55 * home.lit) + z * 0.05), s.x, s.y - z, 14);
      }
      if (at === 2 && inView(3180, 120)) water(put);
      if (at === 1 && !win.on && win.z === 0) flat(put);
      put.done();
    }
    function water(put) {
      const x0 = WET[0], x1 = WET[1]; put.block(P.ink, x0 - 2, 108, x1 - x0 + 4, 640);
      for (let j = 0; j < 44; j++) { const y = 128 + j * 13.5; for (let i = 0; i < 4; i++) { if (hash(i, j, 47) < 0.55) continue; const x = x0 + 14 + i * 29 + hash(i, j, 48) * 12 + Math.sin(T * 0.5 + j * 0.9 + i) * 3, red = Math.abs(y - 176) < 60 && hash(j, i, 49) < 0.5; put(hash(i, j, 50) < 0.6 ? '-' : '_', red ? b(T_.red, 0.34) : b(SKIN.wet, 0.4 + 0.18 * hash(j, i, 51)), x, y, 15); } }
      for (let y = 214; y < 700; y += 11) for (const [x, k] of [[x0 - 4, 0.55], [x1 + 4, 0.8]]) { put.block(P.ink, x - 5, y - 6, 10, 12); put('H', b(T_.wood, k), x, y, 14); }
    }
    // the window, lying down or held up: a sheet with a title bar, seen from the front and a little above
    function flat(put) {
      const { x, y, w, h } = win, z = win.z + (win.on ? win.dip : 0), f = T - win.flap < 0.5 ? Math.sin((T - win.flap) * 25) * 3 * (1 - (T - win.flap) * 2) : 0, x0 = x - w / 2, y0 = y - h / 2 - z;
      if (z > 1) put.block(P.ink, x0 + 6, y - h / 2 + 8, w, h);
      put.block(P.ink, x0 - 3, y0 - 5, w + 6, h + 11); put.block(P.beigeDim, x0, y0 - 1, w, 2);
      for (let c = 0; c * 8.4 < w; c++) { const cx = x0 + 4 + c * 8.4, k = c * 8.4 > w - 26 ? f : 0; put('=', b(T_.red, 0.8), cx, y0 + 4 - k, 14); put('=', b(T_.red, 0.55), cx, y0 + 11 - k, 14); put('=', b(T_.bone, 0.85), cx, y0 + h - 1, 15); for (let r = 0; r < 4; r++) put('.', b(T_.bone, 0.42), cx, y0 + 21 + r * 12, 14); }
      for (let r = 0; r * 9 < h; r++) for (const q of [x0, x0 + w]) put('|', b(T_.bone, 0.8), q, y0 + 3 + r * 9, 15);
      put.block(P.ink, x0 + 6, y0 + 1, 56, 14); [...'HELLO'].forEach((c, i) => put(c, b(T_.bone, 1), x0 + 14 + i * 9.5, y0 + 7, 17));
      if (win.toss > 3) put.block(P.ink, C.H.x - 18, C.H.y - z - 5, 36, 5);
    }
    // a window that stands up and wants something
    function popup(put, p) {
      const open = Math.min(1, Math.ceil(clamp((T - p.born) / 0.24, 0, 1) * 4) / 4), k = p.t < 0 ? open : Math.max(0, 1 - Math.ceil((T - p.t) / 0.08) / 4); if (k <= 0) return; const h = p.h * k, x0 = p.x - p.w / 2, y0 = p.y - h;
      put.block(P.ink, x0 + 7, p.y - 4, p.w, 10); put.block(P.ink, x0 - 4, y0 - 5, p.w + 8, h + 7);
      for (let c = 0; c * 8.3 <= p.w; c++) { const x = x0 + c * 8.3; put('=', b(T_.bone, 0.9), x, y0 - 1, 15); put('=', b(T_.red, 0.8), x, y0 + 9, 15); put('=', b(T_.bone, 0.5), x, y0 + 19, 13); put('=', b(T_.bone, 0.7), x, p.y - 3, 15); }
      for (let y = y0 + 4; y < p.y - 3; y += 9) for (const x of [x0, x0 + p.w]) put('|', b(T_.bone, 0.85), x, y, 15);
      for (let y = y0 + 30; y < p.y - 10; y += 11) for (let c = 1; c * 9 < p.w - 4; c++) put('.', b(T_.red, 0.5), x0 + 2 + c * 9, y, 13);
      put.block(P.ink, x0 + p.w - 25, y0 - 1, 27, 19); [...'[x]'].forEach((c, i) => put(c, i === 1 ? P.beige : b(T_.bone, 0.8), x0 + p.w - 20 + i * 8, y0 + 8, i === 1 ? 21 : 19));
      if (k > 0.8) { const s = p.w > 100 ? 40 : 30, st = s * 0.52, y = p.y - (p.h - 24) / 2 - 4; put.block(P.ink, p.x - (p.name.length * st) / 2 - 3, y - s * 0.42, p.name.length * st + 6, s * 0.84); [...p.name].forEach((c, i) => { const x = p.x + (i - (p.name.length - 1) / 2) * st; put(c, b(T_.red, 0.35), x + 2, y + 2, s); put(c, b(T_.bone, 1), x, y, s); }); }
    }
    function post(put, x, y, h) { for (let z = 2; z < h; z += 9) { put.block(P.ink, x - 6, y - z - 5, 12, 10); put('H', b(T_.wood, 0.6), x, y - z, 14); } }
    function board(put, x, y, w, h) { put.block(P.ink, x - w / 2 - 3, y - h, w + 6, h); for (let c = 0; c * 8 <= w; c++) { put('=', b(T_.wood, 0.75), x - w / 2 + c * 8, y - h, 14); put('=', b(T_.wood, 0.5), x - w / 2 + c * 8, y, 14); } }
    const big = (put, c, x, y, a, face, side_) => { put.block(P.ink, x - 10, y - 16, 20, 33); for (let q = 5; q > 0; q--) put.at(c, side_, x + q * 0.7, y + q * 0.8, 40, a); put.at(c, face, x, y, 40, a); };
    const text = (put, s, x, y, size, step_, col) => [...s].forEach((c, i) => put(c, col, x + (i - (s.length - 1) / 2) * step_, y, size));
    function lamp(put, x, y) { const a = sway[0].x * 0.02; put('|', b(T_.wood, 0.6), x + a * 6, y - 9, 12); put('O', b(T_.bone, 1), x + a * 14, y, 17); put('o', b(T_.red, 1), x + a * 14, y, 11); }
    const NAMES = { '-1': [[-1196, 'FONTS'], [-1076, 'ICONS'], [-956, 'CLOCKS'], [-836, 'TILES'], [SONG, 'SONGS'], [-516, 'FAQ'], [-156, 'LISTS'], [-36, 'NEWS']], 0: [], 1: [[1314, 'EMAIL'], [1438, 'WAVS'], [1560, 'SKINS'], [1684, 'TOYS'], [1808, 'CARDS'], [1932, 'QUIZ'], [2056, 'BANNERS'], [2180, 'POLLS'], [2304, 'CHAT'], [2428, 'CURSORS']], 2: [[2590, 'BUTTONS'], [2714, 'STARS'], [2838, 'FLAMES'], [2962, 'MAIL'], [3066, ''], [3312, ''], [3436, 'BARS'], [3560, 'LINES'], [3684, 'DOTS']], 3: [] };
    function items(at, add) {
      const ox = at * 1280, stall = (y, x, w, ...a) => { if (inView(x, w)) add(y, (put) => C.booth(put, x, y, w, ...a)); };
      if (at === 0) {
        // the two ways out of the square go by in front of its side stalls; what the square's own picture never showed is filled here
        for (const x of [44, 142, 1152, 1250]) stall(120, x, 78, 34, '', 0.3, 1, 0, '.,:'); for (const x of [-46, 40, 126]) stall(160, x, 86, 44, '', 0.52, 1, 0, '.:o,'); for (const [x, n] of [[84, 'MAPS'], [1190, 'PIXELS']]) stall(206, x, 100, 64, n, 0.85, 1, 0, 'o*%&:.');
        for (const x of [1160, 1262]) stall(160, x, 86, 44, '', 0.52, 2, 0, '.:o,'); stall(350, 1156, 96, 72, 'POP', 0.9, 2, 0, '[]x.'); stall(350, 1254, 92, 72, 'UPS', 0.9, 0, 0, '[]x.'); for (const x of [42, 152, 1142, 1252]) stall(560, x, 98, 62, '', 0.45, 1, 0, '#=');
      } else if (at < 3) {
        for (let i = 0; i < 13; i++) { const x = ox + i * 98 + 50, y = ox + i * 102 + 40; if (Math.abs(x - 3180) > 112) stall(120, x, 78, 34, '', 0.3, i, 0, '.,:'); if (Math.abs(y - 3180) > 112) stall(160, y, 86, 44, '', 0.52, i + 1, 0, '.:o,'); }
        for (const [x, n] of NAMES[at]) stall(206, x, 100, 64, n, 0.85, Math.abs(Math.round(x / 120)), 0, n === 'SONGS' ? 'dpb.,' : 'o*%&:.');
        for (let i = 0; i < 12; i++) { const x = ox + i * 110 + 40; if (Math.abs(x - 3180) > 130) stall(560 + i * 0.01, x, 98, 62, '', 0.45, i, 0, '#='); }
      }
      if (at === -1) {
        // far off, over the roofs, the number everybody is part of
        if (inView(-330, 120)) add(207, (put) => { const s = String(Math.round(C.shown)).padStart(7, '0'); for (const x of [-376, -284]) for (let z = 0; z < 84; z += 9) { put.block(P.ink, x - 5, 200 - z - 5, 10, 10); put('H', b(T_.wood, 0.45), x, 200 - z, 13); } put.block(P.ink, -404, 88, 148, 34); for (let c = 0; c <= 17; c++) for (const y of [90, 121]) put('=', b(T_.red, 0.75), -400 + c * 8.3, y, 14); text(put, s, -330, 106, 29, 19, b(T_.bone, 0.95)); });
        add(SIGN.y, (put) => { post(put, SIGN.x, SIGN.y, 66); board(put, SIGN.x, SIGN.y - 60, 118, 14); });
        if (W.up || !inView(W.x, 40)) { /* drawn with the word */ } add(L.word.hung ? L.word.y + 0.9 : W.y, (put) => big(put, 'W', W.x, W.y - W.z - 15, W.a, P.beige, T_.bone[2])); add(L.word.y + 1, (put) => C.drawWord(put, L.word));
        // a map of the market: YOU ARE, it says
        if (inView(-396)) add(236, (put) => { post(put, -396, 236, 30); board(put, -396, 210, 104, 78); for (let i = 0; i < 5; i++) for (let q = 0; q < 6; q++) put(i === 1 ? '#' : '.', b(T_.wood, i === 1 ? 0.8 : 0.6), -434 + i * 17 + (q % 2) * 7, 148 + q * 5, 13); text(put, 'YOU ARE', -396, C.follow ? 184 : 191, 19, 9.6, b(T_.bone, 1)); if (C.follow) text(put, 'HERE', -396, 200, 21, 10.5, P.red); });
      }
      if (at === 1) {
        if (win.on || win.z > 0) add(win.y - win.h / 2 + 2, flat); for (const p of POPS) if (inView(p.x, 100)) add(p.y, (put) => popup(put, p));
      }
      if (at === 2) {
        add(FAR.y, (put) => { post(put, FAR.x, FAR.y, 92); board(put, FAR.x - 2, FAR.y - 62, 104, 34); text(put, 'OVER', FAR.x - 2, FAR.y - 79, 32, 20, b(T_.bone, 1)); });
        add(FAR.y + 3, (put) => { for (let i = 0; i < 4; i++) big(put, 'HERE'[i], HX + (i - 1.5) * 20 + 4, FAR.y - 14 - 24 + 2, 0, P.red, P.redDim); });
        const bob = TT.st === 2 ? Math.sin(T * 1.1) * 1.5 : 0; add(TT.st === 2 ? 300 : FAR.y + 2, (put) => { if (TT.st === 2) { put.at('T', P.beige, TT.x, 316 + bob, 38, TT.a + bob * 0.03); put.block(P.ink, TT.x - 20, 324 + bob, 40, 14); for (const q of [-14, 0, 14]) put('-', b(SKIN.wet, 0.7), TT.x + q, 326 + bob * 0.4, 15); } else big(put, 'T', TT.x, TT.y - TT.z - 15, TT.a, P.beige, T_.bone[2]); });
      }
      if (at === 3) {
        for (let i = 0; i < 3; i++) { stall(120, PAGE + 30 + i * 98, 78, 34, '', 0.3 - i * 0.07, i, 0, '.,:'); stall(160, PAGE + 20 + i * 102, 86, 44, '', 0.5 - i * 0.13, i, 0, '.:o,'); } stall(206, PAGE + 50, 100, 64, 'LAST', 0.7, 1, 0, 'o:.');
        add(NW.y, (put) => { post(put, NW.x, NW.y, 62); board(put, NW.x + NW.gap / 2, NW.y - 54, 150 + NW.gap, 12); [...'NOW'].forEach((c, i) => big(put, c, NW.x - 60 + i * 20, NW.y - 36, 0, P.beige, T_.bone[2])); const j = NW.open >= 0 && T - NW.open < 0.4 ? Math.sin((T - NW.open) * 24) * 3 * (1 - (T - NW.open) / 0.4) : 0; [...'HERE'].forEach((c, i) => big(put, c, NW.x + i * 20 + NW.gap, NW.y - 36 - j, 0, P.red, P.redDim)); });
        if (inView(HOUSE.x, 200)) add(HOUSE.y, house);
        // the way on: two posts, a lamp on each, and open road
        for (const y of [250, 446]) add(y, (put) => { post(put, END - 74, y, 86); lamp(put, END - 74, y - 96); });
      }
      // up on something that is drawn in letters he has a body of ink, so nothing shows through him
      if (lift() > 1 && at === screen(C.H.x)) add(C.H.y - 2.1, (put) => { const x = C.H.x - 7, y = C.H.y - lift(); put.block(P.ink, x - 20, y - 17, 38, 16); put.block(P.ink, x + MK.flip * 3 - 9, y - 30, 18, 14); });
      if (hat >= 0 && T > hat && at === screen(C.H.x)) add(C.H.y + 1.98, (put) => { const u = clamp((T - hat) * 1.6, 0, 1), x = C.H.x - 7 + MK.flip * 3, y = C.H.y - lift() - 36 - (1 - u) * 44; put.block(P.ink, x - 11, y - 6, 21, 11); put('n', P.red, x, y - 1, 23); put('_', P.red, x, y - 1, 24); });
    }
    // seven wheels again, small ones, and a name that turns with them
    const FROM = 'NOBODY', TO = 'HAROLD';
    function house(put) {
      const { x, y, w } = HOUSE, h = 150, x0 = x - w / 2, warm = 0.55 + 0.45 * home.lit; put.block(P.ink, x0 - 6, y - h - 6, w + 22, h + 8);
      for (let z = 4; z < h; z += 9) for (let q = 0; q < 2; q++) put('|', b(T_.wood, 0.2), x0 + w + 3 + q * 6, y - z - q * 4, 14);
      for (let z = 5; z < h; z += 9) for (let c = 0; c * 8.5 <= w; c++) put(c === 0 || (c + 1) * 8.5 > w ? '|' : z < 12 ? '=' : '-', b(T_.wood, (z < 12 ? 0.6 : 0.3 + 0.14 * hash(c, z, 52)) * (0.7 + 0.3 * warm)), x0 + 3 + c * 8.5, y - z, 14);
      // its door, and one lamp somebody left on
      put.block(P.ink, x - 15, y - 46, 30, 46); for (let z = 4; z < 44; z += 9) for (const q of [-15, 15]) put('H', b(T_.wood, 0.75), x + q, y - z, 13); for (let c = -1; c <= 1; c++) put('=', b(T_.wood, 0.8), x + c * 9, y - 46, 14); put('.', b(T_.bone, 0.9), x + 8, y - 20, 16);
      put.block(P.ink, x - 78, y - 42, 34, 26); for (const [q, z] of [[-70, 36], [-61, 36], [-52, 36], [-70, 24], [-61, 24], [-52, 24]]) put('#', b(T_.bone, 0.35 + 0.35 * warm), x + q, y - z, 14); lamp(put, x + 52, y - 28);
      const cy = y - 60, v = home.shown; put.block(P.ink, x - 58, cy - 11, 116, 22);
      for (let i = 0; i < 7; i++) { const p = 10 ** (6 - i), full = Math.floor(v / p), low = v / p - full, t = p === 1 ? low : clamp((low - (1 - 1 / p)) * p, 0, 1), d = full % 10, X = x - 45 + i * 15, on = b(T_.bone, 0.95); put(String(d), on, X, cy - t * 19, 23); if (t > 0) put(String((d + 1) % 10), on, X, cy + (1 - t) * 19, 23); }
      put.block(P.ink, x - 58, cy - 33, 116, 22); put.block(P.ink, x - 58, cy + 11, 116, 6); for (let c = 0; c < 14; c++) { put('=', b(T_.red, 0.7), x - 54 + c * 8.3, cy - 12, 13); put('=', b(T_.red, 0.5), x - 54 + c * 8.3, cy + 12, 13); }
      const ny = y - 124, turns = Math.max(0, (v - 1) / 10); put.block(P.ink, x - 70, ny - 15, 140, 58);
      [...FROM].forEach((c, i) => { const u = clamp((turns - i - 0.7) / 0.3, 0, 1), t = u * u * (3 - 2 * u), X = x + (i - 2.5) * 22, nod = home.nodAt ? (() => { const s = T - home.nod - dist(X, HOUSE.y, home.nodAt.x, home.nodAt.y) / 208; return s > 0 && s < 0.5 ? Math.sin((s / 0.5) * Math.PI) * 6 : 0; })() : 0, same = c === TO[i], hop = same && u > 0 && u < 1 ? Math.sin(u * Math.PI) * 5 : 0; if (same) { put(c, t < 0.5 ? b(T_.bone, 1) : b(SKIN.duck, 1), X, ny - hop - nod, 38); return; } if (t < 1) put(c, b(T_.bone, 1), X, ny - t * 30 - nod, 38); if (t > 0) put(TO[i], b(SKIN.duck, 1), X, ny + (1 - t) * 30 - nod, 38); });
      put.block(P.ink, x - 70, ny - 46, 140, 31); put.block(P.ink, x - 70, ny + 15, 140, 30);
      for (let q = 0; q < 5; q++) { const in_ = q * 14; put.block(P.ink, x0 - 8 + in_, y - h - 8 - q * 9, w + 20 - in_ * 2, 12); for (let c = 0; c * 8 < w + 14 - in_ * 2; c++) put(q % 2 ? 'n' : 'u', b(T_.red, 0.72 - q * 0.07), x0 - 3 + in_ + c * 8, y - h - 2 - q * 9, 15); }
      for (let c = 0; c < 17; c++) { put('=', b(T_.wood, 0.8), x - 66 + c * 8.3, ny - 18, 14); put('=', b(T_.wood, 0.6), x - 66 + c * 8.3, y - 78, 14); }
      text(put, 'WAS', x - 32, ny + 27, 25, 13, b(T_.bone, 1)); text(put, 'HERE', x + 26, ny + 27, 25, 13, P.red);
    }

    const screen = (x) => clamp(Math.floor(x / 1280), -1, 3);
    function shift(put, at) {
      if (!at) return put; const ox = at * 1280, q = (c, l, x, y, s) => put(c, l, x - ox, y, s);
      q.at = (c, l, x, y, s, a) => put.at(c, l, x - ox, y, s, a); q.block = (c, x, y, w, h) => put.block(c, x - ox, y, w, h); q.done = put.done; return q;
    }
    let under = 0, off = 0;
    function height(dt) {
      let to = 0; const { x, y } = C.H;
      if (win.on) to = win.z + win.dip;
      else if (over) { let z = 0, n = 0; for (const a of A) if (a.pose && a.pose.plank != null) { const k = Math.max(0, 1 - Math.hypot(a.x - x, a.y - y + 6) / 34); z += (a.z - (a.sink || 0)) * k; n += k; } to = clamp(Math.min(x - WET[0] + 6, WET[1] + 6 - x) / 14, 0, 1) * (6 + (n ? z / n : 0)); }
      if (Math.abs(to - under) > 2.5) off += under - to; under = to; off *= Math.exp(-13 * dt);
    }
    const lift = () => under + off + win.toss;

    const MK = {
      found() { TT.st = 2; TT.t = T - 9; TT.x = 3196; TT.a = 1.3; },
      WON: /[?&]green\b/.test(location.search) ? SKIN.won : T_.gold, posts: [[SIGN.x, SIGN.y, 26, 200], [FAR.x, FAR.y, 26, 200], [NW.x, NW.y, 26, 200], [-396, 236, 24, 200]], out: false, flip: 1,
      L, W, win, POPS, TT, bridge, NW, home, HOUSE, screen, shift, step, ground, items, way, lift, get arrow() { return arrow; },
      here: () => C.H.x > 180 && C.H.x < 1104,
      goal: (x, y) => (x > EDGE - 24 && NW.open < 0 ? { x: EDGE - 20, y: 330 } : over ? { x: x < 3180 ? WET[0] - 60 : WET[1] + 60, y: y - 4 } : null),
      seats(g) {
        if (C.H.x > EDGE - 24 && NW.open < 0) { const out = []; for (let c = 0; c < 6; c++) for (let r = 0; r < 11; r++) out.push({ x: EDGE - c * 25, y: 238 + r * 18.5, d: c * 30 }); return out; }   // (in a row along the edge)
        return C.seats(g.x, g.y, C.H.x, C.H.y, true, stand);
      },
      quack(q) {
        const x = q.x; if (x >= 100 && x <= 1104) return false; if (x < 100) quackLane(q); else if (x > 1104 && x < CANAL + 60) quackYard(q); if (x >= CANAL && x < PAGE && !TT.st && Math.abs(TT.x - q.x) < REACH) later(Math.min(1, dist(TT.x, TT.y, q.x, q.y) / 208), () => { if (TT.st) return; TT.st = 1; TT.vx = -78; TT.vz = 90; tone('square', 520, 260, 0.09, 0.05); });
        if (x > PAGE - 60) quackPage(q); return true;
      },
      pose(a, dt) {
        const p = a.pose; if (a.held && p.tight) { const k = 1 - Math.exp(-p.tight * dt); a.x += (p.x - a.x) * k; a.y += (p.y - a.y) * k; a.vx = a.vy = 0; return; }
        if (a.held) { if (Math.abs(p.x - a.x) + Math.abs(p.y - a.y) < 1) return; a.held = false; }
        const w = p.free ? { x: p.x, y: p.y, left: 0 } : way(a, p.x, p.y), dx = w.x - a.x, dy = (w.y - a.y) * GR, d0 = Math.hypot(dx, dy) || 1e-6, d = d0 + w.left, v = Math.min((p.cap || 190) * (0.9 + 0.2 * a.u), Math.sqrt(2 * 240 * d), 4 * d + 6) + (p.tight ? 40 : 0), k = Math.min(1, dt * 12);
        a.vx += ((dx / d0) * v - a.vx) * k; a.vy += (((dy / d0) * v) / GR - a.vy) * k; a.x += a.vx * dt; a.y += a.vy * dt;
        if (Math.hypot(p.x - a.x, (p.y - a.y) * GR) < (p.tight ? 14 : 2.2) && (p.tight || Math.hypot(a.vx, a.vy) < 34)) { a.held = true; a.vx = a.vy = 0; if (!p.tight) { a.x = p.x; a.y = p.y; } if (p.plank != null) { const f = note(p.plank % 10, 196); tone('triangle', f, f, 0.12, 0.05); } else tick(); }
      },
      // the last to look away is the first who looked: one of the twenty-two has seen him from the start
      face(a, sp) { if (C.quiet) return null; if (a.pose) return a.held && a.pose.a != null ? a.pose.a : null; if (sp > 26 || !a.rest) return null; if (a.crew && a.i === LATE) return Math.atan2(C.H.x - a.x, -(C.H.y - 14 - a.y)); return a.crew && L.lost ? facing(a) : null; },
      hurry: (a, d) => (C.follow ? clamp((d - 130) * 0.5, 0, 95) : !a.crew && a.x < 150 ? 80 : 0),
      // the circle goes over them like a hand over strings (not in the square: that one keeps its own sound)
      strum(a) { if (MK.here()) return; struck = struck.filter((t) => T - t < 0.1); if (struck.length > 8) return; struck.push(T); const f = note(clamp(Math.round((434 - a.y) / 15), 0, 14), 262); tone('triangle', f, f, 0.22, 0.045); },
      settle(a) { if (Math.abs(C.H.x - SONG) < 110 && C.H.y < 330) sing(a); else tick(0.008); },
      solid(x, y) {
        if (x > WET[0] - 4 && x < WET[1] + 4) return !(bridge.ready && y >= 360 && y <= 408);
        for (const p of POPS) if (p.t < 0 && Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < 9) return true;
        for (const p of MK.posts) if (Math.abs(x - p[0]) < 8 && Math.abs(y - p[1] - 4) < 9) return true;
        return Math.abs(x - HOUSE.x) < HOUSE.w / 2 && y < HOUSE.y + 6;
      },
      look(h, view, dt) {
        MK.flip = h.x !== lastX && lastX != null && Math.abs(h.x - lastX) > 0.2 ? Math.sign(h.x - lastX) : MK.flip;
        const w = V[2] - V[0], vh = V[3] - V[1] - 32, v = lastX == null || !dt ? 0 : (h.x - lastX) / dt; lastX = h.x; lead += ((Math.abs(v) < 500 ? v * 0.52 : 0) - lead) * (1 - Math.exp(-2.4 * dt));
        // in the square it is one picture; outside, the camera goes with him, and between the two it glides
        const k = clamp(1 - Math.max(312 - h.x, h.x - 968, 0) / 330, 0, 1), own = w < 640 ? clamp(h.x * 0.4 + (main.word.gone ? h.x : main.word.x) * 0.6, 400, 880) : 640;
        let to = 0; if (w < 640) for (const p of [L.done ? null : L.word.x, TT.st < 2 && h.x > CANAL ? TT.x : null, NW.open < 0 ? NW.x : null, HOUSE.x]) if (p != null && Math.abs(p - h.x) < 420) to = (p - h.x) * 0.6 * clamp((420 - Math.abs(p - h.x)) / 160, 0, 1);
        lean += (to - lean) * (1 - Math.exp(-3 * dt)); const out = h.x + lead + lean;
        // up and down it stands still, the counter in view, until he would go out at the bottom (a squarer window); then it goes no
        // further than it must. (A camera at rest – lib/alive.js – sets off once it is 48 px out and stops 24 before the end)
        const rest = Math.min(250, 30 + vh / 2), need = h.y - vh / 2 + 24, now = (V[1] + V[3]) / 2; if (need < rest) low = 0; else if (need > now) low = Math.max(low, now + 50, need + 24);
        const half = Math.max(0, w / 2 - 16); return [clamp(out + (own - out) * k, LANE + half - 4, END - half - 4) / 8, Math.max(rest, low) / 16 - 0.5];
      },
    };
    return MK;
  };
})();
