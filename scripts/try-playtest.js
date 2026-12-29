// The playtest, tried with a real mouse: node scripts/try-playtest.js [folder for pictures]
require('./browser.js')(async ({ see, sleep, get, click, drag, press, shot, centre, button, choose, type, sample }) => {
  const q = (selector) => centre(`document.querySelector(${JSON.stringify(selector)})`);
  const rules = (part) => get(`JSON.stringify(App.game.playtest.${part})`).then((x) => JSON.parse(x));
  const banner = () => get("document.querySelector('.banner')?.innerText || ''");
  const waitFor = async (text, ms = 8000) => { for (let i = 0; i < ms / 100 && !(await banner()).includes(text); i++) await sleep(100); return banner(); };
  // Drags a block from the palette to the bottom of a list of rules.
  const snap = async (type, list) => {
    const to = await get(`(() => { const l = document.querySelector('[data-list="${list}"]'); l.scrollIntoView({ block: 'nearest' }); const r = l.getBoundingClientRect(); return [r.x + 60, r.bottom - 3]; })()`);
    await drag(await q(`[data-new="${type}"]`), to);
  };
  const turn = () => rules('turn').then((a) => a.map((b) => b.t).join());
  const id = (t) => get(`App.game.playtest.turn.find((b) => b.t === '${t}').id`);
  const playAll = async () => { await click(await button('Play', "document.querySelector('.ptbar')")); await choose('select[data-speed]', 'very fast'); };

  await sample();
  const table = await get('JSON.stringify(App.game.table)');
  await click(await button('Playtest'));

  // ---- step 1: draw, score, win ----
  await snap('change', 'turn');
  await snap('draw', 'turn');
  see('two blocks snap into the turn', await turn() === 'change,draw', await turn());
  const change = await id('change');
  await drag(await q(`li[data-id="${await id('draw')}"] .head span`), await q(`li[data-id="${change}"] .head span`).then(([x, y]) => [x, y - 6]));
  see('a block can be dragged above another', await turn() === 'draw,change', await turn());
  await type(`li[data-id="${await id('draw')}"] input[data-kind=number]`, '2');
  await type(`li[data-id="${change}"] input[data-kind=number]`, '5');
  for (const [typed, what] of [['', 'an empty box'], ['abc', 'letters'], ['12,50', '12,50']]) {
    await type(`li[data-id="${change}"] input[data-kind=number]`, typed);
    await press('Tab', 9);
    const got = (await rules('turn'))[1].by.v;
    see(`${what} as a number leaves a number in the block (${got})`, typeof got === 'number' && Number.isFinite(got), got);
  }
  await type(`li[data-id="${change}"] input[data-kind=number]`, '5');
  await press('Tab', 9);
  await shot('1-rules');
  await snap('draw', 'ends');
  see('a block that acts does not snap into "ends when"', (await rules('ends')).map((b) => b.t).join() === 'win' && await turn() === 'draw,change', await rules('ends'));

  await click(await button('Play', "document.querySelector('.ptbar')"));
  await sleep(200);
  await click(await button('Pause'));
  const after = async () => get("document.querySelectorAll('#ptlog li:not(.hint)').length");
  const n = await after();
  await click(await button('Step'));
  see('Pause and Step go one thing at a time', await after() === n + 1, [n, await after()]);
  await shot('2-watching');
  await choose('select[data-speed]', 'very fast');
  await click(await button('Go on'));
  see('the game plays to a winner', (await waitFor('wins')).includes('Player 1 wins after 7 turns'), await banner());
  await shot('3-won');

  // Changing a block changes the game.
  await click(await button('Rules'));
  await type(`li[data-id="${change}"] input[data-kind=number]`, '10');
  await playAll();
  see('with 10 instead of 5 the game is shorter', (await waitFor('wins')).includes('after 3 turns'), await banner());
  await choose('select[data-players]', '4');
  await playAll();
  see('four players sit at the table', await get("document.querySelectorAll('.ptfelt .seat').length") === 4 && (await waitFor('wins')).includes('after 5 turns'), await banner());

  // Endless rules are stopped and said.
  await click(await button('Rules'));
  await click(await q(`[data-remove="${change}"]`));
  await click(await button('Play', "document.querySelector('.ptbar')"));
  see('rules that never end say so at once', (await banner()).includes('never end') && (await banner()).includes('1000 turns'), await banner());
  await shot('4-never-ends');
  await click(await button('Rules'));
  await click(await q('[data-list="ends"] .x'));
  await click(await button('Play', "document.querySelector('.ptbar')"));
  see('with nothing under "ends when", it says that', (await banner()).includes('No block ever ends the game'), await banner());
  await click(await button('Rules'));
  await press('z', 90, 2); await press('z', 90, 2);
  see('undo brings the blocks back', await turn() === 'draw,change' && (await rules('ends')).length === 1, await turn());

  // ---- step 2: the example, from blocks: draw 2, roll 3, if two match score 5 ----
  const inner = async (type, list) => snap(type, list);
  await click(await q(`li[data-id="${await id('change')}"] [data-remove]`));
  await snap('roll', 'turn');
  await snap('if', 'turn');
  const when = await id('if');
  await inner('change', `${when}.then`);
  see('a block snaps inside "if"', (await rules('turn')).find((b) => b.t === 'if').then.map((b) => b.t).join() === 'change', await turn());
  const inside = await get("App.game.playtest.turn.find((b) => b.t === 'if').then[0].id");
  await type(`li[data-id="${inside}"] input[data-kind=number]`, '5');
  await press('Tab', 9);
  see('the example is built', await turn() === 'draw,roll,if', await turn());
  await shot('5-example');
  await choose('select[data-players]', '2');
  await playAll();
  const won = await waitFor('wins', 30000);
  const log = await get("[...document.querySelectorAll('#ptlog li')].map((x) => x.textContent).reverse().join('|')");
  see('three dice are on the table', await get("document.querySelectorAll('.ptdice .die-svg').length") === 3);
  see('dice are rolled and a match scores 5', /rolls .+, .+, .+?\|Player \d: at least 2 dice match\? Yes\|Player \d: Score 0 → 5/.test(log) && won.includes('wins'), log.slice(0, 300));
  see('no match scores nothing', !/match\? No\|Player \d: Score/.test(log), log.slice(0, 300));
  await shot('6-dice');

  // Repeats, and a value of one's own.
  await click(await button('Rules'));
  await click(await button('Add a value'));
  await type('.vrow:nth-child(2) [data-v=name]', 'Money');
  await press('Tab', 9); await sleep(100);
  see('Tab goes on to the next box', await get('document.activeElement.dataset.v') === 'start');
  for (const [typed, what] of [['', 'an empty box'], ['abc', 'letters']]) {
    await type('.vrow:nth-child(2) [data-v=start]', typed); await press('Tab', 9); await sleep(100);
    see(`${what} as a start value changes nothing`, (await rules('values'))[1].start === 0, await rules('values'));
  }
  await type('.vrow:nth-child(2) [data-v=start]', '12,50'); await press('Tab', 9); await sleep(100);
  see('a start of 12,50 is read as 12.5', (await rules('values'))[1].start === 12.5, await rules('values'));
  await snap('repeat', 'turn');
  const again = await id('repeat');
  await inner('change', `${again}.do`);
  const paid = await get("App.game.playtest.turn.find((b) => b.t === 'repeat').do[0].id");
  const money = (await rules('values'))[1].id;
  await choose(`li[data-id="${paid}"] select[data-f=value]`, 'Money');
  await choose(`li[data-id="${paid}"] select[data-f=op]`, 'take away');
  see('a value in use cannot be removed', (await click(await q(`[data-unvalue="${money}"]`)), await rules('values')).length === 2);
  await click(await button('Watch'));
  await click(await button('Start over'));
  for (let i = 0; i < 8; i++) await click(await button('Step'));
  see('the repeat takes money twice', await get("document.querySelector('#ptlog').textContent.includes('Money 11.5 → 10.5')"), await get("document.querySelector('#ptlog').textContent"));
  await click(await button('Rules'));
  await shot('7-values');
  await click(await q(`li[data-id="${again}"] > .head [data-remove]`));
  await click(await q(`[data-unvalue="${money}"]`));
  see('an unused value can be removed', (await rules('values')).length === 1);

  // ---- step 3: cards and habits, with the sample's ready-made rules ----
  const names = () => get("[...document.querySelectorAll('#ptlog li')].map((x) => x.textContent).reverse().join('|')");
  const mine = await turn();
  await click(await button('Use the ready-made rules of the sample game'));
  see('it asks before replacing your blocks', await get("!!document.querySelector('dialog[open]')"));
  await click(await button('Not now'));
  see('"Not now" keeps your blocks', await turn() === mine, await turn());
  await click(await button('Use the ready-made rules of the sample game'));
  await click(await button('Replace'));
  see('the ready-made rules are in', await turn() === 'roll,repeat,pick,if,fill', await turn());
  await get("document.querySelector('.script').scrollTop = 0");
  await shot('8-ready');
  await get("document.querySelector('[data-list=turn]').scrollIntoView()");
  await shot('9-ready-turn');
  await playAll();
  const end = await banner();
  for (let i = 0; i < 600 && !/wins|tie/.test(await banner()); i++) await sleep(100);
  const moves = await names();
  see('the game ends with a winner or a tie', /wins|tie/.test(await banner()), end);
  see('players take cards', /Player \d takes /.test(moves), moves.slice(-300));
  see('cards lie in the middle and in front of players', await get("document.querySelectorAll('.middle .face, .middle > *').length") > 0 && await get("document.querySelector('.ptfelt').textContent.includes('kept')"));
  await shot('10-sample-game');
  await click(await button('Rules'));
  await choose('select[data-habit="0"]', 'the lowest Points');
  see('a habit is kept with the rules', await rules('habits').then((h) => h[0]) === 'low:Points', await rules('habits'));

  // The card's own words decide: a special card.
  await click(await q('[data-new="if"]'));
  const special = await get("App.game.playtest.turn.at(-1).id");
  await choose(`li[data-id="${special}"] > .head select[data-f=cond]`, 'the card’s');
  for (const typed of ['', '12,50', 'Old Pike']) {
    await type(`li[data-id="${special}"] > .head input[data-kind=text]`, typed);
    await press('Tab', 9); await sleep(100);
    see(`"${typed}" is kept as the card's name`, await get("App.game.playtest.turn.at(-1).cond.text") === typed);
  }
  await click(await q(`li[data-id="${special}"] > .head [data-remove]`));

  // ---- step 4: a thousand games ----
  const results = () => get("document.querySelector('.results')?.innerText || ''");
  const thousand = async () => {
    await click(await button('Play 1000 games'));
    for (let i = 0; i < 900 && !/games\n|changed/.test((await results()) + '\n') || /Playing/.test(await results()); i++) await sleep(100);
    return results();
  };
  const t0 = Date.now();
  let got = await thousand();
  see(`1000 games are played and counted (${Math.round((Date.now() - t0) / 1000)} s)`, got.startsWith('1000 games') && /Player 1 wins/.test(got) && /Player 2 wins/.test(got) && /Tie/.test(got) && /Never ended/.test(got) && /turns on average/.test(got), got);
  see('the counts add up to 1000', await get("[...document.querySelectorAll('.tally tr td:nth-child(4)')].reduce((n, x) => n + +x.textContent, 0)") === 1000);
  await shot('11-thousand');
  const longest = +/Longest: (\d+)/.exec(got)[1];
  await click(await button('Watch the longest'));
  await choose('select[data-speed]', 'very fast');
  for (let i = 0; i < 900 && !/wins|tie/.test(await banner()); i++) await sleep(100);
  see('the longest game can be watched, and is as long as said', await get('Playtest.result.turns') === longest, [longest, await banner()]);
  await click(await button('Results'));
  see('going back shows the same results', await results() === got);
  await click(await button('Rules'));
  await choose('select[data-habit="0"]', 'the highest Points');
  await click(await button('Results'));
  see('after a change the old results are not shown as true', (await results()).includes('have changed'), await results());

  // A changed block changes the outcome.
  const turns = (text) => +/(\d+) turns on average/.exec(text)[1];
  const before = turns(await thousand());
  await click(await button('Rules'));
  const rolls = await id('roll');
  await type(`li[data-id="${rolls}"] input[data-kind=number]`, '2');
  await press('Tab', 9);
  const later = turns(await thousand());
  see(`with 2 dice instead of 3 games take longer (${before} → ${later} turns)`, later > before, [before, later]);
  await click(await button('Rules'));
  await press('z', 90, 2); await press('z', 90, 2);

  // Rules that never end.
  await click(await q('[data-list="ends"] .x'));
  got = await thousand();
  see('rules that never end are said, without playing all 1000', got.includes('None of them ever ended') && got.includes('20 games'), got);
  await shot('12-never');
  await click(await button('Rules'));
  await press('z', 90, 2);

  // ---- changes while watching ----
  await click(await button('Play', "document.querySelector('.ptbar')"));
  await choose('select[data-players]', '3');
  see('another number of players while watching starts a new game', await get("document.querySelectorAll('.ptfelt .seat').length") === 3 && await get('Playtest.events.length') === 0);
  await click(await button('Cards & pieces'));
  await get("App.change(() => App.game.pieces[0].rows.splice(0, 3)); 1");
  await click(await button('Playtest'));
  await click(await button('Step'));
  see('after cards are taken out of the sheet, watching starts afresh', await get('Playtest.run.state.decks[App.game.pieces[0].id].length + Playtest.run.state.middle.length') === await get('App.game.pieces[0].rows.reduce((n, r) => n + r.n, 0)') && await get('Playtest.events.length') === 1);
  await click(await button('Play 1000 games'));
  await get("App.change(() => { App.game.playtest.players = 2; }); 1");
  await sleep(600);
  see('a change while the 1000 are playing stops them and says so', (await results()).includes('have changed'), await results());
  await press('z', 90, 2); await press('z', 90, 2); await press('z', 90, 2);
  await click(await button('Rules'));

  // ---- a renamed column of the sheet ----
  await click(await button('Cards & pieces'));
  const at = await get("App.game.pieces[0].cols.indexOf('Needs')");
  await type(`[data-col="${at}"]`, 'Asks'); await press('Tab', 9); await sleep(200);
  see('a renamed column is followed by the blocks', await get("JSON.stringify(App.game.playtest.turn).includes('\"Asks\"') && !JSON.stringify(App.game.playtest.turn).includes('\"Needs\"')"), await get('JSON.stringify(App.game.playtest.turn)'));
  await press('z', 90, 2);
  see('undo renames both back', await get("App.game.pieces[0].cols.includes('Needs') && JSON.stringify(App.game.playtest.turn).includes('\"Needs\"')"));
  await click(await button('Playtest'));
  await click(await button('Rules'));

  // Kept with the game.
  see('the table on Play was not touched', await get('JSON.stringify(App.game.table)') === table);
  const file = await get("(() => { const g = Make.repair(JSON.parse(JSON.stringify(App.game))); return JSON.stringify([g.playtest.players, g.playtest.turn.map((b) => b.t)]); })()");
  see('a saved file keeps the rules', file === '[2,["roll","repeat","pick","if","fill"]]', file);
  await sleep(1500);
  await get('location.reload()'); await sleep(800);
  if (await get("[...document.querySelectorAll('button')].some((b) => b.textContent === 'Open')")) await click(await button('Open'));
  await sleep(600);
  see('the rules are still there after a reload', await turn() === 'roll,repeat,pick,if,fill', await turn());
});
