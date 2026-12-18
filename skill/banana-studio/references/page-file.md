# The page file

A page is one JSON file, `pages/<name>.json`. The builder saves every change to it and shows changes made to the file by an editor or an agent at once. This file says what is in it. Build it with a script (see `tools.md`); don't type the compiled parts by hand.

## The page's own fields

| Field | What it is |
|---|---|
| `title` | The page's name, as the person reads it. |
| `description` | One or two sentences on what the page does. |
| `note` | Plain words for whoever opens the page in the builder: what it is for, where to look. |
| `group` | Where it sits in the builder's Pages list. Use the person's existing group names when they have some. |
| `host` | The site the page lives on: `https://...` with no path. Pick the site the page calls most. |
| `path` | A made-up address on that site, starting with `/banana/`. A page of its own takes over that address. |
| `kind`, `match`, `designUrl` | Only for parts on an existing site (`"kind": "site"`), instead of `path`. See `outside-parts.md`. |
| `theme` | `light` or `dark`: how the exported page looks. |
| `grid` | 24: the size of one cell in px. Leave it. |
| `version` | Leave it at `0.0.0`: every export raises it. |
| `width` | Cells. Only when the page should be wider than its parts. |
| `look` | The page's own look: `accent`, `background`, `surface`, `text`, `border`, `radius`, `font`. See `outside-parts.md`. |
| `libraries` | File names in the project's `libs/` folder, for Script components. |
| `every` | Minutes. With it, the page's `timer` event runs that often. |
| `components` | The list of outside parts. See `outside-parts.md`. |
| `inside` | The page's own inside: what happens when it opens, and on the timer. |
| `onLoad`, `onTimer` | Written by `compile` from the page's inside. Never edit them by hand. |

## A part

```json
{ "id": "go", "type": "button", "text": "Get the product", "note": "What it is for.", "x": 0, "y": 0, "w": 8, "h": 1 }
```

- `id`: starts with a letter; letters, digits, `-`, `_`. It is how the inside of any part reaches this one.
- `type`: one of the part types in `outside-parts.md`.
- `x`, `y`, `w`, `h`: whole grid cells. `x` and `y` from 0, `w` and `h` at least 1.
- `note`: one plain sentence on what the part is for. Every part needs one.
- `look` (optional): colors, size and so on. See `outside-parts.md`.
- `inside` (optional): how the part is wired. Below.

## The two layers

- **Outside** is what the person sees: the parts, where they sit, how they look. A part's fields above are all outside.
- **Inside** is what a part does: components wired together, reached in the builder with **Go inside ›** or a double-click on the part. Each part has its own inside, and the page has one too.

## `inside`

```json
"inside": {
  "nodes": [ { "id": "n1", "kind": "request", "x": 320, "y": 80, "props": { "url": "...", "note": "..." } } ],
  "wires": [ { "id": "w1", "from": ["@self", "clicked"], "to": ["n1", "run"] } ],
  "pins":  [ { "node": "n1", "field": "url", "name": "Address" } ]
}
```

- **`nodes`**: the components. `id` is unique in its inside (`n1`, `n2`, ... when the model adds them). `kind` is a kind from `inside-components.md`. `x`, `y` are canvas pixels: lay actions out left to right about 300 apart, and put value components and references below the row of actions. `props` are the kind's fields, plus `note`.
- **`wires`**: `from` is `[component id or "@self", output]`, `to` is `[component id or "@self", input]`. See `wires.md`.
- **Gaps**: a wire into a field fills a gap in that field's text, written `{{wire:<wire id>}}`. A field may hold typed words, one gap, or both: `https://example.com/items/{{wire:w2}}.json`. The model writes gaps when it connects; never type one.
- **`pins`**: fields shown outside, in the part's **Look** tab under **Pinned**, each under a name. Pin what the person will change often (an address, a limit, the words of a message), so they don't need to go inside for it. `Inside.pin(inside, nodeId, field, name)`, or `pin(node, field, name)` in the kit.
- **`fed`**: written by `compile` when a wire feeds one of the part's own texts. Never edit it.
- Anything else in an inside (the builder keeps `view` there) is left as it is.

## `"@self"` and `"@page"`

- `"@self"` (`Inside.SELF`) is the part the inside belongs to. It is not in `nodes`. On the canvas it is the edge box: **This button**, **This text box**, **This page**. It gives the part's events and values, and takes wires into the part's own texts.
- `"@page"` (`Inside.PAGE`) is the id to use for the page's own inside: `Inside.setInside(page, "@page", inside)`, or `kit.inside(p, kit.PAGE, ...)`.

## What each part type gives and takes

Made by `tools/make-skill-tables.js` from `Inside.selfPorts`. "Goes deeper" means the name can go on into the value: a table's `selected.title`, a file picker's `value[0].name`.

<!-- made:self-ports -->
| Part type | Edge box | Events it gives (the list each becomes) | Values it gives | Texts it takes |
|---|---|---|---|---|
| `panel` | This panel | none | none | none |
| `groupbox` | This group box | none | none | none |
| `divider` | This divider | none | none | none |
| `label` | This label | none | `value`: text | `text` Text (text) |
| `badge` | This badge | none | `value`: text | `text` Text (text) |
| `textbox` | This text box | `enter` (`onEnter`) | `value`: text | none |
| `dropdown` | This dropdown | `changed` (`onChange`) | `value`: text | none |
| `checkbox` | This checkbox | `changed` (`onChange`) | `value`: yes/no | none |
| `date` | This date picker | `changed` (`onChange`) | `value`: text | none |
| `file` | This file picker | `changed` (`onChange`) | `value`: anything, goes deeper | none |
| `button` | This button | `clicked` (`onClick`) | none | `text` Text (text) |
| `link` | This link | `clicked` (`onClick`) | `value`: text | `text` Text (text); `url` Address (text) |
| `progress` | This progress bar | none | `value`: number | `value` Value (number); `max` Out of (number) |
| `image` | This picture | none | `value`: text | `src` Picture address (text) |
| `table` | This table | `rowClicked` (`onSelect`) | `value`: list, goes deeper; `selected`: anything, goes deeper; `selectedIndex`: number | `rows` Rows (list) |
| `json` | This JSON box | none | `value`: anything, goes deeper | `value` Value (anything) |
| `status` | This status bar | none | none | none |
| the page (`"@page"`) | This page | `opened` (`onLoad`), `timer` (`onTimer`) | none | none |
<!-- /made:self-ports -->

- A text box has only `enter`. Its value is read live by anything wired to it, so no "changed" event is needed.
- A table's `value` is its rows. `selected` is the clicked row, and `selected.title` is a field of it.
- A link's and an image's `value` is the address they show.
- The page's `timer` only runs when the page has `every`.
- Panels, group boxes, dividers and the status bar give and take nothing. They have no inside worth opening.
- From inside one part, another part is reached with the component A part of the page (`ref`). It gives the same values that part gives here.

## What `compile` writes

`Inside.compile(page)` returns `{ page, problems }`. The page it returns is the one to save. It never throws, and compiling twice gives the same as once. In that page, for the page itself and every part with an inside:

- the event lists (`onClick`, `onEnter`, `onChange`, `onSelect`; the page's `onLoad`, `onTimer`) hold the steps the runtime runs. An event with nothing wired has no key at all.
- each step carries `"node"`: the id of the component it came from.
- a text of the part that a wire feeds becomes `"{{...}}"`, and `inside.fed` lists it.
- a call's answer is kept under a name made of the part's id and the component's id (`go_n1`), unless the component's Answer name is set.

One part before and after, made by running recipe 1 of `recipes.md`:

<!-- made:example-part -->
The part as the script made it (outside fields and `inside`):

```json
{
  "h": 1,
  "x": 0,
  "y": 8,
  "id": "go",
  "type": "button",
  "text": "Get the product",
  "style": "primary",
  "note": "Fetches product 1 and shows its title.",
  "w": 8,
  "inside": {
    "nodes": [
      {
        "id": "n1",
        "kind": "request",
        "x": 320,
        "y": 80,
        "props": {
          "method": "GET",
          "url": "https://dummyjson.com/products/1",
          "note": "Gets product 1."
        }
      },
      {
        "id": "n2",
        "kind": "set",
        "x": 620,
        "y": 80,
        "props": {
          "target": "title",
          "value": "{{wire:w2}}",
          "note": "Puts the title into the label."
        }
      }
    ],
    "wires": [
      {
        "id": "w1",
        "from": [
          "@self",
          "clicked"
        ],
        "to": [
          "n1",
          "run"
        ]
      },
      {
        "id": "w3",
        "from": [
          "n1",
          "done"
        ],
        "to": [
          "n2",
          "run"
        ]
      },
      {
        "id": "w2",
        "from": [
          "n1",
          "json.title"
        ],
        "to": [
          "n2",
          "value"
        ]
      }
    ],
    "pins": []
  }
}
```

What `compile` added to it:

```json
{
  "onClick": [
    {
      "do": "request",
      "method": "GET",
      "url": "https://dummyjson.com/products/1",
      "note": "Gets product 1.",
      "as": "go_n1",
      "node": "n1"
    },
    {
      "do": "set",
      "target": "title",
      "value": "{{go_n1.json.title}}",
      "note": "Puts the title into the label.",
      "node": "n2"
    }
  ]
}
```
<!-- /made:example-part -->

**Never edit what compile wrote.** A part with an inside owns its event lists: steps that are not in the graph are dropped at the next compile. To change what happens, change the inside and compile again. To change it in the builder, go inside.

Order of the steps: for each event, the actions wired to it run top to bottom (by `y`, then `x`). After each action comes everything wired to its `done`, the same way, before the next action of the same event. An If's `yes` chain and `no` chain run inside it, and its `done` chain after it.

## Old pages

Pages made before the inside existed hold step lists typed on a part's events, and no `inside`. They still run: the runtime runs step lists either way.

- `Inside.importPage(page)` returns a copy in which the page and every part got an inside built from its step lists: one component per step, wired in order. `Inside.importSteps(owner)` does it for one part.
- A step with no component of its own (For each, written `each` in the file, or an If with something nested in it) becomes an **Old steps** component (`raw`) that holds the step as it was written and runs it unchanged.
- From a script: `page = Inside.compile(Inside.importPage(page)).page`, then save that page.
- Don't write new step lists by hand. For something no component does, use a Script component.
