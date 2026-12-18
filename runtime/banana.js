// Banana runtime: turns a page description (JSON) into ready-made components and runs
// the actions wired to them. The builder's preview uses this file, and every exported
// userscript carries a copy of it, so what you preview is what ships. No dependencies.
//
//   const app = Banana.mount(element, page, { request, storage, name, showGrid, embedded, onStatus })
//   Banana.validate(page)  ->  { errors: [...], warnings: [...] }
//
// request(req) gets { method, url, headers, body } and resolves to { status, url, headers, text }.
const Banana = (() => {
  'use strict';

  const VERSION = '0.3.5';
  const TYPES = ['panel', 'groupbox', 'divider', 'label', 'badge', 'textbox', 'dropdown', 'checkbox', 'date', 'file', 'button', 'link', 'progress', 'image', 'table', 'json', 'status'];
  const STEP_TYPES = ['request', 'set', 'options', 'addrow', 'click', 'status', 'notify', 'sound', 'tab', 'copy', 'download', 'open', 'if', 'each', 'keep', 'wait', 'confirm', 'stop',
    'read', 'fill', 'press', 'waitfor', 'hide', 'show', 'highlight', 'filter', 'code'];
  // What a "code" step's JavaScript is given, in this order. The builder's server and the
  // export write each step's code as a real function with these names; nothing is ever eval'd.
  const CODE_NAMES = ['input', 'values', 'get', 'set', 'request', 'log', 'wait', 'site', 'row'];
  const LIB_RE = /^[A-Za-z0-9][\w.-]{0,80}\.js$/;
  // The name a step's code goes by in the table of functions (FNV-1a of its text, and its length).
  function codeKey(src) {
    const text = String(src);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return `c${h.toString(16).padStart(8, '0')}_${text.length}`;
  }
  // Steps that work on the site's own page (a page on a site), by the elements a selector finds.
  const SITE_STEPS = ['read', 'fill', 'press', 'waitfor', 'hide', 'show', 'highlight', 'filter'];
  const SOUNDS = ['ding', 'done', 'alert'];
  const FORMATS = ['csv', 'json', 'text'];
  // Steps that hold steps of their own, by the keys of those lists.
  const INNER = { if: ['then', 'else'], each: ['steps'] };
  const EVENTS = { textbox: ['onEnter'], dropdown: ['onChange'], checkbox: ['onChange'], date: ['onChange'], file: ['onChange'], button: ['onClick'], link: ['onClick'], table: ['onSelect'] };
  const TONES = ['neutral', 'blue', 'green', 'red', 'yellow'];
  // Links and the Open step only go to web and mail addresses (never javascript: or data:).
  const SAFE_LINK = /^(https?:|mailto:|\/|\.|#|[^:]*$)/i;
  const ALL_EVENTS = ['onClick', 'onEnter', 'onChange', 'onSelect'];
  // The page's own steps: when it opens, and every few minutes ("every", in minutes).
  const PAGE_EVENTS = ['onLoad', 'onTimer'];
  // A keyboard shortcut: modifiers in this order, then one key, like Ctrl+Shift+K or Alt+F2.
  const KEY_RE = /^((Ctrl|Alt|Shift|Meta)\+)*([A-Z0-9]|F([1-9]|1[0-2])|Enter|Escape|Space|Tab|Backspace|Delete|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|[-=,./;'\[\]\\`])$/;
  const CONTAINERS = new Set(['panel', 'groupbox']);
  const KEEP_ON_UPDATE = new Set(['textbox', 'dropdown', 'checkbox', 'date', 'file', 'table', 'json', 'badge', 'progress', 'image', 'link']);
  const ID_RE = /^[A-Za-z][\w-]*$/;
  const NO_SITE = /^\s*(https?:)?\/\/\s*([/?#]|$)/i; // "https://" with nothing after it

  // ---------- paths and templates ----------

  // "a.b[0].c-d" -> ["a", "b", 0, "c-d"]
  function parsePath(path) {
    const s = String(path).trim();
    const parts = [];
    let i = 0;
    while (i < s.length) {
      if (s[i] === '.') { i++; continue; }
      if (s[i] === '[') {
        const end = s.indexOf(']', i);
        if (end < 0) throw new Error(`"${s}" is missing a "]"`);
        const key = s.slice(i + 1, end).trim();
        parts.push(/^\d+$/.test(key) ? Number(key) : key.replace(/^["']|["']$/g, ''));
        i = end + 1;
      } else {
        let j = i;
        while (j < s.length && s[j] !== '.' && s[j] !== '[') j++;
        parts.push(s.slice(i, j));
        i = j;
      }
    }
    return parts;
  }

  // Looks a path up in an object. Header names and other keys also match in lower case.
  function getPath(obj, path) {
    let v = obj;
    for (const part of parsePath(path)) {
      if (v == null) return undefined;
      let next = v[part];
      if (next === undefined && typeof part === 'string' && typeof v === 'object') next = v[part.toLowerCase()];
      v = next;
    }
    return v;
  }

  // ---------- values: what goes between {{ and }} ----------
  //
  // A path (alias, response.json.items[0].name, token.headers.x-practice-token), a number,
  // a 'text', sums (+ - * / %), comparisons (== != > < >= <=), and / or / not, (brackets),
  // a ? b : c, and filters after |, some with arguments: {{ items | sum('price') | round(2) }}.
  // A "-" between letters is part of a name, so write spaces around it to subtract: {{ a - b }}.
  // Text that holds a number counts as that number: a text box with 3 in it, times 2, is 6.

  const NUMERIC = /^\s*-?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?\s*$/;
  const isNumberish = (v) => typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && NUMERIC.test(v));
  const isBlank = (v) => v === undefined || v === null || v === '';
  const num = (v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : isBlank(v) ? 0 : NUMERIC.test(String(v)) ? Number(v) : NaN);
  const isEmpty = (v) => isBlank(v) || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && Object.keys(v).length === 0);
  // false, 0, "", "false", "0", an empty list and nothing at all count as no.
  const truthy = (v) => !(isEmpty(v) || v === false || v === 0 || Number.isNaN(v) || v === 'false' || v === '0');
  const same = (a, b) => (isNumberish(a) && isNumberish(b) ? num(a) === num(b) : toText(a) === toText(b));
  const order = (a, b) => (isNumberish(a) && isNumberish(b) ? num(a) - num(b) : toText(a).localeCompare(toText(b)));
  const contains = (hay, needle) => (Array.isArray(hay) ? hay.some((x) => same(x, needle)) : toText(hay).toLowerCase().includes(toText(needle).toLowerCase()));
  const plus = (a, b) => ((isNumberish(a) || isBlank(a)) && (isNumberish(b) || isBlank(b)) ? num(a) + num(b) : toText(a) + toText(b));

  // Dates: a number of milliseconds (or seconds, if small), an ISO text, or a Date.
  function toDate(v) {
    if (v instanceof Date) return v;
    if (isNumberish(v) && !isBlank(v)) {
      const n = num(v);
      return new Date(Math.abs(n) < 1e11 ? n * 1000 : n);
    }
    // A date without a time ("2026-01-31", what a date picker gives) means that day here, not in London.
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toText(v).trim());
    const d = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(toText(v));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n) => String(n).padStart(2, '0');
  function formatDate(v, format = 'YYYY-MM-DD HH:mm') {
    const d = toDate(v);
    if (!d) return '';
    const parts = { YYYY: d.getFullYear(), MMM: MONTHS[d.getMonth()], MM: pad(d.getMonth() + 1), DD: pad(d.getDate()), HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()) };
    return String(format).replace(/YYYY|MMM|MM|DD|HH|mm|ss/g, (t) => parts[t]);
  }
  function ago(v) {
    const d = toDate(v);
    if (!d) return '';
    const sec = Math.round((Date.now() - d.getTime()) / 1000);
    const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
    for (const [name, size] of units) {
      const n = Math.floor(Math.abs(sec) / size);
      if (n >= 1) return sec >= 0 ? `${n} ${name}${n === 1 ? '' : 's'} ago` : `in ${n} ${name}${n === 1 ? '' : 's'}`;
    }
    return 'just now';
  }
  const field = (item, key) => (key === undefined ? item : getPath(item, key));
  const numbersOf = (list, key) => (Array.isArray(list) ? list : []).map((x) => num(field(x, key))).filter((n) => !Number.isNaN(n));
  const listOf = (v) => (Array.isArray(v) ? v : isBlank(v) ? [] : [v]);

  // CSV (or TSV) text to rows (objects named by the first line), and rows back to CSV.
  function parseCSV(text, sep = ',') {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    const src = String(text).replace(/^\uFEFF/, '');
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    const [head, ...body] = rows.filter((r) => r.some((x) => x.trim() !== ''));
    if (!head) return [];
    const keys = head.map((h, n) => h.trim() || `column${n + 1}`);
    return body.map((r) => Object.fromEntries(keys.map((k, n) => [k, r[n] === undefined ? '' : r[n]])));
  }
  function toCSV(value, sep = ',') {
    const list = listOf(value);
    const cell = (v) => {
      const t = toText(v);
      return t.includes(sep) || /["\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    if (!list.length) return '';
    if (list.every((r) => r === null || typeof r !== 'object')) return list.map(cell).join('\n') + '\n';
    const keys = [];
    for (const r of list.slice(0, 500)) if (r && typeof r === 'object') for (const k of Object.keys(r)) if (!keys.includes(k)) keys.push(k);
    return [keys.map(cell).join(sep), ...list.map((r) => keys.map((k) => cell(r && typeof r === 'object' ? r[k] : '')).join(sep))].join('\n') + '\n';
  }

  // Filters: {{ value | name }} or {{ value | name(arguments) }}.
  const PIPES = {
    number: (v) => (isNumberish(v) ? num(v) : v),
    string: (v) => toText(v),
    json: (v) => JSON.stringify(v),
    trim: (v) => toText(v).trim(),
    lower: (v) => toText(v).toLowerCase(),
    upper: (v) => toText(v).toUpperCase(),
    length: (v) => (v == null ? 0 : v.length !== undefined ? v.length : typeof v === 'object' ? Object.keys(v).length : toText(v).length),
    count: (v) => PIPES.length(v),
    first: (v) => (Array.isArray(v) ? v[0] : v),
    last: (v) => (Array.isArray(v) ? v[v.length - 1] : v),
    keys: (v) => (v && typeof v === 'object' ? Object.keys(v) : []),
    sum: (v, key) => numbersOf(v, key).reduce((a, b) => a + b, 0),
    average: (v, key) => { const n = numbersOf(v, key); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : undefined; },
    min: (v, key) => { const n = numbersOf(v, key); return n.length ? Math.min(...n) : undefined; },
    max: (v, key) => { const n = numbersOf(v, key); return n.length ? Math.max(...n) : undefined; },
    round: (v, digits = 0) => { const f = 10 ** num(digits); return Math.round(num(v) * f) / f; },
    fixed: (v, digits = 0) => { const n = num(v); return Number.isFinite(n) ? n.toFixed(Math.max(0, Math.min(20, num(digits)))) : ''; }, // a text with exactly that many decimals: 4 -> "4.0"
    floor: (v) => Math.floor(num(v)),
    ceil: (v) => Math.ceil(num(v)),
    abs: (v) => Math.abs(num(v)),
    sort: (v, key, dir) => {
      const out = listOf(v).slice().sort((a, b) => order(field(a, key), field(b, key)));
      return String(dir || '').toLowerCase().startsWith('desc') ? out.reverse() : out;
    },
    reverse: (v) => (Array.isArray(v) ? v.slice().reverse() : toText(v).split('').reverse().join('')),
    unique: (v) => listOf(v).filter((x, i, all) => all.findIndex((y) => toText(y) === toText(x)) === i),
    pick: (v, key) => listOf(v).map((x) => field(x, key)),
    where: (v, key, want, how) => {
      // how: one of the If step's comparisons (gt, lt, contains ...); left out, it means "is".
      if (how !== undefined && !Object.prototype.hasOwnProperty.call(CONDITIONS, how)) throw new Error(`where: "${how}" isn't a comparison. Use one of: ${Object.keys(CONDITIONS).join(', ')}.`);
      return listOf(v).filter((x) => (want === undefined && how === undefined ? truthy(field(x, key)) : how === undefined ? same(field(x, key), want) : CONDITIONS[how](field(x, key), want)));
    },
    slice: (v, start = 0, end) => (Array.isArray(v) ? v : toText(v)).slice(num(start), end === undefined ? undefined : num(end)),
    join: (v, sep = ', ') => listOf(v).map(toText).join(toText(sep)),
    split: (v, sep = ',') => toText(v).split(toText(sep)).map((x) => x.trim()).filter((x) => x !== ''),
    lines: (v) => toText(v).split(/\r?\n/).map((x) => x.trim()).filter((x) => x !== ''),
    replace: (v, from, to = '') => toText(v).split(toText(from)).join(toText(to)),
    // Texts put end to end, never added up: {{ 'Row ' | glue(n, ' of ', total) }}.
    glue: (v, ...more) => [v, ...more].map(toText).join(''),
    // What a regular expression finds in a text ('' when nothing): match('\\d+'), match('(\\w+)@', 1), match('abc', 0, 'i').
    match: (v, pattern, group = 0, flags = '') => {
      let found = null;
      try { found = new RegExp(toText(pattern), toText(flags).replace(/[^imsu]/g, '')).exec(toText(v)); } catch (e) { /* a pattern that can't be read finds nothing */ }
      const hit = found ? found[num(group)] : undefined;
      return hit === undefined ? '' : hit;
    },
    contains: (v, x) => contains(v, x),
    csv: (v) => toCSV(v),
    default: (v, fallback) => (isEmpty(v) ? fallback : v),
    date: (v, format) => formatDate(v, format),
    ago: (v) => ago(v),
    addDays: (v, n) => { const d = toDate(v); return d ? d.getTime() + num(n) * 86400000 : undefined; },
    addHours: (v, n) => { const d = toDate(v); return d ? d.getTime() + num(n) * 3600000 : undefined; },
    addMinutes: (v, n) => { const d = toDate(v); return d ? d.getTime() + num(n) * 60000 : undefined; },
  };

  // Reads an expression into a small tree (kept, so each is read once).
  const PATH = /^[A-Za-z_$][\w$-]*(?:\.[\w$-]+|\[\s*(?:\d+|"[^"]*"|'[^']*')\s*\])*/;
  const WORD_OPS = { and: '&&', or: '||', not: '!' };
  function tokenize(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      const rest = src.slice(i);
      let m;
      if ((m = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(rest))) { out.push({ t: 'num', v: Number(m[0]), at: i }); i += m[0].length; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1;
        let text = '';
        while (j < src.length && src[j] !== c) {
          if (src[j] === '\\' && j + 1 < src.length) {
            j++;
            // \x7b is "{" and \x7d is "}": braces can't be written as they are between {{ and }}.
            const hex = src[j] === 'x' ? /^[0-9a-fA-F]{2}/.exec(src.slice(j + 1)) : null;
            if (hex) { text += String.fromCharCode(parseInt(hex[0], 16)); j += 2; } else text += { n: '\n', t: '\t' }[src[j]] || src[j];
          } else text += src[j];
          j++;
        }
        if (j >= src.length) throw new Error(`a text starting at "${rest.slice(0, 12)}" has no closing ${c}`);
        out.push({ t: 'str', v: text, at: i });
        i = j + 1;
        continue;
      }
      if ((m = PATH.exec(rest))) {
        const w = m[0];
        if (w === 'true' || w === 'false') out.push({ t: 'lit', v: w === 'true', at: i });
        else if (w === 'null') out.push({ t: 'lit', v: null, at: i });
        else if (WORD_OPS[w]) out.push({ t: 'op', v: WORD_OPS[w], at: i });
        else out.push({ t: 'path', v: w, at: i });
        i += w.length;
        continue;
      }
      if ((m = /^(==|!=|>=|<=|&&|\|\||[-+*/%()<>!?:,|=])/.exec(rest))) {
        out.push({ t: 'op', v: m[0] === '=' ? '==' : m[0], at: i });
        i += m[0].length;
        continue;
      }
      throw new Error(`"${c}" doesn't belong there`);
    }
    return out;
  }

  // Reading uses binding strengths: a filter after "|" takes everything on its left
  // ({{ a + b | round }} rounds the sum), and what follows it goes on from there
  // ({{ rows | count > 2 ? 'many' : 'few' }}).
  const BINDS = { '|': 1, '?': 2, '||': 3, '&&': 4, '==': 6, '!=': 6, '>': 6, '<': 6, '>=': 6, '<=': 6, '+': 10, '-': 10, '*': 20, '/': 20, '%': 20 };
  const parsed = new Map();
  function parseExpr(src) {
    const key = String(src);
    if (parsed.has(key)) return parsed.get(key);
    const toks = tokenize(key);
    let k = 0;
    const isOp = (v) => toks[k] && toks[k].t === 'op' && toks[k].v === v;
    const take = (v) => {
      if (!isOp(v)) throw new Error(toks[k] ? `expected "${v}" before "${key.slice(toks[k].at)}"` : `expected "${v}" at the end`);
      k++;
    };
    function prefix() {
      const t = toks[k];
      if (!t) throw new Error('something is missing at the end');
      if (t.t === 'num' || t.t === 'str' || t.t === 'lit') { k++; return { lit: t.v }; }
      if (t.t === 'path') { k++; return { path: t.v }; }
      if (isOp('(')) { k++; const e = expr(0); take(')'); return e; }
      if (isOp('-')) { k++; return { op: 'neg', a: expr(30) }; }
      if (isOp('!')) { k++; return { op: '!', a: expr(30) }; }
      throw new Error(`"${key.slice(t.at)}" can't start a value`);
    }
    function expr(min) {
      let left = prefix();
      for (;;) {
        const t = toks[k];
        if (!t || t.t !== 'op' || !(t.v in BINDS) || BINDS[t.v] <= min) break;
        const bind = BINDS[t.v];
        k++;
        if (t.v === '|') {
          const name = toks[k];
          if (!name || name.t !== 'path') throw new Error('a filter name is missing after "|"');
          k++;
          if (!PIPES[name.v]) throw new Error(`unknown filter "${name.v}". Use one of: ${Object.keys(PIPES).join(', ')}.`);
          const args = [];
          if (isOp('(')) {
            k++;
            if (!isOp(')')) {
              args.push(expr(0));
              while (isOp(',')) { k++; args.push(expr(0)); }
            }
            take(')');
          }
          left = { filter: name.v, a: left, args };
        } else if (t.v === '?') {
          const yes = expr(0);
          take(':');
          left = { op: '?', a: left, b: yes, c: expr(bind - 1) };
        } else {
          left = { op: t.v, a: left, b: expr(bind) };
        }
      }
      return left;
    }
    let tree;
    try {
      if (!toks.length) throw new Error('it is empty');
      tree = expr(0);
      if (k < toks.length) throw new Error(`"${key.slice(toks[k].at)}" doesn't fit there`);
    } catch (e) {
      throw new Error(`can't read "{{${key.trim()}}}": ${e.message}`);
    }
    parsed.set(key, tree);
    return tree;
  }

  function calc(node, scope) {
    if ('lit' in node) return node.lit;
    if (node.path !== undefined) return getPath(scope, node.path);
    if (node.filter) return PIPES[node.filter](calc(node.a, scope), ...node.args.map((x) => calc(x, scope)));
    const a = () => calc(node.a, scope);
    const b = () => calc(node.b, scope);
    switch (node.op) {
      case 'neg': return -num(a());
      case '!': return !truthy(a());
      case '*': return num(a()) * num(b());
      case '/': return num(a()) / num(b());
      case '%': return num(a()) % num(b());
      case '+': return plus(a(), b());
      case '-': return num(a()) - num(b());
      case '==': return same(a(), b());
      case '!=': return !same(a(), b());
      case '>': return order(a(), b()) > 0;
      case '<': return order(a(), b()) < 0;
      case '>=': return order(a(), b()) >= 0;
      case '<=': return order(a(), b()) <= 0;
      case '&&': return truthy(a()) && truthy(b());
      case '||': return truthy(a()) || truthy(b());
      case '?': return truthy(a()) ? b() : calc(node.c, scope);
      default: throw new Error(`unknown operation ${node.op}`);
    }
  }

  function evalExpr(scope, expr) {
    return calc(parseExpr(expr), scope);
  }

  // The "If" step's comparisons, by the names saved in the page.
  const CONDITIONS = {
    is: (a, b) => same(a, b),
    isnt: (a, b) => !same(a, b),
    gt: (a, b) => order(a, b) > 0,
    lt: (a, b) => order(a, b) < 0,
    gte: (a, b) => order(a, b) >= 0,
    lte: (a, b) => order(a, b) <= 0,
    contains: (a, b) => contains(a, b),
    lacks: (a, b) => !contains(a, b),
    empty: (a) => isEmpty(a),
    notempty: (a) => !isEmpty(a),
  };

  // A backslash in front (\{{name}}) shows the braces as they are, for texts that explain them.
  const TEMPLATE = /\\?\{\{\s*([^{}]+?)\s*\}\}/g;
  const ONLY_TEMPLATE = /^\{\{\s*([^{}]+?)\s*\}\}$/;
  const toText = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

  // "Hello {{alias}}" -> "Hello mchen"
  function fill(text, scope, encode) {
    return String(text).replace(TEMPLATE, (whole, expr) => {
      if (whole[0] === '\\') return whole.slice(1);
      const s = toText(evalExpr(scope, expr));
      return encode ? encode(s) : s;
    });
  }

  // Values put inside a URL are URL-encoded. A URL that is only "{{value}}" is used as it is.
  function fillUrl(url, scope) {
    const only = ONLY_TEMPLATE.exec(String(url).trim());
    if (only) return toText(evalExpr(scope, only[1]));
    return fill(url, scope, encodeURIComponent);
  }

  // True when a value named in the text is empty now ("/photo/{{alias}}.svg" before an alias is typed).
  function anyEmpty(text, scope) {
    let empty = false;
    String(text).replace(TEMPLATE, (whole, expr) => {
      if (whole[0] !== '\\') { try { if (toText(evalExpr(scope, expr)) === '') empty = true; } catch (e) { /* the part says what's wrong */ } }
      return '';
    });
    return empty;
  }

  // Fills every string in an object or list. A string that is only "{{value}}" takes the
  // value itself (a number, a list, an object), not its text.
  function fillDeep(value, scope) {
    if (typeof value === 'string') {
      const only = ONLY_TEMPLATE.exec(value.trim());
      if (only) {
        const v = evalExpr(scope, only[1]);
        return v === undefined ? '' : v;
      }
      return fill(value, scope);
    }
    if (Array.isArray(value)) return value.map((x) => fillDeep(x, scope));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = fillDeep(v, scope);
      return out;
    }
    return value;
  }

  // ---------- looks ----------
  // A part's "look" and the page's "look": colors (from the color picker), sizes in pixels,
  // and a few named choices. Only values that pass these checks are ever put into CSS.
  const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|rgba?\(\s*[\d.]+%?(\s*,\s*[\d.]+%?){2,3}\s*\))$/;
  const isColor = (v) => typeof v === 'string' && COLOR_RE.test(v.trim());
  const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const FONTS = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    rounded: 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    serif: 'ui-serif, Georgia, "Times New Roman", serif',
    mono: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace',
  };
  const PART_LOOK = {
    color: 'color', background: 'color', hover: 'color', border: 'color',
    borderWidth: [0, 8], radius: [0, 40], size: [8, 64],
    bold: 'bool', italic: 'bool', align: ['left', 'center', 'right'], shadow: ['none', 'soft', 'strong'],
  };
  const PAGE_LOOK = { accent: 'color', background: 'color', surface: 'color', text: 'color', border: 'color', radius: [0, 24], font: Object.keys(FONTS) };

  function lookOk(kind, v) {
    if (kind === 'color') return isColor(v);
    if (kind === 'bool') return typeof v === 'boolean';
    if (Array.isArray(kind) && typeof kind[0] === 'number') return inRange(v, kind[0], kind[1]);
    return Array.isArray(kind) && kind.includes(v);
  }
  function lookProblems(look, kinds) {
    if (!look || typeof look !== 'object' || Array.isArray(look)) return ['must be an object like { "background": "#2f6bff" }.'];
    const out = [];
    for (const [k, v] of Object.entries(look)) {
      const kind = kinds[k];
      if (!kind) { out.push(`"${k}" isn't a look setting. Use: ${Object.keys(kinds).join(', ')}.`); continue; }
      if (lookOk(kind, v)) continue;
      if (kind === 'color') out.push(`"${k}" must be a color like #2f6bff.`);
      else if (kind === 'bool') out.push(`"${k}" must be true or false.`);
      else if (typeof kind[0] === 'number') out.push(`"${k}" must be a number from ${kind[0]} to ${kind[1]}.`);
      else out.push(`"${k}" must be one of: ${kind.join(', ')}.`);
    }
    return out;
  }
  const good = (look, k, kinds) => look && typeof look === 'object' && look[k] !== undefined && lookOk(kinds[k], look[k]);

  // The CSS properties a part's look sets (read by the part's styles above).
  function lookVars(look) {
    const v = {};
    const has = (k) => good(look, k, PART_LOOK);
    if (has('color')) v['--c-color'] = look.color;
    if (has('background')) {
      v['--c-bg'] = look.background;
      v['--c-hover'] = `color-mix(in srgb, ${look.background} 88%, black)`;
      v['--c-pad'] = '8px';
    }
    if (has('hover')) v['--c-hover'] = look.hover;
    if (has('border')) {
      v['--c-border'] = look.border;
      if (!has('borderWidth')) v['--c-bw'] = '1px';
    }
    if (has('borderWidth')) {
      v['--c-bw'] = `${look.borderWidth}px`;
      if (look.borderWidth > 0) v['--c-pad'] = '8px';
    }
    if (has('radius')) v['--c-radius'] = `${look.radius}px`;
    if (has('size')) v['--c-size'] = `${look.size}px`;
    if (has('bold')) v['--c-weight'] = look.bold ? '700' : '400';
    if (has('italic')) v['--c-italic'] = look.italic ? 'italic' : 'normal';
    if (has('align')) {
      v['--c-align'] = look.align;
      v['--c-justify'] = { left: 'flex-start', center: 'center', right: 'flex-end' }[look.align];
    }
    if (has('shadow')) v['--c-shadow'] = { none: 'none', soft: 'var(--shadow)', strong: 'var(--shadow-strong)' }[look.shadow];
    return v;
  }

  // Dark or light text for a color, so text on an accent color stays readable.
  function textOn(color) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
    if (!m) return undefined;
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? '#111827' : '#ffffff';
  }

  // ---------- checking a page ----------

  function validate(page) {
    const errors = [];
    const warnings = [];
    const err = (m) => errors.push(m);
    const warn = (m) => warnings.push(m);
    if (!page || typeof page !== 'object' || Array.isArray(page)) return { errors: ['The page must be a JSON object.'], warnings };
    if (typeof page.title !== 'string' || !page.title.trim()) err('"title" is missing.');
    if (typeof page.host !== 'string' || !/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(page.host)) {
      err('"host" must look like "https://example.com": no path, and no "/" at the end.');
    } else if (page.host.startsWith('http://') && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(page.host)) {
      warn('"host" uses http://. Most sites use https://.');
    }
    const onSite = page.kind === 'site';
    if (page.kind !== undefined && !['page', 'site'].includes(page.kind)) err('"kind" must be "page" (a page of its own) or "site" (parts on an existing site).');
    if (onSite) {
      if (!Array.isArray(page.match) || !page.match.length || !page.match.every((m) => typeof m === 'string' && /^(https?|\*):\/\/[^/]+\/.*$/.test(m))) {
        err('"match" must list the addresses the parts go on, like "https://example.com/people/*".');
      } else if (typeof page.host === 'string' && page.match.some((m) => !m.startsWith(page.host + '/') && !m.startsWith('*://'))) {
        warn('Some "match" addresses are on another site than "host". Calls to "host" go out with the page\'s own sign-in only on that site.');
      }
    } else if (typeof page.path !== 'string' || !/^\/[A-Za-z0-9._~\-/]*$/.test(page.path) || page.path === '/') {
      err('"path" must start with "/", name a page (not just "/"), and use only letters, digits and - _ . ~ /');
    }
    if (page.theme !== undefined && !['light', 'dark'].includes(page.theme)) err('"theme" must be "light" or "dark".');
    if (page.grid !== undefined && !(Number.isInteger(page.grid) && page.grid >= 8 && page.grid <= 64)) err('"grid" must be a whole number of pixels from 8 to 64.');
    if (page.version !== undefined && !/^\d+\.\d+\.\d+$/.test(String(page.version))) err('"version" must look like "1.2.3".');
    if (page.look !== undefined) for (const m of lookProblems(page.look, PAGE_LOOK)) err(`"look": ${m}`);
    if (page.note !== undefined && typeof page.note !== 'string') err('"note" must be a text.');
    if (page.width !== undefined && !(Number.isInteger(page.width) && page.width >= 4 && page.width <= 400)) err('"width" (how wide the page is, in grid cells) must be a whole number from 4 to 400.');
    if (page.group !== undefined && (typeof page.group !== 'string' || !page.group.trim() || page.group.length > 40 || /[\r\n]/.test(page.group))) err('"group" (where the page sits in the builder\'s list) must be a short name on one line.');
    if (page.libraries !== undefined && !(Array.isArray(page.libraries) && page.libraries.every((f) => typeof f === 'string' && LIB_RE.test(f)))) err('"libraries" must be a list of file names in libs/, like ["dayjs.min.js"].');
    if (!Array.isArray(page.components)) {
      err('"components" must be a list.');
      return { errors, warnings };
    }

    const ids = new Map();
    page.components.forEach((c, i) => {
      const where = c && typeof c.id === 'string' ? `"${c.id}"` : `component ${i + 1}`;
      if (!c || typeof c !== 'object' || Array.isArray(c)) return err(`${where}: must be an object.`);
      if (typeof c.id !== 'string' || !ID_RE.test(c.id)) err(`${where}: "id" must start with a letter and use only letters, digits, - and _.`);
      else if (ids.has(c.id)) err(`"${c.id}" is the id of two components.`);
      else ids.set(c.id, c);
      if (!TYPES.includes(c.type)) err(`${where}: unknown type "${c.type}". Use one of: ${TYPES.join(', ')}.`);
      for (const k of ['x', 'y']) if (!(Number.isInteger(c[k]) && c[k] >= 0)) err(`${where}: "${k}" must be a whole number, 0 or more.`);
      for (const k of ['w', 'h']) if (!(Number.isInteger(c[k]) && c[k] >= 1)) err(`${where}: "${k}" must be a whole number, 1 or more.`);
      if (c.note !== undefined && typeof c.note !== 'string') err(`${where}: "note" must be a text.`);
      if (c.type === 'dropdown' && c.options !== undefined && !Array.isArray(c.options)) err(`${where}: "options" must be a list.`);
      if (c.type === 'badge' && c.tone !== undefined && !TONES.includes(c.tone)) err(`${where}: "tone" must be one of: ${TONES.join(', ')}.`);
      if (c.type === 'image' && c.fit !== undefined && !['contain', 'cover'].includes(c.fit)) err(`${where}: "fit" must be contain or cover.`);
      if (c.type === 'link' && (typeof c.url !== 'string' || !c.url.trim()) && !Array.isArray(c.onClick)) warn(`${where}: the link has no address and no steps, so it does nothing.`);
      if (c.type === 'link' && typeof c.url === 'string' && !c.url.includes('{{') && c.url.trim() && !SAFE_LINK.test(c.url.trim())) err(`${where}: "url" must be a web or mail address (https://..., mailto:...).`);
      if (c.type === 'table' && c.columns !== undefined && !(Array.isArray(c.columns) && c.columns.every((col) => col && typeof col.key === 'string'))) {
        err(`${where}: "columns" must be a list like [{ "key": "user.login", "title": "Login" }].`);
      }
    });

    const checkStep = (s, where) => {
      if (!s || typeof s !== 'object' || Array.isArray(s)) return err(`${where}: must be an object like { "do": "request", ... }.`);
      if (!STEP_TYPES.includes(s.do)) return err(`${where}: unknown "do": "${s.do}". Use one of: ${STEP_TYPES.join(', ')}.`);
      if (s.note !== undefined && typeof s.note !== 'string') err(`${where}: "note" must be a text.`);
      const target = (types) => {
        if (typeof s.target !== 'string' || !ids.has(s.target)) return err(`${where}: "target" must be the id of a component on this page.`);
        const type = ids.get(s.target).type;
        if (types && !types.includes(type)) err(`${where}: "target" must be a ${types.join(' or ')}, not a ${type}.`);
      };
      const checkUrl = () => {
        if (typeof s.url !== 'string' || !s.url.trim()) return err(`${where}: "url" is missing.`);
        if (NO_SITE.test(s.url)) return err(`${where}: "url" has no site after "https://". Write the whole address, like https://example.com/api.`);
        if (!/^\s*((https?:)?\/\/|\/|\{\{)/i.test(s.url)) warn(`${where}: "url" doesn't start with https:// or /, so it's read as an address on the page's own site.`);
      };
      // Every {{...}} in the step's texts, and its "from" path, must read.
      const exprs = (v) => {
        if (typeof v === 'string') {
          for (const m of v.matchAll(/(?<!\\)\{\{\s*([^{}]+?)\s*\}\}/g)) {
            try { parseExpr(m[1]); } catch (e) { err(`${where}: ${e.message}`); }
          }
        } else if (Array.isArray(v)) v.forEach(exprs);
        else if (v && typeof v === 'object') Object.values(v).forEach(exprs);
      };
      for (const [k, v] of Object.entries(s)) {
        if (k === 'do' || k === 'note' || (INNER[s.do] || []).includes(k) || (s.do === 'code' && k === 'code')) continue; // JavaScript and notes may hold {{ of their own
        if ((k === 'from' || k === 'test') && typeof v === 'string') {
          try { parseExpr(v); } catch (e) { err(`${where}: ${e.message.replace(/^can't read "\{\{(.*)\}\}"/, `can't read "${k}": "$1"`)}`); }
        } else exprs(v);
      }
      for (const key of INNER[s.do] || []) {
        if (s[key] === undefined) continue;
        if (!Array.isArray(s[key])) { err(`${where}: "${key}" must be a list of steps.`); continue; }
        s[key].forEach((inner, n) => checkStep(inner, `${where} > ${key} step ${n + 1}`));
      }
      if (SITE_STEPS.includes(s.do)) {
        if (typeof s.selector !== 'string' || !s.selector.trim()) err(`${where}: "selector" (which part of the site, like #search) is missing.`);
        if (page.kind !== 'site') warn(`${where}: "${s.do}" works on a site's own page, so it only does something on a page on a site.`);
      }
      switch (s.do) {
        case 'request':
          checkUrl();
          if (s.method !== undefined && !/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i.test(String(s.method))) err(`${where}: "method" must be GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS.`);
          if (s.headers !== undefined && (typeof s.headers !== 'object' || s.headers === null || Array.isArray(s.headers))) err(`${where}: "headers" must be an object like { "Name": "value" }.`);
          if (s.as !== undefined && (typeof s.as !== 'string' || !ID_RE.test(s.as))) err(`${where}: "as" must start with a letter and use only letters, digits, - and _.`);
          else if (typeof s.as === 'string' && ids.has(s.as)) warn(`${where}: "as": "${s.as}" hides the component with that id in later steps.`);
          break;
        case 'set':
          target();
          if (s.from === undefined && s.value === undefined) err(`${where}: give "from" (a path such as "response.json.items") or "value".`);
          break;
        case 'options':
          target(['dropdown']);
          if (typeof s.from !== 'string') err(`${where}: "from" must be a path to a list, such as "response.json.items".`);
          break;
        case 'click':
          target(['button']);
          break;
        case 'status':
          if (typeof s.text !== 'string') err(`${where}: "text" is missing.`);
          break;
        case 'copy':
          if (s.from === undefined && s.value === undefined) err(`${where}: give "from" or "value".`);
          if (s.format !== undefined && !['text', 'table'].includes(s.format)) err(`${where}: "format" must be text or table.`);
          break;
        case 'open':
          checkUrl();
          break;
        case 'addrow':
          target(['table']);
          if (s.from === undefined && s.value === undefined) err(`${where}: give "from" (a path) or "value" (the row's fields).`);
          break;
        case 'if':
          if (s.test === undefined) {
            if (!Object.prototype.hasOwnProperty.call(CONDITIONS, s.op)) err(`${where}: "op" must be one of: ${Object.keys(CONDITIONS).join(', ')}.`);
            if (typeof s.left !== 'string') err(`${where}: "left" (the value to look at) is missing.`);
          } else if (typeof s.test !== 'string') err(`${where}: "test" must be a text like "response.status == 404".`);
          break;
        case 'each':
          if (typeof s.in !== 'string' || !s.in.trim()) err(`${where}: "in" (the list, like "{{response.json.items}}") is missing.`);
          if (s.as !== undefined && (typeof s.as !== 'string' || !ID_RE.test(s.as))) err(`${where}: "as" must start with a letter and use only letters, digits, - and _.`);
          if (s.wait !== undefined && !(typeof s.wait === 'number' && s.wait >= 0 && s.wait <= 600)) err(`${where}: "wait" must be a number of seconds from 0 to 600.`);
          break;
        case 'code':
          if (typeof s.code !== 'string' || !s.code.trim()) err(`${where}: "code" (the JavaScript to run) is missing.`);
          if (s.as !== undefined && (typeof s.as !== 'string' || !ID_RE.test(s.as))) err(`${where}: "as" (the name to keep the result under) must start with a letter and use only letters, digits, - and _.`);
          else if (s.as !== undefined && ids.has(s.as)) warn(`${where}: "as": "${s.as}" hides the component with that id in later steps.`);
          break;
        case 'keep':
          if (typeof s.name !== 'string' || !ID_RE.test(s.name)) err(`${where}: "name" must start with a letter and use only letters, digits, - and _.`);
          else if (ids.has(s.name)) warn(`${where}: "name": "${s.name}" hides the component with that id in later steps.`);
          if (s.from === undefined && s.value === undefined) err(`${where}: give "from" (a path) or "value".`);
          break;
        case 'wait':
          if (!(typeof s.seconds === 'number' && s.seconds >= 0 && s.seconds <= 600)) err(`${where}: "seconds" must be a number from 0 to 600.`);
          break;
        case 'confirm':
          if (typeof s.text !== 'string' || !s.text.trim()) err(`${where}: "text" (the question) is missing.`);
          break;
        case 'notify':
          if (typeof s.text !== 'string' || !s.text.trim()) err(`${where}: "text" (what the notification says) is missing.`);
          break;
        case 'sound':
          if (s.kind !== undefined && !SOUNDS.includes(s.kind)) err(`${where}: "kind" must be one of: ${SOUNDS.join(', ')}.`);
          break;
        case 'tab':
          if (s.title === undefined && s.badge === undefined && !s.blink) err(`${where}: give a "title", a "badge" (a count on the tab's icon) or "blink": true.`);
          break;
        case 'read':
          if (typeof s.as !== 'string' || !ID_RE.test(s.as)) err(`${where}: "as" (the name to keep it under) must start with a letter and use only letters, digits, - and _.`);
          break;
        case 'fill':
          if (s.value === undefined) err(`${where}: "value" (what to type) is missing.`);
          break;
        case 'highlight':
          if (s.color !== undefined && !isColor(s.color)) err(`${where}: "color" must be a color like #fff3b0.`);
          break;
        case 'waitfor':
          if (s.seconds !== undefined && !inRange(s.seconds, 0, 600)) err(`${where}: "seconds" must be a number from 0 to 600.`);
          break;
        case 'download':
          if (typeof s.name !== 'string' || !s.name.trim() || /[\\/]/.test(s.name)) err(`${where}: "name" must be a file name like rows.csv.`);
          if (s.format !== undefined && !FORMATS.includes(s.format)) err(`${where}: "format" must be one of: ${FORMATS.join(', ')}.`);
          if (s.from === undefined && s.value === undefined) err(`${where}: give "from" (a path) or "value".`);
          break;
      }
    };

    page.components.forEach((c) => {
      if (!c || typeof c !== 'object') return;
      if (c.look !== undefined) for (const m of lookProblems(c.look, PART_LOOK)) err(`"${c.id}" look: ${m}`);
      for (const key of ['text', 'title', 'placeholder', 'value', 'url', 'src', 'max', 'rows']) {
        if (typeof c[key] !== 'string') continue;
        for (const m of c[key].matchAll(/(?<!\\)\{\{\s*([^{}]+?)\s*\}\}/g)) {
          try { parseExpr(m[1]); } catch (e) { err(`"${c.id}" ${key}: ${e.message}`); }
        }
      }
      if (c.place !== undefined) {
        const pl = c.place;
        if (!pl || typeof pl !== 'object' || !['in', 'float', 'fixed'].includes(pl.mode)) err(`"${c.id}": "place" must be like { "mode": "in", "anchor": "#search", "where": "after" } (mode: in, float or fixed).`);
        else if (pl.mode === 'in' && (typeof pl.anchor !== 'string' || !pl.anchor.trim())) err(`"${c.id}": a part in the page needs "anchor", the site element it goes next to: type a CSS selector in Next to, or drag the part onto the site with Design on the site.`);
        else if (pl.mode === 'in' && pl.where !== undefined && !['before', 'after', 'start', 'end'].includes(pl.where)) err(`"${c.id}": "where" must be before, after, start or end.`);
        for (const k of ['dx', 'dy', 'left', 'right', 'top', 'bottom', 'margin']) if (pl && pl[k] !== undefined && !inRange(pl[k], -100000, 100000)) err(`"${c.id}": "place.${k}" must be a number of pixels.`);
        if (pl && pl.each !== undefined && (typeof pl.each !== 'boolean' || pl.mode !== 'in')) err(`"${c.id}": "place.each" (one copy in every match) must be true or false, and only In the page.`);
        if (!onSite) warn(`"${c.id}": "place" only matters on a page on a site.`);
      }
      if (c.key !== undefined && (typeof c.key !== 'string' || !KEY_RE.test(c.key))) err(`"${c.id}": "key" must be a shortcut like Ctrl+Shift+K or Alt+F2.`);
      if (c.menu !== undefined && typeof c.menu !== 'boolean') err(`"${c.id}": "menu" must be true or false.`);
      for (const ev of ALL_EVENTS) {
        if (c[ev] === undefined) continue;
        if (!(EVENTS[c.type] || []).includes(ev)) warn(`"${c.id}": a ${c.type} doesn't use "${ev}".`);
        if (!Array.isArray(c[ev])) {
          err(`"${c.id}": "${ev}" must be a list of steps.`);
          continue;
        }
        c[ev].forEach((s, n) => checkStep(s, `"${c.id}" ${ev} step ${n + 1}`));
      }
    });
    for (const ev of PAGE_EVENTS) {
      if (page[ev] === undefined) continue;
      if (!Array.isArray(page[ev])) { err(`"${ev}" must be a list of steps.`); continue; }
      page[ev].forEach((s, n) => checkStep(s, `page ${ev} step ${n + 1}`));
    }
    if (page.every !== undefined && !inRange(page.every, 0.01, 1440)) err('"every" must be a number of minutes from 0.01 to 1440.');
    if (Array.isArray(page.onTimer) && page.onTimer.length && page.every === undefined) warn('The page has "Every few minutes" steps but no "every": they never run.');
    if (onSite) {
      const list = page.components.filter((c) => c && typeof c === 'object' && typeof c.id === 'string');
      for (const c of list) if (topOf(c, list) === c && c.place === undefined) warn(`"${c.id}" isn't on the site yet: put it there with Design on the site (in the file: give it a "place").`);
    }
    const keys = page.components.filter((c) => c && typeof c.key === 'string').map((c) => c.key);
    for (const k of new Set(keys.filter((k, n) => keys.indexOf(k) !== n))) err(`Two buttons use the shortcut ${k}.`);
    return { errors, warnings };
  }

  // ---------- look ----------

  // Each part's look comes from --c-* properties set from its "look" settings (see lookVars),
  // with the theme's colors as the defaults. The page's own "look" sets the theme colors.
  const CSS = `
:host { display: block; }
.bn-root {
  --g: 24px; --r: 6px; --r-lg: 10px;
  --mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  --soft: color-mix(in srgb, var(--surface) 94%, var(--text));
  --line: color-mix(in srgb, var(--border) 60%, var(--surface));
  --muted: color-mix(in srgb, var(--text) 60%, var(--surface));
  --accent-hover: color-mix(in srgb, var(--accent) 84%, black);
  --accent-soft: color-mix(in srgb, var(--accent) 14%, var(--surface));
  font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  color: var(--text); background: var(--bg);
  box-sizing: border-box; padding: 16px; overflow: auto;
  -webkit-font-smoothing: antialiased;
}
.bn-root.page { min-height: 100vh; }
.bn-root.site { padding: 0; background: transparent; overflow: visible; position: relative; display: block; }
.bn-root:not(.page) { background: transparent; } /* inside the builder, the stage behind shows the page's color and grid */
.bn-root.theme-light {
  --bg: #f6f7f9; --surface: #ffffff; --border: #cfd5de; --text: #1f2733;
  --accent: #2f6bff; --on-accent: #ffffff;
  --grid: rgba(100, 116, 139, 0.34); --err: #c8322b; --ok: #1a7f4b; --kept: #9a6700;
  --shadow: 0 1px 2px rgba(16, 24, 40, 0.06), 0 1px 3px rgba(16, 24, 40, 0.04);
  --shadow-strong: 0 8px 22px rgba(16, 24, 40, 0.16), 0 2px 6px rgba(16, 24, 40, 0.08);
}
.bn-root.theme-dark {
  --bg: #14161a; --surface: #1d2026; --border: #3d4450; --text: #e4e7ec;
  --accent: #5b8cff; --on-accent: #0b1020;
  --grid: rgba(148, 163, 184, 0.3); --err: #ff7b72; --ok: #56d38a; --kept: #e3b341;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  --shadow-strong: 0 10px 26px rgba(0, 0, 0, 0.55);
}
.bn-canvas { position: relative; }
.bn-root.page .bn-canvas { margin: 0 auto; } /* an exported page sits in the middle of the window, left to right */
.bn-canvas.grid {
  background-image: radial-gradient(circle, var(--grid) 1px, transparent 1.5px);
  background-size: var(--g) var(--g);
  background-position: calc(var(--g) / -2) calc(var(--g) / -2);
}
.bn-c { position: absolute; box-sizing: border-box; }
.bn-c * { box-sizing: border-box; font: inherit; }
.bn-c.styled { font-size: var(--c-size, inherit); font-weight: var(--c-weight, inherit); font-style: var(--c-italic, normal); }
.bn-panel { color: var(--c-color, var(--text)); background: var(--c-bg, var(--surface)); border: var(--c-bw, 1px) solid var(--c-border, var(--line)); border-radius: var(--c-radius, var(--r-lg)); box-shadow: var(--c-shadow, var(--shadow)); overflow: hidden; }
.bn-titlebar { height: var(--g); line-height: calc(var(--g) - 1px); padding: 0 10px; font-weight: 600; text-align: var(--c-align, left); background: var(--soft); border-bottom: 1px solid var(--line); color: inherit; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bn-groupbox { background: var(--c-bg, transparent); border: var(--c-bw, 1px) solid var(--c-border, var(--border)); border-radius: var(--c-radius, 8px); box-shadow: var(--c-shadow, none); }
.bn-grouptitle { position: absolute; top: -0.75em; left: 10px; padding: 0 5px; font-size: 12px; font-weight: 600; background: var(--bg); color: var(--c-color, var(--muted)); white-space: nowrap; border-radius: 4px; }
.bn-label { display: flex; align-items: center; justify-content: var(--c-justify, flex-start); text-align: var(--c-align, left); white-space: pre-wrap; overflow: hidden;
  color: var(--c-color, var(--text)); background: var(--c-bg, transparent); border: var(--c-bw, 0px) solid var(--c-border, transparent); border-radius: var(--c-radius, 0px); padding: 0 var(--c-pad, 0px); box-shadow: var(--c-shadow, none); }
.bn-textbox input, .bn-textbox textarea, .bn-dropdown select {
  width: 100%; height: 100%; margin: 0; padding: 0 8px; text-align: var(--c-align, left);
  color: var(--c-color, var(--text)); background: var(--c-bg, var(--surface)); border: var(--c-bw, 1px) solid var(--c-border, var(--border)); border-radius: var(--c-radius, var(--r)); box-shadow: var(--c-shadow, none);
  outline: none; transition: border-color 0.12s, box-shadow 0.12s;
}
.bn-textbox input::placeholder, .bn-textbox textarea::placeholder { color: var(--muted); opacity: 0.85; }
.bn-textbox textarea { padding: 5px 8px; resize: none; }
.bn-textbox input:hover, .bn-textbox textarea:hover, .bn-dropdown select:hover { border-color: var(--c-border, var(--muted)); }
.bn-textbox input:focus, .bn-textbox textarea:focus, .bn-dropdown select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.bn-dropdown select { cursor: pointer; padding: 0 4px; }
.bn-checkbox { display: flex; align-items: center; justify-content: var(--c-justify, flex-start); gap: 8px; cursor: pointer; user-select: none;
  color: var(--c-color, var(--text)); background: var(--c-bg, transparent); border: var(--c-bw, 0px) solid var(--c-border, transparent); border-radius: var(--c-radius, 0px); padding: 0 var(--c-pad, 0px); }
.bn-checkbox input { width: 15px; height: 15px; margin: 0; accent-color: var(--accent); }
.bn-button {
  font: inherit; width: 100%; height: 100%; margin: 0; padding: 0 10px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: var(--c-align, center);
  font-weight: var(--c-weight, 500) !important;
  color: var(--c-color, var(--text)); background: var(--c-bg, var(--surface)); border: var(--c-bw, 1px) solid var(--c-border, var(--border)); border-radius: var(--c-radius, var(--r)); box-shadow: var(--c-shadow, var(--shadow));
  transition: background 0.12s, border-color 0.12s, filter 0.12s;
}
.bn-button:hover { background: var(--c-hover, var(--soft)); }
.bn-button.primary { color: var(--c-color, var(--on-accent)); background: var(--c-bg, var(--accent)); border-color: var(--c-border, var(--accent)); }
.bn-button.primary:hover { background: var(--c-hover, var(--accent-hover)); border-color: var(--c-border, var(--accent-hover)); }
.bn-button:active { filter: brightness(0.92); }
.bn-button.busy { cursor: progress; filter: brightness(0.92); }
.bn-button:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--accent-soft); }
.bn-table { overflow: auto; color: var(--c-color, var(--text)); background: var(--c-bg, var(--surface)); border: var(--c-bw, 1px) solid var(--c-border, var(--line)); border-radius: var(--c-radius, 8px); box-shadow: var(--c-shadow, var(--shadow)); }
.bn-table table { width: 100%; border-collapse: collapse; }
.bn-table th { position: sticky; top: 0; text-align: left; font-size: 12px; font-weight: 600; color: var(--muted); padding: 6px 10px; background: var(--soft); border-bottom: 1px solid var(--line); white-space: nowrap; }
.bn-table td { padding: 5px 10px; border-bottom: 1px solid var(--line); vertical-align: top; max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bn-table tbody tr { cursor: pointer; }
.bn-table tbody tr:hover { background: var(--soft); }
.bn-table tbody tr.selected { background: var(--accent-soft); }
.bn-empty, .bn-status .idle { padding: 6px 10px; color: var(--muted); }
.bn-json { margin: 0; padding: 8px 10px; overflow: auto; white-space: pre; font-family: var(--mono) !important; font-size: var(--c-size, 12px) !important;
  color: var(--c-color, var(--text)); background: var(--c-bg, var(--surface)); border: var(--c-bw, 1px) solid var(--c-border, var(--line)); border-radius: var(--c-radius, 8px); box-shadow: var(--c-shadow, none); }
.bn-status { overflow: auto; padding: 4px 0; font-family: var(--mono) !important; font-size: var(--c-size, 12px) !important; line-height: 1.5;
  color: var(--c-color, var(--text)); background: var(--c-bg, var(--surface)); border: var(--c-bw, 1px) solid var(--c-border, var(--line)); border-radius: var(--c-radius, 8px); box-shadow: var(--c-shadow, none); }
.bn-status div { padding: 1px 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bn-status .idle { font: inherit; }
.bn-status .ok { color: var(--ok); }
.bn-status .err { color: var(--err); }
.bn-status .kept { color: var(--kept); }
.bn-divider { display: flex; align-items: center; }
.bn-divider::before { content: ''; flex: 1; height: var(--c-bw, 1px); background: var(--c-border, var(--line)); border-radius: 1px; }
.bn-date input { cursor: text; }
.bn-date input::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.6; }
.bn-link { display: flex; align-items: center; justify-content: var(--c-justify, flex-start); color: var(--c-color, var(--accent)); font-weight: var(--c-weight, 500); text-decoration: none; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bn-link:hover { text-decoration: underline; }
.bn-link:not([href]) { color: var(--c-color, var(--text)); }
.bn-badge { display: flex; align-items: center; justify-content: var(--c-justify, flex-start); overflow: hidden; }
.bn-badge span { max-width: 100%; padding: 2px 10px; border-radius: var(--c-radius, 999px); font-size: var(--c-size, 12px); font-weight: var(--c-weight, 600); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border: var(--c-bw, 0px) solid var(--c-border, transparent); }
.bn-badge .tone-neutral { background: var(--c-bg, var(--soft)); color: var(--c-color, var(--muted)); }
.bn-badge .tone-blue { background: var(--c-bg, var(--accent-soft)); color: var(--c-color, var(--accent)); }
.bn-badge .tone-green { background: var(--c-bg, color-mix(in srgb, var(--ok) 15%, var(--surface))); color: var(--c-color, var(--ok)); }
.bn-badge .tone-red { background: var(--c-bg, color-mix(in srgb, var(--err) 14%, var(--surface))); color: var(--c-color, var(--err)); }
.bn-badge .tone-yellow { background: var(--c-bg, color-mix(in srgb, #d69e2e 20%, var(--surface))); color: var(--c-color, #9a6700); }
.bn-progress { display: flex; align-items: center; gap: 10px; }
.bn-progress .track { flex: 1; height: 8px; border-radius: 999px; background: var(--soft); border: 1px solid var(--line); overflow: hidden; }
.bn-progress .fill { height: 100%; width: 0; border-radius: inherit; background: var(--c-bg, var(--accent)); transition: width 0.25s ease; }
.bn-progress .pct { min-width: 38px; text-align: right; font-size: 12px; color: var(--c-color, var(--muted)); font-variant-numeric: tabular-nums; }
.bn-image { overflow: hidden; background: var(--c-bg, transparent); border: var(--c-bw, 0px) solid var(--c-border, transparent); border-radius: var(--c-radius, 8px); box-shadow: var(--c-shadow, none); }
.bn-image img { display: block; width: 100%; height: 100%; }
.bn-file { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 12px; cursor: pointer; text-align: center;
  color: var(--c-color, var(--muted)); background: var(--c-bg, var(--soft)); border: var(--c-bw, 1.5px) dashed var(--c-border, var(--border)); border-radius: var(--c-radius, 8px); overflow: hidden; }
.bn-file:hover, .bn-file.over { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.bn-file.loaded { border-style: solid; color: var(--c-color, var(--text)); }
.bn-file input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.bn-file .words { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bn-unknown { border: 1px dashed var(--err); border-radius: 6px; color: var(--err); padding: 2px 6px; overflow: hidden; }
`;

  // ---------- components ----------

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function option(o) {
    if (o && typeof o === 'object') {
      const value = toText(o.value !== undefined ? o.value : o.label);
      return { value, label: toText(o.label !== undefined ? o.label : o.value) };
    }
    return { value: toText(o), label: toText(o) };
  }

  function autoColumns(rows) {
    const first = rows.find((r) => r != null);
    if (!first || typeof first !== 'object' || Array.isArray(first)) return [{ key: 'value', title: 'value' }];
    const keys = [];
    for (const r of rows.slice(0, 20)) {
      if (r && typeof r === 'object') for (const k of Object.keys(r)) if (!keys.includes(k)) keys.push(k);
    }
    return keys.slice(0, 12).map((key) => ({ key }));
  }

  function cellText(row, key) {
    if (row == null || typeof row !== 'object') return key === 'value' ? toText(row) : '';
    return toText(getPath(row, key));
  }

  const BUILDERS = {
    panel(c) {
      const e = el('div', 'bn-panel');
      if (c.title) e.append(el('div', 'bn-titlebar', c.title));
      return { el: e };
    },

    groupbox(c) {
      const e = el('div', 'bn-groupbox');
      if (c.title) e.append(el('span', 'bn-grouptitle', c.title));
      return { el: e };
    },

    label(c, app) {
      const e = el('div', 'bn-label');
      let override;
      const show = () => { e.textContent = override !== undefined ? toText(override) : app.fill(c.text || ''); };
      return { el: e, get: () => e.textContent, set: (v) => { override = v; show(); }, refresh: show };
    },

    textbox(c, app) {
      const e = el('div', 'bn-textbox');
      const input = c.multiline ? el('textarea') : el('input');
      if (!c.multiline) input.type = c.password ? 'password' : 'text';
      input.placeholder = c.placeholder || '';
      input.spellcheck = false;
      input.autocomplete = 'off';
      const remember = c.remember !== false && !c.password;
      const saved = remember ? app.load(c.id) : undefined;
      input.value = saved != null ? String(saved) : c.value != null ? toText(c.value) : '';
      input.addEventListener('input', () => {
        if (remember) app.save(c.id, input.value);
        app.changed();
      });
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && c.onEnter && (!c.multiline || ev.metaKey || ev.ctrlKey)) {
          ev.preventDefault();
          app.run(c.onEnter, c.id);
        }
      });
      e.append(input);
      return {
        el: e,
        get: () => input.value,
        set: (v) => { input.value = toText(v); if (remember) app.save(c.id, input.value); },
      };
    },

    dropdown(c, app) {
      const e = el('div', 'bn-dropdown');
      const select = el('select');
      e.append(select);
      const remember = c.remember !== false;
      const setOptions = (list) => {
        const current = select.value;
        select.textContent = '';
        for (const o of list || []) {
          const { value, label } = option(o);
          const opt = el('option', '', label);
          opt.value = value;
          select.append(opt);
        }
        if ([...select.options].some((o) => o.value === current)) select.value = current;
      };
      setOptions(c.options);
      const saved = remember ? app.load(c.id) : undefined;
      if (saved != null && [...select.options].some((o) => o.value === String(saved))) select.value = String(saved);
      else if (c.value != null) select.value = toText(c.value);
      select.addEventListener('change', () => {
        if (remember) app.save(c.id, select.value);
        app.changed();
        if (c.onChange) app.run(c.onChange, c.id);
      });
      return {
        el: e,
        get: () => select.value,
        set: (v) => { select.value = toText(v); if (remember) app.save(c.id, select.value); },
        setOptions,
      };
    },

    checkbox(c, app) {
      const e = el('label', 'bn-checkbox');
      const box = el('input');
      box.type = 'checkbox';
      const remember = c.remember !== false;
      const saved = remember ? app.load(c.id) : undefined;
      box.checked = saved != null ? String(saved) === 'true' : !!c.value;
      e.append(box, el('span', '', c.text || ''));
      box.addEventListener('change', () => {
        if (remember) app.save(c.id, String(box.checked));
        app.changed();
        if (c.onChange) app.run(c.onChange, c.id);
      });
      return {
        el: e,
        get: () => box.checked,
        set: (v) => { box.checked = v === true || v === 'true'; if (remember) app.save(c.id, String(box.checked)); },
      };
    },

    button(c, app) {
      const e = el('button', 'bn-button' + (c.style === 'primary' ? ' primary' : ''));
      e.type = 'button';
      const show = () => { e.textContent = app.fill(c.text || c.id); };
      let running = null;
      // Runs the button's steps, as a click does. A button that is already running isn't started twice.
      const press = () => {
        if (running) return running;
        e.classList.add('busy');
        running = app.run(c.onClick, c.id).finally(() => {
          running = null;
          e.classList.remove('busy');
        });
        return running;
      };
      e.addEventListener('click', () => { press(); });
      show();
      return { el: e, refresh: show, press };
    },

    table(c, app) {
      const e = el('div', 'bn-table');
      let rows = [];
      let selected = -1;
      const draw = () => {
        const top = e.scrollTop;
        e.textContent = '';
        if (!rows.length) {
          e.append(el('div', 'bn-empty', c.empty || 'No rows'));
          return;
        }
        const cols = Array.isArray(c.columns) && c.columns.length ? c.columns : autoColumns(rows);
        const table = el('table');
        const head = el('tr');
        for (const col of cols) head.append(el('th', '', col.title || col.key));
        const thead = el('thead');
        thead.append(head);
        table.append(thead);
        const body = el('tbody');
        rows.forEach((row, i) => {
          const tr = el('tr', i === selected ? 'selected' : '');
          for (const col of cols) {
            const text = cellText(row, col.key);
            const td = el('td', '', text);
            td.title = text;
            tr.append(td);
          }
          tr.addEventListener('click', () => {
            selected = i;
            draw();
            app.changed();
            if (c.onSelect) app.run(c.onSelect, c.id);
          });
          body.append(tr);
        });
        table.append(body);
        e.append(table);
        e.scrollTop = top;
      };
      draw();
      // "rows" that is only {{...}} follows what it names: the table is drawn again when that changes.
      let fed;
      const follow = () => {
        if (typeof c.rows !== 'string' || !ONLY_TEMPLATE.test(c.rows.trim())) return;
        const v = app.fillValue(c.rows);
        const now = JSON.stringify(v);
        if (now === fed) return;
        fed = now;
        rows = Array.isArray(v) ? v.slice() : v == null || v === '' ? [] : [v];
        selected = -1;
        draw();
      };
      return {
        el: e,
        refresh: follow,
        // The rows, plus "selected" (the clicked row) and "selectedIndex", for {{table.selected.x}}.
        get: () => Object.assign(rows.slice(), { selected: selected >= 0 ? rows[selected] : undefined, selectedIndex: selected }),
        set: (v) => {
          rows = Array.isArray(v) ? v.slice() : v == null || v === '' ? [] : [v];
          selected = -1;
          draw();
        },
        addRow: (row) => {
          rows.push(row);
          draw();
        },
      };
    },

    divider() {
      return { el: el('div', 'bn-divider') };
    },

    badge(c, app) {
      const e = el('div', 'bn-badge');
      const pill = el('span', `tone-${TONES.includes(c.tone) ? c.tone : 'neutral'}`);
      e.append(pill);
      let override;
      const show = () => { pill.textContent = override !== undefined ? toText(override) : app.fill(c.text || ''); pill.hidden = pill.textContent === ''; };
      return { el: e, get: () => pill.textContent, set: (v) => { override = v; show(); }, refresh: show, held: () => (override !== undefined ? { value: override } : null) };
    },

    date(c, app) {
      const e = el('div', 'bn-textbox bn-date');
      const input = el('input');
      input.type = 'date';
      const asDay = (v) => (isBlank(v) ? '' : /^\d{4}-\d{2}-\d{2}$/.test(toText(v)) ? toText(v) : formatDate(v, 'YYYY-MM-DD'));
      const remember = c.remember !== false;
      const saved = remember ? app.load(c.id) : undefined;
      // A remembered empty date doesn't count: the starting date shows instead.
      input.value = !isBlank(saved) ? String(saved) : c.value != null ? asDay(app.fillValue(c.value)) : '';
      input.addEventListener('change', () => {
        if (remember) app.save(c.id, input.value);
        app.changed();
        if (c.onChange) app.run(c.onChange, c.id);
      });
      e.append(input);
      return { el: e, get: () => input.value, set: (v) => { input.value = asDay(v); if (remember) app.save(c.id, input.value); } };
    },

    link(c, app) {
      const e = el('a', 'bn-link');
      let override;
      const show = () => {
        e.textContent = app.fill(c.text || c.url || c.id);
        const url = override !== undefined ? toText(override) : c.url ? app.fillUrl(c.url) : '';
        if (url && SAFE_LINK.test(url.trim())) e.href = url;
        else e.removeAttribute('href');
        if (c.newTab !== false) { e.target = '_blank'; e.rel = 'noopener'; } else e.removeAttribute('target');
      };
      e.addEventListener('click', (ev) => {
        if (!c.onClick) return;
        ev.preventDefault(); // the steps run first, then the address opens
        app.run(c.onClick, c.id).then((ok) => {
          if (ok === false || !e.href) return;
          if (c.newTab !== false) window.open(e.href, '_blank', 'noopener');
          else location.href = e.href;
        });
      });
      show();
      return { el: e, get: () => e.getAttribute('href') || '', set: (v) => { override = v; show(); }, refresh: show, held: () => (override !== undefined ? { value: override } : null) };
    },

    progress(c, app) {
      const e = el('div', 'bn-progress');
      const track = el('div', 'track');
      const bar = el('div', 'fill');
      const pct = el('span', 'pct');
      track.append(bar);
      e.append(track);
      if (c.showText !== false) e.append(pct);
      let override;
      let now = 0;
      const show = () => {
        let v = override !== undefined ? override : app.fillValue(c.value === undefined ? 0 : c.value);
        const max = num(app.fillValue(c.max === undefined || c.max === '' ? 100 : c.max)) || 100;
        v = num(v);
        now = Number.isFinite(v) ? v : 0;
        const p = Math.max(0, Math.min(100, (now / max) * 100));
        bar.style.width = `${p}%`;
        pct.textContent = `${Math.round(p)}%`;
      };
      return { el: e, get: () => now, set: (v) => { override = v; show(); }, refresh: show, held: () => (override !== undefined ? { value: override } : null) };
    },

    image(c, app) {
      const e = el('div', 'bn-image');
      const img = el('img');
      img.alt = c.alt || '';
      img.style.objectFit = c.fit === 'cover' ? 'cover' : 'contain';
      img.referrerPolicy = 'no-referrer';
      e.append(img);
      let override;
      let shown = '';            // the address the part shows
      const fetched = new Map(); // addresses the site refused directly -> the picture, fetched another way
      const show = () => {
        // An address with a value that is still empty ("/photo/{{alias}}.svg") is no picture yet.
        const src = override !== undefined ? toText(override) : c.src && !(app.anyEmpty && app.anyEmpty(c.src)) ? app.fillUrl(c.src) : '';
        if (src && /^(https?:|data:image\/|\/)/i.test(src.trim())) {
          if (shown !== src) { shown = src; img.src = fetched.get(src) || src; }
          img.hidden = false;
        } else { shown = ''; img.removeAttribute('src'); img.hidden = true; }
      };
      // A picture the site won't give to this page directly (it wants the sign-in the browser
      // only sends from the site's own pages) is fetched through Tampermonkey instead.
      img.addEventListener('error', async () => {
        const src = shown;
        if (!app.fetchImage || !src || /^data:/i.test(src) || fetched.has(src)) return;
        fetched.set(src, ''); // one try per address
        try {
          const data = await app.fetchImage(src);
          if (typeof data === 'string' && /^data:image\//i.test(data)) {
            fetched.set(src, data);
            if (shown === src) img.src = data;
          }
        } catch (err) { fetched.delete(src); /* the picture stays empty; the next time it shows, it tries again */ }
      });
      return { el: e, get: () => shown, set: (v) => { override = v; show(); }, refresh: show, held: () => (override !== undefined ? { value: override } : null) };
    },

    file(c, app) {
      const e = el('label', 'bn-file');
      const input = el('input');
      input.type = 'file';
      if (c.accept) input.accept = c.accept;
      const words = el('span', 'words', c.text || 'Choose a file or drop it here');
      e.append(input, words);
      let value = '';
      const load = async (f) => {
        const text = await f.text();
        const csv = /\.(csv|tsv)$/i.test(f.name) || (!/\.json$/i.test(f.name) && /csv|tab-separated/.test(f.type));
        if (csv) value = parseCSV(text, /\.tsv$/i.test(f.name) ? '\t' : ',');
        else if (/\.json$/i.test(f.name)) { try { value = JSON.parse(text); } catch (err) { value = text; } } else value = text;
        words.textContent = `${f.name}${Array.isArray(value) ? ` (${value.length} rows)` : ''}`;
        e.classList.add('loaded');
        app.changed();
        if (c.onChange) app.run(c.onChange, c.id);
      };
      input.addEventListener('change', () => { if (input.files && input.files[0]) load(input.files[0]); });
      e.addEventListener('dragover', (ev) => { ev.preventDefault(); e.classList.add('over'); });
      e.addEventListener('dragleave', () => e.classList.remove('over'));
      e.addEventListener('drop', (ev) => {
        ev.preventDefault();
        e.classList.remove('over');
        const f = ev.dataTransfer && ev.dataTransfer.files[0];
        if (f) load(f);
      });
      return { el: e, get: () => value, set: (v) => { value = v; if (isBlank(v)) { words.textContent = c.text || 'Choose a file or drop it here'; e.classList.remove('loaded'); } } };
    },

    json(c, app) {
      const e = el('pre', 'bn-json');
      // A "value" that is only {{...}} follows what it names: the box is drawn again when that changes.
      const live = typeof c.value === 'string' && ONLY_TEMPLATE.test(c.value.trim());
      let value = live ? undefined : c.value;
      let fed;
      const show = () => { e.textContent = value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value, null, 2); };
      const follow = () => {
        if (!live) return;
        const v = app.fillValue(c.value);
        const now = JSON.stringify(v);
        if (now === fed) return;
        fed = now;
        value = v;
        show();
      };
      show();
      return { el: e, get: () => value, set: (v) => { value = v; show(); }, refresh: follow };
    },

    status(c, app) {
      const e = el('div', 'bn-status');
      const show = () => {
        e.textContent = '';
        if (!app.log.length) e.append(el('div', 'idle', c.text || 'Ready'));
        for (const line of app.log.slice(0, 100)) {
          const div = el('div', line.ok ? 'ok' : line.kept ? 'kept' : 'err', `${line.time}  ${line.text}`);
          div.title = line.text;
          e.append(div);
        }
      };
      show();
      return { el: e, refreshLog: show };
    },
  };

  // ---------- running a page ----------

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function browserNotify({ title, text }) {
    if (typeof Notification === 'undefined') throw new Error("this browser can't show notifications");
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') throw new Error('notifications are blocked for this page: allow them in the site settings (the icon left of the address)');
    new Notification(title, { body: text });
  }

  // Short tones made on the spot (nothing is downloaded).
  let audio;
  function playSound(kind) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const notes = { ding: [[880, 0, 0.18]], done: [[660, 0, 0.12], [990, 0.13, 0.2]], alert: [[1040, 0, 0.1], [1040, 0.16, 0.1], [1040, 0.32, 0.1]] }[kind] || [[880, 0, 0.18]];
      for (const [hz, at, len] of notes) {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.frequency.value = hz;
        o.type = 'sine';
        const t = audio.currentTime + at;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + len + 0.02);
      }
    } catch (e) { /* no sound here */ }
  }

  // The tab: its title, a count drawn on its icon, and blinking until the tab is looked at.
  const tab = { base: null, blink: null };
  function changeTab(title, badge, blink) {
    if (title !== undefined) { document.title = title; tab.base = title; }
    if (badge !== undefined) {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d');
      if (badge !== '') {
        g.fillStyle = '#d93025';
        g.beginPath(); g.arc(16, 16, 16, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff';
        g.font = `bold ${badge.length > 2 ? 14 : 20}px sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(badge.slice(0, 3), 16, 17);
      }
      let icon = document.querySelector('link[rel~="icon"][data-banana]');
      if (!icon) {
        icon = document.createElement('link');
        icon.rel = 'icon';
        icon.dataset.banana = '1';
        document.head.append(icon);
      }
      icon.href = c.toDataURL('image/png');
    }
    if (blink && !tab.blink && !document.hasFocus()) {
      const base = tab.base || document.title;
      let on = false;
      tab.blink = setInterval(() => { on = !on; document.title = on ? `● ${base}` : base; }, 900);
      const stopBlink = () => { clearInterval(tab.blink); tab.blink = null; document.title = base; window.removeEventListener('focus', stopBlink); };
      window.addEventListener('focus', stopBlink);
    }
  }
  const hostOf = (url) => { try { return new URL(url).host; } catch (e) { return ''; } };
  const shortUrl = (url) => {
    const s = String(url).replace(/^https?:\/\//, '');
    return s.length > 90 ? s.slice(0, 87) + '...' : s;
  };
  const clock = () => new Date().toTimeString().slice(0, 8);
  const lowerKeys = (h) => {
    const out = {};
    for (const [k, v] of Object.entries(h || {})) out[String(k).toLowerCase()] = v;
    return out;
  };
  const snippet = (text) => String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

  function memoryStorage() {
    const m = new Map();
    return { get: (k) => m.get(k), set: (k, v) => { m.set(k, v); } };
  }

  function mount(host, page, opts = {}) {
    const request = opts.request || (() => Promise.reject(new Error('This page has no way to make calls.')));
    // What a step does outside the page can be done another way by whoever mounts it
    // (a test or a checker can record these instead of really doing them):
    // effects.confirm(text) -> true/false, .copy(text), .download(name, text, format), .open(url), .sound(kind).
    const fx = opts.effects || {};
    const storage = opts.storage || memoryStorage();
    // A page of its own draws into one element; a page on a site (opts.site) puts each part onto the site.
    const root = opts.site ? null : host.shadowRoot || host.attachShadow({ mode: 'open' });
    const ctx = {
      page,
      parts: new Map(),
      vars: {},          // results of request steps, by their "as" name
      once: new Map(),   // results of "once" requests, kept for as long as the page is open
      log: [],           // status lines, newest first
      depth: 0,
      grid: !!opts.showGrid,
    };
    const keyOf = (id) => `banana:${opts.name || ctx.page.path || ctx.page.title}:${id}`;

    // Every component's value by id, then the request results (which win on a clash).
    const scope = () => {
      const s = { now: Date.now(), today: formatDate(Date.now(), 'YYYY-MM-DD'), site: siteValue(typeof opts.siteUrl === 'function' ? opts.siteUrl() : opts.siteUrl) };
      for (const [id, part] of ctx.parts) if (part.get) s[id] = part.get();
      return Object.assign(s, ctx.vars);
    };

    // kept: a call failed, and "Keep going if it fails" let the steps carry on.
    const say = (ok, text, kept) => {
      const line = kept ? { ok, text: `${String(text).replace(/\.$/, '')}. Kept going.`, time: clock(), kept: true } : { ok, text, time: clock() };
      ctx.log.unshift(line);
      if (ctx.log.length > 200) ctx.log.length = 200;
      for (const part of ctx.parts.values()) if (part.refreshLog) part.refreshLog();
      if (opts.onStatus) opts.onStatus(line);
    };

    const refresh = () => {
      for (const part of ctx.parts.values()) if (part.refresh) part.refresh();
      for (const h of hosts) if (h.each) for (const cp of h.copies.values()) for (const p of cp.parts) if (p.refresh) p.refresh();
    };

    const app = {
      fill: (text) => fill(text, scope()),
      fillValue: (v) => fillDeep(v, scope()),
      fillUrl: (url) => fillUrl(url, scope()),
      anyEmpty: (text) => anyEmpty(text, scope()),
      load: (id) => { try { return storage.get(keyOf(id)); } catch (e) { return undefined; } },
      save: (id, v) => { try { storage.set(keyOf(id), v); } catch (e) { /* storage is optional */ } },
      changed: refresh,
      fetchImage: typeof opts.fetchImage === 'function' ? (src) => opts.fetchImage(src) : null,
      run: (steps, from) => run(steps, from),
      log: ctx.log,
    };

    function part(id) {
      const p = ctx.parts.get(id);
      if (!p) throw new Error(`There's no component "${id}" on this page.`);
      return p;
    }

    function setValue(id, value) {
      const p = part(id);
      if (!p.set) throw new Error(`"${id}" can't be given a value.`);
      p.set(value);
      refresh();
    }

    async function doRequest(s) {
      const method = String(s.method || 'GET').toUpperCase();
      const name = s.as || 'response';
      if (s.once && ctx.once.has(name)) {
        ctx.vars[name] = ctx.once.get(name);
        refresh();
        return true;
      }
      const sc = scope();
      const url = fillUrl(s.url, sc);
      const headers = {};
      for (const [k, v] of Object.entries(s.headers || {})) headers[k] = fill(v, sc);
      let body;
      if (s.body !== undefined && method !== 'GET' && method !== 'HEAD') {
        if (typeof s.body === 'string') {
          body = fill(s.body, sc);
        } else {
          body = JSON.stringify(fillDeep(s.body, sc));
          if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';
        }
      }
      const started = Date.now();
      let res;
      try {
        res = await request({ method, url, headers, body });
      } catch (e) {
        const why = e && e.message ? e.message : String(e);
        const hint = /failed to fetch/i.test(why) ? ' (often a sign-in that ran out: reload the page, or open the site in a tab once)' : '';
        say(false, `${method} ${shortUrl(url)} failed: ${why}${hint}`, !!s.continueOnError);
        return !!s.continueOnError;
      }
      const ms = Date.now() - started;
      const text = res.text == null ? '' : String(res.text);
      let json = null;
      try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
      const result = { status: res.status, ok: res.status >= 200 && res.status < 300, url: res.url || url, headers: lowerKeys(res.headers), text, json, ms };
      ctx.vars[name] = result;
      refresh(); // labels, badges and the like that show {{name...}} follow the answer at once
      const asked = hostOf(url);
      const landed = hostOf(result.url);
      if (asked && landed && asked !== landed) {
        say(false, `${method} ${shortUrl(url)} was sent on to ${landed}, usually a sign-in page. Open https://${asked} in a tab once, then try again.`, !!s.continueOnError);
        return !!s.continueOnError;
      }
      if (result.ok) {
        if (s.once) ctx.once.set(name, result);
        say(true, `${method} ${result.status} ${shortUrl(url)} (${ms} ms)`);
        return true;
      }
      say(false, `${method} ${result.status} ${shortUrl(url)} (${ms} ms)${snippet(text) ? ': ' + snippet(text) : ''}`, !!s.continueOnError);
      return !!s.continueOnError;
    }

    // A call made from a step's own JavaScript: request('https://...') or request({ method, url, headers, body }).
    async function codeRequest(o) {
      const r = typeof o === 'string' ? { url: o } : o || {};
      const method = String(r.method || 'GET').toUpperCase();
      const url = String(r.url || '');
      const headers = { ...(r.headers || {}) };
      let body = method === 'GET' || method === 'HEAD' ? undefined : r.body;
      if (body !== undefined && body !== null && typeof body !== 'string') {
        body = JSON.stringify(body);
        if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';
      }
      const started = Date.now();
      const res = await request({ method, url, headers, body });
      const ms = Date.now() - started;
      const text = res.text == null ? '' : String(res.text);
      let json = null;
      try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
      const result = { status: res.status, ok: res.status >= 200 && res.status < 300, url: res.url || url, headers: lowerKeys(res.headers), text, json, ms };
      say(result.ok, `${method} ${result.status} ${shortUrl(url)} (${ms} ms)`);
      return result;
    }

    async function runStep(s, from) {
      switch (s.do) {
        case 'request':
          return doRequest(s);
        case 'set': {
          const sc = scope();
          setValue(s.target, s.from !== undefined ? evalExpr(sc, s.from) : fillDeep(s.value, sc));
          return true;
        }
        case 'options': {
          const list = evalExpr(scope(), s.from);
          if (!Array.isArray(list)) throw new Error(`"${s.from}" isn't a list.`);
          const p = part(s.target);
          if (!p.setOptions) throw new Error(`"${s.target}" isn't a dropdown.`);
          const pick = (item, key) => (key ? toText(getPath(item, key)) : item && typeof item === 'object' ? JSON.stringify(item) : toText(item));
          p.setOptions(list.map((item) => {
            const label = pick(item, s.label);
            return { label, value: s.value ? pick(item, s.value) : label };
          }));
          refresh();
          return true;
        }
        case 'click': {
          const p = part(s.target);
          if (!p.press) throw new Error(`"${s.target}" isn't a button.`);
          return p.press();
        }
        case 'status':
          say(true, fill(s.text, scope()));
          return true;
        case 'copy': {
          const sc = scope();
          const value = s.from !== undefined ? evalExpr(sc, s.from) : fillDeep(s.value, sc);
          const text = s.format === 'table' ? toCSV(value, '\t') : toText(value);
          if (fx.copy) await fx.copy(text); else await navigator.clipboard.writeText(text);
          say(true, s.format === 'table' ? `Copied ${listOf(value).length} rows: paste them into Excel or Sheets` : `Copied ${text.length} characters`);
          return true;
        }
        case 'download': {
          const sc = scope();
          const value = s.from !== undefined ? evalExpr(sc, s.from) : fillDeep(s.value, sc);
          const format = s.format || (/\.json$/i.test(s.name) ? 'json' : /\.csv$/i.test(s.name) ? 'csv' : 'text');
          const text = format === 'csv' ? toCSV(value) : format === 'json' ? JSON.stringify(value, null, 2) : toText(value);
          const name = fill(s.name, sc).replace(/[\\/:*?"<>|]+/g, '-');
          if (fx.download) { await fx.download(name, text, format); say(true, `Downloaded ${name}`); return true; }
          const url = URL.createObjectURL(new Blob([text], { type: format === 'csv' ? 'text/csv' : format === 'json' ? 'application/json' : 'text/plain' }));
          const a = document.createElement('a');
          a.href = url;
          a.download = name;
          a.style.display = 'none';
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
          say(true, `Downloaded ${name}`);
          return true;
        }
        case 'notify': {
          const sc = scope();
          const note = { title: fill(s.title || ctx.page.title || 'Banana', sc), text: fill(s.text, sc) };
          await (opts.notify || browserNotify)(note);
          say(true, `Notified: ${note.text}`);
          return true;
        }
        case 'sound':
          if (fx.sound) fx.sound(s.kind || 'ding'); else playSound(s.kind || 'ding');
          return true;
        case 'tab': {
          const sc = scope();
          const title = s.title !== undefined ? fill(s.title, sc) : undefined;
          const badge = s.badge !== undefined ? fill(s.badge, sc) : undefined;
          if (opts.embedded) {
            say(true, `The tab would show: ${[title !== undefined && `"${title}"`, badge && `${badge} on its icon`, s.blink && 'blinking until you look'].filter(Boolean).join(', ')}`);
          } else {
            changeTab(title, badge, !!s.blink);
          }
          return true;
        }
        case 'open': {
          const url = fillUrl(s.url, scope());
          if (!SAFE_LINK.test(url.trim())) throw new Error(`won't open "${shortUrl(url)}": only web and mail addresses.`);
          if (fx.open) fx.open(url); else window.open(url, '_blank', 'noopener');
          say(true, `Opened ${shortUrl(url)}`);
          return true;
        }
        case 'addrow': {
          const sc = scope();
          const p = part(s.target);
          if (!p.addRow) throw new Error(`"${s.target}" isn't a table.`);
          p.addRow(s.from !== undefined ? evalExpr(sc, s.from) : fillDeep(s.value, sc));
          refresh();
          return true;
        }
        case 'if': {
          const sc = scope();
          const yes = s.test !== undefined
            ? truthy(evalExpr(sc, s.test))
            : CONDITIONS[s.op](fillDeep(s.left, sc), fillDeep(s.right === undefined ? '' : s.right, sc));
          return run(yes ? s.then : s.else, from);
        }
        case 'each': {
          let list = fillDeep(s.in, scope());
          if (typeof list === 'string') list = PIPES.lines(list); // a text: one item per line
          else if (list && typeof list === 'object' && !Array.isArray(list)) list = Object.values(list);
          else list = listOf(list);
          const name = s.as || 'item';
          const saved = [ctx.vars[name], ctx.vars.index];
          try {
            for (let n = 0; n < list.length; n++) {
              ctx.vars[name] = list[n];
              ctx.vars.index = n;
              refresh();
              if ((await run(s.steps, from)) === false) return false;
              if (s.wait && n < list.length - 1) await sleep(s.wait * 1000);
            }
          } finally {
            [ctx.vars[name], ctx.vars.index] = saved;
            if (saved[0] === undefined) delete ctx.vars[name];
            if (saved[1] === undefined) delete ctx.vars.index;
          }
          return true;
        }
        case 'keep': {
          const sc = scope();
          ctx.vars[s.name] = s.from !== undefined ? evalExpr(sc, s.from) : fillDeep(s.value, sc);
          refresh();
          return true;
        }
        case 'code': {
          const table = () => (typeof opts.code === 'function' ? opts.code() : opts.code) || {};
          let fn = table()[codeKey(s.code)];
          if (typeof fn !== 'function' && opts.loadCode) { // the builder loads the page's code when it is first needed
            await opts.loadCode();
            fn = table()[codeKey(s.code)];
          }
          if (typeof fn !== 'function') throw new Error('its JavaScript isn\'t loaded here: it runs in Run mode and in the exported script');
          const sc = scope();
          const input = s.input === undefined || s.input === '' ? undefined : fillDeep(s.input, sc);
          let out;
          try {
            out = await fn(input, sc, (path) => getPath(scope(), path), setValue, codeRequest, (...a) => say(true, a.map(toText).join(' ')), (seconds) => sleep(num(seconds) * 1000), sc.site, sc.row);
          } catch (e) {
            throw new Error(`JavaScript: ${e && e.message ? e.message : e}`);
          }
          ctx.vars[s.as || 'result'] = out === undefined ? null : out;
          refresh();
          return true;
        }
        case 'wait':
          await sleep(num(s.seconds) * 1000);
          return true;
        case 'confirm':
          if (fx.confirm ? await fx.confirm(fill(s.text, scope())) : window.confirm(fill(s.text, scope()))) return true;
          say(true, 'Stopped: you chose Cancel.');
          return false;
        case 'stop':
          if (s.text) say(true, fill(s.text, scope()));
          return false;
        case 'read': case 'fill': case 'press': case 'waitfor': case 'hide': case 'show': case 'highlight': case 'filter': {
          const sc = scope();
          const selector = fill(s.selector, sc);
          // In the builder the page is not on its site: say what would happen instead.
          if (opts.embedded && !opts.site) {
            if (s.do === 'read') ctx.vars[s.as] = s.all ? [] : '';
            say(true, `On the site, this would ${{ read: 'read', fill: 'type into', press: 'press', waitfor: 'wait for', hide: 'hide', show: 'show', highlight: 'highlight', filter: 'filter' }[s.do]} ${selector}`);
            return true;
          }
          return siteStep(s, selector, sc);
        }
        default:
          throw new Error(`unknown step "${s.do}"`);
      }
    }

    async function siteStep(s, selector, sc) {
      const all = () => findAllOnSite(selector);
      const first = () => all()[0];
      const textOf = (e) => (e.innerText !== undefined ? e.innerText : e.textContent || '').trim();
      switch (s.do) {
        case 'read': {
          const what = (e) => (s.attr ? e.getAttribute(s.attr) || '' : 'value' in e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? e.value : textOf(e));
          const found = all();
          ctx.vars[s.as] = s.all ? found.map(what) : found[0] ? what(found[0]) : '';
          if (!found.length) say(false, `Read: nothing on the page matches ${selector}`);
          refresh();
          return true;
        }
        case 'fill': {
          const e = first();
          if (!e) throw new Error(`nothing on the page matches ${selector}`);
          const v = toText(fillDeep(s.value, sc));
          if (e.isContentEditable) e.textContent = v;
          else {
            // the site's own code (React and the like) notices a value set this way
            const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value');
            if (setter && setter.set) setter.set.call(e, v); else e.value = v;
          }
          e.dispatchEvent(new Event('input', { bubbles: true }));
          e.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
        case 'press': {
          const e = first();
          if (!e) throw new Error(`nothing on the page matches ${selector}`);
          e.click();
          return true;
        }
        case 'waitfor': {
          const end = Date.now() + num(s.seconds === undefined ? 10 : s.seconds) * 1000;
          for (;;) {
            const e = first();
            if (e && (e.offsetParent !== null || e.getClientRects().length)) return true;
            if (Date.now() > end) throw new Error(`nothing matched ${selector} within ${s.seconds === undefined ? 10 : s.seconds} s`);
            await sleep(200);
          }
        }
        case 'hide':
        case 'show':
          for (const e of all()) {
            if (s.do === 'hide') { if (e.dataset.bananaDisplay === undefined) e.dataset.bananaDisplay = e.style.display; e.style.display = 'none'; }
            else { e.style.display = e.dataset.bananaDisplay || ''; delete e.dataset.bananaDisplay; }
          }
          return true;
        case 'highlight': {
          const want = s.contains !== undefined ? toText(fillDeep(s.contains, sc)).toLowerCase() : '';
          for (const e of all()) {
            const on = !want || textOf(e).toLowerCase().includes(want);
            if (on) { if (e.dataset.bananaBg === undefined) e.dataset.bananaBg = e.style.backgroundColor; e.style.backgroundColor = isColor(s.color) ? s.color : '#fff3b0'; }
            else if (e.dataset.bananaBg !== undefined) { e.style.backgroundColor = e.dataset.bananaBg; delete e.dataset.bananaBg; }
          }
          return true;
        }
        case 'filter': {
          const want = toText(fillDeep(s.text === undefined ? '' : s.text, sc)).toLowerCase().trim();
          for (const e of all()) {
            if (e.dataset.bananaDisplay === undefined) e.dataset.bananaDisplay = e.style.display;
            e.style.display = !want || textOf(e).toLowerCase().includes(want) ? e.dataset.bananaDisplay : 'none';
          }
          return true;
        }
        default:
          return true;
      }
    }

    async function run(steps, from = 'page') {
      if (!Array.isArray(steps)) return true;
      if (ctx.depth >= 10) {
        say(false, `Stopped at "${from}": buttons kept starting each other.`);
        return false;
      }
      ctx.depth++;
      let current = null;
      try {
        for (const s of steps) {
          current = s;
          if (opts.onStep) opts.onStep({ step: s, from, phase: 'start' });
          const ok = (await runStep(s, from)) !== false;
          if (opts.onStep) opts.onStep({ step: s, from, phase: 'end', ok });
          if (!ok) return false;
        }
        return true;
      } catch (e) {
        const why = e && e.message ? e.message : String(e);
        if (opts.onStep && current) opts.onStep({ step: current, from, phase: 'end', ok: false, error: why });
        say(false, `${from}: ${why}`);
        return false;
      } finally {
        ctx.depth--;
      }
    }

    const gridOf = () => (Number.isInteger(ctx.page.grid) ? ctx.page.grid : 24);

    // The element that carries the theme and the page's look.
    function themeWrap(extra) {
      const page = ctx.page;
      const wrap = el('div', `bn-root theme-${page.theme === 'dark' ? 'dark' : 'light'}${extra ? ' ' + extra : ''}`);
      wrap.style.setProperty('--g', gridOf() + 'px');
      const pageLook = page.look;
      const colors = { accent: '--accent', background: '--bg', surface: '--surface', text: '--text', border: '--border' };
      for (const [k, prop] of Object.entries(colors)) if (good(pageLook, k, PAGE_LOOK)) wrap.style.setProperty(prop, pageLook[k]);
      if (good(pageLook, 'accent', PAGE_LOOK) && textOn(pageLook.accent)) wrap.style.setProperty('--on-accent', textOn(pageLook.accent));
      if (good(pageLook, 'radius', PAGE_LOOK)) {
        wrap.style.setProperty('--r', `${pageLook.radius}px`);
        wrap.style.setProperty('--r-lg', `${pageLook.radius + 4}px`);
      }
      if (good(pageLook, 'font', PAGE_LOOK)) wrap.style.fontFamily = FONTS[pageLook.font];
      return wrap;
    }

    // Builds one part, sized from its cells, at (x, y) cells from the corner it's drawn in.
    function buildPart(c, x, y, keep, owner = app, copy = false) {
      const g = gridOf();
      const build = BUILDERS[c.type];
      const p = build ? build(c, owner) : { el: el('div', 'bn-unknown', `${c.id || '?'}: unknown type "${c.type}"`) };
      const w = Math.max(1, Number(c.w) || 1);
      const h = Math.max(1, Number(c.h) || 1);
      p.el.classList.add('bn-c');
      const vars = lookVars(c.look);
      if (Object.keys(vars).length) {
        p.el.classList.add('styled');
        for (const [k, val] of Object.entries(vars)) p.el.style.setProperty(k, val);
      }
      p.el.dataset.id = c.id || '';
      p.el.dataset.type = c.type || '';
      Object.assign(p.el.style, { left: x * g + 'px', top: y * g + 'px', width: w * g + 'px', height: h * g + 'px', zIndex: CONTAINERS.has(c.type) ? 0 : 1 });
      if (typeof c.id === 'string' && !copy) {
        ctx.parts.set(c.id, p);
        const old = keep && keep.get(c.id);
        if (old && old.type === c.type && p.set && KEEP_ON_UPDATE.has(c.type)) p.set(old.value);
      }
      return p;
    }

    function render(keep) {
      if (opts.site) return renderSite(keep);
      root.textContent = '';
      ctx.parts.clear();
      const style = el('style');
      style.textContent = CSS;
      const page = ctx.page;
      const g = gridOf();
      const wrap = themeWrap(opts.embedded ? '' : 'page');
      const canvas = el('div', 'bn-canvas' + (ctx.grid ? ' grid' : ''));
      let maxX = 1;
      let maxY = 1;
      const list = (Array.isArray(page.components) ? page.components : []).filter((c) => c && typeof c === 'object');
      // Panels and group boxes go first, so they sit under the other components.
      const ordered = list.slice().sort((a, b) => (CONTAINERS.has(a.type) ? 0 : 1) - (CONTAINERS.has(b.type) ? 0 : 1));
      for (const c of ordered) {
        const x = Math.max(0, Number(c.x) || 0);
        const y = Math.max(0, Number(c.y) || 0);
        canvas.append(buildPart(c, x, y, keep).el);
        maxX = Math.max(maxX, x + Math.max(1, Number(c.w) || 1));
        maxY = Math.max(maxY, y + Math.max(1, Number(c.h) || 1));
      }
      // The page is as wide as its parts, or as its "width" says when that is wider.
      const size = pageSize(page);
      canvas.style.width = Math.max(maxX, size.w) * g + 'px';
      canvas.style.height = maxY * g + 'px';
      wrap.append(canvas);
      root.append(style, wrap);
      refresh();
    }

    // ---------- on a site ----------
    // Each top part (one not inside a panel or group box) gets its own element on the site,
    // with its own shadow root, placed by its "place": in the page next to a site element,
    // floating over one, or fixed on the screen. Parts inside a panel go along inside it.
    let hosts = [];
    let keeper = null;
    function renderSite(keep) {
      for (const h of hosts) { if (h.host) h.host.remove(); if (h.each) for (const cp of h.copies.values()) cp.host.remove(); }
      hosts = [];
      ctx.parts.clear();
      const list = (Array.isArray(ctx.page.components) ? ctx.page.components : []).filter((c) => c && typeof c === 'object' && typeof c.id === 'string');
      const g = gridOf();
      for (const c of list) {
        if (topOf(c, list) !== c) continue;
        if (c.place && c.place.mode === 'in' && c.place.each === true) {
          hosts.push({ c, list, each: true, copies: new Map(), w: Math.max(1, Number(c.w) || 1) * g, h: Math.max(1, Number(c.h) || 1) * g, missing: false });
          continue;
        }
        const host = document.createElement('div');
        host.dataset.bananaPart = c.id;
        const sr = host.attachShadow({ mode: 'open' });
        addStyles(sr);
        const wrap = themeWrap('site');
        const w = Math.max(1, Number(c.w) || 1);
        const h = Math.max(1, Number(c.h) || 1);
        wrap.style.width = w * g + 'px';
        wrap.style.height = h * g + 'px';
        wrap.append(buildPart(c, 0, 0, keep).el);
        // what's inside a panel, drawn inside it (panels first, so they sit underneath)
        const inner = list.filter((k) => k !== c && topOf(k, list) === c).sort((a, b) => (CONTAINERS.has(a.type) ? 0 : 1) - (CONTAINERS.has(b.type) ? 0 : 1));
        for (const k of inner) wrap.append(buildPart(k, (Number(k.x) || 0) - (Number(c.x) || 0), (Number(k.y) || 0) - (Number(c.y) || 0), keep).el);
        sr.append(wrap);
        hosts.push({ c, host, w: w * g, h: h * g, missing: false });
      }
      for (const h of hosts) placeOne(h);
      refresh();
      if (!keeper) keepPlacing();
    }

    // One copy of a part (and what's inside it) for one row, where {{row}} is that row.
    function makeCopy(h, rowEl) {
      const g = gridOf();
      // The row: the table row or list item the copy sits in (or the element itself).
      const row = () => {
        const matches = findAllOnSite(h.c.place.anchor);
        const base = rowEl.closest('tr, li, [role="row"]') || rowEl;
        const link = base.querySelector('a[href]');
        const cells = [...base.children].filter((k) => k.dataset.bananaPart === undefined).map((k) => (k.innerText || '').trim());
        return { text: (base.innerText || '').trim(), cells, index: matches.indexOf(rowEl), id: base.id || '', link: link ? link.href : '', data: { ...base.dataset } };
      };
      const owner = {
        ...app,
        fill: (text) => fill(text, { ...scope(), row: row() }),
        fillValue: (v) => fillDeep(v, { ...scope(), row: row() }),
        fillUrl: (url) => fillUrl(url, { ...scope(), row: row() }),
        anyEmpty: (text) => anyEmpty(text, { ...scope(), row: row() }),
        run: async (steps, from) => {
          const before = ctx.vars.row;
          ctx.vars.row = row();
          try { return await run(steps, from); } finally { if (before === undefined) delete ctx.vars.row; else ctx.vars.row = before; }
        },
      };
      const host = document.createElement('div');
      host.dataset.bananaPart = h.c.id;
      host.dataset.bananaCopy = '1';
      const sr = host.attachShadow({ mode: 'open' });
      addStyles(sr);
      const wrap = themeWrap('site');
      wrap.style.width = h.w + 'px';
      wrap.style.height = h.h + 'px';
      const parts = [buildPart(h.c, 0, 0, null, owner, true)];
      const inner = h.list.filter((k) => k !== h.c && topOf(k, h.list) === h.c).sort((a, b) => (CONTAINERS.has(a.type) ? 0 : 1) - (CONTAINERS.has(b.type) ? 0 : 1));
      for (const k of inner) parts.push(buildPart(k, (Number(k.x) || 0) - (Number(h.c.x) || 0), (Number(k.y) || 0) - (Number(h.c.y) || 0), null, owner, true));
      for (const p of parts) { wrap.append(p.el); if (p.refresh) p.refresh(); }
      sr.append(wrap);
      return { host, parts };
    }

    function placeOne(h) {
      const pl = h.c.place && typeof h.c.place === 'object' ? h.c.place : null;
      if (h.each) {
        const rows = findAllOnSite(pl.anchor);
        h.missing = rows.length === 0;
        for (const [rowEl, cp] of h.copies) if (!rows.includes(rowEl) || !rowEl.isConnected) { cp.host.remove(); h.copies.delete(rowEl); }
        const where = ['before', 'after', 'start', 'end'].includes(pl.where) ? pl.where : 'after';
        for (const rowEl of rows) {
          if (!h.copies.has(rowEl)) h.copies.set(rowEl, makeCopy(h, rowEl));
          const cp = h.copies.get(rowEl);
          const placed = { before: rowEl.previousElementSibling, after: rowEl.nextElementSibling, start: rowEl.firstElementChild, end: rowEl.lastElementChild }[where] === cp.host;
          if (!placed) rowEl.insertAdjacentElement({ before: 'beforebegin', after: 'afterend', start: 'afterbegin', end: 'beforeend' }[where], cp.host);
          const css = `all: initial; box-sizing: border-box; width: ${h.w}px; height: ${h.h}px; display: inline-block; position: relative; vertical-align: middle; margin: ${num(pl.margin === undefined ? 4 : pl.margin)}px;`;
          if (cp.host.style.cssText !== css) cp.host.style.cssText = css;
        }
        h.host = h.copies.size ? h.copies.values().next().value.host : document.createElement('div');
        return;
      }
      const base = `all: initial; box-sizing: border-box; width: ${h.w}px; height: ${h.h}px; z-index: 2147483000;`;
      if (!opts.designing && opts.name && document.documentElement.dataset.bananaDesigning === opts.name) { h.host.style.cssText = `${base} display: none;`; return; }
      if (!pl) { h.missing = true; if (h.host.isConnected) h.host.remove(); return; } // not placed on the site yet
      if (pl.mode === 'in') {
        const anchor = findOnSite(pl.anchor);
        if (!anchor) { h.missing = true; if (h.host.isConnected) h.host.remove(); return; }
        h.missing = false;
        const where = ['before', 'after', 'start', 'end'].includes(pl.where) ? pl.where : 'after';
        const placed = { before: anchor.previousElementSibling, after: anchor.nextElementSibling, start: anchor.firstElementChild, end: anchor.lastElementChild }[where] === h.host;
        if (!placed) anchor.insertAdjacentElement({ before: 'beforebegin', after: 'afterend', start: 'afterbegin', end: 'beforeend' }[where], h.host);
        const css = `${base} display: inline-block; position: relative; vertical-align: middle; margin: ${num(pl.margin === undefined ? 4 : pl.margin)}px;`;
        if (h.host.style.cssText !== css) h.host.style.cssText = css;
        return;
      }
      if (h.host.parentElement !== document.body) document.body.append(h.host);
      if (pl.mode === 'float') {
        let left = num(pl.dx);
        let top = num(pl.dy);
        if (pl.anchor) {
          const anchor = findOnSite(pl.anchor);
          if (!anchor) { h.missing = true; h.host.style.cssText = `${base} display: none;`; return; }
          const r = anchor.getBoundingClientRect();
          left += r.left + window.scrollX;
          top += r.top + window.scrollY;
        }
        h.missing = false;
        h.host.style.cssText = `${base} display: block; position: absolute; left: ${Math.round(left)}px; top: ${Math.round(top)}px;`;
        return;
      }
      // fixed on the screen, at a distance from its nearest edges
      h.missing = false;
      const sides = ['left', 'right', 'top', 'bottom'].filter((k) => pl[k] !== undefined).map((k) => `${k}: ${num(pl[k])}px;`);
      if (!sides.some((x) => x.startsWith('left') || x.startsWith('right'))) sides.push('right: 16px;');
      if (!sides.some((x) => x.startsWith('top') || x.startsWith('bottom'))) sides.push('bottom: 16px;');
      h.host.style.cssText = `${base} display: block; position: fixed; ${sides.join(' ')}`;
    }

    // Sites redraw their pages: put the parts back, and follow what floating parts are attached to.
    function keepPlacing() {
      let queued = false;
      const again = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          // A site that redraws by copying its HTML leaves empty copies of a part behind.
          for (const e of document.querySelectorAll('[data-banana-part]')) if (!e.shadowRoot) e.remove();
          for (const h of hosts) placeOne(h);
        });
      };
      const mo = new MutationObserver(again);
      mo.observe(document.documentElement, { childList: true, subtree: true });
      window.addEventListener('scroll', again, true);
      window.addEventListener('resize', again);
      const tick = setInterval(again, 1000); // things that move without a DOM change (fonts, images, animations)
      keeper = {
        stop() {
          mo.disconnect();
          window.removeEventListener('scroll', again, true);
          window.removeEventListener('resize', again);
          clearInterval(tick);
        },
      };
    }

    render();

    // The page's own steps and the buttons' shortcuts. A page on its own starts at once; the
    // builder starts it in Run mode only.
    let started = false;
    let timer = null;
    const comboOf = (ev) => {
      const code = ev.code || '';
      const key = /^Key[A-Z]$/.test(code) ? code.slice(3) : /^Digit\d$/.test(code) ? code.slice(5) : ev.key === ' ' ? 'Space' : ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
      return [ev.ctrlKey && 'Ctrl', ev.altKey && 'Alt', ev.shiftKey && 'Shift', ev.metaKey && 'Meta', key].filter(Boolean).join('+');
    };
    const onKey = (ev) => {
      if (ev.repeat) return;
      const combo = comboOf(ev);
      const c = (Array.isArray(ctx.page.components) ? ctx.page.components : []).find((x) => x && x.key === combo && ctx.parts.get(x.id) && ctx.parts.get(x.id).press);
      if (!c) return;
      const target = ev.composedPath ? ev.composedPath()[0] : ev.target;
      const typing = target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
      if (typing && !(ev.ctrlKey || ev.altKey || ev.metaKey)) return; // a plain key while typing is just typing
      ev.preventDefault();
      ctx.parts.get(c.id).press();
    };
    function start() {
      if (started) return;
      started = true;
      window.addEventListener('keydown', onKey, true);
      if (Array.isArray(ctx.page.onLoad) && ctx.page.onLoad.length) run(ctx.page.onLoad, 'page opens');
      const minutes = num(ctx.page.every);
      if (Array.isArray(ctx.page.onTimer) && ctx.page.onTimer.length && minutes > 0) {
        let busy = false;
        timer = setInterval(async () => {
          if (busy) return; // the last round is still running
          busy = true;
          try { await run(ctx.page.onTimer, 'timer'); } finally { busy = false; }
        }, minutes * 60000);
      }
    }
    function stop() {
      started = false;
      window.removeEventListener('keydown', onKey, true);
      clearInterval(timer);
      timer = null;
    }
    if (opts.start !== undefined ? opts.start : !opts.embedded) start();

    return {
      get page() { return ctx.page; },
      start,
      stop,
      // Buttons to list in the Tampermonkey menu: [{ id, text }].
      menuItems: () => (Array.isArray(ctx.page.components) ? ctx.page.components : []).filter((c) => c && c.type === 'button' && c.menu === true).map((c) => ({ id: c.id, text: app.fill(c.text || c.id) })),
      get: (id) => (part(id).get ? part(id).get() : undefined),
      set: setValue,
      click: (id) => part(id).press(),
      run: (steps) => run(steps, 'run'),
      log: () => ctx.log.slice(),
      // Every value a {{...}} can use right now: components by id, then request results.
      scope: () => scope(),
      // The results of request steps so far, by their "as" name.
      vars: () => ctx.vars,
      // Shows a changed page and keeps what was typed or loaded into components that still exist.
      update(next) {
        const keep = new Map();
        for (const c of Array.isArray(ctx.page.components) ? ctx.page.components : []) {
          const p = c && ctx.parts.get(c.id);
          if (!p || !p.get) continue;
          // A part that shows its own {{ }} text (a badge, a link...) keeps only a value a step put
          // there; otherwise it goes on following its text.
          if (p.held) { const h = p.held(); if (h) keep.set(c.id, { type: c.type, value: h.value }); continue; }
          keep.set(c.id, { type: c.type, value: p.get() });
        }
        ctx.page = next;
        render(keep);
      },
      // Shows or hides the grid lines without drawing the page again.
      showGrid(on) {
        ctx.grid = !!on;
        const canvas = root.querySelector('.bn-canvas');
        if (canvas) canvas.classList.toggle('grid', ctx.grid);
      },
      destroy() {
        stop();
        if (root) root.textContent = '';
        for (const h of hosts) { if (h.host) h.host.remove(); if (h.each) for (const cp of h.copies.values()) cp.host.remove(); }
        hosts = [];
        if (keeper) keeper.stop();
        keeper = null;
        ctx.parts.clear();
      },
      // On a site: the parts whose spot wasn't found (or that aren't placed yet), and each part's element.
      missing: () => hosts.filter((h) => h.missing).map((h) => h.c.id),
      hostOf: (id) => (hosts.find((h) => h.c.id === id) || {}).host,
    };
  }

  // On the board, a part lies inside the smallest panel or group box whose cells hold it all.
  const cellsOf = (c) => ({ x: Number(c.x) || 0, y: Number(c.y) || 0, w: Math.max(1, Number(c.w) || 1), h: Math.max(1, Number(c.h) || 1) });
  function boardInside(k, c) {
    const a = cellsOf(k);
    const b = cellsOf(c);
    return k !== c && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  }
  function parentOf(k, list) {
    return list.filter((c) => CONTAINERS.has(c.type) && boardInside(k, c)).sort((a, b) => cellsOf(a).w * cellsOf(a).h - cellsOf(b).w * cellsOf(b).h)[0];
  }
  function topOf(k, list) {
    let top = k;
    for (let n = 0, up = parentOf(k, list); up && n < 20; n++, up = parentOf(up, list)) top = up;
    return top;
  }

  let sharedSheet = null;
  function addStyles(sr) {
    try {
      if (!sharedSheet) { sharedSheet = new CSSStyleSheet(); sharedSheet.replaceSync(CSS); }
      sr.adoptedStyleSheets = [sharedSheet];
    } catch (e) {
      const style = document.createElement('style');
      style.textContent = CSS;
      sr.append(style);
    }
  }

  function findOnSite(selector) {
    if (typeof selector !== 'string' || !selector.trim()) return null;
    try {
      for (const e of document.querySelectorAll(selector)) if (!e.closest('[data-banana-part], [data-banana-designer]')) return e;
    } catch (err) { /* not a selector */ }
    return null;
  }

  function findAllOnSite(selector) {
    if (typeof selector !== 'string' || !selector.trim()) return [];
    try { return [...document.querySelectorAll(selector)].filter((e) => !e.closest('[data-banana-part], [data-banana-designer]')); } catch (err) { return []; }
  }

  // {{site.url}}, {{site.path}}, {{site.parts[1]}} (the address split at /), {{site.query.q}}, {{site.title}}
  // {{site}}: the address the page is on, in pieces. "address" stands in for it where the page
  // isn't on its site (the builder's preview uses the page it is designed on).
  function siteValue(address) {
    try {
      const u = new URL(address || location.href);
      return { url: u.href, host: u.host, path: u.pathname, parts: u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } }),
        query: Object.fromEntries(u.searchParams), hash: u.hash.slice(1), title: address ? '' : document.title };
    } catch (e) {
      return {};
    }
  }

  // A selector for every row like this one. Inside a table row or list item, that row's own
  // number goes, so a cell stays the same cell in every row
  // ("tr:nth-of-type(2) > td:nth-of-type(3)" -> "tr > td:nth-of-type(3)"). Otherwise the last
  // ":nth-of-type(n)" goes.
  const generalize = (selector) => {
    const text = String(selector);
    const rows = [...text.matchAll(/(^|[\s>+~])(tr|li)((?:[.#[][^\s>+~:]*)*):nth-of-type\(\d+\)/gi)];
    if (rows.length) {
      const m = rows[rows.length - 1];
      const at = m.index + m[0].lastIndexOf(':nth-of-type(');
      return text.slice(0, at) + text.slice(m.index + m[0].length);
    }
    return text.replace(/:nth-of-type\(\d+\)(?!.*:nth-of-type\(\d+\))/, '');
  };

  // A short CSS selector that finds this element again: its id, a telling attribute, or a
  // path from the nearest parent that has one. Numbers that look made up are left out.
  function selectorFor(target) {
    const esc = (v) => (window.CSS && window.CSS.escape ? window.CSS.escape(v) : String(v).replace(/[^\w-]/g, (ch) => `\\${ch}`));
    const one = (sel) => { try { return document.querySelectorAll(sel).length === 1; } catch (e) { return false; } };
    const stable = (v) => typeof v === 'string' && v.length > 0 && v.length < 60 && !/\d{4,}|^[0-9a-f]{8}-|^(ember|react|mui|css-)|^:r/i.test(v);
    const tag = (e) => e.tagName.toLowerCase();
    if (stable(target.id) && one('#' + esc(target.id))) return '#' + esc(target.id);
    for (const attr of ['data-testid', 'data-test', 'data-qa', 'name', 'aria-label', 'labelname', 'title', 'role', 'type']) {
      const v = target.getAttribute(attr);
      if (!stable(v)) continue;
      const sel = `${tag(target)}[${attr}=${JSON.stringify(v)}]`;
      if (one(sel)) return sel;
    }
    const steps = [];
    for (let e = target; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
      if (e !== target && stable(e.id) && one('#' + esc(e.id))) { steps.unshift('#' + esc(e.id)); break; }
      if (e === document.body) { steps.unshift('body'); break; }
      let step = tag(e);
      const cls = [...e.classList].filter((k) => stable(k) && /^[A-Za-z][\w-]*$/.test(k)).slice(0, 2);
      if (cls.length) step += cls.map((k) => '.' + esc(k)).join('');
      const parent = e.parentElement;
      if (parent) {
        const same = [...parent.children].filter((k) => k.tagName === e.tagName);
        if (same.length > 1) step += `:nth-of-type(${same.indexOf(e) + 1})`;
      }
      steps.unshift(step);
      if (one(steps.join(' > '))) return steps.join(' > ');
    }
    return steps.join(' > ');
  }

  // ---------- designing parts on a site ----------
  // Shows the page's parts on the real site, each in a frame, with a small toolbar: the
  // components, and where a dropped part goes. "In the page" puts it next to the site element
  // under the pointer (before it, after it, or inside it at the end), "Floating" hangs it over
  // that element, "On screen" fixes it to the window. Dropping onto one of your panels puts it
  // inside the panel. Clicks on the site do nothing while designing.
  //   const d = Banana.designSite(page, { onChange(page), onSelect(id), onDone(), defaults, names, groups, selected })
  //   d.update(page), d.select(id), d.stop()
  const DESIGN_CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.boxes { position: fixed; inset: 0; pointer-events: none; }
.box { position: absolute; pointer-events: auto; cursor: move; border-radius: 4px; outline: 1.5px dashed rgba(47, 107, 255, 0.7); outline-offset: 2px; }
.box:hover { outline-style: solid; background: rgba(47, 107, 255, 0.05); }
.box.sel { outline: 2px solid #2f6bff; background: rgba(47, 107, 255, 0.07); }
.tag { position: absolute; left: -2px; top: -24px; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 600; color: #fff; background: #2f6bff; white-space: nowrap; pointer-events: none; }
.box:not(.sel) .tag { background: #4b5563; opacity: 0; }
.box:hover .tag { opacity: 1; }
.grip { position: absolute; right: -7px; bottom: -7px; width: 12px; height: 12px; border-radius: 3px; background: #fff; border: 2px solid #2f6bff; cursor: nwse-resize; }
.box:not(.sel) .grip { display: none; }
.hl { position: fixed; pointer-events: none; border-radius: 3px; outline: 2px solid #2f6bff; background: rgba(47, 107, 255, 0.08); transition: all 0.06s; }
.hl .line { position: absolute; background: #2f6bff; border-radius: 2px; }
.ghost { position: fixed; pointer-events: none; border-radius: 6px; border: 2px dashed #2f6bff; background: rgba(47, 107, 255, 0.15); color: #1f55e0; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center; }
.bar { position: fixed; top: 12px; right: 12px; width: 300px; max-height: calc(100vh - 24px); overflow: auto; pointer-events: auto; padding: 12px; border-radius: 12px; color: #1f2733; background: #fff;
  border: 1px solid #e1e5eb; box-shadow: 0 12px 32px rgba(16, 24, 40, 0.18), 0 2px 6px rgba(16, 24, 40, 0.08); font-size: 13px; line-height: 1.4; }
.bar.left { right: auto; left: 12px; }
.head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.head b { flex: 1; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.logo { color: #2f6bff; }
button { font: inherit; font-size: 12px; font-weight: 500; height: 26px; padding: 0 10px; border-radius: 6px; border: 1px solid #c9cfd8; background: #fff; color: #1f2733; cursor: pointer; }
button:hover { background: #eef1f5; }
button.primary { color: #fff; background: #2f6bff; border-color: #2f6bff; }
.seg { display: flex; padding: 2px; gap: 2px; background: #eef1f5; border-radius: 8px; margin-bottom: 8px; }
.seg button { flex: 1; border: 0; background: transparent; color: #687282; height: 26px; padding: 0 4px; }
.seg button.on { background: #fff; color: #1f2733; box-shadow: 0 1px 2px rgba(16, 24, 40, 0.1); }
.group { font-size: 11px; font-weight: 650; letter-spacing: 0.05em; text-transform: uppercase; color: #687282; margin: 8px 0 4px; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chip { padding: 4px 8px; border-radius: 6px; border: 1px solid #e1e5eb; background: #f6f7f9; font-size: 12px; cursor: grab; user-select: none; touch-action: none; }
.chip:hover { border-color: #2f6bff; color: #1f55e0; }
.chip.missing { border-style: dashed; border-color: #b7791f; background: #fff8e6; }
.hint { color: #687282; font-size: 12px; margin-top: 8px; }
.rows { display: flex; gap: 6px; align-items: center; font-size: 12px; color: #687282; margin: 0 0 6px; cursor: pointer; }
.rows input { margin: 0; accent-color: #2f6bff; }
.pick { margin: 6px 0; padding: 8px; border-radius: 8px; background: #e9f0ff; color: #1f55e0; font-size: 12px; font-weight: 600; }
`;

  function designSite(startPage, o = {}) {
    const clone = (v) => JSON.parse(JSON.stringify(v));
    let page = clone(startPage);
    let selected = o.selected || null;
    let mode = o.mode || 'in';
    const currentMode = () => mode;
    let drag = null;
    const names = o.names || {};
    const defaults = o.defaults || {};
    const grid = () => (Number.isInteger(page.grid) ? page.grid : 24);
    const list = () => (Array.isArray(page.components) ? page.components : []).filter((c) => c && typeof c === 'object' && typeof c.id === 'string');
    const byId = (id) => list().find((c) => c.id === id);
    const app = mount(null, page, { site: true, start: false, designing: true, name: o.name, request: o.request, storage: memoryStorage() });

    const ui = document.createElement('div');
    ui.dataset.bananaDesigner = '1';
    ui.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none;';
    const sr = ui.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = DESIGN_CSS;
    const boxes = el('div', 'boxes');
    const hl = el('div', 'hl');
    const line = el('div', 'line');
    hl.append(line);
    hl.hidden = true;
    const bar = el('div', 'bar');
    sr.append(style, boxes, hl, bar);
    document.body.append(ui);

    const head = el('div', 'head');
    const side = el('button', '', '⇄');
    side.title = 'Move this box to the other side';
    side.addEventListener('click', () => bar.classList.toggle('left'));
    const done = el('button', 'primary', 'Done');
    done.addEventListener('click', () => { stop(); if (o.onDone) o.onDone(); });
    head.append(el('span', 'logo', '🍌'), el('b', '', `Banana Studio · ${page.title || 'parts'}`), side, done);
    const seg = el('div', 'seg');
    const modes = [['in', 'In the page'], ['float', 'Floating'], ['fixed', 'On screen']];
    const drawModes = () => {
      seg.textContent = '';
      for (const [m, label] of modes) {
        const b = el('button', m === mode ? 'on' : '', label);
        b.title = { in: 'Goes into the site\'s page, next to what you drop it on', float: 'Hangs over what you drop it on, and moves with it', fixed: 'Stays in the same spot on the screen' }[m];
        b.addEventListener('click', () => { mode = m; drawModes(); });
        seg.append(b);
      }
    };
    drawModes();
    let everyRow = false;
    const rowsLine = el('label', 'rows');
    const rowsBox = el('input');
    rowsBox.type = 'checkbox';
    rowsBox.addEventListener('change', () => { everyRow = rowsBox.checked; });
    rowsLine.append(rowsBox, el('span', '', 'In every row like it (In the page)'));
    rowsLine.title = 'Drop it in one row of a list, and a copy goes into every row like it; {{row.text}} and {{row.cells[0]}} are that row';
    const missingBox = el('div');
    const palette = el('div');
    for (const [group, types] of o.groups || [['Components', TYPES]]) {
      palette.append(el('div', 'group', group));
      const chips = el('div', 'chips');
      for (const type of types) {
        const chip = el('div', 'chip', names[type] || type);
        chip.addEventListener('pointerdown', (ev) => startDrag(ev, { kind: 'new', type }));
        chips.append(chip);
      }
      palette.append(chips);
    }
    const hint = el('div', 'hint', 'Drag a component onto the site. Click a part to set it up in the builder. Delete removes the selected part.');
    const pickLine = el('div', 'pick');
    pickLine.hidden = true;
    bar.append(head, seg, rowsLine, pickLine, missingBox, palette, hint);

    const drawMissing = () => {
      missingBox.textContent = '';
      const away = app.missing();
      if (!away.length) return;
      missingBox.append(el('div', 'group', 'Not on this page yet'));
      const chips = el('div', 'chips');
      for (const id of away) {
        const chip = el('div', 'chip missing', id);
        chip.title = 'Drag it onto the site';
        chip.addEventListener('pointerdown', (ev) => startDrag(ev, { kind: 'move', id, grab: { x: 8, y: 8 } }));
        chips.append(chip);
      }
      missingBox.append(chips);
    };

    function drawBoxes() {
      boxes.textContent = '';
      for (const c of list()) {
        const host = app.hostOf(c.id);
        if (!host || !host.isConnected) continue;
        const r = host.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        const box = el('div', 'box' + (c.id === selected ? ' sel' : ''));
        box.dataset.id = c.id;
        Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        if (drag && drag.id === c.id) box.style.opacity = '0.3';
        box.append(el('span', 'tag', `${c.id} · ${names[c.type] || c.type}`));
        const grip = el('div', 'grip');
        grip.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); select(c.id); startDrag(ev, { kind: 'size', id: c.id, rect: r }); });
        box.append(grip);
        box.addEventListener('pointerdown', (ev) => {
          select(c.id);
          startDrag(ev, { kind: 'move', id: c.id, grab: { x: ev.clientX - r.left, y: ev.clientY - r.top } });
        });
        boxes.append(box);
      }
      drawMissing();
    }

    // A part takes another mode where it is now: what's under its corner becomes its spot.
    function convert(id, to) {
      const c = byId(id);
      if (!c || topOf(c, list()) !== c || !c.place || c.place.mode === to) return;
      const host = app.hostOf(c.id);
      if (!host || !host.isConnected) return;
      const r = host.getBoundingClientRect();
      const x = r.left + 2;
      const y = r.top + 2;
      placeAt(c, x, y, { x: 2, y: 2 }, spot(x, y, c.id), undefined, to);
      commit();
    }

    function select(id, quiet) {
      if (selected === id) return;
      selected = id;
      drawBoxes();
      if (!quiet && o.onSelect) o.onSelect(id);
    }

    function commit() {
      app.update(page);
      if (o.onChange) o.onChange(clone(page));
      requestAnimationFrame(drawBoxes);
    }

    // The site element (or one of your panels) under the pointer, leaving out the part being moved.
    function spot(x, y, dragId) {
      for (const e of document.elementsFromPoint(x, y)) {
        if (e === ui) continue;
        const host = e.closest('[data-banana-part]');
        if (host) {
          const c = byId(host.dataset.bananaPart);
          if (c && c.id !== dragId && CONTAINERS.has(c.type) && !(dragId && topOf(c, list()) === byId(dragId))) return { panel: c, host };
          continue;
        }
        return { el: e };
      }
      return { el: document.body };
    }
    function region(e, x, y) {
      if (e === document.body || e === document.documentElement) return 'end';
      const r = e.getBoundingClientRect();
      const wide = r.width > r.height * 2.5;
      const rel = wide ? (x - r.left) / Math.max(1, r.width) : (y - r.top) / Math.max(1, r.height);
      const leaf = /^(input|img|button|textarea|select|br|hr|svg|video|canvas|iframe|a|label|span)$/i.test(e.tagName);
      if (rel < 0.3) return 'before';
      if (rel > 0.7 || leaf) return 'after';
      return 'end';
    }

    function startDrag(ev, d) {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      const c = d.id ? byId(d.id) : null;
      const size = c ? { w: c.w, h: c.h } : { w: (defaults[d.type] || {}).w || 5, h: (defaults[d.type] || {}).h || 1 };
      drag = { ...d, size, x0: ev.clientX, y0: ev.clientY, grab: d.grab || { x: 10, y: 10 }, ghost: el('div', 'ghost', c ? c.id : names[d.type] || d.type) };
      sr.append(drag.ghost);
      moveDrag(ev);
      drawBoxes();
    }
    function moveDrag(ev) {
      if (!drag) return;
      const g = grid();
      if (drag.kind === 'size') {
        const w = Math.max(1, Math.round((ev.clientX - drag.rect.left) / g));
        const h = Math.max(1, Math.round((ev.clientY - drag.rect.top) / g));
        drag.newSize = { w, h };
        Object.assign(drag.ghost.style, { left: `${drag.rect.left}px`, top: `${drag.rect.top}px`, width: `${w * g}px`, height: `${h * g}px` });
        drag.ghost.textContent = `${w} × ${h}`;
        return;
      }
      const left = ev.clientX - drag.grab.x;
      const top = ev.clientY - drag.grab.y;
      Object.assign(drag.ghost.style, { left: `${left}px`, top: `${top}px`, width: `${drag.size.w * g}px`, height: `${drag.size.h * g}px` });
      const t = spot(ev.clientX, ev.clientY, drag.id);
      drag.target = t;
      const target = t.panel ? t.host : mode === 'fixed' ? null : t.el;
      if (!target || target === document.documentElement) { hl.hidden = true; return; }
      const r = target.getBoundingClientRect();
      hl.hidden = false;
      Object.assign(hl.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      line.style.cssText = '';
      if (mode === 'in' && !t.panel) {
        const where = region(t.el, ev.clientX, ev.clientY);
        drag.where = where;
        const wide = r.width > r.height * 2.5;
        if (where === 'end') line.style.cssText = 'left: 4px; right: 4px; bottom: 3px; height: 3px;';
        else if (wide) line.style.cssText = where === 'before' ? 'left: -3px; top: 0; bottom: 0; width: 3px;' : 'right: -3px; top: 0; bottom: 0; width: 3px;';
        else line.style.cssText = where === 'before' ? 'left: 0; right: 0; top: -3px; height: 3px;' : 'left: 0; right: 0; bottom: -3px; height: 3px;';
      }
    }
    function endDrag(ev) {
      if (!drag) return;
      const d = drag;
      drag = null;
      d.ghost.remove();
      hl.hidden = true;
      if (d.kind === 'size') {
        const c = byId(d.id);
        if (c && d.newSize) { c.w = d.newSize.w; c.h = d.newSize.h; commit(); }
        drawBoxes();
        return;
      }
      // Let go over the toolbar, or a click without a drag: nothing moves.
      if (ev.composedPath().includes(bar)) { drawBoxes(); return; }
      if (d.kind === 'move' && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 5) { drawBoxes(); return; }
      let c = d.id ? byId(d.id) : null;
      if (!c) {
        const base = { groupbox: 'group', textbox: 'text', checkbox: 'check' }[d.type] || d.type;
        let n = 1;
        while (byId(`${base}${n}`)) n++;
        const { w = 5, h = 1, ...rest } = clone(defaults[d.type] || {});
        c = { id: `${base}${n}`, type: d.type, ...rest, x: 0, y: freeRow(null), w, h }; // a row of its own on the board, inside no panel
        page.components = [...(page.components || []), c];
      }
      const wasEach = !!(c.place && c.place.each);
      d0Moving = false;
      placeAt(c, ev.clientX, ev.clientY, d.grab, d.target || spot(ev.clientX, ev.clientY, c.id), d.where);
      if (wasEach && c.place && c.place.mode === 'in' && !c.place.each) {
        c.place.anchor = generalize(c.place.anchor);
        if (findAllOnSite(c.place.anchor).length > 1) c.place.each = true;
      }
      selected = c.id;
      commit();
      if (o.onSelect) o.onSelect(c.id);
    }

    // Moves a part (and what's inside it) on the board, where its cells decide what holds it.
    function moveOnBoard(c, x, y) {
      const inner = list().filter((k) => k !== c && topOf(k, list()) === topOf(c, list()) && boardInside(k, c));
      const dx = x - (Number(c.x) || 0);
      const dy = y - (Number(c.y) || 0);
      for (const k of [c, ...inner]) { k.x = (Number(k.x) || 0) + dx; k.y = (Number(k.y) || 0) + dy; }
    }
    function freeRow(except) {
      let y = -1;
      for (const k of list()) if (k !== except && !(except && boardInside(k, except))) y = Math.max(y, (Number(k.y) || 0) + Math.max(1, Number(k.h) || 1));
      return y + 1;
    }

    let d0Moving = false; // a part that already has a spot keeps its kind when moved
    function placeAt(c, x, y, grab, t, where, mode = currentMode()) {
      const g = grid();
      if (t.panel) {
        const r = t.host.getBoundingClientRect();
        const p = t.panel;
        const cx = Math.min(Math.max(0, Math.round((x - grab.x - r.left) / g)), Math.max(0, p.w - c.w));
        const cy = Math.min(Math.max(0, Math.round((y - grab.y - r.top) / g)), Math.max(0, p.h - c.h));
        moveOnBoard(c, (Number(p.x) || 0) + cx, (Number(p.y) || 0) + cy);
        delete c.place;
        return;
      }
      if (parentOf(c, list()) || list().some((k) => k !== c && CONTAINERS.has(k.type) && boardInside(c, k))) moveOnBoard(c, 0, freeRow(c));
      const e = t.el && t.el !== document.documentElement ? t.el : document.body;
      if (mode === 'in') {
        c.place = { mode: 'in', anchor: e === document.body ? 'body' : selectorFor(e), where: e === document.body ? 'end' : where || region(e, x, y) };
        if (everyRow && e !== document.body && !d0Moving) {
          c.place.anchor = generalize(c.place.anchor);
          if (findAllOnSite(c.place.anchor).length > 1) c.place.each = true;
        }
      } else if (mode === 'float') {
        const onBody = e === document.body;
        const r = onBody ? { left: -window.scrollX, top: -window.scrollY } : e.getBoundingClientRect();
        c.place = { mode: 'float', ...(onBody ? {} : { anchor: selectorFor(e) }), dx: Math.round(x - grab.x - r.left), dy: Math.round(y - grab.y - r.top) };
      } else {
        const w = c.w * g;
        const h = c.h * g;
        const left = x - grab.x;
        const top = y - grab.y;
        c.place = { mode: 'fixed',
          ...(left + w / 2 > window.innerWidth / 2 ? { right: Math.max(0, Math.round(window.innerWidth - left - w)) } : { left: Math.max(0, Math.round(left)) }),
          ...(top + h / 2 > window.innerHeight / 2 ? { bottom: Math.max(0, Math.round(window.innerHeight - top - h)) } : { top: Math.max(0, Math.round(top)) }) };
      }
    }

    // Picking: the builder wants a site element (for a step's selector). Hover shows it, a click takes it.
    let picking = null;
    function pick(cb) {
      picking = cb;
      pickLine.hidden = false;
      pickLine.textContent = 'Click the part of the site you mean. Esc stops.';
    }
    const onHover = (ev) => {
      if (!picking || drag) return;
      const t = spot(ev.clientX, ev.clientY);
      if (!t.el || t.el === document.body || t.el === document.documentElement) { hl.hidden = true; return; }
      const r = t.el.getBoundingClientRect();
      hl.hidden = false;
      line.style.cssText = '';
      Object.assign(hl.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };
    window.addEventListener('pointermove', onHover, true);
    const endPick = () => { picking = null; pickLine.hidden = true; hl.hidden = true; };

    // While designing, clicks on the site do nothing (so a link doesn't take you away).
    const block = (ev) => {
      if (ev.composedPath().includes(ui)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (picking && ev.type === 'click') {
        const t = spot(ev.clientX, ev.clientY);
        const e = t.el && t.el !== document.documentElement ? t.el : document.body;
        const cb = picking;
        endPick();
        cb({ selector: e === document.body ? 'body' : selectorFor(e), rows: generalize(selectorFor(e)), text: (e.innerText || e.value || '').trim().slice(0, 120) });
      }
    };
    const blocked = ['click', 'mousedown', 'mouseup', 'pointerdown', 'dblclick', 'submit', 'contextmenu', 'auxclick'];
    for (const t of blocked) window.addEventListener(t, block, true);
    const onMove = (ev) => moveDrag(ev);
    const onUp = (ev) => endDrag(ev);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    const onKey = (ev) => {
      const path = ev.composedPath();
      const typing = path[0] && /^(INPUT|TEXTAREA|SELECT)$/.test(path[0].tagName);
      if (typing) return;
      if (ev.key === 'Escape') { if (picking) endPick(); else select(null); return; }
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && selected && byId(selected)) {
        ev.preventDefault();
        const gone = byId(selected);
        const inner = list().filter((k) => k !== gone && boardInside(k, gone));
        page.components = list().filter((k) => k !== gone && !inner.includes(k));
        selected = null;
        commit();
        if (o.onSelect) o.onSelect(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    const ticker = setInterval(() => { if (!drag) drawBoxes(); }, 150);
    drawBoxes();

    function stop() {
      clearInterval(ticker);
      for (const t of blocked) window.removeEventListener(t, block, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointermove', onHover, true);
      ui.remove();
      app.destroy();
    }

    return {
      update(next) {
        page = clone(next);
        app.update(page);
        drawBoxes();
      },
      select: (id) => select(id, true),
      convert,
      pick,
      stop,
      app,
      get page() { return clone(page); },
      get mode() { return mode; },
      setMode(m) { mode = m; drawModes(); },
    };
  }

  // ---------- Kiro Recorder recordings ----------
  // The calls a page made while it was recorded, without the noise (pictures, scripts, styles,
  // and the site's own measuring), and a call turned into a request step.
  const NOISE_HOSTS = /(^|\.)([\w-]*metrics?[\w-]*|[\w-]*telemetry[\w-]*|[\w-]*analytics[\w-]*|[\w-]*rum[\w-]*|[\w-]*beacon[\w-]*|[\w-]*csm[\w-]*)\./i;
  const BROWSER_HEADERS = /^(cookie|user-agent|accept-encoding|accept-language|connection|host|origin|referer|content-length|pragma|cache-control|priority|dnt|te|upgrade-insecure-requests|sec-[\w-]+|:.*)$/i;
  // Sign-in and feature-flag calls the site's own code makes on every visit.
  const NOISE_URLS = /^https?:\/\/(cognito-identity\.|sts\.|login\.|signin\.|sso\.)|\/feature-?flags?\b|\/sso\/(login|redirect)\b/i;
  // Repeats of the same call (same method, address and body) show once, the last one,
  // with "times" saying how often it was made.
  function recordingCalls(rec) {
    const list = rec && Array.isArray(rec.network) ? rec.network : [];
    const kept = list.filter((e) => {
      if (!e || typeof e.url !== 'string' || !/^https?:/i.test(e.url)) return false;
      let host = '';
      try { host = new URL(e.url).host; } catch (err) { return false; }
      if (NOISE_HOSTS.test(host) || NOISE_URLS.test(e.url)) return false;
      const method = String(e.method || 'GET').toUpperCase();
      if (method === 'OPTIONS') return false; // the browser's own pre-flight check
      const kind = String(e.resourceType || '');
      return kind === 'XHR' || kind === 'Fetch' || (method !== 'GET' && kind !== 'Document') || /json/i.test(String(e.mimeType || ''));
    });
    const byKey = new Map();
    for (const e of kept) {
      const key = `${String(e.method || 'GET').toUpperCase()} ${e.url} ${typeof e.requestBody === 'string' ? e.requestBody : ''}`;
      const seen = byKey.get(key);
      byKey.delete(key); // so it sits where its last copy was
      // Keep the last copy that got an answer.
      byKey.set(key, { ...(seen && !e.status ? seen : e), times: seen ? seen.times + 1 : 1 });
    }
    return [...byKey.values()];
  }
  function fromRecording(e) {
    const method = String(e.method || 'GET').toUpperCase();
    const headers = {};
    const tokens = [];
    for (const [k, v] of Object.entries(e.requestHeaders || e.requestHeadersRaw || {})) {
      if (BROWSER_HEADERS.test(k)) continue;
      if (/^accept$/i.test(k) && /^\*\/\*$/.test(String(v))) continue;
      headers[k] = String(v);
      if (/csrf|xsrf|token|auth|session/i.test(k)) tokens.push(k);
    }
    const step = { do: 'request', method, url: e.url };
    if (Object.keys(headers).length) step.headers = headers;
    if (method !== 'GET' && method !== 'HEAD' && typeof e.requestBody === 'string' && e.requestBody !== '') {
      let body = e.requestBody;
      try { const v = JSON.parse(body); if (v && typeof v === 'object') body = v; } catch (err) { /* sent as text */ }
      step.body = body;
    }
    const text = typeof e.responseBody === 'string' ? e.responseBody : '';
    let json = null;
    try { json = JSON.parse(text); } catch (err) { /* not JSON */ }
    const answer = e.status ? { status: e.status, ok: e.status >= 200 && e.status < 300, url: e.url, headers: lowerKeys(e.responseHeaders || {}), text, json, ms: 0 } : null;
    return { step, answer, tokens };
  }

  // Every step in a list, also those inside If and For each.
  function allSteps(list, out = []) {
    for (const s of Array.isArray(list) ? list : []) {
      out.push(s);
      if (s && typeof s === 'object') for (const key of INNER[s.do] || []) allSteps(s[key], out);
    }
    return out;
  }

  // How large a page is, in grid cells: as wide as its parts reach (or its "width", when wider), as tall as they reach.
  function pageSize(page) {
    let w = 1;
    let h = 1;
    for (const c of Array.isArray(page && page.components) ? page.components : []) {
      if (!c || typeof c !== 'object') continue;
      w = Math.max(w, (Math.max(0, Number(c.x) || 0)) + Math.max(1, Number(c.w) || 1));
      h = Math.max(h, (Math.max(0, Number(c.y) || 0)) + Math.max(1, Number(c.h) || 1));
    }
    if (page && Number.isInteger(page.width) && page.width > w) w = page.width;
    return { w, h };
  }

  // ---------- what flows where (the builder's wires) ----------
  // The first name of every path in a {{ }} value or a "from" path: "rows" for {{rows | count}}.
  function exprRoots(node, out) {
    if (!node || typeof node !== 'object') return out;
    if (node.path !== undefined) {
      const first = parsePath(node.path)[0];
      if (typeof first === 'string') out.add(first);
    }
    for (const k of ['a', 'b', 'c']) if (node[k]) exprRoots(node[k], out);
    if (Array.isArray(node.args)) for (const x of node.args) exprRoots(x, out);
    return out;
  }
  function namesIn(value, out = new Set()) {
    if (typeof value === 'string') {
      for (const m of value.matchAll(/(?<!\\)\{\{\s*([^{}]+?)\s*\}\}/g)) { try { exprRoots(parseExpr(m[1]), out); } catch (e) { /* a broken value reads nothing */ } }
    } else if (Array.isArray(value)) value.forEach((v) => namesIn(v, out));
    else if (value && typeof value === 'object') Object.values(value).forEach((v) => namesIn(v, out));
    return out;
  }
  // What one step reads (names), writes (component ids), runs (buttons) and keeps (names).
  function stepFlow(st) {
    const reads = new Set();
    const writes = new Set();
    const runs = new Set();
    const keeps = new Set();
    const puts = new Map(); // a component id -> what is put into it, in short ("name" for response.json.name)
    for (const [k, v] of Object.entries(st)) {
      if (k === 'do' || k === 'target' || k === 'note' || (INNER[st.do] || []).includes(k) || (st.do === 'code' && k === 'code')) continue;
      if ((k === 'from' || k === 'test') && typeof v === 'string') { try { exprRoots(parseExpr(v), reads); } catch (e) { /* broken */ } }
      else if (!((st.do === 'keep' && k === 'name') || k === 'as')) namesIn(v, reads);
    }
    if (st.do === 'each' && typeof st.in === 'string') namesIn(st.in, reads);
    if (st.do === 'code' && typeof st.code === 'string') {
      for (const m of st.code.matchAll(/\bvalues\s*(?:\.\s*([A-Za-z][\w]*)|\[\s*['"`]([A-Za-z][\w-]*)['"`]\s*\])/g)) reads.add(m[1] || m[2]);
      for (const m of st.code.matchAll(/\bget\s*\(\s*['"`]([A-Za-z][\w-]*)/g)) reads.add(m[1]);
      for (const m of st.code.matchAll(/\bset\s*\(\s*['"`]([A-Za-z][\w-]*)['"`]/g)) writes.add(m[1]);
    }
    if (typeof st.target === 'string' && st.target) (st.do === 'click' ? runs : writes).add(st.target);
    if (typeof st.target === 'string' && st.target && st.do !== 'click') {
      let what = st.do === 'options' ? 'options' : st.do === 'addrow' ? 'a row' : 'a value';
      if (typeof st.from === 'string' && st.from.trim()) {
        const bits = st.from.trim().split(/[.[\]"']+/).filter(Boolean);
        what = st.do === 'options' ? 'options' : bits[bits.length - 1] || what;
      }
      puts.set(st.target, what);
    }
    for (const t of writes) if (!puts.has(t)) puts.set(t, 'code');
    if (st.do === 'keep' && typeof st.name === 'string') keeps.add(st.name);
    if (['request', 'read', 'code'].includes(st.do)) keeps.add(typeof st.as === 'string' && st.as ? st.as : st.do === 'request' ? 'response' : st.do === 'code' ? 'result' : '');
    keeps.delete('');
    if (st.do === 'each') keeps.add(typeof st.as === 'string' && st.as ? st.as : 'item');
    return { reads, writes, runs, keeps, puts };
  }
  // The wires of a page: [{ from, to, kind, name }], kind "in" (a value goes into a part),
  // "out" (a step puts something into a part) or "run" (a step runs another button).
  // "@page" stands for the page's own steps (when it opens, every few minutes).
  function flows(page) {
    const comps = (Array.isArray(page && page.components) ? page.components : []).filter((c) => c && typeof c === 'object' && typeof c.id === 'string');
    const ids = new Set(comps.map((c) => c.id));
    const owners = comps.map((c) => ({ id: c.id, c, steps: ALL_EVENTS.flatMap((ev) => allSteps(c[ev])) }));
    owners.push({ id: '@page', c: null, steps: [...allSteps(page && page.onLoad), ...allSteps(page && page.onTimer)] });
    const info = owners.map((o) => {
      const reads = new Set();
      const writes = new Set();
      const runs = new Set();
      const keeps = new Set();
      const puts = new Map();
      for (const st of o.steps) {
        if (!st || typeof st !== 'object') continue;
        const f = stepFlow(st);
        f.puts.forEach((v, k) => { const old = puts.get(k); puts.set(k, old && old !== v ? `${old}, ${v}` : v); });
        f.reads.forEach((x) => reads.add(x));
        f.writes.forEach((x) => writes.add(x));
        f.runs.forEach((x) => runs.add(x));
        f.keeps.forEach((x) => keeps.add(x));
      }
      // A part's own text that shows a value: a label "{{rows | count}} rows".
      if (o.c) for (const key of ['text', 'title', 'value', 'url', 'src', 'max', 'placeholder', 'rows']) if (typeof o.c[key] === 'string') namesIn(o.c[key], reads);
      return { ...o, reads, writes, runs, keeps, puts };
    });
    const makers = new Map(); // a kept name -> the owners that keep it
    for (const o of info) for (const n of o.keeps) { if (!makers.has(n)) makers.set(n, []); makers.get(n).push(o.id); }
    const out = [];
    const seen = new Set();
    const add = (from, to, kind, name) => {
      if (from === to) return;
      const k = `${from}>${to}>${kind}`;
      if (seen.has(k)) { const e = out.find((x) => `${x.from}>${x.to}>${x.kind}` === k); if (name && !e.names.includes(name)) e.names.push(name); return; }
      seen.add(k);
      out.push({ from, to, kind, names: name ? [name] : [] });
    };
    const BUILT_IN = new Set(['now', 'today', 'site', 'row', 'item', 'index']);
    for (const o of info) {
      for (const n of o.reads) {
        if (o.keeps.has(n) || BUILT_IN.has(n)) continue;
        if (ids.has(n)) add(n, o.id, 'in', n);
        else for (const m of makers.get(n) || []) add(m, o.id, 'in', n);
      }
      for (const t of o.writes) if (ids.has(t)) add(o.id, t, 'out', o.puts.get(t) || '');
      for (const t of o.runs) if (ids.has(t)) add(o.id, t, 'run', '');
    }
    for (const e of out) e.name = e.names.join(', ');
    return out.map(({ names, ...e }) => e);
  }

  // Every step of a page: its components' events and the page's own, also the ones inside If and For each.
  function pageSteps(page) {
    const out = [];
    for (const c of [...(Array.isArray(page && page.components) ? page.components : []), { onClick: page && page.onLoad, onEnter: page && page.onTimer }]) {
      if (c && typeof c === 'object') for (const ev of ALL_EVENTS) allSteps(c[ev], out);
    }
    return out.filter((st) => st && typeof st === 'object');
  }

  // The hosts a page's requests go to, for the userscript's @connect lines.
  // "wildcard" is true when a URL's host comes from a value ("https://{{site}}/...").
  function requestHosts(page) {
    const hosts = new Set();
    let wildcard = false;
    for (const c of [...(Array.isArray(page.components) ? page.components : []), { onClick: page.onLoad, onEnter: page.onTimer }]) {
      if (!c || typeof c !== 'object') continue;
      for (const ev of ALL_EVENTS) {
        for (const s of allSteps(c[ev])) {
          // Addresses written out in a step's JavaScript count too.
          if (s && s.do === 'code' && typeof s.code === 'string') {
            for (const m of s.code.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)) hosts.add(m[1].toLowerCase());
            continue;
          }
          if (!s || s.do !== 'request' || typeof s.url !== 'string') continue;
          const url = s.url.trim();
          if (url.startsWith('{{')) { wildcard = true; continue; } // the whole address comes from a value
          const m = /^(https?:)?\/\/([^/?#]*)/i.exec(url);
          if (!m) continue; // "/api/x": the page's own site
          if (m[2].includes('{{')) wildcard = true;
          else if (m[2].trim()) hosts.add(m[2].trim().replace(/:\d+$/, '').toLowerCase());
        }
      }
    }
    // A picture's site, when written out: the picture may have to be fetched through Tampermonkey.
    for (const c of Array.isArray(page.components) ? page.components : []) {
      const m = c && c.type === 'image' && typeof c.src === 'string' ? /^https?:\/\/([A-Za-z0-9.-]+)/i.exec(c.src.trim()) : null;
      if (m) hosts.add(m[1].toLowerCase());
    }
    return { hosts: [...hosts].sort(), wildcard };
  }

  return {
    VERSION, TYPES, STEP_TYPES, SITE_STEPS, CODE_NAMES, LIB_RE, codeKey, pageSteps, pageSize, flows, stepFlow, recordingCalls, fromRecording, INNER, EVENTS, PAGE_EVENTS, KEY_RE, CONTAINERS: [...CONTAINERS], selectorFor, findOnSite, findAllOnSite, generalize, topOf, designSite, LOOK: { part: PART_LOOK, page: PAGE_LOOK, fonts: Object.keys(FONTS) }, CONDITIONS: Object.keys(CONDITIONS), mount, validate, requestHosts, allSteps,
    PIPES: Object.keys(PIPES),
    _: { parsePath, getPath, evalExpr, parseExpr, fill, fillUrl, fillDeep, toText, formatDate, truthy, isColor, lookVars, parseCSV, toCSV, namesIn },
  };
})();
