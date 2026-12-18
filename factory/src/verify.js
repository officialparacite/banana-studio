// verify.js: the checks every Factory preset must pass, run on the file as it was saved.
//   const { verify } = require('./verify');   verify('factory/factory-07-02-value-in-the-address.json');
// One file passes when:
//   - Inside.problems(page) is empty, and compiling it again changes nothing
//   - the checker (lib/check.js, as check-page --strict) has no PROBLEM and no LOOK AT
//   - the file is factory-CC-NN-slug.json, the title starts "CC.NN · ", the group "Factory CC · "
//   - a page of its own sits at https://example.com/banana/<file>; a site page has host, match, designUrl,
//     and each of its parts has a place on the site or sits in a panel that has one
//   - the page has a description and a note; every part has a note; every component inside has one
//   - the intro card is there: a first line, then For, In, Out, When
//   - components inside don't sit on each other (260 apart in a row, or 140 apart between rows)
//   - the page is at most 30 cells wide; every pin has a name; every call is a full https:// address
//   - it is small: at most five parts besides the card (chapter 01, parts side by side: seven;
//     chapter 12, small whole tools: eight)
//   - no long dash in the file
// verify() throws with every line that is wrong, so a chapter maker fails loudly.
// The other names (verifyAll, recheck, finish) are the same checks in the shapes the makers call.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const kit = require('./kit');

const { Inside } = kit;
const { checkPage } = require(path.join(kit.REPO, 'lib', 'check.js'));
const EVENTS = ['onClick', 'onEnter', 'onChange', 'onSelect', 'onLoad', 'onTimer'];
const BEATS = ['For: ', 'In: ', 'Out: ', 'When: '];
const WIDE = 30;
const MAX_PARTS = { '01': 7, 12: 8, other: 5 };
const filled = (s) => typeof s === 'string' && !!s.trim();

// Every line that is wrong with this preset (an empty list when all is well), and some counts.
function look(name, text) {
  const bad = [];
  let page;
  try { page = JSON.parse(text); } catch (e) { return { bad: [`not valid JSON: ${e.message}`], parts: 0, own: 0, nodes: 0, check: '' }; }
  const parts = Array.isArray(page.components) ? page.components : [];

  for (const p of Inside.problems(page)) bad.push(`model: ${p.part}: ${p.text}`);
  if (`${JSON.stringify(Inside.compile(page).page, null, 2)}\n` !== text) bad.push('compiling the saved file again changes it');

  const report = checkPage(page, { root: kit.REPO });
  for (const m of report.errors) bad.push(`PROBLEM  ${m}`);
  for (const m of report.warnings) bad.push(`LOOK AT  ${m}`);
  const check = report.errors.length || report.warnings.length ? `${report.errors.length} problem(s), ${report.warnings.length} to look at` : 'ok';

  const m = /^factory-(\d\d)-(\d\d)-[a-z0-9]+(-[a-z0-9]+)*$/.exec(name);
  if (!m) bad.push('the file name is not factory-CC-NN-slug');
  else {
    if (!String(page.title).startsWith(`${m[1]}.${m[2]} · `)) bad.push(`the title "${page.title}" does not start with "${m[1]}.${m[2]} · "`);
    if (!String(page.group).startsWith(`Factory ${m[1]} · `)) bad.push(`the group "${page.group}" does not start with "Factory ${m[1]} · "`);
  }
  if (page.kind === 'site') {
    if (page.path) bad.push('a site page has no path');
    if (!/^https:\/\//.test(page.host || '') || !Array.isArray(page.match) || !page.match.length || !/^https:\/\//.test(page.designUrl || '')) bad.push('a site page needs host, match and designUrl');
    // On a site every part says where it goes, or sits in a panel or group box that does.
    const boxes = parts.filter((c) => c.type === 'panel' || c.type === 'groupbox');
    const boxed = (c) => boxes.some((b) => b !== c && c.x >= b.x && c.y >= b.y && c.x + c.w <= b.x + b.w && c.y + c.h <= b.y + b.h);
    for (const c of parts) if (!c.place && !boxed(c)) bad.push(`part "${c.id}" has no place on the site`);
  } else if (page.host !== 'https://example.com' || page.path !== `/banana/${name}`) bad.push('the page is not at https://example.com/banana/<file>');
  for (const k of ['description', 'note']) if (!filled(page[k])) bad.push(`the page has no ${k}`);

  const right = Math.max(0, ...parts.map((c) => c.x + c.w));
  if (right > WIDE) bad.push(`the page is ${right} cells wide (${WIDE} at most)`);
  const card = parts.find((c) => c.id === 'cardText');
  const lines = card && typeof card.text === 'string' ? card.text.split('\n') : [];
  if (!parts.some((c) => c.id === 'card' && c.type === 'panel') || lines.length !== 5 || !filled(lines[0]) || !BEATS.every((b, i) => lines[i + 1].startsWith(b) && filled(lines[i + 1].slice(b.length)))) {
    bad.push('the intro card is not a first line and then For, In, Out, When');
  }

  let nodes = 0;
  let logic = false;
  for (const [id, owner] of [...parts.map((c) => [c.id, c]), ['the page', page]]) {
    if (owner !== page && !filled(owner.note)) bad.push(`part "${id}" has no note`);
    if (owner.inside || EVENTS.some((ev) => Array.isArray(owner[ev]) && owner[ev].length)) logic = true;
    const g = owner.inside;
    if (!g) continue;
    nodes += (g.nodes || []).length;
    for (const n of g.nodes || []) {
      if (!n.props || !filled(n.props.note)) bad.push(`inside "${id}": ${n.id} (${n.kind}) has no note`);
      if (n.kind === 'request' && !/^https:\/\//.test(n.props && n.props.url)) bad.push(`inside "${id}": ${n.id} calls an address that does not start with https://`);
      for (const o of g.nodes) {
        if (o.id < n.id && Math.abs(o.x - n.x) < 260 && Math.abs(o.y - n.y) < 140) bad.push(`inside "${id}": ${o.id} and ${n.id} sit too close (260 across or 140 down apart)`);
      }
    }
    for (const pin of g.pins || []) if (!filled(pin.name)) bad.push(`inside "${id}": a pin has no name`);
  }
  if (/\u2014|\u2013/.test(text)) bad.push('a long dash in the file');
  const own = parts.filter((c) => c.id !== 'card' && c.id !== 'cardText').length;
  const most = (m && MAX_PARTS[m[1]]) || MAX_PARTS.other;
  if (own > most) bad.push(`${own} parts besides the card (at most ${most} in this chapter)`);
  return { bad, page, parts: parts.length, own, nodes, logic, check };
}

// opts.inside: false = this preset has no logic at all (chapter 01); true = it must have a component inside.
// opts.maxParts: at most this many parts besides the card.
function verify(file, opts = {}) {
  const name = path.basename(file, '.json');
  const r = look(name, fs.readFileSync(file, 'utf8'));
  if (opts.inside === false && r.logic) r.bad.push('a part has an inside or steps, and this chapter has none');
  if (opts.inside === true && !r.nodes) r.bad.push('no component inside any part, and this chapter is about the inside');
  if (opts.maxParts && r.own > opts.maxParts) r.bad.push(`${r.own} parts besides the card (at most ${opts.maxParts})`);
  if (r.bad.length) throw new Error(`${name}:\n  ${r.bad.join('\n  ')}`);
  return { name: `${name}.json`, title: r.page.title, parts: r.parts, own: r.own, nodes: r.nodes, check: r.check };
}

function verifyAll(dir, prefix, opts) {
  const files = fs.readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith('.json')).sort();
  if (!files.length) throw new Error(`No ${prefix}*.json in ${dir}.`);
  return files.map((f) => { const r = verify(path.join(dir, f), opts); return `ok  ${r.name}  (${r.parts} parts, ${r.nodes} inside)  ${r.check}`; });
}

// As verify(), with "parts" counting the parts besides the card.
function recheck(file, opts) {
  const r = verify(file, opts);
  return { name: r.name.replace(/\.json$/, ''), title: r.title, parts: r.own, nodes: r.nodes };
}

// Save one preset with the kit, check the saved file, and hand back the saved page.
function finish(p, dir) {
  const saved = kit.save(p, dir);
  const r = verify(saved.file);
  console.log(`ok  ${r.name}  (${r.parts} parts, ${r.nodes} inside)  ${r.check}`);
  return JSON.parse(fs.readFileSync(saved.file, 'utf8'));
}
// What a part's text comes to with these values (part ids and kept names), worked out by the runtime.
let runtime = null;
finish.shows = function shows(saved, id, values, want) {
  runtime = runtime || require(path.join(kit.REPO, 'lib', 'export.js')).loadRuntime().Banana;
  const c = saved.components.find((x) => x.id === id);
  if (!c || typeof c.text !== 'string') throw new Error(`shows(): no text on "${id}".`);
  const got = runtime._.fill(c.text, values);
  if (got !== want) throw new Error(`${saved.title}: "${id}" with ${JSON.stringify(values)} shows ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}.`);
  console.log(`    ${id} with ${JSON.stringify(values)} shows ${JSON.stringify(got)}`);
};

module.exports = { verify, verifyFile: verify, verifyAll, recheck, finish, look, MAX_PARTS };
