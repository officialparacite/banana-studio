# Recipes

Patterns that work, to copy and adapt. Each shows only the parts that matter; add `note`s, positions and a Status bar as in the skeleton in `SKILL.md`. The addresses are the practice site's (see `SKILL.md`), so each recipe runs as written; on a real site, use that site's own.

## 1. Look something up and show it

A text box, a button, labels that follow the answer.

```json
{ "id": "alias", "type": "textbox", "placeholder": "an alias", "x": 1, "y": 2, "w": 10, "h": 1,
  "onEnter": [{ "do": "click", "target": "lookup" }] },
{ "id": "lookup", "type": "button", "text": "Look up", "style": "primary", "x": 12, "y": 2, "w": 5, "h": 1,
  "onClick": [
    { "do": "if", "left": "{{alias | trim}}", "op": "empty", "then": [{ "do": "stop", "text": "Type an alias first." }], "else": [] },
    { "do": "request", "method": "GET", "url": "/practice/api/people/{{alias | trim | lower}}", "as": "person" },
    { "do": "status", "text": "Found {{person.json.name}}." }
  ] },
{ "id": "who", "type": "label", "text": "{{person.json.name | default('Type an alias, then Look up.')}}", "x": 1, "y": 4, "w": 20, "h": 1 },
{ "id": "job", "type": "label", "text": "{{person.json.job_title}}", "x": 1, "y": 5, "w": 20, "h": 1 }
```

The labels need no `set` step. Give a label that shows an answer a `default`, or it shows bits like " · " before the first call. Guard the empty box with `if` + `stop`, or the call goes out to `/practice/api/people/`.

## 2. A list into a table, and a row click

```json
{ "do": "request", "method": "GET", "url": "/practice/api/people?team={{teamname}}", "as": "mates" },
{ "do": "set", "target": "team", "from": "mates.json" }
```

```json
{ "id": "team", "type": "table", "columns": [{ "key": "alias", "title": "Alias" }, { "key": "name", "title": "Name" }], "empty": "Nobody yet", "x": 1, "y": 4, "w": 12, "h": 8,
  "onSelect": [
    { "do": "request", "method": "GET", "url": "/practice/api/people/{{team.selected.alias}}", "as": "one" },
    { "do": "set", "target": "details", "from": "one.json" }
  ] },
{ "id": "details", "type": "json", "value": "click a row", "x": 14, "y": 4, "w": 15, "h": 8 }
```

`columns` keys may be paths (`user.login`). Leave `columns` out to show every field while exploring.

## 3. One call per item, into a table (bulk lookup)

From a multi-line box (or a CSV, recipe 4). Gentle on the site, and a missing one doesn't end the loop.

```json
{ "do": "set", "target": "people", "value": "" },
{ "do": "keep", "name": "found", "value": "{{0}}" },
{ "do": "each", "in": "{{aliases | lines}}", "as": "who", "wait": 0.3, "steps": [
  { "do": "request", "method": "GET", "url": "/practice/api/people/{{who | lower}}", "as": "one", "continueOnError": true },
  { "do": "if", "left": "{{one.ok}}", "op": "is", "right": "true",
    "then": [
      { "do": "addrow", "target": "people", "value": { "alias": "{{one.json.alias}}", "name": "{{one.json.name}}" } },
      { "do": "keep", "name": "found", "value": "{{found + 1}}" }
    ],
    "else": [{ "do": "status", "text": "{{who}} wasn't found." }] }
] },
{ "do": "status", "text": "Done: {{found}} of {{aliases | lines | count}} found." }
```

For more than a few dozen items, put a `confirm` step first ("Look up {{aliases | lines | count}} people?").

Sort when done: `{ "do": "set", "target": "people", "from": "people | sort('name')" }` (add `'desc'` for largest first).

## 4. Rows from a CSV file

```json
{ "id": "upload", "type": "file", "text": "Drop a CSV with an alias column", "accept": ".csv", "x": 1, "y": 10, "w": 14, "h": 2,
  "onChange": [
    { "do": "set", "target": "people", "from": "upload" },
    { "do": "status", "text": "Loaded {{upload | count}} rows." }
  ] }
```

`{{upload}}` is a list of objects named by the file's first line. Loop over it with `"in": "{{upload}}"` and use `{{r.alias}}` (with `"as": "r"`).

## 5. A token fetched once

Some sites want an anti-forgery header on every call. Fetch it first with `"once": true`; later clicks reuse it.

```json
{ "do": "request", "as": "token", "once": true, "method": "GET", "url": "/practice/api/token" },
{ "do": "request", "method": "POST", "url": "/practice/api/secure-search",
  "headers": { "x-practice-token": "{{token.headers.x-practice-token}}", "content-type": "application/json" },
  "body": { "q": "{{q | trim}}" } }
```

Never paste a token's value into the page. If the token is in the page's HTML instead of a header, read it from `{{token.text}}` with a `code` step and a regex.

## 6. A call from a Kiro Recorder recording

The user records themselves doing the task once (Kiro Recorder saves `~/Downloads/kiro-recordings/<site>-<time>.json`). List the calls it holds, without the noise:

```bash
node -e "
const { loadRuntime } = require('./lib/export.js'); const B = loadRuntime().Banana;
const rec = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'));
for (const [i, c] of B.recordingCalls(rec).entries()) {
  let op = ''; try { op = JSON.parse(c.requestBody).operationName || ''; } catch (e) {}
  console.log(i, c.method, c.status, c.url.slice(0, 100), op, c.times > 1 ? 'x' + c.times : '');
}" ~/Downloads/kiro-recordings/<file>.json
```

Then turn the one you want into a step:

```bash
node -e "
const { loadRuntime } = require('./lib/export.js'); const B = loadRuntime().Banana;
const rec = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8'));
const { step, answer, tokens } = B.fromRecording(B.recordingCalls(rec)[Number(process.argv[2])]);
console.log(JSON.stringify(step, null, 2)); console.log('token headers:', tokens);
console.log('answer:', JSON.stringify(answer && answer.json).slice(0, 600));" ~/Downloads/kiro-recordings/<file>.json 12
```

- `step` is ready to paste; replace the fixed values the user typed (an alias, a search word) with `{{ }}` values.
- `tokens` names headers that held a value from that one visit (`x-csrf-token`, `x-practice-token`): never keep the recorded value; fetch it as in recipe 5.
- `answer.json` shows the shape to read fields from.
- A recording holds the user's cookies and data: read it, don't copy it anywhere or quote its secrets.

In the builder the same thing is **+ Add a step → Call an API from a recording**.

## 7. A button in every row of a site's list

On a site page (`"kind": "site"`), one copy per row; each knows its row.

```json
{ "id": "rowbtn", "type": "button", "text": "Card", "x": 0, "y": 20, "w": 3, "h": 1,
  "place": { "mode": "in", "anchor": "tr.person-row td:last-child", "where": "end", "each": true },
  "onClick": [
    { "do": "code", "input": "{{row.link}}", "as": "who",
      "code": "const m = /\\/people\\/([a-z0-9]+)/i.exec(input || '');\nreturn m ? m[1].toLowerCase() : '';" },
    { "do": "request", "method": "GET", "url": "/practice/api/people/{{who}}", "as": "p" },
    { "do": "set", "target": "cardlbl", "value": "{{p.json.name}}: {{p.json.job_title}}" }
  ] }
```

Anchor inside one of the row's cells, not the row itself, or the button may cover the row's content. When the row carries the value itself (the practice site's rows have `data-alias`), `{{row.data.alias}}` saves the code step. Write results into a label in an "On screen" panel.

## 8. A tool panel in the corner of a site

```json
{ "id": "tools", "type": "panel", "title": "My helper", "x": 0, "y": 0, "w": 16, "h": 10,
  "place": { "mode": "fixed", "right": 20, "bottom": 20 } },
{ "id": "go", "type": "button", "text": "Read the page", "x": 1, "y": 2, "w": 7, "h": 1,
  "onClick": [{ "do": "read", "selector": "h1", "as": "heading" }, { "do": "status", "text": "This page: {{heading}}" }] },
{ "id": "log", "type": "status", "text": "Ready", "x": 1, "y": 5, "w": 14, "h": 4 }
```

Parts inside the panel need no `place` of their own.

## 9. Reshape an answer with code

When the answer isn't the shape a table wants:

```json
{ "do": "code", "input": "{{resp.json.data.results}}", "as": "rows",
  "code": "return (input || []).map((r) => ({ name: r.title, owner: r.owner && r.owner.alias, updated: new Date(r.updatedAt).toISOString().slice(0, 10) }));" },
{ "do": "set", "target": "results", "from": "rows" }
```

## 10. Check something every few minutes and tell the user

```json
"every": 5,
"onTimer": [
  { "do": "request", "method": "GET", "url": "/practice/api/tickets?state=open", "as": "q", "continueOnError": true },
  { "do": "if", "left": "{{q.json.items | count}}", "op": "gt", "right": "{{seen | default(0)}}",
    "then": [
      { "do": "notify", "text": "{{q.json.items | count}} open tickets" },
      { "do": "tab", "badge": "{{q.json.items | count}}", "blink": true }
    ], "else": [] },
  { "do": "keep", "name": "seen", "value": "{{q.json.items | count}}" }
]
```

Read-only calls only on a timer, and not more often than the user asked for.

## 11. A dropdown that filters a table's count, download and copy

```json
{ "do": "options", "target": "level", "from": "team | pick('level') | unique | sort" }
```

```json
{ "id": "level", "type": "dropdown", "options": [], "x": 1, "y": 6, "w": 8, "h": 1,
  "onChange": [{ "do": "status", "text": "{{team | where('level', level) | count}} at level {{level}}." }] },
{ "id": "dl", "type": "button", "text": "Download CSV", "x": 10, "y": 6, "w": 6, "h": 1,
  "onClick": [{ "do": "download", "from": "team", "name": "team-{{today}}.csv", "format": "csv" }] },
{ "id": "cp", "type": "button", "text": "Copy table", "x": 17, "y": 6, "w": 5, "h": 1,
  "onClick": [{ "do": "copy", "from": "team", "format": "table" }, { "do": "status", "text": "Copied {{team | count}} rows." }] }
```

## 12. A call that changes something (only when the user asked)

```json
{ "do": "confirm", "text": "Close ticket {{tickets.selected.id}}?" },
{ "do": "request", "method": "POST", "url": "/practice/api/tickets/{{tickets.selected.id}}/close", "as": "closed" },
{ "do": "status", "text": "Closed {{tickets.selected.id}}." }
```

Always a `confirm` first, one item at a time unless the user asked for bulk, and say in your hand-over that the page can change data.
