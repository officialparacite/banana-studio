// The "inside" of a visual component: a small graph of implementation components wired
// together, and a one-way compiler from that graph to what the runtime already runs
// (ordered step lists on the component's events, and {{ }} values in its texts).
//
// The page file holds both: "inside" (what the canvas edits) and the compiled result
// (what runs). Nothing here touches the screen or needs the runtime, so the builder loads
// this file as a plain script (the global Inside) and tests load it with require().
//
//   Inside.compile(page)        -> { page, problems }
//   Inside.importSteps(part)    -> the part with an inside built from its old step lists
//   Inside.connect(inside, ...) -> a new inside (editing never changes what it is given)
//
// The whole list of what is in here, with an example each, is in API.md.
'use strict';

const Inside = (() => {
  const SELF = '@self'; // the component an inside belongs to, as a wire's end
  const PAGE = '@page'; // the page itself, where a component id is asked for
  const TYPES = ['event', 'text', 'number', 'yesno', 'list', 'any'];

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const blank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

  // ---------- what the page's parts give and take ----------

  // A part's value, as other components read it. "path" is what follows the part's id.
  const value = (type, paths, label) => ({ name: 'value', label: label || 'value', type, paths: !!paths, path: '' });
  const event = (name, key, label) => ({ name, label, type: 'event', paths: false, event: key });
  const take = (name, label, type) => ({ name, label, type, prop: name });
  const CHANGED = event('changed', 'onChange', 'changed');

  // By part type: what "@self" gives (events, then values) and takes (texts the runtime keeps up to date).
  const PARTS = {
    button: { title: 'This button', gives: [event('clicked', 'onClick', 'clicked')], takes: [take('text', 'Text', 'text')] },
    link: { title: 'This link', gives: [event('clicked', 'onClick', 'clicked'), value('text', false, 'address')], takes: [take('text', 'Text', 'text'), take('url', 'Address', 'text')] },
    textbox: { title: 'This text box', gives: [event('enter', 'onEnter', 'Enter pressed'), value('text')], takes: [] },
    dropdown: { title: 'This dropdown', gives: [CHANGED, value('text', false, 'choice')], takes: [] },
    checkbox: { title: 'This checkbox', gives: [CHANGED, value('yesno', false, 'ticked')], takes: [] },
    date: { title: 'This date picker', gives: [CHANGED, value('text', false, 'date')], takes: [] },
    file: { title: 'This file picker', gives: [CHANGED, value('any', true, 'file')], takes: [] },
    table: {
      title: 'This table',
      gives: [event('rowClicked', 'onSelect', 'row clicked'), value('list', true, 'rows'),
        { name: 'selected', label: 'clicked row', type: 'any', paths: true, path: 'selected' },
        { name: 'selectedIndex', label: 'clicked row number', type: 'number', paths: false, path: 'selectedIndex' }],
      takes: [take('rows', 'Rows', 'list')],
    },
    label: { title: 'This label', gives: [value('text', false, 'text')], takes: [take('text', 'Text', 'text')] },
    badge: { title: 'This badge', gives: [value('text', false, 'text')], takes: [take('text', 'Text', 'text')] },
    progress: { title: 'This progress bar', gives: [value('number')], takes: [take('value', 'Value', 'number'), take('max', 'Out of', 'number')] },
    image: { title: 'This picture', gives: [value('text', false, 'address')], takes: [take('src', 'Picture address', 'text')] },
    json: { title: 'This JSON box', gives: [value('any', true)], takes: [take('value', 'Value', 'any')] },
    panel: { title: 'This panel', gives: [], takes: [] },
    groupbox: { title: 'This group box', gives: [], takes: [] },
    divider: { title: 'This divider', gives: [], takes: [] },
    status: { title: 'This status bar', gives: [], takes: [] },
  };
  const PAGE_PORTS = { title: 'This page', gives: [event('opened', 'onLoad', 'opened'), event('timer', 'onTimer', 'every few minutes')], takes: [] };
  const NO_PORTS = { title: 'This part', gives: [], takes: [] };

  const isPage = (owner) => isObj(owner) && Array.isArray(owner.components) && owner.type === undefined;

  // What "@self" gives and takes, for a component or the page.
  function selfPorts(owner) {
    const p = isPage(owner) ? PAGE_PORTS : (isObj(owner) && own(PARTS, owner.type) && PARTS[owner.type]) || NO_PORTS;
    return clone(p);
  }

  // ---------- the kinds of implementation component ----------

  // A field: [name, label, type, more]. Types:
  //   text    a text with values in it; wires go in at the caret
  //   value   one value: typed, or one wire that fills it whole
  //   expr    a path or sum without braces (the steps' "from" and "test")
  //   object  named texts (headers, a body, a row); a wire goes into one of them
  //   plain   typed text that takes no wire      name    a name to keep something under
  //   choice  one of "options"                   yesno   a tick box
  //   number  a typed number                     part    a part of the page ("parts": the types it may be)
  //   code    JavaScript                         color   a color      steps   a list of old steps
  const WIRED = new Set(['text', 'value', 'expr', 'object']);
  const fld = (name, label, type, more = {}) => ({ name, label, type, more: false, required: false, placeholder: '', ...more });
  const HAS_VALUE = ['label', 'badge', 'textbox', 'dropdown', 'checkbox', 'date', 'file', 'link', 'progress', 'image', 'table', 'json'];
  const OPS = [['is', 'is'], ['isnt', "isn't"], ['gt', 'is more than'], ['lt', 'is less than'], ['gte', 'is at least'], ['lte', 'is at most'], ['contains', 'contains']];
  const IF_OPS = [['yes', 'is yes'], ['no', 'is no'], ...OPS, ['lacks', "doesn't contain"], ['empty', 'is empty'], ['notempty', "isn't empty"]];
  const eventOut = (name) => ({ name, label: name, type: 'event', paths: false, more: false, path: '' });
  const DONE = eventOut('done');
  const out = (name, label, type, paths = false, more = false, path = name) => ({ name, label, type, paths, more, path });
  const fromField = fld('from', 'Or a path', 'expr', { more: true, placeholder: 'people.json.items' });
  const selector = fld('selector', 'Which part of the site', 'text', { required: true, placeholder: '#search' });

  const KINDS = {};
  const GROUPS = [];
  const add = (group, def) => {
    let g = GROUPS.find((x) => x.name === group);
    if (!g) { g = { name: group, kinds: [] }; GROUPS.push(g); }
    g.kinds.push(def.kind);
    const { kind, title, about, role, fields = [], outputs = [], defaults = {}, ...rest } = def;
    KINDS[kind] = { kind, title, group, about, role, fields, outputs, defaults, ...rest };
  };
  // An action: runs when its "run" input gets an event, then sends "done". One step each.
  const action = (group, kind, title, about, fields, more = {}) => add(group, { kind, title, about, role: 'action', fields, ...more, outputs: [...(more.outputs || []), DONE] });
  // A value: works all the time. "build" writes its expression from its inputs (x('a') is input a, ready to use).
  const valueKind = (group, kind, title, about, type, fields, build, defaults = {}) => add(group, { kind, title, about, role: 'value', fields, defaults, build, outputs: [{ name: 'value', label: 'result', type, paths: false, more: false, path: '' }] });
  const ab = (labelA = 'a', labelB = 'b') => [fld('a', labelA, 'value', { placeholder: '0' }), fld('b', labelB, 'value', { placeholder: '0' })];

  // Calls
  action('Calls', 'request', 'Call an API', 'Asks a web address for data and gives back the answer.', [
    fld('url', 'Address', 'text', { required: true, placeholder: '/practice/api/people/mchen' }),
    fld('method', 'Method', 'choice', { more: true, options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => [m, m]) }),
    fld('headers', 'Headers', 'object', { more: true, placeholder: 'Name: value (one per line)' }),
    fld('body', 'Body', 'object', { more: true, placeholder: '{ "name": "..." }' }),
    fld('as', 'Answer name', 'name', { more: true }),
    fld('once', 'Fetch once, then reuse', 'yesno', { more: true }),
    fld('continueOnError', 'Keep going if it fails', 'yesno', { more: true }),
  ], {
    defaults: { method: 'GET', url: '' },
    outputs: [out('status', 'status', 'number'), out('ok', 'worked', 'yesno'), out('text', 'text', 'text'), out('json', 'answer', 'any', true),
      out('headers', 'headers', 'any', true, true), out('url', 'final address', 'text', false, true), out('ms', 'time taken', 'number', false, true)],
  });

  // Parts of the page
  action('Parts', 'set', 'Put into a part', 'Puts a value into a part of the page: a text, a number, rows for a table.', [
    fld('target', 'Into', 'part', { required: true, parts: HAS_VALUE }), fld('value', 'Value', 'text'), fromField,
  ], { defaults: { target: '', value: '' } });
  action('Parts', 'options', 'Fill a dropdown', 'Fills a dropdown with the items of a list.', [
    fld('target', 'Dropdown', 'part', { required: true, parts: ['dropdown'] }),
    fld('from', 'List', 'expr', { required: true, placeholder: 'people.json.items' }),
    fld('label', 'Show field', 'plain', { placeholder: 'name' }), fld('value', 'Send field', 'plain', { placeholder: 'id' }),
  ], { defaults: { target: '', from: '' } });
  action('Parts', 'addrow', 'Add a row', 'Adds one row to a table.', [
    fld('target', 'Table', 'part', { required: true, parts: ['table'] }), fld('value', 'Row', 'object', { placeholder: 'name: value (one per line)' }), fromField,
  ], { defaults: { target: '', value: {} } });
  action('Parts', 'click', 'Press a button', 'Runs what another button does, and waits for it.', [
    fld('target', 'Button', 'part', { required: true, parts: ['button'] }),
  ], { defaults: { target: '' } });

  // Logic
  action('Logic', 'if', 'If', 'Goes on along "yes" or along "no", then along "done".', [
    fld('left', 'Look at', 'text'), fld('op', 'Check', 'choice', { options: IF_OPS }), fld('right', 'Against', 'text'),
    fld('test', 'Or one check', 'expr', { more: true, placeholder: 'people.json.total > 3' }),
  ], { defaults: { left: '', op: 'yes' }, outputs: [eventOut('yes'), eventOut('no')] });
  valueKind('Logic', 'compare', 'Compare', 'Gives yes or no: how a compares to b.', 'yesno',
    [fld('a', 'a', 'value'), fld('op', 'Check', 'choice', { options: OPS }), fld('b', 'b', 'value')],
    (x, p) => {
      const sign = { is: '==', isnt: '!=', gt: '>', lt: '<', gte: '>=', lte: '<=' }[p.op || 'is'];
      return sign ? `${x('a')} ${sign} ${x('b')}` : `${x('a')} | contains(${x('b')})`;
    }, { a: '', op: 'is', b: '' });
  valueKind('Logic', 'choose', 'Choose', 'Gives Then when If is yes. Otherwise gives Else.', 'any',
    [fld('if', 'if', 'value'), fld('then', 'then', 'value'), fld('else', 'else', 'value')],
    (x) => `${x('if')} ? ${x('then')} : ${x('else')}`, { if: '', then: '', else: '' });
  action('Logic', 'keep', 'Remember', 'Keeps a value until the page closes, and gives it to what comes after.', [
    fld('value', 'Value', 'text'), fld('name', 'Name', 'name', { more: true }), fromField,
  ], { defaults: { value: '' }, outputs: [out('value', 'value', 'any', true, false, '')] });
  action('Logic', 'wait', 'Wait', 'Pauses for some seconds.', [fld('seconds', 'Seconds', 'number', { required: true })], { defaults: { seconds: 1 } });
  action('Logic', 'confirm', 'Ask to confirm', 'Asks OK or Cancel. Cancel ends everything after it.', [fld('text', 'Question', 'text', { required: true })], { defaults: { text: 'Are you sure?' } });
  action('Logic', 'stop', 'Stop', 'Ends here. Nothing after it runs.', [fld('text', 'Last words', 'text')], { defaults: {} });

  // Math
  valueKind('Math', 'add', 'Add', 'a plus b.', 'number', ab(), (x) => `${x('a')} + ${x('b')}`, { a: '', b: '' });
  valueKind('Math', 'subtract', 'Subtract', 'a minus b.', 'number', ab(), (x) => `${x('a')} - ${x('b')}`, { a: '', b: '' });
  valueKind('Math', 'multiply', 'Multiply', 'a times b.', 'number', ab(), (x) => `${x('a')} * ${x('b')}`, { a: '', b: '' });
  valueKind('Math', 'divide', 'Divide', 'a divided by b.', 'number', ab(), (x) => `${x('a')} / ${x('b')}`, { a: '', b: '' });
  valueKind('Math', 'round', 'Round', 'Rounds a number.', 'number',
    [fld('value', 'Number', 'value', { placeholder: '0' }), fld('digits', 'Decimals', 'value', { more: true, placeholder: '0' })],
    (x, p) => (blank(p.digits) ? `${x('value')} | round` : `${x('value')} | round(${x('digits')})`), { value: '' });

  // Text
  valueKind('Text', 'join', 'Join text', 'One text made of typed words and wired values.', 'text',
    [fld('text', 'Text', 'text', { placeholder: 'Type words, and wire values in' })], (x) => x('text'), { text: '' });
  valueKind('Text', 'replace', 'Replace', 'Swaps every piece of a text for another.', 'text',
    [fld('text', 'Text', 'value'), fld('find', 'Find', 'value'), fld('with', 'Put', 'value')],
    (x) => `${x('text')} | replace(${x('find')}, ${x('with')})`, { text: '', find: '', with: '' });
  valueKind('Text', 'match', 'Match (regex)', 'Gives what a pattern finds in a text. Nothing found gives an empty text.', 'text',
    [fld('text', 'Text', 'value'), fld('pattern', 'Pattern', 'value', { required: true, placeholder: '\\d+' }),
      fld('group', 'Group', 'value', { more: true, placeholder: '0 (the whole find)' }), fld('ignoreCase', 'Ignore capitals', 'yesno', { more: true })],
    (x, p) => `${x('text')} | match(${x('pattern')}${p.ignoreCase ? `, ${blank(p.group) ? '0' : x('group')}, 'i'` : blank(p.group) ? '' : `, ${x('group')}`})`, { text: '', pattern: '' });

  // Lists
  valueKind('Lists', 'where', 'Filter', 'Keeps the rows of a list where a field compares to a value.', 'list',
    [fld('list', 'List', 'value'), fld('field', 'Field', 'value', { placeholder: 'state' }), fld('op', 'Check', 'choice', { options: OPS }), fld('value', 'Value', 'value')],
    (x, p) => `${x('list')} | where(${x('field')}, ${x('value')}${!p.op || p.op === 'is' ? '' : `, '${OPS.some(([o]) => o === p.op) ? p.op : 'is'}'`})`, { list: '', field: '', op: 'is', value: '' });
  valueKind('Lists', 'count', 'Count', 'How many items a list has.', 'number', [fld('list', 'List', 'value')], (x) => `${x('list')} | count`, { list: '' });
  valueKind('Lists', 'sum', 'Sum', 'Adds up a list of numbers, or one field of its rows.', 'number',
    [fld('list', 'List', 'value'), fld('field', 'Field', 'value', { placeholder: 'price' })],
    (x, p) => (blank(p.field) ? `${x('list')} | sum` : `${x('list')} | sum(${x('field')})`), { list: '' });

  // Dates
  valueKind('Dates', 'date', 'Format a date', 'Shows a date or time the way you write it: DD MMM YYYY HH:mm.', 'text',
    [fld('value', 'Date', 'value', { placeholder: '{{now}}' }), fld('format', 'Format', 'value', { placeholder: 'DD MMM YYYY' })],
    (x) => `${x('value')} | date(${x('format')})`, { value: '{{now}}', format: 'DD MMM YYYY' });

  // Do
  action('Do', 'open', 'Open a link', 'Opens a web or mail address in a new tab.', [fld('url', 'Address', 'text', { required: true, placeholder: '/practice/people/mchen' })], { defaults: { url: '' } });
  action('Do', 'copy', 'Copy', 'Copies a value to the clipboard.', [
    fld('value', 'Value', 'text'), fromField,
    fld('format', 'As', 'choice', { more: true, options: [['text', 'text'], ['table', 'a table (pastes as rows)']] }),
  ], { defaults: { value: '' } });
  action('Do', 'download', 'Download', 'Saves a value as a file.', [
    fld('value', 'Value', 'text'), fromField, fld('name', 'File name', 'text', { required: true, placeholder: 'rows.csv' }),
    fld('format', 'Format', 'choice', { options: [['csv', 'CSV'], ['json', 'JSON'], ['text', 'Text']] }),
  ], { defaults: { value: '', name: 'data.csv', format: 'csv' } });
  action('Do', 'notify', 'Notify', 'Shows a desktop notification.', [fld('text', 'Text', 'text', { required: true }), fld('title', 'Title', 'text', { more: true })], { defaults: { text: 'Done' } });
  action('Do', 'sound', 'Play a sound', 'Plays a short sound.', [fld('kind', 'Sound', 'choice', { options: [['ding', 'Ding'], ['done', 'Done'], ['alert', 'Alert']] })], { defaults: { kind: 'ding' } });
  action('Do', 'tab', 'Tab title', 'Changes the browser tab: its title, a count on its icon, blinking.', [
    fld('title', 'Title', 'text'), fld('badge', 'Count on its icon', 'text'), fld('blink', 'Blink until looked at', 'yesno'),
  ], { defaults: { title: 'Done!' } });
  action('Do', 'status', 'Status line', 'Writes a line in the status bar.', [fld('text', 'Text', 'text', { required: true })], { defaults: { text: 'Done' } });

  // The site the tool runs on
  add('Site', { kind: 'site', title: 'Page address', about: 'The address of the page the tool runs on, in pieces.', role: 'ref', fields: [], defaults: {},
    outputs: [out('url', 'whole address', 'text'), out('host', 'site', 'text'), out('path', 'path', 'text'), out('parts', 'pieces', 'list', true),
      out('query', 'after the ?', 'any', true), out('hash', 'after the #', 'text', false, true), out('title', 'title', 'text', false, true)] });
  action('Site', 'read', 'Read from the site', 'Reads a text from the site and gives it.', [
    selector, fld('attr', 'Read', 'plain', { more: true, placeholder: 'empty: its text. Or an attribute, like href' }),
    fld('all', 'Every match (a list)', 'yesno', { more: true }), fld('as', 'Name', 'name', { more: true }),
  ], { defaults: { selector: '' }, outputs: [out('value', 'what it read', 'text', true, false, '')] });
  action('Site', 'fill', 'Type into the site', "Types a value into one of the site's boxes.", [selector, fld('value', 'Type', 'text', { required: true })], { defaults: { selector: '', value: '' } });
  action('Site', 'press', 'Press on the site', "Presses one of the site's buttons.", [selector], { defaults: { selector: '' } });
  action('Site', 'waitfor', 'Wait until it shows', 'Waits until a part of the site is there.', [selector, fld('seconds', 'At most (seconds)', 'number', { more: true })], { defaults: { selector: '', seconds: 10 } });
  action('Site', 'hide', 'Hide', 'Hides parts of the site.', [selector], { defaults: { selector: '' } });
  action('Site', 'show', 'Show again', 'Shows parts of the site that were hidden.', [selector], { defaults: { selector: '' } });
  action('Site', 'highlight', 'Highlight', 'Colors parts of the site.', [selector, fld('contains', 'Only if it has', 'text'), fld('color', 'Color', 'color', { more: true })], { defaults: { selector: '', color: '#fff3b0' } });
  action('Site', 'filter', 'Filter the site', "Keeps the site's rows that have a text, and hides the others.", [selector, fld('text', 'Keep rows with', 'text')], { defaults: { selector: '', text: '' } });

  // References
  add('Parts', { kind: 'ref', title: 'A part of the page', about: 'Gives the value of another part of the page.', role: 'ref',
    fields: [fld('target', 'Part', 'part', { required: true, parts: HAS_VALUE })], defaults: { target: '' }, outputs: [out('value', 'value', 'any', true, false, '')] });

  // Code
  action('Code', 'code', 'Script', 'Runs your own JavaScript and gives what it returns.', [
    fld('code', 'JavaScript', 'code', { required: true }), fld('input', 'Give it', 'text'), fld('as', 'Name', 'name', { more: true }),
  ], { defaults: { code: '// "input" is the value wired into "Give it".\nreturn input;' }, outputs: [out('result', 'result', 'any', true, false, '')] });
  action('Code', 'raw', 'Old steps', 'Steps kept as they were written, run in order.', [fld('steps', 'Steps', 'steps')], { defaults: { steps: [] } });

  // The step kinds that have no component of their own: they stay as they are, inside Old steps.
  const UNWRAPPED = ['each'];
  const isAction = (kind) => own(KINDS, kind) && KINDS[kind].role === 'action';
  // Kinds whose answer is kept under a name, and the prop that holds a name the user chose.
  const NAMED = { request: 'as', code: 'as', read: 'as', keep: 'name' };

  const publicKind = (k) => { const { build, ...rest } = KINDS[k]; return clone(rest); };
  const catalog = { groups: clone(GROUPS), kinds: Object.fromEntries(Object.keys(KINDS).map((k) => [k, publicKind(k)])), types: TYPES.slice(), unwrapped: UNWRAPPED.slice() };
  const kindOf = (kind) => (own(KINDS, kind) ? publicKind(kind) : null);
  const fieldsOf = (kind) => (own(KINDS, kind) ? clone(KINDS[kind].fields) : []);
  const fieldDef = (kind, name) => (own(KINDS, kind) ? KINDS[kind].fields.find((f) => f.name === name) : undefined) || null;
  const titleOf = (node) => (node && own(KINDS, node.kind) ? KINDS[node.kind].title : 'Something unknown');

  // What can be wired into a node: "run" for actions, then the fields that take wires.
  function inputsOf(node) {
    const def = node && own(KINDS, node.kind) ? KINDS[node.kind] : null;
    if (!def) return [];
    const list = def.role === 'action' ? [{ name: 'run', label: 'run', event: true, field: null, more: false }] : [];
    for (const f of def.fields) if (WIRED.has(f.type)) list.push({ name: f.name, label: f.label, event: false, field: f.type, more: f.more });
    return list;
  }

  // ---------- texts with holes ----------

  // A text in pieces: typed text, holes a wire fills ({{wire:w3}}) and typed {{ }} values.
  // "\{{name}}" is typed text (the runtime shows the braces as they are).
  //   pieces('/people/{{wire:w2}}.json') -> [{ type: 'text', text: '/people/', start: 0, end: 8 },
  //     { type: 'hole', wire: 'w2', text: '{{wire:w2}}', start: 8, end: 19 }, { type: 'text', text: '.json', start: 19, end: 24 }]
  function pieces(text) {
    const src = text == null ? '' : String(text);
    const list = [];
    const re = /\\?\{\{\s*([^{}]+?)\s*\}\}/g;
    let last = 0;
    let m;
    while ((m = re.exec(src))) {
      if (m[0][0] === '\\') continue;
      if (m.index > last) list.push({ type: 'text', text: src.slice(last, m.index), start: last, end: m.index });
      const hole = /^wire:([A-Za-z0-9_]+)$/.exec(m[1]);
      const end = m.index + m[0].length;
      list.push(hole ? { type: 'hole', wire: hole[1], text: m[0], start: m.index, end } : { type: 'expr', expr: m[1], text: m[0], start: m.index, end });
      last = end;
    }
    if (last < src.length) list.push({ type: 'text', text: src.slice(last), start: last, end: src.length });
    return list;
  }
  const holeText = (wireId) => `{{wire:${wireId}}}`;
  // Every string in a value (a text, or an object or list of texts), with fn's answer in its place.
  const mapTexts = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map((x) => mapTexts(x, fn)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapTexts(x, fn)])) : v);
  // The wire ids of the holes in a value.
  function holesIn(v, found = []) {
    mapTexts(v, (t) => { for (const p of pieces(t)) if (p.type === 'hole') found.push(p.wire); return t; });
    return found;
  }
  const dropHole = (v, wireId) => mapTexts(v, (t) => pieces(t).map((p) => (p.type === 'hole' && p.wire === wireId ? '' : p.text)).join(''));

  // ---------- expressions ----------
  // An expression is { s, tight }: its text, and whether it can sit next to an operator as it is.

  const NUMBER = /^-?(\d+(\.\d+)?)$/;
  const SIMPLE_PATH = /^[A-Za-z_$][\w$-]*(?:\.[\w$-]+|\[\s*(?:\d+|"[^"{}]*"|'[^'{}]*')\s*\])*$/;
  const PATH_REST = /^(?:\.[\w$-]+|\[\s*(?:\d+|"[^"{}]*"|'[^'{}]*')\s*\])*$/;
  const EMPTY = { s: "''", tight: true };
  const wrap = (e) => (e.tight ? e.s : `(${e.s})`);
  // A typed text as the expression language writes it. Braces can't stand between {{ and }}, so they go in as \x7b and \x7d.
  const ESCAPES = { '\\': '\\\\', "'": "\\'", '{': '\\x7b', '}': '\\x7d', '\n': '\\n', '\t': '\\t', '\r': '\\x0d' };
  const quote = (t) => `'${String(t).replace(/[\\'{}\n\t\r]/g, (ch) => ESCAPES[ch])}'`;
  const unescapeBraces = (t) => t.replace(/\\(\{\{\s*[^{}]+?\s*\}\})/g, '$1');
  // Typed text as a value: a number when it is written like one (and the field isn't a text), else a text.
  function literal(text, asText) {
    const t = unescapeBraces(text);
    const n = t.trim();
    if (!asText && NUMBER.test(n) && String(Number(n)) === n) return n[0] === '-' ? { s: `(${n})`, tight: true } : { s: n, tight: true };
    return { s: quote(t), tight: true };
  }
  const typed = (expr) => ({ s: expr, tight: SIMPLE_PATH.test(expr) || /^\d+(\.\d+)?$/.test(expr) });
  // A text with holes as one expression. One piece is that piece; more are glued end to end.
  function templateExpr(text, asText, holeExpr) {
    const ps = pieces(text);
    if (!ps.length) return EMPTY;
    const parts = ps.map((p) => (p.type === 'hole' ? holeExpr(p.wire) : p.type === 'expr' ? typed(p.expr) : literal(p.text, asText || ps.length > 1)));
    if (parts.length === 1) return parts[0];
    return { s: `${wrap(parts[0])} | glue(${parts.slice(1).map((p) => p.s).join(', ')})`, tight: false };
  }

  // "json.manager.login" -> { port: 'json', rest: '.manager.login' }; null when it can't be a path.
  function splitOutput(name) {
    const m = /^([A-Za-z_$][\w$-]*)(.*)$/.exec(typeof name === 'string' ? name : '');
    return m && PATH_REST.test(m[2]) ? { port: m[1], rest: m[2] } : null;
  }
  const joinPath = (base, mid, rest) => `${base}${mid ? `.${mid}` : ''}${rest}`;

  // ---------- one inside, ready to read ----------

  const empty = () => ({ nodes: [], wires: [], pins: [] });
  // A copy of an inside with its three lists in place (whatever was given).
  function tidy(inside) {
    const g = isObj(inside) ? clone(inside) : {};
    const nodes = (Array.isArray(g.nodes) ? g.nodes : []).filter((n) => isObj(n) && typeof n.id === 'string');
    for (const n of nodes) if (!isObj(n.props)) n.props = {};
    const wires = (Array.isArray(g.wires) ? g.wires : []).filter((w) => isObj(w) && typeof w.id === 'string' && Array.isArray(w.from) && Array.isArray(w.to));
    const pins = (Array.isArray(g.pins) ? g.pins : []).filter((p) => isObj(p) && typeof p.node === 'string' && typeof p.field === 'string');
    return { ...g, nodes, wires, pins };
  }
  const partsOf = (page) => (isObj(page) && Array.isArray(page.components) ? page.components : []).filter((c) => isObj(c) && typeof c.id === 'string');
  // The component with that id, or the page for "@page".
  const ownerOf = (page, ownerId) => (ownerId === PAGE ? (isObj(page) ? page : null) : partsOf(page).find((c) => c.id === ownerId) || null);

  // Everything the compiler and the helpers need to know about one owner's inside.
  function context(page, ownerId, owner = ownerOf(page, ownerId)) {
    const g = tidy(owner && owner.inside);
    const comps = new Map(partsOf(page).map((c) => [c.id, c]));
    return {
      page, ownerId, owner, inside: g, comps,
      base: ownerId === PAGE ? 'page' : ownerId,
      self: selfPorts(owner),
      nodes: new Map(g.nodes.map((n) => [n.id, n])),
      wires: new Map(g.wires.map((w) => [w.id, w])),
      memo: new Map(), stack: [], loops: [],
    };
  }

  // The name a node's answer is kept under while the page runs: the name the user gave it,
  // or one made from the part and the node (names are shared by the whole page, node ids are not).
  function nameFor(cx, node) {
    const key = NAMED[node.kind];
    if (!key) return '';
    const given = node.props[key];
    if (typeof given === 'string' && given.trim()) return given.trim();
    let name = `${cx.base}_${node.id}`;
    while (cx.comps.has(name)) name += '_';
    return name;
  }

  // The value outputs of a node (no events), each with the path that follows the node's base name.
  function valueOutputs(cx, node) {
    const def = own(KINDS, node.kind) ? KINDS[node.kind] : null;
    if (!def) return [];
    if (node.kind === 'ref') {
      const target = cx.comps.get(node.props.target);
      return target ? selfPorts(target).gives.filter((p) => p.type !== 'event') : [];
    }
    return def.outputs.filter((o) => o.type !== 'event');
  }

  // The expression for an output: [nodeId or "@self", "name.and.path"]. null when there is no such output.
  function sourceExpr(cx, from) {
    const at = Array.isArray(from) ? splitOutput(from[1]) : null;
    if (!at) return null;
    const pick = (list) => { const o = list.find((x) => x.name === at.port && x.type !== 'event'); return o && (o.paths || !at.rest) ? o : null; };
    if (from[0] === SELF) {
      const o = cx.ownerId === PAGE ? null : pick(cx.self.gives);
      return o ? { s: joinPath(cx.ownerId, o.path, at.rest), tight: true } : null;
    }
    const node = cx.nodes.get(from[0]);
    const def = node && own(KINDS, node.kind) ? KINDS[node.kind] : null;
    const o = def ? pick(valueOutputs(cx, node)) : null;
    if (!o) return null;
    if (def.role === 'value') return valueExpr(cx, node);
    if (node.kind === 'ref') return { s: joinPath(node.props.target, o.path, at.rest), tight: true };
    if (node.kind === 'site') return { s: joinPath('site', o.path, at.rest), tight: true };
    return { s: joinPath(nameFor(cx, node), o.path, at.rest), tight: true };
  }

  // The expression a wire carries into the hole it fills in a field of a node ('' when the wire isn't there).
  function holeExpr(cx, node, field, wireId) {
    const w = cx.wires.get(wireId);
    if (!w || w.to[0] !== node.id || w.to[1] !== field) return EMPTY;
    return sourceExpr(cx, w.from) || EMPTY;
  }
  // One input of a node as an expression.
  function inputExpr(cx, node, field) {
    const f = fieldDef(node.kind, field);
    const v = node.props[field];
    return templateExpr(typeof v === 'string' ? v : v == null ? '' : String(v), !!f && f.type === 'text', (id) => holeExpr(cx, node, field, id));
  }
  // A value node's own expression, built from its inputs. A loop gives an empty text (and is remembered).
  function valueExpr(cx, node) {
    if (cx.memo.has(node.id)) return cx.memo.get(node.id);
    if (cx.stack.includes(node.id)) {
      cx.loops.push(cx.stack.slice(cx.stack.indexOf(node.id)));
      return EMPTY;
    }
    cx.stack.push(node.id);
    // The Join text is its one field as it is; the others are written by their kind.
    const e = node.kind === 'join' ? inputExpr(cx, node, 'text') : { s: KINDS[node.kind].build((field) => wrap(inputExpr(cx, node, field)), node.props), tight: false };
    cx.stack.pop();
    cx.memo.set(node.id, e);
    return e;
  }

  // ---------- compiling ----------

  // A text of an action with its holes filled: "{{wire:w2}}" becomes "{{alias}}". In a path
  // field ("from", "test") the value goes in without braces.
  function fillText(cx, node, field, text, bare) {
    const ps = pieces(text);
    if (!ps.some((p) => p.type === 'hole')) return text;
    if (bare && ps.length === 1) return holeExpr(cx, node, field, ps[0].wire).s;
    return ps.map((p) => {
      if (p.type !== 'hole') return p.text;
      const e = holeExpr(cx, node, field, p.wire);
      if (bare) return wrap(e);
      return e === EMPTY ? '' : `{{${e.s}}}`;
    }).join('');
  }

  // The step (or steps, for Old steps) of one action node, without what follows it.
  function stepsOfAction(cx, node) {
    if (node.kind === 'raw') {
      // Old steps go out as they are; each one, also those inside a For each or an If, says which node it is from.
      const tag = (st) => {
        if (!isObj(st)) return st;
        const next = { ...st };
        for (const k of ['then', 'else', 'steps']) if (Array.isArray(next[k])) next[k] = next[k].map(tag);
        delete next.node;
        next.node = node.id;
        return next;
      };
      return (Array.isArray(node.props.steps) ? clone(node.props.steps) : []).map(tag);
    }
    const props = {};
    for (const [k, v] of Object.entries(node.props)) {
      if (v === undefined || k === 'node' || k === 'do' || (node.kind === 'if' && (k === 'then' || k === 'else'))) continue;
      const f = fieldDef(node.kind, k);
      props[k] = mapTexts(clone(v), (t) => fillText(cx, node, k, t, !!f && f.type === 'expr'));
    }
    if (node.kind === 'if') {
      if (blank(props.test)) delete props.test;
      // "is yes" and "is no" look at one value: the runtime's "test".
      if (props.test === undefined && (props.op === 'yes' || props.op === 'no' || props.op === undefined)) {
        const e = inputExpr(cx, node, 'left');
        props.test = props.op === 'no' ? `!${wrap(e)}` : e.s;
        delete props.left; delete props.op; delete props.right;
      } else if (props.test !== undefined) {
        // A typed check wins in the runtime; what the model alone knows doesn't go out with it.
        if (props.op === 'yes' || props.op === 'no') delete props.op;
        for (const k of ['left', 'right']) if (blank(props[k])) delete props[k];
      }
    }
    const key = NAMED[node.kind];
    if (key) props[key] = nameFor(cx, node);
    return [{ do: node.kind, ...props, node: node.id }];
  }

  const byPlace = (a, b) => (Number(a.y) || 0) - (Number(b.y) || 0) || (Number(a.x) || 0) - (Number(b.x) || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // The actions an event output runs, top to bottom.
  function targetsOf(cx, from) {
    const ids = new Set(cx.inside.wires.filter((w) => w.from[0] === from[0] && w.from[1] === from[1] && w.to[1] === 'run').map((w) => w.to[0]));
    return [...ids].map((id) => cx.nodes.get(id)).filter((n) => n && isAction(n.kind)).sort(byPlace);
  }
  // The steps that follow an event output, depth first. An action met again is left out and noted in "twice".
  function walk(cx, from, seen, twice) {
    const steps = [];
    for (const node of targetsOf(cx, from)) {
      if (seen.has(node.id)) { twice.add(node.id); continue; }
      seen.add(node.id);
      const mine = stepsOfAction(cx, node);
      if (node.kind === 'if') {
        const st = mine[0];
        const yes = walk(cx, [node.id, 'yes'], seen, twice);
        const no = walk(cx, [node.id, 'no'], seen, twice);
        delete st.node;
        if (yes.length) st.then = yes;
        if (no.length) st.else = no;
        st.node = node.id;
      }
      steps.push(...mine, ...walk(cx, [node.id, 'done'], seen, twice));
    }
    return steps;
  }

  // The action nodes whose answers a value reaches back to (through value nodes).
  function answersBehind(cx, from, seen = new Set(), found = []) {
    const node = Array.isArray(from) && from[0] !== SELF ? cx.nodes.get(from[0]) : null;
    if (!node || seen.has(node.id) || !own(KINDS, node.kind)) return found;
    seen.add(node.id);
    if (KINDS[node.kind].role === 'action') found.push(node);
    else if (KINDS[node.kind].role === 'value') for (const w of cx.inside.wires) if (w.to[0] === node.id) answersBehind(cx, w.from, seen, found);
    return found;
  }

  // Everything wrong with one inside, said plainly. Never throws.
  function check(cx, say) {
    const g = cx.inside;
    const ids = new Set();
    for (const n of g.nodes) {
      if (ids.has(n.id)) say('twin', `Two components inside ${cx.self.title.toLowerCase()} have the same id ("${n.id}"). Remove one and add it again.`, { node: n.id });
      ids.add(n.id);
      if (!own(KINDS, n.kind)) { say('unknown', `There is a component of a kind that isn't known here ("${n.kind}"). Remove it.`, { node: n.id }); continue; }
      const def = KINDS[n.kind];
      for (const f of def.fields) {
        const v = n.props[f.name];
        const at = { node: n.id, field: f.name };
        if (f.type === 'part') {
          if (blank(v)) say('missing', `${def.title}: pick a part for "${f.label}".`, at);
          else if (!cx.comps.has(v)) say('gone', `${def.title}: the part "${v}" is gone. Pick another.`, at);
          else if (f.parts && !f.parts.includes(cx.comps.get(v).type)) say('wrongpart', `${def.title}: "${v}" can't be used for "${f.label}". Pick another part.`, at);
        } else if (f.required && blank(v)) say('missing', `${def.title}: fill in "${f.label}".`, at);
      }
      for (const [k, v] of Object.entries(n.props)) {
        const f = fieldDef(n.kind, k);
        for (const id of holesIn(v)) {
          const w = cx.wires.get(id);
          if (!w || w.to[0] !== n.id || w.to[1] !== k) say('nowire', `${def.title}: "${f ? f.label : k}" has a gap that no wire fills. Wire a value in, or take the gap out.`, { node: n.id, field: k });
        }
      }
      if (n.kind === 'match' && typeof n.props.pattern === 'string' && pieces(n.props.pattern).every((p) => p.type === 'text') && !blank(n.props.pattern)) {
        try { new RegExp(unescapeBraces(n.props.pattern)); } catch (e) { say('pattern', `${def.title}: "${n.props.pattern}" isn't a pattern that can be read.`, { node: n.id, field: 'pattern' }); }
      }
      if (def.role === 'value') valueExpr(cx, n); // finds loops, also among values nothing uses yet
    }
    const wireIds = new Set();
    for (const w of g.wires) {
      const at = { wire: w.id };
      if (wireIds.has(w.id)) say('twin', `Two wires have the same id ("${w.id}"). Remove one and wire it again.`, at);
      wireIds.add(w.id);
      // Where it starts: an event, a value, or nothing that exists.
      const fromNode = cx.nodes.get(w.from[0]);
      const fromName = w.from[0] === SELF ? cx.self.title : fromNode ? titleOf(fromNode) : '';
      let kind = null;
      if (w.from[0] === SELF) kind = cx.self.gives.some((p) => p.event && p.name === w.from[1]) ? 'event' : sourceExpr(cx, w.from) ? 'value' : null;
      else if (fromNode && own(KINDS, fromNode.kind)) kind = KINDS[fromNode.kind].outputs.some((o) => o.type === 'event' && o.name === w.from[1]) ? 'event' : sourceExpr(cx, w.from) ? 'value' : null;
      if (!kind) {
        if (fromNode && fromNode.kind === 'ref' && !cx.comps.has(fromNode.props.target)) continue; // said already: the part is gone
        say('badwire', fromName ? `A wire starts at "${w.from[1]}" of ${fromName}, which gives nothing by that name. Remove the wire.` : 'A wire starts at a component that is gone. Remove the wire.', at);
        continue;
      }
      // Where it ends.
      if (w.to[0] === SELF) {
        const t = cx.self.takes.find((x) => x.name === w.to[1]);
        if (!t) say('nofield', `${cx.self.title} has no input named "${w.to[1]}". Remove the wire.`, { ...at, field: w.to[1] });
        else if (kind === 'event') say('mismatch', `An event can't go into "${t.label}" of ${cx.self.title.toLowerCase()}. Wire a value there.`, { ...at, field: w.to[1] });
        continue;
      }
      const toNode = cx.nodes.get(w.to[0]);
      if (!toNode) { say('badwire', 'A wire goes to a component that is gone. Remove the wire.', at); continue; }
      if (!own(KINDS, toNode.kind)) continue;
      const def = KINDS[toNode.kind];
      const here = { ...at, node: toNode.id, field: w.to[1] };
      if (w.to[1] === 'run' && def.role === 'action') {
        if (kind !== 'event') say('mismatch', `Only an event can go into "run" of ${def.title}. Wire the value into one of its fields.`, here);
        continue;
      }
      const f = fieldDef(toNode.kind, w.to[1]);
      if (!f || !WIRED.has(f.type)) { say('nofield', `${def.title} has no input named "${w.to[1]}". Remove the wire.`, here); continue; }
      if (kind === 'event') { say('mismatch', `An event can only go into "run". It can't fill "${f.label}" of ${def.title}.`, here); continue; }
      if (!holesIn(toNode.props[f.name]).includes(w.id)) say('nohole', `A wire goes into "${f.label}" of ${def.title}, but that field has no place for it. Remove the wire and wire it again.`, here);
    }
  }

  function compileOwner(page, ownerId, owner, problems) {
    const cx = context(page, ownerId, owner);
    const say = (code, text, at = {}) => problems.push({ part: ownerId, node: at.node || null, wire: at.wire || null, field: at.field || null, code, text });
    check(cx, say);
    // Events: each event of the part becomes its list of steps.
    const ran = new Set();
    for (const ev of cx.self.gives.filter((g) => g.event)) {
      const seen = new Set();
      const twice = new Set();
      const steps = walk(cx, [SELF, ev.name], seen, twice);
      if (steps.length) owner[ev.event] = steps; else delete owner[ev.event];
      for (const id of seen) ran.add(id);
      for (const id of twice) say('twice', `${titleOf(cx.nodes.get(id))} is reached twice when ${cx.self.title.toLowerCase()} sends "${ev.label}". It runs once. To run something after both ways of an If, wire it from the If's "done".`, { node: id });
    }
    for (const n of cx.inside.nodes) if (isAction(n.kind) && !ran.has(n.id)) say('unrun', `Nothing runs ${titleOf(n)}. Wire an event into its "run".`, { node: n.id });
    // What the part takes: a wire into one of its texts becomes that text.
    const fed = [];
    for (const t of cx.self.takes) {
      const wires = cx.inside.wires.filter((w) => w.to[0] === SELF && w.to[1] === t.name);
      if (wires.length > 1) say('crowded', `${cx.self.title} takes one wire into "${t.label}". The first one is used.`, { wire: wires[1].id, field: t.name });
      const w = wires[0];
      const e = w ? sourceExpr(cx, w.from) : null;
      const answers = w ? answersBehind(cx, w.from) : [];
      if (answers.length) say('answer', `${cx.self.title} can't take the answer of ${titleOf(answers[0])} through a wire. Use Put into a part, wired after the ${answers[0].kind === 'request' ? 'call' : 'step'}.`, { wire: w.id, node: answers[0].id, field: t.name });
      if (e && !answers.length) { owner[t.prop] = `{{${e.s}}}`; fed.push(t.prop); }
    }
    // "fed" lists the texts written from wires last time, so one whose wire is gone is cleared once (typed texts are left alone).
    const before = (Array.isArray(owner.inside.fed) ? owner.inside.fed : []).filter((prop) => cx.self.takes.some((t) => t.prop === prop));
    for (const prop of before) if (!fed.includes(prop)) delete owner[prop];
    if (fed.length) owner.inside.fed = fed.sort(); else delete owner.inside.fed;
    for (const loop of cx.loops) say('loop', `These feed each other in a circle: ${loop.map((id) => titleOf(cx.nodes.get(id))).join(', ')}. Take one wire out.`, { node: loop[0] });
  }

  // compile(page) -> { page, problems }. The page it returns is a copy: every part with an
  // "inside" has its event lists and wired texts written from it; other parts are as they were.
  function compile(page) {
    const next = clone(page);
    const problems = [];
    if (!isObj(next)) return { page: next, problems };
    if (isObj(next.inside)) compileOwner(next, PAGE, next, problems);
    for (const c of partsOf(next)) if (isObj(c.inside)) compileOwner(next, c.id, c, problems);
    return { page: next, problems };
  }

  // ---------- bringing old step lists in ----------

  const GAP_X = 260; // from one node to the next in a row
  const GAP_Y = 160; // from one row to the next
  const FIRST_X = 320; // leaves room for "@self" on the left
  const FIRST_Y = 80;
  // The names the runtime keeps answers under when a step gives none. Written out on import,
  // so typed values like {{response.json.name}} still read them.
  const OLD_NAMES = { request: 'response', code: 'result' };
  const plainStep = (st) => isObj(st) && isAction(st.do) && st.do !== 'if' && st.do !== 'raw';
  const branch = (v) => v === undefined || (Array.isArray(v) && v.every(plainStep));
  const flatIf = (st) => isObj(st) && st.do === 'if' && branch(st.then) && branch(st.else);

  // importSteps(part or page) -> a copy with an "inside" built from its step lists: per event a
  // row of action nodes wired "@self" event -> first -> done -> next. An owner that already
  // has an inside, or has no steps, comes back as it was.
  function importSteps(owner) {
    const next = clone(owner);
    if (!isObj(next) || isObj(next.inside)) return next;
    const g = empty();
    const node = (kind, props, x, y) => { const id = `n${g.nodes.length + 1}`; g.nodes.push({ id, kind, x, y, props }); return id; };
    const wire = (from, to) => g.wires.push({ id: `w${g.wires.length + 1}`, from, to });
    // Lays a list of steps out from (x, y); says where the row ends and how many rows it took.
    const chain = (list, from, x, y) => {
      let rows = 1;
      for (const st of list) {
        let id;
        if (plainStep(st)) {
          const { do: kind, node: old, ...props } = clone(st);
          if (OLD_NAMES[kind] && blank(props.as)) props.as = OLD_NAMES[kind];
          id = node(kind, props, x, y);
          x += GAP_X;
        } else if (flatIf(st)) {
          const { do: kind, node: old, then: yes, else: no, ...props } = clone(st);
          id = node('if', props, x, y);
          wire(from, [id, 'run']);
          const a = chain(yes || [], [id, 'yes'], x + GAP_X, y + GAP_Y);
          const b = chain(no || [], [id, 'no'], x + GAP_X, y + GAP_Y * (1 + ((yes || []).length ? a.rows : 0)));
          rows = Math.max(rows, 1 + ((yes || []).length ? a.rows : 0) + ((no || []).length ? b.rows : 0));
          x = Math.max(x + GAP_X, a.x, b.x);
        } else {
          const st2 = clone(st);
          if (isObj(st2)) delete st2.node;
          id = node('raw', { steps: [st2] }, x, y);
          x += GAP_X;
        }
        if (!g.wires.some((w) => w.to[0] === id && w.to[1] === 'run')) wire(from, [id, 'run']);
        from = [id, 'done'];
      }
      return { x, rows };
    };
    let y = FIRST_Y;
    for (const ev of selfPorts(next).gives.filter((p) => p.event)) {
      const list = next[ev.event];
      if (!Array.isArray(list) || !list.length) continue;
      y += chain(list, [SELF, ev.name], FIRST_X, y).rows * GAP_Y;
    }
    if (g.nodes.length) next.inside = g;
    return next;
  }

  // insideOf(owner) -> the inside to show and edit for a part or the page: its own, or one built
  // from its old step lists, or an empty one. Always a copy with its three lists in place.
  const insideOf = (owner) => tidy((isObj(owner) ? importSteps(owner) : {}).inside);

  // The whole page: the page's own steps and every part's.
  function importPage(page) {
    const next = importSteps(page);
    if (isObj(next) && Array.isArray(next.components)) next.components = next.components.map((c) => (isObj(c) ? importSteps(c) : c));
    return next;
  }

  // ---------- editing ----------
  // Every function here takes an inside (or nothing yet: undefined) and returns a NEW inside.
  // What it was given is never changed, so the old one can be kept for undo.

  const freeId = (list, letter) => {
    let n = 0;
    for (const x of list) { const m = new RegExp(`^${letter}(\\d+)$`).exec(x.id); if (m) n = Math.max(n, Number(m[1])); }
    return `${letter}${n + 1}`;
  };
  const ID = /^[A-Za-z][A-Za-z0-9_]*$/;
  const nodeIn = (g, id) => g.nodes.find((n) => n.id === id);
  const need = (g, id) => { const n = nodeIn(g, id); if (!n) throw new Error('That component is gone.'); return n; };
  // Drops the wires into a field whose hole is no longer in it.
  const prune = (g, nodeId, field) => {
    const n = nodeIn(g, nodeId);
    const holes = n ? holesIn(n.props[field]) : [];
    g.wires = g.wires.filter((w) => !(w.to[0] === nodeId && w.to[1] === field && !holes.includes(w.id)));
  };

  // addNode(inside, kind, { x, y, props, id }) -> the inside with a new node last in "nodes".
  function addNode(inside, kind, opts = {}) {
    if (!own(KINDS, kind)) throw new Error(`There is no component of the kind "${kind}".`);
    const g = tidy(inside);
    const id = opts.id === undefined ? freeId(g.nodes, 'n') : opts.id;
    if (!ID.test(String(id)) || nodeIn(g, id)) throw new Error(`"${id}" can't be the id of a new component.`);
    g.nodes.push({ id, kind, x: Math.round(Number(opts.x) || 0), y: Math.round(Number(opts.y) || 0), props: { ...clone(KINDS[kind].defaults), ...(isObj(opts.props) ? clone(opts.props) : {}) } });
    return g;
  }

  // removeNode(inside, nodeId) -> without the node, its wires, their holes in other nodes, and its pins.
  function removeNode(inside, nodeId) {
    const g = tidy(inside);
    for (const w of g.wires) {
      if (w.from[0] !== nodeId) continue;
      const to = nodeIn(g, w.to[0]);
      if (to && own(to.props, w.to[1])) to.props[w.to[1]] = dropHole(to.props[w.to[1]], w.id);
    }
    g.nodes = g.nodes.filter((n) => n.id !== nodeId);
    g.wires = g.wires.filter((w) => w.from[0] !== nodeId && w.to[0] !== nodeId);
    g.pins = g.pins.filter((p) => p.node !== nodeId);
    return g;
  }

  // moveNode(inside, nodeId, x, y)
  function moveNode(inside, nodeId, x, y) {
    const g = tidy(inside);
    const n = need(g, nodeId);
    n.x = Math.round(Number(x) || 0);
    n.y = Math.round(Number(y) || 0);
    return g;
  }

  // setField(inside, nodeId, field, value) -> with that prop set (undefined takes it out).
  // Wires into the field whose hole the new value no longer has go too.
  function setField(inside, nodeId, field, v) {
    const g = tidy(inside);
    const n = need(g, nodeId);
    if (v === undefined) delete n.props[field]; else n.props[field] = clone(v);
    prune(g, nodeId, field);
    return g;
  }

  // Where a wire starts: 'event', 'value', or null when the node gives nothing by that name.
  // Without the owner, any name on "@self" is taken as given.
  function startKind(g, from, owner) {
    const at = Array.isArray(from) ? splitOutput(from[1]) : null;
    if (!at) return null;
    if (from[0] === SELF) {
      const all = owner ? selfPorts(owner).gives : [PAGE_PORTS, ...Object.values(PARTS)].flatMap((p) => p.gives);
      const p = all.find((x) => x.name === at.port && (x.paths || !at.rest));
      return p ? (p.type === 'event' ? 'event' : 'value') : null;
    }
    const n = nodeIn(g, from[0]);
    if (!n || !own(KINDS, n.kind)) return null;
    if (n.kind === 'ref') return ['value', 'selected', 'selectedIndex'].includes(at.port) ? 'value' : null;
    const o = KINDS[n.kind].outputs.find((x) => x.name === at.port && (x.paths || !at.rest));
    return o ? (o.type === 'event' ? 'event' : 'value') : null;
  }
  // True when "to" is reached from "from" along event wires.
  function leadsTo(g, from, to, seen = new Set()) {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return g.wires.some((w) => w.from[0] === from && w.to[1] === 'run' && leadsTo(g, w.to[0], to, seen));
  }

  // True when the value node "from" feeds "to" through value wires.
  function feeds(g, from, to, seen = new Set()) {
    if (from === to) return true;
    const n = nodeIn(g, from);
    if (seen.has(from) || !n || !own(KINDS, n.kind) || KINDS[n.kind].role !== 'value') return false;
    seen.add(from);
    return g.wires.some((w) => w.from[0] === from && w.to[1] !== 'run' && feeds(g, w.to[0], to, seen));
  }

  // canConnect(inside, from, to, owner?) -> { ok: true } or { ok: false, why: 'a plain sentence' }.
  function canConnect(inside, from, to, owner) {
    const g = tidy(inside);
    const no = (why) => ({ ok: false, why });
    if (!Array.isArray(from) || !Array.isArray(to)) return no('A wire needs a start and an end.');
    const kind = startKind(g, from, owner);
    if (!kind) return no(from[0] === SELF || nodeIn(g, from[0]) ? 'There is no such output.' : 'That component is gone.');
    if (from[0] === to[0]) return no("A component can't be wired to itself.");
    const same = (w) => w.from[0] === from[0] && w.from[1] === from[1] && w.to[0] === to[0] && w.to[1] === to[1];
    if (to[0] === SELF) {
      if (kind === 'event') return no('An event can only go into "run".');
      if (owner && !selfPorts(owner).takes.some((t) => t.name === to[1])) return no('There is no such input.');
      const src = nodeIn(g, from[0]);
      if (src && isAction(src.kind)) return no('An answer can\'t go straight into the part. Use Put into a part, wired after the call.');
      return g.wires.some(same) ? no('These two are wired already.') : { ok: true };
    }
    const n = nodeIn(g, to[0]);
    if (!n || !own(KINDS, n.kind)) return no('That component is gone.');
    if (to[1] === 'run' && isAction(n.kind)) {
      if (kind !== 'event') return no('Only an event can go into "run". Drop a value on one of the fields.');
      if (g.wires.some(same)) return no('These two are wired already.');
      return from[0] !== SELF && leadsTo(g, to[0], from[0]) ? no('That would go round in a circle.') : { ok: true };
    }
    const f = fieldDef(n.kind, to[1]);
    if (!f || !WIRED.has(f.type)) return no('There is no such input.');
    if (kind === 'event') return no('An event can only go into "run".');
    return KINDS[n.kind].role === 'value' && feeds(g, to[0], from[0]) ? no('That would go round in a circle.') : { ok: true };
  }

  // connect(inside, from, to, { at, key, owner, id }) -> the inside with the wire (last in "wires")
  // and the hole it fills. from is [nodeId or "@self", output], to is [nodeId or "@self", input].
  //   at:  where in a text field the hole goes (a caret position). Left out: the hole replaces what was there.
  //   key: for a field of named texts (headers, body, a row): which one gets the hole.
  // A value from one action into another action that nothing runs yet also wires done -> run between them.
  // Throws an Error with a plain sentence when the two can't be wired (ask canConnect first).
  function connect(inside, from, to, opts = {}) {
    const ok = canConnect(inside, from, to, opts.owner);
    if (!ok.ok) throw new Error(ok.why);
    const g = tidy(inside);
    const id = opts.id === undefined ? freeId(g.wires, 'w') : String(opts.id);
    if (!/^[A-Za-z0-9_]+$/.test(id) || g.wires.some((w) => w.id === id)) throw new Error(`"${id}" can't be the id of a new wire.`);
    const wire = { id, from: [from[0], from[1]], to: [to[0], to[1]] };
    const n = to[0] === SELF ? null : nodeIn(g, to[0]);
    if (!n) {
      g.wires = g.wires.filter((w) => !(w.to[0] === SELF && w.to[1] === to[1])); // one wire into each of the part's texts
    } else if (to[1] !== 'run' || !isAction(n.kind)) {
      const f = fieldDef(n.kind, to[1]);
      const cur = n.props[to[1]];
      const hole = holeText(id);
      // Into a text at a caret. A caret inside a value's braces moves to just after them.
      const insert = (text, at) => {
        const t = typeof text === 'string' ? text : '';
        let k = Math.max(0, Math.min(t.length, at));
        for (const p of pieces(t)) if (p.type !== 'text' && k > p.start && k < p.end) k = p.end;
        return t.slice(0, k) + hole + t.slice(k);
      };
      const caret = Number.isInteger(opts.at) && (f.type === 'text' || f.type === 'object');
      if (f.type === 'object' && opts.key !== undefined) {
        const obj = isObj(cur) ? cur : {};
        obj[opts.key] = caret ? insert(obj[opts.key], opts.at) : hole;
        n.props[to[1]] = obj;
      } else n.props[to[1]] = caret && !isObj(cur) ? insert(cur, opts.at) : hole;
      prune(g, n.id, to[1]);
      const src = from[0] === SELF ? null : nodeIn(g, from[0]);
      if (src && isAction(src.kind) && isAction(n.kind) && !g.wires.some((w) => w.to[0] === n.id && w.to[1] === 'run') && !leadsTo(g, n.id, src.id)) {
        g.wires.push({ id: freeId([...g.wires, wire], 'w'), from: [src.id, 'done'], to: [n.id, 'run'] });
      }
    }
    g.wires.push(wire);
    return g;
  }

  // disconnect(inside, wireId) -> without the wire and without its hole.
  function disconnect(inside, wireId) {
    const g = tidy(inside);
    const w = g.wires.find((x) => x.id === wireId);
    if (!w) return g;
    const n = nodeIn(g, w.to[0]);
    if (n && own(n.props, w.to[1])) n.props[w.to[1]] = dropHole(n.props[w.to[1]], wireId);
    g.wires = g.wires.filter((x) => x.id !== wireId);
    return g;
  }

  // pin(inside, nodeId, field, name?) -> with that field shown in the outside panel under a name
  // (the field's label when no name is given). Pinning a pinned field renames it.
  function pin(inside, nodeId, field, name) {
    const g = tidy(inside);
    const n = need(g, nodeId);
    const f = fieldDef(n.kind, field);
    if (!f) throw new Error(`${titleOf(n)} has no field named "${field}".`);
    const label = blank(name) ? f.label : String(name).trim();
    const old = g.pins.find((p) => p.node === nodeId && p.field === field);
    if (old) old.name = label; else g.pins.push({ node: nodeId, field, name: label });
    return g;
  }
  // unpin(inside, nodeId, field)
  function unpin(inside, nodeId, field) {
    const g = tidy(inside);
    g.pins = g.pins.filter((p) => !(p.node === nodeId && p.field === field));
    return g;
  }
  // renamePin(inside, nodeId, field, name) -> a pin that isn't there stays not there.
  function renamePin(inside, nodeId, field, name) {
    const g = tidy(inside);
    const old = g.pins.find((p) => p.node === nodeId && p.field === field);
    if (old && !blank(name)) old.name = String(name).trim();
    return g;
  }

  // setInside(page, ownerId, inside) -> a copy of the page with that part's inside put in
  // (ownerId is a part's id, or "@page"). Compile it next.
  function setInside(page, ownerId, inside) {
    const next = clone(page);
    const owner = ownerOf(next, ownerId);
    if (!owner) throw new Error(`There is no part "${ownerId}" on this page.`);
    owner.inside = tidy(inside);
    return next;
  }

  // ---------- what the canvas and the outside panel ask ----------

  const kindOfValue = (v) => (typeof v === 'boolean' ? 'yesno' : typeof v === 'number' ? 'number' : typeof v === 'string' ? 'text' : Array.isArray(v) ? 'list' : 'any');
  // "a.b[0]" looked up in a value, the way the runtime does it (a name not found is tried in lower case).
  function lookUp(v, path) {
    for (const m of String(path).matchAll(/\.?([\w$-]+)|\[\s*(?:(\d+)|"([^"]*)"|'([^']*)')\s*\]/g)) {
      if (v == null) return undefined;
      const key = m[1] !== undefined ? m[1] : m[2] !== undefined ? Number(m[2]) : m[3] !== undefined ? m[3] : m[4];
      let next = v[key];
      if (next === undefined && typeof key === 'string' && typeof v === 'object') next = v[key.toLowerCase()];
      v = next;
    }
    return v;
  }
  const keyPath = (key) => (/^[\w$-]+$/.test(key) ? `.${key}` : /["{}]/.test(key) ? null : `["${key}"]`);

  // outputsOf(node, tested?, page?) -> the rows on the right of a node: [{ name, label, type, event, paths, more, depth, value? }].
  // "tested" is the node's own value from a test or the last run (for Call an API: the answer with
  // status, ok, text, json). With it, every field of the answer is a row of its own (name "json.manager.login").
  // "page" is needed for "ref" nodes (the part they name decides what they give).
  function outputsOf(node, tested, page) {
    if (!node || !own(KINDS, node.kind)) return [];
    const cx = { comps: new Map(partsOf(page).map((c) => [c.id, c])) };
    const props = isObj(node.props) ? node.props : {};
    const def = KINDS[node.kind];
    let base = node.kind === 'ref' ? valueOutputs(cx, { ...node, props }) : def.outputs;
    if (node.kind === 'ref' && !base.length) base = [value('any', true)];
    const rows = [];
    const grow = (name, v, depth) => {
      if (depth > 6 || rows.length > 400 || v === null || typeof v !== 'object') return;
      const entries = Array.isArray(v) ? (v.length ? [['[0]', v[0], 'first item']] : []) : Object.keys(v).map((k) => [keyPath(k), v[k], k]);
      for (const [step, child, label] of entries) {
        if (step === null) continue;
        rows.push({ name: name + step, label, type: kindOfValue(child), event: false, paths: child !== null && typeof child === 'object', more: false, depth, value: child });
        grow(name + step, child, depth + 1);
      }
    };
    for (const o of base) {
      const row = { name: o.name, label: o.label, type: o.type, event: o.type === 'event', paths: !!o.paths, more: !!o.more, depth: 0 };
      if (node.kind === 'read' && o.name === 'value' && props.all) row.type = 'list';
      const v = tested === undefined || row.event ? undefined : o.path ? lookUp(tested, o.path) : tested;
      if (v !== undefined) {
        row.value = v;
        if (row.type === 'any' || row.paths) row.type = v === null ? row.type : kindOfValue(v);
      }
      rows.push(row);
      if (o.paths && v !== undefined) grow(o.name, v, 1);
    }
    return rows;
  }

  // typeOf(page, ownerId, source, lastValues?) -> 'event' | 'text' | 'number' | 'yesno' | 'list' | 'any',
  // for the color of a wire that starts at source ([nodeId or "@self", output]).
  // lastValues: { nodeId: that node's value from a test or the last run, "@self": the part's own value }.
  function typeOf(page, ownerId, source, lastValues) {
    const cx = context(page, ownerId);
    const at = Array.isArray(source) ? splitOutput(source[1]) : null;
    if (!at) return 'any';
    const node = source[0] === SELF ? null : cx.nodes.get(source[0]);
    const def = node && own(KINDS, node.kind) ? KINDS[node.kind] : null;
    const list = source[0] === SELF ? cx.self.gives : def ? [...def.outputs.filter((x) => x.type === 'event'), ...valueOutputs(cx, node)] : [];
    const o = list.find((x) => x.name === at.port);
    if (!o) return 'any';
    if (o.type === 'event') return 'event';
    if (isObj(lastValues) && own(lastValues, source[0])) {
      const v = lookUp(lastValues[source[0]], `${o.path || ''}${at.rest}`);
      if (v !== undefined && v !== null) return kindOfValue(v);
    }
    if (at.rest) return 'any';
    return node && node.kind === 'read' && node.props.all ? 'list' : o.type;
  }

  // exprOf(page, ownerId, source) -> what goes between {{ and }} to read that output ('' when there is no such output).
  function exprOf(page, ownerId, source) {
    const e = sourceExpr(context(page, ownerId), source);
    return e ? e.s : '';
  }
  // fieldText(page, ownerId, nodeId, field) -> that field as the runtime gets it, holes filled:
  // for an action the compiled text ("/people/{{alias}}.json"), for a value node "{{its expression}}".
  function fieldText(page, ownerId, nodeId, field) {
    const cx = context(page, ownerId);
    const node = cx.nodes.get(nodeId);
    if (!node || !own(KINDS, node.kind) || node.props[field] === undefined) return '';
    const f = fieldDef(node.kind, field);
    if (KINDS[node.kind].role === 'value') return `{{${inputExpr(cx, node, field).s}}}`;
    return mapTexts(clone(node.props[field]), (t) => fillText(cx, node, field, t, !!f && f.type === 'expr'));
  }
  // answerName(page, ownerId, nodeId) -> the name the node's answer is kept under while the page runs ('' for nodes that keep none).
  function answerName(page, ownerId, nodeId) {
    const cx = context(page, ownerId);
    const node = cx.nodes.get(nodeId);
    return node ? nameFor(cx, node) : '';
  }

  // pinsOf(owner) -> the pinned fields for the outside panel:
  // [{ node, field, name, kind, title, type, def, value, gone }] ("gone": its node or field is no longer there).
  function pinsOf(owner) {
    const g = tidy(isObj(owner) ? owner.inside : undefined);
    return g.pins.map((p) => {
      const n = nodeIn(g, p.node);
      const f = n ? fieldDef(n.kind, p.field) : null;
      return { node: p.node, field: p.field, name: typeof p.name === 'string' ? p.name : p.field, kind: n ? n.kind : null, title: n ? titleOf(n) : '', type: f ? f.type : null, def: f ? clone(f) : null, value: n ? clone(n.props[p.field]) : undefined, gone: !n || !f };
    });
  }

  // nodeOfStep(step) -> the id of the node a compiled step came from (null for a step written by hand).
  const nodeOfStep = (step) => (isObj(step) && typeof step.node === 'string' ? step.node : null);
  const everyStep = (list, found = []) => {
    for (const st of Array.isArray(list) ? list : []) {
      found.push(st);
      if (isObj(st)) for (const k of ['then', 'else', 'steps']) everyStep(st[k], found);
    }
    return found;
  };
  // stepsOfNode(page, ownerId, nodeId) -> the compiled steps of that node, wherever they sit in the part's lists.
  function stepsOfNode(page, ownerId, nodeId) {
    const owner = ownerOf(page, ownerId);
    if (!owner) return [];
    return selfPorts(owner).gives.filter((p) => p.event).flatMap((p) => everyStep(owner[p.event])).filter((st) => nodeOfStep(st) === nodeId);
  }
  // count(owner) -> how many nodes are inside (for the badge outside).
  const count = (owner) => tidy(isObj(owner) ? owner.inside : undefined).nodes.length;
  // problems(page) -> what compile(page) would report.
  const problems = (page) => compile(page).problems;

  return {
    SELF, PAGE, catalog, kindOf, fieldsOf, inputsOf, outputsOf, selfPorts, titleOf, typeOf, exprOf, fieldText, answerName,
    compile, problems, importSteps, importPage, insideOf,
    empty, addNode, removeNode, moveNode, setField, canConnect, connect, disconnect, pin, unpin, renamePin, setInside, pinsOf,
    nodeOfStep, stepsOfNode, count, pieces,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Inside;
