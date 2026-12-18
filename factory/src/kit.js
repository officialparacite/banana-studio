// kit.js: build one Factory preset with the inside model, check it, save it.
//
//   const kit = require('./kit');
//   const p = kit.page({ file: 'factory-07-02-value-in-the-address', title: '07.02 · A value in the address',
//     chapter: 7, group: 'Factory 07 · Calls', description: '...', note: '...' });
//   kit.card(p, { for: '...', in: '...', out: '...', when: '...' });       // the intro card, always on top
//   kit.part(p, { id: 'pick', type: 'dropdown', note: '...', x: 1, y: 0, w: 5, h: 1 });  // y counts from under the card
//   kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
//     const call = add('request', { url: 'https://...', note: '...' }, 320, 80);  // every node needs props.note
//     wire([SELF, 'clicked'], [call, 'run']);                                        // events first, then values
//   });
//   kit.save(p, dir);   // compiles, fails loudly on any model problem or check-page --strict line, writes <file>.json
//
// - page(): a page of its own on https://example.com at /banana/<file>. For parts on an existing site give
//   site: { host, match: [...], designUrl }. width (cells, default 30) is how wide the card and the page are.
// - card(): a panel ("What this shows") holding a label in four beats: For, In, Out, When. Its height follows
//   the text. Parts added before or after it are moved below it, so they never overlap. Options: title (the
//   card's first line), place (site pages: where the panel sits, default fixed bottom right), status: true
//   (puts the page's Status bar inside the card: site pages need one when they have a panel and steps).
// - part(): adds an outside part. Throws without id, type or note. Its y is counted from under the card.
// - inside(): build gets add(kind, props, x, y), wire(from, to, opts), pin(node, field, name), SELF ("@self").
//   ownerId is a part's id, or kit.PAGE for the page's own inside (opened, timer).
// - The model and checker come from the repo this file sits in (../../builder, ../../lib), else from
//   the folder named in BANANA_REPO.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const REPO = [path.join(__dirname, '..', '..'), process.env.BANANA_REPO]
  .find((d) => d && fs.existsSync(path.join(d, 'builder', 'inside', 'model.js')) && fs.existsSync(path.join(d, 'tools', 'check-page.js')));
if (!REPO) throw new Error('kit.js: no Banana Studio repo found (set BANANA_REPO).');
const Inside = require(path.join(REPO, 'builder', 'inside', 'model.js'));

const CARD_LOOK = { background: '#fffbe6', border: '#f1df9c', borderWidth: 1, radius: 8, color: '#5c4a00' };
const FILE_RE = /^factory-\d\d-\d\d-[a-z0-9]+(-[a-z0-9]+)*$/;
const state = new WeakMap(); // per page: { file, width, top } (kept out of the page file)

function page({ file, title, chapter, group, description, note, width = 30, site, theme = 'light' }) {
  if (!FILE_RE.test(String(file))) throw new Error(`page(): file "${file}" must look like factory-07-02-a-slug.`);
  for (const [k, v] of Object.entries({ title, description, note })) if (typeof v !== 'string' || !v.trim()) throw new Error(`page(): "${k}" is missing.`);
  const cc = String(chapter == null ? file.slice(8, 10) : chapter).padStart(2, '0');
  const p = { title, description, note, group: group || `Factory ${cc}` };
  if (site) Object.assign(p, { kind: 'site', host: site.host, match: site.match, designUrl: site.designUrl });
  else Object.assign(p, { host: 'https://example.com', path: `/banana/${file}` });
  Object.assign(p, { theme, grid: 24, version: '0.0.0', components: [] });
  state.set(p, { file, width, top: 0 });
  return p;
}

function st(p) {
  const s = state.get(p);
  if (!s) throw new Error('Make the page with kit.page() first.');
  return s;
}

// How many rows a label of w cells needs for these lines (about 2.8 letters per cell, to be safe).
const rowsFor = (lines, w) => lines.reduce((n, line) => n + Math.max(1, Math.ceil(line.length / (w * 2.8))), 0);

function card(p, { for: forWhat, in: goesIn, out: comesOut, when, title, place, status = false }) {
  const s = st(p);
  if (s.card) throw new Error('card(): this page already has a card.');
  for (const [k, v] of Object.entries({ for: forWhat, in: goesIn, out: comesOut, when })) if (typeof v !== 'string' || !v.trim()) throw new Error(`card(): "${k}" is missing.`);
  const w = p.kind === 'site' ? Math.min(s.width, 18) : s.width;
  const lines = [...(title ? [title] : []), `For: ${forWhat}`, `In: ${goesIn}`, `Out: ${comesOut}`, `When: ${when}`];
  const textH = rowsFor(lines, w - 2);
  const statusH = status ? 3 : 0;
  const h = 2 + textH + 1 + (status ? statusH + 1 : 0);
  const panel = { id: 'card', type: 'panel', title: 'What this shows', note: 'The intro card: what this preset is for, what goes in, what comes out, and when to use it.', x: 0, y: 0, w, h };
  if (p.kind === 'site') panel.place = place || { mode: 'fixed', right: 20, bottom: 20 };
  const label = { id: 'cardText', type: 'label', text: lines.join('\n').replace(/\{\{/g, '\\{{'), look: CARD_LOOK, note: 'The four beats of the intro card. Read it first.', x: 1, y: 2, w: w - 2, h: textH };
  const added = [panel, label];
  if (status) added.push({ id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call, each status line and any error.', x: 1, y: 2 + textH + 1, w: w - 2, h: statusH });
  // Everything already on the page moves below the card.
  for (const c of p.components) c.y += h + 1;
  s.top = h + 1;
  s.card = true;
  p.components.unshift(...added);
  return panel;
}

function part(p, c) {
  const s = st(p);
  if (!c || !c.id || !c.type) throw new Error('part(): give it an id and a type.');
  if (typeof c.note !== 'string' || !c.note.trim()) throw new Error(`part(): "${c.id}" needs a note (one sentence on what it is for).`);
  if (p.components.some((o) => o.id === c.id)) throw new Error(`part(): the id "${c.id}" is taken.`);
  const added = { h: 1, x: 0, y: 0, ...c };
  added.y += s.top;
  p.components.push(added);
  return added;
}

function inside(p, ownerId, build) {
  st(p);
  const owner = ownerId === Inside.PAGE ? p : p.components.find((c) => c.id === ownerId);
  if (!owner) throw new Error(`inside(): no part "${ownerId}".`);
  let g = Inside.insideOf(owner);
  const add = (kind, props, x, y) => {
    if (!props || typeof props.note !== 'string' || !props.note.trim()) throw new Error(`inside(${ownerId}): a ${kind} node needs props.note.`);
    g = Inside.addNode(g, kind, { props, x, y });
    return g.nodes[g.nodes.length - 1].id;
  };
  const wire = (from, to, opts = {}) => { g = Inside.connect(g, from, to, { owner, ...opts }); };
  const pin = (node, field, name) => { g = Inside.pin(g, node, field, name); };
  build({ add, wire, pin, SELF: Inside.SELF });
  const next = Inside.setInside(p, ownerId, g);
  if (ownerId === Inside.PAGE) p.inside = next.inside;
  else p.components = next.components;
  return p;
}

function save(p, dir) {
  const s = st(p);
  const { page: compiled, problems } = Inside.compile(p);
  if (problems.length) throw new Error(`${s.file}: the model reports\n  ${problems.map((x) => `${x.part}: ${x.text}`).join('\n  ')}`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${s.file}.json`);
  const tmp = `${file}.checking`;
  fs.writeFileSync(tmp, `${JSON.stringify(compiled, null, 2)}\n`);
  let out = '';
  let failed = false;
  try { out = execFileSync(process.execPath, [path.join(REPO, 'tools', 'check-page.js'), '--strict', tmp], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e.message); failed = true; }
  const bad = out.split('\n').filter((l) => /^\s*(PROBLEM|LOOK AT)\b/.test(l));
  if (failed || bad.length) { fs.rmSync(tmp, { force: true }); throw new Error(`${s.file}: check-page --strict says\n${bad.join('\n') || out}`); }
  fs.renameSync(tmp, file);
  return { file, check: out.trim() };
}

module.exports = { page, card, part, inside, save, Inside, PAGE: Inside.PAGE, SELF: Inside.SELF, REPO };
