// "Print": the pieces of the game at real size on A4 pages, with marks to cut along.
const PAGE_W = 210, PAGE_H = 297, MARGIN = 5;
App.views.print = {
  backs: true,
  off: new Set(), // pieces the person unticked
  reset() { App.views.print.backs = true; App.views.print.off.clear(); },
  show(v) {
    const g = App.game, P = App.views.print, fits = (p) => !!C.impose(PAGE_W, PAGE_H, MARGIN, p.w, p.h, 0, 0);
    const pages = g.pieces.filter((p) => !P.off.has(p.id)).flatMap((p) => P.sheets(g, p)), big = g.pieces.filter((p) => !fits(p));
    const choice = g.pieces.filter(fits).map((p) => `<label class="inline"><input type="checkbox" data-piece="${p.id}" ${P.off.has(p.id) ? '' : 'checked'}>${esc(p.name)}, ${Math.round(p.w)} × ${Math.round(p.h)} mm (${p.rows.reduce((a, r) => a + r.n, 0)})</label>`).join('');
    const notes = big.map((p) => `<li>“${esc(p.name)}” is ${Math.round(p.w)} × ${Math.round(p.h)} mm, too big for an A4 page, so it is not printed.</li>`).join('');
    v.innerHTML = `<aside class="left"><h2>Print</h2><button class="main wide" data-print ${pages.length ? '' : 'disabled'}>Print…</button>
      ${choice}${notes ? `<div id="checks" class="bad"><ul>${notes}</ul></div>` : ''}
      <label class="inline"><input type="checkbox" data-backs ${P.backs ? 'checked' : ''}>Print the backs too</label>
      ${P.backs ? '<p class="hint">Print on both sides and choose “flip on long edge”, so that each back lands behind its front.</p>' : ''}
      ${pages.length ? `<p class="hint">${pages.length === 1 ? '1 page' : `${pages.length} pages`} of A4. In the print window choose A4 and a scale of 100%, so that the pieces come out at their real size.</p>` : ''}</aside>
      <section class="preview"><div class="pages">${pages.join('') || '<p class="hint">Nothing to print. Tick a piece, or add cards on “Cards & pieces”.</p>'}</div></section>`;
    v.onclick = (e) => { if (e.target.closest('[data-print]')) window.print(); };
    v.oninput = null;
    v.onchange = (e) => {
      const t = e.target;
      if (t.matches('[data-backs]')) P.backs = t.checked; else if (t.dataset.piece) P.off[t.checked ? 'delete' : 'add'](t.dataset.piece); else return;
      P.show(v);
    };
  },
  // The pages of one piece: every copy of every row, in the order of the sheet.
  sheets(g, p) {
    const f = C.impose(PAGE_W, PAGE_H, MARGIN, p.w, p.h, 0, 0);
    if (!f) return [];
    const all = p.rows.flatMap((r) => Array(r.n).fill(r)), count = Math.ceil(all.length / f.per);
    const marks = C.cutMarks(f, PAGE_W, PAGE_H).map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width=".2"/>`).join('');
    const sheet = (n, side) => {
      const back = side === 'back', pieces = all.slice(n * f.per, (n + 1) * f.per).map((row, i) => {
        // A rectangle is cut by the marks, so its colour runs into the corners; other shapes keep their outline.
        const face = R.face(g, p, row, side, { square: p.shape === 'rect' }).replace('<svg ', `<svg width="${p.w}" height="${p.h}" `);
        return `<g transform="matrix(${C.place(f, i, p.w, p.h, back).join(' ')})">${face}</g>`;
      }).join('');
      // Marks on the fronts only: cut from that side.
      return `<div class="sheetwrap"><p>${esc(p.name)}, ${back ? 'backs of page' : 'page'} ${n + 1} of ${count}</p><div class="page"><svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}mm" height="${PAGE_H - 0.5}mm" viewBox="0 0 ${PAGE_W} ${PAGE_H - 0.5}">${pieces}${back ? '' : marks}</svg></div></div>`;
    };
    return Array.from({ length: count }, (_, n) => (App.views.print.backs ? [sheet(n, 'front'), sheet(n, 'back')] : [sheet(n, 'front')])).flat();
  },
};
