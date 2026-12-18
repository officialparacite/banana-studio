#!/usr/bin/env node
// make.js: runs every chapter maker (factory/src/chNN.js) and rewrites factory/*.json.
//   node factory/src/make.js          every chapter
//   node factory/src/make.js 07 10    only these chapters
//   node factory/src/make.js --out=DIR   write into another folder (the test compares it with factory/)
// Each maker builds its presets with kit.js and the inside model, and checks every saved file with
// verify.js. Running it twice gives the same bytes. It stops with exit code 1 when a maker fails.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = __dirname;
const args = process.argv.slice(2);
const outArg = args.find((a) => a.startsWith('--out='));
const OUT = outArg ? path.resolve(outArg.slice(6)) : path.join(SRC, '..');
const only = args.filter((a) => !a.startsWith('--'));
fs.mkdirSync(OUT, { recursive: true });
const makers = fs.readdirSync(SRC).filter((f) => /^ch\d\d\.js$/.test(f)).sort().filter((f) => !only.length || only.includes(f.slice(2, 4)));
if (!makers.length) { console.error('No chapter maker to run.'); process.exit(1); }

let failed = 0;
for (const f of makers) {
  try {
    execFileSync(process.execPath, [path.join(SRC, f), OUT], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
    const n = fs.readdirSync(OUT).filter((p) => p.startsWith(`factory-${f.slice(2, 4)}-`) && p.endsWith('.json')).length;
    console.log(`ok  ${f}  ${n} presets`);
  } catch (e) {
    failed += 1;
    console.error(`FAILED  ${f}\n${String(e.stdout || '')}${String(e.stderr || e.message)}`);
  }
}
const total = fs.readdirSync(OUT).filter((p) => /^factory-\d\d-\d\d-.*\.json$/.test(p)).length;
console.log(`${total} presets in ${outArg ? OUT : 'factory/'}${failed ? `, ${failed} maker(s) failed` : ''}`);
process.exit(failed ? 1 : 0);
