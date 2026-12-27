// live-open-2.js – the opening of Back Soon (places/open-2.json): a third of a house, a woman who holds the end of a measuring tape, and
// a sign that says BACK SOON, H OLD. Whoever passes it holds something.
// The engine turns the lamp (a plate with ON on it) and reads the words; what is here is what this scene needs beside them: the sign,
// whose H the quack knocks off, the ladle nobody can put down, what OLD does, Ida, and her tape.
//   { kind: 'openDoorstep', id: 'sign', px: [the H's middle], bed: where the H lands, ida: [her feet], wall: where her thumb is, far: where
//     the tape goes, tree: [the apple tree's foot], crumbs: [[x, y], …] the way the bear went, end: seconds of quiet }
// Its word (`"on": "sign"`) are letters of the room, so ONHOLD, NOHOLD and OLD are read like any other word.
(function () {
  const { P, hash } = Webkeeper, { kinds, tone, col, clamp, GR, dist, HOT } = WK_LIVE, TAU = Math.PI * 2;
  const DIM = col(['ink', 'beigeDim', 0.6]), COAT = P.tealHi || P.beige, COATDIM = P.tealUp || P.beigeDim, HAIR = col(['redDim', 'beige', 0.2]), CRISP = col(['brown', 'beige', 0.35]);
  const halo = (put, ch, x, y, s, a = 0) => { for (const [ox, oy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) put.at(ch, P.ink, x + ox, y + oy, s, a); };
  const clang = (k = 1) => { tone('square', 1180, 1160, 0.05, 0.05 * k); tone('triangle', 1570, 1560, 0.5, 0.07 * k, 0.01); tone('triangle', 2210, 2200, 0.3, 0.04 * k, 0.01); };
  // his quack, for as long as he is old: mostly air. (lib/room.js asks lib/sound.js for it; it is put back in front of the real one once)
  let old = 0, seen = 0;   // seen: when this place last ran – away from it he quacks as he always does
  function breath() { const s = window.WK_SOUND; if (!s || s.breath2) return; const q = s.quack; s.breath2 = true; s.quack = () => { if (old < 0.5 || performance.now() - seen > 300) { q.call(s); return; } tone('sawtooth', 150, 90, 0.34, 0.03, 0, 0.08); tone('sine', 420, 180, 0.4, 0.03, 0.05, 0.1); }; }

  kinds.openDoorstep = (d, place, room, env) => {
    const st0 = room.st(), mem = st0.keep[d.id] = st0.keep[d.id] || {}, ls = st0.letters.filter((l) => l.state === 'lies' && l.word === d.word), flag = (f) => !!room.st().flags[f];
    const [X, Y] = d.px, AT = [0, 41, 71, 101], MID = X + 50, H = { x: mem.out ? d.bed[0] : X, y: mem.out ? d.bed[1] : Y, z: 0, t: 9, from: null, a: mem.out ? -0.35 : 0 };
    // the ladle: side 1 is the wing with the beak, −1 the other; t: into its way over his head. drop: how it falls when it may
    const L = { side: 1, t: 9, drop: null }, apples = Array.from({ length: 11 }, (_, i) => ({ x: d.tree[0] - 14 + (hash(i, 1, 7) - 0.5) * 96, y: d.tree[1] - 138 - hash(i, 2, 7) * 48, to: d.tree[1] + (hash(i, 3, 7) - 0.3) * 26, z: 0, v: 0, at: 0.1 + hash(i, 4, 7) * 0.9, down: !!mem.apples }));
    const ida = { x: d.ida[0], y: d.ida[1], white: 0, walk: 0, thumb: !mem.freed }, tape = { mine: false, sag: 0, hum: -9, crossed: false };
    let lines = [], since = 0, T = 0, last = null, air = 0, foot = 0;
    // (the two who aren't in the cast: her words go where she goes, and nobody is told who is in the hut)
    const her = { id: 'ida', name: 'ida', get x() { return ida.x; }, get y() { return ida.y; }, up: 84 }, hut = { id: 'hut', x: d.hut[0], y: d.hut[1], up: 80 };
    const held = () => [d.wall[0] - (ida.tug || 0), d.wall[1] - (ida.tug || 0) * 0.5];   // where her thumb is (somebody pulls: it goes along)
    const says = (who, text, secs) => { if (who === 'ida') { room.say(text, her, secs); tone('triangle', 330, 300, 0.05, 0.03); tone('triangle', 392, 360, 0.05, 0.025, 0.08); } else room.say(text, who, secs); };
    // what is said while he walks about: [seconds before it, who, what, for how long], one after the other; a function is done
    const talk = (list) => { lines.push(...list); };
    const beat = (n) => { mem.beat = n; since = T; };
    if (mem.beat === undefined) mem.beat = 0; if (mem.beat > 2) { mem.beat = 9; }
    const fly = (to, out) => { H.from = [H.x, H.y]; H.to = to; H.t = 0; mem.out = out; env.stale = true; tone('square', 620, 180, 0.08, 0.09); tone('triangle', 300, 760, 0.16, 0.12, 0.02); };
    function go() {
      if (!mem.out) { fly(d.bed, 1); air = 0; return; }
      // (the first one, at that age, is mostly air)
      if (air++ < 1) { says('harold', 'hh.', 1.1); H.x += 9; H.y -= 13; H.a = -0.15; tone('sine', 130, 90, 0.08, 0.1); return; }
      fly([X, Y], 0);
    }
    let knock = -9;
    function soon() { knock = T; mem.soon = (mem.soon || 0) + 1; room.say(mem.soon % 3 ? 'soon.' : "it's a toilet.", hut, 1.7); tone('triangle', 196, 180, 0.08, 0.06); tone('triangle', 233, 210, 0.1, 0.05, 0.1); }
    function shake() {
      const h = env.harold; L.side *= -1; L.t = 0; L.from = null; mem.tries = (mem.tries || 0) + 1; if (mem.tries > 1) room.st().flags.tried = true; tone('triangle', 260, 620, 0.12, 0.08); tone('triangle', 620, 330, 0.12, 0.06, 0.14);
      if (mem.tries === 2) says('harold', 'let go.', 1.4); if (mem.tries === 5) says('harold', "it's not even my ladle.", 2);
      if (mem.tries >= 2 && !mem.told && mem.beat > 0 && Math.abs(h.x - ida.x) < 330) { mem.told = 1; talk([[1.2, 'ida', "don't bother.", 1.7], [1.8, 'ida', 'i tried that for the first year.', 2.8]]); }
    }
    function wing(h, side) { const f = h.flip ? 1 : -1; return [h.x - 7 * (f > 0 ? 1 : 1) + f * side * (side > 0 ? 27 : 25), h.y - 8]; }

    const S = { id: d.id, grass: true, get mem() { return mem; }, get ida() { return ida; }, get ladle() { return L; }, get tape() { return tape; }, get old() { return old; },
      // first there is only the ladle: the letters and the lamp answer once he has tried twice to get rid of it, and then only close by. Old, a
      // quack is for the H, wherever it lies. And whoever quacks at the little hut gets an answer
      targets() {
        const h = env.harold, out = []; if (!h) return out;
        const hut = { x: d.hut[0], y: d.hut[1], r: 64, dots: 0, up: 0, on: true, turning: T - knock < 1.2, go: soon }; if (dist(h.x, h.y, ...d.hut) < 118) return [hut];
        if (mem.freed) { if (tape.mine) out.push({ x: h.x, y: h.y, r: 99, dots: 0, up: 0, on: true, turning: false, go: () => { tape.hum = T; tone('triangle', 147, 143, 0.7, 0.12); } }); return out; }
        if (old > 0.3 || mem.out) return [{ x: MID, y: Y, r: 190, dots: 84, up: 0, on: true, turning: H.t < 0.8, go }];
        if ((mem.tries || 0) < 2 || (dist(h.x, h.y, MID, Y) > 140 && dist(h.x, h.y, ...d.lamp) > 140)) return [{ x: h.x, y: h.y, r: 99, dots: 0, up: 0, on: true, turning: L.t < 0.5, go: () => { if (mem.holds) shake(); } }];
        return [{ x: MID, y: Y, r: 58, dots: 84, up: 0, turning: H.t < 0.8, go }];
      },
      turn(dt) {
        if (H.t < 0.8) {
          H.t += dt; const u = clamp(H.t / 0.75, 0, 1); H.x = H.from[0] + (H.to[0] - H.from[0]) * u; H.y = H.from[1] + (H.to[1] - H.from[1]) * u; H.z = 74 * 4 * u * (1 - u) * 0.6; H.a = mem.out ? -0.35 - (1 - u) * 2.2 : -0.35 * (1 - u);
          if (u >= 1) { H.t = 9; H.z = 0; env.stale = true; tone('sine', 150, 70, 0.14, 0.2); if (!mem.out) { tone('triangle', 523, 523, 0.3, 0.09); tone('triangle', 392, 392, 0.4, 0.07, 0.08); } }
        }
      },
      lay() { for (const l of ls) { const h = l.j === 0; l.x = h ? H.x : X + AT[l.j]; l.y = h ? H.y : Y; l.ang = h && mem.out ? -0.35 : 0; l.rest = !h || H.t > 1; } },
      step(dt, env) {
        T = env.t; breath(); const h = env.harold, st = room.st(); if (!h) return; h.flip = st.h.flip;
        // (once more from the beginning, for whoever comes back)
        if (mem.done) return;   // (the door takes him; the place is `afresh`)

        // ── OLD: heavy legs, a white head, and the tree lets go of everything
        seen = performance.now(); const was = old; old = clamp(old + (flag('old') && !mem.freed ? dt * 1.1 : -dt * 1.6), 0, 1); ida.white = old;
        if (last && old > 0) { const k = 1 - 0.66 * old, dc = st.h.c - last[0], dr = st.h.r - last[1]; if (Math.abs(dc) < 3 && Math.abs(dr) < 3) { st.h.c = last[0] + dc * k; st.h.r = last[1] + dr * k; } }
        last = [st.h.c, st.h.r];
        if (was === 0 && old > 0) { tone('sine', 220, 82, 1.4, 0.12, 0, 0.1); talk([[1.5, 'ida', 'put it back.', 2.6]]); if (!mem.apples) mem.apples = 1; }
        if (was > 0 && old === 0) talk([[0.3, 'harold', 'knees!', 1.3], [0.9, 'ida', 'knees.', 1.5], [3.2, 'ida', 'that lamp buzzes all night.', 2.6]]);
        if (old > 0.5) for (const R of st.rings) if (st.t - R.t0 < 0.1 && !R.short) { R.short = true; R.reach *= 0.2; }
        if (old > 0.6 && h.moving && T - foot > 0.55) { foot = T; tone('sawtooth', 240, 200, 0.12, 0.012); }   // (the ladle, dragged)
        if (mem.apples) for (const a of apples) if (!a.down) { a.at -= dt; if (a.at > 0) continue; a.v += 420 * dt; a.y += a.v * dt; if (a.y >= a.to) { a.y = a.to; a.down = true; tone('sine', 190, 90, 0.07, 0.07); } }

        // ── the sign: pass it, and there is something in your wing
        const near = dist(h.x, h.y, MID, Y) < 178;
        if (!mem.freed && !mem.holds && near && flag('hold')) { mem.holds = 1; L.side = 1; L.t = 0; L.from = [MID, Y]; clang(0.7); talk([[0.7, 'harold', 'a ladle?', 1.5]]); }
        L.t += dt;
        // NO HOLD
        if (flag('free') && !mem.freed) { mem.freed = 1; lines = []; beat(3); if (mem.holds) { const [x, y] = wing(h, L.side); L.drop = { x, y: y - 14, v: -60, to: h.y + 2, n: 0 }; } }
        if (L.drop && L.drop.n < 3) { const q = L.drop; q.v += 620 * dt; q.y += q.v * dt; if (q.y > q.to) { q.y = q.to; q.v *= -0.35; if (!q.n++) { mem.holds = 0; clang(1); says('harold', 'ow.', 1.1); } } }

        // ── the tape across his way
        const [tx, ty] = tape.mine ? wing(h, 1) : d.wall, u = clamp((h.x - d.far[0]) / (tx - d.far[0]), 0, 1), over = h.y - (d.far[1] + (ty - d.far[1]) * u) > 4;
        if (tape.over !== undefined && over !== tape.over && !tape.mine && u < 0.9) { tape.hum = T; tone('triangle', 147, 143, 0.7, 0.09); }
        tape.over = over;

        // ── Ida
        if (mem.beat === 0 && Math.abs(h.x - ida.x) < 215 && h.y > ida.y - 40) { beat(1); talk([[0.2, 'harold', 'evening.', 1.3], [1.4, 'ida', 'is it?', 1.5], [2.1, 'harold', "i'm looking for a bear.", 2.2], [2.8, 'ida', "i can't see much from here. i've got the wall.", 3.2]]); }
        if (mem.beat === 3) {
          // she looks at her thumb, and opens her hand, and that is all the joy there is
          if (T - since > 1.4 && ida.thumb) ida.thumb = false;
          if (T - since > 3.4) { beat(4); talk([[0, 'ida', 'hold this.', 1.6]]); tape.mine = true; tone('triangle', 392, 523, 0.1, 0.08); }
        } else if (mem.beat === 4) { ida.walk = T - since > 0.9 ? 1 : 0; if (ida.walk) ida.x += 165 * dt; if (T - since > 2.9) beat(5); }
        else if (mem.beat === 5) { ida.walk = -1; ida.x -= 130 * dt; if (ida.x <= d.ida[0]) { ida.x = d.ida[0]; ida.walk = 0; ida.wait = true; beat(6); talk([[0.3, 'ida', "it's occupied.", 1.7], [1.9, 'harold', 'what is?', 1.2], [1.4, 'ida', "the toilet. there's someone in there.", 2.4], [2.6, 'ida', 'he said soon.', 1.9], [2.2, 'harold', 'you can go home now, though.', 2.2], [2.4, 'ida', 'i know i can.', 1.8], [1.6, () => { tape.mine = false; ida.thumb = true; ida.wait = false; tone('triangle', 523, 392, 0.1, 0.07); }], [1.1, 'ida', "i'd like to know who it was.", 2.8], [3.6, () => beat(7)]]); } }
        else if (mem.beat === 7) {
          // ping. then nothing, and then somebody pulls, twice, the way you'd pull a bell
          const q = T - since; if (!mem.ping) { mem.ping = 1; for (const [f, v] of [[2093, 0.12], [4186, 0.04]]) tone('sine', f, f, 1.6, v, 0, 0.002); says('harold', 'the pizza.', 1.6); }
          // somebody at the other end pulls, twice: the tape sinks nearly into the grass and snaps straight, and she is taken a step along.
          // After the first a good second of nothing; after the second a breath, and the card (the scene `end`)
          const v = q - (d.end || 2.6); tape.sag = 0; ida.tug = 0;
          for (const [k, s, hard] of [[1, 0, 1], [2, 2, 1.3]]) { const w = v - s; if (w < 0) continue;
            if (w < 0.55) tape.sag = (w / 0.55) ** 2 * hard; else if ((mem.pulls || 0) < k) { mem.pulls = k; tape.hum = T; tone('triangle', 98, 95, 1.1, 0.24 * hard); tone('sine', 196, 190, 0.7, 0.1 * hard); }
            if (w >= 0.55 && w < 1.3) ida.tug = 8 * hard * (w < 0.67 ? (w - 0.55) / 0.12 : w < 0.85 ? 1 : 1 - (w - 0.85) / 0.45); }
          if (v > 4.6 && !flag('pulled')) st.flags.pulled = true;
          if (flag('home')) { mem.done = 1; const e = (place.exits || []).find((x) => x.to); if (e) st.exit = e; window.dispatchEvent && window.dispatchEvent(new Event('wk-open-end')); }
        }
        // (one line after the other; he can walk all the while)
        while (lines.length && T - (lines.at ?? (lines.at = T)) >= lines[0][0]) { const [, who, text, secs] = lines.shift(); lines.at = T; if (typeof who === 'function') who(); else says(who, text, secs); }
        if (!lines.length) lines.at = undefined;

        // ── the picture: him and her together; at the end the tape alone
if (mem.freed || (dist(h.x, h.y, MID, Y) < 230 || dist(h.x, h.y, ida.x, ida.y) < 200) && h.x < d.hut[0] - 130) st.look = [(h.x * 0.42 + d.ida[0] * 0.58) / 8, d.look.near[1]];
        // (at the end her hand and a good piece of the tape have to be in the picture; Harold too, where there is room for him)
        if (mem.beat === 7) st.whole = [Math.max(d.wall[0] - 180, Math.min(h.x - 28, d.wall[0] - 130)), d.wall[1] - 60, d.ida[0] + 22, d.ida[1] + 40];
      },
      floor(put) {
        // the way the bear went, in crisps
        for (let i = 0; i + 1 < d.crumbs.length; i++) { const [a, b] = [d.crumbs[i], d.crumbs[i + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 27); for (let k = 0; k < n; k++) { const u = k / n, x = a[0] + (b[0] - a[0]) * u + (hash(i, k, 1) - 0.5) * 16, y = a[1] + (b[1] - a[1]) * u + (hash(i, k, 2) - 0.5) * 12, c = '(c)~'[Math.floor(hash(i, k, 3) * 4)]; halo(put, c, x, y, 17, hash(i, k, 4) * TAU); put.at(c, CRISP, x, y, 17, hash(i, k, 4) * TAU); } }
        const w = 172, x0 = X - 28; put.block(P.ink, x0 - 3, Y - 52, w + 6, 84); for (let r = 0; r < 5; r++) for (let c = 0; c * 8 < w; c++) put(r === 0 || r === 4 ? '=' : '-', col(['ink', 'beigeDim', r === 0 || r === 4 ? 0.62 : 0.24 + 0.08 * hash(c, r, 5)]), x0 + 4 + c * 8, Y - 47 + r * 18.5, 14);
        [...'BACK SOON'].forEach((ch, i) => put(ch, P.beige, X - 8 + i * 14.5, Y - 30, 25));
      },
      lie(put, view, env) {
        // the lamp's light, for as long as it is on
        if (flag('hold') || flag('lit')) for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + 0.2, r = 40 + hash(i, 1, 8) * 24; put('.', col(['ink', 'beige', 0.5 - r / 190]), d.lamp[0] + Math.cos(a) * r, d.lamp[1] + (Math.sin(a) * r) / GR, 15); }
        for (const l of ls) { const h = l.j === 0, y = l.y - (h ? H.z : 0); halo(put, l.ch, l.x, y + 2, 46, h ? H.a : 0); for (let z = 6; z > 0; z -= 1.5) put.at(l.ch, DIM, l.x, y + z, 46, h ? H.a : 0); put.at(l.ch, mem.freed ? P.beigeDim : P.beige, l.x, y, 46, h ? H.a : 0); }
      },
      stand(add, env) {
        const h = env.harold; if (!h) return; const f = h.flip ? 1 : -1;
        // the tape: straight, or loose for a moment; it hums when somebody touches it
        const [tx, ty] = tape.mine ? wing(h, 1) : held(), [fx, fy] = d.far, far = Math.hypot(tx - fx, ty - fy), n = Math.floor(far / 8), a0 = Math.atan2(ty - fy, tx - fx), hum = Math.max(0, 1 - (T - tape.hum) / 0.7);
        add(Math.min(h.y - 6, ida.y - 30), (put) => { for (let i = 0; i <= n; i++) { const u = i / n, bow = 4 * u * (1 - u), x = fx + (tx - fx) * u, y = fy + (ty - fy) * u + bow * (tape.sag * 84 + Math.sin(T * 46) * 3 * hum); put.block(P.ink, x - 5, y - 1, 10, 6); put.at('-', P.beige, x, y, 16, a0); if (i % 5 === 0) put.at("'", P.red, x, y + 4, 13, a0); } });
        for (const a of apples) add(a.down ? a.y : d.tree[1] + 1, (put) => { halo(put, 'o', a.x, a.y, 17); put('o', P.red, a.x, a.y, 17); });
        // Ida: a raincoat, knees together, and one arm at the wall
        add(ida.y, (put) => {
          const y = ida.y, x = ida.x - (ida.tug || 0), hair = ida.white > 0.5 ? P.beige : HAIR, go = ida.walk || (ida.wait ? 0.5 : 0), k = go ? Math.sin(T * (ida.walk ? 13 : 8)) : 0, stoop = ida.white * 5, b = (ch, c, ox, oy, s = 19) => { halo(put, ch, x + ox, y + oy, s); put(ch, c, x + ox, y + oy, s); };
          put.block(P.ink, x - 15, y - 62 + stoop, 30, 60 - stoop); put.block(P.ink, x - 15, y - 1, 34, 4);
          for (const [ox, oy] of [[-10, -60], [-3, -65], [4, -65], [11, -60], [-12, -51], [13, -51]]) b('(', hair, ox - (ox > 0 ? -1 : 0), oy + stoop, 17);
          put('.', P.beige, x - 4, y - 56 + stoop, 18); put('.', P.beige, x + 5, y - 56 + stoop, 18); put('-', P.beigeDim, x, y - 47 + stoop, 13);
          for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) put(c ? (c < 0 ? '/' : '\\') : r === 1 ? ':' : '|', c ? COAT : COATDIM, x + c * (7 + r * 2.4), y - 37 + r * 10 + stoop * 0.5, 18);
          put(')', P.beige, x - 4 + k * 4, y - 6 - Math.max(0, k) * 3, 17); put('(', P.beige, x + 4 - k * 4, y - 6 - Math.max(0, -k) * 3, 17);
          const [wx, wy] = ida.thumb ? held() : [x + 15, y - 24]; for (let i = 1; i <= 3; i++) { const u = i / 3; put.at(ida.thumb ? '-' : "'", COAT, x + (ida.thumb ? -9 : 9) + (wx - x + (ida.thumb ? 9 : -9)) * u, y - 36 + (wy - y + 36) * u, 17, ida.thumb ? Math.atan2(wy - y + 36, wx - x + 9) : 0); }
        });
        // the little hut behind the house, with a heart in its door. It shakes when somebody quacks at it
        add(d.hut[1], (put) => { const [x0, y0] = d.hut, j = T - knock < 0.4 ? Math.sin((T - knock) * 40) * 2 * (1 - (T - knock) / 0.4) : 0, x = x0 + j; put.block(P.ink, x - 25, y0 - 66, 50, 68); for (let z = 5; z < 54; z += 10) for (let c = -2; c <= 2; c++) put(Math.abs(c) === 2 ? '|' : z < 8 ? '=' : ':', Math.abs(c) === 2 ? P.beigeDim : DIM, x + c * 10, y0 - z, 16); for (let c = -3; c <= 3; c++) put('/', P.beigeDim, x + c * 8, y0 - 60, 16); put('v', P.red, x, y0 - 38, 22); put('.', P.beige, x + 12, y0 - 24, 18); });
        // the ladle in his wing, on its way over his head, or on his foot
        const ladle = (put, x, y, a) => { const s = Math.sin(a), c = -Math.cos(a); for (const [ch, k, z] of [['|', 0, 17], ['|', 11, 17], ['O', 24, 24]]) halo(put, ch, x + s * k, y + c * k, z, a); for (const [ch, k, z] of [['|', 0, 17], ['|', 11, 17], ['O', 24, 24]]) put.at(ch, k === 24 ? P.beige : P.beigeDim, x + s * k, y + c * k, z, a); };
        if (L.drop) add(L.drop.to + 1, (put) => ladle(put, L.drop.x, L.drop.y, 1.5));
        else if (mem.holds) add(h.y + 1, (put) => {
          const u = clamp(L.t / 0.45, 0, 1), [x1, y1] = wing(h, L.side), [x0, y0] = L.from || wing(h, -L.side), up = h.up || 0, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - 46 * 4 * u * (1 - u) - up, lean = f * L.side * (0.35 + old * 1.25); ladle(put, x, y + old * 10, lean + (1 - u) * TAU * -f * L.side);
        });
        // and what OLD does to a duck
        if (old > 0.4) add(h.y + 0.5, (put) => { const x = h.x - 7 + f * 3, y = h.y - 25; for (const ox of [-4, 4]) { halo(put, '~', x + ox, y, 15); put('~', P.beige, x + ox, y, 15); } put('"', P.beige, x + f * 5, y + 17, 17); });
      },
      solid: (c, r) => (d.walls || []).some(([c0, r0, c1, r1]) => c >= c0 && c < c1 && r >= r0 && r < r1) || (Math.abs((c + 0.5) * 8 - ida.x) < 14 && Math.abs((r + 1) * 16 - ida.y) < 10 && !ida.walk) || (Math.abs((c + 0.5) * 8 - d.hut[0]) < 24 && Math.abs((r + 1) * 16 - d.hut[1]) < 12),
    };
    S.lay(); return S;
  };
})();
