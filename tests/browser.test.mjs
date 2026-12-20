// End to end in a throwaway headless Chrome (fresh temporary profile), with stand-in sites
// on 127.0.0.1 and ::1 only. Part A drives the builder with real mouse and keyboard input
// (and a stand-in for the bridge userscript): Run mode on a test page, then a page built by
// dragging components. Part B runs an exported userscript on a stand-in site (with
// stand-ins for Tampermonkey's GM_* functions). Nothing here touches real sites or your
// own Chrome.
//   node tests/browser.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { orgChart, findPeople, preset, WORDTOOLS } from './sample-pages.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// Chrome or Chromium, wherever this system keeps it (set CHROME to use another one).
const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].find((p) => fs.existsSync(p)) || 'google-chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-browser-'));
const log = [];
let chrome, server, siteA, siteB;
let fails = 0, count = 0;
const yes = (name, cond, detail = '') => { count++; if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? `  (${detail})` : ''}`); };
const guard = setTimeout(() => { console.log('GLOBAL TIMEOUT'); finish(1); }, 240000);

// ---------- stand-in sites ----------
const cookieNames = (req) => (req.headers.cookie || '').split(';').map((s) => s.trim().split('=')[0]).filter(Boolean);
const start = (host, handler) => new Promise((ok) => { const s = http.createServer(handler); s.listen(0, host, () => ok(s)); });
let tokenCalls = 0;
siteB = await start('::1', (req, res) => {
  log.push(`B ${req.method} ${req.url} cookies=[${cookieNames(req)}]`);
  if (req.url === '/data') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"from":"B"}'); }
  res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<p>sign in</p>');
});
const B = `http://[::1]:${siteB.address().port}`;
siteA = await start('127.0.0.1', (req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    log.push(`A ${req.method} ${req.url} cookies=[${cookieNames(req)}] token=${req.headers['x-token'] || '-'}`);
    const json = (status, obj, extra = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...extra }); res.end(JSON.stringify(obj)); };
    if (req.url === '/login') { res.writeHead(200, { 'Set-Cookie': 'session=ok; Path=/', 'Content-Type': 'text/html' }); return res.end('ok'); }
    if (req.url === '/token') { tokenCalls++; res.writeHead(200, { 'X-Token': 'TOK-1', 'Access-Control-Expose-Headers': 'X-Token', 'Content-Type': 'text/html' }); return res.end('<p>token page</p>'); }
    if (req.url === '/api/echo' && req.method === 'POST') {
      if (req.headers['x-token'] !== 'TOK-1') return json(403, { error: 'bad token' });
      let got = {};
      try { got = JSON.parse(body); } catch (e) { return json(400, { error: 'not json' }); }
      const items = Array.from({ length: Number(got.max) || 0 }, (_, i) => ({ id: `i${i + 1}`, name: `${got.name}-${i + 1}`, nested: { v: i + 1 } }));
      return json(200, { items, got, maxType: typeof got.max, cookies: cookieNames(req) });
    }
    if (req.url.startsWith('/api/user/')) {
      const who = decodeURIComponent(req.url.slice('/api/user/'.length));
      return json(200, { alias: who, name: `Name of ${who}`, job_title: 'Tester', signedIn: cookieNames(req).includes('session') });
    }
    if (req.url === '/api/find' && req.method === 'POST') return json(200, { people: [{ name: 'zed' }] }); // the call copied from a recording
    // A picture the site gives only to its own pages: the request must say it comes from here.
    if (req.url === '/pic/guarded.png') {
      log.push(`A picture referer=${req.headers.referer || '-'}`);
      if (!String(req.headers.referer || '').startsWith(A)) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('not for you'); }
      res.writeHead(200, { 'Content-Type': 'image/png' });
      return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    }
    if (req.url === '/api/whoasks') return json(200, { referer: req.headers.referer || '-', origin: req.headers.origin || '-' });
    if (req.url === '/fail') { res.writeHead(500, { 'Content-Type': 'text/plain' }); return res.end('boom on the server'); }
    if (req.url === '/goaway') { res.writeHead(302, { Location: `${B}/signin` }); return res.end(); }
    if (req.url.startsWith('/banana/test')) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not Found'); }
    if (req.url.startsWith('/site/users/')) {
      const who = req.url.split('/').pop();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!doctype html><html><head><title>${who}</title><style>body{font:14px sans-serif;margin:0;padding:20px} header{display:flex;gap:16px;align-items:center} h1{margin:0;flex:1} main{margin-top:30px} p{margin:20px 0}</style></head>
<body><header id="top"><h1 class="name">${who}</h1><input id="q" placeholder="search" style="width:200px;height:28px"><a id="home" href="/site/home">Home</a></header>
<main><table id="list"><tr><td>alice</td><td>3</td></tr><tr><td>bob</td><td>5</td></tr><tr><td>carol</td><td>7</td></tr></table><button id="go" onclick="document.title='pressed'">Go</button><p class="bio">Hello from ${who}. This line is the bio, wide enough to drop things after it.</p></main></body></html>`);
    }
    res.writeHead(404); res.end('nope');
  });
});
const A = `http://127.0.0.1:${siteA.address().port}`;

// ---------- a throwaway copy of the project, with a test page ----------
for (const d of ['lib', 'runtime', 'builder', 'bridge']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
// Only the test's own sample pages, not the user's own.
fs.mkdirSync(path.join(tmp, 'pages'));
fs.writeFileSync(path.join(tmp, 'pages/org-chart.json'), JSON.stringify(orgChart(), null, 2) + '\n');
fs.writeFileSync(path.join(tmp, 'pages/find-people.json'), JSON.stringify(findPeople(), null, 2) + '\n');
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(tmp, 'server.js'));
fs.mkdirSync(path.join(tmp, 'libs'));
fs.writeFileSync(path.join(tmp, 'libs/wordtools.js'), WORDTOOLS);
fs.writeFileSync(path.join(tmp, 'libs/shout.js'), 'var shout = function (t) { return String(t).toUpperCase() + "!"; };\n');
const testPage = {
  libraries: ['shout.js'],
  title: 'Test page', host: A, path: '/banana/test', theme: 'light', grid: 24, version: '0.0.0',
  onLoad: [{ do: 'status', text: 'page opened' }],
  every: 0.02,
  onTimer: [{ do: 'keep', name: 'ticks', value: '{{ticks + 1}}' }],
  components: [
    { id: 'who', type: 'textbox', x: 0, y: 0, w: 6, h: 1, onEnter: [{ do: 'click', target: 'go' }] },
    { id: 'max', type: 'dropdown', options: ['1', '2', '3'], value: '2', x: 7, y: 0, w: 3, h: 1, onChange: [{ do: 'status', text: 'max is {{max}}' }] },
    { id: 'go', type: 'button', text: 'Go', x: 11, y: 0, w: 3, h: 1, onClick: [
      { do: 'request', as: 'token', once: true, method: 'GET', url: `${A}/token` },
      { do: 'request', method: 'POST', url: `${A}/api/echo`, headers: { 'x-token': '{{token.headers.x-token}}' }, body: { name: '{{who | trim}}', max: '{{max | number}}' } },
      { do: 'set', target: 'rows', from: 'response.json.items' },
      { do: 'options', target: 'pick', from: 'response.json.items', label: 'name', value: 'id' },
      { do: 'status', text: '{{response.json.items | length}} rows for {{who}}' },
    ] },
    { id: 'count', type: 'label', text: '{{rows | length}} rows', x: 15, y: 0, w: 5, h: 1 },
    { id: 'rows', type: 'table', x: 0, y: 2, w: 12, h: 6, columns: [{ key: 'name', title: 'Name' }, { key: 'nested.v', title: 'V' }], onSelect: [{ do: 'set', target: 'detail', from: 'rows.selected' }] },
    { id: 'detail', type: 'json', value: 'none', x: 13, y: 2, w: 8, h: 6 },
    { id: 'pick', type: 'dropdown', x: 0, y: 9, w: 6, h: 1 },
    { id: 'sel', type: 'button', text: 'Open {{rows.selected.name}}', x: 7, y: 9, w: 6, h: 1, onClick: [{ do: 'open', url: `${A}/item/{{rows.selected.id}}` }] },
    { id: 'other', type: 'button', text: 'Other site', x: 14, y: 9, w: 4, h: 1, onClick: [{ do: 'request', url: `${B}/data` }, { do: 'set', target: 'detail', from: 'response.json' }] },
    { id: 'failbtn', type: 'button', text: 'Fail', x: 0, y: 10, w: 3, h: 1, onClick: [{ do: 'request', url: `${A}/fail` }, { do: 'status', text: 'should not run' }] },
    { id: 'keptbtn', type: 'button', text: 'Keep going', x: 46, y: 16, w: 4, h: 1, onClick: [{ do: 'request', url: `${A}/fail`, continueOnError: true }, { do: 'status', text: 'went on after the failure' }] },
    { id: 'redir', type: 'button', text: 'Redirect', x: 4, y: 10, w: 3, h: 1, onClick: [{ do: 'request', url: `${A}/goaway` }] },
    { id: 'chain', type: 'button', text: 'Chain', x: 8, y: 10, w: 3, h: 1, onClick: [{ do: 'click', target: 'go' }, { do: 'status', text: 'chain done' }] },
    { id: 'ok', type: 'checkbox', text: 'Check me', x: 12, y: 10, w: 4, h: 1 },
    { id: 'st', type: 'status', x: 0, y: 12, w: 20, h: 4 },
    { id: 'mathlbl', type: 'label', text: "{{ (2 + 3) * 4 }}|{{ rows | sum('nested.v') }}|{{ 'a' + 'b' }}|{{ rows | count > 2 ? 'many' : 'few' }}", x: 22, y: 0, w: 10, h: 1 },
    { id: 'many', type: 'textbox', multiline: true, value: 'carol\ndave', remember: false, x: 22, y: 2, w: 6, h: 3 },
    { id: 'people', type: 'table', columns: [{ key: 'alias' }, { key: 'name' }], x: 22, y: 6, w: 10, h: 5 },
    { id: 'loop', type: 'button', text: 'Loop', x: 22, y: 12, w: 4, h: 1, onClick: [
      { do: 'set', target: 'people', value: '' },
      { do: 'keep', name: 'n', value: '{{0}}' },
      { do: 'each', in: '{{many}}', as: 'who2', steps: [
        { do: 'request', url: `${A}/api/user/{{who2}}` },
        { do: 'addrow', target: 'people', value: { alias: '{{who2}}', name: '{{response.json.name}}' } },
        { do: 'keep', name: 'n', value: '{{n + 1}}' },
      ] },
      { do: 'if', left: '{{n}}', op: 'gte', right: '2', then: [{ do: 'status', text: 'looked up {{n}} people, {{people | count}} rows' }], else: [{ do: 'status', text: 'too few' }] },
    ] },
    { id: 'askbtn', type: 'button', text: 'Ask', x: 27, y: 12, w: 3, h: 1, onClick: [{ do: 'confirm', text: 'Really, {{who | trim}}?' }, { do: 'status', text: 'confirmed' }] },
    { id: 'stopbtn', type: 'button', text: 'Stop', x: 31, y: 12, w: 3, h: 1, onClick: [{ do: 'stop', text: 'stopped early' }, { do: 'status', text: 'after stop' }] },
    { id: 'when', type: 'date', value: '2026-03-04', remember: false, x: 22, y: 14, w: 6, h: 1, onChange: [{ do: 'status', text: 'day {{when}}' }] },
    { id: 'lnk', type: 'link', text: 'Profile of {{who | trim}}', url: `${A}/users/{{who | trim}}`, x: 29, y: 14, w: 6, h: 1 },
    { id: 'lnk2', type: 'link', text: 'Odd link', url: '{{jsurl}}', x: 36, y: 14, w: 4, h: 1 },
    { id: 'mkjs', type: 'button', text: 'Bad open', x: 36, y: 15, w: 4, h: 1, onClick: [{ do: 'keep', name: 'jsurl', value: 'javascript:alert(1)' }, { do: 'open', url: '{{jsurl}}' }] },
    { id: 'pb', type: 'progress', value: '{{rows | count}}', max: '4', x: 22, y: 16, w: 8, h: 1 },
    { id: 'bdg', type: 'badge', text: '{{rows | count}} rows', tone: 'green', x: 31, y: 16, w: 4, h: 1 },
    { id: 'pic', type: 'image', src: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', x: 22, y: 18, w: 4, h: 3 },
    { id: 'div1', type: 'divider', x: 27, y: 18, w: 6, h: 1 },
    { id: 'ticklbl', type: 'label', text: 'ticks {{ticks}}', x: 34, y: 18, w: 5, h: 1 },
    { id: 'keybtn', type: 'button', text: 'Key', key: 'Alt+K', menu: true, x: 34, y: 20, w: 4, h: 1, onClick: [{ do: 'status', text: 'key pressed' }] },
    { id: 'dl', type: 'button', text: 'Download', x: 41, y: 0, w: 4, h: 1, onClick: [{ do: 'download', from: 'rows', name: 'rows-{{today}}.csv', format: 'csv' }] },
    { id: 'cpt', type: 'button', text: 'Copy table', x: 41, y: 2, w: 4, h: 1, onClick: [{ do: 'copy', from: 'rows', format: 'table' }] },
    { id: 'ntf', type: 'button', text: 'Tell me', x: 41, y: 4, w: 4, h: 1, onClick: [
      { do: 'notify', text: 'hi {{who | trim}}' }, { do: 'sound', kind: 'done' }, { do: 'tab', title: 'Done!', badge: '{{rows | count}}', blink: true }, { do: 'status', text: 'after alerts' }] },
    { id: 'codelbl', type: 'label', text: 'no code yet', x: 41, y: 9, w: 8, h: 1 },
    { id: 'codebtn', type: 'button', text: 'Code', x: 41, y: 10, w: 4, h: 1, onClick: [
      { do: 'code', input: '{{many | lines}}', as: 'made', code: `const got = await request("${A}/api/user/" + input[0]);\nset("codelbl", got.json.name);\nlog("code saw", input.length, "lines");\nawait wait(0.01);\nreturn { loud: shout(values.who.trim()), n: input.length, first: get("many").split("\\n")[0], re: /^(\\w)/.exec(input[1])[1] };` },
      { do: 'status', text: 'code: {{made.loud}} {{made.n}} {{made.first}} {{made.re}}' },
    ] },
    { id: 'relbtn', type: 'button', text: 'Own site', x: 46, y: 9, w: 4, h: 1, onClick: [{ do: 'request', url: '/api/user/rel', as: 'rel' }, { do: 'code', code: 'return (await request("/api/user/rel2")).json.name;', as: 'rel2' }, { do: 'status', text: 'own site: {{rel.json.name}} + {{rel2}}' }] },
    { id: 'guard', type: 'image', src: `${A}/pic/guarded.png`, x: 46, y: 6, w: 2, h: 2 },
    { id: 'asks', type: 'button', text: 'Who asks', x: 46, y: 11, w: 4, h: 1, onClick: [{ do: 'request', url: '/api/whoasks', as: 'g' }, { do: 'request', method: 'POST', url: '/api/whoasks', body: { a: 1 }, as: 'p' }, { do: 'status', text: 'asks: {{g.json.referer}} {{g.json.origin}} / {{p.json.referer}} {{p.json.origin}}' }] },
    { id: 'follow', type: 'button', text: 'Follow', x: 46, y: 13, w: 3, h: 1, onClick: [{ do: 'request', url: '/api/user/zed', as: 'fol' }, { do: 'status', text: 'followed' }] },
    { id: 'followlbl', type: 'label', text: 'Name: {{fol.json.name}}', x: 46, y: 14, w: 6, h: 1 },
    { id: 'sitelbl', type: 'label', text: 'at {{site.host}} {{site.parts[1]}}', x: 46, y: 12, w: 6, h: 1 },
    { id: 'codebad', type: 'button', text: 'Throws', x: 46, y: 10, w: 4, h: 1, onClick: [{ do: 'code', code: 'throw new Error("boom " + values.max);' }, { do: 'status', text: 'after boom' }] },
    { id: 'upload', type: 'file', accept: '.csv', x: 41, y: 6, w: 8, h: 2, onChange: [{ do: 'set', target: 'people', from: 'upload' }, { do: 'status', text: 'loaded {{upload | count}} rows, total {{upload | sum("score")}}' }] },
  ],
};
fs.writeFileSync(path.join(tmp, 'pages/test-page.json'), JSON.stringify(testPage, null, 2) + '\n');
// A port nobody listens on: other Banana Studio servers may be running on this machine, and a
// test that got one of their ports would drive their builder instead of its own.
const freePort = async (from, span) => {
  for (let n = 0; n < 200; n++) {
    const port = from + Math.floor(Math.random() * span);
    if (await new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); })) return port;
  }
  throw new Error(`no free port from ${from} to ${from + span - 1} for the test server`);
};
const PORT = await freePort(7800, 100);
server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, BANANA_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', (c) => { serverOut += c; });
server.stderr.on('data', (c) => { serverOut += c; });
for (let i = 0; i < 50 && !serverOut.includes('builder:'); i++) await sleep(100);
if (!serverOut.includes(`builder: http://127.0.0.1:${PORT}`)) {
  console.log(`ERROR the test's own server did not start on port ${PORT}: ${serverOut.trim()}`);
  clearTimeout(guard);
  server.kill('SIGTERM');
  siteA.close(); siteB.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}
const BUILDER = `http://127.0.0.1:${PORT}`;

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
// Waits for something on this side (a file on disk) to become true.
const untilNode = async (fn, ms = 6000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if (fn()) return true; } catch (e) { /* file being written */ }
    await sleep(100);
  }
  return false;
};

// ---------- real input: the mouse and keyboard events a person makes ----------
// The middle of an element (scrolled into view first), from an expression that finds it.
const pos = async (sid, expr) => {
  const p = await evaluate(sid, `(() => { const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error(`nothing on the page for: ${expr.slice(0, 160)}`);
  return p;
};
const mouse = (sid, type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra }, sid);
async function click(sid, p, times = 1) {
  await mouse(sid, 'mouseMoved', p.x, p.y, { button: 'none', buttons: 0 });
  for (let n = 1; n <= times; n++) {
    await mouse(sid, 'mousePressed', p.x, p.y, { clickCount: n });
    await mouse(sid, 'mouseReleased', p.x, p.y, { clickCount: n });
  }
}
async function drag(sid, from, to, steps = 8) {
  await mouse(sid, 'mouseMoved', from.x, from.y, { button: 'none', buttons: 0 });
  await mouse(sid, 'mousePressed', from.x, from.y);
  for (let k = 1; k <= steps; k++) await mouse(sid, 'mouseMoved', from.x + ((to.x - from.x) * k) / steps, from.y + ((to.y - from.y) * k) / steps);
  await mouse(sid, 'mouseReleased', to.x, to.y);
}
const KEYS = { Enter: 13, Backspace: 8, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
async function press(sid, key, { meta = false, shift = false, alt = false, ctrl = false } = {}) {
  const modifiers = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (meta ? 4 : 0) | (shift ? 8 : 0);
  const named = KEYS[key] !== undefined;
  const code = named ? key : `Key${key.toUpperCase()}`;
  const vk = named ? KEYS[key] : key.toUpperCase().charCodeAt(0);
  const k = !named && shift ? key.toUpperCase() : key;
  const text = key === 'Enter' ? '\r' : undefined;
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, text }, sid);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers }, sid);
}
const typeText = (sid, text) => send('Input.insertText', { text }, sid);

// A request made by the harness on behalf of the page: follows redirects, adds the browser's cookies.
async function harnessRequest(sid, r) {
  let url = r.url, method = r.method || 'GET', body = r.body !== undefined ? r.body : r.data;
  for (let hop = 0; hop < 10; hop++) {
    const { cookies } = await send('Network.getCookies', { urls: [url] }, sid);
    const headers = { ...(r.headers || {}) };
    if (cookies.length) headers.Cookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const res = await fetch(url, { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : body, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location'), url).href; method = 'GET'; body = undefined; continue;
    }
    const hs = {};
    res.headers.forEach((v, k) => { hs[k] = v; });
    if (r.responseType === 'arraybuffer') return { status: res.status, url, headers: hs, text: '', base64: Buffer.from(await res.arrayBuffer()).toString('base64') };
    return { status: res.status, url, headers: hs, text: await res.text() };
  }
  throw new Error('too many redirects');
}

// prompts: answers for the page's prompt() dialogs, in order.
async function openTab(url, { inject, binding, onBinding, prompts, bindings = {} } = {}) {
  if (binding) bindings = { ...bindings, [binding]: onBinding };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];
  listeners.push(async (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Runtime.bindingCalled' && bindings[m.params.name]) bindings[m.params.name](sessionId, JSON.parse(m.params.payload));
    if (m.method === 'Page.javascriptDialogOpening') {
      dialogs.push(`${m.params.type}: ${m.params.message}`);
      await send('Page.handleJavaScriptDialog', { accept: true, promptText: (prompts && prompts.shift()) || '' }, sessionId);
    }
  });
  for (const d of ['Page', 'Runtime', 'Network']) await send(`${d}.enable`, {}, sessionId);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId); // focus works as in a front window
  for (const name of Object.keys(bindings)) await send('Runtime.addBinding', { name }, sessionId);
  if (inject) await send('Page.addScriptToEvaluateOnNewDocument', { source: inject }, sessionId);
  await send('Page.navigate', { url }, sessionId);
  await until(sessionId, 'location.href !== "about:blank" && document.readyState === "complete"', 10000);
  return { sid: sessionId, targetId, errors };
}

// Stand-ins for Tampermonkey's GM_* functions, for the real bridge: the storage is shared
// between tabs (a change in one tab reaches the others' listeners), and calls are made by
// the harness with the browser's cookies.
const gmStore = {};
const gmTabs = new Set();
const gmCalls2 = [];
const gmShim = () => `(() => {
  const cache = ${JSON.stringify(gmStore)};
  const listeners = {};
  window.GM_getValue = (k, d) => (k in cache ? JSON.parse(JSON.stringify(cache[k])) : d);
  window.GM_setValue = (k, v) => { cache[k] = v; window.gmSet(JSON.stringify({ k, v })); };
  window.GM_addValueChangeListener = (k, fn) => { (listeners[k] = listeners[k] || []).push(fn); return 1; };
  window.__gmRemote = (k, v) => { const old = cache[k]; cache[k] = v; for (const fn of listeners[k] || []) fn(k, old, v, true); };
  window.__menu = []; window.GM_registerMenuCommand = (text, fn) => { window.__menu.push({ text, fn }); };
  let n = 0; const waiting = {};
  window.GM_xmlhttpRequest = (d) => { const id = 'g' + (++n); waiting[id] = d; window.gmCall(JSON.stringify({ id, request: { method: d.method, url: d.url, headers: d.headers, data: d.data, responseType: d.responseType } })); };
  window.__gmReply = (id, ok, r, err) => { const d = waiting[id]; delete waiting[id];
    if (ok) d.onload({ status: r.status, finalUrl: r.url, responseHeaders: Object.entries(r.headers).map(([k, v]) => k + ': ' + v).join('\\r\\n'), responseText: r.text, response: r.base64 !== undefined ? Uint8Array.from(atob(r.base64), (ch) => ch.charCodeAt(0)).buffer : r.text });
    else d.onerror({ error: err }); };
})();\n`;
const gmBindings = (onCall) => ({
  gmSet: async (sid, { k, v }) => {
    gmStore[k] = v;
    for (const other of gmTabs) if (other !== sid) send('Runtime.evaluate', { expression: `window.__gmRemote && __gmRemote(${JSON.stringify(k)}, ${JSON.stringify(v)})` }, other).catch(() => {});
  },
  gmCall: async (sid, { id, request }) => {
    onCall(`${request.method} ${request.url}`);
    try {
      const r = await harnessRequest(sid, request);
      await send('Runtime.evaluate', { expression: `__gmReply(${JSON.stringify(id)}, true, ${JSON.stringify(r)})` }, sid);
    } catch (e) {
      await send('Runtime.evaluate', { expression: `__gmReply(${JSON.stringify(id)}, false, null, ${JSON.stringify(String(e))})` }, sid);
    }
  },
});

const exportShimFor = () => `(() => {
  window.GM_getValue = (k) => { const v = localStorage.getItem('gm:' + k); return v === null ? undefined : JSON.parse(v); };
  window.GM_setValue = (k, v) => localStorage.setItem('gm:' + k, JSON.stringify(v));
  window.GM_xmlhttpRequest = () => {};
})();\n`;

function finish(code) {
  clearTimeout(guard);
  try { chrome?.kill('SIGKILL'); } catch (e) { /* gone */ }
  try { server?.kill('SIGTERM'); } catch (e) { /* gone */ }
  siteA?.close(); siteB?.close();
  setTimeout(() => { fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); }, 300);
}

let exported = '';
const dialogs = [];
try {
  // ======== A: the builder, with a stand-in bridge ========
  const { buildBridge, loadRuntime } = createRequire(import.meta.url)(path.join(tmp, 'lib/export.js'));
  const bridgeText = buildBridge(loadRuntime());
  const bridgeShim = `(() => {
    window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; // the harness opens the site tab itself
    window.__notes = [];
    const N = window.Notification;
    if (N) window.Notification = class extends N { constructor(title, o) { super(title, o); window.__notes.push(title + ': ' + (o && o.body)); } };
  })();`;
  const bridgeCalls = [];
  await openTab(`${A}/login`); // the stand-in site's session cookie, as a signed-in browser has
  const prompts = [];
  const b = await openTab(`${BUILDER}/#test-page`, { inject: gmShim() + bridgeShim + bridgeText, prompts, bindings: gmBindings((call) => bridgeCalls.push(call)) });
  const sid = b.sid;
  gmTabs.add(sid);
  await send('Page.bringToFront', {}, sid);
  fs.mkdirSync(path.join(tmp, 'downloads'));
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(tmp, 'downloads') });
  await send('Browser.grantPermissions', { origin: BUILDER, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite', 'notifications'] });
  const S = 'document.getElementById("stageHost").shadowRoot';
  const q = (sel) => `${S}.querySelector(${JSON.stringify(sel)})`;
  const byId = (id) => `document.getElementById(${JSON.stringify(id)})`;
  const settingsFor = () => evaluate(sid, `document.querySelector('#props h2')?.firstChild?.textContent || ''`);
  // A small page run out of sight in the builder's tab: the runtime alone, with calls to this server's practice site.
  // "body" is the inside of an async function that has app, root (the page's shadow root) and pause(ms).
  const mini = (page, body) => evaluate(sid, `(async () => { const host = document.createElement('div'); host.style.cssText = 'position: fixed; left: -9000px; top: 0; width: 900px; height: 600px;'; document.body.append(host);
    const app = Banana.mount(host, ${JSON.stringify({ title: 'Mini', host: BUILDER, path: '/banana/mini', theme: 'light', grid: 24, version: '0.0.0', ...page })},
      { name: 'mini:' + Date.now(), embedded: true, start: true, request: (req) => directRequest({ ...req, url: new URL(req.url, location.origin).href }) });
    const root = host.shadowRoot; const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    try { ${body} } finally { app.stop(); app.destroy(); host.remove(); } })()`);

  // ---- A1: opening the builder ----
  yes('the builder lists the pages', await until(sid, `[...document.querySelectorAll('#pageList li[data-name]')].map((l) => l.dataset.name).join(',') === 'find-people,org-chart,test-page'`));
  yes('the bridge shows as on', await until(sid, `${byId('bridge')}.textContent.includes('on')`));
  yes('the test page opens from the address', await until(sid, `document.querySelector('#pageList li.on')?.dataset.name === 'test-page'`));
  yes('the preview shows every component', await until(sid, `${S} && ${S}.querySelectorAll('.bn-c').length === ${testPage.components.length}`), await evaluate(sid, `${S} ? ${S}.querySelectorAll('.bn-c').length : 0`));
  yes('the page checks out', await until(sid, `${byId('sbProblems')}.textContent === 'NO PROBLEMS'`), await evaluate(sid, `${byId('sbProblems')}.textContent`));
  const shown = await evaluate(sid, `(() => {
    const vis = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
    const tab = (n) => vis(document.querySelector('.tab[data-tab="' + n + '"]'));
    return { props: tab('props'), json: tab('json'), exportTab: tab('export'), help: tab('help'),
      banner: vis(${byId('banner')}), install: vis(${byId('openScript')}), openPage: vis(${byId('openPage')}),
      palette: [...document.querySelectorAll('#palette .pal-group')].map((g) => g.dataset.group + ':' + [...g.querySelectorAll('.pal-item')].map((p) => p.dataset.type).join(',')).join(' | '),
      boxes: document.querySelectorAll('#overlay .ov-box').length,
      grid: ${byId('stage')}.classList.contains('grid'),
      buttonFont: getComputedStyle(${q('.bn-button')}).fontFamily, textFont: getComputedStyle(${q('.bn-root')}).fontFamily };
  })()`);
  yes('the Look tab shows first; JSON, Export and Help stay hidden', (await evaluate(sid, `document.querySelector('.tabs button[data-tab="props"]').textContent`)) === 'Look' && shown.props && !shown.json && !shown.exportTab && !shown.help, JSON.stringify({ props: shown.props, json: shown.json, exportTab: shown.exportTab, help: shown.help }));
  const words = await evaluate(sid, `({ help: ${byId('helpText')}.textContent, undo: ${byId('undo')}.title, redo: ${byId('redo')}.title, hint: document.querySelector('#props > .hint')?.textContent || '', wires: document.querySelector('label.check select#wiresMode').parentElement.title })`);
  yes('Help and the hints name the keys with Ctrl, and no ⌘', !/⌘/.test(JSON.stringify(words)) && words.help.includes('Ctrl+D duplicates') && words.undo === 'Undo (Ctrl+Z)' && words.redo === 'Redo (Ctrl+Shift+Z)' && words.hint.includes('Ctrl+Z undoes'), JSON.stringify(words).slice(0, 300));
  yes('Help says logic lives inside each part, and no longer describes steps', words.help.includes('Go inside ›') && words.help.includes('What it does lives inside it') && !/Add a step|When clicked|Run JavaScript/.test(words.help) && !/step/.test(words.wires), words.help.slice(0, 200));
  yes('the "changed on disk" strip and the install links stay hidden', !shown.banner && !shown.install && !shown.openPage, JSON.stringify({ banner: shown.banner, install: shown.install, openPage: shown.openPage }));
  yes('the components are in groups', shown.palette === 'Layout:panel,groupbox,divider | Inputs:textbox,dropdown,checkbox,date,file | Actions:button,link | Display:label,badge,progress,image,table,json,status', shown.palette);
  yes('Design mode: the grid shows, and every component has a box to grab', shown.grid && shown.boxes === testPage.components.length, `grid ${shown.grid}, ${shown.boxes} boxes`);
  yes('buttons use the page font', shown.buttonFont === shown.textFont, shown.buttonFont);

  // ---- A1b: finding components, folding groups, resizing the columns ----
  const visibleItems = () => evaluate(sid, `[...document.querySelectorAll('#palette .pal-item')].filter((i) => i.offsetParent).map((i) => i.dataset.type).join(',')`);
  await click(sid, await pos(sid, byId('paletteSearch')));
  await typeText(sid, 'tab');
  yes('typing in "Find a component" shows only what matches', await until(sid, `[...document.querySelectorAll('#palette .pal-item')].filter((i) => i.offsetParent).map((i) => i.dataset.type).join(',') === 'table'`), await visibleItems());
  await press(sid, 'Escape');
  yes('Esc clears the search', (await until(sid, `[...document.querySelectorAll('#palette .pal-item')].filter((i) => i.offsetParent).length === 17`)) && (await evaluate(sid, `${byId('paletteSearch')}.value`)) === '');
  await click(sid, await pos(sid, `document.querySelector('.pal-group[data-group="Layout"] .pal-head')`));
  yes('clicking a group\'s name folds it', await until(sid, `document.querySelector('.pal-group[data-group="Layout"]').classList.contains('closed') && !document.querySelector('.pal-item[data-type="panel"]').offsetParent`));
  const width = (sel) => evaluate(sid, `Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().width)`);
  const height = (sel) => evaluate(sid, `Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().height)`);
  const split = (k) => `document.querySelector('.splitter[data-split="${k}"]')`;
  const before = { right: await width('aside.side'), left: await width('nav.left'), pages: await height('section.pages') };
  let sp = await pos(sid, split('right'));
  await drag(sid, sp, { x: sp.x - 120, y: sp.y });
  sp = await pos(sid, split('left'));
  await drag(sid, sp, { x: sp.x + 60, y: sp.y });
  sp = await pos(sid, split('pages'));
  await drag(sid, sp, { x: sp.x, y: sp.y + 50 });
  const after = { right: await width('aside.side'), left: await width('nav.left'), pages: await height('section.pages') };
  yes('dragging the lines between the columns resizes them', after.right === before.right + 120 && after.left === before.left + 60 && after.pages === before.pages + 50, `${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  await evaluate(sid, 'window.__beforeReload = true');
  await send('Page.reload', {}, sid);
  await until(sid, `!window.__beforeReload && document.readyState === 'complete' && typeof state !== 'undefined' && state.name === 'test-page' && !!${S} && ${S}.querySelectorAll('.bn-c').length === ${testPage.components.length}`);
  const kept = { right: await width('aside.side'), left: await width('nav.left'), pages: await height('section.pages') };
  yes('...and the sizes and the folded group are remembered after a reload', JSON.stringify(kept) === JSON.stringify(after) && (await evaluate(sid, `!!document.querySelector('.pal-group[data-group="Layout"].closed')`)), JSON.stringify(kept) + ' ' + b.errors.slice(0, 3).join(' | '));
  for (const k of ['right', 'left', 'pages']) await click(sid, await pos(sid, split(k)), 2);
  const reset = { right: await width('aside.side'), left: await width('nav.left'), pages: await height('section.pages') };
  yes('double-clicking a line puts its column back', JSON.stringify(reset) === JSON.stringify(before), JSON.stringify(reset));
  await click(sid, await pos(sid, `document.querySelector('.pal-group[data-group="Layout"] .pal-head')`));
  yes('clicking the folded group\'s name opens it again', await until(sid, `!!document.querySelector('.pal-item[data-type="panel"]').offsetParent`));
  await until(sid, `${byId('bridge')}.textContent.includes('on')`);

  // ---- A2: Run mode, with real clicks and typing ----
  await click(sid, await pos(sid, byId('modeRun')));
  yes('the page\'s "When the page opens" steps run in Run mode', await until(sid, `${q('[data-id="st"]')}.textContent.includes('page opened')`));
  yes('...and its "Every few minutes" steps run on their timer', await until(sid, `/ticks [2-9]/.test(${q('[data-id="ticklbl"]')}.textContent)`, 8000), await evaluate(sid, `${q('[data-id="ticklbl"]')}.textContent`));
  await press(sid, 'k', { alt: true });
  yes('a button\'s shortcut presses it', await until(sid, `${q('[data-id="st"]')}.textContent.includes('key pressed')`));
  yes('Run mode lets clicks through to the page and hides the grid', await until(sid, `${byId('overlay')}.classList.contains('run') && !${byId('stage')}.classList.contains('grid') && ${byId('sbMode')}.textContent === 'RUN'`));
  await click(sid, await pos(sid, q('[data-id="who"] input')));
  yes('a click reaches the text box', await until(sid, `${S}.activeElement === ${q('[data-id="who"] input')}`));
  await typeText(sid, ' alice ');
  await press(sid, 'Enter');
  yes('Enter in the text box runs the button: the table fills', await until(sid, `${S}.querySelectorAll('[data-id="rows"] tbody tr').length === 2`), await evaluate(sid, `${S}.querySelectorAll('[data-id="rows"] tbody tr').length`));
  const cells = await evaluate(sid, `[...${S}.querySelectorAll('[data-id="rows"] tbody tr:first-child td')].map((t) => t.textContent)`);
  yes('table columns, including a nested field', JSON.stringify(cells) === '["alice-1","1"]', JSON.stringify(cells));
  const notPictures = (calls) => calls.filter((c) => !c.includes('/pic/'));
  yes('the call went through the bridge with the token', notPictures(bridgeCalls).join(' | ') === `GET ${A}/token | POST ${A}/api/echo`, bridgeCalls.join(' | '));
  yes('the label updates from the table', await until(sid, `${q('[data-id="count"]')}.textContent === '2 rows'`));
  yes('the dropdown got options from the answer', await until(sid, `[...${q('[data-id="pick"] select')}.options].map((o) => o.value + '=' + o.textContent).join(',') === 'i1=alice-1,i2=alice-2'`));
  yes('the status bar shows the calls and the message', await until(sid, `${q('[data-id="st"]')}.textContent.includes('2 rows for  alice ') && ${q('[data-id="st"]')}.textContent.includes('POST 200')`), await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 160)`));
  const echoLine = log.filter((l) => l.startsWith('A POST /api/echo')).pop() || '';
  yes('the stand-in site got the cookie and the token', echoLine.includes('cookies=[session]') && echoLine.includes('token=TOK-1'), echoLine);

  // A dropdown's list is drawn by the system, outside the page, so it's changed the way the list would change it.
  await evaluate(sid, `(() => { const s = ${q('[data-id="max"] select')}; s.value = '3'; s.dispatchEvent(new Event('change')); return true; })()`);
  yes('a dropdown change runs its steps', await until(sid, `${q('[data-id="st"]')}.textContent.includes('max is 3')`));
  await click(sid, await pos(sid, q('[data-id="go"]')));
  yes('a click on the button: the number filter sends a number, 3 rows now', await until(sid, `${S}.querySelectorAll('[data-id="rows"] tbody tr').length === 3`));
  yes('the "once" token is fetched only once', tokenCalls === 1, `${tokenCalls} token calls`);
  await click(sid, await pos(sid, `${S}.querySelectorAll('[data-id="rows"] tbody tr')[1]`));
  yes('clicking a row fills the JSON box', await until(sid, `${q('[data-id="detail"]')}.textContent.includes('"id": "i2"')`));
  yes('a button label can use the selected row', await until(sid, `${q('[data-id="sel"]')}.textContent === 'Open alice-2'`));
  await click(sid, await pos(sid, q('[data-id="failbtn"]')));
  yes('a failed call is shown and stops the next steps', await until(sid, `${q('[data-id="st"]')}.textContent.includes('GET 500') && ${q('[data-id="st"]')}.textContent.includes('boom on the server')`) && !(await evaluate(sid, `${q('[data-id="st"]')}.textContent.includes('should not run')`)));
  // "Keep going if it fails": the line is amber and says so, and neither the page nor the builder calls it a stop.
  await evaluate(sid, `(select('keptbtn'), true)`);
  await click(sid, await pos(sid, q('[data-id="keptbtn"]')));
  yes('a failed call with "Keep going if it fails" runs the next steps', await until(sid, `${q('[data-id="st"]')}.textContent.includes('went on after the failure')`), await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 160)`));
  const keptLine = await evaluate(sid, `(() => { const k = ${q('[data-id="st"] .kept')}; const e = ${q('[data-id="st"] .err')}; const l = state.app.log().find((x) => x.kept);
    return { text: k ? k.textContent : '', n: ${S}.querySelectorAll('[data-id="st"] .kept').length, color: k ? getComputedStyle(k).color : '', red: e ? getComputedStyle(e).color : '', line: l || null }; })()`);
  yes('...its status line ends in ". Kept going.", is marked kept, and is drawn amber, not red', keptLine.n === 1 && /GET 500 .*boom on the server\. Kept going\.$/.test(keptLine.text) && !!keptLine.line && keptLine.line.kept === true && keptLine.line.ok === false
    && keptLine.line.text.endsWith('. Kept going.') && !!keptLine.color && !!keptLine.red && keptLine.color !== keptLine.red, JSON.stringify(keptLine));
  const keptRun = await evaluate(sid, `[...state.lastRuns].filter(([k]) => k.startsWith('keptbtn|')).map(([, r]) => r.ok)`);
  yes('...and the builder keeps both steps as having run fine, not as a failure that stopped them', keptRun.length === 2 && keptRun.every((ok) => ok === true) && !(await evaluate(sid, `${byId('sbMsg')}.classList.contains('err')`)), JSON.stringify(keptRun));
  await evaluate(sid, `(select(null), true)`);
  await click(sid, await pos(sid, q('[data-id="redir"]')));
  yes('a call sent on to another site says to sign in', await until(sid, `${q('[data-id="st"]')}.textContent.includes('was sent on to [::1]')`));
  await click(sid, await pos(sid, q('[data-id="chain"]')));
  yes('a button can start another button', await until(sid, `${q('[data-id="st"]')}.textContent.includes('chain done')`));
  yes('sums, filters with values, and a ? b : c inside {{ }}', await until(sid, `${q('[data-id="mathlbl"]')}.textContent === '20|6|ab|many'`), await evaluate(sid, `${q('[data-id="mathlbl"]')}.textContent`));
  const callsBeforeLoop = bridgeCalls.length;
  await click(sid, await pos(sid, q('[data-id="loop"]')));
  yes('For each calls once per line and adds a row each time', await until(sid, `[...${S}.querySelectorAll('[data-id="people"] tbody tr')].map((r) => r.textContent).join(',') === 'carolName of carol,daveName of dave'`)
    && bridgeCalls.slice(callsBeforeLoop).join(' | ') === `GET ${A}/api/user/carol | GET ${A}/api/user/dave`, bridgeCalls.slice(callsBeforeLoop).join(' | '));
  yes('Keep a value counts, and If picks its Then steps', await until(sid, `${q('[data-id="st"]')}.textContent.includes('looked up 2 people, 2 rows')`), await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 120)`));
  await click(sid, await pos(sid, q('[data-id="askbtn"]')));
  yes('Ask "Are you sure?" asks, and goes on after OK', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('confirmed')`)) && dialogs.some((d) => d === 'confirm: Really, alice?'), dialogs.join(' | '));
  await click(sid, await pos(sid, q('[data-id="stopbtn"]')));
  yes('Stop here stops the steps after it', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('stopped early')`)) && !(await evaluate(sid, `${q('[data-id="st"]')}.textContent.includes('after stop')`)));
  const callsBeforeCode = bridgeCalls.length;
  await click(sid, await pos(sid, q('[data-id="codebtn"]')));
  yes('Run JavaScript: the code gets its input and the values, calls, sets a component, uses a library, and its result goes on to the next step',
    (await until(sid, `${q('[data-id="st"]')}.textContent.includes('code: ALICE! 2 carol d')`)) && (await evaluate(sid, `${q('[data-id="codelbl"]')}.textContent`)) === 'Name of carol'
    && bridgeCalls.slice(callsBeforeCode).join() === `GET ${A}/api/user/carol` && (await evaluate(sid, `${q('[data-id="st"]')}.textContent.includes('code saw 2 lines')`)),
    await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 200)`));
  const callsBeforeRel = bridgeCalls.length;
  await click(sid, await pos(sid, q('[data-id="relbtn"]')));
  yes('an address like /api/x goes to the page\'s own site, in a call step and in code', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('own site: Name of rel + Name of rel2')`))
    && bridgeCalls.slice(callsBeforeRel).join() === `GET ${A}/api/user/rel,GET ${A}/api/user/rel2`, bridgeCalls.slice(callsBeforeRel).join());
  yes('a picture its site refuses to the builder\'s page is fetched through the bridge, marked as coming from the page\'s site, and shows',
    (await until(sid, `${q('[data-id="guard"] img')}.naturalWidth === 1 && ${q('[data-id="guard"] img')}.src.startsWith('data:image/png;base64,')`))
    && log.includes(`A picture referer=${A}/`) && bridgeCalls.includes(`GET ${A}/pic/guarded.png`),
    `${log.filter((l) => l.startsWith('A picture')).join(' | ')} / ${await evaluate(sid, `(() => { const i = ${q('[data-id="guard"] img')}; return i.naturalWidth + ' ' + i.src.slice(0, 40); })()`)} / ${bridgeCalls.filter((c) => c.includes('/pic/')).join()}`);
  await click(sid, await pos(sid, q('[data-id="follow"]')));
  yes('a label that shows a call\'s answer follows it at once, with no step putting it there', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('followed')`)) && (await evaluate(sid, `${q('[data-id="followlbl"]')}.textContent`)) === 'Name: Name of zed', await evaluate(sid, `${q('[data-id="followlbl"]')}.textContent`));
  yes('in the preview, {{site}} is the address the page will live at, not the builder\'s', (await evaluate(sid, `${q('[data-id="sitelbl"]')}.textContent`)) === `at ${new URL(A).host} test`, await evaluate(sid, `${q('[data-id="sitelbl"]')}.textContent`));
  await click(sid, await pos(sid, q('[data-id="asks"]')));
  const askLine = `asks: ${A}/banana/test - / ${A}/banana/test ${A}`;
  yes('calls to the page\'s own site say where they come from, as they will after export', await until(sid, `${q('[data-id="st"]')}.textContent.includes(${JSON.stringify(askLine)})`), await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 160)`));
  await click(sid, await pos(sid, q('[data-id="codebad"]')));
  yes('...and code that throws stops the steps and says why', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('JavaScript: boom 3')`)) && !(await evaluate(sid, `${q('[data-id="st"]')}.textContent.includes('after boom')`)),
    await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 160)`));
  const csp = await evaluate(sid, `fetch('/').then((r) => r.headers.get('content-security-policy'))`);
  yes('the builder still forbids eval: its page allows only its own scripts', /default-src 'self'/.test(csp) && !/unsafe-eval|script-src/.test(csp), csp);
  await click(sid, await pos(sid, q('[data-id="dl"]')));
  const csvName = `rows-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}.csv`;
  const csvFile = path.join(tmp, 'downloads', csvName);
  yes('Download as a file saves the table as CSV', (await untilNode(() => fs.existsSync(csvFile) && fs.readFileSync(csvFile, 'utf8').startsWith('id,name,nested\ni1,alice-1,"{""v"":1}"'))),
    fs.existsSync(csvFile) ? fs.readFileSync(csvFile, 'utf8').slice(0, 80) : `${fs.readdirSync(path.join(tmp, 'downloads')).join(',') || 'no file'}`);
  await click(sid, await pos(sid, q('[data-id="cpt"]')));
  await until(sid, `${q('[data-id="st"]')}.textContent.includes('Copied 3 rows')`);
  const pasted = await evaluate(sid, 'navigator.clipboard.readText()');
  yes('Copy as a table puts rows that paste into Excel', pasted.startsWith('id\tname\tnested\ni1\talice-1\t'), JSON.stringify(pasted.slice(0, 60)));
  await click(sid, await pos(sid, q('[data-id="ntf"]')));
  yes('notification, sound and tab steps run', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('after alerts')`))
    && (await evaluate(sid, `window.__notes.includes('Test page: hi alice')`))
    && (await evaluate(sid, `${q('[data-id="st"]')}.textContent.includes('The tab would show: "Done!", 3 on its icon, blinking until you look')`)),
    JSON.stringify(await evaluate(sid, `({ notes: window.__notes, st: ${q('[data-id="st"]')}.textContent.slice(0, 160) })`)));
  const csvIn = path.join(tmp, 'people.csv');
  fs.writeFileSync(csvIn, 'alias,score\ncarol,3\n"dave, jr",4\n');
  const { result: fileInput } = await send('Runtime.evaluate', { expression: q('[data-id="upload"] input') }, sid);
  await send('DOM.enable', {}, sid);
  const { node } = await send('DOM.describeNode', { objectId: fileInput.objectId }, sid);
  await send('DOM.setFileInputFiles', { files: [csvIn], backendNodeId: node.backendNodeId }, sid);
  yes('a CSV picked in the File picker becomes rows (quotes and commas kept)', (await until(sid, `${q('[data-id="st"]')}.textContent.includes('loaded 2 rows, total 7')`))
    && (await until(sid, `[...${S}.querySelectorAll('[data-id="people"] tbody tr td:first-child')].map((t) => t.textContent).join('|') === 'carol|dave, jr'`)),
    await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 120)`));
  yes('a date picker that remembers an empty date still starts with its own date', await (async () => {
    const d = { ...testPage, components: [{ id: 'd1', type: 'date', value: '2026-07-08', x: 0, y: 0, w: 6, h: 1 }] };
    return (await evaluate(sid, `(() => { const host = document.createElement('div'); document.body.append(host);
      const app = Banana.mount(host, ${JSON.stringify(d)}, { storage: { get: () => '', set: () => {} }, embedded: true });
      const v = host.shadowRoot.querySelector('[data-id="d1"] input').value; app.destroy(); host.remove(); return v; })()`)) === '2026-07-08';
  })());
  const emptyPic = await mini({ components: [{ id: 'alias', type: 'textbox', remember: false, x: 0, y: 0, w: 8, h: 1 }, { id: 'photo', type: 'image', src: '/practice/photo/{{alias}}.svg', x: 0, y: 2, w: 4, h: 4 }] },
    `const img = root.querySelector('[data-id="photo"] img'); const first = { hidden: img.hidden, src: img.getAttribute('src'), value: app.get('photo') };
     const box = root.querySelector('[data-id="alias"] input'); box.value = 'mchen'; box.dispatchEvent(new Event('input', { bubbles: true }));
     for (let n = 0; n < 60 && !(img.getAttribute('src') && img.complete && img.naturalWidth > 0); n++) await pause(50);
     const typed = { hidden: img.hidden, src: img.getAttribute('src'), drawn: img.complete && img.naturalWidth > 0 };
     box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); await pause(60);
     return { first, typed, again: { hidden: img.hidden, src: img.getAttribute('src') } };`);
  yes('an Image whose address names a value that is still empty shows no picture, not a broken one', emptyPic.first.hidden === true && emptyPic.first.src === null && emptyPic.first.value === '', JSON.stringify(emptyPic.first));
  yes('...shows the picture once the value is typed, and none again when it is emptied', emptyPic.typed.hidden === false && emptyPic.typed.src === '/practice/photo/mchen.svg' && emptyPic.typed.drawn === true
    && emptyPic.again.hidden === true && emptyPic.again.src === null, JSON.stringify(emptyPic));
  yes('a date picker starts with its date', (await evaluate(sid, `${q('[data-id="when"] input')}.value`)) === '2026-03-04');
  await evaluate(sid, `(() => { const i = ${q('[data-id="when"] input')}; i.value = '2026-05-06'; i.dispatchEvent(new Event('change')); return true; })()`);
  yes('...and runs its steps when changed', await until(sid, `${q('[data-id="st"]')}.textContent.includes('day 2026-05-06')`));
  yes('a link fills in its text and address', await until(sid, `${q('[data-id="lnk"]')}.textContent === 'Profile of alice' && ${q('[data-id="lnk"]')}.getAttribute('href') === ${JSON.stringify(`${A}/users/alice`)}`),
    await evaluate(sid, `${q('[data-id="lnk"]')}.outerHTML.slice(0, 200)`));
  yes('a progress bar and a badge follow their values', await until(sid, `${q('[data-id="pb"] .pct')}.textContent === '75%' && ${q('[data-id="bdg"] span')}.textContent === '3 rows'`),
    await evaluate(sid, `${q('[data-id="pb"] .pct')}.textContent + ' / ' + ${q('[data-id="bdg"] span')}.textContent`));
  yes('an image shows its picture', await evaluate(sid, `(${q('[data-id="pic"] img')}.getAttribute('src') || '').startsWith('data:image/png') && !${q('[data-id="pic"] img')}.hidden && ${q('[data-id="pic"] img')}.complete`));
  await click(sid, await pos(sid, q('[data-id="mkjs"]')));
  yes('javascript: addresses are never opened or linked', (await until(sid, `${q('[data-id="st"]')}.textContent.includes("won't open")`)) && !(await evaluate(sid, `${q('[data-id="lnk2"]')}.hasAttribute('href')`)),
    await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 100)`));
  await click(sid, await pos(sid, byId('modeDesign')));
  const ticksAtDesign = async () => evaluate(sid, `${q('[data-id="ticklbl"]')}.textContent`);
  await until(sid, `${byId('sbMode')}.textContent === 'DESIGN'`);
  const t0 = await ticksAtDesign();
  await sleep(2600);
  yes('Design mode stops the timer', (await ticksAtDesign()) === t0, `${t0} -> ${await ticksAtDesign()}`);
  yes('back in Design mode, what the page loaded stays', await until(sid, `${byId('sbMode')}.textContent === 'DESIGN' && ${byId('stage')}.classList.contains('grid')`) && (await evaluate(sid, `${S}.querySelectorAll('[data-id="rows"] tbody tr').length`)) === 3);

  // ---- A3: changes on disk (an agent or an editor), and the JSON tab ----
  const file = path.join(tmp, 'pages/test-page.json');
  const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
  disk.components.find((c) => c.id === 'count').text = '{{rows | length}} rows (edited on disk)';
  fs.writeFileSync(file, JSON.stringify(disk, null, 2) + '\n');
  yes('a change on disk shows up in the preview', await until(sid, `${q('[data-id="count"]')}.textContent === '3 rows (edited on disk)'`, 6000), await evaluate(sid, `${q('[data-id="count"]')}.textContent`));
  yes('...and keeps what was typed and loaded', (await evaluate(sid, `${q('[data-id="who"] input')}.value`)) === ' alice ' && (await evaluate(sid, `${S}.querySelectorAll('[data-id="rows"] tbody tr').length`)) === 3);
  yes('...and the JSON tab has the new text', await until(sid, `${byId('editor')}.value.includes('edited on disk')`));
  await click(sid, await pos(sid, `document.querySelector('.tabs button[data-tab="json"]')`));
  await click(sid, await pos(sid, byId('editor')));
  await evaluate(sid, `(() => { const e = ${byId('editor')}; e.value = e.value.replace('"Test page"', '"Test page"x'); e.dispatchEvent(new Event('input')); return true; })()`);
  yes('a JSON mistake is reported', await until(sid, `${byId('problems')}.textContent.includes('Not valid JSON')`));
  await sleep(1000);
  const afterMistake = fs.readFileSync(file, 'utf8');
  yes('...the preview keeps the last good page, and the file is left alone', (await evaluate(sid, `${S}.querySelectorAll('.bn-c').length`)) === testPage.components.length && afterMistake.includes('(edited on disk)') && !afterMistake.includes('"Test page"x'));
  await evaluate(sid, `(() => { const e = ${byId('editor')}; e.value = e.value.replace('"Test page"x', '"Test page 2"'); e.dispatchEvent(new Event('input')); return true; })()`);
  yes('fixed JSON is saved by itself', (await untilNode(() => fs.readFileSync(file, 'utf8').includes('"title": "Test page 2"'))) && (await until(sid, `${byId('sbState')}.textContent === 'SAVED'`)));

  await click(sid, await pos(sid, byId('export')));
  const exportShown = await until(sid, `${byId('exportResult')}.textContent.includes('File:     dist/test-page.user.js')`);
  yes('after an export, the Export tab and its links show', await evaluate(sid, `(() => { const vis = (el) => getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
    return vis(document.querySelector('.tab[data-tab="export"]')) && !vis(document.querySelector('.tab[data-tab="json"]')) && vis(${byId('openScript')}) && vis(${byId('openPage')}); })()`));
  yes('Export writes dist/test-page.user.js and shows it', exportShown && fs.existsSync(path.join(tmp, 'dist/test-page.user.js')),
    exportShown ? '' : JSON.stringify(await evaluate(sid, `({ result: ${byId('exportResult')}.textContent, msg: ${byId('sbMsg')}.textContent })`)) + ' server: ' + serverOut.split('\n').slice(-6).join(' / '));
  exported = fs.readFileSync(path.join(tmp, 'dist/test-page.user.js'), 'utf8');
  yes('the export raised the version', exported.includes('// @version      0.0.1') && JSON.parse(fs.readFileSync(file, 'utf8')).version === '0.0.1');
  yes('the export lists the other site for @connect, and no empty @connect line', (exported.includes('// @connect      [::1]') || exported.includes('// @connect      ::1')) && !/^\/\/ @connect\s*$/m.test(exported), (exported.match(/^\/\/ @connect.*$/gm) || []).join(' | '));

  // News of a change on disk that arrives late must not switch back to the page being left.
  // The builder asks for the changed file twice (to compare it, then to show it); the second
  // request is held back until the user has opened another page.
  const held = [];
  let holding = true;
  let asked = 0;
  listeners.push((m) => {
    if (m.sessionId !== sid || m.method !== 'Fetch.requestPaused') return;
    asked++;
    if (holding && asked === 2) held.push(m.params.requestId);
    else send('Fetch.continueRequest', { requestId: m.params.requestId }, sid).catch(() => {});
  });
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/pages/test-page', requestStage: 'Request' }] }, sid);
  const late = JSON.parse(fs.readFileSync(file, 'utf8'));
  late.description = 'changed on disk just before leaving';
  fs.writeFileSync(file, JSON.stringify(late, null, 2) + '\n');
  await untilNode(() => held.length > 0, 4000);
  await click(sid, await pos(sid, `document.querySelector('#pageList li[data-name="org-chart"]')`));
  const left = await until(sid, `state.name === 'org-chart' && ${S}.querySelectorAll('.bn-c').length > 0`);
  holding = false;
  for (const requestId of held) await send('Fetch.continueRequest', { requestId }, sid).catch(() => {});
  await sleep(1000);
  const showing = await evaluate(sid, 'state.name');
  yes('late news about the page being left doesn\'t switch back to it', left && held.length > 0 && showing === 'org-chart', `held ${held.length} of ${asked}, showing ${showing}`);
  await send('Fetch.disable', {}, sid);

  // ---- A4: a new page, built by dragging components ----
  const makeNew = async (name, site) => {
    await click(sid, await pos(sid, byId('newPage')));
    await until(sid, `!${byId('newDialog')}.hidden`);
    await click(sid, await pos(sid, byId('newName')));
    await typeText(sid, name);
    if (site) {
      await click(sid, await pos(sid, `document.querySelector('#newForm input[value="site"]').closest('label')`));
      await click(sid, await pos(sid, byId('newSite')));
      await typeText(sid, site);
    }
    await click(sid, await pos(sid, byId('newMake')));
  };
  await makeNew('drag-test');
  const dt = path.join(tmp, 'pages/drag-test.json');
  yes('New makes a page and opens it, on the Look tab', await until(sid, `document.querySelector('#pageList li.on')?.dataset.name === 'drag-test' && ${S}.querySelectorAll('.bn-c').length === 2 && !document.querySelector('.tab[data-tab="props"]').hidden`) && fs.existsSync(dt));
  const comp = (id) => JSON.parse(fs.readFileSync(dt, 'utf8')).components.find((c) => c.id === id);
  const at = (id) => { const c = comp(id); return c ? JSON.stringify([c.x, c.y, c.w, c.h]) : 'none'; };
  const box = (id) => `document.querySelector('#overlay .ov-box[data-id="${id}"]')`;
  const handle = (id, dir) => `document.querySelector('#overlay .ov-box[data-id="${id}"] .ov-handle.h-${dir}')`;
  const pal = (type) => `document.querySelector('#palette .pal-item[data-type="${type}"]')`;
  const G = 24;
  const cellCenter = (cx, cy) => evaluate(sid, `(() => { const r = ${byId('overlay')}.getBoundingClientRect(); return { x: r.left + 16 + ${cx} * ${G} + ${G / 2}, y: r.top + 16 + ${cy} * ${G} + ${G / 2} }; })()`);
  const selectedIs = (id) => until(sid, `document.querySelector('#props h2')?.firstChild?.textContent === ${JSON.stringify(id)}`);

  // Drag a text box from the palette onto cell (2, 2), looking at the drop preview on the way.
  const from = await pos(sid, pal('textbox'));
  const to = await cellCenter(2, 2);
  await mouse(sid, 'mouseMoved', from.x, from.y, { button: 'none', buttons: 0 });
  await mouse(sid, 'mousePressed', from.x, from.y);
  for (let k = 1; k <= 8; k++) await mouse(sid, 'mouseMoved', from.x + ((to.x - from.x) * k) / 8, from.y + ((to.y - from.y) * k) / 8);
  const midDrag = await evaluate(sid, `({ ghost: !!document.querySelector('.ghost'), drop: !!document.querySelector('#overlay .ov-box.drop'), coords: ${byId('coords')}.textContent })`);
  await mouse(sid, 'mouseReleased', to.x, to.y);
  yes('dragging from the palette shows where it will land', midDrag.ghost && midDrag.drop && midDrag.coords.startsWith('[x 2, y 2,'), JSON.stringify(midDrag));
  yes('...and drops a text box on that cell, selected', (await until(sid, `!!${q('[data-id="text1"] input')} && !document.querySelector('.ghost') && !document.querySelector('#overlay .ov-box.drop')`)) && (await settingsFor()) === 'text1', await settingsFor());
  yes('the new component is saved to the file by itself', await untilNode(() => at('text1') === '[2,2,8,1]'), at('text1'));
  await drag(sid, await pos(sid, pal('label')), await cellCenter(2, 4));
  yes('a label dropped on cell (2, 4)', await untilNode(() => at('label1') === '[2,4,6,1]'), at('label1'));
  const countBefore = await evaluate(sid, 'state.page.components.length');
  await drag(sid, await pos(sid, pal('panel')), await pos(sid, `document.querySelector('aside.side')`));
  await sleep(300);
  yes('dropping on the Look side adds nothing', (await evaluate(sid, 'state.page.components.length')) === countBefore);
  await click(sid, await pos(sid, pal('button')), 2);
  yes('double-clicking a palette item adds it below the rest', await untilNode(() => at('button1') === '[1,19,5,1]'), at('button1'));

  // Move and resize with the mouse.
  let p = await pos(sid, box('button1'));
  await drag(sid, p, { x: p.x + 11 * G, y: p.y - 17 * G });
  yes('dragging a component moves it, cell by cell', await untilNode(() => at('button1') === '[12,2,5,1]'), at('button1'));
  p = await pos(sid, handle('button1', 'e'));
  await drag(sid, p, { x: p.x + 2 * G, y: p.y });
  yes('dragging its right edge makes it wider', await untilNode(() => at('button1') === '[12,2,7,1]'), at('button1'));
  p = await pos(sid, handle('button1', 'nw'));
  await drag(sid, p, { x: p.x - G, y: p.y - G });
  yes('dragging its top-left corner grows it up and left', await untilNode(() => at('button1') === '[11,1,8,2]'), at('button1'));

  // The keyboard.
  await press(sid, 'ArrowRight');
  await press(sid, 'ArrowDown', { shift: true });
  yes('arrow keys move it, Shift+arrows resize it', await untilNode(() => at('button1') === '[12,1,8,3]'), at('button1'));
  await press(sid, 'd', { meta: true });
  yes('⌘D duplicates it below itself', (await untilNode(() => at('button2') === '[12,4,8,3]')) && (await selectedIs('button2')), at('button2'));
  await press(sid, 'Backspace');
  yes('Delete removes it', (await untilNode(() => at('button2') === 'none')) && !(await evaluate(sid, `!!${box('button2')}`)));
  await press(sid, 'z', { meta: true });
  yes('⌘Z brings it back', (await untilNode(() => at('button2') === '[12,4,8,3]')) && (await until(sid, `!!${box('button2')}`)));
  await press(sid, 'z', { meta: true, shift: true });
  yes('⌘⇧Z deletes it again', await untilNode(() => at('button2') === 'none'), at('button2'));
  await press(sid, 'z', { ctrl: true });
  yes('Ctrl+Z works the same', await untilNode(() => at('button2') === '[12,4,8,3]'), at('button2'));
  await press(sid, 'z', { ctrl: true, shift: true });
  yes('...and Ctrl+Shift+Z', await untilNode(() => at('button2') === 'none'), at('button2'));

  // A panel carries what's inside it; a click inside a selected panel picks what's there.
  p = await cellCenter(26, 0);
  await drag(sid, p, { x: p.x + G, y: p.y + G });
  const moved = () => [at('frame'), at('text1'), at('label1'), at('button1'), at('status')].join(' ');
  yes('dragging a panel takes along what is inside it', await untilNode(() => moved() === '[1,1,30,14] [3,3,8,1] [3,5,6,1] [13,2,8,3] [0,15,30,3]'), moved());
  yes('...and selects the panel', (await settingsFor()) === 'frame', await settingsFor());
  await click(sid, await pos(sid, box('label1')));
  yes('a click inside the selected panel selects what is there', await selectedIs('label1'), await settingsFor());

  // The door to a part's inside, against a stand-in for the inside canvas (builder/inside/canvas.js)
  // that notes every call made to it. Its Esc listener sits on the body, so it runs before the
  // builder's own key handler, as the canvas's (loaded first) would.
  const STAND_IN = `(() => { const v = { calls: [], id: null,
    open(id) { this.calls.push('open:' + id); this.id = id; document.body.classList.add('inside-open'); },
    close() { const id = this.id; this.calls.push('close:' + id); this.id = null; document.body.classList.remove('inside-open'); if (window.insideClosed) window.insideClosed(id); },
    isOpen() { return this.id; },
    refresh() { this.calls.push('refresh:' + this.id); },
    stepRan(ev) { this.calls.push('step:' + ev.phase + ':' + ev.from + ':' + ((ev.step && ev.step.node) || '')); } };
    document.body.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && v.id) v.close(); });
    window.InsideView = v; return true; })()`;
  await evaluate(sid, STAND_IN);
  const doorCalls = () => evaluate(sid, `InsideView.calls.filter((c) => !c.startsWith('step:')).join(' ')`);
  const doorIs = (want) => until(sid, `InsideView.calls.filter((c) => !c.startsWith('step:')).join(' ') === ${JSON.stringify(want)}`);
  await click(sid, await pos(sid, box('label1')), 2);
  yes('double-clicking a part on the stage goes inside it', (await doorIs('open:label1')) && (await evaluate(sid, `document.body.classList.contains('inside-open')`)), await doorCalls());
  await press(sid, 'Escape');
  yes('Esc while inside is the canvas\'s: it goes back out, and the part stays selected', (await doorIs('open:label1 close:label1')) && (await selectedIs('label1')), `${await doorCalls()} / ${await settingsFor()}`);
  await press(sid, 'Enter');
  yes('Enter on the selected part goes inside it', await doorIs('open:label1 close:label1 open:label1'), await doorCalls());
  await press(sid, 'Backspace');
  await press(sid, 'ArrowRight');
  await sleep(300);
  yes('...and while inside, Delete and the arrows leave the outside alone', at('label1') === '[3,5,6,1]' && (await evaluate(sid, `!!state.page.components.find((c) => c.id === 'label1')`)), at('label1'));
  await evaluate(sid, 'InsideView.close(), true');
  await click(sid, await pos(sid, `document.querySelector('#props .look-head .go-inside')`));
  yes('the Go inside button at the top of the Look tab goes inside', await doorIs('open:label1 close:label1 open:label1 close:label1 open:label1'), await doorCalls());
  await evaluate(sid, 'InsideView.close(), InsideView.calls = [], true');

  // Look: the text is typed in the Look tab, and typing changes the page.
  await click(sid, await pos(sid, `document.querySelector('#props [data-main]')`));
  await evaluate(sid, 'document.activeElement.select(), true');
  await typeText(sid, 'Name shows here');
  yes('typing in the Look tab changes the page at once, and saves it', (await until(sid, `${q('[data-id="label1"]')}.textContent === 'Name shows here'`)) && (await untilNode(() => comp('label1').text === 'Name shows here')), comp('label1')?.text);
  // Insert value: a menu of what there is, each with what it holds; a click writes the braces.
  const menuRow = (path) => `document.querySelector('#valmenu .valrow[data-insert=${JSON.stringify(path)}]')`;
  await evaluate(sid, `${q('[data-id="text1"] input')}.value = 'carol', ${q('[data-id="text1"] input')}.dispatchEvent(new Event('input', { bubbles: true })), true`);
  await click(sid, await pos(sid, `document.querySelector('#props .insert-btn')`));
  yes('Insert value opens a menu that shows each part with what it holds now', await until(sid, `!!${menuRow('text1')} && ${menuRow('text1')}.querySelector('.desc').textContent === 'Text box: "carol"' && !!${menuRow('today')}`),
    await evaluate(sid, `[...document.querySelectorAll('#valmenu .valrow')].map((r) => r.dataset.insert + '=' + r.querySelector('.desc').textContent).join(' | ').slice(0, 300)`));
  await press(sid, 'Escape');
  await until(sid, `!document.getElementById('valmenu')`);
  await evaluate(sid, `${q('[data-id="text1"] input')}.value = '', ${q('[data-id="text1"] input')}.dispatchEvent(new Event('input', { bubbles: true })), true`);

  // Wire the button from inside, as the canvas does (window.applyInside): a call with the text
  // box's value in its address, its answer into the label, and an If on its status.
  await click(sid, await pos(sid, box('button1')));
  yes('clicking the button selects it', await selectedIs('button1'), await settingsFor());
  yes('a part with nothing inside shows Go inside with no count', await until(sid, `!!document.querySelector('#props .go-inside') && document.querySelector('#props .go-inside .inside-count').hidden && !document.querySelector('#overlay .ov-box[data-id="button1"] .ov-inside')`));
  const wireButton = `(() => { let g = Inside.insideOf(byId('button1')); const add = (kind, props, x, y) => { g = Inside.addNode(g, kind, { props, x, y }); return g.nodes[g.nodes.length - 1].id; };
    const call = add('request', { url: ${JSON.stringify(`${A}/api/user/{{text1}}`)} }, 320, 80);
    const put = add('set', { target: 'label1' }, 580, 80);
    const check = add('if', { op: 'lt', right: '400' }, 840, 80);
    const done = add('status', { text: 'Done' }, 1100, 40);
    const stop = add('stop', {}, 1100, 200);
    g = Inside.connect(g, ['@self', 'clicked'], [call, 'run']);
    g = Inside.connect(g, [call, 'done'], [put, 'run']);
    g = Inside.connect(g, [put, 'done'], [check, 'run']);
    g = Inside.connect(g, [check, 'yes'], [done, 'run']);
    g = Inside.connect(g, [check, 'no'], [stop, 'run']);
    g = Inside.connect(g, [call, 'json.name'], [put, 'value']);
    g = Inside.connect(g, [call, 'status'], [check, 'left']);
    applyInside('button1', g); return true; })()`;
  await evaluate(sid, wireButton);
  const doList = () => (comp('button1')?.onClick || []).map((st) => st.do).join(',');
  yes('window.applyInside puts the inside in and saves its compiled steps', await untilNode(() => doList() === 'request,set,if' && comp('button1').inside.nodes.length === 5 && comp('button1').onClick[0].url === `${A}/api/user/{{text1}}`), JSON.stringify(comp('button1')?.onClick));
  yes('...the Look tab shows no step editor for it, and Go inside counts what is inside', await until(sid, `document.querySelector('#props .go-inside .inside-count').textContent === '5' && !document.querySelector('#props .go-inside .inside-count').hidden
    && !document.querySelector('#props .step, #props select.add, #props .event') && !document.getElementById('props').textContent.includes('When clicked')`),
    await evaluate(sid, `document.getElementById('props').textContent.slice(0, 300)`));
  yes('...and the part shows a violet mark with the count on the stage', await until(sid, `document.querySelector('#overlay .ov-box[data-id="button1"] .ov-inside')?.textContent === '5'`));
  await click(sid, await pos(sid, byId('modeRun')));
  yes('...but not in Run mode', await until(sid, `!document.querySelector('#overlay .ov-inside')`));
  await click(sid, await pos(sid, byId('modeDesign')));
  await until(sid, `${byId('sbMode')}.textContent === 'DESIGN'`);
  await evaluate(sid, 'InsideView.open("button1"), true');
  await press(sid, 'z', { meta: true });
  yes('an undo while inside takes the edit back and draws the inside again', (await untilNode(() => doList() === '')) && (await doorIs('open:button1 refresh:button1')), `${doList()} / ${await doorCalls()}`);
  await press(sid, 'z', { meta: true, shift: true });
  yes('...and a redo too', (await untilNode(() => doList() === 'request,set,if')) && (await doorIs('open:button1 refresh:button1 refresh:button1')), `${doList()} / ${await doorCalls()}`);
  await evaluate(sid, 'InsideView.close(), InsideView.calls = [], true');

  // Rename the text box: the call follows.
  await click(sid, await pos(sid, box('text1')));
  await selectedIs('text1');
  const idInput = `document.querySelector('#props .f input[type=text]')`;
  await click(sid, await pos(sid, idInput));
  await evaluate(sid, `${idInput}.select(), true`);
  await typeText(sid, 'alias');
  await press(sid, 'Enter');
  yes('renaming text1 to alias renames it in the call too', await untilNode(() => comp('alias') && !comp('text1') && comp('button1').onClick[0].url === `${A}/api/user/{{alias}}`), JSON.stringify(comp('button1')?.onClick));
  yes('...and the Enter that ends the Id box doesn\'t go inside', !(await evaluate(sid, 'InsideView.isOpen()')) && (await doorCalls()) === '', await doorCalls());
  await click(sid, await pos(sid, box('button1')));
  await selectedIs('button1');
  // A shortcut, recorded by pressing it in the Shortcut box.
  await click(sid, await pos(sid, `document.querySelector('#props input.keybox')`));
  await press(sid, 'l', { alt: true });
  yes('pressing keys in the Shortcut box records them', (await until(sid, `document.querySelector('#props input.keybox').value === 'Alt+L'`)) && (await untilNode(() => comp('button1').key === 'Alt+L')), comp('button1')?.key);
  await click(sid, await pos(sid, `[...document.querySelectorAll('#props label.cb')].find((l) => l.textContent.includes('Tampermonkey menu')).querySelector('input')`));
  yes('...and the Tampermonkey menu box', await untilNode(() => comp('button1').menu === true));

  // The Look section: a fill color, corners, bold; copy the look to another part; the page's own look.
  const lookEl = `document.querySelector('#props .look-edit')`;
  const pick = (n, color) => evaluate(sid, `(() => { const i = ${lookEl}.querySelectorAll('.color input[type=color]')[${n}]; i.value = '${color}'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const css = (id, prop) => evaluate(sid, `getComputedStyle(${q(`[data-id="${id}"]`)}).${prop}`);
  await pick(1, '#ff6600');
  yes('a Fill color changes the button at once', await until(sid, `getComputedStyle(${q('[data-id="button1"]')}).backgroundColor === 'rgb(255, 102, 0)'`), await css('button1', 'backgroundColor'));
  await click(sid, await pos(sid, `${lookEl}.querySelectorAll('input.num')[2]`));
  await typeText(sid, '12');
  await click(sid, await pos(sid, `[...${lookEl}.querySelectorAll('button.toggle')].find((b) => b.textContent === 'B')`));
  yes('corners and bold too', (await until(sid, `getComputedStyle(${q('[data-id="button1"]')}).borderRadius === '12px' && getComputedStyle(${q('[data-id="button1"]')}).fontWeight === '700'`)),
    `${await css('button1', 'borderRadius')} ${await css('button1', 'fontWeight')}`);
  yes('...saved as the button\'s look', await untilNode(() => JSON.stringify(comp('button1').look) === JSON.stringify({ background: '#ff6600', radius: 12, bold: true })), JSON.stringify(comp('button1')?.look));
  await click(sid, await pos(sid, `[...${lookEl}.querySelectorAll('button')].find((b) => b.textContent === 'Copy look')`));
  await click(sid, await pos(sid, box('label1')));
  await selectedIs('label1');
  await click(sid, await pos(sid, `[...document.querySelectorAll('#props .look-edit button')].find((b) => b.textContent === 'Paste look')`));
  yes('Copy look and Paste look give the label the same look', (await untilNode(() => JSON.stringify(comp('label1').look) === JSON.stringify(comp('button1').look)))
    && (await until(sid, `getComputedStyle(${q('[data-id="label1"]')}).backgroundColor === 'rgb(255, 102, 0)'`)), JSON.stringify(comp('label1')?.look));
  await click(sid, await pos(sid, `[...document.querySelectorAll('#props .look-edit button')].find((b) => b.textContent === 'Clear look')`));
  yes('Clear look takes it off again', (await untilNode(() => comp('label1').look === undefined)) && (await until(sid, `getComputedStyle(${q('[data-id="label1"]')}).backgroundColor === 'rgba(0, 0, 0, 0)'`)), await css('label1', 'backgroundColor'));
  await press(sid, 'Escape');
  await until(sid, `document.querySelector('#props h2')?.textContent === 'Page'`);
  yes('the page\'s settings have no step lists, and their own Go inside', await until(sid, `!!document.querySelector('#props .look-head .go-inside[data-owner="@page"]') && !document.querySelector('#props .step, #props select.add, #props .event')
    && !document.getElementById('props').textContent.includes('When the page opens')`), await evaluate(sid, `JSON.stringify({ open: InsideView.isOpen(), sel: state.selected })`));
  await evaluate(sid, 'InsideView.calls = [], true');
  await click(sid, await pos(sid, `document.querySelector('#props .go-inside[data-owner="@page"]')`));
  yes('...which goes inside the page', await doorIs('open:@page'), await doorCalls());
  await evaluate(sid, 'InsideView.close(), true');
  yes('...and coming back out draws the page\'s settings again', await until(sid, `document.querySelector('#props h2')?.textContent === 'Page' && InsideView.calls.join(' ') === 'open:@page close:@page'`));
  await pick(0, '#00aa55');
  await pick(1, '#fdf6e3');
  await evaluate(sid, `(() => { const s = [...${lookEl}.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'serif')); s.value = 'serif'; s.dispatchEvent(new Event('change')); return true; })()`);
  yes('the page\'s look: accent color, page color and font', (await until(sid, `getComputedStyle(${q('.bn-root')}).getPropertyValue('--accent').trim() === '#00aa55' && getComputedStyle(${q('.bn-root')}).fontFamily.includes('Georgia') && getComputedStyle(${byId('stage')}).backgroundColor === 'rgb(253, 246, 227)'`))
    && (await untilNode(() => JSON.stringify(JSON.parse(fs.readFileSync(dt, 'utf8')).look) === JSON.stringify({ accent: '#00aa55', background: '#fdf6e3', font: 'serif' }))),
    JSON.stringify(JSON.parse(fs.readFileSync(dt, 'utf8')).look));
  await click(sid, await pos(sid, box('button1')));
  await selectedIs('button1');

  // Use it in Run mode.
  await click(sid, await pos(sid, byId('modeRun')));
  const aliasBox = q('[data-id="alias"] input');
  await click(sid, await pos(sid, aliasBox));
  await evaluate(sid, `${aliasBox}.select(), true`);
  await typeText(sid, 'dave');
  await click(sid, await pos(sid, q('[data-id="button1"]')));
  yes('in Run mode the new button works: the label shows the answer', await until(sid, `${q('[data-id="label1"]')}.textContent === 'Name of dave'`), await evaluate(sid, `${q('[data-id="label1"]')}.textContent`));
  await click(sid, await pos(sid, aliasBox));
  await evaluate(sid, `${aliasBox}.select(), true`);
  await typeText(sid, 'erin');
  await press(sid, 'l', { alt: true });
  yes('...its shortcut works while the cursor is in a text box', await until(sid, `${q('[data-id="label1"]')}.textContent === 'Name of erin'`), await evaluate(sid, `${q('[data-id="label1"]')}.textContent`));
  yes('...and its If step ran its Then step', await until(sid, `${q('[data-id="status"]')}.textContent.includes('Done')`), await evaluate(sid, `${q('[data-id="status"]')}.textContent.slice(0, 120)`));
  await click(sid, await pos(sid, aliasBox));
  const undoBefore = await evaluate(sid, 'state.undo.length');
  const textBefore = fs.readFileSync(dt, 'utf8');
  await press(sid, 'z', { meta: true });
  await sleep(900);
  yes('⌘Z while typing in the page leaves the design alone', (await evaluate(sid, 'state.undo.length')) === undoBefore && fs.readFileSync(dt, 'utf8') === textBefore);
  await click(sid, await pos(sid, byId('modeDesign')));

  // Changes on disk: shown at once, or a question while there are edits not saved yet.
  await until(sid, `${byId('sbState')}.textContent === 'SAVED'`);
  let d = JSON.parse(fs.readFileSync(dt, 'utf8'));
  d.components.find((c) => c.id === 'frame').title = 'Made on disk';
  fs.writeFileSync(dt, JSON.stringify(d, null, 2) + '\n');
  yes('a change on disk shows up at once', await until(sid, `${q('[data-id="frame"] .bn-titlebar')}.textContent === 'Made on disk'`));
  await click(sid, await pos(sid, box('label1')));
  await selectedIs('label1');
  await click(sid, await pos(sid, `document.querySelector('#props [data-main]')`));
  await until(sid, `document.activeElement?.dataset.main === '1'`);
  await evaluate(sid, `(() => { const i = document.activeElement; i.setSelectionRange(i.value.length, i.value.length); return true; })()`);
  await typeText(sid, ' (mine)');
  d = JSON.parse(fs.readFileSync(dt, 'utf8'));
  d.components.find((c) => c.id === 'frame').title = 'Second disk edit';
  fs.writeFileSync(dt, JSON.stringify(d, null, 2) + '\n');
  yes('a change on disk while editing asks which to keep', await until(sid, `!${byId('banner')}.hidden && ${byId('banner')}.textContent.includes('changed on disk')`));
  await sleep(1200);
  const waited = fs.readFileSync(dt, 'utf8');
  yes('...and saves nothing until then', waited.includes('Second disk edit') && !waited.includes('(mine)'));
  await click(sid, await pos(sid, `[...document.querySelectorAll('#banner button')].find((x) => x.textContent.startsWith('Keep'))`));
  yes('Keep my edits saves them over the file', (await untilNode(() => comp('label1').text === 'Name shows here (mine)' && comp('frame').title === 'Made on disk')) && (await until(sid, `${byId('banner')}.hidden && ${byId('sbState')}.textContent === 'SAVED'`)), `${comp('label1')?.text} / ${comp('frame')?.title}`);
  await click(sid, await pos(sid, byId('undo')));
  yes('the Undo button takes back the last edit', await untilNode(() => comp('label1').text === 'Name shows here'), comp('label1')?.text);
  await click(sid, await pos(sid, byId('redo')));
  yes('the Redo button puts it back', await untilNode(() => comp('label1').text === 'Name shows here (mine)'), comp('label1')?.text);

  // A call from a CDP Recorder recording: the noise is left out, and the call becomes a step with its recorded answer.
  const recFile = path.join(tmp, 'visit.json');
  const findCall = { method: 'POST', url: `${A}/api/find`, resourceType: 'Fetch', status: 200, mimeType: 'application/json',
    requestHeaders: { Cookie: 'a=b', 'User-Agent': 'x', 'sec-ch-ua': 'y', 'x-csrf-token': 'tok123', 'content-type': 'application/json' },
    requestBody: '{"operationName":"Find","q":"zed"}', responseHeaders: { 'Content-Type': 'application/json' }, responseBody: '{"people":[{"name":"zed"}]}' };
  fs.writeFileSync(recFile, JSON.stringify({ recorder: 'cdp', network: [
    { method: 'GET', url: `${A}/logo.png`, resourceType: 'Image', status: 200, mimeType: 'image/png' },
    { method: 'POST', url: 'https://metrics.example.com/1/events', resourceType: 'Fetch', status: 200 },
    { method: 'OPTIONS', url: `${A}/api/find`, resourceType: 'Other', status: 204 },
    { method: 'GET', url: `${A}/api/me`, resourceType: 'XHR', status: 200, mimeType: 'application/json', responseBody: '{}' },
    { method: 'GET', url: `${A}/api/me`, resourceType: 'XHR', status: 200, mimeType: 'application/json', responseBody: '{}' },
    findCall,
  ] }));
  await press(sid, 'Escape');
  await click(sid, await pos(sid, box('button1')));
  await selectedIs('button1');
  // The recording window stays in the builder for the inside's Call an API: opened here by hand.
  await evaluate(sid, `(recordingDialog((e) => { window.__rec = recordedCall(e); }), true)`);
  yes('the recording window opens', await until(sid, `!${byId('recDialog')}.hidden`));
  const { result: recInput } = await send('Runtime.evaluate', { expression: byId('recFile') }, sid);
  const { node: recNode } = await send('DOM.describeNode', { objectId: recInput.objectId }, sid);
  await send('DOM.setFileInputFiles', { files: [recFile], backendNodeId: recNode.backendNodeId }, sid);
  const recRows = `[...document.querySelectorAll('#recList .recrow')].map((r) => r.textContent)`;
  yes('...it lists the calls, without pictures, measuring and pre-flight calls, and repeats once', await until(sid, `${recRows}.length === 2 && ${recRows}[0].includes('api/me ×2') && ${recRows}[1].includes('api/find Find')`),
    JSON.stringify(await evaluate(sid, recRows)));
  await click(sid, await pos(sid, `[...document.querySelectorAll('#recList .recrow')].find((r) => r.textContent.includes('Find'))`));
  const recGot = await until(sid, `window.__rec && JSON.stringify(window.__rec)`);
  const rec = recGot ? JSON.parse(recGot) : {};
  yes('picking a call gives it as a step, without the browser\'s own headers, with its recorded answer and its token header', !!rec.step && JSON.stringify(rec.step) === JSON.stringify({ do: 'request', method: 'POST', url: `${A}/api/find`,
    headers: { 'x-csrf-token': 'tok123', 'content-type': 'application/json' }, body: { operationName: 'Find', q: 'zed' } }) && JSON.stringify(rec.answer.json) === '{"people":[{"name":"zed"}]}' && rec.tokens.join() === 'x-csrf-token'
    && (await evaluate(sid, `${byId('recDialog')}.hidden`)), recGot);

  // Guides: the page's outline and middle lines, and the Page width box.
  const GD = (sel) => `document.querySelector('#guides ${sel}')`;
  const partsWide = Math.max(...JSON.parse(fs.readFileSync(dt, 'utf8')).components.map((c) => c.x + c.w));
  yes('Design mode shows the page\'s outline, as wide as its parts, with a line through the middle each way', await until(sid, `!${byId('guides')}.hidden && ${GD('.frame')}.offsetWidth === ${partsWide} * 24
    && Math.abs(${GD('.vline')}.offsetLeft - (${GD('.frame')}.offsetLeft + ${GD('.frame')}.offsetWidth / 2)) < 1 && Math.abs(${GD('.hline')}.offsetTop - (${GD('.frame')}.offsetTop + ${GD('.frame')}.offsetHeight / 2)) < 1`),
    await evaluate(sid, `JSON.stringify({ w: ${GD('.frame')}.offsetWidth, v: ${GD('.vline')}.offsetLeft, hidden: ${byId('guides')}.hidden })`));
  // The part that reaches furthest right is centered once the page is as wide as twice its left edge plus its width.
  const far = JSON.parse(fs.readFileSync(dt, 'utf8')).components.filter((c) => !['panel', 'groupbox'].includes(c.type)).sort((a, b) => (b.x * 2 + b.w) - (a.x * 2 + a.w))[0];
  const setWide = far.x * 2 + far.w;
  await click(sid, await pos(sid, box(far.id)));
  await selectedIs(far.id);
  yes('...the middle line is plain while the selected part is off-center', setWide > partsWide && (await evaluate(sid, `!${GD('.vline')}.classList.contains('lit')`)), `${far.id}: ${setWide} vs ${partsWide}`);
  await press(sid, 'Escape');
  await until(sid, `document.querySelector('#props h2')?.textContent === 'Page'`);
  await click(sid, await pos(sid, byId('pageWidth')));
  await typeText(sid, String(setWide));
  yes('Page width makes the page wider than its parts, in the file and on the grid', (await untilNode(() => JSON.parse(fs.readFileSync(dt, 'utf8')).width === setWide)) && (await until(sid, `${GD('.frame')}.offsetWidth === ${setWide} * 24`)), `${JSON.parse(fs.readFileSync(dt, 'utf8')).width}`);
  await click(sid, await pos(sid, box(far.id)));
  await selectedIs(far.id);
  yes('...and the middle line lights up when the selected part is centered on it', await until(sid, `${GD('.vline')}.classList.contains('lit')`), `${far.id} ${setWide}`);
  const offCenter = JSON.parse(fs.readFileSync(dt, 'utf8')).components.find((c) => !['panel', 'groupbox'].includes(c.type) && c.x * 2 + c.w !== setWide);
  await click(sid, await pos(sid, box(offCenter.id)));
  await selectedIs(offCenter.id);
  yes('...and goes plain again for a part that isn\'t', await until(sid, `!${GD('.vline')}.classList.contains('lit')`), offCenter.id);
  await click(sid, await pos(sid, box('button1')));
  await selectedIs('button1');
  await evaluate(sid, `(() => { const c = ${byId('showGuides')}; c.click(); return true; })()`);
  yes('unticking Guides hides them, and that is remembered', (await until(sid, `${byId('guides')}.hidden`)) && (await evaluate(sid, `JSON.parse(localStorage.getItem('banana:builder-ui')).guides`)) === false);
  await evaluate(sid, `(() => { const c = ${byId('showGuides')}; c.click(); return true; })()`);
  await click(sid, await pos(sid, byId('modeRun')));
  yes('...and Run mode never shows them', await until(sid, `${byId('guides')}.hidden`));
  await click(sid, await pos(sid, byId('modeDesign')));
  await until(sid, `!${byId('guides')}.hidden`);

  // A note on a part (under its title).
  await click(sid, await pos(sid, `document.querySelector('#props > textarea.note')`));
  await typeText(sid, 'Says hello');
  yes('a part\'s note box saves its note', await untilNode(() => comp('button1').note === 'Says hello'), comp('button1')?.note);

  // A Script inside, after the If: what it returns goes into the label.
  await evaluate(sid, `(() => { let g = Inside.insideOf(byId('button1'));
    g = Inside.addNode(g, 'code', { x: 1100, y: 320, props: { code: 'return { up: String(input).toUpperCase(), n: values.alias.length };', input: '{{alias}}', as: 'made' } });
    const code = g.nodes[g.nodes.length - 1].id;
    g = Inside.addNode(g, 'set', { x: 1360, y: 320, props: { target: 'label1' } });
    const put = g.nodes[g.nodes.length - 1].id;
    g = Inside.connect(g, [g.nodes.find((n) => n.kind === 'if').id, 'done'], [code, 'run']);
    g = Inside.connect(g, [code, 'done'], [put, 'run']);
    g = Inside.connect(g, [code, 'result.up'], [put, 'value']);
    applyInside('button1', g); return true; })()`);
  const lastStep = () => { const l = comp('button1').onClick; return JSON.stringify(Object.fromEntries(Object.entries(l[l.length - 1]).filter(([k]) => k !== 'node').sort())); };
  yes('a Script and a Put into a part added inside come out as the last steps', await untilNode(() => doList() === 'request,set,if,code,set' && lastStep() === JSON.stringify({ do: 'set', target: 'label1', value: '{{made.up}}' })), `${doList()} ${lastStep()}`);
  yes('...which keeps the page free of problems', await until(sid, `${byId('selProblems')}.textContent === ''`), await evaluate(sid, `${byId('selProblems')}.textContent`));
  // Wires: what goes where, for the selected part by default.
  const wire = (from, to, kind) => `document.querySelector('#wires path.w.${kind}[data-from="${from}"][data-to="${to}"]')`;
  yes('wires show which part the selected button reads a value from, and nothing about its steps', await until(sid, `!${byId('wires')}.hidden && !!${wire('alias', 'button1', 'in')}
    && !document.querySelector('#wires path.w.out, #wires path.w.run, #wires .wire-page') && [...document.querySelectorAll('#wires .wire-label')].every((l) => l.classList.contains('in'))
    && [...document.querySelectorAll('#wires .wire-label.in')].some((l) => l.textContent === 'alias') && !${byId('wireLegend')}.hidden && ${byId('wireLegend')}.textContent === 'reads the value of'`),
    await evaluate(sid, `[...document.querySelectorAll('#wires path.w')].map((p) => p.dataset.from + '>' + p.dataset.to + ':' + p.dataset.kind).join(' ')`));
  const wireEnds = await evaluate(sid, `(() => { const p = ${wire('alias', 'button1', 'in')}; const t = p.getTotalLength(); const a = p.getPointAtLength(0), b = p.getPointAtLength(t); return [a.x, a.y, b.x, b.y]; })()`);
  const rectOfPart = async (id) => evaluate(sid, `(() => { const r = rectOf(byId('${id}')); return [r.left, r.top, r.width, r.height]; })()`);
  const [bl, bt, bw, bh] = await rectOfPart('button1');
  const [ll, lt, lw, lh] = await rectOfPart('alias');
  const onEdge = (x, y, [l, t, w, h]) => (Math.abs(x - l) < 1 || Math.abs(x - l - w) < 1 || Math.abs(y - t) < 1 || Math.abs(y - t - h) < 1) && x >= l - 1 && x <= l + w + 1 && y >= t - 1 && y <= t + h + 1;
  yes('...each wire runs from the edge of one part to the edge of the other', onEdge(wireEnds[0], wireEnds[1], [ll, lt, lw, lh]) && onEdge(wireEnds[2], wireEnds[3], [bl, bt, bw, bh]), JSON.stringify({ wireEnds, b: [bl, bt, bw, bh], a: [ll, lt, lw, lh] }));
  await evaluate(sid, `(() => { const s = ${byId('wiresMode')}; s.value = 'all'; s.dispatchEvent(new Event('change')); return true; })()`);
  await evaluate(sid, `(change((p) => { p.components.push({ id: 'echo', type: 'label', text: 'Saw {{label1}}', x: 2, y: 22, w: 6, h: 1 }); }), true)`);
  yes('All shows every part\'s wires, the others faint', (await until(sid, `!!${wire('alias', 'button1', 'in')} && !${wire('alias', 'button1', 'in')}.classList.contains('faint') && ${wire('label1', 'echo', 'in')}?.classList.contains('faint')`))
    && (await evaluate(sid, `JSON.parse(localStorage.getItem('banana:builder-ui')).wires`)) === 'all', await evaluate(sid, `[...document.querySelectorAll('#wires path.w')].map((p) => p.dataset.from + '>' + p.dataset.to + ':' + p.getAttribute('class')).join(' ')`));
  await evaluate(sid, `(change((p) => { p.components = p.components.filter((c) => c.id !== 'echo'); }), true)`);
  await evaluate(sid, `(() => { const s = ${byId('wiresMode')}; s.value = 'off'; s.dispatchEvent(new Event('change')); return true; })()`);
  yes('Off hides them', await until(sid, `${byId('wires')}.hidden && document.querySelectorAll('#wires path.w').length === 0 && ${byId('wireLegend')}.hidden`));
  await evaluate(sid, `(() => { const s = ${byId('wiresMode')}; s.value = 'selected'; s.dispatchEvent(new Event('change')); return true; })()`);
  await until(sid, `!!${wire('alias', 'button1', 'in')}`);
  await evaluate(sid, `(() => { window.__lit = []; new MutationObserver((ms) => { for (const m of ms) if (m.target.classList && m.target.classList.contains('live')) window.__lit.push(m.target.dataset.from + '>' + m.target.dataset.to + ':' + m.target.dataset.kind); })
    .observe(${byId('wires')}, { subtree: true, attributes: true, attributeFilter: ['class'] }); return true; })()`);
  await click(sid, await pos(sid, byId('modeRun')));
  await click(sid, await pos(sid, q('[data-id="button1"]')));
  yes('in Run mode the button runs the code and shows its result', await until(sid, `${q('[data-id="label1"]')}.textContent === 'ERIN'`), `${await evaluate(sid, `${q('[data-id="label1"]')}.textContent`)} / ${await evaluate(sid, `${q('[data-id="status"]')}.textContent.slice(0, 300)`)} / ${lastStep()}`);
  yes('...its wire lights up while it is used', await until(sid, `window.__lit.includes('alias>button1:in')`), JSON.stringify(await evaluate(sid, 'window.__lit')));
  yes('...and the builder keeps how each step last ran, with what it gave', await until(sid, `(() => { const mine = [...state.lastRuns].filter(([k]) => k.startsWith('button1|')).map(([, r]) => r);
      return mine.length >= 5 && mine.every((r) => r.ok) && mine.some((r) => (r.value || '').includes('made = {"up":"ERIN","n":4}')); })()`),
    await evaluate(sid, `JSON.stringify([...state.lastRuns].filter(([k]) => k.startsWith('button1|')).map(([, r]) => r.value)).slice(0, 400)`));
  yes('...and the inside hears each step start and end, by its component', await until(sid, `['n1', 'n2', 'n3', 'n4', 'n6', 'n7'].every((n) => InsideView.calls.includes('step:start:button1:' + n) && InsideView.calls.includes('step:end:button1:' + n))`),
    await evaluate(sid, `InsideView.calls.filter((c) => c.startsWith('step:')).slice(0, 14).join(' ')`));
  await click(sid, await pos(sid, byId('modeDesign')));
  // A library, added from a file in the page's settings.
  await press(sid, 'Escape');
  await until(sid, `document.querySelector('#props h2')?.textContent === 'Page'`);
  const { result: libInput } = await send('Runtime.evaluate', { expression: byId('libFile') }, sid);
  const { node: libNode } = await send('DOM.describeNode', { objectId: libInput.objectId }, sid);
  fs.writeFileSync(path.join(tmp, 'twice.js'), 'var twice = function (t) { return t + t; };\n');
  await send('DOM.setFileInputFiles', { files: [path.join(tmp, 'twice.js')], backendNodeId: libNode.backendNodeId }, sid);
  yes('a library picked from a file goes into libs/ and onto the page', (await untilNode(() => fs.existsSync(path.join(tmp, 'libs/twice.js')) && JSON.stringify(JSON.parse(fs.readFileSync(dt, 'utf8')).libraries) === '["twice.js"]'))
    && (await until(sid, `[...document.querySelectorAll('#props .librow b')].map((b) => b.textContent).join() === 'twice.js'`)), JSON.stringify(JSON.parse(fs.readFileSync(dt, 'utf8')).libraries));
  await click(sid, await pos(sid, box('button1')));
  await selectedIs('button1');

  await click(sid, await pos(sid, byId('export')));
  const dragFile = path.join(tmp, 'dist/drag-test.user.js');
  yes('Export writes dist/drag-test.user.js', (await until(sid, `${byId('exportResult')}.textContent.includes('File:     dist/drag-test.user.js')`)) && fs.existsSync(dragFile));
  const dragScript = fs.existsSync(dragFile) ? fs.readFileSync(dragFile, 'utf8') : '';
  yes('a menu button adds the Tampermonkey menu grant', dragScript.includes('// @grant        GM_registerMenuCommand'));
  yes('the export carries the page\'s JavaScript and its library', dragScript.includes('const CODE = {') && dragScript.includes('return { up: String(input).toUpperCase(), n: values.alias.length };') && dragScript.includes('var twice = function'));
  yes('the export carries the looks', dragScript.includes('"background": "#ff6600"') && dragScript.includes('"font": "serif"'));
  yes('...for its address on the site, with @connect for the API it calls', dragScript.includes('// @match        https://example.com/banana/drag-test*')
    && dragScript.includes('// @connect      127.0.0.1') && (dragScript.match(/^\/\/ @connect .*$/gm) || []).every((l) => /^\/\/ @connect      (127\.0\.0\.1|[\w.-]+\.example\.com)$/.test(l)) && !/^\/\/ @connect\s*$/m.test(dragScript),
  (dragScript.match(/^\/\/ @(match|connect).*$/gm) || []).join(' | '));
  yes('the builder page had no errors', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));

  // ======== A5: parts on an existing site, designed on the site in its own tab ========
  await makeNew('on-site', `${A}/site/users/carol`);
  const os = path.join(tmp, 'pages/on-site.json');
  const osPage = () => JSON.parse(fs.readFileSync(os, 'utf8'));
  const osComp = (id) => osPage().components.find((c) => c.id === id);
  yes('New: "On an existing site" makes a page that runs on that site\'s similar pages', (await untilNode(() => fs.existsSync(os)))
    && JSON.stringify([osPage().kind, osPage().match, osPage().designUrl]) === JSON.stringify(['site', [`${A}/site/users/*`], `${A}/site/users/carol`])
    && (await until(sid, `document.querySelector('#pageList li.on')?.dataset.name === 'on-site' && !${byId('siteBar')}.hidden`)), fs.existsSync(os) ? JSON.stringify(osPage()).slice(0, 200) : 'no file');
  await click(sid, await pos(sid, byId('designSite')));
  yes('Design on the site asks the bridge to start, and opens the site', (await untilNode(() => gmStore['banana:design'] && gmStore['banana:design'].origin === A))
    && (await evaluate(sid, `window.__opened[window.__opened.length - 1]`)) === `${A}/site/users/carol`);
  const site = await openTab(`${A}/site/users/carol`, { inject: gmShim() + bridgeText, bindings: gmBindings(() => {}) });
  gmTabs.add(site.sid);
  const ssid = site.sid;
  await send('Page.bringToFront', {}, ssid);
  const D = `document.querySelector('[data-banana-designer]')?.shadowRoot`;
  yes('the site tab shows the designer, and the builder knows', (await until(ssid, `!!${D} && !!${D}.querySelector('.bar')`)) && (await until(sid, `${byId('sbMsg')}.textContent.startsWith('Designing on')`)),
    await evaluate(sid, `${byId('sbMsg')}.textContent`));
  const chip = (name) => `[...${D}.querySelectorAll('.chip')].find((c) => c.textContent === ${JSON.stringify(name)})`;
  const modeBtn = (name) => `[...${D}.querySelectorAll('.seg button')].find((b) => b.textContent === ${JSON.stringify(name)})`;
  const rectOf = (expr) => evaluate(ssid, `(() => { const r = (${expr}).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; })()`);
  const hostOf = (id) => `document.querySelector('[data-banana-part="${id}"]')`;

  // In the page: a button dropped on the right part of the heading goes after it.
  let h1 = await rectOf(`document.querySelector('h1.name')`);
  const sideBtn = `[...${D}.querySelectorAll('.bar button')].find((b) => b.textContent === '⇄')`;
  await drag(ssid, await pos(ssid, chip('Button')), { x: h1.left + h1.width * 0.85, y: h1.top + h1.height / 2 });
  yes('In the page: a button dropped by the heading goes into the page after it', (await untilNode(() => JSON.stringify(osComp('button1')?.place) === JSON.stringify({ mode: 'in', anchor: 'h1.name', where: 'after' })))
    && (await until(ssid, `document.querySelector('h1.name').nextElementSibling?.dataset.bananaPart === 'button1'`)), JSON.stringify(osComp('button1')?.place));
  // Floating, over the search box.
  await click(ssid, await pos(ssid, sideBtn)); // the box moves to the left, off the search box
  await click(ssid, await pos(ssid, modeBtn('Floating')));
  const qBox = await rectOf(`document.getElementById('q')`);
  await drag(ssid, await pos(ssid, chip('Badge')), { x: qBox.left + 20, y: qBox.top + 10 });
  yes('Floating: a badge dropped on the search box hangs over it', (await untilNode(() => osComp('badge1')?.place?.mode === 'float' && osComp('badge1').place.anchor === '#q'))
    && (await until(ssid, `Math.abs(${hostOf('badge1')}.getBoundingClientRect().left - document.getElementById('q').getBoundingClientRect().left - ${JSON.stringify(10)}) <= 2`)), JSON.stringify(osComp('badge1')?.place));
  // On screen, near the bottom right corner.
  await click(ssid, await pos(ssid, modeBtn('On screen')));
  const vw = await evaluate(ssid, 'innerWidth');
  const vh = await evaluate(ssid, 'innerHeight');
  await drag(ssid, await pos(ssid, chip('Label')), { x: vw - 200, y: vh - 60 });
  yes('On screen: a label dropped near the bottom right keeps its distance from those edges', await untilNode(() => osComp('label1')?.place?.mode === 'fixed' && osComp('label1').place.right !== undefined && osComp('label1').place.bottom !== undefined),
    JSON.stringify(osComp('label1')?.place));
  // A panel after the bio, and a text box dropped inside it.
  await click(ssid, await pos(ssid, modeBtn('In the page')));
  await click(ssid, await pos(ssid, sideBtn)); // back to the right
  const bio = await rectOf(`document.querySelector('p.bio')`);
  await drag(ssid, await pos(ssid, chip('Panel')), { x: bio.left + bio.width * 0.75, y: bio.top + bio.height / 2 });
  await until(ssid, `!!${hostOf('panel1')} && ${hostOf('panel1')}.getBoundingClientRect().height > 50`);
  const pr = await rectOf(hostOf('panel1'));
  await drag(ssid, await pos(ssid, chip('Text box')), { x: pr.left + 40, y: pr.top + 60 });
  yes('a text box dropped onto your panel goes inside it', (await untilNode(() => { const t = osComp('text1'); const pn = osComp('panel1'); return t && !t.place && pn && t.x >= pn.x && t.y >= pn.y && t.x + t.w <= pn.x + pn.w && t.y + t.h <= pn.y + pn.h; }))
    && (await until(ssid, `!!${hostOf('panel1')}.shadowRoot.querySelector('[data-id="text1"] input')`)), JSON.stringify([osComp('panel1'), osComp('text1')]));
  // Clicking a part there selects it here; a change here shows there.
  await click(ssid, await pos(ssid, `[...${D}.querySelectorAll('.box')].find((b) => b.dataset.id === 'button1')`));
  yes('clicking a part on the site shows its settings in the builder', await selectedIs('button1'), await settingsFor());
  yes('...and a click doesn\'t move it', JSON.stringify(osComp('button1').place) === JSON.stringify({ mode: 'in', anchor: 'h1.name', where: 'after' }), JSON.stringify(osComp('button1').place));
  yes('...and the builder shows where it sits', await until(sid, `[...document.querySelectorAll('#props .placebox select')][0]?.value === 'in'`));
  await click(sid, await pos(sid, `document.querySelector('#props [data-main]')`));
  await evaluate(sid, `document.activeElement.select(), true`);
  await typeText(sid, 'Hello site');
  yes('a change in the builder shows on the site at once', await until(ssid, `${hostOf('button1')}.shadowRoot.querySelector('.bn-button').textContent === 'Hello site'`),
    await evaluate(ssid, `${hostOf('button1')}?.shadowRoot.querySelector('.bn-button').textContent`));
  // While designing, the site's own links don't work; Delete removes the selected part.
  await click(ssid, await pos(ssid, sideBtn)); // the box moves off the site's links
  const pathBefore = await evaluate(ssid, 'location.pathname');
  await click(ssid, await pos(ssid, `document.getElementById('home')`));
  await sleep(400);
  yes('while designing, clicking the site\'s links does nothing', (await evaluate(ssid, 'location.pathname')) === pathBefore);
  await click(ssid, await pos(ssid, `[...${D}.querySelectorAll('.box')].find((b) => b.dataset.id === 'label1')`));
  await press(ssid, 'Backspace');
  yes('Delete removes the selected part', await untilNode(() => !osComp('label1')), JSON.stringify(osPage().components.map((c) => c.id)));
  await click(ssid, await pos(ssid, `[...${D}.querySelectorAll('.bar button')].find((b) => b.textContent === 'Done')`));
  yes('Done closes the designer, and the builder hears it', (await until(ssid, `!document.querySelector('[data-banana-designer]')`)) && (await until(sid, `${byId('sbMsg')}.textContent === 'Done designing on the site.' && ${byId('designSite')}.textContent === 'Design on the site'`)));
  yes('the site page has no problems', await until(sid, `${byId('sbProblems')}.textContent === 'NO PROBLEMS'`), await evaluate(sid, `${byId('sbProblems')}.title`));

  // Steps that work on the site, and a button in every row of its list (added to the file, as an agent would).
  const more = osPage();
  more.components.push(
    { id: 'rowbtn', type: 'button', text: 'Pick {{row.cells[0]}}', x: 0, y: 30, w: 4, h: 1, place: { mode: 'in', anchor: 'table#list tr td:last-child', where: 'end', each: true },
      onClick: [{ do: 'set', target: 'outlbl', value: 'picked {{row.cells[0]}} ({{row.index}})' }] },
    { id: 'outlbl', type: 'label', text: 'nothing yet', x: 0, y: 32, w: 14, h: 1, place: { mode: 'fixed', left: 10, top: 10 } },
    { id: 'tools', type: 'button', text: 'Tools', x: 0, y: 34, w: 4, h: 1, place: { mode: 'fixed', left: 10, top: 50 }, onClick: [
      { do: 'read', selector: 'h1.name', as: 'who' },
      { do: 'fill', selector: '#q', value: '{{who}} search' },
      { do: 'highlight', selector: 'table#list tr', contains: 'bob', color: '#ffee88' },
      { do: 'filter', selector: 'table#list tr', text: 'a' },
      { do: 'waitfor', selector: '#late', seconds: 5 },
      { do: 'read', selector: '#late', as: 'lateText' },
      { do: 'set', target: 'outlbl', value: '{{who}} / {{lateText}} / {{site.parts[2]}}' },
      { do: 'hide', selector: 'p.bio' },
      { do: 'press', selector: '#go' },
    ] });
  fs.writeFileSync(os, JSON.stringify(more, null, 2) + '\n');
  yes('the builder shows the new site steps', await until(sid, `state.page.components.some((c) => c.id === 'tools')`));
  // On a site page, Insert value offers the pieces of the page's address by what they are.
  await evaluate(sid, `select('outlbl'), true`);
  await click(sid, await pos(sid, `document.querySelector('#props .insert-btn')`));
  yes('on a site page, Insert value lists the pieces of the page\'s address: clicking "carol" writes {{site.parts[2]}}', await until(sid, `!!${menuRow('site.parts[2]')} && ${menuRow('site.parts[2]')}.querySelector('.main').textContent === 'carol'
    && ${menuRow('site.parts[2]')}.querySelector('.desc').textContent === 'the 3rd piece of the address' && ${menuRow('site.parts[0]')}.querySelector('.main').textContent === 'site'`),
    await evaluate(sid, `[...document.querySelectorAll('#valmenu .valrow')].slice(0, 6).map((r) => r.dataset.insert + '=' + r.querySelector('.main').textContent).join(' | ')`));
  await press(sid, 'Escape');
  yes('...and Esc closes the menu', await until(sid, `!document.getElementById('valmenu')`));
  // Pick on the site: the builder asks, a click on the site answers.
  await click(sid, await pos(sid, byId('designSite')));
  await untilNode(() => gmStore['banana:design'] && !gmStore['banana:design'].claimed);
  const site2 = await openTab(`${A}/site/users/carol`, { inject: gmShim() + bridgeText, bindings: gmBindings(() => {}) });
  gmTabs.add(site2.sid);
  await until(sid, `${byId('sbMsg')}.textContent.startsWith('Designing on')`);
  await evaluate(sid, `select('tools'), (pickOnSite((found) => { window.__picked = found; say('Picked ' + found.selector + '.'); }), true)`);
  await until(site2.sid, `!${'document.querySelector(\'[data-banana-designer]\').shadowRoot.querySelector(\'.pick\')'}.hidden`);
  await click(site2.sid, await pos(site2.sid, `document.querySelector('h1.name')`));
  yes('Pick on the site (kept for the inside): a click on the site gives back its selector', await until(sid, `${byId('sbMsg')}.textContent === 'Picked h1.name.' && window.__picked && window.__picked.selector === 'h1.name'`),
    await evaluate(sid, `${byId('sbMsg')}.textContent`));
  await click(site2.sid, await pos(site2.sid, `[...document.querySelector('[data-banana-designer]').shadowRoot.querySelectorAll('.bar button')].find((b) => b.textContent === 'Done')`));
  await until(sid, `${byId('designSite')}.textContent === 'Design on the site'`);

  // Its export: runs on the site's pages after they load, and puts the parts there.
  await click(sid, await pos(sid, byId('export')));
  const osFile = path.join(tmp, 'dist/on-site.user.js');
  yes('the export of a site page matches its addresses and waits for the site', (await untilNode(() => fs.existsSync(osFile))) && fs.readFileSync(osFile, 'utf8').includes(`// @match        ${A}/site/users/*`) && fs.readFileSync(osFile, 'utf8').includes('// @run-at       document-idle'));
  const osScript = fs.readFileSync(osFile, 'utf8');
  const dave = await openTab(`${A}/site/users/dave`, { inject: exportShimFor() + osScript });
  yes('on another page of the site, the parts appear where they were put', await until(dave.sid, `document.querySelector('h1.name').nextElementSibling?.dataset.bananaPart === 'button1'
    && ${hostOf('button1')}.shadowRoot.querySelector('.bn-button').textContent === 'Hello site'
    && Math.abs(${hostOf('badge1')}.getBoundingClientRect().left - document.getElementById('q').getBoundingClientRect().left - 10) <= 2
    && document.querySelector('p.bio').nextElementSibling?.dataset.bananaPart === 'panel1' && !!${hostOf('panel1')}.shadowRoot.querySelector('[data-id="text1"] input')`),
    await evaluate(dave.sid, `[...document.querySelectorAll('[data-banana-part]')].map((e) => e.dataset.bananaPart + '@' + (e.previousElementSibling?.className || e.parentElement.tagName)).join(', ')`));
  await evaluate(dave.sid, `(() => { const h = document.querySelector('header'); h.innerHTML = h.innerHTML; return true; })()`);
  yes('when the site redraws that part of its page, the part is put back', await until(dave.sid, `document.querySelector('h1.name').nextElementSibling?.dataset.bananaPart === 'button1' && !!document.querySelector('h1.name').nextElementSibling.shadowRoot
    && document.querySelectorAll('[data-banana-part="button1"]').length === 1`, 4000));
  const rowButtons = `[...document.querySelectorAll('[data-banana-part="rowbtn"]')].map((h) => h.shadowRoot.querySelector('.bn-button'))`;
  yes('a part in every row: one copy in each row of the list, with that row\'s text', await until(dave.sid, `${rowButtons}.map((b) => b.textContent).join(',') === 'Pick alice,Pick bob,Pick carol'`),
    await evaluate(dave.sid, `${rowButtons}.map((b) => b.textContent).join(',')`));
  await click(dave.sid, await pos(dave.sid, `${rowButtons}[1]`));
  yes('...and its steps know their row', await until(dave.sid, `${hostOf('outlbl')}.shadowRoot.querySelector('.bn-label').textContent === 'picked bob (1)'`),
    await evaluate(dave.sid, `${hostOf('outlbl')}.shadowRoot.querySelector('.bn-label').textContent`));
  await evaluate(dave.sid, `setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<div id="late">late one</div>'), 900), true`);
  await click(dave.sid, await pos(dave.sid, `${hostOf('tools')}.shadowRoot.querySelector('.bn-button')`));
  yes('site steps: read, type, highlight, filter, wait for, hide and press', (await until(dave.sid, `${hostOf('outlbl')}.shadowRoot.querySelector('.bn-label').textContent === 'dave / late one / dave' && document.title === 'pressed'`, 8000))
    && (await evaluate(dave.sid, `(() => { const rows = [...document.querySelectorAll('table#list tr')];
      return document.getElementById('q').value === 'dave search' && rows[1].style.backgroundColor === 'rgb(255, 238, 136)' && rows[1].style.display === 'none' && rows[0].style.display !== 'none' && rows[2].style.display !== 'none'
        && getComputedStyle(document.querySelector('p.bio')).display === 'none'; })()`)),
    JSON.stringify(await evaluate(dave.sid, `({ out: ${hostOf('outlbl')}.shadowRoot.querySelector('.bn-label').textContent, q: document.getElementById('q').value, title: document.title, rows: [...document.querySelectorAll('table#list tr')].map((r) => r.style.display + '/' + r.style.backgroundColor) })`)));
  yes('the site pages had no errors', site.errors.length === 0 && dave.errors.length === 0 && site2.errors.length === 0, [...site.errors, ...site2.errors, ...dave.errors].slice(0, 3).join(' | '));

  // Groups in the Pages list.
  const liOf = (name) => `document.querySelector('#pageList li[data-name="${name}"]')`;
  const headOf = (g) => `[...document.querySelectorAll('#pageList li.pgroup')].find((h) => h.dataset.group === ${JSON.stringify(g)})`;
  const groupOf = (name) => { try { return JSON.parse(fs.readFileSync(path.join(tmp, `pages/${name}.json`), 'utf8')).group; } catch (e) { return 'unreadable'; } };
  const listShape = `[...document.querySelectorAll('#pageList li')].filter((l) => !l.classList.contains('newgroup')).map((l) => l.classList.contains('pgroup') ? '[' + l.querySelector('.gname').textContent + ' ' + l.querySelector('.count').textContent + ']' : l.dataset.name).join(' ')`;
  await evaluate(sid, `(ui.pages = 560, applySizes(), true)`); // room for the whole list, so nothing scrolls between finding a row and pressing on it
  yes('with no groups the Pages list is one plain list', (await evaluate(sid, `document.querySelectorAll('#pageList li.pgroup').length`)) === 0);
  prompts.push('Team A');
  await drag(sid, await pos(sid, liOf('org-chart')), await pos(sid, `document.querySelector('#pageList li.newgroup')`));
  yes('dragging a page onto + New group asks for a name and starts the group', (await until(sid, `!!${headOf('Team A')} && ${headOf('Team A')}.querySelector('.count').textContent === '1'`)) && groupOf('org-chart') === 'Team A'
    && dialogs.some((d) => d.startsWith('prompt: Name of the new group for "Org chart"')) && (await evaluate(sid, listShape)).startsWith('[Team A 1] org-chart [No group '), await evaluate(sid, listShape));
  const openNow = await evaluate(sid, 'state.name');
  yes('...without opening the page that was dragged', openNow !== 'org-chart', openNow);
  await drag(sid, await pos(sid, liOf('find-people')), await pos(sid, headOf('Team A')));
  yes('dragging a page onto a group\'s name puts it there', (await until(sid, `${headOf('Team A')}?.querySelector('.count').textContent === '2'`)) && groupOf('find-people') === 'Team A', await evaluate(sid, listShape));
  await click(sid, await pos(sid, headOf('Team A')));
  yes('clicking a group\'s name folds it, and that is remembered', (await until(sid, `${headOf('Team A')}.classList.contains('closed') && !${liOf('org-chart')}`)) && (await evaluate(sid, `JSON.parse(localStorage.getItem('banana:builder-ui')).closedPageGroups.join()`)) === 'Team A');
  await click(sid, await pos(sid, headOf('Team A')));
  await until(sid, `!!${liOf('org-chart')}`);
  prompts.push('Team B');
  await click(sid, await pos(sid, headOf('Team A')), 2);
  yes('double-clicking a group\'s name renames it for all its pages', (await until(sid, `!!${headOf('Team B')} && !${headOf('Team A')} && ${headOf('Team B')}.querySelector('.count').textContent === '2'`)) && groupOf('org-chart') === 'Team B' && groupOf('find-people') === 'Team B',
    await evaluate(sid, listShape));
  // The open page's Group box.
  await press(sid, 'Escape');
  await until(sid, `document.querySelector('#props h2')?.textContent === 'Page'`);
  await click(sid, await pos(sid, `document.querySelector('.tabs button[data-tab="props"]')`)); // the Export tab was showing
  await click(sid, await pos(sid, byId('pageGroup')));
  await typeText(sid, 'Team B');
  yes('the Group box in a page\'s settings puts the open page in a group, offering the ones there are', (await untilNode(() => groupOf(openNow) === 'Team B')) && (await until(sid, `${headOf('Team B')}?.querySelector('.count').textContent === '3'`))
    && (await evaluate(sid, `[...document.querySelectorAll('#pageGroups option')].map((o) => o.value).join()`)).includes('Team B'), `${groupOf(openNow)} / ${await evaluate(sid, listShape)} / box=${await evaluate(sid, `${byId('pageGroup')}?.value`)} page=${await evaluate(sid, 'state.page.group')} active=${await evaluate(sid, 'document.activeElement && document.activeElement.id')} state=${await evaluate(sid, `${byId('sbState')}.textContent`)}`);
  await drag(sid, await pos(sid, liOf(openNow)), await pos(sid, headOf('')));
  yes('dragging onto No group takes a page out of its group (the open page too)', (await untilNode(() => groupOf(openNow) === undefined)) && (await until(sid, `${headOf('Team B')}?.querySelector('.count').textContent === '2' && ${byId('sbState')}.textContent === 'SAVED'`)), `${groupOf(openNow)} / ${await evaluate(sid, listShape)}`);

  // A page file written by hand (other spacing) opens as saved, not as an edit.
  fs.writeFileSync(path.join(tmp, 'pages/by-hand.json'), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(tmp, 'pages/org-chart.json'), 'utf8')), title: 'By hand' }));
  await until(sid, `!!document.querySelector('#pageList li[data-name="by-hand"]')`);
  await click(sid, await pos(sid, `document.querySelector('#pageList li[data-name="by-hand"]')`));
  yes('a page file written by hand opens as SAVED and is left as it was', (await until(sid, `state.name === 'by-hand' && ${byId('sbState')}.textContent === 'SAVED'`)) && (await sleep(900), !fs.readFileSync(path.join(tmp, 'pages/by-hand.json'), 'utf8').includes('\n')),
    await evaluate(sid, `${byId('sbState')}.textContent`));

  // Deleting pages from the list: another page, then the open one.
  const pageNames = `[...document.querySelectorAll('#pageList li[data-name]')].map((l) => l.dataset.name).join()`;
  const delBtn = (name) => `document.querySelector('#pageList li[data-name="${name}"] .del')`;
  const openBefore = await evaluate(sid, 'state.name');
  await evaluate(sid, `${delBtn('find-people')}.scrollIntoView({ block: 'center' }), true`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...(await pos(sid, `document.querySelector('#pageList li[data-name="find-people"]')`)) }, sid);
  await click(sid, await pos(sid, delBtn('find-people')));
  yes('the ✕ on a page in the list asks, then deletes it (its file goes to pages/.trash)', (await until(sid, `!${pageNames}.split(',').includes('find-people')`)) && dialogs.some((d) => d.startsWith('confirm: Delete "Find people"'))
    && !fs.existsSync(path.join(tmp, 'pages/find-people.json')) && fs.readdirSync(path.join(tmp, 'pages/.trash')).some((f) => f.startsWith('find-people-')) && (await evaluate(sid, 'state.name')) === openBefore,
    await evaluate(sid, pageNames));
  await evaluate(sid, `${delBtn(openBefore)}.scrollIntoView({ block: 'center' }), true`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...(await pos(sid, `document.querySelector('#pageList li[data-name="${openBefore}"]')`)) }, sid);
  await click(sid, await pos(sid, delBtn(openBefore)));
  yes('deleting the open page opens another one, and nothing writes the deleted file back', (await until(sid, `state.name && state.name !== '${openBefore}' && !${pageNames}.split(',').includes('${openBefore}')`))
    && (await sleep(1200), !fs.existsSync(path.join(tmp, `pages/${openBefore}.json`))) && (await evaluate(sid, `${byId('sbMsg')}.textContent`)).startsWith('Deleted '),
    `${await evaluate(sid, 'state.name')} / ${await evaluate(sid, `${byId('sbMsg')}.textContent`)}`);

  // ======== A6: smaller things in the Look tab, on a page that lives on this server's practice site ========
  {
    const fixFile = path.join(tmp, 'pages/fix-test.json');
    const fixStart = { title: 'Fix test', host: BUILDER, path: '/banana/fix-test', theme: 'light', grid: 24, version: '0.0.0', components: [
      { id: 'name', type: 'textbox', value: 'Maya', remember: false, x: 0, y: 0, w: 8, h: 1 },
      { id: 'out', type: 'label', text: 'Label', x: 0, y: 2, w: 8, h: 1 },
      { id: 'go', type: 'button', text: 'Go', x: 9, y: 0, w: 4, h: 1 },
      { id: 'st', type: 'status', x: 0, y: 4, w: 20, h: 3 },
    ] };
    fs.writeFileSync(fixFile, JSON.stringify(fixStart, null, 2) + '\n');
    const fixPage = () => JSON.parse(fs.readFileSync(fixFile, 'utf8'));
    await until(sid, `!!document.querySelector('#pageList li[data-name="fix-test"]')`);
    await evaluate(sid, `(openPage('fix-test'), true)`);
    await until(sid, `state.name === 'fix-test' && !!${S} && ${S}.querySelectorAll('.bn-c').length === 4 && ${byId('sbMode')}.textContent === 'DESIGN'`);
    const pickPart = async (id) => { await evaluate(sid, `(select(${JSON.stringify(id)}), true)`); await until(sid, `document.querySelector('#props h2')?.firstChild?.textContent === ${JSON.stringify(id)}`); };
    const runGo = async () => { await click(sid, await pos(sid, byId('modeRun'))); await until(sid, `${byId('sbMode')}.textContent === 'RUN'`); await click(sid, await pos(sid, q('[data-id="go"]'))); };
    const toDesign = async () => { await click(sid, await pos(sid, byId('modeDesign'))); await until(sid, `${byId('sbMode')}.textContent === 'DESIGN'`); };

    // ---- the page's title opens the page's settings ----
    await pickPart('go');
    const titleLook = await evaluate(sid, `({ title: ${byId('previewTitle')}.title, cursor: getComputedStyle(${byId('previewTitle')}).cursor, text: ${byId('previewTitle')}.textContent })`);
    await click(sid, await pos(sid, byId('previewTitle')));
    yes('a click on the page\'s title above the stage opens the page\'s settings', (await until(sid, `document.querySelector('#props h2')?.textContent === 'Page' && state.selected === null`))
      && titleLook.title === "The page's settings" && titleLook.cursor === 'pointer' && titleLook.text === 'Fix test', JSON.stringify(titleLook));
    await pickPart('go');
    await evaluate(sid, `(switchTab('json'), true)`);
    await click(sid, await pos(sid, byId('previewTitle')));
    yes('...also from another tab: the Look tab comes forward', await until(sid, `document.querySelector('#props h2')?.textContent === 'Page' && !document.querySelector('.tab[data-tab="props"]').hidden && document.querySelector('.tab[data-tab="json"]').hidden`));

    // ---- a page sees only the libraries it lists ----
    const capBtn = { id: 'cap', type: 'button', text: 'Cap', x: 14, y: 0, w: 4, h: 1, onClick: [{ do: 'code', code: 'return wordtools.titleCase(values.name + " chen");', as: 'made' }, { do: 'set', target: 'out', from: 'made' }] };
    fs.writeFileSync(path.join(tmp, 'pages/fix-two.json'), JSON.stringify({ ...fixStart, title: 'Fix two', path: '/banana/fix-two', components: [...fixStart.components, capBtn] }, null, 2) + '\n');
    await evaluate(sid, `(change((p) => { p.libraries = ['wordtools.js']; p.components.push(${JSON.stringify(capBtn)}); }), true)`);
    await until(sid, `${byId('sbState')}.textContent === 'SAVED' && !!document.querySelector('#pageList li[data-name="fix-two"]')`);
    const openFix = async (name) => { await toDesign(); await evaluate(sid, `(openPage(${JSON.stringify(name)}), true)`); await until(sid, `state.name === ${JSON.stringify(name)} && !!${q('[data-id="cap"]')}`);
      await click(sid, await pos(sid, byId('modeRun'))); await until(sid, `${byId('sbMode')}.textContent === 'RUN'`); await click(sid, await pos(sid, q('[data-id="cap"]'))); };
    await click(sid, await pos(sid, byId('modeRun')));
    await click(sid, await pos(sid, q('[data-id="cap"]')));
    yes('a page that lists a library can use it in its JavaScript', await until(sid, `${q('[data-id="out"]')}.textContent === 'Maya Chen'`), await evaluate(sid, `${q('[data-id="out"]')}.textContent + ' / ' + ${q('[data-id="st"]')}.textContent.slice(0, 200)`));
    await openFix('fix-two');
    yes('...and the same code on a page that doesn\'t list it fails, as it would once exported', (await until(sid, `/cap: JavaScript: .*(not defined|undefined)/.test(${q('[data-id="st"]')}.textContent)`)) && (await evaluate(sid, `${q('[data-id="out"]')}.textContent`)) === 'Label',
      await evaluate(sid, `${q('[data-id="out"]')}.textContent + ' / ' + ${q('[data-id="st"]')}.textContent.slice(0, 200)`));
    await openFix('fix-test');
    yes('...back on the page that lists it, the library is there again', await until(sid, `${q('[data-id="out"]')}.textContent === 'Maya Chen'`), await evaluate(sid, `${q('[data-id="out"]')}.textContent + ' / ' + ${q('[data-id="st"]')}.textContent.slice(0, 200)`));
    await toDesign();

    // ---- a page can call the practice site, but not the builder's own API ----
    const seen = [];
    listeners.push((m) => { if (m.sessionId === sid && m.method === 'Network.requestWillBeSent') seen.push(m.params.request.url); });
    await evaluate(sid, `(change((p) => { p.components.push(
      { id: 'site', type: 'button', text: 'Site', x: 0, y: 8, w: 4, h: 1, onClick: [{ do: 'request', url: '/practice/api/people/mchen?from-a-page=0', as: 'p' }, { do: 'set', target: 'out', from: 'p.json.job_title' }] },
      { id: 'own', type: 'button', text: 'Own', x: 5, y: 8, w: 4, h: 1, onClick: [{ do: 'request', url: '/api/pages?from-a-page=1', headers: { 'X-Banana': '1' }, as: 'own' }, { do: 'status', text: 'own answered {{own.status}}' }] },
      { id: 'own2', type: 'button', text: 'Own 2', x: 10, y: 8, w: 4, h: 1, onClick: [{ do: 'code', code: 'const r = await request({ url: "/practice/../api/pages?from-a-page=2", headers: { "X-Banana": "1" } }); return r.status;', as: 'own2' }, { do: 'status', text: 'own2 answered {{own2}}' }] }); }), true)`);
    await until(sid, `${byId('sbState')}.textContent === 'SAVED' && !!${q('[data-id="own2"]')}`);
    await click(sid, await pos(sid, byId('modeRun')));
    await click(sid, await pos(sid, q('[data-id="site"]')));
    yes('a page on this server can call the practice site', (await until(sid, `${q('[data-id="out"]')}.textContent === 'Engineering Manager'`)) && seen.some((u) => u.includes('/practice/api/people/mchen?from-a-page=0')), await evaluate(sid, `${q('[data-id="out"]')}.textContent + ' / ' + ${q('[data-id="st"]')}.textContent.slice(0, 200)`));
    await click(sid, await pos(sid, q('[data-id="own"]')));
    const ownWords = "This address is the builder's own, and a page can't call it. The practice site's addresses start with /practice, like /practice/api/people.";
    const ownLine = await until(sid, `${q('[data-id="st"] .err')}?.textContent.includes(${JSON.stringify(`GET /api/pages?from-a-page=1 failed: ${ownWords}`)})`);
    await click(sid, await pos(sid, q('[data-id="own2"]')));
    const own2Line = await until(sid, `${q('[data-id="st"] .err')}?.textContent.includes(${JSON.stringify(`own2: JavaScript: ${ownWords}`)})`);
    await sleep(300);
    yes('...but a call to the builder\'s own API is refused with a red line, even with an X-Banana header, from a call step and from code', ownLine && own2Line && !(await evaluate(sid, `${q('[data-id="st"]')}.textContent.includes('answered')`)),
      await evaluate(sid, `${q('[data-id="st"]')}.textContent.slice(0, 400)`));
    yes('...and no request leaves the page for it', seen.filter((u) => /from-a-page=[12]/.test(u)).length === 0 && seen.filter((u) => u.includes('from-a-page=0')).length === 1, seen.filter((u) => u.includes('from-a-page')).join(' | '));
    await toDesign();

    // ---- where a part sits on a site, set in Settings: In the page with no anchor yet, and On screen distances ----
    const siteFile = path.join(tmp, 'pages/fix-site.json');
    fs.writeFileSync(siteFile, JSON.stringify({ title: 'Fix site', kind: 'site', host: A, match: [`${A}/site/users/*`], designUrl: `${A}/site/users/carol`, theme: 'light', grid: 24, version: '0.0.0',
      components: [{ id: 'tip', type: 'label', text: 'Tip', x: 0, y: 0, w: 6, h: 1 }] }, null, 2) + '\n');
    const placeNow = () => JSON.parse(fs.readFileSync(siteFile, 'utf8')).components[0].place;
    const placeIs = (want) => untilNode(() => JSON.stringify(placeNow()) === JSON.stringify(want));
    await until(sid, `!!document.querySelector('#pageList li[data-name="fix-site"]')`);
    await evaluate(sid, `(openPage('fix-site'), true)`);
    await until(sid, `state.name === 'fix-site' && !!${S} && ${S}.querySelectorAll('.bn-c').length === 1`);
    await pickPart('tip');
    const placeRow = (label) => `[...document.querySelectorAll('#props .placebox .f')].find((r) => r.querySelector('label')?.textContent === ${JSON.stringify(label)})`;
    const pickIn = (expr, value) => evaluate(sid, `(() => { const s = ${expr}; s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change')); return true; })()`);
    await pickIn(`${placeRow('Where it sits')}.querySelector('select')`, 'in');
    const emptyHint = 'Type a CSS selector for the site element it goes next to (like #search), or drag the part onto the site with Design on the site.';
    yes('In the page can be picked in Settings for a part that has no place yet', (await placeIs({ mode: 'in', anchor: '', where: 'after' }))
      && (await until(sid, `!!${placeRow('Next to')} && ${placeRow('Next to')}.querySelector('input').value === '' && ${placeRow('Next to')}.querySelector('.hint').textContent === ${JSON.stringify(emptyHint)}`)), JSON.stringify(placeNow()));
    yes('...the part\'s problems name the missing anchor and how to give it', await until(sid, `${byId('selProblems')}.textContent.includes('a part in the page needs "anchor"') && ${byId('selProblems')}.textContent.includes('type a CSS selector in Next to')`), await evaluate(sid, `${byId('selProblems')}.textContent`));
    await click(sid, await pos(sid, `${placeRow('Next to')}.querySelector('input')`));
    await typeText(sid, '#q');
    yes('...typing a selector in Next to sets it: the problem goes, and the hint is the usual one', (await placeIs({ mode: 'in', anchor: '#q', where: 'after' }))
      && (await until(sid, `!${byId('selProblems')}.textContent.includes('anchor') && ${placeRow('Next to')}.querySelector('.hint').textContent.startsWith('The site element it was dropped on.')`)), `${JSON.stringify(placeNow())} / ${await evaluate(sid, `${byId('selProblems')}.textContent`)}`);
    await pickIn(`${placeRow('Where it sits')}.querySelector('select')`, 'fixed');
    const edgeNow = (label) => evaluate(sid, `(() => { const r = ${placeRow(label)}; return r ? r.querySelector('input').value + ' ' + r.querySelector('select').value + ' ' + [...r.querySelector('select').options].map((o) => o.textContent).join('/') : 'none'; })()`);
    yes('Floating, stays on screen shows its two distances', (await placeIs({ mode: 'fixed', right: 16, bottom: 16 })) && (await until(sid, `!!${placeRow('Down')}`))
      && (await edgeNow('Across')) === '16 right from the right/from the left' && (await edgeNow('Down')) === '16 bottom from the bottom/from the top', `${await edgeNow('Across')} | ${await edgeNow('Down')}`);
    await click(sid, await pos(sid, `${placeRow('Across')}.querySelector('input')`));
    await evaluate(sid, `${placeRow('Across')}.querySelector('input').select(), true`);
    await typeText(sid, '40');
    yes('...typing a number changes the distance', await placeIs({ mode: 'fixed', right: 40, bottom: 16 }), JSON.stringify(placeNow()));
    await pickIn(`${placeRow('Across')}.querySelector('select')`, 'left');
    yes('...picking the other edge moves the number to it', (await untilNode(() => { const pl = placeNow(); return pl.left === 40 && pl.right === undefined && pl.bottom === 16 && Object.keys(pl).length === 3; })) && (await until(sid, `!!${placeRow('Across')}`)) && (await edgeNow('Across')).startsWith('40 left'), `${JSON.stringify(placeNow())} / ${await edgeNow('Across')}`);
    await pickIn(`${placeRow('Down')}.querySelector('select')`, 'top');
    await until(sid, `${placeRow('Down')}?.querySelector('select').value === 'top'`);
    await click(sid, await pos(sid, `${placeRow('Down')}.querySelector('input')`));
    await evaluate(sid, `${placeRow('Down')}.querySelector('input').select(), true`);
    await typeText(sid, '8');
    yes('...the same for Down, from the top', await untilNode(() => { const pl = placeNow(); return pl.top === 8 && pl.bottom === undefined && pl.left === 40 && Object.keys(pl).length === 3; }), JSON.stringify(placeNow()));
    await evaluate(sid, `(() => { const i = ${placeRow('Down')}.querySelector('input'); i.value = '-5'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(900);
    yes('...and a distance below 0 is marked and not saved', (await evaluate(sid, `${placeRow('Down')}.querySelector('input').classList.contains('bad')`)) && placeNow().top === 8, JSON.stringify(placeNow()));

    // ---- a call from a recording: the page's own site is left out of the address ----
    await evaluate(sid, `(openPage('fix-test'), true)`);
    await until(sid, `state.name === 'fix-test' && !!${q('[data-id="go"]')}`);
    const recUrls = await evaluate(sid, `JSON.stringify([${JSON.stringify({ method: 'GET', url: `${BUILDER}/practice/api/people?team=atlas`, status: 200, responseBody: '[]' })}, ${JSON.stringify({ method: 'GET', url: `${A}/api/user/zed`, status: 200, responseBody: '{}' })}].map((e) => recordedCall(e).step.url))`);
    yes('a recorded call to the page\'s own site loses the site from its address, one to another site keeps it', recUrls === JSON.stringify(['/practice/api/people?team=atlas', `${A}/api/user/zed`]), recUrls);


    // ---- Help: Bring back the Factory presets ----
    const fp = preset(90, 'api', BUILDER);
    fs.mkdirSync(path.join(tmp, 'factory'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'factory', `${fp.name}.json`), JSON.stringify(fp.page, null, 2) + '\n');
    await click(sid, await pos(sid, `document.querySelector('.tabs button[data-tab="help"]')`));
    await evaluate(sid, `${byId('factoryRestore')}.scrollIntoView({ block: 'center' }), true`);
    await click(sid, await pos(sid, byId('factoryRestore')));
    yes('Help: Bring back the Factory presets copies a missing preset into the Pages list, in the Factory group', (await until(sid, `${byId('sbMsg')}.textContent === 'Brought back 1 Factory preset.' && !!${liOf(fp.name)} && !!${headOf('Factory')}`))
      && fs.existsSync(path.join(tmp, 'pages', `${fp.name}.json`)) && groupOf(fp.name) === 'Factory', `${await evaluate(sid, `${byId('sbMsg')}.textContent`)} / ${await evaluate(sid, pageNames)}`);
    await click(sid, await pos(sid, byId('factoryRestore')));
    yes('...and a second click says they are all here', await until(sid, `${byId('sbMsg')}.textContent === 'All the Factory presets are already here.'`), await evaluate(sid, `${byId('sbMsg')}.textContent`));

    // ---- the Factory chapter groups start folded, once ----
    const chapterOf = (n) => ['Factory 01 · Parts and looks', 'Factory 02 · Going inside: events', 'Factory 03 · Values and wires'][n];
    const chapterPage = (n) => { const c = preset(91 + n, 'api', BUILDER); fs.writeFileSync(path.join(tmp, 'pages', `${c.name}.json`), JSON.stringify({ ...c.page, group: chapterOf(n) }, null, 2) + '\n'); return c.name; };
    const chapterPages = [chapterPage(0), chapterPage(1)];
    await evaluate(sid, `loadList().then(() => true)`);
    const foldedAtFirst = await evaluate(sid, `JSON.stringify({ a: ${headOf(chapterOf(0))}?.classList.contains('closed'), b: ${headOf(chapterOf(1))}?.classList.contains('closed'), rows: !!${liOf(chapterPages[0])} || !!${liOf(chapterPages[1])},
      plain: ${headOf('Factory')}?.classList.contains('closed'), mark: JSON.parse(localStorage.getItem('banana:builder-ui')).factoryFolded })`);
    yes('the Factory chapter groups start folded (other groups stay as they were), and that is remembered', foldedAtFirst === JSON.stringify({ a: true, b: true, rows: false, plain: false, mark: true }), foldedAtFirst);
    await click(sid, await pos(sid, headOf(chapterOf(0))));
    await until(sid, `!!${liOf(chapterPages[0])}`);
    chapterPages.push(chapterPage(2));
    await evaluate(sid, `loadList().then(() => true)`);
    const foldedLater = await evaluate(sid, `JSON.stringify({ a: ${headOf(chapterOf(0))}?.classList.contains('closed'), b: ${headOf(chapterOf(1))}?.classList.contains('closed'), c: ${headOf(chapterOf(2))}?.classList.contains('closed') })`);
    yes('...only once: a chapter opened by hand stays open, and nothing is folded a second time', foldedLater === JSON.stringify({ a: false, b: true, c: false }), foldedLater);
    for (const n of chapterPages) fs.rmSync(path.join(tmp, 'pages', `${n}.json`), { force: true });
    await evaluate(sid, `loadList().then(() => true)`);
    await click(sid, await pos(sid, `document.querySelector('.tabs button[data-tab="props"]')`));

    yes('the builder page had no errors in these checks', b.errors.length === 0, b.errors.slice(0, 3).join(' | '));
  }

  // ======== A7: insides seen from outside: wired texts, Pinned, old step lists ========
  {
    const Inside = createRequire(import.meta.url)(path.join(tmp, 'builder/inside/model.js'));
    let g = Inside.empty();
    const add = (kind, props, x, y) => { g = Inside.addNode(g, kind, { props, x, y }); return g.nodes[g.nodes.length - 1].id; };
    const who = add('ref', { target: 'who' }, 40, 200);
    const call = add('request', { url: '/practice/api/people/' }, 320, 80);
    const put = add('set', { target: 'out' }, 580, 80);
    g = Inside.connect(g, ['@self', 'clicked'], [call, 'run']);
    g = Inside.connect(g, [who, 'value'], [call, 'url'], { at: '/practice/api/people/'.length });
    g = Inside.connect(g, [call, 'done'], [put, 'run']);
    g = Inside.connect(g, [call, 'json.name'], [put, 'value']);
    g = Inside.pin(g, call, 'url', 'Address');
    g = Inside.pin(g, put, 'target', 'Into');
    let shows = Inside.empty();
    shows = Inside.addNode(shows, 'ref', { props: { target: 'who' } });
    shows = Inside.connect(shows, [shows.nodes[0].id, 'value'], ['@self', 'text']);
    let opens = Inside.addNode(Inside.empty(), 'status', { props: { text: 'Ready' } });
    opens = Inside.connect(opens, ['@self', 'opened'], [opens.nodes[0].id, 'run']);
    opens = Inside.pin(opens, opens.nodes[0].id, 'text', 'Words');
    const oldSteps = [{ do: 'open', url: '/practice' }, { do: 'status', text: 'opened it' }];
    const insidePage = Inside.compile({ title: 'Inside test', host: BUILDER, path: '/banana/inside-test', theme: 'light', grid: 24, version: '0.0.0', inside: opens, components: [
      { id: 'who', type: 'textbox', value: 'mchen', remember: false, x: 0, y: 0, w: 8, h: 1 },
      { id: 'go', type: 'button', text: 'Go', x: 9, y: 0, w: 4, h: 1, inside: g },
      { id: 'out', type: 'label', text: 'none', x: 0, y: 2, w: 8, h: 1 },
      { id: 'note', type: 'label', text: 'Label', x: 9, y: 2, w: 8, h: 1, inside: shows },
      { id: 'old', type: 'button', text: 'Old', x: 0, y: 4, w: 4, h: 1, onClick: oldSteps },
      { id: 'st', type: 'status', x: 0, y: 6, w: 20, h: 3 },
    ] }).page;
    const ipFile = path.join(tmp, 'pages/inside-test.json');
    fs.writeFileSync(ipFile, JSON.stringify(insidePage, null, 2) + '\n');
    const ip = () => JSON.parse(fs.readFileSync(ipFile, 'utf8'));
    const ipComp = (id) => ip().components.find((c) => c.id === id);
    await evaluate(sid, STAND_IN);
    await until(sid, `!!document.querySelector('#pageList li[data-name="inside-test"]')`);
    await evaluate(sid, `(openPage('inside-test'), true)`);
    await until(sid, `state.name === 'inside-test' && !!${S} && ${S}.querySelectorAll('.bn-c').length === 6 && ${byId('sbMode')}.textContent === 'DESIGN'`);
    const choose = async (id) => { await evaluate(sid, `(select(${JSON.stringify(id)}), true)`); await until(sid, `document.querySelector('#props h2')?.firstChild?.textContent === ${JSON.stringify(id)}`); };

    // A text a wire inside writes: read-only here, with the violet chip and the way in.
    await choose('note');
    const textRow = `[...document.querySelectorAll('#props > .f')].find((r) => r.querySelector('label')?.textContent === 'Text')`;
    yes('a text wired from inside shows read-only, with a "from inside" chip and Go inside', await until(sid, `!!${textRow} && ${textRow}.querySelector('.fed .from-inside')?.textContent === 'from inside'
      && ${textRow}.querySelector('.fed-value').textContent === '{{who}}' && !${textRow}.querySelector('input, textarea') && ${textRow}.querySelector('.link-go')?.textContent === 'Go inside ›'`),
      await evaluate(sid, `${textRow} ? ${textRow}.innerHTML.slice(0, 300) : 'no Text row'`));
    await evaluate(sid, 'InsideView.calls = [], true');
    await click(sid, await pos(sid, `${textRow}.querySelector('.link-go')`));
    yes('...and its Go inside goes inside the part', await doorIs('open:note'), await doorCalls());
    await evaluate(sid, 'InsideView.close(), InsideView.calls = [], true');

    // Pinned: a pinned field is changed here; a wire in it is a pill.
    await choose('go');
    const pinOf = (name) => `[...document.querySelectorAll('#props .pinned .pin')].find((r) => r.querySelector('.pin-name')?.textContent === ${JSON.stringify(name)})`;
    yes('Pinned lists the pins, each with its component\'s name and a white pin', await until(sid, `[...document.querySelectorAll('#props .pinned .pin .pin-name')].map((n) => n.textContent).join() === 'Address,Into'
      && ${pinOf('Address')}.querySelector('.pin-tag').textContent === 'Call an API' && getComputedStyle(${pinOf('Address')}.querySelector('.pin-icon path')).fill === 'rgb(230, 233, 238)'`),
      await evaluate(sid, `document.querySelector('#props .pinned')?.textContent`));
    const pillOf = `${pinOf('Address')}.querySelector('.pill')`;
    yes('...a wire in a pinned field is a pill in its wire\'s color, not text to type over', await until(sid, `${pillOf}?.textContent === 'who' && getComputedStyle(${pillOf}).backgroundColor === 'rgb(108, 182, 255)'
      && [...${pinOf('Address')}.querySelectorAll('.pinbox > *')].map((e) => e.tagName === 'INPUT' ? 'input:' + e.value : e.className).join('|') === 'input:/practice/api/people/|pill|input:'`),
      await evaluate(sid, `${pinOf('Address')}?.innerHTML.slice(0, 300)`));
    const typedIn = `${pinOf('Address')}.querySelector('input')`;
    await click(sid, await pos(sid, typedIn));
    await evaluate(sid, `${typedIn}.select(), true`);
    await typeText(sid, '/practice/api/people/?who=');
    yes('typing in a pinned field changes it inside, and the page on disk compiles the new value into its steps',
      await untilNode(() => ipComp('go').inside.nodes.find((n) => n.kind === 'request').props.url === '/practice/api/people/?who={{wire:w2}}' && ipComp('go').onClick[0].url === '/practice/api/people/?who={{who}}'),
      JSON.stringify(ipComp('go').onClick[0]));
    yes('...and the box keeps the cursor while typing', await evaluate(sid, `document.activeElement === ${typedIn}`));
    await click(sid, await pos(sid, `${pinOf('Into')}.querySelector('.pin-off')`));
    yes('the × unpins it: gone from Pinned, and from the file, while the component stays inside', (await untilNode(() => ipComp('go').inside.pins.length === 1 && ipComp('go').inside.nodes.length === 3))
      && (await until(sid, `!${pinOf('Into')} && !!${pinOf('Address')}`)), JSON.stringify(ipComp('go').inside.pins));

    // The page's own pins, under the page's settings.
    await press(sid, 'Escape');
    await until(sid, `document.querySelector('#props h2')?.textContent === 'Page'`);
    const pageWords = `${pinOf('Words')}?.querySelector('input')`;
    yes('the page shows its own pins', await until(sid, `${pageWords}?.value === 'Ready'`), await evaluate(sid, `document.querySelector('#props .pinned')?.textContent`));
    await click(sid, await pos(sid, pageWords));
    await evaluate(sid, `${pageWords}.select(), true`);
    await typeText(sid, 'All set');
    yes('...and changing one compiles into the page\'s own steps', await untilNode(() => ip().onLoad && ip().onLoad[0].text === 'All set' && ip().inside.nodes[0].props.text === 'All set'), JSON.stringify(ip().onLoad));

    // An old part: steps and no inside yet. It shows what it would bring in, and its file stays as it is.
    const oldText = JSON.stringify(ipComp('old'));
    await choose('old');
    yes('a part with old steps and no inside shows the count its steps would bring in', await until(sid, `document.querySelector('#props .go-inside .inside-count')?.textContent === '2' && !document.querySelector('#props .go-inside .inside-count').hidden
      && document.querySelector('#overlay .ov-box[data-id="old"] .ov-inside')?.textContent === '2'`), await evaluate(sid, `document.querySelector('#props .go-inside')?.textContent`));
    yes('...and no step editor for them', await evaluate(sid, `!document.querySelector('#props .step, #props select.add, #props .event') && !document.getElementById('props').textContent.includes('When clicked')`));
    await press(sid, 'Enter');
    await doorIs('open:old');
    await evaluate(sid, 'InsideView.close(), true');
    await sleep(900);
    yes('...going inside and out leaves its file alone', JSON.stringify(ipComp('old')) === oldText && JSON.stringify(ipComp('old').onClick) === JSON.stringify(oldSteps), JSON.stringify(ipComp('old')));

    // Renaming a part in the Look tab follows into every inside that names it, and the page compiles again.
    await choose('who');
    const whoId = `document.querySelector('#props .f input[type=text]')`;
    await click(sid, await pos(sid, whoId));
    await evaluate(sid, `${whoId}.select(), true`);
    await typeText(sid, 'person');
    await press(sid, 'Enter');
    const refTargets = (id) => (ipComp(id)?.inside?.nodes || []).filter((n) => n.kind === 'ref').map((n) => n.props.target).join();
    yes('renaming a part changes the A part of the page components that name it, in every inside, and the compiled steps and texts',
      await untilNode(() => ipComp('person') && refTargets('go') === 'person' && refTargets('note') === 'person' && ipComp('go').onClick[0].url === '/practice/api/people/?who={{person}}' && ipComp('note').text === '{{person}}'),
      `${refTargets('go')} ${refTargets('note')} ${JSON.stringify(ipComp('go')?.onClick?.[0])} ${ipComp('note')?.text}`);
    await evaluate(sid, `(renameId('out', 'result'), true)`);
    const putTarget = () => (ipComp('go')?.inside?.nodes || []).find((n) => n.kind === 'set')?.props.target;
    yes('...and the parts a component puts things into', await untilNode(() => putTarget() === 'result' && ipComp('go').onClick[1].target === 'result' && !!ipComp('result')), `${putTarget()} ${JSON.stringify(ipComp('go')?.onClick?.[1])}`);
    yes('...with no problems left on the page', await until(sid, `${byId('sbProblems')}.textContent === 'NO PROBLEMS'`), await evaluate(sid, `${byId('sbProblems')}.title`));

    // A file change while inside draws the inside again; switching pages closes it.
    await evaluate(sid, 'InsideView.open("go"), InsideView.calls = [], true');
    const changed = ip();
    changed.components.find((c) => c.id === 'result').text = 'changed on disk';
    fs.writeFileSync(ipFile, JSON.stringify(changed, null, 2) + '\n');
    yes('a change on disk while inside draws the inside again', await until(sid, `InsideView.calls.join(' ') === 'refresh:go'`), await doorCalls());
    await evaluate(sid, `(openPage('fix-test'), true)`);
    yes('switching to another page closes the inside', (await until(sid, `state.name === 'fix-test'`)) && (await doorIs('refresh:go close:go')) && !(await evaluate(sid, 'InsideView.isOpen()')), await doorCalls());
    await evaluate(sid, 'delete window.InsideView, true');
  }

  // ======== B: the exported userscript on the stand-in site ========
  const exportShim = `(() => {
    window.GM_getValue = (k) => { const v = localStorage.getItem('gm:' + k); return v === null ? undefined : JSON.parse(v); };
    window.GM_setValue = (k, v) => localStorage.setItem('gm:' + k, JSON.stringify(v));
    let n = 0; const w = {};
    window.GM_xmlhttpRequest = (d) => { const id = 'g' + (++n); w[id] = d; window.gmCall(JSON.stringify({ id, request: { method: d.method, url: d.url, headers: d.headers, data: d.data, responseType: d.responseType } })); };
    window.__gmReply = (id, ok, r, err) => { const d = w[id]; delete w[id];
      if (ok) d.onload({ status: r.status, finalUrl: r.url, responseHeaders: Object.entries(r.headers).map(([k, v]) => k + ': ' + v).join('\\r\\n'), responseText: r.text, response: r.base64 !== undefined ? Uint8Array.from(atob(r.base64), (ch) => ch.charCodeAt(0)).buffer : r.text });
      else d.onerror({ error: err }); };
    window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; };
    window.__menu = []; window.GM_registerMenuCommand = (text, fn) => { window.__menu.push({ text, fn }); };
    window.__gmnotes = []; window.GM_notification = (d) => { window.__gmnotes.push(d.title + ': ' + d.text); };
  })();\n`;
  const gmCalls = [];
  const ex = await openTab(`${A}/banana/test`, {
    inject: exportShim + exported, binding: 'gmCall',
    onBinding: async (sid, { id, request }) => {
      gmCalls.push(`${request.method} ${request.url}`);
      try {
        const r = await harnessRequest(sid, request);
        await send('Runtime.evaluate', { expression: `__gmReply(${JSON.stringify(id)}, true, ${JSON.stringify(r)})` }, sid);
      } catch (e) {
        await send('Runtime.evaluate', { expression: `__gmReply(${JSON.stringify(id)}, false, null, ${JSON.stringify(String(e))})` }, sid);
      }
    },
  });
  const XS = 'document.querySelector("body > div").shadowRoot';
  const xq = (sel) => `${XS}.querySelector(${JSON.stringify(sel)})`;
  yes('the exported page takes over the site\'s "Not Found" page', await until(ex.sid, `document.title === 'Test page 2' && ${XS} && ${XS}.querySelectorAll('.bn-c').length === ${testPage.components.length} && !document.body.textContent.includes('Not Found')`));
  await evaluate(ex.sid, `(() => { const i = ${xq('[data-id="who"] input')}; i.value = 'bob'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await evaluate(ex.sid, `${xq('[data-id="go"]')}.click(), true`);
  yes('the exported page sits in the middle of the window, left to right', await until(ex.sid, `(() => { const c = ${xq('.bn-canvas')}; const r = c.getBoundingClientRect(); const room = document.documentElement.clientWidth - r.width;
      return room > 60 && Math.abs(r.left - room / 2) <= 2 && r.top < 40; })()`), await evaluate(ex.sid, `JSON.stringify((() => { const r = ${xq('.bn-canvas')}.getBoundingClientRect(); return { left: r.left, width: r.width, win: document.documentElement.clientWidth }; })())`));
  yes('its calls work: the table fills', await until(ex.sid, `${XS}.querySelectorAll('[data-id="rows"] tbody tr').length === 2`));
  yes('calls to its own site use the page\'s fetch, not Tampermonkey', gmCalls.filter((c) => !c.includes('/pic/')).length === 0, gmCalls.join(' | ') || 'no GM calls');
  const echoLine2 = log.filter((l) => l.startsWith('A POST /api/echo')).pop() || '';
  yes('...with the browser\'s cookie and the token header read from a same-site answer', echoLine2.includes('cookies=[session]') && echoLine2.includes('token=TOK-1'), echoLine2);
  await evaluate(ex.sid, `${xq('[data-id="other"]')}.click(), true`);
  yes('calls to another site go through Tampermonkey', await until(ex.sid, `${xq('[data-id="detail"]')}.textContent.includes('"from": "B"')`) && gmCalls.filter((c) => !c.includes('/pic/')).join(' | ') === `GET ${B}/data`, gmCalls.join(' | '));
  await evaluate(ex.sid, `${XS}.querySelectorAll('[data-id="rows"] tbody tr')[0].click(), true`);
  await evaluate(ex.sid, `${xq('[data-id="sel"]')}.click(), true`);
  yes('the open step opens the address with the selected row', (await until(ex.sid, `window.__opened.length === 1 && window.__opened[0]`)) === `${A}/item/i1`);
  await evaluate(ex.sid, `(() => { const c = ${xq('[data-id="ok"] input')}; c.click(); return true; })()`);
  await send('Page.reload', {}, ex.sid);
  await sleep(400);
  yes('typed values and the checkbox are remembered after a reload', await until(ex.sid, `${XS} && ${xq('[data-id="who"] input')}.value === 'bob' && ${xq('[data-id="ok"] input')}.checked === true`));
  yes('the exported page runs its "When the page opens" steps by itself', await until(ex.sid, `${xq('[data-id="st"]')}.textContent.includes('page opened')`));
  yes('...puts menu buttons in the Tampermonkey menu, and the entry presses the button', (await until(ex.sid, `window.__menu.map((m) => m.text).join(',') === 'Key'`))
    && (await evaluate(ex.sid, `(window.__menu[0].fn(), true)`)) && (await until(ex.sid, `${xq('[data-id="st"]')}.textContent.includes('key pressed')`)), await evaluate(ex.sid, `window.__menu.map((m) => m.text).join(',')`));
  await evaluate(ex.sid, `${xq('[data-id="ntf"]')}.click(), true`);
  yes('on the exported page, notifications go through Tampermonkey and the tab gets its title and count', (await until(ex.sid, `window.__gmnotes.includes('Test page 2: hi bob') && document.title === 'Done!'`))
    && (await evaluate(ex.sid, `(document.querySelector('link[data-banana]')?.href || '').startsWith('data:image/png')`)) && exported.includes('// @grant        GM_notification'),
    JSON.stringify(await evaluate(ex.sid, `({ notes: window.__gmnotes, title: document.title })`)));
  yes('on the exported page a refused picture is fetched through Tampermonkey and shows', (await until(ex.sid, `${xq('[data-id="guard"] img')}.naturalWidth === 1 && ${xq('[data-id="guard"] img')}.src.startsWith('data:image/png;base64,')`))
    && gmCalls.includes(`GET ${A}/pic/guarded.png`) && log.includes('A picture referer=-'), `${gmCalls.join(' | ')} / ${log.filter((l) => l.startsWith('A picture')).join(' | ')}`);
  await evaluate(ex.sid, `${xq('[data-id="asks"]')}.click(), true`);
  yes('...and its own calls say the same as in the builder', await until(ex.sid, `${xq('[data-id="st"]')}.textContent.includes(${JSON.stringify(askLine)})`), await evaluate(ex.sid, `${xq('[data-id="st"]')}.textContent.slice(0, 160)`));
  const gmBefore = gmCalls.length;
  await evaluate(ex.sid, `${xq('[data-id="codebtn"]')}.click(), true`);
  yes('on the exported page the JavaScript steps run, with their library, and call the site with its own sign-in', (await until(ex.sid, `${xq('[data-id="st"]')}.textContent.includes('code: BOB! 2 carol d') && ${xq('[data-id="codelbl"]')}.textContent === 'Name of carol'`))
    && gmCalls.length === gmBefore, await evaluate(ex.sid, `${xq('[data-id="st"]')}.textContent.slice(0, 200)`));
  yes('the exported page had no errors', ex.errors.length === 0, ex.errors.slice(0, 3).join(' | '));

  // The same export on another address of the site does nothing.
  const other = await openTab(`${A}/banana/testing-other`, { inject: exportShim + exported });
  yes('it leaves other pages of the site alone', (await evaluate(other.sid, 'document.body ? document.body.textContent : ""')).includes('Not Found'));
} catch (e) {
  fails++;
  console.log('ERROR', e.stack || e);
}
console.log(`--- ${count - fails}/${count} passed`);
finish(fails ? 1 : 0);
