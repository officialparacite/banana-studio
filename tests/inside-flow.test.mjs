// The whole journey on the real builder, with the real canvas, panel and motion together (no stand-ins),
// in a throwaway headless Chrome with real mouse and keyboard input. Calls go to the builder's own
// practice site (/practice, made-up people), so nothing here touches a real site or your own Chrome.
//   node tests/inside-flow.test.mjs
//   BANANA_SHOTS=/some/folder node tests/inside-flow.test.mjs   (also saves a picture of each stage there)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].find((p) => fs.existsSync(p)) || 'google-chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-flow-'));
let chrome, server;
let fails = 0, count = 0;
const yes = (name, cond, detail = '') => { count++; if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const guard = setTimeout(() => { console.log('GLOBAL TIMEOUT'); finish(1); }, 180000);

// ---------- a throwaway copy of the project, with test pages ----------
for (const d of ['lib', 'runtime', 'builder', 'bridge']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(tmp, 'server.js'));
fs.mkdirSync(path.join(tmp, 'pages'));
fs.mkdirSync(path.join(tmp, 'libs'));
const freePort = async (from, span) => {
  for (let n = 0; n < 200; n++) {
    const port = from + Math.floor(Math.random() * span);
    if (await new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); })) return port;
  }
  throw new Error(`no free port from ${from} to ${from + span - 1} for the test server`);
};
const PORT = await freePort(8100, 100);
const BUILDER = `http://127.0.0.1:${PORT}`;
const page = (title, components, extra = {}) => ({ title, host: BUILDER, path: '/banana/x', theme: 'light', grid: 24, version: '0.0.0', components, ...extra });
const writePage = (name, p) => fs.writeFileSync(path.join(tmp, `pages/${name}.json`), JSON.stringify(p, null, 2) + '\n');
const readPage = (name) => JSON.parse(fs.readFileSync(path.join(tmp, `pages/${name}.json`), 'utf8'));
// A button, a text box and a label, with nothing wired yet.
writePage('flow', page('Who is it', [
  { id: 'who', type: 'textbox', value: 'mchen', remember: false, x: 0, y: 0, w: 6, h: 1 },
  { id: 'look', type: 'button', text: 'Look up', x: 7, y: 0, w: 4, h: 1 },
  { id: 'name', type: 'label', text: 'nobody yet', x: 0, y: 2, w: 8, h: 1 },
]));
const SHOTS = process.env.BANANA_SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, BANANA_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', (c) => { serverOut += c; });
server.stderr.on('data', (c) => { serverOut += c; });
for (let i = 0; i < 50 && !serverOut.includes('builder:'); i++) await sleep(100);
if (!serverOut.includes(`builder: ${BUILDER}`)) { console.log(`ERROR the test's own server did not start: ${serverOut.trim()}`); finish(1); }

// ---------- Chrome over a DevTools pipe ----------
chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${tmp}/profile`, '--no-first-run', '--no-default-browser-check',
  '--use-mock-keychain', '--disable-background-networking', '--disable-component-update', '--window-size=1600,1000',
  '--no-sandbox', '--disable-gpu', 'about:blank',
], { stdio: ['ignore', 'ignore', fs.openSync(`${tmp}/chrome-stderr.txt`, 'w'), 'pipe', 'pipe'] });
const toChrome = chrome.stdio[3], fromChrome = chrome.stdio[4];
let nextId = 1, buf = Buffer.alloc(0);
const pending = new Map(), listeners = [];
fromChrome.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  let i;
  while ((i = buf.indexOf(0)) >= 0) {
    const m = JSON.parse(buf.subarray(0, i).toString('utf8')); buf = buf.subarray(i + 1);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
    else listeners.forEach((l) => l(m));
  }
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = nextId++, msg = { id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  pending.set(id, { resolve, reject });
  toChrome.write(JSON.stringify(msg) + '\0');
  setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error(`timeout ${method}`)); } }, 30000);
});
let sid;
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sid);
  if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result.value;
};
const until = async (expr, ms = 6000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const v = await evaluate(expr); if (v) return v; } catch (e) { /* page changing */ }
    await sleep(80);
  }
  return false;
};
const untilNode = async (fn, ms = 6000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if (fn()) return true; } catch (e) { /* file being written */ }
    await sleep(100);
  }
  return false;
};
// ---------- real input ----------
// A palette row is scrolled into view first (never the canvas: it pans by itself).
const pos = async (expr) => {
  const p = await evaluate(`(() => { const e = ${expr}; if (!e) return null; if (e.closest('.in-left')) e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error(`nothing on the page for: ${expr.slice(0, 160)}`);
  return p;
};
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra }, sid);
async function click(p, times = 1, modifiers = 0) {
  await mouse('mouseMoved', p.x, p.y, { button: 'none', buttons: 0 });
  for (let n = 1; n <= times; n++) {
    await mouse('mousePressed', p.x, p.y, { clickCount: n, modifiers });
    await mouse('mouseReleased', p.x, p.y, { clickCount: n, modifiers });
  }
}
async function drag(from, to, steps = 10) {
  await mouse('mouseMoved', from.x, from.y, { button: 'none', buttons: 0 });
  await mouse('mousePressed', from.x, from.y);
  for (let k = 1; k <= steps; k++) await mouse('mouseMoved', from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  await mouse('mouseReleased', to.x, to.y);
}
const KEYS = { Enter: 13, Backspace: 8, Delete: 46, Escape: 27, ArrowDown: 40, ArrowUp: 38 };
async function press(key, { meta = false, shift = false, ctrl = false } = {}) {
  const modifiers = (ctrl ? 2 : 0) | (meta ? 4 : 0) | (shift ? 8 : 0);
  const named = KEYS[key] !== undefined;
  const code = named ? key : `Key${key.toUpperCase()}`;
  const vk = named ? KEYS[key] : key.toUpperCase().charCodeAt(0);
  const text = key === 'Enter' ? '\r' : undefined;
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers, text }, sid);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers }, sid);
}
const typeText = (text) => send('Input.insertText', { text }, sid);

function finish(code) {
  clearTimeout(guard);
  try { chrome?.kill('SIGKILL'); } catch (e) { /* gone */ }
  try { server?.kill('SIGTERM'); } catch (e) { /* gone */ }
  setTimeout(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); }, 300);
}

const dotQ = (node, dir, port) => `document.querySelector('.in-dot[data-node="${node}"][data-dir="${dir}"][data-port="${port}"]')`;
const boxQ = (node, field) => `document.querySelector('.in-box[data-node="${node}"][data-field="${field}"]')`;
const nodeQ = (node) => `document.querySelector('.in-node[data-node="${node}"]:not(.in-edge)')`;
const insideNow = () => evaluate('JSON.stringify(InsideView.inside())').then((t) => JSON.parse(t));
const saved = (name, fn) => untilNode(() => fn(readPage(name)));
const shot = async (name) => {
  if (!SHOTS) return;
  const r = await send('Page.captureScreenshot', { format: 'png' }, sid);
  fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(r.data, 'base64'));
};
// What the page sent while the test ran: the canvas's events and the short-lived motion elements.
const watch = `(() => {
  window.__events = [];
  for (const n of ['open', 'close', 'select', 'changed', 'node-added', 'wire-added', 'wire-removed', 'snap', 'step', 'refused'])
    document.addEventListener('inside:' + n, (e) => { window.__events.push(n); if (n === 'step') (window.__steps = window.__steps || []).push(e.detail.node + ':' + e.detail.phase + ':' + e.detail.ok); });
  window.__fx = 0;
  new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.classList.contains('in-fx') || n.querySelector('.in-fx'))) window.__fx++; })
    .observe(document.body, { childList: true, subtree: true });
  return true; })()`;

async function openBuilder(name) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  sid = sessionId;
  const errors = [];
  listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  for (const d of ['Page', 'Runtime']) await send(`${d}.enable`, {}, sid);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sid);
  await send('Page.navigate', { url: `${BUILDER}/#${name}` }, sid);
  await until(`document.readyState === 'complete' && typeof state !== 'undefined' && state.page && state.name === ${JSON.stringify(name)} && !!state.app`, 10000);
  await evaluate(watch);
  await evaluate(`window.STAGE = document.getElementById('stageHost').shadowRoot || document.getElementById('stageHost'), true`);
  return errors;
}

try {
  const errors = await openBuilder('flow');
  await shot('01-outside');
  // ---- in through the door: a double-click on the button ----
  yes('the three files of the inside are loaded beside the model', await evaluate(`typeof Inside !== 'undefined' && !!window.InsideView && !!window.InsidePanel && !!window.InsideMotion`));
  await click(await pos(`document.querySelector('#overlay .ov-box[data-id="look"]')`));
  await click(await pos(`document.querySelector('#overlay .ov-box[data-id="look"]')`), 2);
  yes('a double-click on the button opens its inside', await until(`InsideView.isOpen() === 'look' && document.body.classList.contains('inside-open')`));
  await sleep(700); // the opening zoom
  const frame = await evaluate(`(() => { const rc = (q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
    return { inside: rc('#inside'), main: rc('#main'), left: rc('#inside > .in-left'), canvas: rc('#inside > .in-canvas'), right: rc('#inside > .in-right'), panel: rc('#inside > .in-right > .ip'),
      tabs: [...document.querySelectorAll('.in-right .ip-tab')].map((t) => t.textContent).join('|'), stage: getComputedStyle(document.querySelector('#main > section.center')).display,
      bg: getComputedStyle(document.querySelector('.in-canvas')).backgroundColor, edge: document.querySelector('.in-node.in-edge .in-head')?.textContent, win: [innerWidth, innerHeight],
      top: rc('header') || rc('.topbar'), status: rc('#statusbar') || rc('footer') }; })()`);
  yes('the inside covers the main area: palette, dark canvas, and the panel in its column with Details | Help', frame.inside.w === frame.main.w && frame.inside.h === frame.main.h && frame.stage === 'none'
    && frame.left.w > 150 && frame.canvas.w > 600 && frame.right.w >= 300 && frame.right.h === frame.main.h && !!frame.panel && frame.panel.h > 400 && frame.tabs === 'Details|Help'
    && frame.bg === 'rgb(35, 39, 46)' && frame.edge === 'This button', JSON.stringify(frame));
  await shot('02-inside-open');
  // A narrow window: the long hint in the line at the bottom must not push the page wider than the window.
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 700, deviceScaleFactor: 1, mobile: false }, sid);
  await sleep(300);
  const narrow = await evaluate(`JSON.stringify({ win: innerWidth, hint: document.getElementById('sbMsg').textContent.length, panel: Math.round(document.querySelector('#inside > .in-right').getBoundingClientRect().right),
    bridge: Math.round(document.getElementById('bridge').getBoundingClientRect().right), bar: Math.round(document.querySelector('.statusbar').getBoundingClientRect().right) })`).then((t) => JSON.parse(t));
  yes('in a window 1280 wide the inside still fits: Details, the Bridge button and the line at the bottom end inside the window', narrow.win === 1280 && narrow.hint > 100 && narrow.panel <= 1280 && narrow.bridge <= 1280 && narrow.bar <= 1280, JSON.stringify(narrow));
  await send('Emulation.clearDeviceMetricsOverride', {}, sid);
  await sleep(300);

  // ---- Call an API from the palette, wired from the click ----
  await click(await pos(`document.querySelector('.in-pitem[data-kind="request"]')`), 2);
  yes('a double-click on Call an API in the palette adds it to the canvas', await until(`InsideView.inside().nodes.length === 1 && !!${nodeQ('n1')}`), await evaluate(`JSON.stringify(InsideView.inside().nodes)`));
  await sleep(500); // its pop-in
  yes('...placed with left and top, at full size once its pop-in is over', await until(`(() => { const n = ${nodeQ('n1')}; const t = getComputedStyle(n).transform; return n.style.left !== '' && (t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'); })()`),
    await evaluate(`getComputedStyle(${nodeQ('n1')}).transform`));
  await drag(await pos(dotQ('@self', 'out', 'clicked')), await pos(dotQ('n1', 'in', 'run')));
  yes('a drag from "clicked" to its "run" makes a violet event wire', await until(`InsideView.inside().wires.some((w) => w.from.join() === '@self,clicked' && w.to.join() === 'n1,run')
    && document.querySelector('path.in-wire[data-from="@self"][data-to="n1"]')?.dataset.type === 'event'`), await evaluate(`JSON.stringify(InsideView.inside().wires)`));
  await click(await pos(`${nodeQ('n1')}.querySelector('.in-head')`));
  yes('a click on the component shows it in the panel, with Test this call', await until(`document.querySelector('.in-right .ip-title')?.textContent === 'Call an API' && !!document.querySelector('.in-right .ip-testbtn')`),
    await evaluate(`document.querySelector('.in-right .ip-title')?.textContent`));
  await click(await pos(`${boxQ('n1', 'url')}.querySelector('.in-edit')`));
  await typeText('/practice/api/people/mchenx');
  await press('Backspace');
  yes('an address typed in its box on the component is the node\'s (Backspace there deletes a letter, not the component)', await until(`InsideView.inside().nodes.length === 1 && InsideView.inside().nodes[0].props.url === '/practice/api/people/mchen'`),
    await evaluate(`JSON.stringify(InsideView.inside().nodes.map((n) => n.props))`));
  // Keys in a panel box stay in the box.
  await click(await pos(`document.querySelector('.in-right textarea.ip-note')`));
  await typeText('Looks someone upp');
  await press('Backspace');
  await press('Delete');
  yes('typing in a box of the panel changes that field only: Backspace and Delete there remove no component', await until(`InsideView.inside().nodes.length === 1 && InsideView.inside().nodes[0].props.note === 'Looks someone up'`),
    await evaluate(`JSON.stringify(InsideView.inside().nodes.map((n) => n.props))`));
  yes('...and the box keeps the caret while the canvas redraws', await evaluate(`document.activeElement?.classList.contains('ip-note') === true`), await evaluate(`document.activeElement?.className`));
  await press('Escape');
  yes('Esc in a box of the panel stays inside', await evaluate(`InsideView.isOpen() === 'look' && InsideView.inside().nodes.length === 1`));
  await click(await pos(`${nodeQ('n1')}.querySelector('.in-head')`));
  await shot('03-call-wired');

  // ---- Test this call: the answer's fields become rows ----
  await click(await pos(`document.querySelector('.in-right .ip-testbtn')`));
  yes('Test this call asks the practice site: a gray badge with a green dot', await until(`(document.querySelector('.in-right .ip-badge')?.textContent || '').startsWith('200')`, 8000), await evaluate(`document.querySelector('.in-right .ip-badge')?.textContent + ' / ' + document.querySelector('.in-right .ip-err')?.textContent`));
  yes('...and the answer\'s fields are rows with dots on the component', await until(`!!${dotQ('n1', 'out', 'json.name')} && InsideView.tested('n1')?.json?.name === 'Maya Chen'`), await evaluate(`[...document.querySelectorAll('.in-dot[data-node="n1"][data-dir="out"]')].map((d) => d.dataset.port).join()`));
  await shot('04-tested');

  // ---- Put into a part, fed by a field of the answer ----
  await click(await pos(`document.querySelector('.in-pitem[data-kind="set"]')`), 2);
  yes('Put into a part is added beside the call, not on top of it, and whole on the canvas', await until(`(() => { if (InsideView.inside().nodes.length !== 2 || !${nodeQ('n2')}) return false; const a = ${nodeQ('n1')}.getBoundingClientRect(), b = ${nodeQ('n2')}.getBoundingClientRect();
    const c = document.querySelector('.in-canvas').getBoundingClientRect();
    return (b.left >= a.right || b.right <= a.left || b.top >= a.bottom || b.bottom <= a.top) && b.left >= c.left && b.right <= c.right; })()`), await evaluate(`JSON.stringify(InsideView.inside().nodes.map((n) => [n.id, n.x, n.y]))`));
  await sleep(500);
  await evaluate(`${dotQ('n1', 'out', 'json.name')}.scrollIntoView({ block: 'nearest' }), true`);
  await drag(await pos(dotQ('n1', 'out', 'json.name')), await pos(boxQ('n2', 'value')), 14);
  yes('a drag from the answer\'s name to its Value wires it (and runs it after the call)', await until(`InsideView.inside().wires.some((w) => w.from.join() === 'n1,json.name' && w.to.join() === 'n2,value')
    && InsideView.inside().wires.some((w) => w.from.join() === 'n1,done' && w.to.join() === 'n2,run')`), await evaluate(`JSON.stringify(InsideView.inside().wires)`));
  yes('...as a text wire, sky blue', await evaluate(`(() => { const p = document.querySelector('path.in-wire[data-from="n1"][data-to="n2"]:not([data-type="event"])'); return !!p && p.dataset.type === 'text' && getComputedStyle(p).stroke === 'rgb(108, 182, 255)'; })()`),
    await evaluate(`[...document.querySelectorAll('path.in-wire')].map((p) => p.dataset.type + ' ' + getComputedStyle(p).stroke).join(' | ')`));
  await click(await pos(`${nodeQ('n2')}.querySelector('.in-head')`));
  await until(`document.querySelector('.in-right .ip-title')?.textContent === 'Put into a part'`);
  await evaluate(`(() => { const s = ${boxQ('n2', 'target')}.querySelector('select'); s.value = 'name'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  yes('the label picked on the component is where it goes; the page has no problems', await until(`InsideView.inside().nodes[1].props.target === 'name' && Inside.problems(state.page).length === 0`), await evaluate(`JSON.stringify(Inside.problems(state.page))`));
  yes('the wired value shows as a chip in its box, and the panel lists it under Last run', await until(`!!${boxQ('n2', 'value')}.querySelector('[data-hole]') && /Value/.test(document.querySelector('.in-right .ip-last, .in-right .ip-io')?.textContent || '')`),
    await evaluate(`${boxQ('n2', 'value')}.innerHTML.slice(0, 200) + ' | ' + document.querySelector('.in-right .ip-body')?.textContent.slice(0, 200)`));
  yes('it is saved in the page file, compiled to the click\'s steps', await saved('flow', (p) => { const b = p.components.find((c) => c.id === 'look'); return b.inside.nodes.length === 2 && b.onClick?.length === 2 && b.onClick[0].do === 'request' && b.onClick[1].do === 'set' && b.onClick[1].target === 'name'; }),
    JSON.stringify(readPage('flow').components.find((c) => c.id === 'look').onClick));
  await shot('05-two-wired');
  const made = await evaluate(`JSON.stringify(window.__events)`);
  yes('the canvas told the others: open, node-added, wire-added, snap, select, changed', ['open', 'node-added', 'wire-added', 'snap', 'select', 'changed'].every((n) => made.includes(`"${n}"`)), made.slice(0, 300));

  // ---- back out ----
  await click(await pos(`document.querySelector('.in-canvas .in-corner')`).then((p) => ({ x: p.x - 300, y: p.y - 200 })));
  await press('Escape');
  yes('Esc on the canvas goes back out: the stage is back and #inside is empty', await until(`InsideView.isOpen() === null && !document.body.classList.contains('inside-open') && document.getElementById('inside').children.length === 0
    && getComputedStyle(document.querySelector('#main > section.center')).display !== 'none'`, 4000), await evaluate(`JSON.stringify([InsideView.isOpen(), document.body.className, document.getElementById('inside').children.length])`));
  await sleep(500);
  await click(await pos(`document.querySelector('#overlay .ov-box[data-id="look"]')`));
  yes('outside, the Look tab\'s Go inside counts 2', await until(`document.querySelector('#props .go-inside .inside-count')?.textContent === '2' && !document.querySelector('#props .go-inside .inside-count').hidden`),
    await evaluate(`document.querySelector('#props .go-inside')?.textContent`));
  await shot('06-outside-badge');

  // ---- Run: the click calls and fills the label ----
  await click(await pos(`document.getElementById('modeRun')`));
  await click(await pos(`STAGE.querySelector('[data-id="look"]')`));
  yes('in Run, a click on the button shows the name in the label', await until(`STAGE.querySelector('[data-id="name"]')?.textContent.trim() === 'Maya Chen'`, 8000), await evaluate(`STAGE.querySelector('[data-id="name"]')?.textContent`));
  await shot('07-run-outside');
  // ---- inside while it runs: the node lights, motion's elements come and go ----
  await evaluate(`InsideView.open('look'), true`);
  await until(`InsideView.isOpen() === 'look' && !!${nodeQ('n1')}`);
  await sleep(700);
  await evaluate(`window.__fx = 0, window.__steps = [], true`);
  await evaluate(`(() => { window.__lit = []; const n1 = ${nodeQ('n1')}; const see = () => { const n = ${nodeQ('n1')}; if (n) window.__lit.push(n.className + ' / ' + getComputedStyle(n).boxShadow); if (window.__lit.length < 80) requestAnimationFrame(see); }; see();
    (STAGE.querySelector('[data-id="look"] button') || STAGE.querySelector('[data-id="look"]')).click(); return true; })()`);
  yes('inside in Run, the click\'s steps reach the canvas, node by node', await until(`(window.__steps || []).join().includes('n1:start') && window.__steps.join().includes('n1:end:true') && window.__steps.join().includes('n2:end:true')`, 8000), await evaluate(`JSON.stringify(window.__steps)`));
  await shot('08-run-inside');
  const lit = await evaluate(`JSON.stringify([...new Set(window.__lit)])`);
  console.log('lit', lit.slice(0, 900));
  yes('...motion added its short-lived elements while it ran', await until(`window.__fx > 0`, 3000), String(await evaluate(`window.__fx`)));
  yes('...and they are gone afterwards, with no style left on the nodes', await until(`document.querySelectorAll('.in-fx').length === 0 && [...document.querySelectorAll('.in-node')].every((n) => !n.style.boxShadow && !n.style.transform && !n.style.filter)`, 5000),
    await evaluate(`JSON.stringify([document.querySelectorAll('.in-fx').length, [...document.querySelectorAll('.in-node')].map((n) => n.getAttribute('style'))])`));
  await shot('09-run-after');

  // ---- From a recording: loads a CDP Recorder call into a Call an API node ----
  const recPath = path.join(tmp, 'cdp-recording.json');
  fs.writeFileSync(recPath, JSON.stringify({
    recorder: 'CDP Recorder 0.1.0',
    network: [
      { method: 'GET', url: `${BUILDER}/logo.png`, resourceType: 'Image', status: 200, mimeType: 'image/png' },
      {
        method: 'POST', url: `${BUILDER}/practice/api/secure-search`, resourceType: 'Fetch', status: 200, mimeType: 'application/json',
        requestHeaders: { Cookie: 'a=b', 'User-Agent': 'x', 'x-csrf-token': 'tok-123', 'content-type': 'application/json' },
        requestBody: '{"q":"maya"}',
        responseHeaders: { 'Content-Type': 'application/json' },
        responseBody: '{"items":[{"name":"Maya Chen"}]}',
      },
    ],
  }));
  await click(await pos(`document.querySelector('.in-pitem[data-kind="request"]')`), 2);
  await until(`InsideView.inside().nodes.length === 3 && !!${nodeQ('n3')}`);
  await sleep(400);
  await click(await pos(`${nodeQ('n3')}.querySelector('.in-head')`));
  yes('From a recording button shows inside Call an API', await until(`!!document.querySelector('.in-right .ip-recbtn')`));
  await click(await pos(`document.querySelector('.in-right .ip-recbtn')`));
  yes('clicking From a recording opens the recording dialog', await until(`!document.getElementById('recDialog').hidden`));
  const { result: recInput } = await send('Runtime.evaluate', { expression: `document.getElementById('recFile')` }, sid);
  const { node: recDomNode } = await send('DOM.describeNode', { objectId: recInput.objectId }, sid);
  await send('DOM.setFileInputFiles', { files: [recPath], backendNodeId: recDomNode.backendNodeId }, sid);
  yes('the recording dialog lists the API call', await until(`document.querySelectorAll('#recList .recrow').length === 1 && document.querySelector('#recList .recrow').textContent.includes('secure-search')`));
  await click(await pos(`document.querySelector('#recList .recrow')`));
  const n3Props = await until(`(() => { const n = InsideView.inside().nodes.find((x) => x.id === 'n3'); return n && n.props.url === '/practice/api/secure-search' ? JSON.stringify(n.props) : null; })()`);
  yes('picking a call fills method, url, headers, and body', !!n3Props && JSON.parse(n3Props).method === 'POST' && JSON.parse(n3Props).headers['x-csrf-token'] === 'tok-123' && JSON.parse(n3Props).body.q === 'maya', String(n3Props));
  const recMeta = await evaluate(`JSON.stringify({ hidden: document.getElementById('recDialog').hidden, name: InsideView.tested('n3')?.json?.items?.[0]?.name, msg: document.getElementById('sbMsg')?.textContent, badge: document.querySelector('.in-right .ip-badge')?.textContent })`);
  yes('...sets the recorded answer for wiring and warns about token headers', (() => { const m = JSON.parse(recMeta); return m.hidden && m.name === 'Maya Chen' && (m.msg || '').includes('x-csrf-token') && (m.badge || '').startsWith('200'); })(), recMeta);

  await click(await pos(`document.querySelector('.in-back')`));
  yes('the back arrow goes out again', await until(`InsideView.isOpen() === null`));
  yes('nothing was thrown on the way', errors.length === 0, errors.join(' | ').slice(0, 400));
} catch (e) {
  console.log(`ERROR ${e.stack || e.message}`);
  fails++;
}
console.log(`--- ${count - fails}/${count} passed`);
finish(fails ? 1 : 0);
