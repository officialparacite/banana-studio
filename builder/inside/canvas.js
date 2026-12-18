// The inside of a part: a dark canvas where implementation components are wired together,
// like the Grid in Bitwig. What a part does (calls, math, links, logic) lives here; the outside
// only holds its look. Everything is edited through the model (builder/inside/model.js, the
// global Inside) and written back through the builder's change(), which gives undo and saving.
//
// One global: window.InsideView = { open, close, isOpen, refresh, stepRan }.
// It uses these builder globals at call time only (builder.js loads after this file):
//   state, change, say, byId, comps, NAMES, sameOrigin, directRequest, bridgeRequest, pageAddress
'use strict';

(() => {
  // ---------- colors and sizes (the agreed dark look) ----------
  const C = {
    stage: '#23272e', panel: '#1d2026', soft: '#262a31', hover: '#2c313a', border: '#343a44', borderS: '#454c58',
    text: '#e6e9ee', muted: '#a3acb9', faint: '#77808d', accent: '#a5d0ff', ok: '#63d77f', node: '#2c313a',
    nodeEdge: '#3a404b', box: '#1f2329', pinOff: '#606977', bad: '#ff7b72',
  };
  // What a wire carries. A dot has the color of what it gives or takes.
  const WIRE = { event: '#b392ff', text: '#6cb6ff', number: '#ffb547', yesno: '#7ee787', list: '#dfe9e2', any: '#c9d1d9' };
  const LEGEND = [['event', 'event'], ['text', 'text'], ['number', 'number'], ['yesno', 'yes/no'], ['list', 'list'], ['any', 'whole answer']];
  // The groups of the palette: a soft tint in a node's header, and its icon's color.
  const GROUP = { Calls: '#ff7b72', Parts: '#8ab4f8', Logic: '#45c7c1', Math: '#f692ce', Text: '#b8d468', Lists: '#9aa9bd',
    Dates: '#e8a87c', Do: '#d9b48a', Site: '#a8a2e0', Code: '#b0a69a' };
  const MOD = 'Ctrl'; // the key word shown (the keys work with Ctrl or the command key)
  const SNAP = 24;            // screen pixels: how near a dot or box the pointer must be for a wire to snap
  const ZMIN = 0.4, ZMAX = 2;
  const NODE_W = { request: 420, open: 380, code: 340, raw: 300 };
  const EDGE_W = 160;

  const mix = (c1, c2, t) => {
    const a = [1, 3, 5].map((i) => parseInt(c1.slice(i, i + 2), 16));
    const b = [1, 3, 5].map((i) => parseInt(c2.slice(i, i + 2), 16));
    return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * t).toString(16).padStart(2, '0')).join('');
  };

  // ---------- icons: paths around (0, 0), about 14 px across ----------
  const I = {
    globe: 'M -6 0 A 6 6 0 1 0 6 0 A 6 6 0 1 0 -6 0 M -6 0 H 6 M 0 -6 C -3.4 -3, -3.4 3, 0 6 M 0 -6 C 3.4 -3, 3.4 3, 0 6',
    plus: 'M -5 0 H 5 M 0 -5 V 5', minus: 'M -5 0 H 5', times: 'M -4.2 -4.2 L 4.2 4.2 M 4.2 -4.2 L -4.2 4.2',
    divide: 'M -5.5 0 H 5.5 M 0 -4.2 V -4.1 M 0 4.1 V 4.2',
    round: 'M -5.5 -1.6 C -3.5 -4.4, -1.6 -4.4, 0 -2.4 S 3.5 -0.4, 5.5 -3.2 M -5.5 3.4 C -3.5 0.6, -1.6 0.6, 0 2.6 S 3.5 4.6, 5.5 1.8',
    compare: 'M -4.5 -5.5 L 4.5 -1.8 L -4.5 1.9 M -4.5 5.5 H 4.5',
    choose: 'M -6 0 H -3 C 0.5 0, 0 -4.2, 3.5 -4.2 H 6 M -3 0 C 0.5 0, 0 4.2, 3.5 4.2 H 6',
    branch: 'M -6 0 H -2 L 2 -4.5 H 6 M -2 0 L 2 4.5 H 6 M 4 -6.5 L 6 -4.5 L 4 -2.5 M 4 2.5 L 6 4.5 L 4 6.5',
    join: 'M -1.6 -3.2 H -3.2 A 3.2 3.2 0 0 0 -3.2 3.2 H -1.6 M 1.6 -3.2 H 3.2 A 3.2 3.2 0 0 1 3.2 3.2 H 1.6 M -2.6 0 H 2.6',
    replace: 'M -5.5 -2.8 H 4.5 M 2 -5.3 L 4.8 -2.8 L 2 -0.3 M 5.5 2.8 H -4.5 M -2 0.3 L -4.8 2.8 L -2 5.3',
    match: 'M -4.6 4.2 V 4.3 M 2 -5.5 V 1.5 M -1 -3.8 L 5 -0.2 M 5 -3.8 L -1 -0.2',
    filter: 'M -6 -5 H 6 L 1.6 0.6 V 5 L -1.6 6.2 V 0.6 Z',
    count: 'M -1.8 -6 L -3 6 M 3.2 -6 L 2 6 M -5.8 -2.2 H 6 M -6.2 2.2 H 5.6',
    sum: 'M 4.6 -3.6 V -5.6 H -4.6 L 0.6 0 L -4.6 5.6 H 4.6 V 3.6',
    open: 'M -1 -5 H -5.5 V 5.5 H 5 V 1 M 1.4 -5.5 H 5.5 V -1.4 M 5.5 -5.5 L -0.6 0.6',
    copy: 'M -2 -2.2 V -4 A 1.5 1.5 0 0 0 -3.5 -5.5 H -4.5 A 1.5 1.5 0 0 0 -6 -4 V 0.5 A 1.5 1.5 0 0 0 -4.5 2 H -2.4 M -0.5 -2.2 H 4.5 A 1.5 1.5 0 0 1 6 -0.7 V 4.3 A 1.5 1.5 0 0 1 4.5 5.8 H -0.5 A 1.5 1.5 0 0 1 -2 4.3 V -0.7 A 1.5 1.5 0 0 1 -0.5 -2.2 Z',
    bell: 'M -5 3.6 C -3.4 2, -3.9 -1, -3.6 -2.2 A 3.7 3.7 0 0 1 3.6 -2.2 C 3.9 -1, 3.4 2, 5 3.6 Z M -1.3 5.8 H 1.3',
    clock: 'M -6 0 A 6 6 0 1 0 6 0 A 6 6 0 1 0 -6 0 M 0 -3.6 V 0 L 2.6 1.6',
    code: 'M -3 -4 L -6.4 0 L -3 4 M 3 -4 L 6.4 0 L 3 4 M 1.1 -5.6 L -1.1 5.6',
    button: 'M -3.5 -4 H 3.5 A 3 3 0 0 1 6.5 -1 V 1 A 3 3 0 0 1 3.5 4 H -3.5 A 3 3 0 0 1 -6.5 1 V -1 A 3 3 0 0 1 -3.5 -4 Z M -2.6 0 H 2.6',
    label: 'M -4.6 -3 V -4.8 H 4.6 V -3 M 0 -4.8 V 5 M -2 5 H 2',
    into: 'M -6 0 H 1.5 M -1.5 -3 L 1.5 0 L -1.5 3 M 4.5 -6 V 6',
    rows: 'M -6 -4.5 H 6 M -6 0 H 6 M -6 4.5 H 1 M 3.5 2 V 7 M 1 4.5 H 6',
    dropdown: 'M -6 -4 H 6 V 4 H -6 Z M 1 -1 L 2.8 1 L 4.6 -1',
    keep: 'M -4 -6 H 4 V 6 L 0 3 L -4 6 Z',
    question: 'M -2.6 -2.6 A 2.6 2.6 0 1 1 0.8 -0.2 C 0 0.4, 0 1, 0 2 M 0 4.6 V 4.7',
    stop: 'M -4.5 -4.5 H 4.5 V 4.5 H -4.5 Z',
    calendar: 'M -5.5 -4 H 5.5 V 5.5 H -5.5 Z M -5.5 -0.8 H 5.5 M -2.5 -6 V -2.5 M 2.5 -6 V -2.5',
    download: 'M 0 -6 V 3 M -3.5 -0.5 L 0 3 L 3.5 -0.5 M -5.5 5.5 H 5.5',
    sound: 'M -6 -2 H -3 L 1 -5.5 V 5.5 L -3 2 H -6 Z M 3.5 -2.5 C 5 -1, 5 1, 3.5 2.5',
    tab: 'M -6 5 V -2 H -2 L -0.5 -5 H 5 V 5 Z',
    status: 'M -6 -2 H 6 V 3 H -6 Z M -4 0.5 H 0',
    page: 'M -5 -6 H 2 L 5 -3 V 6 H -5 Z M 2 -6 V -3 H 5',
    eye: 'M -6.5 0 C -3.5 -5, 3.5 -5, 6.5 0 C 3.5 5, -3.5 5, -6.5 0 Z M -2 0 A 2 2 0 1 0 2 0 A 2 2 0 1 0 -2 0',
    eyeoff: 'M -6.5 0 C -3.5 -5, 3.5 -5, 6.5 0 C 3.5 5, -3.5 5, -6.5 0 Z M -5 -5 L 5 5',
    type: 'M -6 -4 H 6 V 4 H -6 Z M -3.5 0 H 3.5',
    press: 'M -2 -6 V 2 L -4 0.5 L -5 1.5 L -1 6 H 4 L 5 0 L 0 -1 V -6 Z',
    hourglass: 'M -4 -6 H 4 M -4 6 H 4 M -3.2 -6 C -3.2 -1.5, 3.2 -1.5, 3.2 0 C 3.2 1.5, -3.2 1.5, -3.2 6 M 3.2 -6 C 3.2 -1.5, -3.2 -1.5, -3.2 0 C -3.2 1.5, 3.2 1.5, 3.2 6',
    marker: 'M -5 5.5 H 5 M -3 3 L 3.5 -3.5 L 1 -6 L -5.5 0.5 V 3 Z',
    list: 'M -3 -4 H 6 M -3 0 H 6 M -3 4 H 6 M -6 -4 V -3.9 M -6 0 V 0.1 M -6 4 V 4.1',
    link: 'M -1.6 -3.2 H -3.2 A 3.2 3.2 0 0 0 -3.2 3.2 H -1.6 M 1.6 -3.2 H 3.2 A 3.2 3.2 0 0 1 3.2 3.2 H 1.6 M -2.6 0 H 2.6',
    search: 'M -5.5 -1 A 4.5 4.5 0 1 0 3.5 -1 A 4.5 4.5 0 1 0 -5.5 -1 M 2.4 2.4 L 6 6',
    back: 'M 5 0 H -5 M -1.8 -3.2 L -5 0 L -1.8 3.2', chevR: 'M -1.7 -3.4 L 1.7 0 L -1.7 3.4', chevD: 'M -3.4 -1.7 L 0 1.7 L 3.4 -1.7',
    pin: 'M -3.2 -6 H 3.2 M -2.4 -6 L -2 -1.4 L -4.4 1.4 H 4.4 L 2 -1.4 L 2.4 -6 M 0 1.4 V 6.2',
    pinOn: 'M -3.2 -6 H 3.2 L 2.4 -6 L 2 -1.4 L 4.4 1.4 H -4.4 L -2 -1.4 L -2.4 -6 Z M 0 1.4 V 6.2',
    speaker: 'M -6 -2 H -3 L 1 -5.5 V 5.5 L -3 2 H -6 Z M 3.5 -2.5 C 5 -1, 5 1, 3.5 2.5 M 5 -4.5 C 7.5 -2, 7.5 2, 5 4.5',
    mute: 'M -6 -2 H -3 L 1 -5.5 V 5.5 L -3 2 H -6 Z M 3 -2.5 L 7 2.5 M 7 -2.5 L 3 2.5',
    textbox: 'M -6.5 -4 H 6.5 V 4 H -6.5 Z M -4 -1.8 V 1.8',
    table: 'M -6 -5 H 6 V 5 H -6 Z M -6 -1.5 H 6 M -1 -5 V 5',
    check: 'M -5 -5 H 5 V 5 H -5 Z M -2.6 0 L -0.6 2 L 3 -2',
    note: 'M -5 -5.5 H 5 V 2 L 1.5 5.5 H -5 Z M 1.5 5.5 V 2 H 5',
  };
  const KIND_ICON = {
    request: 'globe', set: 'into', options: 'dropdown', addrow: 'rows', click: 'button', ref: 'link', if: 'branch',
    compare: 'compare', choose: 'choose', keep: 'keep', wait: 'clock', confirm: 'question', stop: 'stop', add: 'plus',
    subtract: 'minus', multiply: 'times', divide: 'divide', round: 'round', join: 'join', replace: 'replace', match: 'match',
    where: 'filter', count: 'count', sum: 'sum', date: 'calendar', open: 'open', copy: 'copy', download: 'download',
    notify: 'bell', sound: 'sound', tab: 'tab', status: 'status', site: 'page', read: 'eye', fill: 'type', press: 'press',
    waitfor: 'hourglass', hide: 'eyeoff', show: 'eye', highlight: 'marker', filter: 'filter', code: 'code', raw: 'list',
  };
  const PART_ICON = { button: 'button', link: 'link', textbox: 'textbox', dropdown: 'dropdown', checkbox: 'check', date: 'calendar',
    file: 'page', table: 'table', label: 'label', badge: 'label', progress: 'status', image: 'page', json: 'code' };

  // ---------- small helpers ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  const h = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const sv = (tag, attrs = {}) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  // A drawn icon (no emoji): a 16 x 16 svg in the current text color.
  const icon = (name, cls = '', rot = 0) => {
    const s = sv('svg', { viewBox: '-8 -8 16 16', class: `in-ic ${cls}`, 'aria-hidden': 'true' });
    s.append(sv('path', { d: I[name] || I.code, transform: rot ? `rotate(${rot})` : '' }));
    return s;
  };
  const short = (v, n = 60) => {
    let t;
    if (v === undefined) return '';
    if (typeof v === 'string') t = JSON.stringify(v);
    else { try { t = JSON.stringify(v); } catch (e) { t = String(v); } }
    if (t === undefined) t = String(v);
    return t.length > n ? `${t.slice(0, n)}…` : t;
  };
  const plain = (v, n = 60) => (typeof v === 'string' ? (v.length > n ? `${v.slice(0, n)}…` : v) : short(v, n));
  const groupOf = (kind) => (Inside.kindOf(kind) || {}).group || 'Code';
  const roleOf = (kind) => (Inside.kindOf(kind) || {}).role || 'action';

  // ---------- the open inside ----------
  // S is null while the outside shows.
  let S = null;
  const ownerOf = (id) => (id === Inside.PAGE ? state.page : byId(id));
  const owner = () => (S && state.page ? ownerOf(S.owner) : null);
  const graph = () => Inside.insideOf(owner() || {});
  const nodeOf = (id) => graph().nodes.find((n) => n.id === id);
  const typeName = (o) => (S.owner === Inside.PAGE ? 'page' : String((typeof NAMES === 'object' && NAMES[o.type]) || o.type || '').toLowerCase());
  const viewKey = () => `banana:inside-view:${state.name}:${S.owner}`;

  // The values the canvas shows: answers from a test or the last run, and every value of the page now.
  function appScope() {
    try { return state.app ? state.app.scope() : {}; } catch (e) { return {}; }
  }
  function lastValues() {
    const out = {};
    const g = graph();
    let vars = {};
    try { vars = state.app ? state.app.vars() : {}; } catch (e) { vars = {}; }
    for (const n of g.nodes) {
      const name = Inside.answerName(state.page, S.owner, n.id);
      const t = state.tests && state.tests.get(`inside:${S.owner}:${n.id}`);
      if (name && vars[name] !== undefined) out[n.id] = vars[name];
      else if (t && t.result !== undefined) out[n.id] = t.result;
    }
    if (S.owner !== Inside.PAGE) { const sc = appScope(); if (sc[S.owner] !== undefined) out['@self'] = sc[S.owner]; }
    return out;
  }
  // What an output holds right now, or undefined when that can't be told.
  function valueOf(source, scope) {
    const expr = Inside.exprOf(state.page, S.owner, source);
    if (!expr) return undefined;
    try { return Banana._.evalExpr(scope || appScope(), expr); } catch (e) { return undefined; }
  }

  // Every edit goes through the builder's change(): undo, saving and the preview follow.
  function apply(next, merge = null) {
    const id = S.owner;
    try {
      if (typeof window.applyInside === 'function') window.applyInside(id, next, merge);
      else {
        change((p) => {
          const put = Inside.setInside(p, id, next);
          const done = Inside.compile(put).page;
          Object.keys(p).forEach((k) => delete p[k]);
          Object.assign(p, done);
        }, { merge, props: false });
      }
    } catch (e) {
      tell(e.message, true);
    }
    draw();
    emit('inside:changed', { owner: id });
  }
  // Runs one edit of the model; a refusal (a plain sentence) shows as a message, not an error.
  function edit(fn, merge) {
    let next;
    try { next = fn(graph()); } catch (e) { tell(e.message, true); return false; }
    apply(next, merge);
    return true;
  }
  function tell(text, bad = false) {
    if (typeof say === 'function') say(text, bad);
    if (!S || !S.el) return;
    const m = S.el.msg;
    m.textContent = text;
    m.classList.toggle('bad', !!bad);
    m.hidden = false;
    clearTimeout(S.msgTimer);
    S.msgTimer = setTimeout(() => { m.hidden = true; if (S) say(hint()); }, bad ? 4000 : 2200);
  }
  const hint = () => `Drag from a dot on the right of one component to a box or dot on the left of another to wire them · Click a wire and press Delete to remove it · Double-click a component on the left to add it · Esc goes back`;

  // ---------- the frame: palette, strip, canvas, side panel ----------
  function build() {
    const root = document.getElementById('inside');
    root.textContent = '';
    root.className = 'in-root';
    root.hidden = false;
    const el = { root };

    // Left: the palette.
    const left = h('nav', 'in-left');
    left.append(h('div', 'in-coltitle', 'Inside components'));
    const find = h('label', 'in-find');
    el.search = h('input');
    Object.assign(el.search, { type: 'search', placeholder: 'Find a component', spellcheck: false, autocomplete: 'off' });
    find.append(icon('search'), el.search);
    el.palette = h('div', 'in-palette');
    left.append(find, el.palette);
    for (const g of Inside.catalog.groups) {
      const box = h('div', 'in-pgroup');
      box.dataset.group = g.name;
      const head = h('button', 'in-pghead');
      head.type = 'button';
      head.append(icon('chevD', 'chev'), h('span', '', g.name), h('span', 'n', String(g.kinds.length)));
      head.addEventListener('click', () => box.classList.toggle('folded'));
      box.append(head);
      for (const kind of g.kinds) {
        const k = Inside.kindOf(kind);
        const row = h('div', 'in-pitem');
        row.dataset.kind = kind;
        row.title = k.about;
        row.style.setProperty('--g', GROUP[g.name] || C.muted);
        row.append(icon(KIND_ICON[kind], '', kind === 'ref' ? -45 : 0), h('span', '', k.title));
        box.append(row);
      }
      el.palette.append(box);
    }
    el.search.addEventListener('input', filterPalette);
    el.search.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); el.search.value = ''; filterPalette(); el.search.blur(); } });
    el.palette.addEventListener('pointerdown', paletteDown);
    el.palette.addEventListener('dblclick', (ev) => {
      const row = ev.target.closest('.in-pitem');
      if (row) addAt(row.dataset.kind, null);
    });

    // Middle: the canvas, with where you are and what the wires carry along its top.
    el.view = h('div', 'in-canvas');
    el.view.tabIndex = 0;
    const strip = h('div', 'in-top');
    el.back = h('button', 'in-back');
    el.back.type = 'button';
    el.back.title = 'Back to the page (Esc)';
    el.back.append(icon('back'));
    el.back.addEventListener('click', () => IV.close());
    el.crumbs = h('span', 'in-crumbs');
    const legend = h('span', 'in-legend');
    for (const [t, name] of LEGEND) {
      const item = h('span', `lg t-${t}`);
      item.append(h('i'), h('span', '', name));
      legend.append(item);
    }
    strip.append(el.back, el.crumbs, h('span', 'grow'), legend);
    el.world = h('div', 'in-world');
    el.svg = sv('svg', { class: 'in-wires', width: '1', height: '1' });
    el.nodes = h('div', 'in-nodes');
    el.world.append(el.svg, el.nodes);
    el.msg = h('div', 'in-msg');
    el.msg.hidden = true;
    el.pill = h('div', 'in-pill');
    el.pill.hidden = true;
    el.corner = h('div', 'in-corner');
    el.view.append(el.world, strip, el.msg, el.pill, el.corner);

    // Right: the panel column, left empty here (builder/inside/panel.js fills it).
    el.right = h('aside', 'in-right');
    root.append(left, el.view, el.right);
    S.el = el;
    wireUp();
  }
  function filterPalette() {
    const q = S.el.search.value.trim().toLowerCase();
    for (const box of S.el.palette.children) {
      let any = false;
      for (const row of box.querySelectorAll('.in-pitem')) {
        const k = Inside.kindOf(row.dataset.kind);
        const hit = !q || k.title.toLowerCase().includes(q) || k.kind.includes(q) || k.about.toLowerCase().includes(q);
        row.hidden = !hit;
        any = any || hit;
      }
      box.hidden = !any;
      if (q) box.classList.remove('folded');
    }
  }
  function drawCrumbs() {
    const o = owner();
    const c = S.el.crumbs;
    c.textContent = '';
    c.append(h('span', 'pg', state.page.title || state.name || 'page'), icon('chevR', 'in-sep'));
    if (S.owner === Inside.PAGE) c.append(h('b', '', 'The page'));
    else c.append(h('b', '', S.owner), h('span', 'chip', typeName(o)));
  }

  // ---------- nodes ----------
  // A dot on a node's edge. side: 'in' (left) or 'out' (right).
  function dot(nodeId, side, name, type, wired) {
    const d = h('i', `in-dot ${side} t-${type}${wired ? ' on' : ''}`);
    Object.assign(d.dataset, { node: nodeId, port: name, dir: side, type });
    return d;
  }
  const wiredIn = (g, nodeId, name) => g.wires.filter((w) => w.to[0] === nodeId && w.to[1] === name);
  const wiredOut = (g, nodeId, name) => g.wires.some((w) => w.from[0] === nodeId && w.from[1] === name);
  const FIELD_T = { text: 'text', value: 'any', expr: 'any', object: 'text' };

  // The type a field's dot shows: the wire's when wired, else what the field takes.
  function inType(g, ctx, nodeId, name, fieldType) {
    const w = wiredIn(g, nodeId, name)[0];
    return w ? ctx.typeOf(w.from) : FIELD_T[fieldType] || 'any';
  }

  function nodeEl(n, g, ctx) {
    const k = Inside.kindOf(n.kind);
    const role = k ? k.role : 'action';
    const group = k ? k.group : 'Code';
    const e = h('div', `in-node r-${role}${n.kind === 'ref' || n.kind === 'site' ? ' dashed' : ''}${k ? '' : ' unknown'}`);
    e.dataset.node = n.id;
    e.dataset.kind = n.kind;
    e.style.left = `${n.x}px`;
    e.style.top = `${n.y}px`;
    if (NODE_W[n.kind]) e.style.width = `${NODE_W[n.kind]}px`;
    e.style.setProperty('--g', GROUP[group] || C.muted);
    e.style.setProperty('--head', mix(C.node, GROUP[group] || C.muted, 0.17));
    if (S.sel.has(n.id)) e.classList.add('is-selected');
    const head = h('div', 'in-head');
    let title = Inside.titleOf(n);
    if (n.kind === 'ref' && n.props && n.props.target) title = n.props.target;
    head.append(icon(KIND_ICON[n.kind] || 'code', 'kic', n.kind === 'ref' ? -45 : 0), h('span', 'in-title', title));
    if (n.kind === 'ref' && n.props && n.props.target) {
      const part = byId(n.props.target);
      head.append(h('span', 'chip', part ? String(NAMES[part.type] || part.type).toLowerCase() : 'gone'));
    }
    if (n.kind === 'site') head.append(h('span', 'chip', 'page'));
    if (n.props && typeof n.props.note === 'string' && n.props.note) {
      const note = h('button', 'in-note', n.props.note);
      note.type = 'button';
      note.title = `${n.props.note} (click to change; empty removes it)`;
      e.append(note);
    }
    if (role === 'action') {
      head.append(dot(n.id, 'in', 'run', 'event', wiredIn(g, n.id, 'run').length > 0), h('span', 'in-plabel l', 'run'));
      head.append(dot(n.id, 'out', 'done', 'event', wiredOut(g, n.id, 'done')), h('span', 'in-plabel r', 'done'));
    }
    e.append(head);
    const body = h('div', 'in-body');
    e.append(body);
    if (!k) { body.append(h('div', 'in-empty', 'This kind of component is unknown here.')); return e; }
    if (n.kind === 'request') body.append(requestTop(n));
    // Fields that take wires get a dot; the rarely used ones live in Details (unless a wire goes into them).
    const inputs = new Map(Inside.inputsOf(n).map((i) => [i.name, i]));
    for (const f of Inside.fieldsOf(n.kind)) {
      if (n.kind === 'request' && f.name === 'method') continue;
      if (n.kind === 'ref' && f.name === 'target' && n.props && n.props.target) continue;
      if (f.more && !(inputs.has(f.name) && wiredIn(g, n.id, f.name).length)) continue;
      body.append(fieldRow(n, f, g, ctx, inputs.has(f.name)));
    }
    if (role === 'value') body.append(resultRow(n, g, ctx));
    else outputRows(n, g, ctx, body);
    return e;
  }

  function requestTop(n) {
    const r = h('div', 'in-reqtop');
    r.append(h('span', 'chip mono strong', String((n.props && n.props.method) || 'GET').toUpperCase()));
    return r;
  }

  // One field of a node: its label, its box (with a pin at the box's right end) and, when it takes a wire, a dot.
  function fieldRow(n, f, g, ctx, wires) {
    const row = h('div', `in-field f-${f.type}${['text', 'object', 'code', 'steps'].includes(f.type) ? ' above' : ''}`);
    row.dataset.field = f.name;
    row.append(h('span', 'in-flabel', f.label));
    const box = h('div', 'in-box');
    Object.assign(box.dataset, { node: n.id, field: f.name, ftype: f.type });
    if (wires) {
      box.classList.add('drop');
      box.append(dot(n.id, 'in', f.name, inType(g, ctx, n.id, f.name, f.type), wiredIn(g, n.id, f.name).length > 0));
    }
    box.append(editorFor(n, f, g, ctx));
    const pinned = (g.pins || []).find((p) => p.node === n.id && p.field === f.name);
    const pin = h('button', `in-pinbtn${pinned ? ' on' : ''}`);
    pin.type = 'button';
    pin.title = pinned ? `Pinned as "${pinned.name}": shown on the outside. Click to unpin, double-click the name to rename.` : 'Pin: show this on the outside';
    pin.append(icon(pinned ? 'pinOn' : 'pin'));
    pin.dataset.pin = f.name;
    if (pinned) box.append(h('span', 'in-pinname', pinned.name));
    box.append(pin);
    row.append(box);
    const becomes = becomesLine(n, f, ctx);
    if (becomes != null) row.append(h('div', 'in-becomes', `= ${becomes}`));
    return row;
  }

  // A value that came in over a wire, shown where it lands, in that wire's color.
  function pill(g, ctx, wireId) {
    const w = g.wires.find((x) => x.id === wireId);
    const p = h('span', 'in-hole');
    p.contentEditable = 'false';
    p.dataset.hole = wireId;
    if (!w) { p.classList.add('t-any', 'gone'); p.textContent = '?'; p.title = 'No wire fills this'; return p; }
    p.classList.add(`t-${ctx.typeOf(w.from)}`);
    const v = valueOf(w.from, ctx.scope);
    p.textContent = v === undefined || v === '' ? pathOf(w.from).slice(-1)[0] : plain(v, 28);
    p.title = `${pathOf(w.from).join(' › ')}${v === undefined ? '' : ` = ${short(v, 80)}`}`;
    return p;
  }
  // The pieces of a text, typed text as text and holes as pills.
  function fillPieces(target, text, g, ctx) {
    for (const piece of Inside.pieces(typeof text === 'string' ? text : '')) {
      if (piece.type === 'hole') target.append(pill(g, ctx, piece.wire));
      else target.append(document.createTextNode(piece.text));
    }
  }
  // Reads a text editor back: typed text, and each pill as its hole.
  function readPieces(box) {
    let out = '';
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) out += c.nodeValue;
        else if (c.dataset && c.dataset.hole) out += `{{wire:${c.dataset.hole}}}`;
        else if (c.tagName === 'BR') out += '\n';
        else walk(c);
      }
    };
    walk(box);
    return out.replace(/\u00a0/g, ' ');
  }
  const fieldKey = (n, f) => `iv:${S.owner}:${n.id}:${f}`;
  function setProp(nodeId, field, value, merge) {
    edit((gg) => Inside.setField(gg, nodeId, field, value), merge === undefined ? `iv:${S.owner}:${nodeId}:${field}` : merge);
  }

  function editorFor(n, f, g, ctx) {
    const v = n.props ? n.props[f.name] : undefined;
    const input = (type, value, onChange) => {
      const i = h('input', 'in-in');
      i.type = type;
      if (type === 'checkbox') i.checked = value === true;
      else i.value = value == null ? '' : String(value);
      if (f.placeholder) i.placeholder = f.placeholder;
      i.spellcheck = false;
      i.addEventListener(type === 'checkbox' ? 'change' : 'input', () => onChange(type === 'checkbox' ? (i.checked || undefined) : i.value));
      return i;
    };
    switch (f.type) {
      case 'text': {
        const ed = h('div', 'in-edit mono');
        ed.contentEditable = 'true';
        ed.spellcheck = false;
        ed.dataset.ph = f.placeholder || '';
        fillPieces(ed, v, g, ctx);
        ed.addEventListener('input', () => setProp(n.id, f.name, readPieces(ed)));
        ed.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ed.blur(); } });
        ed.addEventListener('blur', () => setTimeout(() => { if (S && !S.el.nodes.contains(document.activeElement)) draw(); }, 0));
        return ed;
      }
      case 'value':
      case 'expr': {
        const whole = typeof v === 'string' && /^\{\{wire:[A-Za-z0-9_]+\}\}$/.test(v);
        if (whole) { const wrap = h('div', 'in-edit mono ro'); fillPieces(wrap, v, g, ctx); return wrap; }
        return input('text', v, (t) => setProp(n.id, f.name, t === '' ? undefined : t));
      }
      case 'object': {
        const wrap = h('div', 'in-edit mono ro obj');
        const o = v && typeof v === 'object' ? v : null;
        if (!o) { if (typeof v === 'string' && v) fillPieces(wrap, v, g, ctx); else wrap.append(h('span', 'faint', 'nothing yet: drop a wire here, or set it in Details')); }
        else for (const [key, t] of Object.entries(o)) {
          const line = h('div', 'kv');
          line.append(h('span', 'k', `${key}: `));
          fillPieces(line, typeof t === 'string' ? t : JSON.stringify(t), g, ctx);
          wrap.append(line);
        }
        return wrap;
      }
      case 'choice': {
        const s = h('select', 'in-in');
        for (const [val, label] of f.options || []) { const o = h('option', '', label); o.value = val; s.append(o); }
        s.value = v == null ? ((f.options || [])[0] || [''])[0] : String(v);
        s.addEventListener('change', () => setProp(n.id, f.name, s.value, null));
        return s;
      }
      case 'yesno': return input('checkbox', v, (t) => setProp(n.id, f.name, t, null));
      case 'number': return input('number', v, (t) => setProp(n.id, f.name, t === '' ? undefined : Number(t)));
      case 'part': {
        const s = h('select', 'in-in');
        const none = h('option', '', 'pick a part');
        none.value = '';
        s.append(none);
        for (const c of comps()) {
          if (!c || !c.id || (Array.isArray(f.parts) && f.parts.length && !f.parts.includes(c.type))) continue;
          const o = h('option', '', `${c.id} (${String(NAMES[c.type] || c.type).toLowerCase()})`);
          o.value = c.id;
          s.append(o);
        }
        if (v && ![...s.options].some((o) => o.value === v)) { const o = h('option', '', `${v} (gone)`); o.value = v; s.append(o); }
        s.value = v || '';
        s.addEventListener('change', () => setProp(n.id, f.name, s.value || undefined, null));
        return s;
      }
      case 'code': {
        const pre = h('pre', 'in-code');
        pre.textContent = String(v || '').split('\n').slice(0, 4).join('\n') || 'return input;';
        pre.title = 'Edit the code in Details';
        return pre;
      }
      case 'steps': return h('span', 'faint', `${Array.isArray(v) ? v.length : 0} steps, kept as they were written`);
      case 'color': return input('color', v || '#fff3b0', (t) => setProp(n.id, f.name, t));
      default: return input('text', v, (t) => setProp(n.id, f.name, t === '' ? undefined : t));
    }
  }

  // Where a wire starts, as the user reads it: "response › manager › login".
  function pathOf(from) {
    const bits = String(from[1]).replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
    if (from[0] === '@self') return [S.owner === Inside.PAGE ? 'page' : S.owner, ...bits.filter((b, i) => !(i === 0 && b === 'value'))];
    const n = nodeOf(from[0]);
    if (!n) return [from[0], ...bits];
    if (n.kind === 'ref') return [(n.props && n.props.target) || 'part', ...bits.filter((b, i) => !(i === 0 && b === 'value'))];
    if (n.kind === 'site') return ['site', ...bits];
    const name = Inside.answerName(state.page, S.owner, n.id);
    if (name) return [name, ...bits];
    return [Inside.titleOf(n), ...bits.filter((b) => b !== 'value')];
  }
  // The faint line under a text field: the text with its holes and values filled, as it would go out now.
  function becomesLine(n, f, ctx) {
    if (f.type !== 'text' || roleOf(n.kind) !== 'action') return null;
    const v = n.props && n.props[f.name];
    if (typeof v !== 'string' || !v.includes('{{')) return null;
    try {
      const t = Inside.fieldText(state.page, S.owner, n.id, f.name);
      return f.name === 'url' ? Banana._.fillUrl(t, ctx.scope) : Banana._.fill(t, ctx.scope);
    } catch (e) { return null; }
  }
  // A value node's answer, at its bottom right.
  function resultRow(n, g, ctx) {
    const r = h('div', 'in-out result');
    const v = valueOf([n.id, 'value'], ctx.scope);
    r.append(h('span', 'eq', '='), h('span', 'val mono', v === undefined ? '' : plain(v, 40)));
    r.append(dot(n.id, 'out', 'value', ctx.typeOf([n.id, 'value']), wiredOut(g, n.id, 'value')));
    return r;
  }
  // The rows on the right of a node: what it gives. A tested call lists its answer's fields.
  function outputRows(n, g, ctx, body) {
    let tested = ctx.last[n.id];
    if (n.kind === 'site') tested = ctx.scope.site;
    let rows = Inside.outputsOf(n, tested, state.page).filter((r) => !(r.event && r.name === 'done'));
    if (!rows.length) return;
    if (n.kind === 'request') {
      const top = h('div', 'in-answer');
      top.append(h('span', 'cap', 'Answer'), h('span', 'mono strong', Inside.answerName(state.page, S.owner, n.id)));
      const t = state.tests && state.tests.get(`inside:${S.owner}:${n.id}`);
      const res = ctx.last[n.id];
      if (res && res.status !== undefined) top.append(badge(res));
      else if (t && t.error) top.append(h('span', 'in-badge bad', 'failed'));
      body.append(top);
    }
    const showMore = S.more.has(n.id);
    let stack = [];
    let hiddenMore = 0;
    rows.forEach((r, i) => {
      const next = rows[i + 1];
      stack = stack.filter((s) => s.depth < r.depth);
      const folded = stack.some((s) => s.depth >= 1 && !S.open.has(`${n.id}:${s.name}`));
      const underMore = stack.some((s) => s.more);
      stack.push(r);
      const wired = wiredOut(g, n.id, r.name);
      if (folded && !wired) return;
      if ((r.more || underMore) && !showMore && !wired) { if (!underMore) hiddenMore++; return; }
      const row = h('div', `in-out${r.event ? ' ev' : ''}`);
      row.dataset.port = r.name;
      row.style.setProperty('--d', String(r.depth || 0));
      const kids = next && next.depth > r.depth;
      if (kids && r.depth >= 1) {
        const t = h('button', 'in-fold', S.open.has(`${n.id}:${r.name}`) ? '▾' : '▸');
        t.type = 'button';
        t.dataset.fold = r.name;
        row.append(t);
      }
      row.append(h('span', `k${r.event ? ' ev' : ''}`, r.label));
      let v = r.value;
      if (v === undefined && !r.event && (n.kind === 'ref' || n.kind === 'site')) v = valueOf([n.id, r.name], ctx.scope);
      const shown = kids && v && typeof v === 'object' ? (Array.isArray(v) ? `[ ${v.length} items ]` : `{ ${Object.keys(v).length} fields }`) : v === undefined ? '' : short(v, 40);
      row.append(h('span', 'v mono', shown));
      row.append(dot(n.id, 'out', r.name, r.event ? 'event' : ctx.typeOf([n.id, r.name]), wired));
      body.append(row);
    });
    if (hiddenMore || showMore) {
      const m = h('button', 'in-more', showMore ? '▾ fewer fields' : '▸ more fields');
      m.type = 'button';
      m.dataset.more = n.id;
      body.append(m);
    }
  }
  function badge(res) {
    const b = h('span', `in-badge${res.ok ? '' : ' bad'}`);
    b.append(h('i'), h('span', '', `${res.status} · ${res.ms == null ? '?' : res.ms} ms`));
    return b;
  }

  // The part itself, on the canvas's edges: what it gives on the left, what it takes on the right.
  function edgeEl(side, g, ctx) {
    const o = owner();
    const ports = Inside.selfPorts(o);
    const list = side === 'left' ? ports.gives : ports.takes;
    if (!list.length) return null;
    const e = h('div', `in-node in-edge ${side}`);
    e.dataset.node = '@self';
    e.dataset.side = side;
    const head = h('div', 'in-head');
    head.append(icon(S.owner === Inside.PAGE ? 'page' : PART_ICON[o.type] || 'page'), h('span', 'in-title', ports.title));
    e.append(head);
    for (const p of list) {
      const row = h('div', 'in-erow');
      row.dataset.port = p.name;
      if (side === 'left') {
        const v = p.type === 'event' ? undefined : valueOf(['@self', p.name], ctx.scope);
        row.append(h('span', 'v mono', v === undefined ? '' : plain(v, 18)), h('span', `k${p.type === 'event' ? ' ev' : ''}`, p.label));
        row.append(dot('@self', 'out', p.name, p.type === 'event' ? 'event' : ctx.typeOf(['@self', p.name]), wiredOut(g, '@self', p.name)));
      } else {
        const w = wiredIn(g, '@self', p.name)[0];
        row.append(dot('@self', 'in', p.name, w ? ctx.typeOf(w.from) : p.type, !!w), h('span', 'k', p.label));
      }
      e.append(row);
    }
    return e;
  }

  // ---------- drawing ----------
  function context() {
    const last = lastValues();
    const memo = new Map();
    return {
      last,
      scope: appScope(),
      typeOf: (src) => {
        const key = `${src[0]}|${src[1]}`;
        if (!memo.has(key)) { let t; try { t = Inside.typeOf(state.page, S.owner, src, last); } catch (e) { t = 'any'; } memo.set(key, WIRE[t] ? t : 'any'); }
        return memo.get(key);
      },
    };
  }

  // Draws the whole inside from state.page. A text box being typed in is kept as it is.
  function draw() {
    if (!S || !state.page) return;
    if (!owner()) { IV.close(); return; }
    const g = graph();
    const ctx = context();
    S.ctx = ctx;
    S.g = g;
    for (const id of [...S.sel]) if (!g.nodes.some((n) => n.id === id)) S.sel.delete(id);
    if (S.wire && !g.wires.some((w) => w.id === S.wire)) S.wire = null;
    const layer = S.el.nodes;
    const focus = typing() && layer.contains(document.activeElement) ? document.activeElement.closest('.in-node') : null;
    const keep = focus && g.nodes.some((n) => n.id === focus.dataset.node) ? focus : null;
    for (const c of [...layer.children]) if (c !== keep) c.remove();
    S.nodeEls = new Map();
    for (const n of g.nodes) {
      if (keep && keep.dataset.node === n.id) { S.nodeEls.set(n.id, keep); keep.classList.toggle('is-selected', S.sel.has(n.id)); continue; }
      const e = nodeEl(n, g, ctx);
      layer.append(e);
      S.nodeEls.set(n.id, e);
    }
    S.edges = {};
    for (const side of ['left', 'right']) {
      const e = edgeEl(side, g, ctx);
      if (e) { layer.append(e); S.edges[side] = e; }
    }
    drawCrumbs();
    measure();
    placeEdges();
    drawWires();
  }

  // Where every dot sits, relative to its node (world pixels, unaffected by the zoom).
  function offsetIn(el, root) {
    let x = 0, y = 0;
    while (el && el !== root) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
    return { x, y };
  }
  function measure() {
    S.ports = new Map();
    S.boxes = [];
    const one = (holder, nodeId) => {
      for (const d of holder.querySelectorAll('.in-dot')) {
        if (!d.offsetParent) continue;
        const o = offsetIn(d, holder);
        S.ports.set(`${nodeId}|${d.dataset.dir}|${d.dataset.port}`, { el: d, node: nodeId, dx: o.x + d.offsetWidth / 2, dy: o.y + d.offsetHeight / 2 });
      }
      for (const b of holder.querySelectorAll('.in-box.drop')) {
        if (!b.offsetParent) continue;
        const o = offsetIn(b, holder);
        S.boxes.push({ el: b, node: nodeId, field: b.dataset.field, dx: o.x, dy: o.y, w: b.offsetWidth, h: b.offsetHeight });
      }
    };
    for (const [id, e] of S.nodeEls) one(e, id);
    for (const e of Object.values(S.edges)) one(e, '@self');
  }
  // The top-left corner of a node (or of an edge box) in world pixels.
  function originOf(nodeId, side) {
    if (nodeId === '@self') {
      const e = S.edges[side === 'out' ? 'left' : 'right'];
      return e ? { x: e._x || 0, y: e._y || 0 } : null;
    }
    const n = S.g.nodes.find((x) => x.id === nodeId);
    if (!n) return null;
    const live = S.moving && S.moving.get(nodeId);
    return live || { x: n.x, y: n.y };
  }
  // A dot's place in world pixels. A wire to a row that is folded away goes to its nearest shown parent.
  function portAt(nodeId, side, name) {
    const o = originOf(nodeId, side);
    if (!o) return null;
    let p = S.ports.get(`${nodeId}|${side}|${name}`);
    let n = String(name);
    while (!p && /[.[]/.test(n)) {
      n = n.replace(/(\.[^.[\]]+|\[\d+\]|\["[^"]*"\])$/, '');
      p = S.ports.get(`${nodeId}|${side}|${n}`);
    }
    if (!p && nodeId !== '@self') {
      const e = S.nodeEls.get(nodeId);
      p = { dx: side === 'out' ? (e ? e.offsetWidth : 200) : 0, dy: 17 };
    }
    return p ? { x: o.x + p.dx, y: o.y + p.dy } : null;
  }

  // The part's own boxes stay flush with the canvas's left and right edges.
  function placeEdges() {
    const v = S.view;
    const vw = S.el.view.clientWidth;
    const at = (graph().view && graph().view.selfAt) || {};
    for (const [side, e] of Object.entries(S.edges)) {
      const x = side === 'left' ? -v.x / v.z : (vw - v.x) / v.z - e.offsetWidth;
      const y = Number.isFinite(at[side]) ? at[side] : 80;
      e._x = x;
      e._y = y;
      e.style.left = `${x}px`;
      e.style.top = `${y}px`;
    }
  }
  function applyView() {
    const v = S.view;
    S.el.world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    const g = 24 * v.z;
    S.el.view.style.backgroundSize = `${g}px ${g}px`;
    S.el.view.style.backgroundPosition = `${v.x}px ${v.y}px`;
    if (S.zoomLabel) S.zoomLabel.textContent = `${Math.round(v.z * 100)}%`;
    placeEdges();
    for (const [, w] of S.wireEls || []) if (w.from[0] === '@self' || w.to[0] === '@self') pathWire(w);
  }

  // ---------- wires ----------
  // Smooth curves that leave and arrive level; a short, nearly level one is a gentle S.
  function curve(x1, y1, x2, y2) {
    const dx = Math.max(Math.abs(x2 - x1) * 0.5, Math.min(42, Math.abs(y2 - y1) * 0.6 + 10), x2 < x1 ? 60 : 0);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  function drawWires() {
    const svg = S.el.svg;
    svg.textContent = '';
    S.wireEls = new Map();
    for (const w of S.g.wires) {
      const type = w.to[1] === 'run' || S.ctx.typeOf(w.from) === 'event' ? 'event' : S.ctx.typeOf(w.from);
      const on = S.wire === w.id ? ' is-selected' : '';
      const gEl = sv('g', { class: `in-wg t-${type}${on}` });
      const glow = sv('path', { class: 'in-glow' });
      const line = sv('path', { class: `in-wire t-${type}${on}`, 'data-wire': w.id, 'data-type': type, 'data-from': w.from[0], 'data-to': w.to[0] });
      const hit = sv('path', { class: 'in-hit' });
      hit.dataset.wire = w.id;
      gEl.append(glow, line);
      let beads = null;
      if (type === 'list') { beads = sv('path', { class: 'in-beads' }); gEl.append(beads); }
      gEl.append(hit);
      svg.append(gEl);
      const rec = { id: w.id, from: w.from, to: w.to, g: gEl, line, paths: [glow, line, hit, beads].filter(Boolean), type };
      S.wireEls.set(w.id, rec);
      pathWire(rec);
    }
    if (S.liveWire) svg.append(S.liveWire);
  }
  function pathWire(rec) {
    const a = portAt(rec.from[0], 'out', rec.from[1]);
    const b = portAt(rec.to[0], 'in', rec.to[1]);
    if (!a || !b) { rec.g.style.display = 'none'; return; }
    rec.g.style.display = '';
    const d = curve(a.x, a.y, b.x, b.y);
    for (const p of rec.paths) p.setAttribute('d', d);
  }
  const wiresOf = (ids) => [...(S.wireEls || new Map()).values()].filter((w) => ids.has(w.from[0]) || ids.has(w.to[0]));
  function selectWire(id) {
    S.wire = id;
    if (id) S.sel.clear();
    for (const e of S.nodeEls.values()) e.classList.toggle('is-selected', S.sel.has(e.dataset.node));
    for (const [wid, w] of S.wireEls) { w.g.classList.toggle('is-selected', wid === id); w.line.classList.toggle('is-selected', wid === id); }
    emitSelect();
  }
  function selectNode(id, add) {
    if (!add) S.sel.clear();
    if (id) { if (add && S.sel.has(id)) S.sel.delete(id); else S.sel.add(id); }
    S.wire = null;
    for (const e of S.nodeEls.values()) e.classList.toggle('is-selected', S.sel.has(e.dataset.node));
    for (const w of S.wireEls.values()) { w.g.classList.remove('is-selected'); w.line.classList.remove('is-selected'); }
    emitSelect();
  }

  // ---------- adding ----------
  function freeSpot() {
    const v = S.view;
    const r = S.el.view.getBoundingClientRect();
    let x = (r.width * 0.45 - v.x) / v.z;
    const y = (r.height * 0.3 - v.y) / v.z;
    // Never on top of a component that is there: to the right of it, by its real size on screen.
    const W = 280, H = 120, GAP = 90; // room for the "done" and "run" words between two
    const taken = graph().nodes.map((n) => { const e = S.nodeEls && S.nodeEls.get(n.id); return { x: n.x, y: n.y, w: e ? e.offsetWidth : W, h: e ? e.offsetHeight : H }; });
    for (let tries = 0; tries < 60; tries++) {
      const hit = taken.find((b) => x < b.x + b.w + GAP && x + W + GAP > b.x && y < b.y + b.h + GAP && y + H + GAP > b.y);
      if (!hit) break;
      x = hit.x + hit.w + GAP;
    }
    return { x, y };
  }
  function addAt(kind, at, after) {
    const p = at || freeSpot();
    let id = null;
    const ok = edit((g) => {
      let next = Inside.addNode(g, kind, { x: p.x, y: p.y });
      id = next.nodes[next.nodes.length - 1].id;
      if (after) next = after(next, id);
      return next;
    });
    if (!ok) return null;
    selectNode(id);
    // One added from the list is shown whole: the canvas moves over when it landed past its right side.
    const e = !at && S.nodeEls ? S.nodeEls.get(id) : null;
    if (e) {
      const over = e.getBoundingClientRect().right + 200 - S.el.view.getBoundingClientRect().right;
      if (over > 0) { S.view.x -= over; applyView(); }
    }
    emit('inside:node-added', { node: id });
    return id;
  }
  // Removes holes from copied texts, so a copy has no holes that no wire fills.
  const unwire = (v) => (typeof v === 'string' ? v.replace(/\{\{wire:[A-Za-z0-9_]+\}\}/g, '')
    : Array.isArray(v) ? v.map(unwire) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unwire(x)])) : v);
  function duplicate() {
    const ids = [...S.sel];
    if (!ids.length) return;
    const made = [];
    edit((g) => {
      let next = g;
      for (const id of ids) {
        const n = g.nodes.find((x) => x.id === id);
        if (!n) continue;
        next = Inside.addNode(next, n.kind, { x: n.x + 32, y: n.y + 32, props: unwire(n.props || {}) });
        made.push(next.nodes[next.nodes.length - 1].id);
      }
      return next;
    });
    S.sel = new Set(made);
    draw();
  }
  function removeSelected() {
    if (S.wire) {
      const id = S.wire;
      S.wire = null;
      if (edit((g) => Inside.disconnect(g, id))) { emit('inside:wire-removed', { wire: id }); tell('Wire removed'); }
      return;
    }
    const ids = [...S.sel];
    if (!ids.length) return;
    S.sel.clear();
    edit((g) => ids.reduce((acc, id) => Inside.removeNode(acc, id), g));
  }

  // ---------- pointer and keys ----------
  const toWorld = (cx, cy) => {
    const r = S.el.view.getBoundingClientRect();
    return { x: (cx - r.left - S.view.x) / S.view.z, y: (cy - r.top - S.view.y) / S.view.z };
  };
  const toScreen = (wx, wy) => {
    const r = S.el.view.getBoundingClientRect();
    return { x: r.left + S.view.x + wx * S.view.z, y: r.top + S.view.y + wy * S.view.z };
  };
  function wireUp() {
    const v = S.el.view;
    v.addEventListener('pointerdown', canvasDown);
    v.addEventListener('wheel', wheel, { passive: false });
    v.addEventListener('scroll', () => { if (v.scrollLeft || v.scrollTop) { v.scrollLeft = 0; v.scrollTop = 0; } });
    v.addEventListener('pointermove', hoverMove);
    v.addEventListener('pointerleave', () => { S.el.pill.hidden = true; });
    S.el.nodes.addEventListener('click', nodeClick);
    S.el.nodes.addEventListener('dblclick', nodeDblClick);
    S.onMove = (ev) => dragMove(ev);
    S.onUp = (ev) => dragUp(ev);
    S.onKey = (ev) => key(ev);
    S.onResize = () => { if (S) { placeEdges(); for (const w of S.wireEls.values()) pathWire(w); } };
    window.addEventListener('pointermove', S.onMove);
    window.addEventListener('pointerup', S.onUp);
    window.addEventListener('keydown', S.onKey, true);
    window.addEventListener('resize', S.onResize);
  }
  function unwireAll() {
    window.removeEventListener('pointermove', S.onMove);
    window.removeEventListener('pointerup', S.onUp);
    window.removeEventListener('keydown', S.onKey, true);
    window.removeEventListener('resize', S.onResize);
  }
  const isField = (t) => !!t.closest('input, select, textarea, button, [contenteditable="true"], .in-fold, .in-more');

  function canvasDown(ev) {
    if (ev.button !== 0 || S.drag) return;
    const t = ev.target;
    if (t.closest('.in-quick, .in-corner, .in-top, .in-msg')) return;
    const q = S.el.root.querySelector('.in-quick');
    if (q) q.remove();
    S.el.pill.hidden = true;
    const d = t.closest('.in-dot');
    if (d && d.dataset.dir === 'out') { ev.preventDefault(); startWire([d.dataset.node, d.dataset.port], ev); return; }
    if (d && d.dataset.dir === 'in') {
      const w = S.g.wires.filter((x) => x.to[0] === d.dataset.node && x.to[1] === d.dataset.port).pop();
      if (w) { ev.preventDefault(); startWire(w.from, ev, w); }
      return;
    }
    const hit = t.closest('.in-hit');
    if (hit) { ev.preventDefault(); selectWire(hit.dataset.wire); return; }
    const node = t.closest('.in-node');
    if (node && node.dataset.node === '@self') {
      if (t.closest('.in-head')) { ev.preventDefault(); S.drag = { type: 'edge', side: node.dataset.side, el: node, start: ev, y0: node._y, moved: false }; }
      return;
    }
    if (node) {
      const id = node.dataset.node;
      if (isField(t)) { if (!S.sel.has(id)) selectNode(id); return; }
      ev.preventDefault();
      if (ev.shiftKey) { selectNode(id, true); return; }
      if (!S.sel.has(id)) selectNode(id);
      if (t.closest('.in-head')) {
        const start = new Map([...S.sel].map((x) => { const n = S.g.nodes.find((k) => k.id === x); return [x, { x: n.x, y: n.y }]; }));
        S.drag = { type: 'move', start, ev0: ev, moved: false };
        S.moving = new Map([...start].map(([k, p]) => [k, { ...p }]));
      }
      S.el.view.focus({ preventScroll: true });
      return;
    }
    // Empty canvas: pan, and a click without moving clears the selection.
    ev.preventDefault();
    S.el.view.focus({ preventScroll: true });
    S.drag = { type: 'pan', x0: ev.clientX, y0: ev.clientY, vx: S.view.x, vy: S.view.y, moved: false };
    S.el.view.classList.add('panning');
  }

  // Dragging a wire from an output. "lifted" is a wire picked up by its end (it goes where it is dropped, or away).
  function startWire(from, ev, lifted) {
    const g = S.g;
    const o = owner();
    const allowed = new Map();
    for (const [k, p] of S.ports) {
      if (!k.includes('|in|')) continue;
      const to = [p.node, k.split('|')[2]];
      allowed.set(`${to[0]}|${to[1]}`, lifted && to[0] === lifted.to[0] && to[1] === lifted.to[1] ? { ok: true } : Inside.canConnect(g, from, to, o));
    }
    for (const b of S.boxes) if (!allowed.has(`${b.node}|${b.field}`)) allowed.set(`${b.node}|${b.field}`, Inside.canConnect(g, from, [b.node, b.field], o));
    for (const [k, p] of S.ports) if (k.includes('|in|')) p.el.classList.add(allowed.get(`${p.node}|${k.split('|')[2]}`).ok ? 'can' : 'cant');
    for (const b of S.boxes) b.el.classList.add(allowed.get(`${b.node}|${b.field}`).ok ? 'can' : 'cant');
    const type = S.ctx.typeOf(from);
    const live = sv('path', { class: `in-wire is-live t-${type}`, 'data-type': type, 'data-from': from[0] });
    S.liveWire = live;
    S.el.svg.append(live);
    if (lifted) { const rec = S.wireEls.get(lifted.id); if (rec) rec.g.style.display = 'none'; }
    S.el.root.classList.add('wiring');
    S.drag = { type: 'wire', from, allowed, lifted, target: null, start: portAt(from[0], 'out', from[1]) };
    dragMove(ev);
  }

  // The input nearest the pointer (a dot, or a field's box) within SNAP screen pixels.
  function findTarget(w) {
    const lim = SNAP / S.view.z;
    let best = null;
    for (const [k, p] of S.ports) {
      if (!k.includes('|in|')) continue;
      const pos = portAt(p.node, 'in', k.split('|')[2]);
      if (!pos) continue;
      const dist = Math.hypot(pos.x - w.x, pos.y - w.y);
      if (dist <= lim && (!best || dist < best.dist)) best = { dist, node: p.node, port: k.split('|')[2], pos, el: p.el };
    }
    for (const b of S.boxes) {
      const o = originOf(b.node, 'in');
      if (!o) continue;
      const x0 = o.x + b.dx, y0 = o.y + b.dy;
      const dx = Math.max(x0 - w.x, 0, w.x - (x0 + b.w)), dy = Math.max(y0 - w.y, 0, w.y - (y0 + b.h));
      const dist = Math.hypot(dx, dy);
      // A box wins over a dot when the pointer is right on it.
      if (dist <= lim && (!best || dist < best.dist || (dist === 0 && best.box !== true))) {
        best = { dist: dist === 0 ? -1 : dist, node: b.node, port: b.field, pos: portAt(b.node, 'in', b.field) || { x: x0, y: y0 + b.h / 2 }, el: b.el, box: true };
      }
    }
    return best;
  }
  function dragMove(ev) {
    const d = S && S.drag;
    if (!d) return;
    if (d.type === 'pan') {
      const dx = ev.clientX - d.x0, dy = ev.clientY - d.y0;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      S.view.x = d.vx + dx;
      S.view.y = d.vy + dy;
      applyView();
      return;
    }
    if (d.type === 'move') {
      const dx = (ev.clientX - d.ev0.clientX) / S.view.z, dy = (ev.clientY - d.ev0.clientY) / S.view.z;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
      if (!d.moved) return;
      for (const [id, p] of d.start) {
        const at = { x: Math.round(p.x + dx), y: Math.round(p.y + dy) };
        S.moving.set(id, at);
        const e = S.nodeEls.get(id);
        if (e) { e.style.left = `${at.x}px`; e.style.top = `${at.y}px`; }
      }
      for (const w of wiresOf(new Set(d.start.keys()))) pathWire(w);
      return;
    }
    if (d.type === 'edge') {
      const dy = (ev.clientY - d.start.clientY) / S.view.z;
      if (Math.abs(dy) > 2) d.moved = true;
      d.y = Math.round(d.y0 + dy);
      d.el._y = d.y;
      d.el.style.top = `${d.y}px`;
      for (const w of S.wireEls.values()) if (w.from[0] === '@self' || w.to[0] === '@self') pathWire(w);
      return;
    }
    if (d.type === 'palette') {
      d.ghost.style.left = `${ev.clientX + 8}px`;
      d.ghost.style.top = `${ev.clientY + 8}px`;
      d.ghost.hidden = false;
      return;
    }
    if (d.type === 'wire') {
      const w = toWorld(ev.clientX, ev.clientY);
      const t = findTarget(w);
      const ok = t && d.allowed.get(`${t.node}|${t.port}`);
      const caught = t && ok && ok.ok ? t : null;
      if ((caught && caught.el) !== (d.target && d.target.el)) {
        if (d.target) d.target.el.classList.remove('hot');
        if (caught) caught.el.classList.add('hot');
        const sp = caught ? toScreen(caught.pos.x, caught.pos.y) : { x: ev.clientX, y: ev.clientY };
        emit('inside:snap', { on: !!caught, x: sp.x, y: sp.y, wx: caught ? caught.pos.x : w.x, wy: caught ? caught.pos.y : w.y });
      }
      d.target = caught;
      d.near = t && !caught ? t : null;
      d.ev = ev;
      const end = caught ? caught.pos : w;
      if (d.start) S.liveWire.setAttribute('d', curve(d.start.x, d.start.y, end.x, end.y));
    }
  }

  // Where in a text field's text the pointer is (an index into the field's text), or its end.
  function caretAt(box, nodeId, field, cx, cy) {
    const n = nodeOf(nodeId);
    const text = n && typeof n.props[field] === 'string' ? n.props[field] : '';
    const ed = box.querySelector('.in-edit');
    let r = null;
    try { r = document.caretRangeFromPoint ? document.caretRangeFromPoint(cx, cy) : null; } catch (e) { r = null; }
    if (!ed || !r || !ed.contains(r.startContainer)) return text.length;
    let at = 0;
    let found = null;
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (found !== null) return;
        if (c === r.startContainer) { found = at + (c.nodeType === 3 ? r.startOffset : 0); return; }
        if (c.nodeType === 3) at += c.nodeValue.length;
        else if (c.dataset && c.dataset.hole) at += `{{wire:${c.dataset.hole}}}`.length;
        else walk(c);
      }
    };
    if (r.startContainer === ed) {
      [...ed.childNodes].slice(0, r.startOffset).forEach((c) => { at += c.nodeType === 3 ? c.nodeValue.length : c.dataset && c.dataset.hole ? `{{wire:${c.dataset.hole}}}`.length : c.textContent.length; });
      return Math.min(at, text.length);
    }
    walk(ed);
    return Math.min(found === null ? text.length : found, text.length);
  }
  // Wires "from" into a dot or box: at the caret in a text, under a name in a field of named texts.
  function connectTo(from, t, ev, lifted) {
    const to = [t.node, t.port];
    const n = t.node === '@self' ? null : nodeOf(t.node);
    const f = n ? Inside.fieldsOf(n.kind).find((x) => x.name === t.port) : null;
    const opts = { owner: owner() };
    if (f && f.type === 'text') opts.at = t.box ? caretAt(t.el, t.node, t.port, ev.clientX, ev.clientY) : (typeof n.props[t.port] === 'string' ? n.props[t.port].length : 0);
    if (f && f.type === 'object') opts.key = pathOf(from).slice(-1)[0].replace(/[^\w-]/g, '') || 'value';
    if (lifted && lifted.to[0] === to[0] && lifted.to[1] === to[1]) { draw(); return; }
    let made = null;
    const ok = edit((g) => {
      const base = lifted ? Inside.disconnect(g, lifted.id) : g;
      const next = Inside.connect(base, from, to, opts);
      made = next.wires[next.wires.length - 1].id;
      return next;
    });
    if (ok) emit('inside:wire-added', { wire: made });
  }
  function dragUp(ev) {
    const d = S && S.drag;
    if (!d) return;
    S.drag = null;
    S.el.view.classList.remove('panning');
    if (d.type === 'pan') { if (!d.moved) { S.sel.clear(); selectWire(null); } saveView(); return; }
    if (d.type === 'move') {
      const moved = S.moving;
      S.moving = null;
      if (!d.moved) return;
      edit((g) => [...moved].reduce((acc, [id, p]) => Inside.moveNode(acc, id, p.x, p.y), g), `move:${S.owner}:${++S.seq}`);
      return;
    }
    if (d.type === 'edge') {
      if (!d.moved) return;
      edit((g) => ({ ...g, view: { ...(g.view || {}), selfAt: { ...((g.view && g.view.selfAt) || {}), [d.side]: d.y } } }), `edge:${S.owner}:${++S.seq}`);
      return;
    }
    if (d.type === 'palette') {
      d.ghost.remove();
      const r = S.el.view.getBoundingClientRect();
      if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
        const w = toWorld(ev.clientX, ev.clientY);
        addAt(d.kind, { x: w.x - 20, y: w.y - 16 });
      }
      return;
    }
    if (d.type === 'wire') {
      for (const e of S.el.root.querySelectorAll('.can, .cant, .hot')) e.classList.remove('can', 'cant', 'hot');
      S.el.root.classList.remove('wiring');
      if (S.liveWire) S.liveWire.remove();
      S.liveWire = null;
      if (d.target) { emit('inside:snap', { on: false, x: ev.clientX, y: ev.clientY }); connectTo(d.from, d.target, ev, d.lifted); return; }
      if (d.near) {
        const why = (d.allowed.get(`${d.near.node}|${d.near.port}`) || {}).why || "These two can't be wired.";
        emit('inside:refused', { text: why });
        tell(why, true);
        draw();
        return;
      }
      if (d.lifted) {
        const id = d.lifted.id;
        if (edit((g) => Inside.disconnect(g, id))) emit('inside:wire-removed', { wire: id });
        return;
      }
      quickAdd(d.from, ev);
    }
  }

  // Quick add: a wire dropped on empty canvas asks what to add there, and wires it to its first fitting input.
  function quickAdd(from, ev) {
    const old = S.el.root.querySelector('.in-quick');
    if (old) old.remove();
    const event = S.ctx.typeOf(from) === 'event';
    const kinds = Object.values(Inside.catalog.kinds).filter((k) => (event ? k.role === 'action'
      : Inside.inputsOf({ id: 'x', kind: k.kind, props: {} }).some((i) => !i.event)));
    const r = S.el.view.getBoundingClientRect();
    const at = toWorld(ev.clientX, ev.clientY);
    const box = h('div', 'in-quick');
    box.style.left = `${Math.min(ev.clientX - r.left, r.width - 260)}px`;
    box.style.top = `${Math.min(ev.clientY - r.top, r.height - 300)}px`;
    const input = h('input');
    input.placeholder = event ? 'What happens then?' : 'Where does this value go?';
    input.spellcheck = false;
    const list = h('div', 'list');
    box.append(input, list);
    S.el.view.append(box);
    let shown = [];
    let on = 0;
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      shown = kinds.filter((k) => !q || k.title.toLowerCase().includes(q) || k.kind.includes(q)).slice(0, 40);
      on = Math.min(on, Math.max(0, shown.length - 1));
      list.textContent = '';
      if (!shown.length) list.append(h('div', 'none', 'Nothing by that name'));
      shown.forEach((k, i) => {
        const it = h('div', `it${i === on ? ' on' : ''}`);
        it.dataset.kind = k.kind;
        it.style.setProperty('--g', GROUP[k.group] || C.muted);
        it.append(icon(KIND_ICON[k.kind], '', k.kind === 'ref' ? -45 : 0), h('span', '', k.title), h('span', 'grp', k.group));
        it.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); on = i; pick(); });
        list.append(it);
      });
      const cur = list.children[on];
      if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    };
    const close = () => box.remove();
    const pick = () => {
      const k = shown[on];
      if (!k) return;
      close();
      let made = null;
      addAt(k.kind, { x: at.x + 30, y: at.y - 50 }, (g, id) => {
        const n = g.nodes.find((x) => x.id === id);
        for (const inp of Inside.inputsOf(n)) {
          if (!Inside.canConnect(g, from, [id, inp.name], owner()).ok) continue;
          const opts = { owner: owner() };
          if (inp.field === 'text') opts.at = typeof n.props[inp.name] === 'string' ? n.props[inp.name].length : 0;
          if (inp.field === 'object') opts.key = pathOf(from).slice(-1)[0].replace(/[^\w-]/g, '') || 'value';
          const next = Inside.connect(g, from, [id, inp.name], opts);
          made = next.wires[next.wires.length - 1].id;
          return next;
        }
        return g;
      });
      if (made) emit('inside:wire-added', { wire: made });
    };
    input.addEventListener('input', () => { on = 0; paint(); });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'ArrowDown') { e.preventDefault(); on = Math.min(on + 1, shown.length - 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); on = Math.max(on - 1, 0); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); pick(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); S.el.view.focus({ preventScroll: true }); }
    });
    input.addEventListener('blur', () => setTimeout(() => { if (box.isConnected && !box.contains(document.activeElement)) close(); }, 150));
    paint();
    input.focus();
  }

  function paletteDown(ev) {
    const row = ev.target.closest('.in-pitem');
    if (!row || ev.button !== 0) return;
    ev.preventDefault();
    const ghost = h('div', 'in-ghost', Inside.kindOf(row.dataset.kind).title);
    ghost.hidden = true;
    S.el.root.append(ghost);
    S.drag = { type: 'palette', kind: row.dataset.kind, ghost };
  }

  // Wheel or trackpad: pan. With the command key (or a pinch, which comes as one): zoom around the pointer.
  function wheel(ev) {
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) {
      const k = Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.01));
      zoomTo(S.view.z * k, ev.clientX, ev.clientY);
    } else {
      S.view.x -= ev.deltaX;
      S.view.y -= ev.deltaY;
      applyView();
    }
    saveViewSoon();
  }
  function zoomTo(z, cx, cy) {
    const r = S.el.view.getBoundingClientRect();
    if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const nz = Math.min(ZMAX, Math.max(ZMIN, z));
    const w = toWorld(cx, cy);
    S.view.z = nz;
    S.view.x = cx - r.left - w.x * nz;
    S.view.y = cy - r.top - w.y * nz;
    zoomTier();
    applyView();
    saveViewSoon();
  }
  // Names never shrink below 11 px on screen: small labels go first, then fields fold into the title.
  function zoomTier() {
    const z = S.view.z;
    const root = S.el.root;
    root.style.setProperty('--z', String(z));
    const tier = z < 0.92 ? 2 : z < 1 ? 1 : 0;
    root.classList.toggle('z-small', tier >= 1);
    root.classList.toggle('z-fold', tier >= 2);
    cancelAnimationFrame(S.tierFrame);
    S.tierFrame = requestAnimationFrame(() => { if (!S) return; measure(); placeEdges(); for (const w of S.wireEls.values()) pathWire(w); });
  }
  function fit() {
    const g = S.g;
    const r = S.el.view.getBoundingClientRect();
    if (!g.nodes.length) { S.view = { x: 0, y: 0, z: 1 }; zoomTier(); applyView(); saveView(); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of g.nodes) {
      const e = S.nodeEls.get(n.id);
      x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x + (e ? e.offsetWidth : 240)); y1 = Math.max(y1, n.y + (e ? e.offsetHeight : 120));
    }
    const pad = EDGE_W + 40;
    const z = Math.min(ZMAX, Math.max(ZMIN, Math.min((r.width - pad * 2) / (x1 - x0), (r.height - 120) / (y1 - y0), 1.2)));
    S.view = { z, x: (r.width - (x1 - x0) * z) / 2 - x0 * z, y: (r.height - (y1 - y0) * z) / 2 - y0 * z };
    zoomTier();
    applyView();
    saveView();
  }
  function saveView() {
    try { localStorage.setItem(viewKey(), JSON.stringify(S.view)); } catch (e) { /* storage full or off */ }
  }
  function saveViewSoon() { clearTimeout(S.viewTimer); S.viewTimer = setTimeout(() => { if (S) saveView(); }, 300); }
  function loadView() {
    try {
      const v = JSON.parse(localStorage.getItem(viewKey()) || 'null');
      if (v && [v.x, v.y, v.z].every(Number.isFinite)) return { x: v.x, y: v.y, z: Math.min(ZMAX, Math.max(ZMIN, v.z)) };
    } catch (e) { /* not saved */ }
    return null;
  }
  function zoomControl() {
    const c = S.el.corner;
    c.textContent = '';
    const b = (text, title, fn) => { const x = h('button', '', text); x.type = 'button'; x.title = title; x.addEventListener('click', fn); return x; };
    S.zoomLabel = b('100%', 'Back to 100%', () => zoomTo(1));
    S.zoomLabel.classList.add('pct');
    c.append(b('−', 'Zoom out', () => zoomTo(S.view.z / 1.2)), S.zoomLabel, b('+', 'Zoom in', () => zoomTo(S.view.z * 1.2)), b('Fit', 'Show every component', fit));
  }

  // Over a wire: a pill near the pointer with where it starts, what it holds now, and where it goes.
  function hoverMove(ev) {
    if (S.drag) return;
    const hit = ev.target.closest && ev.target.closest('.in-hit');
    const p = S.el.pill;
    if (!hit) { p.hidden = true; return; }
    const w = S.g.wires.find((x) => x.id === hit.dataset.wire);
    if (!w) { p.hidden = true; return; }
    const r = S.el.view.getBoundingClientRect();
    p.textContent = '';
    const type = S.ctx.typeOf(w.from);
    p.className = `in-pill t-${type}`;
    p.append(h('span', 'src mono', pathOf(w.from).join(' › ')));
    const v = valueOf(w.from, S.ctx.scope);
    if (v !== undefined) p.append(h('span', 'val mono', short(v, 40)));
    const n = w.to[0] === '@self' ? null : nodeOf(w.to[0]);
    let where;
    if (!n) where = `${Inside.selfPorts(owner()).title} · ${(Inside.selfPorts(owner()).takes.find((t) => t.name === w.to[1]) || { label: w.to[1] }).label}`;
    else where = `${Inside.titleOf(n)} · ${w.to[1] === 'run' ? 'run' : (Inside.fieldsOf(n.kind).find((f) => f.name === w.to[1]) || { label: w.to[1] }).label}`;
    p.append(h('span', 'to', `→ ${where}`));
    p.style.left = `${ev.clientX - r.left + 14}px`;
    p.style.top = `${ev.clientY - r.top + 16}px`;
    p.hidden = false;
  }

  function nodeClick(ev) {
    const t = ev.target;
    const node = t.closest('.in-node');
    if (!node) return;
    const id = node.dataset.node;
    const pinBtn = t.closest('.in-pinbtn');
    if (pinBtn) {
      const field = pinBtn.dataset.pin;
      const pinned = (S.g.pins || []).some((p) => p.node === id && p.field === field);
      if (edit((g) => (pinned ? Inside.unpin(g, id, field) : Inside.pin(g, id, field)))) tell(pinned ? 'Unpinned' : 'Pinned: it shows on the outside, under Pinned');
      return;
    }
    const fold = t.closest('.in-fold');
    if (fold) {
      const k = `${id}:${fold.dataset.fold}`;
      if (S.open.has(k)) S.open.delete(k); else S.open.add(k);
      draw();
      return;
    }
    const more = t.closest('.in-more');
    if (more) { if (S.more.has(id)) S.more.delete(id); else S.more.add(id); draw(); return; }
    const noteTab = t.closest('.in-note');
    if (noteTab) editNote(id, noteTab);
  }
  // Double-click a pin's name to rename it.
  function nodeDblClick(ev) {
    const name = ev.target.closest('.in-pinname');
    if (!name) return;
    ev.stopPropagation();
    const box = name.closest('.in-box');
    const nodeId = box.dataset.node, field = box.dataset.field;
    const i = h('input', 'in-in in-pinedit');
    i.value = name.textContent;
    name.replaceWith(i);
    i.focus();
    i.select();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      const v = i.value.trim();
      i.remove(); // first, so that the redraw below draws this node again
      if (keep && v && v !== name.textContent) edit((g) => Inside.renamePin(g, nodeId, field, v));
      else draw();
    };
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    i.addEventListener('blur', () => finish(true));
  }
  // A node's note: a small sand-colored tab. Click to edit; an empty note goes away.
  function editNote(nodeId, tab) {
    const n = nodeOf(nodeId);
    const i = h('input', 'in-in in-noteedit');
    i.value = (n && n.props && n.props.note) || '';
    i.placeholder = 'What is this for?';
    tab.replaceWith(i);
    i.focus();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      const v = i.value.trim();
      i.remove(); // first, so that the redraw below draws this node again
      if (keep) edit((g) => Inside.setField(g, nodeId, 'note', v || undefined));
      else draw();
    };
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    i.addEventListener('blur', () => finish(true));
  }

  const typing = () => {
    const a = document.activeElement;
    return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
  };
  // Keys while inside. They are caught before the builder's own, which act on the outside.
  function key(ev) {
    if (!S) return;
    const mod = ev.metaKey || ev.ctrlKey;
    const menuOpen = S.el.root.querySelector('.in-quick');
    if (typing()) {
      // Esc leaves the text box (the palette's search clears itself first).
      if (ev.key === 'Escape' && !menuOpen && S.el.root.contains(document.activeElement) && document.activeElement !== S.el.search) { ev.stopImmediatePropagation(); document.activeElement.blur(); }
      return;
    }
    if (mod && ev.key.toLowerCase() === 'z') { setTimeout(() => { if (S) draw(); }, 0); return; } // the builder undoes
    if (ev.key === 'Escape') {
      ev.stopImmediatePropagation();
      if (menuOpen) { menuOpen.remove(); return; }
      if (S.drag) return;
      IV.close();
      return;
    }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); ev.stopImmediatePropagation(); removeSelected(); return; }
    if (mod && ev.key.toLowerCase() === 'd') { ev.preventDefault(); ev.stopImmediatePropagation(); duplicate(); return; }
    if (mod && ev.key === '0') { ev.preventDefault(); ev.stopImmediatePropagation(); fit(); return; }
    if (/^Arrow/.test(ev.key)) ev.stopImmediatePropagation(); // arrows would move a part outside
  }

  function emit(name, detail) {
    const root = document.getElementById('inside');
    if (root) root.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  }
  function emitSelect() { emit('inside:select', { nodes: [...S.sel], wire: S.wire || null }); }

  // ---------- Run: live values, and nodes lit as their steps run ----------
  const seen = new WeakSet();
  function stepRan(ev) {
    if (!S || !ev || !ev.step || seen.has(ev)) return;
    seen.add(ev);
    const from = ev.from;
    const mine = from === S.owner || from === 'run' || (S.owner === Inside.PAGE && (from === 'page opens' || from === 'timer'));
    const id = Inside.nodeOfStep(ev.step);
    if (!mine || !id) return;
    const e = S.nodeEls.get(id);
    if (ev.phase === 'start') {
      if (e) { e.classList.remove('is-done', 'is-failed'); e.classList.add('is-running'); }
      S.runLog.push(id);
    } else if (e) {
      e.classList.remove('is-running');
      e.classList.add(ev.ok === false ? 'is-failed' : 'is-done');
      clearTimeout(e._lit);
      e._lit = setTimeout(() => e.classList.remove('is-done', 'is-failed'), ev.ok === false ? 2500 : 1200);
    }
    emit('inside:step', { node: id, phase: ev.phase, ok: ev.ok, error: ev.error });
    if (ev.phase === 'end') { clearTimeout(S.valTimer); S.valTimer = setTimeout(() => { if (S && !S.drag) draw(); }, 60); }
  }
  // In Run, values change as the page is used: redraw when they do.
  function watchValues() {
    clearInterval(S.watch);
    S.watch = setInterval(() => {
      if (!S || S.drag || state.mode !== 'run') return;
      let sig;
      try { sig = JSON.stringify(appScope()).slice(0, 20000); } catch (e) { sig = String(Math.random()); }
      if (sig !== S.sig) { S.sig = sig; draw(); }
    }, 700);
  }

  // ---------- the door ----------
  const IV = {
    open(ownerId) {
      if (!state.page) return false;
      const id = ownerId === Inside.PAGE || ownerId == null ? Inside.PAGE : String(ownerId);
      if (!ownerOf(id)) return false;
      if (S) IV.close({ quiet: true });
      const box = id === Inside.PAGE ? null : document.querySelector(`#overlay .ov-box[data-id="${CSS.escape(id)}"]`);
      const r = box ? box.getBoundingClientRect() : null;
      const fromRect = r && r.width ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
      S = { owner: id, sel: new Set(), wire: null, open: new Set(), more: new Set(), seq: 0, runLog: [], ports: new Map(), boxes: [], nodeEls: new Map(), wireEls: new Map(), edges: {} };
      document.body.classList.add('inside-open');
      build();
      S.view = loadView() || { x: 40, y: 40, z: 1 };
      zoomControl();
      draw();
      zoomTier();
      applyView();
      if (!loadView() && S.g.nodes.length) fit();
      S.onUndo = (ev) => { if (ev.target.closest && ev.target.closest('#undo, #redo')) setTimeout(() => { if (S) draw(); }, 0); };
      document.addEventListener('click', S.onUndo, true);
      watchValues();
      say(hint());
      S.el.view.focus({ preventScroll: true });
      emit('inside:open', { owner: id, fromRect });
      return true;
    },
    close(opts = {}) {
      if (!S) return;
      const id = S.owner;
      saveView();
      unwireAll();
      clearInterval(S.watch);
      clearTimeout(S.msgTimer);
      document.removeEventListener('click', S.onUndo, true);
      emit('inside:close', { owner: id });
      const root = document.getElementById('inside');
      root.textContent = '';
      root.hidden = true;
      root.className = '';
      root.removeAttribute('style');
      S = null;
      document.body.classList.remove('inside-open');
      if (!opts.quiet) {
        if (typeof window.insideClosed === 'function') window.insideClosed(id);
        if (typeof say === 'function') say('Back on the page.');
      }
    },
    isOpen: () => (S ? S.owner : null),
    refresh() { if (S) { draw(); emit('inside:changed', { owner: S.owner }); } },
    stepRan,
    owner: () => (S ? S.owner : null),
    inside: () => (S && state.page && owner() ? graph() : null),
    apply(next, merge) { if (S) apply(next, merge === undefined ? null : merge); },
    selection: () => (S ? { nodes: [...S.sel], wire: S.wire || null } : { nodes: [], wire: null }),
    select(nodeId) { if (S) selectNode(nodeId && nodeOf(nodeId) ? nodeId : null); },
    tested(nodeId) {
      if (!S) return undefined;
      const t = state.tests && state.tests.get(`inside:${S.owner}:${nodeId}`);
      return t ? t.result : undefined;
    },
    setTested(nodeId, answer) {
      if (!S) return;
      const k = `inside:${S.owner}:${nodeId}`;
      if (answer === undefined) state.tests.delete(k); else state.tests.set(k, { result: answer });
      draw();
    },
    _debug: () => S && { view: { ...S.view }, ports: [...S.ports.keys()], runLog: S.runLog.slice() },
  };
  window.InsideView = IV;
})();
