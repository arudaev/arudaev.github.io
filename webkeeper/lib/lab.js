// lab.js – the lab: everything that is not the game, in one list to choose from (index.html, ?lab). A place of the new kind
// (`fresh`, lib/world.js) has the near camera and what came with it; the twelve older ones are test benches for puzzles.
//   WK_LAB.PLACES · find(name) → one of them, or null · config(place) → what lib/world.js needs · list(el) → the page to choose on
(function () {
  const fresh = (areas, at) => ({ areas, straight: at, fresh: true, alive: true, bare: true });
  // (every one opens straight, and its way out is the list)
  const PLACES = [
    { id: 'fair', name: 'the offline fair', what: 'turn NO round, ride along', cfg: fresh(['new-1'], [70, 39]) },
    { id: 'noon', name: 'opens at', what: 'turn two plates, open up', cfg: fresh(['new-4'], [69, 34]) },
    { id: 'market', name: 'click here', what: 'follow the pointers, move HERE', cfg: fresh(['market-1', 'market-2', 'market-3', 'market-4', 'market-5'], [16, 23]) },
    { id: 'ice', name: 'the frozen page', what: 'cut the ice, float off', cfg: fresh(['new-3'], [54, 22]) },
    { id: 'keeper', name: 'test 1: keeper', what: 'a couch, a fire, a badge', cfg: fresh(['open-1'], [14, 31.5]) },
    { id: 'back-soon', name: 'test 2: back soon', what: 'a ladle nobody can drop', cfg: fresh(['open-2'], [31, 11]) },
    { id: 'help', name: 'test 3: help', what: 'a tin, a sign, thieves', cfg: fresh(['open-3'], [14, 33]) },
    ...['every puzzle, side by side', 'carry L A M P past Bug', 'push letters cell by cell', 'streams that sort the letters', 'edit lines with Malifex', 'currents and belts keep time', 'one room, every page\'s colours', 'climb storeys, drop letters', 'hold A, choose a ring', 'carry letters between two pages', 'give the UNIClones their orders', 'walls that scroll, a tide'].map((what, k) => ({ id: String(k + 1), name: 'puzzles ' + (k + 1), what })),
    { id: 'meadow', name: 'the other meadow', what: 'put away; THREE makes the tree', cfg: fresh(['0.2-home'], [35, 34.5]) },
  ];
  const BENCH = ['lab', 'lab-2', 'lab-3', 'lab-4', 'lab-5', 'lab-6', 'lab-7', 'lab-8', 'lab-9', 'lab-10', 'lab-11', 'lab-12'];
  const find = (id) => PLACES.find((p) => p.id === id) || null;
  const config = (p) => ({ lab: true, ...(p.cfg || { areas: BENCH.slice(+p.id - 1) }) });
  const KEPT = 'wk-lab', kept = (v) => { try { if (v === undefined) return sessionStorage.getItem(KEPT); sessionStorage.setItem(KEPT, v); } catch (e) { /* private window */ } return null; };
  function list(el) {
    const c = document.getElementById('c'); if (c) c.style.display = 'none';
    const to = (id) => { const u = new URLSearchParams(location.search); u.delete('lab'); u.delete('landing'); if (id) u.set('lab', id); return location.pathname + (u.size || [...u].length ? '?' + u : ''); };
    const box = document.createElement('main'), inner = document.createElement('div'), rows = []; box.id = 'lab'; box.append(inner);
    const say = document.createElement('p'); say.textContent = 'the lab. nothing here is the game.'; inner.append(say);
    const row = (id, name, what) => { const a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span'); a.href = to(id); b.textContent = name; s.textContent = what; a.append(b, s); a.onclick = () => kept(id); a.onmouseenter = () => a.focus({ preventScroll: true }); inner.append(a); rows.push([id, a]); };
    PLACES.forEach((p) => { if (p.id === '1' || p.id === 'meadow') inner.append(document.createElement('hr')); row(p.id, p.name, p.what); });
    inner.append(document.createElement('hr')); row('', 'back to the meadow', 'the game');
    el.append(box);
    const was = kept(), at = rows.findIndex(([id]) => id === was); rows[Math.max(0, at)][1].focus();
    // (the Space or Enter that chose it in the menu may still be held)
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(), i = Math.max(0, rows.findIndex(([, a]) => a === document.activeElement)), go = (n) => { e.preventDefault(); rows[(n + rows.length) % rows.length][1].focus(); };
      if (k === 'arrowdown' || k === 's') go(i + 1); else if (k === 'arrowup' || k === 'w') go(i - 1);
      else if (k === ' ' || k === 'enter' || k === 'j') { e.preventDefault(); if (!e.repeat) rows[i][1].click(); }
      else if (k === 'escape' && !e.repeat) rows[rows.length - 1][1].click();
    });
  }
  // the line in every place that says how one gets back: Esc, or a tap on it
  function back() {
    const a = document.createElement('a'), u = new URLSearchParams(location.search), touch = matchMedia('(hover: none)').matches; u.delete('landing'); u.set('lab', '');
    a.id = 'lab-back'; a.href = '?' + u.toString().replace(/=(&|$)/g, '$1'); a.textContent = touch ? '[ back to the list ]' : 'esc: back to the list'; a.tabIndex = -1; document.body.append(a);
  }
  window.WK_LAB = { PLACES, find, config, list, back };
})();
