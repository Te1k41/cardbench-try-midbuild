// The frame around everything: home page, tabs, saving, undo, dialogs.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = C.esc;
const ico = (n, s = 16) => `<svg class="ico" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ICONS[n]}"/></svg>`;

const App = {
  game: null, tab: 'design', views: {}, undo: { design: [], table: [] }, redo: { design: [], table: [] }, lastKey: '', lastAt: 0, timer: 0, dirty: false,
  TABS: [['sketch', 'Sketch'], ['design', 'Cards & pieces'], ['dice', 'Dice & odds'], ['table', 'Play'], ['test', 'Playtest'], ['print', 'Print']],

  // ---- changes, undo and saving ----
  snap(scope) { const { assets, fonts, table, setup, rev, updated, ...rest } = App.game; return JSON.stringify(scope === 'table' ? table : rest); },
  // Every edit goes through here. Same key within a second counts as one undo step.
  change(fn, scope = 'design', key = '') {
    const now = Date.now();
    if (!key || key !== App.lastKey || now - App.lastAt > 1000) {
      App.undo[scope].push(App.snap(scope));
      if (App.undo[scope].length > 80) App.undo[scope].shift();
    }
    App.redo[scope] = []; App.lastKey = key; App.lastAt = now;
    fn(); App.touch(); App.undoButtons();
  },
  scope: () => (App.tab === 'table' ? 'table' : 'design'),
  step(from, to) {
    const s = App.scope(), was = App[from][s].pop();
    if (was === undefined) return;
    App[to][s].push(App.snap(s));
    if (s === 'table') App.game.table = JSON.parse(was); else Object.assign(App.game, JSON.parse(was));
    App.lastKey = ''; App.touch(); App.show();
  },
  undoButtons() { const s = App.scope(); $('#undo').disabled = !App.undo[s].length; $('#redo').disabled = !App.redo[s].length; },
  touch() { App.dirty = true; App.status('Saving…'); clearTimeout(App.timer); App.timer = setTimeout(App.save, 400); },
  async save() {
    clearTimeout(App.timer);
    if (App.saving) await App.saving.catch(() => {});
    if (!App.dirty || !App.game) return;
    App.dirty = false; App.game.updated = Date.now();
    App.saving = Store.put(App.game);
    try { await App.saving; if (!App.dirty) App.status('Saved on this computer'); } catch (e) {
      App.dirty = true;
      if (e.message === 'other-tab') {
        App.status('Not saved', true);
        if (await App.ask('This game was changed in another tab', 'Load that newer version here? What you changed in this tab since then is dropped. To keep both, choose “Not now” and use “Save to a file”.', 'Load the newer version')) App.open(App.game.id);
      } else App.status('Not saved: the browser’s storage is full or blocked. Use “Save to a file”.', true);
    }
  },
  status(t, bad) { const s = $('#status'); if (s) { s.textContent = t; s.classList.toggle('bad', !!bad); } },

  // ---- dialogs ----
  dialog(title, body, buttons = [['Close', '']], onOpen) {
    return new Promise((done) => {
      const d = document.createElement('dialog');
      d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="dbody">${body}</div><footer>${buttons.map(([t, v, c]) => `<button value="${esc(v)}" class="${c || ''}">${esc(t)}</button>`).join('')}</footer></form>`;
      document.body.append(d);
      d.addEventListener('close', () => { const data = Object.fromEntries(new FormData($('form', d))); d.remove(); done({ v: d.returnValue, data }); });
      d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); d.close(buttons.at(-1)[1]); } });
      d.showModal(); onOpen?.(d);
    });
  },
  ask: async (title, text, yes, cls = 'main') => (await App.dialog(title, `<p>${esc(text)}</p>`, [['Not now', ''], [yes, 'yes', cls]])).v === 'yes',
  toast(t) { $('.toast')?.remove(); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 4000); },

  download(name, data, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  },
  fileName: (s) => (s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'game').slice(0, 60),
  pick(accept, multiple) {
    return new Promise((ok) => {
      const i = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
      i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click();
    });
  },
  readURL: (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(f); }),
  // Big pictures are made smaller: 2000 pixels is 600 dpi on a whole poker card.
  async addPictures(files) {
    const added = [];
    for (const f of files) {
      try {
        const url = URL.createObjectURL(f), img = new Image();
        img.src = url; await img.decode();
        const w = img.naturalWidth || 1000, h = img.naturalHeight || 1000, k = Math.min(1, 2000 / Math.max(w, h));
        const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        const small = k === 1 && /png|jpeg|webp/.test(f.type) && f.size < 1.5e6;
        const data = small ? await App.readURL(f) : c.toDataURL(/jpe?g/.test(f.type) ? 'image/jpeg' : 'image/png', 0.9);
        let name = f.name.replace(/[{}[\]]/g, ''), n = 2;
        while (Object.hasOwn(App.game.assets, name) && App.game.assets[name] !== data) name = f.name.replace(/[{}[\]]/g, '').replace(/(\.[^.]*)?$/, ` ${n++}$1`);
        App.game.assets[name] = data; added.push(name);
      } catch { App.toast(`“${f.name}” is not a picture this browser can read.`); }
    }
    if (added.length) App.touch();
    return added;
  },
  async pickPicture() {
    let picked = null;
    const names = () => Object.keys(App.game.assets);
    const grid = () => names().map((n) => `<div class="pic"><button type="button" data-pic="${esc(n)}" title="Use ${esc(n)}"><img src="${R.href(App.game, n)}" alt=""><span>${esc(n)}</span></button><button type="button" class="x" data-del="${esc(n)}" aria-label="Delete ${esc(n)}">×</button></div>`).join('') || '<p class="hint">No pictures in this game yet. Add some from your computer.</p>';
    await App.dialog('Pictures in this game', `<p><button type="button" class="main" id="addpic">Add pictures…</button></p><div class="pics">${grid()}</div>`, [['Close', '']], (d) => {
      d.classList.add('wide');
      d.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.id === 'addpic') { await App.addPictures(await App.pick('image/*', true)); $('.pics', d).innerHTML = grid(); }
        if (b.dataset.pic) { picked = b.dataset.pic; d.close(); }
        if (b.dataset.del && await App.ask('Delete this picture?', `“${b.dataset.del}” disappears from every card that uses it. This can’t be undone.`, 'Delete', 'danger')) { delete App.game.assets[b.dataset.del]; App.touch(); $('.pics', d).innerHTML = grid(); App.show(); }
      });
    });
    return picked;
  },

  // ---- home ----
  async home() {
    await App.save();
    App.game = null; App.tab = 'design'; location.hash = '';
    const all = (await Store.list()).sort((a, b) => b.updated - a.updated);
    document.title = 'Cardbench try-out';
    document.body.className = 'at-home';
    $('#app').innerHTML = `<main class="home"><header><div class="brand">${App.logo(44)}<h1>Cardbench try-out</h1></div><p>Make a card and dice game, play it at this table, change it. Everything stays on this computer.</p>
      <div class="row"><button class="main" data-h="new">New game</button><button data-h="sample">Try the sample game</button><button data-h="open">Open a game file…</button></div></header>
      <section class="games">${all.map((g) => {
    const p = g.pieces[0];
    return `<article><button class="cover" data-h="go" data-id="${g.id}" aria-label="Open ${esc(g.name)}">${p?.rows.slice(0, 3).map((r) => R.face(g, p, r, 'front')).join('') || ''}</button><div><h2>${esc(g.name)}</h2><p>${App.count(g)}<br>Changed ${new Date(g.updated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</p><div class="row"><button class="main" data-h="go" data-id="${g.id}">Open</button><button data-h="copy" data-id="${g.id}">Copy</button><button data-h="file" data-id="${g.id}">Save to a file</button><button data-h="del" data-id="${g.id}">Delete</button></div></div></article>`;
  }).join('')}</section></main>`;
    $('.home').onclick = async (e) => {
      const b = e.target.closest('[data-h]');
      if (!b) return;
      const id = b.dataset.id, h = b.dataset.h;
      if (h === 'go') App.open(id);
      if (h === 'sample') { const g = Make.sample(); await Store.put(g); App.open(g.id); }
      if (h === 'new') {
        const r = await App.dialog('New game', '<label>What is it called?<input name="n" value="My game" autofocus></label><p class="hint">You start with one deck of poker-size cards and two dice. Add or change anything later.</p>', [['Cancel', ''], ['Make it', 'ok', 'main']], (d) => $('input', d).select());
        if (r.v) { const g = Make.blank(r.data.n.trim() || 'My game'); await Store.put(g); App.open(g.id); }
      }
      if (h === 'open') { const [f] = await App.pick('.json,application/json'); if (f) App.importFile(f); }
      if (h === 'copy') { const g = structuredClone(await Store.get(id)); Object.assign(g, { id: C.uid() + C.uid(), rev: 0, name: g.name + ' (copy)', updated: Date.now() }); await Store.put(g); App.home(); }
      if (h === 'file') App.exportFile(await Store.get(id));
      if (h === 'del') { const g = all.find((x) => x.id === id); if (await App.ask(`Delete “${g.name}”?`, 'This can’t be undone. Save it to a file first if you may want it back.', 'Delete', 'danger')) { await Store.del(id); App.home(); } }
    };
  },
  count: (g) => [...g.pieces.map((p) => `${p.rows.reduce((a, r) => a + r.n, 0)} × ${esc(p.name)}`), `${g.dice.reduce((a, d) => a + d.n, 0)} dice`].join(', '),
  exportFile(g) { const { rev, ...rest } = g; App.download(`${App.fileName(g.name)}.cardbench.json`, JSON.stringify(rest), 'application/json'); },
  async importFile(f) {
    try { const g = Make.repair(JSON.parse(await f.text())); await Store.put(g); App.open(g.id); } catch (e) { App.dialog('This file could not be opened', `<p>${esc(e instanceof SyntaxError ? 'It is not a Cardbench game file.' : e.message)}</p>`); }
  },
  logo: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48" aria-hidden="true"><path d="M10 0v7M0 10h7M38 0v7M41 10h7M10 41v7M0 38h7M38 41v7M41 38h7" stroke="currentColor" stroke-width="2"/><rect x="10" y="10" width="28" height="28" rx="4" fill="#d6246e"/><circle cx="18" cy="18" r="3" fill="#fff"/><circle cx="24" cy="24" r="3" fill="#fff"/><circle cx="30" cy="30" r="3" fill="#fff"/></svg>`,

  // ---- one game ----
  async open(id) {
    const g = await Store.get(id);
    if (!g) return App.home();
    g.styles ||= []; // games saved before there were styles
    App.game = g; App.dirty = false; App.undo = { design: [], table: [] }; App.redo = { design: [], table: [] };
    Object.values(App.views).forEach((v) => v.reset?.());
    for (const f of g.fonts) await App.loadFont(f);
    document.title = `${g.name} · Cardbench`; document.body.className = 'in-game'; location.hash = id;
    $('#app').innerHTML = `<header class="top"><button id="home" title="All games" aria-label="All games">${App.logo(28)}</button><input id="gname" value="${esc(g.name)}" aria-label="Name of the game">
      <nav>${App.TABS.map(([k, t]) => `<button data-tab="${k}">${t}</button>`).join('')}</nav>
      <span id="status" role="status">Saved on this computer</span><button id="undo" title="Undo (Ctrl+Z)">Undo</button><button id="redo" title="Redo (Ctrl+Y)">Redo</button><button id="tofile" title="A backup, or to pass the game on">Save to a file</button></header><main id="view"></main>`;
    $('#home').onclick = App.home;
    $('#gname').oninput = (e) => App.change(() => { App.game.name = e.target.value; document.title = `${e.target.value} · Cardbench`; }, 'design', 'gname');
    $('nav').onclick = (e) => { const t = e.target.closest('[data-tab]'); if (t) { App.tab = t.dataset.tab; App.show(); } };
    $('#undo').onclick = () => App.step('undo', 'redo');
    $('#redo').onclick = () => App.step('redo', 'undo');
    $('#tofile').onclick = () => App.exportFile(App.game);
    App.show();
  },
  show() {
    if (!App.game) return;
    $$('nav [data-tab]').forEach((b) => { if (b.dataset.tab === App.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (document.activeElement !== $('#gname')) $('#gname').value = App.game.name;
    const v = $('#view'); v.className = 'v-' + App.tab;
    App.views[App.tab].show(v); App.undoButtons();
  },
  async loadFont(f) { try { const face = new FontFace(f.name, `url(${f.data})`); await face.load(); document.fonts.add(face); } catch { App.toast(`The font “${f.name}” could not be loaded.`); } },
  typing: () => document.activeElement?.matches('input:not([type=checkbox]):not([type=range]):not([type=color]), textarea, select') || !!$('dialog[open]'),
};

document.addEventListener('keydown', (e) => {
  if (!App.game || $('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
    e.preventDefault();
    if (k === 'y' || e.shiftKey) App.step('redo', 'undo'); else App.step('undo', 'redo');
  } else if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); App.exportFile(App.game); } else if (!App.typing()) App.views[App.tab].key?.(e, k);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) App.save(); });
window.addEventListener('beforeunload', (e) => { if (App.dirty) { App.save(); e.preventDefault(); } });
window.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
window.addEventListener('drop', async (e) => {
  const files = [...(e.dataTransfer?.files || [])];
  if (!files.length) return;
  e.preventDefault();
  if (!App.game) { App.importFile(files[0]); return; }
  const n = await App.addPictures(files);
  if (n.length) App.toast(`${n.length === 1 ? n[0] : n.length + ' pictures'} added. Choose “Picture” to put it on a card.`);
});
window.addEventListener('load', async () => {
  try { await Store.open(); } catch { $('#app').innerHTML = '<main class="home"><h1>This browser does not let Cardbench keep games</h1><p>Private windows and some settings block it. Open this page in a normal window of Chrome, Edge or Firefox.</p></main>'; return; }
  navigator.storage?.persist?.();
  const id = location.hash.slice(1);
  if (id) App.open(id); else App.home();
});
