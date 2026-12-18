# For AI agents working on Banana Studio

This file is for agents that change Banana Studio itself. To build pages for a person, load the skill in `skill/banana-studio/SKILL.md` instead. Read `README.md` first.

Linux first: the supported system is Linux with Node 20 or newer and Chromium or Google Chrome. Don't add anything that only works on another system.

## How it fits together

A page is one JSON file in `pages/`. It has two layers:

- **Outside**: the parts people see and their look (place, size, text, color). The builder's grid and Look tab edit this.
- **Inside** each part (and the page itself): a small graph of components, wires and pins, kept under `inside`. It says what the part does.

The model compiles the inside into what the runtime runs: ordered step lists on the part's events, and `{{ }}` values in its texts. `runtime/banana.js` draws the page and runs those steps, in the builder's Run mode and in every export. Export writes `dist/<page>.user.js`.

## Layout of the repo

| Path | What |
|---|---|
| `server.js` | The local server at http://127.0.0.1:7788: builder files, the pages API, live updates, export, the practice site, copying the Factory presets into `pages/`. Node's own modules only. |
| `runtime/banana.js` | The parts and the step runner. No dependencies. Every exported userscript carries a copy. |
| `lib/export.js` | Turns a page into a userscript, and builds the bridge. |
| `lib/check.js` | The page checker behind `tools/check-page.js`. |
| `lib/practice.js` | The practice site under `/practice`: twelve made-up people, ten tickets, pages and an API, no sign-in. |
| `bridge/bridge-template.js` | The bridge userscript. The server serves it with the runtime inside. |
| `builder/index.html`, `builder.js`, `builder.css` | The outside: the palette, the grid, the Look tab with **Go inside ›** and **Pinned**, Design and Run, JSON, Export, Help. |
| `builder/inside/model.js` | The inside model (the global `Inside`): the catalog of component kinds, the editing functions, `canConnect`, `problems`, and the compiler to steps and values. No screen, no runtime. Its API is in `docs/inside-api.md`. |
| `builder/inside/canvas.js`, `inside.css` | The inside canvas (the global `InsideView`): nodes, dots, wires, the palette **Inside components**, the breadcrumb and legend. |
| `builder/inside/panel.js`, `panel.css` | The inside's right panel: **Details** and **Help**, More options, Last run, Test this call, the list of problems. |
| `builder/inside/motion.js` | Motion for the canvas. It only listens to the canvas's events and animates what the canvas drew. |
| `builder/vendor/` | Third-party files for the builder only: GSAP 3.15.1 and MotionPathPlugin. See its `README.md`. |
| `factory/` | The 65 Factory presets (`factory-CC-NN-slug.json`, 12 chapters). |
| `factory/src/` | Their makers: `kit.js` (build a page with the model, check it, save it), one or two `chCC*.js` per chapter, `verify.js` (the rules every preset passes), `make.js` (runs them all). |
| `skill/banana-studio/` | The skill for agents that build pages: `SKILL.md` and `references/`. |
| `tools/` | `check-page.js`, `try.js`, `install-skill.js`, `try-endpoints.js`, and the skill's makers and checks (below). |
| `tests/` | The tests (below). |
| `docs/inside-api.md` | The model's API with examples. |
| `pages/`, `dist/`, `libs/` | The person's own pages, exports and libraries. Not in git. Don't edit `dist/`. |

## Rules

- **No `eval`, no `new Function`**, no code fetched at run time, anywhere. A page's Script components run as functions the server writes out (`lib/export.js`).
- **127.0.0.1 only.** The server listens there and keeps its `Host`, `Origin`, `Sec-Fetch-Site` and `X-Banana` checks. Don't add a route or loosen a check without being asked. A save carries `X-Banana-Base`; keep the 409 that refuses to overwrite a file changed on disk.
- **Libraries only under `builder/vendor/`**, as local files, loaded by the builder only. `runtime/banana.js` and every export stay free of them. Each of `canvas.js`, `panel.js` and `motion.js` must still work when the others or GSAP are missing.
- **Compile is one way.** The inside is the source; the steps and `{{ }}` texts on a part are made from it by `Inside.compile`. Never hand-edit compiled steps, in a page, a preset or a test. Change the inside (`Inside.setInside`, or the kit) and compile again. A part with old steps and no inside gets them brought in on first edit through `Inside.insideOf`, which never drops them.
- **Presets come from their makers.** Change `factory/src/chCC*.js` and run `node factory/src/make.js`. Never edit a `factory/*.json` file by hand. A new public endpoint goes on the allowlist in `tests/factory.test.mjs` and into `tools/try-endpoints.js`.
- **The skill can't fall behind.** When you add a part type, a component kind, a field, a filter, a problem code or a name a Script gets, run `node tools/make-skill-tables.js && node tools/run-recipes.js --write && node tools/check-skill.js`. Also add new fields to `lib/check.js`, or the checker calls them a typo.
- **No backward-compatibility code.** This is a proof of concept: change a format outright and update every reader and test.
- **Public repo privacy.** Nothing from anyone's employer goes in: no company names, internal sites, tools or addresses, no real people's names or aliases, no home-folder paths. Use the practice site's made-up people and `example.com`. `tools/check-skill.js` scans the skill for this; scan your own diff before a commit.
- **Words people read** are plain and short, with no jargon and no em-dashes. Use inclusive terms (allowlist, denylist, main, primary). The screen words are fixed: Design and Run, Look, Go inside ›, Pinned, Inside components, Details and Help.
- **Wire colors are fixed**: event violet dashed, text sky blue, number amber, yes/no green, list pale with beads, whole answer light gray. A pinned pin is white. `Inside.typeOf` gives the type.
- Plain JavaScript, no build step. Run `node --check <file>` after each edit. Files in `builder/` and `runtime/` are read from disk on each request; a change to `server.js` or `lib/` needs a server restart.

## Tests

`npm test` runs every file in order. Run one file at a time while you work, and never two browser files at once. A test that needs a server starts its own on a free port, and a browser test starts its own headless browser with a throwaway profile. Tests never read the person's `pages/` and never touch a real site or the person's own browser. Set `CHROME` to the browser's path when it isn't in a usual place.

| Run | What it covers |
|---|---|
| `node tests/logic.test.mjs` | Node, no browser. The runtime's helpers, page checks, the checker, the skill's claims (it runs `tools/check-skill.js`), export and versions. |
| `node tests/inside.test.mjs` | Node. The inside model: the catalog, the editing functions, and the compiler. Compiled pages are checked as exact steps and by running them in the real runtime. |
| `node tests/factory.test.mjs` | Node, no internet. Every preset passes `factory/src/verify.js`; names, groups, the intro card, what they cover, the sites they call, and that the makers write the files byte for byte. |
| `node tests/skill-install.test.mjs` | Node, temp folders. `tools/install-skill.js` installs only where `--to` says and nowhere by default. |
| `node tests/server.test.mjs` | The server: its safety checks, the pages API, libraries, the Factory presets, the practice site. |
| `node tests/browser.test.mjs` | Browser. The builder's outside end to end with real mouse and key input, and an exported userscript on a stand-in site. |
| `node tests/inside-ui.test.mjs` | Browser. The inside canvas, driven with real mouse and key input. |
| `node tests/inside-panel.test.mjs` | Browser. The inside's right panel, over a stand-in for the canvas. |
| `node tests/inside-motion.test.mjs` | Browser. Motion, over a stand-in canvas that sends the canvas's events. |
| `node tests/inside-flow.test.mjs` | Browser. The whole journey with the real canvas, panel and motion together. `BANANA_SHOTS=<folder>` saves a picture of each stage. |

`tests/sample-pages.mjs` holds the small pages the tests write into their temporary folders.

Other checks:

- `node tools/check-skill.js`: the skill names everything the product has, and every example, recipe and sample in it runs.
- `node tools/run-recipes.js`: builds each recipe in `tools/recipes/` through the kit. `--write` remakes `references/recipes.md`.
- `node tools/make-skill-tables.js --check`: exits 1 when a made part of the skill is out of date.
- `npm run endpoints`: tries the presets' public endpoints live. It needs the internet, so it is not part of `npm test`.
- `node tools/check-page.js pages/<name>.json` (`--all`, `--strict`): checks a page. `node tools/try.js "{{a + b}}" '{"a": 1, "b": 2}'` works out a value.

Browser tests drive the page with real input events (CDP `Input.dispatchMouseEvent`), because made-up pointer events can't take pointer capture. In a sandboxed shell the browser tests already pass `--no-sandbox`.

## Good to know

- The canvas never writes the page directly. It goes through the builder's `change()`, which gives undo, saving and redrawing.
- If the person has the page open with an edit that isn't saved yet, the builder asks which to keep when the file changes on disk. Tell them when you change a page they have open.
- Places and sizes (`x`, `y`, `w`, `h`) are in grid cells. A part inside a panel or group box is one whose box lies within it.
- On a page of parts on a site (`"kind": "site"`), `match` lists where it runs and each top part has a `place`.
- The server copies presets into `pages/` on the first start. `pages/.factory.json` lists the ones copied once, so deleted ones stay deleted until **Bring back the Factory presets**.
