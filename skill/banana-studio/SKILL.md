---
name: banana-studio
description: Build, change or debug Banana Studio pages. Banana Studio is a drag-and-drop builder of small web tools (text boxes, buttons, tables and other parts) that call web APIs and export as Tampermonkey userscripts. Each part has an outside (how it looks) and an inside (components joined by wires that say what happens). Use when the user asks for a Banana Studio page, tool or preset, a userscript or Tampermonkey tool built from parts, a button or panel added to an existing site, or to fix a page that fails its checks or misbehaves. Covers the page file, every outside part, every inside component, wires and gaps, the problems compile reports, typed values in double braces, parts on a site, the checker and the kit, and fourteen run recipes.
---

# Banana Studio

Banana Studio is a builder of small web tools. A person drags parts onto a grid (text boxes, buttons, tables, labels), wires what each part does, tries it with real calls, and exports the page as one Tampermonkey userscript. The exported page runs in their browser with the sign-ins they already have there. It needs no server.

A page is one JSON file, `pages/<name>.json`, in the Banana Studio folder (the one with `server.js`). You build pages by writing a small Node script that makes that file with the product's own model. The builder shows the file as soon as it changes.

## When to use this skill

- The user wants a new Banana Studio page, or a change to one.
- The user wants a small tool in the browser: look something up, list it, filter it, copy it, open a link built from it.
- The user wants a button, a badge or a panel added to a site they already use.
- A page fails `tools/check-page.js`, `compile` reports problems, or a page does the wrong thing.
- The user asks how something in the builder works, or what a wire or a component means.

## Find the project

1. If the user names a folder, work there. Otherwise, if `project-path.txt` sits next to this file, it holds the path of the user's Banana Studio folder.
2. Otherwise look for a folder that holds `server.js`, `runtime/banana.js` and `builder/inside/model.js` (often named `banana-studio`), or ask.
3. Run every command of this skill from that folder. It needs Node 20 or newer and nothing else.
4. The builder must be running for the person to see anything: `npm start` there. `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:7788/` prints 200 when it runs. If you start it as a background job, say that it stops when your session ends.

## The two layers

Every part has two sides. Keep them apart in your head and in your words.

- **Outside**: what the person sees. Which parts there are, where they sit on the grid, how they look. Nothing on the outside says what happens.
- **Inside**: what a part does. You go inside a part and find **components** (Call an API, Put into a part, If, Add, Join text, Open a link and about forty more) joined by **wires**. A wire starts at one output and ends at one input, so it is always clear where a value comes from and where it goes. The page itself has an inside too, for what happens when it opens and on a timer.

Two kinds of wire: an **event** wire says "when this happens, run that" (a button's `clicked` into a call's `run`). A **value** wire carries a value into a field (the call's `json.title` into the Value of Put into a part).

`compile` turns every inside into the step lists and `{{ }}` texts that the runtime runs. You never write those by hand.

## Words to use

Say these the same way every time, to the person and in notes. They are the builder's own words.

| Word | Means |
|---|---|
| page | One tool: one file in `pages/`, one exported userscript. |
| part | A thing on the page that the person sees: a button, a text box, a table. In the file: an entry of `components`. |
| outside | The page as the person sees it: parts and their look. |
| inside | How one part (or the page) is wired. |
| component | A box inside a part that does one thing: Call an API, Add, Put into a part. In the file: an entry of `inside.nodes`, with a `kind`. |
| action | A component that runs when an event reaches its `run`, and sends `done` after it. |
| value component | A component with no `run`: it gives a value whenever something reads it (Add, Join text, Filter). |
| wire | A line from one output to one input. |
| event | Something that happens: `clicked`, `enter`, `changed`, `rowClicked`, `opened`, `timer`, `done`, `yes`, `no`. |
| gap | The place in a typed text that a wire fills. |
| pin | A field of a component shown outside, under **Pinned**. |
| answer | What a call gives back: `status`, `ok`, `text`, `json`, `headers`. |
| compile | Turning every inside into what the runtime runs. Done by `Inside.compile`. |

## What fits and what doesn't

- Fits: look something up and show it, list and filter, add numbers up, build a link or a text from answers, copy or download a result, a button or a badge on a site the person uses, a call on a timer.
- Doesn't fit: anything that needs a server of its own, storing data for several people, long background jobs, or a secret that must stay hidden (a userscript can be read by whoever has it). Say so instead of bending a page into it.
- There is no loop component. For the same call for every row of a list, use a Script component (`references/inside-components.md`), or ask whether the site has one address that gives the whole list.

## The workflow

1. **Ask what you don't know.** What should the tool do, in one sentence? Which site and which address gives the data? Who uses it? Should it be a page of its own, or parts on an existing site?
2. **Find the data first.** Fetch the address once (`curl -s <address> > answer.json`) and read the answer, so every path you wire (`json.products[0].title`) is one you saw. Use public endpoints or the person's own. Never guess a field name.
3. **Plan the outside.** One idea per part. Inputs on top, the main button beside them, results below, a status bar at the bottom. Read `references/outside-parts.md`.
4. **Plan each inside.** For each part that does something: which event starts it, which components run in which order, which values go where. Look every kind and field up in `references/inside-components.md`. Never invent one. Read `references/wires.md` once before the first page.
5. **Write the script** that builds the page: with the kit (below), or with the model alone (`references/tools.md`). Start from the closest recipe in `references/recipes.md`.
6. **Compile and check.** `Inside.compile(page)` must report no problems, and `node tools/check-page.js --strict <file>` must print neither PROBLEM nor LOOK AT. The kit's `save` does both and refuses to write otherwise. Fix what they say (`references/wires.md` lists every problem and its fix) and run again.
7. **Try the values.** `node tools/try.js` works out any compiled `{{ }}` text against the answer you saved. Do it for each text that reads an answer.
8. **Hand it over.** Tell the person how to open it, what it calls, and how to export it (below).

## A whole script

This file is run by the skill's own check. From the Banana Studio folder: `node build-with-kit.js`.

<!-- made:sample-kit -->
```js
// A page built with the kit. The kit compiles, checks (model and check-page --strict) and saves in one call.
//   node build-with-kit.js [out folder]      run it from the Banana Studio folder, or set BANANA_KIT
'use strict';
const path = require('node:path');
const kit = require(process.env.BANANA_KIT || path.join(process.cwd(), 'factory', 'src', 'kit.js'));

const p = kit.page({ file: 'factory-90-00-weather-now', title: 'Weather now', group: 'My tools',
  description: 'Press the button to see the temperature in Lisbon right now.',
  note: 'Go inside the button: its click runs a call, and the temperature from the answer fills a gap in the label\'s sentence.' });
kit.card(p, { for: 'one number from a public weather service.', in: 'nothing: the place is fixed in the address.', out: 'a sentence with the temperature.', when: 'you want the smallest page that calls something.' });
kit.part(p, { id: 'ask', type: 'button', text: 'How warm is it?', style: 'primary', note: 'Fetches the weather.', x: 0, y: 0, w: 9 });
kit.part(p, { id: 'answer', type: 'label', text: 'Press the button.', look: { size: 18, bold: true }, note: 'Shows the temperature.', x: 0, y: 2, w: 30 });
kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
kit.inside(p, 'ask', ({ add, wire, SELF }) => {
  const call = add('request', { url: 'https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.14&current=temperature_2m', note: 'Gets the weather in Lisbon.' }, 320, 80);
  const put = add('set', { target: 'answer', value: 'It is  degrees in Lisbon.', note: 'Puts the sentence into the label.' }, 620, 80);
  wire([SELF, 'clicked'], [call, 'run']);
  wire([call, 'json.current.temperature_2m'], [put, 'value'], { at: 'It is '.length });
});
const saved = kit.save(p, process.argv[2] || path.join(kit.REPO, 'pages'));
console.log(`wrote ${saved.file}\n${saved.check}`);
```
<!-- /made:sample-kit -->

What happens in it:

- `kit.page`, `kit.card`, `kit.part`: the outside. The card says what the page is for, what goes in, what comes out, and when to use it.
- `kit.inside(p, 'ask', ...)`: the inside of the button `ask`. `add` puts a component there and returns its id. `SELF` is the button itself.
- The first `wire` is an event: the click runs the call. The second is a value: the temperature goes into a gap of the sentence, at the position `at`. Because the value goes from one action into another that nothing runs yet, the model also wires the call's `done` to `run` of Put into a part.
- `kit.save` compiles, checks and writes the file. It throws with the reason when anything is wrong.

## Rules that keep pages good

- **One idea per part.** A part that fetches, filters, shows and copies is four parts.
- **A note on everything.** Every part and every component gets a `note`: one plain sentence on what it is for. So do the page (`note`, `description`). The checker and the kit insist.
- **A status bar whenever anything runs.** Without one nobody sees what ran and what failed.
- **Public endpoints, or the person's own.** No keys, tokens, passwords or real people's names in a page file. A token is fetched by a call (recipe 5), never typed in.
- **Ask before changing anything.** A call with POST, PUT, PATCH or DELETE has Ask to confirm in front of it, and never runs from the page's `opened` or `timer`.
- **Never hand-write what compile writes.** Not the event lists (`onClick`, `onLoad` and the others), not `"node"` on a step, not `{{wire:...}}` gaps, not `fed`. Change the inside and compile again.
- **Never invent a component kind, a field, an output, a part type or a filter.** Each one that exists is listed in the references. If it is not there, it does not exist: use a Script component, or say that it can't be done.
- **Wire, don't type.** When a value can come through a wire, wire it. Typed `{{ }}` values work, but a wire shows where the value comes from.
- **Live or after an action.** A value from other parts can be wired straight into a part's own text and follows every key press. An answer of a call can't: it goes through Put into a part after the call. See `references/wires.md`.
- **Pin what gets changed often.** `pin(node, field, name)` shows a field of a component outside, so the person changes an address or a limit without going inside.
- **Plain, short words** in everything the person reads: titles, notes, button texts, status lines.
- **The person's work is theirs.** Don't change pages you didn't make without asking. Never edit `dist/`. Export and installing in Tampermonkey are for the person to do, unless they ask you to. If they have the page open in the builder with an unsaved edit, the builder asks them which version to keep: tell them you changed the file.
- **Prefer the page's own site.** An address that starts with `/` goes to the page's `host` and needs no permission. A full `https://` address to another site makes Tampermonkey ask the person once.
- **One main button** (`style: "primary"`) per page.

## Explaining the builder to a person

Use the builder's own words, exactly as it shows them.

- The top bar has two modes: **Design** and **Run**. Design is for building. Run makes the page work as it will after export.
- **Outside**, click a part. The right panel's first tab is **Look**: its text, colors and size. There you also find **Go inside ›** with a count of the components inside, and **Pinned**: the fields somebody chose to show outside.
- To see how a part is wired, click **Go inside ›** or double-click the part. The line on top shows where you are (the page's title, then the part), with an arrow to go back.
- **Inside**, the left side is the palette **Inside components**, with a box to find one. Drag a component onto the canvas. The box at the edge is the part itself: **This button**, **This text box**, or **This page**.
- Drag from a dot on the right of one box to a dot on the left of another to make a wire. Wire colors say what they carry: an event is violet and dashed, a text sky blue, a number amber, a yes/no green, a list pale with beads, a whole answer gray.
- Click a component to see its **Details** on the right. Fields used less often are under more options. For a call, **Test this call** runs it and shows the answer's fields as dots you can wire from.
- A pinned field shows a white pin. Pin the fields you change often.
- Problems are written as plain sentences, such as: Nothing runs Open a link. Wire an event into its "run".

When you built a page for someone, tell them:

1. Start the builder if it isn't running (`npm start` in the Banana Studio folder) and open `http://127.0.0.1:7788/#<name>`.
2. Press **Run** and try it. Calls to other sites need the bridge installed once (the **Bridge** button at the top right; `references/tools.md`).
3. Double-click any part to see how it is wired.
4. **Export** writes `dist/<name>.user.js`. **Install in Tampermonkey** puts it in the browser, and **Open the page** goes to its address.
5. Which sites the page calls (the checker's NOTE lines name them). Tampermonkey asks to allow each one the first time.

## The reference files

| File | Read it when |
|---|---|
| `references/page-file.md` | You need the shape of the page file: page fields, a part, `inside` (nodes, wires, gaps, pins), `@self` and `@page`, what each part type gives and takes, what compile writes, old pages. |
| `references/outside-parts.md` | You choose or set up outside parts: every part type with its settings, looks, laying a page out, parts on an existing site (`place`, selectors). |
| `references/inside-components.md` | You add a component. Every kind with its fields, inputs, outputs, an example, and when to use it or not. Look here before every `add`. |
| `references/wires.md` | You wire: events and values, the six signal types, paths, gaps in texts, live values against values after an action, and every problem compile reports with its fix. |
| `references/expressions.md` | You type a `{{ }}` value by hand, read what compile wrote, or use `tools/try.js`: paths, sums, every filter. |
| `references/recipes.md` | You start a page. Fourteen whole scripts, each built and checked: a field of an answer, a value in the address, a POST, a header, a token fetched once, a table, a clicked row, filter and sum, math, choosing a text, a regex, opening a link, parts on a site, a small complete tool. |
| `references/tools.md` | You run something: starting the builder, the model's functions, the kit's functions, `tools/check-page.js` and what PROBLEM, LOOK AT and NOTE mean, `tools/try.js`, the bridge, exports, tests, Linux notes. |

## When something is wrong

- **`wire` or `connect` throws**: the sentence says why. The list is in `references/wires.md` under "What connect refuses". Usual causes: an event into a field, a value into `run`, an answer straight into the part.
- **`compile` reports a problem**: find its code in `references/wires.md` and do what the fix says.
- **The checker prints LOOK AT**: parts overlap, a note is missing, there is no status bar, a call changes data without Ask to confirm. Fix each one. `references/tools.md`.
- **A text shows nothing**: the path is wrong. Save the real answer and run the compiled text through `tools/try.js --file answer.json`.
- **It works in Run but not after export, or the other way round**: calls to other sites go through Tampermonkey. Check that the bridge is on, and that the person allowed the site.
- **An old page with typed step lists**: bring it in with `Inside.importPage` (`references/page-file.md`), then work on its inside.

## Before you say it is done

- `Inside.problems(page)` is empty, and `node tools/check-page.js --strict` on the saved file prints no PROBLEM and no LOOK AT.
- Every path into an answer is one you saw in a real answer, and every text you were unsure of went through `node tools/try.js`.
- Every part and every component has a note, and the page has a title, a description and a note.
- You ran it in the builder, or you say plainly that it wasn't run.
- You told the person what it does, which calls it makes (and any that change data), which sites Tampermonkey will ask about, and how to open and export it.
