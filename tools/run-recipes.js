#!/usr/bin/env node
// Builds every recipe of tools/recipes/ with the kit, into a temp folder. kit.save compiles the
// page, stops on any problem of the model and on any PROBLEM or LOOK AT line of
// tools/check-page.js --strict.
//
//   node tools/run-recipes.js            build and check them all; exit 1 when one fails
//   node tools/run-recipes.js --write    also write references/recipes.md from the files
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { kit } = require('./example-page');

const DIR = path.join(__dirname, 'recipes');
const files = fs.readdirSync(DIR).filter((f) => /^\d\d-.*\.js$/.test(f)).sort();

function runAll() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-recipes-'));
  const results = [];
  for (const f of files) {
    const src = fs.readFileSync(path.join(DIR, f), 'utf8');
    const r = { file: f, title: (/^\/\/ (.+)/.exec(src) || [])[1] || f, src, ok: false };
    try {
      const page = require(path.join(DIR, f))(kit);
      const saved = kit.save(page, out);
      const made = JSON.parse(fs.readFileSync(saved.file, 'utf8'));
      const beats = (made.components.find((c) => c.id === 'cardText') || { text: '' }).text.split('\n').filter((l) => /^(For|In|Out|When): /.test(l));
      const nodes = [made, ...made.components].reduce((n, o) => n + ((o.inside && o.inside.nodes.length) || 0), 0);
      Object.assign(r, { ok: beats.length === 4 && nodes > 0, beats, nodes, check: saved.check, error: beats.length === 4 ? (nodes ? '' : 'no inside components') : 'the card lacks one of For / In / Out / When' });
    } catch (e) { r.error = e.message; }
    results.push(r);
  }
  fs.rmSync(out, { recursive: true, force: true });
  return results;
}

if (require.main === module) {
  const results = runAll();
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.file}${r.ok ? `  (${r.nodes} components; ${r.check.split('\n')[0].replace(/^.*: /, '')})` : `\n     ${r.error}`}`);
  console.log(`${results.filter((r) => r.ok).length} of ${results.length} recipes built and passed the checker.`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
  else if (process.argv.includes('--write')) {
    const head = fs.readFileSync(path.join(__dirname, 'recipes-head.md'), 'utf8');
    const body = results.map((r, i) => [`## ${i + 1}. ${r.title}`, '', ...r.beats.map((b) => `- **${b.replace(/: .*/, '')}**${b.replace(/^\w+/, '')}`), '', '```js', r.src.split('\n').slice(1).join('\n').trim(), '```', ''].join('\n')).join('\n');
    fs.writeFileSync(path.join(__dirname, '..', 'skill', 'banana-studio', 'references', 'recipes.md'), `${head.trim()}\n\n${body}`);
    console.log('wrote references/recipes.md');
  }
}
module.exports = { runAll };
