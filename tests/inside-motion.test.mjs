// Motion and sound for the inside (builder/inside/motion.js), in a throwaway headless
// Chrome on the builder's own page. The canvas itself is a stand-in made here: #inside with
// the agreed names (.in-canvas, .in-world, .in-node, svg.in-wires, path.in-wire), and the
// test sends the agreed events. Nothing here touches real sites or your own Chrome.
//   node tests/inside-motion.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].find((p) => fs.existsSync(p)) || 'google-chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-motion-'));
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

// ---------- a throwaway copy of the project and its own server ----------
for (const d of ['lib', 'runtime', 'builder', 'bridge']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(tmp, 'server.js'));
fs.mkdirSync(path.join(tmp, 'pages'));
const freePort = async (from, span) => {
  for (let n = 0; n < 200; n++) {
    const port = from + Math.floor(Math.random() * span);
    if (await new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); })) return port;
  }
  throw new Error('no free port for the test server');
};
const PORT = await freePort(7900, 90);
server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, BANANA_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', (c) => { serverOut += c; });
server.stderr.on('data', (c) => { serverOut += c; });
for (let i = 0; i < 50 && !serverOut.includes('builder:'); i++) await sleep(100);
if (!serverOut.includes(`builder: http://127.0.0.1:${PORT}`)) {
  console.log(`ERROR the test's own server did not start on port ${PORT}: ${serverOut.trim()}`);
  clearTimeout(guard); server.kill('SIGTERM'); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1);
}
const BUILDER = `http://127.0.0.1:${PORT}`;

// ---------- Chrome over a DevTools pipe ----------
chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${tmp}/profile`, '--no-first-run', '--no-default-browser-check',
  '--use-mock-keychain', '--disable-background-networking', '--disable-component-update', '--window-size=1400,900',
  '--no-sandbox', '--disable-gpu', 'about:blank', // Chrome's own sandbox can't start inside an agent's sandbox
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
    await sleep(50);
  }
  return false;
};
// A tab on the builder. errors: what the page threw or logged as an error or a warning
// (a script refused by the page's Content-Security-Policy lands here too). asked: every address it asked for.
async function openTab(url) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [], asked = [];
  listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
    if (m.method === 'Network.requestWillBeSent') asked.push(m.params.request.url);
  });
  for (const d of ['Page', 'Runtime', 'Network', 'Log']) await send(`${d}.enable`, {}, sessionId);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
  await send('Page.navigate', { url }, sessionId);
  await until(sessionId, 'location.href !== "about:blank" && document.readyState === "complete"', 10000);
  return { sid: sessionId, targetId, errors, asked };
}

// ---------- the stand-in canvas and helpers, run inside the page ----------
function standIn() {
  const SVGNS = 'http://www.w3.org/2000/svg';
  const T = window.T = {};
  T.root = () => document.getElementById('inside');
  T.send = (name, detail, target) => (target || T.root() || document).dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  T.fx = () => document.querySelectorAll('.in-fx').length;
  T.node = (id) => document.querySelector(`.in-node[data-node="${id}"]`);
  T.wire = (id) => document.querySelector(`path.in-wire[data-wire="${id}"]`);
  // What sample() gives on every frame for ms milliseconds, with the time of each.
  T.frames = (ms, sample) => new Promise((ok) => {
    const out = [], t0 = performance.now();
    const tick = () => { const t = performance.now() - t0; out.push(Object.assign({ t: Math.round(t) }, sample())); if (t < ms) requestAnimationFrame(tick); else ok(out); };
    requestAnimationFrame(tick);
  });
  T.matrix = (el) => { const tr = getComputedStyle(el).transform; const m = new DOMMatrixReadOnly(tr === 'none' ? '' : tr); return { none: tr === 'none', a: m.a, d: m.d, e: m.e, f: m.f }; };
  T.box = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height, cx: b.left + b.width / 2, cy: b.top + b.height / 2 }; };
  // How far an element's middle is from a wire's curve, and how far along the curve (0 to 1).
  T.onPath = (el, wire) => {
    const b = T.box(el), m = wire.getScreenCTM(), len = wire.getTotalLength();
    let best = { far: 1e9, along: 0 };
    for (let i = 0; i <= 500; i++) { const p = wire.getPointAtLength(len * i / 500).matrixTransform(m); const far = Math.hypot(p.x - b.cx, p.y - b.cy); if (far < best.far) best = { far, along: i / 500 }; }
    return best;
  };
  T.addNode = (id, x, y, edge) => {
    const n = document.createElement('div');
    n.className = 'in-node' + (edge ? ' in-edge' : '');
    n.dataset.node = id;
    n.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:150px;height:70px;background:#2b313a;border-radius:8px;color:#e6e9ee;`;
    n.innerHTML = '<div class="in-head" style="height:22px;background:#3d5a80;border-radius:8px 8px 0 0"></div>';
    for (const [dir, px] of [['in', -5], ['out', 145]]) {
      const dot = document.createElement('span');
      dot.className = 'in-dot'; dot.dataset.node = id; dot.dataset.port = dir === 'in' ? 'value' : 'done'; dot.dataset.dir = dir; dot.dataset.type = 'text';
      dot.style.cssText = `position:absolute;left:${px}px;top:40px;width:10px;height:10px;border-radius:50%;background:#6cb6ff;`;
      n.appendChild(dot);
    }
    document.querySelector('.in-world').appendChild(n);
    return n;
  };
  T.addWire = (id, from, to, type, d, live) => {
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('class', 'in-wire' + (live ? ' is-live' : ''));
    if (id) p.setAttribute('data-wire', id);
    p.setAttribute('data-type', type); p.setAttribute('data-from', from); p.setAttribute('data-to', to);
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', type === 'event' ? '#b392ff' : '#6cb6ff'); p.setAttribute('stroke-width', '2');
    if (type === 'event') p.setAttribute('stroke-dasharray', '6 5');
    document.querySelector('svg.in-wires').appendChild(p);
    return p;
  };
  // The canvas as the other part will build it: three nodes in a row, two wires.
  T.build = () => {
    let root = T.root();
    if (!root) { root = document.createElement('div'); root.id = 'inside'; document.getElementById('main').appendChild(root); }
    root.hidden = false;
    root.style.cssText = 'position:fixed;left:0;top:44px;right:0;bottom:26px;background:#1f242c;z-index:50;overflow:hidden;';
    root.innerHTML = '<div class="in-left"></div><div class="in-canvas" style="position:absolute;left:200px;top:0;right:280px;bottom:0;overflow:hidden">'
      + '<div class="in-world" style="position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;transform:translate(60px, 40px) scale(0.8)">'
      + '<svg class="in-wires" style="position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible"></svg></div>'
      + '<div class="in-top" style="position:absolute;left:0;top:0;right:0;height:28px"></div></div><div class="in-right"></div>';
    T.addNode('@self', 20, 100, true); T.addNode('n1', 300, 60); T.addNode('n2', 580, 140);
    T.addWire('w1', '@self', 'n1', 'event', 'M 175 145 C 240 145, 240 105, 295 105');
    T.addWire('w2', 'n1', 'n2', 'text', 'M 455 105 C 520 105, 520 185, 575 185');
    T.worldWas = document.querySelector('.in-world').style.transform;
  };
  T.places = () => Array.from(document.querySelectorAll('.in-node')).map((n) => n.dataset.node + ':' + n.style.left + ',' + n.style.top).join(' ') + ' | ' + document.querySelector('.in-world').style.transform;
  return true;
}
const ALL_EVENTS = [
  ['inside:open', { owner: 'b1', fromRect: { left: 10, top: 10, width: 80, height: 30 } }], ['inside:select', { nodes: ['n1'], wire: null }], ['inside:changed', { owner: 'b1' }],
  ['inside:node-added', { node: 'nope' }], ['inside:wire-added', { wire: 'nope' }], ['inside:wire-removed', { wire: 'nope' }], ['inside:snap', { on: true, x: 5, y: 5 }],
  ['inside:snap', { on: false }], ['inside:step', { node: 'nope', phase: 'start' }], ['inside:step', { node: 'nope', phase: 'end', ok: true }],
  ['inside:step', { node: 'nope', phase: 'end', ok: false, error: 'x' }], ['inside:step', {}], ['inside:refused', { text: 'no' }], ['inside:close', { owner: 'b1' }],
];
const round = (n) => Math.round(n * 100) / 100;
// "As it was" for a node: no glow of motion's left. With the canvas's own style (builder/inside/inside.css) a node
// at rest has that style's soft shadow; on a bare page it has none.
const atRest = (shadow) => shadow === 'none' || shadow === 'rgba(11, 13, 16, 0.34) 0px 3px 12px 0px';

try {
  const tab = await openTab(`${BUILDER}/`);
  const sid = tab.sid;
  const run = (body) => evaluate(sid, `(async () => { ${body} })()`);
  const quiet = (ms = 3000) => until(sid, 'T.fx() === 0', ms);
  await evaluate(sid, `(${standIn.toString()})()`);

  // ---- 1. the library is local ----
  const loaded = await run(`return { gsap: window.gsap && gsap.version, plugin: !!window.MotionPathPlugin, motion: typeof window.InsideMotion,
    scripts: Array.from(document.scripts).map((s) => s.getAttribute('src')).join(' ') };`);
  yes('GSAP 3 and its MotionPathPlugin load from the builder\'s own vendor folder', /^3\./.test(String(loaded.gsap)) && loaded.plugin && loaded.scripts.includes('/builder/vendor/gsap.min.js /builder/vendor/MotionPathPlugin.min.js'), JSON.stringify(loaded));
  yes('motion.js starts itself, after the vendor files', loaded.motion === 'object' && loaded.scripts.indexOf('/builder/inside/motion.js') > loaded.scripts.indexOf('/builder/vendor/MotionPathPlugin.min.js'), loaded.scripts);
  yes('the page\'s Content-Security-Policy let them run: no error on the page', tab.errors.length === 0, tab.errors.join(' | '));

  // ---- 2. nothing to animate: no harm ----
  await run(`for (const [name, detail] of ${JSON.stringify(ALL_EVENTS)}) T.send(name, detail, document); await new Promise((r) => setTimeout(r, 400));`);
  yes('with no #inside on the page, every event is taken without an error', tab.errors.length === 0 && (await evaluate(sid, 'T.fx()')) === 0, tab.errors.join(' | '));
  await run(`const d = document.createElement('div'); d.id = 'inside'; d.hidden = true; document.getElementById('main').appendChild(d);
    for (const [name, detail] of ${JSON.stringify(ALL_EVENTS)}) T.send(name, detail); await new Promise((r) => setTimeout(r, 400));`);
  yes('...and with an empty, hidden #inside too, leaving nothing behind', tab.errors.length === 0 && (await evaluate(sid, 'T.fx()')) === 0 && !(await evaluate(sid, 'T.root().getAttribute("style")')),
    tab.errors.join(' | ') + ' style=' + await evaluate(sid, 'T.root().getAttribute("style")'));

  // ---- 3. open: grows from the part's rectangle ----
  await evaluate(sid, 'T.build()');
  const placesAtStart = await evaluate(sid, 'T.places()');
  const FROM = { left: 520, top: 300, width: 120, height: 40 };
  const opening = await run(`const full = T.box(T.root()); T.send('inside:open', { owner: 'b1', fromRect: ${JSON.stringify(FROM)} });
    const first = { m: T.matrix(T.root()), o: Number(getComputedStyle(T.root()).opacity) };
    const frames = await T.frames(600, () => ({ m: T.matrix(T.root()), o: Number(getComputedStyle(T.root()).opacity), b: T.box(T.root()) }));
    return { full, first, frames, style: T.root().style.transform + '|' + T.root().style.opacity };`);
  const growing = opening.frames.filter((f) => !f.m.none);
  const fixedPoint = (f) => Math.abs((FROM.left + FROM.width / 2 - f.b.left) / f.b.width - (FROM.left + FROM.width / 2 - opening.full.left) / opening.full.width);
  yes('open starts at the part\'s rectangle, small and faint', Math.abs(opening.first.m.a - FROM.width / opening.full.width) < 0.01 && Math.abs(opening.first.m.d - FROM.height / opening.full.height) < 0.01 && opening.first.o < 0.5,
    `scale ${round(opening.first.m.a)} x ${round(opening.first.m.d)}, opacity ${opening.first.o}`);
  yes('...grows frame by frame, never past full size, around the rectangle\'s middle', growing.length >= 5 && growing.every((f, i) => f.m.a <= 1.0001 && (i === 0 || f.m.a >= growing[i - 1].m.a - 1e-6)) && growing.every((f) => fixedPoint(f) < 0.01),
    `${growing.length} frames, scales ${growing.slice(0, 4).map((f) => round(f.m.a)).join(' ')}...`);
  const openEnd = growing.length ? growing[growing.length - 1].t : 0;
  yes('...in about 320 ms, and then leaves no style on #inside', openEnd >= 220 && openEnd <= 420 && opening.style === '|', `last moving frame at ${openEnd} ms, style "${opening.style}"`);
  const fading = await run(`T.send('inside:open', { owner: '@page', fromRect: null });
    const frames = await T.frames(400, () => ({ m: T.matrix(T.root()), o: Number(getComputedStyle(T.root()).opacity) })); return frames;`);
  yes('open with no rectangle is a short fade, without a zoom', fading.every((f) => f.m.none) && fading.some((f) => f.o > 0 && f.o < 1) && fading[fading.length - 1].o === 1 && fading.filter((f) => f.o < 1).every((f) => f.t < 260),
    `opacities ${fading.slice(0, 6).map((f) => round(f.o)).join(' ')}`);

  const late = await run(`T.root().hidden = true; T.send('inside:open', { owner: 'b1', fromRect: ${JSON.stringify(FROM)} }); T.root().hidden = false;
    const frames = await T.frames(500, () => ({ a: T.matrix(T.root()).a })); return { frames, style: T.root().style.transform };`);
  yes('open still zooms when the event comes just before the canvas is shown', late.frames[0].a < 0.5 && late.frames[late.frames.length - 1].a === 1 && late.style === '', `first frame ${round(late.frames[0].a)}, style "${late.style}"`);

  // ---- 4. close: a sheet shrinks back to the rectangle (the canvas empties #inside itself) ----
  await run(`T.send('inside:open', { owner: 'b1', fromRect: ${JSON.stringify(FROM)} }); await new Promise((r) => setTimeout(r, 450));`);
  const closing = await run(`T.send('inside:close', { owner: 'b1' }); T.root().innerHTML = ''; T.root().hidden = true;
    const frames = await T.frames(600, () => { const s = document.querySelector('body > .in-fx'); return { n: T.fx(), w: s ? T.box(s).width : null, o: s ? Number(getComputedStyle(s).opacity) : null }; });
    return frames;`);
  const sheet = closing.filter((f) => f.w !== null);
  yes('close shrinks a sheet from the full area toward the part\'s rectangle while it fades', sheet.length >= 5 && sheet.every((f, i) => i === 0 || (f.w <= sheet[i - 1].w + 1e-6 && f.o <= sheet[i - 1].o + 1e-6)) && sheet[sheet.length - 1].w < FROM.width * 2,
    `${sheet.length} frames, widths ${sheet.slice(0, 3).map((f) => Math.round(f.w)).join(' ')} ... ${sheet.length ? Math.round(sheet[sheet.length - 1].w) : '-'}`);
  yes('...and the sheet is gone afterwards', closing[closing.length - 1].n === 0, `${closing[closing.length - 1].n} left`);

  // ---- 5. a node pops in ----
  await evaluate(sid, 'T.build()');
  const pop = await run(`const n = T.addNode('n3', 300, 260); T.send('inside:node-added', { node: 'n3' });
    const first = T.matrix(n).a; const frames = await T.frames(450, () => ({ a: T.matrix(n).a, none: T.matrix(n).none }));
    return { first, frames, at: n.style.left + ',' + n.style.top, style: n.style.transform };`);
  const popping = pop.frames.filter((f) => !f.none);
  yes('a new node pops in from 0.85 with a small overshoot, in about 220 ms', Math.abs(pop.first - 0.85) < 0.005 && Math.max(...pop.frames.map((f) => f.a)) > 1.005 && Math.max(...pop.frames.map((f) => f.a)) < 1.2
    && popping.length >= 4 && popping[popping.length - 1].t >= 140 && popping[popping.length - 1].t <= 330, `first ${round(pop.first)}, top ${round(Math.max(...pop.frames.map((f) => f.a)))}, ends at ${popping.length ? popping[popping.length - 1].t : '-'} ms`);
  yes('...keeps its left and top, and ends with no transform of its own', pop.at === '300px,260px' && pop.style === '', `${pop.at} "${pop.style}"`);
  const popObject = await run(`const n = T.addNode('n4', 300, 360); T.send('inside:node-added', { node: { id: 'n4', kind: 'math' } }); return T.matrix(n).a;`);
  yes('...also when the event carries the node itself, not its id', Math.abs(popObject - 0.85) < 0.005, String(round(popObject)));
  await sleep(400);

  // ---- 6. snap: a ring at the dot, and the dot bumps ----
  for (const how of ['world', 'screen']) {
    const snap = await run(`const dot = T.node('n2').querySelector('.in-dot[data-dir="in"]'); const c = T.box(dot);
      const at = ${how === 'world' ? '{ x: 580 - 5 + 5, y: 140 + 40 + 5 }' : '{ x: c.cx, y: c.cy }'};
      T.send('inside:snap', { on: true, x: at.x, y: at.y });
      const frames = await T.frames(500, () => { const r = document.querySelector('.in-world > div.in-fx'); return { n: T.fx(), w: r ? T.box(r).width : null, off: r ? Math.hypot(T.box(r).cx - c.cx, T.box(r).cy - c.cy) : null, o: r ? Number(getComputedStyle(r).opacity) : null, dot: T.matrix(dot).a }; });
      return { frames, style: dot.style.transform };`);
    const rings = snap.frames.filter((f) => f.w !== null);
    yes(`snap (${how} place): a ring opens out from the dot and fades`, rings.length >= 4 && rings.every((f) => f.off < 1.5) && rings[rings.length - 1].w > rings[0].w && rings[rings.length - 1].o < rings[0].o,
      `${rings.length} frames, widths ${rings.slice(0, 3).map((f) => round(f.w)).join(' ')}, off by ${rings.length ? round(Math.max(...rings.map((f) => f.off))) : '-'} px`);
    yes('...the dot under it bumps and settles, and the ring is removed', Math.max(...snap.frames.map((f) => f.dot)) > 1.15 && snap.frames[snap.frames.length - 1].dot === 1 && snap.style === '' && snap.frames[snap.frames.length - 1].n === 0,
      `top ${round(Math.max(...snap.frames.map((f) => f.dot)))}, ${snap.frames[snap.frames.length - 1].n} left`);
  }
  const unsnap = await run(`T.send('inside:snap', { on: false, x: 580, y: 185 }); return T.fx();`);
  yes('...and leaving a dot draws nothing', unsnap === 0, String(unsnap));

  // ---- 7. a wire connects: a copy draws itself in; a wire goes: a fading streak ----
  const D3 = 'M 175 150 C 240 150, 240 305, 295 305';
  const drawn = await run(`const w = T.addWire('w3', '@self', 'n3', 'event', ${JSON.stringify(D3)}); const len = w.getTotalLength(); T.send('inside:wire-added', { wire: 'w3' });
    const frames = await T.frames(500, () => { const c = document.querySelector('svg.in-wires > path.in-fx'); return { n: T.fx(), off: c ? parseFloat(getComputedStyle(c).strokeDashoffset) : null, same: c ? c.getAttribute('d') === w.getAttribute('d') : null,
      real: getComputedStyle(w).opacity, dashes: w.getAttribute('stroke-dasharray') + '/' + w.style.strokeDasharray + '/' + w.style.strokeDashoffset, cls: w.getAttribute('class') }; });
    return { len, frames, style: w.getAttribute('style') || '' };`);
  const drawing = drawn.frames.filter((f) => f.off !== null);
  yes('a new wire draws itself in from its start: the copy\'s dash offset runs from the wire\'s length down to 0', drawing.length >= 4 && drawing.every((f) => f.same) && drawing[0].off > drawn.len * 0.3 && drawing[0].off < drawn.len
    && drawing.every((f, i) => i === 0 || f.off <= drawing[i - 1].off + 1e-6) && drawing[drawing.length - 1].t <= 360, `length ${round(drawn.len)}, offsets ${drawing.slice(0, 4).map((f) => round(f.off)).join(' ')}, ${drawing.length} frames`);
  yes('...the real wire keeps its own dashes and class, and is shown again when the copy is gone', drawn.frames.every((f) => f.dashes === '6 5//' && f.cls === 'in-wire') && drawing.every((f) => f.real === '0')
    && drawn.frames[drawn.frames.length - 1].real === '1' && drawn.frames[drawn.frames.length - 1].n === 0 && drawn.style === '', `${drawn.frames[0].dashes}, style "${drawn.style}", ${drawn.frames[drawn.frames.length - 1].n} left`);
  const gone = await run(`T.send('inside:changed', { owner: 'b1' }); T.wire('w3').remove(); T.send('inside:wire-removed', { wire: { id: 'w3', from: ['@self', 'clicked'], to: ['n3', 'run'] } });
    const frames = await T.frames(450, () => { const c = document.querySelector('svg.in-wires > path.in-fx'); return { n: T.fx(), o: c ? Number(getComputedStyle(c).opacity) : null, same: c ? c.getAttribute('d') === ${JSON.stringify(D3)} : null }; });
    return frames;`);
  const streak = gone.filter((f) => f.o !== null);
  yes('a removed wire leaves a quick fading streak where it was, then nothing', streak.length >= 3 && streak.every((f) => f.same) && streak[streak.length - 1].o < streak[0].o && streak[streak.length - 1].t <= 330 && gone[gone.length - 1].n === 0,
    `${streak.length} frames, opacities ${streak.slice(0, 4).map((f) => round(f.o)).join(' ')}, ${gone[gone.length - 1].n} left`);

  // ---- 8. a step runs: the header glows, a dot rides each wire that leads to the node ----
  const ran = await run(`const head = T.node('n2').querySelector('.in-head'); T.addWire('w4', 'n3', 'n2', 'text', 'M 455 305 C 520 305, 520 190, 575 190'); T.addWire(null, 'n1', 'n2', 'text', 'M 455 105 L 500 120', true);
    T.send('inside:step', { node: 'n2', phase: 'start' });
    const frames = await T.frames(700, () => { const dots = Array.from(document.querySelectorAll('svg.in-wires > circle.in-fx'));
      return { n: T.fx(), dots: dots.length, w2: dots[0] ? T.onPath(dots[0], T.wire('w2')) : null, w4: dots[1] ? T.onPath(dots[1], T.wire('w4')) : null, glow: getComputedStyle(head).boxShadow, other: getComputedStyle(T.node('n1').querySelector('.in-head')).boxShadow }; });
    return frames;`);
  const riding = ran.filter((f) => f.dots > 0), ridden = riding.length > 0 && riding.every((f) => f.w2 && f.w4);
  const halfway = riding.filter((f) => f.t >= 150 && f.t <= 300);
  yes('step start: one bright dot for each wire into the node (not the live wire)', riding.length >= 8 && riding.every((f) => f.dots === 2), `${riding.length} frames with ${[...new Set(riding.map((f) => f.dots))].join('/')} dots`);
  yes('...each dot is on its wire\'s curve all the way, start to end', ridden && riding.every((f) => f.w2.far < 1.5 && f.w4.far < 1.5) && riding[0].w2.along < 0.2 && riding[riding.length - 1].w2.along > 0.85
    && riding.every((f, i) => i === 0 || f.w2.along >= riding[i - 1].w2.along - 0.004), ridden ? `off by at most ${round(Math.max(...riding.map((f) => Math.max(f.w2.far, f.w4.far))))} px, along ${round(riding[0].w2.along)} to ${round(riding[riding.length - 1].w2.along)}` : 'no dots');
  yes('...mid-way in time the dot is mid-way along the wire, and the trip takes about 450 ms', ridden && halfway.length >= 3 && halfway.every((f) => f.w2.along > 0.15 && f.w2.along < 0.85) && riding[riding.length - 1].t >= 350 && riding[riding.length - 1].t <= 560,
    ridden ? `along ${halfway.map((f) => round(f.w2.along)).join(' ')}, last dot frame at ${riding[riding.length - 1].t} ms` : 'no dots');
  yes('...the node\'s header glows in its group color while the step runs, other headers don\'t, and the dots are gone', ran[ran.length - 1].glow.includes('rgb(61, 90, 128)') && ran.every((f) => f.other === 'none') && ran[ran.length - 1].n === 0, `${ran[ran.length - 1].glow}, ${ran[ran.length - 1].n} left`);
  const ended = await run(`const n = T.node('n2'), head = n.querySelector('.in-head'); T.send('inside:step', { node: 'n2', phase: 'end', ok: true });
    const frames = await T.frames(700, () => ({ f: getComputedStyle(n).filter, glow: getComputedStyle(head).boxShadow })); return { frames, style: (n.style.filter || '') + '|' + (head.style.boxShadow || '') };`);
  const bright = ended.frames.map((f) => Number((/brightness\(([\d.]+)\)/.exec(f.f) || [0, 1])[1]));
  yes('step end, ok: a soft flash that settles, and the glow fades away', Math.max(...bright) > 1.15 && bright[bright.length - 1] === 1 && ended.frames[ended.frames.length - 1].glow === 'none' && ended.style === '|',
    `brightness ${bright.slice(0, 4).map(round).join(' ')}, glow at the end ${ended.frames[ended.frames.length - 1].glow}, style "${ended.style}"`);

  // ---- 9. a failed step shakes and glows red ----
  const failed = await run(`const n = T.node('n1'); T.send('inside:step', { node: 'n1', phase: 'start' }); await new Promise((r) => setTimeout(r, 100));
    T.send('inside:step', { node: 'n1', phase: 'end', ok: false, error: 'boom' });
    const frames = await T.frames(1600, () => ({ x: T.matrix(n).e, glow: getComputedStyle(n).boxShadow, n: T.fx() }));
    return { frames, at: n.style.left + ',' + n.style.top, style: (n.style.transform || '') + '|' + (n.style.boxShadow || '') };`);
  // x is the node's own shift, in the world's pixels. swings: how many times it went to one side.
  const xs = failed.frames.map((f) => f.x), sides = xs.filter((x) => Math.abs(x) > 0.5).map(Math.sign), swings = sides.filter((v, i) => i === 0 || v !== sides[i - 1]).length;
  yes('step end, failed: the node shakes 6 px to each side, three times', Math.min(...xs) <= -4 && Math.max(...xs) >= 4 && Math.min(...xs) >= -6.01 && Math.max(...xs) <= 6.01 && swings === 6 && failed.frames.filter((f) => f.x !== 0).every((f) => f.t < 560),
    `from ${round(Math.min(...xs))} to ${round(Math.max(...xs))} px, ${swings} swings`);
  const redFor = failed.frames.filter((f) => f.glow.includes('rgb(255, 107, 107)')).map((f) => f.t);
  yes('...glows red for about a second, then is as it was (same left and top, no style left)', redFor.length > 20 && redFor[0] < 40 && Math.max(...redFor) >= 900 && atRest(failed.frames[failed.frames.length - 1].glow) && failed.at === '300px,60px' && failed.style === '|',
    `red from ${redFor[0]} to ${Math.max(...redFor)} ms, ${failed.at}, style "${failed.style}"`);

  // ---- 10. refused: the live wire's end shakes once ----
  const refused = await run(`const liveWire = document.querySelector('path.in-wire.is-live'); const home = T.box(liveWire).left; T.send('inside:refused', { text: 'A number can\\'t go into a list.' });
    const frames = await T.frames(500, () => { const r = document.querySelector('.in-world > div.in-fx'); const end = liveWire.getPointAtLength(liveWire.getTotalLength()).matrixTransform(liveWire.getScreenCTM());
      return { n: T.fx(), x: T.box(liveWire).left - home, off: r ? Math.hypot(T.box(r).cx - end.x, T.box(r).cy - end.y) : null }; });
    return { frames, style: (liveWire.getAttribute('style') || '') + (liveWire.getAttribute('transform') || '') };`);
  yes('refused: the live wire and a red ring at its end shake once, then all is as before', refused.frames.some((f) => f.x < -1) && refused.frames.some((f) => f.x > 1) && refused.frames.filter((f) => f.off !== null).length >= 3
    && refused.frames.filter((f) => f.off !== null).every((f) => f.off < 8) && refused.frames[refused.frames.length - 1].n === 0 && refused.frames[refused.frames.length - 1].x === 0 && refused.style === '',
    `x ${round(Math.min(...refused.frames.map((f) => f.x)))} to ${round(Math.max(...refused.frames.map((f) => f.x)))}, ${refused.frames[refused.frames.length - 1].n} left, style "${refused.style}"`);
  yes('through all of this no node\'s left or top and not the world\'s transform were changed', (await evaluate(sid, 'T.places()')).startsWith(placesAtStart.split(' | ')[0]) && (await evaluate(sid, 'T.places()')).endsWith(placesAtStart.split(' | ')[1]), await evaluate(sid, 'T.places()'));

  // ---- 11. reduced motion: states change at once, nothing travels ----
  await evaluate(sid, 'T.build(); InsideMotion.reduce(true)');
  const calm = await run(`const seen = []; const look = (what) => seen.push(what + ' fx=' + T.fx() + ' root=' + T.matrix(T.root()).none + '/' + getComputedStyle(T.root()).opacity
      + ' moved=' + Array.from(document.querySelectorAll('.in-node, .in-dot, path.in-wire')).filter((e) => !T.matrix(e).none || e.getAttribute('transform')).length);
    const head = T.node('n2').querySelector('.in-head'), n1 = T.node('n1'); const out = {};
    const all = T.frames(900, () => { look('frame'); return {}; });
    T.send('inside:open', { owner: 'b1', fromRect: { left: 500, top: 300, width: 100, height: 40 } }); look('open');
    T.addNode('n3', 300, 260); T.send('inside:node-added', { node: 'n3' }); look('node');
    T.send('inside:snap', { on: true, x: 580, y: 185 }); look('snap');
    T.addWire('w3', '@self', 'n3', 'event', 'M 175 150 C 240 150, 240 305, 295 305'); T.send('inside:wire-added', { wire: 'w3' }); look('wire'); out.wire = getComputedStyle(T.wire('w3')).opacity;
    T.send('inside:step', { node: 'n2', phase: 'start' }); look('start'); out.glowAtOnce = getComputedStyle(head).boxShadow;
    T.send('inside:step', { node: 'n2', phase: 'end', ok: true }); look('end'); out.glowGone = getComputedStyle(head).boxShadow;
    T.send('inside:step', { node: 'n1', phase: 'end', ok: false, error: 'boom' }); look('fail'); out.redAtOnce = getComputedStyle(n1).boxShadow;
    T.addWire(null, 'n1', 'n2', 'text', 'M 455 105 L 500 120', true); T.send('inside:refused', { text: 'no' }); look('refused');
    T.wire('w3').remove(); T.send('inside:wire-removed', { wire: 'w3' }); look('removed');
    await all; out.redStays = getComputedStyle(n1).boxShadow;
    T.send('inside:close', { owner: 'b1' }); look('close'); await T.frames(200, () => { look('frame'); return {}; });
    await new Promise((r) => setTimeout(r, 300)); out.redGone = getComputedStyle(n1).boxShadow; out.seen = seen; return out;`);
  const odd = calm.seen.filter((line) => !line.endsWith(' fx=0 root=true/1 moved=0'));
  yes('reduced motion: no zoom, no travel, no shake, no extra element, in any frame', calm.seen.length > 40 && odd.length === 0 && calm.wire === '1', `${calm.seen.length} looks, odd: ${odd.slice(0, 3).join(' ; ') || 'none'}`);
  yes('...but states still show at once: the running glow, and red for a failed step (gone a second later)', calm.glowAtOnce.includes('rgb(61, 90, 128)') && calm.glowGone === 'none' && calm.redAtOnce.includes('rgb(255, 107, 107)')
    && calm.redStays.includes('rgb(255, 107, 107)') && atRest(calm.redGone), `${calm.glowAtOnce} | ${calm.redAtOnce} | then ${calm.redGone}`);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sid);
  const follows = await run(`const was = InsideMotion.reduce(null); T.build(); T.send('inside:open', { owner: 'b1', fromRect: { left: 500, top: 300, width: 100, height: 40 } }); return { was, none: T.matrix(T.root()).none };`);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, sid);
  const moves = await run(`T.send('inside:open', { owner: 'b1', fromRect: { left: 500, top: 300, width: 100, height: 40 } }); const none = T.matrix(T.root()).none; await new Promise((r) => setTimeout(r, 450)); return { reduced: InsideMotion.reduced(), none };`);
  yes('with no override it follows the system\'s reduce-motion setting', follows.was === true && follows.none === true && moves.reduced === false && moves.none === false, JSON.stringify({ follows, moves }));

  // Without GSAP on the page (its file missing), the same events still show their states, at once.
  const bare = await run(`const keep = window.gsap; window.gsap = undefined; const out = {};
    try { T.build(); const n2 = T.node('n2'), head = n2.querySelector('.in-head');
      T.send('inside:open', { owner: 'b1', fromRect: { left: 500, top: 300, width: 100, height: 40 } }); T.addNode('n3', 300, 260); T.send('inside:node-added', { node: 'n3' });
      T.send('inside:snap', { on: true, x: 580, y: 185 }); T.send('inside:wire-added', { wire: 'w2' }); T.send('inside:step', { node: 'n2', phase: 'start' }); out.glow = getComputedStyle(head).boxShadow;
      T.send('inside:step', { node: 'n2', phase: 'end', ok: false }); out.red = getComputedStyle(n2).boxShadow; T.send('inside:refused', { text: 'no' }); T.send('inside:wire-removed', { wire: 'w2' });
      out.fx = T.fx(); out.still = T.matrix(T.root()).none && T.matrix(T.node('n3')).none; await new Promise((r) => setTimeout(r, 1150)); out.redGone = getComputedStyle(n2).boxShadow; T.send('inside:close', { owner: 'b1' });
    } finally { window.gsap = keep; } return out;`);
  yes('without GSAP nothing moves and nothing breaks, and the glow and the red still show', bare.glow.includes('rgb(61, 90, 128)') && bare.red.includes('rgb(255, 107, 107)') && atRest(bare.redGone) && bare.fx === 0 && bare.still === true && tab.errors.length === 0,
    JSON.stringify(bare) + ' ' + tab.errors.join(' | '));
  await evaluate(sid, 'T.build()');

  // ---- 12. sounds: off until asked for, and remembered ----
  const KEY = 'banana:inside-sound';
  const silent = await run(`T.send('inside:open', { owner: 'b1', fromRect: null }); T.addWire('w5', '@self', 'n2', 'event', 'M 175 150 L 575 190'); T.send('inside:wire-added', { wire: 'w5' }); T.send('inside:step', { node: 'n2', phase: 'end', ok: false });
    const b = document.querySelector('.in-top button.in-sound');
    return { on: InsideMotion.soundOn(), kept: localStorage.getItem('${KEY}'), heard: InsideMotion.heard().join(','), button: b ? b.getAttribute('aria-pressed') + ' ' + b.title : 'none', buttons: document.querySelectorAll('.in-sound').length };`);
  yes('sound is off by default: nothing is played, nothing is stored, and the speaker button in the top strip says so', silent.on === false && silent.kept === null && silent.heard === '' && silent.button === 'false Sound is off. Click to turn it on.' && silent.buttons === 1, JSON.stringify(silent));
  await sleep(1300);
  const loud = await run(`document.querySelector('.in-top button.in-sound').click(); const b = document.querySelector('.in-top button.in-sound'); const after = InsideMotion.heard().length;
    T.addWire('w6', 'n1', 'n2', 'text', 'M 455 105 L 575 180'); T.send('inside:wire-added', { wire: 'w6' }); T.wire('w6').remove(); T.send('inside:wire-removed', { wire: 'w6' });
    T.send('inside:step', { node: 'n1', phase: 'end', ok: true }); T.send('inside:step', { node: 'n2', phase: 'end', ok: true }); T.send('inside:step', { node: 'n2', phase: 'end', ok: false });
    return { on: InsideMotion.soundOn(), kept: localStorage.getItem('${KEY}'), heard: InsideMotion.heard().slice(after).join(','), button: b.getAttribute('aria-pressed') + ' ' + b.title };`);
  yes('a click on the speaker turns it on and stores it; a connect ticks, a disconnect ticks lower, the last node ending ok chimes (a middle node doesn\'t), a failed step thuds',
    loud.on === true && loud.kept === '1' && loud.heard === 'connect,disconnect,done,fail' && loud.button === 'true Sound is on. Click to turn it off.', JSON.stringify(loud));
  const redrawn = await run(`document.querySelector('.in-top').innerHTML = ''; T.send('inside:select', { nodes: ['n1'], wire: null }); const b = document.querySelector('.in-top button.in-sound'); return b ? b.getAttribute('aria-pressed') : 'none';`);
  yes('...and the speaker button comes back, still on, when the top strip was redrawn', redrawn === 'true', redrawn);
  await send('Page.reload', {}, sid);
  await until(sid, 'document.readyState === "complete" && !!window.InsideMotion && !window.T');
  yes('the choice is remembered after a reload', (await evaluate(sid, 'InsideMotion.soundOn()')) === true);
  yes('...and turning it off forgets it', (await run(`InsideMotion.sound(false); return InsideMotion.soundOn() === false && localStorage.getItem('${KEY}') === null;`)) === true);

  // ---- 13. sixty wires into one node (59 new ones and w2) pulsing at once: how many frames in a second ----
  await evaluate(sid, `(${standIn.toString()})()`);
  await evaluate(sid, 'T.build()');
  const many = await run(`for (let i = 0; i < 59; i++) T.addWire('m' + i, '@self', 'n2', i % 2 ? 'text' : 'event', 'M 175 ' + (20 + i * 8) + ' C 380 ' + (20 + i * 8) + ', 380 185, 575 185');
    T.send('inside:step', { node: 'n2', phase: 'start' }); setTimeout(() => T.send('inside:step', { node: 'n2', phase: 'start' }), 470);
    let top = 0; const frames = await T.frames(1000, () => { const n = document.querySelectorAll('circle.in-fx').length; top = Math.max(top, n); return { n }; });
    const gaps = frames.slice(1).map((f, i) => f.t - frames[i].t);
    await new Promise((r) => setTimeout(r, 700)); return { frames: frames.length, top, worst: Math.max(...gaps), left: T.fx() };`);
  yes(`60 wires pulsing at once (two waves): ${many.frames} frames in 1 s, longest gap ${many.worst} ms`, many.top >= 60 && many.frames >= 30 && many.left === 0, `${many.top} dots at once, ${many.left} left afterwards`);

  // ---- 14. the whole run stayed at home and clean ----
  const outside = tab.asked.filter((u) => !u.startsWith(`${BUILDER}/`) && !u.startsWith('data:'));
  yes('the page asked for nothing outside the builder\'s own server', tab.asked.length > 5 && outside.length === 0, `${tab.asked.length} requests; outside: ${outside.join(' ') || 'none'}`);
  yes('no error or warning on the page in the whole run', tab.errors.length === 0, tab.errors.slice(0, 3).join(' | '));
} catch (e) {
  fails++;
  console.log('ERROR', e.stack || e);
}
console.log(`--- ${count - fails}/${count} passed`);
finish(fails ? 1 : 0);
