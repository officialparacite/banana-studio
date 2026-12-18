#!/usr/bin/env node
// Checks pages before anyone looks at them.
//
//   node tools/check-page.js pages/my-page.json      (or just: my-page)
//   node tools/check-page.js --all                    every page in pages/
//   node tools/check-page.js my-page --json           the same as JSON
//   node tools/check-page.js my-page --strict         warnings count as failures too
//
// It reports problems (an export would refuse the page), things to look at (parts that overlap,
// a {{name}} nothing provides, no Status bar, a missing note, a call that may change data with no
// "Are you sure?") and notes to pass on to the user (what it calls, which other sites it reaches).
// Exit code 1 when a page has problems.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { checkPage } = require('../lib/check');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
let files = args.filter((a) => !a.startsWith('--'));
if (flags.has('--all')) files = fs.readdirSync(path.join(ROOT, 'pages')).filter((f) => f.endsWith('.json') && !f.startsWith('.')).map((f) => path.join(ROOT, 'pages', f));
if (!files.length) {
  console.error('Which page? For example: node tools/check-page.js pages/my-page.json   (or --all)');
  process.exit(2);
}
const find = (name) => [name, path.join(ROOT, name), path.join(ROOT, 'pages', name), path.join(ROOT, 'pages', `${name}.json`)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());

let failed = false;
const all = [];
for (const name of files) {
  const file = find(name);
  let result;
  if (!file) result = { errors: [`There is no page file "${name}".`], warnings: [], notes: [] };
  else {
    try { result = checkPage(JSON.parse(fs.readFileSync(file, 'utf8')), { root: ROOT }); } catch (e) { result = { errors: [`Not valid JSON: ${e.message}`], warnings: [], notes: [] }; }
  }
  if (result.errors.length || (flags.has('--strict') && result.warnings.length)) failed = true;
  const shown = file && path.resolve(file).startsWith(ROOT + path.sep) ? path.relative(ROOT, file) : file || name;
  all.push({ page: shown, ...result });
}
if (flags.has('--json')) console.log(JSON.stringify(all, null, 2));
else {
  for (const r of all) {
    console.log(`${r.page}: ${r.errors.length ? `${r.errors.length} PROBLEM(S)` : r.warnings.length ? `ok, ${r.warnings.length} thing(s) to look at` : 'ok'}`);
    for (const m of r.errors) console.log(`  PROBLEM  ${m}`);
    for (const m of r.warnings) console.log(`  LOOK AT  ${m}`);
    for (const m of r.notes) console.log(`  NOTE     ${m}`);
  }
}
process.exit(failed ? 1 : 0);
