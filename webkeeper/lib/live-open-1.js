// live-open-1.js – what only the opening of "Keeper, Apparently" needs (places/open-1.json): the ring of iron letters with its fire,
// the couch that says ouch, a marshmallow on a stick, the hatch in the big fir with the woman who can't stand still, and a badge
// whose letters change places. HEARTH, C, OUCH and PEEKER are words of the room and lie in the engine's `slide` (id "words").
(function () {
  const { P, hash } = Webkeeper, { kinds, tints, letters, tone, col, clamp, GR, dist } = WK_LIVE, TAU = Math.PI * 2;
  const F = (room) => room.st().flags, who = (room, id) => room.st().cast.find((a) => a.id === id);
  const bodyOf = (env, text) => env.thing('words').bodies.find((b) => b.ls.map((l) => l.ch).join('') === text);
  const line = (b) => b.ls.forEach((l, i) => { l.to = (i - (b.ls.length - 1) / 2) * l.pitch; });
  // (each thing drawn at its own feet: somebody can stand between two of them. `stand` lays all of a place in one batch behind Harold)
  const apart = (o) => { const { stand } = o; delete o.stand; o.items = () => { const out = []; stand.call(o, (feet, f) => out.push({ feet, f: (W) => { const put = letters(W); f(put); put.done(); } })); return out; }; return o; };
  const BARK = tints(['ink', ['ink', 'brownDim', 0.7], 'brownDim'], 8), WOOD = tints(['ink', ['ink', 'beigeDim', 0.45], 'beigeDim'], 8), SOIL = [col(['ink', 'brownDim', 0.75]), col('brownDim'), col(['brownDim', 'brown', 0.5])];

  // Grace, for the room's cast: her badge is as wide as she is. Her legs never stop
  if (window.WK_FRIENDS) WK_FRIENDS.FRIENDS.grace = { sprite(V, x, y, t) {
    const step = Math.floor(t) % 2, rows = ['  ____  ', ' (o.o ) ', '[ RACE ]', step ? '  /  \\  ' : '   ||   '], C = [P.redDim, P.beige, P.tealHi, P.beigeDim];
    rows.forEach((r, i) => [...r].forEach((ch, j) => { if (ch !== ' ') V.loose(x - 32 + j * 8 + 4, y - 64 + i * 16 + 8, ch, i === 2 && /[A-Z]/.test(ch) ? P.beige : C[i], 0, 16); }));
  } };

  // ── the fire inside HEARTH. When it is dark the first H is gone, and what is left says EARTH: a neat round heap of it
  kinds.open1hearth = (d, place, room, env) => {
    const [X, Y] = d.px, fire = kinds.fire({ needs: 'on', of: 'HEARTH' }, place, { st: () => ({ flags: { on: !F(room).dark }, becomes: [{ text: 'HEARTH', at: [X / 8 - 3, Y / 16 - 1.3], t: -9 }], t: 9 }) }, env);
    const glow = Array.from({ length: 150 }, (_, i) => { const a = hash(i, 1, 71) * TAU, r = Math.sqrt(hash(i, 2, 71)) * 190; return { x: X + Math.cos(a) * r, y: Y + (Math.sin(a) * r) / GR, l: 1 - r / 190, ch: '.,\'-'[i % 4] }; }), GLOW = tints(['ink', 'redDim', ['red', 'beige', 0.5]], 9);
    const heap = Array.from({ length: 120 }, (_, i) => { const a = hash(i, 1, 72) * TAU, r = Math.sqrt(hash(i, 2, 72)); return { x: X + 14 + Math.cos(a) * r * 50, y: Y - 34 + Math.sin(a) * r * 11 - (1 - r * r) * 20, k: Math.floor((1 - r) * 2.9), ch: '.:o%'[i % 4], n: hash(i, 3, 72) }; }).sort((a, b) => a.y - b.y);
    const prints = Array.from({ length: 16 }, (_, i) => ({ x: X + 80 + i * 17, y: Y + 20 + Math.sin(i * 0.7) * 12 + (i % 2) * 7 }));
    let out = F(room).dark ? -99 : null, dug = F(room).planted ? -99 : null, T = 0;
    return apart({ grass: true, id: 'hearth',
      solid: (c, r) => !F(room).dark && Math.abs(c * 8 + 4 - X) < 84 && r >= Y / 16 - 3 && r < Y / 16,
      step(dt, e) {
        T = e.t; if (!F(room).planted) e.st.mewNext = false;   // (no =^.^= from Mishka just now: it was taken for the thief)
        if (!F(room).dark) { fire.step(dt, e); return; }
        if (out === null) {
          out = T; const b = bodyOf(env, 'HEARTH');
          if (b) { const [H] = b.ls; b.ls = b.ls.slice(1); H.rest = false; H.x = H.y = -999; line(b); b.read = false; env.stale = true; }
          tone('sine', 190, 40, 0.5, 0.3); tone('square', 90, 50, 0.08, 0.05);
        }
        if (F(room).planted && dug === null) { dug = T; tone('sine', 120, 70, 0.12, 0.2, 0.5); tone('sine', 110, 65, 0.12, 0.2, 0.8); [0, 1, 2, 3].forEach((i) => tone('triangle', 900 + i * 120, 500, 0.05, 0.03, 1.3 + i * 0.12)); }
      },
      floor(put) {
        const u = out === null ? 1 : clamp(1 - (T - out) * 6, 0, 1); if (u > 0) for (const g of glow) put(g.ch, GLOW[clamp(Math.round((g.l * u + 0.04 * Math.sin(T * 2 + g.x)) * 8), 0, 8)], g.x, g.y, 14);
        if (out !== null) for (const [i, p] of prints.entries()) put('"', col(['ink', 'beigeDim', 0.5 * (1 - i / 18)]), p.x, p.y, 13);
      },
      stand(add) {
        if (out === null) { fire.stand(add); return; }
        const k = clamp((T - out) / 0.35, 0, 1);
        add(Y - 26, (put) => {
          for (const h of heap) if (h.n < k) { put.block(P.ink, h.x - 4, h.y - 5, 8, 10); put(h.ch, SOIL[clamp(h.k, 0, 2)], h.x, h.y, 14); }
          if (T - out < 2.4) for (let i = 0; i < 6; i++) { const u = (T - out) / 2.4 - i * 0.06; if (u > 0) put('~', col(['ink', 'beigeDim', 0.6 * (1 - u)]), X + 14 + Math.sin(u * 7 + i) * 10 + (i - 3) * 8, Y - 58 - u * 70, 15); }
          if (dug !== null) { const q = T - dug, z = clamp(q / 0.5, 0, 1); if (z < 1) put.block(P.beige, X + 8, Y - 82 + z * 20, 14, 10); else put('^', SOIL[2], X + 15, Y - 60, 18); if (q > 1.2 && q < 2) for (let i = 0; i < 5; i++) put('.', col('brown'), X + 10 + (i % 3) * 5, Y - 98 + ((q * 60 + i * 11) % 36), 14); }
        });
      },
    });
  };

  // ── the couch. As OUCH nobody sits on it for more than a second; Sid keeps trying
  kinds.open1couch = (d, place, room) => {
    const [X, Y] = d.px, at = d.sid; let t = 1.2, said = -9, T = 0, down = false;
    return apart({ grass: true, id: 'couch',
      solid: (c, r) => Math.abs(c * 8 + 4 - X) < 88 && r >= Y / 16 - 4 && r < Y / 16 - 1,
      step(dt, e) {
        T = e.t; const s = who(room, 'sid'), seat = [X / 8 - 0.5, Y / 16 - 2.1]; if (!s) return;
        if (F(room).couch) { if (!down) { down = true; t = 0; } t += dt; const u = clamp(t / 0.5, 0, 1); s.c += (seat[0] - s.c) * (u < 1 ? 0.12 : 1); s.r = seat[1] - 2.4 * 4 * u * (1 - u) + (u < 1 ? (at[1] - seat[1]) * (1 - u) : 0); s.pose = u < 1 ? 'idle' : 'sit'; return; }
        // up, on it, ouch, off again
        t += dt; const c = t % 4.6, u = clamp((c - 2.6) / 0.5, 0, 1), v = clamp((c - 3.4) / 0.45, 0, 1), k = u - v;
        s.c = at[0] + (seat[0] - at[0]) * k; s.r = at[1] + (seat[1] - at[1]) * k - 2.2 * 4 * (v > 0 ? v * (1 - v) : u * (1 - u)); s.flip = false;
        if (v > 0 && T - said > 2) { said = T; tone('square', 330, 160, 0.14, 0.07); }
      },
      stand: (add) => add(Y - 20, (put) => {
        const jolt = T - said < 0.3 ? Math.round(Math.sin((T - said) * 42) * 3 * (1 - (T - said) / 0.3)) : 0, ok = F(room).couch;
        put.block(P.ink, X - 84, Y - 92, 168, 66);
        for (let y = 0; y < 4; y++) for (let x = -72; x <= 72; x += 8) put(y === 0 ? '_' : (x / 8 + y) % 3 ? ':' : '.', col(y === 0 ? 'red' : ok ? 'redDim' : ['ink', 'redDim', 0.75]), X + x, Y - 86 + y * 13 + jolt, 15);
        for (const s of [-1, 1]) for (let y = 0; y < 5; y++) put(y ? '#' : '_', col('redDim'), X + s * 79, Y - 72 + y * 10, 16);
        if (T - said < 1.2) [...'ouch.'].forEach((ch, i) => put(ch, P.beige, X + (i - 2) * 8, Y - 108, 16));
      }),
    });
  };

  // ── a marshmallow on a stick. The side to the fire browns by itself, a quack turns it a quarter. When three sides are
  // golden and the fourth is on its way, it is dark
  kinds.open1mallow = (d, place, room) => {
    const [X, Y] = d.px, SHADE = tints(['beige', ['beige', 'brown', 0.6], 'brown'], 9), BLACK = col(['ink', 'brownDim', 0.5]);
    let side = [0, 0, 0, 0], face = 0, turned = 9, near = false, told = false, since = 0, held = 0, spoilt = 0, last = 0, T = 0, h = null;
    const on = () => F(room).couch && !F(room).dark, close = () => !!h && dist(h.x, h.y, X, Y) < 150;
    return { grass: true, id: 'mallow', get side() { return side; }, get face() { return face; },
      targets: () => (on() && near && !spoilt ? [{ x: h.x, y: h.y, r: 60, dots: 34, up: 0, turning: turned < 0.3, go: () => { face = (face + 1) % 4; turned = 0; tone('triangle', 340, 520, 0.09, 0.09); } }] : []),
      step(dt, e) {
        T = e.t; h = e.harold; turned += dt; near = close(); if (!F(room).couch) since = T; if (!on() || !h) return;
        if (spoilt) { spoilt -= dt; if (spoilt <= 0) { spoilt = 0; side = [0, 0, 0, 0]; } return; }
        if (!near) return; held += dt;
        if (!told && T - since > 5.6) { told = true; room.say('you have to turn them slowly.', 'harold', 3.4); }
        const was = side[face]; side[face] += dt / 2.2;
        if (was < 1 && side[face] >= 1) { tone('triangle', 660, 660, 0.25, 0.07); tone('triangle', 990, 990, 0.3, 0.05, 0.08); }
        if (side[face] > 2.6) { spoilt = 2.6; tone('sawtooth', 220, 70, 0.4, 0.05); room.say(last++ ? 'ANOTHER GOOD ONE' : 'MINE ALWAYS LOOK LIKE THAT', 'sid', 2.6); return; }
        const gold = side.filter((v) => v >= 1).length; if ((gold >= 3 && side[face] > 0.45 && side[face] < 1) || held > 60) F(room).dark = true;
      },
      stand(add) {
        if (!h || !F(room).couch || F(room).planted) return; const dark = !!F(room).dark; if (!near && !dark) return;
        const dx = X - h.x, dy = Y - 26 - (h.y - 24), n = Math.hypot(dx, dy) || 1, k = dark ? 26 : 44, x0 = h.x, y0 = h.y - 18, tx = x0 + (dx / n) * k, ty = y0 + (dy / n) * k - 6, s = dx < 0 ? -1 : 1, flop = turned < 0.3 ? Math.sin((turned / 0.3) * Math.PI) * 5 : 0;
        add(h.y + 2, (put) => {
          for (let u = 0.25; u < 1; u += 0.16) put('-', P.beigeDim, x0 + (tx - x0) * u, y0 + (ty - y0) * u, 14);
          put.block(P.ink, tx - 15, ty - 10 - flop, 30, 20);
          for (let i = 0; i < 4; i++) { const v = side[(face + i) % 4]; put.block(v > 1.9 || spoilt ? BLACK : SHADE[clamp(Math.round(v * 5), 0, 8)], tx + s * (9 - i * 6) - 3, ty - 7 - flop, 6, 14); }
          if (spoilt) for (let i = 0; i < 3; i++) put('^', P.red, tx - 7 + i * 7, ty - 16 - 3 * Math.sin(T * 9 + i), 14);
        });
      },
    };
  };

  // ── the hatch in the big fir: a wall of drawers, a ledge, a lamp. Grace walks along in it and comes round again behind the drawers
  kinds.open1hatch = (d, place, room) => {
    const [X, Y] = d.px, W = 100, bark = []; let open = F(room).keeper ? -99 : null, T = 0, sent = false;
    for (let y = Y - 300; y < Y; y += 13) for (let x = X - 168 - (y > Y - 30 ? (y - Y + 30) * 0.7 : 0); x <= X + 168 + (y > Y - 30 ? (y - Y + 30) * 0.7 : 0); x += 9) { if (Math.abs(x - X) < W + 6 && y > Y - 128) continue; bark.push({ x: x + (hash(x, y, 3) - 0.5) * 3, y, ch: '|||:)('[Math.floor(hash(x, y, 4) * 6)], l: clamp(0.75 - Math.abs(x - X + 40) / 260 + (hash(x, y, 5) - 0.5) * 0.3, 0.1, 1) }); }
    return apart({ grass: true, id: 'hatch',
      solid: (c, r) => Math.abs(c * 8 + 4 - X) < 176 && r >= Y / 16 - 6 && r < Y / 16,
      step(dt, e) { T = e.t;
        // (the scene is over: home, through the door he came in by)
        if (F(room).home && !sent) { sent = true; room.st().exit = (place.exits || []).find((x) => x.to === '0.2') || null; }
        if (F(room).keeper && open === null) { open = T; tone('square', 160, 120, 0.05, 0.12); tone('sine', 90, 60, 0.3, 0.3); [0, 7, 12].forEach((n, i) => tone('triangle', 392 * 2 ** (n / 12), 392 * 2 ** (n / 12), 0.9, 0.08, 0.12 + i * 0.07)); } },
      floor(put) { const b = open === null ? 0.55 : 1; for (let i = 0; i < 90; i++) { const u = hash(i, 1, 81), x = X + (hash(i, 2, 81) - 0.5) * (200 + u * 90); put('.,-\''[i % 4], WOOD[clamp(Math.round((1 - u) * 7 * b), 0, 7)], x, Y + 6 + u * 70, 13); } },
      stand(add) {
        const lamp = open !== null, out = open === null ? 0 : clamp((T - open) * 12, 0, 1);
        add(Y - 60, (put) => { put.block(P.ink, X - W - 74, Y - 130, 2 * W + 148, 130); });
        // the wall of drawers: behind it she goes back
        add(Y - 34, (put) => {
          put.block(P.ink, X - W, Y - 126, 2 * W, 92);
          for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const x = X - W + 13 + i * 25, y = Y - 114 + j * 21 + out * 4, c = WOOD[lamp ? 7 : 4 - (j % 2)]; if (out) put.block(col('beigeDim'), x - 10, y - 12, 20, 2); put('[', c, x - 8, y, 18); put('=', WOOD[lamp ? 6 : 3], x, y, 15); put(']', c, x + 8, y, 18); }
        });
        add(Y - 1, (put) => {
          for (let x = -W - 4; x <= W + 4; x += 8) { put.block(P.ink, X + x - 4, Y - 16, 8, 16); put('=', WOOD[7], X + x, Y - 14, 16); put('_', WOOD[5], X + x, Y - 7, 14); }
          put('T', WOOD[6], X, Y - 128, 18); put(lamp ? 'O' : 'o', lamp ? P.beige : col(['ink', 'beige', 0.6]), X, Y - 118, 17);
          for (const s of [-1, 1]) put.block(P.ink, s < 0 ? X - 172 : X + W + 4, Y - 300, 68, 300); put.block(P.ink, X - 172, Y - 300, 344, 170);
          for (const b of bark) put(b.ch, BARK[Math.round(b.l * 7)], b.x, b.y, 16);
          const name = 'LOST PROPERTY'; [...name].forEach((ch, i) => { if (ch !== ' ') put(ch, lamp ? P.beige : P.beigeDim, X + (i - (name.length - 1) / 2) * 13, Y - 146, 24); });
        });
      },
    });
  };

  // ── the badge: PEEKER. A quack lifts the letter he stands at, the next one makes the two hop over each other. What says
  // nothing hops back; KEEPER keeps
  kinds.open1badge = (d, place, room, env) => {
    const [X, Y] = d.px; let b = null, pick = null, hop = 9, back = null, wait = 0, told = 0, kept = false;
    const text = () => b.ls.map((l) => l.ch).join(''), find = () => b || (b = env.thing('words').bodies.find((q) => q.ls.length === 6 && q.ls.every((l) => l.word === 'badge'))), still = () => hop > 0.9 && b.ls.every((l) => l.dx === l.to);
    const swap = (i, j) => { const l = b.ls; [l[i], l[j]] = [l[j], l[i]]; line(b); b.read = false; hop = 0; pick = null; tone('triangle', 300, 620, 0.16, 0.12); tone('triangle', 420, 760, 0.16, 0.08, 0.09); };
    function go() {
      if (F(room).keeper) { tone('square', 110, 100, 0.06, 0.1); if (!F(room).tried) { F(room).tried = true; room.say('it won\'t.', 'harold', 2); } return; }
      const h = env.harold; let i = 0; b.ls.forEach((l, k) => { if (Math.abs(l.x - h.x) < Math.abs(b.ls[i].x - h.x)) i = k; });
      if (pick === null) { pick = i; tone('triangle', 520, 780, 0.12, 0.1); } else if (pick === i) { pick = null; tone('triangle', 780, 520, 0.1, 0.07); } else if (b.ls[i].ch === b.ls[pick].ch) { swap(pick, i); room.say('same thing.', 'harold', 1.6); } else { back = [pick, i]; swap(pick, i); }
    }
    return { grass: true, id: 'badge', get pick() { return pick; }, get text() { return find() ? text() : ''; },
      targets: () => (find() && F(room).badge ? [{ x: b.x, y: b.y, r: 96, dots: 104, up: 0, turning: !still() || b.z > 0, go }] : []),
      step(dt) {
        if (!find()) return; hop += dt;
        if (!F(room).badge) { b.x = -900; b.y = -900; return; }
        if (b.x < 0) { b.x = X; b.y = Y; b.z = 60; b.vz = 0; b.read = false; tone('square', 900, 500, 0.05, 0.05, 0.35); }
        if (F(room).keeper) { back = null; if (!kept) { kept = true; wait = 0; } wait += dt; if (wait > 9 && !F(room).tried) go(); return; }
        if (back && still()) { const t = text(); if (t !== 'KEEPER') { room.say(t.toLowerCase() + '?', 'harold', 1.5); const [i, j] = back; back = null; swap(i, j); } }
        wait += dt; const n = [9, 22][told]; if (n && wait > n) { room.say(['the P and the K.', 'they\'re in each other\'s place.'][told], 'harold', 3); told++; }
      },
      over(put) { if (!b || pick === null) return; const l = b.ls[pick]; put.at(l.ch, P.ink, l.x + 2, l.y, l.size, 0); put.at(l.ch, P.phosphorDim, l.x, l.y - 7, l.size, 0); put.at(l.ch, P.phosphor, l.x, l.y - 11, l.size, 0); },
    };
  };
})();
