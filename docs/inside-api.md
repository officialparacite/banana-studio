# The inside model: what `builder/inside/model.js` gives the canvas and the outside panel

This file is written by a script that runs every example in it against the model and pastes the result, so the examples are exact.

## Loading it

- In the builder: `<script src="/builder/inside/model.js"></script>` before the code that uses it. It makes one global, `Inside`. It needs nothing else: not the runtime, not the page on screen.
- In Node (tests): `const Inside = require("../builder/inside/model.js")`.
- Nothing in it changes what it is given. Every editing function returns a **new** inside; `compile`, `importSteps`, `importPage` and `setInside` return a **new** page or part. Keep the old one for undo.
- No function throws on bad data, except the editing functions, which throw an `Error` whose message is a plain sentence you can show (a node that is gone, a wire that can't be made). `canConnect` asks first without throwing.

## Everything, at a glance

| Function | In short |
|---|---|
| `Inside.SELF`, `Inside.PAGE` | The texts `"@self"` and `"@page"`. |
| `Inside.catalog` | The kinds of component, grouped as the palette shows them. |
| `Inside.selfPorts(owner)` | What `"@self"` gives (events, values) and takes, for a part or the page. |
| `Inside.kindOf(kind)` | One kind's entry of the catalog (a copy), or `null` for a kind that isn't there. |
| `Inside.fieldsOf(kind)` | The kind's fields (a copy); `[]` for an unknown kind. |
| `Inside.titleOf(node)` | The name shown for a node. |
| `Inside.inputsOf(node)` | The dots on the left of a node. |
| `Inside.outputsOf(node, tested?, page?)` | The rows on the right of a node. |
| `Inside.typeOf(page, ownerId, source, lastValues?)` | The signal type of an output, for the color of a wire that starts there. |
| `Inside.exprOf(page, ownerId, source)` | What goes between `{{` and `}}` to read that output while the page runs (`""` for an event or an output that isn't there). |
| `Inside.fieldText(page, ownerId, nodeId, field)` | A field as the runtime gets it, holes filled. |
| `Inside.answerName(page, ownerId, nodeId)` | The name a node's value is kept under while the page runs. |
| `Inside.pieces(text)` | A field's text cut into typed text, holes and typed values, in order, each with where it is in the text. |
| `Inside.compile(page)` | The page with every inside written out as steps and wired texts, and the list of problems. |
| `Inside.problems(page)` | The same list as `compile(page).problems`. |
| `Inside.importSteps(owner)` | A part (or the page) with an inside built from its old step lists. |
| `Inside.importPage(page)` | A copy of the page with `importSteps` done for the page itself and for every part. |
| `Inside.insideOf(owner)` | The inside to show and edit for a part or the page. |
| `Inside.empty()` | A new inside with nothing in it. |
| `Inside.addNode(inside, kind, opts?)` | With a new node (the last one in `nodes`). |
| `Inside.removeNode(inside, nodeId)` | Without the node, the wires from and to it, the holes those wires filled in other nodes, and its pins. |
| `Inside.moveNode(inside, nodeId, x, y)` | The node at a new place (rounded). |
| `Inside.setField(inside, nodeId, field, value)` | Sets `props[field]` (`undefined` takes the prop out). |
| `Inside.canConnect(inside, from, to, owner?)` | May a wire go from this output to this input? |
| `Inside.connect(inside, from, to, opts?)` | Adds the wire and the hole it fills. |
| `Inside.disconnect(inside, wireId)` | Without the wire and without its hole (the rest of the field's text stays). |
| `Inside.setInside(page, ownerId, inside)` | A copy of the page with that part's (or, for `"@page"`, the page's own) inside put in. |
| `Inside.pin(inside, nodeId, field, name?)` | Pins a field of a node under a display name (the field's label when no name is given). |
| `Inside.unpin(inside, nodeId, field)` | Without that pin. |
| `Inside.renamePin(inside, nodeId, field, name)` | The pin under a new name. |
| `Inside.pinsOf(owner)` | What the outside panel shows for a part (or the page). |
| `Inside.count(owner)` | How many nodes are inside a part (or the page), for the badge next to "Go inside". |
| `Inside.nodeOfStep(step)` | The id of the node a compiled step came from, or `null` for a step written by hand. |
| `Inside.stepsOfNode(page, ownerId, nodeId)` | The compiled steps of a node in a compiled page, wherever they sit in the part's lists (also inside an If). |

## The model in the page file

A part of the page (and the page itself) may carry an `inside`:

```json
{
  "id": "button1",
  "type": "button",
  "text": "Look up",
  "x": 0,
  "y": 3,
  "w": 6,
  "h": 2,
  "inside": {
    "nodes": [
      {
        "id": "n1",
        "kind": "request",
        "x": 320,
        "y": 80,
        "props": { "method": "GET", "url": "/practice/api/people/{{wire:w2}}" }
      },
      { "id": "n2", "kind": "open", "x": 760, "y": 140, "props": { "url": "/practice/people/{{wire:w4}}" } },
      { "id": "r1", "kind": "ref", "x": 40, "y": 200, "props": { "target": "alias" } }
    ],
    "wires": [
      { "id": "w1", "from": ["@self", "clicked"], "to": ["n1", "run"] },
      { "id": "w2", "from": ["r1", "value"], "to": ["n1", "url"] },
      { "id": "w3", "from": ["n1", "done"], "to": ["n2", "run"] },
      { "id": "w4", "from": ["n1", "json.manager"], "to": ["n2", "url"] }
    ],
    "pins": [{ "node": "n1", "field": "url", "name": "Address" }]
  }
}
```

- **`nodes`**: `{ id, kind, x, y, props }`. `id` is unique in its inside (`n1`, `n2`, ... from `addNode`; any letters, digits and `_` starting with a letter are fine). `kind` is one of the catalog's kinds. `x`, `y` are canvas pixels (whole numbers). `props` are the kind's fields; for an action they are the fields of the step it stands for. Every node may also have `props.note` (a sentence on what it is for; it goes out as the step's `note`).
- **`"@self"`** (`Inside.SELF`) is the part the inside belongs to. It is not in `nodes`. What it gives and takes: `selfPorts`.
- **`wires`**: `{ id, from: [nodeId or "@self", output], to: [nodeId or "@self", input] }`. An output name may go on into a value: `json.manager.login`, `selected.name`, `parts[2]`, `json["odd key"]`. An input is `run` (an action's event input), a field name of the node, or one of the texts the part takes (`to: ["@self", "text"]`).
- **Holes**: a wire into a field fills a hole in that field's text, written `{{wire:<wireId>}}`. A field may hold typed text, one hole, or both (`/people/{{wire:w2}}.json`). Typed `{{ }}` values work as before. `\{{x}}` is typed text. Wires into `run` and into `"@self"` have no hole.
- **`pins`**: `{ node, field, name }`: fields shown in the outside panel under a name.
- **`fed`** (only when not empty): the part's own texts that the last compile wrote from wires, like `["text"]`. The compiler keeps it; don't edit it. It is how a text whose wire was removed gets cleared once, while a text typed by hand is left alone.
- **Anything else** you put in an inside (say `view: { zoom, selfAt }`) is kept as it is by every function here. The model stores no place for `"@self"` on the canvas: keep that in a key of your own.

Two kinds of connection:

- **event**: from an event output (`"@self"`'s `clicked` ..., an action's `done`, an If's `yes` / `no`) to an action's `run`. "When this happens, do that."
- **value**: from any other output to a field (or to one of the part's texts).

What is compiled (never edit these by hand on a part that has an inside):

- the part's event lists (`onClick`, `onEnter`, `onChange`, `onSelect`; the page's `onLoad`, `onTimer`). A part with an inside owns them: an event with no wires has **no key**.
- each step carries `"node": "<nodeId>"`.
- the texts the part takes, when a wire goes into them: `"text": "{{...}}"`.

The page id for the functions below is `"@page"` (`Inside.PAGE`); a part's is its `id`. They call it `ownerId`.

## The catalog

### `Inside.catalog`

`{ groups, kinds, types, unwrapped }`

- `groups`: the palette, in order: `[{ name, kinds: [kind, ...] }]`.
- `kinds`: by kind: `{ kind, title, group, about, role, fields, outputs, defaults }`.
  - `title`: the name shown. `about`: one plain line for the panel.
  - `role`: `"action"` (has the event input `run` and the event output `done`; compiles to one step), `"value"` (works all the time; one output named `value`; compiles into an expression wherever it is wired) or `"ref"` (gives values that already exist: a part of the page, the page address).
  - `fields`: `[{ name, label, type, more, required, placeholder, options?, parts? }]`. `more: true` means rarely used ("more options"). `options` (for `choice`): `[[value, label], ...]`. `parts` (for `part`): the part types that may be picked.
  - `outputs`: `[{ name, label, type, paths, more, path }]`. `type` is a signal type. `paths: true` means the name may go on into the value (`json.manager.login`). Ignore `path` (the compiler uses it).
  - `defaults`: the props a new node starts with.
- `types`: the signal types, for wire colors: `event`, `text`, `number`, `yesno`, `list`, `any`.
- `unwrapped`: the runtime's steps that have no kind of their own: `each` (For each). It keeps working inside an Old steps node.

Field types, and how to edit each:

| type | is | takes a wire |
|---|---|---|
| `text` | a text with values in it. A wire's hole goes in at the caret (`connect` with `at`). Show holes as chips (`pieces`). | yes |
| `value` | one value: typed, or one wire that fills it whole (`connect` replaces what was there). Typed `12` is the number 12; other typed text is a text; a typed `{{ }}` value works. | yes |
| `expr` | a path or sum without braces (`people.json.items`), as the old "From" box. A wire replaces it. | yes |
| `object` | named texts: headers, a JSON body, a table row. The prop is an object (or, for a body, a text). A wire goes into one named text (`connect` with `key`). | yes |
| `plain` | typed text, used as it is (a field name, an attribute name). | no |
| `name` | a name to keep a value under: a letter, then letters, digits, `-`, `_`. Empty means the model picks one. | no |
| `choice` | one of `options`. | no |
| `yesno` | a tick box (`true`, or left out). | no |
| `number` | a typed number (the prop must be a number, not a text). | no |
| `part` | the id of a part of the page; `parts` lists the types allowed. | no |
| `code` | JavaScript (the Script component). | no |
| `color` | a color like `#fff3b0`. | no |
| `steps` | a list of steps as they are (the Old steps component). Show it read-only, or as JSON. | no |

The groups:

| Group | Kinds |
|---|---|
| Calls | Call an API (`request`) |
| Parts | Put into a part (`set`), Fill a dropdown (`options`), Add a row (`addrow`), Press a button (`click`), A part of the page (`ref`) |
| Logic | If (`if`), Compare (`compare`), Choose (`choose`), Remember (`keep`), Wait (`wait`), Ask to confirm (`confirm`), Stop (`stop`) |
| Math | Add (`add`), Subtract (`subtract`), Multiply (`multiply`), Divide (`divide`), Round (`round`) |
| Text | Join text (`join`), Replace (`replace`), Match (regex) (`match`) |
| Lists | Filter (`where`), Count (`count`), Sum (`sum`) |
| Dates | Format a date (`date`) |
| Do | Open a link (`open`), Copy (`copy`), Download (`download`), Notify (`notify`), Play a sound (`sound`), Tab title (`tab`), Status line (`status`) |
| Site | Page address (`site`), Read from the site (`read`), Type into the site (`fill`), Press on the site (`press`), Wait until it shows (`waitfor`), Hide (`hide`), Show again (`show`), Highlight (`highlight`), Filter the site (`filter`) |
| Code | Script (`code`), Old steps (`raw`) |

Every kind:

| kind | name shown | role | fields (`*` required, `+` under more options) | outputs |
|---|---|---|---|---|
| `request` | Call an API | action | `url`* Address (text); `method`+ Method (choice); `headers`+ Headers (object); `body`+ Body (object); `as`+ Answer name (name); `once`+ Fetch once, then reuse (yesno); `continueOnError`+ Keep going if it fails (yesno) | `status` number, `ok` yesno, `text` text, `json` any (paths), `headers` any (paths)+, `url` text+, `ms` number+, `done` event |
| `set` | Put into a part | action | `target`* Into (part); `value` Value (text); `from`+ Or a path (expr) | `done` event |
| `options` | Fill a dropdown | action | `target`* Dropdown (part); `from`* List (expr); `label` Show field (plain); `value` Send field (plain) | `done` event |
| `addrow` | Add a row | action | `target`* Table (part); `value` Row (object); `from`+ Or a path (expr) | `done` event |
| `click` | Press a button | action | `target`* Button (part) | `done` event |
| `if` | If | action | `left` Look at (text); `op` Check (choice); `right` Against (text); `test`+ Or one check (expr) | `yes` event, `no` event, `done` event |
| `compare` | Compare | value | `a` a (value); `op` Check (choice); `b` b (value) | `value` yesno |
| `choose` | Choose | value | `if` if (value); `then` then (value); `else` else (value) | `value` any |
| `keep` | Remember | action | `value` Value (text); `name`+ Name (name); `from`+ Or a path (expr) | `value` any (paths), `done` event |
| `wait` | Wait | action | `seconds`* Seconds (number) | `done` event |
| `confirm` | Ask to confirm | action | `text`* Question (text) | `done` event |
| `stop` | Stop | action | `text` Last words (text) | `done` event |
| `add` | Add | value | `a` a (value); `b` b (value) | `value` number |
| `subtract` | Subtract | value | `a` a (value); `b` b (value) | `value` number |
| `multiply` | Multiply | value | `a` a (value); `b` b (value) | `value` number |
| `divide` | Divide | value | `a` a (value); `b` b (value) | `value` number |
| `round` | Round | value | `value` Number (value); `digits`+ Decimals (value) | `value` number |
| `join` | Join text | value | `text` Text (text) | `value` text |
| `replace` | Replace | value | `text` Text (value); `find` Find (value); `with` Put (value) | `value` text |
| `match` | Match (regex) | value | `text` Text (value); `pattern`* Pattern (value); `group`+ Group (value); `ignoreCase`+ Ignore capitals (yesno) | `value` text |
| `where` | Filter | value | `list` List (value); `field` Field (value); `op` Check (choice); `value` Value (value) | `value` list |
| `count` | Count | value | `list` List (value) | `value` number |
| `sum` | Sum | value | `list` List (value); `field` Field (value) | `value` number |
| `date` | Format a date | value | `value` Date (value); `format` Format (value) | `value` text |
| `open` | Open a link | action | `url`* Address (text) | `done` event |
| `copy` | Copy | action | `value` Value (text); `from`+ Or a path (expr); `format`+ As (choice) | `done` event |
| `download` | Download | action | `value` Value (text); `from`+ Or a path (expr); `name`* File name (text); `format` Format (choice) | `done` event |
| `notify` | Notify | action | `text`* Text (text); `title`+ Title (text) | `done` event |
| `sound` | Play a sound | action | `kind` Sound (choice) | `done` event |
| `tab` | Tab title | action | `title` Title (text); `badge` Count on its icon (text); `blink` Blink until looked at (yesno) | `done` event |
| `status` | Status line | action | `text`* Text (text) | `done` event |
| `site` | Page address | ref | none | `url` text, `host` text, `path` text, `parts` list (paths), `query` any (paths), `hash` text+, `title` text+ |
| `read` | Read from the site | action | `selector`* Which part of the site (text); `attr`+ Read (plain); `all`+ Every match (a list) (yesno); `as`+ Name (name) | `value` text (paths), `done` event |
| `fill` | Type into the site | action | `selector`* Which part of the site (text); `value`* Type (text) | `done` event |
| `press` | Press on the site | action | `selector`* Which part of the site (text) | `done` event |
| `waitfor` | Wait until it shows | action | `selector`* Which part of the site (text); `seconds`+ At most (seconds) (number) | `done` event |
| `hide` | Hide | action | `selector`* Which part of the site (text) | `done` event |
| `show` | Show again | action | `selector`* Which part of the site (text) | `done` event |
| `highlight` | Highlight | action | `selector`* Which part of the site (text); `contains` Only if it has (text); `color`+ Color (color) | `done` event |
| `filter` | Filter the site | action | `selector`* Which part of the site (text); `text` Keep rows with (text) | `done` event |
| `ref` | A part of the page | ref | `target`* Part (part) | what the part it names gives (see `selfPorts`): `value`, and for a table `selected`, `selectedIndex` |
| `code` | Script | action | `code`* JavaScript (code); `input` Give it (text); `as`+ Name (name) | `result` any (paths), `done` event |
| `raw` | Old steps | action | `steps` Steps (steps) | `done` event |

The plain line of each kind (`about`):

- **Call an API**: Asks a web address for data and gives back the answer.
- **Put into a part**: Puts a value into a part of the page: a text, a number, rows for a table.
- **Fill a dropdown**: Fills a dropdown with the items of a list.
- **Add a row**: Adds one row to a table.
- **Press a button**: Runs what another button does, and waits for it.
- **If**: Goes on along "yes" or along "no", then along "done".
- **Compare**: Gives yes or no: how a compares to b.
- **Choose**: Gives Then when If is yes. Otherwise gives Else.
- **Remember**: Keeps a value until the page closes, and gives it to what comes after.
- **Wait**: Pauses for some seconds.
- **Ask to confirm**: Asks OK or Cancel. Cancel ends everything after it.
- **Stop**: Ends here. Nothing after it runs.
- **Add**: a plus b.
- **Subtract**: a minus b.
- **Multiply**: a times b.
- **Divide**: a divided by b.
- **Round**: Rounds a number.
- **Join text**: One text made of typed words and wired values.
- **Replace**: Swaps every piece of a text for another.
- **Match (regex)**: Gives what a pattern finds in a text. Nothing found gives an empty text.
- **Filter**: Keeps the rows of a list where a field compares to a value.
- **Count**: How many items a list has.
- **Sum**: Adds up a list of numbers, or one field of its rows.
- **Format a date**: Shows a date or time the way you write it: DD MMM YYYY HH:mm.
- **Open a link**: Opens a web or mail address in a new tab.
- **Copy**: Copies a value to the clipboard.
- **Download**: Saves a value as a file.
- **Notify**: Shows a desktop notification.
- **Play a sound**: Plays a short sound.
- **Tab title**: Changes the browser tab: its title, a count on its icon, blinking.
- **Status line**: Writes a line in the status bar.
- **Page address**: The address of the page the tool runs on, in pieces.
- **Read from the site**: Reads a text from the site and gives it.
- **Type into the site**: Types a value into one of the site's boxes.
- **Press on the site**: Presses one of the site's buttons.
- **Wait until it shows**: Waits until a part of the site is there.
- **Hide**: Hides parts of the site.
- **Show again**: Shows parts of the site that were hidden.
- **Highlight**: Colors parts of the site.
- **Filter the site**: Keeps the site's rows that have a text, and hides the others.
- **A part of the page**: Gives the value of another part of the page.
- **Script**: Runs your own JavaScript and gives what it returns.
- **Old steps**: Steps kept as they were written, run in order.

## What `"@self"` gives and takes

### `Inside.selfPorts(owner)`

`owner` is a part (`{ type, ... }`) or the page. Returns `{ title, gives, takes }`:

- `title`: what to call it on the canvas ("This button").
- `gives`: its outputs: `{ name, label, type, paths, event?, path? }`. An event has `type: "event"` and `event`: the runtime's list it becomes (`"onClick"`). A value has `paths` (may the name go on into the value) and `path` (ignore).
- `takes`: its inputs: `{ name, label, type, prop }`: a text of the part that a value wire can feed (`prop` is the part's own field, same as `name`). One wire each.

A type with neither (panel, group box, divider, status bar, or an unknown type) gives two empty lists.

```js
Inside.selfPorts({ type: 'button' })
```

Gives:

```json
{
  "title": "This button",
  "gives": [{ "name": "clicked", "label": "clicked", "type": "event", "paths": false, "event": "onClick" }],
  "takes": [{ "name": "text", "label": "Text", "type": "text", "prop": "text" }]
}
```

```js
Inside.selfPorts({ type: 'table' }).gives.map((p) => `${p.name}: ${p.type}`)
```

Gives:

```json
["rowClicked: event", "value: list", "selected: any", "selectedIndex: number"]
```

All of them:

| part | gives: events (the list each becomes) | gives: values | takes |
|---|---|---|---|
| Button (`button`) | `clicked` (onClick) | none | `text` Text (text) |
| Link (`link`) | `clicked` (onClick) | `value` text | `text` Text (text), `url` Address (text) |
| Text box (`textbox`) | `enter` (onEnter) | `value` text | none |
| Dropdown (`dropdown`) | `changed` (onChange) | `value` text | none |
| Checkbox (`checkbox`) | `changed` (onChange) | `value` yesno | none |
| Date picker (`date`) | `changed` (onChange) | `value` text | none |
| File picker (`file`) | `changed` (onChange) | `value` any (paths) | none |
| Table (`table`) | `rowClicked` (onSelect) | `value` list (paths), `selected` any (paths), `selectedIndex` number | `rows` Rows (list) |
| Label (`label`) | none | `value` text | `text` Text (text) |
| Badge (`badge`) | none | `value` text | `text` Text (text) |
| Progress bar (`progress`) | none | `value` number | `value` Value (number), `max` Out of (number) |
| Image (`image`) | none | `value` text | `src` Picture address (text) |
| JSON box (`json`) | none | `value` any (paths) | `value` Value (any) |
| The page | `opened` (onLoad), `timer` (onTimer) | none | none |

Notes: a text box has only `enter` (the runtime has no "changed" for it; its value is read live by anything wired to it). A table's `value` is its rows; `selected` is the clicked row (`selected.name` is a path into it). A link's and an image's `value` is the address they show. The timer only runs when the page has `every` (minutes).

## Asking about kinds and nodes

### `Inside.kindOf(kind)`

One kind's entry of the catalog (a copy), or `null` for a kind that isn't there.

```js
Inside.kindOf('open')
```

Gives:

```json
{
  "kind": "open",
  "title": "Open a link",
  "group": "Do",
  "about": "Opens a web or mail address in a new tab.",
  "role": "action",
  "fields": [
    {
      "name": "url",
      "label": "Address",
      "type": "text",
      "more": false,
      "required": true,
      "placeholder": "/practice/people/mchen"
    }
  ],
  "outputs": [{ "name": "done", "label": "done", "type": "event", "paths": false, "more": false, "path": "" }],
  "defaults": { "url": "" }
}
```

### `Inside.fieldsOf(kind)`

The kind's fields (a copy); `[]` for an unknown kind.

```js
Inside.fieldsOf('compare')
```

Gives:

```json
[
  { "name": "a", "label": "a", "type": "value", "more": false, "required": false, "placeholder": "" },
  {
    "name": "op",
    "label": "Check",
    "type": "choice",
    "more": false,
    "required": false,
    "placeholder": "",
    "options": [
      ["is", "is"],
      ["isnt", "isn't"],
      ["gt", "is more than"],
      ["lt", "is less than"],
      ["gte", "is at least"],
      ["lte", "is at most"],
      ["contains", "contains"]
    ]
  },
  { "name": "b", "label": "b", "type": "value", "more": false, "required": false, "placeholder": "" }
]
```

### `Inside.titleOf(node)`

The name shown for a node: its kind's `title` (`"Something unknown"` for a kind that isn't in the catalog).

```js
[Inside.titleOf({ id: 'n1', kind: 'request' }), Inside.titleOf({ id: 'n9', kind: 'teleport' })]
```

Gives:

```json
["Call an API", "Something unknown"]
```

### `Inside.inputsOf(node)`

The dots on the left of a node: `[{ name, label, event, field, more }]`. `event: true` is the `run` input (actions only, always first). The others are the fields that take a wire, with `field`: the field's type (`text`, `value`, `expr`, `object`).

```js
Inside.inputsOf({ id: 'n1', kind: 'request', props: {} })
```

Gives:

```json
[
  { "name": "run", "label": "run", "event": true, "field": null, "more": false },
  { "name": "url", "label": "Address", "event": false, "field": "text", "more": false },
  { "name": "headers", "label": "Headers", "event": false, "field": "object", "more": true },
  { "name": "body", "label": "Body", "event": false, "field": "object", "more": true }
]
```

### `Inside.outputsOf(node, tested?, page?)`

The rows on the right of a node: `[{ name, label, type, event, paths, more, depth, value? }]`.

- `tested`: the node's own value from a test or the last run. For Call an API that is the answer as the runtime keeps it: `{ status, ok, text, json, headers, url, ms }`. For Script, Remember and Read it is the value itself. With it, each row has `value`, rows of type `any` take the value's real type, and every field inside a `paths` output becomes a row of its own (`name` is the full output name to wire from, `label` the last piece, `depth` how deep it sits; a list gives a row for its first item, `[0]`).
- `page`: needed for `ref` nodes only (the part they name decides what they give).
- Events come last (`done`; for If: `yes`, `no`, `done`).

```js
Inside.outputsOf({ id: 'n1', kind: 'request', props: {} }).map((r) => `${r.name}: ${r.type}${r.more ? ' (more)' : ''}`)
```

Gives:

```json
[
  "status: number",
  "ok: yesno",
  "text: text",
  "json: any",
  "headers: any (more)",
  "url: text (more)",
  "ms: number (more)",
  "done: event"
]
```

```js
Inside.outputsOf({ id: 'n1', kind: 'request', props: {} }, { status: 200, ok: true, text: '...', json: { login: 'mchen', manager: { login: 'dkim' }, reports: [{ login: 'apatel' }] } })
  .filter((r) => r.name.startsWith('json')).map((r) => ({ name: r.name, label: r.label, type: r.type, depth: r.depth }))
```

Gives:

```json
[
  { "name": "json", "label": "answer", "type": "any", "depth": 0 },
  { "name": "json.login", "label": "login", "type": "text", "depth": 1 },
  { "name": "json.manager", "label": "manager", "type": "any", "depth": 1 },
  { "name": "json.manager.login", "label": "login", "type": "text", "depth": 2 },
  { "name": "json.reports", "label": "reports", "type": "list", "depth": 1 },
  { "name": "json.reports[0]", "label": "first item", "type": "any", "depth": 2 },
  { "name": "json.reports[0].login", "label": "login", "type": "text", "depth": 3 }
]
```

```js
Inside.outputsOf({ id: 'r1', kind: 'ref', props: { target: 'team' } }, undefined, { components: [{ id: 'team', type: 'table' }] }).map((r) => r.name)
```

Gives:

```json
["value", "selected", "selectedIndex"]
```

### `Inside.typeOf(page, ownerId, source, lastValues?)`

The signal type of an output, for the color of a wire that starts there: `"event"`, `"text"`, `"number"`, `"yesno"`, `"list"` or `"any"`. `source` is `[nodeId or "@self", output]`.

`lastValues` (optional): `{ <nodeId>: that node's value from a test or the last run, "@self": the part's own value }`. With it, a path into an answer (and anything the catalog only knows as `any`) takes the type of the real value. Without it a path is `"any"`. An output that isn't there is `"any"`.

```js
[
  Inside.typeOf(page, 'button1', ['@self', 'clicked']),
  Inside.typeOf(page, 'button1', ['n1', 'status']),
  Inside.typeOf(page, 'button1', ['r1', 'value']),
  Inside.typeOf(page, 'button1', ['n1', 'json.manager']),
  Inside.typeOf(page, 'button1', ['n1', 'json.manager'], { n1: { status: 200, json: { manager: 'dkim' } } }),
]
```

Gives:

```json
["event", "number", "text", "any", "text"]
```

### `Inside.exprOf(page, ownerId, source)`

What goes between `{{` and `}}` to read that output while the page runs (`""` for an event or an output that isn't there). Useful to show a live value: `Banana._.evalExpr(app.scope(), expr)`.

```js
[Inside.exprOf(page, 'button1', ['r1', 'value']), Inside.exprOf(page, 'button1', ['n1', 'json.manager.login']), Inside.exprOf(page, 'button1', ['n1', 'done'])]
```

Gives:

```json
["alias", "button1_n1.json.manager.login", ""]
```

### `Inside.fieldText(page, ownerId, nodeId, field)`

A field as the runtime gets it, holes filled: for an action the compiled text, for a value node `{{its input as an expression}}`. To show what it comes to right now (the "= ..." line under a field): `Banana._.fill(text, app.scope())`, or `fillUrl` for an address. `""` when the node or the prop isn't there.

```js
Inside.fieldText(page, 'button1', 'n1', 'url')
```

Gives:

```json
"/practice/api/people/{{alias}}"
```

### `Inside.answerName(page, ownerId, nodeId)`

The name a node's value is kept under while the page runs: the name the user gave it (`props.as`; `props.name` for Remember), else `<part id>_<node id>` (`page_<node id>` for the page; a `_` is added while the name is some part's id). `""` for nodes that keep nothing (only Call an API, Script, Read from the site and Remember do). After a run, `app.scope()[name]` is that node's value: put it into `lastValues[nodeId]` and pass it to `outputsOf` as `tested`.

```js
[Inside.answerName(page, 'button1', 'n1'), Inside.answerName(page, 'button1', 'n2')]
```

Gives:

```json
["button1_n1", ""]
```

### `Inside.pieces(text)`

A field's text cut into typed text, holes and typed values, in order, each with where it is in the text: `{ type: "text" | "hole" | "expr", text, start, end, wire?, expr? }`. For drawing holes as chips, and for turning a click into a caret position for `connect`.

```js
Inside.pieces('/people/{{wire:w2}}.json')
```

Gives:

```json
[
  { "type": "text", "text": "/people/", "start": 0, "end": 8 },
  { "type": "hole", "wire": "w2", "text": "{{wire:w2}}", "start": 8, "end": 19 },
  { "type": "text", "text": ".json", "start": 19, "end": 24 }
]
```

## Compiling

### `Inside.compile(page)`

Returns `{ page, problems }`. `page` is a copy in which the page itself (when it has `page.inside`) and every part that has an `inside` got its event lists and wired texts written from the graph. Parts without an inside come back byte for byte the same. Pure: the same page in gives the same page out, and compiling twice gives the same as once. It never throws; with problems it still returns the best page it can.

Call it after every edit: `page = Inside.compile(Inside.setInside(page, ownerId, newInside)).page`, then save and preview that page.

```js
const result = Inside.compile(page);
return { onClick: result.page.components[1].onClick, problems: result.problems };
```

Gives:

```json
{
  "onClick": [
    { "do": "request", "method": "GET", "url": "/practice/api/people/{{alias}}", "as": "button1_n1", "node": "n1" },
    { "do": "open", "url": "/practice/people/{{button1_n1.json.manager}}", "node": "n2" }
  ],
  "problems": []
}
```

How a graph becomes steps and values:

- **Events.** For each event `"@self"` gives: the actions wired to it run top to bottom (by `y`, then `x`, then id). After each action comes everything wired to its `done`, the same way (depth first), before the next action of the same event. That order is the event's step list. An event with no steps has no key on the part.
- **If** compiles to the `if` step: the chain from `yes` is its `then`, the chain from `no` its `else`, and the chain from `done` follows the step. Its `op` may also be `yes` ("is yes") or `no` ("is no"): then only `left` is looked at, and the step goes out with a `test`. A typed `test` (under more options) wins over `left` / `op` / `right`.
- **Old steps** (`raw`) puts its `props.steps` out as they are, each marked with the node.
- An action reached twice in one event runs once and is reported. An action nothing runs is left out and reported.
- **Texts of an action**: each hole becomes `{{<expression>}}` in place; typed text and typed `{{ }}` stay. In an `expr` field the expression goes in without braces.
- **Expressions** (`exprOf`): `"@self"` value: the part's id, plus the path. `ref`: the id of the part it names, plus the path. `site`: `site.<name>`. An action's output: `<answer name>.<path>`. A value node: its own expression built from its inputs, in brackets.
- **An input of a value node** becomes an expression like this: exactly one hole: the source's expression. A typed number (in a `value` field): that number. Typed text: a quoted text (quotes, backslashes, line breaks and braces are escaped). A typed `{{ }}` value: that value. Several pieces: glued end to end with the runtime's `glue` filter (never added up).
- **What the part takes**: a wire into `["@self", "text"]` makes the part's `text` be `{{<expression>}}`, which the runtime keeps up to date. Only values, references and the part's own values may feed it. An action's answer (straight, or through value nodes) is reported instead, and the text is left alone.
- **Answer names**: Call an API, Script, Read and Remember keep their value under `answerName(...)`; the compiled step gets that name (`as`, or `name` for Remember).

```js
// picture 2: two boxes -> Multiply -> Compare / Subtract -> Join text -> Choose -> the label's text
let g = Inside.empty();
const add = (kind, props) => { g = Inside.addNode(g, kind, { props }); return g.nodes[g.nodes.length - 1].id; };
const price = add('ref', { target: 'price' }); const qty = add('ref', { target: 'qty' });
const times = add('multiply'); const enough = add('compare', { op: 'gte', b: '50' }); const short = add('subtract', { a: '50' });
const words = add('join', { text: 'Add  more for free delivery' }); const pick = add('choose', { then: 'Free delivery' });
g = Inside.connect(g, [price, 'value'], [times, 'a']);
g = Inside.connect(g, [qty, 'value'], [times, 'b']);
g = Inside.connect(g, [times, 'value'], [enough, 'a']);
g = Inside.connect(g, [times, 'value'], [short, 'b']);
g = Inside.connect(g, [short, 'value'], [words, 'text'], { at: 4 });
g = Inside.connect(g, [enough, 'value'], [pick, 'if']);
g = Inside.connect(g, [words, 'value'], [pick, 'else']);
g = Inside.connect(g, [pick, 'value'], ['@self', 'text']);
const basket = { title: 'Basket', host: 'https://example.com', path: '/basket', components: [
  { id: 'price', type: 'textbox', x: 0, y: 0, w: 4, h: 2 }, { id: 'qty', type: 'textbox', x: 5, y: 0, w: 4, h: 2 }, { id: 'note', type: 'label', x: 0, y: 3, w: 9, h: 2, inside: g }] };
return Inside.compile(basket).page.components[2].text;
```

Gives:

```json
"{{((price * qty) >= 50) ? 'Free delivery' : ('Add ' | glue(50 - (price * qty), ' more for free delivery'))}}"
```

### `Inside.problems(page)`

The same list as `compile(page).problems`: `[{ part, node, wire, field, code, text }]`.

- `part`: the owner (`"@page"` or a part's id). `node`, `wire`, `field`: what to point at, or `null`.
- `text`: a plain sentence that names the node as the user sees it. Show it as it is.
- `code`: what kind of problem, for an icon or a filter:

| code | when |
|---|---|
| `unrun` | an action nothing runs (no event reaches its `run`) |
| `twice` | an action reached twice in one event; it runs once |
| `nowire` | a hole in a field that no wire fills (the step runs with nothing there) |
| `nohole` | a wire into a field whose text has no hole for it |
| `nofield` | a wire to an input that doesn't exist (on a node or on the part) |
| `badwire` | a wire from or to a node that is gone, or from an output that doesn't exist |
| `mismatch` | an event wired into a field, or a value wired into `run` |
| `crowded` | two wires into one text of the part (the first is used) |
| `answer` | an action's answer wired into the part itself ("Use Put into a part, wired after the call.") |
| `loop` | value nodes that feed each other in a circle |
| `gone` | a `part` field that names a part no longer on the page (also a `ref`) |
| `wrongpart` | a `part` field that names a part of a type it can't use |
| `missing` | a required field that is empty |
| `pattern` | a Match pattern that can't be read |
| `unknown` | a node of a kind that isn't in the catalog |
| `twin` | two nodes, or two wires, with the same id |

```js
Inside.problems({ ...page, components: [page.components[0], { ...button, inside: { ...inside, wires: inside.wires.filter((w) => w.id !== 'w3') } }] })
```

Gives:

```json
[
  {
    "part": "button1",
    "node": "n2",
    "wire": null,
    "field": null,
    "code": "unrun",
    "text": "Nothing runs Open a link. Wire an event into its \"run\"."
  }
]
```

## Bringing old step lists in

### `Inside.importSteps(owner)`

`owner` is a part or the page. Returns a copy with an `inside` built from its step lists: per event a row of action nodes, 260 apart, wired `"@self"` event -> first -> `done` -> next. Each node's `props` are the step's fields unchanged (typed `{{ }}` stay typed text). An `if` whose branches are flat becomes an If node with its two chains on rows below it; a For each, or an If with something nested, becomes an Old steps node holding the step as it was. The first node of the first event sits at (320, 80); each event starts a new row, 160 lower.

Two things are added so typed values keep working: a Call an API without an answer name gets `as: "response"`, a Script without one gets `as: "result"` (the names the runtime used by itself).

An owner that already has an inside, or has no steps, comes back unchanged (no `inside` is made). `compile(importSteps(c))` gives back steps that do the same.

```js
Inside.importSteps({ id: 'go', type: 'button', onClick: [
  { do: 'request', url: '/practice/api/people/{{alias}}' },
  { do: 'if', left: '{{response.ok}}', op: 'is', right: 'true', then: [{ do: 'set', target: 'note', from: 'response.json.name' }], else: [{ do: 'status', text: 'Nobody by that name' }] },
] }).inside
```

Gives:

```json
{
  "nodes": [
    {
      "id": "n1",
      "kind": "request",
      "x": 320,
      "y": 80,
      "props": { "url": "/practice/api/people/{{alias}}", "as": "response" }
    },
    {
      "id": "n2",
      "kind": "if",
      "x": 580,
      "y": 80,
      "props": { "left": "{{response.ok}}", "op": "is", "right": "true" }
    },
    { "id": "n3", "kind": "set", "x": 840, "y": 240, "props": { "target": "note", "from": "response.json.name" } },
    { "id": "n4", "kind": "status", "x": 840, "y": 400, "props": { "text": "Nobody by that name" } }
  ],
  "wires": [
    { "id": "w1", "from": ["@self", "clicked"], "to": ["n1", "run"] },
    { "id": "w2", "from": ["n1", "done"], "to": ["n2", "run"] },
    { "id": "w3", "from": ["n2", "yes"], "to": ["n3", "run"] },
    { "id": "w4", "from": ["n2", "no"], "to": ["n4", "run"] }
  ],
  "pins": []
}
```

### `Inside.importPage(page)`

A copy of the page with `importSteps` done for the page itself and for every part. Use it when an old page is opened.

```js
const old = { title: 'Old', host: 'https://example.com', path: '/old', onLoad: [{ do: 'status', text: 'Ready' }],
  components: [{ id: 'go', type: 'button', x: 0, y: 0, w: 4, h: 2, onClick: [{ do: 'open', url: '/practice' }] }, { id: 'note', type: 'label', x: 0, y: 3, w: 4, h: 2 }] };
const now = Inside.importPage(old);
return [Inside.count(now), Inside.count(now.components[0]), Inside.count(now.components[1])];
```

Gives:

```json
[1, 1, 0]
```

### `Inside.insideOf(owner)`

The inside to show and edit for a part or the page: its own; or, when it has none, the one `importSteps` builds from its step lists; or an empty one. Always a copy, with `nodes`, `wires` and `pins` in place. **Start every edit from this**, not from `owner.inside`: a part that has an inside owns its events, so giving an old part a fresh inside without bringing its steps in would drop them at the next compile.

```js
const old = { id: 'go', type: 'button', onClick: [{ do: 'open', url: '/practice' }] };
return [Inside.insideOf(old).nodes.map((n) => n.kind), Inside.insideOf({ id: 'note', type: 'label' }), Inside.insideOf(button) === button.inside];
```

Gives:

```json
[["open"], { "nodes": [], "wires": [], "pins": [] }, false]
```

## Editing an inside

Each of these takes an inside (from `insideOf(owner)`; `undefined` works as an empty one) and returns a **new** inside. `from` and `to` are the two-item lists of a wire. After an edit: `page = Inside.compile(Inside.setInside(page, ownerId, g)).page`.

### `Inside.empty()`

A new inside with nothing in it.

```js
Inside.empty()
```

Gives:

```json
{ "nodes": [], "wires": [], "pins": [] }
```

### `Inside.addNode(inside, kind, opts?)`

`opts`: `{ x, y, props, id }`, all optional. The new node is the **last** one in `nodes`. Its props are the kind's `defaults` with `opts.props` over them; `x`, `y` are rounded; the id is the next free `n<number>` unless `opts.id` is given. Throws for an unknown kind or an id that is taken or not a name.

```js
Inside.addNode(Inside.empty(), 'request', { x: 320, y: 80 }).nodes
```

Gives:

```json
[{ "id": "n1", "kind": "request", "x": 320, "y": 80, "props": { "method": "GET", "url": "" } }]
```

### `Inside.removeNode(inside, nodeId)`

Without the node, the wires from and to it, the holes those wires filled in other nodes, and its pins. A node that isn't there changes nothing.

```js
const g = Inside.removeNode(inside, 'r1');
return { nodes: g.nodes.map((n) => n.id), wires: g.wires.map((w) => w.id), url: g.nodes[0].props.url };
```

Gives:

```json
{ "nodes": ["n1", "n2"], "wires": ["w1", "w3", "w4"], "url": "/practice/api/people/" }
```

### `Inside.moveNode(inside, nodeId, x, y)`

The node at a new place (rounded). Throws when the node is gone.

```js
Inside.moveNode(inside, 'n2', 800.4, 300).nodes[1]
```

Gives:

```json
{ "id": "n2", "kind": "open", "x": 800, "y": 300, "props": { "url": "/practice/people/{{wire:w4}}" } }
```

### `Inside.setField(inside, nodeId, field, value)`

Sets `props[field]` (`undefined` takes the prop out). Use it for every typed change, also from the outside panel's pinned fields, and for `note`. When the new text no longer has a wire's hole, that wire goes too; holes you leave in the text keep their wires. Throws when the node is gone.

```js
const g = Inside.setField(inside, 'n1', 'url', '/practice/api/tickets');
return { url: g.nodes[0].props.url, wires: g.wires.map((w) => w.id) };
```

Gives:

```json
{ "url": "/practice/api/tickets", "wires": ["w1", "w3", "w4"] }
```

### `Inside.canConnect(inside, from, to, owner?)`

May a wire go from this output to this input? `{ ok: true }` or `{ ok: false, why }` (`why` is a plain sentence for a tooltip). Give `owner` (the part or the page the inside belongs to) so that `"@self"`'s outputs and inputs are checked against its type; without it any `"@self"` name is accepted.

The rules: an event goes only into `run`; a value goes only into a field that takes wires or into one of the part's texts; no wire from a node to itself; no rings of actions; no circles of value nodes; an action's answer can't go straight into the part.

```js
[
  Inside.canConnect(inside, ['n1', 'json.name'], ['n2', 'url'], button),
  Inside.canConnect(inside, ['r1', 'value'], ['n2', 'run'], button),
  Inside.canConnect(inside, ['n1', 'json.name'], ['@self', 'text'], button),
]
```

Gives:

```json
[
  { "ok": true },
  { "ok": false, "why": "Only an event can go into \"run\". Drop a value on one of the fields." },
  { "ok": false, "why": "An answer can't go straight into the part. Use Put into a part, wired after the call." }
]
```

### `Inside.connect(inside, from, to, opts?)`

Adds the wire and the hole it fills. The new wire is the **last** one in `wires`. Throws an `Error` with the `why` of `canConnect` when the two can't be wired.

`opts`:

- `at`: for a `text` field, the caret position (an index into the field's text) where the hole goes. A caret inside a hole or a typed `{{ }}` moves to just after it. Without `at`, the hole **replaces** what was in the field.
- `key`: for an `object` field (headers, body, a row): the name of the text that gets the hole (`at` works inside that text).
- `owner`: passed on to `canConnect`.
- `id`: the wire's id (else the next free `w<number>`).

What else it does:

- A `value` or `expr` field always takes the hole whole (whatever `at` says).
- Wires whose holes were replaced go.
- Into `"@self"`: one wire for each of the part's texts; a new one replaces the old one. No hole.
- Into `run`: no hole.
- A value from one action into another action that nothing runs yet also adds an event wire `done` -> `run` between them (just before the value wire in the list). Not when that would make a ring.

```js
let g = Inside.addNode(inside, 'status', { props: { text: 'Found  today' } });       // n3
g = Inside.connect(g, ['n1', 'json.name'], ['n3', 'text'], { at: 6, owner: button });
return { text: g.nodes[3].props.text, newWires: g.wires.slice(4) };
```

Gives:

```json
{
  "text": "Found {{wire:w5}} today",
  "newWires": [
    { "id": "w6", "from": ["n1", "done"], "to": ["n3", "run"] },
    { "id": "w5", "from": ["n1", "json.name"], "to": ["n3", "text"] }
  ]
}
```

```js
Inside.connect(inside, ['r1', 'value'], ['n1', 'headers'], { key: 'x-who' }).nodes[0].props.headers
```

Gives:

```json
{ "x-who": "{{wire:w5}}" }
```

### `Inside.disconnect(inside, wireId)`

Without the wire and without its hole (the rest of the field's text stays). A wire that isn't there changes nothing.

```js
const g = Inside.disconnect(inside, 'w2');
return { url: g.nodes[0].props.url, wires: g.wires.map((w) => w.id) };
```

Gives:

```json
{ "url": "/practice/api/people/", "wires": ["w1", "w3", "w4"] }
```

### `Inside.setInside(page, ownerId, inside)`

A copy of the page with that part's (or, for `"@page"`, the page's own) inside put in. Not compiled yet. Throws when there is no such part.

```js
Inside.count(Inside.setInside(page, 'note', Inside.addNode(undefined, 'site')).components[2])
```

Gives:

```json
1
```

## Pins: fields shown in the outside panel

### `Inside.pin(inside, nodeId, field, name?)`

Pins a field of a node under a display name (the field's label when no name is given). Pinning a pinned field renames it. Any field of the kind can be pinned. Throws when the node is gone or its kind has no such field.

```js
Inside.pin(inside, 'n2', 'url', 'Where it opens').pins
```

Gives:

```json
[{ "node": "n1", "field": "url", "name": "Address" }, { "node": "n2", "field": "url", "name": "Where it opens" }]
```

### `Inside.unpin(inside, nodeId, field)`

Without that pin.

```js
Inside.unpin(inside, 'n1', 'url').pins
```

Gives:

```json
[]
```

### `Inside.renamePin(inside, nodeId, field, name)`

The pin under a new name. An empty name, or a pin that isn't there, changes nothing.

```js
Inside.renamePin(inside, 'n1', 'url', 'Who to look up').pins
```

Gives:

```json
[{ "node": "n1", "field": "url", "name": "Who to look up" }]
```

### `Inside.pinsOf(owner)`

What the outside panel shows for a part (or the page): one entry per pin, in order: `{ node, field, name, kind, title, type, def, value, gone }`. `title` is the node's name ("Call an API"), `type` and `def` the field's type and whole definition, `value` the prop as it is (a text with holes: draw them as chips with `pieces`). `gone: true` when its node or field is no longer there. To change a pinned value: `setField`, then `setInside` and `compile`. `[]` for a part with no inside.

```js
Inside.pinsOf(button)
```

Gives:

```json
[
  {
    "node": "n1",
    "field": "url",
    "name": "Address",
    "kind": "request",
    "title": "Call an API",
    "type": "text",
    "def": {
      "name": "url",
      "label": "Address",
      "type": "text",
      "more": false,
      "required": true,
      "placeholder": "/practice/api/people/mchen"
    },
    "value": "/practice/api/people/{{wire:w2}}",
    "gone": false
  }
]
```

### `Inside.count(owner)`

How many nodes are inside a part (or the page), for the badge next to "Go inside". 0 when it has no inside.

```js
[Inside.count(button), Inside.count(page.components[0])]
```

Gives:

```json
[3, 0]
```

## Lighting nodes while the page runs

The runtime calls `opts.onStep({ step, from, phase, ok, error })` at the start and the end of every step (`Banana.mount(el, page, { onStep })`). `from` is the id of the part whose event is running (`"page opens"` and `"timer"` for the page's own).

### `Inside.nodeOfStep(step)`

The id of the node a compiled step came from, or `null` for a step written by hand. In `onStep`: light `Inside.nodeOfStep(e.step)` in the inside of the part `e.from`.

```js
Inside.nodeOfStep({ do: 'open', url: '/practice', node: 'n2' })
```

Gives:

```json
"n2"
```

### `Inside.stepsOfNode(page, ownerId, nodeId)`

The compiled steps of a node in a compiled page, wherever they sit in the part's lists (also inside an If). An action has one; Old steps has one per step it holds (and those inside them); a value or a reference has none.

```js
Inside.stepsOfNode(Inside.compile(page).page, 'button1', 'n2')
```

Gives:

```json
[{ "do": "open", "url": "/practice/people/{{button1_n1.json.manager}}", "node": "n2" }]
```

Values after a run: `app.scope()` has every part's value by id and every kept answer by name. For a node, `app.scope()[Inside.answerName(page, ownerId, nodeId)]`; for `"@self"`, `app.scope()[ownerId]`. Feed those to `typeOf` (as `lastValues`) and `outputsOf` (as `tested`).

## Things to know

- **Old pages first.** When a page is opened, run `Inside.importPage(page)` once (or start each edit from `Inside.insideOf(owner)`). A part with an inside owns its event lists: steps that are not in the graph are dropped by `compile`.
- **For each** has no component. An old For each stays an Old steps node and runs as before.
- A value node has one output, `value`, and it takes no path. To read a field of a list's row, wire from the source that has it (a call's `json.items[0].name`, a table's `selected.name`).
- A wire into the part itself fills the whole text. For "Total: 12", put a Join text in front.
- The part's own texts that take wires (`selfPorts(owner).takes`): show them in the outside panel as wired (read-only) while `inside.fed` lists them.
- A table's `rows` and a JSON box's `value` follow a wire only with the runtime edits E4 and E5 of `EDITS.md`.
- Old pages: a step that named its value with "From" keeps it in `from` ("Or a path", under more options). While `from` is filled it wins over Value, as in the runtime.
- Renaming a part's id is not followed by the model: `ref` nodes and `part` fields that named it report `gone` until they are pointed at the new id (`setField(inside, nodeId, "target", newId)`).
- The words the user reads here (titles, labels, the plain lines, problem sentences, `why`) are in the model, so the canvas and the panel say the same.
