#!/usr/bin/env node
// Copies the Banana Studio skill into the skills folder of your agent.
//
//   node tools/install-skill.js --to <skills folder of your agent>
//
// The skill lands in <that folder>/banana-studio. It also notes where this project is
// (project-path.txt), so the agent can find the page files, the checker and the presets.
// With no --to it changes nothing and prints how to use it: every agent keeps its skills
// in a folder of its own, so there is no folder to guess.
// Run it again after pulling a newer Banana Studio.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const from = path.join(ROOT, 'skill', 'banana-studio');

const USAGE = [
  'Copies the Banana Studio skill into the skills folder of your agent.',
  '',
  '  node tools/install-skill.js --to <skills folder of your agent>',
  '',
  'The skill is copied to <that folder>/banana-studio, with a project-path.txt that',
  'points at this project. Look up where your agent keeps its skills and give that folder.',
  'Nothing was changed.',
].join('\n');

function main(args) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE);
    return 0;
  }
  const at = args.indexOf('--to');
  const given = at >= 0 ? args[at + 1] : undefined;
  if (at < 0 || args.length !== 2) {
    console.log(USAGE);
    return at < 0 && !args.length ? 0 : 1;
  }
  if (!given || given.startsWith('--')) {
    console.error('--to needs a folder.\n');
    console.log(USAGE);
    return 1;
  }
  if (!fs.existsSync(path.join(from, 'SKILL.md'))) {
    console.error(`The skill isn't at ${from}. Nothing was changed.`);
    return 1;
  }
  const base = path.resolve(given);
  const to = path.join(base, 'banana-studio');
  const inside = (parent, child) => child === parent || child.startsWith(parent + path.sep);
  if (inside(from, to) || inside(to, from)) {
    console.error(`${base} holds the skill's own source. Give the skills folder of your agent. Nothing was changed.`);
    return 1;
  }
  fs.mkdirSync(base, { recursive: true });
  fs.rmSync(to, { recursive: true, force: true }); // only its own folder
  fs.cpSync(from, to, { recursive: true });
  fs.writeFileSync(path.join(to, 'project-path.txt'), `${ROOT}\n`);
  console.log(`Installed the Banana Studio skill into ${to}`);
  console.log(`It points at this project: ${ROOT}`);
  console.log('Start a new agent session to pick it up.');
  return 0;
}

process.exitCode = main(process.argv.slice(2));
