// "Playtest": rules snapped together from blocks, and a table where the app plays them.
// It has its own cards and dice for each game it plays, so the table on "Play" is never touched.
const Playtest = App.views.test = {
  mode: 'rules', run: null, events: [], result: null, outcome: null, timer: 0, speed: 600, seed: 1,
  reset() { Playtest.pause(); Object.assign(Playtest, { mode: 'rules', run: null, events: [], result: null }); },
  // Kept with the game, so it is saved, copied and undone with it.
  get rules() { return (App.game.playtest ||= Rules.fresh()); },
  change(fn, key) { App.change(fn, 'design', key); },

  show(v) {
    Playtest.pause();
    v.innerHTML = `<div class="ptbar"><div class="seg">${[['rules', 'Rules'], ['watch', 'Watch']].map(([m, n]) => `<button data-mode="${m}" aria-pressed="${Playtest.mode === m}">${n}</button>`).join('')}</div>
      <label class="inline">Players<select data-players>${[2, 3, 4].map((n) => `<option ${n === Playtest.rules.players ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="main" data-pt="play">Play</button></div><div class="ptbody" id="ptbody"></div>`;
    v.onclick = Playtest.click; v.oninput = v.onchange = Playtest.input;
    v.onpointerdown = Playtest.down;
    Playtest.draw();
  },
  draw() {
    $$('.ptbar [data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === Playtest.mode));
    if (Playtest.mode === 'watch') Playtest.table(); else Playtest.editor();
  },

  // ---- the blocks ----
  editor() {
    const r = Playtest.rules, palette = (where, title) => `<h3>${title}</h3>${Object.entries(Rules.BLOCKS).filter(([, d]) => d.where === where).map(([t, d]) => `<button class="blk new ${where}" data-new="${t}">${esc(d.name)}</button>`).join('')}`;
    const stack = (key, where, list, hint) => `<ol class="stack" data-list="${key}" data-where="${where}">${list.map(Playtest.block).join('') || `<li class="hint">${hint}</li>`}</ol>`;
    $('#ptbody').innerHTML = `<aside class="left palette" id="palette"><p class="hint">Drag a block into the rules, or click it. Drag it back here to take it out.</p>${palette('do', 'What happens')}${palette('ends', 'When it ends')}</aside>
      <section class="script" id="script">
        <div class="hat"><h2>At the start of the game</h2>${stack('setup', 'do', r.setup, 'Nothing happens before the first turn.')}</div>
        <div class="hat"><h2>Each turn, for one player after the other</h2>${stack('turn', 'do', r.turn, 'Snap here what a player does on their turn.')}</div>
        <div class="hat"><h2>The game ends when</h2>${stack('ends', 'ends', r.ends, 'Without a block here, the game can never end.')}</div>
      </section>`;
  },
  block(b) {
    const def = Rules.BLOCKS[b.t], r = Playtest.rules;
    const field = (name) => {
      const [kind, , options] = def.fields[name], v = b[name];
      if (kind === 'num') return `<span class="expr"><select data-f="${name}" data-kind="expr" aria-label="Which number">${[['num', 'number'], ...r.values.map((x) => [`var:${x.id}`, x.name])].map(([o, n]) => `<option value="${esc(o)}" ${o === (v.k === 'var' ? `var:${v.id}` : v.k) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${v.k === 'num' ? `<input inputmode="decimal" data-f="${name}" data-kind="number" value="${v.v}" aria-label="Number">` : ''}</span>`;
      const list = kind === 'value' ? r.values.map((x) => [x.id, x.name]) : options;
      return `<select data-f="${name}" aria-label="${kind === 'value' ? 'Which value' : 'What to do'}">${list.map(([o, n]) => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    };
    return `<li class="blk ${def.where}" data-id="${b.id}"><div class="head">${def.say.split(/\[(\w+)\]/).map((part, i) => (i % 2 ? field(part) : `<span>${esc(part.trim())}</span>`)).join('')}<button class="x" data-remove="${b.id}" title="Take this block out" aria-label="Take this block out">×</button></div></li>`;
  },
  // The list a block is in and its place there.
  find(id, lists = [Playtest.rules.setup, Playtest.rules.turn, Playtest.rules.ends]) {
    for (const list of lists) { const i = list.findIndex((b) => b.id === id); if (i >= 0) return { list, i, block: list[i] }; }
    return null;
  },
  listFor: (key) => Playtest.rules[key],
  edited() { Playtest.run = null; Playtest.events = []; Playtest.result = null; Playtest.editor(); },

  // Snapping: a block follows the pointer, and a line shows where it will click in.
  down(e) {
    const from = e.target.closest('.blk');
    if (e.button || !from || e.target.closest('input, select, .x')) return;
    const type = from.dataset.new, id = from.dataset.id, where = type ? Rules.BLOCKS[type].where : Rules.BLOCKS[Playtest.find(id).block.t].where;
    const x0 = e.clientX, y0 = e.clientY;
    let ghost, drop = null, bin = false;
    const clear = () => { $$('.stack, .stack li').forEach((x) => x.classList.remove('before', 'after', 'into')); $('#palette')?.classList.remove('bin'); };
    const move = (ev) => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!ghost) { ghost = from.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = from.offsetWidth + 'px'; document.body.append(ghost); }
      ghost.style.transform = `translate(${ev.clientX - 20}px,${ev.clientY - 14}px)`;
      clear(); drop = null;
      const at = document.elementFromPoint(ev.clientX, ev.clientY);
      bin = !type && !!at?.closest('#palette');
      if (bin) { $('#palette').classList.add('bin'); return; }
      let list = at?.closest('.stack'), own = at?.closest('.stack li.blk');
      // Over the words of a block: before or after it, not inside it.
      if (own && at.closest('.head')?.parentElement === own) list = own.parentElement;
      if (!list || list.dataset.where !== where || (id && list.closest(`li.blk[data-id="${id}"]`))) return;
      const items = [...list.children].filter((x) => x.classList.contains('blk'));
      let i = items.findIndex((x) => { const b = x.querySelector('.head').getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
      if (i < 0) i = items.length;
      if (items[i]) items[i].classList.add('before'); else if (items.length) items.at(-1).classList.add('after'); else list.classList.add('into');
      drop = [list.dataset.list, items[i]?.dataset.id ?? null];
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      clear();
      if (!ghost) return;
      ghost.remove(); Playtest.dragged = true; setTimeout(() => { Playtest.dragged = false; });
      if (ev.type === 'pointercancel' || (!drop && !bin)) return;
      const [key, before] = drop || [];
      if (before === id && id) return;
      Playtest.change(() => {
        let block;
        if (type) block = Rules.make(type); else { const f = Playtest.find(id); [block] = f.list.splice(f.i, 1); }
        if (bin) return;
        const list = Playtest.listFor(key), i = before ? list.findIndex((b) => b.id === before) : list.length;
        list.splice(i < 0 ? list.length : i, 0, block);
      });
      Playtest.edited();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },

  input(e) {
    const t = e.target, r = Playtest.rules;
    if (t.dataset.players != null) { if (e.type === 'change') { Playtest.change(() => { r.players = +t.value; }); Playtest.edited(); Playtest.draw(); } return; }
    if (t.dataset.speed != null) { Playtest.speed = +t.value; if (Playtest.timer) Playtest.resume(); return; }
    const li = t.closest('li.blk'), f = t.dataset.f;
    if (!li || !f) return;
    const { block } = Playtest.find(li.dataset.id);
    if (t.dataset.kind === 'number') {
      // Half a number is not a change yet; an empty box goes back to what it was.
      // A comma is a decimal point here, as many people write it.
      const n = /^\s*-?(\d+([.,]\d*)?|[.,]\d+)\s*$/.test(t.value) ? Number(t.value.replace(',', '.')) : NaN;
      if (!Number.isFinite(n)) { if (e.type === 'change') t.value = block[f].v; return; }
      if (block[f].v !== n) Playtest.change(() => { block[f].v = C.clamp(n, -1e6, 1e6); }, block.id + f);
      Playtest.run = null;
      return;
    }
    if (e.type !== 'change') return;
    Playtest.change(() => { block[f] = t.dataset.kind === 'expr' ? (t.value.startsWith('var:') ? { k: 'var', id: t.value.slice(4) } : { k: 'num', v: 0 }) : t.value; });
    Playtest.edited();
  },
  click(e) {
    const b = e.target.closest('button');
    if (!b || Playtest.dragged) return;
    const d = b.dataset;
    if (d.mode) { Playtest.pause(); Playtest.mode = d.mode; if (d.mode === 'watch' && !Playtest.run) Playtest.start(); Playtest.draw(); return; }
    if (d.new) { const key = Rules.BLOCKS[d.new].where === 'ends' ? 'ends' : 'turn'; Playtest.change(() => Playtest.listFor(key).push(Rules.make(d.new))); Playtest.edited(); return; }
    if (d.remove) { Playtest.change(() => { const f = Playtest.find(d.remove); f.list.splice(f.i, 1); }); Playtest.edited(); return; }
    const acts = {
      play: () => { Playtest.seed = Math.floor(C.random() * 1e9); Playtest.start(); Playtest.mode = 'watch'; Playtest.draw(); Playtest.resume(); Playtest.controls(); },
      pause: () => { if (Playtest.timer) Playtest.pause(); else Playtest.resume(); Playtest.controls(); },
      step: () => { Playtest.pause(); Playtest.step(); },
      again: () => { Playtest.pause(); Playtest.start(); Playtest.draw(); },
    };
    acts[d.pt]?.();
  },

  // ---- watching a game ----
  start() {
    const rules = structuredClone(Playtest.rules), options = { seed: Playtest.seed };
    Playtest.outcome = Rules.finish(App.game, rules, options);
    Playtest.run = Rules.play(App.game, rules, options);
    Playtest.events = []; Playtest.result = null;
  },
  step() {
    if (!Playtest.run || Playtest.result) return;
    const s = Playtest.run.next();
    if (s.done) { Playtest.result = s.value; Playtest.pause(); } else Playtest.events.unshift(s.value.text);
    Playtest.events.length = Math.min(Playtest.events.length, 200);
    Playtest.table();
  },
  resume() {
    clearInterval(Playtest.timer);
    Playtest.timer = setInterval(() => { if (App.tab !== 'test' || Playtest.mode !== 'watch') Playtest.pause(); else Playtest.step(); }, Playtest.speed);
  },
  pause() { clearInterval(Playtest.timer); Playtest.timer = 0; },
  controls() { const b = $('[data-pt=pause]'); if (b) { b.textContent = Playtest.timer ? 'Pause' : 'Go on'; b.disabled = !!Playtest.result; $('[data-pt=step]').disabled = !!Playtest.result; } },
  banner() {
    const r = Playtest.result;
    // A game that never ends is said at once, not after a thousand turns of watching.
    if (!r) return Playtest.outcome.end === 'stuck' ? `<div class="banner bad" role="status"><b>These rules never end.</b> ${esc(Playtest.outcome.why)} You can still watch.</div>` : '';
    const who = r.winner == null ? '' : `${esc(Playtest.run.state.players[r.winner].name)} wins after ${r.turns} turns.`;
    return `<div class="banner ${r.end === 'stuck' ? 'bad' : ''}" role="status">${r.end === 'stuck' ? `<b>Stopped.</b> ${esc(r.why)}` : who || esc(r.why || 'The game is over.')}</div>`;
  },
  table() {
    const state = Playtest.run.state, values = Playtest.rules.values, card = (c, w) => Table.face({ ...c, up: true }, w);
    const decks = Object.entries(state.decks).map(([pid, cards]) => {
      const p = Table.piece(pid);
      return `<figure class="pile">${cards.length ? Table.face({ ...cards.at(-1), up: false }, 74) : '<div class="nocard"></div>'}<figcaption>${esc(p.name)}: ${cards.length} left${state.discards[pid].length ? `, ${state.discards[pid].length} discarded` : ''}</figcaption></figure>`;
    }).join('');
    $('#ptbody').innerHTML = `<section class="watch"><div class="controls"><button data-pt="pause">Pause</button><button data-pt="step">Step</button><button data-pt="again">Start over</button><label class="inline">Speed<select data-speed>${[[1400, 'slow'], [600, 'normal'], [150, 'fast'], [20, 'very fast']].map(([v, n]) => `<option value="${v}" ${v === Playtest.speed ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span class="turn">${state.turns ? `Turn ${state.turns}` : 'Before the first turn'}</span></div>
        ${Playtest.banner()}
        <div class="felt ptfelt"><div class="piles">${decks}</div>
        <div class="seats">${state.players.map((p, i) => `<div class="seat ${i === state.seat && state.turns && !Playtest.result ? 'on' : ''}"><h3>${esc(p.name)}</h3><p class="vals">${values.map((v) => `<span>${esc(v.name)} <b>${p.values[v.id]}</b></span>`).join('')}</p><div class="cards">${p.hand.slice(-10).map((c) => card(c, 44)).join('')}${p.hand.length ? `<small>${p.hand.length} in hand</small>` : ''}</div></div>`).join('')}</div></div></section>
      <aside class="right"><h2>What happened</h2><ol id="ptlog">${Playtest.events.map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="hint">Press Play, or go one step at a time.</li>'}</ol></aside>`;
    Playtest.controls();
  },
};
