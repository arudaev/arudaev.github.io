// live-ways.js – hidden ways out of the meadow. Two things stand in the grass and nothing explains them: a little hut, and a
// small ship stuck in the ice. Each answers a quack, a second one gets further, and the third opens it. Then it is a door:
// the place's exit with `needs` lets Harold through. How far it got is kept with the room, so it stays open for the night.
// A paper kite is tied to the hut by a long line. It hangs in the meadow's own wind, so one sees it before the hut.
//   { "kind": "way-hut",  "px": [x, y]: the middle of its foot, "flag": what is set when it is open }
//   { "kind": "way-ship", "px": [x, y]: the middle of its keel, "ice": [half its width, half its depth] in px, "flag" }
// Both are drawn in the meadow's dim colours; neither has a light of its own.
(function () {
  const { P, hash } = Webkeeper, { kinds, tints, tone, col, clamp, GR } = WK_LIVE, TAU = Math.PI * 2;
  const WOOD = tints([['ink', 'beigeDim', 0.25], ['ink', 'beigeDim', 0.55], 'beigeDim'], 6), ICE = tints([['ocean', 'beigeDim', 0.2], ['ocean', 'beigeDim', 0.5], ['ocean', 'beigeDim', 0.85]], 6);
  const RED = col(['ink', 'red', 0.62]), DARK = col(['ink', 'ocean', 0.35]), PAPER = col(['ink', 'beigeDim', 0.42]);
  const BREATH = 0.55;   // no quack is asked to wait longer than this for the next

  // what both share: three quacks, counted in the room's memory; `on(n)` is what the n-th does
  function three(d, room, env, r, up, on) {
    const keep = room.st().keep, id = 'way-' + d.flag, mem = keep[id] && typeof keep[id] === 'object' ? keep[id] : (keep[id] = { n: 0 });
    if (mem.n >= 3) room.st().flags[d.flag] = true;
    const S = { mem, since: 99,
      get open() { return mem.n >= 3; },
      targets: () => (mem.n >= 3 ? [] : [{ x: d.px[0], y: d.px[1], r, dots: 0, up, turning: S.since < BREATH, go() { mem.n++; S.since = 0; on(mem.n); if (mem.n >= 3) room.st().flags[d.flag] = true; } }]),
      tick(dt) { S.since += dt; },
      // a shake that dies down
      shake: (amp, secs) => (S.since < secs ? Math.sin(S.since * 38) * amp * (1 - S.since / secs) : 0) };
    return S;
  }
  // (its next line takes the place of its last)
  const say = (room, text, who, secs) => { const st = room.st(); st.sayings = st.sayings.filter((x) => x.who !== who); room.say(text, who, secs); };
  const knock = (f, at) => { tone('square', f, f * 0.6, 0.05, 0.05, at); tone('sine', f * 0.5, f * 0.3, 0.09, 0.14, at); };

  // ── the hut, with a heart in its door. 1: somebody is in there. 2: the door gives a hand's width, and is pulled shut again
  // to a crack. 3: it flushes, the door swings open, and nobody is in there
  kinds['way-hut'] = (d, place, room, env) => {
    const [x0, y0] = d.px, who = { id: 'hut', x: x0, y: y0, up: 80 };
    // the kite: a weight on a line, pushed by the wind and pulled back to where it likes to hang (px from the roof)
    const HOME = [62, -78], KITE = { x: HOME[0], y: HOME[1], vx: 0, vy: 0, a: 0.3, tail: Array.from({ length: 5 }, () => 0) };
    let door = 0;   // how far the door is open, 0 to 1
    const S = three(d, room, env, 34, 0, (n) => {
      if (n === 1) { knock(210, 0); knock(210, 0.13); say(room, "it's occupied.", who, 1.8); }
      else if (n === 2) { knock(190, 0); tone('sawtooth', 120, 190, 0.3, 0.03, 0.06); say(room, 'almost.', who, 1.6); }
      else { for (let i = 0; i < 5; i++) tone('sawtooth', 420 - i * 60, 90, 0.5, 0.025, i * 0.06); tone('sine', 300, 70, 0.8, 0.09, 0.05); knock(150, 0.55); }
    });
    door = S.open ? 1 : S.mem.n === 2 ? 0.16 : 0;
    return { grass: true, targets: S.targets,
      // (its walls; once it is open one walks in from the front)
      solid: (c, r) => { const x = (c + 0.5) * 8, y = (r + 1) * 16; return Math.abs(x - x0) < 30 && y > y0 - 34 && y <= y0 + 2 && !(S.open && Math.abs(x - x0) < 18); },
      step(dt) { S.tick(dt); const to = S.open ? 1 : S.mem.n === 2 ? (S.since < 0.35 ? 0.42 : 0.16) : 0; door += clamp(to - door, -dt * 3, dt * 3);
        const K = KITE, w = env.wind ? env.wind(x0 + K.x, y0 - 66 + K.y) : [0, 0], n = Math.max(1, Math.ceil(dt * 60)), h = dt / n;
        for (const q of env.quacks) { const dx = x0 + K.x - q.x, far = Math.hypot(dx, y0 - 66 + K.y - q.y); if (far < 230) { K.vx += (dx < 0 ? -1 : 1) * 16; K.vy -= 26; } }
        for (let i = 0; i < n; i++) { K.vx += ((HOME[0] - K.x) * 2.2 - K.vx * 1.5 + w[0] * 26) * h; K.vy += ((HOME[1] - K.y) * 2.6 - K.vy * 1.7 - Math.abs(w[0]) * 12) * h; K.x += K.vx * h; K.y += K.vy * h; }
        K.x = clamp(K.x, 34, 92); K.y = clamp(K.y, -108, -56); K.a += (0.3 + K.vx * 0.012 - K.a) * Math.min(1, dt * 3);
        // (each bow of its tail follows the one before it)
        for (let i = 0, a = K.a - 0.5 - K.vx * 0.02; i < 5; i++) { K.tail[i] += (a - K.tail[i]) * Math.min(1, dt * (4 - i * 0.5)); a = K.tail[i] + 0.1; } },
      stand: (add) => add(y0, (put) => {
        // its line, slack in the middle, then the kite and its tail
        { const K = KITE, kx = x0 + K.x, ky = y0 - 66 + K.y, rx = x0 + 20, ry = y0 - 64, sag = 12, at = (u) => [rx + (kx - rx) * u, ry + (ky + 4 - ry) * u + sag * 4 * u * (1 - u)];
          for (let i = 0; i < 9; i++) { const [ax, ay] = at(i / 9), [bx, by] = at((i + 1) / 9); put.at('|', P.ink, (ax + bx) / 2 + 1, (ay + by) / 2 + 1, 14, Math.atan2(bx - ax, ay - by)); put.at('|', WOOD[4], (ax + bx) / 2, (ay + by) / 2, 13, Math.atan2(bx - ax, ay - by)); }
          // (paper: a dim sheet between four sticks, so that it reads as a kite from the path)
          const c = Math.cos(K.a), s = Math.sin(K.a), k = (ch, col, u, v, size, a = 0) => put.at(ch, col, kx + u * c - v * s, ky + u * s + v * c, size, K.a + a);
          for (const [grow, ink] of [[3, P.ink], [0, PAPER]]) for (let v = -18 - grow; v <= 22 + grow; v += 2) { const half = (v < -4 ? (v + 18 + grow) * 0.95 : (22 + grow - v) * 0.52); for (let u = -half; u <= half; u += 2) put.block(ink, kx + u * c - v * s - 1.5, ky + u * s + v * c - 1.5, 3, 3); }
          for (const v of [-13, -3, 7, 16]) k('|', WOOD[4], 0, v, 13); for (const u of [-8, 0, 8]) k('-', WOOD[4], u, -4, 14); k('v', RED, 0, 3, 16);
          let tx = kx - 23 * s, ty = ky + 23 * c; for (let i = 0; i < 5; i++) { const a = K.tail[i]; tx -= Math.sin(a) * 9; ty += Math.cos(a) * 9; put.at(i % 2 ? '|' : 'x', i % 2 ? WOOD[4] : RED, tx, ty, 14, a); } }
        const x = x0 + S.shake(S.mem.n === 3 ? 3 : 2, 0.45), w = 15 * (1 - door);   // w: what one sees of the door's width
        put.block(P.ink, x - 26, y0 - 68, 52, 70);
        for (let z = 5; z < 54; z += 10) for (const c of [-1, 1]) put('|', WOOD[4], x + c * 20, y0 - z, 16);
        for (let c = -3; c <= 3; c++) { put('/', WOOD[5], x + c * 8, y0 - 60, 16); put('_', WOOD[3], x + c * 8, y0 - 54, 16); }
        // behind the door it is dark, and it goes on further than a hut should
        if (door > 0.05) { put.block(DARK, x - 15, y0 - 50, 30, 50); for (let k = 1; k < 4; k++) { const q = 15 - k * 3.6; for (const s of [-1, 1]) put('|', WOOD[Math.max(0, 2 - k)], x + s * q, y0 - 22 - k * 3, 26 - k * 5); } }
        if (w > 1) {
          put.block(P.ink, x - 15, y0 - 50, w * 2, 50);
          for (let z = 7; z < 50; z += 10) for (let c = 0; c < 3; c++) put(z > 42 ? '=' : ':', WOOD[2], x - 15 + (w * 2 * (c + 0.5)) / 3, y0 - z, 16);
          if (door < 0.5) { put('v', RED, x - 15 + w, y0 - 38, 20); put('.', WOOD[5], x - 15 + w * 1.75, y0 - 24, 16); }
        } else for (let z = 7; z < 50; z += 10) put('|', WOOD[4], x - 20, y0 - z, 18);   // (swung right round, against the wall)
      }),
    };
  };

  // ── the ship. 1: a crack runs out from the hull. 2: it branches, and the ship rights itself a little. 3: the ice breaks into
  // floes, the ship sits free, and rocks
  kinds['way-ship'] = (d, place, room, env) => {
    const [x0, y0] = d.px, [A, D] = d.ice, who = { id: 'ship', x: x0, y: y0, up: 88 }, TILT = [-0.17, -0.12, -0.05, 0], ice = [], cracks = [];
    // the sheet it is stuck in, its edge ragged; every mark knows which floe it belongs to
    for (let y = -D + 4; y < D; y += 7) for (let x = -A + 4; x < A; x += 8) {
      const e = Math.hypot(x / A, y / D) + (hash(x, y, 3) - 0.5) * 0.16; if (e > 1) continue;
      ice.push({ x: x + (hash(x, y, 4) - 0.5) * 3, y, e, f: Math.floor(((Math.atan2(y * GR, x) + Math.PI) / TAU) * 7) % 7, ch: e > 0.86 ? '-' : "-_.'  "[Math.floor(hash(x, y, 5) * 6)], l: 1 + Math.floor(hash(x, y, 6) * 3) + (e > 0.86 ? 2 : 0) });
    }
    // three cracks a quack, from the hull to the edge
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU - Math.PI, n = k % 3 === 0 ? 1 : 2; for (let u = 0.3; u < 1; u += 0.075) { const b = a + (hash(k, u * 40, 7) - 0.5) * 0.24; cracks.push({ x: Math.cos(b) * A * u, y: (Math.sin(b) * D * u), n, u }); } }
    let ang = 0, T = 0;
    const S = three(d, room, env, 52, 0, (n) => {
      tone('square', 900 - n * 160, 120, 0.06, 0.06); tone('triangle', 380 - n * 60, 60, 0.24 + n * 0.1, 0.14, 0.03); for (let i = 0; i < n * 2; i++) tone('square', 1500 - i * 170, 500, 0.025, 0.03, 0.08 + i * 0.05);
      if (n === 1) say(room, 'krk.', who, 1.1); else if (n === 2) say(room, 'krrrk.', who, 1.3); else tone('sine', 70, 110, 0.9, 0.12, 0.25);
    });
    ang = TILT[S.mem.n];
    const HULL = [[-44, 0, '\\'], [-34, 0, '='], [-24, 0, '='], [-14, 0, '='], [-4, 0, '='], [6, 0, '='], [16, 0, '='], [26, 0, '='], [36, 0, '='], [46, 0, '/'], [-34, 1, '\\'], [-24, 1, '_'], [-14, 1, '_'], [-4, 1, '_'], [6, 1, '_'], [16, 1, '_'], [26, 1, '_'], [36, 1, '/']];
    return { grass: true, targets: S.targets,
      solid: (c, r) => { const x = (c + 0.5) * 8, y = (r + 1) * 16; return Math.abs(x - x0) < 46 && y > y0 - 12 && y <= y0 + 8 && !S.open; },
      step(dt) { S.tick(dt); T += dt; ang += (TILT[S.mem.n] - ang) * Math.min(1, dt * 6); },
      lie(put) {
        if (S.open) for (const m of ice) if (m.e < 0.9) put.block(DARK, x0 + m.x - 5, y0 + m.y - 4, 10, 8);
        const free = S.open ? clamp(S.since / 0.5, 0, 1) : 0, n = S.mem.n;
        for (const m of ice) {
          const a = ((m.f + 0.5) / 7) * TAU - Math.PI, go = free * 9, x = x0 + m.x + Math.cos(a) * go, y = y0 + m.y + (Math.sin(a) * go) / GR;
          put.block(m.e > 0.86 ? ICE[1] : ICE[0], x - 5, y - 4, 10, 8); if (m.ch !== ' ') put(m.ch, ICE[m.l], x, y, 14);
        }
        // (a crack runs out from the hull; it is there in half a second, and stays)
        if (!S.open) for (const c of cracks) if (c.n <= n && (c.n < n || c.u < 0.3 + S.since * 2.4)) { put.block(P.ink, x0 + c.x - 4, y0 + c.y - 2, 8, 4); }
      },
      stand: (add) => add(y0 + 4, (put) => {
        const rock = S.open ? Math.sin(T * 0.9) * 0.018 : 0, a = ang + rock + S.shake(0.035, 0.5), c = Math.cos(a), s = Math.sin(a), at = (ch, k, x, z, size) => put.at(ch, k, x0 + x * c + z * s, y0 + x * s - z * c, size, a);
        // a body behind the marks, so that no ice shows through
        for (let z = 2; z < 24; z += 3) { const w = 34 + z * 0.55; for (let x = -w; x <= w; x += 6) put.block(P.ink, x0 + x * c + z * s - 4, y0 + x * s - z * c - 2, 8, 5); }
        for (const [x, row, ch] of HULL) at(ch, row ? WOOD[2] : WOOD[4], x, row ? 7 : 19, 17);
        for (const x of [-18, 0, 18]) at('o', WOOD[1], x, 12, 12);
        // a cabin, a chimney that has gone out, the mast with its rope, and a small flag nobody can read
        for (const [ch, x, z, k] of [['[', -26, 32, 4], ['#', -18, 32, 2], ['#', -10, 32, 2], [']', -2, 32, 4], ['_', -22, 41, 4], ['_', -14, 41, 4], ['_', -6, 41, 4], ['H', -20, 48, 3]]) at(ch, WOOD[k], x, z, 16);
        for (let z = 30; z < 68; z += 11) at('|', WOOD[4], 14, z, 17); at('+', WOOD[4], 14, 54, 18); at('-', WOOD[3], 6, 54, 17); at('-', WOOD[3], 22, 54, 17);
        for (let k = 1; k < 5; k++) at('\\', WOOD[1], 14 + k * 6.5, 64 - k * 8.5, 13);
        at('~', RED, 20, 70, 15);
        if (!S.open) for (const x of [-34, -22, -4, 12, 32]) at('v', ICE[4], x, 13, 13);
      }),
    };
  };
})();
