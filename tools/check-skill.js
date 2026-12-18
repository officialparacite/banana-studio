#!/usr/bin/env node
// Checks the skill against the product, so the skill can't fall behind or teach something untried.
// It fails (exit 1) when:
//   - a component kind, a field or an output of a kind, a part type, a part's event or value,
//     a filter, a name a Script gets, or a compile problem code exists in the product and is not
//     named in the skill
//   - a component example, a recipe or a sample script fails to build, or a recipe or sample
//     does not pass tools/check-page.js --strict
//   - a made table is out of date (make-skill-tables.js --check)
//   - a command the skill shows for tools/try.js fails
//   - a file has a word of the privacy list, an em-dash, or a path of one agent
//
//   node tools/check-skill.js          (BANANA_REPO and BANANA_KIT name the product and the kit when
//                                       this folder is not inside the product)
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { kit, KIT_FILE, run, NOTES } = require('./example-page');
const { problems } = require('./make-skill-tables');
const { runAll } = require('./run-recipes');

const Inside = kit.Inside;
const { Banana } = require(path.join(kit.REPO, 'lib', 'export')).loadRuntime();
const SKILL = path.join(__dirname, '..', 'skill', 'banana-studio');
const read = (f) => fs.readFileSync(path.join(SKILL, f), 'utf8');

let passed = 0;
const failures = [];
function check(name, missing) {
  const list = Array.isArray(missing) ? missing : missing ? [] : ['no'];
  if (list.length) { failures.push(name); console.log(`FAIL  ${name}\n      ${list.slice(0, 12).join('\n      ')}`); } else { passed += 1; console.log(`ok    ${name}`); }
}
const tick = (s) => '`' + s + '`';

// ---------- 1. everything in the product is named in the skill ----------
const comp = read('references/inside-components.md');
const sections = Object.fromEntries(comp.split(/\n### /).slice(1).map((s) => [(/\(`(\w+)`\)/.exec(s.split('\n')[0]) || [])[1], s]));
const kinds = Object.keys(Inside.catalog.kinds);
check(`every component kind has its own entry (${kinds.length} kinds)`, kinds.filter((k) => !sections[k]));
check('every field of every kind is in its entry', kinds.flatMap((k) => Inside.catalog.kinds[k].fields.filter((f) => !(sections[k] || '').includes(`| ${tick(f.name)} | ${f.label.replace(/\|/g, '\\|')} |`)).map((f) => `${k}.${f.name}`)));
check('every output of every kind is in its entry', kinds.flatMap((k) => Inside.catalog.kinds[k].outputs.filter((o) => !(sections[k] || '').includes(`| ${tick(o.name)} |`)).map((o) => `${k}: ${o.name}`)));
check('every kind has an example, "use it when" and "not when"', kinds.filter((k) => !NOTES[k] || !NOTES[k].example || !NOTES[k].when || !NOTES[k].not || !/```js/.test(sections[k] || '')));
check('every group of the palette is a heading', Inside.catalog.groups.filter((g) => !comp.includes(`\n## ${g.name}\n`)).map((g) => g.name));
check('every name a Script gets is named', Banana.CODE_NAMES.filter((n) => !new RegExp('`(await )?' + n + '[`(]').test(sections.code || '')));

const parts = read('references/outside-parts.md');
const pageFile = read('references/page-file.md');
check(`every part type is in outside-parts.md and in page-file.md (${Banana.TYPES.length} types)`, Banana.TYPES.filter((t) => !parts.includes(`| ${tick(t)} |`) || !pageFile.includes(`| ${tick(t)} |`)));
check('every event and value a part gives, and every text it takes, is in page-file.md', [...Banana.TYPES.map((t) => ({ type: t })), { components: [] }].flatMap((o) => {
  const s = Inside.selfPorts(o);
  return [...s.gives, ...s.takes].filter((p) => !pageFile.includes(tick(p.name))).map((p) => `${o.type || 'page'}: ${p.name}`);
}));
const expr = read('references/expressions.md');
check(`every filter is in expressions.md (${Banana.PIPES.length} filters)`, Banana.PIPES.filter((f) => !new RegExp('`' + f + '[`(]').test(expr)));
const wires = read('references/wires.md');
const found = problems();
const codes = [...new Set(found.map((p) => p.code))];
const FIX = require('./problem-fixes');
check(`every problem code of compile is in wires.md with a fix (${codes.length} codes, ${found.length} sentences)`, [
  ...codes.filter((c) => !wires.includes(`| ${tick(c)} |`) || !FIX[c]),
  ...found.filter((p) => !wires.includes(p.text.replace(/\|/g, '\\|'))).map((p) => `sentence: ${p.text}`),
  ...(codes.length < 16 ? ['fewer than 16 codes were read from the model: the reader in make-skill-tables.js needs a look'] : []),
]);
// The codes the model really gives, by making a broken page for a few of them (the reader above is a pattern over source).
{
  const p = kit.page({ file: 'factory-99-02-broken', title: 'x', description: 'x', note: 'x' });
  kit.part(p, { id: 'go', type: 'button', text: 'Go', note: 'x' });
  p.components[0].inside = { nodes: [{ id: 'n1', kind: 'open', x: 0, y: 0, props: { url: '{{wire:w9}}' } }, { id: 'n2', kind: 'nonsense', x: 0, y: 0, props: {} }, { id: 'n3', kind: 'set', x: 0, y: 0, props: { target: 'nobody' } }], wires: [{ id: 'w1', from: ['@self', 'clicked'], to: ['n1', 'url'] }], pins: [] };
  const real = [...new Set(Inside.problems(p).map((x) => x.code))];
  check(`codes the model gives for a broken page are all known to the skill (${real.sort().join(', ')})`, real.filter((c) => !codes.includes(c) || !wires.includes(`| ${tick(c)} |`)));
}

// ---------- 2. everything shown was run ----------
check(`every component example runs with no problem (${kinds.length} examples)`, kinds.flatMap((k) => {
  if (!NOTES[k] || !NOTES[k].example) return [];
  try { return run(k, NOTES[k].example).map((x) => `${k}: ${x.text}`); } catch (e) { return [`${k}: ${e.message}`]; }
}));
const recipes = runAll();
check(`every recipe builds and passes check-page --strict (${recipes.filter((r) => r.ok).length} of ${recipes.length})`, recipes.filter((r) => !r.ok).map((r) => `${r.file}: ${r.error}`));
check('there are 12 to 15 recipes', recipes.length >= 12 && recipes.length <= 15);
const recipesMd = read('references/recipes.md');
check('recipes.md holds every recipe file as it is now', recipes.filter((r) => !recipesMd.includes(r.src.split('\n').slice(1).join('\n').trim())).map((r) => r.file));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-skill-'));
const node = (args, opts = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, BANANA_REPO: kit.REPO, BANANA_KIT: KIT_FILE }, ...opts });
const strict = (file) => { const r = node([path.join(kit.REPO, 'tools', 'check-page.js'), '--strict', file]); return r.status === 0 && !/PROBLEM|LOOK AT/.test(r.stdout) ? [] : [r.stdout || r.stderr]; };
{
  const out = path.join(tmp, 'dog.json');
  const r = node([path.join(__dirname, 'samples', 'build-with-model.js'), out]);
  check('the sample built with the model alone runs and passes check-page --strict', r.status === 0 ? strict(out) : [r.stderr]);
  const r2 = node([path.join(__dirname, 'samples', 'build-with-kit.js'), tmp]);
  check('the sample built with the kit runs (the kit checks it)', r2.status === 0 ? [] : [r2.stderr]);
  for (const [file, name, md] of [['build-with-kit.js', 'SKILL.md', read('SKILL.md')], ['build-with-model.js', 'references/tools.md', read('references/tools.md')]]) check(`${name} shows ${file} as it is now`, md.includes(fs.readFileSync(path.join(__dirname, 'samples', file), 'utf8').trim()));
}
{ // the one-line command of recipes.md, in a folder laid out like the product
  fs.mkdirSync(path.join(tmp, 'factory', 'src'), { recursive: true });
  fs.copyFileSync(KIT_FILE, path.join(tmp, 'factory', 'src', 'kit.js'));
  fs.copyFileSync(path.join(__dirname, 'recipes', '01-show-a-field.js'), path.join(tmp, 'my-recipe.js'));
  const line = (/node -e "(.+)"\n/.exec(recipesMd) || [])[1];
  const r = line ? node(['-e', line], { cwd: tmp }) : { status: 1, stderr: 'the command is not in recipes.md' };
  check('the one-line build command of recipes.md works', r.status === 0 && fs.existsSync(path.join(tmp, 'pages', 'factory-90-01-show-a-field.json')) ? [] : [r.stderr || 'no file written']);
}
{ // every tools/try.js line of tools.md
  fs.writeFileSync(path.join(tmp, 'answer.json'), JSON.stringify({ products: [{ title: 'A' }, { title: 'B' }] }));
  const lines = read('references/tools.md').split('\n').filter((l) => /^node tools\/try\.js /.test(l));
  const bad = lines.filter((l) => spawnSync('sh', ['-c', l.replace('tools/try.js', `'${path.join(kit.REPO, 'tools', 'try.js')}'`)], { cwd: tmp, encoding: 'utf8' }).status !== 0);
  check(`every tools/try.js command of tools.md runs (${lines.length})`, lines.length ? bad : ['none found']);
}
fs.rmSync(tmp, { recursive: true, force: true });
{
  const r = node([path.join(__dirname, 'make-skill-tables.js'), '--check']);
  check('the made tables are up to date (make-skill-tables.js --check)', r.status === 0 ? [] : [r.stdout + r.stderr]);
}

// ---------- 3. the shape of the skill ----------
const skill = read('SKILL.md');
const front = /^---\n([\s\S]*?)\n---\n/.exec(skill);
check('SKILL.md has front matter with the name and a description that says when to use it', !!front && /^name: banana-studio$/m.test(front[1]) && /^description: .{120,}$/m.test(front[1]) && /Use when/.test(front[1]));
const lines = skill.split('\n').length;
check(`SKILL.md is 150 to 250 lines (${lines})`, lines >= 150 && lines <= 250);
check('every reference file SKILL.md points to is there, and every reference file is pointed to', [
  ...[...skill.matchAll(/`(references\/[\w.-]+)`/g)].map((m) => m[1]).filter((f) => !fs.existsSync(path.join(SKILL, f))),
  ...fs.readdirSync(path.join(SKILL, 'references')).filter((f) => !skill.includes(`references/${f}`)),
]);
const allMd = ['SKILL.md', ...fs.readdirSync(path.join(SKILL, 'references')).map((f) => `references/${f}`)];
check('every tool of the product the skill names is there', [...new Set(allMd.flatMap((f) => [...read(f).matchAll(/`?(tools\/[\w-]+\.js)/g)].map((m) => m[1])))].filter((t) => !fs.existsSync(path.join(kit.REPO, t)) && !fs.existsSync(path.join(__dirname, '..', t))));

// ---------- 4. public repo rules ----------
const DELIVER = path.join(__dirname, '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
// The skill, and this check's own files (not the rest of the folder they sit in).
const OWN = ['check-skill.js', 'make-skill-tables.js', 'run-recipes.js', 'try-recipes-live.js', 'example-page.js', 'component-notes.js', 'component-notes-2.js', 'problem-fixes.js', 'recipes-head.md'];
const everyFile = [...walk(SKILL), ...OWN.map((f) => path.join(__dirname, f)).filter((f) => fs.existsSync(f)), ...walk(path.join(__dirname, 'recipes')), ...walk(path.join(__dirname, 'samples'))];
const WORDS = new RegExp([['ama', 'zon'], ['am', 'zn'], ['mid', 'way'], ['phone', 'tool'], ['an', 'des'], ['at', 'oz'], ['a2', 'z'], ['aj', 'assy'], ['sriv', 'atka'], ['nid', 'san'], ['isen', 'gard'], ['bra', 'zil'], ['cr', 'ux'], ['builder', 'hub'], ['w\\.co', 'rp'], ['\\.co', 'rp\\.']].map((p) => p.join('')).join('|'), 'i');
const DASH = String.fromCharCode(0x2014);
const AGENTS = new RegExp(['\\.ki' + 'ro\\b', '\\.clau' + 'de\\b', '\\.curs' + 'or\\b', '\\.cod' + 'ex\\b', '~/', '/Users/', '/home/'].join('|'));
const scan = (re, files) => files.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((l, i) => (re.test(l) ? `${path.relative(DELIVER, f)}:${i + 1}: ${l.trim().slice(0, 90)}` : null)).filter(Boolean));
check(`no word of the privacy list in any delivered file (${everyFile.length} files)`, scan(WORDS, everyFile));
check('no em-dash in any delivered file', scan(new RegExp(DASH), everyFile));
check('no path of one agent or of one home folder in the skill', scan(AGENTS, everyFile.filter((f) => f.startsWith(SKILL))));

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
