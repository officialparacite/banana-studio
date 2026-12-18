# Parts on an existing site

A site page has no address of its own. Its parts are put onto the site's own pages, and its steps can read and change what the site shows.

```json
{
  "title": "Directory helper",
  "note": "What it adds to the site.",
  "kind": "site",
  "host": "http://127.0.0.1:7788",
  "match": ["http://127.0.0.1:7788/practice/people/*"],
  "designUrl": "http://127.0.0.1:7788/practice/people/mchen",
  "theme": "light", "grid": 24, "version": "0.0.0",
  "components": [ ... ]
}
```

The examples here use the practice site's person pages (`/practice/people/<alias>`, see `SKILL.md`), so they can be tried as written. On a real site, `host`, `match` and `designUrl` are that site's `https://` addresses.

- `match`: the addresses the script runs on; `*` stands for anything. Keep it as narrow as the task: a script on `/practice/people/*` should not run on the whole site.
- `designUrl`: the page the builder opens for **Design on the site**. Use one that surely exists.
- `host`: the site, so `/path` addresses in calls go to it.
- No `path`.

The fastest start is the builder's **New → On an existing site** with a page's address; it fills these in.

## Where a part sits: `place`

Each top-level part (one not inside a panel or group box) needs a `place`. Parts inside a panel come along with it. `x`, `y`, `w`, `h` still give sizes, and positions on the builder's board (a parking area: keep parts from overlapping there too).

| Mode | Write | Result |
|---|---|---|
| In the page | `{ "mode": "in", "anchor": "<selector>", "where": "after" }` | Becomes part of the site's page next to the anchor: `before`, `after` (siblings), `start`, `end` (inside it). Pushes the site's content aside. |
| Floating | `{ "mode": "float", "anchor": "<selector>", "dx": 0, "dy": 34 }` | Hangs over the anchor, offset by `dx`/`dy` px from the anchor's **top left corner**, and moves with it. Pushes nothing. "30 px under it" means `dy` = the anchor's height + 30 (for a search box about 40 px tall, `dy: 70`); or use In the page with `"where": "after"`. |
| On screen | `{ "mode": "fixed", "right": 20, "bottom": 20 }` | Stays in that spot of the window while the page scrolls. Give one of `left`/`right` and one of `top`/`bottom`. |

A panel "On screen" in a corner is the safe default for a tool with several controls: it cannot break the site's layout.

In the builder, a part's Settings show its place under **On the site**. For In the page, **Next to** holds the anchor: the user can type a CSS selector there instead of dragging the part onto the site (an empty one is a problem the check names). For On screen, the rows **Across** and **Down** hold the distance in pixels and its edge (from the right or left, from the bottom or top).

**One copy in every row**: add `"each": true` to an "in" place whose anchor matches many elements (`"tr.person-row td:last-child"`). Each copy's steps get `{{row}}`: the closest table row, list item or `[role=row]` (else the anchor itself):

| Value | Is |
|---|---|
| `row.text` | the row's text |
| `row.cells[0]` | the text of its first child, and so on |
| `row.index` | its number among the matches, from 0 |
| `row.link` | the address of its first link |
| `row.id`, `row.data.x` | its id and its `data-x` values |

The script puts parts back when the site redraws its page. A part whose anchor is not on the page simply doesn't show.

## Selectors

- Prefer ids and meaningful class names that look hand-written: `#search`, `tr.person-row`, `dl.facts dd.team`.
- Avoid generated class names (`css-1qqtxcp`, `e6zz6081`), long `div > div > div` chains and `:nth-child` positions: they change with the site's next release.
- Check a selector on two or three different pages of the site, not just one. If you can run JavaScript on the site: `document.querySelectorAll('<selector>').length`.
- The user can find one by clicking: in the builder, **Design on the site**, then **Pick on the site** beside a step's selector box, then a click on the element.
- A selector may hold `{{ }}`: `"#row-{{id}}"`.

## Steps that work on the site

| Step | Fields | Does |
|---|---|---|
| `read` | `selector`, `as`, `attr` (optional: an attribute such as `href`), `all` (true: every match, as a list) | Keeps the **first** match's text (an input's value) under `as`; with `all`, a list of every match's. Nothing found: an empty text and a status line. Make the selector specific when several elements match (`dl.facts dd` matches every fact about the person: the first is the alias; `dl.facts dd.team` is the team). |
| `fill` | `selector`, `value` | Types into the site's box the way a person would, so the site's own code notices. |
| `press` | `selector` | Clicks the site's element. |
| `waitfor` | `selector`, `seconds` (default 10, up to 600) | Goes on once the element exists; fails after the time. Put it before reading something the site loads late. |
| `hide`, `show` | `selector` | Hides matches, or brings them back as they were. |
| `highlight` | `selector`, `contains` (optional word), `color` | Colours the matches that contain the word (all of them when `contains` is empty or left out); the others get their own colour back. |
| `filter` | `selector`, `text` | Hides the matches that don't contain the text; an empty text shows all. |

```json
{ "do": "read", "note": "The name on the page.", "selector": "h1.name", "as": "pageName" }
{ "do": "read", "note": "Every name in the team table.", "selector": "tr.person-row td:first-child a", "all": true, "as": "names" }
{ "do": "waitfor", "note": "In case the search box loads late.", "selector": "#search", "seconds": 5 }
{ "do": "fill", "note": "Type into the site's search box.", "selector": "#search", "value": "{{bossInfo.json.name}}" }
{ "do": "highlight", "note": "The engineers, in yellow.", "selector": "tr.person-row", "contains": "Engineer", "color": "#fff3b0" }
{ "do": "filter", "note": "Only rows with the typed word.", "selector": "tr.person-row", "text": "{{findtxt}}" }
```

`{{site}}` is the page's address: `{{site.parts[2]}}` is `mchen` on `/practice/people/mchen` (the pieces count from 0); `{{site.query.q}}` a query value; `{{site.title}}` the tab's title.

Prefer the site's own JSON over reading its screen: `/practice/api/people/{{site.parts[2]}}` is steadier than a selector. Read the screen only for what no call gives.

## Testing a site page

- In the builder, site steps only write "On the site, this would ...". Calls and code run normally. `{{site}}` in the builder's preview is the page's `designUrl`, so `{{site.parts[2]}}` and **Test this call** work there as they will on that page.
- The real test is on the site: the user clicks **Design on the site** to see and move the parts, then **Export**, installs, and opens a matching page.
- Run `node tools/check-page.js` as for any page. It flags a top-level part without `place`.
- Tell the user which pages the script runs on (`match`) in plain words.

## When the steps run on a site

- `onLoad` runs once each time a matching page loads. A site that loads a new page for each address (the practice site does) runs it again; a site that changes its address without loading (a single-page app) keeps your parts but doesn't run `onLoad` again: refresh with a timer (`every`, `onTimer`) or a button.
- A `waitfor` that times out ends the event with a red line in the status bar: set what the part should show meanwhile as its `default` text (`{{count | default('…')}}`), so a page without the element doesn't look stuck.

## Care

- A site page runs on every matching page the user opens. Keep `onLoad` steps light and never make a call that changes data from `onLoad` or `onTimer`.
- `press` and `fill` act as the user. Use them for convenience (typing into a search box), never to submit forms or approve things unless the user asked for exactly that, with a `confirm` step in front.
- Don't hide the site's own warnings, banners or sign-in prompts.
