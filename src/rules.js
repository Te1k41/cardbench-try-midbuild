// The playtest engine: rule blocks are plain data, and playing a game is running them, one after another.
// Nothing from a game is ever run as code. No page here: the same engine plays the watched game and the thousand.
const Rules = (() => {
  const core = typeof C !== 'undefined' ? C : require('./core.js');
  const MAX_TURNS = 1000, MAX_IN_TURN = 2000;

  // Every block there is. `where`: 'do' blocks act, 'ends' blocks say when the game is over.
  // In `say`, [name] is a field the person fills in; `body` lists the stacks a block holds.
  const BLOCKS = {
    draw: { where: 'do', name: 'draw cards', say: 'draw [n] cards', fields: { n: ['num', 1] } },
    change: { where: 'do', name: 'change a value', say: 'change [value]: [op] [by]', fields: { op: ['pick', 'add', [['add', 'add'], ['sub', 'take away'], ['set', 'set to']]], by: ['num', 1], value: ['value', 'score'] } },
    win: { where: 'ends', name: 'first to a number wins', say: 'a player has [n] [value] or more: they win', fields: { n: ['num', 20], value: ['value', 'score'] } },
  };
  const num = (v) => ({ k: 'num', v });
  const make = (t, id = core.uid()) => ({ id, t, ...Object.fromEntries(Object.entries(BLOCKS[t].fields).map(([k, [kind, start]]) => [k, kind === 'num' ? num(start) : start])) });
  const fresh = () => ({ players: 2, habits: ['random', 'random', 'random', 'random'], values: [{ id: 'score', name: 'Score', start: 0 }], setup: [], turn: [], ends: [make('win')] });

  // ---- rules from a file or from storage: keep what is known, drop the rest ----
  const finite = (v, d = 0) => (Number.isFinite(+v) && v !== null && v !== '' ? core.clamp(+v, -1e6, 1e6) : d);
  const expr = (e) => (e?.k === 'var' ? { k: 'var', id: String(e.id) } : num(e?.k === 'num' ? finite(e.v) : 0));
  function clean(x) {
    const values = (Array.isArray(x?.values) ? x.values : []).filter(Boolean).slice(0, 20).map((v) => ({ id: /^[\w-]{1,40}$/.test(v.id) ? v.id : core.uid(), name: String(v.name ?? 'Value').slice(0, 30), start: finite(v.start) }));
    let count = 0;
    const list = (a, where, depth) => (Array.isArray(a) && depth < 8 ? a : []).filter((b) => BLOCKS[b?.t]?.where === where && ++count <= 300).map((b) => {
      const def = BLOCKS[b.t], out = { id: /^[\w-]{1,40}$/.test(b.id) ? b.id : core.uid(), t: b.t };
      for (const [k, [kind, start, options]] of Object.entries(def.fields)) out[k] = kind === 'num' ? expr(b[k]) : kind === 'pick' ? (options.some(([o]) => o === b[k]) ? b[k] : start) : String(b[k] ?? start).slice(0, 80);
      return out;
    });
    return {
      players: Math.round(core.clamp(finite(x?.players, 2), 2, 4)),
      habits: [0, 1, 2, 3].map((i) => (/^(random|(high|low):.{1,60})$/.test(x?.habits?.[i]) ? x.habits[i] : 'random')),
      values: values.length ? values : fresh().values,
      setup: list(x?.setup, 'do', 0), turn: list(x?.turn, 'do', 0), ends: list(x?.ends, 'ends', 0),
    };
  }

  // A random number maker that can be started again from the same place, so a game can be watched again.
  const seeded = (seed) => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Plays one game. Each `next()` is one thing that happens; `state` is the table as it is right then.
  // The last value is the result: { end: 'win' | 'stuck', winner, turns, why }.
  function play(game, rules, { seed = 1, names = [] } = {}) {
    const rnd = seeded(seed), decks = {}, discards = {};
    for (const p of game.pieces.filter((x) => x.kind === 'card')) {
      decks[p.id] = core.shuffle(p.rows.flatMap((r) => Array.from({ length: r.n }, () => ({ p: p.id, r: r.id }))), rnd);
      discards[p.id] = [];
    }
    const players = Array.from({ length: rules.players }, (_, i) => ({ name: names[i] || `Player ${i + 1}`, values: Object.fromEntries(rules.values.map((v) => [v.id, v.start])), hand: [] }));
    const state = { players, decks, discards, seat: 0, turns: 0 };
    let inTurn = 0;
    const over = (result) => { throw Object.assign(new Error('over'), { result: { turns: state.turns, winner: null, ...result } }); };
    const count = (b) => { if (++inTurn > MAX_IN_TURN) over({ end: 'stuck', why: `One turn never finished: the block “${BLOCKS[b.t].name}” kept going.` }); };
    const me = () => players[state.seat];
    const valueName = (id) => rules.values.find((v) => v.id === id)?.name ?? 'a value that is gone';
    const get = (e) => (e.k === 'var' ? me().values[e.id] ?? 0 : e.v);
    const times = (e) => core.clamp(Math.floor(get(e)), 0, 500);

    function* check() {
      for (const b of rules.ends) {
        if (b.t !== 'win') continue;
        const target = get(b.n), winner = players.findIndex((p) => (p.values[b.value] ?? 0) >= target);
        if (winner < 0) continue;
        yield { text: `${players[winner].name} wins with ${players[winner].values[b.value]} ${valueName(b.value)}`, block: b.id };
        over({ end: 'win', winner });
      }
    }
    const act = {
      *draw(b) {
        const id = Object.keys(decks)[0], wanted = times(b.n);
        let got = 0;
        for (; id && got < wanted && decks[id].length; got++) me().hand.push(decks[id].pop());
        yield { text: `${me().name} draws ${got === 1 ? 'a card' : `${got} cards`}${got < wanted ? ': the deck is empty' : ''}`, block: b.id };
      },
      *change(b) {
        const was = me().values[b.value];
        if (was === undefined) return;
        const by = get(b.by);
        me().values[b.value] = b.op === 'set' ? by : was + (b.op === 'sub' ? -by : by);
        yield { text: `${me().name}: ${valueName(b.value)} ${was} → ${me().values[b.value]}`, block: b.id };
        yield* check();
      },
    };
    function* run(list) {
      for (const b of list) { count(b); yield* act[b.t](b); }
    }
    function* whole() {
      try {
        if (!rules.ends.length) over({ end: 'stuck', why: 'No block ever ends the game. Snap one into “The game ends when”.' });
        yield* run(rules.setup);
        while (state.turns < MAX_TURNS) {
          state.seat = state.turns % players.length;
          state.turns++;
          inTurn = 0;
          yield* run(rules.turn);
          yield* check();
        }
        over({ end: 'stuck', why: `After ${MAX_TURNS} turns nobody had won, so the game was stopped. Can these rules ever end?` });
      } catch (e) {
        if (!e.result) throw e;
        return e.result;
      }
    }
    return Object.assign(whole(), { state });
  }

  // The same game played through at once, to know how it comes out before anyone watches it.
  function finish(game, rules, options) {
    const run = play(game, rules, options);
    let s = run.next();
    while (!s.done) s = run.next();
    return { ...s.value, state: run.state };
  }

  return { BLOCKS, MAX_TURNS, make, fresh, clean, play, finish };
})();
if (typeof module !== 'undefined') module.exports = Rules;
