# Outside parts

The outside is what the person sees: parts on a grid, and how they look. This file lists every part type with its settings. What a part **does** is not here: that is wired inside it (`inside-components.md`, `wires.md`). What each part type gives to and takes from its inside is the table in `page-file.md`.

Every part is an object in the page's `components` list:

```json
{ "id": "word", "type": "textbox", "note": "What it is for.", "x": 1, "y": 2, "w": 10, "h": 1 }
```

- `id`: starts with a letter; letters, digits, `-`, `_`. Other parts reach it by this id.
- `x`, `y`, `w`, `h`: whole grid cells (24 px each). `x`/`y` from 0, `w`/`h` at least 1. Parts must not overlap.
- `note`: plain words, shown in the builder. Never read as a value. Every part needs one.
- `look` (optional): see "Looks" below.

"Value" below is what the part gives to wires. "Can be put into" means Put into a part can write into it.

## Layout

| `type` | Settings | Notes |
|---|---|---|
| `panel` | `title` | A card. Its title bar is its first row, so content starts at `y + 2`. Parts whose cells lie fully inside move with it. |
| `groupbox` | `title` | A thin frame with a title on its top edge. Content from `y + 1`. |
| `divider` | none | A horizontal line. `h` 1. Its look sets color (`border`) and thickness (`borderWidth`). |

## Inputs

| `type` | Settings | Value | Event |
|---|---|---|---|
| `textbox` | `placeholder`, `value` (starting text), `multiline` (true: several lines, give it `h` 3+), `password`, `remember` | the text | `enter` |
| `dropdown` | `options` (texts, or `{ "label": "Shown", "value": "sent" }`), `value` (starting choice), `remember` | the chosen value, always as a text | `changed` |
| `checkbox` | `text`, `value` (true/false), `remember` | yes or no | `changed` |
| `date` | `value` (`2026-01-31` or `{{today}}`), `remember` | `YYYY-MM-DD` | `changed` |
| `file` | `text` (words inside), `accept` (`.csv,.json`) | CSV: a list of rows named by its first line; JSON: the data; else the text | `changed` |

- Inputs remember what was last entered (per page, in Tampermonkey's storage) unless `"remember": false`. Set it false for test values and filters. Password boxes never remember.
- A dropdown's options can also be filled from a list with the component Fill a dropdown.
- All inputs can be put into. A multi-line text box is the easy way to take a list: `{{box | lines}}`.

## Actions

| `type` | Settings | Event |
|---|---|---|
| `button` | `text`, `style: "primary"` (filled), `key` (shortcut like `Alt+L`, `Ctrl+Shift+K`), `menu: true` (also an entry in Tampermonkey's menu after export) | `clicked` |
| `link` | `text`, `url` (web and mail addresses only), `newTab` (default true) | `clicked` (runs before the link opens) |

One `primary` button per page: the main thing to do.

## Display

| `type` | Settings | Value | Notes |
|---|---|---|---|
| `label` | `text` (`\n` for lines; wraps when `h` > 1) | its text | Can be put into. Its text can also be wired live from inside. |
| `badge` | `text`, `tone`: neutral, blue, green, red, yellow | its text | A small pill for counts and states. Can be put into. |
| `progress` | `value`, `max` (default 100), `showText` | the value | Can be put into. |
| `image` | `src` (https address), `fit`: contain or cover, `alt` | its address | Can be put into. Hidden while the address is empty. A picture the site refuses directly is fetched through Tampermonkey by itself. |
| `table` | `columns`: `[{ "key": "user.login", "title": "Login" }]` (only what is shown; leave out to show every field), `empty` (words when there are no rows) | the full rows, with every field; `selected` is the clicked row | Put a list of objects into it; Add a row adds one. Event: `rowClicked`. Give it `h` 6+. |
| `json` | `value` (shown at first) | what it shows | Anything can be put into it. Good while building, to see what an answer holds. |
| `status` | `text` (before the first line) | none | Lists every call, status line and error, newest first. One per page. `h` 3 to 4, as wide as the page (on a site: as wide as its panel). |

Any text setting above may hold a typed `{{ }}` value (`expressions.md`). Prefer a wire: it shows where the value comes from.

## Looks

Any part may have `"look": { ... }`:

| Key | Values |
|---|---|
| `color`, `background`, `hover` (buttons), `border` | colors like `#2f6bff` |
| `borderWidth` | 0 to 8 |
| `radius` | 0 to 40 |
| `size` | text size in px, 8 to 64 |
| `bold`, `italic` | true / false |
| `align` | left, center, right |
| `shadow` | none, soft, strong |

The page itself may have `"look": { "accent", "background", "surface", "text", "border", "radius" (0 to 24), "font": system | rounded | serif | mono }`: every part follows it. Prefer the page's look over styling parts one by one.

An intro card: a label with `"look": { "background": "#fffbe6", "border": "#f1df9c", "borderWidth": 1, "radius": 8, "color": "#5c4a00" }`. The kit's `card()` makes one.

## Laying a page out

- 30 cells wide fits a small window. Leave one empty row between rows of parts.
- Inputs on top, the main button next to them, results below, the status bar last.
- One idea per part. A label that shows a result is a different part from the label that explains the page.
- A status bar on every page where anything runs, or nobody sees what ran and what failed.

## Parts on an existing site

A page can put its parts onto a site's real pages instead of living at an address of its own. The page then has:

```json
{ "kind": "site", "host": "https://en.wikipedia.org", "match": ["https://en.wikipedia.org/wiki/*"], "designUrl": "https://en.wikipedia.org/wiki/Banana" }
```

- `host`: the site, so `/path` addresses in calls go to it. No `path`.
- `match`: the addresses the script runs on; `*` stands for anything. Keep it as narrow as the task.
- `designUrl`: the page the builder opens for **Design on the site**. Use one that surely exists.

With the kit: `kit.page({ ..., site: { host, match, designUrl } })`. Recipe 13 is a whole one.

### Where a part sits: `place`

Each top-level part (one not inside a panel or group box) needs a `place`. Parts inside a panel come along with it. `x`, `y`, `w`, `h` still give sizes, and positions on the builder's board (keep parts from overlapping there too).

| Mode | Write | Result |
|---|---|---|
| In the page | `{ "mode": "in", "anchor": "<selector>", "where": "after" }` | Becomes part of the site's page next to the anchor: `before`, `after` (siblings), `start`, `end` (inside it). Pushes the site's content aside. |
| Floating | `{ "mode": "float", "anchor": "<selector>", "dx": 0, "dy": 34 }` | Hangs over the anchor, offset by `dx`/`dy` px from the anchor's top left corner, and moves with it. Pushes nothing. |
| On screen | `{ "mode": "fixed", "right": 20, "bottom": 20 }` | Stays in that spot of the window while the page scrolls. Give one of `left`/`right` and one of `top`/`bottom`. |

A panel "On screen" in a corner is the safe default for a tool with several controls: it cannot break the site's layout.

**One copy in every row**: add `"each": true` to an "in" place whose anchor matches many elements (`"tr.athing .titleline"`). The inside of each copy can read the row it sits in with typed values: `{{row.text}}`, `{{row.cells[0]}}`, `{{row.index}}` (from 0), `{{row.link}}` (its first link), `{{row.id}}`, `{{row.data.x}}`.

The script puts parts back when the site redraws its page. A part whose anchor is not on the page simply doesn't show.

### Selectors

- Prefer ids and class names that look hand-written: `#firstHeading`, `tr.athing`.
- Avoid generated class names (`css-1qqtxcp`), long `div > div > div` chains and `:nth-child` positions: they change with the site's next release.
- Check a selector on two or three different pages of the site.
- The person can find one by clicking: in the builder, **Design on the site**, then pick the element.

### What works on a site

- The components of the group Site (`inside-components.md`): Page address, Read from the site, Type into the site, Press on the site, Wait until it shows, Hide, Show again, Highlight, Filter the site.
- Page address gives the address in pieces: `parts[1]` is `Banana` on `/wiki/Banana` (pieces count from 0), `query.q` a query value, `title` the tab's title. In the builder's preview it is the page's `designUrl`.
- Prefer the site's own API over reading its screen: a call is steadier than a selector.
- In the builder, Site actions only write "On the site, this would ..." in the status bar. Calls and Script run normally. The real test is on the site after export.
- The page's `opened` event runs each time a matching page loads. A site that changes its address without loading keeps your parts but doesn't run `opened` again: use a button or the timer.

### Care

- A site page runs on every matching page the person opens. Keep what `opened` does light, and never make a call that changes data from `opened` or `timer`.
- Press on the site and Type into the site act as the person. Never submit forms or approve things with them unless the person asked for exactly that, with Ask to confirm in front.
- Don't hide the site's own warnings, banners or sign-in prompts.
