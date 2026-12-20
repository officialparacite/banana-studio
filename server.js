#!/usr/bin/env node
// Banana Studio: the local server behind the builder.
//
//   node server.js            then open http://127.0.0.1:7788
//
// It shows the builder, saves pages as files in pages/, tells the builder when a page file
// changes (so edits made by an agent or an editor show up at once), and exports pages as
// userscripts into dist/. It uses Node's own modules only.
//
// It listens on 127.0.0.1 only, so other machines can't reach it. It also refuses requests
// that come from other websites: a site you visit could otherwise rewrite one of your pages,
// and you'd export a userscript that makes calls with your sign-in.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const vm = require('node:vm');
const practice = require('./lib/practice');
const { exportPage, loadRuntime, writeAtomic, buildBridge, builderCode, checkCode, codeProblems } = require('./lib/export');

const ROOT = __dirname;
const HOST = '127.0.0.1'; // loopback only, on purpose: there is no setting to change it
const PORT = Number(process.env.BANANA_PORT) || 7788;
const PAGES = path.join(ROOT, 'pages');
const DIST = path.join(ROOT, 'dist');
const LIBS = path.join(ROOT, 'libs');
const LIB_LIMIT = 3 * 1024 * 1024;
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const OK_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const OK_ORIGINS = new Set([`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`]);
const STATIC = { '/builder/': 'builder', '/runtime/': 'runtime', '/bridge/': 'bridge', '/dist/': 'dist', '/libs/': 'libs' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8' };
// Pictures may come from https sites (an Image part showing a badge photo); scripts and everything else only from here.
const SECURITY_HEADERS = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

fs.mkdirSync(PAGES, { recursive: true });
fs.mkdirSync(DIST, { recursive: true });
fs.mkdirSync(LIBS, { recursive: true });

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Content-Length': Buffer.byteLength(data), ...extra });
  res.end(data);
}
const fail = (res, status, error, more = {}) => send(res, status, { error, ...more });

function readBody(req, limit = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('The body is larger than 5 MB.'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// ---------- pages ----------

const pageFile = (name) => path.join(PAGES, `${name}.json`);

// A short fingerprint of a page file's text (FNV-1a and the length). It only tells whether
// the file changed; builder/builder.js computes the same.
function fingerprint(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16).padStart(8, '0')}-${text.length}`;
}

function describe(name, runtime) {
  const file = pageFile(name);
  const text = fs.readFileSync(file, 'utf8');
  const stat = fs.statSync(file);
  let page = null;
  let parseError = null;
  try { page = JSON.parse(text); } catch (e) { parseError = e.message; }
  const check = page ? runtime.Banana.validate(page) : { errors: [`Not valid JSON: ${parseError}`], warnings: [] };
  if (page && Array.isArray(page.components)) check.errors.push(...codeProblems(page, runtime.Banana));
  return {
    name,
    title: page && typeof page.title === 'string' ? page.title : name,
    host: page && page.host, path: page && page.path, version: page && page.version,
    group: page && typeof page.group === 'string' ? page.group : '',
    modified: stat.mtimeMs, errors: check.errors, warnings: check.warnings, text,
  };
}

function listPages(runtime) {
  return fs.readdirSync(PAGES)
    .filter((f) => f.endsWith('.json') && NAME_RE.test(f.slice(0, -5)))
    .map((f) => {
      const { text, ...info } = describe(f.slice(0, -5), runtime);
      return info;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function blankPage(name) {
  const title = name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return {
    title,
    description: '',
    host: 'https://example.com',
    path: `/banana/${name}`,
    theme: 'light',
    grid: 24,
    version: '0.0.0',
    components: [
      { id: 'frame', type: 'panel', title, x: 0, y: 0, w: 30, h: 14 },
      { id: 'status', type: 'status', x: 0, y: 15, w: 30, h: 3 },
    ],
  };
}

// A page whose parts go onto an existing site. It runs on the address it was made from and
// its neighbours: /people/mchen gives every /people/ page.
function sitePage(name, site) {
  const title = name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const parts = site.pathname.split('/').filter(Boolean);
  const where = parts.length > 1 ? `/${parts.slice(0, -1).join('/')}/*` : parts.length === 1 ? `/${parts[0]}*` : '/*';
  return {
    title,
    description: '',
    kind: 'site',
    host: site.origin,
    match: [`${site.origin}${where}`],
    designUrl: site.href,
    theme: 'light',
    grid: 24,
    version: '0.0.0',
    components: [],
  };
}

// ---------- live updates (Server-Sent Events) ----------

const listeners = new Set();
function broadcast(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of listeners) res.write(msg);
}
const pending = new Map();
fs.watch(PAGES, (type, file) => {
  if (!file || !file.endsWith('.json')) return;
  const name = file.slice(0, -5);
  if (!NAME_RE.test(name)) return;
  clearTimeout(pending.get(name));
  pending.set(name, setTimeout(() => {
    pending.delete(name);
    broadcast('page', { name, exists: fs.existsSync(pageFile(name)) });
  }, 120));
});
setInterval(() => { for (const res of listeners) res.write(': still here\n\n'); }, 25000).unref();

// ---------- libraries ----------
// JavaScript files in libs/ that a page's own code may use (a page lists them in "libraries").
// A library is copied here once, from a file or an https address, and every export carries
// its own copy: an exported script never loads code from the internet.

const libsIndexFile = path.join(LIBS, 'libs.json');
function libsIndex() {
  try { return JSON.parse(fs.readFileSync(libsIndexFile, 'utf8')); } catch (e) { return {}; }
}
function listLibs(runtime) {
  const index = libsIndex();
  return fs.readdirSync(LIBS)
    .filter((f) => runtime.Banana.LIB_RE.test(f))
    .map((file) => ({ file, bytes: fs.statSync(path.join(LIBS, file)).size, source: (index[file] && index[file].source) || 'a file', sha256: (index[file] && index[file].sha256) || '' }))
    .sort((a, b) => a.file.localeCompare(b.file));
}
function saveLib(runtime, file, text, source) {
  if (!runtime.Banana.LIB_RE.test(file)) throw Object.assign(new Error('A library file name uses letters, digits, . - and _, and ends in .js.'), { status: 400 });
  if (Buffer.byteLength(text) > LIB_LIMIT) throw Object.assign(new Error('The library is larger than 3 MB.'), { status: 413 });
  if (!text.trim()) throw Object.assign(new Error('The library is empty.'), { status: 400 });
  try { new vm.Script(text, { filename: file }); } catch (e) { throw Object.assign(new Error(`That isn't JavaScript a script can load (${e.message}). Libraries made of "import" and "export" lines don't work: get the file meant for a <script> tag (often named .min.js or .umd.js).`), { status: 400 }); }
  writeAtomic(path.join(LIBS, file), text);
  const index = libsIndex();
  index[file] = { source, sha256: crypto.createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text), added: new Date().toISOString() };
  writeAtomic(libsIndexFile, JSON.stringify(index, null, 2) + '\n');
  return file;
}
// Fetches a library from an https address on the internet (never from this machine or a bare IP).
async function fetchLib(runtime, address) {
  let u;
  try { u = new URL(String(address)); } catch (e) { u = null; }
  const bad = (m) => Object.assign(new Error(m), { status: 400 });
  if (!u || u.protocol !== 'https:') throw bad('Give an https address, like https://cdn.jsdelivr.net/npm/dayjs@1/dayjs.min.js.');
  const hostOk = (h) => !net.isIP(h.replace(/^\[|\]$/g, '')) && h.includes('.') && !/^localhost$|\.local$|\.internal$/i.test(h);
  if (!hostOk(u.hostname) || u.username || u.password) throw bad('That address isn\'t a site on the internet.');
  let res;
  try {
    res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { Accept: 'text/javascript, application/javascript, */*;q=0.5' } });
  } catch (e) {
    throw Object.assign(new Error(`Could not fetch it: ${e.cause && e.cause.code ? e.cause.code : e.message}.`), { status: 502 });
  }
  const landed = new URL(res.url);
  if (landed.protocol !== 'https:' || !hostOk(landed.hostname)) throw bad('The address sent the request on to somewhere that isn\'t an https site.');
  if (!res.ok) throw Object.assign(new Error(`The site answered ${res.status}.`), { status: 502 });
  if (Number(res.headers.get('content-length') || 0) > LIB_LIMIT) throw Object.assign(new Error('The library is larger than 3 MB.'), { status: 413 });
  const text = Buffer.from(await res.arrayBuffer()).toString('utf8');
  let file = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || 'library').replace(/[^\w.-]/g, '-').replace(/^[^A-Za-z0-9]+/, '');
  if (!/\.js$/i.test(file)) file += '.js';
  return saveLib(runtime, file, text, u.href);
}

// ---------- the Factory presets ----------
// Pages that come with Banana Studio (the factory/ folder: factory-CC-NN-slug.json, many small
// ones in chapters). Each file names its own group ("Factory CC · Chapter"), and a preset is
// copied byte for byte, so the copy sits in that group. They are copied into pages/ once and are
// then the user's own: edited, exported or deleted like any page.
// A deleted preset stays deleted, until "Bring back the Factory presets" (restore).

const FACTORY = path.join(ROOT, 'factory');
const factoryNoteFile = path.join(PAGES, '.factory.json');
function installFactory({ restore = false } = {}) {
  let files = [];
  try { files = fs.readdirSync(FACTORY).filter((f) => f.endsWith('.json') && NAME_RE.test(f.slice(0, -5))); } catch (e) { return []; }
  // The presets copied so far, by name. One that is on this list and not in pages/ was deleted.
  let before = [];
  try { before = JSON.parse(fs.readFileSync(factoryNoteFile, 'utf8')).installed; } catch (e) { /* first start */ }
  const installed = new Set(Array.isArray(before) ? before.filter((n) => typeof n === 'string') : []);
  const have = new Set(fs.readdirSync(PAGES));
  const added = [];
  for (const f of files.sort()) {
    const name = f.slice(0, -5);
    if (!have.has(f) && (restore || !installed.has(name))) {
      fs.copyFileSync(path.join(FACTORY, f), pageFile(name));
      added.push(name);
    }
    installed.add(name);
  }
  // The libraries the presets use.
  try {
    for (const f of fs.readdirSync(path.join(FACTORY, 'libs'))) {
      if (!/^[A-Za-z0-9][\w.-]{0,80}\.js$/.test(f) || fs.existsSync(path.join(LIBS, f))) continue;
      const text = fs.readFileSync(path.join(FACTORY, 'libs', f), 'utf8');
      fs.writeFileSync(path.join(LIBS, f), text);
      const index = libsIndex();
      index[f] = { source: 'Banana Studio (a Factory preset)', sha256: crypto.createHash('sha256').update(text).digest('hex'), bytes: Buffer.byteLength(text), added: new Date().toISOString() };
      writeAtomic(libsIndexFile, JSON.stringify(index, null, 2) + '\n');
    }
  } catch (e) { /* no libraries shipped */ }
  writeAtomic(factoryNoteFile, JSON.stringify({ installed: [...installed] }, null, 2) + '\n');
  return added;
}

// ---------- requests ----------

async function handleApi(req, res, url) {
  const runtime = loadRuntime(); // read fresh each time, so runtime edits apply without a restart
  const parts = url.pathname.split('/').filter(Boolean); // ["api", "pages", name]

  if (parts[1] === 'libs') {
    if (parts.length === 2 && req.method === 'GET') return send(res, 200, { libs: listLibs(runtime) });
    if (parts.length === 2 && req.method === 'POST') {
      let body;
      try { body = JSON.parse((await readBody(req)) || '{}'); } catch (e) { return fail(res, 400, 'The body must be JSON like {"url": "https://..."} or {"file": "name.js", "text": "..."}.'); }
      const file = typeof body.url === 'string' ? await fetchLib(runtime, body.url) : saveLib(runtime, String(body.file || ''), String(body.text || ''), 'a file');
      return send(res, 201, { file, libs: listLibs(runtime) });
    }
    if (parts.length === 3 && req.method === 'DELETE') {
      let file;
      try { file = decodeURIComponent(parts[2]); } catch (e) { file = ''; }
      if (!runtime.Banana.LIB_RE.test(file) || !fs.existsSync(path.join(LIBS, file))) return fail(res, 404, 'No such library.');
      fs.unlinkSync(path.join(LIBS, file));
      const index = libsIndex();
      delete index[file];
      writeAtomic(libsIndexFile, JSON.stringify(index, null, 2) + '\n');
      return send(res, 200, { libs: listLibs(runtime) });
    }
    return fail(res, 404, 'No such API.');
  }
  if (parts[1] === 'factory' && parts[2] === 'restore' && parts.length === 3 && req.method === 'POST') {
    return send(res, 200, { restored: installFactory({ restore: true }) });
  }
  // Does this JavaScript read? It is compiled to find mistakes, never run.
  if (parts[1] === 'code-check' && parts.length === 2 && req.method === 'POST') {
    let body;
    try { body = JSON.parse((await readBody(req)) || '{}'); } catch (e) { return fail(res, 400, 'The body must be JSON like {"code": "return 1"}.'); }
    return send(res, 200, { error: checkCode(String(body.code || ''), runtime.Banana.CODE_NAMES) });
  }

  const name = parts[2];
  if (name !== undefined && !NAME_RE.test(name)) return fail(res, 400, 'A page name uses lowercase letters, digits and -, and starts with a letter or digit.');

  if (parts[1] === 'pages' && parts.length === 2) {
    if (req.method === 'GET') return send(res, 200, { pages: listPages(runtime), runtime: runtime.Banana.VERSION });
    if (req.method === 'POST') {
      let body;
      try { body = JSON.parse((await readBody(req)) || '{}'); } catch (e) { return fail(res, 400, 'The body must be JSON like {"name": "my-page"}.'); }
      if (typeof body.name !== 'string' || !NAME_RE.test(body.name)) return fail(res, 400, 'A page name uses lowercase letters, digits and -, and starts with a letter or digit.');
      if (fs.existsSync(pageFile(body.name))) return fail(res, 409, `There's already a page called "${body.name}".`);
      let made;
      if (body.kind === 'site') {
        let site;
        try { site = new URL(String(body.url || '')); } catch (e) { site = null; }
        if (!site || !/^https?:$/.test(site.protocol)) return fail(res, 400, 'Give the address of a page on the site, like https://example.com/people/mchen.');
        made = sitePage(body.name, site);
      } else {
        made = blankPage(body.name);
      }
      writeAtomic(pageFile(body.name), JSON.stringify(made, null, 2) + '\n');
      return send(res, 201, describe(body.name, runtime));
    }
  }

  if (parts[1] === 'pages' && parts.length === 3) {
    const exists = fs.existsSync(pageFile(name));
    if (req.method === 'GET') return exists ? send(res, 200, describe(name, runtime)) : fail(res, 404, `There's no page called "${name}".`);
    if (req.method === 'PUT') {
      const text = await readBody(req);
      try { JSON.parse(text); } catch (e) { return fail(res, 400, `Not saved: the text isn't valid JSON (${e.message}).`); }
      // The builder says which text it last loaded. If the file holds something else now
      // (an agent or an editor changed it), it isn't overwritten: the builder asks what to keep.
      const base = req.headers['x-banana-base'];
      if (base !== undefined && exists && fingerprint(fs.readFileSync(pageFile(name), 'utf8')) !== String(base)) {
        return fail(res, 409, `Not saved: pages/${name}.json changed on disk since the builder loaded it.`, { changedOnDisk: true });
      }
      writeAtomic(pageFile(name), text.endsWith('\n') ? text : text + '\n');
      return send(res, 200, describe(name, runtime));
    }
    // Deleting moves the page's file (and its export) into pages/.trash, so it can be brought back by hand.
    if (req.method === 'DELETE') {
      if (!exists) return fail(res, 404, `There's no page called "${name}".`);
      const trash = path.join(PAGES, '.trash');
      fs.mkdirSync(trash, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.renameSync(pageFile(name), path.join(trash, `${name}-${stamp}.json`));
      const out = path.join(DIST, `${name}.user.js`);
      if (fs.existsSync(out)) fs.renameSync(out, path.join(trash, `${name}-${stamp}.user.js`));
      return send(res, 200, { deleted: name, keptAs: `pages/.trash/${name}-${stamp}.json` });
    }
  }

  // Which group a page sits in, in the builder's list (set by dragging it there).
  if (parts[1] === 'pages' && parts.length === 4 && parts[3] === 'group' && req.method === 'PUT') {
    if (!fs.existsSync(pageFile(name))) return fail(res, 404, `There's no page called "${name}".`);
    let body;
    let page;
    try { body = JSON.parse((await readBody(req)) || '{}'); } catch (e) { return fail(res, 400, 'The body must be JSON like {"group": "People"}.'); }
    try { page = JSON.parse(fs.readFileSync(pageFile(name), 'utf8')); } catch (e) { return fail(res, 400, `pages/${name}.json isn't valid JSON, so its group can't be changed.`); }
    const group = typeof body.group === 'string' ? body.group.trim() : '';
    if (group.length > 40 || /[\r\n]/.test(group)) return fail(res, 400, 'A group name is short and on one line.');
    if (group) page.group = group; else delete page.group;
    writeAtomic(pageFile(name), JSON.stringify(page, null, 2) + '\n');
    return send(res, 200, describe(name, runtime));
  }

  if (parts[1] === 'export' && parts.length === 3 && req.method === 'POST') {
    if (!fs.existsSync(pageFile(name))) return fail(res, 404, `There's no page called "${name}".`);
    try {
      return send(res, 200, exportPage(ROOT, name));
    } catch (e) {
      return fail(res, 400, e.message, { errors: e.errors });
    }
  }

  return fail(res, 404, 'No such API.');
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'Only GET here.');
  let rel = url.pathname === '/' ? '/builder/index.html' : url.pathname;
  // The bridge is built on each request, with the current runtime inside.
  if (rel === '/bridge/banana-bridge.user.js') {
    try {
      return send(res, 200, req.method === 'HEAD' ? '' : buildBridge(loadRuntime()), TYPES['.js']);
    } catch (e) {
      return fail(res, 500, `Could not build the bridge: ${e.message}`);
    }
  }
  const prefix = Object.keys(STATIC).find((p) => rel.startsWith(p));
  if (!prefix) return fail(res, 404, 'Not found.');
  const dir = path.join(ROOT, STATIC[prefix]);
  let decoded;
  try { decoded = decodeURIComponent(rel.slice(prefix.length)); } catch (e) { return fail(res, 400, 'Bad address.'); }
  const file = path.resolve(dir, decoded);
  if (!file.startsWith(dir + path.sep)) return fail(res, 404, 'Not found.'); // no ../ out of the folder
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return fail(res, 404, 'Not found.');
    fs.readFile(file, (err2, data) => {
      if (err2) return fail(res, 500, 'Could not read the file.');
      send(res, 200, req.method === 'HEAD' ? '' : data, TYPES[path.extname(file)] || 'application/octet-stream');
    });
  });
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    if (!req.url.startsWith('/api/events')) console.log(`${new Date().toTimeString().slice(0, 8)} ${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`);
  });
  try {
    // A request addressed to another name (a DNS rebinding trick) or sent by another website is refused.
    if (!OK_HOSTS.has(String(req.headers.host || '').toLowerCase())) return fail(res, 403, 'Wrong Host header.');
    const url = new URL(req.url, `http://${req.headers.host}`);
    // The practice site (made-up people and tickets, for trying pages without a real site) and the
    // "Not Found" page that exported pages living on it take over. Reading is open to this machine;
    // a call that changes a made-up ticket is refused when another website sends it.
    if (url.pathname === '/practice' || url.pathname.startsWith('/practice/') || url.pathname.startsWith('/banana/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['sec-fetch-site'] === 'cross-site') return fail(res, 403, 'Requests from other websites are refused.');
      const done = await practice.handle(req, url, (status, body, type, extra) => send(res, status, body, type, extra), readBody);
      if (done !== false) return;
    }
    // A page's own JavaScript, as the script the builder loads for Run mode. Only a <script>
    // tag on the builder's own page gets it: another website's page asking for it is refused.
    const codeFor = /^\/code\/([^/]+)\.js$/.exec(url.pathname);
    if (codeFor) {
      if (req.method !== 'GET') return fail(res, 405, 'Only GET here.');
      if (req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['sec-fetch-dest'] !== 'script') return fail(res, 403, 'Only the builder page loads this.');
      if (!NAME_RE.test(codeFor[1]) || !fs.existsSync(pageFile(codeFor[1]))) return fail(res, 404, 'No such page.');
      let page;
      try { page = JSON.parse(fs.readFileSync(pageFile(codeFor[1]), 'utf8')); } catch (e) { return fail(res, 400, 'The page file isn\'t valid JSON.'); }
      return send(res, 200, builderCode(page, loadRuntime().Banana), TYPES['.js']);
    }
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url); // files only; Tampermonkey fetches exports from here

    // Everything under /api/ only answers the builder page itself.
    const origin = req.headers.origin;
    if (origin !== undefined && !OK_ORIGINS.has(origin)) return fail(res, 403, 'Requests from other websites are refused.');
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin') return fail(res, 403, 'Requests from other websites are refused.');

    if (url.pathname === '/api/events') {
      if (req.method !== 'GET') return fail(res, 405, 'Only GET here.');
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      listeners.add(res);
      req.on('close', () => listeners.delete(res));
      return;
    }
    // The builder sends this header with every call. A website can't add it to a request
    // to this server without the server agreeing first, and the server never agrees.
    if (req.headers['x-banana'] !== '1') return fail(res, 403, 'Missing the X-Banana header.');
    return await handleApi(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, e.status || 500, e.message || 'Server error.');
    else res.end();
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is in use. Is the builder already running? Open http://127.0.0.1:${PORT}, or stop the other program.`);
  } else {
    console.error(e);
  }
  process.exit(1);
});

try { installFactory(); } catch (e) { console.error(`The Factory presets could not be copied: ${e.message}`); }

server.listen(PORT, HOST, () => {
  console.log(`Banana Studio builder: http://127.0.0.1:${PORT}`);
  console.log(`Pages: ${PAGES}`);
  console.log(`Exports: ${DIST}`);
  console.log('Ctrl+C to stop.');
});
