// Runtime helpers, page checks and userscript export, in Node (no browser).
//   node tests/logic.test.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import { orgChart, findPeople } from './sample-pages.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { loadRuntime, buildUserscript, exportPage, bumpPatch } = require(path.join(ROOT, 'lib/export.js'));
const { Banana } = loadRuntime();
const { parsePath, getPath, fill, fillUrl, fillDeep } = Banana._;

let fails = 0, count = 0;
const eq = (name, got, want) => {
  count++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
};
const yes = (name, cond, detail) => eq(name + (detail ? ` (${detail})` : ''), !!cond, true);

// paths and templates
eq('path with dots, brackets and dashes', parsePath('a.b[0].x-practice-token["x y"]'), ['a', 'b', 0, 'x-practice-token', 'x y']);
const scope = { alias: 'Maya Chen', n: '7', response: { json: { items: [{ id: 1, name: 'one' }, { id: 2 }] }, headers: { 'x-token': 'T1' } }, list: [1, 2, 3] };
eq('getPath into lists', getPath(scope, 'response.json.items[1].id'), 2);
eq('header names match in any case', getPath(scope, 'response.headers.X-Token'), 'T1');
eq('missing path is undefined', getPath(scope, 'response.nope.deeper'), undefined);
// What the skill (expressions.md) and Help say about capitals: a name not found as written is tried in lower case, and only that way round.
eq('a name that isn\'t found as written is tried in lower case, at every step of a path', [fill('{{Alias}}|{{ALIAS}}|{{person.json.Name}}', { alias: 'mchen', person: { json: { name: 'Maya' } } }),
  fill('{{mybox}}|{{MyBox}}|{{myBox}}|{{person.json.city}}', { myBox: 'x', person: { json: { City: 'Seattle' } } }), fill("{{rows | pick('Name') | join(',')}}", { rows: [{ name: 'a' }, { name: 'b' }] })], ['mchen|mchen|Maya', '||x|', 'a,b']);
eq('fill text', fill('Hi {{ alias }}, {{response.json.items[0].name}}!', scope), 'Hi Maya Chen, one!');
eq('fill objects as JSON', fill('{{response.json.items[1]}}', scope), '{"id":2}');
eq('URL values are encoded', fillUrl('https://x/u/{{alias}}?q={{alias}}', scope), 'https://x/u/Maya%20Chen?q=Maya%20Chen');
eq('a URL that is only a value is used as it is', fillUrl('{{u}}', { u: 'https://a.b/c?d=e f' }), 'https://a.b/c?d=e f');
eq('filters', [fill('{{alias | lower}}', scope), fillDeep('{{n | number}}', scope), fillDeep('{{list | length}}', scope), fill('{{ alias | trim | upper }}', { alias: '  ab ' })], ['maya chen', 7, 3, 'AB']);
eq('fillDeep keeps types for whole values', fillDeep({ a: '{{list}}', b: 'n={{n}}', c: ['{{response.json.items[0]}}'], d: 5 }, scope), { a: [1, 2, 3], b: 'n=7', c: [{ id: 1, name: 'one' }], d: 5 });
let threw = '';
try { fill('{{alias | bogus}}', scope); } catch (e) { threw = e.message; }
yes('an unknown filter is reported', threw.includes('unknown filter "bogus"'), threw);

// sums, comparisons and filters inside {{ }}
const { evalExpr, parseExpr } = Banana._;
const v2 = { a: '3', b: 4, name: 'Maya', flag: false, empty: '', token: { headers: { 'x-token': 'T' } },
  items: [{ p: 2, n: 'x' }, { p: '5', n: 'y' }, { p: 'bad', n: 'z' }] };
eq('sums use the numbers in texts', [evalExpr(v2, 'a * 2'), evalExpr(v2, 'a + b'), evalExpr(v2, '(a + b) / 2'), evalExpr(v2, 'b % 3'), evalExpr(v2, '-a + 1'), evalExpr(v2, 'missing + 1')], [6, 7, 3.5, 1, -2, 1]);
eq('+ joins texts', [evalExpr(v2, "name + ' C'"), evalExpr(v2, "'n=' + b")], ['Maya C', 'n=4']);
eq('a dash between letters is part of a name', evalExpr(v2, 'token.headers.x-token'), 'T');
eq('comparisons and logic', [evalExpr(v2, 'a == 3'), evalExpr(v2, 'a > b'), evalExpr(v2, "name == 'Maya'"), evalExpr(v2, 'b >= 4 and not flag'), evalExpr(v2, 'flag or empty'), evalExpr(v2, 'a = 3'), evalExpr(v2, 'b != 4 || a < 10')], [true, false, true, true, false, true, true]);
eq('a filter takes everything on its left, and what follows goes on from there', [evalExpr(v2, 'a + b | round'), evalExpr(v2, "items | count > 2 ? 'many' : 'few'"), evalExpr(v2, "b > 3 ? 'x' : 'y' | upper"), evalExpr(v2, "items | pick('n') | join('-') == 'x-y-z'")], [7, 'many', 'X', true]);
eq('a ? b : c', [evalExpr(v2, "b > 3 ? 'big' : 'small'"), evalExpr(v2, "flag ? 1 : empty ? 2 : 3")], ['big', 3]);
eq('list filters', [evalExpr(v2, "items | sum('p')"), evalExpr(v2, "items | average('p')"), evalExpr(v2, "items | max('p')"), evalExpr(v2, "items | min('p')"),
  evalExpr(v2, "items | pick('n') | join('+')"), evalExpr(v2, "items | where('n', 'y') | count"), evalExpr({ l: [{ p: 2 }, { p: '10' }, { p: 5 }] }, "l | sort('p', 'desc') | first | json"),
  evalExpr(v2, "items | pick('n') | reverse | last"), evalExpr({ l: [1, 2, 2, 3, 1] }, 'l | unique'), evalExpr(v2, 'items | slice(1) | count'), evalExpr(v2, "items | pick('n') | contains('z')")],
  [7, 3.5, 5, 2, 'x+y+z', 1, '{"p":"10"}', 'x', [1, 2, 3], 2, true]);
eq('text and number filters', [evalExpr({ t: 'a, b,,c' }, "t | split(',') | count"), evalExpr({ t: ' x\n\n y \n' }, 't | lines'), evalExpr({ t: 'a-b-c' }, "t | replace('-', '/')"),
  evalExpr({ v: 3.14159 }, 'v | round(2)'), evalExpr({ v: '' }, "v | default('none')"), evalExpr({ v: -2.5 }, 'v | abs | ceil'), evalExpr({ t: 'Hello' }, "t | contains('ELL')")],
  ['3', ['x', 'y'], 'a/b/c', 3.14, 'none', 3, true].map((x, i) => (i === 0 ? 3 : x)));
const when = new Date(2026, 0, 5, 9, 7, 3).getTime();
eq('dates', [evalExpr({ d: when }, "d | date('YYYY-MM-DD HH:mm:ss')"), evalExpr({ d: when / 1000 }, "d | date('DD MMM YYYY')"), evalExpr({ d: when }, "d | addDays(1) | date('YYYY-MM-DD')"),
  evalExpr({ d: Date.now() - 3 * 3600 * 1000 }, 'd | ago'), evalExpr({ d: new Date(when).toISOString() }, "d | date('HH:mm')")],
  ['2026-01-05 09:07:03', '05 Jan 2026', '2026-01-06', '3 hours ago', '09:07']);
eq('the old forms still read', [evalExpr(scope, 'alias | trim | lower'), evalExpr(scope, 'list | length'), evalExpr(scope, 'n | number')], ['maya chen', 3, 7]);
const readErr = (x) => { try { parseExpr(x); return ''; } catch (e) { return e.message; } };
yes('a sum that stops short is reported', readErr('a +').includes("can't read \"{{a +}}\""), readErr('a +'));
yes('a text with no closing quote is reported', readErr("'open").includes('no closing'), readErr("'open"));
yes('an unknown filter is reported with the list of filters', readErr('a | bogus').includes('unknown filter "bogus"') && readErr('a | bogus').includes('sum'), readErr('a | bogus'));

// page checks
// The tests' own sample pages (tests/sample-pages.mjs); they call only the practice site.
const good = orgChart();
eq('the org-chart sample page has no errors', Banana.validate(good).errors, []);
eq('the find-people sample page has no errors', Banana.validate(findPeople()).errors, []);
const bad = {
  title: '', host: 'https://x.example.com/', path: 'nope', theme: 'pink', grid: 3,
  components: [
    { id: 'a', type: 'button', x: 0, y: 0, w: 1, h: 1, onClick: [{ do: 'set', target: 'zz', from: 'x' }, { do: 'fly' }, { do: 'request' }] },
    { id: 'a', type: 'textbox', x: -1, y: 0, w: 0, h: 1 },
    { id: '9bad', type: 'slider', x: 0, y: 0, w: 1, h: 1 },
    { id: 'd', type: 'label', x: 0, y: 0, w: 1, h: 1, onClick: [] },
    { id: 'b', type: 'button', x: 0, y: 0, w: 1, h: 1, onClick: [{ do: 'options', target: 'b', from: 'x' }, { do: 'click', target: 'd' }] },
  ],
};
const r = Banana.validate(bad);
const has = (text) => r.errors.some((e) => e.includes(text));
yes('missing title', has('"title" is missing'));
yes('host with a slash', has('"host" must look like'));
yes('bad path', has('"path" must start'));
yes('bad theme', has('"theme"'));
yes('bad grid', has('"grid"'));
yes('target that does not exist', has('step 1: "target" must be the id'));
yes('unknown step', has('unknown "do": "fly"'));
yes('request without url', has('step 3: "url" is missing'));
yes('duplicate id', has('"a" is the id of two components'));
yes('negative x and zero w', has('"x" must be a whole number, 0 or more') && has('"w" must be a whole number, 1 or more'));
yes('bad id and unknown type', has('"9bad": "id" must start') && has('unknown type "slider"'));
yes('options needs a dropdown', has('must be a dropdown, not a button'));
yes('click needs a button', has('must be a button, not a label'));
yes('event a component does not use is a warning', r.warnings.some((w) => w.includes('a label doesn\'t use "onClick"')));

// hosts for @connect
eq('request hosts', Banana.requestHosts({ components: [
  { id: 'b', type: 'button', onClick: [{ do: 'request', url: 'https://B.example.com:8443/x' }, { do: 'request', url: 'https://a.example.com/{{p}}' }] },
  { id: 't', type: 'textbox', onEnter: [{ do: 'request', url: 'https://a.example.com/y' }] },
] }), { hosts: ['a.example.com', 'b.example.com'], wildcard: false });
eq('a host from a value needs @connect *', Banana.requestHosts({ components: [{ id: 'b', type: 'button', onClick: [{ do: 'request', url: 'https://{{site}}/x' }] }] }).wildcard, true);
eq('an address that is only a value needs @connect *', Banana.requestHosts({ components: [{ id: 'b', type: 'button', onClick: [{ do: 'request', url: '{{link}}' }] }] }).wildcard, true);
eq('addresses on the page\'s own site and unfinished ones add no host', Banana.requestHosts({ components: [{ id: 'b', type: 'button', onClick: [
  { do: 'request', url: '/api/x' }, { do: 'request', url: 'https://' }, { do: 'request', url: 'https:///x' }, { do: 'request', url: '//c.example.com/y' },
] }] }), { hosts: ['c.example.com'], wildcard: false });
const unfinished = Banana.validate({ ...good, components: [...good.components, { id: 'u', type: 'button', x: 0, y: 20, w: 2, h: 1, onClick: [{ do: 'request', url: 'https://' }, { do: 'open', url: 'https:// ' }, { do: 'request', url: 'api/x' }] }] });
yes('an address with no site is a problem', unfinished.errors.filter((e) => e.includes('has no site after "https://"')).length === 2, unfinished.errors.join(' | '));
yes('an address without https:// or / is a note', unfinished.warnings.some((w) => w.includes('"u" onClick step 3') && w.includes("read as an address on the page's own site")), unfinished.warnings.join(' | '));
const { text: noHostScript } = buildUserscript('own-site', { ...good, version: '0.0.1', components: [...good.components, { id: 'o', type: 'button', x: 0, y: 20, w: 2, h: 1, onClick: [{ do: 'request', url: '/practice/api/people/mchen' }] }] });
yes('a call to the page\'s own site needs no @connect line', !/@connect\s*$/m.test(noHostScript) && !noHostScript.includes('@connect      *'), (noHostScript.match(/^\/\/ @connect.*$/gm) || []).join(' | '));

// steps inside steps
const nested = {
  title: 'n', host: 'https://a.example.com', path: '/banana/n', components: [
    { id: 'lbl', type: 'label', text: 'bad {{ a + }}', x: 0, y: 0, w: 2, h: 1 },
    { id: 't', type: 'table', x: 0, y: 1, w: 4, h: 4 },
    { id: 'go', type: 'button', x: 0, y: 6, w: 2, h: 1, onClick: [
      { do: 'if', left: '{{x}}', op: 'is', right: '1', then: [{ do: 'status' }], else: [{ do: 'each', in: '{{list}}', steps: [{ do: 'request', url: 'https://c.example.com/{{item}}' }, { do: 'addrow', target: 't', value: { a: '{{item}}' } }] }] },
      { do: 'if', left: '{{x}}', op: 'sideways' },
      { do: 'keep', name: 'total', value: '{{ total + }}' },
      { do: 'wait', seconds: -1 },
    ] },
  ],
};
const nr = Banana.validate(nested);
const nhas = (t) => nr.errors.some((e) => e.includes(t));
yes('a step inside If is checked', nhas('"go" onClick step 1 > then step 1: "text" is missing'), nr.errors.join(' | '));
yes('an unknown If comparison is reported', nhas('"op" must be one of'));
yes('a bad {{...}} in a step and in a label is reported', nhas('"go" onClick step 3: can\'t read') && nhas('"lbl" text: can\'t read'));
yes('a wait below 0 is reported', nhas('"seconds" must be a number from 0 to 600'));
eq('a call inside For each inside If gets its @connect host', Banana.requestHosts(nested), { hosts: ['c.example.com'], wildcard: false });

// looks
const looks = Banana.validate({ ...good, look: { accent: '#ff6600', font: 'comic', radius: 99 }, components: [...good.components,
  { id: 'lk', type: 'button', x: 0, y: 30, w: 2, h: 1, look: { background: 'url(https://x.example/a.png)', size: 14, bold: 'yes', align: 'middle', glow: 1 } }] });
const lhas = (t) => looks.errors.some((e) => e.includes(t));
yes('a look color must be a color, not a link', lhas('"lk" look: "background" must be a color'), looks.errors.join(' | '));
yes('look numbers, choices and on/off settings are checked', lhas('"bold" must be true or false') && lhas('"align" must be one of: left, center, right') && lhas('"radius" must be a number from 0 to 24') && lhas('"font" must be one of'));
yes('an unknown look setting is named', lhas('"glow" isn\'t a look setting'));
yes('a good page color passes', !lhas('"accent"'));
eq('a look becomes CSS properties, with a hover color made from the fill', Banana._.lookVars({ background: '#ff0000', radius: 12, bold: true, align: 'right', shadow: 'strong' }),
  { '--c-bg': '#ff0000', '--c-hover': 'color-mix(in srgb, #ff0000 88%, black)', '--c-pad': '8px', '--c-radius': '12px', '--c-weight': '700', '--c-align': 'right', '--c-justify': 'flex-end', '--c-shadow': 'var(--shadow-strong)' });
eq('a bad value is never put into CSS', Banana._.lookVars({ background: 'red; x: url(y)', size: 900 }), {});

// new kinds of parts
const parts = Banana.validate({ ...good, components: [...good.components,
  { id: 'l1', type: 'link', text: 'x', url: 'javascript:alert(1)', x: 0, y: 40, w: 2, h: 1 },
  { id: 'l2', type: 'link', text: 'y', x: 3, y: 40, w: 2, h: 1 },
  { id: 'b1', type: 'badge', tone: 'purple', x: 6, y: 40, w: 2, h: 1 },
  { id: 'i1', type: 'image', fit: 'stretch', x: 9, y: 40, w: 2, h: 1 },
  { id: 'd1', type: 'date', x: 12, y: 40, w: 2, h: 1, onChange: [{ do: 'status', text: '{{d1}}' }] }] });
yes('a link to javascript: is refused', parts.errors.some((e) => e.includes('"l1": "url" must be a web or mail address')), parts.errors.join(' | '));
yes('a link with nothing to do is a note', parts.warnings.some((w) => w.includes('"l2": the link has no address and no steps')));
yes('badge colors and image fits are checked', parts.errors.some((e) => e.includes('"tone" must be one of')) && parts.errors.some((e) => e.includes('"fit" must be contain or cover')));
yes('a date picker has When changed', !parts.warnings.some((w) => w.includes('"d1"')));

// when steps run: the page's own steps, timers, shortcuts, menu entries
const timed = Banana.validate({ ...good, every: 5000, onLoad: [{ do: 'status' }, { do: 'request', url: 'https://d.example.com/x' }], onTimer: [],
  components: [...good.components, { id: 'k1', type: 'button', key: 'Ctrl+Shift+K', x: 0, y: 50, w: 2, h: 1 }, { id: 'k2', type: 'button', key: 'Ctrl+Shift+K', x: 3, y: 50, w: 2, h: 1 }, { id: 'k3', type: 'button', key: 'ctrl-k', x: 6, y: 50, w: 2, h: 1 }] });
const thas = (t) => timed.errors.some((e) => e.includes(t));
yes('the page\'s own steps are checked', thas('page onLoad step 1: "text" is missing'), timed.errors.join(' | '));
yes('"every" is checked, shortcuts are checked, and a shortcut can belong to one button only', thas('"every" must be a number of minutes') && thas('"k3": "key" must be a shortcut') && thas('Two buttons use the shortcut Ctrl+Shift+K'));
yes('a call in "When the page opens" gets its @connect host', Banana.requestHosts({ components: [], onLoad: [{ do: 'request', url: 'https://d.example.com/x' }] }).hosts.join() === 'd.example.com');
const { text: menuScript } = buildUserscript('menu', { ...good, version: '0.0.1', components: [...good.components, { id: 'm1', type: 'button', text: 'From the menu', menu: true, x: 0, y: 50, w: 2, h: 1 }] });
yes('a menu button asks Tampermonkey for its menu', menuScript.includes('// @grant        GM_registerMenuCommand') && menuScript.includes('GM_registerMenuCommand(item.text'));
const { text: plainScript } = buildUserscript('plain', { ...good, version: '0.0.1' });
yes('...and a page without one does not', !plainScript.includes('@grant        GM_registerMenuCommand'));

// files and alerts
const { parseCSV, toCSV } = Banana._;
const csvRows = parseCSV('\uFEFFname,note\n"Smith, J","said ""hi""\nthen left"\nLee,\n');
eq('CSV in: quotes, commas, doubled quotes and line breaks', csvRows, [{ name: 'Smith, J', note: 'said "hi"\nthen left' }, { name: 'Lee', note: '' }]);
eq('CSV out and back', parseCSV(toCSV(csvRows)), csvRows);
eq('CSV out of plain values, and TSV', [toCSV(['a', 'b,c']), toCSV([{ a: 1, b: 'x\ty' }], '\t')], ['a\n"b,c"\n', 'a\tb\n1\t"x\ty"\n']);
const alerts = Banana.validate({ ...good, components: [...good.components, { id: 'al', type: 'button', x: 0, y: 60, w: 2, h: 1, onClick: [
  { do: 'notify' }, { do: 'sound', kind: 'trumpet' }, { do: 'tab' }, { do: 'download', from: 'x', name: '../x.csv', format: 'xls' }, { do: 'copy', from: 'x', format: 'html' }] }] });
const ahas = (t) => alerts.errors.some((e) => e.includes(t));
yes('notify, sound, tab, download and copy settings are checked', ahas('step 1: "text" (what the notification says)') && ahas('"kind" must be one of: ding, done, alert') && ahas('give a "title", a "badge"')
  && ahas('"name" must be a file name') && ahas('"format" must be one of: csv, json, text') && ahas('"format" must be text or table'), alerts.errors.join(' | '));
const { text: noteScript } = buildUserscript('note', { ...good, version: '0.0.1', onTimer: [{ do: 'if', left: '1', op: 'is', right: '1', then: [{ do: 'notify', text: 'x' }] }], every: 5 });
yes('a notify step (even inside If, in a timer) asks Tampermonkey for notifications', noteScript.includes('// @grant        GM_notification'));

// steps on the site, and parts in every row
const onSite = Banana.validate({ title: 's', kind: 'site', host: 'https://a.example.com', match: ['https://a.example.com/x/*'], components: [
  { id: 'r1', type: 'button', x: 0, y: 0, w: 2, h: 1, place: { mode: 'float', each: true }, onClick: [{ do: 'read' }, { do: 'fill', selector: '#q' }, { do: 'highlight', selector: 'tr', color: 'url(x)' }, { do: 'waitfor', selector: '#x', seconds: 9999 }] },
  { id: 'r2', type: 'button', x: 0, y: 2, w: 2, h: 1 }] });
const shas = (t) => onSite.errors.some((e) => e.includes(t));
yes('site steps need a selector, a name to keep a read under, a value to type, a color and sensible seconds', shas('step 1: "selector"') && shas('"as" (the name to keep it under)') && shas('"value" (what to type)') && shas('"color" must be a color') && shas('"seconds" must be a number from 0 to 600'), onSite.errors.join(' | '));
yes('"each" is only for In the page', shas('"place.each"'));
yes('a part not on the site yet is a note', onSite.warnings.some((w) => w.includes('"r2" isn\'t on the site yet')));
const noAnchor = Banana.validate({ title: 's', kind: 'site', host: 'https://a.example.com', match: ['https://a.example.com/x/*'], components: [
  { id: 'n1', type: 'button', x: 0, y: 0, w: 2, h: 1, place: { mode: 'in', anchor: '', where: 'after' } }] });
yes('a part In the page with no anchor yet is a problem that says the two ways to give it one', noAnchor.errors.some((e) => e.startsWith('"n1": a part in the page needs "anchor"')
  && e.endsWith(': type a CSS selector in Next to, or drag the part onto the site with Design on the site.')), noAnchor.errors.join(' | '));
const ownPage = Banana.validate({ ...good, components: [...good.components, { id: 'z', type: 'button', x: 0, y: 70, w: 2, h: 1, onClick: [{ do: 'press', selector: '#x' }] }] });
yes('site steps on a page of its own are a note', ownPage.warnings.some((w) => w.includes('"press" works on a site\'s own page')));
eq('a selector for every row like this one: a cell stays the same cell in every row; else the last number goes', [Banana.generalize('#list > tbody > tr:nth-of-type(2) > td:nth-of-type(3)'), Banana.generalize('h1.name'),
  Banana.generalize('ul.items > li.item:nth-of-type(4) > a'), Banana.generalize('#list > tbody > tr:nth-of-type(2)'), Banana.generalize('div.cards > div:nth-of-type(3) > span:nth-of-type(2)')],
['#list > tbody > tr > td:nth-of-type(3)', 'h1.name', 'ul.items > li.item > a', '#list > tbody > tr', 'div.cards > div:nth-of-type(3) > span']);

// Kiro Recorder recordings
const rec = { network: [
  { method: 'GET', url: 'https://x.example.com/logo.png', resourceType: 'Image', status: 200 },
  { method: 'POST', url: 'https://metrics.example.com/1/events', resourceType: 'Fetch', status: 200 },
  { method: 'POST', url: 'https://rum.x.example.com/beacon', resourceType: 'Fetch', status: 200 },
  { method: 'POST', url: 'https://login.example.com/session', resourceType: 'Fetch', status: 200 },
  { method: 'GET', url: 'https://x.example.com/api/feature-flags?w=1', resourceType: 'Fetch', status: 200 },
  { method: 'OPTIONS', url: 'https://x.example.com/api', resourceType: 'Other', status: 204 },
  { method: 'GET', url: 'https://x.example.com/page', resourceType: 'Document', status: 200, mimeType: 'text/html' },
  { method: 'GET', url: 'https://x.example.com/api/me', resourceType: 'XHR', status: 200, responseBody: '{"a":1}' },
  { method: 'POST', url: 'https://x.example.com/api', resourceType: 'Fetch', requestBody: '{"q":1}' },
  { method: 'GET', url: 'https://x.example.com/api/me', resourceType: 'XHR', status: 200, responseBody: '{"a":2}' },
  { method: 'POST', url: 'https://x.example.com/api', resourceType: 'Fetch', status: 500, requestBody: '{"q":1}' },
  { method: 'POST', url: 'https://x.example.com/api', resourceType: 'Fetch', requestBody: '{"q":1}' },
  { method: 'GET', url: 'data:text/plain,hi', resourceType: 'Fetch' },
] };
const recCalls = Banana.recordingCalls(rec);
eq('a recording\'s calls: no pictures, pages, measuring, sign-in, flags or pre-flight; repeats once, in the order of their last copy',
  recCalls.map((e) => `${e.method} ${e.url.replace('https://x.example.com', '')} x${e.times}`), ['GET /api/me x2', 'POST /api x3']);
eq('...keeping the last copy that got an answer', [recCalls[0].responseBody, recCalls[1].status], ['{"a":2}', 500]);
eq('a recording that isn\'t one gives no calls', [Banana.recordingCalls(null).length, Banana.recordingCalls({ network: 'x' }).length], [0, 0]);
const made = Banana.fromRecording({ method: 'post', url: 'https://x.example.com/api', status: 200, requestHeadersRaw: { cookie: 'a', 'User-Agent': 'u', 'sec-fetch-mode': 'cors', Accept: '*/*', 'X-CSRF-Token': 't', 'content-type': 'application/json' },
  requestBody: '{"q":"zed"}', responseHeaders: { 'Content-Type': 'application/json' }, responseBody: '{"people":[1]}' });
eq('a recorded call becomes a request step, without the browser\'s own headers', made.step, { do: 'request', method: 'POST', url: 'https://x.example.com/api', headers: { 'X-CSRF-Token': 't', 'content-type': 'application/json' }, body: { q: 'zed' } });
eq('...its answer as if tested, and its token header pointed out', [made.answer.status, made.answer.ok, made.answer.json, made.answer.headers['content-type'], made.tokens], [200, true, { people: [1] }, 'application/json', ['X-CSRF-Token']]);
const plain = Banana.fromRecording({ method: 'GET', url: 'https://x.example.com/a', requestBody: 'ignored', requestHeaders: { Accept: 'application/json' } });
eq('a GET keeps no body, a text body stays text, no answer without a status', [plain.step, plain.answer, Banana.fromRecording({ method: 'PUT', url: 'u', requestBody: 'a=1' }).step.body],
  [{ do: 'request', method: 'GET', url: 'https://x.example.com/a', headers: { Accept: 'application/json' } }, null, 'a=1']);

// Run JavaScript steps
const { codeTable, checkCode, ICON, codeProblems } = require(path.join(ROOT, 'lib/export.js'));
const codeBtn = (steps) => ({ ...good, components: [...good.components, { id: 'cb', type: 'button', x: 0, y: 60, w: 2, h: 1, onClick: steps }] });
const withCode = codeBtn([{ do: 'code', input: '{{alias}}', code: 'const m = /^(\\w+)@/.exec(input);\nreturn { user: m ? m[1] : null, obj: `${{a: 1}.a}` };', as: 'parsed' },
  { do: 'if', left: '1', op: 'is', right: '1', then: [{ do: 'code', code: 'return await request("https://api.example.com/x?u=" + values.parsed.user);' }] }]);
eq('a page with JavaScript steps has no problems, even with {{ inside the code', Banana.validate(withCode).errors, []);
const badCodePage = Banana.validate(codeBtn([{ do: 'code', code: '  ' }, { do: 'code', code: 'return 1', as: '9x' }]));
yes('a JavaScript step needs code and a proper name for its result', badCodePage.errors.some((e) => e.includes('"code" (the JavaScript to run) is missing')) && badCodePage.errors.some((e) => e.includes('"as" (the name to keep the result under)')), badCodePage.errors.join(' | '));
yes('the same code always goes by the same name', Banana.codeKey('return 1') === Banana.codeKey('return 1') && Banana.codeKey('return 1') !== Banana.codeKey('return 2') && /^c[0-9a-f]{8}_8$/.test(Banana.codeKey('return 1')));
const table = codeTable(withCode, Banana);
const fns = vm.runInNewContext(`(${table.text})`);
eq('each step\'s code becomes a function that gets input and the rest', [table.count, Object.keys(table.errors).length, await fns[Banana.codeKey(withCode.components.at(-1).onClick[0].code)]('samr@example.com')], [2, 0, { user: 'samr', obj: '1' }]);
eq('code is checked without being run', [checkCode('return 1', Banana.CODE_NAMES), /line 3/.test(checkCode('let a;\nlet b;\nreturn a b;', Banana.CODE_NAMES)), checkCode('}, x = async function () {', Banana.CODE_NAMES) !== null, checkCode('globalThis.ranIt = true;', Banana.CODE_NAMES), globalThis.ranIt], [null, true, true, null, undefined]);
const codeScript = buildUserscript('with-code', { ...withCode, version: '0.0.1' });
yes('the export holds the code as functions, hands them to the runtime, and can call the site the code names', codeScript.text.includes('const CODE = {') && codeScript.text.includes("code: typeof CODE === 'object' ? CODE : undefined") && codeScript.connect.lines.includes('api.example.com')
  && (() => { try { new vm.Script(codeScript.text); return true; } catch (e) { return false; } })(), codeScript.connect.lines.join());
yes('an export without JavaScript steps has no code table', !buildUserscript('plain2', { ...good, version: '0.0.1' }).text.includes('const CODE = {'));
let badExport = '';
try { buildUserscript('x', { ...codeBtn([{ do: 'code', code: 'return (;' }]), version: '0.0.1' }); } catch (e) { badExport = e.message; }
yes('a mistake in the code stops the export and says which part and line', badExport.includes('"cb": its JavaScript has a mistake (line 1:'), badExport);
yes('libraries must be file names', Banana.validate({ ...good, libraries: ['../x.js'] }).errors.some((e) => e.includes('"libraries"')) && Banana.validate({ ...good, libraries: ['dayjs.min.js'] }).errors.length === 0);
yes('exports carry the banana icon', codeScript.text.includes(`// @icon         ${ICON}`) && ICON.startsWith('data:image/svg+xml;base64,'));

// Wires: what flows where
const wirePage = { ...good, onLoad: [{ do: 'request', url: 'https://x/me', as: 'me' }], components: [
  { id: 'q', type: 'textbox', x: 0, y: 0, w: 2, h: 1, onEnter: [{ do: 'click', target: 'go' }] },
  { id: 'go', type: 'button', x: 0, y: 2, w: 2, h: 1, onClick: [
    { do: 'request', url: 'https://x/find?q={{q | trim}}&by={{me.json.login}}' },
    { do: 'set', target: 'out', from: 'response.json.items' },
    { do: 'code', input: '{{response.json}}', code: 'set("note", values.q + get("me.json.name")); return 1;', as: 'n' },
    { do: 'if', left: '{{n}}', op: 'is', right: '1', then: [{ do: 'options', target: 'pick', from: 'response.json.items', label: 'name' }] },
  ] },
  { id: 'out', type: 'table', x: 0, y: 4, w: 4, h: 3 },
  { id: 'note', type: 'label', x: 5, y: 4, w: 4, h: 1 },
  { id: 'pick', type: 'dropdown', x: 5, y: 6, w: 4, h: 1 },
  { id: 'count', type: 'label', text: '{{out | count}} rows, {{now}}', x: 5, y: 8, w: 4, h: 1 },
] };
eq('wires: values in, steps putting things in, buttons run, the page\'s own steps, a label showing a value',
  Banana.flows(wirePage).map((e) => `${e.from}>${e.to}:${e.kind}${e.name ? `(${e.name})` : ''}`).sort(),
  ['@page>go:in(me)', 'go>note:out(code)', 'go>out:out(items)', 'go>pick:out(options)', 'out>count:in(out)', 'q>go:in(q)', 'q>go:run'].sort());

yes('a page\'s group is a short name on one line', Banana.validate({ ...good, group: 'People' }).errors.length === 0 && Banana.validate({ ...good, group: '' }).errors.some((e) => e.includes('"group"')) && Banana.validate({ ...good, group: 'a\nb' }).errors.some((e) => e.includes('"group"')));

// The Factory presets (factory/): the pages that come with Banana Studio
const factoryDir = path.join(ROOT, 'factory');
const presetFiles = fs.existsSync(factoryDir) ? fs.readdirSync(factoryDir).filter((f) => f.endsWith('.json')).sort() : [];
const presetPages = presetFiles.map((f) => JSON.parse(fs.readFileSync(path.join(factoryDir, f), 'utf8')));
const presetProblems = presetPages.flatMap((p, i) => [...Banana.validate(p).errors, ...Banana.validate(p).warnings, ...codeProblems(p, Banana)].map((m) => `${presetFiles[i]}: ${m}`));
eq('there is a Factory preset, and the presets have no problems and no warnings', [presetFiles.length > 0, presetProblems], [true, []]);
const unnoted = presetPages.flatMap((p, i) => [...(p.note ? [] : ['the page']), ...p.components.filter((c) => !c.note).map((c) => c.id), ...Banana.pageSteps(p).filter((st) => !st.note).map((st) => `a ${st.do} step`)].map((m) => `${presetFiles[i]}: ${m}`));
eq('...every preset, part and step in them has a note', unnoted, []);
yes('...in the Factory group, numbered in order, in files named factory-NN-word.json', presetPages.every((p, i) => p.group === 'Factory' && p.title.startsWith(String(i + 1).padStart(2, '0') + ' · ') && presetFiles[i].startsWith(`factory-${String(i + 1).padStart(2, '0')}-`)), presetFiles.join());
// A preset reaches only the practice site (by an address on its own site) or made-up example.com sites.
const presetHosts = presetPages.flatMap((p, i) => [new URL(p.host).hostname, ...Banana.requestHosts(p).hosts].filter((h) => h !== '127.0.0.1' && h !== 'example.com' && !h.endsWith('.example.com')).map((h) => `${presetFiles[i]}: ${h}`));
eq('...and they call only the practice site or example.com', presetHosts, []);
// Exported from a throwaway folder that has only the presets' own libraries.
const presetRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-presets-'));
if (fs.existsSync(path.join(factoryDir, 'libs'))) fs.cpSync(path.join(factoryDir, 'libs'), path.join(presetRoot, 'libs'), { recursive: true });
const presetExports = presetPages.map((p, i) => { try { buildUserscript(presetFiles[i].slice(0, -5), { ...p, version: '0.0.1' }, undefined, presetRoot); return 'ok'; } catch (e) { return `${presetFiles[i]}: ${e.message}`; } });
fs.rmSync(presetRoot, { recursive: true, force: true });
yes('...and each one exports', presetExports.every((r) => r === 'ok'), presetExports.filter((r) => r !== 'ok').join(' | '));
eq('notes may hold {{ }} without it being read', [Banana.validate({ ...good, note: 'see {{bad |}}' }).errors, Banana.validate({ ...good, note: 3 }).errors.some((e) => e.includes('"note"'))], [[], true]);
eq('a backslash shows braces as they are', Banana._.fill('\\{{name}} is {{name}}', { name: 'Maya' }), '{{name}} is Maya');
eq('a date picker\'s day is that day here', Banana._.fill("{{d | date('DD MMM YYYY HH:mm')}}", { d: '2026-12-18' }), '18 Dec 2026 00:00');

const picPage = { ...good, components: [...good.components, { id: 'pic1', type: 'image', src: 'https://photos.example.com/?uid={{alias}}', x: 0, y: 70, w: 2, h: 2 }, { id: 'pic2', type: 'image', src: '{{anything}}', x: 3, y: 70, w: 2, h: 2 }] };
const picScript = buildUserscript('pics', { ...picPage, version: '0.0.1' });
yes('a picture\'s site, when written out, gets an @connect line, and the export can fetch pictures through Tampermonkey', picScript.connect.lines.includes('photos.example.com') && !picScript.connect.lines.includes('*')
  && picScript.text.includes("responseType: 'arraybuffer'") && picScript.text.includes('fetchImage,'), picScript.connect.lines.join());

eq('a page is as wide as its parts, or as its width says when that is wider', [Banana.pageSize(good).w, Banana.pageSize({ ...good, width: Banana.pageSize(good).w + 6 }).w, Banana.pageSize({ ...good, width: 4 }).w],
  [Banana.pageSize(good).w, Banana.pageSize(good).w + 6, Banana.pageSize(good).w]);
yes('a page\'s width must be a whole number of cells', Banana.validate({ ...good, width: 40 }).errors.length === 0 && Banana.validate({ ...good, width: 2.5 }).errors.some((e) => e.includes('"width"')) && Banana.validate({ ...good, width: 1000 }).errors.some((e) => e.includes('"width"')));

// The page checker (tools/check-page.js) and the skill for agents
const { checkPage } = require(path.join(ROOT, 'lib/check.js'));
const sloppy = { ...good, components: [
  { id: 'box', type: 'panel', title: 'Box', x: 0, y: 0, w: 10, h: 6 },
  { id: 'a', type: 'textbox', x: 1, y: 2, w: 6, h: 1 },
  { id: 'b', type: 'button', text: 'Go', x: 5, y: 2, w: 4, h: 1, onClick: [
    { do: 'request', method: 'POST', url: 'https://other.example.com/api/delete', as: 'gone' },
    { do: 'set', target: 'c', value: '{{gone.json.name}} {{tpyo}}' },
    { do: 'code', code: 'return (;' },
  ] },
  { id: 'c', type: 'label', text: '{{a}} {{nowhere.x}}', x: 8, y: 4, w: 6, h: 1 },
  { id: 'd', type: 'label', text: 'on the title bar', x: 1, y: 0, w: 4, h: 1 },
], libraries: ['missing-lib.js'] };
const report = checkPage(sloppy, { root: ROOT });
const says = (list, word) => list.some((m) => m.includes(word));
yes('the checker finds what a reviewer would: broken code, a missing library', says(report.errors, 'its JavaScript has a mistake') && says(report.errors, 'libs/missing-lib.js is missing'), report.errors.join(' | '));
yes('...overlapping parts, a part half out of its panel, one on the title bar, names nothing provides, no Status bar', says(report.warnings, '"a" and "b" overlap') && says(report.warnings, '"c" sticks out of the panel "box"')
  && says(report.warnings, '"d" sits on the title bar') && says(report.warnings, '{{tpyo}}') && says(report.warnings, '{{nowhere}}') && !says(report.warnings, '{{gone}}') && !says(report.warnings, '{{a}}') && says(report.warnings, 'no Status bar'), report.warnings.join(' | '));
yes('...a call that may change data with no "Are you sure?" before it, and parts without a note', says(report.warnings, 'POST https://other.example.com/api/delete may change data and has no "Are you sure?"') && says(report.warnings, 'Without a note: box, a, b, c, d, 3 step(s)'), report.warnings.join(' | '));
yes('...and says what to tell the user: what it may change, other sites', says(report.notes, 'may change data (POST https://other.example.com/api/delete)') && says(report.notes, 'other.example.com'), report.notes.join(' | '));
const guardedPage = { ...good, components: [...good.components.map((c) => ({ ...c, note: 'n' })), { id: 'del', type: 'button', note: 'n', style: 'primary', x: 0, y: 80, w: 2, h: 1, onClick: [
  { do: 'confirm', note: 'n', text: 'Sure?' }, { do: 'if', note: 'n', left: '1', op: 'is', right: '1', then: [{ do: 'request', note: 'n', method: 'DELETE', url: '/api/x' }], else: [] },
  { do: 'request', note: 'n', method: 'POST', url: '/api/search', body: { q: 1 } }, { do: 'request', note: 'n', method: 'POST', url: '/api/graphql', body: { query: 'query { a }' } }] }] };
const guardedReport = checkPage(guardedPage, { root: ROOT });
yes('a confirm earlier in the steps (also outside an If) guards a change; searches and GraphQL queries sent as POST only read', !says(guardedReport.warnings, 'may change data and has no') && !says(guardedReport.notes, '/api/search') && !says(guardedReport.notes, '/api/graphql') && says(guardedReport.notes, 'DELETE /api/x'),
  [...guardedReport.warnings, ...guardedReport.notes].join(' | '));
const twoMain = checkPage({ ...good, components: [...good.components, { id: 'p1', type: 'button', style: 'primary', x: 0, y: 90, w: 2, h: 1 }, { id: 'p2', type: 'button', style: 'primary', x: 3, y: 90, w: 2, h: 1 }] }, { root: ROOT });
yes('...and two main buttons are worth a look', says(twoMain.warnings, 'main buttons (') , twoMain.warnings.join(' | '));
const cleanReports = [...presetFiles.map((f) => [f, JSON.parse(fs.readFileSync(path.join(factoryDir, f), 'utf8')), true]), ['org-chart sample', orgChart(), false], ['find-people sample', findPeople(), false]]
  .map(([f, pg, strict]) => [f, checkPage(pg, { root: ROOT }), strict])
  .filter(([, r, strict]) => r.errors.length || (strict && r.warnings.length)); // the tests' sample pages carry no notes
eq('every preset passes the checker with nothing to look at, and the sample pages with no problems', cleanReports.map(([f, r]) => `${f}: ${[...r.errors, ...r.warnings].join(' | ')}`), []);
const typoPage = { ...good, colour: 'x', components: [...good.components, { id: 't1', type: 'button', text: 'x', colour: 'red', x: 0, y: 95, w: 2, h: 1, onClick: [{ do: 'set', tagret: 'x', target: 'alias', value: '1' }] }] };
const typoReport = checkPage(typoPage, { root: ROOT });
yes('fields nothing reads are pointed out: on the page, a part and a step', says(typoReport.warnings, 'The page has a field "colour"') && says(typoReport.warnings, '"t1" has a field "colour"') && says(typoReport.warnings, 'has a field "tagret"'), typoReport.warnings.join(' | '));
eq('fixed(n) keeps that many decimals, as a text', [Banana._.fill('{{x | fixed(1)}} {{y | fixed(2)}} {{x | round(1)}}', { x: 4, y: '2.345' })], ['4.0 2.35 4']);
const skillDir = path.join(ROOT, 'skill/banana-studio');
const skillText = (f) => fs.readFileSync(path.join(skillDir, f), 'utf8');
const front = /^---\n([\s\S]*?)\n---\n/.exec(skillText('SKILL.md'));
yes('the skill has its name and a description that says when to use it', !!front && /^name: banana-studio$/m.test(front[1]) && /^description: .{120,}$/m.test(front[1]) && /Use when/.test(front[1]));
eq('the skill names every component, every step and every filter there is (so it can\'t fall behind)', [
  Banana.TYPES.filter((t) => !skillText('references/components.md').includes('`' + t + '`')),
  Banana.STEP_TYPES.filter((t) => !(skillText('references/steps.md') + skillText('references/site-pages.md')).includes('`' + t + '`')),
  Banana.PIPES.filter((f) => !new RegExp('`' + f + '[`(]').test(skillText('references/expressions.md'))),
  Banana.CODE_NAMES.filter((n) => !new RegExp('`(await )?' + n + '[`(]').test(skillText('references/steps.md'))),
], [[], [], [], []]);
yes('every file the skill points to is there', [...skillText('SKILL.md').matchAll(/`(references\/[\w.-]+)`/g)].every((m) => fs.existsSync(path.join(skillDir, m[1]))) && [...skillText('SKILL.md').matchAll(/`(tools\/[\w.-]+)/g)].every((m) => fs.existsSync(path.join(ROOT, m[1]))));
// The JSON the skill shows must be real: its skeleton is a page that passes the checker.
const skeleton = JSON.parse(/## The skeleton\n\n```json\n([\s\S]*?)\n```/.exec(skillText('SKILL.md'))[1]);
const skeletonReport = checkPage(skeleton, { root: ROOT });
eq('the skill\'s own skeleton page passes the checker', [skeletonReport.errors, skeletonReport.warnings], [[], []]);

// versions
eq('version bumps', [bumpPatch('0.0.0'), bumpPatch('1.2.9'), bumpPatch(undefined), bumpPatch('x')], ['0.0.1', '1.2.10', '0.1.0', '0.1.0']);

// userscript export
const page = { ...good, version: '1.2.3' };
const { text, connect } = buildUserscript('org-chart', page);
const header = text.slice(0, text.indexOf('// ==/UserScript==') + 18);
yes('header: name, version, match', header.includes('// @name         Org chart') && header.includes('// @version      1.2.3') && header.includes('// @match        https://example.com/banana/org-chart*'));
yes('header: grants and run-at', ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue'].every((g) => header.includes(`// @grant        ${g}`)) && header.includes('// @run-at       document-start'));
eq('calls to its own site need no @connect', connect.lines, []);
const cross = buildUserscript('x', { ...page, components: [...page.components, { id: 'z', type: 'button', x: 0, y: 30, w: 2, h: 1, onClick: [{ do: 'request', url: 'https://data.example.com/api' }] }] });
eq('other sites get @connect, and only the sites the page names', cross.connect.lines, ['data.example.com']);
yes('...and the header has no other @connect line', (cross.text.match(/^\/\/ @connect .*$/gm) || []).join() === '// @connect      data.example.com', (cross.text.match(/^\/\/ @connect .*$/gm) || []).join(' | '));
yes('the userscript is valid JavaScript', (() => { try { new vm.Script(text); return true; } catch (e) { console.log(e); return false; } })());
let refused = '';
try { buildUserscript('x', { ...page, host: 'nope' }); } catch (e) { refused = e.message; }
yes('a page with errors is refused', refused.includes('problem(s)') && refused.includes('"host"'), refused.split('\n')[0]);

// exportPage writes dist/ and raises the page's version, in a throwaway copy
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'banana-logic-'));
for (const d of ['lib', 'runtime', 'builder']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
fs.mkdirSync(path.join(tmp, 'pages')); // the test's own sample page, never the user's own pages
fs.writeFileSync(path.join(tmp, 'pages/org-chart.json'), JSON.stringify(orgChart(), null, 2) + '\n');
const before = JSON.parse(fs.readFileSync(path.join(tmp, 'pages/org-chart.json'), 'utf8')).version;
const out = exportPage(tmp, 'org-chart');
const after = JSON.parse(fs.readFileSync(path.join(tmp, 'pages/org-chart.json'), 'utf8')).version;
yes('export writes dist/org-chart.user.js', fs.existsSync(path.join(tmp, 'dist/org-chart.user.js')) && out.file === 'dist/org-chart.user.js');
eq('export raises the version in the page file', [before, after, out.version], [before, bumpPatch(before), bumpPatch(before)]);
fs.writeFileSync(path.join(tmp, 'pages/broken.json'), JSON.stringify({ ...page, path: 'bad' }));
let refusedExport = false;
try { exportPage(tmp, 'broken'); } catch (e) { refusedExport = true; }
yes('a broken page is not exported and keeps its version', refusedExport && !fs.existsSync(path.join(tmp, 'dist/broken.user.js')) && JSON.parse(fs.readFileSync(path.join(tmp, 'pages/broken.json'), 'utf8')).version === '1.2.3');
fs.rmSync(tmp, { recursive: true, force: true });

// The preview's app.update(page): a badge, a link, a progress bar and an image go on following
// their {{ }} text after it, unless a step put a value there (that value stays).
{
  class Piece {
    constructor(t) { this.tagName = String(t).toUpperCase(); this.kids = []; this.dataset = {}; this.attrs = {}; this.style = { setProperty() {} }; this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } }; this.textContent = ''; this.value = ''; this.options = []; this.hidden = false; }
    append(...k) { this.kids.push(...k); } remove() {} addEventListener() {} removeEventListener() {}
    get href() { return this.attrs.href || ''; } set href(v) { this.attrs.href = String(v); }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
    attachShadow() { this.shadowRoot = new Piece('s'); return this.shadowRoot; } querySelector() { return null; } querySelectorAll() { return []; }
  }
  const box = vm.createContext({ console, URL, encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout, setInterval, clearInterval, document: { createElement: (t) => new Piece(t) }, window: { addEventListener() {}, removeEventListener() {} } });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'runtime/banana.js'), 'utf8') + '\n;globalThis.B = Banana;', box);
  const followPage = { title: 'T', host: 'https://example.com', path: '/t', components: [
    { id: 'who', type: 'textbox', remember: false, x: 0, y: 0, w: 4, h: 2 },
    { id: 'b', type: 'badge', text: '{{who}}', x: 0, y: 3, w: 4, h: 2 },
    { id: 'l', type: 'label', text: '{{who}}', x: 0, y: 6, w: 4, h: 2 },
    { id: 'k', type: 'link', text: 'go', url: 'https://example.com/{{who}}', x: 0, y: 9, w: 4, h: 1 },
    { id: 'p', type: 'progress', value: '{{n}}', x: 0, y: 11, w: 4, h: 1 },
    { id: 'i', type: 'image', src: 'https://example.com/{{who}}.png', x: 0, y: 13, w: 4, h: 4 },
    { id: 'n', type: 'textbox', remember: false, x: 5, y: 0, w: 4, h: 2 },
    { id: 'held', type: 'badge', text: '{{who}}', x: 5, y: 3, w: 4, h: 2 },
  ] };
  const app = box.B.mount(new Piece('div'), followPage, { embedded: true });
  const shows = () => [app.get('b'), app.get('l'), app.get('k'), app.get('p'), app.get('i'), app.get('held')];
  app.set('who', 'one');
  app.set('n', '40');
  app.set('held', 'put by a step');
  app.update(JSON.parse(JSON.stringify(followPage)));
  app.set('who', 'two');
  app.set('n', '70');
  eq('after the preview updates the page, a badge, a link, a progress bar and an image follow their {{ }} text, and a value a step put stays',
    shows(), ['two', 'two', 'https://example.com/two', 70, 'https://example.com/two.png', 'put by a step']);
  app.destroy();
}

console.log(`--- ${count - fails}/${count} passed`);
process.exit(fails ? 1 : 0);
