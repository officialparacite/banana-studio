// The inside model (builder/inside/model.js): its catalog, its editing functions, and the
// compiler from a graph to steps and {{ }} values. In Node, no browser:
//   node tests/inside.test.mjs
// Compiled pages are checked two ways: the exact steps, and by running them in the real
// runtime (runtime/banana.js), mounted here on a small stand-in for the browser's page.
//
// Old pages for the import round trip: every .json in examples/ and factory/ of this project,
// and in the folders named in BANANA_OLD_PAGES (separated by ":"), when they are there.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const Inside = require(path.join(ROOT, 'builder/inside/model.js'));
const { checkPage } = require(path.join(ROOT, 'lib/check.js'));
const { SELF, PAGE } = Inside;

let fails = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
};
const yes = (name, cond, detail) => eq(name + (detail && !cond ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''), !!cond, true);
const copy = (v) => JSON.parse(JSON.stringify(v));
const throws = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };

// ---------- the real runtime, on a stand-in for the browser's page ----------
class Piece {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.kids = []; this.dataset = {}; this.attrs = {}; this.heard = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    this.textContent = ''; this.value = ''; this.options = []; this.hidden = false; this.checked = false;
  }
  append(...kids) { this.kids.push(...kids); if (this.tagName === 'SELECT') this.options = this.kids; }
  remove() {}
  addEventListener(type, fn) { (this.heard[type] = this.heard[type] || []).push(fn); }
  removeEventListener() {}
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  set href(v) { this.attrs.href = String(v); }
  get href() { return this.attrs.href || ''; }
  attachShadow() { this.shadowRoot = new Piece('shadow'); return this.shadowRoot; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
}
const box = vm.createContext({
  console, URL, encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout, setInterval, clearInterval,
  document: { createElement: (tag) => new Piece(tag), title: '', hasFocus: () => true },
  window: { addEventListener() {}, removeEventListener() {} },
});
vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'runtime/banana.js'), 'utf8')}\n;globalThis.__Banana = Banana;`, box, { filename: 'runtime/banana.js' });
const Banana = box.__Banana;
const { fill, fillUrl, fillDeep, evalExpr, parseExpr } = Banana._;

// Mounts a page the way the builder's Run mode does. answers: what each call gives, by "METHOD address".
// Gives the app, and what the steps did outside the page (calls made, links opened, texts copied, steps run).
function run(page, answers = {}, siteUrl = 'https://example.com/practice/people/mchen', code = {}) {
  const did = { calls: [], opened: [], copied: [], asked: [], steps: [], say: [] };
  const app = Banana.mount(new Piece('div'), page, {
    embedded: true, siteUrl,
    code: Object.fromEntries(Object.entries(code).map(([src, fn]) => [Banana.codeKey(src), fn])), // a Script's JavaScript, written out here as a real function
    request: async (req) => {
      did.calls.push(`${req.method} ${req.url}`);
      const a = answers[`${req.method} ${req.url}`];
      return { status: a === undefined ? 404 : 200, url: req.url, headers: {}, text: a === undefined ? 'nothing here' : JSON.stringify(a) };
    },
    effects: { open: (url) => did.opened.push(url), copy: (text) => did.copied.push(text), confirm: (text) => { did.asked.push(text); return did.sayYes !== false; }, sound: () => {}, download: () => {} },
    notify: async () => {},
    onStep: (e) => { if (e.phase === 'start') did.steps.push(Inside.nodeOfStep(e.step)); },
    onStatus: (line) => did.say.push(line.text),
  });
  return { app, did };
}
const basePage = (components, more = {}) => ({ title: 'Test', host: 'https://example.com', path: '/test', components, ...more });
const part = (id, type, more = {}) => ({ id, type, x: 0, y: 0, w: 6, h: 2, note: `the ${type}`, ...more });
const errorsOf = (page) => Banana.validate(page).errors;
// Builds an inside with the editing functions: build((add, wire) => { ... }) where add(kind, props, x, y)
// gives the new node's id and wire(from, to, opts) connects.
function build(fn, owner) {
  let g = Inside.empty();
  const add = (kind, props, x = 0, y = 0) => { g = Inside.addNode(g, kind, { props, x, y }); return g.nodes[g.nodes.length - 1].id; };
  const wire = (from, to, opts = {}) => { g = Inside.connect(g, from, to, { owner, ...opts }); return g.wires[g.wires.length - 1].id; };
  const edit = (f) => { g = f(g); };
  fn(add, wire, edit);
  return g;
}
const partOf = (page, id) => page.components.find((c) => c.id === id);
const codes = (problems) => problems.map((p) => p.code).sort();

// ---------- the catalog ----------
const { catalog } = Inside;
const kinds = Object.keys(catalog.kinds);
eq('every step the runtime has is an action kind, but For each (it stays inside Old steps)',
  Banana.STEP_TYPES.filter((t) => !(catalog.kinds[t] && catalog.kinds[t].role === 'action')), ['each']);
eq('the catalog says which steps have no component of their own', catalog.unwrapped, ['each']);
eq('every kind is in exactly one group', kinds.filter((k) => catalog.groups.filter((g) => g.kinds.includes(k)).length !== 1), []);
eq('every kind has a name, a plain line, a role, fields and outputs',
  kinds.filter((k) => { const d = catalog.kinds[k]; return !(d.title && d.about && /\.$/.test(d.about) && ['action', 'value', 'ref'].includes(d.role) && Array.isArray(d.fields) && Array.isArray(d.outputs)); }), []);
eq('every field has a name, a label, a type and says whether it is rarely used',
  kinds.flatMap((k) => catalog.kinds[k].fields.filter((f) => !(f.name && f.label && typeof f.more === 'boolean' && typeof f.required === 'boolean' && typeof f.placeholder === 'string'
    && ['text', 'value', 'expr', 'object', 'plain', 'name', 'choice', 'yesno', 'number', 'part', 'code', 'color', 'steps'].includes(f.type))).map((f) => `${k}.${f.name}`)), []);
eq('every action has run and done; If also has yes and no',
  [kinds.filter((k) => catalog.kinds[k].role === 'action' && !(Inside.inputsOf({ kind: k })[0].name === 'run' && catalog.kinds[k].outputs.some((o) => o.name === 'done' && o.type === 'event'))),
    catalog.kinds.if.outputs.filter((o) => o.type === 'event').map((o) => o.name)], [[], ['yes', 'no', 'done']]);
eq('values and references have no run', kinds.filter((k) => catalog.kinds[k].role !== 'action' && Inside.inputsOf({ kind: k }).some((i) => i.event)), []);
eq('the names the palette shows', ['request', 'set', 'options', 'addrow', 'open', 'copy', 'download', 'notify', 'sound', 'tab', 'status', 'wait', 'confirm', 'keep', 'click', 'code', 'stop', 'if', 'raw'].map((k) => catalog.kinds[k].title),
  ['Call an API', 'Put into a part', 'Fill a dropdown', 'Add a row', 'Open a link', 'Copy', 'Download', 'Notify', 'Play a sound', 'Tab title', 'Status line', 'Wait', 'Ask to confirm', 'Remember', 'Press a button', 'Script', 'Stop', 'If', 'Old steps']);
eq('the value kinds', kinds.filter((k) => catalog.kinds[k].role === 'value'), ['compare', 'choose', 'add', 'subtract', 'multiply', 'divide', 'round', 'join', 'replace', 'match', 'where', 'count', 'sum', 'date']);
eq('fieldsOf and kindOf give copies', [Inside.fieldsOf('open').map((f) => f.name), Inside.fieldsOf('nope'), Inside.kindOf('nope'), Inside.kindOf('open').title, (() => { Inside.fieldsOf('open')[0].name = 'x'; return Inside.fieldsOf('open')[0].name; })()],
  [['url'], [], null, 'Open a link', 'url']);
eq('the types of signal, for wire colors', catalog.types, ['event', 'text', 'number', 'yesno', 'list', 'any']);

// what "@self" gives and takes, against the runtime's own events
const eventsOf = (type) => Inside.selfPorts({ type }).gives.filter((p) => p.event).map((p) => p.event);
eq('each part type gives exactly the events the runtime runs for it', Banana.TYPES.filter((t) => JSON.stringify(eventsOf(t)) !== JSON.stringify(Banana.EVENTS[t] || [])), []);
eq('the page gives opened and timer', Inside.selfPorts(basePage([])).gives.map((p) => [p.name, p.event]), [['opened', 'onLoad'], ['timer', 'onTimer']]);
eq('a button gives clicked and takes its text; a text box gives enter and its value; a table gives rowClicked, its rows and the clicked row',
  [Inside.selfPorts({ type: 'button' }), Inside.selfPorts({ type: 'textbox' }).gives.map((p) => `${p.name}:${p.type}`), Inside.selfPorts({ type: 'table' }).gives.map((p) => `${p.name}:${p.type}`), Inside.selfPorts({ type: 'table' }).takes.map((p) => p.prop)],
  [{ title: 'This button', gives: [{ name: 'clicked', label: 'clicked', type: 'event', paths: false, event: 'onClick' }], takes: [{ name: 'text', label: 'Text', type: 'text', prop: 'text' }] },
    ['enter:event', 'value:text'], ['rowClicked:event', 'value:list', 'selected:any', 'selectedIndex:number'], ['rows']]);
eq('what takes a value: label, badge, button, link, image, progress bar, table, JSON box',
  Object.fromEntries(Banana.TYPES.map((t) => [t, Inside.selfPorts({ type: t }).takes.map((p) => p.prop).join(',')]).filter(([, v]) => v)),
  { label: 'text', badge: 'text', button: 'text', link: 'text,url', progress: 'value,max', image: 'src', table: 'rows', json: 'value' });

// ---------- picture 1: a click -> a call -> open a link from a field of the answer and a piece of the address ----------
const seeButton = part('see', 'button', { text: 'See manager' });
const flow1 = build((add, wire) => {
  const call = add('request', { url: '/practice/api/people/.json' }, 320, 80);
  const open = add('open', { url: '/practice/people/?from=' }, 760, 140);
  const site = add('site', {}, 40, 200);
  wire([SELF, 'clicked'], [call, 'run']);
  wire([site, 'parts[2]'], [call, 'url'], { at: '/practice/api/people/'.length });
  wire([call, 'json.manager.login'], [open, 'url'], { at: '/practice/people/'.length }); // also wires done -> run
  wire([site, 'parts[2]'], [open, 'url'], { at: 1000 });
}, seeButton);
eq('picture 1: the inside the editing functions made', flow1, {
  nodes: [{ id: 'n1', kind: 'request', x: 320, y: 80, props: { method: 'GET', url: '/practice/api/people/{{wire:w2}}.json' } },
    { id: 'n2', kind: 'open', x: 760, y: 140, props: { url: '/practice/people/{{wire:w3}}?from={{wire:w5}}' } },
    { id: 'n3', kind: 'site', x: 40, y: 200, props: {} }],
  wires: [{ id: 'w1', from: [SELF, 'clicked'], to: ['n1', 'run'] }, { id: 'w2', from: ['n3', 'parts[2]'], to: ['n1', 'url'] },
    { id: 'w4', from: ['n1', 'done'], to: ['n2', 'run'] }, { id: 'w3', from: ['n1', 'json.manager.login'], to: ['n2', 'url'] }, { id: 'w5', from: ['n3', 'parts[2]'], to: ['n2', 'url'] }],
  pins: [],
});
const page1 = basePage([{ ...seeButton, inside: flow1 }, part('bar', 'status')]);
const out1 = Inside.compile(page1);
eq('picture 1: the exact steps', partOf(out1.page, 'see').onClick, [
  { do: 'request', method: 'GET', url: '/practice/api/people/{{site.parts[2]}}.json', as: 'see_n1', node: 'n1' },
  { do: 'open', url: '/practice/people/{{see_n1.json.manager.login}}?from={{site.parts[2]}}', node: 'n2' }]);
eq('picture 1: no problems, and the runtime finds nothing wrong with the page', [out1.problems, errorsOf(out1.page)], [[], []]);
{
  const { app, did } = run(out1.page, { 'GET /practice/api/people/mchen.json': { login: 'mchen', manager: { login: 'dkim' } } });
  await app.click('see');
  eq('picture 1, run: the call goes out with the piece of the address, then the link opens with the field of the answer',
    [did.calls, did.opened, did.steps], [['GET /practice/api/people/mchen.json'], ['/practice/people/dkim?from=mchen'], ['n1', 'n2']]);
}
eq('compiling does not change the page it is given', JSON.stringify(page1.components[0].onClick), undefined);
eq('compiling twice gives the same as once', JSON.stringify(Inside.compile(out1.page).page), JSON.stringify(out1.page));
eq('the same page in gives the same page out', JSON.stringify(Inside.compile(copy(page1))), JSON.stringify(out1));
eq('the compiled page keeps its inside as it was', partOf(out1.page, 'see').inside, flow1);
eq('the checker knows "inside" on a part and "node" on a step', checkPage(out1.page).warnings.filter((w) => /"inside"|"node"/.test(w)), []);

// ---------- picture 2: two numbers -> Multiply -> Compare / Subtract -> Join text -> Choose -> a label's text ----------
const noteLabel = part('note', 'label');
const flow2 = build((add, wire) => {
  const price = add('ref', { target: 'price' }, 40, 80);
  const qty = add('ref', { target: 'qty' }, 40, 200);
  const times = add('multiply', {}, 300, 100);
  const enough = add('compare', { op: 'gte', b: '50' }, 600, 40);
  const short = add('subtract', { a: '50' }, 600, 260);
  const words = add('join', { text: 'Add  more for free delivery' }, 860, 300);
  const pick = add('choose', { then: 'Free delivery' }, 1160, 200);
  wire([price, 'value'], [times, 'a']);
  wire([qty, 'value'], [times, 'b']);
  wire([times, 'value'], [enough, 'a']);
  wire([times, 'value'], [short, 'b']);
  wire([short, 'value'], [words, 'text'], { at: 4 });
  wire([enough, 'value'], [pick, 'if']);
  wire([words, 'value'], [pick, 'else']);
  wire([pick, 'value'], [SELF, 'text']);
}, noteLabel);
const page2 = basePage([part('price', 'textbox'), part('qty', 'textbox'), { ...noteLabel, inside: flow2 }]);
const out2 = Inside.compile(page2);
const noteText = partOf(out2.page, 'note').text;
eq('picture 2: the label\'s text is one value', noteText, "{{((price * qty) >= 50) ? 'Free delivery' : ('Add ' | glue(50 - (price * qty), ' more for free delivery'))}}");
eq('picture 2: no problems, no events, and the runtime reads the value', [out2.problems, errorsOf(out2.page), partOf(out2.page, 'note').inside.fed, Object.keys(partOf(out2.page, 'note')).filter((k) => /^on/.test(k))], [[], [], ['text'], []]);
eq('picture 2: the label for several inputs', [['2.50', '3'], ['10', '5'], ['10', '4.5'], ['', ''], ['12.5', 4]].map(([price, qty]) => fill(noteText, { price, qty })),
  ['Add 42.5 more for free delivery', 'Free delivery', 'Add 5 more for free delivery', 'Add 50 more for free delivery', 'Free delivery']);
{
  const { app } = run(out2.page);
  const seen = [app.get('note')];
  app.set('price', '2.50'); app.set('qty', '3'); seen.push(app.get('note'));
  app.set('qty', '30'); seen.push(app.get('note'));
  eq('picture 2, run: the label follows the two boxes all the time', seen, ['Add 50 more for free delivery', 'Add 42.5 more for free delivery', 'Free delivery']);
}

// ---------- If with both branches ----------
const ifInside = (owner) => build((add, wire) => {
  const box = add('ref', { target: 'age' }, 40, 300);
  const check = add('if', { op: 'gte', right: '18' }, 320, 80);
  const adult = add('status', { text: 'Adult' }, 580, 40);
  const adult2 = add('set', { target: 'out', value: 'yes: ' }, 840, 40);
  const child = add('status', { text: 'Not yet' }, 580, 200);
  const after = add('status', { text: 'Checked' }, 580, 360);
  wire([SELF, 'clicked'], [check, 'run']);
  wire([box, 'value'], [check, 'left']);
  wire([check, 'yes'], [adult, 'run']);
  wire([adult, 'done'], [adult2, 'run']);
  wire([box, 'value'], [adult2, 'value'], { at: 5 });
  wire([check, 'no'], [child, 'run']);
  wire([check, 'done'], [after, 'run']);
}, owner);
const goButton = part('go', 'button');
const page3 = basePage([part('age', 'textbox'), part('out', 'label'), { ...goButton, inside: ifInside(goButton) }, part('bar', 'status')]);
const out3 = Inside.compile(page3);
eq('If: the yes chain is "then", the no chain is "else", and done goes on after it', partOf(out3.page, 'go').onClick, [
  { do: 'if', left: '{{age}}', op: 'gte', right: '18',
    then: [{ do: 'status', text: 'Adult', node: 'n3' }, { do: 'set', target: 'out', value: 'yes: {{age}}', node: 'n4' }],
    else: [{ do: 'status', text: 'Not yet', node: 'n5' }], node: 'n2' },
  { do: 'status', text: 'Checked', node: 'n6' }]);
eq('If: no problems', [out3.problems, errorsOf(out3.page)], [[], []]);
for (const [age, want, label] of [['30', ['n2', 'n3', 'n4', 'n6'], 'yes: 30'], ['7', ['n2', 'n5', 'n6'], '']]) {
  const { app, did } = run(out3.page);
  app.set('age', age);
  await app.click('go');
  eq(`If, run with ${age}: the right branch runs, then what follows done`, [did.steps, app.get('out')], [want, label]);
}
{
  // "is yes" and "is no" look at one value; a typed test goes through as it is
  const g = build((add, wire) => {
    const box = add('ref', { target: 'age' }, 0, 0);
    const a = add('if', {}, 320, 0);
    const b = add('if', { op: 'no' }, 320, 100);
    const c = add('if', { test: 'age > 3 and age < 9' }, 320, 200);
    const d = add('if', { test: '', op: 'empty' }, 320, 300);
    for (const n of [a, b, c, d]) wire([SELF, 'clicked'], [n, 'run']);
    wire([box, 'value'], [a, 'left']); wire([box, 'value'], [b, 'left']); wire([box, 'value'], [c, 'test']); wire([box, 'value'], [d, 'left']);
  });
  const steps = partOf(Inside.compile(basePage([part('age', 'checkbox'), { ...goButton, inside: g }])).page, 'go').onClick;
  eq('If: "is yes" and "is no" become the runtime\'s test; a wire into a typed test replaces it; other checks stay as they are', steps,
    [{ do: 'if', test: 'age', node: 'n2' }, { do: 'if', test: '!age', node: 'n3' }, { do: 'if', test: 'age', node: 'n4' }, { do: 'if', left: '{{age}}', op: 'empty', node: 'n5' }]);
}

// ---------- two actions on one event run top to bottom ----------
const twoInside = (y1, y2, x1 = 320, x2 = 320) => build((add, wire) => {
  const a = add('status', { text: 'first made' }, x1, y1);
  const b = add('status', { text: 'second made' }, x2, y2);
  const c = add('status', { text: 'after first made' }, 600, 500);
  wire([SELF, 'clicked'], [b, 'run']);
  wire([SELF, 'clicked'], [a, 'run']);
  wire([a, 'done'], [c, 'run']);
});
const orderOf = (g) => partOf(Inside.compile(basePage([{ ...goButton, inside: g }])).page, 'go').onClick.map((s) => s.node);
eq('two actions on one event: the higher one first, and each one\'s "done" chain before the next (whatever order they were wired in)',
  [orderOf(twoInside(80, 200)), orderOf(twoInside(200, 80)), orderOf(twoInside(80, 80, 500, 320)), orderOf(twoInside(80, 80))],
  [['n1', 'n3', 'n2'], ['n2', 'n1', 'n3'], ['n2', 'n1', 'n3'], ['n1', 'n3', 'n2']]);
{
  const { app, did } = run(Inside.compile(basePage([{ ...goButton, inside: twoInside(200, 80) }, part('bar', 'status')])).page);
  await app.click('go');
  eq('two actions, run: the status lines come in that order', did.say, ['second made', 'first made', 'after first made']);
}

// ---------- Put into a part after a call ----------
const lookInside = (owner) => build((add, wire) => {
  const who = add('ref', { target: 'who' }, 40, 200);
  const call = add('request', { url: '/practice/api/people/' }, 320, 80);
  const put = add('set', { target: 'name' }, 600, 80);
  const rows = add('set', { target: 'team' }, 600, 240);
  wire([SELF, 'enter'], [call, 'run']);
  wire([who, 'value'], [call, 'url'], { at: 999 });
  wire([call, 'json.name'], [put, 'value']);  // also done -> run
  wire([call, 'done'], [rows, 'run']);
  wire([call, 'json.reports'], [rows, 'value']);
}, owner);
const whoBox = part('who', 'textbox');
const page5 = basePage([{ ...whoBox, inside: lookInside(whoBox) }, part('name', 'label'), part('team', 'table'), part('bar', 'status')]);
const out5 = Inside.compile(page5);
eq('Put into a part after a call: the exact steps (a value wire between two actions also wired done -> run)', partOf(out5.page, 'who').onEnter, [
  { do: 'request', method: 'GET', url: '/practice/api/people/{{who}}', as: 'who_n2', node: 'n2' },
  { do: 'set', target: 'name', value: '{{who_n2.json.name}}', node: 'n3' },
  { do: 'set', target: 'team', value: '{{who_n2.json.reports}}', node: 'n4' }]);
{
  const { app, did } = run(out5.page, { 'GET /practice/api/people/m%20chen': { name: 'Maya Chen', reports: [{ login: 'dkim' }, { login: 'apatel' }] } });
  app.set('who', 'm chen');
  await app.run(partOf(out5.page, 'who').onEnter);
  eq('Put into a part, run: the label gets the name, the table gets the rows as a list (a value in an address is encoded)',
    [app.get('name'), app.get('team').length, app.get('team')[1].login, did.steps, out5.problems], ['Maya Chen', 2, 'apatel', ['n2', 'n3', 'n4'], []]);
}

// ---------- problems: plain sentences, never a throw, and still the best page it can make ----------
const N = (id, kind, props = {}, x = 0, y = 0) => ({ id, kind, x, y, props });
const W = (id, from, to) => ({ id, from, to });
const withInside = (owner, nodes, wires, others = []) => basePage([{ ...owner, inside: { nodes, wires, pins: [] } }, ...others]);
const problemsOf = (owner, nodes, wires, others) => Inside.compile(withInside(owner, nodes, wires, others)).problems;
const one = (list, code) => list.filter((p) => p.code === code).map((p) => p.text);
{
  const r = Inside.compile(withInside(goButton, [N('n1', 'status', { text: 'a' }), N('n2', 'status', { text: 'b' })], [W('w1', [SELF, 'clicked'], ['n1', 'run'])]));
  eq('an action nothing runs is reported, and left out of the steps', [r.problems, partOf(r.page, 'go').onClick.map((s) => s.node)],
    [[{ part: 'go', node: 'n2', wire: null, field: null, code: 'unrun', text: 'Nothing runs Status line. Wire an event into its "run".' }], ['n1']]);
}
{
  const r = Inside.compile(withInside(goButton, [N('n1', 'open', { url: '/practice/people/{{wire:w9}}/x' })], [W('w1', [SELF, 'clicked'], ['n1', 'run'])]));
  eq('a hole without a wire is reported, and the step runs without it', [r.problems.map((p) => [p.code, p.node, p.field, p.text]), partOf(r.page, 'go').onClick[0].url, errorsOf(r.page)],
    [[['nowire', 'n1', 'url', 'Open a link: "Address" has a gap that no wire fills. Wire a value in, or take the gap out.']], '/practice/people//x', []]);
}
eq('a hole whose wire goes somewhere else is a hole without a wire',
  codes(problemsOf(goButton, [N('n1', 'open', { url: '{{wire:w2}}' }), N('n2', 'status', { text: '{{wire:w2}}' }), N('n3', 'site')],
    [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w3', ['n1', 'done'], ['n2', 'run']), W('w2', ['n3', 'host'], ['n2', 'text'])])), ['nowire']);
eq('a wire whose hole is missing from its field is reported',
  problemsOf(goButton, [N('n1', 'open', { url: '/practice' }), N('n2', 'site')], [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', ['n2', 'host'], ['n1', 'url'])]).map((p) => [p.code, p.wire, p.node, p.field, p.text]),
  [['nohole', 'w2', 'n1', 'url', 'A wire goes into "Address" of Open a link, but that field has no place for it. Remove the wire and wire it again.']]);
eq('a wire to a field that does not exist is reported (on a node, and on the part itself)',
  [problemsOf(goButton, [N('n1', 'open', { url: '/practice' }), N('n2', 'site')], [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', ['n2', 'host'], ['n1', 'address'])]).map((p) => [p.code, p.text]),
    problemsOf(goButton, [N('n2', 'site')], [W('w2', ['n2', 'host'], [SELF, 'colour'])]).map((p) => [p.code, p.text]),
    one(problemsOf(goButton, [N('n1', 'wait', { seconds: 1 }), N('n2', 'site')], [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', ['n2', 'host'], ['n1', 'seconds'])]), 'nofield')],
  [[['nofield', 'Open a link has no input named "address". Remove the wire.']], [['nofield', 'This button has no input named "colour". Remove the wire.']], ['Wait has no input named "seconds". Remove the wire.']]);
{
  const r = Inside.compile(withInside(noteLabel, [N('n1', 'add', { a: '{{wire:w1}}', b: '1' }), N('n2', 'multiply', { a: '{{wire:w2}}', b: '2' })],
    [W('w1', ['n2', 'value'], ['n1', 'a']), W('w2', ['n1', 'value'], ['n2', 'a']), W('w3', ['n1', 'value'], [SELF, 'text'])]));
  eq('a loop of value nodes is reported once, and the text is still a value the runtime can read',
    [r.problems.map((p) => [p.code, p.text]), errorsOf(r.page), fill(partOf(r.page, 'note').text, {})],
    [[['loop', 'These feed each other in a circle: Add, Multiply. Take one wire out.']], [], '1']);
}
eq('a reference to a part that is gone is reported once (not again for its wires), also for a step\'s target',
  [problemsOf(noteLabel, [N('n1', 'ref', { target: 'old' })], [W('w1', ['n1', 'value'], [SELF, 'text'])]).map((p) => [p.code, p.node, p.field, p.text]),
    one(problemsOf(goButton, [N('n1', 'set', { target: 'old', value: 'x' })], [W('w1', [SELF, 'clicked'], ['n1', 'run'])]), 'gone'),
    one(problemsOf(goButton, [N('n1', 'click', { target: 'age' })], [W('w1', [SELF, 'clicked'], ['n1', 'run'])], [part('age', 'textbox')]), 'wrongpart')],
  [[['gone', 'n1', 'target', 'A part of the page: the part "old" is gone. Pick another.']], ['Put into a part: the part "old" is gone. Pick another.'], ['Press a button: "age" can\'t be used for "Button". Pick another part.']]);
eq('a missing required field is reported by its label',
  problemsOf(goButton, [N('n1', 'request', { url: ' ' }), N('n2', 'set', { target: '' }), N('n3', 'confirm', {}), N('n4', 'wait', { seconds: 0 })],
    [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', ['n1', 'done'], ['n2', 'run']), W('w3', ['n2', 'done'], ['n3', 'run']), W('w4', ['n3', 'done'], ['n4', 'run'])]).map((p) => [p.code, p.node, p.field, p.text]),
  [['missing', 'n1', 'url', 'Call an API: fill in "Address".'], ['missing', 'n2', 'target', 'Put into a part: pick a part for "Into".'], ['missing', 'n3', 'text', 'Ask to confirm: fill in "Question".']]);
{
  const nodes = [N('n1', 'request', { url: '/practice/api/people/mchen' }), N('n2', 'join', { text: 'Hi {{wire:w3}}' })];
  const direct = Inside.compile(withInside(noteLabel, nodes, [W('w2', ['n1', 'json.name'], [SELF, 'text'])]));
  const through = Inside.compile(withInside(noteLabel, nodes, [W('w3', ['n1', 'json.name'], ['n2', 'text']), W('w4', ['n2', 'value'], [SELF, 'text'])]));
  eq('an action\'s answer wired into the part (straight, or through a value) is reported, and the text is left alone',
    [one(direct.problems, 'answer'), one(through.problems, 'answer'), partOf(direct.page, 'note').text, partOf(through.page, 'note').text],
    [['This label can\'t take the answer of Call an API through a wire. Use Put into a part, wired after the call.'], ['This label can\'t take the answer of Call an API through a wire. Use Put into a part, wired after the call.'], undefined, undefined]);
}
{
  const r = Inside.compile(withInside(goButton, [N('n1', 'if', { left: '1', op: 'is', right: '1' }), N('n2', 'status', { text: 'a' }, 300, 0), N('n3', 'status', { text: 'b' }, 300, 100), N('n4', 'status', { text: 'both' }, 600, 0)],
    [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', ['n1', 'yes'], ['n2', 'run']), W('w3', ['n1', 'no'], ['n3', 'run']), W('w4', ['n2', 'done'], ['n4', 'run']), W('w5', ['n3', 'done'], ['n4', 'run'])]));
  eq('an action reached twice in one walk is emitted once and reported',
    [r.problems.map((p) => [p.code, p.node]), JSON.stringify(partOf(r.page, 'go').onClick).split('"node":"n4"').length - 1, one(r.problems, 'twice')[0]],
    [[['twice', 'n4']], 1, 'Status line is reached twice when this button sends "clicked". It runs once. To run something after both ways of an If, wire it from the If\'s "done".']);
  const ring = Inside.compile(withInside(goButton, [N('n1', 'status', { text: 'a' }), N('n2', 'status', { text: 'b' })], [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', ['n1', 'done'], ['n2', 'run']), W('w3', ['n2', 'done'], ['n1', 'run'])]));
  eq('actions wired in a ring run once each', [partOf(ring.page, 'go').onClick.map((s) => s.node), codes(ring.problems)], [['n1', 'n2'], ['twice']]);
}
eq('an event into a field, a value into "run", two wires into one text of the part, a wire from nowhere, an unknown kind, a pattern that can\'t be read: each is said',
  [codes(problemsOf(goButton, [N('n1', 'status', { text: '{{wire:w2}}' })], [W('w1', [SELF, 'clicked'], ['n1', 'run']), W('w2', [SELF, 'clicked'], ['n1', 'text'])])),
    codes(problemsOf(goButton, [N('n1', 'status', { text: 'x' }), N('n2', 'site')], [W('w1', ['n2', 'host'], ['n1', 'run'])])),
    codes(problemsOf(noteLabel, [N('n1', 'site'), N('n2', 'site')], [W('w1', ['n1', 'host'], [SELF, 'text']), W('w2', ['n2', 'path'], [SELF, 'text'])])),
    codes(problemsOf(noteLabel, [N('n1', 'site')], [W('w1', ['n9', 'value'], [SELF, 'text']), W('w2', ['n1', 'nope'], [SELF, 'text']), W('w3', ['n1', 'host.deeper'], ['n8', 'x'])])),
    codes(problemsOf(goButton, [N('n1', 'teleport')], [])),
    one(problemsOf(noteLabel, [N('n1', 'match', { text: 'abc', pattern: '(' })], []), 'pattern')],
  [['mismatch'], ['mismatch', 'unrun'], ['crowded'], ['badwire', 'badwire', 'badwire', 'crowded'], ['unknown'], ['Match (regex): "(" isn\'t a pattern that can be read.']]);
{
  const junk = [null, 5, 'x', [], {}, { nodes: 'no', wires: {}, pins: 3 }, { nodes: [null, 7, {}, { id: 3 }, { id: 'n1' }, { id: 'n2', kind: 'request', props: 'no' }, { id: 'n2', kind: 'if', props: { then: 4 } }, { id: 'n3', kind: 'raw', props: { steps: 'x' } }],
    wires: [null, {}, { id: 'w1' }, { id: 'w2', from: [], to: [] }, { id: 'w3', from: ['n2', 5], to: ['n2', null] }, { id: 'w3', from: [SELF, 'clicked'], to: ['n2', 'run'] }, { id: 'w4', from: [SELF, 'clicked'], to: ['n3', 'run'] }], pins: [null, { node: 4 }] }];
  const said = junk.map((inside) => throws(() => { const r = Inside.compile(basePage([{ ...goButton, inside }, { id: 'odd', inside: { nodes: [N('n1', 'status')] } }, null, 'x'], { inside })); JSON.stringify(r); Inside.compile(r.page); }));
  eq('compile never throws, whatever the inside holds', [said, throws(() => Inside.compile(null)), throws(() => Inside.compile({ components: 'x', inside: {} })), Inside.compile(undefined)], [junk.map(() => ''), '', '', { problems: [] }]);
  eq('every problem names its part, and has a code and a sentence that ends with a full stop',
    Inside.problems(basePage([{ ...goButton, inside: junk[6] }], { inside: { nodes: [N('n1', 'status', {})], wires: [] } })).filter((p) => !(typeof p.part === 'string' && p.code && /^[A-Z].*\.$/.test(p.text))), []);
}

// ---------- quotes, braces and numbers in typed text ----------
{
  const tricky = 'it\'s {a} "b" \\ }} {{ \n\tend';
  const g = build((add, wire) => {
    const box = add('ref', { target: 'who' });
    const j = add('join', { text: tricky });
    const j2 = add('join', { text: '12' });
    const j3 = add('join', { text: '12' });
    const a = add('add', { a: '12', b: '007' });
    const j4 = add('join', { text: 'x\\{{who}}' });
    const c = add('choose', { if: 'false', then: '-5', else: '{{who | upper}}' });
    const all = add('join', { text: '||||||' });
    wire([box, 'value'], [j, 'text'], { at: tricky.length });
    wire([box, 'value'], [j3, 'text'], { at: 2 });
    [j, j2, j3, a, j4, c].forEach((n, i) => wire([n, 'value'], [all, 'text'], { at: i === 0 ? 0 : 1000 }));
    wire([all, 'value'], [SELF, 'text']);
  });
  const r = Inside.compile(basePage([part('who', 'textbox'), { ...noteLabel, inside: g }]));
  const text = partOf(r.page, 'note').text;
  eq('typed text with quotes, braces, a backslash and line breaks comes out as typed; a text field keeps digits as text; texts are glued, never added up',
    [fill(text, { who: '3' }), errorsOf(r.page), r.problems, /^\{\{[^{}]+\}\}$/.test(text)],
    [`${tricky}3||||||1212319x{{who}}3`, [], [], true]);
  eq('a typed number is a number, other typed text is a text, a typed {{ }} value works as before',
    [Inside.exprOf(r.page, 'note', ['n5', 'value']), Inside.exprOf(r.page, 'note', ['n7', 'value']), Inside.exprOf(r.page, 'note', ['n3', 'value']), Inside.exprOf(r.page, 'note', ['n6', 'value'])],
    ["12 + '007'", "'false' ? (-5) : (who | upper)", "'12'", "'x{{who}}'".replace('{{', '\\x7b\\x7b').replace('}}', '\\x7d\\x7d')]);
  eq('a text that is yes or no reads as yes or no', [fillDeep(`{{${Inside.exprOf(r.page, 'note', ['n7', 'value'])}}}`, { who: 'ab' })], ['AB']);
}
{
  // the same in an action's fields: typed text stays outside the braces, typed {{ }} stay, holes become values
  const g = build((add, wire) => {
    const box = add('ref', { target: 'who' });
    const s = add('status', { text: 'A {b} \\{{c}} {{who | upper}} "q" ' });
    const k = add('keep', { name: 'kept', value: '' });
    const body = add('request', { method: 'POST', url: 'https://example.com/api', headers: { 'x-a': 'v ' }, body: { who: '', n: '{{1 + 1}}', deep: [{ k: 'x' }] } });
    wire([SELF, 'clicked'], [s, 'run']); wire([s, 'done'], [k, 'run']); wire([k, 'done'], [body, 'run']);
    wire([box, 'value'], [s, 'text'], { at: 1000 });
    wire([box, 'value'], [k, 'value']);
    wire([box, 'value'], [body, 'headers'], { key: 'x-a', at: 2 });
    wire([k, 'value'], [body, 'body'], { key: 'who' });
  });
  const r = Inside.compile(basePage([part('who', 'textbox'), { ...goButton, inside: g }]));
  eq('an action\'s texts: holes become {{ }}, typed text and typed values stay as they are, also inside headers and a body',
    [partOf(r.page, 'go').onClick, r.problems, errorsOf(r.page)],
    [[{ do: 'status', text: 'A {b} \\{{c}} {{who | upper}} "q" {{who}}', node: 'n2' }, { do: 'keep', value: '{{who}}', name: 'kept', node: 'n3' },
      { do: 'request', method: 'POST', url: 'https://example.com/api', headers: { 'x-a': 'v {{who}}' }, body: { who: '{{kept}}', n: '{{1 + 1}}', deep: [{ k: 'x' }] }, as: 'go_n4', node: 'n4' }], [], []]);
}

// ---------- every value kind, evaluated by the runtime ----------
{
  const vals = { n: '7', m: 2, t: 'Order 1234 for mc@example.com', rows: [{ name: 'a', age: 30, state: 'open' }, { name: 'b', age: '9', state: 'closed' }, { name: 'c', age: 41, state: 'open' }], day: new Date(2026, 0, 5, 9, 7).getTime(), now: Date.now() };
  const parts = [part('n', 'textbox'), part('m', 'textbox'), part('t', 'textbox'), part('rows', 'table'), part('day', 'textbox')];
  // value(kind, props, wires: { field: partId }) -> what the kind gives for vals
  const give = (kind, props, wired = {}) => {
    const g = build((add, wire) => {
      const node = add(kind, props);
      for (const [field, id] of Object.entries(wired)) wire([add('ref', { target: id }), 'value'], [node, field]);
      wire([node, 'value'], [SELF, 'value']);
    });
    const r = Inside.compile(basePage([...parts, { ...part('show', 'json'), inside: g }]));
    if (r.problems.length || errorsOf(r.page).length) return { problems: r.problems, errors: errorsOf(r.page) };
    return fillDeep(partOf(r.page, 'show').value, vals);
  };
  eq('Math: Add, Subtract, Multiply, Divide, Round',
    [give('add', { b: '1.5' }, { a: 'n' }), give('subtract', { b: '10' }, { a: 'n' }), give('multiply', {}, { a: 'n', b: 'm' }), give('divide', {}, { a: 'n', b: 'm' }), give('round', { value: '3.14159', digits: '2' }), give('round', {}, { value: 'n' }), give('add', { a: 'x', b: 'y' })],
    [8.5, -3, 14, 3.5, 3.14, 7, 'xy']);
  eq('Compare: is, isn\'t, greater, less, at least, at most, contains',
    [['is', '7'], ['is', '8'], ['isnt', '8'], ['gt', '6'], ['gt', '7'], ['lt', '10'], ['gte', '7'], ['lte', '6.5'], ['contains', '7']].map(([op, b]) => give('compare', { op, b }, { a: 'n' })).concat([give('compare', { op: 'contains', b: 'ORDER' }, { a: 't' })]),
    [true, false, true, true, false, true, true, false, true, true]);
  eq('Choose', [give('choose', { then: 'big', else: 'small' }, { if: 'm' }), give('choose', { if: '0', then: 'big', else: 'small' }), give('choose', { if: '', then: 'big' }, { else: 'rows' }).length], ['big', 'small', 3]);
  eq('Text: Join text, Replace, Match (regex)',
    [give('join', { text: 'n is {{n}} and m' }), give('replace', { find: '1234', with: '#' }, { text: 't' }), give('match', { pattern: '\\d+' }, { text: 't' }), give('match', { pattern: '(\\w+)@(\\w+)', group: '2' }, { text: 't' }),
      give('match', { pattern: 'order', ignoreCase: true }, { text: 't' }), give('match', { pattern: 'order' }, { text: 't' }), give('match', { pattern: 'x{2}|[{]' , text: 'a{b' })],
    ['n is 7 and m', 'Order # for mc@example.com', '1234', 'example', 'Order', '', '{']);
  eq('Lists: Filter, Count, Sum',
    [give('where', { field: 'state', value: 'open' }, { list: 'rows' }).map((r) => r.name), give('where', { field: 'age', op: 'gt', value: '10' }, { list: 'rows' }).map((r) => r.name), give('where', { field: 'name', op: 'contains', value: 'B' }, { list: 'rows' }).length,
      give('where', { field: 'age', op: 'lte' }, { list: 'rows', value: 'n' }).map((r) => r.name), give('count', {}, { list: 'rows' }), give('sum', { field: 'age' }, { list: 'rows' }), give('sum', { list: '{{rows | pick(\'age\')}}' })],
    [['a', 'c'], ['a', 'c'], 1, [], 3, 80, 80]);
  eq('Format a date', [give('date', { format: 'DD MMM YYYY HH:mm' }, { value: 'day' }), /^\d\d \w{3} \d{4}$/.test(give('date', {}))], ['05 Jan 2026 09:07', true]);
}

// ---------- bringing old step lists in, and back out ----------
// What must be the same after import and compile: the steps, but for "node", the answer names
// the runtime used to fill in by itself (written out now), and empty "then" / "else" lists.
const plain = (list) => (Array.isArray(list) ? list : []).map((st) => {
  if (!st || typeof st !== 'object') return st;
  const { node, ...rest } = st;
  if (rest.do === 'request' && !rest.as) rest.as = 'response';
  if (rest.do === 'code' && !rest.as) rest.as = 'result';
  for (const k of ['then', 'else', 'steps']) if (Array.isArray(rest[k])) { if (rest[k].length || k === 'steps') rest[k] = plain(rest[k]); else delete rest[k]; }
  return Object.fromEntries(Object.keys(rest).sort().map((k) => [k, rest[k]]));
});
const EVENT_KEYS = ['onClick', 'onEnter', 'onChange', 'onSelect', 'onLoad', 'onTimer'];
// The differences between a page's steps and the steps of compile(importPage(page)), as a list of places.
function roundTrip(page) {
  const brought = Inside.importPage(page);
  const back = Inside.compile(brought);
  const bad = [];
  const owners = (p) => [['the page', p], ...(Array.isArray(p.components) ? p.components : []).filter((c) => c && typeof c === 'object').map((c) => [c.id, c])];
  const before = owners(page);
  const after = owners(back.page);
  before.forEach(([id, c], i) => {
    const uses = (Inside.selfPorts(c).gives || []).filter((p) => p.event).map((p) => p.event);
    for (const ev of EVENT_KEYS) {
      const was = uses.includes(ev) ? plain(c[ev]) : c[ev];
      const now = uses.includes(ev) ? plain(after[i][1][ev]) : after[i][1][ev];
      if (JSON.stringify(was) !== JSON.stringify(now)) bad.push(`${id} ${ev}`);
    }
    const rest = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k]) => !EVENT_KEYS.includes(k) && k !== 'inside' && k !== 'components')));
    if (rest(c) !== rest(after[i][1])) bad.push(`${id}: something else changed`);
  });
  if (JSON.stringify(Inside.compile(back.page).page) !== JSON.stringify(back.page)) bad.push('compiling twice differs');
  const wrong = back.problems.filter((p) => !['gone', 'missing', 'wrongpart'].includes(p.code)); // an old page may name a part that isn't there
  if (wrong.length) bad.push(...wrong.map((p) => `${p.part}: ${p.text}`));
  const fresh = Banana.validate(back.page).errors.filter((e) => !Banana.validate(page).errors.includes(e));
  if (fresh.length) bad.push(...fresh);
  return { bad, brought, back };
}
const oldPage = basePage([
  part('alias', 'textbox', { onEnter: [{ do: 'click', target: 'lookup' }] }),
  part('lookup', 'button', { text: 'Look up', onClick: [
    { do: 'request', note: 'who is it', method: 'GET', url: '/practice/api/people/{{alias | trim | lower}}', continueOnError: true },
    { do: 'if', left: '{{response.ok}}', op: 'is', right: 'true',
      then: [{ do: 'set', target: 'name', from: 'response.json.name' }, { do: 'set', target: 'team', value: '{{response.json.reports}}' }, { do: 'keep', name: 'seen', value: '{{seen + 1}}' }],
      else: [{ do: 'status', text: 'Nobody called {{alias}}' }, { do: 'stop' }] },
    { do: 'request', method: 'POST', url: 'https://example.com/api/log', headers: { 'x-token': '{{token.headers.x-token}}' }, body: { who: '{{alias}}', n: '{{seen | number}}' }, as: 'logged', once: true },
    { do: 'options', target: 'pick', from: 'response.json.reports', label: 'login', value: 'login' },
    { do: 'addrow', target: 'team', value: { login: '{{alias}}', name: '{{response.json.name}}' } },
    { do: 'code', input: '{{response.json}}', code: 'return { years: Math.round(input.days / 365) };' },
    { do: 'code', code: 'return 1;', as: 'one' },
    { do: 'status', text: 'Found {{response.json.name}} ({{result.years}} years)' }] }),
  part('pick', 'dropdown', { onChange: [{ do: 'if', test: "pick == 'dkim' and seen > 1", then: [{ do: 'notify', title: 'Hello', text: 'It is {{pick}}' }] },
    { do: 'if', left: '{{pick}}', op: 'empty', then: [], else: [{ do: 'sound', kind: 'ding' }] }, { do: 'if', left: '{{pick}}', op: 'notempty' }] }),
  part('team', 'table', { onSelect: [
    { do: 'each', in: '{{team}}', as: 'who', wait: 0.2, steps: [{ do: 'request', url: '/practice/api/people/{{who.login}}', as: 'one' }, { do: 'if', left: '{{one.ok}}', op: 'is', right: 'true', then: [{ do: 'addrow', target: 'team', from: 'one.json' }] }] },
    { do: 'if', left: '{{team | count}}', op: 'gt', right: '3', then: [{ do: 'if', test: 'seen', then: [{ do: 'status', text: 'deep' }] }], else: [{ do: 'wait', seconds: 0.5 }] },
    { do: 'confirm', text: 'Copy {{team.selected.login}}?' }, { do: 'copy', from: 'team', format: 'table' }, { do: 'copy', value: '{{team.selected.login}}' },
    { do: 'download', from: 'team', name: 'team-{{today}}.csv', format: 'csv' }, { do: 'open', url: '/practice/people/{{team.selected.login}}' },
    { do: 'tab', title: '({{team | count}}) Team', badge: '{{team | count}}', blink: true }, { do: 'wait', seconds: 1 }] }),
  part('name', 'label', { text: 'Name: {{response.json.name}}' }), part('more', 'link', { text: 'More', url: '/practice', onClick: [{ do: 'status', text: 'opening' }] }),
  part('tick', 'checkbox', { onChange: [{ do: 'read', selector: '#search', as: 'found', attr: 'href', all: true }, { do: 'fill', selector: '#search', value: '{{alias}}' }, { do: 'press', selector: '#go' },
    { do: 'waitfor', selector: '.rows', seconds: 5 }, { do: 'hide', selector: '.ad' }, { do: 'show', selector: '.ad' }, { do: 'highlight', selector: 'tr', contains: '{{alias}}', color: '#fff3b0' }, { do: 'filter', selector: 'tr', text: '{{alias}}' }] }),
  part('when', 'date', { onChange: [] }), part('pic', 'image', { src: '/practice/photo/{{alias}}.svg', onClick: [{ do: 'status', text: 'an image has no events: left alone' }] }), part('bar', 'status'),
], { kind: 'site', match: ['https://example.com/practice/*'], every: 5, onLoad: [{ do: 'request', url: '/practice/api/tickets?state=open', as: 'tickets' }, { do: 'set', target: 'team', from: 'tickets.json.items' }], onTimer: [{ do: 'click', target: 'lookup' }] });
delete oldPage.path;
{
  const { bad, brought, back } = roundTrip(oldPage);
  eq('a page with every kind of step comes back from import and compile with the same steps', bad, []);
  const g = partOf(brought, 'lookup').inside;
  eq('import: per event a row of action nodes, 260 apart, wired @self -> first -> done -> next; an If with flat branches is an If node with its two chains',
    [g.nodes.map((n) => `${n.id} ${n.kind} ${n.x},${n.y}`), g.wires.map((w) => `${w.from.join('.')}>${w.to.join('.')}`), g.pins],
    [['n1 request 320,80', 'n2 if 580,80', 'n3 set 840,240', 'n4 set 1100,240', 'n5 keep 1360,240', 'n6 status 840,400', 'n7 stop 1100,400', 'n8 request 1620,80', 'n9 options 1880,80', 'n10 addrow 2140,80', 'n11 code 2400,80', 'n12 code 2660,80', 'n13 status 2920,80'],
      ['@self.clicked>n1.run', 'n1.done>n2.run', 'n2.yes>n3.run', 'n3.done>n4.run', 'n4.done>n5.run', 'n2.no>n6.run', 'n6.done>n7.run', 'n2.done>n8.run', 'n8.done>n9.run', 'n9.done>n10.run', 'n10.done>n11.run', 'n11.done>n12.run', 'n12.done>n13.run'], []]);
  eq('import: a node\'s props are the step\'s fields unchanged (typed {{ }} stay typed); a call and a script get the name the runtime used to give them',
    [g.nodes[0].props, g.nodes[10].props.as, g.nodes[11].props.as, g.nodes[7].props.as],
    [{ note: 'who is it', method: 'GET', url: '/practice/api/people/{{alias | trim | lower}}', continueOnError: true, as: 'response' }, 'result', 'one', 'logged']);
  eq('import: a For each, and an If with something nested in it, become Old steps nodes that hold the step as it was',
    [partOf(brought, 'team').inside.nodes.slice(0, 2).map((n) => [n.kind, n.props.steps.length, n.props.steps[0].do]), JSON.stringify(partOf(brought, 'team').inside.nodes[0].props.steps[0]) === JSON.stringify(oldPage.components[3].onSelect[0])],
    [[['raw', 1, 'each'], ['raw', 1, 'if']], true]);
  eq('import: the page\'s own steps too, each event on a row of its own', [brought.inside.nodes.map((n) => `${n.kind} ${n.x},${n.y}`), brought.inside.wires.map((w) => w.from.join('.'))],
    [['request 320,80', 'set 580,80', 'click 320,240'], ['@self.opened', 'n1.done', '@self.timer']]);
  eq('import: a part with no steps, or an event its type doesn\'t have, is left as it was (no inside)', [partOf(brought, 'name'), partOf(brought, 'pic'), partOf(brought, 'when').inside], [partOf(oldPage, 'name'), partOf(oldPage, 'pic'), undefined]);
  eq('import: a part that has an inside already is not imported again', JSON.stringify(Inside.importPage(brought)), JSON.stringify(brought));
  eq('import does not change what it is given', [oldPage.inside, oldPage.components[0].inside], [undefined, undefined]);
  eq('compiled steps carry their node, also those inside an If and inside Old steps', [back.page.components[1].onClick[1].then.map(Inside.nodeOfStep), back.page.components[3].onSelect.slice(0, 3).map(Inside.nodeOfStep), back.page.onLoad.map(Inside.nodeOfStep)],
    [['n3', 'n4', 'n5'], ['n1', 'n2', 'n3'], ['n1', 'n2']]);
  eq('the checker has nothing new to say about the page after import and compile', checkPage(back.page).warnings.filter((w) => !checkPage(oldPage).warnings.includes(w)), []);
}
{
  // The old example and lesson pages, where they are (never copied into this project's tests).
  const folders = ['examples', 'factory'].map((d) => path.join(ROOT, d)).concat((process.env.BANANA_OLD_PAGES || '').split(':').filter(Boolean)).filter((d) => fs.existsSync(d));
  const files = folders.flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => path.join(d, f)));
  let steps = 0;
  const bad = [];
  for (const f of files) {
    const page = JSON.parse(fs.readFileSync(f, 'utf8'));
    steps += Banana.pageSteps(page).length;
    bad.push(...roundTrip(page).bad.map((b) => `${path.basename(f)}: ${b}`));
  }
  eq(`the old pages found here come back the same (${files.length} pages, ${steps} steps)`, bad, []);
}
{
  // The old page and the page after import and compile do the same when run.
  const answers = { 'GET /practice/api/people/mchen': { name: 'Maya Chen', days: 730, reports: [{ login: 'dkim' }, { login: 'apatel' }] }, 'POST https://example.com/api/log': { ok: true } };
  const code = { 'return { years: Math.round(input.days / 365) };': (input) => ({ years: Math.round(input.days / 365) }), 'return 1;': () => 1 };
  const play = async (page, alias) => {
    const { app, did } = run(page, answers, undefined, code);
    app.set('alias', alias);
    await app.click('lookup');
    await app.click('lookup');
    return { calls: did.calls, say: did.say.map((t) => t.replace(/\(\d+ ms\)/, '(some ms)')), name: app.get('name'), team: app.get('team').map((r) => r.login), pick: app.get('pick'), kept: app.scope().seen };
  };
  const after = roundTrip(oldPage).back.page;
  for (const alias of [' MChen ', 'nobody']) {
    const was = await play(copy(oldPage), alias);
    eq(`run, "${alias.trim()}": the page after import and compile does what the old page did (${was.say.length} status lines)`, await play(after, alias), was);
  }
}

// ---------- what the part takes; events that lose their wires ----------
{
  const label = part('note', 'label', { text: 'typed by hand' });
  const g1 = build((add, wire) => { wire([add('ref', { target: 'who' }), 'value'], [SELF, 'text']); }, label);
  const fedPage = Inside.compile(basePage([part('who', 'textbox'), { ...label, inside: g1 }])).page;
  eq('a wire into the part\'s text becomes that text, and the inside remembers it wrote it', [partOf(fedPage, 'note').text, partOf(fedPage, 'note').inside.fed], ['{{who}}', ['text']]);
  const unwired = Inside.compile(Inside.setInside(fedPage, 'note', Inside.disconnect(partOf(fedPage, 'note').inside, 'w1'))).page;
  eq('with the wire gone the text is cleared once (no stale value), and "fed" goes', [Object.keys(partOf(unwired, 'note')).includes('text'), partOf(unwired, 'note').inside.fed], [false, undefined]);
  const typedAgain = copy(unwired);
  partOf(typedAgain, 'note').text = 'typed again';
  eq('a text typed by hand is left alone while nothing is wired into it', [partOf(Inside.compile(typedAgain).page, 'note').text, partOf(Inside.compile(basePage([{ ...label, inside: Inside.empty() }])).page, 'note').text], ['typed again', 'typed by hand']);
  const sneaky = copy(fedPage);
  partOf(sneaky, 'note').inside.fed = ['text', 'id', 'type', 'inside'];
  partOf(sneaky, 'note').inside.wires = [];
  eq('"fed" can only clear what the part takes', Object.keys(partOf(Inside.compile(sneaky).page, 'note')), ['id', 'type', 'x', 'y', 'w', 'h', 'note', 'inside']);
  const others = Inside.compile(basePage([part('who', 'textbox'), part('rows', 'file'),
    { ...part('pic', 'image'), inside: build((add, wire) => { const j = add('join', { text: '/practice/photo/.svg' }); wire([add('ref', { target: 'who' }), 'value'], [j, 'text'], { at: 16 }); wire([j, 'value'], [SELF, 'src']); }) },
    { ...part('bar2', 'progress'), inside: build((add, wire) => { wire([add('count', { list: '{{rows}}' }), 'value'], [SELF, 'value']); wire([add('ref', { target: 'who' }), 'value'], [SELF, 'max']); }) },
    { ...part('go2', 'link'), inside: build((add, wire) => { wire([add('site'), 'query.next'], [SELF, 'url']); wire([add('site'), 'host'], [SELF, 'text']); }) },
    { ...part('list', 'table'), inside: build((add, wire) => { const f = add('where', { field: 'state', value: 'open' }); wire([add('ref', { target: 'rows' }), 'value'], [f, 'list']); wire([f, 'value'], [SELF, 'rows']); }) },
    { ...part('raw', 'json'), inside: build((add, wire) => { wire([add('ref', { target: 'list' }), 'selected.name'], [SELF, 'value']); }) }]));
  eq('an image\'s address, a progress bar\'s value and limit, a link\'s address and text, a table\'s rows, a JSON box\'s value',
    [others.page.components.slice(2).map((c) => Object.fromEntries(c.inside.fed.map((k) => [k, c[k]]))), others.problems, errorsOf(others.page)],
    [[{ src: "{{'/practice/photo/' | glue(who, '.svg')}}" }, { max: '{{who}}', value: '{{rows | count}}' }, { text: '{{site.host}}', url: '{{site.query.next}}' }, { rows: "{{rows | where('state', 'open')}}" }, { value: '{{list.selected.name}}' }], [], []]);
  eq('the picture\'s address filled by the runtime', fillUrl(others.page.components[2].src, { who: 'm chen' }), '/practice/photo/m chen.svg');
}
{
  const first = Inside.compile(basePage([{ ...goButton, inside: twoInside(80, 200) }]));
  let g = partOf(first.page, 'go').inside;
  for (const w of g.wires.filter((x) => x.from[0] === SELF)) g = Inside.disconnect(g, w.id);
  const later = Inside.compile(Inside.setInside(first.page, 'go', g));
  eq('removing the last wire from an event leaves no steps (the key goes), not stale ones', [Array.isArray(partOf(first.page, 'go').onClick), 'onClick' in partOf(later.page, 'go'), codes(later.problems)], [true, false, ['unrun', 'unrun', 'unrun']]);
  const stale = basePage([{ ...goButton, onClick: [{ do: 'status', text: 'written by hand long ago' }], inside: Inside.empty() }]);
  eq('a part with an inside owns its events: steps nothing inside makes are dropped', 'onClick' in partOf(Inside.compile(stale).page, 'go'), false);
}
{
  // the page's own inside: when it opens, and every few minutes
  const g = build((add, wire) => {
    const call = add('request', { url: '/practice/api/tickets?state=open' }, 320, 80);
    const put = add('set', { target: 'list' }, 600, 80);
    const tick = add('click', { target: 'go' }, 320, 300);
    wire([SELF, 'opened'], [call, 'run']); wire([call, 'json.items'], [put, 'value']); wire([SELF, 'timer'], [tick, 'run']);
  });
  const r = Inside.compile(basePage([part('list', 'table'), goButton], { every: 5, inside: g }));
  eq('the page has an inside too: opened and timer become its own steps', [r.page.onLoad, r.page.onTimer, r.problems, errorsOf(r.page)],
    [[{ do: 'request', method: 'GET', url: '/practice/api/tickets?state=open', as: 'page_n1', node: 'n1' }, { do: 'set', target: 'list', value: '{{page_n1.json.items}}', node: 'n2' }], [{ do: 'click', target: 'go', node: 'n3' }], [], []]);
  eq('stepsOfNode finds a node\'s steps on the page and on a part; a value node has none',
    [Inside.stepsOfNode(r.page, PAGE, 'n2'), Inside.stepsOfNode(out3.page, 'go', 'n4'), Inside.stepsOfNode(out3.page, 'go', 'n1'), Inside.stepsOfNode(out3.page, 'nobody', 'n1'), Inside.nodeOfStep({ do: 'stop' }), Inside.nodeOfStep(null)],
    [[r.page.onLoad[1]], [partOf(out3.page, 'go').onClick[0].then[1]], [], [], null, null]);
}
{
  // answer names: shared by the whole page while it runs, so each part's nodes get their own
  const call = (owner, url, more = {}) => build((add, wire) => { const c = add('request', { url, ...more }); const s = add('status', { text: '' }); wire([SELF, 'clicked'], [c, 'run']); wire([c, 'json.name'], [s, 'text']); }, owner);
  const a = part('a', 'button'); const b = part('b', 'button'); const named = part('c', 'button');
  const r = Inside.compile(basePage([{ ...a, inside: call(a, '/practice/api/people/mchen', { once: true }) }, { ...b, inside: call(b, '/practice/api/people/dkim', { once: true }) },
    { ...named, inside: call(named, '/practice/api/people/apatel', { as: 'person' }) }, part('a_n1', 'label'), { ...part('a_n1_', 'button'), inside: call(a, '/practice/api/people/mchen') }, part('bar', 'status')]));
  eq('answer names: the part and the node, or the name the user gave; never the id of a part',
    [...['a', 'b', 'c', 'a_n1_'].map((id) => partOf(r.page, id).onClick.map((s) => s.as || s.text)), Inside.answerName(r.page, 'b', 'n1'), Inside.answerName(r.page, 'b', 'n2'), Inside.answerName(r.page, 'zz', 'n1')],
    [['a_n1__', '{{a_n1__.json.name}}'], ['b_n1', '{{b_n1.json.name}}'], ['person', '{{person.json.name}}'], ['a_n1__n1', '{{a_n1__n1.json.name}}'], 'b_n1', '', '']);
  const { app, did } = run(r.page, { 'GET /practice/api/people/mchen': { name: 'Maya' }, 'GET /practice/api/people/dkim': { name: 'Dana' } });
  await app.click('a'); await app.click('b'); await app.click('a');
  eq('run: two parts with the same node ids, both fetched once, don\'t read each other\'s answers', [did.say.filter((t) => !/^GET/.test(t)), did.calls.length], [['Maya', 'Dana', 'Maya'], 2]);
}

// ---------- every editing function ----------
{
  const g0 = Inside.empty();
  eq('an empty inside', g0, { nodes: [], wires: [], pins: [] });
  const g1 = Inside.addNode(undefined, 'request', { x: 10.4, y: 20.6 });
  const g2 = Inside.addNode(g1, 'open', { props: { url: '/practice' }, id: 'opener' });
  const g3 = Inside.addNode(g2, 'ref', { props: { target: 'who' } });
  eq('addNode: the node is last, with the kind\'s starting props, a whole-number place and the next free id (or the id asked for)',
    [g1, g3.nodes.slice(1), throws(() => Inside.addNode(g3, 'nope')), throws(() => Inside.addNode(g3, 'open', { id: 'opener' })), throws(() => Inside.addNode(g3, 'open', { id: '9 lives' }))],
    [{ nodes: [{ id: 'n1', kind: 'request', x: 10, y: 21, props: { method: 'GET', url: '' } }], wires: [], pins: [] },
      [{ id: 'opener', kind: 'open', x: 0, y: 0, props: { url: '/practice' } }, { id: 'n2', kind: 'ref', x: 0, y: 0, props: { target: 'who' } }],
      'There is no component of the kind "nope".', '"opener" can\'t be the id of a new component.', '"9 lives" can\'t be the id of a new component.']);
  eq('editing never changes the inside it is given', [g1.nodes.length, g2.nodes.length, g0], [1, 2, { nodes: [], wires: [], pins: [] }]);
  const g4 = Inside.moveNode(g3, 'n1', 99.6, -4.2);
  eq('moveNode', [g4.nodes[0].x, g4.nodes[0].y, g3.nodes[0].x, throws(() => Inside.moveNode(g3, 'gone', 1, 1))], [100, -4, 10, 'That component is gone.']);

  // connect: an event, a hole at a caret, a hole that replaces, a key of a body, the part's own text
  const btn = part('go', 'button');
  let g = Inside.connect(g4, [SELF, 'clicked'], ['n1', 'run'], { owner: btn });
  g = Inside.setField(g, 'n1', 'url', '/practice/api/people/.json');
  g = Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { at: 21 });
  eq('connect: an event wire has no hole; a value wire puts its hole at the caret', [g.wires, g.nodes[0].props.url],
    [[{ id: 'w1', from: [SELF, 'clicked'], to: ['n1', 'run'] }, { id: 'w2', from: ['n2', 'value'], to: ['n1', 'url'] }], '/practice/api/people/{{wire:w2}}.json']);
  const inBraces = Inside.connect(Inside.setField(g, 'opener', 'url', 'a{{who | upper}}b'), ['n2', 'value'], ['opener', 'url'], { at: 6 });
  eq('connect: a caret inside a typed value\'s braces (or another hole) moves to just after it; a caret past the end is the end',
    [inBraces.nodes[1].props.url, Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { at: 25 }).nodes[0].props.url, Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { at: 999 }).nodes[0].props.url, Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { at: -5 }).nodes[0].props.url],
    ['a{{who | upper}}{{wire:w3}}b', '/practice/api/people/{{wire:w2}}{{wire:w3}}.json', '/practice/api/people/{{wire:w2}}.json{{wire:w3}}', '{{wire:w3}}/practice/api/people/{{wire:w2}}.json']);
  const replaced = Inside.connect(g, ['n2', 'value'], ['n1', 'url']);
  eq('connect without a caret: the hole replaces what was there, and the wires that were in it go', [replaced.nodes[0].props.url, replaced.wires.map((w) => w.id)], ['{{wire:w3}}', ['w1', 'w3']]);
  const single = Inside.connect(Inside.connect(Inside.addNode(g, 'add'), ['n2', 'value'], ['n3', 'a'], { at: 0 }), ['n1', 'status'], ['n3', 'a'], { at: 3 });
  eq('connect into a single-value input: always replaces, whatever the caret', [single.nodes[3].props.a, single.wires.filter((w) => w.to[0] === 'n3').map((w) => w.from.join('.'))], ['{{wire:w4}}', ['n1.status']]);
  const auto = Inside.connect(g, ['n1', 'json.manager.login'], ['opener', 'url']);
  eq('connect: a value from one action into an action nothing runs yet also wires done -> run (the value wire is still last)', auto.wires.slice(2), [{ id: 'w4', from: ['n1', 'done'], to: ['opener', 'run'] }, { id: 'w3', from: ['n1', 'json.manager.login'], to: ['opener', 'url'] }]);
  const noAuto = Inside.connect(Inside.connect(g, [SELF, 'clicked'], ['opener', 'run']), ['n1', 'json.x'], ['opener', 'url']);
  const backwards = Inside.connect(Inside.connect(g4, ['opener', 'done'], ['n1', 'run']), ['n1', 'text'], ['opener', 'url']);
  eq('connect: no extra wire when the action is run already, or when it would go round in a circle', [noAuto.wires.map((w) => w.to.join('.')), backwards.wires.map((w) => w.to.join('.'))], [['n1.run', 'n1.url', 'opener.run', 'opener.url'], ['n1.run', 'opener.url']]);
  const body = Inside.connect(Inside.connect(Inside.connect(Inside.setField(g, 'n1', 'body', 'old text'), ['n2', 'value'], ['n1', 'body'], { key: 'who' }), ['n2', 'value'], ['n1', 'body'], { key: 'who', at: 0 }), ['n2', 'value'], ['n1', 'headers'], { key: 'x-who' });
  eq('connect with a key: the hole goes into that named text of a body, a row or the headers', [body.nodes[0].props.body, body.nodes[0].props.headers], [{ who: '{{wire:w4}}{{wire:w3}}' }, { 'x-who': '{{wire:w5}}' }]);
  const lbl = part('note', 'label');
  const fedOnce = Inside.connect(Inside.connect(g, ['n2', 'value'], [SELF, 'text'], { owner: lbl }), ['n2', 'value.length'], [SELF, 'text'], { owner: lbl });
  eq('connect into the part itself: one wire for each of its texts (a new one replaces the old)', fedOnce.wires.filter((w) => w.to[0] === SELF), [{ id: 'w4', from: ['n2', 'value.length'], to: [SELF, 'text'] }]);
  eq('connect: a wire can be given an id', [Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { id: 'mine' }).nodes[0].props.url, throws(() => Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { id: 'w1' })), throws(() => Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { id: 'a b' }))],
    ['{{wire:mine}}', '"w1" can\'t be the id of a new wire.', '"a b" can\'t be the id of a new wire.']);

  // what can't be wired, and why
  const vg = Inside.connect(Inside.addNode(Inside.addNode(g, 'add'), 'multiply'), ['n3', 'value'], ['n4', 'a']);
  const why = (from, to, owner) => { const r = Inside.canConnect(vg, from, to, owner); return r.ok ? true : r.why; };
  eq('canConnect says yes, or why not in a plain sentence; connect throws the same sentence',
    [why([SELF, 'clicked'], ['opener', 'run'], btn), why(['n1', 'done'], ['opener', 'run']), why(['n2', 'value'], ['opener', 'url']), why(['n4', 'value'], [SELF, 'text'], btn),
      why([SELF, 'clicked'], ['n1', 'run'], btn), why([SELF, 'clicked'], ['opener', 'url'], btn), why(['n2', 'value'], ['opener', 'run']), why(['n1', 'done'], ['n1', 'run']), why(['n1', 'nope'], ['opener', 'url']),
      why(['n9', 'value'], ['opener', 'url']), why(['n2', 'value'], ['n9', 'url']), why(['n2', 'value'], ['opener', 'address']), why(['n2', 'value'], ['n1', 'method']), why([SELF, 'changed'], ['opener', 'run'], btn),
      why(['n2', 'value'], [SELF, 'src'], btn), why(['n1', 'json.name'], [SELF, 'text'], btn), why(['n4', 'value'], ['n3', 'b']), why(['opener', 'done'], ['n1', 'run']) === true, why(['n1', 'text.deeper'], ['opener', 'url']), why('x', null),
      throws(() => Inside.connect(vg, ['n2', 'value'], ['opener', 'run'])), why(['n3', 'value'], [SELF, 'text']), why([SELF, 'value.name'], ['opener', 'url'], part('t', 'table')), why([SELF, 'value'], ['opener', 'url'], btn)],
    [true, true, true, true,
      'These two are wired already.', 'An event can only go into "run".', 'Only an event can go into "run". Drop a value on one of the fields.', "A component can't be wired to itself.", 'There is no such output.',
      'That component is gone.', 'That component is gone.', 'There is no such input.', 'There is no such input.', 'There is no such output.',
      'There is no such input.', "An answer can't go straight into the part. Use Put into a part, wired after the call.", 'That would go round in a circle.', true, 'There is no such output.', 'A wire needs a start and an end.',
      'Only an event can go into "run". Drop a value on one of the fields.', true, true, 'There is no such output.']);
  eq('canConnect: actions can\'t be wired in a ring', Inside.canConnect(Inside.connect(g, ['n1', 'done'], ['opener', 'run']), ['opener', 'done'], ['n1', 'run']), { ok: false, why: 'That would go round in a circle.' });

  // disconnect, setField, removeNode
  const two = Inside.connect(g, ['n2', 'value'], ['n1', 'url'], { at: 0 });
  eq('disconnect: the wire and its hole go, the rest of the text stays; an unknown wire changes nothing',
    [Inside.disconnect(two, 'w2').nodes[0].props.url, Inside.disconnect(two, 'w2').wires.map((w) => w.id), Inside.disconnect(two, 'w1').wires.map((w) => w.id), JSON.stringify(Inside.disconnect(two, 'zz')) === JSON.stringify(two), Inside.disconnect(body, 'w4').nodes[0].props.body],
    ['{{wire:w3}}/practice/api/people/.json', ['w1', 'w3'], ['w2', 'w3'], true, { who: '{{wire:w3}}' }]);
  eq('setField: sets a prop (undefined takes it out); wires whose hole the new text no longer has go with it',
    [Inside.setField(two, 'n1', 'url', 'x{{wire:w3}}').wires.map((w) => w.id), Inside.setField(two, 'n1', 'method', 'POST').nodes[0].props.method, 'method' in Inside.setField(two, 'n1', 'method', undefined).nodes[0].props, Inside.setField(two, 'n1', 'method', 'POST').wires.length, throws(() => Inside.setField(two, 'zz', 'a', 1))],
    [['w1', 'w3'], 'POST', false, 3, 'That component is gone.']);
  const pinned = Inside.pin(Inside.pin(two, 'n1', 'url', 'Address'), 'n2', 'target');
  const gone = Inside.removeNode(pinned, 'n2');
  eq('removeNode: the node goes with its wires, their holes in other nodes, and its pins',
    [gone.nodes.map((n) => n.id), gone.wires.map((w) => w.id), gone.nodes[0].props.url, gone.pins, Inside.removeNode(pinned, 'n1').wires, JSON.stringify(Inside.removeNode(pinned, 'zz')) === JSON.stringify(pinned)],
    [['n1', 'opener'], ['w1'], '/practice/api/people/.json', [{ node: 'n1', field: 'url', name: 'Address' }], [], true]);
  eq('new ids don\'t reuse one that is in use', [Inside.addNode(gone, 'wait').nodes[2].id, Inside.connect(Inside.disconnect(two, 'w2'), ['n2', 'value'], ['opener', 'url']).wires[2].id], ['n2', 'w4']);

  // pins
  eq('pin: a field with a name for the outside panel (its label when none is given); pinning again renames; unpin; renamePin',
    [pinned.pins, Inside.pin(pinned, 'n1', 'url', 'Who').pins[0], Inside.unpin(pinned, 'n1', 'url').pins, Inside.renamePin(pinned, 'n2', 'target', ' Person ').pins[1], Inside.renamePin(pinned, 'n1', 'method', 'x').pins.length, Inside.renamePin(pinned, 'n1', 'url', ' ').pins[0].name,
      throws(() => Inside.pin(two, 'n1', 'nope')), throws(() => Inside.pin(two, 'zz', 'url'))],
    [[{ node: 'n1', field: 'url', name: 'Address' }, { node: 'n2', field: 'target', name: 'Part' }], { node: 'n1', field: 'url', name: 'Who' }, [{ node: 'n2', field: 'target', name: 'Part' }], { node: 'n2', field: 'target', name: 'Person' }, 2, 'Address',
      'Call an API has no field named "nope".', 'That component is gone.']);
  const owner = { ...btn, inside: { ...pinned, pins: [...pinned.pins, { node: 'zz', field: 'url', name: 'Lost' }] } };
  eq('pinsOf: what the outside panel shows for each pin', Inside.pinsOf(owner).map((p) => [p.name, p.title, p.kind, p.type, p.value, p.gone, p.def && p.def.label]),
    [['Address', 'Call an API', 'request', 'text', '{{wire:w3}}/practice/api/people/{{wire:w2}}.json', false, 'Address'], ['Part', 'A part of the page', 'ref', 'part', 'who', false, 'Part'], ['Lost', '', null, null, undefined, true, null]]);
  eq('pins stay through a compile, and a pinned field edited outside (setField) compiles', [Inside.compile(basePage([part('who', 'textbox'), owner])).page.components[1].inside.pins.length,
    partOf(Inside.compile(basePage([part('who', 'textbox'), { ...btn, inside: Inside.setField(pinned, 'n1', 'url', '/practice/api/tickets/{{wire:w2}}') }])).page, 'go').onClick[0].url, Inside.pinsOf({}), Inside.pinsOf(null)], [3, '/practice/api/tickets/{{who}}', [], []]);
  eq('count: how many nodes are inside', [Inside.count(owner), Inside.count(part('x', 'label')), Inside.count(null), Inside.count({ inside: 'x' })], [3, 0, 0, 0]);
  eq('setInside: a copy of the page with that part\'s inside (or the page\'s own)', [Inside.count(partOf(Inside.setInside(basePage([btn]), 'go', pinned), 'go')), Inside.count(Inside.setInside(basePage([btn]), PAGE, g1)), throws(() => Inside.setInside(basePage([btn]), 'zz', g1))], [3, 1, 'There is no part "zz" on this page.']);
}

// ---------- what the canvas asks: outputs, types, values ----------
{
  const answer = { status: 200, ok: true, text: '{...}', headers: { 'content-type': 'application/json' }, ms: 12,
    json: { login: 'mchen', level: 5, active: true, manager: { login: 'dkim', 'odd key': 1 }, reports: [{ login: 'apatel', tags: ['a'] }], none: null, empty: [] } };
  const node = { id: 'n1', kind: 'request', props: {} };
  eq('outputsOf a call: its events and fixed outputs',
    Inside.outputsOf(node).map((r) => `${r.name}:${r.type}${r.paths ? '+' : ''}${r.more ? ' (more)' : ''}`),
    ['status:number', 'ok:yesno', 'text:text', 'json:any+', 'headers:any+ (more)', 'url:text (more)', 'ms:number (more)', 'done:event']);
  eq('outputsOf a call with a tested answer: every field of the answer is a row, with its path, type, depth and value',
    Inside.outputsOf(node, answer).filter((r) => r.name.startsWith('json')).map((r) => [r.name, r.label, r.type, r.depth, r.paths, JSON.stringify(r.value).slice(0, 12)]),
    [['json', 'answer', 'any', 0, true, '{"login":"mc'], ['json.login', 'login', 'text', 1, false, '"mchen"'], ['json.level', 'level', 'number', 1, false, '5'], ['json.active', 'active', 'yesno', 1, false, 'true'],
      ['json.manager', 'manager', 'any', 1, true, '{"login":"dk'], ['json.manager.login', 'login', 'text', 2, false, '"dkim"'], ['json.manager["odd key"]', 'odd key', 'number', 2, false, '1'],
      ['json.reports', 'reports', 'list', 1, true, '[{"login":"a'], ['json.reports[0]', 'first item', 'any', 2, true, '{"login":"ap'], ['json.reports[0].login', 'login', 'text', 3, false, '"apatel"'],
      ['json.reports[0].tags', 'tags', 'list', 3, true, '["a"]'], ['json.reports[0].tags[0]', 'first item', 'text', 4, false, '"a"'], ['json.none', 'none', 'any', 1, false, 'null'], ['json.empty', 'empty', 'list', 1, true, '[]']]);
  eq('every row of a tested answer is a path the compiler reads', (() => {
    const pg = basePage([{ ...goButton, inside: { nodes: [N('n1', 'request', { url: '/x' })], wires: [], pins: [] } }]);
    return Inside.outputsOf(node, answer).filter((r) => !r.event).filter((r) => JSON.stringify(evalExpr({ go_n1: answer }, Inside.exprOf(pg, 'go', ['n1', r.name]))) !== JSON.stringify(r.value)).map((r) => r.name);
  })(), []);
  eq('outputsOf: If, a value, the page address, Script, Remember, Read (a list when it reads every match), a reference (by the part it names), an unknown kind',
    [Inside.outputsOf({ kind: 'if' }).map((r) => r.name), Inside.outputsOf({ kind: 'compare' }), Inside.outputsOf({ kind: 'site' }).map((r) => `${r.name}:${r.type}`), Inside.outputsOf({ kind: 'code' }, { years: 2 }).map((r) => `${r.name}:${r.type}`),
      Inside.outputsOf({ kind: 'keep' }, 'x').map((r) => `${r.name}:${r.type}`), [Inside.outputsOf({ kind: 'read' })[0].type, Inside.outputsOf({ kind: 'read', props: { all: true } })[0].type],
      Inside.outputsOf({ kind: 'ref', props: { target: 'team' } }, undefined, basePage([part('team', 'table')])).map((r) => `${r.name}:${r.type}`), Inside.outputsOf({ kind: 'ref', props: { target: 'gone' } }).map((r) => `${r.name}:${r.type}`), Inside.outputsOf({ kind: 'zz' }), Inside.outputsOf(null)],
    [['yes', 'no', 'done'], [{ name: 'value', label: 'result', type: 'yesno', event: false, paths: false, more: false, depth: 0 }], ['url:text', 'host:text', 'path:text', 'parts:list', 'query:any', 'hash:text', 'title:text'], ['result:any', 'result.years:number', 'done:event'],
      ['value:text', 'done:event'], ['text', 'list'], ['value:list', 'selected:any', 'selectedIndex:number'], ['value:any'], [], []]);
  eq('inputsOf: run for an action, then the fields a wire can go into', [Inside.inputsOf({ kind: 'request' }).map((i) => `${i.name}:${i.event ? 'event' : i.field}${i.more ? ' (more)' : ''}`), Inside.inputsOf({ kind: 'choose' }).map((i) => i.name), Inside.inputsOf({ kind: 'site' }), Inside.inputsOf({ kind: 'zz' })],
    [['run:event', 'url:text', 'headers:object (more)', 'body:object (more)'], ['if', 'then', 'else'], [], []]);

  const g = build((add, wire) => {
    const call = add('request', { url: '/practice/api/people/mchen' });
    add('ref', { target: 'team' }); add('ref', { target: 'who' }); add('site'); add('multiply'); add('compare'); add('join'); add('where'); add('choose'); add('code'); add('if');
    wire([SELF, 'rowClicked'], [call, 'run']);
  });
  const pg = basePage([part('who', 'textbox'), part('tick', 'checkbox'), { ...part('team', 'table'), inside: g }]);
  const type = (id, name, last) => Inside.typeOf(pg, 'team', [id, name], last);
  eq('typeOf: from the catalog',
    [type(SELF, 'rowClicked'), type('n1', 'done'), type('n11', 'yes'), type('n1', 'status'), type('n1', 'ok'), type('n1', 'text'), type('n1', 'json'), type('n1', 'json.manager.login'), type('n2', 'value'), type('n2', 'selectedIndex'), type('n3', 'value'),
      type(SELF, 'value'), type(SELF, 'selected.name'), type('n4', 'parts'), type('n4', 'parts[1]'), type('n4', 'host'), type('n5', 'value'), type('n6', 'value'), type('n7', 'value'), type('n8', 'value'), type('n9', 'value'), type('n10', 'result'), type('zz', 'value'), type('n1', 'nope'), type('n1')],
    ['event', 'event', 'event', 'number', 'yesno', 'text', 'any', 'any', 'list', 'number', 'text', 'list', 'any', 'list', 'any', 'text', 'number', 'yesno', 'text', 'list', 'any', 'any', 'any', 'any', 'any']);
  const last = { n1: answer, n10: [1, 2], n9: 5, [SELF]: Object.assign([{ name: 'a' }], { selected: { name: 'a', n: 3 } }), n4: { parts: ['practice', 'people'] } };
  eq('typeOf: an answer\'s paths (and anything of type "any") take their type from the tested or last value',
    [type('n1', 'json', last), type('n1', 'json.manager.login', last), type('n1', 'json.level', last), type('n1', 'json.active', last), type('n1', 'json.reports', last), type('n1', 'json.nope', last), type('n1', 'json.none', last),
      type('n10', 'result', last), type('n10', 'result[0]', last), type('n9', 'value', last), type(SELF, 'selected.name', last), type(SELF, 'selected.n', last), type('n4', 'parts[1]', last), type('n1', 'status', last)],
    ['any', 'text', 'number', 'yesno', 'list', 'any', 'any', 'list', 'number', 'number', 'text', 'number', 'text', 'number']);
  eq('exprOf: what goes between the braces for an output',
    [Inside.exprOf(pg, 'team', [SELF, 'value']), Inside.exprOf(pg, 'team', [SELF, 'selected.name']), Inside.exprOf(pg, 'team', [SELF, 'selectedIndex']), Inside.exprOf(pg, 'team', ['n2', 'selected["full name"]']), Inside.exprOf(pg, 'team', ['n3', 'value']),
      Inside.exprOf(pg, 'team', ['n4', 'query.q']), Inside.exprOf(pg, 'team', ['n1', 'headers.content-type']), Inside.exprOf(pg, 'team', ['n5', 'value']), Inside.exprOf(pg, 'team', ['n10', 'result.years']), Inside.exprOf(pg, 'team', [SELF, 'rowClicked']), Inside.exprOf(pg, 'team', ['n1', 'done']),
      Inside.exprOf(pg, 'team', ['n3', 'value.x']), Inside.exprOf(pg, 'team', ['n5', 'value.x']), Inside.exprOf(pg, 'team', ['n1', 'json.a{b']), Inside.exprOf(pg, PAGE, [SELF, 'value']), Inside.exprOf(pg, 'zz', ['n1', 'json'])],
    ['team', 'team.selected.name', 'team.selectedIndex', 'team.selected["full name"]', 'who', 'site.query.q', 'team_n1.headers.content-type', "'' * ''", 'team_n10.years', '', '', '', '', '', '', '']);
  const texts = Inside.setField(Inside.connect(Inside.connect(g, ['n3', 'value'], ['n1', 'url'], { at: 999 }), ['n3', 'value'], ['n5', 'a']), 'n5', 'b', '2');
  const pg2 = Inside.setInside(pg, 'team', texts);
  eq('fieldText: a field as the runtime gets it (for showing what it comes to); the runtime fills it',
    [Inside.fieldText(pg2, 'team', 'n1', 'url'), fillUrl(Inside.fieldText(pg2, 'team', 'n1', 'url'), { who: 'd kim' }), Inside.fieldText(pg2, 'team', 'n5', 'a'), Inside.fieldText(pg2, 'team', 'n5', 'b'), fillDeep(Inside.fieldText(pg2, 'team', 'n5', 'b'), {}), Inside.fieldText(pg2, 'team', 'n5', 'zz'), Inside.fieldText(pg2, 'team', 'zz', 'a')],
    ['/practice/api/people/mchen{{who}}', '/practice/api/people/mchend%20kim', '{{who}}', '{{2}}', 2, '', '']);
  eq('pieces: a text as typed text, holes and typed values, with where each one is',
    [Inside.pieces('/people/{{wire:w2}}.json'), Inside.pieces('{{ a + 1 }}\\{{x}}{{wire:w1}}').map((p) => [p.type, p.text]), Inside.pieces(''), Inside.pieces(null), Inside.pieces('{{wire: w1}} {{wire:}}').map((p) => p.type)],
    [[{ type: 'text', text: '/people/', start: 0, end: 8 }, { type: 'hole', wire: 'w2', text: '{{wire:w2}}', start: 8, end: 19 }, { type: 'text', text: '.json', start: 19, end: 24 }],
      [['expr', '{{ a + 1 }}'], ['text', '\\{{x}}'], ['hole', '{{wire:w1}}']], [], [], ['expr', 'text', 'expr']]);
  eq('titleOf', [Inside.titleOf({ kind: 'request' }), Inside.titleOf({ kind: 'zz' }), Inside.titleOf(null)], ['Call an API', 'Something unknown', 'Something unknown']);
}

// ---------- parts without an inside are not touched ----------
{
  const messy = { title: 'T', host: 'https://example.com', path: '/t', zebra: { b: [1, { a: null }], a: 'x' }, onLoad: [{ do: 'status', text: 'typed {{wire:w1}} by hand', node: 'keep me' }],
    components: [{ y: 1, id: 'z', type: 'button', x: 0, w: 2, h: 2, onClick: [{ text: 'odd order', do: 'status' }, { do: 'if', then: [], else: [] }], extra: { deep: [true, 1.5, 'é"\\'] } },
      { ...goButton, inside: twoInside(80, 200) }, 'not a part', null, { id: 'last', type: 'label', text: '{{nobody}}', inside: null }, { id: 'no-type', inside: [] }] };
  const kept = Inside.compile(messy).page;
  eq('compile leaves parts without an inside, and everything else on the page, byte for byte the same',
    [JSON.stringify(kept.components[0]) === JSON.stringify(messy.components[0]), JSON.stringify(kept.components.slice(2)) === JSON.stringify(messy.components.slice(2)),
      JSON.stringify({ ...kept, components: 0 }) === JSON.stringify({ ...messy, components: 0 }), JSON.stringify(Inside.compile(basePage([part('a', 'label'), part('b', 'button', { onClick: [{ do: 'stop' }] })])).page) === JSON.stringify(basePage([part('a', 'label'), part('b', 'button', { onClick: [{ do: 'stop' }] })])),
      Object.keys(kept.components[1])],
    [true, true, true, true, ['id', 'type', 'x', 'y', 'w', 'h', 'note', 'inside', 'onClick']]);
}

// ---------- the model file itself ----------
{
  const src = fs.readFileSync(path.join(ROOT, 'builder/inside/model.js'), 'utf8');
  const mine = fs.readFileSync(new URL(import.meta.url).pathname, 'utf8');
  eq('no eval, no new Function, nothing fetched, no screen: the model is plain data and functions', [/\beval\s*\(/.test(src), /new\s+Function/.test(src), /\bfetch\s*\(|XMLHttpRequest|import\s*\(/.test(src), /\bdocument\b|\bwindow\b/.test(src)], [false, false, false, false]);
  // Words that must stay out of a public project, written in pieces so this file doesn't hold them either.
  const words = [['ama', 'zon'], ['am', 'zn'], ['mid', 'way'], ['phone', 'tool'], ['an', 'des'], ['at', 'oz'], ['a', '2z'], ['isen', 'gard'], ['bra', 'zil'], ['cr', 'ux'], ['builder', 'hub'], ['\\.co', 'rp\\.'], ['aja', 'ssy'], ['sriv', 'atka'], ['nid', 'san']].map((w) => w.join(''));
  eq('the model and this test hold none of the words kept out of a public project', [src, mine].map((t) => (t.match(new RegExp(words.join('|'), 'gi')) || []).length), [0, 0]);
  eq('the model works as a plain script too: one global named Inside', vm.runInNewContext(`${src}\n;typeof Inside === 'object' && typeof Inside.compile === 'function' && Object.keys(Inside).length`, {}), Object.keys(Inside).length);
}

// ---------- run: a table's rows and a JSON box follow what is wired into them ----------
{
  const tbl = part('open', 'table');
  const g = build((add, wire) => { const f = add('where', { field: 'state' }); wire([add('ref', { target: 'all' }), 'value'], [f, 'list']); wire([add('ref', { target: 'want' }), 'value'], [f, 'value']); wire([f, 'value'], [SELF, 'rows']); }, tbl);
  const jg = build((add, wire) => { wire([add('ref', { target: 'open' }), 'selected'], [SELF, 'value']); });
  const cg = build((add, wire) => { wire([add('count', { list: '{{open}}' }), 'value'], [SELF, 'text']); });
  const r = Inside.compile(basePage([part('all', 'json', { value: [{ id: 1, state: 'open' }, { id: 2, state: 'done' }, { id: 3, state: 'open' }] }), part('want', 'textbox', { value: 'open' }),
    { ...tbl, inside: g }, { ...part('picked', 'json'), inside: jg }, { ...part('n', 'label'), inside: cg }, part('plain', 'json', { value: 'typed, with {one} brace' }), part('bar', 'status')]));
  const { app } = run(r.page);
  const seen = [[app.get('open').map((x) => x.id), app.get('n'), app.get('picked')]];
  app.set('want', 'done'); seen.push([app.get('open').map((x) => x.id), app.get('n')]);
  await app.run([{ do: 'set', target: 'open', value: [{ id: 9 }] }]); seen.push([app.get('open').map((x) => x.id), app.get('n')]);
  app.set('want', 'open'); seen.push([app.get('open').map((x) => x.id), app.get('n')]);
  eq('a table follows the rows wired into it (and a step can still put rows in, until the wired value changes); a label counts them; a JSON box with typed text is as before',
    [seen, r.page.components[2].rows, r.problems, errorsOf(r.page), app.get('plain'), checkPage(r.page).warnings.filter((w) => /rows|inside/.test(w))],
    [[[[1, 3], '2', ''], [[2], '1'], [[9], '1'], [[1, 3], '2']], "{{all | where('state', want)}}", [], [], 'typed, with {one} brace', []]);
}

// ---------- run: Remember, Script, Read and Old steps give their values to what comes after ----------
{
  const src = 'return { twice: input * 2 };';
  const g = build((add, wire) => {
    const box = add('ref', { target: 'n' }, 0, 300);
    const keep = add('keep', {}, 320, 80);
    const script = add('code', { code: src }, 580, 80);
    const old = add('raw', { steps: [{ do: 'each', in: '{{list}}', as: 'it', steps: [{ do: 'keep', name: 'sum', value: '{{sum + it}}' }] }, { do: 'status', text: 'sum {{sum}}' }] }, 840, 80);
    const read = add('read', { selector: '#q', all: true }, 1100, 80);
    const say = add('status', { text: ' /  / ' }, 1360, 80);
    wire([SELF, 'clicked'], [keep, 'run']);
    wire([box, 'value'], [keep, 'value']);
    wire([keep, 'value'], [script, 'input']);       // done -> run comes with it
    wire([script, 'done'], [old, 'run']);
    wire([old, 'done'], [read, 'run']);
    wire([keep, 'value'], [say, 'text'], { at: 0 });  // nothing runs the status line yet, so Remember's done is wired to it too; it sits furthest right, so it runs last
    wire([script, 'result.twice'], [say, 'text'], { at: 14 });
    wire([read, 'value'], [say, 'text'], { at: 999 });
  });
  const r = Inside.compile(basePage([part('n', 'textbox'), part('list', 'json', { value: [1, 2, 3] }), { ...goButton, inside: g }, part('bar', 'status')]));
  eq('Remember without a name, Script and Read keep their values under names of their own; Old steps go in as they are, each with its node',
    [partOf(r.page, 'go').onClick.map((s) => [s.do, s.node, s.name || s.as || s.text]), r.problems, errorsOf(r.page)],
    [[['keep', 'n2', 'go_n2'], ['code', 'n3', 'go_n3'], ['each', 'n4', 'it'], ['status', 'n4', 'sum {{sum}}'], ['read', 'n5', 'go_n5'], ['status', 'n6', '{{go_n2}} / {{go_n3.twice}} / {{go_n5}}']], [], []]);
  const { app, did } = run(r.page, {}, undefined, { [src]: (input) => ({ twice: input * 2 }) });
  app.set('n', '21');
  await app.click('go');
  eq('run: each one\'s value reaches the status line; the For each inside Old steps ran its rounds', [did.say.filter((t) => !/On the site/.test(t)), did.steps], [['sum 6', '21 / 42 / []'], ['n2', 'n3', 'n4', 'n4', 'n4', 'n4', 'n4', 'n5', 'n6']]);
}

// ---------- odds and ends the canvas relies on ----------
{
  const mine = { ...flow1, view: { zoom: 1.5, selfAt: [40, 80] } };
  const edited = Inside.pin(Inside.moveNode(Inside.connect(Inside.addNode(mine, 'status'), ['n1', 'done'], ['n4', 'run']), 'n4', 5, 5), 'n4', 'text');
  eq('other keys of an inside (the canvas\'s own) are kept by every edit and by compile',
    [edited.view, partOf(Inside.compile(basePage([{ ...seeButton, inside: edited }])).page, 'see').inside.view, Inside.removeNode(Inside.disconnect(Inside.setField(edited, 'n4', 'text', 'x'), 'w1'), 'n1').view],
    [mine.view, mine.view, mine.view]);
  const asks = [() => Inside.selfPorts(null), () => Inside.selfPorts({ type: 'zz' }), () => Inside.outputsOf({}), () => Inside.inputsOf(null), () => Inside.typeOf(null, 'x', ['a', 'b']), () => Inside.typeOf({}, PAGE, null), () => Inside.exprOf(null, 'x', null),
    () => Inside.fieldText(5, 'x', 'n1', 'url'), () => Inside.answerName(undefined, PAGE, 'n1'), () => Inside.pinsOf('x'), () => Inside.stepsOfNode(null, 'x', 'n1'), () => Inside.count(7), () => Inside.importSteps(null), () => Inside.importSteps('x'),
    () => Inside.importPage({ components: [null, 3, { id: 'a', type: 'button', onClick: 'no' }] }), () => Inside.problems(7), () => Inside.pieces(undefined), () => Inside.canConnect(null, ['a', 'b'], ['c', 'd']), () => Inside.kindOf(null)];
  eq('asking never throws, whatever is asked', asks.map((f) => throws(f)), asks.map(() => ''));
  eq('every output in the catalog has the same shape', kinds.flatMap((k) => catalog.kinds[k].outputs.filter((o) => Object.keys(o).join() !== 'name,label,type,paths,more,path').map((o) => `${k}.${o.name}`)), []);
  eq('a kind\'s entry starts with what the palette shows', Object.keys(catalog.kinds.request), ['kind', 'title', 'group', 'about', 'role', 'fields', 'outputs', 'defaults']);
}
{
  const odd = basePage([part('all', 'json', { value: [] }), part('t', 'table', { rows: '{{all | where(}}' }), part('u', 'table', { rows: '{{nobody | count}}' }), part('v', 'table', { rows: '{{all}}' })]);
  eq('a table\'s rows are checked like other texts with values: a value that can\'t be read, a name nothing gives, and the outside wires see what it reads',
    [errorsOf(odd).filter((e) => /"t" rows/.test(e)).length, checkPage(odd).warnings.filter((w) => /\{\{nobody\}\}.*"u" rows/.test(w)).length, Banana.flows(odd).filter((f) => f.to === 'v')],
    [1, 1, [{ from: 'all', to: 'v', kind: 'in', name: 'all' }]]);
}
{
  const old = part('go', 'button', { onClick: [{ do: 'open', url: '/practice' }, { do: 'status', text: 'Opened' }] });
  const g = Inside.insideOf(old);
  const edited = Inside.compile(basePage([{ ...old, inside: Inside.addNode(g, 'site') }])).page;
  eq('insideOf: the inside to edit: the part\'s own (a copy), or one made from its old steps (so they are not lost at the first edit), or an empty one',
    [g.nodes.map((n) => n.kind), partOf(edited, 'go').onClick.map((s) => s.do), Inside.insideOf(part('x', 'label')), Inside.insideOf(null), Inside.insideOf({ inside: { nodes: [N('n1', 'site')] } }), old.inside, JSON.stringify(Inside.insideOf(page1.components[0])) === JSON.stringify(flow1)],
    [['open', 'status'], ['open', 'status'], { nodes: [], wires: [], pins: [] }, { nodes: [], wires: [], pins: [] }, { nodes: [N('n1', 'site')], wires: [], pins: [] }, undefined, true]);
}
console.log(`\n${total - fails} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
