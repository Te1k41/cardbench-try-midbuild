// The playtest engine: rule blocks are plain data, and playing a game is running them, one after another.
// Nothing from a game is ever run as code. No page here: the same engine plays the watched game and the thousand.
const Rules = (() => {
  const core = typeof C !== 'undefined' ? C : require('./core.js');
  const MAX_TURNS = 1000, MAX_IN_TURN = 2000, MAX_BLOCKS = 100000;
  const OPS = ['<', '≤', '=', '≥', '>'];

  // Every block there is. `where`: 'do' blocks act, 'ends' blocks say when the game is over.
  // In `say`, [name] is a field the person fills in; `body` lists the stacks a block holds, with their words.
  const BLOCKS = {
    draw: { where: 'do', name: 'draw cards', say: 'draw [n] cards [deck]', fields: { n: ['num', 1], deck: ['deck', ''] } },
    fill: { where: 'do', name: 'lay cards in the middle', say: 'fill the middle up to [n] cards [deck]', fields: { n: ['num', 4], deck: ['deck', ''] } },
    pick: { where: 'do', name: 'choose a card', say: 'choose a card [from] [need] [value] [column] [to]', fields: { from: ['pick', 'middle', [['middle', 'in the middle'], ['hand', 'in your hand']]], need: ['pick', 'any', [['any', 'of any kind'], ['dice', 'your dice can pay, asked in'], ['value', 'you can afford with']]], value: ['value', 'score'], column: ['col', ''], to: ['pick', 'keep', [['keep', 'and keep it'], ['discard', 'and discard it']]] }, body: [['then', ''], ['else', 'if there is none']] },
    roll: { where: 'do', name: 'roll dice', say: 'roll [n] [die]', fields: { n: ['num', 3], die: ['die', ''] } },
    reroll: { where: 'do', name: 'roll again', say: 'roll again: [which] [column]', fields: { which: ['pick', 'unmatched', [['unmatched', 'the dice that don’t match'], ['all', 'all the dice'], ['wanted', 'all but what a card needs, in']]], column: ['col', ''] } },
    change: { where: 'do', name: 'change a value', say: 'change [value]: [op] [by]', fields: { op: ['pick', 'add', [['add', 'add'], ['sub', 'take away'], ['set', 'set to']]], by: ['num', 1], value: ['value', 'score'] } },
    if: { where: 'do', name: 'if … else', say: 'if [cond]', fields: { cond: ['cond', 'match'] }, body: [['then', ''], ['else', 'else']] },
    repeat: { where: 'do', name: 'repeat', say: 'repeat [n] times', fields: { n: ['num', 2] }, body: [['do', '']] },
    until: { where: 'do', name: 'repeat until', say: 'repeat until [cond]', fields: { cond: ['cond', 'cmp'] }, body: [['do', '']] },
    stop: { where: 'do', name: 'end the turn', say: 'end this turn', fields: {} },
    win: { where: 'ends', name: 'first to a number wins', say: 'a player has [n] [value] or more: they win', fields: { n: ['num', 20], value: ['value', 'score'] } },
    out: { where: 'ends', name: 'the deck runs out', say: 'the deck [deck] is used up: most [value] wins', fields: { deck: ['deck', ''], value: ['value', 'score'] } },
  };
  const num = (v) => ({ k: 'num', v });
  const condition = (kind) => (kind === 'is' ? { k: 'is', col: 'Name', text: '' } : kind === 'cmp' ? { k: 'cmp', a: { k: 'var', id: 'score' }, op: '≥', b: num(10) } : { k: 'match', n: num(2) });
  const make = (t, id = core.uid()) => ({
    id, t,
    ...Object.fromEntries(Object.entries(BLOCKS[t].fields).map(([k, [kind, start]]) => [k, kind === 'num' ? num(start) : kind === 'cond' ? condition(start) : start])),
    ...Object.fromEntries((BLOCKS[t].body || []).map(([k]) => [k, []])),
  });
  const fresh = () => ({ players: 2, habits: ['random', 'random', 'random', 'random'], values: [{ id: 'score', name: 'Score', start: 0 }], setup: [], turn: [], ends: [make('win')] });

  // ---- rules from a file or from storage: keep what is known, drop the rest ----
  const finite = (v, d = 0) => (Number.isFinite(+v) && v !== null && v !== '' ? core.clamp(+v, -1e6, 1e6) : d);
  const expr = (e) => {
    if (e?.k === 'var') return { k: 'var', id: String(e.id) };
    if (e?.k === 'sym') return { k: 'sym', name: String(e.name).slice(0, 30) };
    if (e?.k === 'card') return { k: 'card', col: String(e.col).slice(0, 80) };
    return ['sum', 'same', 'turn', 'hand', 'kept'].includes(e?.k) ? { k: e.k } : num(e?.k === 'num' ? finite(e.v) : 0);
  };
  const cond = (c) => (c?.k === 'is' ? { k: 'is', col: String(c.col).slice(0, 80), text: String(c.text ?? '').slice(0, 80) } : c?.k === 'cmp' ? { k: 'cmp', a: expr(c.a), op: OPS.includes(c.op) ? c.op : '≥', b: expr(c.b) } : { k: 'match', n: c?.k === 'match' ? expr(c.n) : num(2) });
  function clean(x) {
    const values = (Array.isArray(x?.values) ? x.values : []).filter(Boolean).slice(0, 20).map((v) => ({ id: /^[\w-]{1,40}$/.test(v.id) ? v.id : core.uid(), name: String(v.name ?? 'Value').slice(0, 30), start: finite(v.start), shared: !!v.shared }));
    let count = 0;
    const list = (a, where, depth) => (Array.isArray(a) && depth < 40 ? a : []).filter((b) => Object.hasOwn(BLOCKS, b?.t) && BLOCKS[b.t].where === where && ++count <= 2000).map((b) => {
      const def = BLOCKS[b.t], out = { id: /^[\w-]{1,40}$/.test(b.id) ? b.id : core.uid(), t: b.t };
      for (const [k, [kind, start, options]] of Object.entries(def.fields)) out[k] = kind === 'num' ? expr(b[k]) : kind === 'cond' ? cond(b[k]) : kind === 'pick' ? (options.some(([o]) => o === b[k]) ? b[k] : start) : String(b[k] ?? start).slice(0, 80);
      for (const [k] of def.body || []) out[k] = list(b[k], 'do', depth + 1);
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
    const start = (shared) => Object.fromEntries(rules.values.filter((v) => !!v.shared === shared).map((v) => [v.id, v.start]));
    const players = Array.from({ length: rules.players }, (_, i) => ({ name: names[i] || `Player ${i + 1}`, values: start(false), hand: [], kept: [] }));
    const state = { players, decks, discards, middle: [], shared: start(true), dice: [], seat: 0, turns: 0, card: null };
    const firstDeck = Object.keys(decks)[0];
    const deckId = (id) => (Object.hasOwn(decks, id) ? id : id ? undefined : firstDeck);
    const rowOf = (c) => game.pieces.find((p) => p.id === c.p).rows.find((r) => r.id === c.r);
    const cell = (c, col) => String((c && rowOf(c).v[col]) ?? '');
    const has = (c, col) => game.pieces.find((p) => p.id === c.p).cols.includes(col);
    const title = (c) => cell(c, game.pieces.find((p) => p.id === c.p).cols.includes('Name') ? 'Name' : game.pieces.find((p) => p.id === c.p).cols[0]) || 'a card';
    const STOP = {};
    let inTurn = 0, total = 0, looping = null;
    const over = (result) => { throw Object.assign(new Error('over'), { result: { turns: state.turns, winner: null, ...result } }); };
    const count = (b) => {
      if (++inTurn > MAX_IN_TURN) over({ end: 'stuck', why: `One turn never finished: the block “${BLOCKS[(looping || b).t].name}” kept going.` });
      if (++total > MAX_BLOCKS) over({ end: 'stuck', why: `The game ran ${MAX_BLOCKS.toLocaleString('en')} blocks without ending, so it was stopped.` });
    };
    const me = () => players[state.seat];
    const valueName = (id) => rules.values.find((v) => v.id === id)?.name ?? 'a value that is gone';
    const holder = (id) => (Object.hasOwn(state.shared, id) ? state.shared : me().values);

    const die = (id) => game.dice.find((d) => d.id === id);
    const faces = () => state.dice.map((x) => die(x.d).faces[x.f]);
    const throwDie = (d) => ({ d: d.id, f: Math.floor(rnd() * d.faces.length) });
    const shown = () => faces().map((f) => String(f).replace(/\[([a-z0-9-]+)\]/gi, ' $1 ').replace(/\s+/g, ' ').trim() || 'blank').join(', ');
    // The largest group of dice that show the same face.
    const group = () => {
      const by = new Map();
      for (const f of faces()) by.set(f, (by.get(f) || 0) + 1);
      return [...by].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    };

    const get = (e) => {
      if (e.k === 'var') return holder(e.id)[e.id] ?? 0;
      if (e.k === 'sum') return faces().reduce((n, f) => n + core.readFace(f).num, 0);
      if (e.k === 'sym') return faces().reduce((n, f) => n + (core.readFace(f).sym[e.name] || 0), 0);
      if (e.k === 'same') return group()[1];
      if (e.k === 'turn') return Math.ceil(state.turns / players.length);
      if (e.k === 'card') return core.readFace(cell(state.card, e.col)).num;
      if (e.k === 'kept') return me().kept.length;
      return e.k === 'hand' ? me().hand.length : e.v;
    };
    const times = (e) => core.clamp(Math.floor(get(e)), 0, 500);
    const holds = (c) => {
      if (c.k === 'match') return group()[1] >= get(c.n);
      if (c.k === 'is') return !!state.card && cell(state.card, c.col).trim().toLowerCase() === c.text.trim().toLowerCase();
      const a = get(c.a), b = get(c.b);
      return { '<': a < b, '≤': a <= b, '=': a === b, '≥': a >= b, '>': a > b }[c.op];
    };
    const word = (e) => {
      if (e.k === 'var') return valueName(e.id);
      if (e.k === 'num') return String(e.v);
      if (e.k === 'sym') return `${e.name} on the dice`;
      if (e.k === 'card') return `the card’s ${e.col}`;
      return { sum: 'dice total', same: 'dice alike', turn: 'turn number', hand: 'cards in hand', kept: 'cards kept' }[e.k];
    };
    // Whether the dice on the table show everything a cell asks for: symbols, and a total for a number.
    const pays = (text) => {
      const want = core.readFace(text);
      return Object.entries(want.sym).every(([s, n]) => get({ k: 'sym', name: s }) >= n) && get({ k: 'sum' }) >= (want.num || 0);
    };
    // The player's habit: at random, or the most or least of one column. Equals are settled by chance.
    function choose(list) {
      const [way, ...col] = rules.habits[state.seat].split(':'), of = (c) => core.readFace(cell(c, col.join(':'))).num || 0;
      let best = list;
      if (way !== 'random') {
        const top = Math[way === 'high' ? 'max' : 'min'](...list.map(of));
        best = list.filter((c) => of(c) === top);
      }
      return best[Math.floor(rnd() * best.length)];
    }
    // The top card of a deck. An empty deck gets its discards back, shuffled.
    function* top(id, b) {
      if (!id) return null;
      if (!decks[id].length && discards[id].length) {
        decks[id] = core.shuffle(discards[id].splice(0), rnd);
        yield { text: 'The discards are shuffled back into the deck', block: b.id };
      }
      return decks[id].pop() ?? null;
    }
    const asks = (c) => (c.k === 'is' ? `the card’s ${c.col} is “${c.text.trim()}”` : c.k === 'match' ? `at least ${get(c.n)} dice match` : `${word(c.a)} ${c.op} ${word(c.b)}`);

    function* check() {
      for (const b of rules.ends) {
        if (b.t !== 'win') continue;
        const target = get(b.n), shared = Object.hasOwn(state.shared, b.value);
        // A shared value that reaches the number is won by whoever is playing.
        const winner = shared ? (state.shared[b.value] >= target ? state.seat : -1) : players.findIndex((p) => (p.values[b.value] ?? 0) >= target);
        if (winner < 0) continue;
        yield { text: `${players[winner].name} wins with ${shared ? state.shared[b.value] : players[winner].values[b.value]} ${valueName(b.value)}`, block: b.id };
        over({ end: 'win', winner });
      }
    }
    // Looked at when a turn is over, so the player who takes the last card still finishes.
    function* runOut() {
      for (const b of rules.ends) {
        const id = b.t === 'out' && deckId(b.deck);
        if (!id || decks[id].length || discards[id].length) continue;
        if (Object.hasOwn(state.shared, b.value)) {
          const why = `${valueName(b.value)} is one for everyone (${state.shared[b.value]}), so nobody has the most of it.`;
          yield { text: `The deck is used up. ${why}`, block: b.id };
          over({ end: 'tie', why });
        }
        const score = players.map((p) => p.values[b.value] ?? 0), most = Math.max(...score);
        const first = players.filter((p, i) => score[i] === most);
        const why = first.length > 1 ? `${first.map((p) => p.name).join(' and ')} tie with ${most} ${valueName(b.value)}` : `${first[0].name} has the most: ${most} ${valueName(b.value)}`;
        yield { text: `The deck is used up. ${why}`, block: b.id };
        over(first.length > 1 ? { end: 'tie', why } : { end: 'win', winner: players.indexOf(first[0]), why });
      }
    }
    function* loop(b, again) {
      const outer = looping;
      for (let i = 0; again(i); i++) { looping = b; count(b); yield* run(b.do); }
      looping = outer;
    }
    const act = {
      *draw(b) {
        const id = deckId(b.deck), wanted = times(b.n);
        let got = 0;
        for (let card; got < wanted && (card = yield* top(id, b)); got++) me().hand.push((state.card = card));
        yield { text: `${me().name} draws ${got === 1 ? 'a card' : `${got} cards`}${got < wanted ? ': the deck is empty' : ''}`, block: b.id };
      },
      *fill(b) {
        const id = deckId(b.deck), wanted = times(b.n), laid = [];
        for (let card; state.middle.length < wanted && (card = yield* top(id, b)); ) { state.middle.push(card); laid.push(title(card)); }
        if (laid.length) yield { text: `Into the middle: ${laid.join(', ')}`, block: b.id };
      },
      *pick(b) {
        const from = b.from === 'hand' ? me().hand : state.middle;
        // A column that is not on the card pays for nothing, so a lost column shows instead of making every card free.
        const can = from.filter((c) => b.need === 'any' || (has(c, b.column) && (b.need === 'dice' ? pays(cell(c, b.column)) : (holder(b.value)[b.value] ?? 0) >= core.readFace(cell(c, b.column)).num)));
        if (!can.length) {
          yield { text: `${me().name} finds no card to take`, block: b.id };
          yield* run(b.else);
          return;
        }
        const card = choose(can), before = state.card;
        from.splice(from.indexOf(card), 1);
        (b.to === 'keep' ? me().kept : discards[card.p]).push(card);
        state.card = card;
        yield { text: `${me().name} ${b.to === 'keep' ? 'takes' : 'discards'} ${title(card)}`, block: b.id };
        yield* run(b.then);
        state.card = before;
      },
      *roll(b) {
        // One kind of die, or the game's dice as they are, round again when more are asked for.
        const pool = b.die ? [die(b.die)].filter((d) => d?.faces.length) : game.dice.filter((d) => d.faces.length).flatMap((d) => Array.from({ length: d.n }, () => d));
        state.dice = pool.length ? Array.from({ length: Math.min(times(b.n), 50) }, (_, i) => throwDie(pool[i % pool.length])) : [];
        yield { text: pool.length ? `${me().name} rolls ${shown() || 'no dice'}` : 'There are no dice to roll. Make some on “Dice & odds”.', block: b.id };
      },
      *reroll(b) {
        const [face, size] = group();
        // The card the player is after, by their habit, and which of its symbols the dice already have.
        const want = b.which === 'wanted' && state.middle.length ? { ...core.readFace(cell(choose(state.middle), b.column)).sym } : {};
        const keep = (x) => {
          const shows = String(die(x.d).faces[x.f]);
          if (b.which === 'unmatched') return size > 1 && shows === face;
          const useful = Object.keys(core.readFace(shows).sym).filter((s) => want[s] > 0);
          for (const s of useful) want[s] -= core.readFace(shows).sym[s];
          return useful.length > 0;
        };
        let n = 0;
        state.dice = state.dice.map((x) => (b.which !== 'all' && keep(x) ? x : (n++, throwDie(die(x.d)))));
        if (n) yield { text: `${me().name} rolls ${n === 1 ? 'one die' : `${n} dice`} again: ${shown() || 'no dice'}`, block: b.id };
      },
      *change(b) {
        const at = holder(b.value), was = at[b.value];
        if (was === undefined) return;
        const by = get(b.by);
        at[b.value] = core.clamp(b.op === 'set' ? by : was + (b.op === 'sub' ? -by : by), -1e9, 1e9);
        yield { text: `${at === state.shared ? 'For everyone' : me().name}: ${valueName(b.value)} ${was} → ${at[b.value]}`, block: b.id };
        yield* check();
      },
      *if(b) {
        const yes = holds(b.cond);
        yield { text: `${me().name}: ${asks(b.cond)}? ${yes ? 'Yes' : 'No'}`, block: b.id };
        yield* run(yes ? b.then : b.else);
      },
      *repeat(b) {
        const n = times(b.n);
        yield* loop(b, (i) => i < n);
      },
      *until(b) { yield* loop(b, () => !holds(b.cond)); },
      stop() { throw STOP; },
    };
    function* run(list) {
      for (const b of list) { count(b); yield* act[b.t](b); }
    }
    // "end this turn" leaves the turn from however deep it is.
    function* turn(list) {
      try { yield* run(list); } catch (e) { if (e !== STOP) throw e; }
    }
    function* whole() {
      try {
        if (!rules.ends.length) over({ end: 'stuck', why: 'No block ever ends the game. Snap one into “The game ends when”.' });
        yield* turn(rules.setup);
        while (state.turns < MAX_TURNS) {
          state.seat = state.turns % players.length;
          state.turns++;
          state.dice = [];
          inTurn = 0;
          looping = null;
          yield* turn(rules.turn);
          yield* check();
          yield* runOut();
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

  // A field that means nothing with the block's other choices: not shown, and not counted as used.
  const unused = (b, name) => (name === 'column' && (b.t === 'pick' ? b.need === 'any' : b.which !== 'wanted')) || (name === 'value' && b.t === 'pick' && b.need !== 'value');
  const all = (rules) => {
    const walk = (list) => list.flatMap((b) => [b, ...(BLOCKS[b.t].body || []).flatMap(([k]) => walk(b[k]))]);
    return walk([...rules.setup, ...rules.turn, ...rules.ends]);
  };
  // How many places in the blocks use this value.
  function uses(rules, id) {
    const refs = (x) => (x && typeof x === 'object' ? (x.k === 'var' && x.id === id ? 1 : Object.values(x).reduce((n, y) => n + refs(y), 0)) : 0);
    return all(rules).reduce((n, b) => n + Object.entries(BLOCKS[b.t].fields).reduce((m, [name, [kind]]) => m + (unused(b, name) ? 0 : kind === 'value' ? +(b[name] === id) : kind === 'num' || kind === 'cond' ? refs(b[name]) : 0), 0), 0);
  }
  // A column of the sheet got a new name: every block and habit that reads it follows.
  function renameColumn(rules, from, to) {
    const follow = (x) => {
      if (!x || typeof x !== 'object') return;
      if (x.col === from) x.col = to;
      Object.values(x).forEach(follow);
    };
    for (const b of all(rules)) {
      if (b.column === from) b.column = to;
      follow(b);
    }
    rules.habits = rules.habits.map((h) => h.replace(/^(high|low):(.*)$/, (m, way, col) => (col === from ? `${way}:${to}` : m)));
  }
  // Nothing of the person's own yet: replacing these rules loses nothing.
  function untouched(rules) {
    const bare = (r) => JSON.stringify([r.habits, r.values, r.setup, r.turn, r.ends], (k, v) => (k === 'id' && typeof v === 'string' && v !== 'score' ? undefined : k === 'shared' && !v ? undefined : v));
    return bare(rules) === bare(fresh());
  }

  // How one game comes out. The seed is enough to play the very same game again.
  function one(game, rules, seed) {
    const { end, winner, turns, why } = finish(game, rules, { seed });
    return { seed, end, winner, turns, why };
  }
  // Many games added up. Lengths are of the games that ended; `watch` names one game of each kind.
  function tally(list, players) {
    const done = list.filter((g) => g.end !== 'stuck').sort((a, b) => a.turns - b.turns), mid = Math.floor(done.length / 2);
    const won = Array.from({ length: players }, (_, i) => list.filter((g) => g.winner === i));
    return {
      n: list.length, wins: won.map((w) => w.length), ties: list.filter((g) => g.end === 'tie').length, stuck: list.length - done.length,
      turns: done.length ? { average: done.reduce((n, g) => n + g.turns, 0) / done.length, middle: done.length % 2 ? done[mid].turns : Math.round((done[mid - 1].turns + done[mid].turns) / 2), shortest: done[0].turns, longest: done.at(-1).turns } : null,
      watch: { shortest: done[0], longest: done.at(-1), won: won.map((w) => w[0]), tie: list.find((g) => g.end === 'tie'), stuck: list.find((g) => g.end === 'stuck') },
    };
  }

  // Rules as the sample game's own text tells them. Only for a game that still has what they use.
  function sample(game) {
    const deck = game.pieces.find((p) => p.kind === 'card' && ['Name', 'Needs', 'Points'].every((c) => p.cols.includes(c))), net = game.dice.find((d) => d.name === 'Net die');
    if (!deck || !net) return null;
    const block = (t, over) => ({ ...make(t), ...over });
    const change = (value, op, by) => block('change', { value, op, by });
    const named = (name, then, other = []) => block('if', { cond: { k: 'is', col: 'Name', text: name }, then, else: other });
    const rich = block('if', { cond: { k: 'cmp', a: { k: 'var', id: 'coins' }, op: '≥', b: num(3) }, then: [change('coins', 'sub', num(3)), change('score', 'add', num(1))] });
    return {
      players: 2, habits: ['high:Points', 'high:Points', 'high:Points', 'high:Points'],
      values: [{ id: 'score', name: 'Points', start: 0 }, { id: 'coins', name: 'Coins', start: 2 }],
      setup: [block('fill', { n: num(4), deck: deck.id })],
      turn: [
        block('roll', { n: num(3), die: net.id }),
        block('repeat', { n: num(2), do: [block('reroll', { which: 'wanted', column: 'Needs' })] }),
        block('pick', { need: 'dice', column: 'Needs', then: [change('score', 'add', { k: 'card', col: 'Points' }),
          named('Harbour Sprat', [change('coins', 'add', num(1))]), named('Sunken Bell', [change('coins', 'add', num(2))])], else: [change('coins', 'add', num(1))] }),
        rich,
        block('fill', { n: num(4), deck: deck.id }),
      ],
      ends: [block('out', { deck: deck.id, value: 'score' })],
    };
  }

  return { BLOCKS, OPS, MAX_TURNS, make, condition, fresh, clean, play, finish, one, tally, sample, unused, uses, renameColumn, untouched };
})();
if (typeof module !== 'undefined') module.exports = Rules;
