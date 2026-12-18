// Turns a page (the JSON in pages/<name>.json) into one Tampermonkey userscript.
// The userscript carries the page and a copy of runtime/banana.js, so it needs
// nothing from the internet and works the same way as the builder's preview.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RUNTIME_FILE = path.join(__dirname, '..', 'runtime', 'banana.js');

// The runtime in Node, for checking pages and listing the hosts they call.
function loadRuntime() {
  const code = fs.readFileSync(RUNTIME_FILE, 'utf8');
  const sandbox = vm.createContext({ console, URL, encodeURIComponent });
  vm.runInContext(`${code}\n;globalThis.__Banana = Banana;`, sandbox, { filename: RUNTIME_FILE });
  return { code, Banana: sandbox.__Banana };
}

const oneLine = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();

function bumpPatch(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version || ''));
  return m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : '0.1.0';
}

// Hosts that GM_xmlhttpRequest may call: every request host the page names, except the
// page's own site (those calls use the page's own fetch). No host is written in here.
function connectLines(page, Banana) {
  const { hosts, wildcard } = Banana.requestHosts(page);
  if (wildcard) return { lines: ['*'], hosts, wildcard };
  const own = new URL(page.host).hostname.toLowerCase();
  const others = hosts.filter((h) => h !== own);
  return { lines: [...new Set(others)], hosts, wildcard };
}

// How an exported page makes its calls: to its own site with the page's fetch, to other sites
// through Tampermonkey.
function callsCode() {
  return `
  // Calls to this page's own site use the page's fetch, with the browser's cookies.
  // Calls to other sites go through Tampermonkey, which also sends that site's cookies.
  const parseHeaders = (raw) => {
    const out = {};
    for (const line of String(raw || '').split(/\\r?\\n/)) {
      const i = line.indexOf(':');
      if (i > 0) {
        const k = line.slice(0, i).trim().toLowerCase();
        out[k] = out[k] ? out[k] + ', ' + line.slice(i + 1).trim() : line.slice(i + 1).trim();
      }
    }
    return out;
  };
  const viaFetch = async (req) => {
    const res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body, credentials: 'include' });
    const headers = {};
    res.headers.forEach((v, k) => { headers[k] = v; });
    return { status: res.status, url: res.url, headers, text: await res.text() };
  };
  const viaTampermonkey = (req) => new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: req.method, url: req.url, headers: req.headers, data: req.body, timeout: 60000,
      onload: (r) => resolve({ status: r.status, url: r.finalUrl || req.url, headers: parseHeaders(r.responseHeaders), text: r.responseText }),
      onerror: () => reject(new Error('Tampermonkey could not make the call')),
      ontimeout: () => reject(new Error('the call took longer than 60 s')),
    });
  });
  // A picture its site won't give to this page directly is fetched through Tampermonkey
  // (with that site's cookies, and marked as coming from this site) and shown from memory.
  const fetchImage = (src) => new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: 'GET', url: new URL(src, location.href).href, headers: { Referer: location.origin + '/' }, responseType: 'arraybuffer', timeout: 60000,
      onload: (r) => {
        const type = String(parseHeaders(r.responseHeaders)['content-type'] || '').split(';')[0].trim().toLowerCase();
        const bytes = new Uint8Array(r.response || new ArrayBuffer(0));
        if (r.status < 200 || r.status >= 300 || !/^image\\/[\\w.+-]+$/.test(type) || bytes.length > 8 * 1024 * 1024) return reject(new Error('no picture'));
        let text = '';
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        resolve('data:' + type + ';base64,' + btoa(text));
      },
      onerror: () => reject(new Error('Tampermonkey could not fetch the picture')),
      ontimeout: () => reject(new Error('the picture took longer than 60 s')),
    });
  });
  const request = (req) => {
    let same = false;
    try { same = new URL(req.url, location.href).origin === location.origin; } catch (e) { /* bad URL */ }
    return same ? viaFetch(req) : viaTampermonkey(req);
  };`;
}

const MOUNT_OPTIONS = `
    request,
    fetchImage,
    code: typeof CODE === 'object' ? CODE : undefined,
    name: PAGE.name,
    storage: { get: (k) => GM_getValue(k), set: (k, v) => GM_setValue(k, v) },
    notify: typeof GM_notification === 'function' ? ({ title, text }) => GM_notification({ title, text, timeout: 10000 }) : undefined,
  `;
const MENU = `
  // Buttons marked "Also in the Tampermonkey menu".
  if (typeof GM_registerMenuCommand === 'function') {
    for (const item of window.bananaApp.menuItems()) GM_registerMenuCommand(item.text, () => window.bananaApp.click(item.id));
  }`;

// The part of the userscript that runs on the page: takes the page over and starts the runtime.
function starter() {
  return `
  const wanted = PAGE.path.replace(/\\/+$/, '');
  if (location.pathname.replace(/\\/+$/, '') !== wanted) return;
${callsCode()}

  window.stop();
  const doc = document.documentElement || document.appendChild(document.createElement('html'));
  doc.innerHTML = '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title></title></head><body style="margin:0"></body>';
  document.title = PAGE.title;
  const holder = document.createElement('div');
  document.body.appendChild(holder);
  window.bananaApp = Banana.mount(holder, PAGE, {${MOUNT_OPTIONS}});${MENU}`;
}

// The part of a site page's userscript: puts the parts onto the site once its page is there.
function siteStarter() {
  return `${callsCode()}

  const go = () => {
    window.bananaApp = Banana.mount(null, PAGE, {
      site: true,${MOUNT_OPTIONS}});${MENU}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true });
  else go();`;
}

// Whether any step of the page (in any event, also inside If and For each) is of this kind.
function usesStep(page, kind, Banana) {
  const lists = [page.onLoad, page.onTimer];
  for (const c of page.components || []) if (c && typeof c === 'object') for (const v of Object.values(c)) if (Array.isArray(v)) lists.push(v);
  return lists.some((l) => Banana.allSteps(l).some((st) => st && st.do === kind));
}

// ---------- steps with JavaScript of their own ("code" steps), and libraries ----------
// Each step's code is written out as a real function, into the export and into the script the
// builder loads for Run mode. Nothing is eval'd in a browser. Here the code is only compiled
// to find mistakes; it is never run.
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// null when the code reads as JavaScript, else what's wrong (with its line).
function checkCode(src, names) {
  const text = String(src);
  try {
    new vm.Script(`(async function (${names.join(', ')}) {"use strict";\n${text}\n})`, { filename: 'step.js' });
    new AsyncFunction(...names, text); // also refuses code that closes its own function early
    return null;
  } catch (e) {
    const line = /^step\.js:(\d+)/.exec(String(e.stack || ''));
    return `${line && Number(line[1]) > 1 ? `line ${Number(line[1]) - 1}: ` : ''}${e.message}`;
  }
}

// { text, errors }: the table of functions as JavaScript text ("{ key: async function ... }"),
// and the mistakes by key. A step with a mistake gets a function that says so when it runs.
function codeTable(page, Banana, indent = '  ') {
  const names = Banana.CODE_NAMES;
  const seen = new Map();
  const errors = {};
  for (const st of Banana.pageSteps(page)) {
    if (st.do !== 'code' || typeof st.code !== 'string') continue;
    const key = Banana.codeKey(st.code);
    if (seen.has(key)) continue;
    const bad = checkCode(st.code, names);
    if (bad) errors[key] = bad;
    seen.set(key, bad
      ? `async function () { throw new Error(${JSON.stringify(bad)}); }`
      : `async function (${names.join(', ')}) {\n${st.code}\n${indent}}`);
  }
  const text = `{\n${[...seen].map(([k, fn]) => `${indent}${JSON.stringify(k)}: ${fn},\n`).join('')}${indent.slice(2)}}`;
  return { text, errors, count: seen.size };
}

// Mistakes in a page's JavaScript steps, as lines for the list of problems.
function codeProblems(page, Banana) {
  const out = [];
  const look = (who, list) => {
    for (const st of Banana.allSteps(list)) {
      if (!st || st.do !== 'code' || typeof st.code !== 'string') continue;
      const bad = checkCode(st.code, Banana.CODE_NAMES);
      if (bad) out.push(`${who}: its JavaScript has a mistake (${bad}).`);
    }
  };
  for (const c of Array.isArray(page.components) ? page.components : []) {
    if (c && typeof c === 'object') for (const ev of ['onClick', 'onEnter', 'onChange', 'onSelect']) look(`"${c.id}"`, c[ev]);
  }
  look('the page (when it opens)', page.onLoad);
  look('the page (every few minutes)', page.onTimer);
  return out;
}

// The script the builder loads before Run mode and Test this code.
function builderCode(page, Banana) {
  const { text, errors } = codeTable(page, Banana);
  return `'use strict';\nwindow.BananaCode = ${text};\nwindow.BananaCodeErrors = ${JSON.stringify(errors)};\n`;
}

// A page's libraries, as text: [{ file, text }]. Throws when one is missing.
function readLibs(root, page, Banana) {
  return (Array.isArray(page.libraries) ? page.libraries : []).map((file) => {
    if (!Banana.LIB_RE.test(file)) throw new Error(`"${file}" isn't a library file name.`);
    const full = path.join(root, 'libs', file);
    if (!fs.existsSync(full)) throw new Error(`The library libs/${file} is missing. Add it again in the page's settings, or take it off the page.`);
    return { file, text: fs.readFileSync(full, 'utf8') };
  });
}

// The banana, as an address a userscript header can hold.
const ICON = `data:image/svg+xml;base64,${fs.readFileSync(path.join(__dirname, '..', 'builder', 'banana.svg')).toString('base64')}`;

// Builds the userscript text for a page. Throws if the page has errors.
function buildUserscript(name, page, runtime = loadRuntime(), root = path.join(__dirname, '..')) {
  const { code, Banana } = runtime;
  const { errors } = Banana.validate(page);
  errors.push(...codeProblems(page, Banana));
  let libs = [];
  if (!errors.length) {
    try { libs = readLibs(root, page, Banana); } catch (e) { errors.push(e.message); }
  }
  const table = codeTable(page, Banana, '    ');
  if (errors.length) {
    const e = new Error(`The page has ${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
    e.errors = errors;
    throw e;
  }
  const connect = connectLines(page, Banana);
  const header = [
    '// ==UserScript==',
    `// @name         ${oneLine(page.title)}`,
    `// @namespace    banana-studio/${name}`,
    `// @version      ${page.version}`,
    `// @description  ${oneLine(page.description || (page.kind === 'site' ? `${page.title}: Banana parts on ${page.match.join(', ')}` : `${page.title}: a Banana page at ${page.host}${page.path}`))}`,
    ...(page.kind === 'site' ? page.match.map((m) => `// @match        ${m}`) : [`// @match        ${page.host}${page.path}*`]),
    page.kind === 'site' ? '// @run-at       document-idle' : '// @run-at       document-start',
    `// @icon         ${ICON}`,
    '// @noframes',
    '// @grant        GM_xmlhttpRequest',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    ...((page.components || []).some((c) => c && c.type === 'button' && c.menu === true) ? ['// @grant        GM_registerMenuCommand'] : []),
    ...(usesStep(page, 'notify', Banana) ? ['// @grant        GM_notification'] : []),
    ...connect.lines.map((h) => `// @connect      ${h}`),
    '// ==/UserScript==',
  ].join('\n');
  const data = JSON.stringify({ ...page, name }, null, 1);
  const start = page.kind === 'site' ? siteStarter() : starter();
  const text = `${header}

// Made by Banana Studio (runtime ${Banana.VERSION}) from pages/${name}.json.
// Edit the page in the builder and export again; changes made here are lost on the next export.
${libs.map((l) => `// ---------- libs/${l.file} ----------\n${l.text.replace(/\s+$/, '')}\n\n`).join('')}(function () {
  'use strict';
  const PAGE = ${data};
${table.count ? `\n  // ---------- the page's own JavaScript (its "Run JavaScript" steps) ----------\n  const CODE = ${table.text};\n` : ''}
  // ---------- runtime/banana.js ----------
  ${code.replace(/\n/g, '\n  ')}

  // ---------- start ----------
${start}
})();
`;
  return { text, connect };
}

// Exports pages/<name>.json: raises its version, saves that back to the page file,
// and writes dist/<name>.user.js.
function exportPage(root, name) {
  const pageFile = path.join(root, 'pages', `${name}.json`);
  const page = JSON.parse(fs.readFileSync(pageFile, 'utf8'));
  const runtime = loadRuntime();
  const next = { ...page, version: bumpPatch(page.version) };
  const { text, connect } = buildUserscript(name, next, runtime, root); // throws before anything is written
  const out = path.join(root, 'dist', `${name}.user.js`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  writeAtomic(out, text);
  writeAtomic(pageFile, JSON.stringify(next, null, 2) + '\n');
  return { file: path.relative(root, out), version: next.version, bytes: Buffer.byteLength(text), connect: connect.lines, hosts: connect.hosts, url: next.kind === 'site' ? next.designUrl || next.match[0].replace(/\*/g, '') : `${next.host}${next.path}` };
}

function writeAtomic(file, text) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// The bridge userscript, with the current runtime inside (so designing on a site uses the
// same code as the exports). Its version follows the runtime's.
const BRIDGE_VERSION = '0.5.0';
function buildBridge(runtime = loadRuntime()) {
  const template = fs.readFileSync(path.join(__dirname, '..', 'bridge', 'bridge-template.js'), 'utf8');
  const version = `${BRIDGE_VERSION}.${runtime.Banana.VERSION.replace(/\./g, '')}`;
  return template
    .split('__RUNTIME_VERSION__').join(runtime.Banana.VERSION)
    .split('__VERSION__').join(version)
    .split('__ICON__').join(ICON)
    .replace('  __RUNTIME__', () => '  ' + runtime.code.replace(/\n/g, '\n  '));
}

module.exports = { ICON, checkCode, codeTable, codeProblems, builderCode, readLibs, loadRuntime, buildUserscript, exportPage, bumpPatch, writeAtomic, buildBridge, BRIDGE_VERSION };
