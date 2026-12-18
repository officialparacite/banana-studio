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
  console.log(JSON.stringify(frame));
  await shot('02-inside-open');
  console.log('errors', JSON.stringify(errors));
  yes('nothing was thrown on the way', errors.length === 0, errors.join(' | ').slice(0, 400));
} catch (e) {
  console.log(`ERROR ${e.stack || e.message}`);
  fails++;
}
console.log(`--- ${count - fails}/${count} passed`);
finish(fails ? 1 : 0);
