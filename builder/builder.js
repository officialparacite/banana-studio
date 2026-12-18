// Banana Studio builder: drag components onto a grid, move and resize them, set them up in
// the Settings tab, wire buttons to API calls (test a call and click a field of its answer to
// use it), and export the page as a userscript.
//
// The page shown in the middle runs runtime/banana.js, the same code every export carries.
// Its calls go through the bridge userscript, so they're signed in like the exported page's.
'use strict';

const $ = (id) => document.getElementById(id);
const PAD = 16; // the runtime's padding around the page
const ID_RE = /^[A-Za-z][\w-]*$/;
const CONTAINERS = new Set(['panel', 'groupbox']);
const NAMES = {
  panel: 'Panel', groupbox: 'Group box', divider: 'Divider', label: 'Label', badge: 'Badge', textbox: 'Text box', dropdown: 'Dropdown',
  checkbox: 'Checkbox', date: 'Date picker', file: 'File picker', button: 'Button', link: 'Link', progress: 'Progress bar', image: 'Image',
  table: 'Table', json: 'JSON box', status: 'Status bar',
};
const LOOKS = {
  panel: '', groupbox: '', divider: '', label: 'Label', badge: 'New', textbox: 'text', dropdown: 'one ▾', checkbox: 'Check',
  date: '05 Jan 2026', file: 'drop a file', button: 'Button', link: 'Open link', progress: '', image: '', table: '', json: '{ }', status: 'Ready',
};
const DEFAULTS = {
  panel: { title: 'Panel', w: 16, h: 10 },
  groupbox: { title: 'Group', w: 12, h: 6 },
  label: { text: 'Label', w: 6, h: 1 },
  textbox: { placeholder: '', w: 8, h: 1 },
  dropdown: { options: ['one', 'two', 'three'], w: 5, h: 1 },
  checkbox: { text: 'Check me', w: 5, h: 1 },
  button: { text: 'Button', w: 5, h: 1 },
  table: { empty: 'No rows', w: 16, h: 8 },
  json: { value: '', w: 10, h: 8 },
  status: { w: 20, h: 3 },
  divider: { w: 12, h: 1 },
  badge: { text: 'New', tone: 'blue', w: 3, h: 1 },
  date: { w: 6, h: 1 },
  file: { text: 'Choose a file or drop it here', accept: '.csv,.json,.txt', w: 10, h: 2 },
  link: { text: 'Open', url: '', w: 5, h: 1 },
  progress: { value: '40', w: 10, h: 1 },
  image: { src: '', fit: 'contain', w: 6, h: 4 },
};
// The settings each type has: [key, kind, label, hint].
const FIELDS = {
  panel: [['title', 'text', 'Title']],
  groupbox: [['title', 'text', 'Title']],
  label: [['text', 'text', 'Text', 'Can show values: {{alias}}, {{table1 | length}}']],
  textbox: [['placeholder', 'text', 'Hint inside'], ['value', 'text', 'Starts with'], ['multiline', 'bool', 'Several lines'], ['password', 'bool', 'Password (dots, never remembered)'], ['remember', 'boolTrue', 'Remember what was typed']],
  dropdown: [['options', 'options', 'Options', 'One per line. Write "Label | value" to show one thing and send another.'], ['value', 'text', 'Starts with'], ['remember', 'boolTrue', 'Remember the choice']],
  checkbox: [['text', 'text', 'Text'], ['value', 'bool', 'Starts checked'], ['remember', 'boolTrue', 'Remember']],
  button: [['text', 'text', 'Text', 'Can show values: Open {{table1.selected.name}}'], ['style', 'primary', 'Main button (filled blue)'], ['key', 'key', 'Shortcut', 'Click the box, then press the keys, like Ctrl+Shift+K. Works in Run mode and on the exported page.'], ['menu', 'bool', 'Also in the Tampermonkey menu (after export)']],
  table: [['columns', 'columns', 'Columns', 'One per line: field | Title, e.g. user.login | Login. Empty shows every field.'], ['empty', 'text', 'When empty']],
  json: [['value', 'text', 'Shows at first']],
  status: [['text', 'text', 'Before the first call']],
  divider: [],
  badge: [['text', 'text', 'Text', 'Can show values: {{rows | count}} open'], ['tone', 'tone', 'Color']],
  date: [['value', 'text', 'Starts with', 'A date like 2026-01-31, or {{today}}'], ['remember', 'boolTrue', 'Remember the choice']],
  file: [['text', 'text', 'Words inside'], ['accept', 'text', 'File types', 'Like .csv,.json (empty: any file). A CSV becomes rows, with the first line as the field names.']],
  link: [['text', 'text', 'Text', 'Can show values: Open {{table1.selected.name}}'], ['url', 'text', 'Address', 'https://... Can use values: https://example.com/people/{{alias}}'], ['newTab', 'boolTrue', 'Open in a new tab']],
  progress: [['value', 'text', 'Value', 'A number, or a sum: {{done / total * 100}}'], ['max', 'text', 'Out of', 'Empty means 100'], ['showText', 'boolTrue', 'Show the percent']],
  image: [['src', 'text', 'Picture address', 'https://..., or a value: {{response.json.photo}}'], ['fit', 'fit', 'Fit'], ['alt', 'text', 'Words for screen readers']],
};
const EVENT_NAMES = { onClick: 'When clicked', onEnter: 'When Enter is pressed', onChange: 'When changed', onSelect: 'When a row is clicked', onLoad: 'When the page opens', onTimer: 'Every few minutes' };
const PAGE_ID = '@page'; // stands for the page itself where step lists need a component
const STEP_NAMES = {
  request: 'Call an API', 'request-rec': 'Call an API from a recording', set: 'Put a value into a component', options: "Fill a dropdown's options", addrow: 'Add a row to a table',
  click: 'Run another button', status: 'Show a status line', copy: 'Copy to the clipboard', open: 'Open a link',
  notify: 'Show a desktop notification', sound: 'Play a sound', tab: 'Change the tab (title, count, blink)', download: 'Download as a file',
  read: 'Read from the site', fill: "Type into the site's box", press: "Press the site's button", waitfor: 'Wait until it shows',
  hide: 'Hide part of the site', show: 'Show it again', highlight: 'Highlight part of the site', filter: "Filter the site's rows",
  if: 'If ... otherwise ...', each: 'For each item in a list', keep: 'Keep a value', wait: 'Wait',
  confirm: 'Ask "Are you sure?"', stop: 'Stop here', code: 'Run JavaScript',
};
const STEP_GROUPS = [
  ['Calls', ['request', 'request-rec']],
  ['Components', ['set', 'options', 'addrow', 'click']],
  ['Logic', ['if', 'each', 'keep', 'wait', 'confirm', 'stop']],
  ['The site (pages on a site)', ['read', 'fill', 'press', 'waitfor', 'hide', 'show', 'highlight', 'filter']],
  ['Tell me', ['status', 'notify', 'sound', 'tab']],
  ['Files and clipboard', ['copy', 'download']],
  ['Other', ['open']],
  ['Your own code', ['code']],
];
const OPS = [['is', 'is'], ['isnt', "isn't"], ['gt', 'is more than'], ['lt', 'is less than'], ['gte', 'is at least'], ['lte', 'is at most'],
  ['contains', 'contains'], ['lacks', "doesn't contain"], ['empty', 'is empty'], ['notempty', "isn't empty"]];
const INNER_NAMES = { then: 'Then', else: 'Otherwise', steps: 'For each one, do' };
const VALUE_TYPES = new Set(['label', 'badge', 'textbox', 'dropdown', 'checkbox', 'date', 'file', 'link', 'progress', 'image', 'table', 'json']);

const state = {
  pages: [],
  name: null,       // the open page's name
  page: null,       // the open page (the source of truth while editing)
  savedText: '',    // the page file's text as last loaded or saved
  app: null,        // the running page in the middle
  bridge: null,
  lastExport: null,
  mode: 'design',
  selected: null,   // id of the selected component
  undo: [],
  redo: [],
  mergeKey: null,   // typing into one field makes one undo step
  tests: new Map(), // test results of request steps, by step object
  drag: null,
  saving: null,
  saveTimer: null,
  conflict: false,  // the file changed on disk while there were unsaved edits: wait for the user
  lookClip: null,   // a look copied with Copy look
  opening: null,    // the page the user is opening, until it shows
  code: {},         // the page's own JavaScript (its Run JavaScript steps) as functions, loaded from the server
  libs: [],         // the library files in libs/
  lastRuns: new Map(), // how each step last ran (Run mode, tests), by owner and step text
};

const pageText = (page) => JSON.stringify(page, null, 2) + '\n';
const grid = () => (state.page && Number.isInteger(state.page.grid) ? state.page.grid : 24);
const comps = () => (state.page && Array.isArray(state.page.components) ? state.page.components : []);
const byId = (id) => comps().find((c) => c && c.id === id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// True while the keyboard is in a text box, also one inside the preview's shadow DOM
// (there, document.activeElement is only the preview's host element).
const typingInField = () => {
  let a = document.activeElement;
  while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
};

// ---------- talking to the server ----------

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'X-Banana': '1', ...(opts.headers || {}) } });
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) {
    const err = new Error((data && data.error) || `HTTP ${res.status}`);
    err.data = data;
    throw err;
  }
  return data;
}

function say(text, bad = false) {
  const m = $('sbMsg');
  m.textContent = text;
  m.className = 'grow' + (bad ? ' err' : '');
}

// ---------- the bridge ----------

const waiting = new Map();
let seq = 0;

window.addEventListener('message', (ev) => {
  if (ev.origin !== location.origin) return;
  const m = ev.data;
  if (!m || typeof m !== 'object') return;
  if (m.type === 'banana:bridge') {
    state.bridge = m.version || '?';
    showBridge();
  } else if (m.type && m.type.startsWith('banana:design-')) {
    designMessage(m);
  } else if (m.type === 'banana:response' && waiting.has(m.id)) {
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    clearTimeout(w.timer);
    if (m.ok) w.resolve(m.response);
    else w.reject(new Error(m.error || 'the call failed'));
  }
});

// The bridge's version is like 0.3.0.020: designing on a site needs 0.3 or later.
function bridgeAtLeast(major, minor) {
  const [a, b] = String(state.bridge || '0.0').split('.').map(Number);
  return a > major || (a === major && b >= minor);
}

function showBridge() {
  const a = $('bridge');
  if (state.bridge && !bridgeAtLeast(0, 5)) {
    a.textContent = 'Bridge: update';
    a.className = 'pill off';
    a.title = 'A new bridge can also fetch pictures that need your sign-in. Click, then Reinstall in Tampermonkey, then reload this page.';
    $('sbBridge').textContent = 'BRIDGE: OLD';
  } else if (state.bridge) {
    a.textContent = `Bridge: on (${state.bridge})`;
    a.className = 'pill on';
    a.title = 'Calls on this page are made through Tampermonkey with your sign-in.';
    $('sbBridge').textContent = 'BRIDGE: ON';
  } else {
    a.textContent = 'Bridge: off. Click to install';
    a.className = 'pill off';
    a.title = 'Install the bridge userscript in Tampermonkey, then reload this page.';
    $('sbBridge').textContent = 'BRIDGE: OFF';
  }
}

const pingBridge = () => window.postMessage({ type: 'banana:ping' }, location.origin);

function bridgeRequest(req) {
  if (!state.bridge) {
    return Promise.reject(new Error("the bridge isn't installed. Install it from the red Bridge button at the top right, then reload this page"));
  }
  const id = `r${++seq}-${Date.now()}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Error('no answer from the bridge after 70 s'));
    }, 70000);
    waiting.set(id, { resolve, reject, timer });
    window.postMessage({ type: 'banana:request', id, request: req }, location.origin);
  });
}

// ---------- designing a page on its site (in the site's own tab, through the bridge) ----------

function designOnSite() {
  if (!state.page || state.page.kind !== 'site') return;
  if (!state.bridge) { say('Install the bridge first: click the red Bridge button at the top right.', true); return; }
  if (!bridgeAtLeast(0, 3)) { say('Update the bridge first: click Bridge: update at the top right, Reinstall in Tampermonkey, then reload this page.', true); return; }
  const url = state.page.designUrl || String((state.page.match || [])[0] || '').replace(/\*/g, '');
  let origin;
  try { origin = new URL(url).origin; } catch (e) { say('Set "Design on" in the page settings to a page of the site.', true); return; }
  const session = `d${Date.now().toString(36)}`;
  state.design = { session, name: state.name, origin, url, ready: false, lastPage: pageText(state.page) };
  window.postMessage({ type: 'banana:design-open', session, origin, name: state.name, page: state.page, selected: state.selected,
    extras: { defaults: DEFAULTS, names: NAMES, groups: paletteGroups() } }, location.origin);
  window.open(url, '_blank');
  say(`Opening ${url} to design on it...`);
  drawSiteBar();
}

function stopDesign() {
  if (!state.design) return;
  window.postMessage({ type: 'banana:design-close', session: state.design.session }, location.origin);
  state.design = null;
  drawSiteBar();
  say('Stopped designing on the site.');
}

function designMessage(m) {
  const d = state.design;
  if (!d || m.session !== d.session) return;
  if (m.type === 'banana:design-ready') {
    d.ready = true;
    say(`Designing on ${m.url}. Drag parts there; click one to set it up here.`);
  } else if (m.type === 'banana:design-edit' && m.page && state.name === d.name && state.page) {
    d.lastPage = pageText(m.page); // so this edit isn't sent straight back
    change((p) => {
      for (const k of Object.keys(p)) delete p[k];
      Object.assign(p, m.page);
    });
    if (state.selected && !byId(state.selected)) select(null);
  } else if (m.type === 'banana:design-select' && state.name === d.name) {
    select(m.id || null);
  } else if (m.type === 'banana:design-picked' && d.picking && m.token === d.picking.token) {
    const { onPicked } = d.picking;
    d.picking = null;
    onPicked({ selector: m.selector, rows: m.rows, text: m.text });
  } else if (m.type === 'banana:design-done') {
    state.design = null;
    say('Done designing on the site.');
  }
  drawSiteBar();
}

// Sends the page to the site tab when it changed here (settings, the board, undo...).
let designTimer;
function pushDesign() {
  const d = state.design;
  if (!d || !d.ready || state.name !== d.name || !state.page) return;
  clearTimeout(designTimer);
  designTimer = setTimeout(() => {
    const text = pageText(state.page);
    if (text === d.lastPage && d.lastSelected === state.selected) return;
    d.lastPage = text;
    d.lastSelected = state.selected;
    window.postMessage({ type: 'banana:design-page', session: d.session, page: state.page, selected: state.selected }, location.origin);
  }, 120);
}

function drawSiteBar() {
  const bar = $('siteBar');
  const page = state.page;
  bar.hidden = !(page && page.kind === 'site');
  if (bar.hidden) return;
  bar.textContent = '';
  const on = state.design && state.design.name === state.name;
  bar.append(el('span', '', on ? (state.design.ready ? 'Designing on the site, in its own tab.' : 'Opening the site...') : 'These parts go onto'),
    ...(on ? [] : [el('code', '', (page.match || []).join(', '))]), el('span', 'grow'));
  const b = el('button', on ? '' : 'primary', on ? 'Stop designing' : 'Design on the site');
  b.id = 'designSite';
  b.addEventListener('click', () => (on ? stopDesign() : designOnSite()));
  bar.append(b);
}

// ---------- pages ----------

// A file written by hand (other spacing) is not an edit: compare with the loaded page as the builder writes it.
const dirty = () => state.page !== null && pageText(state.page) !== (state.cleanText == null ? state.savedText : state.cleanText);

function showState() {
  $('export').disabled = state.page === null;
  $('export2').disabled = state.page === null;
  $('undo').disabled = !state.undo.length;
  $('redo').disabled = !state.redo.length;
  $('sbState').textContent = state.page === null ? '-' : state.saving ? 'SAVING' : dirty() ? 'NOT SAVED' : 'SAVED';
  document.title = `${state.name || 'Banana Studio'} - Banana Studio`;
}

async function loadList() {
  const data = await api('/api/pages');
  state.pages = data.pages;
  drawPageList();
  $('sbPages').textContent = `PAGES: ${state.pages.length}`;
}

// The Pages list, in groups (a page's "group"). Without any group it is one plain list.
const groupNames = () => [...new Set(state.pages.map((p) => p.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
function drawPageList() {
  const ul = $('pageList');
  ul.textContent = '';
  const row = (p) => {
    const li = el('li', p.name === state.name ? 'on' : '');
    li.dataset.name = p.name;
    li.append(el('div', '', p.title), el('div', 'name', `${p.name}${p.version ? '  v' + p.version : ''}`));
    if (p.errors.length) li.append(el('div', 'name bad', `${p.errors.length} problem${p.errors.length === 1 ? '' : 's'}`));
    li.addEventListener('click', () => { if (!pageDrag.moved) openPage(p.name); });
    li.addEventListener('pointerdown', (ev) => startPageDrag(ev, p, li));
    const del = el('button', 'del', '✕');
    del.title = `Delete ${p.title}`;
    del.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    del.addEventListener('click', (ev) => { ev.stopPropagation(); deletePage(p).catch((e) => say(e.message, true)); });
    li.append(del);
    return li;
  };
  const names = groupNames();
  if (!Array.isArray(ui.closedPageGroups)) ui.closedPageGroups = [];
  for (const g of names.length ? [...names, ''] : ['']) {
    const pages = state.pages.filter((p) => (p.group || '') === g);
    const closed = names.length > 0 && ui.closedPageGroups.includes(g);
    if (names.length) {
      if (!g && !pages.length) continue;
      const head = el('li', 'pgroup' + (closed ? ' closed' : ''));
      head.dataset.group = g;
      head.title = g ? 'Click to open or close. Double-click to rename. Drag a page here to put it in this group.' : 'Pages in no group. Drag a page here to take it out of its group.';
      head.append(el('span', 'chev', '▾'), el('span', 'gname', g || 'No group'), el('span', 'count', String(pages.length)));
      let clickTimer;
      head.addEventListener('click', () => {
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          ui.closedPageGroups = ui.closedPageGroups.includes(g) ? ui.closedPageGroups.filter((x) => x !== g) : [...ui.closedPageGroups, g];
          saveUi();
          drawPageList();
        }, 220); // a double-click renames instead
      });
      if (g) head.addEventListener('dblclick', () => { clearTimeout(clickTimer); renameGroup(g).catch((e) => say(e.message, true)); });
      ul.append(head);
    }
    if (!closed) for (const p of pages) { const li = row(p); if (names.length) li.classList.add('ingroup'); ul.append(li); }
  }
  if (state.pages.length) {
    const add = el('li', 'newgroup', '+ New group');
    add.title = 'Drag a page onto this to start a group';
    add.addEventListener('click', () => say('Drag a page onto "+ New group" to start a group, or type one in the page\'s Group box.'));
    ul.append(add);
  }
}

// Puts a page into a group ('' takes it out). The open page changes like any edit (so Undo works).
async function setPageGroup(name, group) {
  const g = String(group || '').trim().slice(0, 40);
  const p = state.pages.find((q) => q.name === name);
  if (!p || (p.group || '') === g) return;
  if (name === state.name && state.page) {
    change((q) => { if (g) q.group = g; else delete q.group; });
    await saveNow();
  } else {
    await api(`/api/pages/${encodeURIComponent(name)}/group`, { method: 'PUT', body: JSON.stringify({ group: g }) });
  }
  await loadList();
}
async function renameGroup(old) {
  const next = (window.prompt(`Rename the group "${old}" to:`, old) || '').trim();
  if (!next || next === old) return;
  for (const p of state.pages.filter((q) => q.group === old)) await setPageGroup(p.name, next);
  ui.closedPageGroups = (ui.closedPageGroups || []).filter((x) => x !== old);
  saveUi();
  drawPageList();
  say(`Renamed the group ${old} to ${next}.`);
}

// Dragging a page's row onto a group's name (or onto "+ New group") moves it there.
const pageDrag = { moved: false };
function startPageDrag(ev, p, li) {
  if (ev.button !== 0) return;
  const start = { x: ev.clientX, y: ev.clientY };
  let ghost = null;
  let over = null;
  pageDrag.moved = false;
  const target = (x, y) => {
    const hit = document.elementFromPoint(x, y);
    const row = hit && hit.closest ? hit.closest('#pageList li') : null;
    if (!row) return null;
    if (row.classList.contains('pgroup') || row.classList.contains('newgroup')) return row;
    // Dropping on a page inside a group counts as dropping on that group.
    let head = row.previousElementSibling;
    while (head && !head.classList.contains('pgroup')) head = head.previousElementSibling;
    return head;
  };
  const move = (e) => {
    if (!ghost && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
    if (!ghost) {
      pageDrag.moved = true;
      ghost = el('div', 'page-ghost', p.title);
      document.body.append(ghost);
      li.classList.add('dragging');
      $('pageList').classList.add('dropping');
    }
    ghost.style.left = `${e.clientX + 10}px`;
    ghost.style.top = `${e.clientY + 8}px`;
    const t = target(e.clientX, e.clientY);
    if (t !== over) {
      if (over) over.classList.remove('drop');
      over = t;
      if (over) over.classList.add('drop');
    }
  };
  const end = async () => {
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', end, true);
    window.removeEventListener('pointercancel', end, true);
    if (!ghost) return;
    ghost.remove();
    li.classList.remove('dragging');
    $('pageList').classList.remove('dropping');
    const t = over;
    if (t) t.classList.remove('drop');
    setTimeout(() => { pageDrag.moved = false; }, 0); // the click that ends the drag must not open the page
    if (!t) return;
    try {
      if (t.classList.contains('newgroup')) {
        const name = (window.prompt(`Name of the new group for "${p.title}":`) || '').trim();
        if (!name) return;
        await setPageGroup(p.name, name);
        say(`${p.title} is now in the new group ${name}.`);
      } else {
        const g = t.dataset.group || '';
        if ((p.group || '') === g) return;
        await setPageGroup(p.name, g);
        say(g ? `${p.title} is now in ${g}.` : `${p.title} is now in no group.`);
      }
    } catch (e) {
      say(e.message, true);
    }
  };
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}

// Deletes a page after asking. Its file goes to pages/.trash (not gone for good).
async function deletePage(p) {
  if (!window.confirm(`Delete "${p.title}" (${p.name})?\n\nIts file moves to the pages/.trash folder, so it can be brought back. If you installed its script, it stays in Tampermonkey until you remove it there.`)) return;
  const wasOpen = p.name === state.name;
  if (wasOpen) {
    clearTimeout(state.saveTimer); // an edit still waiting must not write the file back
    state.savedText = pageText(state.page);
    state.cleanText = null;
    if (designing()) stopDesign();
  }
  await api(`/api/pages/${encodeURIComponent(p.name)}`, { method: 'DELETE' });
  await loadList();
  if (wasOpen) {
    if (state.pages.length) await openPage(state.pages[0].name);
    else { history.replaceState(null, '', location.pathname); location.reload(); return; }
  }
  say(`Deleted ${p.title}. Its file is in pages/.trash.`);
}

// Every page the user opens (a click, New, "Load the file") gets the next number, and
// state.opening names it until it shows. A reload after a change on disk carries the number
// seen when the news came, and gives way to any page the user opened since or is opening:
// it must never switch the builder back to a page being left.
let opens = 0;

async function openPage(name, { seen } = {}) {
  const reload = seen !== undefined;
  if (reload && (seen !== opens || state.opening)) return false;
  const ticket = reload ? seen : ++opens;
  if (!reload) state.opening = name;
  try {
    if (!reload && name !== state.name && dirty() && !(await saveNow())) {
      say('First choose what to keep, in the yellow strip above the page.', true);
      return false;
    }
    const data = await api(`/api/pages/${encodeURIComponent(name)}`);
    if (ticket !== opens || (reload && state.opening)) return false;
    showLoaded(name, data);
    return true;
  } finally {
    if (!reload && ticket === opens) state.opening = null;
  }
}

function showLoaded(name, data) {
  let page;
  try {
    page = JSON.parse(data.text);
  } catch (e) {
    page = null;
  }
  const switching = name !== state.name;
  state.name = name;
  state.savedText = data.text;
  state.cleanText = page ? pageText(page) : null;
  $('banner').hidden = true;
  if (switching) {
    if (state.app) state.app.destroy();
    state.app = null;
    state.undo = [];
    state.redo = [];
    state.tests = new Map();
    state.selected = null;
    state.lastExport = null;
    showExport();
    history.replaceState(null, '', `#${name}`);
    $('stageScroll').scrollTo(0, 0); // another page starts at its top-left corner
  }
  $('sbPage').textContent = `PAGE: ${name}`;
  for (const li of $('pageList').children) li.classList.toggle('on', li.dataset.name === name);
  if (page && typeof page === 'object' && Array.isArray(page.components)) {
    state.page = page;
    if (state.selected && !byId(state.selected)) state.selected = null;
    $('editor').value = data.text;
    refresh();
  } else {
    // The file can't be edited visually until its JSON is fixed: show it in the JSON tab.
    state.page = null;
    $('editor').value = data.text;
    renderOverlay();
    renderProps();
    checkJson();
    switchTab('json');
    say(`pages/${name}.json isn't valid JSON yet: fix it in the JSON tab.`, true);
  }
  showState();
}

// Applies an edit to the page, with undo, and saves it shortly after.
function change(edit, { merge = null, props = true } = {}) {
  if (!state.page) return;
  const before = pageText(state.page);
  edit(state.page);
  if (pageText(state.page) === before) return;
  if (!merge || merge !== state.mergeKey) {
    state.undo.push(before);
    if (state.undo.length > 200) state.undo.shift();
  }
  state.mergeKey = merge;
  state.redo = [];
  refresh({ props });
  scheduleSave();
}

// Undo and redo keep the page's version: an export raised it, and going back below it would
// make the next export look old to Tampermonkey.
function restore(text) {
  const version = state.page.version;
  state.page = JSON.parse(text);
  if (version !== undefined) state.page.version = version;
  state.mergeKey = null;
  if (state.selected && !byId(state.selected)) state.selected = null;
  refresh();
  scheduleSave();
}

function undo() {
  if (!state.undo.length || !state.page) return;
  state.redo.push(pageText(state.page));
  restore(state.undo.pop());
}

function redo() {
  if (!state.redo.length || !state.page) return;
  state.undo.push(pageText(state.page));
  restore(state.redo.pop());
}

function scheduleSave() {
  showState();
  clearTimeout(state.saveTimer);
  if (state.conflict) return;
  state.saveTimer = setTimeout(() => { saveNow().catch((e) => say(e.message, true)); }, 600);
}

async function saveNow({ force = false } = {}) {
  clearTimeout(state.saveTimer);
  if (state.conflict && !force) return false;
  if (!state.page || !state.name || !dirty()) return true;
  const text = pageText(state.page);
  state.saving = text;
  showState();
  try {
    // Unless forced, the server only saves over the text loaded here (see server.js).
    const headers = { 'Content-Type': 'application/json' };
    if (!force) headers['X-Banana-Base'] = fingerprint(state.savedText);
    await api(`/api/pages/${encodeURIComponent(state.name)}`, { method: 'PUT', body: text, headers });
    state.savedText = text;
    state.cleanText = null;
    loadList().catch(() => {});
    return true;
  } catch (e) {
    if (e.data && e.data.changedOnDisk) {
      showConflict(state.name);
      return false;
    }
    throw e;
  } finally {
    state.saving = null;
    showState();
  }
}

// FNV-1a and the length of a text, as server.js computes it: tells whether a file changed.
function fingerprint(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16).padStart(8, '0')}-${text.length}`;
}

// The page file changed on disk while there were edits here: saving waits for a choice.
function showConflict(name) {
  state.conflict = true;
  clearTimeout(state.saveTimer);
  const b = $('banner');
  b.textContent = `pages/${name}.json changed on disk while you were editing it. Saving waits until you choose. `;
  const reload = el('button', '', 'Load the file (lose my edits)');
  reload.addEventListener('click', () => { state.conflict = false; state.page = null; state.savedText = ''; state.cleanText = null; openPage(name); });
  const keep = el('button', '', 'Keep my edits (overwrite the file)');
  keep.addEventListener('click', () => { state.conflict = false; b.hidden = true; saveNow({ force: true }).catch((e) => say(e.message, true)); });
  b.append(reload, keep);
  b.hidden = false;
  showState();
}

// ---------- drawing ----------

function refresh({ props = true } = {}) {
  pushDesign();
  renderPreview();
  renderOverlay();
  if (props) renderProps();
  if (document.activeElement !== $('editor') && state.page) $('editor').value = pageText(state.page);
  showProblems();
  showState();
}

function renderPreview() {
  if (!state.page) return;
  const page = state.page;
  $('previewTitle').textContent = page.title || state.name;
  $('previewUrl').textContent = page.kind === 'site' ? `on ${(page.match || []).join(', ')}` : `${page.host || '?'}${page.path || ''}`;
  drawSiteBar();
  if (state.app) {
    state.app.update(page);
    showGrid();
    return;
  }
  state.app = Banana.mount($('stageHost'), page, {
    // An address like /api/people/x means the page's own site: here that is its "host".
    // A call to that site also says where it comes from, as it will on the exported page
    // (Referer: the page's address; Origin, when it isn't a plain GET).
    request: (req) => {
      let url = req.url;
      const headers = { ...(req.headers || {}) };
      try {
        const site = new URL(state.page.host);
        url = new URL(req.url, site).href;
        const has = (name) => Object.keys(headers).some((k) => k.toLowerCase() === name);
        if (new URL(url).origin === site.origin) {
          if (!has('referer')) headers.Referer = pageAddress();
          if (!/^(GET|HEAD)$/i.test(req.method || 'GET') && !has('origin')) headers.Origin = site.origin;
        }
      } catch (e) { /* left as typed: the call says what's wrong */ }
      if (sameOrigin(url)) return directRequest({ ...req, url }); // the practice site: no bridge needed
      return bridgeRequest({ ...req, url, headers });
    },
    // A picture the site refuses to give the builder's page directly: fetched through the
    // bridge, with your sign-in, marked as coming from the page's own site.
    fetchImage: async (src) => {
      // Right after the builder loads, the bridge may not have answered yet: give it a moment.
      for (let n = 0; n < 50 && !state.bridge; n++) await new Promise((r) => setTimeout(r, 100));
      const site = new URL(state.page.host);
      const r = await bridgeRequest({ method: 'GET', url: new URL(src, site).href, headers: { Referer: `${site.origin}/` }, binary: true });
      if (!r || !r.dataUrl) throw new Error('no picture');
      return r.dataUrl;
    },
    name: `builder:${state.name}`,
    storage: { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
    showGrid: false, // the stage behind the page draws the grid
    embedded: true,
    start: state.mode === 'run', // its own steps and shortcuts run in Run mode only
    // Each time a code step is about to run, only this page's libraries show. While one of them
    // isn't loaded yet the table is empty, so the runtime asks loadCode for it first.
    code: () => (showLibs(state.page && state.page.libraries) ? state.code : {}),
    loadCode,
    // In the preview, {{site}} is the page this one is designed on (a page on a site) or will live at.
    siteUrl: () => { try { return pageAddress(); } catch (e) { return undefined; } },
    onStep: (ev) => { if (typeof stepRan === 'function') stepRan(ev); },
  });
}

// Calls to this server itself (the practice site) need no bridge: the page's own fetch does it.
const sameOrigin = (url) => { try { return new URL(url, location.href).origin === location.origin; } catch (e) { return false; } };
// A page must not reach the builder's own API this way (it would go with the builder's own
// cookies and origin): on this server, a page may only call the practice site.
async function directRequest(req) {
  const to = new URL(req.url, location.href);
  if (to.origin === location.origin && to.pathname !== '/practice' && !to.pathname.startsWith('/practice/')) {
    throw new Error("This address is the builder's own, and a page can't call it. The practice site's addresses start with /practice, like /practice/api/people.");
  }
  const res = await fetch(to.href, { method: req.method || 'GET', headers: req.headers || {}, body: /^(GET|HEAD)$/i.test(req.method || 'GET') ? undefined : req.body, credentials: 'same-origin' });
  const headers = {};
  res.headers.forEach((v, k) => { headers[k] = v; });
  return { status: res.status, url: res.url, headers, text: await res.text() };
}

// Where the open page lives once exported: its made-up address, or the site page it is designed on.
const pageAddress = () => {
  const p = state.page;
  if (p.kind === 'site') return p.designUrl || `${p.host}/`;
  return `${p.host}${p.path || '/'}`;
};

// ---------- the page's own JavaScript, and libraries ----------
// A step's code is never eval'd. The server writes the saved page's code as a script of real
// functions (/code/<page>.js), and that script is loaded here when a code step is about to run.
let codeSeq = 0;
function addScript(src) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = src;
    tag.onload = () => { tag.remove(); resolve(); };
    tag.onerror = () => { tag.remove(); reject(new Error(`Could not load ${src}`)); };
    document.head.append(tag);
  });
}
// A page sees only the libraries it lists, as it will once exported. Every library file is
// loaded once, and the names it added to window are noted. For a page that doesn't list the
// library those names are put away, and for a page that does they are put back.
// Only what a library hangs on window can be put away: a top-level const, let or class in a
// library's file is not on window, so it stays for every page until the builder is reloaded.
const libNames = new Map(); // file -> the names it added to window, with their values
const libFailed = new Set(); // files that could not be loaded (tried again the next time)
const libFiles = (files) => (Array.isArray(files) ? files : []).filter((f) => typeof f === 'string');
// Puts the names away and back, at once. True when every listed library has been loaded (or tried).
function showLibs(files) {
  const wanted = libFiles(files);
  for (const [file, names] of libNames) {
    if (wanted.includes(file)) continue;
    for (const n of Object.keys(names)) {
      try { delete window[n]; } catch (e) { window[n] = undefined; } // a "var" can't be deleted: it is emptied
    }
  }
  for (const file of wanted) for (const [n, v] of Object.entries(libNames.get(file) || {})) window[n] = v;
  return wanted.every((f) => libNames.has(f) || libFailed.has(f));
}
// Loads the listed libraries that aren't loaded yet, one at a time (so each file's names can be
// told apart), then shows only the listed ones. onError(file) is called for one that can't be loaded.
let libQueue = Promise.resolve();
function useLibs(files, onError) {
  const run = libQueue.then(async () => {
    for (const file of libFiles(files)) {
      if (libNames.has(file)) continue;
      const before = new Set(Object.getOwnPropertyNames(window));
      try {
        await addScript(`/libs/${encodeURIComponent(file)}`);
      } catch (e) {
        libFailed.add(file);
        if (onError) onError(file);
        continue;
      }
      const added = {};
      for (const n of Object.getOwnPropertyNames(window)) if (!before.has(n) && n !== 'BananaCode' && n !== 'BananaCodeErrors') added[n] = window[n];
      libNames.set(file, added);
      libFailed.delete(file);
    }
    showLibs(files);
  });
  libQueue = run.catch(() => {});
  return run;
}
async function loadCode() {
  if (!state.page || !state.name) return;
  const name = state.name;
  await useLibs(state.page.libraries, (file) => say(`The library ${file} could not be loaded. Is it still in libs/?`, true));
  if (dirty()) await saveNow();
  await addScript(`/code/${encodeURIComponent(name)}.js?v=${++codeSeq}`);
  if (state.name === name) state.code = window.BananaCode || {};
}
async function loadLibs() {
  try { state.libs = (await api('/api/libs')).libs; } catch (e) { state.libs = []; }
}

// The grid shows in Design mode only. Turning it on or off doesn't draw the page again, so
// what was typed and loaded in Run mode stays.
const gridOn = () => $('showGrid').checked && state.mode === 'design';
function showGrid() {
  $('stage').classList.toggle('grid', gridOn());
}

function rectOf(c) {
  const g = grid();
  return { left: PAD + c.x * g, top: PAD + c.y * g, width: c.w * g, height: c.h * g };
}

function placeBox(box, c) {
  const r = rectOf(c);
  Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
}

function sizeStage() {
  const g = grid();
  let maxX = 0;
  let maxY = 0;
  for (const c of comps()) {
    if (!c) continue;
    maxX = Math.max(maxX, (Number(c.x) || 0) + (Number(c.w) || 1));
    maxY = Math.max(maxY, (Number(c.y) || 0) + (Number(c.h) || 1));
  }
  maxX = Math.max(maxX, Banana.pageSize(state.page).w);
  const stage = $('stage');
  stage.style.setProperty('--g', g + 'px');
  stage.style.width = `${PAD * 2 + (maxX + 16) * g}px`;
  stage.style.height = `${PAD * 2 + (maxY + 10) * g}px`;
  stage.classList.toggle('grid', gridOn());
  stage.classList.toggle('dark', state.page.theme === 'dark');
  const bg = state.page.look && state.page.look.background;
  stage.style.setProperty('--page-bg', Banana._.isColor(bg) ? bg : '');
}

// ---------- guides: the page's outline and its middle lines ----------
const guidesOn = () => ui.guides !== false && state.mode === 'design' && !!state.page && state.page.kind !== 'site';
// "moving" is the part being dragged or resized right now ({ x, y, w, h }), else the selected part counts.
function drawGuides(moving) {
  const host = $('guides');
  host.hidden = !guidesOn();
  if (host.hidden) return;
  const g = grid();
  const { w, h } = Banana.pageSize(state.page);
  const frame = host.querySelector('.frame');
  const v = host.querySelector('.vline');
  const hl = host.querySelector('.hline');
  const size = host.querySelector('.size');
  Object.assign(frame.style, { left: `${PAD}px`, top: `${PAD}px`, width: `${w * g}px`, height: `${h * g}px` });
  Object.assign(v.style, { left: `${PAD + (w * g) / 2}px`, top: `${PAD - 6}px`, height: `${h * g + 12}px` });
  Object.assign(hl.style, { top: `${PAD + (h * g) / 2}px`, left: `${PAD - 6}px`, width: `${w * g + 12}px` });
  Object.assign(size.style, { left: `${PAD}px`, top: `${PAD}px` });
  size.textContent = `${w} × ${h} cells`;
  const c = moving || byId(state.selected);
  v.classList.toggle('lit', !!c && c.x * 2 + c.w === w);
  hl.classList.toggle('lit', !!c && c.y * 2 + c.h === h);
}

// ---------- wires: what flows where ----------
const SVG_NS = 'http://www.w3.org/2000/svg';
const wiresMode = () => (['off', 'selected', 'all'].includes(ui.wires) ? ui.wires : 'selected');
const ownerOf = (from) => (from === 'page opens' || from === 'timer' ? PAGE_ID : from === 'run' ? state.selected || PAGE_ID : from);
function drawWires() {
  const host = $('wires');
  const mode = wiresMode();
  host.textContent = '';
  $('wireLegend').hidden = mode === 'off' || !state.page;
  host.hidden = mode === 'off' || !state.page;
  if (host.hidden) return;
  let edges = Banana.flows(state.page).map((e) => ({ ...e, from: e.from === '@page' ? PAGE_ID : e.from, to: e.to === '@page' ? PAGE_ID : e.to }));
  const sel = state.selected;
  if (mode === 'selected') edges = sel ? edges.filter((e) => e.from === sel || e.to === sel) : [];
  if (!edges.length) return;
  const pagePoint = { left: 4, top: 2, width: 52, height: 18 };
  if (edges.some((e) => e.from === PAGE_ID || e.to === PAGE_ID)) host.append(el('div', 'wire-page', '▶ page'));
  const rect = (id) => (id === PAGE_ID ? pagePoint : byId(id) ? rectOf(byId(id)) : null);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '1');
  svg.setAttribute('height', '1');
  const defs = document.createElementNS(SVG_NS, 'defs');
  for (const [kind, color] of [['in', '#2f6bff'], ['out', '#f08c00'], ['run', '#8b5cf6']]) {
    const m = document.createElementNS(SVG_NS, 'marker');
    Object.entries({ id: `arrow-${kind}`, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' }).forEach(([k, v]) => m.setAttribute(k, v));
    const tip = document.createElementNS(SVG_NS, 'path');
    tip.setAttribute('d', 'M0,0 L10,5 L0,10 z');
    tip.setAttribute('fill', color);
    m.append(tip);
    defs.append(m);
  }
  svg.append(defs);
  // Several wires between the same two sides fan out a little, so each stays visible.
  const lane = new Map();
  for (const e of edges) {
    const a = rect(e.from);
    const b = rect(e.to);
    if (!a || !b) continue;
    const ac = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
    const bc = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    const key = `${[e.from, e.to].sort().join('|')}`;
    const n = lane.get(key) || 0;
    lane.set(key, n + 1);
    const shift = (n - 0) * 7;
    let p1;
    let p2;
    let c1;
    let c2;
    const sideBySide = b.left >= a.left + a.width - 4 || a.left >= b.left + b.width - 4;
    if (sideBySide) {
      const right = bc.x > ac.x;
      p1 = { x: right ? a.left + a.width : a.left, y: ac.y + shift };
      p2 = { x: right ? b.left : b.left + b.width, y: bc.y + shift };
      const bend = Math.max(36, Math.abs(p2.x - p1.x) / 2);
      c1 = { x: p1.x + (right ? bend : -bend), y: p1.y };
      c2 = { x: p2.x + (right ? -bend : bend), y: p2.y };
    } else {
      const down = bc.y > ac.y;
      p1 = { x: ac.x + shift, y: down ? a.top + a.height : a.top };
      p2 = { x: bc.x + shift, y: down ? b.top : b.top + b.height };
      const bend = Math.max(30, Math.abs(p2.y - p1.y) / 2);
      c1 = { x: p1.x, y: p1.y + (down ? bend : -bend) };
      c2 = { x: p2.x, y: p2.y + (down ? -bend : bend) };
    }
    const faint = mode === 'all' && sel && e.from !== sel && e.to !== sel;
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', `M${p1.x},${p1.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p2.x},${p2.y}`);
    path.setAttribute('class', `w ${e.kind}${faint ? ' faint' : ''}`);
    path.setAttribute('marker-end', `url(#arrow-${e.kind})`);
    path.dataset.from = e.from;
    path.dataset.to = e.to;
    path.dataset.kind = e.kind;
    path.dataset.names = e.name;
    svg.append(path);
    for (const [pt, cls] of [[p1, e.kind], [p2, e.kind]]) {
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', pt.x);
      dot.setAttribute('cy', pt.y);
      dot.setAttribute('r', '3.5');
      dot.setAttribute('class', `port ${cls}`);
      svg.append(dot);
    }
    // A value coming in is named halfway along; what a step puts in is named near where it lands,
    // so the labels of one button's many outputs don't pile up.
    // A second wire between the same two parts gets its label a little further along.
    const t = Math.min(0.85, Math.max(0.15, (e.kind === 'out' ? 0.78 : 0.5) + (n % 2 ? -0.22 : 0.22) * Math.ceil(n / 2)));
    const u = 1 - t;
    const mid = { x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x, y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y };
    const words = e.kind === 'run' ? 'runs' : e.name || (e.kind === 'out' ? 'puts into' : '');
    const label = el('div', `wire-label ${e.kind}${faint ? ' faint' : ''}`, words);
    // On a short wire the label would cover the parts' own text: it sits just above the wire instead.
    const short = Math.hypot(p2.x - p1.x, p2.y - p1.y) < 110;
    label.style.left = `${mid.x}px`;
    label.style.top = `${mid.y + (short ? (n % 2 ? 22 : -22) : 0)}px`; // above the parts' top edge, or below their bottom edge
    label.dataset.from = e.from;
    label.dataset.to = e.to;
    label.dataset.kind = e.kind;
    label.title = e.kind === 'in' ? `${e.from === PAGE_ID ? 'The page' : e.from} gives ${e.name} to ${e.to === PAGE_ID ? 'the page' : e.to}` : e.kind === 'out' ? `A step of ${e.from === PAGE_ID ? 'the page' : e.from} puts ${e.name || 'something'} into ${e.to}` : `A step of ${e.from === PAGE_ID ? 'the page' : e.from} runs ${e.to}`;
    host.append(label);
  }
  host.prepend(svg);
}

// A step started or ended (Run mode, or a test): its wires light up, and the step's box says how it went.
const runKey = (owner, st) => `${owner}|${JSON.stringify({ ...st, note: undefined })}`;
function stepRan(ev) {
  const owner = ownerOf(ev.from);
  const key = runKey(owner, ev.step);
  const boxes = [...document.querySelectorAll('#props .step[data-runkey]')].filter((b) => b.dataset.runkey === key);
  if (ev.phase === 'start') {
    for (const b of boxes) b.classList.add('running');
    lightWires(owner, ev.step, true);
    return;
  }
  for (const b of boxes) b.classList.remove('running');
  const f = Banana.stepFlow(ev.step);
  let value;
  try {
    const vars = state.app ? state.app.vars() : {};
    const kept = [...f.keeps].find((n) => n in vars);
    if (kept) value = `${kept} = ${shortValue(vars[kept])}`;
    else if (f.writes.size) { const t = [...f.writes][0]; value = `${t} = ${shortValue(state.app.get(t))}`; }
  } catch (e) { value = undefined; }
  const run = { ok: ev.ok, error: ev.error, time: new Date().toTimeString().slice(0, 8), value };
  state.lastRuns.set(key, run);
  if (state.lastRuns.size > 500) state.lastRuns.delete(state.lastRuns.keys().next().value);
  for (const b of boxes) showLastRun(b, run);
  lightWires(owner, ev.step, false, !ev.ok);
}
function shortValue(v) {
  const t = v === undefined ? 'nothing' : typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v);
  return t && t.length > 90 ? `${t.slice(0, 90)}…` : t;
}
function showLastRun(box, run) {
  let line = box.querySelector(':scope > .lastrun');
  if (!line) {
    line = el('div', 'lastrun');
    box.querySelector(':scope > .head').after(line);
  }
  line.className = `lastrun ${run.ok ? 'ok' : 'bad'}`;
  line.textContent = run.ok ? `ran ${run.time}${run.value ? ` · ${run.value}` : ''}` : `failed ${run.time}${run.error ? `: ${run.error}` : ''}`;
  line.title = line.textContent;
}
const lit = new Map();
function lightWires(owner, st, on, failed) {
  const f = Banana.stepFlow(st);
  const host = $('wires');
  if (host.hidden) return;
  const mine = [...host.querySelectorAll('path.w, .wire-label')].filter((w) => {
    const d = w.dataset;
    if (d.from === owner && d.kind === 'out') return f.writes.has(d.to);
    if (d.from === owner && d.kind === 'run') return f.runs.has(d.to);
    if (d.to === owner && d.kind === 'in') return String(d.names || w.textContent).split(', ').some((n) => f.reads.has(n));
    return false;
  });
  for (const w of mine) {
    w.classList.add('live');
    w.classList.toggle('fail', !!failed);
    clearTimeout(lit.get(w));
    if (!on) lit.set(w, setTimeout(() => { w.classList.remove('live', 'fail'); lit.delete(w); }, failed ? 2500 : 900));
  }
}

function renderOverlay() {
  const ov = $('overlay');
  ov.textContent = '';
  ov.className = `overlay ${state.mode}`;
  if (!state.page) return;
  sizeStage();
  for (const c of comps()) {
    if (!c || typeof c.id !== 'string') continue;
    const box = el('div', 'ov-box' + (CONTAINERS.has(c.type) ? ' container' : '') + (c.id === state.selected ? ' selected' : ''));
    box.dataset.id = c.id;
    placeBox(box, c);
    box.append(el('span', 'ov-tag', `${c.id} · ${NAMES[c.type] || c.type}`));
    if (c.note) { box.title = c.note; box.classList.add('noted'); }
    if (c.id === state.selected) {
      for (const dir of ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se']) {
        const h = el('div', `ov-handle h-${dir}`);
        h.dataset.dir = dir;
        box.append(h);
      }
    }
    ov.append(box);
  }
  drawWires();
  drawGuides();
}

function select(id) {
  if (state.selected === id) return;
  state.selected = id;
  pushDesign();
  state.mergeKey = null;
  renderOverlay();
  renderProps();
  if (id) switchTab('props');
  $('coords').textContent = id && byId(id) ? coordsText(byId(id)) : '';
}

const coordsText = (c) => `[x ${c.x}, y ${c.y}, w ${c.w}, h ${c.h}]`;

// ---------- design: drag, move, resize ----------

function cellAt(clientX, clientY) {
  const r = $('overlay').getBoundingClientRect();
  const v = $('stageScroll').getBoundingClientRect(); // the part of the page that shows
  const g = grid();
  const inside = clientX >= Math.max(r.left, v.left) && clientX < Math.min(r.right, v.right)
    && clientY >= Math.max(r.top, v.top) && clientY < Math.min(r.bottom, v.bottom);
  return { x: Math.floor((clientX - r.left - PAD) / g), y: Math.floor((clientY - r.top - PAD) / g), inside };
}

const within = (k, c) => k.x >= c.x && k.y >= c.y && k.x + k.w <= c.x + c.w && k.y + k.h <= c.y + c.h;

// The component under the pointer: the selected one when it's there, else the one on top,
// else the smallest panel or group box. So a click inside a panel picks what's in it.
function pickAt(clientX, clientY) {
  const r = $('overlay').getBoundingClientRect();
  const px = clientX - r.left;
  const py = clientY - r.top;
  const hits = comps().filter((c) => {
    if (!c || typeof c.id !== 'string') return false;
    const b = rectOf(c);
    return px >= b.left && px < b.left + b.width && py >= b.top && py < b.top + b.height;
  });
  const items = hits.filter((c) => !CONTAINERS.has(c.type));
  const sel = items.find((c) => c.id === state.selected);
  if (sel) return sel.id;
  if (items.length) return items[items.length - 1].id;
  const boxes = hits.sort((a, b) => a.w * a.h - b.w * b.h);
  return boxes.length ? boxes[0].id : null;
}

function uniqueId(type) {
  const base = { groupbox: 'group', textbox: 'text', checkbox: 'check' }[type] || type;
  let n = 1;
  while (byId(`${base}${n}`)) n++;
  return `${base}${n}`;
}

function addComponent(type, x, y) {
  if (state.mode !== 'design') setMode('design');
  const d = DEFAULTS[type];
  const id = uniqueId(type);
  const { w, h, ...rest } = d;
  const comp = { id, type, ...JSON.parse(JSON.stringify(rest)), x: Math.max(0, x), y: Math.max(0, y), w, h };
  change((p) => { p.components.push(comp); }, { props: false });
  state.selected = null;
  select(id);
  say(`Added ${id}. Drag it to move it, or its edges to resize it.`);
}

function freeSpot() {
  let maxY = 0;
  for (const c of comps()) if (c) maxY = Math.max(maxY, (Number(c.y) || 0) + (Number(c.h) || 1));
  return { x: 1, y: comps().length ? maxY + 1 : 1 };
}

// The palette: components in groups. Drag one onto the page, or double-click it to add it
// below the others. The search box above it narrows the list.
const GROUPS = [
  ['Layout', ['panel', 'groupbox', 'divider']],
  ['Inputs', ['textbox', 'dropdown', 'checkbox', 'date', 'file']],
  ['Actions', ['button', 'link']],
  ['Display', ['label', 'badge', 'progress', 'image', 'table', 'json', 'status']],
];

function paletteGroups() {
  const listed = new Set(GROUPS.flatMap(([, types]) => types));
  const other = Banana.TYPES.filter((t) => !listed.has(t));
  return [...GROUPS.map(([n, types]) => [n, types.filter((t) => Banana.TYPES.includes(t))]), ['Other', other]].filter(([, t]) => t.length);
}

function buildPalette() {
  const pal = $('palette');
  pal.textContent = '';
  for (const [name, types] of paletteGroups()) {
    const group = el('div', 'pal-group' + (ui.closed.includes(name) ? ' closed' : ''));
    group.dataset.group = name;
    const head = el('button', 'pal-head');
    head.type = 'button';
    head.title = 'Click to open or close this group';
    head.append(el('span', 'chev', '▾'), el('span', '', name), el('span', 'count', String(types.length)));
    head.addEventListener('click', () => {
      group.classList.toggle('closed');
      ui.closed = [...document.querySelectorAll('.pal-group.closed')].map((g) => g.dataset.group);
      saveUi();
    });
    const items = el('div', 'pal-items');
    for (const type of types) items.append(paletteItem(type));
    group.append(head, items);
    pal.append(group);
  }
  const none = el('div', 'pal-empty', 'No component matches.');
  none.hidden = true;
  pal.append(none);
  filterPalette();
}

function filterPalette() {
  const want = $('paletteSearch').value.trim().toLowerCase();
  let shown = 0;
  for (const group of document.querySelectorAll('.pal-group')) {
    let n = 0;
    for (const item of group.querySelectorAll('.pal-item')) {
      const words = `${NAMES[item.dataset.type]} ${item.dataset.type} ${group.dataset.group}`.toLowerCase();
      item.hidden = !!want && !words.includes(want);
      if (!item.hidden) n++;
    }
    group.hidden = n === 0;
    group.classList.toggle('searching', !!want); // a search shows matches in closed groups too
    group.querySelector('.count').textContent = String(n);
    shown += n;
  }
  const none = document.querySelector('.pal-empty');
  if (none) none.hidden = shown > 0;
}

function paletteItem(type) {
  const item = el('div', 'pal-item');
  item.dataset.type = type;
  item.title = `${NAMES[type]}: drag onto the page, or double-click to add it below the rest`;
  item.append(el('span', `look ${type}`, LOOKS[type]), el('span', 'name', NAMES[type]));
  item.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || !state.page) return;
    ev.preventDefault();
    if (state.mode !== 'design') setMode('design');
    item.setPointerCapture(ev.pointerId);
    const ghost = el('div', 'ghost', NAMES[type]);
    document.body.append(ghost);
    state.drag = { kind: 'new', type, ghost, el: item, pointerId: ev.pointerId };
    moveGhost(ev);
  });
  item.addEventListener('pointermove', (ev) => {
    if (state.drag && state.drag.kind === 'new' && state.drag.el === item) moveGhost(ev);
  });
  item.addEventListener('pointerup', (ev) => {
    const d = state.drag;
    if (!d || d.kind !== 'new' || d.el !== item) return;
    endNewDrag();
    const cell = cellAt(ev.clientX, ev.clientY);
    if (cell.inside) addComponent(type, cell.x, cell.y);
  });
  item.addEventListener('pointercancel', () => endNewDrag());
  item.addEventListener('dblclick', () => {
    if (!state.page) return;
    const at = freeSpot();
    addComponent(type, at.x, at.y);
  });
  return item;
}

// ---------- the columns: drag the lines between them to resize ----------

const UI_KEY = 'banana:builder-ui';
const ui = (() => {
  try { return { closed: [], ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch (e) { return { closed: [] }; }
})();
function saveUi() {
  try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* storage is optional */ }
}
// Widths of the left and right columns and the height of the page list, in pixels.
const SIZES = { left: { def: 250, min: 180, max: 520 }, right: { def: 440, min: 320, max: 960 }, pages: { def: 190, min: 70, max: 800 } };
const CENTER_MIN = 260;

function sizeOf(key) {
  const s = SIZES[key];
  let v = Number.isFinite(ui[key]) ? ui[key] : s.def;
  let max = s.max;
  if (key === 'left') max = Math.min(max, window.innerWidth - sizeOf('right') - CENTER_MIN - 12);
  if (key === 'right') max = Math.min(max, window.innerWidth - Math.min(Number.isFinite(ui.left) ? ui.left : SIZES.left.def, SIZES.left.max) - CENTER_MIN - 12);
  if (key === 'pages') max = Math.min(max, $('main').clientHeight - 140);
  v = Math.min(v, max);
  return Math.round(Math.max(s.min, v));
}

function applySizes() {
  const m = $('main');
  m.style.setProperty('--right', sizeOf('right') + 'px');
  m.style.setProperty('--left', sizeOf('left') + 'px');
  m.style.setProperty('--pages-h', sizeOf('pages') + 'px');
}

for (const sp of document.querySelectorAll('.splitter')) {
  const key = sp.dataset.split;
  sp.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    sp.setPointerCapture(ev.pointerId);
    const x0 = ev.clientX;
    const y0 = ev.clientY;
    const v0 = sizeOf(key);
    sp.classList.add('drag');
    document.body.classList.add('resizing', key === 'pages' ? 'rows' : 'cols');
    const move = (e) => {
      const d = key === 'left' ? e.clientX - x0 : key === 'right' ? x0 - e.clientX : e.clientY - y0;
      ui[key] = v0 + d;
      ui[key] = sizeOf(key);
      applySizes();
    };
    const up = () => {
      sp.removeEventListener('pointermove', move);
      sp.removeEventListener('pointerup', up);
      sp.removeEventListener('pointercancel', up);
      sp.classList.remove('drag');
      document.body.classList.remove('resizing', 'rows', 'cols');
      saveUi();
    };
    sp.addEventListener('pointermove', move);
    sp.addEventListener('pointerup', up);
    sp.addEventListener('pointercancel', up);
  });
  // Double-click puts it back to its first size.
  sp.addEventListener('dblclick', () => {
    delete ui[key];
    applySizes();
    saveUi();
  });
}
window.addEventListener('resize', applySizes);

function moveGhost(ev) {
  const d = state.drag;
  d.ghost.style.left = ev.clientX + 10 + 'px';
  d.ghost.style.top = ev.clientY + 10 + 'px';
  const cell = cellAt(ev.clientX, ev.clientY);
  let drop = $('overlay').querySelector('.ov-box.drop');
  if (!cell.inside || state.mode !== 'design') {
    if (drop) drop.remove();
    return;
  }
  if (!drop) {
    drop = el('div', 'ov-box drop');
    $('overlay').append(drop);
  }
  const { w, h } = DEFAULTS[d.type];
  placeBox(drop, { x: Math.max(0, cell.x), y: Math.max(0, cell.y), w, h });
  $('coords').textContent = coordsText({ x: Math.max(0, cell.x), y: Math.max(0, cell.y), w, h });
}

function endNewDrag() {
  const d = state.drag;
  if (d && d.ghost) d.ghost.remove();
  const drop = $('overlay').querySelector('.ov-box.drop');
  if (drop) drop.remove();
  state.drag = null;
}

$('overlay').addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0 || state.mode !== 'design' || !state.page) return;
  if (ev.target.closest('.ov-box.drop')) return;
  // A click here doesn't move the keyboard by itself (see preventDefault below): let go of a
  // settings field, so Delete and the arrow keys work on the component.
  if (typingInField()) document.activeElement.blur();
  const handle = ev.target.closest('.ov-handle');
  const id = handle ? state.selected : pickAt(ev.clientX, ev.clientY);
  if (!id || !byId(id)) {
    select(null);
    return;
  }
  ev.preventDefault();
  if (state.selected !== id) select(id);
  const c = byId(id);
  const find = (k) => $('overlay').querySelector(`.ov-box[data-id="${CSS.escape(k)}"]`);
  // Moving a panel or group box takes along what's inside it.
  const carried = !handle && CONTAINERS.has(c.type)
    ? comps().filter((k) => k && k !== c && typeof k.id === 'string' && within(k, c)).map((k) => ({ id: k.id, x: k.x, y: k.y, box: find(k.id) }))
    : [];
  $('overlay').setPointerCapture(ev.pointerId);
  state.drag = { kind: handle ? 'resize' : 'move', dir: handle ? handle.dataset.dir : null, id, box: find(id), carried, x0: ev.clientX, y0: ev.clientY, orig: { x: c.x, y: c.y, w: c.w, h: c.h }, now: { x: c.x, y: c.y, w: c.w, h: c.h } };
});

// Double-clicking a component goes to its first setting (its text or title).
$('overlay').addEventListener('dblclick', () => {
  if (state.mode !== 'design' || !state.selected) return;
  const main = $('props').querySelector('[data-main]');
  if (main) {
    main.focus();
    if (main.select) main.select();
  }
});

$('overlay').addEventListener('pointermove', (ev) => {
  const d = state.drag;
  if (!d || (d.kind !== 'move' && d.kind !== 'resize')) {
    if (state.page && state.mode === 'design' && !d) {
      const cell = cellAt(ev.clientX, ev.clientY);
      if (!state.selected && cell.x >= 0 && cell.y >= 0) $('coords').textContent = `[x ${cell.x}, y ${cell.y}]`;
    }
    return;
  }
  const g = grid();
  const dx = Math.round((ev.clientX - d.x0) / g);
  const dy = Math.round((ev.clientY - d.y0) / g);
  const o = d.orig;
  let { x, y, w, h } = o;
  if (d.kind === 'move') {
    x = Math.max(0, o.x + dx);
    y = Math.max(0, o.y + dy);
  } else {
    if (d.dir.includes('e')) w = Math.max(1, o.w + dx);
    if (d.dir.includes('s')) h = Math.max(1, o.h + dy);
    if (d.dir.includes('w')) { x = Math.min(o.x + o.w - 1, Math.max(0, o.x + dx)); w = o.w + (o.x - x); }
    if (d.dir.includes('n')) { y = Math.min(o.y + o.h - 1, Math.max(0, o.y + dy)); h = o.h + (o.y - y); }
  }
  d.now = { x, y, w, h };
  if (d.box) placeBox(d.box, d.now);
  for (const k of d.carried) {
    const kc = byId(k.id);
    if (k.box && kc) placeBox(k.box, { x: k.x + x - o.x, y: k.y + y - o.y, w: kc.w, h: kc.h });
  }
  $('coords').textContent = coordsText(d.now);
  drawGuides(d.now);
  if (wiresMode() !== 'off') {
    // The wires follow the part while it moves.
    const real = state.page;
    const moved = { ...real, components: real.components.map((k) => {
      if (k && k.id === d.id) return { ...k, ...d.now };
      const carried = d.carried.find((m) => m.id === (k && k.id));
      return carried ? { ...k, x: carried.x + d.now.x - d.orig.x, y: carried.y + d.now.y - d.orig.y } : k;
    }) };
    state.page = moved;
    try { drawWires(); } finally { state.page = real; }
  }
});

function endBoxDrag() {
  const d = state.drag;
  if (!d || (d.kind !== 'move' && d.kind !== 'resize')) return;
  state.drag = null;
  const { x, y, w, h } = d.now;
  const o = d.orig;
  if (x === o.x && y === o.y && w === o.w && h === o.h) return;
  change((p) => {
    const c = p.components.find((k) => k && k.id === d.id);
    Object.assign(c, { x, y, w, h });
    for (const k of d.carried) {
      const kc = p.components.find((m) => m && m.id === k.id);
      if (kc) Object.assign(kc, { x: k.x + x - o.x, y: k.y + y - o.y });
    }
  });
  if (d.carried.length) say(`Moved ${d.id} and the ${d.carried.length} component${d.carried.length === 1 ? '' : 's'} inside it.`);
}
$('overlay').addEventListener('pointerup', endBoxDrag);
$('overlay').addEventListener('pointercancel', endBoxDrag);

function removeSelected() {
  const id = state.selected;
  if (!id || !byId(id)) return;
  change((p) => { p.components = p.components.filter((c) => !c || c.id !== id); }, { props: false });
  state.selected = null;
  renderOverlay();
  renderProps();
  say(`Deleted ${id}. Undo brings it back.`);
}

function duplicateSelected() {
  const c = byId(state.selected);
  if (!c) return;
  const copy = JSON.parse(JSON.stringify(c));
  copy.id = uniqueId(c.type);
  copy.y = c.y + c.h;
  change((p) => { p.components.push(copy); }, { props: false });
  state.selected = null;
  select(copy.id);
}

function nudge(dx, dy, resize) {
  const id = state.selected;
  if (!byId(id)) return;
  change((p) => {
    const c = p.components.find((k) => k && k.id === id);
    if (resize) {
      c.w = Math.max(1, c.w + dx);
      c.h = Math.max(1, c.h + dy);
    } else {
      c.x = Math.max(0, c.x + dx);
      c.y = Math.max(0, c.y + dy);
    }
  }, { merge: `nudge:${id}:${resize}` });
  $('coords').textContent = coordsText(byId(id));
}

// Renames a component and every step and text that uses it.
function renameId(oldId, newId) {
  if (newId === oldId) return true;
  if (!ID_RE.test(newId)) { say('An id starts with a letter and uses only letters, digits, - and _.', true); return false; }
  if (byId(newId)) { say(`There's already a component called "${newId}".`, true); return false; }
  const esc = oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inTemplate = new RegExp(`(\\{\\{\\s*)${esc}(?=[\\s.|\\[}])`, 'g');
  const isPath = new RegExp(`^(\\s*)${esc}(?=$|[\\s.|\\[])`);
  const fixString = (s) => s.replace(inTemplate, `$1${newId}`);
  const fixDeep = (v) => {
    if (typeof v === 'string') return fixString(v);
    if (Array.isArray(v)) return v.map(fixDeep);
    if (v && typeof v === 'object') {
      const out = {};
      for (const [k, x] of Object.entries(v)) out[k] = fixDeep(x);
      return out;
    }
    return v;
  };
  change((p) => {
    for (const c of [...p.components, { id: PAGE_ID, onLoad: p.onLoad, onTimer: p.onTimer }]) {
      if (!c) continue;
      if (c.id === oldId) c.id = newId;
      for (const k of Object.keys(c)) {
        if (k === 'id' || k === 'type') continue;
        if (Array.isArray(c[k]) && EVENT_NAMES[k]) {
          for (const s of Banana.allSteps(c[k])) {
            if (!s || typeof s !== 'object') continue;
            const inner = Banana.INNER[s.do] || [];
            if (s.target === oldId) s.target = newId;
            for (const pathKey of ['from', 'test']) if (typeof s[pathKey] === 'string') s[pathKey] = s[pathKey].replace(isPath, `$1${newId}`);
            for (const sk of Object.keys(s)) if (!['from', 'test', 'target', 'do'].includes(sk) && !inner.includes(sk)) s[sk] = fixDeep(s[sk]);
          }
        } else {
          c[k] = fixDeep(c[k]);
        }
      }
    }
  });
  state.selected = newId;
  renderOverlay();
  renderProps();
  say(`Renamed ${oldId} to ${newId}, and updated the steps that use it.`);
  return true;
}

// ---------- the Settings tab ----------

function field(label, input, hint) {
  const row = el('div', 'f');
  row.append(el('label', '', label), input);
  if (hint) {
    row.append(el('span', ''), el('span', 'hint', hint));
  }
  return row;
}

function textInput(value, onInput, { placeholder = '', merge, kind = 'text' } = {}) {
  const i = el('input');
  i.type = kind;
  i.value = value == null ? '' : String(value);
  i.placeholder = placeholder;
  i.spellcheck = false;
  i.addEventListener('input', () => onInput(i.value, i));
  return i;
}

function checkbox(text, checked, onChange) {
  const l = el('label', 'cb');
  const b = el('input');
  b.type = 'checkbox';
  b.checked = !!checked;
  b.addEventListener('change', () => onChange(b.checked));
  l.append(b, el('span', '', text));
  return l;
}

function selectInput(choices, value, onChange) {
  const s = el('select');
  for (const [v, label] of choices) {
    const o = el('option', '', label);
    o.value = v;
    s.append(o);
  }
  s.value = value == null ? '' : value;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

// A menu that inserts {{id}} at the cursor of a text box.
// "Insert value": a menu of everything a text can show, each with what it holds right now, so
// nobody has to remember names or brackets. Clicking one writes its {{...}} at the cursor.
function insertMenu(input, onInsert, extra = []) {
  const btn = el('button', 'small insert-btn', 'Insert value ▾');
  btn.type = 'button';
  btn.title = 'Pick a value by what it holds: a part, the page\'s address, a call\'s answer...';
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    openValueMenu(btn, extra, (path) => {
      const at = input.selectionStart == null ? input.value.length : input.selectionStart;
      input.setRangeText(`{{${path}}}`, at, input.selectionEnd == null ? at : input.selectionEnd, 'end');
      onInsert(input.value);
      input.focus();
    });
  });
  return btn;
}

const ORDINALS = ['1st', '2nd', '3rd'];
const nth = (n) => ORDINALS[n - 1] || `${n}th`;
const preview = (v) => {
  if (v === undefined || v === null || v === '') return 'empty';
  if (Array.isArray(v)) return `a list of ${v.length}`;
  if (typeof v === 'object') return `${Object.keys(v).length} fields`;
  const t = String(v);
  return typeof v === 'string' ? `"${t.length > 40 ? t.slice(0, 40) + '…' : t}"` : t;
};
// The answers of calls tested in Settings, by their answer name (so their fields can be picked before any Run).
function testedAnswers() {
  const out = {};
  for (const [key, t] of state.tests) {
    if (!t || !t.result || key.endsWith(':code')) continue;
    const [id, path, i] = key.split(':');
    const list = listAt(state.page, id, path.split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)));
    const step = list && list[Number(i)];
    if (step && step.do === 'request') out[step.as || 'response'] = t.result;
  }
  return out;
}
function closeValueMenu() {
  const old = document.getElementById('valmenu');
  if (old) old.remove();
  document.removeEventListener('pointerdown', valueMenuOutside, true);
  document.removeEventListener('keydown', valueMenuKey, true);
}
function valueMenuOutside(ev) { const m = document.getElementById('valmenu'); if (m && !m.contains(ev.target)) closeValueMenu(); }
function valueMenuKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); closeValueMenu(); } }
function openValueMenu(anchor, extra, pick) {
  closeValueMenu();
  const menu = el('div', 'valmenu');
  menu.id = 'valmenu';
  const choose = (path) => { closeValueMenu(); pick(path); };
  const section = (title) => menu.append(el('div', 'valhead', title));
  const row = (path, main, desc) => {
    const r = el('button', 'valrow');
    r.type = 'button';
    r.dataset.insert = path;
    r.title = `Inserts {{${path}}}`;
    r.append(el('span', 'main', main), el('span', 'desc', desc || ''));
    r.addEventListener('click', () => choose(path));
    menu.append(r);
    return r;
  };
  // A value with things inside (an answer, a table's rows): its row inserts the whole value, and ▸ opens its fields.
  const deep = (path, main, desc, value) => {
    const r = row(path, main, desc);
    const more = el('span', 'more', '▸ fields');
    more.title = 'Open it to pick one field';
    const holder = el('div', 'tree valtree');
    holder.hidden = true;
    more.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!holder.firstChild) holder.append(treeNode(value, path, (sub) => choose(sub)));
      holder.hidden = !holder.hidden;
      more.textContent = holder.hidden ? '▸ fields' : '▾ fields';
    });
    r.append(more);
    menu.append(holder);
  };
  let scope = {};
  try { scope = state.app ? state.app.scope() : {}; } catch (e) { scope = {}; }
  const known = { ...testedAnswers(), ...(state.app ? state.app.vars() : {}) };

  if (state.page.kind === 'site' && scope.site && Array.isArray(scope.site.parts)) {
    section('This page\'s address');
    for (let n = scope.site.parts.length - 1; n >= 0; n--) row(`site.parts[${n}]`, scope.site.parts[n], `the ${nth(n + 1)} piece of the address`);
    row('site.host', scope.site.host, 'the site');
    for (const [k, v] of Object.entries(scope.site.query || {})) row(/^[A-Za-z_][\w]*$/.test(k) ? `site.query.${k}` : `site.query["${k}"]`, String(v), `"${k}" after the ? in the address`);
    row('site.url', 'the whole address', scope.site.url);
    row('site.title', 'the tab\'s title', '');
  }
  if (extra.includes('row.text')) {
    section('The row this part sits in');
    row('row.text', 'the row\'s text', '');
    row('row.cells[0]', 'its first cell', 'row.cells[1] is the second, and so on');
    row('row.link', 'its first link\'s address', '');
    row('row.index', 'its number', 'counted from 0');
  }
  const special = new Set(['site.url', 'site.path', 'site.parts', 'site.query', 'site.title', 'row.text', 'row.cells', 'row.index', 'row.link']);
  const names = extra.filter((n) => !special.has(n) && !valueIds().includes(n));
  if (names.includes('index')) {
    section('Inside For each');
    for (const n of names.filter((x) => x !== 'index' && !(x in known) && !comps().some((c) => Banana.pageSteps({ components: [c] }).some((st) => (st.do === 'request' && (st.as || 'response') === x) || (st.do === 'keep' && st.name === x) || ((st.do === 'read' || st.do === 'code') && (st.as || 'result') === x))))) row(n, n, 'the current one');
    row('index', 'index', 'its number, counted from 0');
  }
  if (valueIds().length) section('Parts on this page');
  for (const id of valueIds()) {
    let v;
    try { v = state.app.get(id); } catch (e) { v = undefined; }
    const c = byId(id);
    if (c.type === 'table') { deep(id, id, `its rows: ${preview(v)}`, Array.isArray(v) ? v : []); row(`${id}.selected`, `${id}.selected`, 'the row that was clicked'); }
    else if (v && typeof v === 'object') deep(id, id, preview(v), v);
    else row(id, id, `${NAMES[c.type]}: ${preview(v)}`);
  }
  const loopNames = new Set(names.includes('index') ? [...menu.querySelectorAll('.valrow')].map((r) => r.dataset.insert) : []);
  const kept = names.filter((n) => n !== 'index' && !loopNames.has(n));
  if (kept.length) section('Kept values and answers');
  for (const n of kept) {
    const v = known[n];
    const isAnswer = v && typeof v === 'object' && 'status' in v && 'ok' in v && 'ms' in v;
    if (isAnswer) {
      const shown = { status: v.status, ok: v.ok };
      if (v.json !== null && v.json !== undefined) shown.json = v.json; else shown.text = typeof v.text === 'string' && v.text.length > 400 ? `${v.text.slice(0, 400)}…` : v.text;
      shown.headers = v.headers;
      deep(n, n, `a call's answer (${v.status})`, shown);
    } else if (v && typeof v === 'object') deep(n, n, preview(v), v);
    else if (v !== undefined) row(n, n, preview(v));
    else row(n, n, 'nothing yet: Run the page, or Test this call, to see inside');
  }
  section('Always there');
  row('today', 'today', scope.today || 'the date');
  row('now', 'now', 'the time, for | date("HH:mm")');

  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  const w = 360;
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
  const below = window.innerHeight - r.bottom - 12;
  if (below > 220 || below > r.top) { menu.style.top = `${r.bottom + 4}px`; menu.style.maxHeight = `${Math.max(160, below)}px`; }
  else { menu.style.bottom = `${window.innerHeight - r.top + 4}px`; menu.style.maxHeight = `${Math.max(160, r.top - 12)}px`; }
  document.addEventListener('pointerdown', valueMenuOutside, true);
  document.addEventListener('keydown', valueMenuKey, true);
}

// A text box with that menu beside it.
function withInsert(input, onInsert, extra) {
  const wrap = el('div', 'row');
  wrap.style.flexWrap = 'nowrap';
  wrap.append(input, insertMenu(input, onInsert, extra));
  return wrap;
}

const valueIds = () => comps().filter((c) => c && VALUE_TYPES.has(c.type)).map((c) => c.id);

// A note: a line or two of plain words on a part, a step or the page, for whoever reads it later.
function noteBox(value, onChange, placeholder) {
  const t = el('textarea', 'note');
  t.value = value || '';
  t.placeholder = placeholder;
  t.spellcheck = false;
  const fit = () => { t.style.height = 'auto'; t.style.height = `${Math.max(26, t.scrollHeight + 2)}px`; };
  t.addEventListener('input', () => { onChange(t.value); fit(); });
  requestAnimationFrame(fit);
  return t;
}

function renderProps() {
  const box = $('props');
  box.textContent = '';
  if (!state.page) {
    box.append(el('div', 'hint', state.name ? 'Fix the page in the JSON tab first.' : 'Pick a page on the left, or click New.'));
    return;
  }
  const c = byId(state.selected);
  if (!c) return renderPageProps(box);

  const head = el('h2', '', `${c.id}`);
  head.append(el('span', 'dim', NAMES[c.type] || c.type), el('span', 'grow'));
  const dup = el('button', 'small', 'Duplicate');
  dup.addEventListener('click', duplicateSelected);
  const del = el('button', 'small danger', 'Delete');
  del.addEventListener('click', removeSelected);
  head.append(dup, del);
  box.append(head);
  box.append(Object.assign(el('div', 'prob'), { id: 'selProblems' }));
  box.append(noteBox(c.note, (v) => change((p) => { const k = p.components.find((x) => x.id === c.id); if (v.trim()) k.note = v; else delete k.note; }, { merge: `note:${c.id}`, props: false }), 'Note: what this part is for (optional)'));

  const idInput = textInput(c.id, () => {});
  idInput.addEventListener('change', () => { if (!renameId(c.id, idInput.value.trim())) idInput.value = c.id; });
  idInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') idInput.blur(); });
  box.append(field('Id', idInput, 'Steps and {{...}} values use it. Renaming updates them.'));

  const pos = el('div', 'pos');
  for (const k of ['x', 'y', 'w', 'h']) {
    const l = el('label', '', k);
    const n = textInput(c[k], (v, input) => {
      const num = Number(v);
      const ok = Number.isInteger(num) && num >= (k === 'w' || k === 'h' ? 1 : 0);
      input.classList.toggle('bad', !ok);
      if (ok) change((p) => { p.components.find((x) => x.id === c.id)[k] = num; }, { merge: `pos:${c.id}:${k}`, props: false });
    }, { kind: 'number' });
    l.append(n);
    pos.append(l);
  }
  box.append(field('Place (cells)', pos));

  let marked = false;
  for (const [key, kind, label, hint] of FIELDS[c.type] || []) {
    const row = settingField(c, key, kind, label, hint);
    const main = !marked && row.querySelector('input[type=text], textarea');
    if (main) {
      main.dataset.main = '1'; // where a double-click on the component goes
      marked = true;
    }
    box.append(row);
  }

  if (state.page.kind === 'site') box.append(placeSection(c));
  box.append(lookSection(c));
  for (const ev of Banana.EVENTS[c.type] || []) box.append(eventEditor(c, ev));
  showProblems();
}

// ---------- where a part sits on the site ----------

function placeSection(c) {
  const id = c.id;
  const wrap = el('div', 'placebox');
  wrap.append(el('h3', '', 'On the site'));
  const top = Banana.topOf(c, comps().filter((k) => k && typeof k.id === 'string'));
  if (top !== c) {
    wrap.append(el('div', 'hint', `Inside ${top.id}: it goes wherever ${top.id} goes.`));
    return wrap;
  }
  const pl = c.place && typeof c.place === 'object' ? c.place : null;
  const setPlace = (fn) => change((p) => {
    const x = p.components.find((k) => k && k.id === id);
    const next = fn(x.place && typeof x.place === 'object' ? { ...x.place } : null);
    if (next) x.place = next; else delete x.place;
  });
  const modes = [['', 'Not on the site yet'], ['in', 'In the page'], ['float', 'Floating, moves with the page'], ['fixed', 'Floating, stays on screen']];
  wrap.append(field('Where it sits', selectInput(modes, pl ? pl.mode : '', (m) => (m && pl && designing() ? convertOnSite(id, m) : setPlace((old) => {
    if (!m) return null;
    const anchor = old && old.anchor;
    if (m === 'in') return { mode: 'in', anchor: anchor || '', where: 'after' }; // no anchor yet: the Next to box below asks for one
    if (m === 'float') return { mode: 'float', ...(anchor ? { anchor } : {}), dx: 0, dy: 0 };
    return { mode: 'fixed', right: 16, bottom: 16 };
  }))), pl ? 'Switching here uses simple spots; in Design on the site, switching keeps the part where you see it.' : 'Put it on the site with Design on the site: drag it from the box on the site.'));
  if (pl && (pl.mode === 'in' || pl.mode === 'float')) {
    // A part In the page can't do without its anchor: while the box is empty, the hint says how to give one
    // (typing doesn't draw Settings again, so the hint is changed by hand).
    const hints = ['The site element it was dropped on. Pick it again on the site if the site changes.',
      'Type a CSS selector for the site element it goes next to (like #search), or drag the part onto the site with Design on the site.'];
    const hintFor = (v) => hints[pl.mode === 'in' && !String(v || '').trim() ? 1 : 0];
    const anchor = textInput(pl.anchor, (v) => {
      change((p) => { const x = p.components.find((k) => k && k.id === id); if (v.trim()) x.place.anchor = v.trim(); else if (x.place.mode === 'float') delete x.place.anchor; else x.place.anchor = ''; }, { merge: `place:${id}:anchor`, props: false });
      row.querySelector('.hint').textContent = hintFor(v);
    }, { placeholder: 'a CSS selector, like #search' });
    anchor.classList.add('mono');
    const row = field(pl.mode === 'in' ? 'Next to' : 'Over', anchor, hintFor(pl.anchor));
    wrap.append(row);
  }
  if (pl && pl.mode === 'fixed') {
    // How far from which edge of the window: one of right / left, and one of bottom / top.
    const edge = (label, a, b) => {
      const side = pl[a] === undefined && pl[b] !== undefined ? b : a;
      const px = textInput(pl[side] === undefined ? 16 : pl[side], (v, input) => {
        const n = Number(v);
        const ok = v !== '' && Number.isFinite(n) && n >= 0 && n <= 100000;
        input.classList.toggle('bad', !ok);
        if (ok) change((p) => { const x = p.components.find((k) => k && k.id === id); x.place[side] = n; delete x.place[side === a ? b : a]; }, { merge: `place:${id}:${side}`, props: false });
      }, { kind: 'number' });
      px.classList.add('num');
      px.min = '0';
      px.title = 'Pixels';
      // Switching the edge moves the number to the other key.
      const from = selectInput([[a, `from the ${a}`], [b, `from the ${b}`]], side, (v) => setPlace((old) => {
        const next = { ...old };
        const n = next[side] === undefined ? 16 : next[side];
        delete next[a];
        delete next[b];
        next[v] = n;
        return next;
      }));
      const both = el('div', 'row');
      both.style.flexWrap = 'nowrap';
      both.append(px, from);
      return field(label, both);
    };
    wrap.append(edge('Across', 'right', 'left'), edge('Down', 'bottom', 'top'));
  }
  if (pl && pl.mode === 'in') {
    wrap.append(field('', checkbox('In every match: one copy in each row ({{row.text}}, {{row.cells[0]}} are that row)', pl.each === true, (on) => setPlace((old) => {
      const next = { ...old };
      if (on) { next.anchor = Banana.generalize(next.anchor); next.each = true; } else delete next.each;
      return next;
    }))));
    wrap.append(field('Goes', selectInput([['before', 'before it'], ['after', 'after it'], ['start', 'inside it, first'], ['end', 'inside it, last']], pl.where || 'after', (v) => setPlace((old) => ({ ...old, where: v })))));
  }
  const again = el('button', 'small', 'Place it on the site');
  again.addEventListener('click', () => designOnSite());
  wrap.append(field('', again));
  return wrap;
}

// While the site tab is open, it switches a part's mode and keeps the part where it is.
const designing = () => !!(state.design && state.design.ready && state.design.name === state.name);
function convertOnSite(id, mode) {
  const d = state.design;
  window.postMessage({ type: 'banana:design-page', session: d.session, page: state.page, selected: state.selected, convert: { id, mode } }, location.origin);
  say(`Switching ${id} on the site, where it is now...`);
}

// ---------- looks ----------

// A color picker with an "auto" state (no color set: the page's colors are used).
function colorField(value, onPick, onClear) {
  const wrap = el('div', 'color' + (value ? '' : ' auto'));
  const input = el('input');
  input.type = 'color';
  input.value = toHex(value) || '#2f6bff';
  const hex = el('span', 'hex', value || 'auto');
  const clear = el('button', 'small', '×');
  clear.type = 'button';
  clear.title = 'Back to the page\'s color';
  clear.disabled = !value;
  input.addEventListener('input', () => {
    wrap.classList.remove('auto');
    hex.textContent = input.value;
    clear.disabled = false;
    onPick(input.value);
  });
  clear.addEventListener('click', onClear);
  wrap.append(input, hex, clear);
  return wrap;
}
let colorProbe;
function toHex(v) {
  if (!v) return '';
  colorProbe = colorProbe || document.createElement('canvas').getContext('2d');
  colorProbe.fillStyle = '#000000';
  colorProbe.fillStyle = v;
  return /^#[0-9a-f]{6}$/i.test(colorProbe.fillStyle) ? colorProbe.fillStyle : '';
}

// Sets (or, with undefined, removes) one look setting of a part or of the page.
function setLook(holder, key, v) {
  if (v === undefined || v === '' || Number.isNaN(v)) {
    if (holder.look) delete holder.look[key];
  } else {
    holder.look = holder.look && typeof holder.look === 'object' ? holder.look : {};
    holder.look[key] = v;
  }
  if (holder.look && !Object.keys(holder.look).length) delete holder.look;
}

function lookSection(c) {
  const id = c.id;
  const look = c.look && typeof c.look === 'object' ? c.look : {};
  const wrap = el('div', 'look-edit');
  wrap.append(el('h3', '', 'Look'));
  const live = (key) => (v) => edit(id, (x) => setLook(x, key, v), `look:${id}:${key}`);
  const now = (key, v) => change((p) => setLook(p.components.find((x) => x && x.id === id), key, v));
  const color = (key) => colorField(look[key], live(key), () => now(key, undefined));
  const number = (key, placeholder, lo, hi) => {
    const input = textInput(look[key], (v, i) => {
      const n = v === '' ? undefined : Number(v);
      const ok = n === undefined || (Number.isFinite(n) && n >= lo && n <= hi);
      i.classList.toggle('bad', !ok);
      if (ok) live(key)(n);
    }, { placeholder, kind: 'number' });
    input.classList.add('num');
    input.title = `${lo} to ${hi} pixels; empty: automatic`;
    return input;
  };
  const toggle = (key, label, title) => {
    const b = el('button', 'small toggle' + (look[key] ? ' on' : ''), label);
    b.type = 'button';
    b.title = title;
    b.addEventListener('click', () => now(key, look[key] ? undefined : true));
    return b;
  };
  const row = (...kids) => {
    const r = el('div', 'row look-row');
    r.append(...kids);
    return r;
  };
  const align = selectInput([['', 'auto'], ['left', 'left'], ['center', 'center'], ['right', 'right']], look.align || '', (v) => now('align', v || undefined));
  align.title = 'Where the text sits';
  wrap.append(field('Text', row(color('color'), number('size', 'size', 8, 64), toggle('bold', 'B', 'Bold'), toggle('italic', 'I', 'Italic'), align)));
  wrap.append(field('Fill', row(color('background'), ...(c.type === 'button' ? [el('span', 'dim', 'hover'), color('hover')] : []))));
  wrap.append(field('Border', row(color('border'), number('borderWidth', 'width', 0, 8), el('span', 'dim', 'corners'), number('radius', 'px', 0, 40))));
  const shadow = selectInput([['', 'auto'], ['none', 'none'], ['soft', 'soft'], ['strong', 'strong']], look.shadow || '', (v) => now('shadow', v || undefined));
  wrap.append(field('Shadow', shadow));
  const copy = el('button', 'small', 'Copy look');
  copy.addEventListener('click', () => {
    state.lookClip = JSON.parse(JSON.stringify(look));
    say(`Copied the look of ${id}. Select another component and click Paste look.`);
    renderProps();
  });
  const paste = el('button', 'small', 'Paste look');
  paste.disabled = !state.lookClip;
  paste.addEventListener('click', () => change((p) => {
    const x = p.components.find((k) => k && k.id === id);
    if (state.lookClip && Object.keys(state.lookClip).length) x.look = JSON.parse(JSON.stringify(state.lookClip));
    else delete x.look;
  }));
  const clear = el('button', 'small', 'Clear look');
  clear.disabled = !Object.keys(look).length;
  clear.addEventListener('click', () => change((p) => { delete p.components.find((k) => k && k.id === id).look; }));
  wrap.append(field('', row(copy, paste, clear)));
  return wrap;
}

function pageLookSection() {
  const look = state.page.look && typeof state.page.look === 'object' ? state.page.look : {};
  const wrap = el('div', 'look-edit');
  wrap.append(el('h3', '', 'Look'));
  wrap.append(el('div', 'hint', 'Colors every component uses. A component\'s own look wins over these.'));
  const live = (key) => (v) => change((p) => setLook(p, key, v), { merge: `pagelook:${key}`, props: false });
  const now = (key, v) => change((p) => setLook(p, key, v));
  for (const [key, label] of [['accent', 'Accent'], ['background', 'Page'], ['surface', 'Cards'], ['text', 'Text'], ['border', 'Borders']]) {
    wrap.append(field(label, colorField(look[key], live(key), () => now(key, undefined))));
  }
  const radius = textInput(look.radius, (v, i) => {
    const n = v === '' ? undefined : Number(v);
    const ok = n === undefined || (Number.isFinite(n) && n >= 0 && n <= 24);
    i.classList.toggle('bad', !ok);
    if (ok) live('radius')(n);
  }, { placeholder: 'auto', kind: 'number' });
  radius.classList.add('num');
  wrap.append(field('Corners (px)', radius));
  const fonts = { system: 'System', rounded: 'Rounded', serif: 'Serif', mono: 'Monospace' };
  wrap.append(field('Font', selectInput([['', 'System (auto)'], ...Banana.LOOK.fonts.filter((f) => f !== 'system').map((f) => [f, fonts[f] || f])], look.font || '', (v) => now('font', v || undefined))));
  return wrap;
}

function edit(id, fn, merge) {
  change((p) => fn(p.components.find((x) => x && x.id === id)), { merge, props: false });
}

function settingField(c, key, kind, label, hint) {
  const id = c.id;
  const merge = `set:${id}:${key}`;
  if (kind === 'text') {
    const input = textInput(c[key], (v) => edit(id, (x) => { if (v === '' && key !== 'text') delete x[key]; else x[key] = v; }, merge));
    return field(label, /\{\{/.test(hint || '') ? withInsert(input, (v) => edit(id, (x) => { x[key] = v; }, merge)) : input, hint);
  }
  if (kind === 'bool') return field('', checkbox(label, c[key] === true, (on) => edit(id, (x) => { if (on) x[key] = true; else delete x[key]; })));
  if (kind === 'boolTrue') return field('', checkbox(label, c[key] !== false, (on) => edit(id, (x) => { if (on) delete x[key]; else x[key] = false; })));
  if (kind === 'key') {
    const input = el('input', 'keybox');
    input.type = 'text';
    input.readOnly = true;
    input.value = c.key || '';
    input.placeholder = 'click, then press the keys';
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Tab') return;
      ev.preventDefault();
      ev.stopPropagation();
      if ((ev.key === 'Backspace' || ev.key === 'Delete') && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        input.value = '';
        edit(id, (x) => { delete x.key; });
        return;
      }
      if (['Control', 'Alt', 'Shift', 'Meta'].includes(ev.key)) return; // wait for the real key
      const code = ev.code || '';
      const k = /^Key[A-Z]$/.test(code) ? code.slice(3) : /^Digit\d$/.test(code) ? code.slice(5) : ev.key === ' ' ? 'Space' : ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
      const combo = [ev.ctrlKey && 'Ctrl', ev.altKey && 'Alt', ev.shiftKey && 'Shift', ev.metaKey && 'Meta', k].filter(Boolean).join('+');
      if (!Banana.KEY_RE.test(combo)) { say(`${combo} can't be a shortcut.`, true); return; }
      input.value = combo;
      edit(id, (x) => { x.key = combo; });
      say(`${id} now runs on ${combo} (in Run mode, and on the exported page). Backspace in the box removes it.`);
    });
    return field(label, input, hint);
  }
  if (kind === 'tone') {
    const tones = [['neutral', 'Gray'], ['blue', 'Blue'], ['green', 'Green'], ['red', 'Red'], ['yellow', 'Yellow']];
    return field(label, selectInput(tones, c.tone || 'neutral', (v) => edit(id, (x) => { x.tone = v; })));
  }
  if (kind === 'fit') return field(label, selectInput([['contain', 'Show all of it'], ['cover', 'Fill the box (crop)']], c.fit === 'cover' ? 'cover' : 'contain', (v) => edit(id, (x) => { x.fit = v; })));
  if (kind === 'primary') return field('', checkbox(label, c.style === 'primary', (on) => edit(id, (x) => { if (on) x.style = 'primary'; else delete x.style; })));
  if (kind === 'options') {
    const t = el('textarea');
    t.value = (Array.isArray(c.options) ? c.options : []).map((o) => (o && typeof o === 'object' ? `${o.label} | ${o.value}` : String(o))).join('\n');
    t.addEventListener('input', () => edit(id, (x) => {
      const list = t.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const i = l.indexOf('|');
        return i < 0 ? l : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
      });
      if (list.length) x.options = list; else delete x.options;
    }, merge));
    return field(label, t, hint);
  }
  if (kind === 'columns') {
    const t = el('textarea');
    t.value = (Array.isArray(c.columns) ? c.columns : []).map((col) => (col.title && col.title !== col.key ? `${col.key} | ${col.title}` : col.key)).join('\n');
    t.addEventListener('input', () => edit(id, (x) => {
      const cols = t.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
        const i = l.indexOf('|');
        return i < 0 ? { key: l } : { key: l.slice(0, i).trim(), title: l.slice(i + 1).trim() };
      }).filter((col) => col.key);
      if (cols.length) x.columns = cols; else delete x.columns;
    }, merge));
    return field(label, t, hint);
  }
  return el('div');
}

function renderPageProps(box) {
  const p = state.page;
  box.append(el('h2', '', 'Page'));
  box.append(noteBox(p.note, (v) => change((q) => { if (v.trim()) q.note = v; else delete q.note; }, { merge: 'note:page', props: false }), 'Note: what this page is for (optional)'));
  box.append(el('div', 'hint', 'Drag components from the left onto the page. Click one to set it up here. Drag its edges to resize it. Delete removes it, arrow keys move it (Shift+arrows resize), ⌘D duplicates, ⌘Z undoes. Run (top) lets you use the page.'));
  const top = (key, label, hint, kind) => field(label, textInput(p[key], (v, input) => {
    if (kind === 'number') {
      const n = Number(v);
      const ok = Number.isInteger(n) && n >= 8 && n <= 64;
      input.classList.toggle('bad', !ok);
      if (ok) change((q) => { q[key] = n; }, { merge: `page:${key}`, props: false });
      return;
    }
    change((q) => { if (v === '' && key === 'description') delete q[key]; else q[key] = v; }, { merge: `page:${key}`, props: false });
  }, { kind: kind || 'text' }), hint);
  box.append(top('title', 'Title'));
  box.append(top('description', 'Description', 'Shown in Tampermonkey.'));
  const groupBox = textInput(p.group, (v) => change((q) => { if (v.trim()) q.group = v.trim().slice(0, 40); else delete q.group; }, { merge: 'page:group', props: false }), { placeholder: 'none' });
  groupBox.id = 'pageGroup';
  groupBox.setAttribute('list', 'pageGroups');
  const known = document.createElement('datalist');
  known.id = 'pageGroups';
  for (const g of groupNames()) { const o = document.createElement('option'); o.value = g; known.append(o); }
  const groupField = field('Group', groupBox, 'Where this page sits in the Pages list on the left. Pick one or type a new name. It doesn\'t change the exported script.');
  groupField.append(known);
  box.append(groupField);
  if (p.kind === 'site') {
    box.append(top('designUrl', 'Design on', 'The page of the site that "Design on the site" opens.'));
    const runs = el('textarea');
    runs.value = (Array.isArray(p.match) ? p.match : []).join('\n');
    runs.spellcheck = false;
    runs.addEventListener('input', () => change((q) => { q.match = runs.value.split('\n').map((x) => x.trim()).filter(Boolean); }, { merge: 'page:match', props: false }));
    box.append(field('Runs on', runs, 'One address per line; * stands for anything. https://example.com/people/* is every person\'s page.'));
    box.append(top('host', 'Site', 'Calls to this site use its own sign-in, with no question from Tampermonkey.'));
  } else {
    box.append(top('host', 'Site', 'Where the exported page lives, like https://example.com. Pick the site it calls most.'));
    box.append(top('path', 'Address', 'A made-up address on that site, like /banana/my-page.'));
  }
  box.append(field('Theme', selectInput([['light', 'Light'], ['dark', 'Dark']], p.theme === 'dark' ? 'dark' : 'light', (v) => change((q) => { q.theme = v; }, { props: false }))));
  box.append(top('grid', 'Grid size (px)', '8 to 64. Every place and size is in grid cells.', 'number'));
  const widthBox = textInput(p.width, (v, input) => {
    const n = Number(v);
    const ok = v === '' || (Number.isInteger(n) && n >= 4 && n <= 400);
    input.classList.toggle('bad', !ok);
    if (ok) change((q) => { if (v === '') delete q.width; else q.width = n; }, { merge: 'page:width', props: false });
  }, { placeholder: `as wide as its parts (${Banana.pageSize({ ...p, width: undefined }).w})`, kind: 'number' });
  widthBox.id = 'pageWidth';
  box.append(field('Page width (cells)', widthBox, 'Leave empty for a page as wide as its parts. The exported page sits in the middle of the window; the Guides show its outline and middle lines here.'));
  box.append(pageLookSection());
  // The page's own steps: when it opens, and on a timer.
  const holder = { id: PAGE_ID, onLoad: p.onLoad, onTimer: p.onTimer };
  box.append(stepList(holder, ['onLoad'], EVENT_NAMES.onLoad));
  const timer = stepList(holder, ['onTimer'], EVENT_NAMES.onTimer);
  const every = textInput(p.every, (v, i) => {
    const n = v === '' ? undefined : Number(v);
    const ok = n === undefined || (Number.isFinite(n) && n >= 0.01 && n <= 1440);
    i.classList.toggle('bad', !ok);
    if (ok) change((q) => { if (n === undefined) delete q.every; else q.every = n; }, { merge: 'page:every', props: false });
  }, { placeholder: 'minutes', kind: 'number' });
  every.classList.add('num');
  timer.insertBefore(field('Every', every, 'Minutes between rounds, like 5. They run in Run mode and on the exported page.'), timer.children[1]);
  box.append(timer);
  box.append(librariesSection());
  box.append(el('h3', '', `Components (${comps().length})`));
  const list = el('div', 'row');
  for (const c of comps()) {
    if (!c) continue;
    const b = el('button', 'small', c.id);
    b.title = NAMES[c.type] || c.type;
    b.addEventListener('click', () => select(c.id));
    list.append(b);
  }
  box.append(list);
}

// Libraries: JavaScript files the page's own code can use.
function librariesSection() {
  const wrap = el('div', 'libs');
  wrap.append(el('h3', '', 'Libraries'));
  wrap.append(el('div', 'hint', 'JavaScript files your Run JavaScript steps can use, like dayjs. A library is copied into this project once (the libs folder), and each export carries its own copy.'));
  const mine = Array.isArray(state.page.libraries) ? state.page.libraries : [];
  const setLibs = (fn) => change((q) => {
    const next = fn(Array.isArray(q.libraries) ? [...q.libraries] : []);
    if (next.length) q.libraries = next; else delete q.libraries;
  });
  for (const file of mine) {
    const info = state.libs.find((l) => l.file === file);
    const row = el('div', 'librow');
    const off = el('button', 'small', '✕');
    off.title = 'Take it off this page (the file stays in libs)';
    off.addEventListener('click', () => setLibs((l) => l.filter((f) => f !== file)));
    row.append(el('b', '', file), el('span', info ? 'dim' : 'err', info ? `${Math.max(1, Math.round(info.bytes / 1024))} KB, from ${info.source}` : 'missing from libs'), off);
    wrap.append(row);
  }
  const others = state.libs.filter((l) => !mine.includes(l.file));
  if (others.length) {
    wrap.append(field('Add', selectInput([['', 'one already in libs ▾'], ...others.map((l) => [l.file, l.file])], '', (v) => { if (v) setLibs((l) => [...l, v]); })));
  }
  const address = el('input');
  address.type = 'text';
  address.placeholder = 'https://cdn.jsdelivr.net/npm/dayjs@1/dayjs.min.js';
  address.spellcheck = false;
  address.id = 'libUrl';
  const fetchBtn = el('button', 'small', 'Fetch');
  fetchBtn.id = 'libFetch';
  const added = async (make) => {
    fetchBtn.disabled = true;
    try {
      const r = await make();
      state.libs = r.libs;
      setLibs((l) => (l.includes(r.file) ? l : [...l, r.file]));
      say(`Added the library ${r.file}. Your code can use it now.`);
    } catch (e) {
      say(`Not added: ${e.message}`, true);
    }
    fetchBtn.disabled = false;
  };
  fetchBtn.addEventListener('click', () => {
    if (address.value.trim()) added(() => api('/api/libs', { method: 'POST', body: JSON.stringify({ url: address.value.trim() }) }));
  });
  const fromUrl = el('div', 'row');
  fromUrl.style.flexWrap = 'nowrap';
  fromUrl.append(address, fetchBtn);
  wrap.append(field('From an address', fromUrl));
  const file = el('input');
  file.type = 'file';
  file.accept = '.js,text/javascript';
  file.id = 'libFile';
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (f) added(async () => api('/api/libs', { method: 'POST', body: JSON.stringify({ file: f.name.replace(/[^\w.-]/g, '-'), text: await f.text() }) }));
  });
  wrap.append(field('From a file', file));
  return wrap;
}

// ---------- steps ----------

// A list of steps in the page, found by its path from the component: ["onClick"], or
// ["onClick", 2, "then"] for the Then steps of the third step.
function listAt(page, compId, path) {
  let v = compId === PAGE_ID ? page : page.components.find((k) => k && k.id === compId);
  for (const key of path) {
    if (v == null) return undefined;
    v = v[key];
  }
  return v;
}
function ensureList(page, compId, path) {
  const holder = listAt(page, compId, path.slice(0, -1));
  const key = path[path.length - 1];
  if (!Array.isArray(holder[key])) holder[key] = [];
  return holder[key];
}

// Names a value can use at this place, besides components: answers, kept values, and the
// item of each For each around it.
function extraNames(c, path) {
  const out = [];
  let list = c;
  for (let n = 0; n < path.length; n++) {
    list = list && list[path[n]];
    if (typeof path[n] === 'number' && list && list.do === 'each' && path[n + 1] === 'steps') out.push(list.as || 'item', 'index');
  }
  if (state.page.kind === 'site') {
    out.push('site.url', 'site.path', 'site.parts', 'site.query', 'site.title');
    const all = comps().filter((k) => k && typeof k.id === 'string');
    const real = c.id === PAGE_ID ? null : all.find((k) => k.id === c.id);
    const top = real && Banana.topOf(real, all);
    if (top && top.place && top.place.each) out.push('row.text', 'row.cells', 'row.index', 'row.link');
  }
  for (const comp of comps()) {
    for (const ev of Object.keys(EVENT_NAMES)) {
      for (const st of Banana.allSteps(comp && comp[ev])) {
        if (st && st.do === 'read' && st.as) out.push(st.as);
        if (st && st.do === 'request') out.push(st.as || 'response');
        if (st && st.do === 'keep' && st.name) out.push(st.name);
        if (st && st.do === 'code') out.push(st.as || 'result');
      }
    }
  }
  return [...new Set(out)];
}

function freshStep(kind, c) {
  const table = comps().find((x) => x && x.type === 'table')?.id || '';
  return {
    request: { do: 'request', method: 'GET', url: 'https://' },
    set: { do: 'set', target: valueIds().find((x) => x !== c.id) || '', from: 'response.json' },
    options: { do: 'options', target: comps().find((x) => x && x.type === 'dropdown')?.id || '', from: 'response.json', label: '', value: '' },
    addrow: { do: 'addrow', target: table, value: {} },
    click: { do: 'click', target: comps().find((x) => x && x.type === 'button' && x.id !== c.id)?.id || '' },
    status: { do: 'status', text: 'Done' },
    copy: { do: 'copy', from: 'response.text' },
    open: { do: 'open', url: 'https://' },
    notify: { do: 'notify', text: 'Done: {{response.status}}' },
    sound: { do: 'sound', kind: 'ding' },
    tab: { do: 'tab', title: 'Done!', blink: true },
    download: { do: 'download', from: 'response.json', name: 'data.csv', format: 'csv' },
    read: { do: 'read', selector: '', as: 'found' },
    fill: { do: 'fill', selector: '', value: '' },
    press: { do: 'press', selector: '' },
    waitfor: { do: 'waitfor', selector: '', seconds: 10 },
    hide: { do: 'hide', selector: '' },
    show: { do: 'show', selector: '' },
    highlight: { do: 'highlight', selector: '', contains: '', color: '#fff3b0' },
    filter: { do: 'filter', selector: '', text: '' },
    if: { do: 'if', left: '', op: 'is', right: '', then: [], else: [] },
    each: { do: 'each', in: '', as: 'item', steps: [] },
    keep: { do: 'keep', name: 'total', value: '' },
    wait: { do: 'wait', seconds: 1 },
    confirm: { do: 'confirm', text: 'Are you sure?' },
    stop: { do: 'stop' },
    code: { do: 'code', code: '// "input" is the value from "Give it" above.\n// What you return is kept under the name below.\nreturn input;', as: 'result' },
  }[kind];
}

// "+ Add a step", with the kinds of step in groups.
function addStepMenu(c, path) {
  const s = el('select', 'add');
  const first = el('option', '', '+ Add a step ▾');
  first.value = '';
  s.append(first);
  for (const [group, kinds] of STEP_GROUPS) {
    if (kinds.includes('read') && state.page.kind !== 'site') continue; // only a page on a site has a site page to work on
    const g = el('optgroup');
    g.label = group;
    for (const kind of kinds) {
      const o = el('option', '', STEP_NAMES[kind]);
      o.value = kind;
      g.append(o);
    }
    s.append(g);
  }
  s.addEventListener('change', () => {
    const kind = s.value;
    if (!kind) return;
    s.value = '';
    if (kind === 'request-rec') {
      const at = (listAt(state.page, c.id, path) || []).length;
      change((p) => { ensureList(p, c.id, path).push(freshStep('request', c)); });
      recordingDialog((entry) => applyRecording(c, path, at, entry));
      return;
    }
    change((p) => { ensureList(p, c.id, path).push(freshStep(kind, c)); });
  });
  return s;
}

function stepList(c, path, title) {
  const wrap = el('div', title ? 'event' : 'steps');
  if (title) wrap.append(el('h3', '', title));
  const steps = listAt(state.page, c.id, path);
  const list = Array.isArray(steps) ? steps : [];
  if (!list.length) wrap.append(el('div', 'hint', title ? 'Nothing yet. Add a step:' : 'No steps yet.'));
  list.forEach((st, i) => wrap.append(stepEditor(c, path, st, i, list.length)));
  wrap.append(addStepMenu(c, path));
  return wrap;
}

function eventEditor(c, ev) {
  return stepList(c, [ev], EVENT_NAMES[ev] || ev);
}

function stepEditor(c, path, s, i, total) {
  const box = el('div', 'step');
  box.dataset.runkey = runKey(c.id, s);
  const head = el('div', 'head');
  head.append(el('b', '', `${i + 1}. ${STEP_NAMES[s.do] || s.do}`));
  const mover = (label, title, fn, disabled) => {
    const b = el('button', 'small', label);
    b.title = title;
    b.disabled = disabled;
    b.addEventListener('click', fn);
    return b;
  };
  const restep = (fn) => change((p) => fn(listAt(p, c.id, path)));
  // A step inside an If or a For each: "inner" is the list it is in (then, else or steps), and
  // the step that holds it is number holderAt of the list at holderPath.
  const inner = path.length >= 3 ? path[path.length - 1] : null;
  const holderPath = path.slice(0, -2);
  const holderAt = path[path.length - 2];
  const holder = (p) => listAt(p, c.id, holderPath)[holderAt];
  const listOf = (st, key) => { if (!Array.isArray(st[key])) st[key] = []; return st[key]; };
  const above = i > 0 ? (listAt(state.page, c.id, path) || [])[i - 1] : null;
  head.append(
    // Inside an If, Then and Otherwise read as one run: the first step of Otherwise goes up into Then,
    // and the last step of Then goes down into Otherwise.
    inner === 'else' && i === 0
      ? mover('▲', `Move up, into ${INNER_NAMES.then}`, () => change((p) => { const h = holder(p); listOf(h, 'then').push(h.else.splice(0, 1)[0]); }), false)
      : mover('▲', 'Move up', () => restep((list) => list.splice(i - 1, 0, list.splice(i, 1)[0])), i === 0),
    inner === 'then' && i === total - 1
      ? mover('▼', `Move down, into ${INNER_NAMES.else}`, () => change((p) => { const h = holder(p); listOf(h, 'else').unshift(h.then.splice(i, 1)[0]); }), false)
      : mover('▼', 'Move down', () => restep((list) => list.splice(i + 1, 0, list.splice(i, 1)[0])), i === total - 1),
  );
  if (inner) {
    head.append(mover('⇤', `Move out, to after the ${inner === 'steps' ? 'For each' : 'If'}`, () => change((p) => {
      const st = listAt(p, c.id, path).splice(i, 1)[0];
      listAt(p, c.id, holderPath).splice(holderAt + 1, 0, st);
    }), false));
  }
  if (above && (above.do === 'if' || above.do === 'each')) {
    head.append(mover('⇥', 'Move into the If or For each above', () => restep((list) => {
      const into = list[i - 1];
      listOf(into, into.do === 'if' ? 'then' : 'steps').push(list.splice(i, 1)[0]);
    }), false));
  }
  head.append(mover('✕', 'Delete this step', () => restep((list) => list.splice(i, 1)), false));
  // The step's note, or a small pencil to add one.
  const addNote = () => {
    const nb = noteBox(s.note, (v) => change((p) => { const st = listAt(p, c.id, path)[i]; if (v.trim()) st.note = v; else delete st.note; }, { merge: `step:${c.id}:${path.join('.')}:${i}:note`, props: false }), 'Note: what this step is for');
    head.after(nb);
    return nb;
  };
  if (s.note) {
    box.append(head);
    addNote();
  } else {
    const pencil = el('button', 'small pencil', '✎');
    pencil.title = 'Add a note to this step';
    pencil.addEventListener('click', () => { pencil.remove(); addNote().focus(); });
    head.insertBefore(pencil, head.children[1]);
    box.append(head);
  }
  const last = state.lastRuns.get(box.dataset.runkey);
  if (last) showLastRun(box, last);

  // Edits this step in the page (the step object is found again by position).
  const setStep = (fn, key) => change((p) => fn(listAt(p, c.id, path)[i]), { merge: `step:${c.id}:${path.join('.')}:${i}:${key}`, props: false });
  const extra = extraNames(c, path);
  const sf = (label, input, wide) => {
    const r = el('div', wide ? 'sf wide' : 'sf');
    r.append(el('label', '', label), input);
    return r;
  };
  const text = (key, label, placeholder, opts = {}) => {
    const input = textInput(s[key], (v) => setStep((st) => { if (v === '' && opts.optional) delete st[key]; else st[key] = v; }, key), { placeholder });
    return sf(label, opts.insert ? withInsert(input, (v) => setStep((st) => { st[key] = v; }, key), extra) : input);
  };
  // "From" and "Or text" are two ways to give one value, so filling one empties the other.
  // Both empty means an empty text: it clears the component, and the step still has a value.
  // (Typing doesn't draw Settings again, so the other box is emptied on screen by hand.)
  const fromOrText = (fromHint, textHint = '') => {
    const boxes = {};
    const put = (key, v) => {
      const other = key === 'from' ? 'value' : 'from';
      setStep((st) => {
        if (v !== '') { st[key] = v; delete st[other]; } else { delete st[key]; if (st[other] === undefined) st.value = ''; }
      }, key);
      if (v !== '') boxes[other].value = '';
    };
    boxes.from = textInput(s.from, (v) => put('from', v), { placeholder: fromHint });
    boxes.value = textInput(s.value, (v) => put('value', v), { placeholder: textHint });
    boxes.from.dataset.either = 'from';
    boxes.value.dataset.either = 'value';
    return [sf('From', boxes.from), sf('Or text', withInsert(boxes.value, (v) => put('value', v), extra))];
  };
  const target = (types, label = 'Into') => {
    const ids = comps().filter((x) => x && types.has(x.type) && !(s.do === 'click' && x.id === c.id)).map((x) => [x.id, `${x.id} (${NAMES[x.type]})`]);
    if (s.target && !ids.some(([v]) => v === s.target)) ids.unshift([s.target, `${s.target} (missing)`]);
    return sf(label, selectInput([['', 'pick a component'], ...ids], s.target || '', (v) => setStep((st) => { st.target = v; }, 'target')));
  };

  if (s.do === 'request') {
    const tester = testArea(c, path, s, i);
    // Address, header and body edits change which values the test needs.
    const setUrlish = (fn, key) => { setStep(fn, key); tester.drawValues(); };
    const method = selectInput(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => [m, m]), String(s.method || 'GET').toUpperCase(), (v) => {
      change((p) => { listAt(p, c.id, path)[i].method = v; });
    });
    method.style.width = '86px';
    // The address gets the whole width and wraps, so a long one can be read in full.
    const url = el('textarea', 'url');
    url.rows = 2;
    url.value = s.url == null ? '' : String(s.url);
    url.placeholder = 'https://example.com/api/{{alias}}';
    url.spellcheck = false;
    url.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); }); // an address is one line
    url.addEventListener('input', () => {
      if (url.value.includes('\n')) url.value = url.value.replace(/\n/g, '');
      setUrlish((st) => { st.url = url.value; }, 'url');
    });
    const under = el('div', 'row');
    const fromRec = el('button', 'small', 'From a recording');
    fromRec.type = 'button';
    fromRec.title = 'Copy a call from a Kiro Recorder recording into this step';
    fromRec.addEventListener('click', () => recordingDialog((entry) => applyRecording(c, path, i, entry)));
    under.append(method, insertMenu(url, (v) => setUrlish((st) => { st.url = v; }, 'url'), extra), fromRec);
    const stack = el('div', 'stack');
    stack.append(url, under);
    box.append(sf('Address', stack));
    const headers = el('textarea');
    headers.placeholder = 'Name: value (one per line)';
    headers.value = Object.entries(s.headers || {}).map(([k, v]) => `${k}: ${v}`).join('\n');
    headers.addEventListener('input', () => setUrlish((st) => {
      const h = {};
      for (const line of headers.value.split('\n')) {
        const at = line.indexOf(':');
        if (at > 0) h[line.slice(0, at).trim()] = line.slice(at + 1).trim();
      }
      if (Object.keys(h).length) st.headers = h; else delete st.headers;
    }, 'headers'));
    box.append(sf('Headers', headers));
    if (!['GET', 'HEAD'].includes(String(s.method || 'GET').toUpperCase())) {
      const body = el('textarea');
      body.placeholder = '{ "name": "{{alias}}" }  (JSON is sent as JSON)';
      body.value = s.body === undefined ? '' : typeof s.body === 'string' ? s.body : JSON.stringify(s.body, null, 2);
      body.addEventListener('input', () => setUrlish((st) => {
        const t = body.value;
        if (!t.trim()) { delete st.body; body.classList.remove('bad'); return; }
        try {
          const v = JSON.parse(t);
          if (v && typeof v === 'object') { st.body = v; body.classList.remove('bad'); return; }
        } catch (e) { /* not JSON: sent as text */ }
        body.classList.toggle('bad', /^\s*[{[]/.test(t));
        st.body = t;
      }, 'body'));
      box.append(sf('Body', body));
    }
    box.append(text('as', 'Answer name', 'response', { optional: true }));
    const flags = el('div', 'row');
    flags.append(
      checkbox('Fetch once, then reuse (tokens)', s.once === true, (on) => setStep((st) => { if (on) st.once = true; else delete st.once; }, 'once')),
      checkbox('Keep going if it fails', s.continueOnError === true, (on) => setStep((st) => { if (on) st.continueOnError = true; else delete st.continueOnError; }, 'coe')),
    );
    box.append(flags);
    box.append(tester);
  } else if (s.do === 'set') {
    box.append(target(VALUE_TYPES));
    box.append(...fromOrText('a path, e.g. response.json.items', 'e.g. Found {{response.json.count}}'));
  } else if (s.do === 'options') {
    box.append(target(new Set(['dropdown']), 'Dropdown'));
    box.append(text('from', 'From list', 'e.g. response.json.items'));
    box.append(text('label', 'Show field', 'e.g. name (empty: the item itself)', { optional: true }));
    box.append(text('value', 'Send field', 'e.g. id (empty: same as shown)', { optional: true }));
  } else if (s.do === 'click') {
    box.append(target(new Set(['button']), 'Button'));
  } else if (s.do === 'status') {
    box.append(text('text', 'Text', 'e.g. Found {{response.json.items | length}}', { insert: true }));
  } else if (s.do === 'copy') {
    box.append(...fromOrText('a path, e.g. response.text'));
    box.append(sf('As', selectInput([['text', 'text'], ['table', 'a table (pastes into Excel as rows)']], s.format || 'text', (v) => setStep((st) => { if (v === 'text') delete st.format; else st.format = v; }, 'format'))));
  } else if (Banana.SITE_STEPS.includes(s.do)) {
    box.append(selectorField(s, i, setStep, s.do === 'highlight' || s.do === 'filter' || s.do === 'hide' || s.do === 'show'));
    if (s.do === 'read') {
      box.append(text('as', 'Keep it as', 'e.g. found, then use {{found}}'));
      box.append(text('attr', 'Read', 'empty: its text (or what is typed in it); or an attribute, like href', { optional: true }));
      box.append(checkbox('Every match (a list)', s.all === true, (on) => setStep((st) => { if (on) st.all = true; else delete st.all; }, 'all')));
    } else if (s.do === 'fill') {
      box.append(text('value', 'Type', 'e.g. {{alias}}', { insert: true }));
    } else if (s.do === 'waitfor') {
      box.append(numberField('seconds', 'At most', 'seconds (10)', true));
    } else if (s.do === 'highlight') {
      box.append(text('contains', 'Only if it has', 'e.g. Blocking (empty: all of them)', { optional: true, insert: true }));
      box.append(sf('Color', colorField(s.color, (v) => setStep((st) => { st.color = v; }, 'color'), () => setStep((st) => { delete st.color; }, 'color'))));
    } else if (s.do === 'filter') {
      box.append(text('text', 'Keep rows with', 'e.g. {{search}} (empty: show all)', { optional: true, insert: true }));
    }
  } else if (s.do === 'download') {
    box.append(...fromOrText('a path, e.g. response.json.items or table1'));
    box.append(text('name', 'File name', 'e.g. people-{{today}}.csv', { insert: true }));
    box.append(sf('Format', selectInput([['csv', 'CSV (opens in Excel)'], ['json', 'JSON'], ['text', 'Text']], s.format || 'csv', (v) => setStep((st) => { st.format = v; }, 'format'))));
  } else if (s.do === 'notify') {
    box.append(text('title', 'Title', 'empty: the page title', { optional: true, insert: true }));
    box.append(text('text', 'Text', 'e.g. {{rows | count}} new tickets', { insert: true }));
    box.append(el('div', 'hint', 'The first time, the browser asks whether this page may show notifications.'));
  } else if (s.do === 'sound') {
    const kind = selectInput([['ding', 'Ding'], ['done', 'Done (two notes)'], ['alert', 'Alert (three beeps)']], s.kind || 'ding', (v) => setStep((st) => { st.kind = v; }, 'kind'));
    const tryIt = el('button', 'small', '▶ Try');
    tryIt.type = 'button';
    tryIt.addEventListener('click', () => state.app && state.app.run([{ do: 'sound', kind: kind.value }]));
    const r = el('div', 'row');
    r.append(kind, tryIt);
    box.append(sf('Sound', r));
  } else if (s.do === 'tab') {
    box.append(text('title', 'Title', 'e.g. ({{rows | count}}) Tickets', { optional: true, insert: true }));
    box.append(text('badge', 'Count on its icon', 'e.g. {{rows | count}}', { optional: true, insert: true }));
    box.append(checkbox('Blink until you look at the tab', s.blink === true, (on) => setStep((st) => { if (on) st.blink = true; else delete st.blink; }, 'blink')));
  } else if (s.do === 'open') {
    box.append(text('url', 'Address', 'https://site/items/{{table1.selected.id}}', { insert: true }));
  } else if (s.do === 'addrow') {
    box.append(target(new Set(['table']), 'Table'));
    const fields = el('textarea');
    fields.placeholder = 'One field per line, like\nalias: {{item}}\nname: {{response.json.name}}';
    fields.value = s.value && typeof s.value === 'object' ? Object.entries(s.value).map(([k, v]) => `${k}: ${v}`).join('\n') : '';
    fields.addEventListener('input', () => setStep((st) => {
      const row = {};
      for (const line of fields.value.split('\n')) {
        const at = line.indexOf(':');
        if (at > 0) row[line.slice(0, at).trim()] = line.slice(at + 1).trim();
      }
      st.value = row;
    }, 'value'));
    box.append(sf('Row', fields));
    box.append(text('from', 'Or from', 'a path to a whole row, e.g. response.json', { optional: true }));
  } else if (s.do === 'if') {
    if (s.test !== undefined) {
      box.append(text('test', 'Test', 'e.g. response.status == 404'));
    } else {
      box.append(text('left', 'Value', 'e.g. {{response.status}}', { insert: true }));
      box.append(sf('Check', selectInput(OPS, s.op || 'is', (v) => change((p) => { listAt(p, c.id, path)[i].op = v; }))));
      if (!['empty', 'notempty'].includes(s.op)) box.append(text('right', 'Against', 'e.g. 404 or {{other}}', { insert: true }));
    }
    for (const key of ['then', 'else']) box.append(innerList(c, [...path, i, key], INNER_NAMES[key]));
  } else if (s.do === 'each') {
    box.append(text('in', 'List', 'e.g. {{response.json.items}} or {{text1 | lines}}', { insert: true }));
    box.append(text('as', 'Call each one', 'item', { optional: true }));
    box.append(numberField('wait', 'Wait between', 'seconds (optional)', true));
    box.append(innerList(c, [...path, i, 'steps'], `${INNER_NAMES.steps} ({{${s.as || 'item'}}} is the one)`));
  } else if (s.do === 'keep') {
    box.append(text('name', 'Name', 'e.g. total'));
    box.append(text('value', 'Value', 'e.g. {{total + 1}}', { optional: true, insert: true }));
  } else if (s.do === 'wait') {
    box.append(numberField('seconds', 'Seconds', '1'));
  } else if (s.do === 'confirm') {
    box.append(text('text', 'Question', 'Are you sure?', { insert: true }));
  } else if (s.do === 'stop') {
    box.append(text('text', 'Message', 'optional, shown in the status bar', { optional: true, insert: true }));
  } else if (s.do === 'code') {
    box.append(text('input', 'Give it', 'optional, e.g. {{response.json}}: your code gets it as "input"', { optional: true, insert: true }));
    const code = el('textarea', 'code');
    code.spellcheck = false;
    code.value = s.code || '';
    code.rows = Math.min(24, Math.max(6, code.value.split('\n').length + 1));
    const bad = el('div', 'err');
    bad.hidden = true;
    let checkTimer;
    const check = () => {
      clearTimeout(checkTimer);
      checkTimer = setTimeout(async () => {
        try {
          const r = await api('/api/code-check', { method: 'POST', body: JSON.stringify({ code: code.value }) });
          if (!code.isConnected) return;
          bad.hidden = !r.error;
          bad.textContent = r.error ? `JavaScript: ${r.error}` : '';
          code.classList.toggle('bad', !!r.error);
        } catch (e) { /* the server is away: the export checks it again */ }
      }, 400);
    };
    code.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Tab' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      ev.preventDefault(); // Tab indents instead of leaving the box
      code.setRangeText('  ', code.selectionStart, code.selectionEnd, 'end');
      code.dispatchEvent(new Event('input'));
    });
    code.addEventListener('input', () => { setStep((st) => { st.code = code.value; }, 'code'); check(); });
    check();
    const stack = el('div', 'stack');
    stack.append(code, bad);
    box.append(sf('JavaScript', stack, true));
    box.append(text('as', 'Keep it as', 'result', { optional: true }));
    const libs = Array.isArray(state.page.libraries) ? state.page.libraries : [];
    box.append(el('div', 'hint', `Your code gets: input (the value above); values (every component and kept value, like values.${valueIds()[0] || 'text1'}); get('response.json.name'); set('${valueIds()[0] || 'label1'}', 'text'); await request('https://...') or request({ method, url, headers, body }); log('a note'); await wait(1); site; row. What it returns is kept under the name above, for later steps.${libs.length ? ` Libraries on this page: ${libs.join(', ')}.` : ' Add libraries in the page\'s settings.'}`));
    box.append(codeTestArea(c, path, s, i));
  }
  return box;

  function numberField(key, label, placeholder, optional) {
    const input = textInput(s[key], (v, el2) => {
      const n = Number(v);
      const ok = (v === '' && optional) || (v !== '' && Number.isFinite(n) && n >= 0 && n <= 600);
      el2.classList.toggle('bad', !ok);
      if (ok) setStep((st) => { if (v === '') delete st[key]; else st[key] = n; }, key);
    }, { placeholder, kind: 'number' });
    return sf(label, input);
  }
}

// ---------- calls from Kiro Recorder recordings ----------

let recPick = null;
function recordingDialog(onPick) {
  recPick = onPick;
  $('recDialog').hidden = false;
  drawRecList();
}
function drawRecList() {
  const list = $('recList');
  list.textContent = '';
  const calls = state.recording ? state.recording.calls : [];
  const want = $('recSearch').value.trim().toLowerCase();
  const shown = calls.filter((e) => !want || `${e.method} ${e.url} ${recOperation(e)}`.toLowerCase().includes(want));
  if (!shown.length) {
    list.append(el('div', 'hint', calls.length ? 'No call matches.' : state.recording ? 'This recording has no calls to use.' : 'Pick a recording file above.'));
    return;
  }
  for (const e of shown) {
    const row = el('div', 'recrow');
    row.title = e.url;
    const u = el('span', 'u', e.url.replace(/^https?:\/\//, ''));
    const op = recOperation(e);
    if (op) u.append(el('b', 'op', ` ${op}`));
    if (e.times > 1) u.append(el('span', 'times', ` ×${e.times}`));
    row.append(el('span', 'm', String(e.method || 'GET').toUpperCase()), u, el('span', e.status >= 400 || !e.status ? 'err' : 'good', e.status ? String(e.status) : 'no answer'));
    row.addEventListener('click', () => {
      $('recDialog').hidden = true;
      if (recPick) recPick(e);
    });
    list.append(row);
  }
}
// A GraphQL call's operation name, so the many calls to one /graphql address can be told apart.
function recOperation(e) {
  try { const b = JSON.parse(e.requestBody); return b && typeof b.operationName === 'string' ? b.operationName : ''; } catch (err) { return ''; }
}
// The call becomes the step (keeping its answer name); its recorded answer is shown as if tested.
function applyRecording(c, path, i, entry) {
  const { step, answer, tokens } = Banana.fromRecording(entry);
  // A call to the page's own site is written without the site (/practice/api/people), as steps
  // written by hand are: the preview and the export both read such an address as the page's site.
  let own = '';
  try { own = new URL(state.page.host).origin; } catch (e) { own = ''; }
  if (own && step.url.slice(0, own.length + 1).toLowerCase() === `${own}/`) step.url = step.url.slice(own.length);
  if (answer) state.tests.set(`${c.id}:${path.join('.')}:${i}`, { result: answer, recorded: true });
  change((p) => {
    const list = listAt(p, c.id, path);
    const old = list[i] || {};
    list[i] = { ...step, ...(old.as ? { as: old.as } : {}), ...(old.once ? { once: true } : {}) };
  });
  say(`Copied ${step.method} ${step.url.replace(/^https?:\/\//, '').slice(0, 60)} from the recording.${tokens.length ? ` Its ${tokens.join(', ')} header holds a value from that visit; such values change, so add a call before this one that fetches it, tick "Fetch once, then reuse" on it, and use its answer in this header.` : ''}`);
}

// Which part of the site a step works on: a CSS selector, typed or picked on the site.
function selectorField(s, i, setStep, rows) {
  const r = el('div', 'row');
  r.style.flexWrap = 'nowrap';
  const input = textInput(s.selector, (v) => setStep((st) => { st.selector = v; }, 'selector'), { placeholder: rows ? 'e.g. table#list tr' : 'e.g. #search' });
  input.classList.add('mono');
  const pick = el('button', 'small', 'Pick on the site');
  pick.title = 'Click it, then click that part of the site in the site tab';
  pick.addEventListener('click', () => pickOnSite((found) => {
    const v = rows ? found.rows : found.selector;
    input.value = v;
    setStep((st) => { st.selector = v; }, 'selector');
    say(`Picked ${v}${found.text ? ` ("${found.text.slice(0, 40)}")` : ''}.`);
  }));
  r.append(input, pick);
  const wrap = el('div', 'sf');
  wrap.append(el('label', '', rows ? 'Which ones' : 'Which part'), r);
  return wrap;
}

// Asks the site tab for a site element: the next click there answers.
function pickOnSite(onPicked) {
  if (!designing()) {
    say('Click Design on the site first; then Pick, then click on the site.', true);
    return;
  }
  const token = `p${Date.now().toString(36)}`;
  state.design.picking = { token, onPicked };
  window.postMessage({ type: 'banana:design-page', session: state.design.session, page: state.page, selected: state.selected, pick: token }, location.origin);
  say('Now click that part of the site in the site tab (Esc there stops).');
}

// The steps inside an If or a For each, drawn inside its box.
function innerList(c, path, label) {
  const block = el('div', 'inner');
  block.append(el('div', 'inner-label', label), stepList(c, path, null));
  return block;
}

// The components a request uses ({{alias}} in its address, headers or body).
const sf2 = (label, input) => {
  const r = el('div', 'sf');
  r.append(el('label', '', label), input);
  return r;
};

function usedIds(s) {
  const found = [];
  const scan = (v) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(/\{\{\s*([A-Za-z][\w-]*)/g)) if (byId(m[1]) && !found.includes(m[1])) found.push(m[1]);
    } else if (Array.isArray(v)) {
      v.forEach(scan);
    } else if (v && typeof v === 'object') {
      Object.values(v).forEach(scan);
    }
  };
  scan([s.url, s.headers, s.body]);
  return found;
}

// "Test this call": runs the request with the page's current values, shows the answer as a
// tree, and turns a clicked field into a step.
function testArea(c, path, s, i) {
  const area = el('div', 'tested');
  // The text boxes the call uses can be filled in right here, without going to Run mode.
  // What's typed goes into the page's own text box, as if typed there.
  const values = el('div', 'tvalues');
  area.drawValues = () => {
    values.textContent = '';
    for (const id of usedIds(s)) {
      const comp = byId(id);
      let now;
      try { now = state.app ? state.app.get(id) : undefined; } catch (e) { now = undefined; }
      if (comp.type === 'textbox') {
        const input = textInput(now, (v) => { try { state.app.set(id, v); } catch (e) { /* gone */ } }, { placeholder: `what ${id} holds for the test` });
        input.dataset.testValue = id;
        values.append(sf2(`{{${id}}}`, input));
      } else {
        const shown = now === undefined || now === '' ? '(empty)' : typeof now === 'object' ? JSON.stringify(now).slice(0, 80) : String(now);
        values.append(sf2(`{{${id}}}`, el('span', 'dim', shown)));
      }
    }
  };
  area.drawValues();
  const btn = el('button', 'small', 'Test this call');
  const out = el('div');
  area.append(values, btn, out);
  const key = `${c.id}:${path.join('.')}:${i}`;
  const show = () => {
    out.textContent = '';
    const t = state.tests.get(key);
    if (!t) {
      out.append(el('div', 'hint', usedIds(s).length
        ? 'Runs the call now with the values above. Then click a field of the answer to use it.'
        : 'Runs the call now. Then click a field of the answer to use it.'));
      return;
    }
    if (t.error) {
      out.append(el('div', 'err', t.error));
      return;
    }
    const r = t.result;
    out.append(el('div', r.ok ? 'good' : 'err', t.recorded ? `${r.status}, recorded from ${r.url}: click a field to use it, or Test this call for a fresh answer` : `${r.status} from ${r.url} in ${r.ms} ms`));
    const name = s.as || 'response';
    const root = { status: r.status, headers: r.headers };
    if (r.json !== null) root.json = r.json;
    else root.text = r.text.length > 4000 ? r.text.slice(0, 4000) + '…' : r.text;
    const pick = el('div', 'pickbar');
    pick.hidden = true;
    const tree = el('div', 'tree');
    tree.append(treeNode(root, name, (where, value) => showPick(pick, c, path, i, where, value, tree)));
    out.append(tree, pick);
  };
  btn.addEventListener('click', async () => {
    // The page shown can change during the call: keep to the one this test belongs to.
    const app = state.app;
    const tests = state.tests;
    if (!app) return;
    btn.disabled = true;
    btn.textContent = 'Calling...';
    const step = (listAt(state.page, c.id, path) || [])[i] || s; // the step as it is now (typing doesn't draw Settings again)
    const name = step.as || 'response';
    const before = app.log().length;
    const prev = app.vars()[name];
    await app.run([{ ...step, once: false }]); // a test always makes the call
    const result = app.vars()[name];
    const lines = app.log();
    if (result && result !== prev) tests.set(key, { result });
    else tests.set(key, { error: lines.length > before ? lines[0].text : 'The call failed.' });
    btn.disabled = false;
    btn.textContent = 'Test this call';
    show();
  });
  show();
  return area;
}

// "Test this code": runs the step now with the page's current values and shows what it returned.
function codeTestArea(c, path, s, i) {
  const area = el('div', 'tested');
  const btn = el('button', 'small', 'Test this code');
  const out = el('div');
  area.append(btn, out);
  const key = `${c.id}:${path.join('.')}:${i}:code`;
  // The step as it is now: typing in its boxes doesn't draw Settings again, so "s" may be old.
  const current = () => (listAt(state.page, c.id, path) || [])[i] || s;
  let name = s.as || 'result';
  const show = () => {
    out.textContent = '';
    const t = state.tests.get(key);
    if (!t) {
      out.append(el('div', 'hint', 'Runs the code now with what the page holds. Then click a field of what it returned to use it.'));
      return;
    }
    if (t.error) {
      out.append(el('div', 'err', t.error));
      return;
    }
    const v = t.result;
    const kind = Array.isArray(v) ? `a list of ${v.length}` : v === null ? 'nothing' : typeof v === 'object' ? `an object with ${Object.keys(v).length} field(s)` : typeof v === 'string' ? 'a text' : `a ${typeof v}`;
    out.append(el('div', 'good', `It returned ${kind}, kept as ${name}`));
    const pick = el('div', 'pickbar');
    pick.hidden = true;
    const tree = el('div', 'tree');
    if (v && typeof v === 'object') tree.append(treeNode(v, name, (where, value) => showPick(pick, c, path, i, where, value, tree)));
    else {
      const line = el('div');
      const k = el('span', 'k', name);
      k.title = `Click to use ${name}`;
      k.addEventListener('click', () => { k.classList.add('picked'); showPick(pick, c, path, i, name, v, tree); });
      line.append(k, el('span', 'v', `: ${typeof v === 'string' ? JSON.stringify(v.length > 300 ? v.slice(0, 300) + '…' : v) : String(v)}`));
      tree.append(line);
    }
    out.append(tree, pick);
  };
  btn.addEventListener('click', async () => {
    const app = state.app;
    const tests = state.tests;
    if (!app) return;
    btn.disabled = true;
    btn.textContent = 'Running...';
    const before = app.log().length;
    const marker = {};
    const step = current();
    name = step.as || 'result';
    app.vars()[name] = marker; // tells a fresh result from an old one
    const ok = await app.run([step]);
    const result = app.vars()[name];
    const lines = app.log();
    if (ok && result !== marker) tests.set(key, { result });
    else {
      if (app.vars()[name] === marker) delete app.vars()[name];
      tests.set(key, { error: lines.length > before ? lines[0].text.replace(/^page: /, '') : 'The code failed.' });
    }
    btn.disabled = false;
    btn.textContent = 'Test this code';
    show();
  });
  show();
  return area;
}

const isPlainKey = (k) => /^[^.[\]\s"']+$/.test(k);

function treeNode(value, path, onPick, depth = 0) {
  const wrap = el('div', depth ? 'node' : '');
  if (value && typeof value === 'object') {
    const entries = Array.isArray(value) ? value.slice(0, 30).map((v, n) => [n, v]) : Object.entries(value).slice(0, 80);
    for (const [k, v] of entries) {
      const sub = typeof k === 'number' ? `${path}[${k}]` : isPlainKey(k) ? `${path}.${k}` : `${path}["${k}"]`;
      const line = el('div');
      const key = el('span', 'k', typeof k === 'number' ? `[${k}]` : k);
      key.title = `Click to use ${sub}`;
      key.addEventListener('click', (e) => {
        e.stopPropagation();
        for (const p of wrap.closest('.tree').querySelectorAll('.k.picked')) p.classList.remove('picked');
        key.classList.add('picked');
        onPick(sub, v);
      });
      line.append(key);
      if (v && typeof v === 'object') {
        const size = Array.isArray(v) ? `[${v.length} items]` : `{${Object.keys(v).length} fields}`;
        const fold = el('span', 'v', `  ${size}`);
        line.append(fold);
        wrap.append(line);
        if (depth < 6) {
          // Each list or object folds open and shut. The answer's headers start shut.
          const child = treeNode(v, sub, onPick, depth + 1);
          child.hidden = depth === 0 && k === 'headers';
          const show = () => { fold.textContent = `  ${child.hidden ? '▸' : '▾'} ${size}`; };
          show();
          fold.className = 'v fold';
          fold.title = 'Click to open or close';
          fold.addEventListener('click', (e) => {
            e.stopPropagation();
            child.hidden = !child.hidden;
            show();
          });
          wrap.append(child);
        }
      } else {
        const t = v === null ? 'null' : typeof v === 'string' ? JSON.stringify(v.length > 120 ? v.slice(0, 120) + '…' : v) : String(v);
        line.append(el('span', 'v', `: ${t}`));
        wrap.append(line);
      }
    }
    if (Array.isArray(value) && value.length > 30) wrap.append(el('div', 'v', `… ${value.length - 30} more`));
  }
  return wrap;
}

function showPick(bar, c, listPath, i, path, value) {
  bar.textContent = '';
  bar.hidden = false;
  const code = el('code', '', path);
  const targets = comps().filter((x) => x && VALUE_TYPES.has(x.type)).map((x) => [x.id, `${x.id} (${NAMES[x.type]})`]);
  const guess = Array.isArray(value)
    ? comps().find((x) => x && x.type === 'table')?.id
    : comps().find((x) => x && (x.type === 'label' || x.type === 'json'))?.id;
  const into = selectInput([['', 'put it into ▾'], ...targets], guess || '', () => {});
  const add = el('button', 'small', 'Add step');
  add.addEventListener('click', () => {
    if (!into.value) { say('Pick the component to put it into.', true); return; }
    const dest = byId(into.value);
    const step = dest.type === 'dropdown' && Array.isArray(value)
      ? { do: 'options', target: dest.id, from: path }
      : { do: 'set', target: dest.id, from: path };
    change((p) => {
      const list = listAt(p, c.id, listPath);
      list.splice(i + 1, 0, step);
    });
    say(`Added: put ${path} into ${dest.id}. Switch to Run to try the button.`);
  });
  const copy = el('button', 'small', 'Copy {{…}}');
  copy.title = 'Copy it as a value you can paste into a text or address';
  copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(`{{${path}}}`);
    say(`Copied {{${path}}}`);
  });
  bar.append(code, into, add, copy);
}

// ---------- problems, JSON tab, export ----------

function showProblems() {
  const sb = $('sbProblems');
  if (!state.page) { sb.textContent = ''; return; }
  const { errors, warnings } = Banana.validate(state.page);
  sb.textContent = errors.length ? `${errors.length} PROBLEM${errors.length === 1 ? '' : 'S'}` : warnings.length ? `${warnings.length} NOTE${warnings.length === 1 ? '' : 'S'}` : 'NO PROBLEMS';
  sb.className = 'clickable' + (errors.length ? ' err' : '');
  sb.title = [...errors, ...warnings].join('\n') || 'The page checks out.';
  const box = $('problems');
  box.textContent = '';
  for (const e of errors) box.append(el('div', 'err', `✕ ${e}`));
  for (const w of warnings) box.append(el('div', 'warn', `! ${w}`));
  if (!errors.length && !warnings.length) box.append(el('div', 'good', '✓ No problems'));
  // The selected component's own problems, at the top of its settings.
  const mine = $('selProblems');
  if (mine && state.selected) {
    mine.textContent = '';
    const ours = (t) => t.startsWith(`"${state.selected}"`);
    for (const e of errors.filter(ours)) mine.append(el('div', 'err', `✕ ${e}`));
    for (const w of warnings.filter(ours)) mine.append(el('div', 'warn', `! ${w}`));
  }
}

// The JSON tab: typing there edits the page as soon as the JSON is valid.
function checkJson() {
  let page;
  const box = $('problems');
  try {
    page = JSON.parse($('editor').value);
  } catch (e) {
    box.textContent = '';
    box.append(el('div', 'err', `Not valid JSON: ${e.message}`));
    return;
  }
  if (!page || typeof page !== 'object' || !Array.isArray(page.components)) {
    box.textContent = '';
    box.append(el('div', 'err', 'The page needs a "components" list.'));
    return;
  }
  if (!state.page) {
    state.page = page;
    refresh();
    scheduleSave();
    return;
  }
  change((p) => {
    for (const k of Object.keys(p)) delete p[k];
    Object.assign(p, page);
  }, { merge: 'json' });
  if (state.selected && !byId(state.selected)) select(null);
}

async function exportPage() {
  const name = state.name;
  if (!name) return;
  try {
    await saveNow();
    const r = await api(`/api/export/${encodeURIComponent(name)}`, { method: 'POST' });
    const data = await api(`/api/pages/${encodeURIComponent(name)}`); // the export raised the version
    if (state.name !== name) return; // another page was opened meanwhile
    state.lastExport = r;
    say(`Exported ${r.file} (version ${r.version})`);
    state.page.version = JSON.parse(data.text).version;
    state.savedText = data.text;
    state.cleanText = null;
    refresh({ props: false });
    loadList().catch(() => {});
  } catch (e) {
    if (state.name !== name) return;
    state.lastExport = { error: e.message };
    say(`Export failed: ${e.message.split('\n')[0]}`, true);
  }
  showExport();
  switchTab('export');
}

function showExport() {
  const r = state.lastExport;
  const out = $('exportResult');
  $('copyScript').disabled = !(r && r.file);
  $('openScript').hidden = !(r && r.file);
  $('openPage').hidden = !(r && r.file);
  if (!r) {
    out.textContent = state.name ? `Click Export to write dist/${state.name}.user.js.` : '';
    return;
  }
  if (r.error) {
    out.textContent = r.error;
    return;
  }
  $('openScript').href = `/${r.file}`;
  $('openPage').href = r.url;
  out.textContent = [
    `File:     ${r.file} (${(r.bytes / 1024).toFixed(1)} KB)`,
    `Version:  ${r.version}`,
    `Page:     ${r.url}`,
    `Calls:    ${r.hosts.length ? r.hosts.join(', ') : 'none'}`,
    `@connect: ${r.connect.length ? r.connect.join(', ') : "none needed (all calls go to the page's own site)"}`,
    '',
    'To try it: click "Install in Tampermonkey", then "Open the page".',
    'To share it: send the file, or "Copy script" and paste it wherever you share userscripts.',
  ].join('\n');
}

async function copyScript() {
  const r = state.lastExport;
  if (!r || !r.file) return;
  const text = await (await fetch(`/${r.file}`)).text();
  await navigator.clipboard.writeText(text);
  say(`Copied ${r.file} (${text.length} characters)`);
}

function newPage() {
  const d = $('newDialog');
  $('newErr').textContent = '';
  $('newName').value = '';
  d.hidden = false;
  showKind();
  $('newName').focus();
}
function showKind() {
  const site = document.querySelector('#newForm input[name="kind"]:checked').value === 'site';
  $('newSiteRow').hidden = !site;
}
async function makePage(ev) {
  ev.preventDefault();
  const name = $('newName').value.trim();
  const kind = document.querySelector('#newForm input[name="kind"]:checked').value;
  const url = $('newSite').value.trim();
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(name)) { $('newErr').textContent = 'The name uses lowercase letters, digits and -, like my-tool.'; return; }
  if (kind === 'site' && !/^https?:\/\/[^/]+/.test(url)) { $('newErr').textContent = 'Paste the address of a page of the site, like https://example.com/people/mchen.'; return; }
  try {
    await api('/api/pages', { method: 'POST', body: JSON.stringify(kind === 'site' ? { name, kind, url } : { name }), headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    $('newErr').textContent = e.message;
    return;
  }
  $('newDialog').hidden = true;
  await loadList();
  await openPage(name);
  select(null);
  switchTab('props');
  say(kind === 'site' ? `Made pages/${name}.json. Click Design on the site to put parts onto ${new URL(url).host}.` : `Made pages/${name}.json. Drag components onto it from the left.`);
}

function setMode(mode) {
  state.mode = mode;
  $('modeDesign').classList.toggle('on', mode === 'design');
  $('modeRun').classList.toggle('on', mode === 'run');
  $('sbMode').textContent = mode === 'design' ? 'DESIGN' : 'RUN';
  if (state.app) {
    if (mode === 'run') state.app.start();
    else state.app.stop();
  }
  showGrid();
  renderOverlay();
  say(mode === 'run' ? 'Run: the page works as it will after export. Calls go out with your sign-in.' : 'Design: drag, move and resize. Click a component to set it up.');
}

function switchTab(name) {
  for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const t of document.querySelectorAll('.tab')) t.hidden = t.dataset.tab !== name;
}

function help() {
  $('helpText').innerHTML = `
<h3>The practice site</h3>
<p>The builder comes with a made-up <a href="/practice" target="_blank" rel="noopener">practice site</a>: twelve invented people and ten tickets, with pages and an API (like <code>/practice/api/people</code>). It needs no sign-in and no bridge, so it is a safe place to try calls, tables and parts on a site.</p>
<h3>The Factory presets</h3>
<p>The <b>Factory</b> group in the Pages list holds the ready-made pages that come with Banana Studio. They are yours: change them, copy from them, or delete them.</p>
<p><button id="factoryRestore" type="button">Bring back the Factory presets</button> puts back the ones you deleted and leaves the rest alone.</p>
<h3>Making a page</h3>
<p>Click <b>New</b>, then drag components from the left onto the grid (double-click one to add it below the rest). Drag a component to move it, drag its edges or corners to resize it. Moving a panel or group box takes along what's inside it. Click a component to set it up in the <b>Settings</b> tab; double-click it to type its text. Click empty space to set up the page itself (its title, and the site and address it lives at). When a panel covers the whole page, click the page's title above it, or press Esc.</p>
<p>Keys in Design mode: Delete removes, arrows move, Shift+arrows resize, ⌘D duplicates, ⌘Z / ⌘⇧Z undo and redo, Esc unselects.</p>
<p><b>Guides</b> (top) outlines the page on the grid with a line through its middle each way; a line lights up when the selected part is centered on it. <b>Page width</b> in the page's settings makes the page wider than its parts. The exported page sits in the middle of the window.</p>
<p>Components are in groups on the left; click a group's name to fold it, or type in <b>Find a component</b>. Drag the thin lines between the columns (and under the page list) to resize them; double-click a line to put it back.</p>
<h3>Making a button do something</h3>
<p>Select the button, then under <b>When clicked</b> pick <b>+ Add a step</b>. <b>Call an API</b> makes a call; type its address and use <b>Insert value</b> to put a value into it: the menu shows every value with what it holds now (parts, kept values, tested answers with their fields, and on a site page the pieces of the page's address), and a click writes the braces for you. Under the call, type a value to test with and click <b>Test this call</b>: the answer shows as a tree. Click a field, pick the component it should go into, and click <b>Add step</b>.</p>
<p>In <b>Put a value into a component</b>, <b>Copy to the clipboard</b> and <b>Download as a file</b>, <b>From</b> (a path, like <code>response.json.items</code>) and <b>Or text</b> are two ways to give one value: filling one empties the other. Leave both empty to put an empty text, which clears the component.</p>
<p>Text boxes also have <b>When Enter is pressed</b>; dropdowns and checkboxes <b>When changed</b>; tables <b>When a row is clicked</b> (the row is <code>{{table1.selected}}</code>).</p>
<h3>Logic</h3>
<p><b>If</b> compares a value with another (is, isn't, is more than, contains, is empty...) and runs its <b>Then</b> or <b>Otherwise</b> steps. <b>For each</b> runs its steps once per item of a list, with <code>{{item}}</code> as the current one; a text counts as a list of lines, so <code>{{text1}}</code> with one alias per line works. <b>Keep a value</b> stores a value under a name, like a running total. <b>Add a row to a table</b>, <b>Wait</b>, <b>Ask "Are you sure?"</b> and <b>Stop here</b> do what they say.</p>
<h3>Your own JavaScript</h3>
<p><b>+ Add a step</b> → <b>Run JavaScript</b> runs your code. It gets <code>input</code> (the <b>Give it</b> value), <code>values</code>, <code>get('path')</code>, <code>set('id', value)</code>, <code>await request(url or { method, url, headers, body })</code>, <code>log()</code>, <code>await wait(seconds)</code>, <code>site</code> and <code>row</code>. What it returns is kept under <b>Keep it as</b>. <b>Test this code</b> runs it now. Libraries (in the page's settings) add files like dayjs; each export carries its own copy.</p>
<h3>Wires</h3>
<p><b>Wires</b> (top) draws what goes where: blue brings a value into a part, orange is a step putting something into a part, purple dashes run another button. In Run mode a wire lights up while its step runs, and each step says how it last ran.</p>
<h3>Pictures that need your sign-in</h3>
<p>Some sites only give a picture (a badge photo) to their own pages. When a picture is refused, it is fetched through Tampermonkey with your sign-in instead, by itself: through the bridge here, and through Tampermonkey's own request feature on the exported page.</p>
<h3>Trying it</h3>
<p>Click <b>Run</b> at the top to use the page as it will work after export. Calls go out with your sign-in through the bridge. <b>Design</b> takes you back; what the page loaded stays.</p>
<h3>Values</h3>
<p><code>{{alias}}</code> is a component's value, <code>{{response.json.items}}</code> a call's answer, <code>{{table1.selected.name}}</code> the clicked row, <code>{{now}}</code> and <code>{{today}}</code> the time and date. A name that isn't found as written is tried once more in lower case, so <code>{{Alias}}</code> reads the component <code>alias</code>; a component named <code>myBox</code> is only <code>{{myBox}}</code>.</p>
<p>Sums and comparisons work inside the braces: <code>{{count + 1}}</code>, <code>{{(a + b) / 2}}</code>, <code>{{price * qty | round(2)}}</code>, <code>{{age > 30 ? 'old' : 'new'}}</code>. Put spaces around a minus (<code>{{a - b}}</code>): <code>a-b</code> is read as one name.</p>
<p>Filters: ${Banana.PIPES.join(', ')}. Some take values: <code>{{items | sum('price')}}</code>, <code>{{items | pick('name') | join(', ')}}</code>, <code>{{items | where('state', 'open') | count}}</code>, <code>{{now | addDays(7) | date('DD MMM YYYY')}}</code>.</p>
<h3>Parts on an existing site</h3>
<p>Click <b>New</b> and pick <b>On an existing site</b>, with the address of one of its pages. <b>Design on the site</b> opens that page in its own tab with a small Banana box: drag a component from it onto the site. <b>In the page</b> puts it next to what you drop it on (before it, after it, or inside it); <b>Floating</b> hangs it over that spot and moves with it; <b>On screen</b> keeps it in the same spot of the window. Drop onto one of your panels to put it inside. Click a part there to set it up here; changes show in both tabs. Its settings also say where it sits, under <b>On the site</b>: for a part In the page, <b>Next to</b> holds the CSS selector of the site element (you can type one instead of dragging), and for one that stays on screen, <b>Across</b> and <b>Down</b> set its distance in pixels from an edge of the window. <b>Runs on</b> in the page settings says which addresses get the parts.</p>
<h3>Notes, groups and deleting</h3>
<p>Every part, every step (the ✎ in its title) and the page itself can carry a <b>note</b>: plain words for whoever reads it later. In the Pages list, drag a page onto a group's name or onto <b>+ New group</b>; click a group to fold it, double-click to rename it. The ✕ on a page's row deletes it (its file goes to <code>pages/.trash</code>).</p>
<h3>Saving and sharing</h3>
<p>Every change is saved to <code>pages/&lt;name&gt;.json</code> by itself. Kiro can edit that file too, and the builder shows the change at once. If the file changes while you have an edit that isn't saved yet, a yellow strip asks which to keep. <b>Export</b> writes the userscript to install or share.</p>`;
  $('factoryRestore').addEventListener('click', async () => {
    try {
      const r = await api('/api/factory/restore', { method: 'POST' });
      await loadLibs();
      await loadList();
      say(r.restored.length ? `Brought back ${r.restored.length} Factory preset${r.restored.length === 1 ? '' : 's'}.` : 'All the Factory presets are already here.');
    } catch (e) { say(e.message, true); }
  });
}

// ---------- start ----------

let typing;
$('editor').addEventListener('input', () => {
  clearTimeout(typing);
  typing = setTimeout(checkJson, 300);
});
$('editor').addEventListener('keydown', (ev) => {
  if (ev.key === 'Tab') {
    ev.preventDefault();
    const t = ev.target;
    t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end');
    t.dispatchEvent(new Event('input'));
  }
});
document.addEventListener('keydown', (ev) => {
  const mod = ev.metaKey || ev.ctrlKey;
  if (mod && ev.key === 's') {
    ev.preventDefault();
    saveNow().then(() => say('Saved')).catch((e) => say(e.message, true));
    return;
  }
  if (typingInField()) return;
  if (mod && ev.key.toLowerCase() === 'z') {
    ev.preventDefault();
    if (ev.shiftKey) redo(); else undo();
    return;
  }
  if (mod && ev.key === 'y') { ev.preventDefault(); redo(); return; }
  if (state.mode !== 'design' || !state.page) return;
  if (mod && ev.key === 'd') { ev.preventDefault(); duplicateSelected(); return; }
  if (ev.key === 'Escape') { select(null); return; }
  if (!state.selected) return;
  if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); removeSelected(); return; }
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[ev.key]) {
    ev.preventDefault();
    nudge(...arrows[ev.key], ev.shiftKey);
  }
});
// Closing the tab right after an edit: save it on the way out (a normal save may not finish
// in time). While the "changed on disk" question is open, ask before leaving instead.
window.addEventListener('beforeunload', (ev) => {
  if (!dirty()) return;
  if (state.conflict) {
    ev.preventDefault();
    ev.returnValue = '';
    return;
  }
  fetch(`/api/pages/${encodeURIComponent(state.name)}`, {
    method: 'PUT', body: pageText(state.page), keepalive: true,
    headers: { 'X-Banana': '1', 'X-Banana-Base': fingerprint(state.savedText), 'Content-Type': 'application/json' },
  }).catch(() => {});
});
$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
$('export').addEventListener('click', () => exportPage());
$('export2').addEventListener('click', () => exportPage());
$('copyScript').addEventListener('click', () => copyScript().catch((e) => say(e.message, true)));
$('newPage').addEventListener('click', () => newPage());
$('recFile').addEventListener('change', async () => {
  const f = $('recFile').files && $('recFile').files[0];
  if (!f) return;
  try {
    const rec = JSON.parse(await f.text());
    state.recording = { name: f.name, calls: Banana.recordingCalls(rec) };
  } catch (e) {
    state.recording = { name: f.name, calls: [] };
    say(`${f.name} isn't a Kiro Recorder recording: ${e.message}`, true);
  }
  drawRecList();
});
$('recSearch').addEventListener('input', drawRecList);
$('recClose').addEventListener('click', () => { $('recDialog').hidden = true; });
$('recDialog').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') $('recDialog').hidden = true; ev.stopPropagation(); });
$('newForm').addEventListener('submit', makePage);
$('newCancel').addEventListener('click', () => { $('newDialog').hidden = true; });
$('newDialog').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') $('newDialog').hidden = true; ev.stopPropagation(); });
for (const r of document.querySelectorAll('#newForm input[name="kind"]')) r.addEventListener('change', showKind);
$('modeDesign').addEventListener('click', () => setMode('design'));
$('modeRun').addEventListener('click', () => setMode('run'));
$('showGrid').addEventListener('change', () => showGrid());
$('showGuides').checked = ui.guides !== false;
$('showGuides').addEventListener('change', () => { ui.guides = $('showGuides').checked; saveUi(); drawGuides(); });
$('wiresMode').value = wiresMode();
$('wiresMode').addEventListener('change', () => { ui.wires = $('wiresMode').value; saveUi(); drawWires(); });
$('sbProblems').addEventListener('click', () => switchTab('json'));
// The page's title above the stage opens the page's settings, as Esc does: a click on an empty
// spot can't when a panel covers the whole page.
$('previewTitle').addEventListener('click', () => { select(null); switchTab('props'); });
$('paletteSearch').addEventListener('input', filterPalette);
$('paletteSearch').addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.target.value = ''; filterPalette(); ev.target.blur(); } });
for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => switchTab(b.dataset.tab));

// A page file changed on disk (Kiro or an editor saved it).
const events = new EventSource('/api/events');
events.addEventListener('page', async (ev) => {
  const { name, exists } = JSON.parse(ev.data);
  const seen = opens;
  await loadList().catch(() => {});
  if (name !== state.name || state.opening) return;
  if (!exists) { if (state.pages.some((q) => q.name === name)) say(`pages/${name}.json was deleted on disk.`, true); return; }
  const data = await api(`/api/pages/${encodeURIComponent(name)}`).catch(() => null);
  // The user may have opened another page meanwhile: this news is then about one being left.
  if (name !== state.name || seen !== opens || state.opening) return;
  if (!data || data.text === state.savedText || (state.saving && data.text === state.saving)) return;
  if (!dirty()) {
    if (await openPage(name, { seen })) say(`pages/${name}.json changed on disk: reloaded`);
    return;
  }
  showConflict(name);
});
events.addEventListener('error', () => say('Lost the connection to the server. Is node server.js still running?', true));
events.addEventListener('open', () => { if ($('sbMsg').classList.contains('err')) say('Connected'); });

help();
applySizes();
buildPalette();
showBridge();
pingBridge();
const pinger = setInterval(() => (state.bridge ? clearInterval(pinger) : pingBridge()), 1500);
renderProps();
loadLibs().then(() => { if (state.page && !state.selected) renderProps(); });
loadList()
  .then(() => {
    const wanted = decodeURIComponent(location.hash.slice(1));
    const first = state.pages.find((p) => p.name === wanted) || state.pages[0];
    if (first) return openPage(first.name);
    return undefined;
  })
  .catch((e) => say(e.message, true));
showExport();
