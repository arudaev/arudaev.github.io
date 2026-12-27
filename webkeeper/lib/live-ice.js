// live-ice.js – the Frozen Page, one moment of it (places/new-3.json): an old homepage frozen into a lake. The quack cuts out the
// ice Harold stands on, and it floats off with him; floes come down the channel by themselves, and he hops from one to the next.
// Nothing here is worked out once: the lake is a grid of ice cells that can be cut, and every plate is a piece of that
// grid with a place and a speed of its own. Where he can stand is asked of them every frame. Off the ice he paddles – he's a duck.
// The page is a river from its top to its bottom (design/couch-games/FROZEN-PAGE.md): the lake, the picture that didn't load, the
// loose ice, and THE END with nothing behind it. Once that reads NOT THE END the page goes round: its rows are counted modulo
// its height, and everything that moves is kept in the copy of the page nearest to Harold. ?3&push: a piece cut in the lake is
// sent out to open water (elsewhere it always is).
(function () {
  const { P, hash } = Webkeeper, { tints, letters, tone, col, clamp, GR, REACH, kinds } = WK_LIVE, TAU = Math.PI * 2, noise = WK_BRUSH.vnoise;
  const CW = 8, CH = 6, X0 = -240, Y0 = -138, NX = 220, NY = 442, N = NX * NY, UP = 9, D = NY * CH, LAKE = 168;   // the grid (px); how high the ice stands out of the water
  const mid0 = (y) => 660 + 48 * Math.sin(y / 128 + 0.4) + 16 * Math.sin(y / 43), half0 = (y) => 218 + 18 * Math.sin(y / 88 + 2);
  // down the page: y in the page itself (the lake is its top), and where its water runs – by the picture, wide in the loose ice, and back into the lake
  const canon = (y) => ((((y - Y0) % D) + D) % D) + Y0, row = (j) => ((j % NY) + NY) % NY, ease = (a, b, y) => { const u = clamp((y - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const SEAM = 2352, KEYS = [[900, mid0(900), half0(900)], [1050, 760, 165], [1350, 760, 168], [1520, 640, 345], [1980, 640, 345], [2150, 650, 205], [2290, 650, 205], [SEAM, mid0(SEAM - D), half0(SEAM - D)]];
  const runs2 = (y, k) => { let i = 0; while (i < KEYS.length - 2 && y > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1]; return a[k] + (b[k] - a[k]) * ease(a[0], b[0], y) + (k === 1 ? 12 * Math.sin(y / 41) : 16 * Math.sin(y / 67)) * ease(900, 1000, y) * (1 - ease(2200, 2300, y)); };
  const water = (y, f, k) => { const c = canon(y); return c < 900 ? f(c) : c >= SEAM ? f(c - D) : runs2(c, k); }, midX = (y) => water(y, mid0, 1), halfW = (y) => water(y, half0, 2);
  // two tongues of ice reach into the wide river, one from each shore: loose floes find their way round them, a heavy piece has to be steered
  const TONGUES = [[1625, -1, 742], [1885, 1, 545]], tongue = (x, y, r) => TONGUES.some(([ty, side, to]) => { const u = side < 0 ? to - x : x - to; return u + r > 0 && (Math.abs(y - ty + r * 0.4) < 17 + 13 * clamp(u / 160, 0, 1) || (u + r < 46 && y > ty - 62 && y < ty)); });   // (each ends in a hook)
  const lane = (y, lx) => { const c = canon(y); let lo = midX(c) - halfW(c), hi = midX(c) + halfW(c); for (const [ty, side, to] of TONGUES) { const k = ease(ty - 190, ty - 60, c) * (1 - ease(ty + 40, ty + 130, c)); if (side < 0) lo += (to - lo) * k; else hi += (to - hi) * k; } return (lo + hi) / 2 + lx * Math.max(30, (hi - lo) / 2 - 66); };
  const WALL = 2195, BAY = 2243, EDGE = 2372, PIC = { x: 300, y: 1206, w: 240, h: 150, cx: 640, cy: 1230, k: 3 };   // the ice across it, the page's lower edge; the frame and what it shows
  const COL = { water: col(['ink', 'ocean', 0.62]), deep: col(['ink', 'ocean', 0.3]), ice: col(['ink', ['tealHi', 'beige', 0.56], 0.52]), face: col(['ocean', 'tealHi', 0.42]), lip: col(['tealHi', 'beige', 0.86]), pane: col(['ink', ['tealHi', 'beige', 0.5], 0.66]), under: col(['ink', ['tealHi', 'beige', 0.56], 0.34]), crack: col(['ink', 'ocean', 0.45]) };
  const TXT = tints([['ink', ['tealHi', 'beige', 0.6], 0.68], ['tealHi', 'beige', 0.78], ['beige', 'beige', 0]], 12), DASH = tints([COL.water, 'tealUp', 'tealHi'], 8), FISH = tints(['tealUp', 'tealHi', ['tealHi', 'beige', 0.5]], 8), UNDER = col([['ink', ['tealHi', 'beige', 0.56], 0.52], 'ocean', 0.62]);
  const LINES = ['welcome to my page', 'loading', 'this page is best viewed in winter', 'please wait', 'last updated yesterday', 'my links', 'under construction', 'image not loaded yet', 'you are visitor', 'cool things i found', 'back to the top', 'next page', 'sign the guestbook', 'transferring data', 'connecting', 'do not refresh'];
  // the page's own letters: one a cell across, a line every second row
  const PAGE = new Array(N).fill('');
  for (let j = 0; j < NY; j += 2) { let i = Math.floor(hash(j, 1, 5) * 9), k = 0; while (i < NX) { const s = LINES[Math.floor(hash(j, k++, 6) * LINES.length)]; for (let c = 0; c < s.length && i + c < NX; c++) if (s[c] !== ' ') PAGE[j * NX + i + c] = s[c]; i += s.length + 2 + Math.floor(hash(j, k, 7) * 5); } }
  const FROST = new Float32Array(N), ICES = tints([COL.ice, COL.under, COL.water], 6); for (let q = 0; q < N; q++) { const x = q % NX, y = (q / NX) | 0; FROST[q] = clamp(0.5 + (noise(x / 13, y / 11, 3) - 0.5) * 0.9 + (noise(x / 4, y / 5, 4) - 0.5) * 0.3, 0, 1); }
  // the way on, to the east above the end: trodden ice with one line on it
  { const j0 = Math.floor((2078 - Y0) / CH / 2) * 2; for (let j = j0; j < j0 + 10; j += 2) for (let i = 142; i < NX; i++) PAGE[j * NX + i] = ''; [...'next page   > > >     next page   > > >'].forEach((ch, c) => { const q = (j0 + 4) * NX + 146 + c; PAGE[q] = ch === ' ' ? '' : ch; FROST[q] = 1; }); }
  const gd = (dx, dy) => Math.hypot(dx, dy * GR);

  kinds.ice = (d, place) => {
    const ice = new Uint8Array(N), chan = new Uint8Array(N), gone = new Float32Array(N).fill(-99), night = new Uint8Array(N), PUSH = /[?&]push\b/.test(location.search);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = X0 + (i + 0.5) * CW, y = Y0 + (j + 0.5) * CH, w = Math.abs(x - midX(y)) - halfW(y) + (noise(i / 5, j / 5, 9) - 0.5) * 22; chan[j * NX + i] = w < 0 ? 1 : 0; ice[j * NX + i] = w < 0 ? 0 : 1;
      if (y > 1500) { const r = (noise(i / 4, j / 4, 9) - 0.5) * 16; if (y + r > (Math.abs(x - 650) < 96 ? BAY : WALL)) ice[j * NX + i] = 1; if (tongue(x, y, r)) { ice[j * NX + i] = 1; chan[j * NX + i] = 0; } if (y + r > EDGE) { ice[j * NX + i] = 0; night[j * NX + i] = 1; } } }
    const cell = (x, y) => { const i = Math.floor((x - X0) / CW), j = Math.floor((y - Y0) / CH); return i < 0 || i >= NX ? -1 : row(j) * NX + i; };
    const fast = (x, y) => { const q = cell(x, y); return q >= 0 && ice[q] === 1; };
    let T = 0, plates = [], runs = null, ids = 0, hx = NaN, hy = 0, hz = UP, on = null, leap = null, swim = false, edge = 0, wait = null, look = [0, 0], lastRipple = 0, sweep = 0, dev = 2, vh = 312, act = [], end = null, round = false, chain = 0, lastKick = -9, hum = 1.5;
    const rings = [], bits = [], ripples = [], cry = [], pic = { t: 0, done: false };
    const near = (y) => y + D * Math.round((hy - y) / D), wild = (y) => { const c = canon(y); return c > 1330 && c < 2215; }, out = (p, m = 20) => Math.abs(py(p) - hy) > vh + p.R / GR + m;
    // ice too thick to cut: under the picture, and the page's last rows
    const hard = (x, y) => { const c = canon(y); return (x > PIC.x - 10 && x < PIC.x + PIC.w + 10 && c > PIC.y - 4 && c < PIC.y + PIC.h + 14) || (!end && c > BAY - 6); };

    // ── a plate: the cells inside a jagged round, with what is written on them. x, y: how far it has gone from where it was cut
    function plate(cx, cy, R, seed, o = {}) {
      const p = { id: ++ids, cx, cy, R, x: 0, y: 0, fx: 0, fy: 0, vx: 0, vy: 0, z: 0, vz: 0, sunk: 0, shoved: -9, wa: o.w || 0, cut: !!o.cut, t: T, rest: 0, stuck: false, rows: [], cells: [], seed };
      const i0 = Math.floor((cx - R * 1.25 - X0) / CW), i1 = Math.ceil((cx + R * 1.25 - X0) / CW), j0 = Math.floor((cy - (R * 1.25) / GR - Y0) / CH), j1 = Math.ceil((cy + (R * 1.25) / GR - Y0) / CH);
      p.i0 = i0; p.j0 = j0; p.w = i1 - i0 + 1; p.h = j1 - j0 + 1; p.in = new Uint8Array(p.w * p.h); let far = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = X0 + (i + 0.5) * CW - cx, y = Y0 + (j + 0.5) * CH - cy, d = gd(x, y), a = Math.atan2(y * GR, x), r = R * (0.93 + 0.13 * noise(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + 9, seed) + 0.07 * noise(Math.cos(a) * 6 + 9, Math.sin(a) * 6 + 9, seed + 1));
        if (d >= r) continue; const q = row(j) * NX + i, inside = i >= 0 && i < NX; if (o.cut && !(inside && ice[q] && !hard(x + cx, y + cy))) continue;
        p.in[(j - j0) * p.w + i - i0] = 1; far = Math.max(far, d); if (o.cut) { ice[q] = 0; gone[q] = T; }
        const w = o.w || o.cut ? row(j) : ((j % LAKE) + LAKE) % LAKE, v = ((i % NX) + NX) % NX, s = w * NX + v; if (PAGE[s]) p.cells.push([i, j, PAGE[s], FROST[s]]);
      }
      for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (p.in[j * p.w + i]) { let e = i; while (e < p.w && p.in[j * p.w + e]) e++; p.rows.push([j + j0, i + i0, e + i0]); i = e; }
      // where its lower edge shows: the columns with nothing under them
      p.south = []; for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) if (p.in[j * p.w + i] && !(j + 1 < p.h && p.in[(j + 1) * p.w + i])) p.south.push([i + i0, j + j0]);
      p.far = far; plates.push(p); if (o.cut) runs = null; return p;
    }
    const px = (p) => p.cx + p.x, py = (p) => p.cy + p.y;
    const holds = (p, x, y) => { const i = Math.floor((x - p.x - X0) / CW) - p.i0, j = Math.floor((y - p.y - Y0) / CH) - p.j0; return i >= 0 && j >= 0 && i < p.w && j < p.h && p.in[j * p.w + i] === 1; };
    const under = (x, y) => { for (const p of plates) if (p.sunk < 0.9 && holds(p, x, y)) return p; return fast(x, y) ? 'fast' : null; };
    for (let k = 0; k < 24; k++) { const lane = (k % 3) - 1, y = -125 + Math.floor(k / 3) * 126 + lane * 34 + (hash(k, 1, 3) - 0.5) * 26, p = plate(midX(y) + lane * 136 + (hash(k, 2, 3) - 0.5) * 26, y, 40 + 27 * hash(k, 3, 3), 40 + k); p.lane = lane; }
    // and further down: a few by the picture, and the loose ice, many of them small
    const WATERS = [[-130, 880], [955, 1345], [1400, 2128]];
    for (let k = 0; k < 9; k++) { const y = 985 + k * 40, lx = ((k * 2) % 3) - 1, p = plate(midX(y) + lx * 92, y, 38 + 20 * hash(k, 4, 3), 90 + k, { w: 1 }); p.lane = 0; p.lx = lx * 0.75; }
    for (let k = 0; k < 24; k++) { const u = hash(k, 5, 3), R = k % 5 < 2 ? 27 + 6 * u : k % 5 < 4 ? 42 + 12 * u : 60 + 8 * u, y = 1400 + Math.floor(k / 3) * 91 + ((k * 2) % 3) * 30 - 30, lx = ((k % 3) - 1) * 0.92 + (hash(k, 7, 3) - 0.5) * 0.4 + (Math.floor(k / 3) % 2 ? 0.2 : -0.2), p = plate(midX(y) + lx * (halfW(y) - 66), y, R, 120 + k, { w: 2 }); p.lane = 0; p.lx = clamp(lx, -1.05, 1.05); }

    const west = (y) => midX(y) - halfW(y), east = (y) => midX(y) + halfW(y);
    const word = (s, x, y, set) => [...s].map((ch, i) => ({ kind: 'big', ch, x: x - (s.length - 1 - i) * 38, y, set }));   // (x: its last letter)
    const objs = [{ kind: 'glass', x: 250, y: 262 }, { kind: 'pane', x: 330, y: 150, w: 118, h: 84, sk: 16, seed: 2 }, { kind: 'pane', x: 196, y: 420, w: 98, h: 62, sk: -14, seed: 6 }, { kind: 'pane', x: 1010, y: 196, w: 126, h: 92, sk: -18, seed: 9 }, { kind: 'pane', x: 1078, y: 470, w: 104, h: 66, sk: 14, seed: 12 }, { kind: 'pane', x: 300, y: 590, w: 120, h: 74, sk: 12, seed: 4 }, { kind: 'pane', x: 960, y: 640, w: 96, h: 58, sk: 10, seed: 1 },
      { kind: 'big', ch: 'T', x: west(292) - 78, y: 292 }, { kind: 'big', ch: 'H', x: west(292) - 40, y: 292 }, { kind: 'big', ch: 'A', x: east(404) + 34, y: 404 }, { kind: 'big', ch: 'W', x: east(404) + 72, y: 404 },
      { kind: 'pane', x: 1010, y: 1090, w: 118, h: 88, sk: -16, seed: 3 }, { kind: 'pane', x: 250, y: 1060, w: 96, h: 70, sk: 14, seed: 7 }, { kind: 'pane', x: 205, y: 1660, w: 104, h: 76, sk: 16, seed: 10 }, { kind: 'pane', x: 1078, y: 1800, w: 116, h: 90, sk: -14, seed: 5 }, { kind: 'pane', x: 300, y: 2150, w: 126, h: 104, sk: 18, seed: 11 }, { kind: 'pane', x: 985, y: 2240, w: 110, h: 86, sk: -16, seed: 8 },
      ...word('IMAGE', west(1122) - 40, 1060), ...word('NOT', west(1122) - 40, 1122, 'not'), ...word('LOADED', west(1122) - 40, 1184), ...word('THE', 688, 2262, 'end'), ...word('END', 688, 2324, 'end')].map((o) => ({ ...o, p: null, px: 0, py: 0, hx: o.x, hy: o.y }));
    // the letters under the ice: they come to whoever stands over them, and scatter from a quack
    const ABC = 'loadingpleasewaitwelcome', shoal = Array.from({ length: 84 }, (_, i) => ({ ch: ABC[i % ABC.length], u: hash(i, 1, 31), w: hash(i, 2, 31), x: 380 + hash(i, 3, 31) * 420, y: 250 + hash(i, 4, 31) * 260, vx: 0, vy: 0 }));
    // dry letters lying on the ice, for the wind
    const dry = Array.from({ length: 16 }, (_, i) => ({ i, ch: 'aeiostrn'[i % 8], x: 120 + hash(i, 1, 41) * 330 + (i % 2) * 700, y: 120 + hash(i, 2, 41) * 500, z: 0, vz: 0, vx: 0, vy: 0, a: hash(i, 3, 41) * 6 }));

    // ── THAW. The two halves of the word stand on two shores; once they stand in one row, the lake melts from there
    const [oT, oH, oA, oW] = objs.filter((o) => o.kind === 'big'), thawSet = new Set([oT, oH, oA, oW]), NOT = objs.filter((o) => o.set === 'not'), END = objs.filter((o) => o.set === 'end'), freed = [], away = []; let thaw = null, haw = -99, far = null;
    const slot = () => [ox(oA) - 38 - ox(oH), oy(oA) - oy(oH)];   // (how far H is from its place beside A; either half may be the one that floats)
    // where a piece wants to go: H beside A (as it was played); T beside a lone H; N, O, T above THE. → [dx, dy, what it is]
    const atH = () => haw > 0 && !oH.p && Math.hypot(...slot()) < 8;
    function want(p, mine) {
      if (!thaw && p.cut && T - haw > 6 && oH.p !== oA.p && (oH.p === p || (oA.p === p && (mine || !oH.p)))) { const e = oH.p === p ? 1 : -1; return [...slot().map((n) => n * e), 'haw']; }
      if (!thaw && oT.p === p && atH()) return [ox(oH) - 38 - ox(oT), oy(oH) - oy(oT), 'thaw'];
      if (!end && p.cut && T - p.t > 6 && (mine || T - p.shoved < 4 || gd(hx - 650, hy - near(2200)) < 330)) {   // (it settles by itself, but not where nobody sees it)
        const i = NOT.findIndex((o) => o.p === p); if (i >= 0) return [612 + i * 38 - ox(NOT[i]), near(2200) - oy(NOT[i]), 'not']; }
      return null;
    }
    function lock(p, dx, dy, what) {
      p.x += dx; p.y += dy; p.fx = p.x; p.fy = p.y;
      if (what === 'not') {
        for (const o of objs) if (o.p === p) { o.x = ox(o); o.y = canon(oy(o)); o.p = null; } for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (!ice[j * NX + i] && holds(p, X0 + (i + 0.5) * CW, near(Y0 + (j + 0.5) * CH))) ice[j * NX + i] = 1;
        plates = plates.filter((q) => q !== p); if (on === p) on = 'fast'; runs = null; thump(1); chips(650, near(2215), 10, 44);
        if (NOT.every((o, i) => !o.p && Math.abs(o.x - 612 - i * 38) < 8 && Math.abs(o.y - 2200) < 8)) { end = { t: T + 1, r: 0 }; tone('triangle', 330, 200, 0.4, 0.1); } else for (let i = 0; i < 2; i++) tone('square', 240, 170, 0.12, 0.05, 0.3 + i * 0.22);
        return;
      }
      const shoreToo = what === 'thaw' || !(p === oH.p ? oA.p : oH.p); if (shoreToo) { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (!ice[j * NX + i] && holds(p, X0 + (i + 0.5) * CW, near(Y0 + (j + 0.5) * CH))) { ice[j * NX + i] = 1; chan[j * NX + i] = 0; }
      for (const o of objs) if (o.p === p) { o.x = ox(o); o.y = canon(oy(o)); o.p = null; } plates = plates.filter((q) => q !== p); if (on === p) on = 'fast'; runs = null; }
      p.pull = false; thump(1); tone('triangle', 330, 200, 0.4, 0.1); chips(ox(oA) - 40, oy(oA), 10, 44);
      if (Math.abs(ox(oT) - ox(oH) + 38) < 14 && Math.abs(oy(oT) - oy(oH)) < 8) { thaw = { t: T + 1.1, x: (ox(oT) + ox(oA)) / 2 + 18, y: oy(oA), r: 0, seq: 0 }; far = null; } else { haw = T; for (let i = 0; i < 2; i++) { tone('square', 300, 190, 0.12, 0.05, 0.3 + i * 0.22); } }
    }
    // NOT THE END. The ice across the river breaks along its lines, and the black under the page fills with more of it
    function goOn(dt) {
      if (T < end.t || round) return;
      if (!end.r) {
        end.dark = []; for (let q = 0; q < N; q++) if (night[q]) { const i = q % NX, j = (q / NX) | 0; end.dark.push([gd(X0 + (i + 0.5) * CW - 650, Y0 + (j + 0.5) * CH - 2300) + (noise(i / 5, j / 5, 14) - 0.5) * 70, q]); } end.dark.sort((a, b) => b[0] - a[0]);
        crack(); tone('sine', 41, 74, 5, 0.3, 0.1, 1.2); [0, 7, 12].forEach((n, i) => tone('triangle', 110 * 2 ** (n / 12), 110 * 2 ** (n / 12), 2.4, 0.07, 0.5 + i * 0.3, 0.1));
        [[470, 2222, 54], [560, 2300, 60], [650, 2205, 72], [650, 2275, 70], [650, 2338, 66], [752, 2300, 58], [830, 2225, 52]].forEach(([x, y, R], i) => { const p = plate(x, near(y), R, 200 + i, { cut: true, w: 2 }); if (!p.rows.length) { plates.pop(); return; } p.cut = false; p.lane = 0; p.lx = clamp((x - 650) / 205, -0.8, 0.8); p.vz = -20 - 6 * i; for (const o of objs) if (!o.p && holds(p, o.x, near(o.y))) { o.p = p; o.y = near(o.y); o.px = p.x; o.py = p.y; o.loose = true; } });
        for (let q = 0; q < N; q++) { const c = Y0 + (((q / NX) | 0) + 0.5) * CH; if (c > 2150 && c < 2400 && chan[q] && ice[q]) { ice[q] = 0; gone[q] = T; if (q % 23 === 0) chips(X0 + (q % NX) * CW, near(c), 1, 50); } }
        for (const o of objs) if ((o.set === 'not' || o.set === 'end') && !o.p) { o.loose = true; o.melt = T; } runs = null; on = leap ? on : under(hx, hy);
      }
      end.r += dt * 300; while (end.dark.length && end.dark[end.dark.length - 1][0] < end.r) { const q = end.dark.pop()[1]; night[q] = 0; if (!chan[q]) ice[q] = 1; runs = null; }
      if (!end.dark.length) round = true;
    }
    function melt(dt) {
      if (T < thaw.t) return; const a = T - thaw.t;
      if (!far) {   // (he keeps a piece to stand on)
        far = new Float32Array(N); for (let q = 0; q < N; q++) far[q] = gd(X0 + ((q % NX) + 0.5) * CW - thaw.x, ((Y0 + (((q / NX) | 0) + 0.5) * CH - thaw.y + D * 1.5) % D) - D / 2) + (canon(Y0 + ((q / NX) | 0) * CH) > 1400 ? 1e6 : 0) + (noise((q % NX) / 6, ((q / NX) | 0) / 6, 12) - 0.5) * 60;
        if (on === 'fast' && !leap) { on = plate(hx, hy, 74, 5, { cut: true }); on.vz = -30; } if (on) on.keep = true; if (!on) for (const p of plates) if (p.cut) p.keep = true;
        [0, 4, 7, 11, 14, 16, 19, 23].forEach((n, i) => tone('triangle', 164.8 * 2 ** (n / 12), 164.8 * 2 ** (n / 12), 3 - i * 0.2, 0.11, i * 0.14, 0.04)); tone('sine', 55, 82, 4.2, 0.24, 0, 0.6);
      }
      const was = thaw.r; thaw.r = a * 215; if (was < 1500) {
        for (let q = 0; q < N; q++) if (ice[q] && far[q] < thaw.r) { const i = q % NX; if (i < 16 || i > NX - 17) continue; ice[q] = 0; gone[q] = T + 30; runs = null; if (PAGE[q] && freed.length < 300 && hash(q, 3, 51) < 0.2) freed.push({ ch: PAGE[q], u: hash(q, 1, 31), w: hash(q, 2, 31), x: X0 + (i + 0.5) * CW, y: near(Y0 + ((q / NX) | 0) * CH), vx: 0, vy: 0 }); }
        for (const o of objs) if (!o.melt && (o.hy < 1400 || o.loose) && !(o.p && o.p.keep && o.kind !== 'big') && gd(ox(o) - thaw.x, oy(o) - near(thaw.y)) < Math.min(1500, thaw.r)) { o.melt = T; ripple(o.x, o.y, 1); }
        for (const p of plates) if (!p.keep && !p.off && gd(px(p) - thaw.x, py(p) - near(thaw.y)) < Math.min(1500, thaw.r)) { p.off = true; ripple(px(p), py(p), 1); chips(px(p), py(p), 4, 30); if (!p.cut) away.push(p); } plates = plates.filter((p) => !p.off || p === on);
      }
      // the lake grows back from its shores, the floes come down again, and what stood there stands there
      if (a > 34 && away.length && T > (thaw.back || 0)) { thaw.back = T + 1.4; const p = away.shift(); if (p === on) away.push(p); else { p.off = false; if (!plates.includes(p)) { p.sunk = 1; toTop(p, -150); plates.push(p); } } }   // (from below: it may be in the picture)
      if (a > 34) for (let i = freed.length - 1; i >= 0; i--) if (fast(freed[i].x, freed[i].y) || hash(i, Math.floor(T * 4), 61) < 0.002) freed.splice(i, 1);
      if (a > 40) { let left = 0; for (const o of objs) if (o.melt && !o.loose) { if (fast(o.hx, o.hy) && fast(o.hx - 20, o.hy) && gd(o.hx - hx, near(o.hy) - hy) > 40) { o.melt = 0; o.rise = T; o.x = o.hx; o.y = o.hy; o.p = null; } else left++; } if (!left && !away.length) { thaw = null; freed.length = 0; for (const p of plates) p.keep = false; } }
    }
    // all of the page, swimming: every letter has its place in one large fish that goes round him
    function fishAt(l, i) {
      const g = T * 0.3, C = Math.cos(g), D = Math.sin(g), X = hx + C * 178, Y = hy * GR + D * 178, h = g + Math.PI / 2; let bx, by;
      if (i === 0) { bx = 98; by = -20; } else if (l.w < 0.8) { const u = l.w / 0.4 - 1; bx = u * 146; by = (hash(i, 5, 71) * 2 - 1) * 66 * Math.sqrt(Math.max(0, 1 - u * u)) * (u > 0 ? 1 : 0.55 + 0.45 * (1 + u)); } else { const k = (l.w - 0.8) / 0.2; bx = -136 - k * 66; by = (hash(i, 6, 71) * 2 - 1) * (10 + k * 58); }
      by += Math.sin(bx / 46 + T * 2.4) * 10 * clamp((90 - bx) / 200, 0, 1); return [X + bx * Math.cos(h) - by * Math.sin(h), (Y + bx * Math.sin(h) + by * Math.cos(h)) / GR];
    }

    // ── sounds: the crack (the big moment), a landing, a splash
    const crack = () => { for (let i = 0; i < 5; i++) tone('square', 1900 - i * 260, 320, 0.035, 0.05, i * 0.028); tone('sine', 190, 48, 0.55, 0.42, 0.03); tone('triangle', 720, 260, 0.35, 0.08, 0.12); };
    const thump = (k) => { tone('sine', 175, 74, 0.13, 0.3 * k); tone('triangle', 540, 300, 0.05, 0.05 * k); }, splash = () => { tone('sine', 420, 150, 0.16, 0.14); tone('sine', 640, 260, 0.1, 0.07, 0.07); };
    const chips = (x, y, n, v = 60) => { for (let i = 0; i < n; i++) { const a = hash(i, Math.floor(T * 60), 5) * TAU, s = v * (0.4 + hash(i, Math.floor(T * 60), 6)); bits.push({ x, y, z: 6, vx: Math.cos(a) * s, vy: (Math.sin(a) * s) / GR, vz: 40 + 60 * hash(i, 7, 7), t: T, ch: "'.,*"[i % 4] }); } };
    const ripple = (x, y, k = 1) => ripples.push({ x, y, t: T, k });

    // the quack on fast ice: he stands on a round piece, and it cracks on to the nearest open water, however crooked
    function cut(x, y) {
      let n = 0; for (let j = -7; j <= 7; j++) for (let i = -9; i <= 9; i++) if (gd(i * CW, j * CH) < 70 && fast(x + i * CW, y + j * CH) && !hard(x + i * CW, y + j * CH)) n++;
      if (n < 14 || hard(x, y)) { thump(1.2); tone('sine', 90, 46, 0.4, 0.3); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; chips(x + Math.cos(a) * 26, y + (Math.sin(a) * 26) / GR, 1, 24); } return; }   // (too thick)
      const p = plate(x, y, 74, Math.floor(x + canon(y) * 7) % 997, { cut: true, w: canon(y) > 900 ? 2 : 0 });
      p.vz = -34; crack(); for (const o of objs) if (!o.p && !o.melt && holds(p, o.x, near(o.y))) { o.y = near(o.y); o.p = p; o.px = p.x; o.py = p.y; }
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; chips(x + Math.cos(a) * 72, y + (Math.sin(a) * 72) / GR, 1, 34); }
      open(p, 170);
    }
    function open(p, reach) {
      const x = px(p), y = py(p); let best = null;
      for (let k = 0; k < 32; k++) { const a = (k / 32) * TAU, c = Math.cos(a), s = Math.sin(a) / GR; for (let d = p.R + 14; d < p.R + reach; d += 7) { const q = cell(x + c * d, y + s * d); if (q >= 0 && chan[q] && !ice[q]) { if (!best || d < best.d) best = { d, c, s, a }; break; } } }
      if (!best) { p.stuck = true; p.away = null; return; }
      p.stuck = false; let n = 0; const wide = p.R * 1.06;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const q = j * NX + i; if (!ice[q]) continue; const dx = X0 + (i + 0.5) * CW - x, Y = near(Y0 + (j + 0.5) * CH), dy = (Y - y) * GR; if (Math.abs(dy) > reach + 260 || hard(x + dx, Y)) continue; const u = dx * best.c + dy * Math.sin(best.a), v = Math.abs(-dx * Math.sin(best.a) + dy * best.c); if (u > -6 && u < best.d + 40 && v < wide + 8 * noise(i / 3, j / 3, 8)) { ice[q] = 0; gone[q] = T; if (n++ % 9 === 0) chips(X0 + i * CW, Y, 1, 30); } }
      runs = null; p.away = { c: best.c, s: best.s, till: T + (best.d - p.R) / 40 + 1.6 };
    }

    const S = {
      get plates() { return plates; }, get on() { return on && on !== 'fast' ? on.id : on; }, get swim() { return swim; }, get leaping() { return !!leap; }, get thaw() { return thaw && +thaw.r.toFixed(0); }, objs, freed, slot, under, fast, get end() { return end && { r: end.r | 0, round }; }, get pic() { return +pic.t.toFixed(2); }, get chain() { return chain; }, canon,
      get round() { return round; },   // (the page goes round: lib/world.js lets the camera follow past its edges)
      lift: () => hz,
      step(dt, env) {
        T = env.t; const st = env.st, h = env.harold; let x = st.h.c * 8 + 4, y = (st.h.r + 1) * 16; if (hx !== hx) { hx = x; hy = y; on = under(x, y); }
        let dx = x - hx, dy = y - hy; if (Math.hypot(dx, dy) > 40) dx = dy = 0;   // (put somewhere: not a walk)
        const go = gd(dx, dy), ux = go > 0.01 ? dx / go : 0, uy = go > 0.01 ? (dy * GR) / go : 0; if (go > 0.2) look = [ux, uy];

        // ── the plates: with the current, round one another, along the edge
        for (const p of plates) { const d = D * Math.round((hy - py(p)) / D); if (d) { p.y += d; p.fy += d; } }
        act = plates.filter((p) => p === on || !p.wa || Math.abs(py(p) - hy) < 900 || (!end && NOT.some((o) => o.p === p)));
        for (const p of act) {
          const X = px(p), Y = py(p), mine = p === on, slope = (midX(Y + 8) - midX(Y - 8)) / 16; const c = canon(Y), low = c > 900 && c < SEAM; const run = (p.cut ? 15 : [12, 19, 15][p.lane + 1]) * (1 + 0.9 * ease(1350, 1500, c) * (1 - ease(2050, 2180, c))); let cx = run * slope, cy = run;
          const off = X - midX(Y); if (!p.cut) cx += low ? (lane(Y, p.wa ? p.lx : p.lane * 0.75) - X) * (0.09 + 0.3 * ease(1400, 1450, c) * (1 - ease(2000, 2060, c))) : ((p.wa ? p.lx * Math.max(40, halfW(Y) - 66) : p.lane * 136) - off) * 0.09; else if (Math.abs(off) > halfW(Y) - p.R) cx -= off * 0.05;
          let keeps = false, his = false; for (const o of objs) if (o.p === p && !o.loose) { keeps = true; if (thawSet.has(o)) his = true; }
          if ((his || (thaw && mine)) && c < 1500) cy *= clamp((560 - c) / 90, 0, 1); if (keeps && !mine) cy *= his || c < 1400 ? 0.4 : 0.8;   // (what he may want again waits for him)
          p.waits = keeps && !his && !mine && !end && c > 1990;
          if (keeps && !his && !mine && !end && c > 1350) { cx += (lane(Y, 0) - X) * 0.4; cy = c > 2060 ? (2060 - c) * 0.6 : cy; }   // (left alone, the word comes down by itself, round the tongues, and waits above the end)
          if (!end && c > 1700 && (mine || keeps)) cy *= clamp((2176 - c) / 60, 0, 1);   // (the ice across the river; what nobody rides goes under it)
          p.caught = low && p.wa && p.touch > 4 && !mine && !keeps ? (p.caught || 0) + dt : 0;   // (so does what has got stuck in a corner)
          p.deep = !mine && !keeps && ((!end && c > 2120 && c < 2512) || p.caught > 3 || (p.deep && p.sunk > 0 && p.sunk < 1));
          if (low || PUSH) { if (p.away && T < p.away.till) { cx = p.away.c * 44; cy = p.away.s * 44; } if (p.stuck) cx = cy = 0; }
          // (near its place, the word pulls: a row of letters wants to be a row)
          p.pull = null; { const g = want(p, mine), d = g && gd(g[0], g[1]); if (g && d < (g[2] === 'not' ? 300 : 165)) { p.pull = g; const v = Math.min(46, 8 + d * 1.1) / (d || 1); cx = g[0] * v; cy = g[1] * v; p.vx += (cx - p.vx) * Math.min(1, dt * 3); p.vy += (cy - p.vy) * Math.min(1, dt * 3); } }
          const w = env.wind(X, Y); cx += w[0] * 3; cy += w[1] * 2;
          // he leans it his way: a little from where he stands, more when he wants on at its edge
          if (mine && !p.stuck) { cx += ((hx - X) / p.R) * 24; cy += (((hy - Y) * GR) / p.R) * 13; if (edge > 0) { cx += look[0] * 40; cy += (look[1] * 40) / GR; } }
          const k = Math.min(1, dt * (mine && edge > 0 ? 1.6 : 0.9)); p.vx += (cx - p.vx) * k; p.vy += (cy - p.vy) * k;
          for (const R of rings) { const d = gd(X - R.x, Y - R.y), f = (T - R.t) * 208; if (!R.kick && p !== on && d < REACH && f >= d && f - 208 * dt < d) { p.shoved = T; const v = 105 * (1 - d / REACH) + 14; p.vx += ((X - R.x) / (d + 1)) * v; p.vy += ((Y - R.y) / (d + 1)) * v; p.vz -= 26 * (1 - d / REACH); } }
          p.wasx = p.x; p.wasy = p.y; p.fx += p.vx * dt; p.fy += p.vy * dt;
          // it sits in the water like a cork: pressed down, it comes up slowly and is still
          p.vz += (-30 * (p.z + (mine && !leap ? 1.6 : 0)) - 5.5 * p.vz) * dt; p.z += p.vz * dt;
          // a small one goes under him, slowly; what reaches the ice across the river goes under that
          const sinks = p.deep || (mine && !leap && p.R < 34 && !p.cut); p.sunk = clamp(p.sunk + (sinks ? dt / 2.6 : -dt / 1.6), 0, 1); if (mine && p.sunk >= 0.9 && !leap) { ripple(X, Y, 1); on = null; }
        }
        for (let a = 0; a < act.length; a++) for (let b = a + 1; b < act.length; b++) {
          const p = act[a], q = act[b]; if (p.sunk > 0.6 || q.sunk > 0.6) continue; const ex = px(q) - px(p), ey = (py(q) - py(p)) * GR, d = Math.hypot(ex, ey) || 1, over = (p.far + q.far) * 0.95 - d; if (over <= 0) continue;
          const nx = ex / d, ny = ey / d, mp = q.R * q.R * (q.waits ? 60 : 1), mq = p.R * p.R * (p.waits ? 60 : 1), m = mp + mq, rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * GR * ny, push = Math.min(over, 60 * dt + over * 0.2);
          p.fx -= (nx * push * mp) / m; p.fy -= (ny * push * mp) / m / GR; q.fx += (nx * push * mq) / m; q.fy += (ny * push * mq) / m / GR;
          if (rel < 0) { const j = -1.25 * rel; p.vx -= (nx * j * mp) / m; p.vy -= (ny * j * mp) / m / GR; q.vx += (nx * j * mq) / m; q.vy += (ny * j * mq) / m / GR; if (rel < -30 && gd(px(p) - hx, py(p) - hy) < 300) { thump(Math.min(0.7, -rel / 120)); chips(px(p) + nx * p.R, py(p) + (ny * p.R) / GR - UP, 3, 30); } }
        }
        // against fast ice: feel round the rim, and go off it the way that is free
        for (const p of act) {
          const X = px(p), Y = py(p); let nx = 0, ny = 0, n = 0;
          for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, c = Math.cos(a), s = Math.sin(a); if (fast(X + c * p.far * 0.97, Y + (s * p.far * 0.97) / GR)) { nx -= c; ny -= s; n++; } }
          p.touch = n; if (!n || p.stuck || p.pull || p.deep) { p.rest = 0; continue; }
          const l = Math.hypot(nx, ny); if (l < 0.3) continue; nx /= l; ny /= l; const push = Math.min(n * 0.5, 46 * dt + 0.05); p.fx += nx * push; p.fy += (ny * push) / GR;
          const v = p.vx * nx + p.vy * GR * ny; if (v < 0) { if (v < -26 && gd(X - hx, Y - hy) < 260) { thump(Math.min(0.8, -v / 70)); chips(X - nx * p.R, Y - (ny * p.R) / GR - UP, 4, 34); } p.vx -= nx * v * 1.2; p.vy -= (ny * v * 1.2) / GR; }
        }
        { const q = act.find((p) => p.pull && Math.hypot(p.pull[0], p.pull[1] * GR) < 2.5); if (q) lock(q, ...q.pull); }
        // (below the lake a floe is shown moving only once it has really gone somewhere: jammed ones would shiver)
        for (const p of act) { const b = p.wa && p !== on ? 1.25 : 0; p.x = Math.round((b ? clamp(p.x, p.fx - b, p.fx + b) : p.fx) * dev) / dev; p.y = Math.round((b ? clamp(p.y, p.fy - b, p.fy + b) : p.fy) * dev) / dev; }
        // what has gone down its water comes in again at the top of it, wherever nobody sees it
        for (const p of plates) if (!p.cut && p !== on && !p.off && out(p)) { const c = canon(py(p)), [y0, y1] = WATERS[p.wa]; if ((p.sunk >= 1 || (p.wa ? c > y1 || c < 900 : c > y1 && c < 2300)) && ((!round && !p.wa) || Math.abs(near(y0) - hy) > vh + p.R / GR + 20)) { p.sunk = 0; toTop(p, y0); } }
        plates = plates.filter((p) => {
          if (!p.cut || p === on || canon(py(p)) < 880 || !out(p, 60)) return true; const mineToo = objs.filter((o) => o.p === p); if (mineToo.some((o) => o.set === 'not') && !end) return true;
          for (const o of mineToo) { o.p = null; o.x = o.hx; o.y = o.hy; o.rise = T; } return false;
        });

        // ── Harold: standing, he goes where his ice goes
        if (on && on !== 'fast' && !leap) { x += on.x - on.wasx; y += on.y - on.wasy; }
        const land = (X, Y, u) => { on = u; swim = false; thump(0.7); if (u !== 'fast') { u.vz -= 42; const k = wild(Y) ? 16 * clamp(1.6 * (58 / u.R) ** 2, 0.8, 3.4) : 16; u.vx += look[0] * k; u.vy += (look[1] * k) / GR; if (T - lastKick < 1.2) note(chain); } chips(X, Y - UP, 3, 26); ripple(X, Y, 0.8); };
        if (leap) {
          leap.t += dt / leap.dur; const u = Math.min(1, leap.t), p = leap.to, tx = leap.x1 + (p === 'fast' ? 0 : p.x - leap.px), ty = leap.y1 + (p === 'fast' ? 0 : p.y - leap.py);
          x = leap.x0 + (tx - leap.x0) * u; y = leap.y0 + (ty - leap.y0) * u; hz = leap.z0 + ((leap.wet ? -6 : UP) - leap.z0) * u + leap.up * 4 * u * (1 - u);
          if (leap.kick && T > leap.say) { leap.say = T + 0.07; if (cry.length < 13 && !under(x, y)) call(x, y); }
          if (u >= 1 && leap.skip) skip(x, y); else if (u >= 1) { const wet = leap.wet; leap = null; const to = under(x, y); if (wet && !to || !to && p !== 'fast' && !plates.includes(p)) plop(x, y); else land(x, y, to || p); }
        } else {
          const u = under(x, y);
          if (u) { if (swim) { climb(x, y, u); } else { on = u; edge = 0; } }
          else if (swim) { x = hx + (x - hx) * 0.62; y = hy + (y - hy) * 0.62; const to = go > 0.2 ? shore(x, y, ux, uy, 8, 30) : null; if (to) start(x, y, to, 13, 0.28); }
          else if (go > 0.05) {
            // at the edge: over to the next piece if one is in reach; else he stays, and leans on it
            const to = shore(x, y, ux, uy, 12, wild(y) && !(on && on.cut) ? 50 : 74); const bx = x, by = y; x = hx + (on !== 'fast' && on ? on.x - on.wasx : 0); y = hy + (on !== 'fast' && on ? on.y - on.wasy : 0);
            if (to) { start(x, y, to, 17 + to.d * 0.16, 0.3 + to.d * 0.0022); edge = 0; } else { edge += dt; if (on === 'fast' && edge > 0.4 || !under(x, y)) { edge = 0; start(x, y, { x: bx + ux * 26, y: by + (uy * 26) / GR, u: 'fast', d: 0 }, 11, 0.34); leap.wet = true; } }
          } else if (!on || !under(x, y)) plop(x, y);
        }
        if (!go) edge = Math.max(0, edge - dt * 3);
        if (!leap) { const z = swim ? -6 + Math.sin(T * 2.1) * 0.8 : on && on !== 'fast' ? top(on) : UP; if (T - lastKick > 1.6) chain = 0; hz = Math.abs(z - hz) < 1.2 && !swim ? Math.round(z * dev) / dev : hz + (z - hz) * Math.min(1, dt * (swim ? 9 : 16)); }
        if (swim && T - lastRipple > (go > 0.2 ? 0.34 : 1.5)) { lastRipple = T; ripple(x, y, 0.6); }
        if (!leap) for (const o of objs) { if (o.melt) continue; const ex = x - ox(o), ey = (y - oy(o)) * GR, d = Math.hypot(ex / (o.w ? o.w / 2 + 16 : o.kind === 'glass' ? 44 : 22), ey / 17); if (d < 1 && d > 0.01 && under(ox(o) + ex / d, oy(o) + ey / d / GR)) { x = ox(o) + ex / d; y = oy(o) + ey / d / GR; } }
        // its shores; two ways lead on: west at the lake, east above the end
        { const c = canon(y), o = y - c; if (x < 130) { if (Math.abs(c - 352) < 46) x = Math.max(12, x); else if (hx < 124) y = clamp(c, 307, 397) + o; else x = 130; } if (x > 1150) { if (Math.abs(c - 2106) < 40) x = Math.min(1268, x); else if (hx > 1156) y = clamp(c, 2067, 2145) + o; else x = 1150; } }
        if (!round) y = clamp(y, 70, end && end.r ? 2480 : 2352); S.left = x < 20 ? 'west' : x > 1260 ? 'east' : null; if (S.left) { const e = ((place && place.exits) || []).find((q) => q.edge === S.left); if (e) st.exit = e; } st.h.c = (x - 4) / 8; st.h.r = y / 16 - 1; hx = x; hy = y;

        // ── the quack
        for (const q of env.quacks) { const e = wild(hy) && !leap && on && !on.cut ? rimAhead(st) : 0;   // (his own piece is a boat: there the quack stays an oar)
          rings.push({ x: q.x, y: q.y, t: T, kick: !!e }); if (e) { kick(hx, hy); continue; } if (swim && !leap && wild(hy)) { if (!look[0] && !look[1]) look = [st.h.flip ? 1 : -1, 0]; chain++; skip(hx, hy); continue; } if (on === 'fast' && !leap) wait = T + 0.1; else if (on && on !== 'fast' && on.stuck) { on.vz -= 30; crack(); open(on, 420); }
          else if (on && on !== 'fast' && !on.pull) { on.vx += look[0] * 78; on.vy += (look[1] * 78) / GR; on.vz -= 24; ripple(px(on) - look[0] * on.R, py(on) - (look[1] * on.R) / GR, 1); } }   // (afloat, it is a stroke: his ice goes the way he faces, what is ahead is shoved aside)
        if (wait && T >= wait) { wait = null; if (on === 'fast' && !leap && !(end && !end.r)) { cut(hx, hy); on = under(hx, hy); } }
        while (rings.length && T - rings[0].t > 1.7) rings.shift();
        for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vz -= 210 * dt; b.z += b.vz * dt; } for (let i = bits.length - 1; i >= 0; i--) if (bits[i].z < 0) bits.splice(i, 1);
        while (ripples.length && T - ripples[0].t > 1.6) ripples.shift();
        while (cry.length && T - cry[0].t > 0.9) cry.shift();
        // the picture loads once its NOT is gone, a line at a time; with only a part of it gone, a few lines and no more
        { const n = NOT.filter((o) => o.p || o.loose || Math.abs(o.x - o.hx) > 20).length, to = pic.done || n === 3 ? 1 : n * 0.06; if (n === 3) pic.done = true; const was = Math.floor(pic.t * 16); if (pic.t < to) pic.t = Math.min(to, pic.t + dt / 3); if (Math.floor(pic.t * 16) > was) tone('triangle', 520 + 24 * was, 500 + 24 * was, 0.06, 0.06); }
        // under it all, quietly: the water
        if (T > hum) { hum = T + 4.5; tone('sine', 58, 54, 6, 0.05, 0, 2); if (hash(Math.floor(T), 3, 81) < 0.3) tone('triangle', 210, 120, 0.9, 0.018, 1.5, 0.3); }
        if (end) goOn(dt); if (thaw) melt(dt); swimmers(dt, env); freeze(dt);
        // off one end of the page and in at the other: all that is near him goes along, and so does the camera
        if (round && !leap) { const s = hy > Y0 + D + 12 ? -D : hy < Y0 - 12 ? D : 0; if (s) { hy += s; st.h.r = hy / 16 - 1; st.shift = s; for (const l of [rings, bits, ripples, cry, shoal, freed]) for (const o of l) o.y += s; for (const p of plates) { p.y += s; p.fy += s; } } }
      },
      ground(W, v) {
        vh = (v[3] - v[1]) / 2 - 16; const put = letters(W), k = (dev = W.dpr), snap = (n) => Math.round(n * k) / k; put.block(COL.water, v[0], v[1], v[2] - v[0], v[3] - v[1]);
        // the water: a dark body, a few dashes going with the current; a quack and whoever goes in make rings
        for (let j = Math.floor(v[1] / 13) - 1; j * 13 < v[3]; j++) for (let i = Math.floor(v[0] / 30) - 1; i * 30 < v[2]; i++) { const J = ((j + 11) % (D / 13) + D / 13) % (D / 13) - 11, u = hash(i, J, 11); if (u > 0.5) continue; const x = i * 30 + hash(i, J, 12) * 24 + Math.sin(T * 0.5 + u * 20) * 5, y = j * 13 + ((T * 3 + u * 40) % 13); if (fast(x, y)) continue; let l = 0.22 + 0.3 * hash(i, J, 13) + 0.12 * Math.sin(T * 0.7 + i + J * 0.6); for (const R of rings) { const d = gd(x - R.x, y - R.y), f = (T - R.t) * 208; if (d < REACH && Math.abs(d - f) < 26) l += 0.7 * (1 - Math.abs(d - f) / 26); } put(u < 0.2 ? '=' : '-', DASH[clamp(Math.round(l * 7), 0, 7)], x, y, 13); if (u < 0.32) put('-', DASH[clamp(Math.round(l * 6), 0, 7)], x + 7, y, 13); }
        for (const r of ripples) { const a = T - r.t, R = 14 + a * 46, n = Math.round(R / 2.2); for (let i = 0; i < n; i++) { const g = (i / n) * TAU, x = r.x + Math.cos(g) * R, y = r.y + (Math.sin(g) * R) / GR; if (!under(x, y)) put('-', DASH[clamp(Math.round((1 - a / 1.6) * 7 * r.k), 0, 7)], x, y, 13); } }
        const seen = [...plates].sort((p, q) => py(p) - py(q)).filter((p) => p.sunk < 0.98 && (round || end || hy < 1300 || canon(py(p)) < EDGE) && !(px(p) + p.R * 1.2 < v[0] || px(p) - p.R * 1.2 > v[2] || py(p) - p.R > v[3] || py(p) + p.R < v[1]));
        const floe = (p) => {
          const z = snap(top(p)), face = p.sunk > 0.05 ? ICES[Math.round(p.sunk * 5)] : COL.ice;
          for (const [i, j] of p.south) put.block(COL.deep, X0 + i * CW + p.x + 3, Y0 + (j + 1) * CH + p.y, CW, 5);
          for (const [i, j] of p.south) rim(put, X0 + i * CW + p.x, Y0 + (j + 1) * CH + p.y, z - UP, i + p.id);
          for (const [j, i, e] of p.rows) put.block(face, X0 + i * CW + p.x, Y0 + j * CH + p.y - z, (e - i) * CW, CH);
          if (p.sunk < 0.4) for (const [i, j] of p.south) put.block(COL.lip, X0 + i * CW + p.x, Y0 + (j + 1) * CH + p.y - z - 1.5, CW, 1.5);
        };
        for (const p of seen) if ((p.under = !end && canon(py(p)) > 2105 && p.sunk > 0.05)) floe(p);   // (what goes under the ice across the river is drawn under it)
        // the fast ice: its thick edge over the water, then its face, then what is written on it
        if (!runs) build();
        const a0 = clamp(Math.floor((v[0] - X0) / CW), 0, NX), a1 = clamp(Math.ceil((v[2] - X0) / CW), 0, NX), b0 = Math.floor((v[1] - Y0) / CH) - 2, b1 = Math.ceil((v[3] - Y0) / CH) + 2;
        if (!round) for (let j = Math.max(0, b0); j < b1; j++) for (const [i, e] of runs.night[row(j)]) if (e > a0 && i < a1) put.block(P.ink, X0 + i * CW, Y0 + j * CH, (e - i) * CW, CH);
        for (let j = b0; j < b1; j++) for (const i of runs.south[row(j)]) if (i >= a0 && i < a1) rim(put, X0 + i * CW, Y0 + (j + 1) * CH, 0, i);
        for (let j = b0; j < b1; j++) for (const [i, e] of runs.rows[row(j)]) if (e > a0 && i < a1) put.block(COL.ice, X0 + i * CW, Y0 + j * CH - UP, (e - i) * CW, CH);
        for (let j = b0; j < b1; j++) for (const i of runs.south[row(j)]) if (i >= a0 && i < a1) put.block(COL.lip, X0 + i * CW, Y0 + (j + 1) * CH - UP - 1.5, CW, 1.5);
        for (const p of seen) if (!p.under) floe(p);
        // the letters that haven't loaded: dark under the ice, bright in open water
        const big = thaw && thaw.r > 500 && T - thaw.t < 38; if (thaw && thaw.r > 0 && thaw.r < 1500) for (let i = 0; i < 150; i++) { const g = (i / 150) * TAU; put(i % 3 ? '*' : '+', i % 2 ? P.beige : COL.lip, thaw.x + Math.cos(g) * thaw.r, near(thaw.y) + (Math.sin(g) * thaw.r) / GR - 4, 16); }
        let n0 = 0; for (const l of freed.length ? shoal.concat(freed) : shoal) { if (big && n0++ === 0) continue; const g = clamp(l.vx * 0.006, -0.5, 0.5), u = under(l.x, l.y); put.at(l.ch, u ? UNDER : FISH[3 + Math.floor(l.u * 4)], l.x, l.y - (u ? UP - 1 : 0), 17, g); }
        if (big) { put('O', P.ink, shoal[0].x + 1, shoal[0].y + 2, 38); put('O', P.beige, shoal[0].x, shoal[0].y, 32); }   // (its eye)
        for (let j = b0 + Math.abs(b0 % 2); j < b1; j += 2) for (let i = a0, J = row(j); i < a1; i++) { const q = J * NX + i, c = PAGE[q]; if (!ice[q]) continue; if (c) put(c, TXT[clamp(Math.round((0.25 + 0.75 * FROST[q]) * 11), 0, 11)], X0 + (i + 0.5) * CW, Y0 + (j + 1) * CH - UP, 14); else if (hash(i, J, 15) < 0.16) put(hash(i, J, 16) < 0.5 ? '.' : "'", TXT[7], X0 + (i + 0.5) * CW, Y0 + (j + 1) * CH - UP, 13); }
        for (const p of seen) { if (p.sunk > 0.45) continue; const z = snap(top(p)), dim = 1 - p.sunk / 0.45; for (const [i, j, c, f] of p.cells) if (!p.under || !fast(X0 + (i + 0.5) * CW + p.x, Y0 + (j + 1) * CH + p.y)) put(c, TXT[clamp(Math.round((0.3 + 0.7 * f) * 11 * dim), 0, 11)], X0 + (i + 0.5) * CW + p.x, Y0 + (j + 1) * CH + p.y - z, 14); }
        for (const d of dry) if (d.z > 0 || under(d.x, d.y)) put.at(d.ch, COL.lip, d.x, d.y - UP - d.z, 14, d.a);
        if (near(PIC.y) < v[3] && near(PIC.y) + PIC.h > v[1]) picture(put);
        for (const l of cry) { const u = (T - l.t) / 0.9; put(l.ch, P.beige, l.x, l.y - 6 - 34 * Math.sin(Math.PI * u), 24); }
        put.done();
      },
      items() {
        const out = [{ feet: 1e5, f: (W) => { const put = letters(W); for (const b of bits) put(b.ch, COL.lip, b.x, b.y - b.z, 14); put.done(); } }];
        for (const o of objs) if (Math.abs(oy(o) - hy) < vh + 190 && !(o.melt && T - o.melt > 3)) out.push({ feet: oy(o), f: (W) => { const put = letters(W); stand(o, put); put.done(); } });
        if (T - haw > 0.4 && T - haw < 3 && !thaw) out.push({ feet: 1e5, f: (W) => { const put = letters(W); ['haw', 'haw', 'haw'].forEach((w, i) => { if (T - haw > 0.4 + i * 0.35) [...w].forEach((ch, c) => put(ch, P.beige, ox(oA) - 150 + i * 44 + c * 9, oy(oA) + 34 + (i % 2) * 12, 17)); }); put.done(); } });
        // paddling: the water stands over his feet
        if (swim && !leap) out.push({ feet: hy + 0.2, f: (W) => { const put = letters(W); put.block(COL.water, hx - 29, hy - 2, 58, 11); for (let i = -3; i <= 3; i++) put(i % 2 ? '-' : '=', DASH[5 - Math.abs(i)], hx + i * 8 + Math.sin(T * 1.6 + i) * 1.5, hy - 1 + (i % 2), 13); put.done(); } });
        return out;
      },
    };
    // ── what stands frozen in it, tall: an hourglass that stopped, panes of the page pushed up on edge, and four big letters.
    // Each stands on the ice under its foot, and goes along when that is cut out
    function stand(o, put) {
      const H = o.kind === 'glass' ? 116 : o.kind === 'pane' ? o.h + 8 : 52, down = o.melt ? Math.min(H, (T - o.melt) * 58) : o.rise ? Math.max(0, H - (T - o.rise) * 40) : 0; if (down >= H) return;
      const z0 = (o.p ? Math.round(top(o.p) * dev) / dev : UP) - down, x = ox(o), y = oy(o) - z0;
      if (o.kind === 'glass') { const G = ['=======', '\\ ::: /', ' \\ : / ', '  \\ /  ', '  / \\  ', ' /   \\ ', '/     \\', '=======']; put.block(COL.under, x - 34, y - 3, 74, 7); G.forEach((row, j) => { const w = [30, 26, 20, 11, 11, 20, 26, 30][j]; put.block(P.ink, x - w, y - 112 + j * 14, w * 2, 15); [...row].forEach((ch, i) => { if (ch !== ' ') { put(ch, COL.face, x + (i - 3) * 9 + 1.5, y - 103 + j * 14, 19); put(ch, ch === ':' ? COL.lip : COL.lip, x + (i - 3) * 9, y - 105 + j * 14, 19); } }); }); put('.', P.beige, x, y - 105 + 3.6 * 14, 19); }
      else if (o.kind === 'pane') { const w = o.w, h = o.h, sk = o.sk; put.block(COL.under, x - w / 2 - 4, y - 3, w + 14, 7); for (let z = 0; z < h; z += 4) { const dx = (z / h) * sk; put.block(COL.face, x + w / 2 + dx, y - z - 4, 8, 4.5); put.block(z > h - 5 ? COL.lip : COL.pane, x - w / 2 + dx, y - z - 4, w, 4.5); } for (let j = 0; j * 13 < h - 14; j++) { const t = LINES[(o.seed + j) % LINES.length]; for (let c = 0; c < t.length && c * 8 < w - 12; c++) put(t[c], TXT[11 - (j % 3) * 2], x - w / 2 + 9 + c * 8 + ((h - 12 - j * 13) / h) * sk, y - h + 12 + j * 13, 14); } }
      else if (o.kind === 'big') { put.block(COL.under, x - 13, y - 3, 32, 6); for (let q = 6; q > 0; q--) put(o.ch, q > 4 ? P.ink : COL.face, x + q * 0.8, y - 21 + q * 0.7, 62); put(o.ch, thaw && !thaw.r ? P.beige : COL.lip, x, y - 21, 62); }
      if (down > 0) { const w = (o.w || (o.kind === 'glass' ? 70 : 34)) + 30; put.block(o.melt ? COL.water : COL.ice, x - w / 2, oy(o) - (o.melt ? 0 : UP), w, down + 6); }
    }
    const ox = (o) => o.x + (o.p ? o.p.x - o.px : 0), oy = (o) => (o.p ? o.y + o.p.y - o.py : near(o.y));
    const bob = (p) => (p.stuck ? 0.5 : 1.1) * Math.sin(T * 1.25 + p.seed);
    const top = (p) => UP + p.z + bob(p) - 8.5 * p.sunk;
    function toTop(p, y) { p.fy = p.y = near(y) - p.cy; p.fx = p.x = midX(y) + (p.wa ? p.lx * Math.max(40, halfW(y) - 66) : p.lane * 136) - p.cx; p.vx = p.vy = 0; }
    // ── the kick, in the loose ice. At an edge, a quack throws him off it, as far as the ice shoots back; if the next piece is
    // too far, he skips once off the water like a flat stone
    const PENT = [0, 2, 4, 7, 9, 12, 14, 16, 19], note = (n) => tone('triangle', 262 * 2 ** (PENT[Math.min(n, 8)] / 12), 262 * 2 ** (PENT[Math.min(n, 8)] / 12), 0.35, 0.12);
    const call = (x, y) => { cry.push({ x, y, t: T, ch: chain <= 1 && !cry.length ? 'w' : 'e' }); tone('triangle', 420 + 60 * chain + 24 * cry.length, 560 + 60 * chain + 24 * cry.length, 0.09, 0.035); };
    function rimAhead(st) { if (!look[0] && !look[1]) look = [st.h.flip ? 1 : -1, 0]; const me = under(hx, hy); if (!me) return 0; for (let e = 4; e <= 40; e += 3) if (!under(hx + look[0] * e, hy + (look[1] * e) / GR)) return e; return 0; }
    function aim(x, y, from, to, not, like = 0) {   // (like: how far he would rather go)
      const a0 = Math.atan2(look[1], look[0]); let best = null;
      for (const t of [0, 0.14, -0.14, 0.28, -0.28, 0.42, -0.42]) { const c = Math.cos(a0 + t), s = Math.sin(a0 + t) / GR; let wet = !not; for (let d = from; d <= to; d += 5) { const u = under(x + c * d, y + s * d); if (!u) { wet = true; continue; } if (u === not || !wet) continue; const k = Math.abs(d - like) + Math.abs(t) * 160; if (!best || k < best.k) { const deep = under(x + c * (d + 16), y + s * (d + 16)) === u ? 16 : 0; best = { x: x + c * (d + deep), y: y + s * (d + deep), u, d, k }; } if (!like) break; } }
      return best;
    }
    function kick(x, y) {
      const hit = aim(x, y, 40, 190, on, 105); chain++; lastKick = T; tone('sine', 240, 430, 0.14, 0.16);
      if (on !== 'fast') { const v = 150 * Math.min(1.7, 52 / on.R); on.vx -= look[0] * v; on.vy -= (look[1] * v) / GR; on.vz -= 46; } chips(x, y - UP, 5, 60);
      if (hit && hit.d <= 112) start(x, y, hit, 22 + hit.d * 0.12, 0.34 + hit.d * 0.0022);
      else { const d = hit ? hit.d * 0.6 : 108; start(x, y, { x: x + look[0] * d, y: y + (look[1] * d) / GR, u: 'fast', d }, 28, 0.36 + d * 0.0016); leap.wet = leap.skip = true; }
      leap.kick = true; leap.say = T + 0.1;
    }
    function skip(x, y) {
      const u = under(x, y); if (u) { leap = null; on = u; swim = false; thump(0.7); return; }
      ripple(x, y, 1); chips(x, y, 5, 46); tone('sine', 760, 1250, 0.09, 0.13); on = null; lastKick = T; const hit = aim(x, y, 6, 120, null);
      if (hit) start(x, y, hit, 15 + hit.d * 0.08, 0.26 + hit.d * 0.002); else { start(x, y, { x: x + look[0] * 56, y: y + (look[1] * 56) / GR, u: 'fast', d: 56 }, 13, 0.34); leap.wet = true; }
      leap.kick = true; leap.say = T;
    }
    // ── the picture in its frame, lying in the ice: what is round it, a third as large, now. Loaded as far as pic.t
    function picture(put) {
      const { x: fx, w, h, k } = PIC, fy = near(PIC.y) - UP, x0 = PIC.cx - (w * k) / 2, y0 = near(PIC.cy) - (h * k) / 2, yMax = Math.round(h * pic.t);
      put.block(COL.face, fx - 4, fy - 4, w + 8, h + 8); put.block(COL.lip, fx - 2, fy - 2, w + 4, h + 4); put.block(P.ink, fx, fy, w, h);
      const at = (x, y, p) => { if (!p) return [Math.round((x - x0) / k), Math.round((y - y0) / k)]; const gx = X0 + p.i0 * CW, gy = Y0 + p.j0 * CH; return [Math.round((p.x + gx - x0) / k) + Math.round((x - p.x - gx) / k), Math.round((p.y + gy - y0) / k) + Math.round((y - p.y - gy) / k)]; }, b = (c, x, y, bw, bh) => { const x1 = clamp(x, 0, w), x2 = clamp(x + bw, 0, w), y1 = clamp(y, 0, yMax), y2 = clamp(y + bh, 0, yMax); if (x2 > x1 && y2 > y1) put.block(c, fx + x1, fy + y1, x2 - x1, y2 - y1); };
      const ch = (c, col, x, y, size) => { if (x > 6 && x < w - 6 && y > 8 && y < yMax - 6) put(c, col, fx + x, fy + y, size); };
      if (pic.t < 1) { put('x', P.red || COL.lip, fx + 15, fy + 15, 22); for (let i = 0; i < 4; i++) { put(i % 2 ? '|' : '-', COL.pane, fx + (i === 1 ? 6 : i === 3 ? 24 : 15), fy + (i === 0 ? 5 : i === 2 ? 26 : 15), 18); } }
      if (!yMax) return; b(COL.water, 0, 0, w, h);
      for (let j = Math.floor((y0 - Y0) / CH); j * CH + Y0 < y0 + h * k; j++) for (const [i, e] of runs.rows[row(j)]) { const [a, y] = at(X0 + i * CW, Y0 + j * CH), [z] = at(X0 + e * CW, 0); b(COL.ice, a, y - 3, z - a, 2); }
      for (let j = Math.floor((y0 - Y0) / CH); j * CH + Y0 < y0 + h * k; j++) for (const i of runs.south[row(j)]) { const [a, y] = at(X0 + i * CW, Y0 + (j + 1) * CH); b(COL.face, a, y - 3, 3, 3); }
      for (const l of shoal) { const [x, y] = at(l.x, l.y); if (!under(l.x, l.y)) b(FISH[5], x, y, 2, 1); }
      for (const p of plates) { if (p.sunk > 0.6 || Math.abs(py(p) - near(PIC.cy)) > 290) continue; const [ox0, oy0] = at(p.x + X0 + p.i0 * CW, p.y + Y0 + p.j0 * CH); for (const [i, j] of p.south) b(COL.face, ox0 + Math.round(((i - p.i0) * CW) / k), oy0 + (j + 1 - p.j0) * 2 - 3, 3, 3); for (const [j, i, e] of p.rows) { const a = Math.round(((i - p.i0) * CW) / k), z = Math.round(((e - p.i0) * CW) / k); b(COL.ice, ox0 + a, oy0 + (j - p.j0) * 2 - 3, z - a, 2); } }
      { const [a, y] = at(fx, fy + UP); b(COL.lip, a - 1, y - 4, w / k + 2, h / k + 2); b(COL.water, a, y - 3, w / k, h / k); b(COL.ice, a, y - 3, 22, h / k); }   // (the frame is in the picture too)
      for (const o of objs) if (!o.melt && o.kind === 'big') { const [x, y] = at(ox(o), oy(o), o.p); ch(o.ch, COL.lip, x, y - 10, 21); }
      { const [x, y] = at(hx, hy, !leap && on && on !== 'fast' ? on : null), f = look[0] < 0 ? -1 : 1, Z = y - (leap ? Math.round(hz / k) : swim ? 0 : 3), B = (c, dx, dy, bw, bh) => b(c, x + (f > 0 ? dx : -dx - bw), Z + dy, bw, bh); B(P.ink, -9, -8, 18, 9); B(P.ink, 0, -14, 9, 8); B(P.yellow || P.duck, -8, -7, 15, 6); B(P.yellow || P.duck, 1, -13, 6, 7); B(P.red, 7, -10, 3, 2); B(P.ink, 4, -11, 1, 1); if (pic.t >= 1 && x > 0 && x < w) { const [a, q] = at(fx, fy + UP); b(P.yellow || P.duck, a + Math.round(x / k) - 1, q - 3 + Math.round(y / k) - 2, 3, 2); } }
      for (const R of rings) { const r = (T - R.t) * 208; if (r < REACH) for (let i = 0; i < 26; i++) { const g = (i / 26) * TAU, [x, y] = at(R.x + Math.cos(g) * r, R.y + (Math.sin(g) * r) / GR); b(P.beige, x, y, 1.5, 1.5); } }
      if (pic.t < 1) put.block(COL.lip, fx, fy + yMax, w, 1);
    }
    function rim(put, x, y, z, i) { put.block(COL.face, x, y - UP - z, CW, UP + z + 1); if (i % 2) put('|', COL.crack, x + CW / 2, y - UP / 2 - z / 2, 12); }
    // the first ice in that direction, a little to either side of it too
    function shore(x, y, ux, uy, from, far) {
      for (let d = from; d <= far; d += 4) for (const t of [0, 0.22, -0.22, 0.45, -0.45]) { const c = Math.cos(t), s = Math.sin(t), vx = ux * c - uy * s, vy = ux * s + uy * c, X = x + vx * d, Y = y + (vy * d) / GR, u = under(X, Y); if (!u || (u === on && !swim)) continue; const X2 = X + vx * 12, Y2 = Y + (vy * 12) / GR; return under(X2, Y2) === u ? { x: X2, y: Y2, u, d } : { x: X, y: Y, u, d }; }
      return null;
    }
    function start(x, y, to, up, dur) { leap = { x0: x, y0: y, x1: to.x, y1: to.y, px: to.u === 'fast' ? 0 : to.u.x, py: to.u === 'fast' ? 0 : to.u.y, to: to.u, t: 0, up, dur, z0: hz }; if (on && on !== 'fast') { on.vx -= look[0] * 14; on.vy -= (look[1] * 14) / GR; on.vz -= 16; } if (swim) ripple(x, y); swim = false; }
    function climb(x, y, u) { start(x, y, { x: x + look[0] * 8, y: y + (look[1] * 8) / GR, u, d: 0 }, 12, 0.24); }
    function plop(x, y) { chain = 0; on = null; swim = true; edge = 0; splash(); chips(x, y, 6, 40); ripple(x, y, 1); }
    // the fast ice as rows to paint, and the columns where it ends over water
    function build() {
      runs = { rows: [], south: [], night: [] };
      for (let j = 0; j < NY; j++) { const r = [], k = [], d = [], n = row(j + 1) * NX; for (let i = 0; i < NX; i++) if (ice[j * NX + i]) { let e = i; while (e < NX && ice[j * NX + e]) { if (!ice[n + e]) d.push(e); e++; } r.push([i, e]); i = e; } if (!round) for (let i = 0; i < NX; i++) if (night[j * NX + i]) { let e = i; while (e < NX && night[j * NX + e]) e++; k.push([i, e]); i = e; } runs.rows.push(r); runs.south.push(d); runs.night.push(k); }
    }
    function swimmers(dt, env) {
      // (the second time he comes to the lake they lean from the one half of the word towards the other)
      const lean = round && !thaw && !oH.melt && !oA.melt && !atH() && Math.abs(ox(oH) - hx) < 340 && Math.abs(oy(oH) - hy) < 250 ? [ox(oH) + 26, oy(oH) + 8, ox(oA) - 26, oy(oA) + 8] : null;
      const fish = thaw && thaw.r > 500 && T - thaw.t < 38, all = freed.length ? shoal.concat(freed) : shoal;
      for (let n = 0; n < all.length; n++) { const l = all[n];
        if (fish) { const [tx, ty] = fishAt(l, n), dx = tx - l.x, dy = ty - l.y, d = gd(dx, dy) || 1, v = Math.min(230, d * 1.9), k = Math.min(1, dt * 2.6); l.vx += ((dx / d) * v - l.vx) * k; l.vy += ((dy / d) * v - l.vy) * k; }
        else {
        const a = l.u * TAU + T * (l.w < 0.5 ? 0.3 : -0.24), R = 26 + l.w * 120, go = lean && l.w < 0.7, tx = go ? lean[0] + (lean[2] - lean[0]) * l.u + 7 * Math.cos(a * 2) : hx + Math.cos(a) * R, ty = go ? lean[1] + (lean[3] - lean[1]) * l.u + 7 * Math.sin(a * 2) : hy + (Math.sin(a) * R) / GR, dx = tx - l.x, dy = ty - l.y, d = gd(dx, dy) || 1, v = Math.min(96, d * 0.9);
        const k = Math.min(1, dt * (0.9 + l.u)); l.vx += ((dx / d) * v - l.vx) * k; l.vy += ((dy / d) * v - l.vy) * k; }
        for (const r of rings) { const q = gd(l.x - r.x, l.y - r.y), f = (T - r.t) * 208; if (q < REACH && f >= q && f - 208 * dt < q) { const p = 210 * (1 - q / REACH) + 40; l.vx += ((l.x - r.x) / (q + 4)) * p; l.vy += ((l.y - r.y) / (q + 4)) * p; } }
        l.x += l.vx * dt; l.y += l.vy * dt;
      }
      for (const d of dry) { d.y = near(d.y); const w = env.wind(d.x, d.y), f = Math.max(0, Math.hypot(w[0], w[1]) - 0.9), air = d.z > 0 ? 0.8 : 2.4; d.vx += (w[0] * f * 120 - d.vx * air) * dt; d.vy += (w[1] * f * 50 - d.vy * air) * dt; if (f > 0.4 && d.z <= 0) d.vz = 16 + 22 * hash(d.i, Math.floor(T), 4); d.vz -= 95 * dt; d.z = Math.max(0, d.z + d.vz * dt); if (!d.z && d.vz < 0) d.vz = 0; for (const r of rings) { const q = gd(d.x - r.x, d.y - r.y), g = (T - r.t) * 208; if (q < REACH && g >= q && g - 208 * dt < q) { d.vx += ((d.x - r.x) / (q + 6)) * 110; d.vy += ((d.y - r.y) / (q + 6)) * 110; d.vz = 60; } } d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.vx * dt * 0.07; if (!d.z && !under(d.x, d.y) || d.x > 1240) { d.x = d.x > 700 && d.x < 1240 ? 900 + 200 * hash(d.i, Math.floor(T), 8) : 90 + 260 * hash(d.i, Math.floor(T), 9); d.y = near(110 + 520 * hash(d.i, Math.floor(T), 7)); d.vx = d.vy = 0; } }
    }
    // what was cut skins over again from its edges after a while; the channel stays open
    function freeze(dt) { sweep += dt; if (sweep < 0.12) return; sweep = 0; const add = []; for (let j = 0; j < NY; j++) for (let i = 1; i < NX - 1; i++) { const q = j * NX + i; if (ice[q] || chan[q] || night[q] || T - gone[q] < 20) continue; const n = ice[q - 1] + ice[q + 1] + ice[row(j - 1) * NX + i] + ice[row(j + 1) * NX + i]; if (!n || hash(q, Math.floor(T * 8), 2) > (thaw ? 0.3 : 0.1) * n) continue; const x = X0 + (i + 0.5) * CW, y = near(Y0 + (j + 0.5) * CH); if (plates.some((p) => gd(x - px(p), y - py(p)) < p.far + 10) || gd(x - hx, y - hy) < 20) continue; add.push(q); } if (add.length) { for (const q of add) ice[q] = 1; runs = null; } }
    return S;
  };
})();
