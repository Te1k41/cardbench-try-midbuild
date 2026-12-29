// The pages at a phone's width, where nothing may run off to the right: node scripts/try-phone.js [folder for pictures]
require('./browser.js')(async ({ see, sleep, get, send, shot, sample }) => {
  await sample();
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true });
  const tab = (name) => get(`[...document.querySelectorAll('nav button')].find((b) => b.textContent === '${name}').click()`);
  // What sticks out past the right edge, leaving out what scrolls sideways on purpose and the table's own surface.
  const wide = () => get(`(() => {
    const inside = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (p.matches('nav, .fan, #world, #felt')) return true; return false; };
    const out = [...document.querySelectorAll('#app *')].filter((e) => !inside(e) && e.getBoundingClientRect().width && e.getBoundingClientRect().right > 391).map((e) => e.tagName + ' ' + (e.getAttribute('class') || e.id));
    return [innerWidth, document.documentElement.scrollWidth, out.slice(0, 5)];
  })()`);
  const fits = async (what, name) => {
    await sleep(500);
    const [width, page, out] = await wide();
    see(`${what} fits a phone`, width === 390 && page === 390 && !out.length, [width, page, out]);
    await shot(name);
  };
  // The last thing on a page can be reached by scrolling down.
  const reach = async (what, selector) => see(`${what} can be scrolled to`, await get(`(() => { const e = document.querySelector('${selector}'); e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.height > 0; })()`));

  await tab('Play');
  await fits('the play table', 'phone-play');
  see('the table, the hand and the buttons each take the whole width', await get("['#felt', '#hand', '.right.play'].every((s) => document.querySelector(s).getBoundingClientRect().width > 385)"), await get("['#felt', '#hand', '.right.play'].map((s) => document.querySelector(s).getBoundingClientRect().width)"));
  await reach('"Start again"', '[data-t=restart]');
  await get("document.querySelector('[data-t=rollall]').click()");
  await fits('the play table after a roll', 'phone-play-rolled');

  await tab('Playtest');
  await get('App.game.playtest = Rules.sample(App.game); Playtest.draw(); 1');
  await fits('the rules', 'phone-rules');
  see('a swipe over a block can scroll', await get("getComputedStyle(document.querySelector('.blk')).touchAction") !== 'none' || !(await get("matchMedia('(pointer:coarse)').matches")));
  await reach('the last rule', '[data-list=ends] .blk');
  await get('Playtest.watch(3); 1');
  await sleep(1500);
  await fits('a watched game', 'phone-watch');
  await reach('what happened', '#ptlog li:last-child');
  await get("Playtest.pause(); Playtest.mode = 'many'; Playtest.playMany(); Playtest.draw(); 1");
  await sleep(2500);
  await fits('the results', 'phone-results');
});
