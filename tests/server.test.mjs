// The local server, run from a throwaway copy of the project on a test port.
//   node tests/server.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { orgChart, findPeople, preset, WORDTOOLS } from './sample-pages.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// A port nobody listens on: other Banana Studio servers may be running on this machine, and a
// test that got one of their ports would drive their builder instead of its own.
const freePort = async (from, span) => {
  for (let n = 0; n < 200; n++) {
    const port = from + Math.floor(Math.random() * span);
    if (await new Promise((ok) => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); })) return port;
  }
  throw new Error(`no free port from ${from} to ${from + span - 1} for the test server`);
};
const PORT = await freePort(7790, 100);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-server-'));
for (const d of ['lib', 'runtime', 'builder', 'bridge']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
// Only the test's own sample pages, not the user's own. No factory/ folder yet: the presets come later.
fs.mkdirSync(path.join(tmp, 'pages'));
fs.writeFileSync(path.join(tmp, 'pages/org-chart.json'), JSON.stringify(orgChart(), null, 2) + '\n');
fs.writeFileSync(path.join(tmp, 'pages/find-people.json'), JSON.stringify(findPeople(), null, 2) + '\n');
fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(tmp, 'server.js'));
fs.writeFileSync(path.join(tmp, 'secret.txt'), 'do not serve');

let server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, BANANA_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
server.stdout.on('data', (c) => { out += c; });
server.stderr.on('data', (c) => { out += c; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50 && !out.includes('builder:'); i++) await sleep(100);
if (!out.includes(`builder: http://127.0.0.1:${PORT}`)) {
  console.log(`ERROR the test's own server did not start on port ${PORT}: ${out.trim()}`);
  server.kill('SIGTERM');
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(1);
}

// Raw requests, so the test can send any Host / Origin header.
function req(method, p, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: { Host: `127.0.0.1:${PORT}`, ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: data }));
    });
    r.on('error', reject);
    if (body !== undefined) r.write(body);
    r.end();
  });
}
const API = { 'X-Banana': '1' };

let fails = 0, count = 0;
const yes = (name, cond, detail = '') => { count++; if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };

try {
  // Asked the way another machine would: the port answers on 127.0.0.1 and on no other address
  // of this computer. (No lsof or ss: this has to run the same on a Mac and on Linux.)
  const reaches = (host) => new Promise((ok) => {
    const s = net.connect({ host, port: PORT });
    s.setTimeout(1500);
    s.once('connect', () => { s.destroy(); ok(true); });
    s.once('error', () => ok(false));
    s.once('timeout', () => { s.destroy(); ok(false); });
  });
  const outside = Object.values(os.networkInterfaces()).flat().filter((a) => a && !a.internal && a.family === 'IPv4').map((a) => a.address);
  const answering = [];
  for (const host of ['::1', ...outside]) if (await reaches(host)) answering.push(host);
  yes('listens on 127.0.0.1 only', (await reaches('127.0.0.1')) && answering.length === 0, `also tried ::1 ${outside.join(' ')}: ${answering.length ? 'ANSWERS on ' + answering.join(' ') : 'none answers'}`);

  const home = await req('GET', '/');
  yes('the builder page loads', home.status === 200 && home.text.includes('Banana Studio'));
  yes('pages refuse to be framed and say what may run', home.headers['x-frame-options'] === 'DENY' && /frame-ancestors 'none'/.test(home.headers['content-security-policy']) && /default-src 'self'/.test(home.headers['content-security-policy']));
  yes('the runtime and the bridge are served', (await req('GET', '/runtime/banana.js')).status === 200 && (await req('GET', '/bridge/banana-bridge.user.js')).text.includes('==UserScript=='));
  yes('no files outside the served folders', [(await req('GET', '/runtime/../secret.txt')).status, (await req('GET', '/runtime/%2e%2e/secret.txt')).status, (await req('GET', '/secret.txt')).status, (await req('GET', '/server.js')).status].every((s) => s === 404));

  yes('another Host name is refused (DNS rebinding)', (await req('GET', '/', { headers: { Host: `evil.example:${PORT}` } })).status === 403);
  yes('the API needs the builder header', (await req('GET', '/api/pages')).status === 403);
  yes('the API refuses other websites', (await req('GET', '/api/pages', { headers: { ...API, Origin: 'https://evil.example' } })).status === 403
    && (await req('PUT', '/api/pages/org-chart', { headers: { ...API, 'Sec-Fetch-Site': 'cross-site' }, body: '{}' })).status === 403);
  yes('live updates refuse other websites too', (await req('GET', '/api/events', { headers: { Origin: 'https://evil.example' } })).status === 403);

  const list = JSON.parse((await req('GET', '/api/pages', { headers: API })).text);
  yes('lists the pages', list.pages.map((p) => p.name).join(',') === 'find-people,org-chart', list.pages.map((p) => `${p.name}:${p.errors.length}err`).join(' '));
  const one = JSON.parse((await req('GET', '/api/pages/org-chart', { headers: API })).text);
  yes('reads a page with its text', one.title === 'Org chart' && one.text.startsWith('{') && Array.isArray(one.errors));
  yes('bad page names are refused', (await req('GET', '/api/pages/..%2Fsecret', { headers: API })).status === 400 && (await req('GET', '/api/pages/Bad_Name', { headers: API })).status === 400);
  yes('unknown page is 404', (await req('GET', '/api/pages/nope', { headers: API })).status === 404);

  // live updates: a change on disk reaches the builder
  const events = [];
  const es = http.request({ host: '127.0.0.1', port: PORT, path: '/api/events', headers: { Host: `127.0.0.1:${PORT}` } }, (res) => res.on('data', (c) => events.push(String(c))));
  es.end();
  await sleep(300);
  const file = path.join(tmp, 'pages/org-chart.json');
  const original = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, original.replace('"Org chart"', '"Org chart (edited on disk)"'));
  for (let i = 0; i < 30 && !events.join('').includes('event: page'); i++) await sleep(100);
  yes('a file edited on disk is announced', events.join('').includes('event: page') && events.join('').includes('"name":"org-chart"'));

  const badSave = await req('PUT', '/api/pages/org-chart', { headers: API, body: '{ not json' });
  yes('saving text that is not JSON is refused and keeps the file', badSave.status === 400 && fs.readFileSync(file, 'utf8').includes('edited on disk'));
  const save = await req('PUT', '/api/pages/org-chart', { headers: API, body: original });
  yes('saves a page', save.status === 200 && fs.readFileSync(file, 'utf8') === original);
  // The builder sends the fingerprint of the text it last loaded (FNV-1a and the length, as in server.js).
  const fingerprint = (text) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return `${h.toString(16).padStart(8, '0')}-${text.length}`;
  };
  const mine = original.replace('"Org chart"', '"Org chart (mine)"');
  const stale = await req('PUT', '/api/pages/org-chart', { headers: { ...API, 'X-Banana-Base': fingerprint(original.replace('Org', 'Old')) }, body: mine });
  yes('a save over a file that changed on disk meanwhile is refused', stale.status === 409 && JSON.parse(stale.text).changedOnDisk === true && fs.readFileSync(file, 'utf8') === original, `${stale.status}`);
  const fresh = await req('PUT', '/api/pages/org-chart', { headers: { ...API, 'X-Banana-Base': fingerprint(original) }, body: mine });
  yes('a save over the text the builder loaded goes through', fresh.status === 200 && fs.readFileSync(file, 'utf8') === mine, `${fresh.status}`);
  await req('PUT', '/api/pages/org-chart', { headers: API, body: original });
  const made = await req('POST', '/api/pages', { headers: API, body: JSON.stringify({ name: 'new-one' }) });
  yes('makes a new page from the template, at a made-up address the user changes', made.status === 201 && fs.existsSync(path.join(tmp, 'pages/new-one.json')) && JSON.parse(made.text).errors.length === 0 && JSON.parse(made.text).host === 'https://example.com');
  yes('refuses to overwrite an existing page', (await req('POST', '/api/pages', { headers: API, body: JSON.stringify({ name: 'new-one' }) })).status === 409);
  const siteMade = await req('POST', '/api/pages', { headers: API, body: JSON.stringify({ name: 'on-a-site', kind: 'site', url: 'https://example.com/people/mchen?tab=x' }) });
  const sp = fs.existsSync(path.join(tmp, 'pages/on-a-site.json')) ? JSON.parse(fs.readFileSync(path.join(tmp, 'pages/on-a-site.json'), 'utf8')) : {};
  yes('makes a page on an existing site, running on that site\'s similar pages', siteMade.status === 201 && sp.kind === 'site' && JSON.stringify(sp.match) === JSON.stringify(['https://example.com/people/*']) && sp.host === 'https://example.com', JSON.stringify(sp).slice(0, 160));
  yes('...and refuses one without a web address', (await req('POST', '/api/pages', { headers: API, body: JSON.stringify({ name: 'bad-site', kind: 'site', url: 'javascript:alert(1)' }) })).status === 400);
  const bridge = (await req('GET', '/bridge/banana-bridge.user.js')).text;
  yes('the bridge is built with the runtime inside, for every site', bridge.includes('// @match        *://*/*') && bridge.includes('const Banana = (() => {') && !bridge.includes('__RUNTIME__'));

  const exp = await req('POST', '/api/export/org-chart', { headers: API });
  const ex = JSON.parse(exp.text);
  const script = await req('GET', '/dist/org-chart.user.js');
  yes('exports a page', exp.status === 200 && ex.file === 'dist/org-chart.user.js' && script.status === 200 && script.text.includes(`// @version      ${ex.version}`), `version ${ex.version}`);
  yes('Tampermonkey can fetch an export (other origin, read only)', (await req('GET', '/dist/org-chart.user.js', { headers: { Origin: 'chrome-extension://abc', 'Sec-Fetch-Site': 'cross-site' } })).status === 200);
  fs.writeFileSync(path.join(tmp, 'pages/broken.json'), JSON.stringify({ title: 'x', host: 'nope', path: '/x', components: [] }));
  const bad = await req('POST', '/api/export/broken', { headers: API });
  yes('a page with errors is not exported', bad.status === 400 && JSON.parse(bad.text).errors.length === 1 && !fs.existsSync(path.join(tmp, 'dist/broken.user.js')));

  // A page's own JavaScript, and libraries.
  const withCode = JSON.parse(fs.readFileSync(path.join(tmp, 'pages/new-one.json'), 'utf8'));
  withCode.components.push({ id: 'run', type: 'button', text: 'Run', x: 0, y: 20, w: 3, h: 1, onClick: [{ do: 'code', code: 'return String(input).toUpperCase();', input: 'abc', as: 'loud' }] });
  fs.writeFileSync(path.join(tmp, 'pages/new-one.json'), JSON.stringify(withCode, null, 2));
  const asTag = { 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'script' };
  const codeJs = await req('GET', '/code/new-one.js', { headers: asTag });
  yes('the builder gets a page\'s JavaScript as real functions', codeJs.status === 200 && /^text\/javascript/.test(codeJs.headers['content-type']) && codeJs.text.includes('window.BananaCode = {') && codeJs.text.includes('async function (input, values, get, set, request, log, wait, site, row) {\nreturn String(input).toUpperCase();'));
  yes('...and nobody else: not another website, not a plain fetch', [(await req('GET', '/code/new-one.js', { headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Dest': 'script' } })).status, (await req('GET', '/code/new-one.js')).status,
    (await req('GET', '/code/new-one.js', { headers: { 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'empty' } })).status, (await req('GET', '/code/nope.js', { headers: asTag })).status].join() === '403,403,403,404');
  const chk = async (code) => JSON.parse((await req('POST', '/api/code-check', { headers: API, body: JSON.stringify({ code }) })).text).error;
  yes('code is checked without running it', (await chk('return await request("https://x")')) === null && /line 2: /.test(await chk('const a = 1;\nreturn a +;')) && (await chk('}, x = async function () {')) !== null && !fs.existsSync(path.join(tmp, 'ran.txt')),
    `${await chk('const a = 1;\nreturn a +;')}`);
  withCode.components[withCode.components.length - 1].onClick.push({ do: 'code', code: 'return (;' });
  fs.writeFileSync(path.join(tmp, 'pages/new-one.json'), JSON.stringify(withCode, null, 2));
  const badCode = await req('POST', '/api/export/new-one', { headers: API });
  yes('a page whose JavaScript has a mistake is not exported, and says where', badCode.status === 400 && JSON.parse(badCode.text).errors.some((e) => e.includes('"run": its JavaScript has a mistake')), badCode.text.slice(0, 200));
  yes('...and the builder still gets the good function, with the mistake named', (await req('GET', '/code/new-one.js', { headers: asTag })).text.includes('window.BananaCodeErrors = {"c'));
  withCode.components[withCode.components.length - 1].onClick.pop();

  const lib = await req('POST', '/api/libs', { headers: API, body: JSON.stringify({ file: 'shout.js', text: 'var shout = function (t) { return String(t).toUpperCase() + "!"; };' }) });
  const libList = JSON.parse((await req('GET', '/api/libs', { headers: API })).text).libs;
  yes('a library file is kept in libs/, with its fingerprint', lib.status === 201 && fs.existsSync(path.join(tmp, 'libs/shout.js')) && libList.length === 1 && libList[0].file === 'shout.js' && /^[0-9a-f]{64}$/.test(libList[0].sha256));
  yes('...and served to the builder', (await req('GET', '/libs/shout.js')).text.includes('var shout'));
  const refusedLibs = [];
  for (const b of [{ file: '../evil.js', text: 'var a;' }, { file: 'notjs.txt', text: 'var a;' }, { file: 'mod.js', text: 'export const a = 1;' }, { file: 'empty.js', text: ' ' },
    { url: 'http://cdn.example.com/a.js' }, { url: 'https://127.0.0.1/a.js' }, { url: 'https://localhost/a.js' }, { url: 'https://[::1]/a.js' }, { url: 'file:///etc/passwd' }]) {
    refusedLibs.push((await req('POST', '/api/libs', { headers: API, body: JSON.stringify(b) })).status);
  }
  yes('bad library names, non-scripts, and addresses that aren\'t https sites on the internet are refused', refusedLibs.every((st) => st === 400) && fs.readdirSync(path.join(tmp, 'libs')).sort().join() === 'libs.json,shout.js', refusedLibs.join());
  yes('libraries need the builder header too', (await req('POST', '/api/libs', { body: JSON.stringify({ file: 'x.js', text: 'var x;' }) })).status === 403);
  withCode.libraries = ['shout.js'];
  withCode.components[withCode.components.length - 1].onClick[0].code = 'return shout(input);';
  fs.writeFileSync(path.join(tmp, 'pages/new-one.json'), JSON.stringify(withCode, null, 2));
  const libExp = await req('POST', '/api/export/new-one', { headers: API });
  const libScript = (await req('GET', '/dist/new-one.user.js')).text;
  yes('an export carries its libraries and its JavaScript, and loads nothing from the internet', libExp.status === 200 && libScript.indexOf('var shout = function') > 0 && libScript.indexOf('var shout = function') < libScript.indexOf('(function () {')
    && libScript.includes('const CODE = {') && libScript.includes('return shout(input);') && !/@require|@resource/.test(libScript), libExp.text.slice(0, 200));
  const gone = await req('DELETE', '/api/libs/shout.js', { headers: API });
  const noLib = await req('POST', '/api/export/new-one', { headers: API });
  yes('a library can be deleted, and a page that still wants it is not exported', gone.status === 200 && !fs.existsSync(path.join(tmp, 'libs/shout.js')) && noLib.status === 400 && noLib.text.includes('libs/shout.js is missing'), noLib.text.slice(0, 160));

  // Groups: where a page sits in the builder's list.
  const grp = await req('PUT', '/api/pages/new-one/group', { headers: API, body: JSON.stringify({ group: '  People ' }) });
  const listed = JSON.parse((await req('GET', '/api/pages', { headers: API })).text).pages.find((q) => q.name === 'new-one');
  yes('a page can be put in a group, kept in its file and shown in the list', grp.status === 200 && JSON.parse(fs.readFileSync(path.join(tmp, 'pages/new-one.json'), 'utf8')).group === 'People' && listed.group === 'People');
  const ungrp = await req('PUT', '/api/pages/new-one/group', { headers: API, body: JSON.stringify({ group: '' }) });
  yes('...and taken out again; long names, other pages and other websites are refused', ungrp.status === 200 && !('group' in JSON.parse(fs.readFileSync(path.join(tmp, 'pages/new-one.json'), 'utf8')))
    && (await req('PUT', '/api/pages/new-one/group', { headers: API, body: JSON.stringify({ group: 'x'.repeat(41) }) })).status === 400
    && (await req('PUT', '/api/pages/nope/group', { headers: API, body: '{"group":"a"}' })).status === 404 && (await req('PUT', '/api/pages/new-one/group', { body: '{"group":"a"}' })).status === 403);

  // The Factory presets: copied in on the first start, a deleted one stays deleted, and restore brings it back.
  yes('without a factory/ folder the server starts with no presets, and restore has nothing to bring back', !JSON.parse((await req('GET', '/api/pages', { headers: API })).text).pages.some((q) => String(q.group || '').startsWith('Factory')) && !fs.existsSync(path.join(tmp, 'factory')) && !fs.readdirSync(path.join(tmp, 'pages')).some((f) => f.startsWith('factory-'))
    && (await req('POST', '/api/factory/restore', { headers: API })).text === '{"restored":[]}');
  const restart = async () => {
    server.kill('SIGTERM');
    await sleep(300);
    server = spawn(process.execPath, ['server.js'], { cwd: tmp, env: { ...process.env, BANANA_PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] });
    out = '';
    server.stdout.on('data', (c) => { out += c; });
    server.stderr.on('data', (c) => { out += c; });
    for (let i = 0; i < 50 && !out.includes('builder:'); i++) await sleep(100);
  };
  // The presets that ship (factory/ in the project), plus two of the test's own and a library.
  if (fs.existsSync(path.join(ROOT, 'factory'))) fs.cpSync(path.join(ROOT, 'factory'), path.join(tmp, 'factory'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'factory/libs'), { recursive: true });
  for (const p of [preset(90, 'api'), preset(91, 'tables')]) fs.writeFileSync(path.join(tmp, 'factory', `${p.name}.json`), JSON.stringify(p.page, null, 2) + '\n');
  fs.writeFileSync(path.join(tmp, 'factory/libs/wordtools.js'), WORDTOOLS);
  await restart();
  const presets = fs.readdirSync(path.join(tmp, 'factory')).filter((f) => f.endsWith('.json'));
  const shipped = fs.existsSync(path.join(ROOT, 'factory')) ? fs.readdirSync(path.join(ROOT, 'factory')).filter((f) => f.endsWith('.json')) : [];
  const listedNow = JSON.parse((await req('GET', '/api/pages', { headers: API })).text).pages;
  // Each preset names its own group in its file ("Factory 03 · ..."), and the copy keeps it.
  const groupIn = (f) => JSON.parse(fs.readFileSync(path.join(tmp, 'factory', f), 'utf8')).group;
  yes('the Factory presets are there on the first start, each in the group its own file names, with no problems, and their library too', presets.length === shipped.length + 2 && shipped.length >= 1 && presets.every((f) => listedNow.some((q) => q.name === f.slice(0, -5) && q.group === groupIn(f) && q.group.startsWith('Factory') && q.errors.length === 0))
    && fs.existsSync(path.join(tmp, 'libs/wordtools.js')) && JSON.parse(fs.readFileSync(path.join(tmp, 'libs/libs.json'), 'utf8'))['wordtools.js'].source === 'Banana Studio (a Factory preset)'
    && JSON.parse(fs.readFileSync(path.join(tmp, 'pages/.factory.json'), 'utf8')).installed.length === presets.length, listedNow.filter((q) => String(q.group || '').startsWith('Factory')).map((q) => `${q.name} [${q.group}]: ${q.errors.length}`).join(' | '));
  yes('...the copies are the shipped files byte for byte, in more than one chapter group', shipped.every((f) => fs.readFileSync(path.join(tmp, 'pages', f)).equals(fs.readFileSync(path.join(ROOT, 'factory', f))))
    && new Set(shipped.map(groupIn)).size > 1 && shipped.every((f) => /^Factory \d\d · \S/.test(groupIn(f))), [...new Set(shipped.map(groupIn))].join(' | '));
  await req('DELETE', '/api/pages/factory-90-api', { headers: API });
  await restart();
  yes('a preset the user deleted stays deleted after a restart', !fs.existsSync(path.join(tmp, 'pages/factory-90-api.json')) && fs.existsSync(path.join(tmp, 'pages/factory-91-tables.json')));
  fs.writeFileSync(path.join(tmp, 'pages/factory-91-tables.json'), fs.readFileSync(path.join(tmp, 'pages/factory-91-tables.json'), 'utf8').replace('Load the team', 'My own words'));
  const restored = await req('POST', '/api/factory/restore', { headers: API });
  yes('Bring back the Factory presets puts back deleted ones and leaves changed ones alone', restored.status === 200 && JSON.stringify(JSON.parse(restored.text).restored) === '["factory-90-api"]'
    && fs.existsSync(path.join(tmp, 'pages/factory-90-api.json')) && fs.readFileSync(path.join(tmp, 'pages/factory-91-tables.json'), 'utf8').includes('My own words'), restored.text);
  yes('...and needs the builder header', (await req('POST', '/api/factory/restore')).status === 403);
  // Many presets: sixty more in three chapters, all deleted and brought back in one go.
  const many = [];
  for (let i = 0; i < 60; i++) {
    const m = preset(92 + (i % 3), `many-${String(i).padStart(2, '0')}`);
    m.page.group = `Factory ${92 + (i % 3)} · Many`;
    many.push(m);
    fs.writeFileSync(path.join(tmp, 'factory', `${m.name}.json`), JSON.stringify(m.page, null, 2) + '\n');
  }
  const t0 = Date.now();
  const first = JSON.parse((await req('POST', '/api/factory/restore', { headers: API })).text).restored;
  const took = Date.now() - t0;
  const manyListed = JSON.parse((await req('GET', '/api/pages', { headers: API })).text).pages;
  yes('sixty more presets are copied in well under a second, each into its own chapter group', first.length === 60 && took < 1000 && many.every((m) => manyListed.some((q) => q.name === m.name && q.group === m.page.group)), `${first.length} copied in ${took} ms`);
  for (const m of many.slice(0, 5)) await req('DELETE', `/api/pages/${m.name}`, { headers: API });
  await restart();
  const manyGone = many.slice(0, 5).filter((m) => !fs.existsSync(path.join(tmp, 'pages', `${m.name}.json`))).length;
  const back = JSON.parse((await req('POST', '/api/factory/restore', { headers: API })).text).restored;
  yes('...the deleted ones stay deleted after a restart, and bringing back puts back only those, in their groups', manyGone === 5 && JSON.stringify(back) === JSON.stringify(many.slice(0, 5).map((m) => m.name).sort())
    && many.slice(0, 5).every((m) => JSON.parse(fs.readFileSync(path.join(tmp, 'pages', `${m.name}.json`), 'utf8')).group === m.page.group), `${manyGone} gone, back: ${back.join()}`);

  // The practice site: made-up people and tickets, for trying pages without a real site.
  const pj = async (method, p2, o) => { const r = await req(method, p2, o); let j = null; try { j = JSON.parse(r.text); } catch (e) { /* html */ } return { ...r, json: j }; };
  const maya = await pj('GET', '/practice/api/people/mchen');
  yes('the practice site answers with made-up people, and 404 for someone it doesn\'t know', maya.status === 200 && maya.json.name === 'Maya Chen' && maya.json.reports.length === 3 && (await pj('GET', '/practice/api/people/nobody')).json.error === 'not-found'
    && (await pj('GET', '/practice/api/people?team=atlas')).json.length === 4);
  const open0 = (await pj('GET', '/practice/api/tickets?state=open')).json.total;
  const closed = await pj('POST', '/practice/api/tickets/T-101/close', { body: '{}' });
  yes('...its tickets can be closed and put back, in memory only', open0 === 7 && closed.json.state === 'done' && (await pj('GET', '/practice/api/tickets?state=open')).json.total === 6
    && (await pj('POST', '/practice/api/reset', { body: '{}' })).json.reset === true && (await pj('GET', '/practice/api/tickets?state=open')).json.total === 7);
  yes('...a call that changes a ticket is refused when another website sends it', (await req('POST', '/practice/api/tickets/T-101/close', { headers: { 'Sec-Fetch-Site': 'cross-site' }, body: '{}' })).status === 403
    && (await req('GET', '/practice/api/people', { headers: { Host: `evil.example:${PORT}` } })).status === 403);
  const tok = await req('GET', '/practice/api/token');
  yes('...its token call and the search that needs the token', /^practice-[0-9a-f]{12}$/.test(tok.headers['x-practice-token']) && (await req('POST', '/practice/api/secure-search', { body: '{"q":"engineer"}' })).status === 403
    && (await pj('POST', '/practice/api/secure-search', { headers: { 'x-practice-token': tok.headers['x-practice-token'] }, body: '{"q":"manager"}' })).json.items.length === 3);
  const personPage = await req('GET', '/practice/people/mchen');
  yes('...its pages for "parts on an existing site", a picture, a picture only for its own pages, and a recording', personPage.status === 200 && personPage.text.includes('<h1 class="name">Maya Chen</h1>') && personPage.text.includes('class="person-row"')
    && (await req('GET', '/practice/photo/mchen.svg')).headers['content-type'] === 'image/svg+xml' && (await req('GET', '/practice/badge/mchen.svg')).status === 403
    && (await req('GET', '/practice/badge/mchen.svg', { headers: { Referer: `http://127.0.0.1:${PORT}/practice/people/mchen` } })).status === 200
    && JSON.parse((await req('GET', '/practice/recording.json')).text).network.length === 11);
  const nf = await req('GET', '/banana/some-page');
  yes('an exported page\'s address on this server shows a Not Found page until its script is installed', nf.status === 404 && nf.text.includes('Not Found') && /text\/html/.test(nf.headers['content-type']));

  // Deleting a page keeps its file in pages/.trash.
  const delNo = await req('DELETE', '/api/pages/new-one');
  const del = await req('DELETE', '/api/pages/new-one', { headers: API });
  const trashed = fs.existsSync(path.join(tmp, 'pages/.trash')) ? fs.readdirSync(path.join(tmp, 'pages/.trash')) : [];
  yes('deleting a page moves its file and its export to pages/.trash, and it leaves the list', delNo.status === 403 && del.status === 200 && !fs.existsSync(path.join(tmp, 'pages/new-one.json')) && !fs.existsSync(path.join(tmp, 'dist/new-one.user.js'))
    && trashed.some((f) => /^new-one-.*\.json$/.test(f)) && trashed.some((f) => /^new-one-.*\.user\.js$/.test(f))
    && !JSON.parse((await req('GET', '/api/pages', { headers: API })).text).pages.some((q) => q.name === 'new-one'), trashed.join());
  yes('...and deleting one that isn\'t there says so', (await req('DELETE', '/api/pages/new-one', { headers: API })).status === 404);
  es.destroy();
} catch (e) {
  fails++;
  console.log('ERROR', e);
} finally {
  server.kill('SIGTERM');
  await sleep(200);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`--- ${count - fails}/${count} passed`);
process.exit(fails ? 1 : 0);
