// live-open-3.js – the first minutes of We Are Help (places/open-3.json): a duck and a tin of peaches; a sign that five friends
// hang up themselves; the night in which four of them each take a letter; and the morning after, with feet that walk by themselves.
// The words are the engine's own letters (`words` with a size, `reads`); what they say to each other stands in the place's `scenes`,
// which wait for the flags this sets. In order: tin → dinner → camp → hung → night → help → ride → last → leave.
//   { kind: 'open-3', tin: [c, r], bush: [c, r], sign: [c, r]: under its middle, fire: [c, r], log: [c, r], camp: [c, r]: where he is put,
//     road: [[c, r], …]: where his feet go, queue: [c0, r, step, how many], gate: [c, r] }
(function () {
  const { P, hash } = Webkeeper, { kinds, tone, col, clamp, tints, dist, GR, REACH } = WK_LIVE, TAU = Math.PI * 2;
  const px = ([c, r]) => [(c + 0.5) * 8, (r + 1) * 16];
  const TIN = { w: 62, h: 74, rim: 13, metal: tints(['ink', 'beigeDim', 'beige'], 12), label: col(['ink', 'redDim', 0.8]), edge: col(['redDim', 'red', 0.5]) };
  const LOG = [col(['ink', 'beigeDim', 0.75]), col(['beigeDim', 'beige', 0.45])], FIG = tints([['ink', 'beigeDim', 0.6], ['beigeDim', 'beige', 0.4], 'beige'], 6), WOOD = [col(['ink', 'beigeDim', 0.45]), col(['ink', 'beigeDim', 0.8])], SMOKE = tints(['ink', ['ink', 'beigeDim', 0.55], 'beigeDim'], 8), INK = [['ink', 'beigeDim', 0.6], 'beige'].map(col);
  const DARK = [0.16, 0.34, 0.5].map((k) => col(['ink', ['ocean', 'beigeDim', 0.6], k]));   // (wood and stones by night)
  const WANT = { sid: 'S', malifex: 'S', mishka: 'E', bug: 'L' }, TURN = ['sid', 'malifex', 'mishka', 'bug'];
  const ASKS = { sid: 'i need something to sign with!', malifex: '...something is hissing.', mishka: 'hm. a fork. three prongs.', bug: 'stick?' };
  const HAS = { sid: 'mine!', malifex: '...shh.', mishka: 'hm. now we need marshmallows.', bug: 'stick!' };
  const NOT = { sid: { E: 'too many corners!', L: 'too straight!', H: 'that\'s a fence!', P: 'that\'s a flag!' }, malifex: { E: '...this one\'s quiet.', L: '...this one\'s quiet.', H: '...this one\'s asleep.', P: '...this one\'s asleep.' }, mishka: { S: 'hm. that\'s a snake.', L: 'hm. one prong.', H: 'hm. that\'s a ladder.', P: 'hm. that\'s one marshmallow.' }, bug: { S: 'snake!', E: 'comb?', H: 'too big.', P: 'spoon?' } };
  const AGAINST = ['no. other way.', 'those aren\'t mine.', 'they\'re not listening.', 'left. LEFT.', 'i give up.'];

  kinds['open-3'] = (d, place, room, env) => {
    const st = () => room.st(), fl = () => st().flags, set = (f) => { fl()[f] = true; }, say = (t, who, s = 2) => { st().sayings = st().sayings.filter((q) => q.who !== who); room.say(t, who, s); }, who = (id) => st().cast.find((a) => a.id === id);
    const [tx, ty] = px(d.tin), [sx, sy] = px(d.sign), [fx, fy] = px(d.fire), [bx, by] = px(d.bush), WIRE = 78;
    const L = (w) => st().letters.filter((l) => l.word === w).sort((a, b) => a.j - b.j), pea = L('peaches'), hang = L('helpless');
    // what each letter is doing: on its place, in the air, in the grass (the tin's), or gone with somebody (the sign's)
    const T0 = pea.map((l, i) => ({ l, at: 'on', x: 0, y: 0, z: 0, u: 0, sx: (i - 3) * l.pitch })), H0 = hang.map((l, i) => ({ l, by: null, up: 0, sx: (i - 3.5) * l.pitch, sway: 0, v: 0 }));
    let last = null, due = 0, kick = 0, wait = -1;
    // (what a thief says stands under the sign, wherever he is by then: a line like the others, so it covers no letter, nor Harold)
    const voice = { id: '', who: '', name: '', x: sx, get y() { return sy + (env.low ? 50 : 74); }, up: 1 }, mutter = (t, id, s = 2) => { Object.assign(voice, { id, who: id, name: id }); room.say(t, voice, s); };
    let T = 0, wob = 0, wv = 0, tried = new Set(), quacks = 0, swept = 0, lastA = null, sweptAt = 0, loosens = -1, bird = null, was = null, log = [...px(d.log)], tries = 0, night = -1, turn = -1, pick = null, presses = 0, gap = -1, back = [], ride = null, against = 0, saidAt = -9, hops = [], dim = 1, step3 = null, hint2 = 0, step2 = false, night0 = false;
    const at = (id) => { const a = who(id); return a ? [(a.c + 0.5) * 8, (a.r + 1) * 16] : [0, 0]; }, put2 = (id, [c, r]) => { const a = who(id); if (a) { a.c = c; a.r = r; a.gone = false; a.route = null; a.moving = false; } };
    const plink = (k = 0) => { tone('triangle', 1480 - k * 260, 1470 - k * 260, 0.5, 0.16); tone('sine', 2960, 2940, 0.16, 0.05); }, clunk = (k) => { tone('sine', 210, 120, 0.18, 0.2 * k); tone('square', 740, 300, 0.05, 0.03 * k); }, thud = () => { tone('sine', 150, 70, 0.14, 0.2); tone('square', 320, 120, 0.04, 0.03); };
    const knock = (x, k) => { wv += (x < tx ? 1 : -1) * k; clunk(Math.min(1, k)); };

    // ── the tin. It answers every quack, and it never opens. After enough of them two letters let go
    function tin(dt) {
      const h = env.harold, F = fl(); if (!h || F.camp) return;
      wv += (-90 * wob - 7 * wv) * dt; wob += wv * dt;
      const a = Math.atan2((h.y - ty) * GR, h.x - tx), far = dist(h.x, h.y, tx, ty);
      if (lastA !== null && far < 260) { let q = a - lastA; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; swept += Math.abs(q) < 0.6 ? q : 0; } lastA = a; if (T - sweptAt > 7) { sweptAt = T; swept *= 0.3; }
      const loose = T0.filter((t) => t.at === 'down');
      for (const q of env.quacks) {
        if (far > 420) continue; quacks++; const near = far < 125; knock(h.x, near ? 1.5 : far > 160 ? 0.35 : 0.9);
        // (his own cutaway: every way of trying is one line)
        if (loosens < 0) { const kind = quacks === 1 ? 'first' : h.y < ty - 16 && !tried.has('behind') ? 'behind' : far > 160 ? 'far' : near ? 'close' : null; if (kind && !tried.has(kind)) { tried.add(kind); set('tin-' + kind); }
          if (Math.abs(swept) > 5.2 && quacks > 2) { set('tin-round'); loosens = T + 1.1; } else if (tried.size >= 4 || quacks >= 6) loosens = T + 1.1;
          if (quacks === 3 && !bird) { bird = { t: T, from: [bx - 30, by - 60], to: [tx + 190, ty - 190] }; tone('triangle', 900, 1500, 0.12, 0.04); tone('triangle', 1100, 1700, 0.12, 0.04, 0.16); } }
        // the ones in the grass go back up, one a quack, the nearest first
        else if (loose.length && F.aches) { const t = loose.reduce((m, o) => (dist(h.x, h.y, o.x, o.y) < dist(h.x, h.y, m.x, m.y) ? o : m)); if (dist(h.x, h.y, t.x, t.y) < 120) { t.at = 'up'; t.u = 0; t.l.rest = false; tone('triangle', 420, 1250, 0.3, 0.1); } }
      }
      if (loosens > 0 && T > loosens) { const t = T0[T0[0].at === 'on' ? 0 : 1]; if (t.at === 'on' && !F.aches) { t.at = 'fall'; t.u = 0; t.side = h.x < tx ? -1 : 1; { const i = T0.indexOf(t), x = tx + t.side * (i ? 40 : 84); t.low = 17 + i * 7; while (dist(h.x, h.y, x, ty + 9 + t.low) < 62 && t.low < 90) t.low += 6; } set('plink'); plink(t === T0[0] ? 0 : 1); wv += 0.5; loosens = t === T0[0] ? T + 0.9 : 1e9; } }
      T0.forEach((t, i) => {
        if (t.at === 'fall') { t.u += dt / 0.62; const e = Math.min(1, t.u); const to = tx + t.side * (i ? 40 : 84); t.x = tx + t.sx + (to - tx - t.sx) * e; t.y = ty + 9 + e * t.low; t.z = (1 - e) * 40 + 46 * Math.sin(Math.PI * e); if (e >= 1) { t.at = 'down'; t.z = 0; thud(); env.stale = true; } }
        if (t.at === 'up') { t.u += dt / 0.5; if (t.u >= 1) { t.at = 'on'; clunk(0.8); env.stale = true; } }
      });
      // it hurts as long as it says so: he walks as if it did
      if (F.aches && !F.better && was) { const s = st().h; s.c = was[0] + (s.c - was[0]) * 0.45; s.r = was[1] + (s.r - was[1]) * 0.45; }
      if (F.aches && !F.better && T0.every((t) => t.at === 'on')) set('better');
      was = [st().h.c, st().h.r];
    }

    // ── the camp: put there while a card covers the picture. The letters hop up on the wire, and then nothing helps any more
    function camp(dt) {
      const F = fl(), h = env.harold; if (F.dinner && !F.camp) { F.camp = true; st().h.c = d.camp[0]; st().h.r = d.camp[1]; for (const [id, c, r] of d.heap) put2(id, [c, r]); return; }
      // (the box of letters lies under the wire: a quack near it sends the next two up. What they'll say one sees coming)
      if (F.hang && !F.hung) { gap -= dt; for (const q of env.quacks) if (dist(q.x, q.y, sx, sy + 34) < REACH) due = Math.min(8, due + 2); const k = H0.filter((o) => o.up).length; if (k < due && gap < 0) { H0[k].up = 0.001; gap = 0.22; if (k === 3) set('half'); } }
      for (const o of H0) { if (o.up && o.up < 1) { o.up = Math.min(1, o.up + dt / 0.42); if (o.up === 1) { tone('triangle', 262 * 2 ** ([0, 2, 4, 7, 4, 2, 0, -5][o.l.j] / 12), 262, 0.3, 0.12); o.v = 0.9; env.stale = true; } } o.v += (-46 * o.sway - 3.4 * o.v) * dt; o.sway += o.v * dt; }
      if (F.hang && !F.hung && H0.every((o) => o.up === 1)) { set('hung'); dim = 0; tone('sine', 170, 60, 0.7, 0.2); hint2 = T + 16; }
      if (F.hung && !F.night && h) {
        for (const q of env.quacks) { const on = dist(q.x, q.y, sx, sy); if (on < REACH) { for (const o of H0) o.v += (sx + o.sx > q.x ? 1 : -1) * (tries ? 1.4 : 3); if (!tries) { kick = 0.32; tone('triangle', 190, 420, 0.13, 0.14); tone('triangle', 380, 240, 0.12, 0.08, 0.11); } tries++; set(tries === 1 ? 'no-1' : 'no-2'); } }
        if (kick > 0) { kick -= dt; st().h.r += 9 * dt; st().h.c -= (sx > h.x ? 1 : -1) * 16 * dt; }
        // the log goes where he pushes it, only not to the fire
        const far = dist(h.x, h.y, ...log); if (far < 40 && h.moving) { const u = (log[0] - h.x) / (far || 1), v = ((log[1] - h.y) * GR) / (far || 1); log[0] += u * 150 * dt; log[1] += (v * 150 * dt) / GR; }
        const hot = dist(...log, fx, fy); if (hot < 84) { const u = (log[0] - fx) / (hot || 1), v = ((log[1] - fy) * GR) / (hot || 1); step3 = { u, v, t: 0.45 }; if (!F['no-log']) tries++; set('no-log'); tone('triangle', 190, 420, 0.13, 0.12); }
        if (step3) { step3.t -= dt; log[0] += step3.u * 190 * dt; log[1] += (step3.v * 190 * dt) / GR; if (step3.t < 0) step3 = null; }
        log[0] = clamp(log[0], fx - 190, fx + 210); log[1] = clamp(log[1], fy - 46, fy + 92);
        if ((tries >= 3 && !night0) || T > hint2) { night0 = true; set('enough'); }
      }
    }

    // ── the night: the player is each of the four in turn, and takes one letter for a reason that is no use to anybody
    const left = () => H0.filter((o) => !o.by).map((o) => o.l.ch).join('');
    function next(k) { turn = k; const id = TURN[k]; if (!id) { st().play = null; night = T + 1; return; } st().play = last = id; presses = st().press || 0; mutter(ASKS[id], id, 5); if (id === 'bug') tone('triangle', 500, 900, 0.1, 0.08); }
    function home(id) { const q = d.heap.find((e) => e[0] === id), a = who(id); if (q && a) room.fire({ do: 'walk', who: id, to: [[q[1], q[2]]], speed: 16 }); }
    function thieves(dt) {
      const F = fl(); if (!F.up || F.help) return; 
      // first the sign alone, whole, and Harold asleep beside it; then somebody gets up
      if (turn < 0) { if (wait < 0) { wait = T + 2.4; for (const [id, c, r] of d.heap) put2(id, [c, r]); st().h.c = d.bed[0]; st().h.r = d.bed[1]; } if (T > wait) next(0); return; }
      const id = st().play; if (!id) { if (night > 0 && T > night) { night = -1; const w = left(); if (w !== 'HELP') { set('odd');
        // a word that says nothing: whoever has the wrong one of two gets up again, and his letter is back on its hook
        const o = H0[1].by ? H0[1] : H0[2]; back = TURN.indexOf(o.by); const b = o.by; o.by = null; o.v = 1.2; plink(1); env.stale = true; mutter(b === 'mishka' ? 'hm. ' + w.toLowerCase() + '. that\'s nothing.' : w.toLowerCase() + '?', b, 3); wrong = o; st().play = b; turn = back; presses = st().press || 0; } } return; }
      const [x, y] = at(id); pick = null; let best = 52; if (Math.abs(y - sy) < 74) for (const o of H0) { if (o.by) continue; const q = Math.abs(sx + o.sx - x); if (q < best) { best = q; pick = o; } }
      if ((st().press || 0) === presses) return; presses = st().press;
      if (!pick) { mutter(ASKS[id], id, 4); return; }
      if (pick.l.ch !== WANT[id]) { pick.v += 1.4; mutter(NOT[id][pick.l.ch], id, 3); clunk(0.5); return; }
      if (pick === wrong) { pick.v += 1.4; mutter(id === 'mishka' ? 'hm. not that one again.' : 'no!', id, 3); return; }
      pick.by = id; wrong = null; pick.l.rest = false; env.stale = true; mutter(HAS[id], id, 2.2); tone('triangle', 700, 1100, 0.12, 0.12); if (id === 'malifex') tone('sawtooth', 5200, 4200, 0.35, 0.012); home(id); pick = null;
      const n = H0.filter((o) => o.by).length; if (n === 4) { st().play = null; turn = 4; night = T + 1.6; } else later = T + 1.5, st().play = null, turn = TURN.findIndex((q, i) => !H0.some((o) => o.by === q) && i >= 0);
    }
    let wrong = null, later = -1;

    // ── the morning: somebody says the word, and his feet go
    const road = d.road.map(([c, r]) => [c, r]), [q0, qr, qs, qn] = d.queue, crowd = Array.from({ length: qn }, (_, i) => ({ i, x: (q0 + i * qs + (i === qn - 1 ? 5 : 0) + (hash(i, 1, 7) - 0.5) * 1.2) * 8, y: (qr + (hash(i, 2, 7) - 0.5) * 1.4) * 16, z: 0, v: 0, hat: 0, last: i === qn - 1 }));
    function feet(dt) {
      const F = fl(), s = st(), h = env.harold; if (!F.ride) return;
      for (const p of crowd) { p.v -= 260 * dt; p.z = Math.max(0, p.z + p.v * dt); if (!p.z) p.v = 0; for (const q of env.quacks) if (dist(q.x, q.y, p.x, p.y) < 130) p.v = 80 + 30 * hash(p.i, 4, 7); }
      if (!ride) { ride = { k: 0, t: T, said: 0 }; for (const [id, dr, v] of [['sid', 1.6, 8.4], ['malifex', -1.2, 9.2], ['mishka', 2.6, 8], ['bug', -2.4, 10]]) room.fire({ do: 'walk', who: id, to: road.map(([c, r], i) => [c - 6 - (id === 'malifex' ? 12 : 4 * Math.abs(dr)), r + dr * (i ? 0.7 : 0.4)]), speed: v }); }
      if (F.last) { s.lead = null; return; }
      const to = road[ride.k]; if (!to) { s.lead = [0.001, 0]; if (!ride.end) { ride.end = T; } } else { const dx = to[0] - s.h.c, dy = to[1] - s.h.r, far = Math.hypot(dx, dy * 2); if (far < 1) ride.k++; else s.lead = [(dx / far) * 0.42, ((dy * 2) / far) * 0.42]; }
      const age = T - ride.t, SAID = [[0.5, 'where are we going?', 'harold'], [2.3, 'good morning!', 'sid'], [4.2, 'i don\'t know him!', 'harold'], [6, 'hm-hm-hmm.', 'mishka']];
      if (ride.said < SAID.length && age > SAID[ride.said][0]) { const q = SAID[ride.said++]; say(q[1], q[2], 1.9); saidAt = T; }
      // (whoever pulls the other way gets an answer)
      const w = s.wish || [0, 0]; if (s.lead && w[0] * s.lead[0] + w[1] * s.lead[1] < 0.1 && Math.hypot(...w) > 0.3 && (T - saidAt > 1.4 || !against)) { saidAt = T; say(AGAINST[against++ % AGAINST.length], 'harold', 1.5); }
      if (ride.end && T > ride.end + 1.1 && !ride.turned) { ride.turned = true; ride.at = T; for (const p of crowd) if (!p.last) p.v = 70 + 20 * hash(p.i, 5, 7); say('help?', 'sid', 0.01); asks = T; tone('triangle', 330, 392, 0.4, 0.1); road.push([q0 + 10, qr + 3]); say('oh no.', 'harold', 1.8); }
      if (ride.turned && T > ride.at + 2.6) set('last');
    }
    let asks = -99;

    // ── drawing
    const big = (put, l, x, y, a, inks = INK, s = l.size) => { for (const [ox, oy] of [[-3, 1], [3, 1], [0, -2], [0, 5], [-2, 4], [2, 4]]) put.at(l.ch, P.ink, x + ox, y + oy, s, a); for (let z = -4; z < 0; z += 1.5) put.at(l.ch, inks[0], x, y - z, s, a); put.at(l.ch, inks[1], x, y, s, a); };
    function drawTin(put) {
      const { w, h, rim, metal: M } = TIN, off = (z) => wob * z * 0.9, wide = (k) => w * Math.sqrt(Math.max(0, 1 - (k / rim) ** 2));
      for (let k = -rim; k <= rim; k += 2) put.block(P.ink, tx - wide(k) - 3 + 6, ty - rim + k + 4, wide(k) * 2 + 6, 3);
      for (let z = 0; z < h; z += 2) { const y = ty - z; put.block(P.ink, tx - w - 2 + off(z), y - 2, w * 2 + 4, 2.5); for (let i = -7; i <= 7; i++) { const u = i / 7.5; put.block(M[clamp(Math.round(3 + 6 * (1 - Math.abs(u + 0.35))), 1, 10)], tx + u * w - 4.2 + off(z), y - 2 + 0, 8.6, 2.5); } }
      for (let k = 0; k <= rim; k += 2) { const q = wide(k); put.block(M[3], tx - q, ty + k - 2, q * 2, 2.5); }
      for (let z = 15; z < 59; z += 2) put.block(z < 18 || z > 55 ? TIN.edge : TIN.label, tx - w + off(z), ty - z - 2, w * 2, 2.5);
      for (let k = -rim; k <= rim; k += 2) { const q = wide(k); put.block(M[k < -rim + 3 || k > rim - 3 ? 10 : 7], tx - q + off(h), ty - h + k - 1, q * 2, 2.5); if (q > 12) put.block(M[5], tx - q + 7 + off(h), ty - h + k - 1, q * 2 - 14, 2.5); }
      // (the pull tab, on the far side of the lid. It has been there the whole time)
      put('o', M[11], tx + 20 + off(h), ty - h - 11, 17); put('-', M[9], tx + 12 + off(h), ty - h - 8, 17);
      for (const t of T0) if (t.at === 'on' || t.at === 'up') { const e = t.at === 'on' ? 1 : t.u, X = tx + t.sx + off(37), Y = ty - 37, x = e < 1 ? t.x + (X - t.x) * e : X, y = e < 1 ? t.y + (Y - t.y) * e - 40 * Math.sin(Math.PI * e) : Y; put.at(t.l.ch, P.ink, x + 1.5, y + 2, t.l.size, 0); put.at(t.l.ch, P.beige, x, y, t.l.size, 0); }
    }
    function person(put, p) {
      const x = p.x, y = p.y - p.z, n = p.last ? 0.86 : 1; put.block(P.ink, x - 10, p.y - 2, 24, 4);
      put('A', P.ink, x + 1, y - 13 * n + 2, 40 * n); put('A', FIG[2 + (p.i % 2)], x, y - 13 * n, 38 * n); put('o', P.ink, x + 1, y - 33 * n + 1, 32 * n); put('o', FIG[4], x, y - 33 * n, 29 * n);
      if (!p.last) { if (p.i % 3 === 0) { put('_', FIG[1], x, y - 45 - p.z * 0.7, 26); put('n', FIG[1], x, y - 45 - p.z * 0.7, 20); } if (!p.man) { const B = String(p.i + 1), w = 6 + B.length * 7; put.block(P.ink, x + 6, y - 18, w + 3, 17); put.block(TIN.label, x + 7, y - 17, w, 14); [...B].forEach((c, i) => put(c, P.beige, x + 13 + i * 7 - (B.length > 1 ? 1 : 0), y - 10, 17)); } }   // (their numbers, torn from the label)
      if (T - asks < 1.7 && !p.last && T - asks > p.i * 0.06) [...'help?'].forEach((c, i) => put(c, P.beige, x + (i - 2) * 8, y - 62 - (p.i % 2) * 14, 16));
    }

    return { grass: true,
      solid: (c, r) => { const x = (c + 0.5) * 8 - tx, y = (r + 1) * 16 - ty; return (x / (TIN.w + 12)) ** 2 + (y / 17) ** 2 < 1; },
      lay() {
        const F = fl();
        for (const t of T0) { const on = t.at === 'on'; t.l.x = on ? tx + t.sx : t.x; t.l.y = on ? ty - 37 : t.y; t.l.ang = 0; t.l.rest = on || t.at === 'down'; }
        for (const o of H0) { o.l.x = o.by ? -900 : sx + o.sx; o.l.y = sy - WIRE + 26; o.l.ang = 0; o.l.rest = !!F.hung && !o.by; }
      },
      step(dt) {
        T += dt; const F = fl(); if (F.leave) { st().lamps = []; if (!st().exit && !st().h.gone) { st().lead = null; st().exit = (place.exits || [])[0]; } return; }
        if (F.morning && !step2) { step2 = true; st().lead = null; for (const [id, c, r] of d.heap) put2(id, [c, r]); st().play = null; st().h.c = d.camp[0]; st().h.r = d.camp[1]; }
        { const q = who('sid'); if (q) q.pose = 'sit'; }   // (hanging, he brings his branch along)
        dim += ((F.morning ? 0.6 : F.hung ? 0 : 1) - dim) * Math.min(1, dt * 1.6);
        // the fire lights the camp; at night only whoever is up has a small light
        { const p = st().play || (F.up && !F.morning && last) || null, [x, y] = p ? at(p) : [0, 0]; st().lamps = p ? [{ x, y: y - 24, rad: 135, k: 0.9 }] : F.camp && !F.night && dim > 0.1 ? [{ x: fx, y: fy - 14, rad: 170, k: 0.75 * dim }] : []; }
        if (F.up && !F.morning) st().lead = st().play ? null : [0, 0];   // (he is asleep)
        // whoever is steered can walk out too, and what is said keeps off the people in the queue
        if (st().play && !st().exit) { const [x, y] = at(st().play), e = (place.exits || [])[1]; if (e && x < e.cells[2] * 8 - 4 && y < e.cells[3] * 16) { st().play = null; st().exit = e; } }
        const who3 = st().play, [ax, ay] = who3 ? at(who3) : [0, 0], au = who3 === 'malifex' ? 118 : who3 === 'bug' ? 58 : 80;   // (the arrow over whoever is steered)
        st().clear = [[sx - 74, sy - 132, sx + 74, sy - 98], ...(who3 ? [[ax - 14, ay - au - 16, ax + 14, ay - au + 18]] : []), ...(F.morning ? [...crowd.map((p) => [p.x - 12, p.y - 62, p.x + (p.last ? 12 : 26), p.y]), ...(ride ? [] : [[(d.camp[0] + 7) * 8 - 12, d.camp[1] * 16 - 44, (d.camp[0] + 7) * 8 + 12, (d.camp[1] + 1.1) * 16]])] : [])];
        tin(dt); camp(dt); if (later > 0 && T > later) { later = -1; next(turn); } else if (later < 0) thieves(dt); feet(dt);
        if (F.up && !F.morning) env.st.look = [d.sign[0], d.sign[1] - (env.low ? 0.7 : 2)]; else if (F.lookup && !F.seen) env.st.whole = [sx - 112, sy - 78, sx + 0, sy - 28];
        else if (F.hang && !F.up && env.harold && Math.abs(env.harold.x - sx) < 170) { env.st.look = [d.sign[0], d.sign[1] - (env.low ? 0.7 : 2)]; env.st.whole = [sx - 118, sy - 132, sx + 118, sy - 26]; }
        if (st().play && env.harold) env.harold = { ...env.harold };
      },
      stand(add) {
        const F = fl(), dark = F.night && !F.morning, WD = dark ? DARK.slice(0, 2) : WOOD, LG = dark ? DARK.slice(1) : LOG; if (!F.camp) add(ty, drawTin);
        for (const t of T0) if (t.at === 'fall' || t.at === 'down') add(t.y, (put) => { if (t.at === 'down') for (let i = 0; i < 12; i++) { const g = (i / 12) * TAU + T * 0.3; put('.', P.beige, t.x + Math.cos(g) * 27, t.y - 4 + (Math.sin(g) * 27) / GR, 16); } big(put, t.l, t.x, t.y - t.z - 8, t.at === 'down' ? (t === T0[0] ? -0.24 : 0.3) : t.u * 5); });
        if (bird) { const u = clamp((T - bird.t) / 2.6, 0, 1), e = u * u * (3 - 2 * u), x = bird.from[0] + (bird.to[0] - bird.from[0]) * e, y = bird.from[1] + (bird.to[1] - bird.from[1]) * e - 60 * Math.sin(Math.PI * e); add(1e5, (put) => { put(u < 1 && Math.floor(T * 5) % 2 ? '^' : 'v', P.ink, x + 1, y + 2, 26); put(u < 1 && Math.floor(T * 5) % 2 ? '^' : 'v', P.beige, x, y, 24); }); }
        if (!F.camp) return;
        if (st().play) { const [x, y] = at(st().play), up = st().play === 'malifex' ? 118 : st().play === 'bug' ? 58 : 80, b = 3 * Math.sin(T * 3); add(1e5, (put) => { put('v', P.ink, x + 1, y - up + b + 2, 34); put('v', P.beige, x, y - up + b, 31); }); }
        // the sign: two posts, what is painted on the board, and the eight that hang
        add(sy, (put) => {
          for (const s of [-1, 1]) for (let z = 0; z < 128; z += 11) { put.block(P.ink, sx + s * 122 - 6, sy - z - 11, 13, 12); put('H', WD[1], sx + s * 122, sy - z - 6, 15); }
          put.block(P.ink, sx - 74, sy - 132, 148, 34); put.block(WD[0], sx - 71, sy - 129, 142, 28); [...'WE ARE'].forEach((c, i) => { if (c !== ' ') put(c, P.beige, sx + (i - 2.5) * 21, sy - 115, 32); });
          const n = H0.filter((o) => o.up && !o.by).length, sag = (x) => (6 + n * 1.2) * (1 - (x / 122) ** 2); for (let x = -118; x <= 118; x += 7) put('-', WD[1], sx + x, sy - WIRE - 10 + sag(x), 14);
          for (const o of H0) { if (!o.up || o.by) { if (F.hung) put('?', WD[1], sx + o.sx, sy - WIRE - 4 + sag(o.sx), 13); continue; } const e = o.up, y = sy - WIRE + 18 + sag(o.sx) + (1 - e) * 60 - 46 * Math.sin(Math.PI * e) * (e < 1 ? 1 : 0); big(put, o.l, sx + o.sx + o.sway * 16, y, o.sway * 0.5); }
          if (pick) for (let i = 0; i < 12; i++) { const g = (i / 12) * TAU + T * 0.4; put('.', P.beige, sx + pick.sx + Math.cos(g) * 24, sy - WIRE + 18 + Math.sin(g) * 27, 16); }
        });
        if (F.hang && !F.hung) add(sy + 34, (put) => {
          put.block(P.ink, sx - 47, sy + 10, 94, 28); put.block(LG[0], sx - 44, sy + 13, 88, 22); for (let i = 0; i < 9; i++) put('=', WD[0], sx - 40 + i * 10, sy + 30, 16);
          H0.forEach((o, i) => { if (!o.up) put.at(o.l.ch, i % 2 ? P.beige : LG[1], sx - 35 + i * 10, sy + 13 - (i % 3) * 3, 24, (hash(i, 1, 13) - 0.5) * 1.4); });
          for (let i = 0; i < 16; i++) { const g = (i / 16) * TAU + T * 0.2; put('.', P.beige, sx + Math.cos(g) * 66, sy + 22 + (Math.sin(g) * 66) / GR, 16); }
        });
        // the fire that is mostly smoke. Under HELPLESS it goes out
        add(fy, (put) => {
          for (let i = 0; i < 11; i++) { const g = (i / 11) * TAU; put('o', P.ink, fx + Math.cos(g) * 42 + 1, fy + Math.sin(g) * 13 + 2, 24); put('o', LG[1], fx + Math.cos(g) * 42, fy + Math.sin(g) * 13, 22); }
          for (const [ox, oy, c] of [[-26, 0, '='], [-12, -3, '='], [3, 2, '='], [17, -2, '='], [28, 1, '=']]) put(c, LG[1], fx + ox, fy + oy - 4, 26);
          for (let i = 0; i < 20; i++) { const u = (T * (0.16 + 0.07 * hash(i, 1, 9)) + hash(i, 2, 9)) % 1, x = fx + (hash(i, 3, 9) - 0.5) * 26 + 34 * u * u + 5 * Math.sin(T * 0.8 + i), y = fy - 8 - 120 * u; if (hash(i, 5, 9) < 0.35 + 0.65 * Math.max(0.3, dim)) put('o0O~'[i % 4], SMOKE[clamp(Math.round(6 * (1 - u)), 0, 7)], x, y, 13 + 12 * u); }
          for (let i = 0; i < 12; i++) { if (hash(i, 6, 9) > dim) continue; const u = (T * (0.9 + hash(i, 7, 9)) + hash(i, 8, 9)) % 1; put('^*%'[i % 3], u < 0.4 ? P.beige : u < 0.7 ? P.red : P.redDim, fx + (hash(i, 9, 9) - 0.5) * 40 * (1 - u * 0.6), fy - 8 - 44 * u, 26 - 8 * u); }
        });
        if (!F.morning) add(log[1], (put) => { put.block(P.ink, log[0] - 31, log[1] - 21, 64, 24); put.block(LG[0], log[0] - 29, log[1] - 18, 56, 17); for (let i = -2; i <= 2; i++) put('=', LG[1], log[0] + i * 11 - 2, log[1] - 10, 24); put('O', P.ink, log[0] + 27, log[1] - 9, 30); put('@', LG[1], log[0] + 27, log[1] - 10, 25); });
        // Mishka's cushion, under him wherever he is
        { const m = who('mishka'); if (m && !m.gone) { const [x, y] = at('mishka'); add(y - 0.5, (put) => { put.block(P.ink, x - 27, y - 5, 54, 11); [...'(=====)'].forEach((c, i) => put(c, col(['ink', 'red', 0.62]), x + (i - 3) * 8, y, 18)); }); } }
        // asleep: everybody the player isn't
        if (F.up && !F.help) for (const id of ['harold', ...TURN]) { if (id === st().play) continue; const [x, y] = id === 'harold' ? [env.harold.x, env.harold.y] : at(id), u = (T * 0.32 + hash(id.length, 1, 3)) % 1; add(1e5, (put) => put('z', SMOKE[clamp(Math.round(7 * (1 - u)), 1, 7)], x + 14 + 9 * u, y - 38 - 26 * u, 14 + 8 * u)); }
        if (F.morning) { for (const p of crowd) add(p.y, (put) => person(put, p)); if (F.morning) { const m = { i: 0, man: true, x: (d.camp[0] + 7) * 8, y: (d.camp[1] + 1.1) * 16, z: 0 }; if (!ride) add(m.y, (put) => person(put, m)); } }
      },
      get tell() { return { T: +T.toFixed(1), quacks, tried: [...tried], turn, left: left(), play: st().play || null, flags: Object.keys(fl()).join(' '), ride: ride && ride.k }; },
    };
  };
})();
