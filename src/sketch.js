// "Sketch": sticky notes, arrows that stay attached, a pen. Notes can become cards.
const Sketch = App.views.sketch = {
  tool: 'move', ink: '#16213d', sel: new Set(), from: null, W: 3000, H: 2000,
  COLORS: ['#ffe27a', '#ffc2d9', '#bfe6f5', '#cdeec4', '#ffffff'],
  reset() { Sketch.sel.clear(); Sketch.tool = 'move'; Sketch.from = null; },
  show(v) {
    const s = App.game.sketch, tools = [['move', 'Move', 'V'], ['note', 'Note', 'N'], ['arrow', 'Arrow', 'A'], ['pen', 'Pen', 'P'], ['erase', 'Eraser', 'E']];
    const x = $('.pad', v)?.scrollLeft || 0, y = $('.pad', v)?.scrollTop || 0;
    Sketch.sel = new Set([...Sketch.sel].filter((i) => s.notes.some((n) => n.id === i)));
    v.innerHTML = `<div class="bar"><div class="seg">${tools.map(([k, t, h]) => `<button data-tool="${k}" aria-pressed="${Sketch.tool === k}" title="${t} (${h})">${t}</button>`).join('')}</div><label class="inline">Pen<input type="color" id="ink" value="${Sketch.ink}"></label><span class="swatches">${Sketch.COLORS.map((c) => `<button data-color="${c}" style="background:${c}" aria-label="Colour the chosen notes ${c}" title="Colour the chosen notes"></button>`).join('')}</span><button data-s="del" title="Delete the chosen notes (Delete)">Delete</button><span class="sp"></span><span class="hint">Double-click for a new note. Shift-click to choose more than one.</span><button class="main" data-s="cards">Turn notes into cards…</button></div>
      <div class="pad t-${Sketch.tool}"><div class="paper" style="width:${Sketch.W}px;height:${Sketch.H}px"><svg id="lines" width="${Sketch.W}" height="${Sketch.H}"></svg>${s.notes.map((n) => `<div class="note ${Sketch.sel.has(n.id) ? 'on' : ''} ${Sketch.from === n.id ? 'from' : ''}" data-note="${n.id}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;background:${esc(R.color(n.color, null, '#ffe27a'))}"><div class="grip" title="Drag to move"></div><textarea aria-label="Note" placeholder="First line becomes the name">${esc(n.text)}</textarea><div class="size" title="Drag to resize"></div></div>`).join('')}</div></div>`;
    Object.assign($('.pad', v), { scrollLeft: x, scrollTop: y });
    v.onclick = Sketch.click; v.onchange = null;
    v.oninput = (e) => { if (e.target.id === 'ink') Sketch.ink = e.target.value; const n = Sketch.note(e.target); if (n && e.target.matches('textarea')) App.change(() => { n.text = e.target.value; }, 'design', 'note' + n.id); };
    $('.paper').onpointerdown = Sketch.down;
    $('.paper').ondblclick = (e) => { if (Sketch.tool === 'move' && !e.target.closest('.note')) Sketch.add(...Sketch.at(e)); };
    Sketch.lines();
  },
  note: (el) => { const id = el.closest?.('[data-note]')?.dataset.note; return App.game.sketch.notes.find((n) => n.id === id); },
  at: (e) => { const r = $('.paper').getBoundingClientRect(); return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)]; },
  add(x, y) {
    const n = { id: C.uid(), x: Math.max(0, x - 95), y: Math.max(0, y - 20), w: 190, h: 120, text: '', color: Sketch.COLORS[0] };
    App.change(() => App.game.sketch.notes.push(n)); Sketch.tool = 'move'; Sketch.sel = new Set([n.id]); App.show(); $(`[data-note="${n.id}"] textarea`).focus();
  },
  lines() {
    const s = App.game.sketch, by = Object.fromEntries(s.notes.map((n) => [n.id, n]));
    const edge = (a, b) => { const cx = a.x + a.w / 2, cy = a.y + a.h / 2, dx = b.x + b.w / 2 - cx, dy = b.y + b.h / 2 - cy, k = Math.min((a.w / 2 + 6) / (Math.abs(dx) || 1e-6), (a.h / 2 + 6) / (Math.abs(dy) || 1e-6), 1); return [cx + dx * k, cy + dy * k]; };
    $('#lines').innerHTML = `<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill="#46537a"/></marker></defs>` + s.strokes.map((k) => `<polyline data-del="strokes:${k.id}" points="${k.pts.join(' ')}" stroke="${esc(R.color(k.color, null, '#16213d'))}" class="ink"/>`).join('')
      + s.links.filter((l) => by[l.a] && by[l.b]).map((l) => { const [x, y] = edge(by[l.a], by[l.b]), [u, w] = edge(by[l.b], by[l.a]); return `<path data-del="links:${l.id}" d="M${x} ${y}L${u} ${w}" class="link" marker-end="url(#tip)"/>`; }).join('');
  },
  track(move, up) {
    const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); App.lastKey = ''; up?.(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  },
  down(e) {
    if (e.button) return;
    const s = App.game.sketch, n = Sketch.note(e.target), [x, y] = Sketch.at(e), t = Sketch.tool, key = 'sk' + C.uid();
    if (t === 'note' && !n) { e.preventDefault(); Sketch.add(x, y); return; }
    if (t === 'arrow') {
      e.preventDefault();
      if (!n) { Sketch.from = null; } else if (!Sketch.from) Sketch.from = n.id;
      else { if (Sketch.from !== n.id && !s.links.some((l) => l.a === Sketch.from && l.b === n.id)) { const l = { id: C.uid(), a: Sketch.from, b: n.id }; App.change(() => s.links.push(l)); } Sketch.from = null; }
      App.show(); return;
    }
    if (t === 'pen') {
      e.preventDefault();
      const k = { id: C.uid(), color: Sketch.ink, pts: [x, y, x + 0.1, y] };
      App.change(() => s.strokes.push(k)); Sketch.lines();
      Sketch.track((ev) => { const [a, b] = Sketch.at(ev), m = k.pts.length; if (Math.hypot(a - k.pts[m - 2], b - k.pts[m - 1]) > 2) { k.pts.push(a, b); $('#lines').querySelector(`[data-del="strokes:${k.id}"]`).setAttribute('points', k.pts.join(' ')); } }, () => App.touch());
      return;
    }
    if (t === 'erase') {
      e.preventDefault();
      const rub = (ev) => { const [kind, id] = (document.elementFromPoint(ev.clientX, ev.clientY)?.dataset?.del || '').split(':'); if (id) { App.change(() => { s[kind] = s[kind].filter((q) => q.id !== id); }, 'design', key); Sketch.lines(); } };
      rub(e); Sketch.track(rub); return;
    }
    if (!n) { if (Sketch.sel.size) { Sketch.sel.clear(); $$('.note.on').forEach((q) => q.classList.remove('on')); } return; }
    if (e.shiftKey) { e.preventDefault(); if (Sketch.sel.has(n.id)) Sketch.sel.delete(n.id); else Sketch.sel.add(n.id); } else if (!Sketch.sel.has(n.id)) Sketch.sel = new Set([n.id]);
    $$('.note').forEach((q) => q.classList.toggle('on', Sketch.sel.has(q.dataset.note)));
    const size = e.target.matches('.size');
    if (!size && !e.target.matches('.grip')) return;
    e.preventDefault();
    const moving = size ? [n] : s.notes.filter((q) => Sketch.sel.has(q.id)), was = moving.map((q) => ({ ...q }));
    Sketch.track((ev) => {
      const [a, b] = Sketch.at(ev);
      App.change(() => moving.forEach((q, i) => { if (size) { q.w = Math.max(90, was[i].w + a - x); q.h = Math.max(60, was[i].h + b - y); } else { q.x = C.clamp(was[i].x + a - x, 0, Sketch.W - 60); q.y = C.clamp(was[i].y + b - y, 0, Sketch.H - 40); } }), 'design', key);
      App.lastAt = Date.now() + 1e6;
      moving.forEach((q) => Object.assign($(`[data-note="${q.id}"]`).style, { left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' })); Sketch.lines();
    });
  },
  del() { const s = App.game.sketch; if (!Sketch.sel.size) return; App.change(() => { s.notes = s.notes.filter((n) => !Sketch.sel.has(n.id)); s.links = s.links.filter((l) => !Sketch.sel.has(l.a) && !Sketch.sel.has(l.b)); }); App.show(); },
  async click(e) {
    const b = e.target.closest('button'), g = App.game;
    if (!b) return;
    if (b.dataset.tool) { Sketch.tool = b.dataset.tool; Sketch.from = null; App.show(); }
    if (b.dataset.color) { App.change(() => g.sketch.notes.forEach((n) => { if (Sketch.sel.has(n.id)) n.color = b.dataset.color; })); App.show(); }
    if (b.dataset.s === 'del') Sketch.del();
    if (b.dataset.s === 'cards') {
      const notes = g.sketch.notes.filter((n) => n.text.trim() && (!Sketch.sel.size || Sketch.sel.has(n.id)));
      if (!notes.length) { App.toast('Write something on a note first.'); return; }
      const decks = g.pieces.filter((p) => p.kind === 'card');
      const r = await App.dialog(`Turn ${notes.length} ${notes.length === 1 ? 'note' : 'notes'} into cards`, `<label>Put them in<select name="p">${decks.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}<option value="">a new deck</option></select></label><p class="hint">The first line becomes the name, the rest the rules text. The notes stay here.</p>`, [['Cancel', ''], ['Make cards', 'ok', 'main']]);
      if (!r.v) return;
      App.change(() => {
        let p = g.pieces.find((q) => q.id === r.data.p);
        if (!p) { p = Make.piece('New deck', Make.KINDS['Poker card|64 × 89 mm'], ['Name', 'Rules'], []); g.pieces.push(p); }
        const text = p.cols.find((c) => /rule|text|effect|description/i.test(c)) || p.cols[1] || (p.cols.push('Rules'), 'Rules');
        const made = notes.map((n) => { const [a, ...rest] = n.text.trim().split('\n'); return Make.row({ [p.cols[0]]: a.trim(), [text]: rest.join('\n').trim() }); });
        p.rows.push(...made); Design.pid = p.id; Design.rid = made[0].id; Design.side = 'front';
      });
      App.tab = 'design'; App.show(); $('#grid tr.on')?.scrollIntoView({ block: 'center' });
    }
  },
  key(e, k) {
    const t = { v: 'move', n: 'note', a: 'arrow', p: 'pen', e: 'erase' }[k];
    if (t && !e.ctrlKey && !e.metaKey) { Sketch.tool = t; Sketch.from = null; App.show(); }
    if (k === 'delete' || k === 'backspace') Sketch.del();
  },
};
