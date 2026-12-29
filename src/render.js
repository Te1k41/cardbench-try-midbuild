// Turns a card face or a die into SVG. The same drawing is used on screen, on the table, in print and in PNGs.
const R = {};
R.PT = 25.4 / 72;
R.n = 0;
R.FONTS = {
  Sans: "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
  Serif: "Georgia, 'Times New Roman', serif",
  Condensed: "'Arial Narrow', 'Roboto Condensed', 'Liberation Sans Narrow', sans-serif",
  Heavy: "Impact, 'Arial Black', sans-serif",
  Typewriter: "'Courier New', monospace",
  Handwritten: "'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive",
};
R.family = (game, name) => (game.fonts.some((f) => f.name === name) ? `'${name.replace(/['\\]/g, '')}', sans-serif` : R.FONTS[name] || R.FONTS.Sans);
R.ctx = document.createElement('canvas').getContext('2d');
R.color = (c, row, fallback) => { const x = C.fill(c, row).trim(); return x && CSS.supports('color', x) ? x : fallback; };

// Finds a picture by name; "art/Goblin.png", "goblin" and "Goblin.PNG" all find goblin.png.
R.asset = (game, name) => {
  if (!name) return null;
  if (Object.hasOwn(game.assets, name)) return name;
  const bare = (s) => s.toLowerCase().split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/, '');
  return Object.keys(game.assets).find((k) => bare(k) === bare(name)) || null;
};
R.urls = new Map();
R.href = (game, name, embed) => {
  const data = game.assets[name];
  if (embed) return data;
  if (!R.urls.has(data)) {
    const [h, b] = data.split(','), bin = atob(b);
    R.urls.set(data, URL.createObjectURL(new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: h.slice(5, h.indexOf(';')) })));
  }
  return R.urls.get(data);
};

// **bold** and [icon] inside text. Gives lines of runs, and the size that fits when shrink is on.
R.layout = (game, o, str) => {
  const fam = R.family(game, o.font);
  const setFont = (b) => { R.ctx.font = `${o.italic ? 'italic ' : ''}${b ? 700 : 400} 100px ${fam}`; };
  const words = []; // {w: segments, space, nl}
  let bold = !!o.bold, cur = null;
  const seg = (s) => { if (!cur) words.push(cur = { segs: [] }); cur.segs.push(s); };
  for (const m of String(str).matchAll(/\*\*|\[([a-z0-9-]+)\]|\n|[^\S\n]+|[^\s[*]+|./gi)) {
    const t = m[0];
    if (t === '**') bold = !!o.bold || !bold;
    else if (t === '\n') { words.push({ nl: true }); cur = null; } else if (/^\s+$/.test(t)) { if (cur) cur.space = true; cur = null; } else if (m[1] && Object.hasOwn(ICONS, m[1].toLowerCase())) seg({ icon: m[1].toLowerCase(), b: bold, w: 1.05 });
    else { setFont(bold); seg({ t, b: bold, w: R.ctx.measureText(t).width / 100 }); }
  }
  setFont(!!o.bold);
  const sp = R.ctx.measureText(' ').width / 100, lh = o.lh || 1.2;
  const wrap = (size) => {
    const max = o.w / size, lines = [{ segs: [], w: 0 }];
    let wide = false, pend = false;
    for (const w of words) {
      if (w.nl) { lines.push({ segs: [], w: 0 }); pend = false; continue; }
      const ww = w.segs.reduce((a, s) => a + s.w, 0);
      let l = lines.at(-1);
      if (l.segs.length && l.w + (pend ? sp : 0) + ww > max + 0.01) lines.push(l = { segs: [], w: 0 });
      else if (pend && l.segs.length) { l.segs.push({ t: ' ', b: w.segs[0].b, w: sp }); l.w += sp; }
      if (ww > max + 0.01) wide = true;
      l.segs.push(...w.segs); l.w += ww;
      pend = !!w.space;
    }
    return { lines, size, lh, over: wide || lines.length * lh * size > o.h + 0.05 };
  };
  const full = o.size * R.PT;
  let out = wrap(full);
  for (let k = 0.95; out.over && o.shrink && k >= 0.45; k -= 0.05) out = wrap(full * k);
  return out;
};

R.icon = (name, x, y, s, fill) => `<path fill-rule="evenodd" fill="${C.esc(fill)}" transform="translate(${x} ${y}) scale(${s / 24})" d="${ICONS[name]}"/>`;

R.text = (game, o, str, color) => {
  const L = R.layout(game, o, str), { size, lh } = L, H = L.lines.length * lh * size;
  let y = o.valign === 'middle' ? (o.h - H) / 2 : o.valign === 'bottom' ? o.h - H : 0, s = '';
  const fam = C.esc(R.family(game, o.font));
  for (const l of L.lines) {
    let x = o.align === 'center' ? (o.w - l.w * size) / 2 : o.align === 'right' ? o.w - l.w * size : 0;
    const base = y + size * (lh / 2 + 0.34);
    for (let i = 0; i < l.segs.length; i++) {
      const g = l.segs[i];
      if (g.icon) s += R.icon(g.icon, +(x + size * 0.05).toFixed(3), +(base - size * 0.83).toFixed(3), size * 0.95, color);
      else if (g.t !== ' ') s += `<text x="${x.toFixed(3)}" y="${base.toFixed(3)}" font-family="${fam}" font-size="${size.toFixed(3)}"${g.b ? ' font-weight="700"' : ''}${o.italic ? ' font-style="italic"' : ''} fill="${C.esc(color)}">${C.esc(g.t)}</text>`;
      x += g.w * size;
    }
    y += lh * size;
  }
  return { svg: s, over: L.over };
};

R.shape = (p, extra = 0) => {
  const w = p.w + 2 * extra, h = p.h + 2 * extra;
  if (p.shape === 'circle') return `<ellipse cx="${p.w / 2}" cy="${p.h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
  if (p.shape === 'hex') return `<polygon points="${[[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]].map(([a, b]) => `${a * w - extra},${b * h - extra}`).join(' ')}"/>`;
  return `<rect x="${-extra}" y="${-extra}" width="${w}" height="${h}" rx="${extra ? 0 : p.radius || 0}"/>`;
};

R.shown = (l, row) => {
  if (l.hide) return false;
  if (!l.showIf) return true;
  const v = String(row?.v[l.showIf] ?? '').trim().toLowerCase();
  return v !== '' && v !== '0' && v !== 'no' && v !== 'false';
};

R.layer = (game, l, row, opt, problems) => {
  const id = `c${++R.n}`, op = l.opacity < 100 ? ` opacity="${l.opacity / 100}"` : '';
  let s = '';
  if (l.type === 'text') {
    const t = R.text(game, l, C.fill(l.text, row), R.color(l.color, row, '#000'));
    s = t.svg;
    if (t.over) problems?.push(`“${l.name}” does not fit its box`);
  } else if (l.type === 'rect' || l.type === 'ellipse') {
    const a = `fill="${C.esc(R.color(l.fill, row, 'none'))}" stroke="${C.esc(R.color(l.stroke, row, 'none'))}" stroke-width="${l.sw || 0}"`;
    s = l.type === 'rect' ? `<rect width="${l.w}" height="${l.h}" rx="${l.radius || 0}" ${a}/>` : `<ellipse cx="${l.w / 2}" cy="${l.h / 2}" rx="${l.w / 2}" ry="${l.h / 2}" ${a}/>`;
  } else if (l.type === 'icon') {
    const name = C.fill(l.icon, row).trim().toLowerCase().replace(/[[\]]/g, ''), k = Math.min(l.w, l.h);
    if (Object.hasOwn(ICONS, name)) s = R.icon(name, (l.w - k) / 2, (l.h - k) / 2, k, R.color(l.color, row, '#000'));
    else if (name) problems?.push(`“${l.name}”: there is no icon called “${name}”`);
  } else if (l.type === 'image') {
    const want = C.fill(l.src, row).trim(), a = R.asset(game, want);
    if (a) s = `<clipPath id="${id}"><rect width="${l.w}" height="${l.h}" rx="${l.radius || 0}"/></clipPath><image clip-path="url(#${id})" width="${l.w}" height="${l.h}" preserveAspectRatio="xMidYMid ${l.fit === 'contain' ? 'meet' : 'slice'}" href="${C.esc(R.href(game, a, opt.embed))}"/>`;
    else {
      if (want) problems?.push(`“${l.name}”: picture “${want}” is not in this game`);
      if (opt.edit) s = `<rect width="${l.w}" height="${l.h}" fill="#8894a822" stroke="#8894a8" stroke-width=".3" stroke-dasharray="1.5 1"/>${R.icon('mountain', l.w / 2 - 4, l.h / 2 - 4, 8, '#8894a8')}`;
    }
  }
  const rot = l.rot ? ` rotate(${l.rot} ${l.w / 2} ${l.h / 2})` : '';
  return `<g transform="translate(${l.x} ${l.y})${rot}"${op}>${s}</g>`;
};

// opt: bleed (mm outside the cut line), square (keep the corners, scissors do the rest), embed (pictures inside the file), edit, box (part of the piece only)
R.face = (game, p, row, side, opt = {}, problems) => {
  if (row) row = { ...row, v: { ...Object.fromEntries(p.cols.map((c) => [c, ''])), ...row.v } }; // cells never filled in are empty
  const f = p[side], b = opt.bleed || 0, id = `c${++R.n}`;
  const [x, y, w, h] = opt.box || [-b, -b, p.w + 2 * b, p.h + 2 * b];
  const fonts = opt.embed ? `<style>${game.fonts.map((q) => `@font-face{font-family:'${q.name.replace(/['\\<]/g, '')}';src:url(${q.data})}`).join('')}</style>` : '';
  const bg = R.color(f.bg, row, '#fff');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" class="face">${fonts}<clipPath id="${id}">${b || opt.square ? `<rect x="${-b}" y="${-b}" width="${p.w + 2 * b}" height="${p.h + 2 * b}"/>` : R.shape(p)}</clipPath><g clip-path="url(#${id})"><rect x="${-b}" y="${-b}" width="${p.w + 2 * b}" height="${p.h + 2 * b}" fill="${C.esc(bg)}"/>${f.layers.filter((l) => R.shown(l, row)).map((l) => R.layer(game, l, row, opt, problems)).join('')}</g></svg>`;
};
R.problems = (game, p, row, side) => { const out = []; R.face(game, p, row, side, {}, out); return out; };

// Dice: the outline hints at the kind of die; the text box is where the face goes.
R.DIE = {
  4: ['50,6 96,88 4,88', [26, 42, 48, 38]], 6: [null, [14, 14, 72, 72]], 8: ['50,3 95,50 50,97 5,50', [25, 27, 50, 46]],
  10: ['50,3 97,42 50,97 3,42', [24, 22, 52, 44]], 12: ['50,3 97,38 79,95 21,95 3,38', [20, 27, 60, 50]], 20: ['50,2 93,26 93,74 50,98 7,74 7,26', [21, 27, 58, 46]],
};
R.die = (game, d, i, embed) => {
  const n = d.faces.length, [pts, [x, y, w, h]] = R.DIE[n] || (n < 6 ? R.DIE[6] : R.DIE[20]);
  const col = R.color(d.color, null, '#fff'), ink = R.color(d.ink, null, '#111');
  const st = `fill="${C.esc(col)}" stroke="#0a1330" stroke-opacity=".35" stroke-width="2" stroke-linejoin="round"`;
  const body = pts ? `<polygon points="${pts}" ${st}/>` : `<rect x="3" y="3" width="94" height="94" rx="16" ${st}/>`;
  const f = String(d.faces[i] ?? ''), icons = (f.match(/\[/g) || []).length, len = f.replace(/\[[^\]]*\]/g, 'X').length;
  const size = (icons > 1 || len > 2 ? 34 : n === 6 ? 56 : 40) / R.PT;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" class="die-svg">${body}<g transform="translate(${x} ${y})">${R.text(game, { w, h, size, font: 'Sans', bold: true, align: 'center', valign: 'middle', shrink: true, lh: 1.05 }, f, ink).svg}</g></svg>`;
};
