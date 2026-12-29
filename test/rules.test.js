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
