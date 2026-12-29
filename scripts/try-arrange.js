// Arranging layers, tried with a real mouse: node scripts/try-arrange.js [folder for pictures]
// Opens Cardbench.html in a browser of its own with an empty profile, so no saved game is touched.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const pictures = process.argv[2], app = path.join(__dirname, '..', 'Cardbench.html');
const browser = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((f) => fs.existsSync(f));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const see = (what, ok, got = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}${ok ? '' : ` ${JSON.stringify(got)}`}`); };

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cardbench-try-'));
  const child = spawn(browser, ['--headless=new', '--remote-debugging-port=0', '--window-size=1280,900', '--no-first-run', `--user-data-dir=${profile}`, pathToFileURL(app).href], { stdio: 'ignore' });
  try {
    const port = path.join(profile, 'DevToolsActivePort');
    let page;
    for (let i = 0; i < 100 && !page; i++) {
      await sleep(100);
      if (!fs.existsSync(port)) continue;
      const list = await (await fetch(`http://127.0.0.1:${fs.readFileSync(port, 'utf8').split('\n')[0]}/json`)).json();
      page = list.find((t) => t.type === 'page' && t.url.startsWith('file:'));
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map();
    await new Promise((r) => ws.addEventListener('open', r));
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); });
    let n = 0;
    const send = (method, params = {}) => new Promise((done, fail) => { waiting.set(++n, (m) => (m.error ? fail(new Error(m.error.message)) : done(m.result))); ws.send(JSON.stringify({ id: n, method, params })); });
    const get = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || expression); return r.result.value; };
    const mouse = (type, [x, y], shift) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, modifiers: shift ? 8 : 0 });
    const click = async (at, shift) => { await mouse('mousePressed', at, shift); await mouse('mouseReleased', at, shift); await sleep(80); };
    const drag = async (from, to, shift) => { await mouse('mousePressed', from, shift); for (let i = 1; i <= 8; i++) await mouse('mouseMoved', [from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8], shift); await mouse('mouseReleased', to, shift); await sleep(120); };
    const press = async (key, code, modifiers = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code, modifiers }); await sleep(80); };
    const shot = async (name) => { if (!pictures) return; fs.mkdirSync(pictures, { recursive: true }); fs.writeFileSync(path.join(pictures, `${name}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')); };
    const centre = (selector) => get(`(() => { const r = ${selector}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const row = (name) => centre(`[...document.querySelectorAll('#layers button[data-layer]')].find((b) => b.textContent === '${name}')`);
    // A point on the card, in millimetres, as a point in the window.
    const at = (x, y) => get(`(() => { const r = document.querySelector('#card').getBoundingClientRect(); return [r.x + ${x} * Design.k, r.y + ${y} * Design.k]; })()`);
    const layers = () => get(`Object.fromEntries(Design.p[Design.side].layers.map((l) => [l.name, { x: l.x, y: l.y, w: l.w, h: l.h }]))`);
    const picked = () => get('Design.picked().map((l) => l.name).sort().join()');

    for (let i = 0; i < 50 && !(await get(`!!document.querySelector('[data-h=sample]') || document.body.innerText.includes('Try the sample game')`)); i++) await sleep(100);
    await click(await centre(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Try the sample game')`));
    await sleep(600);
    if (!(await get(`!!document.querySelector('#layers')`))) await click(await centre(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Cards & pieces')`));
    const start = await layers();

    await click(await row('Name')); await click(await row('Points'), true);
    see('Shift-click in the list selects two layers', await picked() === 'Name,Points', await picked());
    const from = await at(start.Name.x + 3, start.Name.y + start.Name.h / 2);
    await drag(from, [from[0] + 20, from[1] + 60]);
    let now = await layers();
    const moved = (name) => [+(now[name].x - start[name].x).toFixed(2), +(now[name].y - start[name].y).toFixed(2)];
    see('dragging one of them moves both by the same amount', moved('Name')[1] > 3 && `${moved('Name')}` === `${moved('Points')}`, [moved('Name'), moved('Points')]);
    await shot('1-two-moved');
    const dragged = now;
    await press('ArrowRight', 39); now = await layers();
    see('an arrow key moves both', now.Name.x - dragged.Name.x === 0.5 && +(now.Points.x - dragged.Points.x).toFixed(2) === 0.5, [now.Name.x, now.Points.x]);
    await press('z', 90, 2); await press('z', 90, 2); now = await layers();
    see('two presses of undo take back the nudge and the whole drag', `${moved('Name')}|${moved('Points')}` === '0,0|0,0', [moved('Name'), moved('Points')]);

    await press('Escape', 27);
    await drag(await at(-6, -4), await at(Math.max(start.Name.x + start.Name.w, start.Points.x + start.Points.w) + 1, Math.max(start.Name.y + start.Name.h, start.Points.y + start.Points.h) + 1));
    see('a box drawn from beside the card selects what is wholly inside', /Name/.test(await picked()) && /Points/.test(await picked()) && !/Paper/.test(await picked()), await picked());
    await shot('2-box');
    const inBox = (await picked()).split(',');
    await press('Delete', 46);
    see('Delete removes all of them', Object.keys(await layers()).length === Object.keys(start).length - inBox.length, Object.keys(await layers()));
    await press('z', 90, 2);
    see('one undo brings all of them back', Object.keys(await layers()).join() === Object.keys(start).join(), Object.keys(await layers()));

    await press('Escape', 27);
    await click(await at(start.Name.x + 3, start.Name.y + start.Name.h / 2));
    await click(await at(start.Rules.x + start.Rules.w / 2, start.Rules.y + start.Rules.h / 2), true);
    see('Shift-click on the card adds a layer', await picked() === 'Name,Rules', await picked());
    await click(await at(start.Rules.x + start.Rules.w / 2, start.Rules.y + start.Rules.h / 2), true);
    see('Shift-click again takes it out', await picked() === 'Name', await picked());
    await click(await at(start.Rules.x + start.Rules.w / 2, start.Rules.y + start.Rules.h / 2), true);
    await click(await at(start.Name.x + 3, start.Name.y + start.Name.h / 2));
    see('a plain click on one of several picks that one', await picked() === 'Name', await picked());
    await click(await at(-6, 20));
    see('a click beside the card clears the selection', await picked() === '', await picked());

    // Lining up and equal gaps.
    const button = (text) => centre(`[...document.querySelectorAll('#props button')].find((b) => b.textContent === '${text}')`);
    await click(await row('Name')); await click(await row('Rules'), true);
    see('with two selected, spacing is greyed out', await get(`[...document.querySelectorAll('#props [data-space]')].every((b) => b.disabled)`));
    await click(await row('Big icon'), true);
    const before = await layers(), three = ['Name', 'Rules', 'Big icon'];
    await click(await button('Left'));
    now = await layers();
    const left = Math.min(...three.map((k) => before[k].x));
    see('Left lines up the left edges', three.every((k) => now[k].x === left), three.map((k) => now[k].x));
    await click(await button('Space down'));
    now = await layers();
    const [a, b, c] = three.map((k) => now[k]).sort((p, q) => p.y - q.y);
    see('Space down makes the gaps equal', Math.abs((b.y - a.y - a.h) - (c.y - b.y - b.h)) < 0.02, [a, b, c]);
    await shot('3-aligned');
    await press('z', 90, 2);
    see('one undo takes back the spacing alone', (await layers()).Name.x === left, await layers());
    await press('z', 90, 2);
    see('a second undo takes back the lining up', JSON.stringify(await layers()) === JSON.stringify(before), await layers());

    // Snapping to another layer: Name is pulled to just off the left edge of Rules.
    await press('Escape', 27);
    const grab = [start.Name.x + 2, start.Name.y + start.Name.h / 2], by = start.Rules.x - start.Name.x + 0.6;
    const pull = async (alt) => {
      const a = await at(...grab), b = await at(grab[0] + by, grab[1] + 12), mod = alt ? 1 : 0;
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a[0], y: a[1], button: 'left', buttons: 1, clickCount: 1, modifiers: mod });
      for (let i = 1; i <= 8; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a[0] + (b[0] - a[0]) * i / 8, y: a[1] + (b[1] - a[1]) * i / 8, button: 'left', buttons: 1, modifiers: mod });
      await sleep(120);
      const got = { x: (await layers()).Name.x, guides: await get("document.querySelectorAll('.over .guide').length") };
      if (!alt) await shot('4-snap');
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b[0], y: b[1], button: 'left', buttons: 0, clickCount: 1, modifiers: mod });
      await sleep(120); await press('z', 90, 2);
      return got;
    };
    const snapped = await pull(false), loose = await pull(true);
    see('a layer jumps into line with another, with a guide line', snapped.x === start.Rules.x && snapped.guides > 0, [snapped, start.Rules.x]);
    see('holding Alt turns snapping off', loose.x !== start.Rules.x && loose.guides === 0, [loose, start.Rules.x]);

    // Dragging in the list, then the padlock.
    await press('Escape', 27);
    const order = () => get("[...document.querySelectorAll('#layers button[data-layer]')].map((b) => b.textContent)");
    const listed = await order(), icon = await row('Big icon'), top = await row(listed[0]);
    await mouse('mousePressed', icon);
    for (let i = 1; i <= 8; i++) await mouse('mouseMoved', [icon[0], icon[1] + (top[1] - 8 - icon[1]) * i / 8]);
    await sleep(80); await shot('5-dragging');
    await mouse('mouseReleased', [icon[0], top[1] - 8]); await sleep(150);
    see('a layer dragged to the top of the list is in front', (await order())[0] === 'Big icon' && await get("Design.p.front.layers.at(-1).name") === 'Big icon', await order());
    await press('z', 90, 2);
    see('one undo puts the order back', (await order()).join() === listed.join(), await order());
    await click(await row('Big icon'));
    see('a plain click on a name still selects it', await picked() === 'Big icon', await picked());
    const lock = () => centre(`document.querySelector('#layers button[aria-label$="ock Big icon"]')`);
    await click(await lock()); await press('Escape', 27);
    see('the padlock closes', await get("Design.p.front.layers.find((l) => l.name === 'Big icon').lock") === true, await layers());
    await press('z', 90, 2);
    see('one undo takes the lock off again', !(await get("Design.p.front.layers.find((l) => l.name === 'Big icon').lock")));
    await click(await lock()); await press('Escape', 27);
    const greyed = () => get(`['centre', 'fill'].map((d) => document.querySelector('#props [data-d=' + d + ']').disabled).join()`);
    await click(await row('Big icon'));
    see('a locked layer has Centre on card and Fill the card greyed out', await greyed() === 'true,true', await greyed());
    await shot('6-locked');
    await click(await row('Name'));
    see('an unlocked layer has both', await greyed() === 'false,false', await greyed());
    await press('Escape', 27);
    const held = await layers(), on = await at(start['Big icon'].x + 9, start['Big icon'].y + 9);
    await drag(on, [on[0] + 30, on[1] + 30]);
    see('a locked layer does not move on the card', JSON.stringify((await layers())['Big icon']) === JSON.stringify(held['Big icon']), (await layers())['Big icon']);
    ws.close();
  } finally {
    child.kill();
  }
  console.log(failed ? `${failed} failed` : 'all seen');
  process.exitCode = failed ? 1 : 0;
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
