// node --test
const test = require('node:test'), assert = require('node:assert/strict'), C = require('../src/core.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('a template takes values from the row and shows unknown columns', () => {
  assert.equal(C.fill('{Name}: {Cost} {Typo} {constructor}', { v: { Name: 'Orc', Cost: '3' } }), 'Orc: 3 {Typo} {constructor}');
  assert.equal(C.renameColumn('{ Cost } and {Costs}', 'Cost', 'Price'), '{Price} and {Costs}');
});
test('CSV: quotes, line breaks in cells, semicolons, tabs, and back again', () => {
  assert.deepEqual(C.parseTable('a,b\r\n"x, ""y""\nz",2\r\n'), [['a', 'b'], ['x, "y"\nz', '2']]);
  assert.deepEqual(C.parseTable('a;b\n1,5;2'), [['a', 'b'], ['1,5', '2']]);
  assert.deepEqual(C.parseTable('a\tb\n1\t'), [['a', 'b'], ['1', '']]);
  const t = [['a "q"', 'b,c'], ['1\n2', '']];
  assert.deepEqual(C.parseTable(C.toCSV(t)), t);
});
test('rows: Copies is read, double headings stay apart, empty lines go', () => {
  const r = C.tableToRows([['Name', 'Qty', 'Name'], ['A', '3', 'x'], ['', '', ''], ['B', 'many', 'y']]);
  assert.deepEqual(r.cols, ['Name', 'Name 2']);
  assert.deepEqual(r.rows.map((x) => [x.n, x.v]), [[3, { Name: 'A', 'Name 2': 'x' }], [1, { Name: 'B', 'Name 2': 'y' }]]);
});
test('dice faces: numbers and symbols', () => {
  assert.deepEqual(C.readFace('2[sword][coin]'), { num: 0, sym: { sword: 2, coin: 1 } });
  assert.equal(C.readFace('-1').num, -1);
  assert.equal(C.faceValue('Miss', 'sum'), 0);
});
test('odds of 2d6, of the best 3 of 4d6, and of a big pool', () => {
  const d6 = [1, 2, 3, 4, 5, 6], at = (o, v) => o.dist.find((x) => x[0] === v)[1];
  const two = C.odds([d6, d6]);
  assert.equal(two.dist.length, 11); near(at(two, 7), 6 / 36); near(at(two, 12), 1 / 36);
  near(at(C.odds([d6, d6, d6, d6], 3), 18), 21 / 1296);
  near(C.odds(Array(20).fill(d6)).dist.reduce((a, x) => a + x[1], 0), 1);
  const big = C.odds(Array(12).fill(d6), 2);
  assert.equal(big.exact, false); near(big.dist.reduce((a, x) => a + x[1], 0), 1, 1e-6);
});
test('chance to draw: 4 aces in 52, five cards', () => {
  near(C.drawOdds(52, 4, 5, 1), 0.341158, 1e-5);
  near(C.drawOdds(10, 0, 5, 1), 0); near(C.drawOdds(10, 3, 10, 3), 1); near(C.drawOdds(10, 3, 99, 4), 0);
});
test('sheets: 9 poker cards on A4 and Letter, backs mirrored, big boards do not fit', () => {
  for (const [w, h] of [[210, 297], [215.9, 279.4]]) assert.equal(C.impose(w, h, 5, 63.5, 88.9, 0, 0).per, 9);
  const f = C.impose(210, 297, 5, 63.5, 88.9, 0, 0);
  near(f.at(0, false).x, f.at(2, true).x); near(f.at(0, false).y, f.at(2, true).y);
  assert.equal(C.impose(210, 297, 5, 88.9, 63.5, 0, 0).rot, true);
  assert.equal(C.impose(210, 297, 5, 420, 297, 0, 0), null);
});
test('shuffle keeps every card and is even', () => {
  const seen = [0, 0, 0];
  for (let i = 0; i < 6000; i++) { const a = C.shuffle([0, 1, 2]); assert.deepEqual([...a].sort(), [0, 1, 2]); seen[a[0]]++; }
  seen.forEach((n) => assert.ok(n > 1800 && n < 2200, String(seen)));
});
test('zip can be opened again', async () => {
  const read = await C.unzip(C.zip([{ name: 'a/ü.txt', data: new TextEncoder().encode('héllo') }, { name: 'b', data: new Uint8Array(0) }]).buffer);
  assert.equal(await read('a/ü.txt'), 'héllo'); assert.equal(await read('b'), ''); assert.equal(await read('c'), null);
});
test('cut marks: one at every card edge, only in the margin', () => {
  const f = C.impose(210, 297, 5, 63.5, 88.9, 0, 0), m = C.cutMarks(f, 210, 297);
  assert.equal(m.length, 16); // 4 edges up and 4 across, a mark at both ends of each
  const xs = [...new Set(m.filter((l) => l[0] === l[2]).map((l) => +l[0].toFixed(3)))];
  assert.deepEqual(xs, [9.75, 73.25, 136.75, 200.25]);
  const right = f.x0 + 3 * f.W, bottom = f.y0 + 3 * f.H;
  for (const [x1, y1, x2, y2] of m) {
    const inside = (x, y) => x > f.x0 - 0.5 && x < right + 0.5 && y > f.y0 - 0.5 && y < bottom + 0.5;
    assert.ok(!inside(x1, y1) && !inside(x2, y2));
    for (const [x, y] of [[x1, y1], [x2, y2]]) assert.ok(x >= 0 && x <= 210 && y >= 0 && y <= 297);
  }
});
test('backs: every point of a back lands behind the same point of its front, turned pieces too', () => {
  const on = ([a, b, c, d, e, f], u, v) => [a * u + c * v + e, b * u + d * v + f];
  for (const [w, h] of [[63.5, 88.9], [88.9, 63.5]]) {
    const f = C.impose(210, 297, 5, w, h, 0, 0);
    assert.equal(f.rot, w > h);
    for (const i of [0, 4, 7]) for (const [u, v] of [[0, 0], [10, 3]]) {
      const [fx, fy] = on(C.place(f, i, w, h, false), u, v), [bx, by] = on(C.place(f, i, w, h, true), w - u, v);
      near(fx, 210 - bx); near(fy, by); // the sheet turned over on its long edge
    }
  }
});

test('arranging: the space a turned layer takes, and which layers a box holds', () => {
  const up = C.bounds({ x: 10, y: 10, w: 20, h: 10, rot: 90 });
  near(up.x, 15); near(up.y, 5); near(up.w, 10); near(up.h, 20);
  const box = C.around([0, 0], [40, 30]);
  assert.deepEqual(C.around([40, 30], [0, 0]), box);
  assert.ok(C.within(box, { x: 5, y: 5, w: 10, h: 10, rot: 0 }));
  assert.ok(!C.within(box, { x: -3, y: -3, w: 70, h: 95, rot: 0 }), 'a background that sticks out is not picked');
  assert.deepEqual(C.union([{ x: 1, y: 2, w: 3, h: 4 }, { x: 10, y: 0, w: 5, h: 5 }]), { x: 1, y: 0, w: 14, h: 6 });
});

test('arranging: lining up and equal gaps', () => {
  const a = { x: 10, y: 0, w: 10, h: 4 }, b = { x: 4, y: 20, w: 20, h: 6 }, c = { x: 30, y: 8, w: 4, h: 2 }, all = [a, b, c];
  const moved = (how) => C.align(all, how).map(([dx, dy], i) => [all[i].x + dx, all[i].y + dy]);
  assert.deepEqual(moved('left'), [[4, 0], [4, 20], [4, 8]]);
  assert.deepEqual(moved('right'), [[24, 0], [14, 20], [30, 8]]);
  assert.deepEqual(moved('bottom'), [[10, 22], [4, 20], [30, 24]]);
  assert.deepEqual(moved('centre'), [[14, 0], [9, 20], [17, 8]]);
  assert.deepEqual(moved('middle'), [[10, 11], [4, 10], [30, 12]]);
  const down = C.space(all, 'y').map(([, dy], i) => all[i].y + dy);
  assert.deepEqual(down, [0, 20, 11]);
  near(down[2] - (down[0] + a.h), down[1] - (down[2] + c.h));
  assert.deepEqual(C.space([a, b], 'x'), [[0, 0], [0, 0]], 'two have nothing to even out');
});

test('arranging: snapping takes the nearest line, edge to edge and centre to centre', () => {
  const lines = C.snapLines(10, [{ x: 20, y: 0, w: 30, h: 5 }], 'x', 100);
  assert.deepEqual(C.snap(19.4, lines, 1), { v: 20, at: 20 }, 'left edge to left edge');
  assert.deepEqual(C.snap(10.3, lines, 1), { v: 10, at: 20 }, 'right edge to left edge');
  assert.deepEqual(C.snap(29.8, lines, 1), { v: 30, at: 35 }, 'centre to centre');
  assert.deepEqual(C.snap(45.2, lines, 1), { v: 45, at: 50 }, 'centre of the card');
  assert.deepEqual(C.snap(26, lines, 1), { v: 26, at: null }, 'nothing near');
});

test('arranging: dragging layers in the list changes what lies on top', () => {
  const list = ['back', 'a', 'b', 'front'];
  assert.deepEqual(C.reorder(list, ['back'], 'front', true), ['a', 'b', 'front', 'back']);
  assert.deepEqual(C.reorder(list, ['front'], 'a', false), ['back', 'front', 'a', 'b']);
  assert.deepEqual(C.reorder(list, ['front', 'back'], 'b', false), ['a', 'back', 'front', 'b'], 'several keep their order');
  assert.deepEqual(C.reorder(list, ['a'], 'a', true), list, 'dropped on itself');
});

test('styles: a text takes a style, a change reaches every user, and dropping it changes no look', () => {
  const text = (id, o = {}) => ({ id, type: 'text', text: id, x: 1, font: 'Sans', size: 10, bold: false, italic: false, align: 'left', valign: 'top', color: '#000000', shrink: true, style: '', ...o });
  const a = text('a', { size: 20, bold: true }), b = text('b'), c = text('c', { color: '#ff0000' }), box = { id: 'r', type: 'rect' };
  const game = { styles: [], pieces: [{ front: { layers: [a, b, box] }, back: { layers: [] } }, { front: { layers: [] }, back: { layers: [c] } }] };
  const title = C.styleFrom(a, C.styleName(game.styles, '  Title '), 's1');
  game.styles.push(title);
  assert.deepEqual([title.name, title.size, title.bold, title.text, title.x], ['Title', 20, true, undefined, undefined]);
  for (const l of [a, b, c]) C.useStyle(l, title);
  assert.deepEqual([b.size, b.bold, b.text, c.color, c.style], [20, true, 'b', '#000000', 's1']);
  title.size = 30; c.color = '#00ff00';
  C.restyle(game, title, 'size');
  assert.deepEqual([a.size, b.size, c.size, c.color], [30, 30, 30, '#00ff00'], 'only what changed is passed on');
  C.dropStyle(game, 's1');
  assert.deepEqual([game.styles.length, a.style, c.style, c.size], [0, '', '', 30]);
  assert.equal(C.styleName([{ name: 'Title' }, { name: 'Title 2' }], 'Title'), 'Title 3');
  assert.equal(C.styleName([], '   '), 'Style');
});

test('copying to another deck: new ids, made smaller only where they would not fit, and the columns they need', () => {
  const t = { id: 'a', type: 'text', text: '{Name} {Typo}', size: 20, x: 10, y: 20, w: 40, h: 10, showIf: 'Cost', style: '' };
  const box = { id: 'b', type: 'rect', fill: '{Colour}', stroke: '', sw: 1, radius: 2, x: 0, y: 0, w: 60, h: 80, showIf: '' };
  let n = 0;
  const id = () => `n${++n}`;
  const same = C.copiesFor([t, box], { w: 60, h: 80 }, { w: 70, h: 120 }, id);
  assert.deepEqual(same, [{ ...t, id: 'n1' }, { ...box, id: 'n2' }]);
  const small = C.copiesFor([t, box, { ...t, style: 's' }], { w: 60, h: 80 }, { w: 30, h: 60 }, id);
  assert.deepEqual([small[0].x, small[0].y, small[0].w, small[0].h, small[0].size], [5, 10, 20, 5, 10]);
  assert.deepEqual([small[1].w, small[1].h, small[1].sw, small[1].radius], [30, 40, 0.5, 1]);
  assert.equal(small[2].size, 20, 'the size of a styled text belongs to the style');
  assert.deepEqual([t.x, t.id], [10, 'a'], 'the originals stay');
  assert.deepEqual(C.columnsNeeded([t, box], ['Name', 'Cost', 'Colour'], ['Colour']), ['Name', 'Cost']);
});

test('layouts: everything stays on the card at every size, and reads only its own columns', () => {
  for (const [w, h] of [[63.5, 88.9], [57, 89], [44, 63], [70, 120], [70, 70]]) {
    for (const [key] of C.LAYOUTS) {
      const got = C.layout(key, w, h);
      for (const [type, o] of got.layers) {
        assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= w + 0.11 && o.y + o.h <= h + 0.11, `${key} ${w}x${h}: ${type} ${o.name} leaves the card`);
        for (const c of [...C.columnsIn(o.text), ...C.columnsIn(o.src)]) assert.ok(got.cols.includes(c), `${key}: ${c}`);
      }
      assert.deepEqual(Object.keys(got.sample).filter((c) => !got.cols.includes(c)), []);
    }
  }
  assert.equal(C.layout('plain', 63.5, 88.9), null);
});

test('arranging: spacing layers that do not fit keeps every one inside the space they took', () => {
  // A narrow one and two wide ones, together wider than their span: the gaps would be negative.
  const boxes = [{ x: 4, y: 4, w: 10, h: 5 }, { x: 5, y: 12, w: 40, h: 5 }, { x: 6, y: 20, w: 40, h: 5 }], u = C.union(boxes);
  for (const axis of ['x', 'y']) {
    const tall = boxes.map((b) => (axis === 'x' ? b : { x: b.y, y: b.x, w: b.h, h: b.w })), span = C.union(tall), size = axis === 'x' ? 'w' : 'h';
    C.space(tall, axis).forEach((move, i) => {
      const at = tall[i][axis] + move[axis === 'x' ? 0 : 1];
      assert.ok(at >= span[axis] - 1e-9 && at + tall[i][size] <= span[axis] + span[size] + 1e-9, `${axis}: layer ${i} at ${at}`);
    });
  }
  assert.equal(u.x, 4);
});
