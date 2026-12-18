# 🍌 Banana Studio

Build small web tools from ready-made parts (text boxes, buttons, tables, ...), wire them to a site's APIs, and export each page as one Tampermonkey userscript. The exported page runs in your browser with the sign-in you already have there, so it needs no server and no terminal.

```
builder (drag parts, wire them, try real calls)  ->  pages/my-tool.json  ->  Export  ->  dist/my-tool.user.js  ->  Tampermonkey
```

> **A redesign is in progress.** How logic is wired is changing: the outside of a part will only be its look and feel, and the inside of each part will hold wired components that say what happens. Until that lands, steps are edited as a list in a part's Settings, as described below.

## Start

```bash
cd banana-studio
node server.js          # or: npm start
```

Node 20 or newer; nothing to install. Open http://127.0.0.1:7788 in Chrome. Stop the server with Ctrl+C. `BANANA_PORT=7790 node server.js` uses another port.

Your own pages (`pages/`), exports (`dist/`) and libraries (`libs/`) stay on your machine: git ignores them.

## The bridge

A page on 127.0.0.1 can't call other sites with your sign-in by itself. The bridge is a userscript that lets the builder's preview do that through Tampermonkey, and that shows the designer on a site when you design parts on it. Install it once:

1. Tampermonkey must be in Chrome, with **Allow User Scripts** on (`chrome://extensions`, Tampermonkey, **Details**).
2. In the builder, click the red **Bridge: off** button at the top right. Tampermonkey shows its install page. Click **Install**.
3. Reload the builder. The button turns blue: **Bridge: on**.

The bridge runs on every site but does nothing there unless the builder opened that tab to design on it. The first time it calls a site, Tampermonkey asks whether to allow it. When the button says **Bridge: update**, click it, **Reinstall**, and reload the builder.

The practice site (below) needs no bridge.

## Pages

A page is one JSON file, `pages/<name>.json`. The builder saves every change to it within a second, and shows changes made to the file by an editor or an agent at once. If the file changes while you have an unsaved edit, the builder asks which to keep.

There are two kinds:

- **A page of its own** lives at a made-up address on a site (`host` + `path`, like `https://example.com/banana/my-tool`). The userscript replaces that site's "Not Found" page with yours. Calls to that site use the page's own `fetch`; calls to other sites go through Tampermonkey.
- **Parts on an existing site** (`"kind": "site"`) puts buttons, panels and badges onto the site's real pages: in the page, floating over it, or fixed on screen. `match` lists the addresses it runs on.

In the builder:

1. Click **New**, name the page, and drag parts from the left onto the grid. Drag to move, drag an edge to resize. Click a part to set it up under **Settings**; click empty space for the page's own settings.
2. Select a button and add steps under **When clicked**: call an API, put a value into a part, fill a dropdown, If, For each, run your own JavaScript, and more. **Insert value** lists every value a text can show and writes the `{{ }}` for you. **Test this call** shows a call's answer as a tree; click a field to wire it to a part.
3. **Wires** (top) draws what feeds what. **Run** (top) makes the page work as it will after export; **Design** takes you back.
4. For a page on a site, **Design on the site** opens the site in its own tab with a small box of parts to drag onto it.

The **Help** tab in the builder has the longer version. The full format (every part, every step, everything inside `{{ }}`, parts on a site, ready recipes) is in `skill/banana-studio/references/`.

```json
{
  "title": "Team lookup",
  "host": "https://example.com",
  "path": "/banana/team-lookup",
  "theme": "light",
  "grid": 24,
  "version": "0.0.0",
  "components": [
    { "id": "alias", "type": "textbox", "x": 1, "y": 1, "w": 10, "h": 1 },
    { "id": "lookup", "type": "button", "text": "Look up", "x": 12, "y": 1, "w": 5, "h": 1,
      "onClick": [
        { "do": "request", "url": "/api/people/{{alias | trim}}", "as": "person" },
        { "do": "set", "target": "who", "value": "{{person.json.name}}" }
      ] },
    { "id": "who", "type": "label", "text": "Nobody yet", "x": 1, "y": 3, "w": 16, "h": 1 },
    { "id": "status", "type": "status", "x": 0, "y": 5, "w": 18, "h": 3 }
  ]
}
```

Check a page without the builder: `npm run check -- pages/<name>.json` (`--all` for every page). `node tools/try.js "{{a + b}}" '{"a": 1, "b": 2}'` works out any `{{ }}` value.

## Exports

**Export** writes `dist/<name>.user.js` and raises the page's version, so Tampermonkey sees each export as an update. The script holds the page, a copy of the runtime, the page's own JavaScript steps as real functions, and any libraries it lists. It loads nothing from the internet.

- `@match` is the page's own address (or a site page's `match` list).
- `@connect` lists exactly the other sites the page's calls and pictures name; `*` only when an address comes from a value. No host is added that the page doesn't name.
- When a call is sent on to a sign-in page, the status bar says so: open that site in a tab once, then try again.

On the **Export** tab, **Install in Tampermonkey** tries it in your browser, **Open the page** goes to its address, and **Copy script** copies the text for sharing.

One difference between the preview and an export: in the preview every call to another site goes through Tampermonkey. In an export, calls to the page's own site use the page's `fetch`, which sends the site's normal `Origin` header. A site that checks `Origin` may answer differently in the preview.

## The practice site

The server comes with a made-up "Team Directory" under http://127.0.0.1:7788/practice, for trying things without a real site. Everyone in it is invented (twelve people, like `mchen`, Maya Chen), and it needs no sign-in and no bridge.

| Address | What |
|---|---|
| `/practice`, `/practice/people/<alias>`, `/practice/tickets` | pages, for parts on an existing site (`h1.name`, `tr.person-row`, `#search`) |
| `/practice/api/people` (`?team=`, `?q=`), `/practice/api/people/<alias>` | people as JSON; an unknown alias answers 404 |
| `/practice/api/tickets` (`?state=`), `/practice/api/tickets/<id>` | ten tickets; `POST .../close`, `.../reopen` and `/practice/api/reset` change them in memory only |
| `/practice/api/token`, `POST /practice/api/secure-search` | a search that wants a token fetched first |
| `POST /practice/api/graphql` | `operationName` `Person` or `Team` |
| `/practice/photo/<alias>.svg`, `/practice/badge/<alias>.svg` | pictures; the badge only answers the site's own pages |
| `/practice/recording.json` | a made-up Kiro Recorder recording, for **Call an API from a recording** |

To use it, give a page the builder's own address as its site (`"host": "http://127.0.0.1:7788"`) and call addresses that start with `/practice/`. A page tried in the builder can reach the practice site on this server, and nothing else on it.

## Factory presets

`factory/` holds the pages that come with Banana Studio: many small presets, one idea each, in chapters (parts and looks, events, values and wires, math, logic, text, calls, lists and tables, doing things, script, parts on an existing site, small complete tools). Each one starts with a card that says what it is for, what goes in, what comes out and when to use it. Open one, press Run, and go inside its parts.

On its first start the server copies them into `pages/`, each in its chapter's group (`Factory 07 · Calls`); from then on they are yours to change, export or delete. A preset you delete stays deleted; **Help** → **Bring back the Factory presets** puts back the deleted ones and leaves the rest alone.

The presets call public practice sites that need no key and no sign-in. `npm run endpoints` tries each of those addresses live. The files are written by the makers in `factory/src/` (`node factory/src/make.js` rewrites them all), so change a maker, not a preset's file.

## Building pages with an agent

`skill/banana-studio/` is a skill for AI agents (Kiro and others) that build pages for you: the page format, every part and step, recipes, the mistakes to avoid, and how to check a page before showing it. `npm run install-skill` copies it into `~/.kiro/skills/banana-studio`; `node tools/install-skill.js --to <a skills folder>` puts it elsewhere. `AGENTS.md` is for agents changing Banana Studio itself.

## Tests

```bash
npm test
```

runs three files, each of which also runs alone:

- `node tests/logic.test.mjs`: the runtime's helpers, page checks, the checker, the skill's claims, and the export, in Node.
- `node tests/factory.test.mjs`: the Factory presets: every one passes `factory/src/verify.js`, names and groups by chapter, the intro card, what they cover, the sites they call, and that the makers write the files byte for byte. No internet.
- `node tests/server.test.mjs`: the server from a throwaway copy on a free port: its safety checks, the pages API, libraries, the Factory presets, the practice site.
- `node tests/browser.test.mjs`: the builder end to end in its own headless Chrome (it needs Google Chrome; set `CHROME` to its path when it isn't in /Applications), with real mouse and key events, against stand-in sites the test starts itself.

The tests write their own small pages (`tests/sample-pages.mjs`) into temporary folders. They never read or change your `pages/`.

## How it's built

| Path | What |
|---|---|
| `runtime/banana.js` | The parts and the step runner. No dependencies. The builder's preview and every export use this same file. |
| `server.js` | The local server: builder files, the pages API, live updates, export, the practice site. Node's own modules only. |
| `lib/export.js` | Turns a page into a userscript, and builds the bridge. |
| `lib/check.js`, `tools/check-page.js`, `tools/try.js` | The page checker and the `{{ }}` tryout. |
| `lib/practice.js` | The practice site. |
| `builder/` | The builder: the palette, the grid, Settings, Run mode, Export. Plain JavaScript, no build step. |
| `bridge/bridge-template.js` | The bridge userscript; the server serves it at `/bridge/banana-bridge.user.js` with the runtime inside. |
| `factory/` | The Factory presets. |
| `skill/banana-studio/` | The skill for agents. |
| `pages/`, `dist/`, `libs/` | Yours: pages (deleted ones go to `pages/.trash`), exports, libraries. Not in git. |

Safety built in, so websites can't use the builder against you:

- The server listens on 127.0.0.1 only.
- Its API only answers the builder page: it checks the `Host`, `Origin` and `Sec-Fetch-Site` headers and needs an `X-Banana` header that other websites can't send.
- The builder can't be shown inside another site, and its page forbids `eval`. A page's own JavaScript only runs as functions the server wrote into `/code/<page>.js`, which answers only a `<script>` tag on the builder's own page.
- Libraries are fetched only from https addresses on the internet (never this machine or a bare IP), checked to be a script, and kept with their SHA-256. Every export carries its own copy.
- The bridge only takes orders from the builder page.
- A save never overwrites a page file that changed on disk since the builder loaded it: the builder asks first.

## Credits

Made by Srivatsa Kannan.
