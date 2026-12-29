// Pure helpers: no page, no storage. Tested by test/core.test.js.
(function (root) {
  const C = {};
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  C.uid = () => Math.random().toString(36).slice(2, 10);
  C.clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  C.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // "{Cost} coins" + a row -> "3 coins". An unknown column stays visible, so a typo is easy to see.
  C.fill = (tpl, row) => String(tpl ?? '').replace(/\{([^{}]+)\}/g, (m, k) => (row && own(row.v, k.trim()) ? row.v[k.trim()] : m));
  C.columnsIn = (tpl) => [...String(tpl ?? '').matchAll(/\{([^{}]+)\}/g)].map((m) => m[1].trim());
  C.renameColumn = (tpl, a, b) => (typeof tpl === 'string' ? tpl.replace(/\{([^{}]+)\}/g, (m, k) => (k.trim() === a ? `{${b}}` : m)) : tpl);

  C.parseTable = (text) => {
    text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const first = text.split('\n')[0];
    const sep = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === sep) { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); } else cell += c;
    }
    rows.at(-1).push(cell);
    while (rows.length && rows.at(-1).every((x) => x === '')) rows.pop();
    return rows;
  };
  C.toCSV = (rows) => rows.map((r) => r.map((x) => (/[",\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(',')).join('\r\n');

  // First line = headings. A heading called Copies/Count/Qty sets how many of the card are in the deck.
  C.tableToRows = (table) => {
    const isCount = (h) => /^(copies|count|qty|quantity)$/i.test(h);
    const seen = new Set();
    const heads = (table[0] || []).map((h, i) => {
      let n = h.replace(/[{}]/g, '').trim() || `Column ${i + 1}`;
      while (seen.has(n)) n += ' 2';
      seen.add(n);
      return n;
    });
    return {
      cols: heads.filter((h) => !isCount(h)),
      rows: table.slice(1).filter((r) => r.some((x) => x !== '')).map((r) => {
        const row = { id: C.uid(), n: 1, v: {} };
        heads.forEach((h, i) => {
          if (isCount(h)) row.n = C.copies(r[i]); else row.v[h] = r[i] ?? '';
        });
        return row;
      }),
    };
  };
  C.copies = (x) => { const n = parseInt(x, 10); return Number.isFinite(n) ? C.clamp(n, 0, 200) : 1; };

  C.random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  C.shuffle = (a, rnd = C.random) => {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  // "2[sword]" is two swords, "[sword][coin]" one of each, "5" the number five.
  C.readFace = (text) => {
    const sym = {};
    const rest = String(text ?? '').replace(/(\d*)\s*\[([a-z0-9-]+)\]/gi, (m, n, s) => { s = s.toLowerCase(); sym[s] = (sym[s] || 0) + (n ? +n : 1); return ' '; }).trim();
    return { num: /^[+-]?\d+$/.test(rest) ? +rest : 0, sym };
  };
  C.faceValue = (text, what) => { const f = C.readFace(text); return what === 'sum' ? f.num : (f.sym[what] || 0); };

  // dice: arrays of face values. keep: how many of the highest count (0 = all).
  C.odds = (dice, keep = 0, rnd = Math.random) => {
    const dist = new Map();
    const add = (m, k, p) => m.set(k, (m.get(k) || 0) + p);
    let exact = true;
    if (!dice.length) return { exact, dist: [] };
    if (!keep || keep >= dice.length) {
      let cur = new Map([[0, 1]]);
      for (const d of dice) {
        const next = new Map();
        for (const [t, p] of cur) for (const f of d) add(next, t + f, p / d.length);
        cur = next;
      }
      cur.forEach((p, k) => dist.set(k, p));
    } else {
      const best = (r) => r.slice().sort((a, b) => b - a).slice(0, keep).reduce((a, b) => a + b, 0);
      const total = dice.reduce((a, d) => a * d.length, 1);
      if (total <= 300000) {
        for (let i = 0; i < total; i++) {
          let x = i;
          add(dist, best(dice.map((d) => { const f = d[x % d.length]; x = Math.floor(x / d.length); return f; })), 1 / total);
        }
      } else {
        exact = false;
        for (let i = 0; i < 200000; i++) add(dist, best(dice.map((d) => d[Math.floor(rnd() * d.length)])), 1 / 200000);
      }
    }
    return { exact, dist: [...dist].sort((a, b) => a[0] - b[0]) };
  };

  // Chance of at least k hits when drawing n from a deck of N that holds K hits.
  C.drawOdds = (N, K, n, k) => {
    n = Math.min(n, N);
    if (k <= 0) return 1;
    const lf = [0];
    for (let i = 1; i <= N; i++) lf[i] = lf[i - 1] + Math.log(i);
    const ch = (a, b) => (b < 0 || b > a ? -Infinity : lf[a] - lf[b] - lf[a - b]);
    let p = 0;
    for (let i = k; i <= Math.min(K, n); i++) p += Math.exp(ch(K, i) + ch(N - K, n - i) - ch(N, n));
    return Math.min(1, p);
  };

  // How pieces of w x h mm sit on a page. rot: turned a quarter to fit more. null: does not fit.
  C.impose = (pageW, pageH, margin, w, h, bleed, gap) => {
    const fit = (cw, ch) => {
      const W = cw + 2 * bleed, H = ch + 2 * bleed;
      const cols = Math.floor((pageW - 2 * margin + gap + 1e-6) / (W + gap));
      const rows = Math.floor((pageH - 2 * margin + gap + 1e-6) / (H + gap));
      return { cols, rows, per: Math.max(0, cols) * Math.max(0, rows), cw, ch, W, H, x0: (pageW - cols * W - (cols - 1) * gap) / 2, y0: (pageH - rows * H - (rows - 1) * gap) / 2 };
    };
    const a = fit(w, h), b = fit(h, w);
    const best = b.per > a.per ? { ...b, rot: true } : { ...a, rot: false };
    if (!best.per) return null;
    best.at = (i, back) => {
      let c = i % best.cols;
      const r = Math.floor(i / best.cols);
      if (back) c = best.cols - 1 - c; // sheet turned over on its long edge
      return { x: best.x0 + c * (best.W + gap), y: best.y0 + r * (best.H + gap) };
    };
    return best;
  };

  // How piece i of a w x h face is put on sheet f: an SVG matrix [a, b, c, d, e, f]. Backs turn the other way.
  C.place = (f, i, w, h, back) => {
    const { x, y } = f.at(i, back);
    if (!f.rot) return [1, 0, 0, 1, x, y];
    return back ? [0, -1, 1, 0, x, y + w] : [0, 1, -1, 0, x + h, y];
  };

  // Lines to cut along, [x1, y1, x2, y2] in mm: one at every piece edge of a filled sheet f, in the margin only.
  C.cutMarks = (f, pageW, pageH) => {
    const out = [], right = pageW - f.x0, bottom = pageH - f.y0, len = Math.max(0, Math.min(4, f.x0 - 1, f.y0 - 1));
    for (let c = 0; c <= f.cols; c++) { const x = f.x0 + c * f.W; out.push([x, f.y0 - 1 - len, x, f.y0 - 1], [x, bottom + 1, x, bottom + 1 + len]); }
    for (let r = 0; r <= f.rows; r++) { const y = f.y0 + r * f.H; out.push([f.x0 - 1 - len, y, f.x0 - 1, y], [right + 1, y, right + 1 + len, y]); }
    return out;
  };

  // A zip without compression: PNGs are compressed already.
  C.zip = (files) => {
    const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const parts = [], central = [];
    let off = 0;
    const head = (sig, len, fill) => { const b = new DataView(new ArrayBuffer(len)); b.setUint32(0, sig, true); fill(b); return new Uint8Array(b.buffer); };
    for (const f of files) {
      const name = new TextEncoder().encode(f.name), sum = crc(f.data), n = f.data.length, at = off;
      const common = (b, o) => { b.setUint16(o, 20, true); b.setUint16(o + 2, 0x800, true); b.setUint16(o + 8, 0x21, true); b.setUint32(o + 10, sum, true); b.setUint32(o + 14, n, true); b.setUint32(o + 18, n, true); b.setUint16(o + 22, name.length, true); };
      parts.push(head(0x04034b50, 30, (b) => common(b, 4)), name, f.data);
      off += 30 + name.length + n;
      central.push(head(0x02014b50, 46, (b) => { b.setUint16(4, 20, true); common(b, 6); b.setUint32(42, at, true); }), name);
    }
    const size = central.reduce((a, b) => a + b.length, 0);
    const end = head(0x06054b50, 22, (b) => { b.setUint16(8, files.length, true); b.setUint16(10, files.length, true); b.setUint32(12, size, true); b.setUint32(16, off, true); });
    const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  };

  // Opens the zip that an .xlsx file is; gives a reader by file name.
  C.unzip = async (buf) => {
    const u = new Uint8Array(buf), d = new DataView(u.buffer, u.byteOffset, u.length);
    let e = u.length - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not a zip');
    const files = {};
    let p = d.getUint32(e + 16, true);
    for (let i = d.getUint16(e + 10, true); i > 0; i--) {
      const nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
      const start = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true);
      files[name] = { method: d.getUint16(p + 10, true), data: u.subarray(start, start + d.getUint32(p + 20, true)) };
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return async (name) => {
      const f = files[name];
      if (!f) return null;
      if (!f.method) return new TextDecoder().decode(f.data);
      return new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
  };

  root.C = C;
  // ---- arranging: the upright space a layer takes, turned or not ----
  C.bounds = (l) => {
    const a = (l.rot || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = l.w * c + l.h * s, h = l.w * s + l.h * c;
    return { x: l.x + (l.w - w) / 2, y: l.y + (l.h - h) / 2, w, h };
  };
  C.around = ([ax, ay], [bx, by]) => ({ x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) });
  C.within = (box, l) => { const b = C.bounds(l), e = 0.01; return b.x >= box.x - e && b.y >= box.y - e && b.x + b.w <= box.x + box.w + e && b.y + b.h <= box.y + box.h + e; };
  C.union = (boxes) => {
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
  };

  // How far each box has to move, as [dx, dy].
  C.align = (boxes, how) => {
    const u = C.union(boxes);
    return boxes.map((b) => ({
      left: [u.x - b.x, 0], centre: [u.x + u.w / 2 - b.x - b.w / 2, 0], right: [u.x + u.w - b.x - b.w, 0],
      top: [0, u.y - b.y], middle: [0, u.y + u.h / 2 - b.y - b.h / 2], bottom: [0, u.y + u.h - b.y - b.h],
    })[how]);
  };
  // The same gap between neighbours; the two ends of the group stay where they are.
  C.space = (boxes, axis) => {
    const out = boxes.map(() => [0, 0]), size = axis === 'x' ? 'w' : 'h';
    if (boxes.length < 3) return out;
    const u = C.union(boxes), gap = (u[size] - boxes.reduce((n, b) => n + b[size], 0)) / (boxes.length - 1);
    let at = u[axis];
    boxes.map((b, i) => [b, i]).sort(([a], [b]) => a[axis] + a[size] / 2 - b[axis] - b[size] / 2).forEach(([b, i], n) => {
      // Too big together for the room they take: overlap in even steps, so that none is pushed out of it.
      out[i][axis === 'x' ? 0 : 1] = (gap < 0 ? u[axis] + ((u[size] - b[size]) * n) / (boxes.length - 1) : at) - b[axis];
      at += b[size] + gap;
    });
    return out;
  };

  // Where something of this size may catch, as [line, offset from its own start].
  C.snapLines = (size, others, axis, total) => {
    const s = axis === 'x' ? 'w' : 'h';
    return [[total / 2, size / 2], [0, 0], [total, size], ...others.flatMap((b) => {
      const a = b[axis], z = a + b[s];
      return [[a + b[s] / 2, size / 2], [a, 0], [a, size], [z, 0], [z, size]];
    })];
  };
  C.snap = (v, lines, near) => {
    let best = { v, at: null };
    for (const [at, off] of lines) { const d = Math.abs(v + off - at); if (d < near) { near = d; best = { v: at - off, at }; } }
    return best;
  };

  // `ids` runs from back to front. The moving ones land just in front of the target, or just behind it.
  C.reorder = (ids, moving, target, front) => {
    if (moving.includes(target)) return ids;
    const out = ids.filter((id) => !moving.includes(id));
    out.splice(out.indexOf(target) + (front ? 1 : 0), 0, ...ids.filter((id) => moving.includes(id)));
    return out;
  };

  // ---- text styles: one look, kept in the game and copied into every text that uses it ----
  C.STYLE = ['font', 'size', 'bold', 'italic', 'color', 'align', 'valign', 'shrink'];
  C.texts = (game) => game.pieces.flatMap((p) => [...p.front.layers, ...p.back.layers]).filter((l) => l.type === 'text');
  C.styleName = (styles, wanted) => {
    const base = String(wanted).trim().slice(0, 40) || 'Style';
    let name = base, i = 2;
    while (styles.some((s) => s.name === name)) name = `${base} ${i++}`;
    return name;
  };
  C.styleFrom = (layer, name, id) => ({ id, name, ...Object.fromEntries(C.STYLE.map((k) => [k, layer[k]])) });
  C.useStyle = (layer, style) => { for (const k of C.STYLE) layer[k] = style[k]; layer.style = style.id; };
  C.restyle = (game, style, key) => { for (const l of C.texts(game)) if (l.style === style.id) l[key] = style[key]; };
  C.dropStyle = (game, id) => { for (const l of C.texts(game)) if (l.style === id) l.style = ''; game.styles = game.styles.filter((s) => s.id !== id); };

  // ---- copying layers to another deck or side ----
  C.copiesFor = (layers, from, to, newId) => {
    const k = Math.min(1, to.w / from.w, to.h / from.h), r = (n) => +(n * k).toFixed(2);
    return layers.map((l) => {
      const c = { ...l, id: newId() };
      if (k === 1) return c;
      for (const key of ['x', 'y', 'w', 'h', 'sw', 'radius']) if (key in c) c[key] = r(c[key]);
      if (c.type === 'text' && !c.style) c.size = r(c.size);
      return c;
    });
  };
  // The sheet columns these layers read that exist where they come from and not where they go.
  C.columnsNeeded = (layers, from, to) => {
    const used = layers.flatMap((l) => [...['text', 'src', 'icon', 'fill', 'stroke', 'color'].flatMap((k) => C.columnsIn(l[k])), l.showIf]);
    return from.filter((c) => used.includes(c) && !to.includes(c));
  };

  // ---- ready-made card layouts, drawn for a poker card and stretched to the card's own size ----
  C.LAYOUTS = [['title', 'Title and text'], ['picture', 'Picture and text'], ['full', 'Full picture'], ['number', 'Big number']];
  C.layout = (key, w, h) => {
    const kx = w / 63.5, ky = h / 88.9, k = Math.min(kx, ky), r = (n) => Math.round(n * 10) / 10;
    const box = (name, x, y, bw, bh, o) => ({ name, x: r(x * kx), y: r(y * ky), w: r(bw * kx), h: r(bh * ky), ...o });
    const text = (name, x, y, bw, bh, size, o) => ['text', box(name, x, y, bw, bh, { text: `{${name}}`, size: Math.max(4, Math.round(size * k * 2) / 2), align: 'center', valign: 'middle', ...o })];
    const paper = ['rect', box('Paper', 4, 4, 55.5, 80.9, { fill: '#fbf6ea', radius: 2 })];
    const picture = (x, y, bw, bh) => ['image', box('Picture', x, y, bw, bh, { src: '{Picture}', fit: 'cover' })];
    const title = { font: 'Serif', bold: true };
    const made = {
      title: () => ({ bg: '#2f5d7c', cols: ['Name', 'Rules'], layers: [paper, text('Name', 7, 7, 49.5, 11, 15, title), ['rect', box('Line', 12, 20, 39.5, 0.4, { fill: '#2f5d7c', radius: 0 })], text('Rules', 8, 24, 47.5, 57, 10)] }),
      picture: () => ({ bg: '#6b5b95', cols: ['Name', 'Picture', 'Rules'], layers: [paper, text('Name', 7, 6, 49.5, 9, 13, title), picture(7, 17, 49.5, 36), text('Rules', 8, 56, 47.5, 26, 9.5)] }),
      full: () => ({ bg: '#23424a', cols: ['Name', 'Picture', 'Rules'], layers: [picture(0, 0, 63.5, 88.9), ['rect', box('Strip', 0, 67, 63.5, 17, { fill: '#fbf6ea', radius: 0, opacity: 92 })], text('Name', 4, 68, 55.5, 8, 13, title), text('Rules', 4, 76, 55.5, 7, 8)] }),
      number: () => ({ bg: '#b8642a', cols: ['Name', 'Number', 'Rules'], layers: [paper, ['text', { ...text('Number', 7, 6, 16, 11, 20, title)[1], name: 'Corner', align: 'left' }], text('Number', 7, 20, 49.5, 34, 80, title), text('Name', 7, 57, 49.5, 10, 13, title), text('Rules', 8, 69, 47.5, 13, 9)] }),
    }[key]?.();
    if (!made) return null;
    const words = { Rules: 'What this card does.', Number: '7' };
    return { ...made, sample: Object.fromEntries(made.cols.filter((c) => words[c]).map((c) => [c, words[c]])) };
  };

  if (typeof module !== 'undefined') module.exports = C;
})(typeof window === 'undefined' ? globalThis : window);
