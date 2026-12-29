// Text styles and reusing a design, tried in a real browser: node scripts/try-styles.js [folder for pictures]
require('./browser.js')(async ({ see, sleep, get, click, press, shot, centre, button, row, choose, type, sample }) => {
  const dialogButton = (text) => button(text, "document.querySelector('dialog[open]')");
  const text = (name) => get(`(() => { const l = [...Design.p.front.layers].find((x) => x.name === ${JSON.stringify(name)}); return { size: l.size, bold: l.bold, font: l.font, style: l.style, text: l.text }; })()`);
  const styles = () => get('App.game.styles.map((s) => s.name).join()');
  await sample();
  const before = await text('Rules');

  // Save "Name" as a style, and give it to two other texts.
  await click(await row('Name'));
  await click(await button('Save as style…'));
  await click(await dialogButton('Cancel'));
  see('Cancel saves no style', await styles() === '', await styles());
  await click(await button('Save as style…'));
  await type('dialog input[name=n]', 'Title');
  await click(await dialogButton('Save'));
  see('a style called Title is saved', await styles() === 'Title', await styles());
  await click(await row('Needs')); await click(await row('Rules'), true);
  await choose('#props select[data-style]', 'Title');
  see('two texts take the style and keep their words', (await text('Rules')).size === 13 && (await text('Needs')).size === 13 && (await text('Rules')).text === before.text, [await text('Needs'), await text('Rules')]);
  await press('z', 90, 2);
  see('one undo takes it from both', (await text('Rules')).size === before.size && (await text('Rules')).style === '', await text('Rules'));
  await press('y', 89, 2);

  await press('Escape', 27); await click(await row('Name'));
  see('the panel says how many texts use it', await get("document.querySelector('#props').innerText.includes('3 texts use')"), await get("document.querySelector('#props').innerText"));
  await type('#props input[data-l=size]', '15');
  const sizes = async () => [(await text('Name')).size, (await text('Needs')).size, (await text('Rules')).size].join();
  see('changing the size changes all three', await sizes() === '15,15,15', await sizes());
  await shot('1-style');
  for (const [typed, what] of [['', 'an empty box'], ['abc', 'letters'], ['12,50', '12,50']]) {
    await type('#props input[data-l=size]', typed);
    const got = await sizes();
    see(`${what} as a size keeps the three the same (${got})`, new Set(got.split(',')).size === 1 && Number(got.split(',')[0]) > 0, got);
    await press('Tab', 9);
  }
  await type('#props input[data-l=size]', '15');

  await click(await button('Unlink'));
  await type('#props input[data-l=size]', '11');
  see('after Unlink a change stays with one text', await sizes() === '11,15,15', await sizes());

  // Kept after a reload, and by a saved file.
  await sleep(1500);
  const file = await get("(() => { const g = Make.repair(JSON.parse(JSON.stringify(App.game))); return [g.styles.map((s) => s.name + ' ' + s.size).join(), C.texts(g).filter((l) => l.style === g.styles[0].id).length]; })()");
  see('a saved file keeps the style and who uses it', file.join() === 'Title 15,2', file);
  await get('location.reload()'); await sleep(800);
  if (await get("[...document.querySelectorAll('button')].some((b) => b.textContent === 'Open')")) await click(await button('Open'));
  await sleep(600);
  see('the style is still there after a reload', await styles() === 'Title' && (await get("App.game.pieces[0].front.layers.find((l) => l.name === 'Rules').size")) === 15, await styles());

  // Deleting it changes no look.
  await click(await row('Rules'));
  await click(await button('Delete style'));
  see('Delete style leaves the texts as they looked', await styles() === '' && (await text('Rules')).size === 15 && (await text('Rules')).style === '', await text('Rules'));
  await press('z', 90, 2);
  see('undo brings the style back', await styles() === 'Title', await styles());
  await shot('2-back');

  // The same style in a second deck of the game.
  await press('Escape', 27);
  await click(await button('Add'));
  await type('dialog input[name=n]', 'Events');
  await click(await dialogButton('Add'));
  await click(await row('Name'));
  await choose('#props select[data-style]', 'Title');
  see('a text in a second deck takes the same style', await get("Design.p.name === 'Events' && Design.layer.size") === 15, await get('Design.layer'));
  await type('#props input[data-l=size]', '18');
  // "Name" in the first deck was unlinked above, so "Needs" is one that still follows the style.
  const first = await get("App.game.pieces[0].front.layers.find((l) => l.name === 'Needs').size");
  see('changing it there changes the first deck too', first === 18, first);
  await shot('3-second-deck');

  // Copying layers to another deck.
  await click(await button('Catch deck24'));
  const state = () => get("JSON.stringify([App.game.pieces[0].front.layers, App.game.pieces[0].cols, App.game.pieces.map((p) => [p.cols.join(), p.front.layers.length])])");
  const events = () => get("(() => { const p = App.game.pieces[2]; return { cols: p.cols.join(), rows: p.rows.map((r) => Object.keys(r.v).join()), layers: p.front.layers.map((l) => l.name).join(), ids: new Set(App.game.pieces.flatMap((q) => q.front.layers.map((l) => l.id))).size === App.game.pieces.flatMap((q) => q.front.layers).length }; })()");
  const was = await state(), before3 = await events();
  await click(await row('Picture field')); await click(await row('Points'), true);
  await click(await button('Copy to…'));
  await click(await dialogButton('Cancel'));
  see('Cancel copies nothing', await state() === was, await events());
  await click(await button('Copy to…'));
  await choose('dialog select', 'Events, front');
  await shot('4-copy-to');
  await click(await dialogButton('Copy'));
  const got = await events();
  see('the layers appear in the other deck, with ids of their own', got.layers === before3.layers + ',Picture field,Points' && got.ids, got);
  see('the columns they read are added there, empty', got.cols === 'Name,Rules,Points,Colour' && await get("App.game.pieces[2].rows.every((r) => r.v.Points === '' && r.v.Colour === '')"), got);
  see('the originals stay', await get("Design.p.name === 'Catch deck' && Design.p.front.layers.length") === JSON.parse(was)[0].length, await get('Design.p.front.layers.length'));
  await press('z', 90, 2);
  see('one undo takes the copies and the columns back', await state() === was, await events());
  await press('y', 89, 2);
  await click(await button('Events1'));
  await shot('5-copied');

  // A new deck from a ready-made layout.
  const count = () => get('App.game.pieces.length');
  await press('Escape', 27);
  await click(await button('Add'));
  see('the dialog shows five small previews', await get("document.querySelectorAll('dialog .layouts .thumb svg').length") === 5);
  see('the dialog needs no sideways scrolling', await get("(() => { const d = document.querySelector('dialog[open]'); return d.scrollWidth <= d.clientWidth; })()"));
  await shot('6-layouts');
  await choose('dialog select[name=k]', 'Round token, 25 mm');
  see('a token offers no card layouts', await get("document.querySelector('dialog .layouts').hidden"));
  await choose('dialog select[name=k]', 'Poker card, 64 × 89 mm');
  const had = await count();
  await click(await dialogButton('Cancel'));
  see('Cancel adds nothing', await count() === had, await count());
  for (const [title, cols] of [['Title and text', 'Name,Rules'], ['Picture and text', 'Name,Picture,Rules'], ['Full picture', 'Name,Picture,Rules'], ['Big number', 'Name,Number,Rules']]) {
    await click(await button('Add'));
    // A name left empty, letters and a number with a comma are all good names.
    const typed = { 'Title and text': '', 'Picture and text': 'abc', 'Full picture': '12,50', 'Big number': 'Points' }[title];
    await type('dialog input[name=n]', typed);
    await click(await centre(`[...document.querySelectorAll('dialog .layouts label')].find((l) => l.textContent.endsWith('${title}'))`));
    await click(await dialogButton('Add'));
    const made = await get('({ name: Design.p.name, cols: Design.p.cols.join(), row: Design.p.rows[0].v.Name })');
    see(`"${title}" with the name "${typed}" gives a deck with its columns ready`, made.cols === cols && made.name === (typed || 'Poker card') && made.row === made.name + ' 1', made);
    await shot(`7-${title.toLowerCase().replace(/ /g, '-')}`);
  }
  await press('z', 90, 2);
  see('one undo takes the last deck away again', await count() === had + 3, await count());
});
