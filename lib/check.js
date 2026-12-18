// Looks a page over the way a careful reviewer would, before anyone sees it.
// Used by tools/check-page.js (and by agents building pages: see skill/banana-studio).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadRuntime, codeProblems } = require('./export');

const CONTAINERS = new Set(['panel', 'groupbox']);
const BUILT_IN = new Set(['now', 'today', 'site', 'row', 'item', 'index']);
const EVENTS = ['onClick', 'onEnter', 'onChange', 'onSelect'];

// The fields each step and part may have. Anything else is a typo or a guess (and does nothing).
const STEP_FIELDS = {
  request: ['method', 'url', 'headers', 'body', 'as', 'once', 'continueOnError'],
  set: ['target', 'from', 'value'], options: ['target', 'from', 'label', 'value'], addrow: ['target', 'value', 'from'], click: ['target'],
  status: ['text'], notify: ['title', 'text'], sound: ['kind'], tab: ['title', 'badge', 'blink'],
  copy: ['from', 'value', 'format'], download: ['from', 'value', 'name', 'format'], open: ['url'],
  if: ['left', 'op', 'right', 'test', 'then', 'else'], each: ['in', 'as', 'wait', 'steps'], keep: ['name', 'value', 'from'],
  wait: ['seconds'], confirm: ['text'], stop: ['text'], code: ['code', 'input', 'as'],
  read: ['selector', 'as', 'attr', 'all'], fill: ['selector', 'value'], press: ['selector'], waitfor: ['selector', 'seconds'],
  hide: ['selector'], show: ['selector'], highlight: ['selector', 'contains', 'color'], filter: ['selector', 'text'],
};
const PART_COMMON = ['id', 'type', 'note', 'x', 'y', 'w', 'h', 'look', 'place', 'inside'];
const PART_FIELDS = {
  panel: ['title'], groupbox: ['title'], divider: [], label: ['text'], badge: ['text', 'tone'],
  textbox: ['placeholder', 'value', 'multiline', 'password', 'remember', 'onEnter'], dropdown: ['options', 'value', 'remember', 'onChange'],
  checkbox: ['text', 'value', 'remember', 'onChange'], date: ['value', 'remember', 'onChange'], file: ['text', 'accept', 'onChange'],
  button: ['text', 'style', 'key', 'menu', 'onClick'], link: ['text', 'url', 'newTab', 'onClick'], progress: ['value', 'max', 'showText'],
  image: ['src', 'fit', 'alt'], table: ['columns', 'empty', 'rows', 'onSelect'], json: ['value'], status: ['text'],
};
const PAGE_FIELDS = ['title', 'description', 'note', 'group', 'kind', 'host', 'path', 'match', 'designUrl', 'theme', 'grid', 'version', 'width', 'look', 'libraries', 'onLoad', 'every', 'onTimer', 'components', 'inside'];

// { errors, warnings, notes, connect }: errors stop an export, warnings are likely mistakes,
// notes are things to know (or to tell the user).
function checkPage(page, { root = path.join(__dirname, '..'), runtime = loadRuntime() } = {}) {
  const { Banana } = runtime;
  const errors = [];
  const warnings = [];
  const notes = [];
  if (!page || typeof page !== 'object' || Array.isArray(page)) return { errors: ['The page must be a JSON object.'], warnings, notes, connect: [] };
  const v = Banana.validate(page);
  errors.push(...v.errors);
  warnings.push(...v.warnings);
  if (!Array.isArray(page.components)) return { errors, warnings, notes, connect: [] };
  errors.push(...codeProblems(page, Banana));

  const comps = page.components.filter((c) => c && typeof c === 'object' && typeof c.id === 'string');
  const steps = Banana.pageSteps(page);

  // Libraries the page names must be in libs/ (or shipped in factory/libs/).
  for (const f of Array.isArray(page.libraries) ? page.libraries : []) {
    if (typeof f === 'string' && !fs.existsSync(path.join(root, 'libs', f)) && !fs.existsSync(path.join(root, 'factory', 'libs', f))) errors.push(`The library libs/${f} is missing: add it in the page's settings (Libraries) or put the file into libs/.`);
  }

  // Fields nothing reads.
  for (const k of Object.keys(page)) if (!PAGE_FIELDS.includes(k)) warnings.push(`The page has a field "${k}" that Banana Studio doesn't know: a typo? (known: ${PAGE_FIELDS.join(', ')})`);
  for (const c of comps) {
    const ok = PART_FIELDS[c.type];
    if (!ok) continue;
    for (const k of Object.keys(c)) if (!PART_COMMON.includes(k) && !ok.includes(k)) warnings.push(`"${c.id}" has a field "${k}" that a ${c.type} doesn't use: a typo? (a ${c.type} takes: ${ok.join(', ') || 'nothing else'})`);
  }
  const fieldsOf = (st, where) => {
    const ok = STEP_FIELDS[st.do];
    if (!ok) return;
    for (const k of Object.keys(st)) if (k !== 'do' && k !== 'note' && k !== 'node' && !ok.includes(k)) warnings.push(`A ${st.do} step (${where}) has a field "${k}" that it doesn't use: a typo? (a ${st.do} step takes: ${ok.join(', ')})`);
  };
  for (const c of comps) for (const ev of EVENTS) for (const st of Banana.allSteps(c[ev])) if (st && typeof st === 'object') fieldsOf(st, `"${c.id}"`);
  for (const ev of ['onLoad', 'onTimer']) for (const st of Banana.allSteps(page[ev])) if (st && typeof st === 'object') fieldsOf(st, 'the page');

  // Parts on top of each other, or half in a panel.
  const box = (c) => ({ l: c.x, t: c.y, r: c.x + c.w, b: c.y + c.h });
  const overlap = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const inside = (a, b) => a.l >= b.l && a.t >= b.t && a.r <= b.r && a.b <= b.b;
  for (let i = 0; i < comps.length; i++) {
    for (let j = i + 1; j < comps.length; j++) {
      const a = comps[i];
      const b = comps[j];
      if (![a, b].every((c) => ['x', 'y', 'w', 'h'].every((k) => Number.isInteger(c[k])))) continue;
      if (!overlap(box(a), box(b))) continue;
      const ca = CONTAINERS.has(a.type);
      const cb = CONTAINERS.has(b.type);
      if (!ca && !cb) warnings.push(`"${a.id}" and "${b.id}" overlap on the grid: move one.`);
      else if (ca && !cb && !inside(box(b), box(a))) warnings.push(`"${b.id}" sticks out of the ${a.type} "${a.id}": put it fully inside or fully outside.`);
      else if (cb && !ca && !inside(box(a), box(b))) warnings.push(`"${a.id}" sticks out of the ${b.type} "${b.id}": put it fully inside or fully outside.`);
      else if (ca && cb && !inside(box(a), box(b)) && !inside(box(b), box(a))) warnings.push(`The ${a.type} "${a.id}" and the ${b.type} "${b.id}" cross each other.`);
    }
  }
  // A panel's title bar covers its first row; a group box's title sits on its top edge.
  for (const p of comps.filter((c) => c.type === 'panel' && c.title)) {
    for (const c of comps) if (c !== p && !CONTAINERS.has(c.type) && inside(box(c), box(p)) && c.y === p.y) warnings.push(`"${c.id}" sits on the title bar of the panel "${p.id}" (its first row): start parts lower (y ${p.y + 2} leaves a little air).`);
  }

  // Names read in {{ }} that nothing provides.
  const ids = new Set(comps.map((c) => c.id));
  const kept = new Set();
  for (const st of steps) for (const n of Banana.stepFlow(st).keeps) kept.add(n);
  const known = (n) => ids.has(n) || kept.has(n) || BUILT_IN.has(n);
  const unknown = new Map();
  const see = (names, where) => { for (const n of names) if (!known(n)) { if (!unknown.has(n)) unknown.set(n, where); } };
  for (const c of comps) {
    for (const key of ['text', 'title', 'value', 'url', 'src', 'max', 'placeholder', 'rows']) if (typeof c[key] === 'string') see(Banana._.namesIn(c[key]), `"${c.id}" ${key}`);
    for (const ev of EVENTS) for (const st of Banana.allSteps(c[ev])) if (st && typeof st === 'object') see(Banana.stepFlow(st).reads, `a ${st.do} step of "${c.id}"`);
  }
  for (const ev of ['onLoad', 'onTimer']) for (const st of Banana.allSteps(page[ev])) if (st && typeof st === 'object') see(Banana.stepFlow(st).reads, `a ${st.do} step of the page`);
  for (const [n, where] of unknown) warnings.push(`{{${n}}} is read (${where}) but no part has that id and no step keeps that name: a typo?`);

  // What the user would otherwise not see.
  if (page.kind !== 'site' && steps.length && !comps.some((c) => c.type === 'status')) warnings.push('The page has steps but no Status bar: add one, or nobody sees what ran and what failed.');
  if (page.kind === 'site' && comps.some((c) => CONTAINERS.has(c.type)) && steps.length && !comps.some((c) => c.type === 'status')) warnings.push('The page has a panel and steps but no Status bar: put a small one in the panel, or nobody sees what ran and what failed.');
  // Calls that are not plain reads. A search or a GraphQL query sent as POST still only reads.
  const readsOnly = (st) => /^(GET|HEAD)$/i.test(String(st.method || 'GET'))
    || /search|query|autocomplete|lookup|find|list/i.test(String(st.url))
    || (st.body && typeof st.body === 'object' && typeof st.body.query === 'string' && !/^\s*mutation\b/.test(st.body.query));
  const changing = steps.filter((st) => st.do === 'request' && !readsOnly(st));
  if (changing.length) notes.push(`${changing.length} call(s) may change data (${[...new Set(changing.map((st) => `${String(st.method).toUpperCase()} ${String(st.url).slice(0, 60)}`))].join('; ')}): tell the user what they change.`);
  // Each of those needs an "Are you sure?" earlier in the same steps.
  const guarded = (list, seen = false) => {
    for (const st of Array.isArray(list) ? list : []) {
      if (!st || typeof st !== 'object') continue;
      if (st.do === 'confirm') seen = true;
      if (st.do === 'request' && !readsOnly(st) && !seen) warnings.push(`${String(st.method).toUpperCase()} ${String(st.url).slice(0, 60)} may change data and has no "Are you sure?" (confirm) step before it.`);
      for (const key of ['then', 'else', 'steps']) if (Array.isArray(st[key])) guarded(st[key], seen);
    }
  };
  for (const c of comps) for (const ev of EVENTS) guarded(c[ev]);
  for (const ev of ['onLoad', 'onTimer']) for (const st of Banana.allSteps(page[ev])) if (st && st.do === 'request' && !readsOnly(st)) warnings.push(`The page's own steps (${ev === 'onLoad' ? 'when it opens' : 'on a timer'}) make a call that may change data: ${String(st.method).toUpperCase()} ${String(st.url).slice(0, 60)}. Only read there.`);
  const primaries = comps.filter((c) => c.type === 'button' && c.style === 'primary');
  if (primaries.length > 1) warnings.push(`${primaries.length} main buttons (${primaries.map((c) => c.id).join(', ')}): keep one, the main thing to do.`);
  const bareParts = comps.filter((c) => !c.note).map((c) => c.id);
  const bareSteps = steps.filter((st) => !st.note);
  if (bareParts.length || bareSteps.length) warnings.push(`Without a note: ${[...bareParts, ...(bareSteps.length ? [`${bareSteps.length} step(s) (${[...new Set(bareSteps.map((st) => st.do))].join(', ')})`] : [])].join(', ')}. Give each part and step a "note": one sentence on what it is for.`);
  let connect = [];
  try {
    const { hosts, wildcard } = Banana.requestHosts(page);
    const own = new URL(page.host).hostname.toLowerCase();
    connect = wildcard ? ['*'] : hosts.filter((h) => h !== own);
    if (connect.length) notes.push(`Other sites it reaches (the export's @connect lines): ${connect.join(', ')}. Tampermonkey asks the user to allow each the first time.`);
  } catch (e) { /* the host is already reported */ }
  const size = Banana.pageSize(page);
  if (page.kind !== 'site' && size.w > 30) notes.push(`The page is ${size.w} cells wide: on a small window the builder scrolls sideways (30 fits).`);
  notes.push(`${comps.length} parts, ${steps.length} steps, ${size.w} × ${size.h} cells${page.kind === 'site' ? `, on ${(page.match || []).join(', ')}` : `, at ${page.host}${page.path}`}.`);
  return { errors, warnings, notes, connect };
}

module.exports = { checkPage };
