# For AI agents working on Banana Studio

Read `README.md` first. In short: pages are JSON files in `pages/`, `runtime/banana.js` draws them and runs their actions, `server.js` serves the builder at http://127.0.0.1:7788, and Export writes `dist/<page>.user.js`. The user designs pages in the builder by dragging components; you can change the same pages by editing their files.

## Making or changing a page

- Edit `pages/<name>.json` directly. The builder (if open) shows the change within a second and keeps what was typed into the page.
  If the user has an edit there that isn't saved yet (the builder saves 600 ms after each edit), the builder asks them which to keep and saves nothing until they choose. So tell them when you've changed a page they have open.
- The format, components and steps are in `skill/banana-studio/references/` (`components.md`, `steps.md`, `expressions.md`, `site-pages.md`, `recipes.md`). The builder's Help tab has the short version.
- Places and sizes (`x`, `y`, `w`, `h`) are in grid cells. The page is as wide as its parts reach, or as its optional `width` (cells) when that is wider (`Banana.pageSize(page)`); a part is centered left to right when `2 * x + w` equals that width. Exported pages are centered in the window. A component inside a panel or group box is one whose box lies within it; moving the panel in the builder moves it too.
- Check a page without a browser:
  `node -e "const {loadRuntime}=require('./lib/export.js');const p=require('./pages/<name>.json');console.log(loadRuntime().Banana.validate(p))"`
- In the builder, **Call an API from a recording** does this for the user: `Banana.recordingCalls(recording)` lists the useful calls and `Banana.fromRecording(call)` turns one into a request step plus its recorded answer. Use the same functions rather than copying headers by hand.
- To find a site's calls, read a Kiro Recorder file (`~/Downloads/kiro-recordings/*.json`): its `network` list has each call's method, URL, headers and body. Some sites need an anti-forgery header: fetch it with a `"once": true` request first (the practice site has one to try: `/practice/api/token`, then `POST /practice/api/secure-search`).
- A page's `"group"` is its group in the builder's Pages list. The tests write their own small pages (`tests/sample-pages.mjs`) into throwaway folders; they never read the user's `pages/`.
- The practice site (`lib/practice.js`, served under `/practice`) is a made-up team directory: twelve invented people, ten tickets, pages and an API, no sign-in. Examples, presets and tests call it instead of a real site.
- `factory/` holds the Factory presets that ship (group "Factory"; every part and step has a `"note"`; files named `factory-NN-word.json`, titles starting `NN · `). The server copies them into `pages/` on the first start; `pages/.factory.json` lists the ones already copied once (so deleted ones stay deleted), and `POST /api/factory/restore` (Help → Bring back the Factory presets) puts deleted ones back. `factory/libs/` holds libraries they use. Presets call only the practice site or made-up `example.com` addresses; `npm test` checks they validate, are fully noted and export.
- Don't edit `dist/`. It's rewritten by every export.
- The user's Chrome is reachable with the chrome-devtools MCP (`/cdp`): open http://127.0.0.1:7788/#<name> to see the page in the builder. **Run** (top) makes the page usable; **Test this call** (on a selected button's call) tries one call.

- A `"do": "code"` step holds JavaScript in `code` (with `input`, `as`). It's a function body with `input, values, get, set, request, log, wait, site, row`. Check it with `node -e "const e=require('./lib/export.js');console.log(e.codeProblems(require('./pages/<name>.json'), e.loadRuntime().Banana))"`. A page's `libraries` names files in `libs/`.
- `Banana.flows(page)` lists the builder's wires (`from`, `to`, `kind`: in, out or run, `name`).

- **Building pages for the user: load the skill** in `skill/banana-studio/SKILL.md` (installed as `banana-studio`), and check each page with `node tools/check-page.js pages/<name>.json`.

## Changing the framework
- When you add a component, step or field, also add its fields to `lib/check.js` (STEP_FIELDS, PART_FIELDS, PAGE_FIELDS), or the checker calls it a typo.
- When you add a component, step, filter or code-step name, describe it in `skill/banana-studio/references/` too: `npm test` fails until the skill mentions it. Keep the skill's examples real (its skeleton is checked by the tests).

- `runtime/banana.js` must stay dependency-free and must not load code from the internet: every exported userscript embeds it. Never add `eval`/`new Function` there or in the builder: code steps run as functions written out by `lib/export.js` (`codeTable`).
- Keep `server.js` on Node's built-in modules, listening on 127.0.0.1 only, with its Host, Origin, Sec-Fetch-Site and `X-Banana` checks. A save carries `X-Banana-Base` (a fingerprint of the text the builder loaded); keep the 409 that refuses to overwrite a file changed on disk.
- The bridge is built by the server from `bridge/bridge-template.js` with the runtime inside (`buildBridge` in `lib/export.js`). On the builder (it has `<meta name="banana-builder">`) it must only accept messages from its own page's origin. On sites it stays idle unless a design request for that site is fresh (2 minutes) in its own Tampermonkey storage; the builder and the site tab talk only through that storage.
- Pictures: an Image part whose direct load fails calls `opts.fetchImage(src)` (the builder: the bridge with `binary: true`; exports: `GM_xmlhttpRequest` with `responseType: 'arraybuffer'`), which returns a `data:image/...` address. The builder's calls to the page's own site carry `Referer` (the page's address) and, when not GET, `Origin`.
- Pages on a site (`"kind": "site"`): `match` lists where they run, each top part has `place` (`in` with `anchor` + `where`, `float` with optional `anchor` + `dx`/`dy`, or `fixed` with `left`/`right`/`top`/`bottom`), and parts inside a panel are the ones whose cells lie inside it on the board. The runtime draws them with `Banana.mount(null, page, { site: true })`; `Banana.designSite` is the on-site designer.
- The builder (`builder/`) is plain JavaScript with no build step. Files there and in `runtime/` are read from disk on each request: reload the page to see a change. Changes to `server.js` or `lib/` need a server restart.
- A redesign of how logic is wired is in progress (the outside of a part is its look and feel; the inside is wired components). Until it lands, the step list in Settings is how steps are edited.
- Nothing internal to anyone's employer goes into this repository: no company site names or addresses, no real people's aliases or names. Use the practice site's made-up people and `example.com`.
- Run `npm test` after a change: logic, server, and an end-to-end run in a throwaway headless Chrome that drags, clicks and types with real input events (CDP `Input.dispatchMouseEvent`; synthetic pointer events can't take pointer capture). Inside a sandboxed agent shell the browser test already passes `--no-sandbox`.
