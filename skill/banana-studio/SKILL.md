---
name: banana-studio
description: Build, change or debug Banana Studio pages - small web tools made from ready-made parts (text boxes, buttons, tables...) wired to a site's APIs and exported as Tampermonkey userscripts, either as a page of its own or as parts placed on an existing site. Use when the user asks for a Banana Studio page, script or preset, a userscript or Tampermonkey tool for a site they are signed in to, a button or panel added to an existing site, or to fix a Banana Studio page that fails its checks or misbehaves. Covers the page file format, every component and step, values in double braces, Run JavaScript steps, parts on a site, wiring calls found in Kiro Recorder recordings, checking a page, and showing it in the builder.
version: 1.0.0
tags:
- skill
- banana-studio
- userscript
- tampermonkey
---

# Banana Studio: building pages for someone

Banana Studio turns a page file (`pages/<name>.json`) into one Tampermonkey userscript. The user designs pages by dragging parts in a builder at http://127.0.0.1:7788; you can make and change the same pages by editing their files. The builder shows a file change within a second.

Two kinds of page:

- **A page of its own**: it takes over a made-up address on a real site (`https://example.com/banana/my-tool`). Calls to that site use the user's sign-in with no setup.
- **Parts on an existing site** (`"kind": "site"`): buttons, panels and badges put onto the site's own pages.

This skill is for building pages. To change Banana Studio itself, read the project's `AGENTS.md` instead.

## Find the project

1. If the user names a folder, work there. Otherwise, if `project-path.txt` sits next to this file, it holds the folder of the user's Banana Studio.
2. Otherwise ask the user, or look for a folder containing `runtime/banana.js` and `server.js` (often named `banana-studio`).
3. The builder must be running for the user to see anything: `node server.js` in that folder (Node 20+, no install step). Check with `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:7788/` (200 means running). If you start it as a background job, tell the user it stops when your session ends.
4. Calls in the builder's preview need the **bridge** userscript in the user's Tampermonkey (the pill at the builder's top right says `Bridge: on`). Only the user can install it: they click the pill, then Install.

## The loop

1. **Agree what the page does**, in the user's words: which site, what goes in, what comes out, what a click does. Ask before guessing an API.
2. **Find the calls.** Best source: a Kiro Recorder recording the user made while doing the task by hand (`~/Downloads/kiro-recordings/*.json`). `Banana.recordingCalls(recording)` lists the useful calls and `Banana.fromRecording(call)` turns one into a request step plus its recorded answer (see `references/recipes.md`). Otherwise ask the user for the address. With no real site yet, build against the practice site (below).
3. **Write `pages/<name>.json`** (name: lowercase letters, digits, `-`). Start from the skeleton below, or copy the nearest Factory preset when one fits.
4. **Check it**: `node tools/check-page.js --strict pages/<name>.json` (exit code 1 while anything is left). Fix every PROBLEM and every LOOK AT: they include fields that nothing reads (a misspelled `"tagret"`), so a clean check means every field you wrote does something. The NOTE lines are for your hand-over: what the page may change and which other sites it reaches. To settle what a `{{ }}` value gives without the builder, try it: `node tools/try.js "{{rows | where('level', pick) | count}}" '{"rows": [{"level": 7}], "pick": "7"}'` (`--file answer.json` uses a saved answer as `response`).
5. **Show it**: the page is at `http://127.0.0.1:7788/#<name>`. If you can drive the user's Chrome, see "Looking at it in the builder" below. Otherwise ask the user to open it, click **Run**, and try it.
6. **Hand over**: the user clicks **Export** and installs the script in Tampermonkey themselves. Say what the page does, what you could not test, and what Tampermonkey will ask them to allow.

## Rules

- **Read-only unless told otherwise.** A page may call GET endpoints and searches freely. Any call that creates, changes or deletes something (POST/PUT/PATCH/DELETE that is not a search) needs the user's explicit yes (a request like "a button that closes the ticket" is that yes) and an **Ask "Are you sure?"** (`confirm`) step in front of it. Say in your hand-over what it changes.
- **Never edit `dist/`** (exports are rewritten) and never install or export for the user unless they ask. Don't touch pages you didn't make without asking; a deleted page is in `pages/.trash/`.
- **The user's file may have unsaved edits in the builder.** If you change a page they have open, tell them: the builder asks which version to keep.
- **No secrets in a page**: no tokens, cookies or passwords in the file. Fetch a token at run time with a `"once": true` request (recipe: "A token fetched once").
- **Every part and every step gets a `note`**: one plain sentence saying what it is for. The user reads these in the builder; the next agent does too.
- **Always include a Status bar** (`"type": "status"`) on a page of its own: it is the only place the user sees which calls ran and why one failed. On a site page, put a small one inside your panel; a lone floating badge needs none.
- **Use the page's own site with addresses that start with `/`** (`/practice/api/people/{{alias}}`): they need no `@connect` line and no permission prompt. Full addresses to other sites work too; the check lists them.
- **Plain words on the page.** Labels and button texts are for a person: "Look up", not "Execute lookup request".

## The skeleton

```json
{
  "title": "Team lookup",
  "description": "Look up a person and their team.",
  "note": "What this page is for, in a sentence or two.",
  "group": "My tools",
  "host": "http://127.0.0.1:7788",
  "path": "/banana/team-lookup",
  "theme": "light",
  "grid": 24,
  "version": "0.0.0",
  "components": [
    { "id": "frame", "type": "panel", "note": "The box around everything.", "title": "Team lookup", "x": 0, "y": 0, "w": 30, "h": 12 },
    { "id": "alias", "type": "textbox", "note": "The alias to look up. Enter runs the button.", "placeholder": "an alias", "x": 1, "y": 2, "w": 10, "h": 1,
      "onEnter": [{ "do": "click", "note": "Enter does what the button does.", "target": "lookup" }] },
    { "id": "lookup", "type": "button", "note": "Asks the site, then shows the name.", "text": "Look up", "style": "primary", "x": 12, "y": 2, "w": 5, "h": 1,
      "onClick": [
        { "do": "request", "note": "The page's own site, with the user's sign-in.", "method": "GET", "url": "/practice/api/people/{{alias | trim | lower}}", "as": "person" },
        { "do": "status", "note": "Say what was found.", "text": "Found {{person.json.name}}." }
      ] },
    { "id": "who", "type": "label", "note": "Follows the answer by itself: no step needed.", "text": "{{person.json.name | default('Type an alias, then Look up.')}}", "x": 1, "y": 4, "w": 20, "h": 1 },
    { "id": "job", "type": "label", "note": "The title, also straight from the answer.", "text": "{{person.json.job_title}}", "x": 1, "y": 5, "w": 20, "h": 1 },
    { "id": "status", "type": "status", "note": "Shows every call and error.", "text": "Nothing has run yet.", "x": 0, "y": 13, "w": 30, "h": 4 }
  ]
}
```

The skeleton lives on the practice site (next section), so it runs as it is. For a real tool, set `host` to the real site (`https://...`) and the call to that site's address.

## The practice site

The builder's server comes with a made-up site under `/practice` (at `http://127.0.0.1:7788` unless the port was changed). It needs no sign-in and no bridge, and everyone in it is invented, so use it for examples, presets and tests:

- `/practice/api/people` (`?team=atlas`, `?q=word`): a list of people, each with `alias`, `name`, `job_title`, `team`, `city`, `level`, `manager` (an alias), `start_date`, `tenure_days`, `email`, `photo`, `reports`.
- `/practice/api/people/<alias>`: one person, like `mchen` (Maya Chen). An unknown alias answers 404 with `{"error":"not-found"}`.
- `/practice/api/tickets` (`?state=open`): `{ items, total }`; `/practice/api/tickets/<id>`; `POST .../close` and `.../reopen` change a ticket in memory; `POST /practice/api/reset` puts them back.
- `/practice/api/token` answers with an `x-practice-token` header that `POST /practice/api/secure-search` (`{ "q": "word" }`) wants.
- `POST /practice/api/graphql` with `operationName` `Person` or `Team`.
- Pages for parts on a site: `/practice/people/<alias>` (`h1.name`, `dl.facts dd.team`, `p.bio`, rows `tr.person-row` with `data-alias`), `/practice/tickets` (rows `tr.ticket`), and a search box `#search` with a button `#go` on every page.
- `/practice/recording.json` is a made-up Kiro Recorder recording to try recipe 6 on.

Layout, in grid cells (`x`, `y`, `w`, `h`; one cell is 24 px):

- Keep a page **about 30 cells wide** so it fits the builder's middle column on a small window (the check notes a wider one). One row (h 1) fits a text box, button, label, badge, dropdown. Tables want 6 rows or more, a status bar 3 to 4.
- A part is inside a panel or group box when its cells lie fully within it. A panel's title bar is its first row: start its content at the panel's `y + 2`. Leave one empty row between groups of parts.
- Parts must not overlap. The exported page is centered in the window; `"width"` (cells) makes the page wider than its parts.
- Ids start with a letter (`alias`, `lookup`, `team`). Name them for what they hold: steps and `{{ }}` use them.

## How values move

- `{{id}}` is a part's value; `{{name}}` a kept value; `{{person.json.name}}` a field of a call's answer (kept under the call's `"as"`, default `response`).
- **A label, badge, link, image or progress bar whose text holds `{{...}}` follows the value by itself.** Use a `set` step only to write into inputs, tables, JSON viewers, or when the text should stay until the next click.
- Steps run top to bottom. A request that fails (or answers 4xx/5xx) stops the steps after it, unless it has `"continueOnError": true`; then test `{{name.ok}}` with an `if`.
- `stop`, a cancelled `confirm`, or a failed step **ends the whole event**, also from inside an `if` branch or a `for each` round. Only `request` has `continueOnError`; a site step that fails (a `waitfor` that times out) always ends it, so give the label a sensible `default` instead of clearing it in a later step.
- A call that got an answer keeps it under its name, also a 4xx/5xx one (`ok` false, `status`, `json`). A call that couldn't be made at all (no network, timed out) leaves the previous value: show `{{x.json.y}}` only after a successful run, or `keep` the name as `""` before the call.
- Names kept by steps (`"as"`, `keep`'s `"name"`, `each`'s `"as"`) must not equal a part's id: the kept name would hide the part.
- For what the ready-made steps can't do (a regex, reshaping a list, a library), use a `code` step; see `references/steps.md`.

## Mistakes that cost time

- `{{a-b}}` is one name (for headers like `x-token`). Subtracting needs spaces: `{{a - b}}`.
- A text that should show braces literally needs a backslash: `\{{name}}`. Notes are never read as values, so braces are fine there.
- `{{0}}` keeps the number 0; `"0"` keeps a text. A string that is only `{{...}}` keeps the value's type (a number, a list).
- `highlight` with an empty `contains` colours every match, and `filter` with an empty text shows everything. Give `highlight` a fixed word or guard it with `if`.
- A `set` step with `"value": ""` clears a table; `addrow` adds to it. Clear before a loop that fills it.
- `team.selected` is the clicked row of the table `team`; it is empty until a row is clicked: `{{team.selected.name | default('nobody yet')}}`.
- On site pages, a part needs `place`; without it the part never appears and the check says so. Selectors must match on every page the script runs on, not only the one you looked at.
- Don't work out who someone's manager is from where a row sits on a site's page: lists are often sorted another way. Ask the site's own API (on the practice site, `/practice/api/people/<alias>` has `manager`).
- Pictures that need the user's sign-in (a badge photo, say) are fetched through Tampermonkey by themselves when the direct load is refused. Nothing to set; don't work around it.
- A date picker's value is `2026-01-31`, read as that day in the user's own time zone.
- Numbers: `round(1)` gives `4` for 4.0; for a fixed number of decimals use `fixed(1)` (gives the text `"4.0"`).
- Sort a table you filled row by row afterwards: `{ "do": "set", "target": "team", "from": "team | sort('days', 'desc')" }`.
- Values put into a call's address are URL-encoded (`a/b` becomes `a%2Fb`): check one with `node tools/try.js --url "/api/{{id}}" '{"id": "a/b"}'`.
- Inputs give text: a dropdown's value is always a text, even when its options were numbers. That is fine: comparisons, `where`, `sort` and sums treat a text that holds a number as that number (`'7'` equals `7`, `'10'` sorts after `'9'`).
- A table's value is the full rows, every field, whatever `columns` shows; `download` and `copy` of a table write every field (the header line is the field names, not the column titles). To export only some fields, build those rows with a `code` step first.
- A dropdown filled by steps can't bring back a remembered choice after a reload (its options aren't there yet): give it `"remember": false`.
- A lookup of something that isn't there usually answers 404 (the practice site: `{"error":"not-found"}`), so `{{one.ok}}` is false.
- `"remember": false` on inputs whose value should not come back after a reload (test values, filters). Password boxes are never remembered.
- Tampermonkey shortcuts (`"key"`) and the timer (`"every"`, in minutes) only run in the builder's **Run** mode and on the exported page.

## Looking at it in the builder

If you can run JavaScript in the user's builder tab (for example with a Chrome DevTools tool):

- `state.name`, `state.page`, `state.mode`, `state.bridge` describe what is open. `openPage('<name>')` opens a page, `setMode('run')` / `setMode('design')` switch modes (put it back to design when done), `select('<id>')` selects a part.
- The page's parts are in `document.getElementById('stageHost').shadowRoot`, each as `[data-id="<id>"]`. Click a button with `.querySelector('[data-id="lookup"]').click()` (or its inner `button`), type with `input.value = 'x'; input.dispatchEvent(new Event('input', { bubbles: true }))`, then read the status bar's text to see what ran.
- Before reloading the user's tab, check `state.undo.length === 0 && !state.conflict` and that the bottom bar says SAVED. The tab needs a real reload to pick up changed builder files; page files don't need one.
- Without that access: run the check, then give the user one thing to try at a time ("open it, click Run, type an alias, press Look up; the name should appear").

## Explaining the builder to the user

- **Insert value ▾** sits next to the boxes that take values (a label's text, a call's address, a step's text). It lists every value the page has with what it holds right now: the parts, kept values, the answers of tested calls with their fields, today's date, and on a site page the pieces of the page's address. A click writes the braces, so point people to it instead of having them type `{{...}}`.
- The **Factory** group in the Pages list holds the presets that come with Banana Studio. They are the user's own pages once copied; **Help** → **Bring back the Factory presets** puts back deleted ones.

## Where to read more

Read only what the task needs:

| For | Read |
|---|---|
| Every part: its settings, value and events | `references/components.md` |
| Every step with an example, and the code step | `references/steps.md` |
| Everything inside `{{ }}`: paths, sums, filters | `references/expressions.md` |
| Parts on an existing site: place, every row, site steps, selectors | `references/site-pages.md` |
| Ready patterns to copy (lookup, table, bulk CSV, token once, recording, every-row button...) | `references/recipes.md` |

Ready-made pages live in the project's `factory/` folder (`factory/factory-NN-*.json`, also in the user's Pages list under "Factory"), with a note on every part and step. Look there before inventing a pattern.

## Before you say it's done

- `node tools/check-page.js pages/<name>.json` prints `ok` with no PROBLEM and no LOOK AT.
- Any `{{ }}` you were unsure of, you tried with `node tools/try.js`.
- You ran it (in the builder, or the user did) and saw the status bar show the calls you expect, or you say plainly that it wasn't run.
- You told the user: what it does, which calls it makes (and any that change data), which other sites Tampermonkey will ask about, and that Export and installing are theirs to do.
