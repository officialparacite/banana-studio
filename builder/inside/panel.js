// The inside's right panel: Details | Help. It draws into "#inside .in-right" (made by the
// canvas) and talks to the canvas only through window.InsideView and the "inside:*" events.
// Without InsideView, or without that column, nothing here does anything.
(function () {
  'use strict';

  // The wire colors, as the canvas draws them.
  const COLORS = [
    ['event', 'Event', '#b392ff', 'something happened: a click, a call that finished'],
    ['text', 'Text', '#6cb6ff', 'words, an address, a name'],
    ['number', 'Number', '#ffb547', 'a count, a sum, a status'],
    ['yesno', 'Yes / no', '#7ee787', 'a tick box, a check that passed'],
    ['list', 'List', '#dfe9e2', 'rows, items, many of something'],
    ['any', 'Whole answer / any', '#c9d1d9', 'a whole answer, or a value of any type'],
  ];
  const ICONS = { Calls: '⇄', Parts: '▣', Logic: '◇', Math: '±', Text: 'T', Lists: '≡', Dates: '◷', Do: '➜', Site: '◎', Code: '{ }' };
  const TEMPLATE = /\\?\{\{\s*([^{}]+?)\s*\}\}/g;
  const ONLY = /^\{\{\s*([^{}]+?)\s*\}\}$/;

  let tab = 'details';
  let started = false;
  let moreOpen = true;       // More options, open or folded
  const typed = new Map();   // test values typed for a call: "<owner>:<node>" -> { expr: text }
  const failed = new Map();  // the last test's error text, by the same key
  const busy = new Set();    // calls being made now

  // ---------- small helpers ----------
  const view = () => window.InsideView || null;
  const model = () => (typeof Inside !== 'undefined' ? Inside : null); // the model's global isn't on window
  const builder = () => (typeof state !== 'undefined' ? state : null); // the builder's own state
  const page = () => { const s = builder(); return s ? s.page : null; };
  const column = () => document.querySelector('#inside .in-right');
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const toText = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  const short = (v, n = 120) => { const t = toText(v); return t.length > n ? `${t.slice(0, n)}…` : t; };
  const colorOf = (type) => (COLORS.find((c) => c[0] === type) || COLORS[5])[2];
  const typeName = (type) => (COLORS.find((c) => c[0] === type) || COLORS[5])[1];
  const dot = (type) => { const d = el('i', 'ip-type'); d.style.background = colorOf(type); d.title = typeName(type); return d; };

  function ownerOf(id) {
    const p = page();
    if (!p) return null;
    if (id === '@page') return p;
    if (typeof byId === 'function') { try { const c = byId(id); if (c) return c; } catch (e) { /* not there */ } }
    return (p.components || []).find((c) => c.id === id) || null;
  }
  const openOwner = () => { const v = view(); if (!v) return null; try { return (v.owner ? v.owner() : v.isOpen()) || null; } catch (e) { return null; } };
  const insideNow = () => { const v = view(); try { return (v && v.inside()) || null; } catch (e) { return null; } };
  const nodeOf = (inside, id) => ((inside && inside.nodes) || []).find((n) => n.id === id) || null;
  const scope = () => { const s = builder(); try { return s && s.app ? s.app.scope() : {}; } catch (e) { return {}; } };
  const valueOf = (expr) => {
    try { return typeof Banana !== 'undefined' ? Banana._.evalExpr(scope(), expr) : undefined; } catch (e) { return undefined; }
  };

  // Writes a changed inside through the canvas. A sentence from the model is shown as it is.
  function apply(next, key) {
    try { view().apply(next, key); return true; } catch (e) { tell(e.message, true); return false; }
  }
  function tell(text, bad) { if (typeof say === 'function') say(text, !!bad); }
  function edit(nodeId, field, value) {
    const I = model(), inside = insideNow();
    if (!I || !inside) return;
    let next;
    try { next = I.setField(inside, nodeId, field, value); } catch (e) { tell(e.message, true); return; }
    apply(next, `field:${nodeId}:${field}`);
  }

  // ---------- drawing ----------
  // The box being typed in keeps the caret when the panel is drawn again.
  function draw() {
    const v = view(), root = column();
    if (!v || !root || !model()) return;
    const owner = openOwner();
    const active = document.activeElement;
    const keep = active && root.contains(active) && active.dataset.key
      ? { key: active.dataset.key, a: active.selectionStart, b: active.selectionEnd } : null;
    const top = root.querySelector('.ip-body') ? root.querySelector('.ip-body').scrollTop : 0;
    root.textContent = '';
    if (!owner) return;
    const wrap = el('div', 'ip');
    const tabs = el('div', 'ip-tabs');
    for (const [id, name] of [['details', 'Details'], ['help', 'Help']]) {
      const b = el('button', `ip-tab${tab === id ? ' on' : ''}`, name);
      b.type = 'button';
      b.dataset.tab = id;
      b.addEventListener('click', () => { tab = id; draw(); });
      tabs.append(b);
    }
    const body = el('div', 'ip-body');
    wrap.append(tabs, body);
    // Keys typed in a box here are for the box: Delete must not remove a component on the
    // canvas, and Esc leaves the box instead of leaving the inside.
    wrap.addEventListener('keydown', (ev) => {
      const t = ev.target;
      if (!t || !t.matches || !t.matches('input, textarea, select')) return;
      if (ev.key === 'Escape') { t.blur(); ev.stopPropagation(); }
      else if (ev.key === 'Delete' || ev.key === 'Backspace') ev.stopPropagation();
    });
    root.append(wrap);
    if (tab === 'help') drawHelp(body);
    else drawDetails(body, owner);
    body.scrollTop = top;
    if (keep) {
      const again = [...root.querySelectorAll('[data-key]')].find((e) => e.dataset.key === keep.key);
      if (again) {
        again.focus();
        try { if (keep.a != null) again.setSelectionRange(keep.a, keep.b); } catch (e) { /* a box without a caret */ }
      }
    }
  }

  function drawDetails(body, owner) {
    const v = view();
    const sel = (v.selection && v.selection()) || { nodes: [], wire: null };
    const inside = insideNow() || { nodes: [], wires: [], pins: [] };
    const nodes = (sel.nodes || []).filter((id) => id !== '@self');
    if (nodes.length === 1 && nodeOf(inside, nodes[0])) return drawNode(body, owner, inside, nodeOf(inside, nodes[0]));
    const wire = sel.wire && (inside.wires || []).find((w) => w.id === sel.wire);
    if (wire) return drawWire(body, owner, inside, wire);
    if (nodes.length > 1) {
      body.append(el('div', 'ip-title', `${nodes.length} components selected`), el('div', 'ip-hint', 'Select one to see its details.'));
      return undefined;
    }
    return drawOwner(body, owner);
  }

  const section = (title) => {
    const s = el('section', 'ip-sec');
    s.append(el('h4', 'ip-h', title));
    return s;
  };
  const row = (label, control, cls) => {
    const r = el('label', `ip-row${cls ? ` ${cls}` : ''}`);
    r.append(el('span', 'ip-label', label), control);
    return r;
  };

  // ---------- one node ----------
  function drawNode(body, owner, inside, node) {
    const I = model();
    const kind = I.kindOf(node.kind);
    const head = el('div', 'ip-head');
    head.append(el('span', 'ip-icon', kind ? ICONS[kind.group] || '•' : '?'), el('span', 'ip-title', I.titleOf(node)));
    if (kind) head.append(el('span', 'ip-tag', kind.group));
    body.append(head);
    body.dataset.node = node.id;
    body.append(el('div', 'ip-about', kind ? kind.about : "This component isn't one the builder knows. Remove it, or keep it as it is."));
    if (!kind) return;
    const fields = I.fieldsOf(node.kind);
    // A code box needs room, so it lives here and not on the canvas.
    const code = fields.filter((f) => f.type === 'code' && !f.more);
    if (code.length) {
      const s = section('Code');
      for (const f of code) s.append(fieldRow(inside, node, f));
      body.append(s);
    }
    const more = fields.filter((f) => f.more);
    if (more.length) {
      const s = section('More options');
      s.classList.add('ip-more');
      const h = s.querySelector('.ip-h');
      h.classList.add('ip-fold');
      h.prepend(el('span', 'ip-chev', moreOpen ? '⌄' : '›'));
      h.addEventListener('click', () => { moreOpen = !moreOpen; draw(); });
      if (moreOpen) for (const f of more) s.append(fieldRow(inside, node, f));
      body.append(s);
    }
    if (node.kind === 'request') body.append(testSection(owner, node));
    body.append(lastRun(owner, inside, node));
    const note = section('Note');
    const box = el('textarea', 'ip-note');
    box.rows = 2;
    box.placeholder = 'What is this for?';
    box.value = node.props && node.props.note ? String(node.props.note) : '';
    box.dataset.key = `${node.id}:note`;
    box.dataset.field = 'note';
    box.addEventListener('input', () => edit(node.id, 'note', box.value === '' ? undefined : box.value));
    note.append(box);
    body.append(note);
  }

  const hasHole = (v) => /\{\{wire:[^}]+\}\}/.test(typeof v === 'string' ? v : JSON.stringify(v === undefined ? '' : v));
  // Where a wire's value comes from, in words: "Call an API · json.manager".
  function sourceWords(inside, wireId) {
    const I = model();
    const w = (inside.wires || []).find((x) => x.id === wireId);
    if (!w) return 'a wire that is gone';
    const from = w.from[0] === '@self' ? I.selfPorts(ownerOf(openOwner()) || {}).title : I.titleOf(nodeOf(inside, w.from[0]) || { kind: '' });
    return `${from} · ${w.from[1]}`;
  }

  // One field of a node, editable by its type.
  function fieldRow(inside, node, f) {
    const I = model();
    const props = node.props || {};
    const now = props[f.name];
    const key = `${node.id}:${f.name}`;
    const mark = (c) => { c.dataset.key = key; c.dataset.field = f.name; return c; };
    // A field a wire fills is shown, not typed over: the wire's hole must stay whole.
    if (hasHole(now)) {
      const chips = el('div', 'ip-chips');
      chips.dataset.field = f.name;
      const texts = typeof now === 'string' ? [now] : Object.entries(now).map(([k, t]) => `${k}: ${toText(t)}`);
      for (const t of texts) {
        const line = el('div', 'ip-chipline');
        for (const p of I.pieces(t)) {
          if (p.type === 'hole') line.append(el('span', 'ip-chip', sourceWords(inside, p.wire)));
          else line.append(el('span', '', p.text));
        }
        chips.append(line);
      }
      const r = row(f.label, chips, 'ip-wired');
      r.append(el('div', 'ip-hint', 'A wire fills this. Remove the wire to type here.'));
      return r;
    }
    if (f.type === 'yesno') {
      const c = mark(el('input'));
      c.type = 'checkbox';
      c.checked = now === true;
      c.addEventListener('change', () => edit(node.id, f.name, c.checked ? true : undefined));
      const r = el('label', 'ip-row ip-check');
      r.append(c, el('span', 'ip-label', f.label));
      return r;
    }
    if (f.type === 'choice' || f.type === 'part') {
      const c = mark(el('select'));
      let options = f.options || [];
      if (f.type === 'part') {
        const p = page();
        const allowed = (p && p.components ? p.components : []).filter((x) => !f.parts || f.parts.includes(x.type));
        options = [['', '(pick a part)'], ...allowed.map((x) => [x.id, `${x.id} (${x.type})`])];
        if (now && !allowed.some((x) => x.id === now)) options.push([now, `${now} (not on the page)`]);
      }
      for (const [value, label] of options) {
        const o = el('option', '', label);
        o.value = value;
        c.append(o);
      }
      c.value = now === undefined ? (f.type === 'part' ? '' : (options[0] || [''])[0]) : String(now);
      c.addEventListener('change', () => edit(node.id, f.name, c.value === '' ? undefined : c.value));
      return row(f.label, c);
    }
    if (f.type === 'number') {
      const c = mark(el('input'));
      c.type = 'number';
      c.step = 'any';
      c.value = typeof now === 'number' ? String(now) : '';
      if (f.placeholder) c.placeholder = f.placeholder;
      c.addEventListener('change', () => edit(node.id, f.name, c.value === '' || Number.isNaN(Number(c.value)) ? undefined : Number(c.value)));
      return row(f.label, c);
    }
    if (f.type === 'steps') {
      const pre = el('pre', 'ip-json', JSON.stringify(now === undefined ? [] : now, null, 2));
      pre.dataset.field = f.name;
      return row(f.label, pre);
    }
    if (f.type === 'object') return objectRow(node, f, now, mark);
    if (f.type === 'code') {
      const c = mark(el('textarea', 'ip-code'));
      c.rows = 10;
      c.spellcheck = false;
      c.value = now === undefined ? '' : String(now);
      // Tab indents by two spaces and stays in the box.
      c.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Tab' || ev.shiftKey || ev.metaKey || ev.ctrlKey || ev.altKey) return;
        ev.preventDefault();
        const a = c.selectionStart, b = c.selectionEnd;
        c.value = `${c.value.slice(0, a)}  ${c.value.slice(b)}`;
        c.setSelectionRange(a + 2, a + 2);
        edit(node.id, f.name, c.value === '' ? undefined : c.value);
      });
      c.addEventListener('input', () => edit(node.id, f.name, c.value === '' ? undefined : c.value));
      return row(f.label, c, 'ip-wide');
    }
    // text, value, expr, plain, name, color: one line of typed text
    const c = mark(el('input'));
    c.type = 'text';
    c.spellcheck = false;
    c.value = now === undefined ? '' : toText(now);
    if (f.placeholder) c.placeholder = f.placeholder;
    else if (f.type === 'color') c.placeholder = '#fff3b0';
    c.addEventListener('input', () => edit(node.id, f.name, c.value === '' ? undefined : c.value));
    return row(f.label, c);
  }

  // Headers are typed as "Name: value" lines. A body is JSON, or a text sent as it is.
  function objectRow(node, f, now, mark) {
    const c = mark(el('textarea', 'ip-lines'));
    c.spellcheck = false;
    if (f.placeholder) c.placeholder = f.placeholder;
    const asLines = f.name === 'headers';
    if (now === undefined) c.value = '';
    else if (typeof now === 'string') c.value = now;
    else if (asLines) c.value = Object.entries(now).map(([k, v]) => `${k}: ${toText(v)}`).join('\n');
    else c.value = JSON.stringify(now, null, 2);
    c.rows = Math.min(8, Math.max(2, c.value.split('\n').length));
    // Kept when the box is left, so half-typed lines aren't rewritten under the caret.
    c.addEventListener('change', () => {
      const t = c.value;
      if (t.trim() === '') return edit(node.id, f.name, undefined);
      if (asLines) {
        const out = {};
        for (const line of t.split('\n')) {
          const at = line.indexOf(':');
          if (at > 0 && line.slice(0, at).trim()) out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
        }
        return edit(node.id, f.name, Object.keys(out).length ? out : undefined);
      }
      let value = t;
      try { const parsed = JSON.parse(t); if (parsed && typeof parsed === 'object') value = parsed; } catch (e) { /* a text body */ }
      return edit(node.id, f.name, value);
    });
    return row(f.label, c, 'ip-top');
  }

  // ---------- Test this call ----------
  // Every {{value}} named in a text or in the texts of an object, once each.
  function namesIn(value, out) {
    if (typeof value === 'string') {
      value.replace(TEMPLATE, (whole, expr) => { if (whole[0] !== '\\' && !out.includes(expr)) out.push(expr); return ''; });
    } else if (value && typeof value === 'object') {
      for (const v of Object.values(value)) namesIn(v, out);
    }
    return out;
  }
  // A text with its values put in: a typed test value first, else what the page holds now.
  function fillWith(text, values, encode) {
    return String(text).replace(TEMPLATE, (whole, expr) => {
      if (whole[0] === '\\') return whole.slice(1);
      const t = values[expr] !== undefined && values[expr] !== '' ? values[expr] : toText(valueOf(expr));
      return encode ? encode(t) : t;
    });
  }
  function fillAddress(url, values) {
    const only = ONLY.exec(String(url).trim());
    if (only) return values[only[1]] !== undefined && values[only[1]] !== '' ? values[only[1]] : toText(valueOf(only[1]));
    return fillWith(url, values, encodeURIComponent);
  }
  function fillDeep(value, values) {
    if (typeof value === 'string') {
      const only = ONLY.exec(value.trim());
      if (only) {
        if (values[only[1]] !== undefined && values[only[1]] !== '') return values[only[1]];
        const v = valueOf(only[1]);
        return v === undefined ? '' : v;
      }
      return fillWith(value, values);
    }
    if (Array.isArray(value)) return value.map((x) => fillDeep(x, values));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = fillDeep(v, values);
      return out;
    }
    return value;
  }

  // The call as the page would make it: address, method, headers and body with their values in.
  function requestOf(ownerId, node, values) {
    const I = model(), p = page();
    const get = (field) => I.fieldText(p, ownerId, node.id, field);
    const raw = { url: get('url'), headers: get('headers') || {}, body: get('body') };
    const method = String((node.props && node.props.method) || 'GET').toUpperCase();
    const headers = {};
    if (raw.headers && typeof raw.headers === 'object') for (const [k, v] of Object.entries(raw.headers)) headers[k] = fillWith(toText(v), values);
    let body;
    if (raw.body !== '' && raw.body !== undefined && method !== 'GET' && method !== 'HEAD') {
      if (typeof raw.body === 'string') body = fillWith(raw.body, values);
      else {
        body = JSON.stringify(fillDeep(raw.body, values));
        if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';
      }
    }
    return { raw, method, url: fillAddress(raw.url, values), headers, body };
  }

  // Sends it the way the page's own calls go: an address that starts with "/" is on the
  // page's site; this server's practice site is asked directly, anything else through the bridge.
  async function send(req) {
    let url = req.url;
    const headers = { ...req.headers };
    try {
      const site = new URL(page().host);
      url = new URL(req.url, site).href;
      const named = (name) => Object.keys(headers).some((k) => k.toLowerCase() === name);
      if (new URL(url).origin === site.origin) {
        if (!named('referer')) headers.Referer = pageAddress();
        if (!/^(GET|HEAD)$/.test(req.method) && !named('origin')) headers.Origin = site.origin;
      }
    } catch (e) { /* left as typed: the call says what's wrong */ }
    const started = Date.now();
    const out = { method: req.method, url, headers, body: req.body };
    const res = await (sameOrigin(url) ? directRequest(out) : bridgeRequest(out));
    const ms = Date.now() - started;
    const text = res.text == null ? '' : String(res.text);
    let json = null;
    try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
    const low = {};
    for (const [k, v] of Object.entries(res.headers || {})) low[k.toLowerCase()] = v;
    return { status: res.status, ok: res.status >= 200 && res.status < 300, url: res.url || url, headers: low, text, json, ms };
  }

  function badge(answer) {
    const b = el('span', 'ip-badge');
    b.append(el('i', `ip-dot ${answer.ok ? 'ok' : 'bad'}`), document.createTextNode(`${answer.status} · ${answer.ms} ms`));
    return b;
  }

  function testSection(ownerId, node) {
    const v = view();
    const key = `${ownerId}:${node.id}`;
    const s = section('Test this call');
    s.classList.add('ip-test');
    if (!typed.has(key)) typed.set(key, {});
    const values = typed.get(key);
    let req = null;
    try { req = requestOf(ownerId, node, values); } catch (e) { req = null; }
    const names = req ? namesIn([req.raw.url, req.raw.headers, req.raw.body], []) : [];
    // One small box for each value that is empty now (a wire has nothing in it before a run).
    for (const expr of names) {
      const now = toText(valueOf(expr));
      if (now !== '' && values[expr] === undefined) continue;
      const input = el('input', 'ip-testvalue');
      input.type = 'text';
      input.spellcheck = false;
      input.placeholder = now === '' ? 'a value for the test' : now;
      input.value = values[expr] || '';
      input.dataset.key = `${key}:test:${expr}`;
      input.dataset.testValue = expr;
      input.addEventListener('input', () => { values[expr] = input.value; const line = s.querySelector('.ip-sends'); if (line) line.textContent = sendsLine(ownerId, node, values); });
      s.append(row(`{{${expr}}}`, input));
    }
    s.append(el('div', 'ip-sends', sendsLine(ownerId, node, values)));
    const btn = el('button', 'ip-btn ip-testbtn', busy.has(key) ? 'Calling...' : 'Test this call');
    btn.type = 'button';
    btn.disabled = busy.has(key);
    const line = el('div', 'ip-testline');
    line.append(btn);
    if (typeof recordingDialog === 'function' && typeof recordedCall === 'function') {
      const recBtn = el('button', 'ip-btn ip-recbtn', 'From a recording');
      recBtn.type = 'button';
      recBtn.addEventListener('click', () => {
        recordingDialog((entry) => {
          if (openOwner() !== ownerId) return;
          const { step, answer, tokens } = recordedCall(entry);
          const I = model();
          let next = insideNow();
          if (!I || !next) return;
          next = I.setField(next, node.id, 'method', step.method || 'GET');
          next = I.setField(next, node.id, 'url', step.url || '');
          next = I.setField(next, node.id, 'headers', step.headers || undefined);
          next = I.setField(next, node.id, 'body', step.body !== undefined ? step.body : undefined);
          if (!apply(next, `${node.id}:rec`)) return;
          if (answer && view().setTested) view().setTested(node.id, answer);
          const note = tokens && tokens.length ? ` Check token header: ${tokens.join(', ')}.` : '';
          tell(`Loaded ${step.method} ${step.url}.${note}`);
          draw();
        });
      });
      line.append(recBtn);
    }
    const answer = v.tested ? v.tested(node.id) : null;
    if (answer && typeof answer === 'object' && answer.status !== undefined) line.append(badge(answer));
    s.append(line);
    if (failed.has(key)) s.append(el('div', 'ip-err', failed.get(key)));
    else if (!answer) s.append(el('div', 'ip-hint', 'Makes the call now. The fields of the answer then show on the component, ready to wire.'));
    btn.addEventListener('click', async () => {
      const call = requestOf(ownerId, node, values);
      if (!call.url) { failed.set(key, 'Fill in the address first.'); draw(); return; }
      busy.add(key);
      failed.delete(key);
      draw();
      try {
        const got = await send(call);
        // The inside shown can change during the call: keep to the one this test belongs to.
        if (openOwner() === ownerId) view().setTested(node.id, got);
      } catch (e) {
        failed.set(key, `The call failed: ${e && e.message ? e.message : String(e)}`);
      }
      busy.delete(key);
      draw();
    });
    return s;
  }
  function sendsLine(ownerId, node, values) {
    try { const r = requestOf(ownerId, node, values); return r.url ? `${r.method} ${r.url}` : 'No address yet.'; } catch (e) { return ''; }
  }

  // ---------- Last run ----------
  // A node's value: in Run what the page holds for it, else the tested answer.
  function valueOfNode(ownerId, node) {
    const I = model(), v = view(), s = builder();
    if (s && s.mode === 'run' && s.app) {
      try {
        const name = I.answerName(page(), ownerId, node.id);
        const vars = s.app.vars();
        if (name && vars && vars[name] !== undefined) return vars[name];
      } catch (e) { /* nothing kept yet */ }
    }
    try { const t = v.tested ? v.tested(node.id) : undefined; return t == null ? undefined : t; } catch (e) { return undefined; }
  }

  function lastRun(ownerId, inside, node) {
    const I = model(), p = page();
    const s = section('Last run');
    s.classList.add('ip-last');
    // In Run the page's own values went in. Outside Run, the values typed for the test did.
    const live = builder() && builder().mode === 'run';
    const values = live ? {} : typed.get(`${ownerId}:${node.id}`) || {};
    const box = el('div', 'ip-run');
    const line = (io, type, name, value, mark) => {
      const r = el('div', 'ip-io');
      r.dataset[mark] = name[0];
      const v = el('span', 'ip-value', value);
      v.style.color = colorOf(type);
      r.append(el('span', 'ip-dir', io), dot(type), el('span', 'ip-name', name[1]), el('span', 'ip-eq', '='), v);
      return r;
    };
    let count = 0;
    for (const input of I.inputsOf(node)) {
      if (input.event) continue;
      let raw;
      try { raw = I.fieldText(p, ownerId, node.id, input.name); } catch (e) { raw = ''; }
      if (raw === '' || raw === undefined) continue;
      const filled = typeof raw === 'string' ? (input.name === 'url' ? fillAddress(raw, values) : fillWith(raw, values)) : toText(fillDeep(raw, values));
      box.append(line(count ? '' : 'In', input.field === 'text' ? 'text' : 'any', [input.name, input.label], filled === '' ? '(empty)' : short(filled), 'input'));
      count++;
    }
    if (!count) box.append(el('div', 'ip-hint', 'Nothing goes in.'));
    const value = valueOfNode(ownerId, node);
    if (value === undefined) {
      const none = el('div', 'ip-hint ip-none', node.kind === 'request' ? 'Nothing came out yet. Test the call, or use the page in Run.' : 'Nothing came out yet. Use the page in Run.');
      box.append(none);
    } else {
      const rows = I.outputsOf(node, value, p).filter((r) => !r.event);
      const wired = new Set((inside.wires || []).filter((w) => w.from[0] === node.id).map((w) => w.from[1]));
      const shown = rows.filter((r) => wired.has(r.name));
      // With no wire out yet, the main rows show instead.
      let n = 0;
      for (const r of shown.length ? shown : rows.filter((x) => !x.depth && !x.more)) {
        const words = r.value === undefined || r.value === '' ? '(empty)' : typeof r.value === 'string' ? short(JSON.stringify(r.value)) : short(r.value);
        const out = line(n ? '' : 'Out', r.type, [r.name, r.name.replace(/\./g, ' › ')], words, 'output');
        if (!n) out.classList.add('ip-first');
        box.append(out);
        n++;
      }
    }
    s.append(box);
    return s;
  }

  // ---------- a wire ----------
  function drawWire(body, ownerId, inside, wire) {
    const I = model(), p = page();
    const self = I.selfPorts(ownerOf(ownerId) || {});
    const name = (id) => (id === '@self' ? self.title : I.titleOf(nodeOf(inside, id) || { kind: '' }));
    let type = 'any';
    let carried;
    const from = nodeOf(inside, wire.from[0]);
    const value = from ? valueOfNode(ownerId, from) : undefined;
    try { type = I.typeOf(p, ownerId, wire.from, value === undefined ? undefined : { [from.id]: value }); } catch (e) { type = 'any'; }
    if (from && value !== undefined) {
      const hit = I.outputsOf(from, value, p).find((r) => r.name === wire.from[1]);
      if (hit) carried = hit.value;
    }
    const head = el('div', 'ip-head');
    head.append(dot(type), el('span', 'ip-title', 'Wire'), el('span', 'ip-tag', typeName(type)));
    body.append(head);
    body.dataset.wire = wire.id;
    const s = el('section', 'ip-sec ip-wire');
    const line = (label, text, cls) => { const r = el('div', `ip-io ${cls}`); r.append(el('span', 'ip-label', label), el('span', 'ip-value', text)); return r; };
    let into = wire.to[1];
    if (wire.to[0] === '@self') into = (self.takes.find((t) => t.name === wire.to[1]) || { label: wire.to[1] }).label;
    else if (nodeOf(inside, wire.to[0])) into = (I.inputsOf(nodeOf(inside, wire.to[0])).find((i) => i.name === wire.to[1]) || { label: wire.to[1] }).label;
    s.append(
      line('From', `${name(wire.from[0])} · ${wire.from[1]}`, 'ip-from'),
      line('Carries', type === 'event' ? 'An event: it says when to run.' : carried === undefined ? `${typeName(type)}. No value yet.` : short(carried), 'ip-carries'),
      line('To', `${name(wire.to[0])} · ${into}`, 'ip-to'),
    );
    const btn = el('button', 'ip-btn ip-remove', 'Remove wire');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      let next;
      try { next = I.disconnect(insideNow(), wire.id); } catch (e) { tell(e.message, true); return; }
      if (apply(next, `unwire:${wire.id}`) && view().select) view().select(null);
    });
    s.append(btn);
    body.append(s);
  }

  // ---------- nothing selected ----------
  function drawOwner(body, ownerId) {
    const I = model(), p = page();
    const owner = ownerOf(ownerId);
    const self = I.selfPorts(owner || {});
    const head = el('div', 'ip-head');
    head.append(el('span', 'ip-icon', ownerId === '@page' ? '▤' : '▣'),
      el('span', 'ip-title', ownerId === '@page' ? (p && p.title) || 'The page' : ownerId), el('span', 'ip-tag', self.title));
    body.append(head);
    body.dataset.owner = ownerId;
    const probs = section('Problems');
    probs.classList.add('ip-problems');
    let list = [];
    try { list = I.problems(p).filter((x) => x.part === ownerId); } catch (e) { list = []; }
    if (!list.length) probs.append(el('div', 'ip-hint', 'No problems here.'));
    for (const x of list) {
      const b = el('button', 'ip-problem', x.text);
      b.type = 'button';
      b.dataset.code = x.code;
      if (x.node) b.dataset.node = x.node;
      b.addEventListener('click', () => { if (x.node && view().select) view().select(x.node); });
      probs.append(b);
    }
    body.append(probs);
    const how = section('How it works');
    const ul = el('ul', 'ip-how');
    for (const t of [
      'Drag a component in from the left.',
      'Drag from a dot on the right of a box to a box that should get it.',
      'Click a box or a wire to see it here.',
      'Delete removes what is selected.',
      'Double-click the canvas to add a component there.',
    ]) ul.append(el('li', '', t));
    how.append(ul);
    body.append(how);
  }

  // ---------- Help ----------
  function drawHelp(body) {
    const wires = section('Wire colors');
    for (const [type, name, color, about] of COLORS) {
      const line = el('div', 'ip-color');
      line.dataset.type = type;
      const swatch = el('i', `ip-swatch${type === 'event' ? ' dashed' : ''}${type === 'list' ? ' beads' : ''}`);
      swatch.style.color = color;
      line.append(swatch, el('span', 'ip-label', name), el('span', 'ip-value', about));
      wires.append(line);
    }
    body.append(wires);
    const keys = section('Keys');
    for (const [key, what] of [
      ['Delete', 'Remove what is selected'],
      ['Esc', 'Go back outside'],
      ['Ctrl Z', 'Undo'],
      ['Ctrl Shift Z', 'Redo'],
      ['Double-click', 'Add a component on the canvas'],
      ['Tab', 'Indent, in a code box'],
    ]) {
      const line = el('div', 'ip-key');
      line.append(el('kbd', '', key), el('span', 'ip-value', what));
      keys.append(line);
    }
    body.append(keys);
  }

  // ---------- start ----------
  function init() {
    if (started) return;
    started = true;
    for (const name of ['inside:select', 'inside:changed']) document.addEventListener(name, () => draw());
    // The canvas may make the panel's column just after it says it opened: then draw a moment later.
    document.addEventListener('inside:open', () => { if (column()) draw(); else requestAnimationFrame(() => draw()); });
    document.addEventListener('inside:close', () => { const root = column(); if (root && view()) root.textContent = ''; });
    // In Run, a finished step may have new values to show. A box being typed in is left alone.
    document.addEventListener('inside:step', (ev) => {
      const root = column();
      const at = document.activeElement;
      if (!ev.detail || ev.detail.phase !== 'end' || !root) return;
      if (at && root.contains(at) && at.matches('textarea.ip-lines, input[type="number"], .ip-testvalue')) return;
      draw();
    });
  }

  window.InsidePanel = { init, draw };
  init();
})();
