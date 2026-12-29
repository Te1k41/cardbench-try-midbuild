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

  // Kept with the game.
  see('the table on Play was not touched', await get('JSON.stringify(App.game.table)') === table);
  const file = await get("(() => { const g = Make.repair(JSON.parse(JSON.stringify(App.game))); return JSON.stringify([g.playtest.players, g.playtest.turn.map((b) => b.t)]); })()");
  see('a saved file keeps the rules', file === '[4,["draw","change"]]', file);
  await sleep(1500);
  await get('location.reload()'); await sleep(800);
  if (await get("[...document.querySelectorAll('button')].some((b) => b.textContent === 'Open')")) await click(await button('Open'));
  await sleep(600);
  see('the rules are still there after a reload', await turn() === 'draw,change', await turn());
});
