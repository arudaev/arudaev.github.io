// live-crowd.js – Click here, one moment of it (places/new-2.json): a packed night market whose sixty visitors are mouse pointers.
// They run to wherever the word HERE lies; the quack knocks it away. At the prize window each of them counts once, and the
// counter stops at 999,999.
// How the crowd stays calm: every pointer owns a place to stand, given out when the word comes to rest, slows down towards it
// and then stands. Only those still running keep clear of each other; one that has arrived is moved by Harold or a quack
// alone, and comes back without swinging.
// On its own this is the square and nothing else (places/new-2.json). In the market (places/market-*.json, "at": which screen) the
// same crowd lives in five screens side by side, in one set of px whose zero is the square's; what the other four add is in
// lib/live-market.js, and MK here is that. Without it nothing below behaves differently.
(function () {
  const { P, hash } = Webkeeper, { tints, letters, tone, col, clamp, GR, REACH, kinds } = WK_LIVE, TAU = Math.PI * 2, N = 60;
  const X0 = 312, X1 = 968, Y0 = 226, Y1 = 430, POST = { x: 784, y: 326 }, HOLE = { x: 902, y: 404 }, LADDER = { x: 386, y: 238 }, WIN = { x: 640, y: 204, w: 168, h: 84 };
  const HALF = 42;   // half the word HERE
  const T_ = {
    stone: tints([['ink', 'burgundy', 0.28], ['redDim', 'burgundy', 0.4], ['red', 'beige', 0.45]], 14), wood: tints([['ink', 'redDim', 0.45], ['redDim', 'beigeDim', 0.55], 'beige'], 14),
    red: tints([['ink', 'redDim', 0.5], ['redDim', 'red', 0.55], ['red', 'beige', 0.25]], 14), bone: tints([['ink', 'beigeDim', 0.35], ['beigeDim', 'beige', 0.3], 'beige'], 14), gold: tints([['ink', 'yellowDim', 0.4], 'yellowDim', ['yellowDim', 'beige', 0.3]], 14),
  };
  const dist = (x, y, a, b) => Math.hypot(x - a, (y - b) * GR);
  const LAMPS = [[352, 236], [500, 214], [780, 214], [930, 236], [420, 420], [640, 330], [860, 340]];
  const warm = (x, y) => { let l = 0.16; for (const [a, b] of LAMPS) l += 0.5 * Math.max(0, 1 - dist(x, y, a, b) / 210); return l; };
  const STONES = [];
  for (let j = 0; j < 30; j++) for (let i = 0; i < 78; i++) { const x = 226 + i * 11 + (j % 2) * 5.5, y = 168 + j * 11; if (dist(x, y, HOLE.x, HOLE.y) < 25 || dist(x, y, LADDER.x, LADDER.y) < 22) continue; const edge = x < X0 - 8 || x > X1 + 8 || y > Y1 + 14; STONES.push({ x, y, ch: 'nuoc'[Math.floor(hash(i, j, 2) * 4)], l: clamp(warm(x, y) * (edge ? 0.6 : 1) + (hash(i, j, 3) - 0.5) * 0.16, 0.03, 1) }); }
  // the places to stand round a point: rows like seats, the nearest first; none on the word, on Harold or off the square
  function seats(cx, cy, hx, hy, round, ok, wide = 12) {
    const out = [];
    for (let j = -9; j <= 9; j++) for (let i = -wide; i <= wide; i++) {
      const x = cx + i * 25 + (Math.abs(j) % 2) * 12.5 + (hash(i, j, 21) - 0.5) * 7, y = cy + j * 15.5 + (hash(i, j, 22) - 0.5) * 4;
      if (ok ? !ok(x, y) : x < X0 || x > X1 || y < Y0 || y > Y1 + 4) continue;
      if (round ? dist(x, y, cx, cy) < 58 : Math.abs(x - cx) < HALF + 14 && Math.abs(y - cy) < 13) continue;
      if (!round && dist(x, y, hx, hy) < 34) continue; if (dist(x, y, HOLE.x, HOLE.y) < 34 || dist(x, y, POST.x, POST.y) < 13) continue;
      out.push({ x, y, d: Math.hypot(x - cx, (y - cy) * 1.5) });
    }
    if (ok && out.length < N && wide < 40) return seats(cx, cy, hx, hy, round, ok, wide + 14);   // (a narrow way: they stand further along it)
    return out.sort((a, b) => a.d - b.d).slice(0, N);
  }

  function crowd(market) {
    let MK = null, T = 0, count = 999939, shown = 999939, stopT = -1, wonT = -1, open = 0, lum = 1, due = 0, wait = null, clickAt = 2, please = -9, holeT = -1, view = [0, 0, 1280, 720], Hx = 0, Hy = 0, follow = false, atRest = { x: 0, y: 0 };
    const newWord = (x, y, box) => ({ x, y, z: 24, vx: 0, vy: 0, vz: 0, hung: true, gone: false, lean: 0, bump: -9, box }), word = newWord(POST.x, POST.y + 3, [X0, X1, Y0, Y1]), rings = [], conf = [], sway = [0, 1, 2].map(() => ({ x: 0, v: 0 }));
    // ▲ and a stalk: a mouse pointer. a: where it points (0 is up); wake: when it notices that the word has gone
    const A = Array.from({ length: N }, (_, i) => ({ i, x: 0, y: 0, vx: 0, vy: 0, a: 0, z: 0, vz: 0, sx: 0, sy: 0, rest: false, wake: 0, px: 0, py: 0, ox: 0, oy: 0, hat: 0, bar: 0, seen: false, inside: false, out: 0, u: hash(i, 1, 9) }));
    // who runs after what: the square's crowd after its word (after Harold, once he is the millionth). moved: it is on its way; still: for how long it hasn't been
    const main = { word, moved: 1, still: 0, goal: () => (follow ? (MK && MK.goal(Hx, Hy)) || { x: Hx, y: Hy - 4 } : { x: word.x, y: word.y }), free: (g) => (follow && MK ? MK.seats(g) : seats(g.x, g.y, Hx, Hy, follow)) };
    const crew = (a) => a.crew || main;
    // everyone gets the seat nearest to them: the ones already close choose first, so nobody crosses the whole crowd
    function seat(C = main) {
      const g = C.goal(), free = C.free(g), order = A.filter((a) => crew(a) === C && !a.pose).sort((p, q) => dist(p.x, p.y, g.x, g.y) - dist(q.x, q.y, g.x, g.y));
      for (const a of order) { let b = -1, bd = 1e9; free.forEach((s, k) => { const d = dist(a.x, a.y, s.x, s.y) + s.d * 0.9; if (d < bd) { bd = d; b = k; } }); if (b < 0) continue; const s = free.splice(b, 1)[0]; if (Math.abs(s.x - a.sx) + Math.abs(s.y - a.sy) > 1) { a.sx = s.x; a.sy = s.y; a.rest = false; } a.rx = s.x - g.x; a.ry = s.y - g.y; }
    }
    const alarm = (x, y, k = 420, C = main) => { for (const a of A) if (crew(a) === C) a.wake = T + 0.12 + dist(a.x, a.y, x, y) / k + a.u * 0.16; };
    seat(); A.forEach((a, i) => { if (i < 38) { a.x = a.sx; a.y = a.sy; a.rest = true; a.a = Math.atan2(a.x - word.x, word.y - a.y) + Math.PI; } else { a.x = 250 - hash(i, 2, 9) * 260; a.y = 330 + hash(i, 3, 9) * 100; a.a = Math.PI / 2; } });
    if (market) MK = market({ get T() { return T; }, get H() { return { x: Hx, y: Hy }; }, get follow() { return follow; }, get quiet() { return stopT >= 0 && wonT < 0; }, get count() { return count; }, get shown() { return shown; }, A, N, main, word, newWord, rings, sway, seat, seats, alarm, dist, T_, HALF, thud: (k) => thud(k), knock: (q, w, C) => knock(q, w, C), slide: (dt, w, C) => slide(dt, w, C), drawWord: (put, w) => drawWord(put, w), booth: (...a) => booth(...a), b: (t, l) => b(t, l), counter: (...a) => counter(...a), warm });
    const thud = (k) => { tone('sine', 150, 62, 0.16, 0.34 * k); tone('square', 300, 140, 0.04, 0.05 * k); };
    const where = () => (word.gone || word.hung ? '' : Math.abs(word.x - WIN.x) < 120 && word.y < 272 ? 'window' : word.x < 410 && word.y < 350 ? 'hats' : word.x > 880 && word.y < 350 ? 'bar' : '');

    function knock(q, word = main.word, C = main) {
      if (word.gone) return; const [X0, X1, Y0, Y1] = word.box; const dx = word.x - q.x, dy = (word.y - q.y) * GR, d = Math.hypot(dx, dy); if (d > REACH) return;
      const ux = d > 4 ? dx / d : 1, uy = d > 4 ? dy / d : 0, x2 = word.x + ux * 22, y2 = word.y + (uy * 22) / GR;
      // nowhere to go: it hops over him instead
      if (!word.hung && (x2 < X0 + HALF || x2 > X1 - HALF || y2 < Y0 + 6 || y2 > Y1 - 4)) { const tx = clamp(q.x - ux * 120, X0 + HALF + 20, X1 - HALF - 20), ty = clamp(q.y - (uy * 120) / GR, Y0 + 20, Y1 - 16); word.hop = { x: word.x, y: word.y, tx, ty, t: 0 }; }
      else { const v = 330 - 90 * (d / REACH); word.vx = ux * v; word.vy = (uy * v) / GR; word.vz = 60; }
      word.hung = false; C.moved = 1; C.still = 0; alarm(word.x, word.y, 420, C);
    }
    // a word slides and stops; a wall turns it back a little; an open manhole is an open manhole
    function slide(dt, word = main.word, C = main) {
      const [X0, X1, Y0, Y1] = word.box;
      if (word.hop) { const j = word.hop; j.t += dt / 0.62; const u = Math.min(1, j.t); word.x = j.x + (j.tx - j.x) * u; word.y = j.y + (j.ty - j.y) * u; word.z = 74 * 4 * u * (1 - u); if (u >= 1) { word.hop = null; word.z = 0; thud(1); C.moved = 1; C.still = 0; alarm(word.x, word.y, 420, C); } }
      else if (!word.hung && !word.gone) {
        const v = Math.hypot(word.vx, word.vy * GR), f = v > 0 ? Math.max(0, 1 - (400 * dt) / v) : 0; word.x += word.vx * dt; word.y += word.vy * dt; if (word.z <= 0) { word.vx *= f; word.vy *= f; }
        const was = word.z; word.vz -= 420 * dt; word.z = Math.max(0, word.z + word.vz * dt); if (was > 0 && word.z === 0) { thud(Math.min(1, -word.vz / 130)); word.vz = 0; }
        if (word.x < X0 + HALF || word.x > X1 - HALF) { word.x = clamp(word.x, X0 + HALF, X1 - HALF); if (Math.abs(word.vx) > 40) { thud(0.6); word.bump = T; } word.vx *= -0.3; }
        if (word.y < Y0 + 4 || word.y > Y1 - 2) { word.y = clamp(word.y, Y0 + 4, Y1 - 2); if (Math.abs(word.vy) > 24) { thud(0.6); word.bump = T; } word.vy *= -0.3; }
        if (C === main && word.z < 4 && v < 230 && dist(word.x, word.y, HOLE.x, HOLE.y) < 32) { word.gone = true; holeT = T; word.vz = 0; tone('sine', 420, 90, 0.5, 0.2); for (const a of A) { a.sx = HOLE.x; a.sy = HOLE.y; a.rest = false; } alarm(HOLE.x, HOLE.y); }
      }
      word.lean += (clamp(word.vx / 500, -0.35, 0.35) - word.lean) * Math.min(1, dt * 9);
    }

    const S = {
      get on() { return wonT >= 0; }, get follow() { return follow; }, get count() { return count; }, get stop() { return stopT >= 0; }, word, A, get rested() { return A.filter((a) => a.rest).length; }, where,
      solid: (c, r) => { const x = (c + 0.5) * 8, y = (r + 1) * 16; return Math.abs(x - POST.x) < 8 && Math.abs(y - POST.y - 4) < 9; },
      step(dt, env) {
        T = env.t; const h = env.harold, st = env.st; Hx = h.x; Hy = h.y - 2;
        // the camera: one picture, from the counter down to the square; an upright phone goes along with him and the word
        if (MK) st.look = MK.look(h, view, dt); else { const vh = view[3] - view[1] - 32, y = Math.min(250, 30 + vh / 2) / 16 - 0.5; st.look = [view[2] - view[0] < 640 ? clamp((h.x * 0.4 + (word.gone ? h.x : word.x) * 0.6) / 8, 50, 110) : 80, y]; }
        for (const q of env.quacks) {
          rings.push({ x: q.x, y: q.y, t: T }); if (MK && MK.quack(q)) continue; if (stopT >= 0 && wonT < 0 && T - stopT > 1.6) { win(); continue; }
          if (wonT < 0 && stopT < 0 && dist(h.x, h.y, WIN.x, WIN.y) < 90 && where() !== 'window') please = T;
          if ((stopT < 0 || wonT >= 0) && !(MK && wait)) wait = { q, at: T + Math.min(0.9, dist(word.x, word.y, q.x, q.y) / 208) };
        }
        while (rings.length && T - rings[0].t > 1.6) rings.shift();
        if (wait && T >= wait.at) { if (!follow) knock(wait.q); else if (!word.gone) { const f = follow; knock(wait.q); follow = f; } wait = null; }

        slide(dt);
        // down the hole and up the ladder: the word is back on its post by the time the last of them is out
        if (word.gone && T - holeT > 0.5) { word.z -= 160 * dt; if (A.every((a) => a.inside || a.out || a.pose) || T - holeT > 9) { word.gone = false; word.hung = true; word.x = POST.x; word.y = POST.y + 3; word.z = 24; word.vx = word.vy = 0; thud(0.8); main.moved = 1; main.still = 0; A.forEach((a, i) => { if (MK && !a.inside) return; a.inside = true; a.out = T + 0.25 + i * 0.05; }); } }
        const g0 = main.goal(), run = Math.hypot(word.vx, word.vy) > 6 || word.hop;
        if (follow) { if (Math.hypot(Hx - atRest.x, (Hy - atRest.y) * GR) > 26) { atRest = { x: Hx, y: Hy }; main.moved = 1; main.still = 0; for (const a of A) if (a.rest && !a.pose) { a.rest = false; a.wake = T + a.u * 0.35; } } }
        if (main.moved && !word.gone) { main.still = (follow ? h.moving : run) ? 0 : main.still + dt; if (main.still > 0.12) { main.moved = 0; seat(); for (const a of A) if (!a.rest && !a.crew) a.wake = Math.min(a.wake, T + 0.3); } }

        if (MK) MK.step(dt, env);

        // ── the pointers
        const quiet = stopT >= 0 && wonT < 0;
        for (const a of A) {
          if (a.inside) { if (a.out && T >= a.out) { a.inside = false; a.out = 0; a.x = LADDER.x + (a.u - 0.5) * 10; a.y = LADDER.y + 8; a.z = 2; a.vz = 70; a.rest = false; a.wake = T; } else continue; }
          const C = crew(a), g = C === main ? g0 : C.goal(), awake = T >= a.wake, chase = C.moved && !C.word.gone && !a.pose; let tx = chase && a.rx != null ? clamp(g.x + a.rx, X0 - 6, X1 + 6) : a.sx, ty = chase && a.rx != null ? clamp(g.y + a.ry, Y0 - 2, Y1 + 6) : a.sy, left = 0;
          if (MK) { if (a.pose) { if (awake) MK.pose(a, dt); } else { const w = MK.way(a, chase && a.rx != null ? g.x + a.rx : a.sx, chase && a.rx != null ? g.y + a.ry : a.sy); tx = w.x; ty = w.y; left = w.left; } }
          if (chase && a.rest && awake) a.rest = false;   // (off after it while it still slides, the near ones first)
          if (a.pose) { /* it has its place in a figure: lib/live-market.js moves it */ } else if (!a.rest && awake) {
            const dx = tx - a.x, dy = (ty - a.y) * GR, d = Math.hypot(dx, dy) + left, top = 138 + 34 * a.u + (MK ? MK.hurry(a, d) : 0), v = Math.min(top, Math.sqrt(2 * 230 * d)); let wx = d > 0.01 ? (dx / (d - left || 1)) * v : 0, wy = d > 0.01 ? (dy / (d - left || 1)) * v : 0;
            if (MK) a.run = chase ? 0 : (a.run || 0) + dt;
            if (d > 34 && !(a.run > 5)) {   // (whoever has been squeezing past somebody for that long just goes)
              // still running: they keep clear of one another, of Harold and of the post
              for (const b of A) { if (b === a || b.inside) continue; const ex = a.x - b.x, ey = (a.y - b.y) * GR, e = Math.hypot(ex, ey); if (e < 21 && e > 0.01) { const k = (1 - e / 21) * (b.rest ? 60 : 120); wx += (ex / e) * k; wy += (ey / e) * k; } }
              for (const [ox, oy, r, k0] of [[Hx, Hy, 44, 210], [POST.x, POST.y, 26, 200], ...(MK ? MK.posts : [])]) { const ex = a.x - ox, ey = (a.y - oy) * GR, e = Math.hypot(ex, ey) || 1; if (e < r) { const k = (1 - e / r) * k0, side = Math.sign(ex * dy - ey * dx) || 1; wx += (ex / e) * k + (-dy / d) * -side * k * 0.6; wy += (ey / e) * k + (dx / d) * -side * k * 0.6; } }
            }
            const k = Math.min(1, dt * 7); a.vx += (wx - a.vx) * k; a.vy += (wy / GR - a.vy) * k; a.x += a.vx * dt; a.y += a.vy * dt;
            if (C.word.gone && dist(a.x, a.y, HOLE.x, HOLE.y) < 15) { a.inside = true; a.out = 0; continue; }
            if (!chase && !C.word.gone && d < 1.5 && Math.hypot(a.vx, a.vy) < 14) { a.x = tx; a.y = ty; a.vx = a.vy = 0; a.rest = true; a.run = 0; arrive(a); }
          } else if (a.rest || !awake) { a.vx *= Math.exp(-6 * dt); a.vy *= Math.exp(-6 * dt); if (!a.rest) { a.x += a.vx * dt; a.y += a.vy * dt; } }
          // Harold among them: they lean out of his way and back
          const ex = a.x - Hx, ey = (a.y - Hy) * GR, e = Math.hypot(ex, ey) || 1, away = a.rest && e < 40 ? 40 - e : 0, ks = Math.min(1, dt * 8); a.ox += ((ex / e) * away - a.ox) * ks; a.oy += ((ey / e / GR) * away - a.oy) * ks;
          // a quack: a hop and a shove as it goes by
          for (const R of rings) { const q = dist(a.x, a.y, R.x, R.y), f = (T - R.t) * 208; if (q < REACH && f >= q && f - 208 * dt < q) { const p = 1 - q / REACH; a.px += ((a.x - R.x) / (q + 6)) * 26 * p; a.py += ((a.y - R.y) / (q + 6)) * 26 * p; if (a.z <= 0) a.vz = 45 + 55 * p; if (MK) MK.strum(a); } }
          const kq = Math.exp(-3.2 * dt); a.px *= kq; a.py *= kq; if (a.z > 0 || a.vz > 0) { a.vz -= 330 * dt; a.z = Math.max(0, a.z + a.vz * dt); if (a.z === 0) a.vz = 0; }
          // where it points: the way it runs; standing, at the word; and once there is one missing, at the only one who hasn't clicked
          let to = null; const sp = Math.hypot(a.vx, a.vy * GR), look = MK ? MK.face(a, sp) : null;
          if (look != null) to = look; else if (quiet) { if (T > stopT + 0.5 + a.u * 1.4) to = Math.atan2(Hx - a.x, -(Hy - 14 - a.y)); } else if (sp > 26) to = Math.atan2(a.vx, -a.vy); else if (a.rest) to = where() === 'window' && !follow ? Math.atan2(WIN.x - a.x, -(WIN.y - 40 - a.y)) : Math.atan2(g.x - a.x, -(g.y - 6 - a.y));
          if (to != null) { const df = Math.atan2(Math.sin(to - a.a), Math.cos(to - a.a)); a.a += df * (1 - Math.exp(-(quiet ? 2.6 : 8) * dt)); }
        }
        // now and then one of those standing clicks
        if (T > clickAt && stopT < 0) { const n = Math.floor(T * 60), a = A[Math.floor(hash(n, 3, 4) * N)]; clickAt = T + 0.35 + hash(n, 4, 4) * 0.5; if (a.rest && a.z <= 0) { a.vz = 52; a.clicked = T; } }
        // the counter: one visitor after the other
        if (due > 0 && shown >= count - 0.4 && (!MK || count < 999998 || MK.here())) { due--; count++; tone('square', 880, 860, 0.03, 0.025); if (count === 999999) { stopT = T + 0.5; } }
        shown += clamp(count - shown, 0, dt * (count > 999999 ? 1.1 : 13)); if (Math.abs(count - shown) < 0.004) shown = count;
        lum += ((quiet && T > stopT ? 0.34 : 1) - lum) * Math.min(1, dt * 2.4); if (wonT >= 0) open = clamp(open + dt * 0.7, 0, 1);
        sway.forEach((s, i) => { const w = env.wind([400, 640, 880][i], 260); s.v += (-6 * s.x - 0.8 * s.v + w[0] * 22) * dt; s.x += s.v * dt; });
        for (const k of conf) { k.t += dt; if (k.z > 0) { const w = env.wind(k.x, k.y); k.vz -= 46 * dt; k.vz = Math.max(k.vz, -26); k.z = Math.max(0, k.z + k.vz * dt); k.vx += (w[0] * 30 - k.vx) * dt * 0.8; k.x += (k.vx + Math.sin(k.t * 1.7 + k.i) * 8) * dt; k.y += k.vy * dt; k.vy *= Math.exp(-0.7 * dt); k.a += dt * (k.i % 2 ? 0.8 : -0.8); } }
      },
      ground(W, v, at) {
        view = v; const put = letters(W);
        for (const s of STONES) {
          if (s.x < v[0] - 10 || s.x > v[2] + 10) continue; let z = 0; for (const R of rings) { const q = dist(s.x, s.y, R.x, R.y), f = (T - R.t) * 208; if (q < REACH && Math.abs(q - f) < 30) z += 6 * (1 - Math.abs(q - f) / 30) * (1 - (q / REACH) * 0.5); }
          put(s.ch, T_.stone[clamp(Math.round((s.l * lum + z * 0.05) * 13), 0, 13)], s.x, s.y - z, 14);
        }
        for (const [q, name] of [[HOLE, 0], [LADDER, 1]]) { for (let y = -9; y <= 9; y += 3) { const w = Math.sqrt(1 - (y / 11) ** 2) * 21; put.block(P.ink, q.x - w, q.y + y - 1.5, w * 2, 3); } for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; put('=', T_.wood[clamp(Math.round((0.5 + 0.35 * Math.sin(a)) * lum * 13), 0, 13)], q.x + Math.cos(a) * 22, q.y + Math.sin(a) * 12, 13); } if (name) for (const x of [-7, 7]) for (let z = -4; z < 26; z += 8) put('H', T_.wood[Math.round(9 * lum)], q.x + x * 0.6, q.y - z, 14); }
        put.done();
      },
      items(at) {
        const out = [], add = (y, f) => out.push({ y, f }), square = !at;
        if (square) scenery(add); if (MK) MK.items(at || 0, add);
        for (const a of A) if (!a.inside && (!MK || at == null || MK.screen(a.x) === at)) add(a.y + a.oy + a.py + (a.under || 0), (put) => pointer(put, a));
        if (square) { add(word.y + 1, (put) => drawWord(put)); add(POST.y, (put) => sign(put)); }
        if (square) for (const k of conf) add(k.z > 0 ? 2000 : k.y, (put) => put.at('0', k.i % 4 === 0 ? P.red : k.i % 4 === 1 ? P.phosphor : P.beige, k.x, k.y - k.z, 15, k.a));
        out.sort((a, b) => a.y - b.y);
        const draw = (l) => (W) => { const put = MK ? MK.shift(letters(W), at) : letters(W); for (const o of l) o.f(put); put.done(); };
        return [{ feet: Hy + 1.9, f: draw(out.filter((o) => o.y <= Hy + 2)) }, { feet: Hy + 2.1, f: draw(out.filter((o) => o.y > Hy + 2)) }];
      },
    };
    function arrive(a) { if (a.crew) { if (a.crew.arrive) a.crew.arrive(a); return; } const w = where(); if (follow) { if (MK) MK.settle(a); return; } if (w === 'hats') { if (!a.hat) { a.hat = T; a.vz = 50; } } else if (w === 'bar') { if (!a.bar) { a.bar = T; a.vz = 50; } } else if (w === 'window' && !a.seen) { a.seen = true; due++; a.vz = 60; a.clicked = T; } }
    function win() {
      wonT = T; count = 1000000; follow = true; atRest = { x: Hx, y: Hy }; main.moved = 1; main.still = 0; for (const a of A) { a.vz = 70 + 50 * a.u; a.rest = false; a.wake = T + 1.6 + a.u; }
      for (let i = 0; i < 90; i++) { const a = hash(i, 1, 6) * TAU, v = 20 + hash(i, 2, 6) * 120; conf.push({ i, t: 0, x: WIN.x + (hash(i, 3, 6) - 0.5) * 150, y: WIN.y + 14 + hash(i, 4, 6) * 60, z: 120 + hash(i, 5, 6) * 60, vx: Math.cos(a) * v, vy: 10 + hash(i, 6, 6) * 46, vz: 30 + hash(i, 7, 6) * 60, a }); }
      [0, 7, 12, 16, 19, 24, 28].forEach((n, i) => tone('triangle', 146.8 * 2 ** (n / 12), 146.8 * 2 ** (n / 12), 2.4 - i * 0.14, 0.13, i * 0.07, 0.02)); tone('sine', 73, 73, 2.6, 0.2, 0, 0.05);
    }

    // ── drawing
    const b = (t, l) => t[clamp(Math.round(l * lum * 13), 0, 13)];
    function pointer(put, a) {
      const x = a.x + a.ox + a.px, y = a.y + a.oy + a.py, w = 1.1 * Math.sin(T * 0.6 + x * 0.01) * 0.05, g = a.a + w, dx = Math.sin(g), dy = -Math.cos(g), z = a.z + 8, quiet = stopT >= 0 && wonT < 0, c = quiet ? T_.bone[11] : b(T_.bone, 0.62 + 0.38 * Math.min(1, warm(x, y)));
      put.block(P.ink, x - 8, y - 1, 16, 4);
      if (a.bar) for (let q = 0; q < 3; q++) put.at('=', q % 2 ? P.beigeDim : P.redDim, x - dx * (17 + q * 6), y - z - dy * (17 + q * 6) * 0.8, 15, g);
      put.at('|', P.ink, x - dx * 9 + 1, y - z - dy * 9 + 2, 17, g); put.at('▲', P.ink, x + 1, y - z + 3, 25, g);
      put.at('|', c, x - dx * 9, y - z - dy * 9, 16, g); put.at('▲', T_.wood[5], x, y - z + 2, 21, g); put.at('▲', c, x, y - z, 21, g);
      if (a.hat) { const u = clamp((T - a.hat) * 3, 0, 1), hy = y - z - 13 - (1 - u) * 26; put.block(P.ink, x - 5, hy - 3, 10, 7); put('n', P.red, x, hy, 17); put('_', P.red, x, hy - 2, 19); }
      if (a.clicked && T - a.clicked < 0.3) for (const s of [-0.7, 0, 0.7]) put('.', P.beige, x + Math.sin(g + s) * 17, y - z - Math.cos(g + s) * 17, 14);
    }
    function drawWord(put, word = main.word) {
      if (word.gone && word.z < -6) return; const n = 'HERE', y = word.y - word.z, jig = T - word.bump < 0.3 ? Math.sin((T - word.bump) * 30) * 2 * (1 - (T - word.bump) / 0.3) : 0;
      if (!word.hung) put.block(P.ink, word.x - HALF, word.y - 2, HALF * 2 + 4, 6);
      for (let i = 0; i < 4; i++) { const x = word.x + (i - 1.5) * 20 + jig, lift = word.hung ? 0 : Math.max(0, Math.sin(T * 8 - i)) * Math.min(3, Math.abs(word.vx) / 60); put.block(P.ink, x - 10, y - 31 - lift, 20, 33); for (let q = 5; q > 0; q--) put.at(n[i], P.redDim, x + q * 0.7, y - 15 - lift + q * 0.8, 40, word.lean); put.at(n[i], P.red, x, y - 15 - lift, 40, word.lean); }
    }
    function sign(put) {
      for (let z = 2; z < 92; z += 9) { put.block(P.ink, POST.x - 6, POST.y - z - 5, 12, 10); put('H', b(T_.wood, 0.6), POST.x, POST.y - z, 14); }
      put.block(P.ink, POST.x - 48, POST.y - 98, 100, 32); for (let c = 0; c < 12; c++) { put('=', b(T_.wood, 0.75), POST.x - 44 + c * 8, POST.y - 98, 14); put('=', b(T_.wood, 0.5), POST.x - 44 + c * 8, POST.y - 65, 14); }
      [...'CLICK'].forEach((ch, i) => { put(ch, b(T_.red, 0.3), POST.x + (i - 2) * 17 + 1.5, POST.y - 79.5, 30); put(ch, b(T_.bone, 1), POST.x + (i - 2) * 17, POST.y - 81, 30); });
      if (!word.hung) for (const x of [-28, 28]) put('?', b(T_.bone, 0.6), POST.x + x, POST.y - 56, 13);
    }
    // a stall: its body, its side in shade, wares, and an awning the wind goes through
    function booth(put, x, y, w, h, name, k, i, sg, wares) {
      const x0 = x - w / 2, s = sway[i % 3].x, big = h > 60; put.block(P.ink, x0 - 4, y - h - 30, w + 18, h + 30);
      for (let z = 4; z < h; z += 9) for (let q = 0; q < 2; q++) put('|', b(T_.wood, 0.22 * k), x0 + w + 3 + q * 6, y - z - q * 4, 14);
      for (let z = 5; z < h - 2; z += 9) for (let c = 0; c * 8.5 < w; c++) { const low = z < h * 0.36, edge = c === 0 || (c + 1) * 8.5 >= w; put(edge ? '|' : low ? (z > h * 0.36 - 9 ? '=' : '#') : wares[Math.floor(hash(c, z, i) * wares.length)], edge || low ? b(T_.wood, (low ? 0.4 : 0.6) * k) : b(hash(c, i, z) < 0.5 ? T_.red : T_.bone, (0.5 + 0.4 * hash(c, z, 8)) * k), x0 + 4 + c * 8.5, y - z, 14); }
      for (let q = 0; q < 4; q++) for (let c = 0; c * 8 < w + 14; c++) { const st = Math.floor(c / 2) % 2, wv = Math.sin(T * 1.3 + c * 0.5 + q * 0.7) * s * 0.05 * (q + 1); put(q === 3 ? 'U' : '/', b(st ? T_.bone : T_.red, (0.95 - q * 0.13) * k), x0 - 2 + c * 8 + (3 - q) * 4 + wv, y - h - 20 + q * 8 + wv * 0.6, 15); }
      if (name) { const n = name.length * 9.5; put.block(P.ink, x - n / 2 - 6, y - h - 44, n + 12, 18); [...name].forEach((ch, c) => put(ch, b(T_.bone, k), x + (c - (name.length - 1) / 2) * 9.5, y - h - 35, 18)); }
      if (big) for (const lx of [x0 + 10, x0 + w - 10]) { const a = s * 0.02; put('|', b(T_.wood, 0.5), lx + a * 6, y - h + 10, 12); put('O', b(T_.bone, 1), lx + a * 14, y - h + 19, 17); put('o', b(T_.red, 1), lx + a * 14, y - h + 19, 11); }
    }
    function scenery(add) {
      // two more rows of market behind, smaller and dimmer, and the counter over their roofs
      for (let i = 0; i < 9; i++) add(120, (put) => booth(put, 250 + i * 98 + 20, 120, 78, 34, '', 0.3, i, 0, '.,:'));
      add(121, counter);
      for (let i = 0; i < 9; i++) add(160, (put) => booth(put, 236 + i * 102, 160, 86, 44, '', 0.52, i + 1, 0, '.:o,'));
      [[356, 'MIDI'], [470, 'GIFS'], [812, 'WIN'], [926, 'FREE']].forEach(([x, n], i) => add(206, (put) => booth(put, x, 206, 100, 64, n, 0.85, i, 0, 'o*%&:.')));
      add(WIN.y, window_);
      // the sides: hats on the left, the toolbar on the right
      add(300, (put) => booth(put, 246, 300, 96, 74, 'FREE HATS', 1, 1, 0, 'nnn.')); add(296, (put) => booth(put, 1030, 296, 108, 74, 'NEW TOOLBAR', 1, 2, 0, '===-'));
      add(410, (put) => booth(put, 238, 410, 96, 70, 'LINKS', 0.8, 0, 0, '<>[].')); add(408, (put) => booth(put, 1036, 408, 100, 70, 'COOL SITE', 0.8, 1, 0, '*+.:'));
      // the row in front, seen from behind: only its roofs
      for (let i = 0; i < 8; i++) add(560 + i, (put) => booth(put, 262 + i * 110, 560, 98, 62, '', 0.45, i, 0, '#='));
      // pennants from roof to roof
      for (const [x0, y0, x1, y1, k] of [[290, 160, 556, 86, 0], [724, 86, 990, 160, 2]]) add(431, (put) => { for (let i = 0; i <= 18; i++) { const u = i / 18, s = 4 * u * (1 - u), x = x0 + (x1 - x0) * u + s * sway[k].x * 0.6, y = y0 + (y1 - y0) * u + s * 26; put(i % 2 ? '.' : 'V', b(i % 4 ? T_.red : T_.bone, 0.85), x + (i % 2 ? 0 : sway[k].x * 0.1), y, i % 2 ? 12 : 18); } });
    }
    // seven wheels in a frame; a wheel turns when the one to its right goes over the top
    function counter(put) {
      const x0 = 640 - 3 * 34, y = 62, v = shown; put.block(P.ink, x0 - 32, y - 30, 270, 64); for (const px of [x0 - 10, x0 + 214]) for (let z = 0; z < 5; z++) { put.block(P.ink, px - 5, y + 30 + z * 9, 10, 10); put('H', b(T_.wood, 0.4), px, y + 36 + z * 9, 14); }
      for (let i = 0; i < 7; i++) {
        const p = 10 ** (6 - i), whole = Math.floor(v / p), low = v / p - whole, turn = p === 1 ? low : clamp((low - (1 - 1 / p)) * p, 0, 1), d = whole % 10, x = x0 + i * 34, on = T_.bone[stopT >= 0 && wonT < 0 ? 13 : 12];
        put(String(d), on, x, y - turn * 40, 48); if (turn > 0) put(String((d + 1) % 10), on, x, y + (1 - turn) * 40, 48);
      }
      put.block(P.ink, x0 - 32, y - 66, 270, 44); put.block(P.ink, x0 - 32, y + 21, 270, 30);
      for (let c = 0; c < 32; c++) { put('=', b(T_.red, 0.9), x0 - 24 + c * 8.2, y - 25, 15); put('=', b(T_.red, 0.6), x0 - 24 + c * 8.2, y + 25, 15); } for (let i = 0; i <= 7; i++) for (const q of [-14, 0, 14]) put('|', b(T_.red, 0.6), x0 - 17 + i * 34, y + q, 16);
    }
    // the prize window: a frame in dim gold, its shutter, and behind it a chair nobody sits on
    function window_(put) {
      const gold = MK ? MK.WON : T_.gold;
      const { x, y, w, h } = WIN, x0 = x - w / 2; put.block(P.ink, x0 - 10, y - h - 26, w + 28, h + 26);
      for (let z = 2; z < h + 4; z += 9) for (let q = 0; q < 2; q++) put('|', b(T_.wood, 0.25), x0 + w + 10 + q * 6, y - z - q * 4, 14);
      for (let c = 0; c * 8 <= w; c++) { for (const [z, l] of [[4, 0.5], [h * 0.3, 0.75], [h, 1]]) put('=', b(gold, l), x0 + c * 8, y - z, 16); put('#', b(T_.wood, 0.3), x0 + c * 8, y - 14, 14); put('#', b(T_.wood, 0.24), x0 + c * 8, y - 23, 14); }
      for (let z = 4; z <= h; z += 9) { put('H', b(gold, 0.9), x0, y - z, 16); put('H', b(gold, 0.7), x0 + w, y - z, 16); }
      const lo = h * 0.3 + 9, hi = h - 8, up = open * (hi - lo);
      if (open > 0) { for (let z = lo; z < hi; z += 10) for (let c = 1; c * 9 < w - 6; c++) put('.', gold[4], x0 + 4 + c * 9, y - z, 13); const cx = x, cy = y - lo + 2; [['|', -13, 34], ['|', -13, 24], ['|', -13, 14], ['|', -13, 4], ['_', -6, 18], ['_', 1, 18], ['_', 8, 18], ['|', 13, 9], ['|', 13, 2]].forEach(([ch, a, z]) => { put(ch, P.redDim, cx + a + 1.5, cy - z + 1, 20); put(ch, P.beige, cx + a, cy - z, 20); }); }
      for (let z = lo + up; z <= hi; z += 8) for (let c = 1; c * 8 < w; c++) { put.block(P.ink, x0 + c * 8 - 4, y - z - 4, 8, 8); put('-', b(T_.red, 0.55), x0 + c * 8, y - z, 15); }
      const line = stopT >= 0 && wonT < 0 && T - stopT > 2.4 ? '1 more' : T - please < 2 ? 'please wait' : ''; if (line) { put.block(P.ink, x - line.length * 7 - 8, y - 66, line.length * 14 + 16, 24); [...line].forEach((ch, i) => put(ch, P.beige, x + (i - (line.length - 1) / 2) * 13, y - 54, 25)); }
      [...'YOU HAVE WON'].forEach((ch, i) => { put(ch, b(T_.red, 0.35), x + (i - 5.5) * 13 + 1.5, y - h - 12.5, 23); put(ch, b(gold, 1), x + (i - 5.5) * 13, y - h - 14, 23); });
    }
    // straight into a later screen, to look at it: everybody counted, the window open, and they are with him
    S.skip = (x, y) => { count = shown = 1000000; stopT = wonT = T - 9; open = 1; follow = true; Hx = x; Hy = y; atRest = { x: 0, y: 0 }; MK.L.done = true; if (x > 3840) MK.found(); for (const a of A) { a.crew = null; a.seen = true; a.x = x - 60 - a.u * 170; a.y = 420 + hash(a.i, 5, 9) * 24; a.wake = 0; a.rest = false; } };
    S.MK = MK; return S;
  }
  kinds.crowd = () => crowd(null);

  // the market: one crowd for all its screens. Each area is a window on it, 1280 px further on; only the one Harold stands in goes a frame on
  let whole = null;
  kinds.market = ({ at }, place) => {
    const S = whole || (whole = crowd(WK_MARKET)), ox = at * 1280; let clock = S.clock;
    if (!clock) clock = S.clock = { t: 0 };
    return {
      crowd: S, solid: (c, r) => S.MK.solid(ox + (c + 0.5) * 8, (r + 1) * 16) || (at === 0 && S.solid(c, r)), lift: (x, y) => S.MK.lift(x + ox, y),
      step(dt, env) {
        clock.t += dt; const h = env.harold;
        S.step(dt, { t: clock.t, st: env.st, harold: { ...h, x: h.x + ox }, quacks: env.quacks.map((q) => ({ x: q.x + ox, y: q.y })), wind: (x, y) => env.wind(x - ox, y) });
        env.st.look[0] -= at * 160;
        // (past the last house, and back out of the lane, the road leads to the door one came in by)
        if ((S.MK.out && at === 3) || (at === -1 && h.x < 22)) { const e = (place.exits || []).find((x) => x.to); if (e) env.st.exit = e; }
      },
      ground(W, v) { if (at === 0) S.ground(W, v); S.MK.ground(W, [v[0] + ox, v[1], v[2] + ox, v[3]], at); },
      items: () => S.items(at),
    };
  };
})();
