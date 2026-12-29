// "Dice & odds": the dice of the game, what they roll together, and the chance to draw a card.
const Dice = App.views.dice = {
  did: null, pool: {}, keep: 0, what: 'sum', want: null, draw: { pid: null, col: '', val: '', n: 5, k: 1 },
  reset() { Object.assign(Dice, { did: null, pool: {}, keep: 0, what: 'sum', want: null, draw: { pid: null, col: '', val: '', n: 5, k: 1 } }); },
  get d() { return App.game.dice.find((x) => x.id === Dice.did); },
  show(v) {
    const g = App.game;
    if (!Dice.d) Dice.did = g.dice[0]?.id;
    v.innerHTML = `<section class="panel dicebox"><div class="head"><h2>Dice in this game</h2></div><div class="dlist">${g.dice.map((d) => `<button data-die="${d.id}" class="${d.id === Dice.did ? 'on' : ''}">${R.die(g, d, d.faces.length - 1)}<span>${esc(d.name)}<small>${d.faces.length} sides, ${d.n} in the game</small></span></button>`).join('')}</div>
      <div class="chips"><span>Add a die with</span>${[4, 6, 8, 10, 12, 20].map((n) => `<button data-new="${n}">${n}</button>`).join('')}<button data-new="other">other…</button><span>sides</span></div><div id="die"></div></section>
      <section class="panel oddsbox"><h2>What will they roll?</h2><div id="odds"></div><h2>Will I draw it?</h2><div id="draw"></div></section>`;
    v.onclick = Dice.click; v.oninput = Dice.input; v.onchange = Dice.input;
    Dice.editor(); Dice.odds(); Dice.drawing();
  },
  editor() {
    const d = Dice.d, g = App.game;
    if (!d) { $('#die').innerHTML = '<p class="hint">No dice yet. Add one above.</p>'; return; }
    $('#die').innerHTML = `<div class="two"><label>Name<input data-f="name" value="${esc(d.name)}"></label><label>How many in the game<input type="number" min="0" max="30" data-f="n" value="${d.n}"></label></div>
      <div class="two"><label>Colour<input type="color" data-f="color" value="${esc(d.color)}"></label><label>Symbols<input type="color" data-f="ink" value="${esc(d.ink)}"></label></div>
      <h3>Faces</h3><div class="faces">${d.faces.map((f, i) => `<div>${R.die(g, d, i)}<input data-face="${i}" value="${esc(f)}" aria-label="Face ${i + 1}"><button data-iconface="${i}" title="Choose an icon" aria-label="Icon for face ${i + 1}">${ico('star', 13)}</button></div>`).join('')}</div>
      <p class="hint">Write a number, a word or icons: [sword][sword] is two swords, and leaving it empty makes a blank face.</p>
      <div class="row"><button data-act="addface">Add a face</button><button data-act="delface" ${d.faces.length < 3 ? 'disabled' : ''}>Remove the last face</button><button data-act="numbers">Number the faces</button><button data-act="copy">Copy die</button><button data-act="del" class="danger">Delete die</button></div>`;
  },
  redraw() {
    const g = App.game, d = Dice.d;
    $$('.faces .die-svg').forEach((s, i) => { s.outerHTML = R.die(g, d, i); });
    const b = $(`[data-die="${d.id}"]`); $('.die-svg', b).outerHTML = R.die(g, d, d.faces.length - 1);
    $('span', b).innerHTML = `${esc(d.name)}<small>${d.faces.length} sides, ${d.n} in the game</small>`;
    Dice.odds();
  },
  symbols: () => [...new Set(App.game.dice.flatMap((d) => d.faces.flatMap((f) => Object.keys(C.readFace(f).sym))))].sort(),
  count: (d) => Dice.pool[d.id] ?? d.n,
  odds() {
    const g = App.game, box = $('#odds'), syms = Dice.symbols();
    if (Dice.what !== 'sum' && !syms.includes(Dice.what)) Dice.what = 'sum';
    if (Dice.what === 'sum' && syms.length && !g.dice.some((d) => d.faces.some((f) => C.readFace(f).num))) Dice.what = syms[0];
    const dice = g.dice.flatMap((d) => Array(Dice.count(d)).fill(d.faces.map((f) => C.faceValue(f, Dice.what))));
    const { dist, exact } = C.odds(dice, Dice.keep), mean = dist.reduce((a, [v, p]) => a + v * p, 0);
    if (Dice.want == null || !dist.some(([v]) => v === Dice.want)) Dice.want = dist.find(([v]) => v >= mean - 1e-9)?.[0] ?? null;
    const least = dist.reduce((a, [v, p]) => a + (v >= Dice.want ? p : 0), 0), pc = (p) => (p > 0 && p < 0.001 ? '<0.1%' : `${(p * 100).toFixed(1)}%`);
    const max = Math.max(...dist.map(([, p]) => p), 0.0001), W = 560, H = 170, bw = Math.min(44, W / Math.max(1, dist.length)), x0 = (W - bw * dist.length) / 2, every = Math.ceil(30 / bw);
    const sumText = Dice.what === 'sum' ? 'total' : Dice.what;
    box.innerHTML = `<div class="pool">${g.dice.map((d) => `<div>${R.die(g, d, d.faces.length - 1)}<button data-pool="-1" data-id="${d.id}" aria-label="One ${esc(d.name)} less">−</button><b>${Dice.count(d)}</b><button data-pool="1" data-id="${d.id}" aria-label="One ${esc(d.name)} more">+</button></div>`).join('')}</div>
      <div class="two"><label>Count<select data-o="what"><option value="sum">the numbers added up</option>${syms.map((s) => `<option value="${esc(s)}" ${s === Dice.what ? 'selected' : ''}>${esc(s)} symbols</option>`).join('')}</select></label><label>Use<select data-o="keep"><option value="0">all the dice</option>${dice.slice(1).map((_, i) => `<option value="${i + 1}" ${Dice.keep === i + 1 ? 'selected' : ''}>only the best ${i + 1 > 1 ? i + 1 : 'one'}</option>`).join('')}</select></label></div>
      ${dist.length ? `<p class="big"><b>${pc(least)}</b> chance of ${esc(sumText)} <b>${Dice.want}</b> or more. On average ${mean.toFixed(2)}.${exact ? '' : ' Estimated from 200,000 rolls.'}</p>
      <svg class="chart" viewBox="0 0 ${W} ${H + 24}" role="img" aria-label="Chance of each result, as a table below">${[0.5, 1].map((k) => `<path d="M0 ${H - k * (H - 22)}H${W}" class="gl"/><text x="0" y="${H - k * (H - 22) - 4}" class="gt">${pc(max * k)}</text>`).join('')}${dist.map(([v, p], i) => { const h = Math.max(1, p / max * (H - 22)), x = x0 + i * bw + 1, w = Math.max(1, bw - 2), r = Math.min(4, w / 2, h); return `<g data-want="${v}" class="${v >= Dice.want ? 'hit' : ''}"><title>${v}: ${pc(p)}</title><rect x="${x0 + i * bw}" y="0" width="${bw}" height="${H + 20}" fill="transparent"/><path class="bar" d="M${x} ${H}V${H - h + r}Q${x} ${H - h} ${x + r} ${H - h}H${x + w - r}Q${x + w} ${H - h} ${x + w} ${H - h + r}V${H}Z"/>${i % every ? '' : `<text x="${x + w / 2}" y="${H + 16}" text-anchor="middle">${v}</text>`}</g>`; }).join('')}<path d="M0 ${H}H${W}" class="ax"/></svg><p class="hint">Click a bar to ask about that result.</p>
      <details><summary>As a table</summary><table class="plain"><tr><th>Result</th><th>Exactly</th><th>Or more</th></tr>${dist.map(([v, p], i) => `<tr><td>${v}</td><td>${pc(p)}</td><td>${pc(dist.slice(i).reduce((a, x) => a + x[1], 0))}</td></tr>`).join('')}</table></details>` : '<p class="hint">Put at least one die in the roll.</p>'}`;
  },
  drawing() {
    const g = App.game, o = Dice.draw, decks = g.pieces.filter((p) => p.rows.length), p = decks.find((x) => x.id === o.pid) || decks[0];
    if (!p) { $('#draw').innerHTML = '<p class="hint">Make a deck first.</p>'; return; }
    o.pid = p.id;
    if (!p.cols.includes(o.col)) o.col = p.cols[0];
    const vals = [...new Set(p.rows.map((r) => r.v[o.col] ?? ''))];
    if (!vals.includes(o.val)) o.val = vals[0];
    const N = p.rows.reduce((a, r) => a + r.n, 0), K = p.rows.reduce((a, r) => a + (r.v[o.col] === o.val || (o.val === '' && !r.v[o.col]) ? r.n : 0), 0);
    const opt = (a, s) => a.map((x) => `<option value="${esc(x)}" ${x === s ? 'selected' : ''}>${esc(x || '(empty)')}</option>`).join('');
    $('#draw').innerHTML = `<div class="sentence">From <select data-w="pid" aria-label="Deck">${decks.map((x) => `<option value="${x.id}" ${x === p ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select> I draw <input type="number" min="1" max="${N}" data-w="n" value="${o.n}" aria-label="Cards drawn"> and want at least <input type="number" min="1" data-w="k" value="${o.k}" aria-label="Wanted"> where <select data-w="col" aria-label="Column">${opt(p.cols, o.col)}</select> is <select data-w="val" aria-label="Value">${opt(vals, o.val)}</select></div><p class="big" id="drawout"></p>`;
    $('#drawout').innerHTML = `<b>${(C.drawOdds(N, K, o.n, o.k) * 100).toFixed(1)}%</b> chance. ${K} of the ${N} cards fit.`;
  },
  input(e) {
    const t = e.target, s = t.dataset, d = Dice.d, val = t.value;
    if (s.f) { const v = s.f === 'n' ? (Number.isFinite(t.valueAsNumber) ? C.clamp(Math.round(t.valueAsNumber), 0, 30) : null) : val; if (v == null || d[s.f] === v) return; App.change(() => { d[s.f] = v; }, 'design', `die${d.id}.${s.f}`); Dice.redraw(); }
    if (s.face && d.faces[s.face] !== val) { App.change(() => { d.faces[s.face] = val; }, 'design', `face${d.id}.${s.face}`); Dice.redraw(); }
    if (e.type !== 'change') return;
    if (s.o) { Dice[s.o] = s.o === 'keep' ? +val : val; Dice.want = null; Dice.odds(); }
    if (s.w) { Dice.draw[s.w] = 'nk'.includes(s.w) ? C.clamp(Math.round(+val) || 1, 1, 9999) : val; Dice.drawing(); }
  },
  async click(e) {
    const bar = e.target.closest('[data-want]');
    if (bar) { Dice.want = +bar.dataset.want; Dice.odds(); return; }
    const b = e.target.closest('button');
    if (!b) return;
    const s = b.dataset, d = Dice.d, g = App.game;
    if (s.die) { Dice.did = s.die; App.show(); }
    if (s.pool) { const x = g.dice.find((q) => q.id === s.id); Dice.pool[x.id] = C.clamp(Dice.count(x) + +s.pool, 0, 20); Dice.keep = 0; Dice.odds(); }
    if (s.new) {
      let n = +s.new;
      if (s.new === 'other') { const r = await App.dialog('A die with any number of sides', '<label>Sides<input type="number" name="n" min="2" max="100" value="3" autofocus></label>', [['Cancel', ''], ['Add', 'ok', 'main']]); if (!r.v) return; n = C.clamp(Math.round(+r.data.n) || 6, 2, 100); }
      const x = Make.die(`${n}-sided die`, n); App.change(() => g.dice.push(x)); Dice.did = x.id; App.show();
    }
    if (s.iconface) { const n = await Design.pickIcon(); if (n) { App.change(() => { const i = +s.iconface, was = d.faces[i]; d.faces[i] = /\]$/.test(was) ? `${was}[${n}]` : `[${n}]`; }); App.show(); } }
    const acts = {
      addface: () => { if (d.faces.length < 100) d.faces.push(String(d.faces.length + 1)); }, delface: () => d.faces.pop(), numbers: () => { d.faces = d.faces.map((_, i) => String(i + 1)); },
      copy: () => { const x = { ...structuredClone(d), id: C.uid(), name: d.name + ' copy' }; g.dice.push(x); Dice.did = x.id; }, del: () => { g.dice = g.dice.filter((x) => x !== d); },
    };
    if (acts[s.act]) { App.change(acts[s.act]); App.show(); }
  },
};
