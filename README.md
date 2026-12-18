# 🍌 Banana Studio

**New here? Start with the guide:** [Getting started](docs/getting-started.md)

Build small web tools from ready-made parts (text boxes, buttons, tables, ...), wire up what they do, and export each page as one Tampermonkey userscript. The exported page runs in your browser with the sign-in you already have there, so it needs no server and no terminal.

```
builder (place parts, go inside, wire them, try real calls)  ->  pages/my-tool.json  ->  Export  ->  dist/my-tool.user.js  ->  Tampermonkey
```

## Two layers

**Outside** is what people see. You drag parts onto a grid and set how each one looks in the **Look** tab: its text, size, color. Nothing else is set there.

**Inside** each part is what it does. Select a part and click **Go inside ›**, double-click it, or press Enter. You land on a dark canvas with the part's own box on the edge (**This button**, **This text box**, ...) and a list of **Inside components** on the left: Call an API, If, Compare, Join text, math, Open a link, Script and more. You wire them together the way the values flow. A button sends out an event, **clicked**. Wire it to Call an API, and wire a field of the answer to a label. Each wire shows where a value comes from and where it goes.

The page has an inside of its own (when it opens, and its timer). Reach it from **Go inside ›** in the page's settings. Esc or the back arrow takes you outside again.

### Wire colors

| Color | What travels on the wire |
|---|---|
| violet, dashed | an event (something happened: clicked, changed, done) |
| sky blue | text |
| amber | a number |
| green | yes or no |
| pale, with beads | a list |
| light gray | a whole answer, or anything |

The same colors mark the dots on each component, and the legend at the top of the canvas.

### Pins

Every setting inside has a small pin. Pin the ones you change often and they show under **Pinned** in the part's Look tab, so you can change them without going inside. A pinned pin is white. A value that arrives over a wire shows there as a colored pill.

### Trying it

**Run** (top) makes the page work as it will after export. **Design** takes you back. While you are inside in Run, the components light up as they run. **Test this call** in a call's details sends the call once and lists the fields of its answer, each with a dot to wire from.

### Pages made before the redesign

Older pages kept what a part does as a list of steps. They still run. The first time you go inside such a part, its steps are brought in as they are (as **Old steps**), and nothing is dropped.

## Start

Linux is the supported system. You need Node 20 or newer and Chromium or Google Chrome. There is nothing to install.

```bash
cd banana-studio
npm start               # or: node server.js
```

Open http://127.0.0.1:7788 in the browser. Stop the server with Ctrl+C. `BANANA_PORT=7790 npm start` uses another port.

Your own pages (`pages/`), exports (`dist/`) and libraries (`libs/`) stay on your machine: git ignores them.

## The bridge and Tampermonkey

Tampermonkey is a browser extension that runs userscripts. Install it from your browser's extension store and turn on **Allow User Scripts** for it on the browser's extensions page.

A page on 127.0.0.1 can't call other sites with your sign-in by itself. The bridge is a userscript that lets the builder do that through Tampermonkey, and that shows the designer on a site when you design parts on it. Install it once:

1. In the builder, click **Bridge: off** at the top right. Tampermonkey shows its install page. Click **Install**.
2. Reload the builder. The button now says **Bridge: on**.

The bridge runs on every site but does nothing there unless the builder opened that tab to design on it. The first time it calls a site, Tampermonkey asks whether to allow it. When the button says **Bridge: update**, click it, reinstall, and reload the builder.

The practice site (below) needs no bridge.

## Pages

A page is one JSON file, `pages/<name>.json`. The builder saves every change to it, and shows changes made to the file by an editor or an agent. The file holds the outside (the parts and their look), the inside of each part (components, wires, pins), and the steps and values the inside is turned into. That last part is written by the builder: don't edit it by hand. The format is in `skill/banana-studio/references/page-file.md`.

There are two kinds of page:

- **A page of its own** lives at a made-up address on a site (`host` + `path`, like `https://example.com/banana/my-tool`). The userscript shows your page at that address.
- **Parts on an existing site** puts buttons, panels and badges onto the site's real pages. **Design on the site** opens the site in its own tab so you can place parts on it.

## Exports

**Export** writes `dist/<name>.user.js` and raises the page's version, so Tampermonkey sees each export as an update. The script holds the page, a copy of the runtime, the page's own Script components as real functions, and any libraries the page lists. It loads nothing from the internet.

- `@match` is the page's own address (or the addresses a page on a site runs on).
- `@connect` lists only the other sites the page's calls and pictures name.

On the **Export** tab you can install the script in Tampermonkey, open the page, or copy the script to share it.

## The Factory presets

`factory/` holds 65 small presets in 12 chapters. Each one shows one idea:

| | | |
|---|---|---|
| 01 Parts and looks | 05 Logic | 09 Doing things |
| 02 Going inside: events | 06 Text | 10 Script |
| 03 Values and wires | 07 Calls | 11 Parts on an existing site |
| 04 Math | 08 Lists and tables | 12 Small complete tools |

Every preset starts with a **What this shows** card: what it is for, what goes in, what comes out, and when to use it. Open one, press Run, then go inside its parts to see the wiring.

On its first start the server copies the presets into `pages/`, each in its chapter's group (`Factory 07 · Calls`). From then on they are yours to change, export or delete. A preset you delete stays deleted. **Help**, then **Bring back the Factory presets**, puts back the missing ones and leaves the rest alone.

The presets that make calls use public practice endpoints that need no key and no sign-in. `npm run endpoints` tries each of those endpoints live.

The preset files are written by the makers in `factory/src/`. To change a preset for everyone, change its maker and run `node factory/src/make.js`, which remakes them all.

## The practice site

The server comes with a made-up "Team Directory" at http://127.0.0.1:7788/practice, for trying things without a real site. Everyone in it is invented (twelve people and ten tickets). It needs no sign-in and no bridge.

| Address | What |
|---|---|
| `/practice`, `/practice/people/<alias>`, `/practice/tickets` | pages, for parts on an existing site |
| `/practice/api/people` (`?team=`, `?q=`), `/practice/api/people/<alias>` | people as JSON; an unknown alias answers 404 |
| `/practice/api/tickets` (`?state=`), `/practice/api/tickets/<id>` | tickets; closing and reopening change them in memory only |
| `/practice/api/token`, `POST /practice/api/secure-search` | a search that wants a token fetched first |

To use it, give a page the builder's own address as its site (`"host": "http://127.0.0.1:7788"`) and call addresses that start with `/practice/`.

## Building pages with an agent

`skill/banana-studio/` is a skill for AI coding agents that build pages for you. It covers the page file, every outside part, every inside component, wires, recipes, and how to check a page before showing it. It is plain files and is not tied to one agent.

Install it by naming the folder where your agent keeps its skills:

```bash
node tools/install-skill.js --to <skills folder of your agent>
```

This copies the skill to `<that folder>/banana-studio` and writes `project-path.txt` there, which tells the agent where this project is. With no `--to` the command changes nothing and prints how to use it. Run it again after you pull a newer Banana Studio.

`AGENTS.md` is for agents that change Banana Studio itself.

## Tools

| Command | What it does |
|---|---|
| `npm run check -- pages/<name>.json` | `tools/check-page.js`: checks a page without the builder. `--all` checks every page, `--strict` also fails on things to look at. |
| `node tools/try.js "{{a + b}}" '{"a": 1, "b": 2}'` | Works out a `{{ }}` value. |
| `factory/src/kit.js` | The kit: a small library for scripts that build a page with inside components, check it and save it. The presets and the skill's recipes are built with it. |
| `node tools/check-skill.js` | Checks that the skill names everything the product has and that every example in it runs. |
| `node tools/run-recipes.js` | Builds every recipe of the skill and checks it. |

## Tests

```bash
npm test
```

runs every test file, one after the other. Each also runs alone with `node tests/<file>`. The browser tests start their own servers on free ports and their own headless browser with a throwaway profile. They look for Chromium or Google Chrome in the usual places; set `CHROME` to its path when it is somewhere else. The tests never read or change your `pages/`. `AGENTS.md` lists what each file covers.

## How it's built

Plain JavaScript, no build step, Node's own modules only.

| Path | What |
|---|---|
| `runtime/banana.js` | The parts and the step runner. The builder's Run mode and every export use this same file. |
| `server.js` | The local server: builder files, the pages API, live updates, export, the practice site. |
| `builder/` | The builder: the outside (grid, Look tab, Run, Export). |
| `builder/inside/` | The inside: the model and its compiler, the canvas, the details panel, motion. |
| `builder/vendor/` | Third-party files, see below. |
| `lib/` | Export, the page checker, the practice site. |
| `bridge/` | The bridge userscript. |
| `factory/` | The Factory presets and their makers. |
| `skill/banana-studio/`, `tools/` | The skill for agents, and the tools. |
| `pages/`, `dist/`, `libs/` | Yours: pages, exports, libraries. Not in git. |

Safety built in, so websites can't use the builder against you:

- The server listens on 127.0.0.1 only.
- Its API only answers the builder page: it checks the `Host`, `Origin` and `Sec-Fetch-Site` headers and needs an `X-Banana` header that other websites can't send.
- The builder's page forbids `eval`. A page's own JavaScript runs only as functions the server wrote.
- The bridge only takes orders from the builder page.

## Third-party files

`builder/vendor/` holds GSAP 3.15.1 and its MotionPathPlugin, as local files. They animate the inside canvas. Only the builder loads them, and nothing is fetched from the internet when it runs. Exported userscripts don't carry them. GSAP has its own license: see `builder/vendor/README.md`.

## Credits

Made by Srivatsa Kannan.
