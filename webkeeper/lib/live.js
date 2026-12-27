// live.js – what a place brings of its own that no brush paints: a ground that gives, a thing with a weight. A place file
// lists them ("live": [{ "kind": "sheet", … }, { "kind": "bell", … }]); lib/world.js steps them once a frame and draws them with
// the rest. A meadow has none, and nothing here runs for it.
//
//   WK_LIVE.kinds.<kind> = (def, place, room, env) => ({      everything in the area's own px (a big cell is 8 × 16)
//     turn(dt), lay()    for what moves others: it turns, then says where everything on it is; the words are read after that
//     step(dt, env)      one frame on
//     floor, lie, over(put, view, env)   drawn on the ground, under everyone: what the ground is, what lies on it, what lies on
//                        that. All the place's things share one batch, first every floor, then all that lies … · view: [x0, y0, x1, y1]
//     stand(add, env)    what stands there: add(feet, f(put)), drawn among whoever stands there, sorted by the feet; also one
//                        batch behind Harold and one before him
//     ground(W, view), items() → [{ feet, f(W) }]        the same two with a batch of its own (each a copy of the whole picture)
//     targets()          what here answers a quack: [{ x, y, r, dots, up, turning, deaf, go() }] – see `hear`
//     lift(x, y)         how far the ground stands up there (px): Harold, the cast and the letters ride on it
//     strike(x, y, amp)  something lands on it there
//     solid(c, r)        nobody walks on that big cell now
//     round              true: the place goes on past its upper and lower edge (it is a ring), and the camera with it
//     grass: true        it brings no ground of its own: Harold's feet stay in the meadow's })
//   env: { t, harold: { x, y, up, moving, landed }, quacks: [{ x, y }] new this frame,
//          st: the room's own state (st.h: Harold, whom a ground may carry; st.look = [c, r]: the camera stays there;
//              st.shift = px: Harold was put that far down (or up) a place that goes round, and the picture goes along),
//          push(x, y) → the quacks' push there · air(x, y) → that and the wind (lib/field.js) · hit(x, y, amp) → every ground
//          shade: [{ x, y, rx, ry, k }] the shadows things throw this frame
//          paint(matter, x, y, bright, dark, red, green, bulb) → the colour something has there, in the light of this place }
//   room: the area's simulation (lib/room.js). What a thing has to remember goes into room.st().keep under its own name: it is
//   saved with the room, and gone when the room starts afresh – then every thing here is made anew from it.
//   The words that lie on a thing (a word with a `size`, `on` its id) are letters of the room: the thing puts them where they are,
//   and when they are at rest the room reads them (room.read()) and sets its flags.
// A glyph keeps its letter for good; only where it is and how bright it is change. (Letters that swap as they move glitter.)
(function () {
  const { P, hash } = Webkeeper, TAU = Math.PI * 2, GR = 1.8, mix = WK_BRUSH.mix;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const col = (v) => (Array.isArray(v) ? mix(col(v[0]), col(v[1]), v[2]) : P[v] || v);
  // dark → light through three palette colours, in n flat tints
  const tints = ([a, b, c], n = 10) => Array.from({ length: n }, (_, i) => { const u = (i / (n - 1)) * 2; return u < 1 ? mix(col(a), col(b), u) : mix(col(b), col(c), u - 1); });
  const MOON = [-0.55, -0.62, 0.56], REACH = WK_DECISIONS.motion.ring.reach * 8;
  // glyphs in quantity, on the GPU: a frame's letters are collected, drawn in one call and laid into the picture, so
  // thousands can move at once (stamped one by one, three thousand took 17 ms). const put = letters(W); put(letter, colour,
  // x, y, size) – its middle, upright ones on whole device pixels; put.turned(ang, x, y) turns what follows round a point,
  // put.upright() ends that; put.at(letter, colour, x, y, size, ang) turns one letter round its own middle; put.block(colour,
  // x, y, w, h) is a solid body for letters to stand on (its top left corner); put.done() draws them all
  const VS = `#version 300 es
layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 r; layout(location=3) in vec3 c;
uniform vec2 uV; out vec2 vT; out vec3 vC;
void main() { vec2 o = q * a.zw, d = vec2(r.x * o.x - r.y * o.y, r.y * o.x + r.x * o.y) + a.xy; gl_Position = vec4(d.x / uV.x * 2. - 1., 1. - d.y / uV.y * 2., 0., 1.); vT = r.z < 0. ? vec2(-1.) : (r.zw + (q + 0.5) * a.zw) / 2048.; vC = c; }`;
  const FS = `#version 300 es
precision mediump float; uniform sampler2D uA; in vec2 vT; in vec3 vC; out vec4 o; void main() { float k = vT.x < 0. ? 1. : texture(uA, vT).a; if (k < 0.01) discard; o = vec4(vC * k, k); }`;
  let GPU = null; const RGB = new Map();
  const rgb = (h) => { let v = RGB.get(h); if (!v) RGB.set(h, (v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255))); return v; };
  function gpu() {
    if (GPU && !GPU.gl.isContextLost()) return GPU;
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false }), pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); gl.attachShader(pr, h); }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('live.js: ' + gl.getProgramInfoLog(pr));
    gl.useProgram(pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); [[1, 4, 0], [2, 4, 16], [3, 3, 32]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o); gl.vertexAttribDivisor(i, 1); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const w of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, w, gl.LINEAR);
    const sheet = document.createElement('canvas'); sheet.width = sheet.height = 2048;
    return (GPU = { cv, gl, uV: gl.getUniformLocation(pr, 'uV'), sheet, g: sheet.getContext('2d'), at: new Map(), x: 0, y: 0, row: 0, fresh: true, F: new Float32Array(11 * 4096) });
  }
  function letters(W) {
    const G = gpu(), k = W.dpr;
    // (another zoom, another window: the sheet of cut letters fills up. Then it is begun again)
    if (G.full) { G.g.clearRect(0, 0, 2048, 2048); G.at.clear(); G.x = G.y = G.row = 0; G.full = false; }
    let n = 0, c = 1, s = 0, px = 0, py = 0, turn = false;
    const put = (ch, col, x, y, size) => {
      if (!turn && (x * k + W.ox < -60 || x * k + W.ox > W.canvas.width + 60 || y * k + W.oy < -60 || y * k + W.oy > W.canvas.height + 60)) return;
      const key = ch + Math.ceil(size * k); let t = G.at.get(key);
      if (!t) {
        const p = Math.ceil(size * k), w = Math.ceil(p * 1.1), h = Math.ceil(p * 1.25); if (G.x + w > 2048) { G.x = 0; G.y += G.row; G.row = 0; }
        G.g.font = `${p}px VT323, monospace`; G.g.textAlign = 'center'; G.g.textBaseline = 'middle'; G.g.fillStyle = '#fff'; G.g.fillText(ch, G.x + w / 2, G.y + h / 2);
        G.at.set(key, (t = [w, h, G.x, G.y])); G.x += w + 2; G.row = Math.max(G.row, h + 2); G.fresh = true; if (G.y + G.row > 2048) G.full = true;
      }
      if (n * 11 + 11 > G.F.length) { const F = new Float32Array(G.F.length * 2); F.set(G.F); G.F = F; }
      const o = n++ * 11, F = G.F, v = rgb(col); let X = x * k, Y = y * k;
      if (turn) { const q = X; X = c * q - s * Y + px; Y = s * q + c * Y + py; } else { X = Math.round(X + W.ox - t[0] / 2) + t[0] / 2; Y = Math.round(Y + W.oy - t[1] / 2) + t[1] / 2; }
      F[o] = X; F[o + 1] = Y; F[o + 2] = t[0]; F[o + 3] = t[1]; F[o + 4] = c; F[o + 5] = s; F[o + 6] = t[2]; F[o + 7] = t[3]; F[o + 8] = v[0]; F[o + 9] = v[1]; F[o + 10] = v[2];
    };
    put.turned = (a, x, y) => { turn = true; c = Math.cos(a); s = Math.sin(a); px = x * k + W.ox; py = y * k + W.oy; };
    put.upright = () => { turn = false; c = 1; s = 0; };
    put.at = (ch, col, x, y, size, a) => { if (!a) { put(ch, col, x, y, size); return; } put.turned(a, x, y); put(ch, col, 0, 0, size); put.upright(); };
    put.block = (col, x, y, w, h) => {
      if (n * 11 + 11 > G.F.length) { const F = new Float32Array(G.F.length * 2); F.set(G.F); G.F = F; }
      const o = n++ * 11, F = G.F, v = rgb(col), X0 = Math.round(x * k + W.ox), Y0 = Math.round(y * k + W.oy), X1 = Math.round((x + w) * k + W.ox), Y1 = Math.round((y + h) * k + W.oy);
      F[o] = (X0 + X1) / 2; F[o + 1] = (Y0 + Y1) / 2; F[o + 2] = X1 - X0; F[o + 3] = Y1 - Y0; F[o + 4] = 1; F[o + 5] = 0; F[o + 6] = -1; F[o + 7] = 0; F[o + 8] = v[0]; F[o + 9] = v[1]; F[o + 10] = v[2];
    };
    put.done = () => {
      if (!n) return; const { gl, cv } = G, w = W.canvas.width, h = W.canvas.height;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      if (G.fresh) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, G.sheet); G.fresh = false; }
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(G.uV, w, h);
      gl.bufferData(gl.ARRAY_BUFFER, G.F.subarray(0, n * 11), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      W.g.setTransform(1, 0, 0, 1, 0, 0); W.g.drawImage(cv, 0, 0); W.reset(); n = 0;
    };
    return put;
  }

  const kinds = {};

  // ── a woven sheet, stretched and held at its edges. It is a real one: a height and a speed in every cell and one wave
  // equation, so a quack runs out through it, comes back off the edge and crosses itself; a weight makes a hollow, and the
  // wind gets under it. Nothing is animated – all of it follows from those four numbers.
  //   { rect: [c0, r0, c1, r1], tints: [dark, mid, light], band: [dark, mid, light], every: 14,
  //     speed: px a second · hold: how hard it goes back to flat · calm: how soon it is still · give: how soft underfoot · wind }
  kinds.sheet = (d) => {
    const DX = 8, DY = 10, x0 = d.rect[0] * 8, y0 = d.rect[1] * 16, nx = Math.round(((d.rect[2] - d.rect[0]) * 8) / DX), ny = Math.round(((d.rect[3] - d.rect[1]) * 16) / DY), N = nx * ny;
    const H = new Float32Array(N), V = new Float32Array(N), A = new Float32Array(N), TI = new Int8Array(N).fill(-9);
    const c2 = (d.speed || 208) ** 2, kx = c2 / (DX * DX), ky = c2 / ((DY * GR) ** 2), hold = d.hold ?? 5, calm = d.calm ?? 0.75, give = d.give ?? 1, wk = d.wind ?? 1;
    const base = tints(d.tints), band = tints(d.band || d.tints), every = d.every || 14, wide = d.wide || 3, waits = [];
    const at = (x, y) => [(x - x0) / DX - 0.5, (y - y0) / DY - 0.5];
    // a soft round push into a grid, px of ground wide
    function dab(G, x, y, r, amp) {
      const [ci, cj] = at(x, y), ri = Math.ceil((r * 2.4) / DX), rj = Math.ceil((r * 2.4) / (DY * GR));
      for (let j = Math.max(1, Math.floor(cj) - rj); j <= Math.min(ny - 2, Math.ceil(cj) + rj); j++) for (let i = Math.max(1, Math.floor(ci) - ri); i <= Math.min(nx - 2, Math.ceil(ci) + ri); i++) {
        const e = (((i - ci) * DX) ** 2 + ((j - cj) * DY * GR) ** 2) / (r * r); if (e < 6) G[j * nx + i] += amp * Math.exp(-e);
      }
    }
    const S = {
      rect: [x0, y0, x0 + nx * DX, y0 + ny * DY],
      strike(x, y, amp, r = 26) { dab(V, x, y, r, amp); },
      lift(x, y) {
        const [a, b] = at(x, y); if (a < 0 || b < 0 || a > nx - 1.001 || b > ny - 1.001) return 0;
        const i = a | 0, j = b | 0, u = a - i, v = b - j, q = j * nx + i; return (H[q] * (1 - u) + H[q + 1] * u) * (1 - v) + (H[q + nx] * (1 - u) + H[q + nx + 1] * u) * v;
      },
      step(dt, env) {
        const h = env.harold;
        for (const q of env.quacks) S.strike(q.x, q.y, -1500, 26);
        if (h && h.landed) S.strike(h.x, h.y - 6, -260 * give, 20);
        // the wind gets under it where it blows hardest: a slow swelling, from every fourth cell
        const CO = 4, cw = Math.ceil(nx / CO) + 1, ch = Math.ceil(ny / CO) + 1; A.fill(0);
        if (wk) { const g = S.g && S.g.length === cw * ch ? S.g : (S.g = new Float32Array(cw * ch));
          for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const x = x0 + i * CO * DX, y = y0 + j * CO * DY, a = env.wind(x, y); g[j * cw + i] = Math.max(0, Math.hypot(a[0], a[1]) - 0.5) * 55 * wk; }
          for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = i / CO, b = j / CO, m = a | 0, n = b | 0, u = a - m, v = b - n, q = n * cw + m; A[j * nx + i] = (g[q] * (1 - u) + g[q + 1] * u) * (1 - v) + (g[q + cw] * (1 - u) + g[q + cw + 1] * u) * v; } }
        if (h) dab(A, h.x, h.y - 6, 22, -(h.up > 3 ? 0 : 1500) * give);
        const n = Math.max(1, Math.ceil(dt / 0.0125)), s = dt / n, damp = Math.exp(-calm * s);
        for (let k = 0; k < n; k++) {
          for (let j = 1; j < ny - 1; j++) for (let i = 1, q = j * nx + 1; i < nx - 1; i++, q++)
            V[q] = (V[q] + (kx * (H[q - 1] + H[q + 1] - 2 * H[q]) + ky * (H[q - nx] + H[q + nx] - 2 * H[q]) - hold * H[q] + A[q]) * s) * damp;
          for (let q = 0; q < N; q++) H[q] += V[q] * s;
        }
      },
      ground(W, v, env) {
        const put = letters(W), i0 = clamp(Math.floor((v[0] - x0) / DX), 0, nx), i1 = clamp(Math.ceil((v[2] - x0) / DX), 0, nx), j0 = clamp(Math.floor((v[1] - y0) / DY) - 3, 0, ny), j1 = clamp(Math.ceil((v[3] - y0) / DY) + 3, 0, ny);
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
          const q = j * nx + i, x = x0 + (i + 0.5) * DX, y = y0 + (j + 0.5) * DY;
          // its light is its slope: what tips toward the moon is bright, what tips away is dark
          const sx = i && i < nx - 1 ? (H[q + 1] - H[q - 1]) / (2 * DX) : 0, sy = j && j < ny - 1 ? (H[q + nx] - H[q - nx]) / (2 * DY * GR) : 0;
          let l = 0.4 - (sx * MOON[0] + sy * MOON[1]) * 2.1 + (hash(i, j, 3) - 0.5) * 0.06;
          for (const s of env.shade) { const e = ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2; if (e < 1) l -= s.k * Math.min(1, (1 - e) * 1.8); }
          // (a tint is left only when the light is well past it, so nothing flickers between two)
          const stripe = i % every < wide || Math.floor((j * DY) / DX) % every < wide * 0.7, T = stripe ? band : base;
          const f = clamp(l, 0, 1) * (T.length - 1); if (Math.abs(f - TI[q]) > 0.72) TI[q] = Math.round(f);
          put((i + j) % 2 ? '+' : 'x', T[TI[q]], x, y - H[q], 14);
        }
        put.done();
      },
      H, V, nx, ny,
    };
    return S;
  };

  // ── a bell on a long rope: a solid thing in letters, really round, really heavy. The body and its clapper are two
  // pendulums; a quack shoves it from where it was quacked, a gust leans on it, Harold's head moves the clapper. When the
  // two meet it rings, and what rings lands on the ground under it (env.hit).
  //   { at: [c, foot], rope: px, up: px from the ground to its lip, tall, wide (its lip's radius), says: 'ROUND ITS BELLY · ',
  //     tints: [dark, mid, light], note: Hz }
  kinds.bell = (d) => {
    const X = (d.at[0] + 0.5) * 8, Y = (d.at[1] + 1) * 16, tall = d.tall || 128, wide = d.wide || 76, up = d.up || 78, L = d.rope || 520, T = tints(d.tints || ['inkUp', 'beigeDim', 'beige'], 12), says = d.says || '';
    // (the pivot is far above the picture; everything hangs from it: v is px down the rope)
    const pivot = Y - up - L, top = L - tall, note = d.note || 98;
    // its outline, crown to lip: a round shoulder, a long waist, a mouth that opens
    const prof = (u) => wide * (0.56 * Math.sqrt(1 - (1 - Math.min(1, u / 0.2)) ** 2) + 0.1 * u + 0.34 * Math.max(0, (u - 0.3) / 0.7) ** 2.4);
    // the rows lie evenly along the outline, not down the height, so the shoulder and the mouth are as dense as the waist
    const pts = [], us = [0.004]; for (let u = 0.004, far = 0; u < 1; u += 0.002) { far += Math.hypot(tall * 0.002, (prof(u + 0.002) - prof(u)) * 0.8); if (far >= 8) { far = 0; us.push(Math.min(1, u + 0.002)); } } us[us.length - 1] = 1;
    const rows = us.length - 1, mid = us.findIndex((u) => u > 0.42);
    for (let k = 0; k <= rows; k++) {
      const u = us[k], r = prof(u), sl = (prof(Math.min(1, u + 0.03)) - prof(Math.max(0, u - 0.03))) / (tall * 0.06), text = says && k === mid, lip = k >= rows - 1, line = k === mid - 2 || k === mid + 2;
      // the writing goes all the way round, a whole number of times, spaced to fit
      const n = text ? says.length * Math.max(1, Math.round((TAU * r) / 9.5 / says.length)) : Math.max(6, Math.round((TAU * r) / 7));
      for (let i = 0; i < n; i++) { const ch = text ? says[i % says.length] : lip ? '#' : line ? '=' : '%o&8a'[Math.floor(hash(i, k, 5) * 5)]; if (ch !== ' ') pts.push({ v: top + u * tall, r, a: (-i / n) * TAU, ch, ny: sl, k: text ? 0.5 : lip ? 0.16 : line ? 0.05 : -0.1 + hash(i, k, 6) * 0.1, s: text ? 17 : 13 }); }
    }
    const W0 = 1.75, S = { a: 0, va: 0, b: 0, vb: 0, c: 0, vc: 0, yaw: 0, spin: 0.1, rang: -9, loud: 0, X, Y };
    const FOOT = L + 64, place = (v, x = 0, z = 0) => { const ca = Math.cos(S.a), sa = Math.sin(S.a); return [X + x * ca + v * sa, pivot + v * ca - x * sa + (z + v * Math.sin(S.b)) / GR]; };
    function ring(k, env) {
      S.rang = env.t; S.loud = k; const [x, y] = place(L); env.hit(x, y + up, -1100 * k);
      const s = window.WK_SOUND; if (!s || !s.on || !s.play || !s.ctx || s.ctx.state !== 'running') return;
      // a bell's own partials: the hum, the strike note, a minor third over it, the fifth, the octave – the high ones die first
      const c = s.ctx, t = c.currentTime; [[0.5, 0.5, 5], [1, 1, 3.6], [1.2, 0.6, 2.6], [1.5, 0.35, 2], [2, 0.5, 1.5], [2.7, 0.22, 0.8], [4.1, 0.12, 0.35]].forEach(([f, v, dur]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = note * 2 * f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11 * v * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(s.master); o.start(t); o.stop(t + dur + 0.1); });
    }
    return Object.assign(S, {
      step(dt, env) {
        const n = Math.max(1, Math.ceil(dt * 120)), s = dt / n, [bx, by] = place(L), p = env.push(bx, by + up), w = env.wind(bx, by + up), h = env.harold;
        for (let k = 0; k < n; k++) {
          const acc = -W0 * W0 * Math.sin(S.a) - 0.16 * S.va + p[0] * 0.8 + w[0] * 0.05; S.va += acc * s; S.a += S.va * s;
          S.vb += (-W0 * W0 * Math.sin(S.b) - 0.16 * S.vb + p[1] * 0.62 + w[1] * 0.05) * s; S.b += S.vb * s;
          // the clapper hangs inside it (c: its angle to the bell, on a short stem): it stays behind when the bell goes
          S.vc += (-9 * S.c - 0.5 * S.vc - acc * 4) * s; S.c += S.vc * s;
          const lim = 0.13; if (Math.abs(S.c) > lim) { const hard = Math.abs(S.vc); S.c = Math.sign(S.c) * lim; S.vc *= -0.35; if (hard > 0.3 && env.t - S.rang > 0.25) ring(clamp(hard / 1.3, 0.2, 1), env); }
        }
        // Harold walks into the clapper: it goes with him, and swings back when he's past
        const cx = bx + S.c * 150; if (h && Math.abs(h.y - 18 - (by + up)) < 26 && Math.abs(h.x - cx) < 26 && h.moving) S.vc += clamp((h.x - S.hx || 0) / Math.max(dt, 1e-3) / 150 - S.vc, -3, 3) * Math.min(1, dt * 9);
        S.hx = h ? h.x : 0;
        // it turns on its rope, slowly, one way and then the other; a shove off its middle turns it more
        S.spin += (0.11 * Math.sin(env.t * 0.13 + 0.6) - S.spin) * dt * 0.4 + p[0] * 0.05 * dt; S.yaw += S.spin * dt;
        env.shade.push({ x: bx + 16, y: by + up + 6, rx: wide * 1.25, ry: (wide * 1.25) / GR, k: 0.34 });
      },
      items: () => [{ feet: Y + (L * Math.sin(S.b)) / GR, f: (W) => {
        const g = W.g, sa = Math.sin(S.a), ca = Math.cos(S.a);
        // the rope
        for (let v = Math.max(0, top - 420); v < top + 4; v += 9) { const [x, y] = place(v); W.loose(x, y, (v / 9) % 2 < 1 ? '|' : ':', T[5], -S.a, 14); }
        // the clapper, under the lip
        { const [x, y] = place(FOOT, S.c * 150), [mx, my] = place(FOOT - 16, S.c * 130); g.fillStyle = P.ink; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); W.loose(mx, my, '|', T[7], -S.a - S.c, 16); W.loose(x, y, 'O', T[9], 0, 24); W.loose(x, y, 'o', T[6], 0, 12); }
        // the body: ink first, so nothing shows through it
        g.fillStyle = P.ink; g.beginPath(); for (let k = 0; k <= 24; k++) { const u = k / 24, [x, y] = place(top + u * tall); g.moveTo(x, y); g.ellipse(x, y, prof(u) + 3, (prof(u) + 3) / GR, -S.a, 0, TAU); } g.fill();
        // (every letter of it is turned by the same swing, so the page is turned once and they are stamped upright on it)
        const put = letters(W); put.turned(-S.a, X, pivot + (L * Math.sin(S.b)) / GR);
        for (const p of pts) {
          const th = p.a + S.yaw, cx = Math.cos(th), cz = Math.sin(th); if (cz * 0.83 + p.ny * 0.55 < 0.1) continue;   // (its far side)
          const nl = Math.hypot(1, p.ny);
          const l = 0.33 + 0.5 * Math.max(0, (cx * ca * -0.62 + (p.ny + cx * sa) * 0.3 + cz * 0.66) / nl) + p.k;
          // (what its depth moves it down the screen, in the turned page's own directions)
          const down = (p.r * cz + (p.v - L) * Math.sin(S.b)) / GR;
          put(p.ch, T[clamp(Math.round(l * 11), 1, 11)], p.r * cx - down * sa, p.v + down * ca, p.s);
        }
        put.done();
      } }],
    });
  };

  // ── sounds of its own: one landing, one big moment. Quiet while the game's sound is off
  const audio = () => { const s = window.WK_SOUND; return s && s.on && s.play && s.ctx && s.ctx.state === 'running' ? s : null; };
  function tone(type, f0, f1, dur, vol, at = 0, attack = 0.005) {
    const s = audio(); if (!s) return; const c = s.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(s.master); o.start(t); o.stop(t + dur + 0.05);
  }

  // ── matter: how a thing looks in the dark, and lit
  const mat = (d, l) => ({ d: tints(d, 12), l: tints(l, 12) }), dist = (x, y, a, b) => Math.hypot(x - a, (y - b) * GR);
  const BONE = mat(['ink', ['ink', 'beigeDim', 0.4], 'beigeDim'], [['ink', 'beigeDim', 0.5], ['beigeDim', 'beige', 0.6], 'beige']);
  const GLOW = tints(['ink', 'redDim', ['red', 'beige', 0.1]], 12), HOT = col('beige');
  // (a place with a light of its own puts its own in env.paint)
  const dim = (m, x, y, b, d, red) => (red > 0.04 ? GLOW[clamp(Math.round(red * 9), 0, 11)] : m.d[clamp(Math.round(d * 11), 0, 11)]);

  // ── half a turn at a time, heavy: slow to start, and at the end it runs a little too far and sinks back.
  // a: its angle now · k: half turns made · t: into this one
  const ease = (u) => (u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
  function wheel(dur, heavy, k = 0) {
    const w = { a: 0, k, t: 9, dur, get turning() { return w.t < dur; },
      go() { w.k++; w.t = 0; tone('sawtooth', heavy ? 38 : 55, heavy ? 52 : 70, dur * 0.9, 0.05, 0, 0.2); },
      // one frame on; true in the frame it lands
      step(dt) {
        const was = w.t < dur; w.t += dt;
        w.a = w.k * Math.PI - (w.t < dur ? Math.PI * (1 - ease(w.t / dur)) : 0) + (w.t >= dur && w.t < dur + 0.4 ? 0.035 * Math.sin(((w.t - dur) / 0.4) * Math.PI) * (1 - (w.t - dur) / 0.4) : 0);
        const lands = was && w.t >= dur; if (lands) { tone('sine', heavy ? 82 : 120, heavy ? 42 : 62, heavy ? 0.42 : 0.24, heavy ? 0.5 : 0.34); tone('square', heavy ? 190 : 260, 90, 0.05, 0.06); }
        return lands;
      } };
    return w;
  }
  // whoever stands on what turns goes round with it, upright (h: Harold himself, in cells; da: how far it turned this frame)
  function carry(h, cx, cy, da) {
    const dx = h.c * 8 + 4 - cx, dy = ((h.r + 1) * 16 - cy) * GR, c = Math.cos(da), s = Math.sin(da);
    h.c = (cx + dx * c - dy * s - 4) / 8; h.r = (cy + (dx * s + dy * c) / GR) / 16 - 1;
  }
  // a round plate on the ground: its front edge, `edge` px thick, then its rim, turned
  function disc(put, paint, x, y, r, a, red, edge) {
    for (let i = 0; i < 40; i++) { const b = (i / 40) * Math.PI, px = x + Math.cos(b) * r, py = y + (Math.sin(b) * r) / GR; put.block(P.ink, px - 3, py - 1, 6, edge * 2 + 3); put('=', paint(BONE, px, py, 0.3, 0.3, red, 0), px, py + edge + 1, 11); }
    const n = Math.round((TAU * r) / 13);
    for (let i = 0; i < n; i++) { const b = (i / n) * TAU + a, px = x + Math.cos(b) * r, py = y + (Math.sin(b) * r) / GR; put(i % 4 ? '-' : '+', paint(BONE, px, py, 0.75, 0.62, 0, 0), px, py, 14); }
    put('+', paint(BONE, x, y, 0.8, 0.7, 0, 0), x, y, 14);
  }
  // letters that lie on something, each as thick as a board and turned as it is, the farther one first
  function boards(put, letters, lo, hi, thick) {
    for (const p of [...letters].sort((p, q) => p.y - q.y)) { for (let z = -thick; z < 0; z += 1.5) put.at(p.ch, lo, p.x, p.y - z, p.size, p.ang); put.at(p.ch, hi, p.x, p.y, p.size, p.ang); }
  }

  // ── a round plate in the ground that a quack turns by half, with what lies on it and who stands on it
  //   { id, px: [its middle], r, secs: a half turn, heavy, edge: px, up: px its floor is above the ground, unless: a flag that holds it still,
  //     wide: px beside it that still count as his being on it, dots: px from its rim to the dots, look: 'own': the place draws it itself,
  //     glow: { red: 0.3, unless: flag }: how red its edge is, as long as that flag isn't set,
  //     then: { flag, turns }: once that flag is set it stands so many half turns round, by itself,
  //     runs: { flag, after: s, rest, push, most: turns in radians a second, reach: px }: once that flag is set it goes round by itself,
  //       and a quack gives it a shove }
  //   A plate can lie on another, listed after it: { on: 'ride', arm: px from its middle, half: 1 (the west side; 0: the east) } in place of px
  // Its words say how they lie: { "id", "text", "on": "gate", "size": px, "pitch": px from letter to letter, "thick": px, "up": px
  // over the plate, "ink": [side, face], "inks": { flag: [side, face] }, "soon": [side, face] for as long as it stands, or is about to, half round }
  kinds.plate = (d, place, room, env) => {
    const st0 = room.st(), kept = st0.keep[d.id], mem = st0.keep[d.id] = kept && typeof kept === 'object' ? kept : { k: kept || 0 }, w = wheel(d.secs || 0.75, d.heavy, mem.k), base = d.on ? env.thing(d.on) : null, RUN = d.runs, flag = (f) => !!f && !!room.st().flags[f];
    const words = (place.words || []).filter((q) => q.size && q.on === d.id).map((q) => ({ q, mid: (q.text.length - 1) / 2, ls: st0.letters.filter((l) => l.state === 'lies' && l.word === q.id) }));
    const Z = (base ? base.z : 0) + (d.up || 0); let since = null, v = 0, moved = 0;   // since: when it began to run by itself; v: how fast
    const own = () => (since === null ? w.a : w.a + mem.spin);
    const S = { id: d.id, x: 0, y: 0, z: Z, r: d.r, wheel: w,
      // its angle with what it lies on, how many half turns that is, and whether anything of it still turns
      get a() { return base ? base.a + own() : own(); }, get half() { return w.k + (base ? base.half : 0); }, get turning() { return w.turning || !!(base && base.turning); },
      lay() {
        if (base) { const b = Math.PI * (d.half || 0) + base.a; S.x = base.x + d.arm * Math.cos(b); S.y = base.y + (d.arm * Math.sin(b)) / GR; } else [S.x, S.y] = d.px;
        const a = S.a, rest = !S.turning && since === null; for (const { q, mid, ls } of words) for (const l of ls) {
          const s = (l.j - mid) * l.pitch; l.x = S.x + s * Math.cos(a); l.y = S.y - Z - (q.up || 0) + (s * Math.sin(a)) / GR; l.ang = Math.atan2(Math.sin(a) / GR, Math.cos(a)); l.rest = rest;
        }
      },
      targets: () => (flag(d.unless) ? [] : [{ x: S.x, y: S.y, r: d.r + (d.wide || 0), dots: d.r + (d.dots ?? 10), up: Z, turning: w.turning, deaf: !!(base && base.turning), on: !!base, go: () => S.go() }]),
      go() { w.go(); mem.k = w.k; env.stale = true; },
      turn(dt) {
        if (d.then && flag(d.then.flag) && !w.turning && (w.k - d.then.turns) % 2) S.go();
        const a0 = own(); if (w.step(dt)) env.stale = true;
        if (since !== null) {
          if (env.t - since > RUN.after) { v += (RUN.rest - v) * dt * 0.5; mem.spin += v * dt; }
          const h = env.harold; if (h && dist(h.x, h.y, S.x, S.y) < d.r + RUN.reach) for (let k = 0; k < env.quacks.length; k++) env.quack(() => { v = Math.min(RUN.most, v + RUN.push); }, 0.1);
        }
        moved = own() - a0;
      },
      // whoever stands on it goes with it; on a plate that lies on another, only while that one is still
      step(dt, env) {
        if (RUN && since === null && flag(RUN.flag)) { since = env.t; mem.spin = 0; }
        const h = env.harold; if (!h || !moved || (base && base.moving)) return;
        if (dist(h.x, h.y, S.x, S.y) < (base ? d.r : d.r - 4)) carry(env.st.h, S.x, S.y, moved);
      },
      get moving() { return moved !== 0; },
      lie(put, view, env) {
        if (d.look !== 'own') disc(put, env.paint, S.x, S.y - Z, d.r, S.a, d.glow && !flag(d.glow.unless) ? d.glow.red : 0, d.edge || 3);
        for (const { q, ls } of words) { const on = Object.keys(q.inks || {}).find(flag), [lo, hi] = (on ? q.inks[on] : q.soon && S.half % 2 ? q.soon : q.ink).map(col); boards(put, ls, lo, hi, q.thick || 4); }
      },
    };
    if (Z) S.lift = (x, y) => (!base && dist(x, y, S.x, S.y) < d.r - 4 ? Z : 0);
    w.step(0); if (RUN && flag(RUN.flag)) { since = -1000; v = RUN.rest; mem.spin = mem.spin || 0; }
    S.lay(); return S;
  };

  // ── words that lie on the ground and slide whole. A quack pushes the one he is at away from him, all of it; it slides, stops, and
  // is read where it stops. One letter of a word may hang loose: the quack knocks it out, it is a word of its own then, and what is left
  // closes up. Pushed against another word it joins it, if the two together say something the place knows; if not, Harold says what it
  // would be, and it hops off again. Against a wall it hops back by itself, so nothing is ever stuck.
  //   Its words: { "id", "text", "px": [its middle], "size", "pitch", "thick", "ink", "inks", "loose": which letter hangs loose (0, 1, …),
  //     "stays": true – it doesn't slide itself, "out": [x, y]: where the loose letter comes down }, and the place's `reads` say what they can become. { in: [c0, r0, c1, r1] }: they never leave it
  kinds.slide = (d, place, room, env) => {
    const SPEED = 330, SLOW = 400, st0 = room.st(), keep = st0.keep, all = st0.letters.filter((l) => l.state === 'lies'), KNOWN = (place.reads || []).map((r) => r.reads), defOf = (l) => place.words.find((q) => q.id === l.word);
    let bodies = [];                                                       // { ls, x, y, vx, vy, z, vz, still, stays, loose }: a row of letters round its middle; l.dx, l.dy: where each is, from there
    const place0 = (b) => { const n = b.ls.length; b.ls.forEach((l, i) => { l.to = (i - (n - 1) / 2) * l.pitch; }); return b; };
    const text = (b) => b.ls.map((l) => l.ch).join(''), half = (b) => (b.ls.length * b.ls[0].pitch) / 2, still = (b) => !b.vx && !b.vy && !b.z && b.ls.every((l) => l.dx === l.to && !l.dy);
    const body = (o) => ({ vx: 0, vy: 0, z: 0, vz: 0, read: false, stays: false, loose: null, ...o });
    if (keep.words) bodies = keep.words.map(([ks, x, y, stays, loose]) => body({ ls: ks.map((k) => st0.letters[k]), x, y, stays: !!stays, loose: loose == null ? null : st0.letters[loose] })).filter((b) => b.ls.every((l) => l && l.state === 'lies'));
    else for (const q of place.words || []) if (q.size && q.px) { const ls = all.filter((l) => l.word === q.id); bodies.push(body({ ls, x: q.px[0], y: q.px[1], stays: !!q.stays, loose: q.loose == null ? null : ls.find((l) => l.j === q.loose) })); }
    for (const b of bodies) for (const l of place0(b).ls) { l.dx = l.to; l.dy = 0; }
    const save = () => { const L = room.st().letters; room.st().keep.words = bodies.map((b) => [b.ls.map((l) => L.indexOf(l)), Math.round(b.x), Math.round(b.y), b.stays ? 1 : 0, b.loose ? L.indexOf(b.loose) : null]); };
    const lay = () => { for (const b of bodies) for (const l of b.ls) { l.x = b.x + l.dx; l.y = b.y + l.dy; l.ang = l === b.loose ? -0.2 : 0; l.rest = still(b) && l !== b.loose; } };
    lay();
    const IN = d.in ? [d.in[0] * 8, d.in[1] * 16, d.in[2] * 8, d.in[3] * 16] : [0, 0, 1280, 720];
    const free = (x, y) => x > IN[0] && y > IN[1] && x < IN[2] && y < IN[3] && room.walkable(Math.round(x / 8 - 0.5), Math.round(y / 16 - 0.5));
    // is there room for it there, its row and a little round it
    const fits = (b, x, y, m = 0) => { const h = half(b) - 4 + m; for (let u = -h; u <= h + 0.1; u += Math.max(8, h / Math.ceil(h / 8))) if (!free(x + u, y - 8 - m * 0.5) || !free(x + u, y + 8 + m * 0.5)) return false; return true; };
    const roomy = (b, x, y) => fits(b, x, y) && fits(b, x - 34, y) && fits(b, x + 34, y) && fits(b, x, y - 26) && fits(b, x, y + 26);
    const thud = (k) => { tone('sine', 150, 70, 0.14, 0.22 * k); tone('square', 320, 120, 0.04, 0.03 * k); }, boing = () => { tone('triangle', 190, 420, 0.13, 0.12); tone('triangle', 380, 240, 0.12, 0.07, 0.11); }, snap = () => { tone('square', 700, 260, 0.05, 0.06); tone('triangle', 523, 523, 0.3, 0.1, 0.02); tone('triangle', 784, 784, 0.4, 0.09, 0.09); };
    const hop = (b, vx, vy, vz = 95) => { b.vx = vx; b.vy = vy; b.vz = vz; b.z = 0.01; b.read = false; };
    // one jump, exactly there: the nearest place with room all round it, and no other word in it
    function leap(b) {
      const lone = (x, y) => bodies.every((o) => o === b || Math.abs(o.x - x) > half(o) + half(b) + 30 || Math.abs(o.y - y) > 60);
      for (let r = 12; r < 640; r += 12) for (let k = 0; k < 24; k++) {
        const u = Math.cos((k / 24) * TAU) * r, v = (Math.sin((k / 24) * TAU) * r) / GR; if (!roomy(b, b.x + u, b.y + v) || !lone(b.x + u, b.y + v)) continue;
        const s = clamp(r / 230, 0.45, 1.1); hop(b, u / s, v / s, 210 * s); b.out = true; b.goal = [b.x + u, b.y + v]; boing(); return;
      }
    }
    function quack(b, h) {
      b.tries = 0; b.goal = null;
      let ux = b.x - h.x, uy = (b.y - h.y) * GR; const far = Math.hypot(ux, uy) || 1; ux /= far; uy /= far;
      if (b.loose) {
        // the loose letter flies out over the row, away from him, never along it
        const l = b.loose, lx = b.x + l.dx, ly = b.y; let vx = lx - h.x, vy = (ly - h.y) * GR; const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n; if (Math.abs(vy) < 0.55) vy = vy < -0.05 ? -0.55 : 0.55;
        b.ls = b.ls.filter((q) => q !== l); b.loose = null; place0(b); b.read = false;
        const one = place0(body({ ls: [l], x: lx, y: ly })); l.dx = l.dy = 0; bodies.push(one); one.out = true; const to = defOf(l).out;
        if (to) { one.goal = to; hop(one, (to[0] - lx) / 0.86, (to[1] - ly) / 0.86, 180); } else hop(one, vx * 150, (vy * 170) / GR, 150); tone('square', 620, 180, 0.08, 0.09); tone('triangle', 300, 760, 0.16, 0.12, 0.02); return;
      }
      const v = SPEED - 90 * Math.min(1, far / REACH); hop(b, ux * v, (uy * v) / GR, 60); tone('sawtooth', 90, 60, 0.22, 0.05);
    }
    // two words meet: a comes to b from the left (-1) or the right (1), or over or under it (0)
    function meet(a, b) {
      const wide = half(a) + half(b), dx = a.x - b.x, dy = (a.y - b.y), side = Math.abs(dx) > wide - a.ls[0].pitch * 0.7 ? Math.sign(dx) : 0;
      if (Math.abs(dx) > wide || Math.abs(dy) > 26) return;
      if (side) {
        const word = side < 0 ? text(a) + text(b) : text(b) + text(a);
        if (KNOWN.includes(word) && !b.loose && !a.loose) { join(a, b, side); return; }
        if (a.said !== word && env.t - (a.at || -9) > 0.8) { a.at = env.t; room.say(word.toLowerCase() + '?', 'harold', 1.8); boing(); }
      } else thud(0.6);
      // (caught between a word and a wall: out of there)
      if ((a.tries = (a.tries || 0) + 1) > 2) { a.tries = 0; leap(a); return; }
      const s = side || (Math.sign(dx) || 1), up = side ? 0 : (Math.sign(dy) || 1); hop(a, side ? s * 120 : 0, up * 70, 110); a.x += side ? s * 2 : 0; a.y += up * 2;
    }
    function join(a, b, side) {
      const ls = side < 0 ? [...a.ls, ...b.ls] : [...b.ls, ...a.ls], x = b.x + side * half(a); for (const l of ls) { const w = a.ls.includes(l) ? a : b; l.dx = w.x + l.dx - x; l.dy = w.y + l.dy - b.y; }
      Object.assign(b, { ls, x, vx: 0, vy: 0, read: false, stays: a.stays || b.stays }); place0(b); bodies = bodies.filter((q) => q !== a); snap();
    }
    return { grass: true, get bodies() { return bodies; },
      targets: () => bodies.filter((b) => b.loose || !b.stays).map((b) => ({ x: b.x, y: b.y, r: Math.max(26, half(b)), dots: half(b) + 16, up: 0, turning: !still(b), go: () => quack(b, env.harold) })),
      turn(dt) {
        bodies = bodies.filter((b) => b.ls.every((l) => l.state === 'lies'));   // (what has become a thing isn't a word any more)
        for (const b of [...bodies]) {
          if (!bodies.includes(b)) continue;
          // closing up, and settling into the row
          for (const l of b.ls) { const e = l.to - l.dx; l.dx = Math.abs(e) < 90 * dt ? l.to : l.dx + Math.sign(e) * 90 * dt; l.dy = Math.abs(l.dy) < 160 * dt ? 0 : l.dy - Math.sign(l.dy) * 160 * dt; }
          if (b.z || b.vz) { b.vz -= 420 * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; b.vz = 0; b.out = false; if (b.goal) { [b.x, b.y] = b.goal; b.goal = null; b.vx = b.vy = 0; } thud(0.5); } }
          if (b.vx || b.vy) {
            const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 4)), s = dt / n;
            for (let k = 0; k < n; k++) { const x = b.x + b.vx * s, y = b.y + b.vy * s; const over = b.goal || b.z > 12 || !fits(b, b.x, b.y); if (over || fits(b, x, b.y)) b.x = x; else { b.vx *= -0.35; thud(0.4); } if (over || fits(b, b.x, y)) b.y = y; else { b.vy *= -0.35; } }
            if (!b.z) { const v = Math.hypot(b.vx, b.vy * GR), w = Math.max(0, v - SLOW * dt); if (w < 6) b.vx = b.vy = 0; else { b.vx *= w / v; b.vy *= w / v; } }
          }
          if (b.z < 12 && !b.out && !b.stays) for (const o of bodies) if (o !== b && o.z < 12 && !o.out && (b.vx || b.vy || !b.read) && bodies.includes(b)) meet(b, o);
        }
        for (const b of bodies) {
          if (!still(b) || b.read) continue; b.read = true; env.stale = true;
          if (b.stays) continue;
          // close to where it would say something, it goes there by itself
          const near = bodies.map((o) => { if (o === b || o.loose) return null; for (const side of [-1, 1]) if (KNOWN.includes(side < 0 ? text(b) + text(o) : text(o) + text(b))) { const x = o.x + side * (half(o) + half(b) - 3), far = Math.hypot(x - b.x, (o.y - b.y) * GR); if (far < 60) return [x - b.x, o.y - b.y, far]; } return null; }).find(Boolean);
          if (near) { const v = 40 + Math.sqrt(2 * SLOW * near[2]); hop(b, (near[0] / near[2]) * v, (near[1] / near[2]) * v, 40); continue; }
          // no room round it for a duck (a wall, a corner, the water, the fir): it leaps to the nearest place that has
          if (!roomy(b, b.x, b.y)) leap(b);
        }
        if (env.stale) save();
      },
      lay,
      lie(put, view, env) {
        for (const b of bodies) {
          const lit = (l) => { const q = defOf(l), on = Object.keys(q.inks || {}).find((f) => room.st().flags[f]); return (on ? q.inks[on] : q.ink).map(col); };
          // ink round each letter, so that it stands out from the grass; in the air it leaves that on the ground
          for (const l of b.ls) for (const [ox, oy] of [[-3, 1], [3, 1], [0, -2], [0, 5], [-2, 4], [2, 4]]) put.at(l.ch, P.ink, l.x + ox, l.y + oy, l.size, l.ang);
          for (const l of b.ls) { const q = defOf(l), [lo, hi] = lit(l), y = l.y - b.z - (l === b.loose ? 5 : 0), a = l === b.loose ? l.ang + 0.05 * Math.sin(env.t * 1.3) : 0; for (let z = -(q.thick || 4); z < 0; z += 1.5) put.at(l.ch, lo, l.x, y - z, l.size, a); put.at(l.ch, hi, l.x, y, l.size, a); }
        }
      },
    };
  };

  // ── a fire where a word that burns lies, once its flag is set: its marks rise and go out, and a quack fans them
  //   { needs: flag, of: the word it burns in }
  kinds.fire = (d, place, room, env) => {
    const N = 84, F = Array.from({ length: N }, (_, i) => ({ x: (hash(i, 1, 6) + hash(i, 2, 6) - 1) * 40, ph: hash(i, 3, 6), sec: 0.75 + hash(i, 4, 6) * 0.7, ch: '^*%&)(\'"'[Math.floor(hash(i, 5, 6) * 8)], up: 56 + hash(i, 6, 6) * 56, i })), C = [HOT, col(['red', 'beige', 0.45]), P.red, P.redDim, col(['ink', 'redDim', 0.6])];
    let fan = 0, T = 0, next = 0;
    const at = () => { const b = room.st().flags[d.needs] && room.st().becomes.find((q) => q.text === d.of); return b && room.st().t - b.t > 0.9 ? [(b.at[0] + b.text.length / 2) * 8, (b.at[1] + 0.9) * 16] : null; };
    return { grass: true,
      step(dt, env) { T += dt * (1 + fan); fan = Math.max(0, fan - dt * 0.8); const p = at(); if (!p) return; for (const q of env.quacks) if (dist(q.x, q.y, ...p) < REACH) fan = 1.2; if (T > next) { next = T + 0.25 + hash(Math.floor(T * 9), 2, 5) * 0.8; tone('square', 1400 + 900 * hash(Math.floor(T * 9), 1, 5), 300, 0.02, 0.012); } },
      stand(add) {
        const p = at(); if (!p) return; const [x, y] = p;
        add(y, (put) => {
          for (const [ox, oy] of [[-32, 0], [-20, -3], [-8, 2], [6, -2], [19, 2], [31, -1]]) put('=', P.redDim, x + ox, y + oy, 20);
          for (const f of F) { const u = (T / f.sec + f.ph) % 1, w = 1 - u, sx = f.x * (0.35 + 0.65 * w) + Math.sin(T * 5 + f.i) * 3 * u, sy = u * f.up * (1 + fan * 0.6); put(f.ch, C[clamp(Math.floor(u * 4.2 + Math.abs(f.x) / 32), 0, 4)], x + sx, y - 4 - sy, 13 + 13 * w); }
        });
      },
    };
  };

  // ── light in a doorway, and what of it falls on the ground before it: a way in that one sees from afar
  //   { in: [c0, r0, c1, r1]: the opening, tints: [dark, mid, light], far: rows the light falls out }
  kinds.doorway = (d) => {
    const [x0, y0, x1, y1] = [d.in[0] * 8, d.in[1] * 16, d.in[2] * 8, d.in[3] * 16], T = tints(d.tints, 12), F = (d.far || 3) * 16, marks = [];
    for (let y = y0 + 5; y < y1; y += 8) for (let x = x0 + 4; x < x1; x += 8) marks.push({ x, y, ch: hash(x, y, 3) < 0.15 ? '=' : '-', l: 0.6 + 0.4 * ((y - y0) / (y1 - y0)) + (hash(x, y, 4) - 0.5) * 0.12 });
    for (let y = y1 + 5; y < y1 + F; y += 8) { const u = (y - y1) / F, w = 34 * u; for (let x = x0 - w; x < x1 + w; x += 9) if (hash(x, y, 5) > 0.05 + u * 0.4) marks.push({ x: x + (hash(x, y, 6) - 0.5) * 5, y, ch: ".,-'"[Math.floor(hash(x, y, 7) * 4)], l: 0.98 * (1 - u) ** 0.9, out: true }); }
    return { grass: true, lie(put, view, env) {
      put.block(P.ink, x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 2);
      // (the light itself: four bands, the lowest the brightest)
      for (let k = 0; k < 4; k++) put.block(T[1 + k], x0, y0 + ((y1 - y0) * k) / 4, x1 - x0, (y1 - y0) / 4 + 0.5);
      for (const m of marks) put(m.ch, T[clamp(Math.round((m.l + 0.05 * Math.sin(env.t * 0.9 + m.x * 0.05)) * 11), 0, 11)], m.x, m.y, m.out ? 13 : 14);
    } };
  };

  // ── the camera held on one point: the first of them that fits has it
  //   { in: [c0, r0, c1, r1]: while he is there (left out: anywhere), at: [c, r], needs: flag, after: s since that flag was set,
  //     for: s, no longer than that, unless: flag, of: a word that has become a thing – then that is what is looked at,
  //     far: rows that have to fit in: the camera draws back for it, and stays there as long,
  //     low: s, no longer than that where the window is low and wide – everything is small there while it is drawn back }
  kinds.look = (d, place, room) => {
    const set = () => !d.needs || !!room.st().flags[d.needs]; let since = d.needs && set() ? -1000 : null;
    return { grass: true, step(dt, env) {
      if (d.needs) { if (!set()) since = null; else if (since === null) since = env.t; }
      const h = env.harold, B = d.in; if (!h || env.st.look || !set() || (d.needs && (env.t - since <= (d.after || 0) || env.t - since > ((env.low && d.low && (d.after || 0) + d.low) || d.for || 1e9))) || (d.unless && room.st().flags[d.unless])) return;
      if (B) { const c = h.x / 8 - 0.5, r = h.y / 16 - 1; if (c < B[0] || c >= B[2] || r <= B[1] || r >= B[3]) return; }
      const b = d.of && room.st().becomes.find((q) => q.text === d.of); if (d.of && !b) return;
      env.st.look = b ? [b.at[0] + b.text.length / 2, b.at[1] - 2] : d.at; if (d.far) env.st.far = d.far;
    } };
  };

  // ── a bar across a way: down it is shut, and says so when he walks into it. It goes up while its flag is set, and never
  // comes down on a duck
  //   { cells: [c0, r, c1, r + 1], needs: flag, says: 'no.' }
  kinds.bar = (d, place, room) => {
    const [c0, r0, c1] = d.cells, X0 = c0 * 8, X1 = c1 * 8, X = (X0 + X1) / 2, Y = (r0 + 1) * 16, says = d.says || 'no.', open = () => !!room.st().flags[d.needs];
    let up = -1, to = open() ? 1 : 0, no = -9, T = 0;                    // up: how far, 0 to 1; to: where it is going
    return {
      solid: (c, r) => !to && r === r0 && c >= c0 && c < c1,
      step(dt, env) {
        const h = env.harold; T = env.t; if (up < 0) up = to = open() ? 1 : 0;
        const under = !!h && Math.abs(h.x - X) < (X1 - X0) / 2 + 30 && Math.abs(h.y - Y) < 26;
        to = open() ? 1 : under ? to : 0; up += clamp(to - up, -dt * 3.5, dt * 2.2);
        if (!to && under && h.moving && T - no > 1.4) { no = T; tone('square', 150, 120, 0.09, 0.1); tone('square', 150, 110, 0.12, 0.1, 0.11); }
      },
      stand: (add) => add(Y + 1, (put) => {
        const z = 24 + Math.max(0, up) * 44, rat = T - no < 0.35 ? Math.round(Math.sin((T - no) * 40) * 2 * (1 - (T - no) / 0.35)) : 0;
        for (let c = 0; c < c1 - c0; c++) { const x = X0 + 4 + c * 8; put.block(P.ink, x - 4, Y - z - 6 + rat, 8, 13); put(c % 3 === 1 ? '#' : '=', open() ? P.phosphorDim : c % 3 === 1 ? P.beigeDim : P.redDim, x, Y - z + rat, 17); }
        if (T - no < 1.1) [...says].forEach((ch, i) => put(ch, P.beige, X + (i - (says.length - 1) / 2) * 8, Y - 52, 16));
      }),
    };
  };

  // ── a place's own things, together. For lib/world.js: make(place, room) → null, or { step, ground, items, lift, solid }
  function make(place, room) {
    if (!(place.live || []).length) return null;
    let L, env, keep, wait, target;                                      // wait: the quack on its way to whoever answers it
    // made when the room is, and again whenever it starts afresh or a memory is put back (lib/room.js: st.keep is then a new one)
    function fresh() {
      const k = room ? room.st().keep : env; if (L && keep === k) return; keep = k;
      wait = target = null; env = { t: 0, shade: [], quacks: [], harold: null, paint: dim, stale: false, thing: (id) => { const q = L.find((l) => l.id === id); if (!q) throw new Error(place.place + ': nothing called ' + id + ' before it in the list'); return q; }, hit: (x, y, amp) => { for (const l of L) if (l.strike) l.strike(x, y, amp); }, quack: (go, secs) => { wait = { go, at: env.t + secs }; } }; if (!room) keep = env;
      L = []; for (const d of place.live) { if (!kinds[d.kind]) throw new Error('live.js has no ' + d.kind); const l = kinds[d.kind](d, place, room, env); if (d.id && l.id === undefined) l.id = d.id; L.push(l); }
      if (room) room.read();
    }
    fresh();
    // which one answers: what he stands on or right beside, the upper one of two that lie on each other; or the nearest a quack can reach
    function pick() {
      const h = env.harold; if (!h) return null; const all = []; for (const l of L) if (l.targets) all.push(...l.targets()); all.sort((a, b) => !!b.on - !!a.on);
      for (const q of all) if (dist(h.x, h.y, q.x, q.y) < q.r) return q;
      let best = null, near = REACH - 60; for (const q of all) { const far = Math.max(0, dist(h.x, h.y, q.x, q.y) - q.r); if (far < near) { near = far; best = q; } }
      return best;
    }
    // it answers when the quack's circle is there, half a second later at most
    function hear() {
      for (const q of env.quacks) { const g = pick(); if (g && !g.turning && !g.deaf) env.quack(g.go, Math.min(0.5, dist(q.x, q.y, g.x, g.y) / 208)); }
      if (wait && env.t >= wait.at) { const { go } = wait; wait = null; go(); }
    }
    const lift = (x, y) => { fresh(); let h = 0; for (const l of L) if (l.lift) h += l.lift(x, y); return h; };
    return { get all() { fresh(); return L; }, own: place.live.some((d, k) => !L[k].grass), get round() { return L.some((l) => l.round); }, get env() { return env; }, lift, solid: (c, r) => { fresh(); return L.some((l) => l.solid && l.solid(c, r)); },
      step(dt, now) { fresh(); Object.assign(env, now); env.t += dt; env.shade = []; hear();
        // (first everything turns and lies where it now lies, then what lies there is read, and only then the rest of the place looks at it)
        for (const l of L) if (l.turn) l.turn(dt); for (const l of L) if (l.lay) l.lay(); if (env.stale) { env.stale = false; room.read(); }
        for (const l of L) if (l.step) l.step(dt, env); target = pick(); },
      ground(W, view) {
        fresh(); for (const l of L) if (l.ground) l.ground(W, view, env);
        if (!L.some((l) => l.floor || l.lie || l.over)) return;
        const put = letters(W); for (const l of L) if (l.floor) l.floor(put, view, env); for (const l of L) if (l.lie) l.lie(put, view, env);
        // dots round the one that would answer
        if (target && !target.turning) { const q = target.dots, m = Math.round((TAU * q) / 15); for (let i = 0; i < m; i++) { const a = (i / m) * TAU + env.t * 0.05; put('.', HOT, target.x + Math.cos(a) * q, target.y - target.up - 3 + (Math.sin(a) * q) / GR, 16); } }
        for (const l of L) if (l.over) l.over(put, view, env); put.done();
      },
      items() {
        fresh(); const out = L.flatMap((l) => (l.items ? l.items() : [])), list = []; for (const l of L) if (l.stand) l.stand((y, f) => list.push({ y, f }), env);
        if (!list.length) return out;
        // (one batch behind him and one before him, by where he stood as the frame began)
        const y = env.harold ? env.harold.y : 0, draw = (l) => (W) => { const put = letters(W); for (const o of l) o.f(put); put.done(); }; list.sort((a, b) => a.y - b.y);
        return [...out, { feet: y - 0.01, f: draw(list.filter((o) => o.y <= y)) }, { feet: y + 0.01, f: draw(list.filter((o) => o.y > y)) }];
      },
    };
  }
  // (a second graphics context: a device may not have one to give)
  const able = () => { try { return !!gpu(); } catch { return false; } };
  window.WK_LIVE = { kinds, make, able, tints, letters, tone, col, clamp, GR, REACH, mat, dist, wheel, carry, disc, BONE, GLOW, HOT };
})();
