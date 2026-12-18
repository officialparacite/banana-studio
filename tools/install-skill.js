#!/usr/bin/env node
// Copies the Banana Studio skill to where an agent finds its skills.
//
//   node tools/install-skill.js                 into ~/.kiro/skills/banana-studio (Kiro)
//   node tools/install-skill.js --to <folder>   into <folder>/banana-studio (another agent's skills folder)
//
// It also notes where this project is (project-path.txt), so the agent can find the page
// files, the checker and the presets. Run it again after pulling a newer Banana Studio.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const from = path.join(ROOT, 'skill', 'banana-studio');
const args = process.argv.slice(2);
const at = args.indexOf('--to');
const base = at >= 0 && args[at + 1] ? path.resolve(args[at + 1]) : path.join(os.homedir(), '.kiro', 'skills');
const to = path.join(base, 'banana-studio');

if (!fs.existsSync(path.join(from, 'SKILL.md'))) {
  console.error(`The skill isn't at ${from}.`);
  process.exit(1);
}
fs.mkdirSync(base, { recursive: true });
fs.rmSync(to, { recursive: true, force: true }); // only its own folder
fs.cpSync(from, to, { recursive: true });
fs.writeFileSync(path.join(to, 'project-path.txt'), `${ROOT}\n`);
console.log(`Installed the Banana Studio skill into ${to}`);
console.log(`It points at this project: ${ROOT}`);
console.log('Start a new agent session to pick it up.');
