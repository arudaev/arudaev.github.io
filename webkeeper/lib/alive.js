// alive.js – how the meadow comes alive without changing its look: the camera that doesn't tremble, Harold's hop, how the
// grass lies when nothing blows, and a tree whose every branch moves by itself. What pushes is lib/field.js; lib/world.js puts
// the two together, everywhere but in the party room and the lab.
(function () {
  const { hash } = Webkeeper, TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ── the camera: a critically damped spring to Harold and a little ahead of him; the look ahead comes in slowly of its
  // own, so turning round is a glide, not a lurch. bounds(x, y): where it may look – it is the target that stops there, so the
  // camera comes to rest on the world's edge instead of running into it. It also ends: once Harold stands and it is close and
  // slow, it stays where it is until he goes on (a spring's last px are single ticks of the whole picture).
  const CAM = { w: 5.6, ahead: 0.24, aheadW: 2.4, rest: 20, near: 24 };
  // (exact: something has to be wholly in the picture, so it doesn't stop short of it)
  const rests = (was, hv, v, off, exact) => Math.abs(hv) < 1 && Math.abs(off) < (exact ? 1.5 : was ? CAM.near * 2 : CAM.near) && Math.abs(v) < CAM.rest;
  function camStep(c, tx, ty, hvx, hvy, dt, bounds) {
    const n = Math.max(1, Math.ceil(dt * 60 - 1e-6)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const k = 1 - Math.exp(-h * CAM.aheadW);
      c.ax += (hvx * CAM.ahead - c.ax) * k; c.ay += (hvy * CAM.ahead - c.ay) * k;
      const to = { x: tx + c.ax, y: ty + c.ay }, g = bounds ? bounds(to.x, to.y) : to; c.hx = g.x !== to.x; c.hy = g.y !== to.y;
      c.rx = rests(c.rx, hvx, c.vx, g.x - c.x, c.exact); c.ry = rests(c.ry, hvy, c.vy, g.y - c.y, c.exact);
      if (c.rx) c.vx = 0; else { c.vx += (CAM.w * CAM.w * (g.x - c.x) - 2 * CAM.w * c.vx) * h; c.x += c.vx * h; }
      if (c.ry) c.vy = 0; else { c.vy += (CAM.w * CAM.w * (g.y - c.y) - 2 * CAM.w * c.vy) * h; c.y += c.vy * h; }
    }
    return c;
  }
  // the camera as drawn: Harold on a whole device pixel, and he a whole number of them from the middle, so every layer moves by
  // the same whole pixels. Held (an edge, a talk), it is the camera that stands still and he who moves
  const snap = (c, h, k, held) => (held ? Math.round(c * k) : Math.round(h * k) - Math.round((h - c) * k)) / k;
  const px = (v, k) => Math.round(v * (k || 1)) / (k || 1);

  // ── how the grass lies when nothing blows: combed into sweeps, as October's wind threw it, and still. The field leans it from there
  const WAVE = { len: 940, per: 11, slant: 0.42, bow: 0.55, bowLen: 1500 }, LIE = 0.15, REST = -0.14, LEAN = 0.44;
  const GLSL = `
float lies(vec2 p) { return ${REST.toFixed(3)} + ${LIE} * (sin(p.x * 0.01125 + sin(p.y * 0.0125)) * 0.6 + sin(p.x * 0.002875 + 0.6) * 0.55) + ${(LEAN / 2).toFixed(3)}; }`;
  // the breath a branch feels: one slow wave, eleven seconds from crest to crest
  const breath = (x, y, t) => REST + LIE * (Math.sin(x * 0.01125 + Math.sin(y * 0.0125)) * 0.6 + Math.sin(x * 0.002875 + 0.6) * 0.55)
    + LEAN * (0.5 + 0.5 * Math.sin(TAU * ((x + y * WAVE.slant) / WAVE.len - t / WAVE.per) + WAVE.bow * Math.sin(((y - x * 0.3) / WAVE.bowLen) * TAU)));

  // ── his hop: 46 px of ground each, always finished. step(x, y, moving, dt) → true in the frame he lands
  const HOP = { len: 46, up: 9, push: 1.15 };
  function hopper() {
    const H = { ph: 0, lift: 0, x: NaN, y: NaN, step(x, y, moving, dt) {
      let far = Math.hypot(x - H.x, (y - H.y) * 1.8); if (!(far < 60)) far = 0;   // (a door, a jump of the save: not a hop)
      H.x = x; H.y = y; const was = H.ph;
      if (moving) H.ph += Math.max(far / HOP.len, dt * 1.5); else if (H.ph % 1 > 0.001) H.ph = Math.min(Math.ceil(H.ph), H.ph + dt * 4.2);
      H.lift = HOP.up * Math.sin(Math.PI * (H.ph % 1));
      return Math.floor(H.ph) > Math.floor(was) && (moving || was % 1 > 0);
    } };
    return H;
  }

  // ── a tree in parts, its painting unchanged. Every clump of leaves is a weight on a spring of its own; what lies between two
  // of them, wood or leaf, goes with both. So a branch moves with its leaves, and a quack on one side moves that side.
  // limbsG(h, cv): the marks of a canvas (lib/marks.js) tied to the trees painted into it (cv.trees), a slice at a time →
  // { trees, off: [x, y] of every node, att: per mark four nodes and four weights (the trunk's lean, then three clumps) }
  function* limbsG(h, cv) {
    const ST = 22, F = new Float32Array(h.bytes.buffer, h.bytes.byteOffset, h.data.n * ST), n = h.data.n, att = new Float32Array(n * 8); let nodes = 0;
    const trees = cv.trees.map((q, j) => {
      const u = cv.ch, x = (q.c + 0.5) * cv.cw, y = q.foot * cv.ch, top = q.tree.height * u, s = clamp(top / 300, 0.6, 1.2), at = nodes++;
      const A = q.tree.clumps.map((k, i) => ({ x: q.c * cv.cw + k.x * 2 * cv.cw, y: y + k.y * u, ox: 0, oy: 0, vx: 0, vy: 0, w: 2.6 + 1.6 * hash(i, j, 8), i, at: nodes++ }));
      return { x, y, top, s, at, A, lean: 0, v: 0, r: q.tree.crown.rx * u, due: 2 };
    });
    for (let i = 0; i < n; i++) {
      if (i % 1500 === 1499) yield;
      const o = i * ST; if (!(F[o + 11] > 0)) continue;
      const x = F[o], y = F[o + 1], sx = F[o + 12]; let T = null;
      for (const t of trees) if (Math.abs(t.x - sx) < 1 && y < t.y + 24 && (!T || t.y < T.y)) T = t;
      if (!T) continue;
      let a = null, b = null, c = null, da = 1e9, db = 1e9, dc = 1e9;
      for (const q of T.A) { const d = Math.hypot(q.x - x, (q.y - y) * 1.3); if (d < da) { c = b; dc = db; b = a; db = da; a = q; da = d; } else if (d < db) { c = b; dc = db; b = q; db = d; } else if (d < dc) { c = q; dc = d; } }
      const H = clamp((T.y - y) / T.top, 0, 1), up = clamp((H - 0.3) / 0.35, 0, 1), k = 26 * T.s, g = [da, db, dc].map((d) => Math.exp(-((d / k) ** 2)) + 1e-4), sum = g[0] + g[1] + g[2], p = i * 8;
      att[p] = T.at; att[p + 4] = H ** 1.6;
      [a, b, c].forEach((q, j) => { if (q) { att[p + 1 + j] = q.at; att[p + 5 + j] = (g[j] / sum) * up; } });
    }
    const L = { cv, trees, off: new Float32Array(Math.max(1, nodes) * 2), n: Math.max(1, nodes), att };
    const lit = cv.bulbs ? cv.bulbs() : []; if (lit.length) cv.hangs = hangs(F, n, L, lit);
    return L;
  }
  // how far each of a lit tree's lights has moved with its branch: at(i) → [x, y]
  function hangs(F, n, L, list) {
    const key = (x, y) => Math.fround(x) + '|' + Math.fround(y), at = new Map(list.map((b, i) => [key(b.x, b.y), i])), mark = [];
    for (let i = 0; i < n; i++) { const k = at.get(key(F[i * 22], F[i * 22 + 1])); if (k !== undefined) mark[k] = i * 8; }
    return (i) => { const p = mark[i], o = [0, 0]; if (p !== undefined) for (let j = 0; j < 4; j++) { const w = L.att[p + 4 + j], q = L.att[p + j] * 2; o[0] += w * L.off[q]; o[1] += w * L.off[q + 1]; } return o; };
  }
  // one step on: read(x, y) → [push east, push south, a quack's strength] at a place in world px; ox, oy: where the canvas lies
  const FIR = 0.6;
  function limbStep(L, ox, oy, t, dt, read0, seen) {
    // (a word that has just stood up as a tree stands in calm air, and feels the wind little by little; it is stiffer than the
    // trees round it. cv.stood: how long it has been standing, lib/layers.js)
    const still = L.cv && L.cv.glh ? FIR * clamp(((L.cv.stood || 0) - 2) / 4, 0, 1) : 1, read = still === 1 ? read0 : (x, y) => read0(x, y).map((v) => v * still);
    for (const T of L.trees) {
      const fx = ox + T.x, fy = oy + T.y - 6; if (!seen(fx, fy, T.top)) continue;
      const f0 = read(fx, fy); T.stir = Math.hypot(f0[0], f0[1]);
      T.v += (3.6 * (f0[0] * 5 * T.s - T.lean) - 1.1 * T.v) * dt; T.lean += T.v * dt; L.off[T.at * 2] = T.lean;
      for (const a of T.A) {
        const f = read(ox + a.x, fy), c = breath(ox + a.x, oy + a.y, t + a.i * 0.7) - 0.1, s = T.s;
        a.vx += (a.w * a.w * ((f[0] + c) * 9 * s - a.ox) - 0.9 * a.w * a.vx) * dt;
        a.vy += (a.w * a.w * ((-Math.abs(f[0]) * 1.5 - f[2] * 9 + f[1] * 2 + Math.sin(t * 0.8 + a.i) * 1.2) * s - a.oy) - 0.9 * a.w * a.vy) * dt;
        a.ox += a.vx * dt; a.oy += a.vy * dt; L.off[a.at * 2] = a.ox; L.off[a.at * 2 + 1] = a.oy;
      }
    }
    L.due = true;
  }

  window.WK_ALIVE = { CAM, camStep, snap, px, GLSL, HOP, hopper, limbsG, limbStep };
})();
