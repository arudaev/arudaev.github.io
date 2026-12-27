// field.js – what pushes in the meadow, in one place: the wind, Harold's weight and his steps, a quack. They only ever WRITE into
// one grid over what's in view (gust, body, pulse); the grass, the branches and the leaves only READ from it. It moves the
// picture, never the letters: those keep the wind the puzzles are tuned to (lib/brushes.js windW).
//
//   const F = WK_FIELD.create({ auto: false })     auto: gusts come by themselves; without it lib/world.js sends them
//   F.window(x0, y0, x1, y1)                        the part of the world it covers (px); it follows the camera
//   F.body(id, { x, y, vx, vy, weight })            whoever stands or walks there now, every frame
//   F.pulse({ x, y, amp, far, speed, long, hush })   a push outward from a point, once (QUACK, STRIDE)
//   F.gust({ x, y, dir, … }) · F.step(dt)
//   F.at(x, y, 'tall') → [east, south] lean in rad · F.air(x, y) → [east, south] push · F.push(x, y) the same, pulses only
//
// Lengths on the ground: the camera looks down at a slant, so a px up the screen is GR px of ground.
(function () {
  const TAU = Math.PI * 2, GR = 1.8, CELL = 8;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const hash = (x, y, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

  // ── the plants: each a weight on a spring. w: how fast it swings by itself (rad a second; a real wheat stem is 1.4 Hz –
  // ours are slower, the picture is calm), z: how soon it stops swinging (1: never past the middle), air: how far a push of
  // 1 leans it (rad), least: a push weaker than this doesn't move it at all, lay: how far it goes down under a foot (rad)
  const KINDS = {
    tall: { w: 4.6, z: 0.25, air: 0.95, least: 0, lay: 1.55 },     // swings over and back, twice
    mid: { w: 6.4, z: 0.28, air: 0.62, least: 0, lay: 1.5 },
    short: { w: 11, z: 0.55, air: 0.3, least: 0.5, lay: 1.2 },   // the wind doesn't move it; a foot and a near quack do
    head: { w: 3.4, z: 0.42, of: 'tall', air: 0.95 },              // a flower's head hangs on its stem: it follows, later
  };
  // (the leaves of a bush or a crown are as light as the middle grass and move on its spring, but no foot lays them down)

  // ── the wind. No front crosses the screen: gusts are patches, each with its own way, that come up, turn and die. Their
  // edges are bent by noise that doesn't travel at the gust's speed, so an edge breaks and heals as it goes
  const GUST = { speed: 66, long: 230, wide: 225, rise: 2.4, live: 8, fall: 3.2, amp: 0.95, turn: 0.16, ragged: 150, every: 1.9, per: 1.1e6 };
  // under them the calm wind (15 – Calm): every blade is always on its way over or back, once in 10 s, as far as it was there. Its
  // crest was one line across the screen; here it is late in one place and early in the next (bent, in rad), so it never is
  const SWELL = { amp: 1.2, len: 940, per: 10, slant: 0.42, bent: 3.4, size: 300 };
  // ── what Harold does. A push outward: strongest near him, weaker with distance until nothing is left of it, a little
  // suck back behind it (a blast's shape), and the wind it runs into is broken for a moment (hush)
  const QUACK = { amp: 2.7, near: 90, far: 225, speed: 208, long: 0.34, hush: 0.9 };
  const STRIDE = { amp: 0.5, near: 26, far: 26, speed: 200, long: 0.2, hush: 0, every: 27 };
  // he stops, and what he was pushing before him goes on without him
  const HALT = { amp: 1.7, near: 40, far: 44, speed: 200, long: 0.3, hush: 0 };
  // his weight: what's under him goes down and stays; at his sides the grass leans off him, ahead it is pushed the way he
  // goes, the faster the harder. wide/deep: half his footprint, px of ground
  const BODY = { wide: 31, deep: 27, reach: 3.1, stand: 0.55, side: 0.75, bow: 2, fast: 176, down: 0.07, press: 10 };
  // what was pressed down gets up by itself, each spot in its own time (s)
  const RISE = { least: 1.1, most: 4.6, hold: 0.5 };

  // a pulse at a time since its front passed: up quickly but not at once, over, and a little back
  const wave = (a, long) => { if (a <= 0) return 0; const u = a / long; return u > 3.2 ? 0 : smooth(0, 0.28, u) * Math.max(1.25 - u, -0.14) * Math.exp(-0.9 * u) * 1.15; };
  const fades = (d, p) => Math.exp(-Math.max(0, d - 14) / p.far) / (1 + (d / (p.near * 2.4)) ** 2);

  function create(o = {}) {
    let W = 0, H = 0, N = 0, cx0 = 0, cy0 = 0, T = 0, seed = o.seed || 7, n = 0, due = 0.6;
    // tex: what the GPU reads, four numbers a cell, in the arrays' own order (cell x mod W, y mod H: moving the window moves
    // nothing) – [tall, mid], [short, head], [air, pulse, pressed]
    let P0, P1, P2, V0, V1, AX, AY, SX, SY, LX, LY, HOLD, UP, seen;
    const gusts = [], pulses = [], bodies = new Map(), way = { a: 0.12 };
    const K = Object.entries(KINDS).filter(([, k]) => !k.of);
    const F = { on: true, auto: o.auto !== false, breeze: o.breeze !== false, get t() { return T; }, gusts, pulses, KINDS, cell: CELL, get W() { return W; }, get H() { return H; }, get tex() { return [P0, P1, P2]; } };

    // ── the window: cells that come into view start where the wind has them now, standing
    F.window = (x0, y0, x1, y1) => {
      const m = 5, a = Math.floor(x0 / CELL) - m, b = Math.floor(y0 / CELL) - m, w = Math.ceil((x1 - x0) / CELL) + 2 * m + 1, h = Math.ceil((y1 - y0) / CELL) + 2 * m + 1;
      if (w > W || h > H || w < W - 40 || h < H - 40) {
        W = w; H = h; N = W * H; [P0, P1, P2, V0, V1] = Array.from({ length: 5 }, () => new Float32Array(N * 4)); [AX, AY, SX, SY, LX, LY, HOLD, UP] = Array.from({ length: 8 }, () => new Float32Array(N)); seen = new Int32Array(N * 2).fill(-1e9); F.fresh = true;
      }
      if (a === cx0 && b === cy0 && !F.fresh) return;
      cx0 = a; cy0 = b; coarse();
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const c = cx0 + i, r = cy0 + j, q = idx(c, r); if (seen[q * 2] === c && seen[q * 2 + 1] === r) continue;
        seen[q * 2] = c; seen[q * 2 + 1] = r; LX[q] = LY[q] = HOLD[q] = 0; UP[q] = RISE.least + (RISE.most - RISE.least) * hash(c, r, 31) ** 1.6;
        const [ax, ay] = F.air((c + 0.5) * CELL, (r + 0.5) * CELL), l = Math.hypot(ax, ay);
        for (const P of [P0, P1, P2, V0, V1]) P.fill(0, q * 4, q * 4 + 4);
        for (const [nm, S, at] of SLOTS()) { const k = KINDS[nm], g = k.of ? KINDS[k.of].air * k.air : k.air, f = l > (k.least || 0) ? g * (1 - (k.least || 0) / (l || 1)) : 0; S[q * 4 + at] = ax * f; S[q * 4 + at + 1] = ay * f; }
      }
      F.fresh = false;
    };
    const SLOTS = () => [['tall', P0, 0], ['mid', P0, 2], ['short', P1, 0], ['head', P1, 2]];
    const idx = (c, r) => (((r % H) + H) % H) * W + (((c % W) + W) % W);
    F.covers = (x, y) => { const c = Math.floor(x / CELL), r = Math.floor(y / CELL); return c >= cx0 && r >= cy0 && c < cx0 + W && r < cy0 + H; };

    // ── writing
    F.gust = (g = {}) => { const G = { x: 0, y: 0, dir: way.a, amp: GUST.amp, long: GUST.long, wide: GUST.wide, speed: GUST.speed, live: GUST.live, t: 0, seed: ++n + seed * 131, turn: 0, px: 0, py: 0, ...g }; gusts.push(G); return G; };
    F.pulse = (p) => { const R = { ...QUACK, ...p, t: 0 }; pulses.push(R);
      // the gusts it meets are pushed off their way
      if (R.hush) for (const g of gusts) { const dx = g.x - R.x, dy = (g.y - R.y) * GR, d = Math.hypot(dx, dy) || 1, k = (R.hush * 70 * Math.exp(-d / 260)) / d; g.px += dx * k; g.py += dy * k; }
      return R; };
    F.body = (id, b) => { const was = bodies.get(id); bodies.set(id, { weight: 1, wide: BODY.wide, deep: BODY.deep, ...b, far: was ? was.far : 0, side: was ? was.side : 1, go: was ? was.go : 0, way: was ? was.way : [0, 0], live: true }); };

    // the wind at a place, from the gusts and the breeze
    function windAt(x, y) {
      let ax = 0, ay = 0; const gy = y * GR;
      if (F.breeze) { const late = noise(x / SWELL.size + T * 0.015, gy / SWELL.size, 5) - 0.5 + (noise(x / 110, gy / 110 - T * 0.03, 6) - 0.5) * 0.3, b = SWELL.amp * (0.5 + 0.5 * Math.sin(TAU * ((x + y * SWELL.slant) / SWELL.len - T / SWELL.per) + SWELL.bent * 2 * late)), a = way.a * 0.6 + late * 0.5; ax += b * Math.cos(a); ay += b * Math.sin(a); }
      for (const g of gusts) {
        const E = smooth(0, GUST.rise, g.t) * (1 - smooth(g.live - GUST.fall, g.live, g.t)); if (E <= 0) continue;
        const dx = x - g.x, dy = gy - g.y * GR; const R = Math.max(g.long * 1.25, g.wide) + GUST.ragged * 0.8; if (dx * dx + dy * dy > R * R) continue;
        const c = Math.cos(g.dir), s = Math.sin(g.dir), q = T * 0.35;
        const u = dx * c + dy * s + (noise(x / 74 - q * 0.5, gy / 74, g.seed) - 0.5) * GUST.ragged * 1.5, v = -dx * s + dy * c + (noise(x / 96, gy / 96 + q * 0.4, g.seed + 1) - 0.5) * GUST.ragged * 1.6;
        const r = (u / (u > 0 ? g.long * 0.75 : g.long * 1.25)) ** 2 + (v / g.wide) ** 2; if (r >= 1) continue;
        const k = g.amp * E * (1 - r) * Math.sqrt(1 - r) * (0.55 + 0.9 * noise(x / 58 - q, gy / 58, g.seed + 2)), a = g.dir + (noise(x / 130, gy / 130 - q * 0.3, g.seed + 3) - 0.5) * 1.1;
        ax += k * Math.cos(a); ay += k * Math.sin(a);
      }
      return [ax, ay];
    }
    // …how much of it a quack leaves there, and the push of the pulses themselves: [push east, push south, strength]
    function leftAt(x, y) {
      let left = 1;
      for (const p of pulses) if (p.hush) { const dx = x - p.x, dy = (y - p.y) * GR, d = Math.sqrt(dx * dx + dy * dy), a = p.t - d / p.speed; if (a > 0 && d < 420) left *= 1 - p.hush * Math.exp(-(d * d) / (170 * 170)) * smooth(0, 0.12, a) * Math.exp(-a / 0.9); }
      return left;
    }
    function pulseAt(x, y, out) {
      out[0] = out[1] = out[2] = 0;
      for (const p of pulses) {
        const dx = x - p.x, dy = (y - p.y) * GR, d = Math.sqrt(dx * dx + dy * dy), k = beat(p, d) * ahead(p, dx, dy, d); if (!k) continue;
        const e = k / Math.max(d, 6); out[0] += dx * e; out[1] += dy * e; out[2] += Math.max(0, k);
      }
      return out;
    }
    const beat = (p, d) => { const a = p.t - d / p.speed; return a <= 0 ? 0 : p.amp * fades(d, p) * wave(a, p.long * (1 + d / 420)); };
    // (a pulse with a way of its own pushes mostly that way)
    const ahead = (p, dx, dy, d) => (p.way ? Math.max(0, (dx * p.way[0] + dy * p.way[1]) / Math.max(d, 1)) : 1);
    // how far out a pulse still pushes (px of ground)
    const outTo = (p) => 14 + p.far * Math.log(p.amp / 0.01);
    const Q = [0, 0, 0];
    F.wind = windAt;
    F.air = (x, y) => { const w = windAt(x, y), k = leftAt(x, y), p = pulseAt(x, y, Q); return [w[0] * k + p[0], w[1] * k + p[1]]; };
    F.push = (x, y) => { const p = pulseAt(x, y, Q); return [p[0], p[1], p[2]]; };

    // the wind changes slowly from place to place: it is worked out every fourth cell and drawn between
    const CO = 4; let cw = 0, ch = 0, CX = null, CY = null, odd = 0, cx1 = NaN, cy1 = NaN;
    function coarse() {
      const all = cw !== Math.ceil(W / CO) + 2 || cy1 !== cy0 || cx1 !== cx0; odd ^= 1; cx1 = cx0; cy1 = cy0;
      cw = Math.ceil(W / CO) + 2; ch = Math.ceil(H / (CO / 2)) + 2; if (!CX || CX.length < cw * ch) { CX = new Float32Array(cw * ch); CY = new Float32Array(cw * ch); }
      for (let j = all ? 0 : odd; j < ch; j += all ? 1 : 2) for (let i = 0; i < cw; i++) { const x = (cx0 + i * CO + 0.5) * CELL, y = (cy0 + (j * CO) / 2 + 0.5) * CELL, w = windAt(x, y), k = leftAt(x, y); CX[j * cw + i] = w[0] * k; CY[j * cw + i] = w[1] * k; }
    }

    F.step = (dt) => {
      if (!W || dt <= 0) return;
      T += dt;
      // the wind's own way wanders; now and then a gust comes up somewhere near the view
      way.a = 0.12 + 0.5 * (noise(T / 23, 0.5, 91) - 0.5) + 0.35 * (noise(T / 9, 7.5, 92) - 0.5);
      if (F.auto) { due -= dt * ((W * CELL + 260) * (H * CELL * GR + 260)) / GUST.per; if (due <= 0) {
        const k = ++n + seed * 977, dir = way.a + (hash(k, 1, 3) - 0.5) * 0.7; due = GUST.every * (0.45 + 1.1 * hash(k, 2, 3));
        const s = 0.75 + 0.6 * hash(k, 5, 3), live = GUST.live * (0.8 + 0.6 * hash(k, 6, 3));
        // (a place in view where it will be at its strongest; it starts half its life upwind of there)
        const x = (cx0 + W * hash(k, 3, 3)) * CELL, y = (cy0 + H * hash(k, 4, 3)) * CELL;
        F.gust({ x: x - Math.cos(dir) * GUST.speed * live * 0.45, y: y - (Math.sin(dir) * GUST.speed * live * 0.45) / GR, dir, turn: (hash(k, 7, 3) - 0.5) * 2 * GUST.turn, amp: GUST.amp * (0.6 + 0.5 * hash(k, 8, 3)), long: GUST.long * s, wide: GUST.wide * s * (0.8 + 0.5 * hash(k, 9, 3)), live });
      } }
      for (let i = gusts.length - 1; i >= 0; i--) { const g = gusts[i]; g.t += dt; g.dir += g.turn * dt; const e = Math.exp(-dt / 1.6); g.px *= e; g.py *= e; g.x += (Math.cos(g.dir) * g.speed + g.px) * dt; g.y += ((Math.sin(g.dir) * g.speed + g.py) * dt) / GR; if (g.t > g.live) gusts.splice(i, 1); }
      for (let i = pulses.length - 1; i >= 0; i--) { const p = pulses[i]; p.t += dt; if (p.t * p.speed > outTo(p) + p.speed * (p.long * 5 + (p.hush ? 2 : 0))) pulses.splice(i, 1); }
      coarse();
      // the air at every cell: the wind, broken by a quack, and the quack
      for (let j = 0; j < H; j++) {
        const fj = (j * 2) / CO, j0 = fj | 0, v = fj - j0, y = (cy0 + j + 0.5) * CELL; let q = idx(cx0, cy0 + j); const end = q - (q % W) + W;
        for (let i = 0; i < W; i++, q++) {
          if (q === end) q -= W;
          const fi = i / CO, i0 = fi | 0, u = fi - i0, a = j0 * cw + i0, b = a + cw;
          AX[q] = (CX[a] * (1 - u) + CX[a + 1] * u) * (1 - v) + (CX[b] * (1 - u) + CX[b + 1] * u) * v;
          AY[q] = (CY[a] * (1 - u) + CY[a + 1] * u) * (1 - v) + (CY[b] * (1 - u) + CY[b + 1] * u) * v;
          SX[q] = SY[q] = 0; P2[q * 4 + 2] = 0;
        }
      }
      for (const p of pulses) {
        // (only the ring it is in now: nothing before its front, nothing left behind it)
        const R1 = Math.min(p.t * p.speed, outTo(p)), R0 = Math.max(0, (p.t - p.long * 5) * p.speed), r0 = Math.max(cy0, Math.floor((p.y - R1 / GR) / CELL)), r1 = Math.min(cy0 + H - 1, Math.floor((p.y + R1 / GR) / CELL));
        for (let r = r0; r <= r1; r++) {
          const dy = ((r + 0.5) * CELL - p.y) * GR, half = Math.sqrt(Math.max(0, R1 * R1 - dy * dy)), c0 = Math.max(cx0, Math.floor((p.x - half) / CELL)), c1 = Math.min(cx0 + W - 1, Math.floor((p.x + half) / CELL));
          for (let c = c0; c <= c1; c++) { const dx = (c + 0.5) * CELL - p.x, d = Math.sqrt(dx * dx + dy * dy); if (d < R0) continue; const k = beat(p, d) * ahead(p, dx, dy, d); if (!k) continue; const q = idx(c, r), e = k / Math.max(d, 6); AX[q] += dx * e; AY[q] += dy * e; if (k > 0) P2[q * 4 + 2] += k; }
        }
      }
      // whoever stands there: weight on what's under them, a push on what's round them
      for (const [id, b] of bodies) {
        if (!b.live) { bodies.delete(id); continue; }
        b.live = false;
        const vx = b.vx || 0, vy = (b.vy || 0) * GR, sp = Math.hypot(vx, vy), f = Math.min(1.3, sp / BODY.fast), hx = sp > 4 ? vx / sp : 0, hy = sp > 4 ? vy / sp : 0;
        // his steps: a light push at every stride, from one side and the other
        b.far += sp * dt; if (b.weight > 0 && b.far > STRIDE.every && f > 0.1) { b.far = 0; b.side = -b.side; F.pulse({ ...STRIDE, amp: STRIDE.amp * f * f, x: b.x - hy * 8 * b.side, y: b.y + (hx * 8 * b.side) / GR }); }
        // (go: how fast he has been going lately)
        if (f > 0.25) { b.way = [hx, hy]; b.go += (f - b.go) * Math.min(1, dt * 8); } else if (b.go > 0.3) { F.pulse({ ...HALT, amp: HALT.amp * b.go, x: b.x + b.way[0] * 12, y: b.y + (b.way[1] * 12) / GR, way: b.way }); b.go = 0; } else b.go = 0;
        const R = BODY.reach, x0 = Math.floor((b.x - b.wide * R) / CELL), x1 = Math.floor((b.x + b.wide * R) / CELL), y0 = Math.floor((b.y - (b.deep * R) / GR) / CELL), y1 = Math.floor((b.y + (b.deep * R) / GR) / CELL), press = b.press || 1;
        for (let r = Math.max(y0, cy0); r <= Math.min(y1, cy0 + H - 1); r++) for (let c = Math.max(x0, cx0); c <= Math.min(x1, cx0 + W - 1); c++) {
          const dx = (c + 0.5) * CELL - b.x, dy = ((r + 0.5) * CELL - b.y) * GR, e = Math.hypot(dx / b.wide, dy / b.deep), q = idx(c, r); if (e >= R) continue;
          const d = Math.hypot(dx, dy) || 1, ox = dx / d, oy = dy / d;
          const on = (1 - smooth(0.4 * press, 1.25 * press, e)) * Math.min(1, b.weight);
          if (on > 0.02) {
            // pressed the way he goes and out from under him; standing, only out (at the very middle, any way at all)
            const wob = (hash(c, r, 32) - 0.5) * 2.2, m = smooth(0, 0.35, e); const aside = (0.35 + 0.65 * m) * (1 - 0.6 * Math.min(1, f)), w2 = (hash(c, r, 34) - 0.5) * 2.2; let lx = ox * aside + hx * f * 2 + wob * (0.3 + 0.5 * f), ly = oy * aside + hy * f * 2 + w2 * (0.3 + 0.5 * f); const l = Math.hypot(lx, ly) || 1, k = 1 - Math.exp(-dt / BODY.down);
            const to = on * (0.95 + 0.05 * Math.min(1, f)); lx *= to / l; ly *= to / l;
            if (to > Math.hypot(LX[q], LY[q]) * 0.7) { LX[q] += (lx - LX[q]) * k; LY[q] += (ly - LY[q]) * k; HOLD[q] = RISE.hold * (0.5 + hash(c, r, 33)); }
          }
          const s = smooth(0.5, 1, e) * (1 - (e - 0.5) / (R - 0.5)) ** 1.6 * b.weight, fore = Math.max(0, ox * hx + oy * hy);
          if (s > 0) { const k = s * (BODY.stand + BODY.side * f * (1 - 0.5 * fore) + BODY.bow * f * fore); SX[q] += ox * k + hx * f * 0.35 * s; SY[q] += oy * k + hy * f * 0.35 * s; }
        }
      }
      // ── the plants answer: every spring one step on
      // (most of the meadow isn't under a foot: those cells take the short way, their springs written out)
      const kt = KINDS.tall, km = KINDS.mid, ks = KINDS.short, kh = KINDS.head, wp = BODY.press, least = ks.least * ks.least;
      const a0 = kt.w * kt.w * dt, c0 = 1 - 2 * kt.z * kt.w * dt, g0 = kt.air, a1 = km.w * km.w * dt, c1 = 1 - 2 * km.z * km.w * dt, g1 = km.air, a2 = kh.w * kh.w * dt, c2 = 1 - 2 * kh.z * kh.w * dt, g2 = kh.air;
      for (let q = 0, i = 0; q < N; q++, i += 4) {
        const fx = AX[q] + SX[q], fy = AY[q] + SY[q], f2 = fx * fx + fy * fy; let lx = LX[q], ly = LY[q];
        P2[i] = fx; P2[i + 1] = fy;
        if (lx === 0 && ly === 0 && f2 < least && P1[i] === 0 && P1[i + 1] === 0) {
          P2[i + 3] = 0;
          let p = P0[i], v = V0[i] * c0 + a0 * (fx * g0 - p); V0[i] = v; P0[i] = p += v * dt;
          v = V1[i + 2] * c2 + a2 * (p * g2 - P1[i + 2]); V1[i + 2] = v; P1[i + 2] += v * dt;
          p = P0[i + 1]; v = V0[i + 1] * c0 + a0 * (fy * g0 - p); V0[i + 1] = v; P0[i + 1] = p += v * dt;
          v = V1[i + 3] * c2 + a2 * (p * g2 - P1[i + 3]); V1[i + 3] = v; P1[i + 3] += v * dt;
          v = V0[i + 2] * c1 + a1 * (fx * g1 - P0[i + 2]); V0[i + 2] = v; P0[i + 2] += v * dt;
          v = V0[i + 3] * c1 + a1 * (fy * g1 - P0[i + 3]); V0[i + 3] = v; P0[i + 3] += v * dt;
          continue;
        }
        if (HOLD[q] > 0) HOLD[q] -= dt; else if (lx || ly) { const k = Math.max(0, 1 - dt / UP[q]); lx *= k; ly *= k; if (Math.abs(lx) + Math.abs(ly) < 0.004) lx = ly = 0; LX[q] = lx; LY[q] = ly; }
        // (pressed: the ground holds it, it can't swing – it follows the foot)
        const lay = Math.sqrt(lx * lx + ly * ly), stiff = Math.min(1, Math.max(0, lay - 0.3) * 1.7), up = 1 - 0.6 * stiff;   // (only just brushed, a blade is as free as any)
        P2[i + 3] = lay;
        pull(kt, P0, V0, i, fx * g0 * up + lx * kt.lay, fy * g0 * up + ly * kt.lay, stiff, wp, dt);
        pull(km, P0, V0, i + 2, fx * g1 * up + lx * km.lay, fy * g1 * up + ly * km.lay, stiff, wp, dt);
        const g = f2 > least ? ks.air * (1 - ks.least / Math.sqrt(f2)) * up : 0; pull(ks, P1, V1, i, fx * g + lx * ks.lay, fy * g + ly * ks.lay, stiff, wp + 2, dt);
        if (!lay && Math.abs(P1[i]) + Math.abs(P1[i + 1]) + Math.abs(V1[i]) + Math.abs(V1[i + 1]) < 2e-3) P1[i] = P1[i + 1] = V1[i] = V1[i + 1] = 0;
        pull(kh, P1, V1, i + 2, P0[i] * g2, P0[i + 1] * g2, stiff * 0.6, wp, dt);
      }
    };
    // one step of a spring in the plane of the ground; pressed, it is as stiff as the foot and doesn't swing
    function pull(k, P, V, i, tx, ty, stiff, wp, dt) {
      const w = k.w + (wp > k.w ? (wp - k.w) * stiff : 0), z = k.z + (1 - k.z) * stiff, a = w * w, c = 2 * z * w;
      const vx = V[i] + (a * (tx - P[i]) - c * V[i]) * dt, vy = V[i + 1] + (a * (ty - P[i + 1]) - c * V[i + 1]) * dt;
      V[i] = vx; V[i + 1] = vy; P[i] += vx * dt; P[i + 1] += vy * dt;
    }

    // ── reading, between the cells
    F.at = (x, y, kind = 'mid') => { const s = SLOTS().find((q) => q[0] === kind); return read(s[1], s[2], x, y); };
    F.pressed = (x, y) => read(P2, 2, x, y)[1];
    F.stir = (x, y) => (F.covers(x, y) ? P2[idx(Math.floor(x / CELL), Math.floor(y / CELL)) * 4 + 2] : 0);
    F.force = (x, y) => { if (!W || !F.covers(x, y)) return [0, 0]; const q = idx(Math.floor(x / CELL), Math.floor(y / CELL)); return [AX[q] + SX[q], AY[q] + SY[q]]; };
    // (the push the grid holds in that cell now, wind and all: for what asks thousands of times a frame, the water)
    F.airCell = (x, y) => { if (!W || !F.covers(x, y)) return 0; const q = idx(Math.floor(x / CELL), Math.floor(y / CELL)); return Math.hypot(AX[q] + SX[q], AY[q] + SY[q]); };
    function read(P, k, x, y) {
      if (!W || !F.covers(x, y)) return [0, 0];
      const a = x / CELL - 0.5, b = y / CELL - 0.5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, q = [idx(i, j), idx(i + 1, j), idx(i, j + 1), idx(i + 1, j + 1)], m = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
      let X = 0, Y = 0; for (let n = 0; n < 4; n++) { X += P[q[n] * 4 + k] * m[n]; Y += P[q[n] * 4 + k + 1] * m[n]; } return [X, Y];
    }
    return F;
  }

  // ── the blade: what the springs' lean does to a mark, for the GPU. A lean is a direction on the ground and an angle from
  // upright; seen from the camera's slant, a blade leaning away gets taller, one leaning towards us gets short and then
  // points down. soft: the brush's own softness (0.1 moss – 1.5 tall grass), u: the blade's own number, so no two are alike
  const GLSL = `
uniform sampler2D uP0, uP1, uP2;
uniform vec4 uF;       // 1 / (cell * columns), 1 / (cell * rows), on
vec2 fieldLean(vec2 wp, float soft, float u, out float lay) {
  vec2 p = wp * uF.xy; vec4 a = textureLod(uP0, p, 0.), b = textureLod(uP1, p, 0.); lay = textureLod(uP2, p, 0.).w;
  float s = clamp((soft * (0.78 + 0.44 * u) - 0.3) / 0.5, 0., 2.);
  vec2 l = s < 1. ? mix(b.xy, a.zw, s) : mix(a.zw, a.xy, s - 1.);
  // no two blades alike: pressed down, each gets up in its own time (some lag behind the ground's memory), and the further over
  // they are the less they agree which way – or a path is a fishbone and a quack is combed
  float v = fract(u * 7.31 + wp.x * 0.113 + wp.y * 0.071), t = (v - 0.5) * 1.15 * smoothstep(0.25, 1.1, length(l)), c = cos(t), n = sin(t);
  if (lay > 0.01) l *= pow(min(1., lay), 1.3 * u);
  return vec2(c * l.x - n * l.y, n * l.x + c * l.y);
}
vec2 fieldLeaf(vec2 wp) { vec2 p = wp * uF.xy; return textureLod(uP0, p, 0.).zw * (1. - min(1., textureLod(uP2, p, 0.).w)); }
// a lean (rad, east and south) as a step along the blade: how far across, how far down the screen; z: its angle there
vec3 fieldDir(vec2 l, float more) {
  float a = length(l); vec2 d = a > 1e-4 ? l / a : vec2(0.); a = min(1.45 * tanh(a / 1.45) * more, 1.6);
  vec2 o = vec2(sin(a) * d.x, -cos(a) + sin(a) * d.y * 0.6); return vec3(o, atan(o.x, -o.y));
}
// a blade shows how it lies by its light, but quietly: the wind that is always there doesn't light anything, a gust or a quack
// lifts a blade a third of the way to its lit tint for the moment it lies over
float fieldLight(vec2 l) { float a = length(l); return clamp(smoothstep(0.75, 1.5, a) * (0.8 - 0.6 * l.y / max(a, 0.3)), -0.4, 1.); }
vec3 fieldTint(vec3 c, vec3 c1, float s) { return s < 0. ? c * (1. + s * 0.5) : mix(c, c1, s * 0.35); }
`;
  window.WK_FIELD = { create, GLSL, KINDS, GUST, SWELL, QUACK, STRIDE, HALT, BODY, RISE, GR, CELL };
})();
