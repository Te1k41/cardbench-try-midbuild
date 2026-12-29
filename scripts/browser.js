// A real browser with a real mouse, for the things the sandbox tries cannot do. Used by try-*.js.
// Opens Cardbench.html with an empty profile of its own, so no saved game is touched.
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const app = path.join(__dirname, '..', 'Cardbench.html');
const browser = process.env.BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((f) => fs.existsSync(f));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const see = (what, ok, got = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}${ok ? '' : ` ${JSON.stringify(got)}`}`); };

async function run(script) {
  const pictures = process.argv[2], profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cardbench-try-'));
  const child = spawn(browser, ['--headless=new', '--remote-debugging-port=0', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1280,900', '--no-first-run', `--user-data-dir=${profile}`, pathToFileURL(app).href], { stdio: 'ignore' });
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
    // The middle of what an expression finds, scrolled into view first.
    const centre = (selector) => get(`(() => { const e = ${selector}; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const button = (text, within = 'document') => centre(`[...${within}.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(text)})`);
    const row = (name) => centre(`[...document.querySelectorAll('#layers button[data-layer]')].find((b) => b.textContent === ${JSON.stringify(name)})`);
    // Choosing in a list: the system draws the open list, so the value is set and the app told.
    const choose = async (selector, label) => { await get(`(() => { const s = document.querySelector(${JSON.stringify(selector)}); s.value = [...s.options].find((o) => o.textContent === ${JSON.stringify(label)}).value; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await sleep(120); };
    const type = async (selector, text) => { await click(await centre(`document.querySelector(${JSON.stringify(selector)})`)); await get(`document.querySelector(${JSON.stringify(selector)}).select()`); if (text) await send('Input.insertText', { text }); else await press('Delete', 46); await sleep(120); };
    const sample = async () => {
      for (let i = 0; i < 50 && !(await get("document.body.innerText.includes('Try the sample game')")); i++) await sleep(100);
      await click(await button('Try the sample game'));
      await sleep(600);
      if (!(await get("!!document.querySelector('#layers')"))) await click(await button('Cards & pieces'));
    };
    await script({ see, sleep, send, get, mouse, click, drag, press, shot, centre, button, row, choose, type, sample });
    ws.close();
  } finally {
    child.kill();
  }
  console.log(failed ? `${failed} failed` : 'all seen');
  process.exitCode = failed ? 1 : 0;
}
module.exports = (script) => run(script).catch((e) => { console.error(e.message); process.exitCode = 1; });
