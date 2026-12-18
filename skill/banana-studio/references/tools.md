# Tools

Everything here is run from the Banana Studio folder (the one with `server.js`). It needs Node 20 or newer and nothing else: there is nothing to install and no build step.

## Start the builder

```bash
npm start            # the same as: node server.js
```

Open http://127.0.0.1:7788 in Chrome or Chromium. Stop the server with Ctrl+C. `BANANA_PORT=7790 npm start` uses another port. The server listens on this machine only.

- A page file `pages/<name>.json` opens at `http://127.0.0.1:7788/#<name>`.
- The builder shows a change to the file within a second. If the person has an unsaved edit in the builder at that moment, it asks them which to keep: tell them when you changed a page they have open.
- The server comes with a made-up practice site under http://127.0.0.1:7788/practice (twelve invented people, tickets, an API, no sign-in), for trying things without a real site.

## Build a page with the model

`builder/inside/model.js` is the model of the inside. In Node: `const Inside = require('./builder/inside/model.js')`. It needs nothing else.

| Function | In short |
|---|---|
| `Inside.catalog` | Every kind of component: `groups` (as the palette shows them) and `kinds` (fields, outputs, defaults). |
| `Inside.selfPorts(owner)` | What a part (or the page) gives and takes. |
| `Inside.insideOf(owner)` | The inside of a part or the page, ready to edit (an empty one when it has none). |
| `Inside.addNode(inside, kind, { props, x, y })` | A new inside with one more component: the last one in `nodes`. |
| `Inside.setField(inside, nodeId, field, value)` | Sets one field of a component. |
| `Inside.canConnect(inside, from, to, owner)` | `{ ok: true }` or `{ ok: false, why }`. |
| `Inside.connect(inside, from, to, { at, key, owner })` | A new inside with the wire and the gap it fills. Throws with a plain sentence when the two can't be wired. |
| `Inside.disconnect(inside, wireId)`, `Inside.removeNode(inside, nodeId)` | Without that wire, or without that component and its wires. |
| `Inside.pin(inside, nodeId, field, name)` | Shows a field outside, under **Pinned**. |
| `Inside.setInside(page, ownerId, inside)` | A copy of the page with that inside put in (`"@page"` for the page's own). |
| `Inside.compile(page)` | `{ page, problems }`: the page to save, and what is wrong with the wiring. |
| `Inside.problems(page)` | Only the problems. |
| `Inside.importPage(page)` | An old page (step lists, no inside) brought in. |
| `Inside.typeOf`, `Inside.exprOf`, `Inside.outputsOf`, `Inside.fieldsOf`, `Inside.kindOf` | Look things up: an output's type, the `{{ }}` text that reads it, a component's outputs and fields. |

Every function returns a new value and changes nothing it was given. The whole list, with a run example for each, is `docs/inside-api.md` in the product.

A whole page built this way (this file is run by the skill's own check):

<!-- made:sample-model -->
```js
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
```
<!-- /made:sample-model -->

## Build a page with the kit

`factory/src/kit.js` wraps the model for scripts: less to write, and it refuses a page that isn't good. `SKILL.md` has a whole script; `recipes.md` has fourteen more.

| Function | What it does |
|---|---|
| `kit.page({ file, title, description, note, group, width, site, theme })` | Starts a page of its own on `https://example.com` at `/banana/<file>`. `file` must look like `factory-07-02-a-slug`. For parts on an existing site give `site: { host, match, designUrl }`. Throws when `title`, `description` or `note` is missing. |
| `kit.card(p, { for, in, out, when, title, place, status })` | The intro card on top: a panel with the four beats. Parts move below it. On a site page, `place` says where the panel sits (default: fixed, bottom right) and `status: true` puts the status bar inside it. |
| `kit.part(p, { id, type, note, x, y, w, h, ... })` | Adds an outside part. `y` counts from under the card. Throws without `id`, `type` or `note`, and when the id is taken. |
| `kit.inside(p, ownerId, ({ add, wire, pin, SELF }) => { ... })` | Wires the inside of a part, or of the page with `kit.PAGE`. `add(kind, props, x, y)` returns the new component's id and throws when `props.note` is missing. `wire(from, to, { at, key })` is `Inside.connect`. `pin(node, field, name)` is `Inside.pin`. |
| `kit.save(p, dir)` | Compiles, throws on any problem of the model and on any PROBLEM or LOOK AT line of `check-page.js --strict`, then writes `<dir>/<file>.json`. Returns `{ file, check }`. |
| `kit.Inside`, `kit.PAGE`, `kit.SELF`, `kit.REPO` | The model, `"@page"`, `"@self"`, and the folder of the product it found. |

The kit finds the product in the folder it sits in, else in the folder named by `BANANA_REPO`.

## Check a page: `tools/check-page.js`

```bash
node tools/check-page.js pages/my-page.json     # or just: my-page
node tools/check-page.js my-page --strict       # things to look at count as failures too
node tools/check-page.js my-page --json         # the same as JSON
node tools/check-page.js --all                  # every page in pages/
```

| Line starts with | Means | What to do |
|---|---|---|
| `PROBLEM` | The export would refuse the page: an unknown part type, a missing field, code that doesn't compile, a missing library. | Fix it. Exit code 1. |
| `LOOK AT` | It would work, but something is off: parts that overlap, a part sticking out of its panel, a `{{name}}` nothing provides, a field that looks like a typo, no status bar, a part or component without a note, a call that may change data with no Ask to confirm, a site part without a `place`, two main buttons. | Fix it too. With `--strict` these give exit code 1. |
| `NOTE` | Facts to pass on: how many parts and steps, the page's address, which other sites it reaches (Tampermonkey asks the person to allow each the first time), calls that may change data. | Tell the person. |

`--strict` is the bar for a page you hand over. The checker reads the compiled page, so compile first. It does not look at the wiring itself: that is `Inside.problems`.

## Try a value: `tools/try.js`

Works out a `{{ }}` value without the builder, against values you give it. Use it to see what a compiled text will give for a real answer.

```bash
node tools/try.js "{{rows | where('price', top, 'lt') | count}}" '{"rows": [{"price": 5}, {"price": 30}], "top": "20"}'
node tools/try.js --file answer.json "{{response.json.products | pick('title') | join(', ')}}"
node tools/try.js --url "https://example.com/search?q={{word}}" '{"word": "red phone"}'
```

- The JSON is what the page would hold: part ids, kept names, call answers.
- `--file answer.json`: the file is a call's answer, kept as `response` (`response.json` is that JSON). Save an answer with `curl -s <address> > answer.json`.
- `--url`: works the text out as a call's address, with values URL-encoded.
- It works out values only. It doesn't run actions or code.

## The bridge

A page on 127.0.0.1 can't call other sites with the person's sign-in by itself. The bridge is a userscript that lets the builder's preview do that through Tampermonkey, and that shows the designer on a site. The person installs it once:

1. Tampermonkey must be in the browser, with **Allow User Scripts** on (the extensions page, Tampermonkey, **Details**).
2. In the builder, click the red **Bridge: off** button at the top right. Tampermonkey shows its install page. Click **Install**.
3. Reload the builder. The button turns blue: **Bridge: on**.

The first time a page calls a site, Tampermonkey asks whether to allow it. The practice site needs no bridge.

## Export

**Export** in the builder writes `dist/<name>.user.js` and raises the page's version, so Tampermonkey sees each export as an update. The script holds the page, a copy of the runtime, Script components' code as real functions, and any libraries the page lists. It loads nothing from the internet.

- On the **Export** tab: **Install in Tampermonkey** tries it in the browser, **Open the page** goes to its address, **Copy script** copies the text for sharing.
- Don't edit `dist/`. Every export rewrites it.
- One difference from the preview: in an export, calls to the page's own site use the page's own `fetch`; calls to other sites go through Tampermonkey. In the preview every call to another site goes through the bridge.

## Tests

```bash
npm test
```

Runs the logic tests, the inside model's tests, the server's tests and the browser tests, one after the other. The browser tests start their own servers on free ports and their own headless browser with a throwaway profile. Run one file at a time with `node tests/<file>`.

## Put the skill where an agent finds it

```bash
node tools/install-skill.js --to <the agent's skills folder>
```

Copies this skill into `<that folder>/banana-studio` and writes `project-path.txt` beside `SKILL.md`, holding the path of the Banana Studio folder. Always give `--to`: without it the script changes nothing and prints how to use it. Run it again after the skill changes. The skill is plain files: copying the folder by hand works the same.

## On Linux

- Chromium works, for the builder and for the tests. The tests look for Chrome or Chromium in the usual places (`/usr/bin/google-chrome`, `/usr/bin/chromium`, `/usr/bin/chromium-browser`, `/snap/bin/chromium`). Set `CHROME` to the browser's path when it is somewhere else.
- Tampermonkey is installed from the browser's extension store, the same as anywhere.
- Paths in this skill are relative to the Banana Studio folder. Nothing here depends on a home folder or on one agent's own folders.
