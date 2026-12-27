// live-fair.js – the Offline Fair, one moment of it (places/new-1.json): a closed fairground at night whose gate says NO. The gate
// is the engine's: its plate, its word and its bar stand in the place file (lib/live.js, plate and bar). Here is what is the fair's
// own: the boards, the stalls, the arch, the ride's floor and mast, the cable and the lights. The ride and its switch are the engine's
// too: it says ON already, but on the wrong side of the ride. Read as ON at the cable, it lights everything in one growing circle.
// Everything is painted twice, dark and lit; the circle only decides which of the two is shown (lib/live.js draws).
(function () {
  const { P, hash } = Webkeeper, { tone, col, clamp, GR, REACH, kinds, mat, dist, BONE, GLOW, HOT } = WK_LIVE, TAU = Math.PI * 2;
  const CX = 640, CY = 262, RR = 200, RISE = 12;                       // the ride: its middle, its radius on the ground, how high its floor is
  const GY = 496, G0 = 592, G1 = 688;                                   // the fence's line, and the gate's two posts
  const NO = { x: 640, y: 572 };                                        // where NO lies, for its red light
  const CABLE = CX + 134;                                               // where the live cable ends, on the ride's east side

  // ── matter: how it looks in the dark, and lit
  const M = {
    plank: mat(['ink', ['ink', 'inkUp', 0.9], 'beigeDim'], [['ink', 'beigeDim', 0.25], ['beigeDim', 'redDim', 0.25], 'beige']),
    wood: mat(['ink', ['ink', 'beigeDim', 0.32], 'beigeDim'], [['ink', 'beigeDim', 0.4], 'beigeDim', 'beige']),
    red: mat(['ink', ['ink', 'redDim', 0.42], 'redDim'], [['ink', 'redDim', 0.6], ['redDim', 'red', 0.5], ['red', 'beige', 0.25]]),
    bone: BONE,
    teal: mat(['ink', ['ink', 'ocean', 0.8], 'tealUp'], [['ink', 'ocean', 0.9], 'tealUp', 'tealHi']),
  };
  const BULB = [col('beige'), col('phosphor'), col(['red', 'beige', 0.15])], DEADB = col(['ink', 'beigeDim', 0.36]), WIRE = [col(['ink', 'beigeDim', 0.24]), col(['ink', 'beigeDim', 0.62])];

  // ── what stands still, once: the planks with the light that will fall on them
  const STALLS = [[250, 150, 108, 'HOOP'], [395, 134, 104, 'DUCKS'], [540, 126, 104, 'TEAS'], [690, 126, 104, 'HATS'], [835, 134, 108, 'PIES'], [985, 150, 108, 'RIFLE'], [330, 392, 92, 'FLOSS'], [946, 392, 92, 'LUCK']];
  const litAt = (x, y) => { let l = 0.2; l += 0.55 * Math.max(0, 1 - dist(x, y, CX, CY) / 380); for (const s of STALLS) l += 0.42 * Math.max(0, 1 - dist(x, y, s[0], s[1] + 14) / 110); l += 0.35 * Math.max(0, 1 - dist(x, y, 640, GY + 30) / 170); return l; };
  const shadeAt = (x, y) => { let s = 0; for (const [a, b, w] of STALLS) if (y > b - 2 && y < b + 26 && Math.abs(x - a - 10) < w / 2 + 12) s = Math.max(s, 0.45 * (1 - (y - b) / 28)); const e = dist(x, y, CX + 16, CY + 26) / (RR + 14); if (e < 1) s = Math.max(s, 0.5); if (y > GY && y < GY + 16 && (x < G0 || x > G1)) s = Math.max(s, 0.3); return s; };
  let PLANKS = null;
  const planks = () => { const out = []; for (let j = 0; j < 52; j++) for (let i = 0; i < 100; i++) {
    const x = 140 + i * 10 + (j % 2) * 3, y = 58 + j * 13; if (dist(x, y, CX, CY) < RR - 4 || dist(x, y + 0, CX, CY + RISE) < RR - 6) continue;
    // boards of uneven length, their ends one above the other nowhere
    const end = (i + Math.floor(hash(j, 1, 7) * 9)) % (7 + Math.floor(hash(j, 2, 7) * 4)) === 0;
    out.push({ x, y, ch: end ? '|' : hash(i, j, 3) < 0.12 ? '-' : '_', l: clamp(litAt(x, y) - shadeAt(x, y) + (hash(i, j, 4) - 0.5) * 0.12, 0.05, 1), n: hash(i, j, 5) });
  } return out; };
  // the ride's floor: rings of marks that go round with it, in twelve wedges
  const FLOOR = [];
  for (let r = 22; r < RR - 6; r += 12) { const n = Math.round((TAU * r) / 11); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; FLOOR.push({ r, a, w: Math.floor((a / TAU) * 12) % 2, n: hash(i, r, 5) }); } }

  kinds.fair = (d, place, room, env) => {
    if (!PLANKS) PLANKS = planks();
    // (dense: grass has grown over the boards; they show only where people walked – round NO, through the gate, round the ride and the stalls)
    const wild = (x, y) => (hash(Math.round(x), Math.round(y), 9) - 0.5) * 46, trod = (p) => { const w = wild(p.x, p.y); return dist(p.x, p.y, NO.x, NO.y) < 150 + w || (Math.abs(p.x - 640) < 62 + w * 0.5 && p.y > GY - 60 && p.y < NO.y) || dist(p.x, p.y, CX, CY) < RR + 58 + w || STALLS.some(([x, y, sw]) => Math.abs(p.x - x) < sw / 2 + 14 + w * 0.5 && p.y > y - 4 && p.y < y + 34 + w * 0.4); }, dense = d.dense ? PLANKS.filter(trod) : null;
    const flags = () => room.st().flags, ride = env.thing(d.ride);
    // on: when the lights came on (from a memory: long ago) · fizz: when it last said NO at the cable
    let on = flags().lit ? -1000 : null, T = 0, view = [0, 0, 1280, 720], spark = [], next = 1.5, fizz = -9, wrong = !!flags().wrong;
    const H = { x: 0, y: 0 }, sway = Array.from({ length: 4 }, () => ({ x: 0, v: 0 }));
    const tick = Array.from({ length: 11 }, (_, i) => ({ x: 420 + hash(i, 1, 2) * 440, y: 520 + hash(i, 2, 2) * 160, vx: 0, vy: 0, z: 0, vz: 0, a: hash(i, 3, 2) * 6, i }));
    const isOn = () => !!flags().open;                                  // the gate says ON
    const at = (r, a) => [CX + r * Math.cos(a), CY + (r * Math.sin(a)) / GR];
    const R = () => (on === null ? -1 : (T - on) * 330);
    const S = {
      get on() { return on !== null; },
      solid: (c, r) => { const x = (c + 0.5) * 8, y = (r + 1) * 16; return Math.abs(x - CX) < 15 && Math.abs(y - CY) < 13; },
      step(dt, env) {
        T = env.t; const h = env.harold; H.x = h.x; H.y = h.y;
        for (const q of env.quacks) {
          for (const k of tick) { const d = dist(k.x, k.y, q.x, q.y); if (d < REACH) { const p = 90 * (1 - d / REACH); k.vx += ((k.x - q.x) / (d + 8)) * p * 1.6; k.vy += ((k.y - q.y) / (d + 8)) * p * 1.6; k.vz = 40 + p; } } }
        // the engine reads the switch where it lies at the cable: ON lights it, NO only fizzes
        if (flags().lit && on === null) { on = T; chord(); }
        if (flags().wrong && !wrong) { fizz = T; tone('sawtooth', 900, 120, 0.16, 0.05); } wrong = !!flags().wrong;
        flags().alight = on !== null && T > on; flags().fizz = T - fizz < 5 && env.thing(d.switch).half % 2 === 1;
        // the wind in the strings, the tickets on the boards
        sway.forEach((s, i) => { const w = env.wind([300, 520, 760, 980][i], 300); s.v += (-7 * s.x - 0.9 * s.v + w[0] * 26) * dt; s.x += s.v * dt; });
        for (const k of tick) { const w = env.wind(k.x, k.y), f = Math.max(0, Math.hypot(w[0], w[1]) - 1.1); k.vx += (w[0] * f * 90 - k.vx * (k.z > 0 ? 0.8 : 4)) * dt; k.vy += (w[1] * f * 40 - k.vy * (k.z > 0 ? 0.8 : 4)) * dt; if (f > 0.35 && k.z <= 0) k.vz = 18 + 20 * hash(k.i, Math.floor(T), 4); k.vz -= 95 * dt; k.z = Math.max(0, k.z + k.vz * dt); if (!k.z && k.vz < 0) k.vz = 0; k.x += k.vx * dt; k.y += k.vy * dt; k.a += k.vx * dt * 0.06; if (k.x > 1010) k.x = 300; if (k.x < 290) k.x = 1000; k.y = clamp(k.y, 512, 700); }
        // the cable's end spits now and then; with NO at it, it only fizzes
        if (T > next && on === null) { const n = Math.floor(T * 60); next = T + 2 + hash(n, 1, 1) * 2; for (let i = 0; i < 6; i++) spark.push({ x: CX + RR + 6, y: CY - 4, z: 10, vx: (hash(n, i, 2) - 0.6) * 90, vz: 30 + hash(n, i, 3) * 60, t: T }); }
        for (const s of spark) { s.x += s.vx * dt; s.vz -= 170 * dt; s.z += s.vz * dt; } spark = spark.filter((s) => s.z > 0 && T - s.t < 1.2);
      },
      floor(put, v) {
        view = v; lit.r = R(); const redNO = isOn() ? 0 : 1;
        for (const p of dense || PLANKS) {
          if (p.x < v[0] - 10 || p.x > v[2] + 10 || p.y < v[1] - 10 || p.y > v[3] + 10) continue;
          const g = redNO * Math.max(0, 1 - dist(p.x, p.y, NO.x, NO.y) / 175), gl = !redNO ? Math.max(0, 1 - dist(p.x, p.y, 640, GY + 40) / 200) : 0, near = Math.max(0, 1 - dist(p.x, p.y, H.x, H.y) / 110);
          put(p.ch, paint(M.plank, p.x, p.y, p.l, 0.16 + p.n * 0.12 + near * 0.3, g, gl), p.x, p.y, 13);
        }
      },
      lie(put, v) {
        const A = ride.a;
        // the ride: its thick edge, then its floor
        const n = 104; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, x = CX + Math.cos(a) * RR, y = CY + (Math.sin(a) * RR) / GR; put.block(P.ink, x - 5, y - RISE, 10, RISE + 4); const k = Math.floor(((a - A) / TAU) * 48) & 1; for (let z = 0; z < 3; z++) put(z === 1 && k ? 'o' : '=', paint(k ? M.bone : M.red, x, y, 0.55 - z * 0.12, 0.34 - z * 0.09, 0, 0, lit.r > 0 && z === 1), x, y - RISE + z * 6 + 1, 12); }
        for (const f of FLOOR) { const [x, y] = at(f.r, f.a + A); if (y < v[1] - 10 || x < v[0] - 10 || x > v[2] + 10) continue; const near = Math.max(0, 1 - dist(x, y, H.x, H.y) / 110); put(f.w ? '+' : ':', paint(f.w ? M.red : M.plank, x, y, 0.4 + 0.3 * litAt(x, y) + f.n * 0.1, 0.2 + f.n * 0.1 + near * 0.32, 0, 0), x, y - RISE, 13); }
      },
      over(put) {
        const redNO = isOn() ? 0 : 1;
        for (const k of tick) { const g = redNO * Math.max(0, 1 - dist(k.x, k.y, NO.x, NO.y) / 190); put.at(k.i % 3 ? '=' : '#', paint(M.bone, k.x, k.y, 0.75, 0.45, g, 0), k.x, k.y - k.z, 13, k.a); }
      },
      stand: (add) => stands(add),
    };
    const chord = () => { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone('triangle', 130.8 * 2 ** (n / 12), 130.8 * 2 ** (n / 12), 2.6 - i * 0.16, 0.13, i * 0.085, 0.02)); tone('sine', 65, 65, 3, 0.2, 0, 0.05); };
    // ── paint: dark, lit, or in the circle's bright front; red and green are the two pools the gate throws before that
    const lit = { r: -1, x: CABLE, y: CY };
    function paint(m, x, y, b, d, red, green, bulb) {
      const k = lit.r - dist(x, y, lit.x, lit.y);
      if (k > 0) return k < 34 ? HOT : bulb ? HOT : m.l[clamp(Math.round(b * 11), 0, 11)];
      if (green > 0.04) return m.l[clamp(Math.round(green * 7), 0, 11)];
      if (red > 0.04) return GLOW[clamp(Math.round(red * 9), 0, 11)];
      return m.d[clamp(Math.round(d * 11), 0, 11)];
    }
    const shone = (x, y) => lit.r > dist(x, y, lit.x, lit.y);
    const bulb = (put, x, y, gx, gy, i) => { const s = shone(gx, gy); put(s ? 'O' : 'o', s ? BULB[i % 3] : DEADB, x, y, s ? 15 : 12); };
    // a string of bulbs from one height to another: it hangs, and the wind has it
    function string(put, x0, y0, z0, x1, y1, z1, n, sag, w, seed) {
      for (let i = 0; i <= n; i++) { const u = i / n, b = 4 * u * (1 - u), gx = x0 + (x1 - x0) * u, gy = y0 + (y1 - y0) * u, x = gx + b * w, y = gy - (z0 + (z1 - z0) * u) + b * sag; if (i % 2) put('.', WIRE[shone(gx, gy) ? 1 : 0], x, y - 3, 14); else bulb(put, x, y, gx, gy, (i >> 1) + seed); }
    }
    function stall(put, x, y, w, name, i) {
      const h = 58, x0 = x - w / 2, l = 0.62;
      put.block(P.ink, x0 - 2, y - h - 26, w + 16, h + 26);
      for (let z = 4; z < h; z += 9) for (let q = 0; q < 2; q++) put('|', paint(M.wood, x, y, 0.22, 0.2, 0, 0), x0 + w + 3 + q * 6, y - z - q * 3, 13);   // its side, in shade
      const open = shone(x, y);
      for (let z = 4; z < h - 4; z += 8) for (let c = 0; c * 8 < w; c++) { const cx = x0 + 4 + c * 8, edge = c === 0 || (c + 1) * 8 >= w, low = z < 24; put(edge ? '|' : low ? '=' : open ? (hash(c, z, i) < 0.4 ? "o*&%"[Math.floor(hash(z, c, i) * 4)] : ' ') : '-', paint(edge || low ? M.wood : i % 2 ? M.teal : M.red, x, y, low ? l - 0.1 : 0.7, low ? 0.36 : 0.22, 0, 0), cx, y - z, 13); }
      // the awning: stripes, thick at its lip
      for (let q = 0; q < 4; q++) for (let c = 0; c * 8 < w + 12; c++) { const st = Math.floor(c / 2) % 2; put(q === 3 ? 'u' : '/', paint(st ? M.bone : M.red, x, y, 0.85 - q * 0.1, 0.42 - q * 0.05, 0, 0), x0 - 2 + c * 8 + (3 - q) * 3, y - h - 18 + q * 8, 14); }
      for (let c = 0; c < name.length; c++) put(name[c], paint(M.bone, x, y, 1, 0.75, 0, 0), x + (c - (name.length - 1) / 2) * 10, y - h - 30, 17);
      for (let c = 0; c < w / 14; c++) bulb(put, x0 + 6 + c * 14, y - h + 14, x, y, c + i);
    }
    function stands(add) {
      const w = sway.map((s) => s.x);
      STALLS.forEach(([x, y, ww, nm], i) => add(y, (put) => stall(put, x, y, ww, nm, i)));
      // the fence, the gate
      for (let x = 330; x < 960; x += 20) { if (x > G0 - 14 && x < G1 + 8) continue; add(GY, (put) => { for (let z = 4; z < 36; z += 10) { put.block(P.ink, x - 5, GY - z - 6, 20, 11); put('H', paint(M.wood, x, GY, 0.6, 0.38, 0, 0), x, GY - z, 14); put(z > 8 ? '=' : '-', paint(M.wood, x, GY, 0.42, 0.26, 0, 0), x + 10, GY - z, 14); } }); }
      add(GY + 1, (put) => {
        const g = isOn() ? 1 : 0, red = g ? 0 : 0.42;
        // the arch, and FAIR over it
        put.block(P.ink, G0 - 10, GY - 132, G1 - G0 + 20, 36);
        for (const x of [G0, G1]) for (let z = 4; z < 100; z += 9) { put.block(P.ink, x - 8, GY - z - 5, 16, 10); put('[', paint(M.wood, x, GY, 0.7, 0.5, z < 50 ? red : 0, 0), x - 4, GY - z, 15); put(']', paint(M.wood, x, GY, 0.4, 0.3, 0, 0), x + 4, GY - z, 15); }
        for (let c = 0; c < 14; c++) { put('=', paint(M.red, 640, GY, 0.8, 0.5, 0, 0), G0 - 4 + c * 8, GY - 131, 15); put('=', paint(M.red, 640, GY, 0.6, 0.4, 0, 0), G0 - 4 + c * 8, GY - 99, 15); }
        [...'FAIR'].forEach((ch, i) => { put(ch, paint(M.red, 640, GY, 0.4, 0.3, 0, 0), 640 + (i - 1.5) * 22, GY - 113, 32); put(ch, g ? P.phosphor : paint(M.bone, 640, GY, 1, 0.72, 0, 0), 640 + (i - 1.5) * 22 - 1, GY - 115, 32); });
        // the gate's own string: its battery is good for six bulbs
        for (let i = 0; i < 7; i++) { const u = i / 6, x = G0 + 8 + u * (G1 - G0 - 16), y = GY - 92 + 4 * u * (1 - u) * 14, s = g || shone(x, GY); put(s ? 'O' : 'o', s ? BULB[g && !shone(x, GY) ? 1 : i % 3] : DEADB, x, y, s ? 15 : 12); }
      });
      // the ride: a mast, ten poles with their strings, and the seats between them – all of it goes round
      const NP = 10, top = 178, tip = [CX + w[1] * 0.2, CY];
      add(CY, (put) => { for (let z = RISE; z < top; z += 9) { put.block(P.ink, CX - 9, CY - z - 6, 18, 11); for (const q of [-5, 3]) put(Math.floor(z / 9) % 3 ? '|' : '#', paint(q < 0 ? M.bone : M.red, CX, CY, q < 0 ? 0.9 : 0.5, q < 0 ? 0.5 : 0.35, 0, 0), CX + q + 1, CY - z, 15); } put('*', shone(CX, CY) ? HOT : DEADB, tip[0], CY - top - 6, 30); });
      for (let i = 0; i < NP; i++) {
        const a = (i / NP) * TAU + 0.31 + ride.a, [x, y] = at(RR - 9, a), [x2, y2] = at(RR - 9, a + TAU / NP), hh = 78;
        add(y, (put) => { for (let z = RISE; z < hh; z += 9) { put.block(P.ink, x - 4, y - z - 5, 8, 10); put('|', paint(i % 2 ? M.red : M.bone, x, y, 0.8, 0.5, 0, 0), x, y - z, 16); } put('o', paint(M.bone, x, y, 1, 0.6, 0, 0), x, y - hh - 3, 16); });
        add(Math.max(y, y2), (put) => string(put, x, y, hh, x2, y2, hh, 8, 12, w[1] * 0.5, i));
        add(y - 1, (put) => string(put, x, y, hh, tip[0], CY, top, 16, 16, w[2] * 0.8, i));
        const b = a + TAU / NP / 2, [cx, cy] = at(RR * 0.8, b), sw = Math.abs(Math.atan2(Math.sin(b - Math.PI - ride.a), Math.cos(b - Math.PI - ride.a))) < 0.5; if (sw) continue;
        // (a seat for a duck: they rise and sink once the ride goes)
        add(cy, (put) => { const z = RISE + 7 + (on !== null ? 9 * (0.5 - 0.5 * Math.cos((T - on) * 1.5 + i * 1.9)) * clamp((T - on - 1.3) / 2, 0, 1) : 0); for (let q = z + 14; q < 62; q += 8) put(':', paint(M.bone, cx, cy, 0.5, 0.26, 0, 0), cx, cy - q, 13); put.block(P.ink, cx - 13, cy - z - 8, 26, 14); ['\\', '_', '_', '/'].forEach((ch, j) => put(ch, paint(i % 2 ? M.bone : M.red, cx, cy, 0.95, 0.5, 0, 0), cx - 10 + j * 7, cy - z, 17)); });
      }
      // strings from the mast to the stalls and to the gate; one has come loose and swings
      [[250, 150, 92, 0], [540, 126, 92, 1], [835, 134, 92, 2], [985, 150, 92, 3], [330, 392, 92, 0], [946, 392, 92, 3]].forEach(([x, y, z, k], i) => add(Math.min(y, CY) - 2, (put) => string(put, CX, CY, top, x, y, z, 30, 44, w[k] * 1.4, i)));
      add(GY + 2, (put) => { for (let i = 0; i < 8; i++) { const s = i * 9, x = G1 + 12 + Math.sin(w[2] * 0.045) * s, y = GY - 96 + Math.cos(w[2] * 0.045) * s; if (i % 2) put('.', DEADB, x, y, 12); else bulb(put, x, y, G1, GY, i); } });
      // the box the cable comes from
      add(CY + 10, (put) => { put.block(P.ink, 892, CY - 32, 46, 42); for (let j = 0; j < 4; j++) for (let c = 0; c < 5; c++) put(j === 0 ? '_' : c === 0 || c === 4 ? '|' : j === 2 && c === 2 ? (on !== null ? 'O' : 'o') : '#', j === 2 && c === 2 ? (on !== null ? P.phosphor : P.redDim) : paint(M.wood, 914, CY, 0.6, 0.4, 0, 0), 897 + c * 9, CY - 26 + j * 10, 15); });
      add(CY + 1, (put) => { for (const s of spark) put('*', T - s.t < 0.5 ? P.beige : P.beigeDim, s.x, s.y - s.z, 13); });
    }
    env.paint = paint;
    return S;
  };
  // the cable, over the boards to its box (a thing of its own in the list: it is drawn after the switch)
  kinds['fair-cable'] = () => ({ lie(put, view, env) { for (let x = CX + RR + 6; x < 896; x += 8) put(x % 16 < 8 ? '=' : '-', env.paint(BONE, x, CY, 0.6, 0.6, 0, 0), x, CY - 2 + Math.sin(x * 0.06) * 3, 14); } });
})();
