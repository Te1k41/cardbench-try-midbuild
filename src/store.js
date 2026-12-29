// Games are kept in this browser's own database on this computer. Nothing is sent anywhere.
const Store = {
  db: null,
  open() {
    return new Promise((ok, no) => {
      const q = indexedDB.open('cardbench', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('games', { keyPath: 'id' });
      q.onsuccess = () => { Store.db = q.result; ok(); };
      q.onerror = () => no(q.error);
    });
  },
  run(mode, fn) {
    return new Promise((ok, no) => {
      const t = Store.db.transaction('games', mode), out = { v: undefined };
      fn(t.objectStore('games'), out, t);
      t.oncomplete = () => ok(out.v);
      t.onerror = t.onabort = () => no(out.err || t.error || new Error('not saved'));
    });
  },
  list: () => Store.run('readonly', (s, o) => { s.getAll().onsuccess = (e) => { o.v = e.target.result; }; }),
  get: (id) => Store.run('readonly', (s, o) => { s.get(id).onsuccess = (e) => { o.v = e.target.result; }; }),
  del: (id) => Store.run('readwrite', (s) => { s.delete(id); }),
  // Refuses to write over a newer copy saved from another tab.
  put: (g) => Store.run('readwrite', (s, o, t) => {
    s.get(g.id).onsuccess = (e) => {
      if (e.target.result && e.target.result.rev !== g.rev) { o.err = new Error('other-tab'); t.abort(); return; }
      s.put({ ...g, rev: g.rev + 1 });
    };
  }).then(() => { g.rev++; }),
};

const Make = {
  layer(type, o = {}) {
    const base = { id: C.uid(), type, name: { text: 'Text', image: 'Picture', rect: 'Box', ellipse: 'Oval', icon: 'Icon' }[type], x: 8, y: 8, w: 30, h: 20, rot: 0, opacity: 100, hide: false, lock: false, showIf: '' };
    const more = {
      text: { text: 'Your text', font: 'Sans', size: 10, bold: false, italic: false, align: 'left', valign: 'top', color: '#16213d', shrink: true, h: 10, style: '' },
      image: { src: '', fit: 'cover', radius: 0 },
      rect: { fill: '#dfe5f0', stroke: '', sw: 0, radius: 2 },
      ellipse: { fill: '#dfe5f0', stroke: '', sw: 0, w: 20 },
      icon: { icon: 'star', color: '#16213d', w: 12, h: 12 },
    }[type];
    return { ...base, ...more, ...o };
  },
  KINDS: {
    'Poker card|64 × 89 mm': { kind: 'card', w: 63.5, h: 88.9, shape: 'rect', radius: 3 },
    'Bridge card|57 × 89 mm': { kind: 'card', w: 57, h: 89, shape: 'rect', radius: 3 },
    'Mini card|44 × 63 mm': { kind: 'card', w: 44, h: 63, shape: 'rect', radius: 2.5 },
    'Tarot card|70 × 120 mm': { kind: 'card', w: 70, h: 120, shape: 'rect', radius: 3 },
    'Square card|70 × 70 mm': { kind: 'card', w: 70, h: 70, shape: 'rect', radius: 3 },
    'Round token|25 mm': { kind: 'token', w: 25, h: 25, shape: 'circle', radius: 0 },
    'Square tile|45 mm': { kind: 'tile', w: 45, h: 45, shape: 'rect', radius: 1 },
    'Hex tile|60 × 52 mm': { kind: 'tile', w: 60, h: 52, shape: 'hex', radius: 0 },
    'Board|A3, 420 × 297 mm': { kind: 'board', w: 420, h: 297, shape: 'rect', radius: 0 },
    'Small board|200 × 200 mm': { kind: 'board', w: 200, h: 200, shape: 'rect', radius: 0 },
  },
  row: (v = {}, n = 1) => ({ id: C.uid(), n, v }),
  piece(name, size, cols = ['Name'], rows) {
    const { w, h, kind } = size, L = Make.layer, card = kind === 'card', m = Math.min(w, h);
    const front = card
      ? [L('text', { name: 'Name', text: '{Name}', x: 5, y: 5, w: w - 10, h: 8, size: 13, bold: true }), L('text', { name: 'Rules', text: cols.includes('Rules') ? '{Rules}' : '', x: 5, y: h * 0.55, w: w - 10, h: h * 0.45 - 5, size: 9 })]
      : [L('text', { name: 'Name', text: '{Name}', x: w * 0.15, y: h / 2 - m * 0.12, w: w * 0.7, h: m * 0.24, size: Math.min(48, Math.round(m * 0.4)), bold: true, align: 'center', valign: 'middle' })];
    return { id: C.uid(), name, ...size, cols, rows: rows || [Make.row({ [cols[0]]: name + ' 1' })], front: { bg: '#ffffff', layers: front }, back: { bg: '#24407a', layers: [] } };
  },
  die: (name, n, color = '#ffffff', ink = '#16213d', faces) => ({ id: C.uid(), name, color, ink, n: 1, faces: faces || Array.from({ length: n }, (_, i) => String(i + 1)) }),
  game: (name) => ({ v: 1, id: C.uid() + C.uid(), rev: 0, name, created: Date.now(), updated: Date.now(), rules: '', assets: {}, fonts: [], styles: [], pieces: [], dice: [], sketch: { notes: [], links: [], strokes: [] }, table: null, setup: null, playtest: null }),
  blank(name) {
    const g = Make.game(name);
    g.pieces.push(Make.piece('Cards', Make.KINDS['Poker card|64 × 89 mm'], ['Name', 'Rules'], [Make.row({ Name: 'First card', Rules: 'What does it do?' })]));
    g.dice.push(Object.assign(Make.die('Six-sided die', 6), { n: 2 }));
    return g;
  },
  // A new piece in one of the ready-made layouts; a plain one when there is no such layout.
  laidOut(name, size, key) {
    const made = size.kind === 'card' && C.layout(key, size.w, size.h);
    if (!made) return Make.piece(name, size, size.kind === 'card' ? ['Name', 'Rules'] : ['Name']);
    const p = Make.piece(name, size, made.cols, [Make.row({ Name: `${name} 1`, ...made.sample })]);
    p.front = { bg: made.bg, layers: made.layers.map(([type, o]) => Make.layer(type, o)) };
    return p;
  },
  // A small complete game, so every part of the app has something to show.
  sample() {
    const g = Make.game('Last Boat In'), L = Make.layer;
    g.rules = `LAST BOAT IN, for 2 to 4 captains

Setup: shuffle the Catch deck and turn four cards face up. Everyone takes 2 coins.

On your turn, roll the three Net dice and the Weather die.
- Put aside the Net dice you like (select one and press H) and roll the others again, up to two more times.
- The Weather die may be rolled again too, but each time costs 1 coin.
- If the Weather die shows a wave, one Net die of your choice is lost.

Take one face-up card if your dice show everything it asks for. Put it in front of you and turn up a new one. If you can't take any, take 1 coin.

The game ends when the deck is empty. Most points wins; 3 coins are worth 1 point.`;
    const cols = ['Name', 'Needs', 'Points', 'Rules', 'Colour', 'Icon'];
    const T = [['Harbour Sprat', '[fish]', 1, 'Take 1 [coin].', '#2f7f9e', 'fish', 4], ['Silver Herring', '[fish][fish]', 2, '', '#2f7f9e', 'fish', 3], ['Old Pike', '[fish][fish][fish]', 5, 'Everyone else may roll one die for 1 [coin].', '#1f5876', 'fish', 2],
      ['Lost Anchor', '[anchor]', 1, 'From now on, waves take nothing from you on your **first** roll.', '#6b5b95', 'anchor', 2], ['Harbour Tug', '[anchor][fish]', 3, 'Look at the top card of the deck.', '#6b5b95', 'anchor', 3], ['Sunken Bell', '[anchor][anchor]', 4, 'Take 2 [coin].', '#4c3f73', 'anchor', 2],
      ['Pearl', '[star]', 2, '', '#b8642a', 'gem', 3], ['Lucky Lantern', '[star][fish]', 3, 'Reroll the Weather die for free, once a turn.', '#b8642a', 'sun', 2], ['Captain’s Map', '[star][anchor]', 4, 'Turn up one extra card now.', '#8f4418', 'target', 2], ['The Moonfish', '[star][star][fish]', 8, 'If you take this, the game ends after this round.', '#23306b', 'moon', 1]];
    const p = Make.piece('Catch deck', Make.KINDS['Poker card|64 × 89 mm'], cols, T.map((t) => Make.row(Object.fromEntries(cols.map((c, i) => [c, String(t[i])])), t[6])));
    p.front = { bg: '{Colour}', layers: [
      L('rect', { name: 'Paper', x: 4, y: 4, w: 55.5, h: 80.9, fill: '#fbf6ea', radius: 2 }),
      L('rect', { name: 'Picture field', x: 4, y: 15, w: 55.5, h: 33, fill: '{Colour}', radius: 0, opacity: 100 }),
      L('ellipse', { name: 'Light', x: 18.75, y: 18.5, w: 26, h: 26, fill: '#fbf6ea', opacity: 22 }),
      L('icon', { name: 'Big icon', icon: '{Icon}', x: 22.75, y: 22.5, w: 18, h: 18, color: '#fbf6ea' }),
      L('text', { name: 'Name', text: '{Name}', x: 7, y: 5.5, w: 40, h: 8, size: 13, bold: true, font: 'Serif', valign: 'middle' }),
      L('text', { name: 'Points', text: '{Points}', x: 47, y: 5.5, w: 10, h: 8, size: 17, bold: true, font: 'Serif', align: 'right', valign: 'middle', color: '{Colour}' }),
      L('text', { name: 'Needs', text: '{Needs}', x: 7, y: 50.5, w: 49.5, h: 8, size: 18, color: '{Colour}', align: 'center', valign: 'middle' }),
      L('rect', { name: 'Line', x: 12, y: 60.5, w: 39.5, h: 0.3, fill: '{Colour}', radius: 0, opacity: 50 }),
      L('text', { name: 'Rules', text: '{Rules}', x: 8, y: 62, w: 47.5, h: 20, size: 9.5, font: 'Serif', align: 'center', valign: 'middle' }),
    ] };
    p.back = { bg: '#16325c', layers: [L('rect', { name: 'Frame', x: 5, y: 5, w: 53.5, h: 78.9, fill: '', stroke: '#e9b44c', sw: 0.6, radius: 2 }), L('icon', { name: 'Wave', icon: 'wave', x: 16.75, y: 24, w: 30, h: 30, color: '#e9b44c' }), L('text', { name: 'Title', text: 'LAST BOAT IN', x: 8, y: 58, w: 47.5, h: 8, size: 12, bold: true, font: 'Serif', align: 'center', color: '#e9b44c' })] };
    const coin = Make.piece('Coins', Make.KINDS['Round token|25 mm'], ['Name'], [Make.row({ Name: 'Coin' }, 20)]);
    coin.front = { bg: '#e9b44c', layers: [L('ellipse', { name: 'Rim', x: 2, y: 2, w: 21, h: 21, fill: '', stroke: '#8a5a10', sw: 0.6 }), L('icon', { name: 'Coin', icon: 'anchor', x: 6.5, y: 6.5, w: 12, h: 12, color: '#8a5a10' })] };
    coin.back = { bg: coin.front.bg, layers: coin.front.layers.map((l) => ({ ...l, id: C.uid() })) };
    g.pieces.push(p, coin);
    g.dice.push(
      Object.assign(Make.die('Net die', 6, '#fbf6ea', '#1f5876', ['[fish]', '[fish]', '[fish]', '[anchor]', '[anchor]', '[star]']), { n: 3 }),
      Object.assign(Make.die('Weather die', 8, '#23306b', '#ffffff', ['[sun]', '[sun]', '[sun]', '[sun]', '[wave]', '[wave]', '[coin]', '[star]']), { n: 1 }));
    const n = (x, y, text, color) => ({ id: C.uid(), x, y, w: 190, h: 120, text, color });
    const a = n(80, 90, 'Idea\nRoll dice to catch what lies in the harbour, before the weather turns.', '#ffe27a'), b = n(360, 70, 'Tension\nEach reroll may bring a wave. When do you stop?', '#ffc2d9'), c = n(360, 250, 'To try\nIs 8 points for the Moonfish too much? See the Odds.', '#bfe6f5'), d = n(650, 160, 'Rusty Compass\nSwap one die with any face you like.', '#cdeec4');
    g.sketch.notes.push(a, b, c, d);
    g.sketch.links.push({ id: C.uid(), a: a.id, b: b.id }, { id: C.uid(), a: b.id, b: c.id });
    return g;
  },
  // Checks an opened file and fills in what is missing, so a damaged one can't break the app.
  repair(x) {
    if (!x || typeof x !== 'object' || !Array.isArray(x.pieces) || !Array.isArray(x.dice)) throw new Error('This is not a Cardbench game file.');
    const num = (v, d, a = -5000, b = 5000) => (Number.isFinite(+v) && v !== null && v !== '' ? C.clamp(+v, a, b) : d);
    const str = (v, d = '') => (v == null ? d : String(v));
    const pics = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => /^data:[a-z]+\/[\w.+-]+;base64,[A-Za-z0-9+/=]*$/.test(v)));
    const g = Make.game(str(x.name, 'Game'));
    g.rules = str(x.rules);
    g.assets = pics(x.assets);
    g.fonts = (x.fonts || []).filter((f) => f && Object.keys(pics({ a: f.data })).length).map((f) => ({ name: str(f.name), data: f.data }));
    const ids = new Set();
    const id = (v) => { v = /^[\w-]{1,40}$/.test(v) ? v : C.uid(); while (ids.has(v)) v = C.uid(); ids.add(v); return v; };
    const layer = (l) => {
      const base = Make.layer(['text', 'image', 'rect', 'ellipse', 'icon'].includes(l?.type) ? l.type : 'text'), out = {};
      for (const k of Object.keys(base)) out[k] = typeof base[k] === 'number' ? num(l[k], base[k]) : typeof base[k] === 'boolean' ? !!l[k] : str(l[k], base[k]);
      out.type = base.type; out.id = id(l.id); out.w = Math.max(0.1, out.w); out.h = Math.max(0.1, out.h);
      return out;
    };
    const face = (f) => ({ bg: str(f?.bg, '#ffffff'), layers: (f?.layers || []).map(layer) });
    // Styles come before the pieces, so that the texts still find them by their id.
    const plain = Make.layer('text');
    g.styles = (x.styles || []).filter(Boolean).map((s) => ({ id: id(s.id), name: str(s.name, 'Style'), ...Object.fromEntries(C.STYLE.map((k) => [k, typeof plain[k] === 'number' ? num(s[k], plain[k]) : typeof plain[k] === 'boolean' ? !!s[k] : str(s[k], plain[k])])) }));
    g.pieces = x.pieces.map((p) => ({
      id: id(p.id), name: str(p.name, 'Cards'), kind: ['card', 'token', 'tile', 'board'].includes(p.kind) ? p.kind : 'card', shape: ['rect', 'circle', 'hex'].includes(p.shape) ? p.shape : 'rect',
      w: num(p.w, 63.5, 5, 1200), h: num(p.h, 88.9, 5, 1200), radius: num(p.radius, 0, 0, 100), cols: (p.cols?.length ? p.cols : ['Name']).map(String), front: face(p.front), back: face(p.back),
      rows: (p.rows || []).map((r) => ({ id: id(r.id), n: C.copies(r.n), v: Object.fromEntries(Object.entries(r.v || {}).map(([k, v]) => [k, str(v)])) })),
    }));
    for (const l of C.texts(g)) if (l.style && !g.styles.some((s) => s.id === l.style)) l.style = '';
    g.dice = x.dice.map((d) => ({ id: id(d.id), name: str(d.name, 'Die'), color: str(d.color, '#fff'), ink: str(d.ink, '#111'), n: num(d.n, 1, 0, 30), faces: (d.faces?.length ? d.faces : ['1', '2']).slice(0, 100).map((f) => str(f)) }));
    const s = x.sketch || {};
    g.sketch.notes = (s.notes || []).map((n) => ({ id: id(n.id), x: num(n.x, 40), y: num(n.y, 40), w: num(n.w, 190, 60, 900), h: num(n.h, 120, 50, 900), text: str(n.text), color: str(n.color, '#ffe27a') }));
    g.sketch.links = (s.links || []).map((l) => ({ id: id(l.id), a: str(l.a), b: str(l.b) }));
    g.sketch.strokes = (s.strokes || []).map((k) => ({ id: id(k.id), color: str(k.color, '#16213d'), pts: (k.pts || []).map((v) => num(v, 0)) }));
    const table = (t) => {
      if (!t || !Array.isArray(t.items)) return null;
      const cards = (a) => (a || []).map((c) => ({ p: str(c.p), r: str(c.r), up: !!c.up }));
      return {
        items: t.items.map((i) => ({ id: id(i.id), t: ['stack', 'die', 'counter'].includes(i.t) ? i.t : 'counter', x: num(i.x, 0), y: num(i.y, 0), rot: num(i.rot, 0), lock: !!i.lock, cards: cards(i.cards), d: str(i.d), f: num(i.f, 0), hold: !!i.hold, label: str(i.label), value: num(i.value, 0, -1e6, 1e6), color: str(i.color, '#e9b44c') })),
        players: (t.players?.length ? t.players : [{}]).slice(0, 8).map((q, i) => ({ name: str(q.name, `Player ${i + 1}`), hand: cards(q.hand) })), seat: num(t.seat, 0, 0, Math.min(8, t.players?.length || 1) - 1), log: (t.log || []).slice(0, 60).map(String),
      };
    };
    g.table = table(x.table); g.setup = table(x.setup);
    g.playtest = x.playtest ? Rules.clean(x.playtest) : null;
    return g;
  },
};
// For the tests of the playtest, which play the sample game.
if (typeof module !== 'undefined') module.exports = { Make };
