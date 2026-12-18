#!/usr/bin/env node
// Writes the parts of the skill that come straight from the product, so they can't fall behind:
//
//   references/inside-components.md   the whole file: every component kind of Inside.catalog, with
//                                     the hand-written examples and "use it when" of component-notes*.js
//   references/page-file.md           the block between <!-- made:self-ports --> and <!-- /made:self-ports -->
//   references/wires.md               the blocks made:problems and made:refusals
//   references/expressions.md         the block made:filters (the names of every filter)
//   references/page-file.md           also made:example-part (recipe 1's button before and after compile)
//   SKILL.md, references/tools.md     made:sample-kit and made:sample-model (the files of tools/samples/, which check-skill.js runs)
//
//   node tools/make-skill-tables.js            write them
//   node tools/make-skill-tables.js --check    write nothing; exit 1 when a file would change
//
// Run it again whenever builder/inside/model.js or the runtime's filters change.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { kit, NOTES, preamble, bodyOf } = require('./example-page');

const Inside = kit.Inside;
const REFS = path.join(__dirname, '..', 'skill', 'banana-studio', 'references');
const checkOnly = process.argv.includes('--check');
const code = (s) => '`' + s + '`';
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const TYPE_WORDS = { event: 'event', text: 'text', number: 'number', yesno: 'yes/no', list: 'list', any: 'anything' };
const FIELD_WORDS = {
  text: 'text with gaps: typed words, wires, or both', value: 'one value: a wire, a typed number or a typed text', expr: 'one value: a wire or a typed `{{ }}` value, no braces',
  object: 'named texts, each may take a wire (`key`)', choice: 'one of a fixed set', yesno: 'true or false', number: 'a typed number', name: 'a short name (letters, digits)',
  part: 'the id of a part of the page', plain: 'typed text, no wires', color: 'a color like `#fff3b0`', code: 'JavaScript', steps: 'a list of old steps',
};

// ---------- inside-components.md ----------
function componentsFile() {
  const out = [];
  out.push('# Inside components', '',
    'Made by `tools/make-skill-tables.js` from the product\'s catalog (`Inside.catalog` in `builder/inside/model.js`). Don\'t edit this file by hand: change the catalog or `tools/component-notes.js` and run the script again.', '',
    `There are ${Object.keys(Inside.catalog.kinds).length} kinds in ${Inside.catalog.groups.length} groups, in the order the palette **Inside components** shows them. A kind that is not on this page does not exist: never invent one, and never invent a field.`, '',
    '## How to read an entry', '',
    '- **Kind** is the word you give to `add(kind, props, x, y)`. The title is what the person sees in the builder.',
    '- **Role**: an *action* runs when an event reaches its `run` input, and sends `done` when it has finished. A *value* component has no `run`: it works out its output whenever something reads it. A *reference* stands for something that already exists (another part, the page\'s address).',
    '- **Fields** are the `props`. "Takes a wire" says whether a value can be wired into the field. "More options" fields sit folded away in the **Details** panel; set them only when needed.',
    '- **Outputs** are what a wire can start from. A name marked "goes deeper" can go on into the value: `json.products[0].title`.',
    '- Every component also takes `note`: one sentence on what it is for. The kit refuses a component without it.', '',
    '## Field types', '', '| Type | What goes in |', '|---|---|',
    ...Object.entries(FIELD_WORDS).map(([t, w]) => `| ${code(t)} | ${w} |`), '',
    '## What the examples stand in', '',
    'Each example below is the body of a `kit.inside(p, \'go\', ...)` call on a button with the id `go`. These lines come first in every one, so `call` and `put` are ready:', '',
    '```js', 'kit.inside(p, \'go\', ({ add, wire, pin, SELF }) => {', ...bodyOf(preamble).split('\n').filter((l) => !/^return /.test(l)).map((l) => '  ' + l), '  // the example\'s lines go here', '});', '```', '',
    'The page also has a text box `name`, a dropdown `pick`, a second button `again`, a label `out`, a table `list` and a status bar. Every example is run by `tools/check-skill.js`, which fails when the model reports a problem for it.', '');
  out.push('## All kinds at a glance', '', '| Group | Kind | Title | Role | In one line |', '|---|---|---|---|---|');
  for (const g of Inside.catalog.groups) for (const k of g.kinds) {
    const d = Inside.catalog.kinds[k];
    out.push(`| ${g.name} | ${code(k)} | ${d.title} | ${d.role === 'ref' ? 'reference' : d.role} | ${cell(d.about)} |`);
  }
  out.push('');
  for (const g of Inside.catalog.groups) {
    out.push(`## ${g.name}`, '');
    for (const k of g.kinds) {
      const d = Inside.catalog.kinds[k];
      const note = NOTES[k] || {};
      out.push(`### ${d.title} (${code(k)})`, '', `${d.about} Role: ${d.role === 'ref' ? 'reference' : d.role}.`, '');
      if (d.fields.length) {
        out.push('| Field | Label | Type | Takes a wire | More options | Notes |', '|---|---|---|---|---|---|');
        const wired = new Set(Inside.inputsOf({ kind: k, props: {} }).map((i) => i.name));
        for (const f of d.fields) {
          const notes = [f.required ? 'must be filled' : '', f.options ? 'one of: ' + f.options.map((o) => `${code(o[0])} (${o[1]})`).join(', ') : '', f.parts ? 'part types: ' + f.parts.map(code).join(', ') : '',
            own(d.defaults, f.name) && d.defaults[f.name] !== '' ? 'starts as ' + code(JSON.stringify(d.defaults[f.name])) : ''].filter(Boolean).join('; ');
          out.push(`| ${code(f.name)} | ${cell(f.label)} | ${code(f.type)} | ${wired.has(f.name) ? 'yes' : 'no'} | ${f.more ? 'yes' : 'no'} | ${cell(notes)} |`);
        }
        out.push('');
      } else out.push('No fields.', '');
      const ins = Inside.inputsOf({ kind: k, props: {} });
      out.push(`Inputs: ${ins.length ? ins.map((i) => code(i.name) + (i.event ? ' (event)' : '')).join(', ') : 'none'}.`, '');
      out.push('| Output | Label | Type | Goes deeper | More options |', '|---|---|---|---|---|');
      for (const o of d.outputs) out.push(`| ${code(o.name)} | ${cell(o.label)} | ${TYPE_WORDS[o.type]} | ${o.paths ? 'yes' : 'no'} | ${o.more ? 'yes' : 'no'} |`);
      out.push('');
      if (note.more) out.push(...note.more.map((l) => `- ${l}`), '');
      if (note.example) out.push('```js', bodyOf(note.example), '```', '');
      out.push(`- Use it when ${note.when || '(not written yet)'}`, `- Not when ${note.not || '(not written yet)'}`, '');
    }
  }
  return out.join('\n');
}
const own = (o, k) => Object.prototype.hasOwnProperty.call(o || {}, k);

// ---------- page-file.md: what each part type gives and takes ----------
function selfPortsBlock() {
  const { Banana } = require(path.join(kit.REPO, 'lib', 'export')).loadRuntime();
  const rows = ['| Part type | Edge box | Events it gives (the list each becomes) | Values it gives | Texts it takes |', '|---|---|---|---|---|'];
  const line = (name, owner) => {
    const s = Inside.selfPorts(owner);
    const ev = s.gives.filter((p) => p.type === 'event').map((p) => `${code(p.name)} (${code(p.event)})`).join(', ') || 'none';
    const va = s.gives.filter((p) => p.type !== 'event').map((p) => `${code(p.name)}: ${TYPE_WORDS[p.type]}${p.paths ? ', goes deeper' : ''}`).join('; ') || 'none';
    const ta = s.takes.map((p) => `${code(p.name)} ${p.label} (${TYPE_WORDS[p.type]})`).join('; ') || 'none';
    rows.push(`| ${name} | ${s.title || 'none'} | ${ev} | ${va} | ${ta} |`);
  };
  for (const t of Banana.TYPES) line(code(t), { type: t });
  line('the page (`"@page"`)', { title: 'x', components: [] });
  return rows.join('\n');
}

// ---------- wires.md: every problem sentence and every refusal, read from the model's own code ----------
const MODEL_SRC = fs.readFileSync(path.join(kit.REPO, 'builder', 'inside', 'model.js'), 'utf8');
const readable = (s) => s.replace(/\$\{[^}]*\}/g, '...').replace(/\\'/g, "'").replace(/\.\.\.(\.\.\.)+/g, '...');
function problems() {
  const found = [];
  const re = /say\('(\w+)',\s*(?:\w+ \? )?(`(?:[^`\\]|\\.)*`|'(?:[^'\\]|\\.)*')(?:\s*:\s*(`(?:[^`\\]|\\.)*`|'(?:[^'\\]|\\.)*'))?/g;
  for (let m; (m = re.exec(MODEL_SRC));) for (const t of [m[2], m[3]]) if (t) found.push({ code: m[1], text: readable(t.slice(1, -1)) });
  return found;
}
function problemsBlock() {
  const FIX = require('./problem-fixes');
  const rows = ['| Code | The sentence (`...` is a name filled in) | How to fix it |', '|---|---|---|'];
  for (const p of problems()) rows.push(`| ${code(p.code)} | ${cell(p.text)} | ${cell(FIX[p.code] || '(not written yet)')} |`);
  return rows.join('\n');
}
function refusals() {
  const body = MODEL_SRC.slice(MODEL_SRC.indexOf('function canConnect('), MODEL_SRC.indexOf('function connect('));
  const seen = new Set();
  for (const m of body.matchAll(/'((?:[^'\\\n]|\\.)+)'|"((?:[^"\\\n]|\\.)+)"/g)) {
    const t = (m[1] || m[2]).replace(/\\'/g, "'");
    if (/^[A-Z].*\.$/.test(t)) seen.add(t);
  }
  return [...seen];
}
const refusalsBlock = () => refusals().map((t) => `- "${t}"`).join('\n');

function filtersBlock() {
  const { Banana } = require(path.join(kit.REPO, 'lib', 'export')).loadRuntime();
  return `All ${Banana.PIPES.length} filters: ${Banana.PIPES.map(code).join(', ')}.`;
}

// ---------- page-file.md: one part before and after compile (recipe 1) ----------
function examplePartBlock() {
  const p = require('./recipes/01-show-a-field.js')(kit);
  const before = p.components.find((c) => c.id === 'go');
  const after = Inside.compile(p).page.components.find((c) => c.id === 'go');
  const added = Object.fromEntries(Object.entries(after).filter(([k]) => !(k in before)));
  return ['The part as the script made it (outside fields and `inside`):', '', '```json', JSON.stringify(before, null, 2), '```', '', 'What `compile` added to it:', '', '```json', JSON.stringify(added, null, 2), '```'].join('\n');
}
const sampleBlock = (file) => ['```js', fs.readFileSync(path.join(__dirname, 'samples', file), 'utf8').trim(), '```'].join('\n');

// ---------- writing ----------
let changed = 0;
function write(file, text) {
  const full = path.join(REFS, file);
  const before = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  if (before === text) return;
  changed += 1;
  if (checkOnly) console.log(`would change: ${file}`);
  else { fs.mkdirSync(REFS, { recursive: true }); fs.writeFileSync(full, text); console.log(`wrote ${file}`); }
}
function block(file, name, text) {
  const full = path.join(REFS, file);
  if (!fs.existsSync(full)) { console.log(`skipped ${name}: ${file} is not there yet`); return; }
  const src = fs.readFileSync(full, 'utf8');
  const open = `<!-- made:${name} -->`; const close = `<!-- /made:${name} -->`;
  const a = src.indexOf(open); const b = src.indexOf(close);
  if (a < 0 || b < a) { console.error(`${file}: the markers ${open} ... ${close} are missing.`); process.exitCode = 1; return; }
  write(file, `${src.slice(0, a + open.length)}\n${text}\n${src.slice(b)}`);
}

if (require.main === module) {
  write('inside-components.md', componentsFile() + '\n');
  block('page-file.md', 'self-ports', selfPortsBlock());
  block('wires.md', 'problems', problemsBlock());
  block('wires.md', 'refusals', refusalsBlock());
  block('expressions.md', 'filters', filtersBlock());
  block('page-file.md', 'example-part', examplePartBlock());
  block('../SKILL.md', 'sample-kit', sampleBlock('build-with-kit.js'));
  block('tools.md', 'sample-model', sampleBlock('build-with-model.js'));
  if (checkOnly && changed) process.exitCode = 1;
  if (!changed) console.log('Everything is up to date.');
}
module.exports = { problems, refusals };
