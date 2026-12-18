// Tests of tools/install-skill.js: it installs only where it is told to, and nowhere by default.
// Plain node, temp folders: node tests/skill-install.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = path.join(ROOT, 'tools', 'install-skill.js');
const SKILL = path.join(ROOT, 'skill', 'banana-studio');

let passed = 0;
let total = 0;
function yes(name, ok, note = '') {
  total += 1;
  if (ok) passed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !note ? '' : `  (${note})`}`);
}

// Every file under a folder, as sorted relative paths.
function listing(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath || e.path, e.name)))
    .sort();
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-skill-'));
const home = path.join(tmp, 'home');
const work = path.join(tmp, 'work');
fs.mkdirSync(home);
fs.mkdirSync(work);
// A made-up home and an empty working folder, so a wrong default would show up there.
const env = { ...process.env, HOME: home, USERPROFILE: home };
const run = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', cwd: work, env });

try {
  // no --to: nothing changes, the usage is printed
  const bare = run();
  yes('with no --to it ends well and prints how to use it', bare.status === 0 && /--to <skills folder of your agent>/.test(bare.stdout), `status ${bare.status}`);
  yes('with no --to it says nothing was changed', /Nothing was changed/.test(bare.stdout));
  yes('with no --to it writes nothing into the home folder', listing(home).length === 0 && fs.readdirSync(home).length === 0, fs.readdirSync(home).join(' '));
  yes('with no --to it writes nothing into the working folder', fs.readdirSync(work).length === 0, fs.readdirSync(work).join(' '));
  yes('the usage names no hidden folder of one agent', !/(^|[\s/~])\.[a-z]/m.test(bare.stdout.replace(/\.(txt|js|md)\b/g, '')), bare.stdout);

  // --to with no folder, and words it doesn't know
  const empty = run('--to');
  yes('--to with no folder fails and changes nothing', empty.status === 1 && fs.readdirSync(home).length === 0 && fs.readdirSync(work).length === 0, `status ${empty.status}`);
  const stray = run('somewhere');
  yes('a folder given without --to fails and changes nothing', stray.status === 1 && fs.readdirSync(work).length === 0 && fs.readdirSync(home).length === 0, `status ${stray.status}`);

  // --to <folder>
  const skills = path.join(tmp, 'agent', 'skills');
  const done = run('--to', skills);
  const to = path.join(skills, 'banana-studio');
  yes('--to <folder> ends well', done.status === 0, done.stderr);
  yes('the skill lands in <folder>/banana-studio', fs.existsSync(path.join(to, 'SKILL.md')));
  const want = [...listing(SKILL), 'project-path.txt'].sort();
  yes('every file of the skill is copied, plus project-path.txt', JSON.stringify(listing(to)) === JSON.stringify(want), listing(to).filter((f) => !want.includes(f)).join(' '));
  yes('the copies are the same as the source', listing(SKILL).every((f) => fs.readFileSync(path.join(SKILL, f)).equals(fs.readFileSync(path.join(to, f)))));
  yes('project-path.txt points at the project', fs.readFileSync(path.join(to, 'project-path.txt'), 'utf8') === `${ROOT}\n`);
  yes('it writes only under the folder it was given', fs.readdirSync(home).length === 0 && fs.readdirSync(work).length === 0 && JSON.stringify(fs.readdirSync(skills)) === '["banana-studio"]');

  // a second run replaces its own folder and leaves the neighbours alone
  fs.writeFileSync(path.join(to, 'old-file.md'), 'left from an older skill');
  fs.mkdirSync(path.join(skills, 'another-skill'));
  fs.writeFileSync(path.join(skills, 'another-skill', 'SKILL.md'), 'not ours');
  const again = run('--to', skills);
  yes('a second run takes out files the skill no longer has', again.status === 0 && !fs.existsSync(path.join(to, 'old-file.md')));
  yes('a second run leaves other skills in the folder alone', fs.readFileSync(path.join(skills, 'another-skill', 'SKILL.md'), 'utf8') === 'not ours');

  // a path relative to where it is run
  const rel = spawnSync(process.execPath, [TOOL, '--to', 'my-skills'], { encoding: 'utf8', cwd: work, env });
  yes('a relative --to is taken from where the command is run', rel.status === 0 && fs.existsSync(path.join(work, 'my-skills', 'banana-studio', 'SKILL.md')));

  // the skill's own source folder is refused
  const before = JSON.stringify(listing(SKILL));
  const self = run('--to', path.join(ROOT, 'skill'));
  yes('the skill\'s own source folder is refused and stays as it was', self.status === 1 && JSON.stringify(listing(SKILL)) === before, `status ${self.status}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`--- ${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
