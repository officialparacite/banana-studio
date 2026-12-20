// The inside's right panel (builder/inside/panel.js) in a throwaway headless Chrome, on the
// builder's own page from a temporary copy of the project. The canvas isn't needed: a small
// stand-in for window.InsideView works over a real inside from the model and sends the
// canvas's events. Calls go to this test server's practice site only.
//   node tests/inside-panel.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const Inside = createRequire(import.meta.url)(path.join(ROOT, 'builder/inside/model.js'));
// Chrome or Chromium, wherever this system keeps it (set CHROME to use another one).
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].find((p) => fs.existsSync(p)) || 'google-chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-panel-'));
let chrome, server;
let fails = 0, count = 0;
const yes = (name, cond, detail = '') => { count++; if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const guard = setTimeout(() => { console.log('GLOBAL TIMEOUT'); finish(1); }, 120000);
function finish(code) {
  clearTimeout(guard);
  try { chrome?.kill('SIGKILL'); } catch (e) { /* gone */ }
  try { server?.kill('SIGTERM'); } catch (e) { /* gone */ }
  setTimeout(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); }, 300);
}

// ---------- a throwaway copy of the project on a free port ----------
const freePort = async (from, span) => {
  for (let n = 0; n < 200; n++) {
    const port = from + Math.floor(Math.random() * span);
    if (await new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); })) return port;
  }
  throw new Error(`no free port from ${from} to ${from + span - 1} for the test server`);
};
const PORT = await freePort(7900, 90);
const BUILDER = `http://127.0.0.1:${PORT}`;
for (const d of ['lib', 'runtime', 'builder', 'bridge']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(tmp, 'server.js'));
fs.mkdirSync(path.join(tmp, 'pages'));

// The page: a text box, a button with an inside, a label. Inside the button: the text box's
// value goes into a call's address, the answer's name goes into the label; a Script; and an
// Open a link with nothing filled in and nothing running it (two problems to list).
let inside = Inside.empty();
inside = Inside.addNode(inside, 'ref', { id: 'r1', x: 40, y: 200, props: { target: 'alias' } });
inside = Inside.addNode(inside, 'request', { id: 'n1', x: 320, y: 80, props: { url: '/practice/api/people/' } });
inside = Inside.addNode(inside, 'set', { id: 'n2', x: 760, y: 140, props: { target: 'who' } });
inside = Inside.addNode(inside, 'open', { id: 'n3', x: 760, y: 320 });
inside = Inside.addNode(inside, 'code', { id: 'n4', x: 320, y: 320, props: { code: 'return 1;' } });
inside = Inside.connect(inside, ['@self', 'clicked'], ['n1', 'run'], { id: 'w1' });
inside = Inside.connect(inside, ['r1', 'value'], ['n1', 'url'], { id: 'w2', at: '/practice/api/people/'.length });
inside = Inside.connect(inside, ['n1', 'done'], ['n2', 'run'], { id: 'w3' });
inside = Inside.connect(inside, ['n1', 'json.name'], ['n2', 'value'], { id: 'w4' });
inside = Inside.connect(inside, ['n2', 'done'], ['n4', 'run'], { id: 'w5' });
// A Copy whose "Or a path" is filled by a wire, a call to another site, and a call with no address.
inside = Inside.addNode(inside, 'copy', { id: 'n5', x: 760, y: 480 });
inside = Inside.connect(inside, ['n1', 'json.name'], ['n5', 'from'], { id: 'w6' });
inside = Inside.addNode(inside, 'request', { id: 'n6', x: 320, y: 480, props: { url: 'https://api.example.com/people' } });
inside = Inside.addNode(inside, 'request', { id: 'n7', x: 320, y: 620 });
const plain = {
  title: 'Panel page', host: BUILDER, path: '/banana/panel', theme: 'light', grid: 24, version: '0.0.0',
  components: [
    { id: 'alias', type: 'textbox', remember: false, x: 0, y: 0, w: 6, h: 1 },
    { id: 'button1', type: 'button', text: 'Look up', x: 0, y: 2, w: 6, h: 2 },
    { id: 'who', type: 'label', text: '', x: 0, y: 5, w: 8, h: 1 },
  ],
};
const testPage = Inside.compile(Inside.setInside(plain, 'button1', inside)).page;
fs.writeFileSync(path.join(tmp, 'pages/panel-page.json'), JSON.stringify(testPage, null, 2) + '\n');

server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, BANANA_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', (c) => { serverOut += c; });
server.stderr.on('data', (c) => { serverOut += c; });
for (let i = 0; i < 50 && !serverOut.includes('builder:'); i++) await sleep(100);
if (!serverOut.includes(`builder: http://127.0.0.1:${PORT}`)) {
  console.log(`ERROR the test's own server did not start on port ${PORT}: ${serverOut.trim()}`);
  clearTimeout(guard);
  server.kill('SIGTERM');
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}

// ---------- Chrome over a DevTools pipe ----------
chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${tmp}/profile`, '--no-first-run', '--no-default-browser-check',
  '--use-mock-keychain', '--disable-background-networking', '--disable-component-update', '--window-size=1500,1000',
  '--no-sandbox', '--disable-gpu', 'about:blank', // Chrome's own sandbox can't start inside the agent's sandbox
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
const evaluate = async (sid, expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sid);
  if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result.value;
};
const until = async (sid, expr, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const v = await evaluate(sid, expr); if (v) return v; } catch (e) { /* page changing */ }
    await sleep(100);
  }
  return false;
};
// The middle of an element (scrolled into view first), from an expression that finds it.
const pos = async (sid, expr) => {
  const p = await evaluate(sid, `(() => { const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error(`nothing on the page for: ${expr.slice(0, 160)}`);
  return p;
};
const mouse = (sid, type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra }, sid);
async function click(sid, expr) {
  const p = await pos(sid, expr);
  await mouse(sid, 'mouseMoved', p.x, p.y, { button: 'none', buttons: 0 });
  await mouse(sid, 'mousePressed', p.x, p.y);
  await mouse(sid, 'mouseReleased', p.x, p.y);
}
const typeText = (sid, text) => send('Input.insertText', { text }, sid);
const pressTab = async (sid) => {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sid);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sid);
};
async function openTab(url) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];
  listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  for (const d of ['Page', 'Runtime']) await send(`${d}.enable`, {}, sessionId);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId); // focus works as in a front window
  await send('Page.navigate', { url }, sessionId);
  await until(sessionId, 'location.href !== "about:blank" && document.readyState === "complete"', 10000);
  return { sid: sessionId, errors };
}

// ---------- the stand-in for the canvas ----------
// Exactly the functions the panel may use, over the page the builder holds. apply() writes the
// compiled page back in place (the real canvas goes through the builder's change()).
const STANDIN = `(() => {
  const main = document.getElementById('main');
  let box = document.getElementById('inside');
  if (!box) { box = document.createElement('div'); box.id = 'inside'; main.append(box); }
  box.hidden = false;
  box.style.cssText = 'position: fixed; right: 0; top: 50px; bottom: 30px; width: 340px; z-index: 500;';
  box.innerHTML = '<div class="in-right" style="height: 100%"></div>';
  let owner = null, sel = { nodes: [], wire: null };
  const fire = (name, detail) => box.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  window.__applied = [];
  window.InsideView = {
    open(id) { owner = id; sel = { nodes: [], wire: null }; fire('inside:open', { owner: id, fromRect: null }); },
    close() { const was = owner; owner = null; fire('inside:close', { owner: was }); },
    isOpen: () => owner,
    owner: () => owner,
    inside: () => Inside.insideOf(owner === '@page' ? state.page : byId(owner)),
    apply(next, key) {
      window.__applied.push({ key, inside: JSON.parse(JSON.stringify(next)) });
      const done = Inside.compile(Inside.setInside(state.page, owner, next)).page;
      Object.keys(state.page).forEach((k) => delete state.page[k]);
      Object.assign(state.page, done);
      fire('inside:changed', { owner });
    },
    selection: () => sel,
    select(id) { sel = { nodes: id ? [id] : [], wire: null }; fire('inside:select', sel); },
    tested: (node) => state.tests.get('inside:' + owner + ':' + node) || null,
    setTested(node, answer) { state.tests.set('inside:' + owner + ':' + node, answer); fire('inside:changed', { owner }); },
    stepRan() {}, refresh() {},
  };
  window.__selectWire = (id) => { sel = { nodes: [], wire: id }; fire('inside:select', sel); };
})()`;

try {
  const tab = await openTab(`${BUILDER}/#panel-page`);
  const sid = tab.sid;
  await send('Page.bringToFront', {}, sid);
  const loaded = await until(sid, `typeof state !== 'undefined' && state.page && state.page.title === 'Panel page' && !!state.app`);
  yes('the builder opens the test page and the panel script is loaded', loaded && await evaluate(sid, `typeof window.InsidePanel === 'object' && typeof InsidePanel.draw === 'function' && typeof InsidePanel.init === 'function'`));
  const R = `document.querySelector('#inside .in-right')`;
  const P = (sel) => `${R}.querySelector(${JSON.stringify(sel)})`;
  const text = (sel) => evaluate(sid, `(${P(sel)} || { textContent: null }).textContent`);
  const lastApplied = () => evaluate(sid, `window.__applied[window.__applied.length - 1] || null`);
  const nodeIn = (ins, id) => ins.nodes.find((n) => n.id === id);
  // PANEL_SHOTS=<folder> keeps pictures of the panel, for a look by eye.
  const shot = async (name) => {
    if (!process.env.PANEL_SHOTS) return;
    const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 1160, y: 50, width: 340, height: 920, scale: 1 } }, sid);
    fs.mkdirSync(process.env.PANEL_SHOTS, { recursive: true });
    fs.writeFileSync(path.join(process.env.PANEL_SHOTS, `panel-${name}.png`), Buffer.from(r.data, 'base64'));
  };

  // ---- without the canvas ----
  // The real canvas is loaded in the builder: it is set aside for this check, and put back after it.
  const alone = await evaluate(sid, `(() => { const real = window.InsideView; delete window.InsideView; const box = document.createElement('div'); box.id = 'inside'; box.innerHTML = '<div class="in-right"></div>'; document.getElementById('main').append(box);
    box.dispatchEvent(new CustomEvent('inside:open', { bubbles: true, detail: { owner: 'button1' } }));
    box.dispatchEvent(new CustomEvent('inside:select', { bubbles: true, detail: { nodes: ['n1'], wire: null } }));
    InsidePanel.draw();
    const kids = box.querySelector('.in-right').childNodes.length; box.remove(); const out = { kids, view: typeof window.InsideView }; if (real) window.InsideView = real; return out; })()`);
  yes('without InsideView the panel draws nothing and throws nothing', alone.view === 'undefined' && alone.kids === 0 && tab.errors.length === 0, JSON.stringify(alone) + ' ' + tab.errors.join(' | ').slice(0, 200));

  // ---- nothing selected ----
  await evaluate(sid, STANDIN);
  await evaluate(sid, `InsideView.open('button1')`);
  yes('opening shows the tabs Details and Help', await evaluate(sid, `[...${R}.querySelectorAll('.ip-tab')].map((b) => b.textContent).join('|')`) === 'Details|Help');
  yes('nothing selected: the owner\'s name and type', await text('.ip-title') === 'button1' && await text('.ip-tag') === 'This button', `${await text('.ip-title')} / ${await text('.ip-tag')}`);
  const wanted = Inside.problems(testPage).filter((p) => p.part === 'button1');
  const shownProblems = await evaluate(sid, `[...${R}.querySelectorAll('.ip-problem')].map((b) => b.textContent)`);
  yes('...its problems, as the model words them', wanted.length >= 2 && JSON.stringify(shownProblems) === JSON.stringify(wanted.map((p) => p.text)), JSON.stringify(shownProblems));
  const fits = await evaluate(sid, `[...${R}.querySelectorAll('.ip-problem')].every((b) => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= ${R}.getBoundingClientRect().right)`);
  yes('...each whole sentence readable inside the panel (long ones wrap)', fits);
  yes('...and a short how-to list', await evaluate(sid, `${R}.querySelectorAll('.ip-how li').length`) >= 4);
  await shot('nothing-selected');
  await click(sid, P('.ip-problem[data-node="n3"]'));
  yes('a click on a problem selects its node, and the panel shows it', await evaluate(sid, `InsideView.selection().nodes.join()`) === 'n3' && await text('.ip-title') === 'Open a link', await text('.ip-title'));

  // ---- one node: Call an API ----
  await evaluate(sid, `InsideView.select('n1')`);
  yes('a selected Call an API shows its name, group and plain line', await text('.ip-title') === 'Call an API' && await text('.ip-tag') === 'Calls' && await text('.ip-about') === Inside.kindOf('request').about, await text('.ip-about'));
  const moreFields = await evaluate(sid, `[...${R}.querySelectorAll('.ip-more [data-field]')].map((e) => e.dataset.field).join()`);
  yes('More options holds the rarely used fields only (not the address)', (await text('.ip-more .ip-h')).endsWith('More options') && moreFields === 'method,headers,body,as,once,continueOnError', moreFields);

  await click(sid, P('.ip-more .ip-h'));
  const folded = await evaluate(sid, `${R}.querySelectorAll('.ip-more [data-field]').length`);
  await click(sid, P('.ip-more .ip-h'));
  yes('a click on More options folds it, and another opens it again', folded === 0 && await evaluate(sid, `${R}.querySelectorAll('.ip-more [data-field]').length`) === 6, String(folded));

  // ---- editing ----
  await click(sid, P('.ip-more input[data-field="as"]'));
  await typeText(sid, 'person');
  let got = await lastApplied();
  yes('typing in a field reaches InsideView.apply with the new inside and the merge key', got && got.key === 'field:n1:as' && nodeIn(got.inside, 'n1').props.as === 'person', JSON.stringify(got && [got.key, nodeIn(got.inside, 'n1').props]));
  yes('...and the box keeps the caret through the redraw', await evaluate(sid, `document.activeElement.dataset.field === 'as' && document.activeElement.value === 'person' && document.activeElement.selectionStart === 6`));
  await evaluate(sid, `(() => { const s = ${P('.ip-more select[data-field="method"]')}; s.value = 'POST'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  got = await lastApplied();
  yes('a choice is kept', got.key === 'field:n1:method' && nodeIn(got.inside, 'n1').props.method === 'POST');
  await evaluate(sid, `(() => { const t = ${P('.ip-more textarea[data-field="headers"]')}; t.value = 'Accept: application/json\\nX-Test: 1'; t.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  got = await lastApplied();
  yes('headers typed as "Name: value" lines are kept as named texts', JSON.stringify(nodeIn(got.inside, 'n1').props.headers) === JSON.stringify({ Accept: 'application/json', 'X-Test': '1' }), JSON.stringify(nodeIn(got.inside, 'n1').props.headers));
  await click(sid, P('.ip-more input[data-field="once"]'));
  got = await lastApplied();
  yes('a tick box is kept as true, and taken out when cleared', got.key === 'field:n1:once' && nodeIn(got.inside, 'n1').props.once === true);
  await click(sid, P('.ip-more input[data-field="once"]'));
  got = await lastApplied();
  const cleared = !('once' in nodeIn(got.inside, 'n1').props);
  await evaluate(sid, `(() => { const s = ${P('.ip-more select[data-field="method"]')}; s.value = 'GET'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  yes('...cleared again', cleared);
  await click(sid, P('textarea.ip-note'));
  await typeText(sid, 'Finds the person');
  got = await lastApplied();
  yes('the note is editable', got.key === 'field:n1:note' && nodeIn(got.inside, 'n1').props.note === 'Finds the person');

  // ---- Test this call ----
  yes('From a recording shows when recordingDialog exists, and is omitted cleanly when absent', await evaluate(sid, `(() => {
    const withRec = !!${P('.ip-testbtn')} && !!${P('.ip-recbtn')};
    const real = window.recordingDialog;
    window.recordingDialog = undefined;
    InsidePanel.draw();
    const withoutRec = !!${P('.ip-testbtn')} && !${P('.ip-recbtn')};
    window.recordingDialog = real;
    InsidePanel.draw();
    return withRec && withoutRec;
  })()`));
  yes('an empty wired value gets a small box for a test value', await evaluate(sid, `${R}.querySelectorAll('.ip-test .ip-testvalue').length`) === 1 && await evaluate(sid, `${P('.ip-test .ip-testvalue')}.dataset.testValue`) === 'alias');
  // ---- a call that fails ----
  await click(sid, P('.ip-test .ip-testvalue'));
  await typeText(sid, 'nobody-here');
  await click(sid, P('.ip-testbtn'));
  await until(sid, `(${P('.ip-badge')} || { textContent: '' }).textContent.startsWith('404')`);
  const badLook = await evaluate(sid, `(() => { const b = ${P('.ip-badge')}; const d = b.querySelector('.ip-dot'); return { text: b.textContent, bad: d.classList.contains('bad'), dot: getComputedStyle(d).backgroundColor, ok: state.tests.get('inside:button1:n1').ok }; })()`);
  yes('a call that fails shows the red dot', /^404 · \d+ ms$/.test(badLook.text) && badLook.bad && badLook.dot === 'rgb(255, 107, 107)' && badLook.ok === false, JSON.stringify(badLook));

  // ---- a call that works ----
  await evaluate(sid, `(() => { const i = ${P('.ip-test .ip-testvalue')}; i.focus(); i.select(); })()`);
  await typeText(sid, 'mchen');
  yes('...and the line under it shows what will be sent', await text('.ip-sends') === 'GET /practice/api/people/mchen', await text('.ip-sends'));
  await click(sid, P('.ip-testbtn'));
  await until(sid, `(${P('.ip-badge')} || { textContent: '' }).textContent.startsWith('200')`);
  const stored = await evaluate(sid, `(() => { const t = state.tests.get('inside:button1:n1'); return t ? { status: t.status, ok: t.ok, ms: typeof t.ms, alias: t.json && t.json.alias, name: t.json && t.json.name, text: typeof t.text } : null; })()`);
  yes('Test this call asks the practice site and stores the answer through setTested', stored && stored.status === 200 && stored.ok === true && stored.ms === 'number' && stored.name === 'Maya Chen' && stored.text === 'string', JSON.stringify(stored));
  const badgeLook = await evaluate(sid, `(() => { const b = ${P('.ip-badge')}; const d = b.querySelector('.ip-dot'); return { text: b.textContent, dot: getComputedStyle(d).backgroundColor, bg: getComputedStyle(b).backgroundColor, color: getComputedStyle(b).color }; })()`);
  yes('...with a gray badge like "200 · 12 ms" and a small green dot', /^200 · \d+ ms$/.test(badgeLook.text) && badgeLook.dot === 'rgb(126, 231, 135)' && badgeLook.bg === 'rgb(42, 47, 56)' && badgeLook.color === 'rgb(201, 209, 217)', JSON.stringify(badgeLook));

  // ---- Last run ----
  const lastIn = await text('.ip-last .ip-io[data-input="url"] .ip-value');
  const lastOut = await text('.ip-last .ip-io[data-output="json.name"] .ip-value');
  yes('Last run shows what went in (the filled address) and what came out (the wired output with its value)', lastIn === '/practice/api/people/mchen' && lastOut === '"Maya Chen"' && await text('.ip-last .ip-io[data-output="json.name"] .ip-name') === 'json › name' && await text('.ip-last .ip-io[data-input="url"] .ip-dir') === 'In' && await text('.ip-last .ip-io[data-output="json.name"] .ip-dir') === 'Out', `${lastIn} -> ${lastOut}`);

  // ---- Last run, in Run mode: what the page itself holds wins over the test ----
  // (The stand-in doesn't mount the page again after an edit, so the answer's own name goes back to what the mounted page uses.)
  await evaluate(sid, `(() => { const i = ${P('.ip-more input[data-field="as"]')}; i.focus(); i.select(); document.execCommand('delete'); })()`);
  got = await lastApplied();
  yes('emptying a box takes the field out', got.key === 'field:n1:as' && !('as' in nodeIn(got.inside, 'n1').props), JSON.stringify(nodeIn(got.inside, 'n1').props));
  await evaluate(sid, `document.getElementById('modeRun').click()`);
  await until(sid, `state.mode === 'run' && !!state.app && !!document.getElementById('stageHost').shadowRoot.querySelector('[data-id="button1"]')`);
  await evaluate(sid, `(state.app.set('alias', 'samr'), document.getElementById('stageHost').shadowRoot.querySelector('[data-id="button1"]').click(), true)`);
  const ran = await until(sid, `(() => { const v = state.app.vars().button1_n1; return v && v.json && v.json.name; })()`);
  await evaluate(sid, `document.getElementById('inside').dispatchEvent(new CustomEvent('inside:step', { bubbles: true, detail: { node: 'n1', phase: 'end', ok: true } }))`);
  const runIn = await text('.ip-last .ip-io[data-input="url"] .ip-value');
  const runOut = await text('.ip-last .ip-io[data-output="json.name"] .ip-value');
  yes('in Run, Last run follows the page: a finished step redraws it with the value the page holds', ran === 'Sam Rivera' && runIn === '/practice/api/people/samr' && runOut === '"Sam Rivera"', `${ran}: ${runIn} -> ${runOut}`);
  await evaluate(sid, `document.getElementById('modeDesign').click()`);
  await until(sid, `state.mode === 'design' && !!state.app`);
  await evaluate(sid, `InsidePanel.draw()`);
  await shot('node');

  // ---- Script: the code box ----
  await evaluate(sid, `InsideView.select('n4')`);
  await evaluate(sid, `(() => { const c = ${P('textarea.ip-code')}; c.focus(); c.setSelectionRange(0, 0); })()`);
  await pressTab(sid);
  got = await lastApplied();
  yes('Script has a code box where Tab indents and stays in the box', got.key === 'field:n4:code' && nodeIn(got.inside, 'n4').props.code === '  return 1;' && await evaluate(sid, `document.activeElement.dataset.field === 'code'`), JSON.stringify(nodeIn(got.inside, 'n4').props.code));

  // ---- a field a wire fills, calls that can't be made, keys ----
  await evaluate(sid, `InsideView.select('n5')`);
  const wiredField = await evaluate(sid, `(() => { const m = ${P('.ip-more')}; const chip = m.querySelector('[data-field="from"] .ip-chip'); return { chip: chip && chip.textContent, boxes: m.querySelectorAll('input[data-field="from"]').length, raw: m.textContent.includes('wire:') }; })()`);
  yes('a field a wire fills shows where the value comes from, with no box to type over it', wiredField.chip === 'Call an API · json.name' && wiredField.boxes === 0 && !wiredField.raw, JSON.stringify(wiredField));
  await evaluate(sid, `InsideView.select('n6')`);
  await click(sid, P('.ip-testbtn'));
  await until(sid, `!!${P('.ip-err')}`);
  const noBridge = { err: await text('.ip-err'), stored: await evaluate(sid, `state.tests.has('inside:button1:n6')`), badge: await evaluate(sid, `!!${P('.ip-badge')}`) };
  yes('a call to another site without the bridge says so in red and stores nothing', /bridge/.test(noBridge.err || '') && !noBridge.stored && !noBridge.badge, JSON.stringify(noBridge));
  await evaluate(sid, `InsideView.select('n7')`);
  await click(sid, P('.ip-testbtn'));
  yes('a call with no address asks for one', await text('.ip-err') === 'Fill in the address first.', await text('.ip-err'));
  await evaluate(sid, `(window.__keys = [], document.addEventListener('keydown', (ev) => window.__keys.push(ev.key)), true)`);
  await click(sid, P('textarea.ip-note'));
  for (const [key, vk] of [['Backspace', 8], ['Delete', 46], ['a', 65], ['Escape', 27]]) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: key.length === 1 ? 'KeyA' : key, windowsVirtualKeyCode: vk }, sid);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key.length === 1 ? 'KeyA' : key, windowsVirtualKeyCode: vk }, sid);
  }
  const keys = await evaluate(sid, `({ seen: window.__keys.join(), inBox: ${R}.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA' })`);
  yes('Delete, Backspace and Esc typed in a box stay in the panel (Esc leaves the box); other keys pass', keys.seen === 'a' && !keys.inBox, JSON.stringify(keys));

  // ---- a wire ----
  await evaluate(sid, `__selectWire('w4')`);
  const wireLook = { from: await text('.ip-from .ip-value'), carries: await text('.ip-carries .ip-value'), to: await text('.ip-to .ip-value') };
  yes('a selected wire says where it comes from, what it carries and where it goes', wireLook.from === 'Call an API · json.name' && wireLook.to === 'Put into a part · Value' && wireLook.carries === 'Maya Chen' && await text('.ip-tag') === 'Text', JSON.stringify(wireLook));
  await shot('wire');
  await click(sid, P('.ip-remove'));
  got = await lastApplied();
  yes('Remove wire takes the wire and its hole out', got.key === 'unwire:w4' && !got.inside.wires.some((w) => w.id === 'w4') && !String(nodeIn(got.inside, 'n2').props.value || '').includes('w4') && await evaluate(sid, `InsideView.selection().wire`) === null, JSON.stringify(nodeIn(got.inside, 'n2').props));

  // ---- Help ----
  await click(sid, P('.ip-tab[data-tab="help"]'));
  const help = await evaluate(sid, `({ types: [...${R}.querySelectorAll('.ip-color')].map((e) => e.dataset.type + '=' + e.querySelector('.ip-label').textContent + '=' + e.querySelector('.ip-swatch').style.color).join(';'), keys: [...${R}.querySelectorAll('.ip-key kbd')].map((k) => k.textContent).join('|') })`);
  yes('Help lists the six wire colors with their names', help.types === 'event=Event=rgb(179, 146, 255);text=Text=rgb(108, 182, 255);number=Number=rgb(255, 181, 71);yesno=Yes / no=rgb(126, 231, 135);list=List=rgb(223, 233, 226);any=Whole answer / any=rgb(201, 209, 217)', help.types);
  yes('...and the keys, with Ctrl', help.keys.includes('Ctrl Z') && help.keys.includes('Ctrl Shift Z') && help.keys.includes('Delete') && help.keys.includes('Esc'), help.keys);
  await shot('help');
  await click(sid, P('.ip-tab[data-tab="details"]'));

  // ---- the page's own inside ----
  await evaluate(sid, `InsideView.open('@page')`);
  yes('the page itself: its title, "This page", and no problems', await text('.ip-title') === 'Panel page' && await text('.ip-tag') === 'This page' && await text('.ip-problems .ip-hint') === 'No problems here.', `${await text('.ip-title')} / ${await text('.ip-tag')}`);
  await evaluate(sid, `InsideView.open('button1')`);

  // ---- the column made a moment after "open" ----
  const late = await evaluate(sid, `(async () => { InsideView.close(); const box = document.getElementById('inside'); box.querySelector('.in-right').remove();
    InsideView.open('button1');
    box.innerHTML = '<div class="in-right" style="height: 100%"></div>';
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return (box.querySelector('.in-right .ip-title') || { textContent: null }).textContent; })()`);
  yes('a column the canvas makes just after it opens is still filled', late === 'button1', String(late));

  // ---- closing ----
  await evaluate(sid, `InsideView.close()`);
  yes('closing the inside empties the panel', await evaluate(sid, `${R}.childNodes.length`) === 0);
  yes('no errors on the page', tab.errors.length === 0, tab.errors.join(' | ').slice(0, 400));
} catch (e) {
  yes('the test ran to its end', false, e && e.stack ? e.stack.split('\n').slice(0, 3).join(' ') : String(e));
}
console.log(`\n${count - fails} of ${count} passed`);
finish(fails ? 1 : 0);
