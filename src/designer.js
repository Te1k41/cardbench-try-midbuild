// "Cards & pieces": the card on a cutting mat, its layers, its settings, and the sheet with one row per card.
const Design = App.views.design = {
  pid: null, side: 'front', lid: null, rid: null, zoom: 1,
  reset() { Object.assign(Design, { pid: null, side: 'front', lid: null, rid: null, zoom: 1 }); },
  get p() { return App.game.pieces.find((x) => x.id === Design.pid); },
  get row() { return Design.p?.rows.find((r) => r.id === Design.rid); },
  get layer() { return Design.p?.[Design.side].layers.find((l) => l.id === Design.lid); },
  change(fn, key) { App.change(fn, 'design', key); },

  show(v) {
    const g = App.game;
    if (!Design.p) { Design.pid = g.pieces[0]?.id; Design.lid = null; }
    const p = Design.p;
    if (!p) {
      v.innerHTML = '<div class="empty"><h2>No pieces yet</h2><p>Add a deck of cards, tokens, tiles or a board.</p><button class="main" data-d="addpiece">Add a piece</button></div>';
      v.onclick = Design.click; return;
    }
    if (!Design.row) Design.rid = p.rows[0]?.id;
    v.innerHTML = `<aside class="left"><section><div class="head"><h2>Pieces</h2><button data-d="addpiece">Add</button></div><ul class="list" id="pieces"></ul></section>
      <section class="grow"><div class="head"><h2>Layers</h2></div><div class="addbar">${[['text', 'Text'], ['image', 'Picture'], ['icon', 'Icon'], ['rect', 'Box'], ['ellipse', 'Oval']].map(([t, n]) => `<button data-add="${t}">${n}</button>`).join('')}</div><ul class="list" id="layers"></ul></section></aside>
      <section class="mid"><div class="bench"><div class="benchbar"><div class="seg" id="sides"><button data-side="front">Front</button><button data-side="back">Back</button></div><button data-d="prev" aria-label="Previous card" title="Previous card">${'‹'}</button><span id="which"></span><button data-d="next" aria-label="Next card" title="Next card">›</button><span class="sp"></span><button data-d="zout" aria-label="Smaller">−</button><button data-d="zfit">Fit</button><button data-d="zin" aria-label="Bigger">+</button></div><div class="mat" id="mat"><div id="card"></div></div><div id="warn" role="status"></div></div>
      <div class="sheet"><div class="sheetbar"><h2>Sheet</h2><span class="hint">One row is one card. Put a column on the card by writing its name in braces, like {${esc(p.cols[0] || 'Name')}}.</span><span class="sp"></span><button data-d="addrow">Add card</button><button data-d="addcol">Add column</button><button data-d="import">Import Excel or CSV…</button><button data-d="csv">Save as CSV</button></div><div class="grid" id="grid"></div></div></section>
      <aside class="right" id="props"></aside>`;
    v.onclick = Design.click;
    $('#mat').onpointerdown = Design.down;
    v.oninput = Design.input; v.onchange = Design.input;
    $('#grid').addEventListener('focusin', Design.focus);
    $('#grid').addEventListener('paste', Design.paste);
    $('#grid').addEventListener('keydown', Design.gridKey);
    Design.lists(); Design.grid(); Design.props(); Design.draw();
  },

  lists() {
    const g = App.game, p = Design.p, icon = { text: 'book', image: 'mountain', icon: 'star', rect: 'card', ellipse: 'circle' };
    $('#pieces').innerHTML = g.pieces.map((x) => `<li class="${x === p ? 'on' : ''}"><button data-piece="${x.id}"><span>${esc(x.name)}</span><small>${x.rows.reduce((a, r) => a + r.n, 0)}</small></button></li>`).join('');
    const ls = p[Design.side].layers;
    $('#layers').innerHTML = ls.map((l, i) => `<li class="${l.id === Design.lid ? 'on' : ''} ${l.hide ? 'off' : ''}"><button data-layer="${l.id}">${ico(icon[l.type], 13)}<span>${esc(l.name)}</span></button><button data-act="up" data-id="${l.id}" ${i === ls.length - 1 ? 'disabled' : ''} title="Bring forward" aria-label="Bring ${esc(l.name)} forward">↑</button><button data-act="down" data-id="${l.id}" ${i ? '' : 'disabled'} title="Send back" aria-label="Send ${esc(l.name)} back">↓</button><button data-act="hide" data-id="${l.id}" aria-pressed="${l.hide}" title="${l.hide ? 'Show' : 'Hide'}" aria-label="${l.hide ? 'Show' : 'Hide'} ${esc(l.name)}">${ico('eye', 13)}</button><button data-act="lock" data-id="${l.id}" aria-pressed="${l.lock}" class="${l.lock ? 'is' : ''}" title="${l.lock ? 'Unlock' : 'Lock in place'}" aria-label="${l.lock ? 'Unlock' : 'Lock'} ${esc(l.name)}">${ico('key', 13)}</button></li>`).reverse().join('') || '<li class="hint">This side is empty. Add something above.</li>';
  },

  // ---- the card on the mat ----
  scale() {
    const m = $('#mat'), p = Design.p;
    return Math.max(0.2, Math.min((m.clientWidth - 70) / p.w, (m.clientHeight - 50) / p.h) * Design.zoom);
  },
  draw() {
    const g = App.game, p = Design.p, k = Design.k = Design.scale(), box = $('#card'), problems = [];
    box.style.width = p.w * k + 'px'; box.style.height = p.h * k + 'px';
    $('#mat').style.setProperty('--mm', k * 10 + 'px');
    const l = Design.layer, inset = Math.min(3, p.w / 10);
    let over = p.shape === 'rect' ? `<rect class="safe" x="${inset}" y="${inset}" width="${p.w - 2 * inset}" height="${p.h - 2 * inset}"/>` : '';
    for (const x of Design.guides || []) over += x.v != null ? `<path class="guide" d="M${x.v} -5V${p.h + 5}"/>` : `<path class="guide" d="M-5 ${x.h}H${p.w + 5}"/>`;
    if (l) {
      const h = 5 / k;
      over += `<g transform="translate(${l.x} ${l.y}) rotate(${l.rot} ${l.w / 2} ${l.h / 2})"><rect class="sel" width="${l.w}" height="${l.h}"/>${l.lock ? '' : [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]].map(([a, b]) => `<rect class="hdl" data-hdl="${a},${b}" x="${a * l.w - h}" y="${b * l.h - h}" width="${2 * h}" height="${2 * h}"/>`).join('')}</g>`;
    }
    box.innerHTML = R.face(g, p, Design.row, Design.side, { edit: true }, problems) + `<svg class="over" viewBox="0 0 ${p.w} ${p.h}">${over}</svg>`;
    const i = p.rows.indexOf(Design.row);
    $('#which').textContent = p.rows.length ? `${i + 1} of ${p.rows.length}` : 'no cards yet';
    $('#warn').innerHTML = problems.length ? esc(problems[0] + (problems.length > 1 ? `, and ${problems.length - 1} more` : '')) : '';
    $$('#sides button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.side === Design.side));
  },
  mm(e) { const r = $('#card').getBoundingClientRect(); return [(e.clientX - r.left) / Design.k, (e.clientY - r.top) / Design.k]; },
  hit(x, y) {
    return Design.p[Design.side].layers.filter((l) => {
      if (l.lock || !R.shown(l, Design.row)) return false;
      const a = -l.rot * Math.PI / 180, dx = x - l.x - l.w / 2, dy = y - l.y - l.h / 2, pad = 1;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= l.w / 2 + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= l.h / 2 + pad;
    }).at(-1);
  },
  down(e) {
    if (e.button) return;
    document.activeElement?.blur();
    const [x, y] = Design.mm(e), hd = e.target.dataset?.hdl;
    let l = Design.layer;
    if (!hd) {
      const hit = Design.hit(x, y);
      // Keep dragging what is selected, even when something lies on top of it.
      const inside = l && !l.lock && !l.rot && x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h;
      if (!inside || (hit && hit.w * hit.h < l.w * l.h)) l = hit;
      if (l?.id !== Design.lid) { Design.lid = l?.id ?? null; Design.lists(); Design.props(); Design.draw(); }
    }
    if (!l) return;
    e.preventDefault();
    const from = { ...l }, key = 'drag' + C.uid(), p = Design.p;
    const [ha, hb] = hd ? hd.split(',').map(Number) : [];
    const move = (ev) => {
      let [dx, dy] = Design.mm(ev); dx -= x; dy -= y;
      if (Math.hypot(dx, dy) * Design.k < 3 && !move.on) return;
      move.on = true;
      Design.change(() => { if (hd) Design.resize(l, from, ha, hb, dx, dy, ev); else Design.moveTo(l, from.x + dx, from.y + dy, p, ev.altKey); }, key);
      App.lastAt = Date.now() + 1e6; // the whole drag is one undo step
      Design.draw(); Design.numbers();
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); App.lastKey = ''; Design.guides = []; if (Design.p) Design.draw(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },
  moveTo(l, x, y, p, free) {
    const r = (n) => Math.round(n * 2) / 2, near = 5 / Design.k;
    Design.guides = [];
    if (!free) {
      x = r(x); y = r(y);
      const snap = (v, size, total, name) => {
        for (const [at, off] of [[total / 2, size / 2], [0, 0], [total, size]]) if (Math.abs(v + off - at) < near) { Design.guides.push({ [name]: at }); return at - off; }
        return v;
      };
      x = snap(x, l.w, p.w, 'v'); y = snap(y, l.h, p.h, 'h');
    }
    l.x = +x.toFixed(2); l.y = +y.toFixed(2);
  },
  resize(l, o, ha, hb, dx, dy, ev) {
    const a = o.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos, r = (n) => (ev.altKey ? n : Math.round(n * 2) / 2);
    let w = Math.max(0.5, r(o.w + (ha === 1 ? lx : ha === 0 ? -lx : 0))), h = Math.max(0.5, r(o.h + (hb === 1 ? ly : hb === 0 ? -ly : 0)));
    if (ev.shiftKey && ha !== 0.5 && hb !== 0.5) h = w * o.h / o.w;
    const mx = (w - o.w) / 2 * (ha === 0 ? -1 : ha === 1 ? 1 : 0), my = (h - o.h) / 2 * (hb === 0 ? -1 : hb === 1 ? 1 : 0);
    const cx = o.x + o.w / 2 + mx * cos - my * sin, cy = o.y + o.h / 2 + mx * sin + my * cos;
    Object.assign(l, { w: +w.toFixed(2), h: +h.toFixed(2), x: +(cx - w / 2).toFixed(2), y: +(cy - h / 2).toFixed(2) });
  },
  numbers() { const l = Design.layer; if (l) for (const k of ['x', 'y', 'w', 'h']) { const i = $(`#props [data-l="${k}"]`); if (i) i.value = l[k]; } },

  // ---- settings on the right ----
  props() {
    const g = App.game, p = Design.p, l = Design.layer, box = $('#props');
    const cols = p.cols.map((c) => `<button type="button" data-ins="{${esc(c)}}">{${esc(c)}}</button>`).join('');
    const color = (k, t, v, hint = '') => `<label>${t}<span class="color"><input type="color" data-swatch="${k}" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff'}" aria-label="Pick: ${t}"><input data-l="${k}" value="${esc(v)}" placeholder="none" list="colcols">${hint}</span></label>`;
    const num = (k, t, step = 0.5) => `<label>${t}<input type="number" data-l="${k}" value="${l[k]}" step="${step}"></label>`;
    const sel = (k, t, opts) => `<label>${t}<select data-l="${k}">${opts.map(([v, n]) => `<option value="${esc(v)}" ${l[k] === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    const list = `<datalist id="colcols">${p.cols.map((c) => `<option value="{${esc(c)}}">`).join('')}</datalist>`;
    if (!l) {
      box.innerHTML = `${list}<h2>Piece</h2><label>Name<input data-p="name" value="${esc(p.name)}"></label>
        <div class="two"><label>Width, mm<input type="number" data-p="w" value="${Math.round(p.w)}" step="1" min="5"></label><label>Height, mm<input type="number" data-p="h" value="${Math.round(p.h)}" step="1" min="5"></label></div>
        <div class="two"><label>Shape<select data-p="shape">${[['rect', 'Rectangle'], ['circle', 'Round'], ['hex', 'Hexagon']].map(([v, n]) => `<option value="${v}" ${p.shape === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Corners, mm<input type="number" data-p="radius" value="${p.radius}" step="0.5" min="0"></label></div>
        <label>Used as<select data-p="kind">${[['card', 'Cards'], ['token', 'Tokens'], ['tile', 'Tiles'], ['board', 'Board']].map(([v, n]) => `<option value="${v}" ${p.kind === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        ${color('bg', `Colour of the ${Design.side}`, p[Design.side].bg)}
        <div class="row"><button data-d="copyside">Copy this side to the ${Design.side === 'front' ? 'back' : 'front'}</button><button data-d="copypiece">Copy piece</button><button data-d="delpiece" class="danger">Delete piece</button></div>
        <p class="hint">Click something on the card to change it. A colour can also come from the sheet: write a column name in braces.</p>`;
      return;
    }
    let own = '';
    if (l.type === 'text') {
      own = `<label>Text<textarea data-l="text" rows="4" id="ltext">${esc(l.text)}</textarea></label><div class="chips">${cols}<button type="button" data-d="icontext">Icon…</button></div>
        <label>Font<select data-l="font">${[...Object.keys(R.FONTS), ...g.fonts.map((f) => f.name)].map((f) => `<option ${f === l.font ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label><button data-d="font">Add a font file…</button>
        <div class="two">${num('size', 'Size, pt')}${color('color', 'Colour', l.color)}</div>
        <div class="two">${sel('align', 'Across', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']])}${sel('valign', 'Down', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']])}</div>
        <div class="checks"><label><input type="checkbox" data-l="bold" ${l.bold ? 'checked' : ''}>Bold</label><label><input type="checkbox" data-l="italic" ${l.italic ? 'checked' : ''}>Italic</label><label><input type="checkbox" data-l="shrink" ${l.shrink ? 'checked' : ''}>Shrink to fit</label></div>
        <p class="hint">Write **two stars** around words to make them bold, and [sword] for an icon.</p>`;
    } else if (l.type === 'image') {
      own = `<label>Picture<input data-l="src" value="${esc(l.src)}" placeholder="none yet" list="colcols"></label><div class="chips"><button type="button" class="main" data-d="picture">Choose…</button>${cols}</div><p class="hint">Choose one picture for every card, or a column that holds the file name of each card’s own picture.</p>
        <div class="two">${sel('fit', 'Fit', [['cover', 'Fill the box'], ['contain', 'Show all of it']])}${num('radius', 'Corners, mm')}</div>`;
    } else if (l.type === 'icon') {
      own = `<label>Icon<input data-l="icon" value="${esc(l.icon)}" list="colcols"></label><div class="chips"><button type="button" class="main" data-d="icon">Choose…</button>${cols}</div>${color('color', 'Colour', l.color)}`;
    } else own = `${color('fill', 'Inside', l.fill)}${color('stroke', 'Line', l.stroke)}<div class="two">${num('sw', 'Line, mm', 0.1)}${l.type === 'rect' ? num('radius', 'Corners, mm') : ''}</div>`;
    box.innerHTML = `${list}<h2>Layer</h2><label>Name<input data-l="name" value="${esc(l.name)}"></label>${own}
      <div class="four">${num('x', 'Left')}${num('y', 'Top')}${num('w', 'Width')}${num('h', 'Height')}</div><div class="two">${num('rot', 'Turn, °', 5)}${num('opacity', 'Solid, %', 5)}</div>
      <label>Show it<select data-l="showIf"><option value="">on every card</option>${p.cols.map((c) => `<option value="${esc(c)}" ${l.showIf === c ? 'selected' : ''}>only when “${esc(c)}” is filled in</option>`).join('')}</select></label>
      <div class="row"><button data-d="centre">Centre on card</button><button data-d="fill">Fill the card</button><button data-d="duplayer">Copy</button><button data-d="dellayer" class="danger">Delete</button></div>`;
  },
  input(e) {
    const t = e.target, p = Design.p, d = t.dataset;
    if (d.cell != null) { if (e.type === 'input') Design.cell(t); return; }
    if (d.col != null) { if (e.type === 'change') Design.renameCol(d.col, t.value); return; }
    if (d.swatch) { const i = $(`#props [data-l="${d.swatch}"]`); if (i.value !== t.value) { i.value = t.value; Design.input({ target: i, type: 'input' }); } return; }
    const k = d.l || d.p;
    if (!k || (e.type === 'change' && !t.matches('select, [type=checkbox]') && t.type !== 'number')) return;
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.type === 'number') {
      if (!Number.isFinite(t.valueAsNumber)) { if (e.type === 'change') Design.props(); return; }
      v = t.valueAsNumber;
      const lim = { w: d.p ? [5, 1200] : [0.1, 2000], h: d.p ? [5, 1200] : [0.1, 2000], size: [1, 400], opacity: [0, 100], radius: [0, 200], sw: [0, 50] }[k] || [-2000, 2000];
      if (v < lim[0] || v > lim[1]) { if (e.type === 'change') { v = C.clamp(v, ...lim); t.value = v; } else return; }
    }
    const target = d.p ? p : k === 'bg' ? p[Design.side] : Design.layer;
    if (!target || target[k] === v) return;
    Design.change(() => { target[k] = v; }, `${target.id || Design.side}.${k}`);
    if (['fill', 'stroke', 'color', 'bg'].includes(k)) { const s = $(`#props [data-swatch="${k}"]`); if (s && /^#[0-9a-f]{6}$/i.test(v)) s.value = v; }
    if (k === 'name') Design.lists();
    if (['src', 'icon', 'fill', 'stroke', 'color', 'bg'].includes(k)) Design.grid();
    Design.draw();
  },
  insert(s) {
    const l = Design.layer, k = { text: 'text', image: 'src', icon: 'icon' }[l?.type];
    if (!k) return;
    const i = $(`#props [data-l="${k}"]`);
    if (l.type === 'text') { const a = i.selectionStart ?? i.value.length; i.setRangeText(s, a, i.selectionEnd ?? a, 'end'); i.focus(); } else i.value = s;
    Design.input({ target: i, type: 'input' });
  },
  async pickIcon() {
    let got = null;
    await App.dialog('Icons', `<div class="icons">${Object.keys(ICONS).map((n) => `<button type="button" data-i="${n}">${ico(n, 28)}<span>${n}</span></button>`).join('')}</div>`, [['Close', '']], (d) => { d.classList.add('wide'); d.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { got = b.dataset.i; d.close(); } }); });
    return got;
  },

  // ---- the sheet ----
  // A column is a picture or colour column when a layer uses it that way.
  colKind(c) {
    const p = Design.p, t = `{${c}}`;
    for (const s of ['front', 'back']) {
      if (p[s].bg.trim() === t) return 'color';
      for (const l of p[s].layers) {
        if (l.type === 'image' && l.src.trim() === t) return 'image';
        if (l.type === 'icon' && l.icon.trim() === t) return 'icon';
        if ([l.fill, l.stroke, l.color].some((x) => x?.trim() === t)) return 'color';
      }
    }
    return 'text';
  },
  grid() {
    const p = Design.p, box = $('#grid');
    if (!box) return;
    const kinds = p.cols.map(Design.colKind);
    box.innerHTML = `<table><thead><tr><th></th><th class="n">Copies</th>${p.cols.map((c, i) => `<th><input data-col="${i}" value="${esc(c)}" aria-label="Name of column ${i + 1}"><button data-delcol="${i}" title="Delete this column" aria-label="Delete column ${esc(c)}">×</button></th>`).join('')}</tr></thead><tbody>${p.rows.map((r, y) => `<tr data-row="${r.id}" class="${r.id === Design.rid ? 'on' : ''}"><td class="tools"><button data-duprow="${r.id}" title="Copy this card" aria-label="Copy card ${y + 1}">+</button><button data-delrow="${r.id}" title="Delete this card" aria-label="Delete card ${y + 1}">×</button></td><td class="n"><input data-cell="${y},-1" value="${r.n}" inputmode="numeric" aria-label="Copies of card ${y + 1}"></td>${p.cols.map((c, x) => {
      const v = r.v[c] ?? '';
      const pick = kinds[x] === 'image' ? `<button class="cellpick" data-cellpic="${y},${x}" title="Choose a picture" aria-label="Choose a picture for card ${y + 1}">${R.asset(App.game, v) ? `<img src="${R.href(App.game, R.asset(App.game, v))}" alt="">` : ico('mountain', 14)}</button>`
        : kinds[x] === 'color' ? `<input type="color" class="cellpick" data-cellcol="${y},${x}" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff'}" aria-label="Pick a colour for card ${y + 1}">`
          : kinds[x] === 'icon' ? `<button class="cellpick" data-cellicon="${y},${x}" title="Choose an icon" aria-label="Choose an icon for card ${y + 1}">${Object.hasOwn(ICONS, v) ? ico(v, 16) : ico('star', 14)}</button>` : '';
      return `<td><div class="pickcell">${pick}<textarea rows="1" data-cell="${y},${x}" aria-label="${esc(c)}, card ${y + 1}">${esc(v)}</textarea></div></td>`;
    }).join('')}</tr>`).join('')}</tbody></table>${p.rows.length ? '' : '<p class="hint">No cards yet. Add one, or paste rows from Excel or Google Sheets after adding the first.</p>'}`;
    $$('.cellpick[type=color]', box).forEach((i) => { i.oninput = (e) => { e.stopPropagation(); const [y, x] = i.dataset.cellcol.split(',').map(Number); const t = $(`[data-cell="${y},${x}"]`, box); t.value = i.value; Design.cell(t); }; i.onchange = (e) => e.stopPropagation(); });
  },
  cell(t) {
    const [y, x] = t.dataset.cell.split(',').map(Number), p = Design.p, r = p.rows[y];
    Design.change(() => { if (x < 0) r.n = C.copies(t.value); else r.v[p.cols[x]] = t.value; }, `cell${r.id}.${x}`);
    const sw = $(`[data-cellcol="${y},${x}"]`);
    if (sw && /^#[0-9a-f]{6}$/i.test(t.value)) sw.value = t.value;
    if (x < 0) Design.lists();
    Design.draw();
  },
  focus(e) {
    const tr = e.target.closest('tr[data-row]');
    if (!tr || tr.dataset.row === Design.rid) return;
    Design.rid = tr.dataset.row;
    $$('#grid tr.on').forEach((x) => x.classList.remove('on')); tr.classList.add('on');
    Design.draw();
  },
  go(y, x) { const t = $(`#grid [data-cell="${y},${x}"]`); if (t) { t.focus(); t.select(); } },
  gridKey(e) {
    if (e.target.dataset.cell == null) return;
    const [y, x] = e.target.dataset.cell.split(',').map(Number);
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      if (y === Design.p.rows.length - 1 && !e.ctrlKey) Design.addRow();
      Design.go(y + 1, x);
    }
  },
  paste(e) {
    const text = e.clipboardData.getData('text/plain');
    if (e.target.dataset.cell == null || !/[\t]|\n./.test(text)) return;
    e.preventDefault();
    const [y0, x0] = e.target.dataset.cell.split(',').map(Number), p = Design.p;
    // Pasted text is always tab separated; commas are part of the words.
    const t = text.includes('\t') ? C.parseTable(text) : C.parseTable(text.replace(/\r\n?/g, '\n').split('\n').map((l) => `"${l.replace(/"/g, '""')}"`).join('\n'));
    Design.change(() => t.forEach((line, dy) => {
      while (p.rows.length <= y0 + dy) p.rows.push(Make.row());
      line.forEach((v, dx) => {
        const x = x0 + dx;
        if (x < 0) { p.rows[y0 + dy].n = C.copies(v); return; }
        while (p.cols.length <= x) p.cols.push(Design.newCol());
        p.rows[y0 + dy].v[p.cols[x]] = v;
      });
    }));
    Design.lists(); Design.grid(); Design.props(); Design.draw(); Design.go(y0, x0);
  },
  newCol(name = 'Column') { let n = name, i = 2; while (Design.p.cols.includes(n)) n = `${name} ${i++}`; return n; },
  addRow() { const r = Make.row(); Design.change(() => Design.p.rows.push(r)); Design.rid = r.id; Design.lists(); Design.grid(); Design.draw(); },
  renameCol(i, name) {
    const p = Design.p, a = p.cols[i], b = name.replace(/[{}]/g, '').trim();
    if (b === a) return;
    if (!b || p.cols.includes(b)) { App.toast(b ? `There is already a column called “${b}”.` : 'A column needs a name.'); Design.grid(); return; }
    Design.change(() => {
      p.cols[i] = b;
      for (const r of p.rows) { r.v[b] = r.v[a] ?? ''; delete r.v[a]; }
      for (const s of ['front', 'back']) {
        p[s].bg = C.renameColumn(p[s].bg, a, b);
        for (const l of p[s].layers) { for (const k of ['text', 'src', 'icon', 'fill', 'stroke', 'color']) if (k in l) l[k] = C.renameColumn(l[k], a, b); if (l.showIf === a) l.showIf = b; }
      }
    });
    Design.grid(); Design.props(); Design.draw();
  },
  async importSheet() {
    const [f] = await App.pick('.csv,.tsv,.txt,.xlsx');
    if (!f) return;
    let t;
    try { t = /\.xlsx$/i.test(f.name) ? await Design.xlsx(await f.arrayBuffer()) : C.parseTable(await f.text()); } catch { t = null; }
    if (!t || t.length < 2) { App.dialog('Nothing to import', '<p>The file needs a first line with column names and at least one line below it. Old .xls files have to be saved as .xlsx or CSV first.</p>'); return; }
    const got = C.tableToRows(t), p = Design.p;
    const r = await App.dialog(`${got.rows.length} cards found`, `<p>Columns: ${got.cols.map(esc).join(', ')}.</p><p>Replace the ${p.rows.length} cards in “${esc(p.name)}”, or add to them?</p>`, [['Cancel', ''], ['Add', 'add'], ['Replace', 'swap', 'main']]);
    if (!r.v) return;
    Design.change(() => {
      if (r.v === 'swap') { const used = p.cols.filter((c) => Design.colUsed(c) && !got.cols.includes(c)); p.cols = [...got.cols, ...used]; p.rows = got.rows; } else { p.cols.push(...got.cols.filter((c) => !p.cols.includes(c))); p.rows.push(...got.rows); }
    });
    Design.rid = got.rows[0].id; App.show();
    App.toast(`${got.rows.length} cards imported.`);
  },
  colUsed(c) { const p = Design.p; return ['front', 'back'].some((s) => [p[s].bg, ...p[s].layers.flatMap((l) => [l.text, l.src, l.icon, l.fill, l.stroke, l.color, `{${l.showIf}}`])].some((x) => C.columnsIn(x).includes(c))); },
  async xlsx(buf) {
    const read = await C.unzip(buf), xml = async (n) => { const s = await read(n); return s && new DOMParser().parseFromString(s, 'application/xml'); };
    const tags = (el, n) => [...(el?.getElementsByTagNameNS('*', n) || [])];
    const words = (si) => tags(si, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
    const shared = tags(await xml('xl/sharedStrings.xml'), 'si').map(words);
    // The first sheet in the workbook's own order, whatever its file is called.
    const rid = tags(await xml('xl/workbook.xml'), 'sheet')[0]?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const target = tags(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target') || 'worksheets/sheet1.xml';
    const doc = await xml(target.startsWith('/') ? target.slice(1) : 'xl/' + target), out = [];
    for (const row of tags(doc, 'row')) {
      const line = [];
      for (const c of tags(row, 'c')) {
        const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, v = tags(c, 'v')[0]?.textContent ?? '', type = c.getAttribute('t');
        line[col < 0 ? line.length : col] = type === 's' ? shared[+v] ?? '' : type === 'inlineStr' ? words(c) : type === 'b' ? (v === '1' ? 'yes' : 'no') : v;
      }
      out.push(Array.from(line, (x) => x ?? ''));
    }
    while (out.length && out[0].every((x) => x === '')) out.shift();
    return out;
  },

  // ---- buttons ----
  async click(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, g = App.game, p = Design.p, l = Design.layer, all = () => { Design.lists(); Design.props(); Design.draw(); };
    if (d.piece) { Design.pid = d.piece; Design.lid = Design.rid = null; Design.zoom = 1; App.show(); return; }
    if (d.layer) { Design.lid = d.layer; all(); return; }
    if (d.side) { Design.side = d.side; Design.lid = null; all(); return; }
    if (d.ins) { Design.insert(d.ins); return; }
    if (d.add) {
      const n = Make.layer(d.add), k = Math.min(1, p.w / 63.5);
      n.w = +(n.w * k).toFixed(1); n.h = +(n.h * k).toFixed(1); n.x = +((p.w - n.w) / 2).toFixed(1); n.y = +((p.h - n.h) / 2).toFixed(1);
      Design.change(() => p[Design.side].layers.push(n)); Design.lid = n.id; all(); return;
    }
    if (d.act) {
      const a = p[Design.side].layers, i = a.findIndex((x) => x.id === d.id);
      Design.change(() => { if (d.act === 'up') a.splice(i + 1, 0, a.splice(i, 1)[0]); if (d.act === 'down') a.splice(i - 1, 0, a.splice(i, 1)[0]); if (d.act === 'hide') a[i].hide = !a[i].hide; if (d.act === 'lock') a[i].lock = !a[i].lock; });
      all(); return;
    }
    if (d.duprow) { const i = p.rows.findIndex((r) => r.id === d.duprow), n = { ...structuredClone(p.rows[i]), id: C.uid() }; Design.change(() => p.rows.splice(i + 1, 0, n)); Design.rid = n.id; Design.grid(); all(); return; }
    if (d.delrow) { const i = p.rows.findIndex((r) => r.id === d.delrow); Design.change(() => p.rows.splice(i, 1)); if (Design.rid === d.delrow) Design.rid = (p.rows[i] || p.rows[i - 1])?.id; Design.grid(); all(); return; }
    if (d.delcol) { const c = p.cols[d.delcol]; if (p.cols.length === 1) { App.toast('A sheet needs at least one column.'); return; } Design.change(() => { p.cols.splice(d.delcol, 1); p.rows.forEach((r) => delete r.v[c]); [p.front, p.back].forEach((f) => f.layers.forEach((x) => { if (x.showIf === c) x.showIf = ''; })); }); Design.grid(); all(); App.toast(`Column “${c}” deleted. Ctrl+Z brings it back.`); return; }
    if (d.cellpic || d.cellicon) { const n = d.cellpic ? await App.pickPicture() : await Design.pickIcon(); if (n) { const t = $(`[data-cell="${d.cellpic || d.cellicon}"]`); t.value = n; Design.cell(t); Design.grid(); } return; }
    const step = (n) => { const i = p.rows.indexOf(Design.row) + n; if (p.rows[i]) { Design.rid = p.rows[i].id; $$('#grid tr[data-row]').forEach((r) => r.classList.toggle('on', r.dataset.row === Design.rid)); $('#grid tr.on')?.scrollIntoView({ block: 'nearest' }); Design.draw(); } };
    const acts = {
      prev: () => step(-1), next: () => step(1),
      zin: () => { Design.zoom = Math.min(8, Design.zoom * 1.25); Design.draw(); }, zout: () => { Design.zoom = Math.max(0.3, Design.zoom / 1.25); Design.draw(); }, zfit: () => { Design.zoom = 1; Design.draw(); },
      addrow: Design.addRow, import: Design.importSheet,
      addcol: () => { Design.change(() => p.cols.push(Design.newCol())); Design.grid(); Design.props(); const i = $$('#grid [data-col]').at(-1); i.focus(); i.select(); },
      csv: () => App.download(`${App.fileName(p.name)}.csv`, '\ufeff' + C.toCSV([['Copies', ...p.cols], ...p.rows.map((r) => [String(r.n), ...p.cols.map((c) => r.v[c] ?? '')])]), 'text/csv'),
      picture: async () => { const n = await App.pickPicture(); if (n) Design.insert(n); }, icon: async () => { const n = await Design.pickIcon(); if (n) Design.insert(n); }, icontext: async () => { const n = await Design.pickIcon(); if (n) Design.insert(`[${n}]`); },
      font: async () => { const [f] = await App.pick('.ttf,.otf,.woff,.woff2'); if (!f) return; const name = f.name.replace(/\.\w+$/, ''); if (!g.fonts.some((x) => x.name === name)) { const font = { name, data: (await App.readURL(f)).replace(/^data:[^;,]*/, 'data:font/ttf') }; g.fonts.push(font); await App.loadFont(font); } Design.change(() => { l.font = name; }); Design.props(); Design.draw(); },
      centre: () => { Design.change(() => { l.x = +((p.w - l.w) / 2).toFixed(2); l.y = +((p.h - l.h) / 2).toFixed(2); }); all(); },
      fill: () => { Design.change(() => Object.assign(l, { x: -3, y: -3, w: p.w + 6, h: p.h + 6, rot: 0 })); all(); },
      duplayer: () => { const n = { ...l, id: C.uid(), name: l.name + ' copy', x: l.x + 2, y: l.y + 2 }; Design.change(() => p[Design.side].layers.push(n)); Design.lid = n.id; all(); },
      dellayer: () => { Design.change(() => { p[Design.side].layers = p[Design.side].layers.filter((x) => x !== l); }); Design.lid = null; all(); },
      copyside: () => { const to = Design.side === 'front' ? 'back' : 'front'; Design.change(() => { p[to] = structuredClone(p[Design.side]); p[to].layers.forEach((x) => { x.id = C.uid(); }); }); Design.side = to; all(); },
      copypiece: () => { const n = structuredClone(p); n.id = C.uid(); n.name += ' copy'; n.rows.forEach((r) => { r.id = C.uid(); }); [n.front, n.back].forEach((f) => f.layers.forEach((x) => { x.id = C.uid(); })); Design.change(() => g.pieces.push(n)); Design.pid = n.id; App.show(); },
      delpiece: () => { Design.change(() => { g.pieces = g.pieces.filter((x) => x !== p); }); Design.pid = null; App.show(); App.toast(`“${p.name}” deleted. Ctrl+Z brings it back.`); },
      addpiece: async () => {
        const r = await App.dialog('Add a piece', `<label>What is it?<select name="k">${Object.keys(Make.KINDS).map((k) => `<option value="${esc(k)}">${esc(k.replace('|', ', '))}</option>`).join('')}</select></label><label>Name<input name="n" placeholder="Monsters, Coins, Map…"></label><p class="hint">Any size can be changed afterwards.</p>`, [['Cancel', ''], ['Add', 'ok', 'main']]);
        if (!r.v) return;
        const n = Make.piece(r.data.n.trim() || r.data.k.split('|')[0], Make.KINDS[r.data.k], Make.KINDS[r.data.k].kind === 'card' ? ['Name', 'Rules'] : ['Name']);
        Design.change(() => g.pieces.push(n)); Design.pid = n.id; Design.lid = null; Design.side = 'front'; App.show();
      },
    };
    await acts[d.d]?.();
  },
  key(e, k) {
    const l = Design.layer;
    if (k === 'escape') { Design.lid = null; Design.lists(); Design.props(); Design.draw(); }
    if (!l) return;
    const n = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (n && !l.lock) { e.preventDefault(); const s = e.shiftKey ? 5 : 0.5; Design.change(() => { l.x += n[0] * s; l.y += n[1] * s; }, 'nudge' + l.id); Design.draw(); Design.numbers(); }
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); $('[data-d=dellayer]').click(); }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); $('[data-d=duplayer]').click(); }
  },
};
window.addEventListener('resize', () => { if (App.game && App.tab === 'design' && Design.p) Design.draw(); });
