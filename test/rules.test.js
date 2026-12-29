// node --test: the playtest engine. Blocks are data, and playing them is running them.
const test = require('node:test'), assert = require('node:assert/strict'), Rules = require('../src/rules.js');

const deck = (n) => ({ pieces: [{ id: 'd', kind: 'card', name: 'Deck', cols: ['Name'], rows: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, n: 1, v: { Name: `Card ${i}` } })) }], dice: [] });
const num = (v) => ({ k: 'num', v });
const rules = (turn, over = {}) => ({ ...Rules.fresh(), turn, ends: [{ id: 'w', t: 'win', value: 'score', n: num(20) }], ...over });
const score = (by) => ({ id: 's', t: 'change', value: 'score', op: 'add', by: num(by) });
const draw = (n) => ({ id: 'dr', t: 'draw', n: num(n) });
const all = (game, r, seed = 1) => { const run = Rules.play(game, r, { seed }), events = []; let step; while (!(step = run.next()).done) events.push(step.value.text); return { events, result: step.value, state: run.state }; };

test('a game plays turn by turn until somebody reaches the number', () => {
  const { result, state, events } = all(deck(30), rules([draw(2), score(5)]));
  assert.deepEqual([result.end, result.winner, result.turns], ['win', 0, 7]);
  assert.deepEqual(state.players.map((p) => [p.values.score, p.hand.length]), [[20, 8], [15, 6]]);
  assert.match(events[0], /Player 1 draws 2 cards/);
});
test('changing a block changes how the game plays', () => {
  assert.equal(all(deck(30), rules([score(5)])).result.turns, 7);
  assert.equal(all(deck(30), rules([score(10)])).result.turns, 3);
  assert.equal(all(deck(30), rules([score(10)], { players: 4 })).result.turns, 5);
});
test('the same seed plays the same game, another seed another one, and every card stays somewhere', () => {
  const hands = (seed) => all(deck(30), rules([draw(2), score(5)]), seed).state.players.map((p) => p.hand.map((c) => c.r).join()).join('|');
  assert.equal(hands(7), hands(7));
  assert.notEqual(hands(7), hands(8));
  const s = all(deck(5), rules([draw(3), score(5)])).state;
  assert.equal(s.decks.d.length + s.discards.d.length + s.players.reduce((n, p) => n + p.hand.length, 0), 5, 'an empty deck draws nothing and loses nothing');
});
test('rules that never end are stopped, with the reason', () => {
  const never = all(deck(5), rules([draw(1)])).result;
  assert.deepEqual([never.end, never.winner], ['stuck', null]);
  assert.match(never.why, /1000 turns/);
  const none = all(deck(5), rules([score(5)], { ends: [] })).result;
  assert.equal(none.end, 'stuck');
  assert.match(none.why, /ends the game/);
});
test('rules from a file: only known blocks and plain values come through', () => {
  const got = Rules.clean({ players: 99, habits: ['x', 'high:Points'], values: [{ id: 'score', name: 'Score', start: '3' }], turn: [{ t: 'evil', code: 'alert(1)' }, { t: 'draw', n: { k: 'num', v: '2' }, extra: 1 }, null], setup: 'no', ends: [{ t: 'win', value: 'score', n: { k: 'nonsense' } }] });
  assert.deepEqual([got.players, got.habits.slice(0, 2), got.values[0].start, got.setup], [4, ['random', 'high:Points'], 3, []]);
  assert.deepEqual(got.turn.map((b) => [b.t, b.n, b.extra, b.code]), [['draw', { k: 'num', v: 2 }, undefined, undefined]]);
  assert.deepEqual(got.ends[0].n, { k: 'num', v: 0 });
});

const d6 = (n) => ({ id: 'six', name: 'Die', n, faces: ['1', '2', '3', '4', '5', '6'] });
const roll = (n, die = '') => ({ id: 'ro', t: 'roll', n: num(n), die });
const when = (cond, then, other = []) => ({ id: 'if', t: 'if', cond, then, else: other });
const match = (n) => ({ k: 'match', n: num(n) });

test('the example: draw 2, roll 3 dice, two that match score 5, first to 20 wins', () => {
  const game = { ...deck(60), dice: [d6(3)] };
  const example = rules([draw(2), roll(3), when(match(2), [score(5)])]);
  const { events, state, result } = all(game, example, 3);
  assert.equal(result.end, 'win');
  let points = 0, faces = [];
  for (const e of events) {
    const rolled = /rolls (.+)$/.exec(e);
    if (rolled) faces = rolled[1].split(', ');
    if (/Score \d+ → \d+/.test(e)) { assert.ok(new Set(faces).size < 3, `scored on ${faces}`); points += 5; }
  }
  assert.equal(state.players.reduce((n, p) => n + p.values.score, 0), points);
  assert.equal(state.dice.length, 3);
  const threeOnly = all(game, rules([draw(2), roll(3), when(match(3), [score(5)])]), 3).result;
  assert.ok(threeOnly.turns > result.turns, 'asking for three makes a longer game');
});
test('repeats, until, stop, compare, else, and values of your own', () => {
  const r = rules([], { values: [{ id: 'score', name: 'Score', start: 0 }, { id: 'money', name: 'Money', start: 10 }, { id: 'pot', name: 'Pot', start: 0, shared: true }] });
  r.turn = [
    { id: 'rp', t: 'repeat', n: num(3), do: [{ id: 'm', t: 'change', value: 'money', op: 'sub', by: num(1) }, { id: 'p', t: 'change', value: 'pot', op: 'add', by: num(1) }] },
    { id: 'un', t: 'until', cond: { k: 'cmp', a: { k: 'var', id: 'money' }, op: '≤', b: num(5) }, do: [{ id: 'm2', t: 'change', value: 'money', op: 'sub', by: num(1) }] },
    when({ k: 'cmp', a: { k: 'var', id: 'pot' }, op: '>', b: num(3) }, [score(10)], [score(1), { id: 'st', t: 'stop' }]),
    score(100),
  ];
  r.ends[0].n = num(111);
  const { state, result } = all(deck(5), r);
  assert.deepEqual([state.shared.pot, state.players[0].values.money, state.players[0].values.pot], [3 * result.turns, 2, undefined], 'values stay from turn to turn, shared ones are one');
  assert.equal(result.end, 'win');
  assert.equal(all(deck(5), r).events.filter((e) => /Player 1: Score 0 → 1$/.test(e)).length, 1);
});
test('a repeat that never stops is stopped and named; odd dice blocks do no harm', () => {
  const stuck = all(deck(5), rules([{ id: 'un', t: 'until', cond: match(2), do: [] }])).result;
  assert.equal(stuck.end, 'stuck');
  assert.match(stuck.why, /repeat until/);
  assert.match(all(deck(5), rules([roll(3), score(20)])).events[0], /no dice/);
  const kept = Rules.clean(rules([when(match(2), [draw(1), { t: 'evil' }])]));
  assert.deepEqual([kept.turn[0].then.length, kept.turn[0].else, kept.turn[0].cond], [1, [], { k: 'match', n: num(2) }]);
});

// Ten cards of three kinds, with numbers and dice to ask for.
const cards = () => ({ dice: [{ id: 'six', name: 'Die', n: 3, faces: ['[a]', '[a]', '[b]', '[b]', '[b]', '[b]'] }], pieces: [{ id: 'd', kind: 'card', name: 'Deck', cols: ['Name', 'Needs', 'Points', 'Cost'], rows: [['Cheap', '[a]', '1', '1'], ['Dear', '[b][b]', '5', '4'], ['Never', '[z]', '9', '9']].map(([Name, Needs, Points, Cost], i) => ({ id: `r${i}`, n: i === 2 ? 2 : 4, v: { Name, Needs, Points, Cost } })) }] });
const fill = (n) => ({ id: 'f', t: 'fill', n: num(n), deck: '' });
const pick = (over, then = [], other = []) => ({ id: 'p', t: 'pick', from: 'middle', need: 'any', column: 'Needs', value: 'score', to: 'keep', then, else: other, ...over });
const gain = (col) => ({ id: 'g', t: 'change', value: 'score', op: 'add', by: { k: 'card', col } });
const names = (events, who) => events.flatMap((e) => new RegExp(`^${who} takes (.+)$`).exec(e)?.[1] ?? []);

test('a habit picks the card: highest, lowest, by a column of the sheet', () => {
  const r = (habit) => rules([draw(9), pick({ from: 'hand' }, [gain('Points'), { id: 'st', t: 'stop' }])], { habits: [habit, habit], ends: [{ id: 'w', t: 'win', value: 'score', n: num(1) }] });
  assert.deepEqual(names(all(cards(), r('high:Points'), 2).events, 'Player 1'), ['Never']);
  assert.deepEqual(names(all(cards(), r('low:Points'), 2).events, 'Player 1'), ['Cheap']);
});
test('only cards the dice show, or the player can afford, are taken; kept cards leave the deck', () => {
  const game = cards();
  const byDice = all(game, rules([fill(6), { id: 'ro', t: 'roll', n: num(3), die: '' }, pick({ need: 'dice' }, [gain('Points')])], { habits: ['high:Points', 'high:Points'] }), 4);
  assert.ok(!byDice.events.some((e) => /takes Never/.test(e)));
  assert.equal(byDice.state.players.reduce((n, p) => n + p.values.score, 0), byDice.state.players.flatMap((p) => p.kept).reduce((n, c) => n + Number(game.pieces[0].rows.find((x) => x.id === c.r).v.Points), 0));
  const rich = all(game, rules([fill(10), pick({ need: 'value', column: 'Cost', value: 'money' }, [], [{ id: 's', t: 'stop' }])], { values: [{ id: 'score', name: 'Score', start: 0 }, { id: 'money', name: 'Money', start: 1 }], habits: ['high:Points', 'high:Points'], ends: [{ id: 'o', t: 'out', value: 'score', deck: '' }] }));
  assert.deepEqual([...new Set(names(rich.events, 'Player \\d'))], ['Cheap']);
});
test('discards are shuffled back in, and a used-up deck ends the game for the most', () => {
  const thrown = all(deck(3), rules([draw(2), pick({ from: 'hand', to: 'discard' }), pick({ from: 'hand', to: 'discard' })]));
  assert.ok(thrown.events.some((e) => /shuffled back/.test(e)));
  assert.equal(thrown.result.end, 'stuck');
  const out = all(deck(7), rules([draw(2), score(1)], { ends: [{ id: 'o', t: 'out', value: 'score', deck: '' }] })).result;
  assert.deepEqual([out.end, out.turns, out.winner], ['tie', 4, null]);
  assert.match(out.why, /Player 1 and Player 2 tie/);
  assert.equal(all(deck(5), rules([draw(2), score(1)], { ends: [{ id: 'o', t: 'out', value: 'score', deck: '' }] })).result.winner, 0);
});
test('a special card: "if the card’s Name is …"', () => {
  const r = rules([draw(1), when({ k: 'is', col: 'Name', text: ' dear ' }, [score(10)], [score(1)])]);
  const { events } = all(cards(), r, 5);
  const after = events.flatMap((e, i) => (/Name is “dear”\? (Yes|No)/.test(e) ? [[e.endsWith('Yes'), / → (\d+)/.exec(events[i + 1])[1]]] : []));
  assert.ok(after.some(([yes]) => yes) && after.some(([yes]) => !yes), 'both ways were taken');
  assert.ok(events.every((e, i) => !/dear”\? Yes/.test(e) || /Score (\d+) → /.test(events[i + 1])));
});
test('the ready-made rules of the sample game play through to the end', () => {
  globalThis.C = require('../src/core.js');
  const Make = require('../src/store.js').Make, game = Make.sample(), ready = Rules.clean(Rules.sample(game));
  let turns = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { result, state, events } = all(game, { ...ready, players: 3 }, seed);
    assert.ok(result.end === 'win' || result.end === 'tie', `seed ${seed}: ${result.why}`);
    assert.ok(state.players.reduce((n, p) => n + p.kept.length, 0) > 10, events.slice(-5).join());
    turns += result.turns;
  }
  assert.ok(turns / 40 > 15 && turns / 40 < 200, `${turns / 40} turns a game`);
  assert.equal(Rules.sample(deck(3)), null);
});

const many = (game, r, n) => Array.from({ length: n }, (_, i) => Rules.one(game, r, i + 1));
test('many games are counted: wins per seat, ties, length, never ended; each can be played again', () => {
  const list = [['win', 0, 4], ['win', 1, 10], ['win', 0, 7], ['tie', null, 5], ['stuck', null, 1000]].map(([end, winner, turns], i) => ({ seed: i, end, winner, turns }));
  const t = Rules.tally(list, 2);
  assert.deepEqual([t.n, t.wins, t.ties, t.stuck, t.turns], [5, [2, 1], 1, 1, { average: 6.5, middle: 6, shortest: 4, longest: 10 }]);
  assert.deepEqual([t.watch.shortest.seed, t.watch.longest.seed, t.watch.won.map((g) => g.seed), t.watch.tie.seed, t.watch.stuck.seed], [0, 1, [0, 1], 3, 4]);
  assert.equal(Rules.tally([list[4]], 2).turns, null);
  const game = { ...deck(60), dice: [d6(3)] }, r = rules([roll(3), when(match(2), [score(5)])]);
  for (const g of many(game, r, 5)) assert.equal(all(game, r, g.seed).result.turns, g.turns);
});
test('a changed block changes who wins how often', () => {
  const game = { ...deck(5), dice: [d6(3)] };
  const share = (need) => Rules.tally(many(game, rules([roll(3), when(match(need), [score(5)])]), 400), 2);
  const two = share(2), three = share(3);
  assert.ok(two.wins[0] > two.wins[1], 'the first player is ahead');
  assert.ok(three.turns.average > two.turns.average * 3, 'three alike is far rarer than two');
});

test('a renamed sheet column is followed by blocks and habits; a column that is gone pays for nothing', () => {
  const r = rules([pick({ need: 'dice' }, [gain('Points'), when({ k: 'is', col: 'Needs', text: 'x' }, [])]), { id: 'r', t: 'reroll', which: 'wanted', column: 'Needs' }], { habits: ['high:Needs', 'low:Points', 'random', 'random'] });
  Rules.renameColumn(r, 'Needs', 'Asks');
  Rules.renameColumn(r, 'Points', 'Worth');
  assert.deepEqual([r.turn[0].column, r.turn[0].then[0].by.col, r.turn[0].then[1].cond.col, r.turn[1].column, r.habits.slice(0, 2)], ['Asks', 'Worth', 'Asks', 'Asks', ['high:Asks', 'low:Worth']]);
  const gone = all(cards(), rules([fill(3), pick({ need: 'dice', column: 'Nothing' }), pick({ need: 'value', column: 'Nothing' }), score(20)]));
  assert.ok(!gone.events.some((e) => / takes /.test(e)), gone.events.join());
});
test('only a value a block really uses counts as used', () => {
  const r = rules([pick({ need: 'any' })], { ends: [] });
  assert.equal(Rules.uses(r, 'score'), 0);
  r.turn[0].need = 'value';
  assert.equal(Rules.uses(r, 'score'), 1);
  r.turn = [when({ k: 'cmp', a: { k: 'var', id: 'score' }, op: '>', b: num(1) }, [score(1)])];
  assert.equal(Rules.uses(r, 'score'), 2);
});
test('rules that differ from empty ones in any way are not thrown away unasked', () => {
  assert.ok(Rules.untouched(Rules.fresh()));
  for (const change of [(r) => r.values.push({ id: 'm', name: 'Money', start: 0 }), (r) => { r.habits[1] = 'high:Points'; }, (r) => { r.ends[0].n = num(30); }, (r) => { r.ends = []; }, (r) => r.turn.push(Rules.make('draw'))]) {
    const r = Rules.fresh();
    change(r);
    assert.ok(!Rules.untouched(r), JSON.stringify(r));
  }
});
test('"deck runs out" with a value for everyone says why nobody wins, with its real total', () => {
  const r = rules([draw(1), { id: 'c', t: 'change', value: 'pot', op: 'add', by: num(2) }], { values: [{ id: 'pot', name: 'Pot', start: 0, shared: true }], ends: [{ id: 'o', t: 'out', value: 'pot', deck: '' }] });
  const { result } = all(deck(3), r);
  assert.equal(result.end, 'tie');
  assert.match(result.why, /Pot is one for everyone \(6\)/);
});
