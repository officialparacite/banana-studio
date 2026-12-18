// The Factory presets (factory/): many small pages in chapters, one idea each. In Node, no
// browser and no internet:
//   node tests/factory.test.mjs
// BANANA_FACTORY_DIR points the checks at another folder of presets (used to see a check fail).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIR = process.env.BANANA_FACTORY_DIR ? path.resolve(process.env.BANANA_FACTORY_DIR) : path.join(ROOT, 'factory');
const SRC = path.join(ROOT, 'factory', 'src');
const Inside = require(path.join(ROOT, 'builder/inside/model.js'));
const { Banana } = require(path.join(ROOT, 'lib/export.js')).loadRuntime();
const { look, MAX_PARTS } = require(path.join(SRC, 'verify.js'));

let fails = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
};
const yes = (name, cond, detail) => eq(name + (detail ? ` (${detail})` : ''), !!cond, true);

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
const texts = files.map((f) => fs.readFileSync(path.join(DIR, f), 'utf8'));
const pages = texts.map((t) => { try { return JSON.parse(t); } catch (e) { return { components: [] }; } });
const partsOf = (p) => (Array.isArray(p.components) ? p.components : []);
const graphsOf = (p) => [p, ...partsOf(p)].map((o) => o.inside).filter(Boolean);
const kindsOf = (p) => graphsOf(p).flatMap((g) => (g.nodes || []).map((n) => n.kind));
const chapterOf = (f) => f.slice(8, 10);
const chapters = [...new Set(files.map(chapterOf))];

// ---------- every preset passes verify (factory/src/verify.js) ----------
// The model has no problems, compiling again changes nothing, the checker has nothing to say,
// every part and component has a note, components don't sit on each other, 30 cells wide at most.
const looked = files.map((f, i) => look(f.slice(0, -5), texts[i]));
yes(`there are presets: ${files.length} in ${chapters.length} chapters`, files.length >= 40 && chapters.length >= 8, `${files.length} files`);
eq('every preset passes verify', looked.flatMap((r, i) => r.bad.map((b) => `${files[i]}: ${b}`)), []);
eq('chapter 01 is about looks: no part in it has an inside or steps', files.filter((f, i) => chapterOf(f) === '01' && looked[i].logic), []);
eq('...and every later preset has a component inside', files.filter((f, i) => chapterOf(f) !== '01' && !looked[i].nodes), []);
eq('a preset is small: at most five parts besides the intro card (chapter 01: seven, chapter 12: eight)', [MAX_PARTS, files.filter((f, i) => looked[i].own > (MAX_PARTS[chapterOf(f)] || MAX_PARTS.other))], [{ '01': 7, 12: 8, other: 5 }, []]);

// ---------- names, titles, groups ----------
const NAME = /^factory-(\d\d)-(\d\d)-[a-z0-9]+(-[a-z0-9]+)*\.json$/;
eq('files are named factory-CC-NN-slug.json (short enough for a page name)', files.filter((f) => !NAME.test(f) || f.length - 5 > 63), []);
eq('titles start "CC.NN · " and groups "Factory CC · ", with the file\'s own numbers', files.filter((f, i) => {
  const m = NAME.exec(f) || [];
  return !String(pages[i].title).startsWith(`${m[1]}.${m[2]} · `) || !String(pages[i].group).startsWith(`Factory ${m[1]} · `) || !/ · \S/.test(String(pages[i].group).slice(8));
}), []);
eq('a chapter has one group name, and no two chapters share one', [
  chapters.filter((c) => new Set(pages.filter((p, i) => chapterOf(files[i]) === c).map((p) => p.group)).size !== 1),
  new Set(pages.map((p) => p.group)).size,
], [[], chapters.length]);
eq('the numbers in a chapter run 01, 02, ... with none left out', chapters.filter((c) => files.filter((f) => chapterOf(f) === c).some((f, i) => f.slice(11, 13) !== String(i + 1).padStart(2, '0'))), []);
eq('no two presets share a title', pages.map((p) => p.title).filter((t, i, all) => all.indexOf(t) !== i), []);
eq('a group name fits the Pages list (40 letters at most)', pages.filter((p) => String(p.group).length > 40).map((p) => p.group), []);

// ---------- the intro card ----------
// A panel "card" holding the label "cardText": one line that says what it is, then four lines.
const BEATS = ['For: ', 'In: ', 'Out: ', 'When: '];
const cardWrong = (p) => {
  const all = partsOf(p);
  const card = all.find((c) => c.id === 'card');
  const words = all.find((c) => c.id === 'cardText');
  if (!card || card.type !== 'panel') return 'no panel "card"';
  if (!words || words.type !== 'label' || typeof words.text !== 'string') return 'no label "cardText"';
  if (all.indexOf(card) !== 0) return 'the card is not the first part';
  const lines = words.text.split('\n');
  if (lines.length !== 5 || !lines[0].trim()) return `${lines.length} lines, not a first line and four more`;
  const off = BEATS.find((b, i) => !lines[i + 1].startsWith(b) || lines[i + 1].length < b.length + 8);
  return off ? `no "${off.trim()}" line` : '';
};
eq('every preset starts with the intro card: what it is, then For, In, Out, When', files.map((f, i) => [f, cardWrong(pages[i])]).filter((r) => r[1]).map((r) => r.join(': ')), []);

// ---------- what the presets cover ----------
// Every part type and every component kind of the catalog is shown by at least one preset, or
// it is on one of these two lists with its reason. A kind on a list that a preset now shows
// fails too, so the lists only get shorter.
const NOT_SHOWN = {
  // Can't be shown well by a small preset.
  raw: 'Old steps: holds steps of a page written before the inside. No new page has one.',
};
const NOT_YET = {
  // A preset could show these and none does yet. Each one is a preset still to write.
  addrow: 'Add a row: chapter 08 (lists and tables) fills tables from a whole list.',
  stop: 'Stop: chapter 05 (yes or no) ends its branches without it.',
  sound: 'Play a sound: chapter 09 (doing things) has no preset for it.',
  tab: 'Tab title: chapter 09 (doing things) has no preset for it.',
  fill: 'Type into the site: chapter 11 reads and marks the site and does not type into it.',
  press: 'Press on the site: chapter 11 does not press the site\'s own buttons.',
  waitfor: 'Wait until it shows: chapter 11 uses pages whose parts are there from the start.',
  file: 'The file picker (a part type): chapter 01 has no preset for it.',
};
const usedKinds = new Set(pages.flatMap(kindsOf));
const usedTypes = new Set(pages.flatMap((p) => partsOf(p).map((c) => c.type)));
const allKinds = Object.keys(Inside.catalog.kinds);
const excused = { ...NOT_SHOWN, ...NOT_YET };
const unusedKinds = allKinds.filter((k) => !usedKinds.has(k));
const unusedTypes = Banana.TYPES.filter((t) => !usedTypes.has(t));
console.log(`      component kinds no preset uses: ${unusedKinds.join(', ') || 'none'}`);
console.log(`      part types no preset uses: ${unusedTypes.join(', ') || 'none'}`);
eq('every component kind of the catalog is used inside a preset, or is on the list with a reason', unusedKinds.filter((k) => !excused[k]), []);
eq('every part type is used by a preset, or is on the list with a reason', unusedTypes.filter((t) => !excused[t]), []);
eq('...and nothing on the list is used, or is no longer a kind or a part type', Object.keys(excused).filter((k) => usedKinds.has(k) || usedTypes.has(k) || !(allKinds.includes(k) || Banana.TYPES.includes(k))), []);

// ---------- the sites they call ----------
// Public sites that need no key and no sign-in, each tried by tools/try-endpoints.js or by the
// preset's writer. A new site has to be added here on purpose.
const HOSTS = [
  'example.com', // where a page of its own lives
  '127.0.0.1', // the practice site
  'jsonplaceholder.typicode.com', 'dummyjson.com', 'httpbin.org',
  'api.open-meteo.com', 'geocoding-api.open-meteo.com',
  'en.wikipedia.org', // calls, and parts on its pages
  'thumb.wikimedia.org', // the picture a Wikipedia summary points at
  'dog.ceo', 'api.frankfurter.dev', 'pokeapi.co', 'hacker-news.firebaseio.com',
  'news.ycombinator.com', // parts on its pages
];
const hostsOf = (p, text) => {
  const found = [...text.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)].map((m) => m[1].toLowerCase());
  let asked = [];
  try { asked = Banana.requestHosts(p).hosts; } catch (e) { asked = ['(could not be read)']; }
  return [...new Set([...found, ...asked])];
};
eq('presets reach only the sites on the list', files.flatMap((f, i) => hostsOf(pages[i], texts[i]).filter((h) => !HOSTS.includes(h)).map((h) => `${f}: ${h}`)), []);
eq('...by full https:// addresses, never "any site"', files.filter((f, i) => /http:\/\/(?!127\.0\.0\.1)/.test(texts[i]) || (() => { try { return Banana.requestHosts(pages[i]).wildcard; } catch (e) { return true; } })()), []);

// ---------- words ----------
// Words that must not be in a public file. Written in pieces, so this file has none of them.
const WORDS = [['ama', 'zon'], ['am', 'zn'], ['mid', 'way'], ['phone', 'tool'], ['an', 'des'], ['at', 'oz'], ['a2', 'z'], ['aja', 'ssy'], ['sriv', 'atka'], ['nid', 'san'],
  ['isen', 'gard'], ['bra', 'zil'], ['cr', 'ux'], ['builder', 'hub'], ['w\\.', 'corp'], ['\\.corp', '\\.']].map((w) => w.join(''));
const PRIVATE = new RegExp(WORDS.join('|'), 'i');
const LONG_DASH = new RegExp(`[${String.fromCharCode(0x2014)}${String.fromCharCode(0x2013)}]`);
const srcFiles = fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort();
const srcTexts = srcFiles.map((f) => fs.readFileSync(path.join(SRC, f), 'utf8'));
const hit = (re) => [...files.filter((f, i) => re.test(texts[i])), ...srcFiles.filter((f, i) => re.test(srcTexts[i])).map((f) => `src/${f}`)];
eq('no preset and no maker has a word that must stay out of a public file', hit(PRIVATE), []);
eq('...or a long dash', hit(LONG_DASH), []);
eq('...or a path on the machine that made it', hit(/\/Users\/|\/home\/|\.local\/state|homedir/), []);

// ---------- the makers ----------
// factory/*.json is what node factory/src/make.js writes: nobody edits a preset by hand.
if (DIR === path.join(ROOT, 'factory')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-factory-'));
  let said = '';
  try { said = execFileSync(process.execPath, [path.join(SRC, 'make.js'), `--out=${tmp}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { said = `${e.stdout || ''}${e.stderr || e.message}`; }
  const made = fs.readdirSync(tmp).filter((f) => f.endsWith('.json')).sort();
  eq('the makers write exactly the files in factory/, byte for byte', [made.filter((f) => !files.includes(f)), files.filter((f) => !made.includes(f) || fs.readFileSync(path.join(tmp, f), 'utf8') !== texts[files.indexOf(f)])], [[], []]);
  yes('...and every chapter has a maker that ran', chapters.every((c) => said.includes(`ok  ch${c}.js`)) && !/FAILED/.test(said), said.split('\n').filter((l) => /FAILED/.test(l)).join(' | '));
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${total - fails} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
