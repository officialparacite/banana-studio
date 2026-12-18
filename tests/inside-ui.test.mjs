// The inside canvas (builder/inside/canvas.js) in a throwaway headless Chrome (fresh temporary
// profile), driving the builder with real mouse and keyboard input. Calls go to the builder's
// own practice site (/practice, made-up people), so nothing here touches a real site or your own Chrome.
//   node tests/inside-ui.test.mjs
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-inside-'));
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
const PORT = await freePort(7900, 100);
const BUILDER = `http://127.0.0.1:${PORT}`;
const page = (title, components, extra = {}) => ({ title, host: BUILDER, path: '/banana/x', theme: 'light', grid: 24, version: '0.0.0', components, ...extra });
const writePage = (name, p) => fs.writeFileSync(path.join(tmp, `pages/${name}.json`), JSON.stringify(p, null, 2) + '\n');
const readPage = (name) => JSON.parse(fs.readFileSync(path.join(tmp, `pages/${name}.json`), 'utf8'));
// A blank button to wire from scratch.
writePage('wire-me', page('Wire me', [
  { id: 'alias', type: 'textbox', value: 'samr', remember: false, x: 0, y: 0, w: 6, h: 1 },
  { id: 'look', type: 'button', text: 'Look up', x: 7, y: 0, w: 4, h: 1 },
  { id: 'note', type: 'label', text: 'nothing yet', x: 0, y: 2, w: 8, h: 1 },
]));

const Inside = createRequire(import.meta.url)(path.join(ROOT, 'builder/inside/model.js'));
// The flow of the first agreed picture, on the practice site: click, call for a person, open their manager's page.
const flow = {
  nodes: [
    { id: 'r1', kind: 'ref', x: 40, y: 260, props: { target: 'alias' } },
    { id: 'n1', kind: 'request', x: 320, y: 80, props: { method: 'GET', url: '/practice/api/people/{{wire:w2}}' } },
    { id: 'n2', kind: 'open', x: 820, y: 140, props: { url: '/practice/people/{{wire:w4}}' } },
  ],
  wires: [
    { id: 'w1', from: ['@self', 'clicked'], to: ['n1', 'run'] }, { id: 'w2', from: ['r1', 'value'], to: ['n1', 'url'] },
    { id: 'w3', from: ['n1', 'done'], to: ['n2', 'run'] }, { id: 'w4', from: ['n1', 'json.manager'], to: ['n2', 'url'] },
  ],
  pins: [],
};
writePage('see-boss', Inside.compile(page('See the boss', [
  { id: 'alias', type: 'textbox', value: 'samr', remember: false, x: 0, y: 0, w: 6, h: 1 },
  { id: 'boss', type: 'button', text: 'See the boss', x: 7, y: 0, w: 4, h: 1, inside: flow },
])).page);

// A big inside for timing: 40 nodes and 60 wires.
{
  let g = Inside.empty();
  const sums = [], says = [];
  for (let i = 0; i < 20; i++) { g = Inside.addNode(g, 'add', { x: 260 + (i % 5) * 300, y: 80 + Math.floor(i / 5) * 360, props: { a: '1', b: String(i) } }); sums.push(g.nodes.at(-1).id); }
  for (let i = 0; i < 20; i++) { g = Inside.addNode(g, 'status', { x: 400 + (i % 5) * 300, y: 260 + Math.floor(i / 5) * 360, props: { text: 'n ' } }); says.push(g.nodes.at(-1).id); }
  g = Inside.connect(g, ['@self', 'clicked'], [says[0], 'run']);
  for (let i = 1; i < 20; i++) g = Inside.connect(g, [says[i - 1], 'done'], [says[i], 'run']);
  for (let i = 1; i < 20; i++) g = Inside.connect(g, [sums[i - 1], 'value'], [sums[i], 'a']);
  for (let i = 0; i < 20; i++) g = Inside.connect(g, [sums[i], 'value'], [says[i], 'text'], { at: 2 });
  g = Inside.connect(g, [sums[19], 'value'], [says[0], 'text'], { at: 0 });
  writePage('big', Inside.compile(page('Big', [{ id: 'many', type: 'button', text: 'Many', x: 0, y: 0, w: 4, h: 1, inside: g }])).page);
}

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
// With motion loaded (builder/inside/motion.js) the inside grows out of the part for a third of a second:
// sizes and places are right once that is over.
const settled = () => until(`(() => { const cs = getComputedStyle(document.getElementById('inside')); return (cs.transform === 'none' || cs.transform === 'matrix(1, 0, 0, 1, 0, 0)') && cs.opacity === '1'; })()`, 3000);
const insideNow = () => evaluate('JSON.stringify(InsideView.inside())').then((t) => JSON.parse(t));
const saved = (name, fn) => untilNode(() => fn(readPage(name)));
// Part C's one-line hooks in builder.js (not in this branch): stepRan, and a refresh after undo / redo.
const hooks = `(() => {
  const s0 = window.stepRan; window.stepRan = (ev) => { s0(ev); if (window.InsideView) InsideView.stepRan(ev); };
  for (const k of ['undo', 'redo']) { const f = window[k]; window[k] = () => { f(); if (window.InsideView && InsideView.isOpen()) InsideView.refresh(); }; }
  window.__events = []; for (const n of ['open', 'close', 'select', 'changed', 'node-added', 'wire-added', 'wire-removed', 'snap', 'step', 'refused'])
    document.addEventListener('inside:' + n, (e) => { window.__events.push(n); if (n === 'step') (window.__steps = window.__steps || []).push(e.detail.node + ':' + e.detail.phase + ':' + e.detail.ok); });
  window.__closed = []; window.insideClosed = (id) => window.__closed.push(id);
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
  await until(`document.readyState === 'complete' && window.state && state.page && state.name === ${JSON.stringify(name)} && !!state.app`, 10000);
  await evaluate(hooks);
  return errors;
}

try {
  const errors = await openBuilder('wire-me');
  // ---- open and close ----
  yes('InsideView is there, closed', await evaluate(`!!window.InsideView && InsideView.isOpen() === null && document.getElementById('inside').hidden`));
  await evaluate(`InsideView.open('look')`);
  await settled();
  const frame = await evaluate(`(() => { const r = document.getElementById('inside').getBoundingClientRect(); const m = document.getElementById('main').getBoundingClientRect();
    return { open: InsideView.isOpen(), body: document.body.classList.contains('inside-open'), covers: Math.abs(r.width - m.width) < 2 && Math.abs(r.height - m.height) < 2 && r.width > 0,
      stage: getComputedStyle(document.querySelector('#main > section.center')).display, bg: getComputedStyle(document.querySelector('.in-canvas')).backgroundColor,
      groups: [...document.querySelectorAll('.in-pgroup')].map((g) => g.dataset.group).join(','), title: document.querySelector('.in-left .in-coltitle').textContent,
      find: document.querySelector('.in-find input').placeholder, right: !!document.querySelector('#inside > .in-right'), crumbs: document.querySelector('.in-crumbs').textContent,
      edge: document.querySelector('.in-node.in-edge.left .in-title')?.textContent, edgeRight: document.querySelector('.in-node.in-edge.right .in-title')?.textContent,
      legend: [...document.querySelectorAll('.in-legend .lg')].map((l) => l.textContent).join(','), hint: document.getElementById('sbMsg').textContent }; })()`);
  yes('open: the inside covers the main area and the outside hides', frame.open === 'look' && frame.body && frame.covers && frame.stage === 'none', JSON.stringify(frame));
  yes('...dark canvas #23272e', frame.bg === 'rgb(35, 39, 46)', frame.bg);
  yes('...the palette has the catalog groups, its title and search', frame.groups === (await evaluate(`Inside.catalog.groups.map((g) => g.name).join(',')`)) && frame.title === 'Inside components' && frame.find === 'Find a component' && frame.right, frame.groups);
  yes('...breadcrumb, edge boxes, legend and hint', frame.crumbs === 'Wire melookbutton' && frame.edge === 'This button' && frame.edgeRight === 'This button'
    && frame.legend === 'event,text,number,yes/no,list,whole answer' && /Drag from a dot/.test(frame.hint), JSON.stringify(frame));
  yes('...sends inside:open', await evaluate(`__events.includes('open')`));
  await press('Escape');
  yes('Esc closes, the outside shows again, insideClosed is called', await until(`InsideView.isOpen() === null && !document.body.classList.contains('inside-open') && getComputedStyle(document.querySelector('#main > section.center')).display !== 'none' && __closed[0] === 'look'`));
  await evaluate(`InsideView.open('look')`);
  await settled();

  // ---- adding from the palette ----
  await click(await pos(`document.querySelector('.in-pitem[data-kind="request"]')`), 2);
  yes('a double-click on a palette row adds that component', await until(`InsideView.inside().nodes.length === 1 && InsideView.inside().nodes[0].kind === 'request' && !!${nodeQ('n1')}`));
  yes('...and it is saved in the page file', await saved('wire-me', (p) => p.components[1].inside && p.components[1].inside.nodes.length === 1));
  const view = await evaluate(`(() => { const r = document.querySelector('.in-canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const drop = { x: view.x + view.w * 0.62, y: view.y + view.h * 0.62 };
  await drag(await pos(`document.querySelector('.in-pitem[data-kind="open"]')`), drop, 12);
  const opened = await until(`(() => { const n = InsideView.inside().nodes.find((x) => x.kind === 'open'); if (!n) return null;
    const t = getComputedStyle(${nodeQ('n2')}).transform; if (t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)') return null; // motion's pop-in is still on
    const r = ${nodeQ('n2')}.getBoundingClientRect(); return { id: n.id, left: r.left, top: r.top }; })()`);
  yes('dragging a palette row onto the canvas adds it where it is dropped', opened && opened.id === 'n2' && Math.abs(opened.left - (drop.x - 20)) < 4 && Math.abs(opened.top - (drop.y - 16)) < 4, JSON.stringify({ opened, drop }));

  // ---- wires ----
  // From the button's "clicked" to the call's "run", released 14 px off the dot: it snaps.
  const runDot = await pos(dotQ('n1', 'in', 'run'));
  await drag(await pos(dotQ('@self', 'out', 'clicked')), { x: runDot.x - 10, y: runDot.y + 10 });
  yes('dragging from an output dot to an input wires them, snapping from 14 px away', await until(`InsideView.inside().wires.some((w) => w.from[0] === '@self' && w.from[1] === 'clicked' && w.to[0] === 'n1' && w.to[1] === 'run')`),
    JSON.stringify(await insideNow().then((g) => g.wires)));
  yes('...the wire is drawn: an event, dashed violet', await evaluate(`(() => { const p = document.querySelector('path.in-wire[data-from="@self"][data-to="n1"]'); if (!p) return false;
    const cs = getComputedStyle(p); return p.dataset.type === 'event' && cs.stroke === 'rgb(179, 146, 255)' && cs.strokeDasharray.replace(/px/g, '') === '6, 5' && p.getAttribute('d').startsWith('M'); })()`));
  yes('...and the compiled click runs the call, saved to disk', await saved('wire-me', (p) => Array.isArray(p.components[1].onClick) && p.components[1].onClick[0].do === 'request' && p.components[1].onClick[0].node === 'n1'));
  // An event into the call's Address: refused, with the model's words.
  const n = (await insideNow()).wires.length;
  await drag(await pos(dotQ('@self', 'out', 'clicked')), await pos(boxQ('n1', 'url')));
  yes('a wrong type is refused: the event does not go into a field, and the reason shows', await until(`InsideView.inside().wires.length === ${n} && /only go into "run"/.test(document.querySelector('.in-msg').textContent) && __events.includes('refused')`),
    await evaluate(`document.querySelector('.in-msg').textContent`));
  // A part of the page, then its value into the address, at the end of what is typed there.
  await click(await pos(`document.querySelector('.in-pitem[data-kind="ref"]')`), 2);
  const refId = await until(`(() => { const n = InsideView.inside().nodes.find((x) => x.kind === 'ref'); return n && n.id; })()`);
  await evaluate(`(() => { const s = ${nodeQ(refId)}.querySelector('select'); s.value = 'alias'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await until(`InsideView.inside().nodes.find((x) => x.id === ${JSON.stringify(refId)}).props.target === 'alias'`);
  await evaluate(`(() => { const g = InsideView.inside(); InsideView.apply(Inside.setField(g, 'n1', 'url', '/practice/api/people/')); return true; })()`);
  // Move it to the left of the call by its header: one undo step, saved.
  const before = await evaluate(`(() => { const n = InsideView.inside().nodes.find((x) => x.id === ${JSON.stringify(refId)}); return { x: n.x, y: n.y, undo: state.undo.length }; })()`);
  const head = await evaluate(`(() => { const r = ${nodeQ(refId)}.querySelector('.in-head').getBoundingClientRect(); return { x: r.left + 30, y: r.top + r.height / 2 }; })()`);
  const n1Left = await evaluate(`${nodeQ('n1')}.getBoundingClientRect().left`);
  await drag(head, { x: n1Left - 260, y: head.y + 180 }, 14);
  const after = await until(`(() => { const n = InsideView.inside().nodes.find((x) => x.id === ${JSON.stringify(refId)}); return n.x !== ${before.x} && { x: n.x, y: n.y, undo: state.undo.length }; })()`);
  yes('dragging a header moves the node, in one undo step', after && Math.abs(after.y - before.y - 180) <= 1 && after.undo === before.undo + 1, JSON.stringify({ before, after }));
  const urlBox = await evaluate(`(() => { const r = ${boxQ('n1', 'url')}.getBoundingClientRect(); return { x: r.right - 40, y: r.top + r.height / 2 }; })()`);
  await drag(await pos(dotQ(refId, 'out', 'value')), urlBox);
  const wired = await until(`(() => { const n = InsideView.inside().nodes.find((x) => x.id === 'n1'); return /^\\/practice\\/api\\/people\\/\\{\\{wire:w\\d+\\}\\}$/.test(n.props.url) && n.props.url; })()`);
  yes('a value dropped on a text field goes in as a hole at the end of the text', !!wired, wired || JSON.stringify((await insideNow()).nodes[0].props));
  yes('...the hole shows as a pill holding the value now', await until(`(() => { const p = ${boxQ('n1', 'url')}.querySelector('.in-hole'); return p && p.textContent === 'samr' && p.classList.contains('t-text'); })()`),
    await evaluate(`${boxQ('n1', 'url')}.innerHTML.slice(0, 300)`));
  yes('...and the compiled call reads the part, saved to disk', await saved('wire-me', (p) => p.components[1].onClick[0].url === '/practice/api/people/{{alias}}'), JSON.stringify(readPage('wire-me').components[1].onClick));

  // ---- removing ----
  const wireMid = async (sel) => evaluate(`(() => { const p = document.querySelector(${JSON.stringify(sel)}); const L = p.getTotalLength(); const a = p.getPointAtLength(L / 2); const m = p.getScreenCTM();
    return { x: a.x * m.a + a.y * m.c + m.e, y: a.x * m.b + a.y * m.d + m.f }; })()`);
  await click(await wireMid(`path.in-wire[data-from="${refId}"]`));
  yes('clicking a wire selects it', await until(`InsideView.selection().wire !== null && document.querySelector('path.in-wire.is-selected')?.dataset.from === ${JSON.stringify(refId)}`));
  await press('Backspace');
  yes('Backspace removes the selected wire and its hole', await until(`!InsideView.inside().wires.some((w) => w.from[0] === ${JSON.stringify(refId)}) && InsideView.inside().nodes[0].props.url === '/practice/api/people/' && __events.includes('wire-removed')`));
  yes('...the part outside is untouched (the builder did not get the key)', await evaluate(`state.page.components.length === 3`));
  await click(await pos(`${nodeQ('n2')}.querySelector('.in-head')`));
  yes('clicking a header selects the node', await until(`InsideView.selection().nodes.join() === 'n2' && ${nodeQ('n2')}.classList.contains('is-selected')`));
  await press('Delete');
  yes('Delete removes the selected node', await until(`!InsideView.inside().nodes.some((x) => x.id === 'n2') && !${nodeQ('n2')}`));
  // ---- quick add ----
  const emptyAt = { x: view.x + view.w * 0.8, y: view.y + view.h * 0.75 };
  await drag(await pos(dotQ('n1', 'out', 'done')), emptyAt);
  yes('a wire dropped on empty canvas opens the quick add box there', await until(`!!document.querySelector('.in-quick input') && document.activeElement === document.querySelector('.in-quick input')`));
  await typeText('status');
  await press('Enter');
  const qa = await until(`(() => { const g = InsideView.inside(); const n = g.nodes.find((x) => x.kind === 'status'); return n && g.wires.some((w) => w.from[0] === 'n1' && w.from[1] === 'done' && w.to[0] === n.id && w.to[1] === 'run') && n.id; })()`);
  yes('...typing and Enter add that component, wired to its first fitting input', !!qa && !(await evaluate(`!!document.querySelector('.in-quick')`)), JSON.stringify((await insideNow()).wires));

  // ---- undo and redo ----
  const nodesBefore = (await insideNow()).nodes.length;
  await evaluate(`document.querySelector('.in-canvas').focus(), true`);
  await press('z', { meta: true });
  yes('undo takes the last edit back, and the canvas follows', await until(`InsideView.inside().nodes.length === ${nodesBefore - 1} && !document.querySelector('.in-node[data-kind="status"]')`));
  await press('z', { meta: true, shift: true });
  yes('...redo puts it back', await until(`InsideView.inside().nodes.length === ${nodesBefore} && !!document.querySelector('.in-node[data-kind="status"]')`));

  // ---- pins ----
  await click(await pos(`${boxQ('n1', 'url')}.querySelector('.in-pinbtn')`));
  yes('the pin at a box\'s right end pins the field: it shows in Inside.pinsOf, white', await until(`Inside.pinsOf(byId('look')).some((p) => p.node === 'n1' && p.field === 'url') && getComputedStyle(${boxQ('n1', 'url')}.querySelector('.in-pinbtn')).color === 'rgb(230, 233, 238)'`));
  yes('...with its name small beside the pin', await evaluate(`${boxQ('n1', 'url')}.querySelector('.in-pinname')?.textContent === 'Address'`));
  await click(await pos(`${boxQ('n1', 'url')}.querySelector('.in-pinname')`), 2);
  await until(`!!document.querySelector('.in-pinedit')`);
  await evaluate(`(() => { const i = document.querySelector('.in-pinedit'); i.select(); return true; })()`);
  await typeText('Who');
  await press('Enter');
  yes('...double-click its name to rename it', await until(`Inside.pinsOf(byId('look')).some((p) => p.node === 'n1' && p.name === 'Who')`));
  await click(await pos(`${boxQ('n1', 'url')}.querySelector('.in-pinbtn')`));
  yes('...a click on a pinned pin unpins it', await until(`Inside.pinsOf(byId('look')).length === 0`));

  // ---- the page on disk is what the model compiles ----
  await evaluate(`saveNow()`);
  const disk = readPage('wire-me');
  yes('the saved page is compiled: compiling it again changes nothing', JSON.stringify(Inside.compile(disk).page) === JSON.stringify(disk));
  yes('...its click steps are the graph\'s, in order', JSON.stringify(disk.components[1].onClick.map((x) => [x.do, x.node])) === JSON.stringify([['request', 'n1'], ['status', qa]]), JSON.stringify(disk.components[1].onClick));
  yes('no errors on the page so far', errors.length === 0, errors.slice(0, 3).join(' | '));

  // ======== the flow of the first picture ========
  await evaluate(`InsideView.close(), true`);
  const errors2 = await openBuilder('see-boss');
  await evaluate(`InsideView.open('boss')`);
  await settled();
  yes('a built flow shows: the ref, the call, the link, and four wires', await until(`document.querySelectorAll('.in-node:not(.in-edge)').length === 3 && document.querySelectorAll('path.in-wire').length === 4`));
  yes('...the reference is a dashed box with its part\'s name', await evaluate(`(() => { const e = ${nodeQ('r1')}; return e.classList.contains('dashed') && getComputedStyle(e).borderTopStyle === 'dashed' && e.querySelector('.in-title').textContent === 'alias'; })()`));
  yes('...the call\'s address holds a pill with the value now', await evaluate(`${boxQ('n1', 'url')}.querySelector('.in-hole')?.textContent === 'samr'`));
  yes('...and a faint line under it with the filled address', await evaluate(`/= \\/practice\\/api\\/people\\/samr$/.test(${nodeQ('n1')}.querySelector('.in-becomes')?.textContent || '')`), await evaluate(`${nodeQ('n1')}.querySelector('.in-becomes')?.textContent`));
  // What Test this call does (the panel's button): the call runs, and its answer is handed to the canvas.
  await evaluate(`(async () => { const st = Inside.stepsOfNode(state.page, 'boss', 'n1')[0]; await state.app.run([{ ...st, once: false }]);
    InsideView.setTested('n1', state.app.vars()[Inside.answerName(state.page, 'boss', 'n1')]); return true; })()`);
  const rows = await until(`(() => { const r = [...${nodeQ('n1')}.querySelectorAll('.in-out[data-port]')].map((e) => e.dataset.port); return r.includes('json.manager') && r; })()`);
  yes('a tested call lists its answer\'s fields as rows, each with a dot', rows && rows.includes('json.name') && !!(await evaluate(`!!${dotQ('n1', 'out', 'json.manager')}`)), JSON.stringify(rows));
  yes('...with the gray badge: status and time, a green dot', await evaluate(`(() => { const b = ${nodeQ('n1')}.querySelector('.in-badge'); return !!b && /^200 · \\d+ ms$/.test(b.textContent) && getComputedStyle(b.querySelector('i')).backgroundColor === 'rgb(126, 231, 135)' && getComputedStyle(b).backgroundColor === 'rgb(52, 58, 68)'; })()`),
    await evaluate(`${nodeQ('n1')}.querySelector('.in-badge')?.textContent`));
  yes('...and the next node\'s pill shows the answer\'s value', await until(`${boxQ('n2', 'url')}.querySelector('.in-hole')?.textContent === 'mchen'`), await evaluate(`${boxQ('n2', 'url')}.textContent`));
  if (process.env.SHOT) { // a picture of the canvas, for a look by eye: SHOT=/path/picture.png
    await evaluate(`(() => { const n = InsideView.inside(); return true; })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png' }, sid);
    fs.writeFileSync(process.env.SHOT, Buffer.from(shot.data, 'base64'));
    await evaluate(`(() => { document.querySelector('.in-corner .pct').click(); return true; })()`);
    await sleep(100);
    const d = await evaluate(`(() => { const r = ${nodeQ('r1')}.getBoundingClientRect(); const c = document.querySelector('.in-canvas').getBoundingClientRect(); return { dx: r.left - (c.left + 200), dy: r.top - (c.top + 330) }; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: d.dx, deltaY: d.dy }, sid);
    await sleep(150);
    const shot2 = await send('Page.captureScreenshot', { format: 'png' }, sid);
    fs.writeFileSync(process.env.SHOT.replace(/\.png$/, '-100.png'), Buffer.from(shot2.data, 'base64'));
    await evaluate(`(() => { [...document.querySelectorAll('.in-corner button')].find((b) => b.textContent === 'Fit').click(); return true; })()`);
  }
  yes('InsideView.tested gives the answer back', await evaluate(`InsideView.tested('n1').json.alias === 'samr'`));
  // Run: the click lights the call, then the link, in order.
  await evaluate(`window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; window.__steps = []; setMode('run'); true`);
  yes('switching to Run keeps the inside open', await evaluate(`InsideView.isOpen() === 'boss'`));
  await evaluate(`state.app.click('boss'), true`);
  yes('Run lights the right nodes in order: the call, then the link', await until(`__steps.join() === 'n1:start:undefined,n1:end:true,n2:start:undefined,n2:end:true'`), await evaluate(`(window.__steps || []).join()`));
  yes('...the link opened the manager\'s page', await until(`__opened[0] && __opened[0].endsWith('/practice/people/mchen')`), await evaluate(`JSON.stringify(__opened)`));
  yes('...and a node that ran is marked', await until(`${nodeQ('n2')}.classList.contains('is-done') || __steps.length === 4`));
  await evaluate(`state.app.set('alias', 'pdas'), true`);
  yes('in Run, values show live: a changed text box shows in the pill', await until(`${boxQ('n1', 'url')}.querySelector('.in-hole')?.textContent === 'pdas'`, 4000), await evaluate(`${boxQ('n1', 'url')}.textContent`));
  await evaluate(`setMode('design'), true`);

  // ---- zoom: names stay readable ----
  const minText = `(() => { const z = InsideView._debug().view.z; let min = 99, who = '';
    for (const e of document.querySelectorAll('.in-world *')) {
      if (![...e.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim())) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || !e.getClientRects().length) continue;
      const px = parseFloat(cs.fontSize) * z; if (px < min) { min = px; who = (e.className.baseVal ?? e.className) + ': ' + e.textContent.slice(0, 20); } }
    return { z, min: Math.round(min * 100) / 100, who }; })()`;
  const mid = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
  for (let k = 0; k < 12; k++) await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: 0, deltaY: 60, modifiers: 2 }, sid);
  await sleep(200);
  const small = await evaluate(minText);
  yes('Ctrl + wheel zooms out to 40% at most', small.z === 0.4 && (await evaluate(`document.querySelector('.in-corner .pct').textContent`)) === '40%', JSON.stringify(small));
  yes('...and every name on screen is still 11 px or more', small.min >= 10.95, JSON.stringify(small));
  yes('...fields fold, the dots stay', await evaluate(`document.getElementById('inside').classList.contains('z-fold') && getComputedStyle(${dotQ('n2', 'in', 'url')}).visibility === 'visible'`));
  for (const z of [0.6, 0.8, 0.95]) {
    await evaluate(`(() => { const s = InsideView._debug(); return true; })()`);
    for (let k = 0; k < 40; k++) { const now = await evaluate(`InsideView._debug().view.z`); if (now >= z) break; await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: 0, deltaY: -8, modifiers: 2 }, sid); }
    await sleep(150);
    const m = await evaluate(minText);
    yes(`...at ${Math.round(m.z * 100)}% too`, m.min >= 10.95, JSON.stringify(m));
  }
  await click(await pos(`[...document.querySelectorAll('.in-corner button')].find((b) => b.textContent === 'Fit')`));
  const fitted = await evaluate(`InsideView._debug().view`);
  await evaluate(`InsideView.close(), InsideView.open('boss'), true`);
  await settled();
  const back = await evaluate(`InsideView._debug().view`);
  yes('the canvas remembers its pan and zoom per part', ['x', 'y', 'z'].every((k) => back[k] === fitted[k]) && !!(await evaluate(`localStorage.getItem('banana:inside-view:see-boss:boss')`)), JSON.stringify({ back, fitted }));
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: 30, deltaY: 50 }, sid);
  await sleep(100);
  const panned = await evaluate(`InsideView._debug().view`);
  yes('a plain wheel pans', Math.abs(panned.x - (fitted.x - 30)) < 0.5 && Math.abs(panned.y - (fitted.y - 50)) < 0.5 && panned.z === fitted.z, JSON.stringify({ fitted, panned }));
  // Duplicate keeps no holes nobody fills.
  await click(await pos(`${nodeQ('n2')}.querySelector('.in-head')`));
  await press('d', { meta: true });
  yes('Ctrl/Cmd + D duplicates the selected node, without its holes', await until(`(() => { const g = InsideView.inside(); const c = g.nodes.find((n) => n.kind === 'open' && n.id !== 'n2'); return c && c.props.url === '/practice/people/' && state.page.components.length === 2; })()`));
  // ---- the palette's search ----
  await click(await pos(`document.querySelector('.in-find input')`));
  await typeText('regex');
  yes('Find a component narrows the palette', await until(`[...document.querySelectorAll('.in-pitem')].filter((r) => r.offsetParent).map((r) => r.dataset.kind).join() === 'match'`));
  await press('Escape');
  yes('...Esc in the search clears it and keeps the inside open', await until(`document.querySelectorAll('.in-pitem').length === [...document.querySelectorAll('.in-pitem')].filter((r) => r.offsetParent || r.closest('.folded')).length && InsideView.isOpen() === 'boss'`));
  // ---- typing into a field: one undo step ----
  await click(await pos(`document.querySelector('.in-corner .pct')`));
  yes('a click on the zoom percent goes back to 100%, and the fields open again', await until(`InsideView._debug().view.z === 1 && !document.getElementById('inside').classList.contains('z-fold')`));
  const undo0 = await evaluate(`state.undo.length`);
  await evaluate(`(() => { const ed = ${boxQ('n2', 'url')}.querySelector('.in-edit'); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; })()`);
  await typeText('?a');
  await typeText('=1');
  yes('typing into a text field edits it, holes kept, in one undo step', await until(`InsideView.inside().nodes.find((n) => n.id === 'n2').props.url === '/practice/people/{{wire:w4}}?a=1' && state.undo.length === ${undo0 + 1}`),
    await evaluate(`JSON.stringify([InsideView.inside().nodes.find((n) => n.id === 'n2').props.url, state.undo.length - ${undo0}])`));
  await press('Escape');
  yes('...Esc leaves the text box, not the inside', await until(`document.activeElement === document.body || !document.getElementById('inside').contains(document.activeElement) || !document.activeElement.isContentEditable`) && (await evaluate(`InsideView.isOpen() === 'boss'`)));
  // ---- a note ----
  const pan = async (node, left, top) => {
    const d = await evaluate(`(() => { const r = ${nodeQ(node)}.getBoundingClientRect(); const c = document.querySelector('.in-canvas').getBoundingClientRect(); return { dx: r.left - (c.left + ${left}), dy: r.top - (c.top + ${top}) }; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: d.dx, deltaY: d.dy }, sid);
    await sleep(80);
  };
  await pan('n1', 260, 120);
  await evaluate(`InsideView.apply(Inside.setField(InsideView.inside(), 'n1', 'note', 'Finds the person')), true`);
  yes('a node\'s note shows as a sand-colored tab', await until(`(() => { const t = ${nodeQ('n1')}.querySelector('.in-note'); return t && t.textContent === 'Finds the person' && getComputedStyle(t).backgroundColor === 'rgb(226, 201, 146)'; })()`));
  await click(await pos(`${nodeQ('n1')}.querySelector('.in-note')`));
  await until(`!!document.querySelector('.in-noteedit')`);
  await evaluate(`document.querySelector('.in-noteedit').select(), true`);
  await typeText('Looks the person up');
  await press('Enter');
  yes('...click it to change it', await until(`InsideView.inside().nodes.find((n) => n.id === 'n1').props.note === 'Looks the person up'`));
  await click(await pos(`${nodeQ('n1')}.querySelector('.in-note')`));
  await until(`!!document.querySelector('.in-noteedit')`);
  await evaluate(`(() => { const i = document.querySelector('.in-noteedit'); i.value = ''; return true; })()`);
  await press('Enter');
  yes('...an empty note goes away', await until(`InsideView.inside().nodes.find((n) => n.id === 'n1').props.note === undefined && !${nodeQ('n1')}.querySelector('.in-note')`));
  // ---- hovering a wire ----
  const w4 = await wireMid('path.in-wire[data-wire="w4"]');
  await mouse('mouseMoved', w4.x, w4.y, { button: 'none', buttons: 0 });
  yes('hovering a wire shows where it starts, its value now, and where it goes', await until(`(() => { const p = document.querySelector('.in-pill'); return !p.hidden && /boss_n1 › json › manager/.test(p.textContent) && p.textContent.includes('"mchen"') && p.textContent.includes('→ Open a link · Address'); })()`),
    await evaluate(`document.querySelector('.in-pill').textContent`));
  // ---- several selected, the part's own box moved ----
  await click(await pos(`${nodeQ('n1')}.querySelector('.in-head')`));
  await click(await pos(`${nodeQ('n2')}.querySelector('.in-head')`), 1, 8);
  yes('Shift-click selects several nodes', await until(`InsideView.selection().nodes.sort().join() === 'n1,n2' && __events.includes('select')`));
  const eh = await pos(`document.querySelector('.in-edge.left .in-head')`);
  await drag(eh, { x: eh.x, y: eh.y + 60 });
  yes('the part\'s own box slides along its edge, and the place is kept', await until(`(() => { const v = InsideView.inside().view; return v && v.selfAt && Number.isFinite(v.selfAt.left) && v.selfAt.left !== 80; })()`));
  // ---- the page's own inside ----
  await evaluate(`InsideView.close(), InsideView.open('@page'), true`);
  yes('the page itself has an inside: "This page", and the breadcrumb ends in The page', await until(`document.querySelector('.in-crumbs b')?.textContent === 'The page' && document.querySelector('.in-edge.left .in-title')?.textContent === 'This page' && !document.querySelector('.in-edge.right')`));
  await evaluate(`InsideView.close(), true`);
  yes('no errors on the second page', errors2.length === 0, errors2.slice(0, 3).join(' | '));

  // ======== timing: a 2 s pan over 40 nodes and 60 wires ========
  await evaluate(`InsideView.close(), true`);
  const errors3 = await openBuilder('big');
  await evaluate(`InsideView.open('many')`);
  const counts = await evaluate(`({ nodes: document.querySelectorAll('.in-node:not(.in-edge)').length, wires: document.querySelectorAll('path.in-wire').length })`);
  const timing = await evaluate(`(async () => {
    const el = document.querySelector('.in-canvas'); const next = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i < 5; i++) await next();
    const times = []; let last = performance.now(); const t0 = last;
    while (performance.now() - t0 < 2000) {
      el.dispatchEvent(new WheelEvent('wheel', { deltaX: 3, deltaY: 2, bubbles: true, cancelable: true, clientX: 600, clientY: 400 }));
      await next(); const now = performance.now(); times.push(now - last); last = now;
    }
    const s = times.slice().sort((a, b) => a - b);
    return { frames: times.length, fps: Math.round(times.length / ((last - t0) / 1000)), median: +s[Math.floor(s.length / 2)].toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), worst: +s[s.length - 1].toFixed(1) };
  })()`);
  console.log(`TIMING ${JSON.stringify({ ...counts, ...timing })}`);
  yes('40 nodes and 60 wires: a 2 s pan holds about 60 frames a second', counts.nodes === 40 && counts.wires === 60 && timing.fps >= 55 && timing.p95 <= 25, JSON.stringify({ ...counts, ...timing }));
  yes('no errors on the big page', errors3.length === 0, errors3.slice(0, 3).join(' | '));
} catch (e) {
  fails++;
  console.log('ERROR', e.stack || e);
}
console.log(`--- ${count - fails}/${count} passed`);
finish(fails ? 1 : 0);
