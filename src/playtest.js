// "Playtest": rules snapped together from blocks, and a table where the app plays them.
// It has its own cards and dice for each game it plays, so the table on "Play" is never touched.
const Playtest = App.views.test = {
  mode: 'rules', run: null, events: [], result: null, outcome: null, many: null, busy: 0, timer: 0, speed: 600, seed: 1,
  reset() { Playtest.pause(); clearTimeout(Playtest.busy); Object.assign(Playtest, { mode: 'rules', run: null, events: [], result: null, many: null, busy: 0 }); },
  // Kept with the game, so it is saved, copied and undone with it.
  get rules() { return (App.game.playtest ||= Rules.fresh()); },
  change(fn, key) { App.change(fn, 'design', key); },

  show(v) {
    Playtest.pause();
    v.innerHTML = `<div class="ptbar"><div class="seg">${[['rules', 'Rules'], ['watch', 'Watch'], ['many', 'Results']].map(([m, n]) => `<button data-mode="${m}" aria-pressed="${Playtest.mode === m}">${n}</button>`).join('')}</div>
      <label class="inline">Players<select data-players>${[2, 3, 4].map((n) => `<option ${n === Playtest.rules.players ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <button class="main" data-pt="play">Play</button><button data-pt="many">Play 1000 games</button></div><div class="ptbody" id="ptbody"></div>`;
    v.onclick = Playtest.click; v.oninput = v.onchange = Playtest.input;
    v.onpointerdown = Playtest.down;
    Playtest.draw();
  },
  draw() {
    $$('.ptbar [data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === Playtest.mode));
    // A game being watched belongs to the rules, cards and dice it was started with.
    if (Playtest.mode === 'watch' && (!Playtest.run || Playtest.runMade !== Playtest.made())) Playtest.start();
    if (Playtest.mode === 'watch') Playtest.table(); else if (Playtest.mode === 'many') Playtest.results(); else Playtest.editor();
  },

  // ---- the blocks ----
  // The symbols on this game's dice, to count them.
  symbols: () => [...new Set(App.game.dice.flatMap((d) => d.faces.flatMap((f) => Object.keys(C.readFace(f).sym))))],
  // The columns of the card sheets, and the card decks.
  columns: () => [...new Set(App.game.pieces.filter((p) => p.kind === 'card').flatMap((p) => p.cols))],
  decks: () => App.game.pieces.filter((p) => p.kind === 'card'),
  habits() {
    const r = Playtest.rules, list = [['random', 'at random'], ...Playtest.columns().flatMap((c) => [[`high:${c}`, `the highest ${c}`], [`low:${c}`, `the lowest ${c}`]])];
    return Array.from({ length: r.players }, (_, i) => `<label class="inline">Player ${i + 1} takes<select data-habit="${i}">${(list.some(([o]) => o === r.habits[i]) ? list : [...list, [r.habits[i], '(gone)']]).map(([o, n]) => `<option value="${esc(o)}" ${o === r.habits[i] ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`).join('');
  },
  editor() {
    const r = Playtest.rules, palette = (where, title) => `<h3>${title}</h3>${Object.entries(Rules.BLOCKS).filter(([, d]) => d.where === where).map(([t, d]) => `<button class="blk new ${where}" data-new="${t}">${esc(d.name)}</button>`).join('')}`;
    const value = (x) => `<div class="vrow" data-value="${esc(x.id)}"><input data-v="name" value="${esc(x.name)}" maxlength="30" aria-label="Name of the value"><label class="inline">starts at<input inputmode="decimal" data-v="start" value="${x.start}"></label><label class="inline"><input type="checkbox" data-v="shared" ${x.shared ? 'checked' : ''}>one for everyone</label><button class="x" data-unvalue="${esc(x.id)}" title="Remove this value" aria-label="Remove this value">×</button></div>`;
    $('#ptbody').innerHTML = `<aside class="left palette" id="palette"><p class="hint">Drag a block into the rules, or click it. Drag it back here to take it out.</p>${palette('do', 'What happens')}${palette('ends', 'When it ends')}</aside>
      <section class="script" id="script">
        ${Rules.sample(App.game) ? '<button data-pt="ready" class="ready">Use the ready-made rules of the sample game</button>' : ''}
        <div class="hat"><h2>Your values</h2><p class="hint">What the game keeps count of, such as score or money.</p><div class="vrows">${r.values.map(value).join('')}</div><button data-pt="value">Add a value</button></div>
        <div class="hat"><h2>How players choose</h2><p class="hint">Used when a block lets a player choose a card.</p><div class="habits">${Playtest.habits()}</div></div>
        <div class="hat"><h2>At the start of the game</h2>${Playtest.stack('setup', 'do', r.setup, 'Nothing happens before the first turn.')}</div>
        <div class="hat"><h2>Each turn, for one player after the other</h2>${Playtest.stack('turn', 'do', r.turn, 'Snap here what a player does on their turn.')}</div>
        <div class="hat"><h2>The game ends when</h2>${Playtest.stack('ends', 'ends', r.ends, 'Without a block here, the game can never end.')}</div>
      </section>`;
  },
  stack: (key, where, list, hint) => `<ol class="stack" data-list="${key}" data-where="${where}">${list.map(Playtest.block).join('') || `<li class="hint">${hint}</li>`}</ol>`,
  // A list to choose from. A choice that is gone (a removed die) stays visible as such.
  pick(path, kind, chosen, list, label) {
    const all = list.some(([o]) => o === chosen) ? list : [...list, [chosen, '(gone)']];
    return `<select data-f="${path}" data-kind="${kind}" aria-label="${label}">${all.map(([o, n]) => `<option value="${esc(o)}" ${o === chosen ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  },
  expr(path, e) {
    const list = [['num', 'number'], ...Playtest.rules.values.map((x) => [`var:${x.id}`, x.name]), ['same', 'most dice alike'], ['sum', 'dice total'],
      ...Playtest.columns().map((c) => [`card:${c}`, `the card’s ${c}`]), ['kept', 'cards kept'],
      ...Playtest.symbols().map((s) => [`sym:${s}`, `${s} on the dice`]), ['turn', 'turn number'], ['hand', 'cards in hand']];
    const chosen = e.k === 'var' ? `var:${e.id}` : e.k === 'sym' ? `sym:${e.name}` : e.k === 'card' ? `card:${e.col}` : e.k;
    return `<span class="expr">${Playtest.pick(path, 'expr', chosen, list, 'Which number')}${e.k === 'num' ? `<input inputmode="decimal" data-f="${path}" data-kind="number" value="${e.v}" aria-label="Number">` : ''}</span>`;
  },
  cond(path, c) {
    const kind = Playtest.pick(path, 'cond', c.k, [['match', 'dice match, at least'], ['cmp', 'compare'], ['is', 'the card’s']], 'What is asked');
    if (c.k === 'is') return `${kind}${Playtest.pick(`${path}.col`, 'pick', c.col, Playtest.columns().map((x) => [x, x]), 'Which column')}<span>is</span><input data-f="${path}.text" data-kind="text" value="${esc(c.text)}" maxlength="80" aria-label="Text on the card">`;
    if (c.k === 'match') return kind + Playtest.expr(`${path}.n`, c.n);
    return kind + Playtest.expr(`${path}.a`, c.a) + Playtest.pick(`${path}.op`, 'pick', c.op, Rules.OPS.map((o) => [o, o]), 'How to compare') + Playtest.expr(`${path}.b`, c.b);
  },
  block(b) {
    const def = Rules.BLOCKS[b.t];
    const field = (name) => {
      const [kind, , options] = def.fields[name], v = b[name];
      if (kind === 'num') return Playtest.expr(name, v);
      if (kind === 'cond') return Playtest.cond(name, v);
      if (kind === 'value') return Playtest.pick(name, 'pick', v, Playtest.rules.values.map((x) => [x.id, x.name]), 'Which value');
      if (kind === 'col') return Playtest.pick(name, 'pick', v, Playtest.columns().map((x) => [x, x]), 'Which column of the sheet');
      if (kind === 'deck') return Playtest.pick(name, 'pick', v, [['', b.t === 'out' ? 'first deck' : 'from the first deck'], ...Playtest.decks().map((p) => [p.id, b.t === 'out' ? p.name : `from ${p.name}`])], 'Which deck');
      if (kind === 'die') return Playtest.pick(name, 'pick', v, [['', 'of the game’s dice'], ...App.game.dice.map((d) => [d.id, d.name])], 'Which dice');
      return Playtest.pick(name, 'pick', v, options, 'What to do');
    };
    // A field that means nothing with the other choices is left out.
    const hidden = (name) => (name === 'column' && (b.t === 'pick' ? b.need === 'any' : b.which !== 'wanted')) || (name === 'value' && b.t === 'pick' && b.need !== 'value');
    const words = def.say.split(/\[(\w+)\]/).map((part, i) => {
      if (!(i % 2)) return part.trim() ? `<span>${esc(part.trim())}</span>` : '';
      if (hidden(part)) return '';
      return (part === 'column' && b.need === 'value' ? '<span>price in</span>' : '') + field(part);
    }).join('');
    const inner = (def.body || []).map(([key, word]) => (word ? `<div class="elseword">${word}</div>` : '') + Playtest.stack(`${b.id}.${key}`, 'do', b[key], 'Drag blocks in here.')).join('');
    return `<li class="blk ${def.where} ${def.body ? 'holds' : ''}" data-id="${b.id}"><div class="head">${words}<button class="x" data-remove="${b.id}" title="Take this block out" aria-label="Take this block out">×</button></div>${inner}</li>`;
  },
  // The list a block is in and its place there, however deep.
  find(id, lists = [Playtest.rules.setup, Playtest.rules.turn, Playtest.rules.ends]) {
    for (const list of lists) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.id === id) return { list, i, block: b };
        const inside = Playtest.find(id, (Rules.BLOCKS[b.t].body || []).map(([key]) => b[key]));
        if (inside) return inside;
      }
    }
    return null;
  },
  // "turn", or a place inside a block: "<id of the block>.then".
  listFor(key) {
    const [id, part] = key.split('.');
    return part ? Playtest.find(id)?.block[part] : Playtest.rules[id];
  },
  uses: (value) => JSON.stringify([Playtest.rules.setup, Playtest.rules.turn, Playtest.rules.ends]).split(`"${value}"`).length - 1,
  edited() { Playtest.run = null; Playtest.events = []; Playtest.result = null; Playtest.draw(); },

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
        const list = Playtest.listFor(key);
        if (!list) return;
        const i = before ? list.findIndex((b) => b.id === before) : list.length;
        list.splice(i < 0 ? list.length : i, 0, block);
      });
      Playtest.edited();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },

  input(e) {
    const t = e.target, r = Playtest.rules;
    if (t.dataset.players != null) { if (e.type === 'change') { Playtest.pause(); Playtest.change(() => { r.players = +t.value; }); Playtest.edited(); } return; }
    if (t.dataset.speed != null) { Playtest.speed = +t.value; if (Playtest.timer) Playtest.resume(); return; }
    if (t.dataset.habit != null) { if (e.type === 'change') { Playtest.change(() => { r.habits[t.dataset.habit] = t.value; }); Playtest.edited(); } return; }
    if (t.dataset.v) { if (e.type === 'change') Playtest.value(t); return; }
    const li = t.closest('li.blk'), f = t.dataset.f;
    if (!li || !f) return;
    const { block } = Playtest.find(li.dataset.id);
    // "cond.a" is the left side of the question the block asks.
    const path = f.split('.'), name = path.pop(), at = path.reduce((o, p) => o[p], block);
    if (t.dataset.kind === 'number') {
      // Half a number is not a change yet; an empty box goes back to what it was.
      // A comma is a decimal point here, as many people write it.
      const n = /^\s*-?(\d+([.,]\d*)?|[.,]\d+)\s*$/.test(t.value) ? Number(t.value.replace(',', '.')) : NaN;
      if (!Number.isFinite(n)) { if (e.type === 'change') t.value = at[name].v; return; }
      if (at[name].v !== n) Playtest.change(() => { at[name].v = C.clamp(n, -1e6, 1e6); }, block.id + f);
      Playtest.run = null;
      return;
    }
    if (e.type !== 'change') return;
    if (t.dataset.kind === 'text') { Playtest.change(() => { at[name] = t.value; }, block.id + f); Playtest.run = null; return; }
    const [kind, ...rest] = t.value.split(':'), of = rest.join(':');
    Playtest.change(() => {
      if (t.dataset.kind === 'cond') at[name] = Rules.condition(t.value);
      else if (t.dataset.kind !== 'expr') at[name] = t.value;
      else at[name] = kind === 'var' ? { k: kind, id: of } : kind === 'sym' ? { k: kind, name: of } : kind === 'card' ? { k: kind, col: of } : kind === 'num' ? { k: kind, v: 0 } : { k: kind };
    });
    Playtest.edited();
  },
  // A change under "Your values".
  value(t) {
    const x = Playtest.rules.values.find((v) => v.id === t.closest('[data-value]').dataset.value), key = t.dataset.v;
    const n = /^\s*-?(\d+([.,]\d*)?|[.,]\d+)\s*$/.test(t.value) ? Number(t.value.replace(',', '.')) : NaN;
    // An empty name or half a number goes back to what it was.
    if (key === 'shared') Playtest.change(() => { x.shared = t.checked; });
    else if (key === 'name' && t.value.trim()) Playtest.change(() => { x.name = t.value.trim(); });
    else if (key === 'start' && Number.isFinite(n)) Playtest.change(() => { x.start = C.clamp(n, -1e6, 1e6); });
    else t.value = x[key];
    // The lists in the blocks show the new name; the person stays in the box they went to.
    setTimeout(() => {
      const next = document.activeElement, row = next?.closest?.('[data-value]')?.dataset.value, k = next?.dataset?.v;
      Playtest.edited();
      if (row && k) $(`[data-value="${row}"] [data-v="${k}"]`)?.focus();
    });
  },
  click(e) {
    const b = e.target.closest('button');
    if (!b || Playtest.dragged) return;
    const d = b.dataset;
    if (d.watch) { if (Playtest.many.made !== Playtest.made()) { Playtest.results(); return; } Playtest.watch(+d.watch); return; }
    if (d.mode) { Playtest.pause(); Playtest.mode = d.mode; Playtest.draw(); return; }
    if (d.new) { const key = Rules.BLOCKS[d.new].where === 'ends' ? 'ends' : 'turn'; Playtest.change(() => Playtest.listFor(key).push(Rules.make(d.new))); Playtest.edited(); return; }
    if (d.unvalue) {
      const x = Playtest.rules.values.find((v) => v.id === d.unvalue), n = Playtest.uses(x.id);
      if (n) App.toast(`“${x.name}” is used by ${n === 1 ? 'a block' : `${n} blocks`}. Change or remove that first.`);
      else if (Playtest.rules.values.length === 1) App.toast('The game needs at least one value.');
      else { Playtest.change(() => { Playtest.rules.values = Playtest.rules.values.filter((v) => v !== x); }); Playtest.edited(); }
      return;
    }
    if (d.remove) { Playtest.change(() => { const f = Playtest.find(d.remove); f.list.splice(f.i, 1); }); Playtest.edited(); return; }
    const acts = {
      ready: async () => {
        const r = Playtest.rules;
        if ((r.setup.length || r.turn.length) && !(await App.ask('Use the ready-made rules?', 'Your blocks, values and habits are replaced. Undo brings them back.', 'Replace'))) return;
        Playtest.change(() => { App.game.playtest = Rules.sample(App.game); });
        Playtest.edited(); $('[data-players]').value = Playtest.rules.players;
      },
      value: () => { Playtest.change(() => Playtest.rules.values.push({ id: C.uid(), name: `Value ${Playtest.rules.values.length + 1}`, start: 0 })); Playtest.edited(); },
      play: () => Playtest.watch(Math.floor(C.random() * 1e9)),
      many: () => { Playtest.pause(); Playtest.mode = 'many'; Playtest.playMany(); Playtest.draw(); },
      pause: () => { if (Playtest.timer) Playtest.pause(); else Playtest.resume(); Playtest.controls(); },
      step: () => { Playtest.pause(); Playtest.step(); },
      again: () => { Playtest.pause(); Playtest.start(); Playtest.draw(); },
    };
    acts[d.pt]?.();
  },

  // ---- many games ----
  // What the games depend on. Results of other rules, cards or dice would be untrue.
  made: () => JSON.stringify([Playtest.rules, App.game.pieces.map((p) => [p.id, p.kind, p.cols, p.rows]), App.game.dice]),
  // A little at a time, so the page stays awake.
  playMany(total = 1000) {
    clearTimeout(Playtest.busy);
    const rules = structuredClone(Playtest.rules), first = Math.floor(C.random() * 1e9), game = App.game;
    const many = Playtest.many = { total, list: [], players: rules.players, habits: rules.habits, made: Playtest.made() };
    const some = () => {
      if (Playtest.many !== many) return;
      // Undo, another game or a changed card: these games are no longer the person's rules.
      if (App.game !== game || many.made !== Playtest.made()) { Playtest.busy = 0; if (App.tab === 'test' && Playtest.mode === 'many') Playtest.results(); return; }
      const until = performance.now() + 60;
      while (many.list.length < total && performance.now() < until) {
        many.list.push(Rules.one(game, rules, first + many.list.length));
        // Rules that never end would take minutes to say so a thousand times.
        if (many.list.length === 20 && many.list.every((g) => g.end === 'stuck')) many.total = total = 20;
      }
      Playtest.busy = many.list.length < total ? setTimeout(some) : 0;
      if (App.tab === 'test' && Playtest.mode === 'many') Playtest.results();
    };
    Playtest.busy = setTimeout(some);
  },
  results() {
    const many = Playtest.many, box = $('#ptbody');
    if (!many) { box.innerHTML = '<section class="results"><p class="hint">Press “Play 1000 games” to see who wins how often and how long a game takes.</p></section>'; return; }
    if (many.made !== Playtest.made()) { box.innerHTML = '<section class="results"><p class="banner bad" role="status">The rules, cards or dice have changed since these games were played. Press “Play 1000 games” again.</p></section>'; return; }
    if (many.list.length < many.total) { box.innerHTML = `<section class="results"><h2>Playing ${many.total} games…</h2><progress max="${many.total}" value="${many.list.length}"></progress><p>${many.list.length} played</p></section>`; return; }
    const t = Rules.tally(many.list, many.players), share = (n) => Math.round((n / t.n) * 100);
    const watch = (g, label) => (g ? `<button data-watch="${g.seed}">${label}</button>` : '');
    const habit = (h) => (h === 'random' ? 'takes at random' : `takes the ${h.startsWith('high') ? 'highest' : 'lowest'} ${esc(h.slice(h.indexOf(':') + 1))}`);
    const line = (name, note, n, g) => `<tr><th>${name}<small>${note}</small></th><td class="share"><i style="width:${(n / t.n) * 100}%"></i></td><td class="pc">${share(n)}%</td><td>${n}</td><td>${watch(g, 'Watch one')}</td></tr>`;
    const wins = t.wins.map((n, i) => line(`Player ${i + 1} wins`, habit(many.habits[i]), n, t.watch.won[i])).join('');
    box.innerHTML = `<section class="results"><h2>${t.n} games</h2>
      ${t.stuck === t.n ? `<p class="banner bad" role="status"><b>None of them ever ended.</b> ${esc(t.watch.stuck.why)}${t.n < 1000 ? ` After ${t.n} like that, no more were played.` : ''}</p>` : ''}
      <table class="tally">${wins}${line('Tie', '', t.ties, t.watch.tie)}${line('Never ended', t.stuck ? 'stopped by the app' : '', t.stuck, t.watch.stuck)}</table>
      ${t.turns ? `<h2>How long a game takes</h2><p class="length"><b>${Math.round(t.turns.average)}</b> turns on average. Half of the games take ${t.turns.middle} turns or fewer.</p>
      <p>Shortest: ${t.turns.shortest} turns ${watch(t.watch.shortest, 'Watch the shortest')}</p><p>Longest: ${t.turns.longest} turns ${watch(t.watch.longest, 'Watch the longest')}</p>` : ''}
      <p class="hint">A turn is one player’s turn. The players choose by their habits, so this is how those habits do, not how people would.</p></section>`;
  },

  // ---- watching a game ----
  watch(seed) { Playtest.pause(); Playtest.seed = seed; Playtest.start(); Playtest.mode = 'watch'; Playtest.draw(); Playtest.resume(); Playtest.controls(); },
  start() {
    const rules = structuredClone(Playtest.rules), options = { seed: Playtest.seed };
    Playtest.outcome = Rules.finish(App.game, rules, options);
    Playtest.run = Rules.play(App.game, rules, options);
    Playtest.runMade = Playtest.made();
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
        <div class="ptdice">${state.dice.map((x) => `<span>${R.die(App.game, Table.die(x.d), x.f)}</span>`).join('')}</div>
        <div class="middle">${state.middle.map((c) => card(c, 74)).join('')}</div>
        <p class="vals everyone">${values.filter((v) => v.shared).map((v) => `<span>${esc(v.name)} <b>${state.shared[v.id]}</b></span>`).join('')}</p>
        <div class="seats">${state.players.map((p, i) => `<div class="seat ${i === state.seat && state.turns && !Playtest.result ? 'on' : ''}"><h3>${esc(p.name)}</h3><p class="vals">${values.filter((v) => !v.shared).map((v) => `<span>${esc(v.name)} <b>${p.values[v.id]}</b></span>`).join('')}</p><div class="cards">${p.hand.slice(-10).map((c) => card(c, 44)).join('')}${p.hand.length ? `<small>${p.hand.length} in hand</small>` : ''}</div>${p.kept.length ? `<div class="cards">${p.kept.slice(-10).map((c) => card(c, 44)).join('')}<small>${p.kept.length} kept</small></div>` : ''}</div>`).join('')}</div></div></section>
      <aside class="right"><h2>What happened</h2><ol id="ptlog">${Playtest.events.map((x) => `<li>${esc(x)}</li>`).join('') || '<li class="hint">Press Play, or go one step at a time.</li>'}</ol></aside>`;
    Playtest.controls();
  },
};
