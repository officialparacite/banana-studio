# Steps

An event (`onClick`, `onEnter`, `onChange`, `onSelect`, the page's `onLoad` and `onTimer`) is a list of steps that run top to bottom. Each step is `{ "do": "<kind>", "note": "what it is for", ... }`.

- Texts in steps may use `{{ }}` (see `expressions.md`).
- `"from"` is a bare path or expression without braces: `"from": "person.json.items"`. `"value"` is a text with braces: `"value": "Hello {{name}}"`. A value that is only `{{...}}` keeps its type (number, list, object).
- A step that takes `from` or `value` (`set`, `addrow`, `keep`, `copy`, `download`) wants one of them: when both are there, `from` wins and `value` is ignored. In the builder's Settings, **From** and **Or text** of Put a value, Copy and Download are two boxes for one value: filling one empties the other, and both empty is saved as `"value": ""`, an empty text (in a `set` step it clears the part).
- A step that fails stops the rest and writes a red line in the Status bar.

## Calls

### `request`: Call an API

```json
{ "do": "request", "note": "...", "method": "POST", "url": "/api/items/{{id}}",
  "headers": { "x-token": "{{token.headers.x-token}}" },
  "body": { "name": "{{name}}", "max": "{{max | number}}" },
  "as": "items", "once": false, "continueOnError": false }
```

- `url`: starts with `/` for the page's own site (preferred), or a full `https://` address. Values put into a URL are URL-encoded.
- `method`: GET (default), POST, PUT, PATCH, DELETE, HEAD, OPTIONS.
- `body`: an object is sent as JSON (with the Content-Type header); a string is sent as it is. Ignored for GET.
- `as`: the name the answer is kept under (default `response`). The answer has `status`, `ok` (true for 200 to 299), `url`, `headers` (lower-case names), `text`, `json` (null when the answer isn't JSON), `ms`.
- `once: true`: the first good answer is reused while the page stays open. For tokens.
- `continueOnError: true` ("Keep going if it fails" in the builder): a failed call doesn't stop the steps. Its status line ends in `. Kept going.` and is amber instead of red. Test `{{items.ok}}` next.
- A call that lands on another host (usually a sign-in page) counts as failed, with a line telling the user to open that site in a tab once.

## Components

| Step | Fields | Does |
|---|---|---|
| `set` | `target`, and `from` or `value` | Puts a value into a part: text into inputs and labels, a list into a table (the table keeps every field of each row, whatever its `columns` show), anything into a JSON viewer. `"value": ""` clears. |
| `options` | `target` (a dropdown), `from` (a list), `label`, `value` (field names in each item; leave out for plain strings) | Fills a dropdown's options. It doesn't run the dropdown's `onChange` steps. The option that was chosen stays chosen when it is still in the new list; otherwise the first option is chosen. To act on the choice right after filling, add the steps after this one. |
| `addrow` | `target` (a table), `value` (an object of fields) or `from` | Adds one row. |
| `click` | `target` (a button) | Runs that button's steps and waits for them. |

```json
{ "do": "set", "note": "...", "target": "team", "from": "mates.json" }
{ "do": "options", "note": "...", "target": "pick", "from": "mates.json", "label": "name", "value": "alias" }
{ "do": "addrow", "note": "...", "target": "people", "value": { "alias": "{{one.json.alias}}", "name": "{{one.json.name}}" } }
{ "do": "click", "note": "...", "target": "lookup" }
```

## Logic

### `if`: If ... otherwise

```json
{ "do": "if", "note": "...", "left": "{{one.ok}}", "op": "is", "right": "true",
  "then": [ ...steps... ], "else": [ ...steps... ] }
```

`op`: `is`, `isnt`, `gt`, `lt`, `gte`, `lte`, `contains`, `lacks`, `empty`, `notempty` (the last two take no `right`). When both sides hold numbers (also texts like `"20"`), they compare as numbers; otherwise as texts. Instead of left/op/right, `"test": "items | count > 3 && ok"` takes one expression.

### `each`: For each item in a list

```json
{ "do": "each", "note": "...", "in": "{{aliases | lines}}", "as": "who", "wait": 0.3, "steps": [ ... ] }
```

Inside, `{{who}}` is the current item and `{{index}}` its number from 0. `as` defaults to `item`. `in` may be a list, or a text (one item per line). `wait` (seconds) pauses between rounds: use 0.2 to 0.5 when each round makes a call.

### The rest

| Step | Fields | Does |
|---|---|---|
| `keep` | `name`, and `value` or `from` | Remembers a value under a name until the page closes: `{ "do": "keep", "name": "found", "value": "{{found + 1}}" }`. Start counters with `"{{0}}"`. |
| `wait` | `seconds` (0 to 600) | Pauses. |
| `confirm` | `text` | Shows the browser's OK/Cancel box with exactly this text (write the whole question). Cancel ends the event. Put one before anything that changes data. |
| `stop` | `text` (optional) | Ends the steps here, with a status line. |

`stop`, a cancelled `confirm` and a failed step end **the whole event**, also when they sit inside an `if` branch or a `for each` round: nothing after them runs.

## Tell the user

| Step | Fields | Does |
|---|---|---|
| `status` | `text` | A line in the Status bar. End every button with one: it says the work is done. |
| `notify` | `text`, `title` (optional) | A desktop notification (through Tampermonkey after export). |
| `sound` | `kind`: ding, done, alert | A short sound. |
| `tab` | `title`, `badge` (a count on the tab's icon), `blink` (true: blinks until the user looks) | Changes the browser tab. Give at least one. |

## Files and clipboard

| Step | Fields | Does |
|---|---|---|
| `copy` | `from` or `value`, `format`: text (default) or table | Copies. `table` copies rows so they paste into Excel as cells. |
| `download` | `from` or `value`, `name` (like `rows-{{today}}.csv`), `format`: csv, json, text (default from the name's ending) | Saves a file. A CSV of rows has every field of every row; its first line is the field names (nested objects are written as JSON). |
| `open` | `url` | Opens a web or mail address in a new tab. |

## Your own JavaScript: `code`

```json
{ "do": "code", "note": "...", "input": "{{person.json}}", "as": "facts",
  "code": "const years = Math.round(input.tenure_days / 365.25 * 10) / 10;\nreturn { years };" }
```

The code is the body of an async function. It gets:

| Name | Is |
|---|---|
| `input` | the step's `input` value (optional) |
| `values` | every part's value and every kept name: `values.alias`, `values.person.json` |
| `get('a.path')` | reads a path, fresh at that moment |
| `set('id', value)` | puts a value into a part |
| `await request(url)` or `request({ method, url, headers, body })` | a call with the user's sign-in; returns the same answer shape as a `request` step; doesn't throw on 4xx (check `.ok`) |
| `log('a note')` | a status line |
| `await wait(seconds)` | a pause |
| `site`, `row` | on site pages: the address in pieces, and the row a per-row part sits in |

What it returns is kept under `as` (default `result`). `throw new Error('why')` stops the steps with a red line. There is no `eval` anywhere: the builder's server and the export write the code out as a real function, so it must be valid JavaScript on its own (`node tools/check-page.js` compiles it and names the line of a mistake).

Write `\n` for line breaks inside the JSON string and `\\` for a backslash (`/\\d+/`). Keep code steps short and commented; reach for them only when steps can't do it (a regex, reshaping a list, dates beyond the filters, a library).

**Libraries**: a file in the project's `libs/` folder named in the page's `"libraries"` list is loaded before the code runs and every export carries its own copy. Use the build meant for a `<script>` tag (`.min.js`, `.umd.js`), not one made of `import`/`export`. The user adds one in the page's settings (Libraries: from an https address or a file); you can also put the file into `libs/` yourself and list it.

Wires in the builder know what code reads and writes only from `values.x`, `get('x...')` and `set('x', ...)` written out literally.

## On site pages only

`read`, `fill`, `press`, `waitfor`, `hide`, `show`, `highlight`, `filter`: see `site-pages.md`. In the builder's preview these only say what they would do; they work on the site.
