# Components (parts)

Every part is an object in the page's `components` list:

```json
{ "id": "alias", "type": "textbox", "note": "What it is for.", "x": 1, "y": 2, "w": 10, "h": 1 }
```

- `id`: starts with a letter; letters, digits, `-`, `_`. Steps and `{{id}}` use it.
- `x`, `y`, `w`, `h`: whole grid cells (24 px each). `x`/`y` from 0, `w`/`h` at least 1.
- `note`: plain words, shown in yellow in the builder. Never read as a value.
- `look` (optional): see "Looks" at the end.
- Events hold lists of steps (see `steps.md`).

"Value" below is what `{{id}}` gives. "Settable" means a `set` step (or `set('id', v)` in code) can write into it.

## Layout

| `type` | Settings | Notes |
|---|---|---|
| `panel` | `title` | A card. Its title bar is its first row, so content starts at `y + 2`. Parts whose cells lie fully inside move with it. |
| `groupbox` | `title` | A thin frame with a title on its top edge. Content from `y + 1`. |
| `divider` | none | A horizontal line. `h` 1. Its look sets colour (`border`) and thickness (`borderWidth`). |

## Inputs

| `type` | Settings | Value | Events |
|---|---|---|---|
| `textbox` | `placeholder`, `value` (starting text, may use `{{ }}`), `multiline` (true: several lines, give it `h` 3+), `password`, `remember` | the text | `onEnter` |
| `dropdown` | `options` (strings, or `{ "label": "Shown", "value": "sent" }`), `value` (starting choice), `remember` | the chosen value, always as a text | `onChange` |
| `checkbox` | `text`, `value` (true/false), `remember` | `true` or `false` | `onChange` |
| `date` | `value` (`2026-01-31` or `{{today}}`), `remember` | `YYYY-MM-DD` | `onChange` |
| `file` | `text` (words inside), `accept` (`.csv,.json`) | CSV: a list of rows named by its first line; JSON: the data; else the text | `onChange` |

- Inputs remember what was last entered (per page, in Tampermonkey's storage) unless `"remember": false`. Set it false for test values and filters. Password boxes never remember.
- A dropdown's options can also be filled by an `options` step.
- All inputs are settable. A multi-line text box is the easy way to take a list: `{{box | lines}}`.

## Actions

| `type` | Settings | Events |
|---|---|---|
| `button` | `text` (may use `{{ }}`), `style: "primary"` (filled), `key` (shortcut like `Alt+L`, `Ctrl+Shift+K`), `menu: true` (also an entry in Tampermonkey's menu after export) | `onClick` |
| `link` | `text`, `url` (both may use `{{ }}`; web and mail addresses only), `newTab` (default true) | `onClick` (runs before the link opens) |

One `primary` button per page: the main thing to do.

## Display

| `type` | Settings | Value | Notes |
|---|---|---|---|
| `label` | `text` (may use `{{ }}`, `\n` for lines; wraps when `h` > 1) | its text | Settable. With `{{ }}` in its text it follows the values by itself. |
| `badge` | `text`, `tone`: neutral, blue, green, red, yellow | its text | A small pill for counts and states. Settable. |
| `progress` | `value`, `max` (default 100; both may use `{{ }}`), `showText` | the value | Settable. |
| `image` | `src` (https address or `{{value}}`), `fit`: contain or cover, `alt` | its address | Settable. Hidden while the address is empty. A picture the site refuses directly is fetched through Tampermonkey by itself. |
| `table` | `columns`: `[{ "key": "user.login", "title": "Login" }]` (only what is shown; leave out to show every field), `empty` (words when there are no rows) | the full rows, with every field; `{{id.selected}}` is the clicked row | Settable with a list of objects; `addrow` adds one. Event: `onSelect`. Give it `h` 6+. |
| `json` | `value` (shown at first) | what it shows | Settable with anything. Good while building, to see what an answer holds. |
| `status` | `text` (before the first line) | none | Lists every call, status line and error, newest first. One per page. `h` 3 to 4, as wide as the page (on a site: as wide as its panel). |

## Looks

Any part may have `"look": { ... }`:

| Key | Values |
|---|---|
| `color`, `background`, `hover` (buttons), `border` | colours like `#2f6bff` |
| `borderWidth` | 0 to 8 |
| `radius` | 0 to 40 |
| `size` | text size in px, 8 to 64 |
| `bold`, `italic` | true / false |
| `align` | left, center, right |
| `shadow` | none, soft, strong |

The page itself may have `"look": { "accent", "background", "surface", "text", "border", "radius" (0 to 24), "font": system | rounded | serif | mono }`: every part follows it. Prefer the page's look over styling parts one by one.

An intro card: a label with `"look": { "background": "#fffbe6", "border": "#f1df9c", "borderWidth": 1, "radius": 8, "color": "#5c4a00" }` and `h` 3.

## The page's own fields

```json
{
  "title": "...", "description": "...", "note": "...", "group": "My tools",
  "host": "https://example.com", "path": "/banana/my-tool",
  "theme": "light", "grid": 24, "version": "0.0.0", "width": 36,
  "look": { "accent": "#c98a00" },
  "libraries": ["dayjs.min.js"],
  "onLoad": [ ...steps when the page opens... ],
  "every": 5, "onTimer": [ ...steps every 5 minutes... ],
  "components": [ ... ]
}
```

- `host`: the site the page lives on, `https://...` with no path. Pick the site the page calls most.
- `path`: a made-up address on that site, starting with `/banana/`.
- `group`: where it sits in the builder's Pages list. Use the user's existing group names when they have some.
- `version`: leave it; every export raises it.
- `width` (cells): only when the page should be wider than its parts.
- `libraries`: file names in the project's `libs/` folder, for `code` steps.
- Site pages use `"kind": "site"`, `match` and `designUrl` instead of `path`: see `site-pages.md`.
