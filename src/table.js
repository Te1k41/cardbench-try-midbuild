// "Play": a table with piles, dice, counters and a hand per player. Positions are in mm, from the middle of a piece.
const Table = App.views.table = {
  sel: null, z: 1.6, ox: 0, oy: 0, peek: false, side: 'dice', rolling: false, placed: false,
  reset() { Object.assign(Table, { sel: null, peek: false, rolling: false, placed: false }); },
  get t() { return App.game.table; },
  get item() { return Table.t.items.find((i) => i.id === Table.sel); },
  piece: (id) => App.game.pieces.find((p) => p.id === id),
  die: (id) => App.game.dice.find((d) => d.id === id),
  row: (c) => Table.piece(c.p)?.rows.find((r) => r.id === c.r),
  change(fn, key) { App.change(fn, 'table', key); },

  // Everything ready to start: decks shuffled face down, boards in the middle, dice beside them.
  fresh(players = [{ name: 'Player 1', hand: [] }, { name: 'Player 2', hand: [] }]) {
    const g = App.game, items = [], cards = (p) => p.rows.flatMap((r) => Array.from({ length: r.n }, () => ({ p: p.id, r: r.id, up: p.kind !== 'card' })));
    const boards = g.pieces.filter((p) => p.kind === 'board'), rest = g.pieces.filter((p) => p.kind !== 'board');
    let y = 0, bottom = 0;
    for (const p of boards) for (const c of cards(p)) { items.push({ id: C.uid(), t: 'stack', x: 0, y: y + p.h / 2, rot: 0, lock: true, cards: [c] }); y += p.h + 8; bottom = y; }
    const total = rest.reduce((a, p) => a + p.w + 14, -14);
    let x = -total / 2;
    const tall = Math.max(0, ...rest.map((p) => p.h));
    for (const p of rest) { const c = cards(p); if (c.length) items.push({ id: C.uid(), t: 'stack', x: x + p.w / 2, y: bottom + tall / 2, rot: 0, cards: p.kind === 'token' ? c : C.shuffle(c) }); x += p.w + 14; }
    const dice = g.dice.flatMap((d) => Array.from({ length: d.n }, () => d));
    dice.forEach((d, i) => items.push({ id: C.uid(), t: 'die', d: d.id, f: Math.floor(C.random() * d.faces.length), x: (i % 10 - (Math.min(10, dice.length) - 1) / 2) * 24, y: bottom + tall + 24 + Math.floor(i / 10) * 24, rot: 0 }));
    return { items, players: players.map((p) => ({ name: p.name, hand: [] })), seat: 0, log: [] };
  },
  // Cards or dice deleted in the editor also leave the table.
  tidy() {
    const t = Table.t, ok = (c) => Table.row(c);
    t.players.forEach((p) => { p.hand = p.hand.filter(ok); });
    t.items.forEach((i) => { if (i.t === 'stack') i.cards = i.cards.filter(ok); if (i.t === 'die') { const d = Table.die(i.d); if (d) i.f = Math.min(i.f, d.faces.length - 1); else i.gone = true; } });
    t.items = t.items.filter((i) => !i.gone && (i.t !== 'stack' || i.cards.length));
    if (t.seat >= t.players.length) t.seat = 0;
  },
  show(v) {
    if (!App.game.table) { App.game.table = Table.fresh(); App.touch(); }
    Table.tidy();
    v.innerHTML = `<section class="felt" id="felt"><div id="world"></div><div class="tools" id="tools"></div><div class="zoom"><button data-t="zout" aria-label="Zoom out">−</button><button data-t="fit">Fit</button><button data-t="zin" aria-label="Zoom in">+</button></div></section>
      <aside class="right play"><button class="main wide" data-t="rollall">${ico('die')} Roll the dice</button><div id="result" role="status"></div>
      <div class="row"><button data-t="counter">Add counter</button><button data-t="add">Add piece or die…</button></div>
      <details id="rules" ${Table.rulesOpen ? 'open' : ''}><summary>Rules</summary><textarea id="rulestext" rows="14" placeholder="Write the rules here, so everyone at the table can read them.">${esc(App.game.rules)}</textarea></details>
      <h2>What happened</h2><ol id="log"></ol>
      <div class="row"><button data-t="savesetup" title="Start every game with the table as it is now">Keep as start position</button><button data-t="restart" class="danger">Start again</button></div></aside>
      <section class="hand" id="hand"></section>`;
    v.onclick = Table.click; v.onchange = null;
    v.oninput = (e) => {
      if (e.target.id === 'rulestext') App.change(() => { App.game.rules = e.target.value; }, 'design', 'rules');
      if (e.target.dataset.pname) Table.change(() => { Table.t.players[Table.t.seat].name = e.target.value; }, 'pname');
      if (e.target.dataset.cname) { const i = Table.item; Table.change(() => { i.label = e.target.value; }, 'cname'); $(`[data-item="${i.id}"] span`).textContent = i.label; }
    };
    $('#rules').ontoggle = (e) => { Table.rulesOpen = e.target.open; };
    const f = $('#felt');
    f.onpointerdown = Table.down;
    f.ondblclick = (e) => { const i = Table.byEl(e.target); if (!i) return; if (i.t === 'die') Table.roll([i]); else if (i.t === 'stack') Table.flip(i); };
    f.addEventListener('wheel', (e) => { e.preventDefault(); const r = f.getBoundingClientRect(); Table.zoom(Math.exp(-e.deltaY * 0.0012), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    $('#hand').onpointerdown = Table.handDown;
    if (!Table.placed) { Table.fit(); Table.placed = true; }
    Table.draw();
  },
  byEl: (el) => { const id = el.closest?.('[data-item]')?.dataset.item; return Table.t.items.find((i) => i.id === id); },
  size(i) { if (i.t === 'stack') { const p = Table.piece(i.cards[0].p); return [p.w, p.h]; } return i.t === 'die' ? [19, 19] : [34, 24]; },

  face(c, w) {
    const p = Table.piece(c.p), r = Table.row(c);
    return `<div class="pc ${p.shape}" style="width:${w ?? p.w}px;height:${(w ?? p.w) * p.h / p.w}px;${p.shape === 'rect' ? `border-radius:${p.radius * (w ?? p.w) / p.w}px` : ''}">${R.face(App.game, p, r, c.up ? 'front' : 'back')}</div>`;
  },
  html(i) {
    const on = i.id === Table.sel ? ' on' : '';
    let body, depth = 0;
    if (i.t === 'stack') {
      const n = i.cards.length;
      depth = Math.min(3, Math.ceil((n - 1) / 6)) * 0.6;
      body = Table.face(i.cards.at(-1)) + (n > 1 ? `<div class="grip" style="transform:rotate(${-i.rot}deg)" title="Drag here to move the whole pile">${n}</div>` : '');
    } else if (i.t === 'die') body = `<div class="dc ${i.hold ? 'hold' : ''}">${R.die(App.game, Table.die(i.d), i.f)}</div>`;
    else body = `<div class="ct"><span>${esc(i.label)}</span><div><button data-count="-1" aria-label="Less">−</button><b>${i.value}</b><button data-count="1" aria-label="More">+</button></div></div>`;
    return `<div class="it ${i.t}${on}" data-item="${i.id}" style="${Table.pos(i)};--d:${depth}px">${body}</div>`;
  },
  pos(i) { const [w, h] = Table.size(i); return `transform:translate(${i.x - w / 2}px,${i.y - h / 2}px) rotate(${i.rot}deg);width:${w}px;height:${h}px`; },
  place() { $('#world').style.transform = `translate(${Table.ox}px,${Table.oy}px) scale(${Table.z})`; },
  draw() { $('#world').innerHTML = Table.t.items.map(Table.html).join(''); Table.place(); Table.tools(); Table.hand(); Table.log(); },
  zoom(k, x, y) { const f = $('#felt'); x ??= f.clientWidth / 2; y ??= f.clientHeight / 2; const z = C.clamp(Table.z * k, 0.25, 8); k = z / Table.z; Table.ox = x - (x - Table.ox) * k; Table.oy = y - (y - Table.oy) * k; Table.z = z; Table.place(); },
  fit() {
    const f = $('#felt'), b = [1e9, 1e9, -1e9, -1e9];
    for (const i of Table.t.items) { const [w, h] = Table.size(i), r = i.rot % 180 ? Math.max(w, h) / 2 : 0; b[0] = Math.min(b[0], i.x - (r || w / 2)); b[1] = Math.min(b[1], i.y - (r || h / 2)); b[2] = Math.max(b[2], i.x + (r || w / 2)); b[3] = Math.max(b[3], i.y + (r || h / 2)); }
    if (b[0] > b[2]) b.splice(0, 4, -100, -60, 100, 60);
    Table.z = C.clamp(Math.min((f.clientWidth - 60) / (b[2] - b[0]), (f.clientHeight - 130) / (b[3] - b[1])), 0.25, 2.6);
    Table.ox = f.clientWidth / 2 - (b[0] + b[2]) / 2 * Table.z; Table.oy = (f.clientHeight + 50) / 2 - (b[1] + b[3]) / 2 * Table.z; Table.place();
  },
  say(s) { Table.t.log.unshift(s); Table.t.log.length = Math.min(60, Table.t.log.length); },
  who: () => Table.t.players[Table.t.seat].name || `Player ${Table.t.seat + 1}`,
  name: (c) => (c.up ? Table.row(c).v[Table.piece(c.p).cols[0]] || 'a card' : 'a card'),
  log() { $('#log').innerHTML = Table.t.log.map((l) => `<li>${esc(l)}</li>`).join('') || '<li class="hint">Rolls and draws show up here.</li>'; },

  tools() {
    const i = Table.item, box = $('#tools');
    if (!i) { box.innerHTML = '<span class="hint">Click a pile, a die or a counter to see what you can do with it. Drag the empty table to move around, scroll to zoom.</span>'; return; }
    const b = (t, n, k, more = '') => `<button data-t="${t}" ${more}>${n}${k ? ` <kbd>${k}</kbd>` : ''}</button>`;
    if (i.t === 'stack') {
      const many = i.cards.length > 1, p = Table.piece(i.cards[0].p);
      box.innerHTML = `<b>${esc(p.name)}</b>` + b('draw', many ? 'Draw one' : 'Take in hand', 'D') + b('flip', many ? 'Turn pile over' : 'Turn over', 'F') + (many ? b('open', 'Turn up the top card', 'O') + b('shuffle', 'Shuffle', 'S') + b('deal', 'Deal…') + b('search', 'Look through…') : '') + b('rotate', 'Rotate', 'R') + b('gather', 'Gather all here', '', 'title="Brings back every card of this deck, from the table and from hands"') + b('lock', i.lock ? 'Unlock' : 'Lock in place') + b('remove', 'Remove', 'Del');
    } else if (i.t === 'die') box.innerHTML = `<b>${esc(Table.die(i.d).name)}</b>` + b('roll', 'Roll', 'Space') + b('hold', i.hold ? 'Let go' : 'Hold', 'H', 'title="A held die stays as it is when you roll the dice"') + b('next', 'Next face') + b('remove', 'Remove', 'Del');
    else box.innerHTML = `<label class="inline">Counter<input data-cname="1" value="${esc(i.label)}" size="12"></label>` + b('zero', 'Set to 0') + b('remove', 'Remove', 'Del');
  },
  hand() {
    const t = Table.t, me = t.players[t.seat];
    $('#hand').innerHTML = `<div class="seats">${t.players.map((p, i) => `<button data-seat="${i}" aria-pressed="${i === t.seat}">${esc(p.name || `Player ${i + 1}`)} <small>${p.hand.length}</small></button>`).join('')}${t.players.length < 8 ? '<button data-t="addplayer" title="Add a player">+ Player</button>' : ''}<span class="sp"></span><input data-pname="1" value="${esc(me.name)}" aria-label="Name of this player" size="12"><button data-t="peek">${Table.peek ? 'Hide hand' : 'Show hand'}</button>${t.players.length > 1 ? '<button data-t="delplayer">Remove player</button>' : ''}</div>
      <div class="fan" id="fan">${me.hand.map((c, i) => `<div class="hc" data-hc="${i}" title="${Table.peek ? 'Drag to the table to play it' : ''}">${Table.face({ ...c, up: Table.peek }, Math.min(84, 112 * Table.piece(c.p).w / Table.piece(c.p).h))}</div>`).join('') || `<p class="hint">${esc(me.name)} has no cards. Drag cards here, or choose a pile and press “Draw one”.</p>`}</div>`;
  },

  // ---- moving things ----
  world(e) { const r = $('#felt').getBoundingClientRect(); return [(e.clientX - r.left - Table.ox) / Table.z, (e.clientY - r.top - Table.oy) / Table.z]; },
  over: (e, s) => { const r = $(s).getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; },
  select(id) { if (Table.sel === id) return; Table.sel = id; $$('#world .it').forEach((x) => x.classList.toggle('on', x.dataset.item === id)); Table.tools(); },
  down(e) {
    if (e.button > 1 || e.target.closest('.tools, .zoom, button')) { const i = Table.byEl(e.target); if (i) Table.select(i.id); return; }
    document.activeElement?.blur();
    let i = Table.byEl(e.target);
    const [x, y] = Table.world(e), cx = e.clientX, cy = e.clientY, whole = !!e.target.closest('.grip');
    Table.select(i?.id ?? null);
    let live = false, pan = !i || i.lock, ox = Table.ox, oy = Table.oy, dx, dy, el;
    const move = (ev) => {
      if (!live && Math.hypot(ev.clientX - cx, ev.clientY - cy) < 5) return;
      if (pan) { live = true; Table.ox = ox + ev.clientX - cx; Table.oy = oy + ev.clientY - cy; Table.place(); return; }
      const [a, b] = Table.world(ev);
      if (!live) {
        live = true;
        Table.change(() => {
          const t = Table.t;
          if (i.t === 'stack' && i.cards.length > 1 && !whole) { const n = { ...i, id: C.uid(), cards: [i.cards.pop()] }; t.items.push(n); i = n; } else { t.items = t.items.filter((q) => q !== i); if (Table.isBoard(i)) t.items.unshift(i); else t.items.push(i); }
        });
        Table.sel = i.id; dx = i.x - x; dy = i.y - y;
        Table.draw(); el = $(`[data-item="${i.id}"]`); el.classList.add('drag');
      }
      i.x = a + dx; i.y = b + dy; el.style.cssText = Table.pos(i);
      $('#hand').classList.toggle('drop', i.t === 'stack' && Table.over(ev, '#hand'));
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      $('#hand').classList.remove('drop');
      if (!live || pan) return;
      if (i.t === 'stack' && Table.over(ev, '#hand')) { Table.t.items = Table.t.items.filter((q) => q !== i); Table.me().hand.push(...i.cards.map((c) => ({ ...c, up: true }))); Table.sel = null; Table.say(`${Table.who()} takes ${i.cards.length === 1 ? 'a card' : i.cards.length + ' cards'} in hand`); } else Table.join(i);
      App.touch(); Table.draw();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },
  me: () => Table.t.players[Table.t.seat],
  isBoard: (i) => i.t === 'stack' && Table.piece(i.cards[0].p).kind === 'board',
  // Dropped on a pile of the same kind: goes on top.
  join(i) {
    if (i.t !== 'stack' || Table.isBoard(i)) return;
    const p = Table.piece(i.cards[0].p), near = Math.min(p.w, p.h) * 0.35;
    const on = Table.t.items.filter((q) => q !== i && q.t === 'stack' && !q.lock && q.cards[0].p === p.id && Math.hypot(q.x - i.x, q.y - i.y) < near).at(-1);
    if (!on) return;
    on.cards.push(...i.cards); Table.t.items = Table.t.items.filter((q) => q !== i && q !== on); Table.t.items.push(on); Table.sel = on.id;
  },
  handDown(e) {
    const h = e.target.closest('[data-hc]');
    if (!h || e.button) return;
    e.preventDefault();
    const n = +h.dataset.hc, cx = e.clientX, cy = e.clientY, r = h.getBoundingClientRect();
    let ghost;
    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - cx, ev.clientY - cy) < 5) return;
      if (!ghost) { ghost = h.cloneNode(true); ghost.className = 'ghost'; document.body.append(ghost); h.style.opacity = 0.25; }
      ghost.style.transform = `translate(${r.left + ev.clientX - cx}px,${r.top + ev.clientY - cy}px)`;
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!ghost) return;
      ghost.remove(); h.style.opacity = '';
      const me = Table.me();
      if (Table.over(ev, '#felt')) {
        const [x, y] = Table.world(ev);
        Table.change(() => { const [c] = me.hand.splice(n, 1), i = { id: C.uid(), t: 'stack', x, y, rot: 0, cards: [{ ...c, up: Table.peek }] }; Table.t.items.push(i); Table.sel = i.id; Table.join(i); Table.say(`${Table.who()} plays ${Table.name({ ...c, up: Table.peek })}`); });
      } else if (Table.over(ev, '#hand')) { // moved to another place in the hand
        const to = $$('#fan .hc').filter((q, k) => k !== n && q.getBoundingClientRect().left + 40 < ev.clientX).length;
        Table.change(() => me.hand.splice(to, 0, me.hand.splice(n, 1)[0]));
      }
      Table.draw();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },
  flip(i) { Table.change(() => { i.cards.reverse(); i.cards.forEach((c) => { c.up = !c.up; }); }); Table.draw(); },

  // ---- dice ----
  async roll(dice) {
    if (Table.rolling || !dice.length) return;
    Table.rolling = true;
    const t = Table.t, g = App.game, end = new Map(dice.map((i) => [i.id, Math.floor(C.random() * Table.die(i.d).faces.length)]));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let k = 0; k < 7; k++) {
        for (const i of dice) { const el = $(`[data-item="${i.id}"] .dc`); if (el) { const d = Table.die(i.d); el.innerHTML = R.die(g, d, Math.floor(Math.random() * d.faces.length)); el.style.transform = `rotate(${(Math.random() - 0.5) * 70}deg)`; } }
        await new Promise((ok) => setTimeout(ok, 65));
      }
    }
    Table.rolling = false;
    if (App.game !== g || g.table !== t) return; // left or undone while rolling
    Table.change(() => { dice.forEach((i) => { i.f = end.get(i.id); }); Table.say(`${Table.who()} rolls ${Table.sum(dice)}`); });
    if (App.tab === 'table') Table.draw();
    const all = t.items.filter((i) => i.t === 'die');
    if ($('#result')) $('#result').textContent = all.length > dice.length && dice.length > 1 ? `${Table.sum(dice)}. All dice: ${Table.sum(all)}` : Table.sum(dice);
  },
  sum(dice) {
    let n = 0, nums = 0; const sym = {}, words = [];
    for (const i of dice) {
      const f = Table.die(i.d).faces[i.f], v = C.readFace(f), icons = Object.entries(v.sym);
      icons.forEach(([k, c]) => { sym[k] = (sym[k] || 0) + c; });
      if (/^\s*[+-]?\d+\s*$/.test(f.replace(/\d*\s*\[[^\]]*\]/g, ''))) { n += v.num; nums++; } else if (!icons.length) words.push(f.trim() || 'blank');
    }
    return [nums ? String(n) : '', ...Object.entries(sym).map(([k, c]) => `${c} ${k}`), ...words].filter(Boolean).join(', ');
  },

  async click(e) {
    const c = e.target.closest('[data-count]');
    if (c) { const i = Table.byEl(c); Table.change(() => { i.value += +c.dataset.count; }, 'count' + i.id); Table.draw(); return; }
    const s = e.target.closest('[data-seat]');
    if (s) { if (+s.dataset.seat !== Table.t.seat) { Table.change(() => { Table.t.seat = +s.dataset.seat; }); Table.peek = false; Table.hand(); } return; }
    const b = e.target.closest('[data-t]');
    if (b) await Table.act(b.dataset.t);
  },
  async act(a) {
    const t = Table.t, g = App.game, i = Table.item, again = () => { if (App.tab === 'table') Table.draw(); }, stack = i?.t === 'stack' ? i : null, die = i?.t === 'die' ? i : null;
    const drop = () => { t.items = t.items.filter((q) => q !== i); Table.sel = null; };
    const acts = {
      zin: () => Table.zoom(1.25), zout: () => Table.zoom(0.8), fit: Table.fit,
      rollall: () => { const d = t.items.filter((q) => q.t === 'die' && !q.hold); if (d.length) return Table.roll(d); App.toast(t.items.some((q) => q.t === 'die') ? 'Every die is held. Let one go first.' : 'There are no dice on the table. Use “Add piece or die”.'); },
      roll: () => die && Table.roll([die]),
      hold: () => { if (die) { Table.change(() => { die.hold = !die.hold; }); again(); } },
      next: () => { if (die) { Table.change(() => { die.f = (die.f + 1) % Table.die(die.d).faces.length; }); again(); } },
      flip: () => stack && Table.flip(stack),
      open: () => { if (stack) { Table.change(() => { const c = stack.cards.at(-1); c.up = !c.up; if (c.up) Table.say(`${Table.who()} turns up ${Table.name(c)}`); }); again(); } },
      shuffle: () => { if (stack) { Table.change(() => { C.shuffle(stack.cards); Table.say(`${Table.who()} shuffles ${Table.piece(stack.cards[0].p).name}`); }); again(); App.toast('Shuffled.'); } },
      rotate: () => { if (stack) { Table.change(() => { stack.rot = (stack.rot + 90) % 360; }); again(); } },
      lock: () => { Table.change(() => { i.lock = !i.lock; }); again(); },
      draw: () => { if (stack) { Table.change(() => { Table.me().hand.push({ ...stack.cards.pop(), up: true }); if (!stack.cards.length) drop(); Table.say(`${Table.who()} draws a card`); }); again(); } },
      deal: async () => {
        const r = await App.dialog('Deal cards', `<label>Cards to each of the ${t.players.length} players<input type="number" name="n" min="1" value="5" autofocus></label>`, [['Cancel', ''], ['Deal', 'ok', 'main']]);
        const n = Math.round(+r.data.n);
        if (!r.v || !(n > 0)) return;
        const need = n * t.players.length;
        Table.change(() => { for (let k = 0; k < need && stack.cards.length; k++) t.players[k % t.players.length].hand.push({ ...stack.cards.pop(), up: true }); if (!stack.cards.length) drop(); Table.say(`${n} cards dealt to everyone`); }); again();
      },
      search: async () => {
        let n = null;
        await App.dialog(`${Table.piece(stack.cards[0].p).name}: ${stack.cards.length} cards, top first`, `<p class="hint">Click a card to take it out and lay it next to the pile.</p><div class="search">${stack.cards.map((c, k) => `<button type="button" data-k="${k}" aria-label="${esc(Table.name({ ...c, up: true }))}">${Table.face({ ...c, up: true }, 110)}</button>`).reverse().join('')}</div>`, [['Close', '']], (d) => { d.classList.add('wide'); d.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { n = +b.dataset.k; d.close(); } }); });
        if (n == null) return;
        Table.change(() => { const [c] = stack.cards.splice(n, 1); t.items.push({ id: C.uid(), t: 'stack', x: stack.x + Table.piece(c.p).w + 6, y: stack.y, rot: 0, cards: [{ ...c, up: true }] }); if (!stack.cards.length) drop(); Table.say(`${Table.who()} takes a card out of the pile`); }); again();
      },
      gather: () => {
        const pid = stack.cards[0].p, up = stack.cards.at(-1).up;
        Table.change(() => {
          const got = [];
          t.items = t.items.filter((q) => { if (q === stack || q.t !== 'stack' || q.cards[0].p !== pid) return true; got.push(...q.cards); return false; });
          t.players.forEach((p) => { got.push(...p.hand.filter((c) => c.p === pid)); p.hand = p.hand.filter((c) => c.p !== pid); });
          stack.cards.push(...got); stack.cards.forEach((c) => { c.up = up; });
          Table.say(`${Table.who()} gathers all of ${Table.piece(pid).name}`);
        }); again();
      },
      remove: () => { if (i) { Table.change(drop); again(); } },
      zero: () => { Table.change(() => { i.value = 0; }); again(); },
      counter: () => { const [x, y] = Table.middle(); const n = { id: C.uid(), t: 'counter', x, y, rot: 0, label: `${Table.who()}`, value: 0, color: '#e9b44c' }; Table.change(() => t.items.push(n)); Table.sel = n.id; again(); },
      add: async () => {
        const r = await App.dialog('Add to the table', `<label>What?<select name="w">${g.dice.map((d) => `<option value="d:${d.id}">Die: ${esc(d.name)}</option>`).join('')}${g.pieces.map((p) => `<option value="p:${p.id}">All of ${esc(p.name)}</option>`).join('')}</select></label><p class="hint">New kinds of dice and pieces are made on the other pages.</p>`, [['Cancel', ''], ['Add', 'ok', 'main']]);
        if (!r.v || !r.data.w) return;
        const [k, id] = r.data.w.split(':'), [x, y] = Table.middle();
        const n = k === 'd' ? { id: C.uid(), t: 'die', d: id, f: 0, x, y, rot: 0 } : { id: C.uid(), t: 'stack', x, y, rot: 0, cards: Table.piece(id).rows.flatMap((q) => Array.from({ length: q.n }, () => ({ p: id, r: q.id, up: Table.piece(id).kind !== 'card' }))) };
        if (n.cards && !n.cards.length) { App.toast('That piece has no cards in its sheet.'); return; }
        Table.change(() => t.items.push(n)); Table.sel = n.id; again();
      },
      peek: () => { Table.peek = !Table.peek; Table.hand(); },
      addplayer: () => { Table.change(() => t.players.push({ name: `Player ${t.players.length + 1}`, hand: [] })); Table.hand(); },
      delplayer: () => { const p = Table.me(); if (p.hand.length) { App.toast('This player still holds cards. Play or gather them first.'); return; } Table.change(() => { t.players.splice(t.seat, 1); t.seat = 0; }); Table.peek = false; Table.hand(); },
      savesetup: () => { g.setup = structuredClone({ ...t, log: [] }); App.touch(); App.toast('From now on “Start again” brings back the table as it is now, with piles shuffled.'); },
      restart: async () => {
        const r = await App.dialog('Start again?', `<p>${g.setup ? 'The table goes back to the start position you kept.' : 'Every deck goes back to one shuffled pile, with the dice below.'} Names of players stay. Ctrl+Z undoes it.</p>`, [['Not now', ''], ...(g.setup ? [['Use a plain new table', 'plain']] : []), ['Start again', 'yes', 'main']]);
        if (!r.v) return;
        Table.change(() => {
          const kept = g.setup && r.v === 'yes';
          g.table = kept ? structuredClone(g.setup) : Table.fresh(t.players);
          if (!kept) g.setup = null;
          else { g.table.players.forEach((p, k) => { if (t.players[k]) p.name = t.players[k].name; }); g.table.items.forEach((q) => { if (q.cards?.length > 1 && !q.cards.at(-1).up) C.shuffle(q.cards); }); }
        });
        Table.sel = null; Table.peek = false; Table.placed = false; App.show();
      },
    };
    await acts[a]?.();
  },
  middle() { const f = $('#felt'), j = () => (Math.random() - 0.5) * 30; return [(f.clientWidth / 2 - Table.ox) / Table.z + j(), (f.clientHeight / 2 - Table.oy) / Table.z + j()]; },
  key(e, k) {
    if (e.ctrlKey || e.metaKey) return;
    const a = { d: 'draw', f: 'flip', o: 'open', s: 'shuffle', r: 'rotate', h: 'hold', delete: 'remove', backspace: 'remove' }[k];
    if (k === ' ' && !e.target.closest('button, summary')) { e.preventDefault(); Table.act(Table.item?.t === 'die' ? 'roll' : 'rollall'); }
    if (k === 'escape') Table.select(null);
    if (a && Table.item) { e.preventDefault(); Table.act(a); }
  },
};
