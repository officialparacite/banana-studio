// The page every example of component-notes.js is run in. A button "go" owns the inside.
// run(kind, example) builds the page, runs the example inside the button and returns the
// model's problems (an empty list when the example is good).
'use strict';
const path = require('node:path');
const fs = require('node:fs');
// The kit: BANANA_KIT, else factory/src/kit.js of the product this folder sits in, else the copy this was written against.
const KIT_FILE = [process.env.BANANA_KIT, path.join(__dirname, '..', 'factory', 'src', 'kit.js'), path.join(__dirname, '..', '..', '..', 'partF0', 'deliver', 'factory', 'src', 'kit.js')].find((f) => f && fs.existsSync(f));
if (!KIT_FILE) throw new Error('No kit found: set BANANA_KIT to the path of factory/src/kit.js.');
const kit = require(KIT_FILE);

// The lines shown once in the skill, in front of the examples. Kept as a real function so they are run too.
function preamble({ add, wire, SELF }) {
  const call = add('request', { url: 'https://dummyjson.com/products?limit=5', note: 'Gets five products.' }, 320, 80);
  const put = add('set', { target: 'out', note: 'Shows the result in the label "out".' }, 900, 80);
  wire([SELF, 'clicked'], [call, 'run']);
  wire([call, 'done'], [put, 'run']);
  return { call, put };
}

function run(kind, example) {
  const p = kit.page({ file: `factory-99-01-example-${kind}`, title: `Example: ${kind}`, description: 'One example of the skill.', note: 'Made to run one example of the skill.' });
  kit.part(p, { id: 'name', type: 'textbox', note: 'A name to look up.', x: 0, y: 0, w: 10 });
  kit.part(p, { id: 'pick', type: 'dropdown', options: ['a'], note: 'A choice.', x: 11, y: 0, w: 8 });
  kit.part(p, { id: 'go', type: 'button', text: 'Go', style: 'primary', note: 'Runs the example.', x: 20, y: 0, w: 4 });
  kit.part(p, { id: 'again', type: 'button', text: 'Again', note: 'A second button.', x: 25, y: 0, w: 4 });
  kit.part(p, { id: 'out', type: 'label', text: '', note: 'Shows the result.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'list', type: 'table', note: 'Shows rows.', x: 0, y: 4, w: 30, h: 6 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists what ran.', x: 0, y: 11, w: 30, h: 3 });
  kit.inside(p, 'again', ({ add, wire, SELF }) => { wire([SELF, 'clicked'], [add('status', { text: 'Again.', note: 'Says it ran.' }, 320, 80), 'run']); });
  kit.inside(p, 'go', (tools) => example({ ...tools, ...preamble(tools) }));
  return kit.Inside.problems(p);
}

// A function's body as the skill shows it: its own lines, without the first and last, unindented.
function bodyOf(fn) {
  const lines = fn.toString().split('\n').slice(1, -1);
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)[0].length));
  return lines.map((l) => l.slice(indent)).join('\n');
}

module.exports = { kit, KIT_FILE, run, preamble, bodyOf, NOTES: { ...require('./component-notes'), ...require('./component-notes-2') } };
