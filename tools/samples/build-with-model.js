// A page built with the model alone (no kit), compiled and written as a page file.
//   node build-with-model.js [out file]      run it from the Banana Studio folder, or set BANANA_REPO
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const REPO = process.env.BANANA_REPO || process.cwd();
const Inside = require(path.join(REPO, 'builder', 'inside', 'model.js'));

// 1. The outside: what the person sees. Sizes are grid cells.
let page = {
  title: 'Dog of the moment', description: 'Press the button to see a random dog.', group: 'My tools',
  note: 'Go inside the button: its click runs a call, and the picture address from the answer goes into the image.',
  host: 'https://example.com', path: '/banana/dog-of-the-moment', theme: 'light', grid: 24, version: '0.0.0',
  components: [
    { id: 'fetch', type: 'button', text: 'Another dog', style: 'primary', note: 'Fetches a random dog picture.', x: 0, y: 0, w: 8, h: 1 },
    { id: 'picture', type: 'image', fit: 'contain', alt: 'A dog', note: 'Shows the picture.', x: 0, y: 2, w: 16, h: 10 },
    { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 13, w: 30, h: 3 },
  ],
};

// 2. The inside of the button: two components and two wires.
const owner = page.components[0];
let g = Inside.insideOf(owner);
const add = (kind, props, x, y) => { g = Inside.addNode(g, kind, { props, x, y }); return g.nodes[g.nodes.length - 1].id; };
const call = add('request', { url: 'https://dog.ceo/api/breeds/image/random', note: 'Asks for a random dog picture.' }, 320, 80);
const put = add('set', { target: 'picture', note: 'Puts the picture address into the image.' }, 620, 80);
g = Inside.connect(g, [Inside.SELF, 'clicked'], [call, 'run'], { owner });
g = Inside.connect(g, [call, 'json.message'], [put, 'value'], { owner });
page = Inside.setInside(page, owner.id, g);

// 3. Compile: writes the steps and wired texts. Stop on any problem.
const { page: compiled, problems } = Inside.compile(page);
if (problems.length) {
  for (const p of problems) console.error(`${p.part}: ${p.text}`);
  process.exit(1);
}

// 4. Save. Then: node tools/check-page.js --strict <file>
const out = process.argv[2] || path.join(REPO, 'pages', 'dog-of-the-moment.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(compiled, null, 2)}\n`);
console.log(`wrote ${out}`);
