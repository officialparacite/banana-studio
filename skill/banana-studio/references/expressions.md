# Values inside `{{ }}`

Any text in a part or step can hold `{{ ... }}`. It is worked out when shown or when the step runs. There is no JavaScript in here (use a `code` step for that): it is a small, safe language of paths, sums and filters.

## Paths

| Write | Get |
|---|---|
| `{{alias}}` | the value of the part with id `alias` |
| `{{person.json.name}}` | a field of a call's answer kept as `person` |
| `{{person.status}}`, `{{person.ok}}`, `{{person.headers.content-type}}`, `{{person.text}}`, `{{person.ms}}` | the rest of an answer |
| `{{rows[0].name}}`, `{{data["odd key"]}}` | list items and odd field names |
| `{{team.selected.alias}}` | the clicked row of the table `team` |
| `{{found}}` | a name kept by a `keep`, `read`, `code` or `each` step |
| `{{now}}`, `{{today}}` | the time (milliseconds) and the date (`2026-01-31`) |
| `{{site.url}}`, `{{site.host}}`, `{{site.path}}`, `{{site.parts[1]}}`, `{{site.query.q}}`, `{{site.hash}}`, `{{site.title}}` | the page's own address in pieces (useful on site pages) |
| `{{row.text}}`, `{{row.cells[0]}}`, `{{row.index}}`, `{{row.link}}`, `{{row.id}}`, `{{row.data.x}}` | the row a per-row part sits in (site pages) |
| `{{item}}`, `{{index}}` | inside a `each` step (or the name its `as` gives) |

A missing path gives nothing (an empty text), never an error.

Capitals: a name that isn't found as written is looked up once more in lower case, at every step of a path. So `{{Alias}}` reads the part `alias`, and `{{person.json.Name}}` reads the field `name`. It doesn't work the other way round: a part named `myBox` is only `{{myBox}}`, and a field named `City` is only `.City`. Field names given to filters (`pick('Name')`, `where('State', 'open')`) and paths in `from` and in a code step's `get('...')` follow the same rule. Filter names (`upper`, not `Upper`), a step's `target`, and `values.alias` in a code step must be written exactly.

Try any value without the builder: `node tools/try.js "{{a + b}}" '{"a": 1, "b": "2"}'` prints `3`.

Names may contain `-` (`x-token`), so `{{a-b}}` is one name. Subtraction needs spaces: `{{a - b}}`.

To show braces as they are, put a backslash in front: `\{{name}}` (in JSON: `"\\{{name}}"`).

A `{` or `}` can't stand between `{{` and `}}`, not even in a quoted text. Write `\x7b` for `{` and `\x7d` for `}` there: `{{'\x7b' | glue(name, '\x7d')}}`.

## Sums and choices

| Write | Means |
|---|---|
| `{{count + 1}}`, `{{price * qty}}`, `{{(a + b) / 2}}`, `{{n % 2}}` | arithmetic; a text that holds a number counts as that number |
| `{{'Hello ' + name}}` | `+` glues when either side is a text |
| `{{a == b}}`, `!=`, `>`, `<`, `>=`, `<=` | comparisons (numbers as numbers, texts as texts) |
| `{{a && b}}`, <code>{{a &#124;&#124; b}}</code>, `{{!a}}` | and, or, not (`and`, `or`, `not` work too) |
| `{{n > 50 ? 'many' : 'few'}}` | one of two values |
| `{{0}}`, `{{'text'}}`, `{{true}}` | a number, a text, true/false |

A filter (`| name`) takes everything on its left: `{{price * qty | round(2)}}` rounds the product. Put brackets around a part that should be filtered alone: `{{'Total ' + (sum | round(2))}}`.

Empty, `false`, `0`, `'false'` and an empty list count as "no"; everything else as "yes".

A text that is only `{{...}}` keeps the value's type: `"max": "{{max | number}}"` sends a number, `"value": "{{rows}}"` a list.

## Filters

Chain them left to right: `{{items | where('state', 'open') | pick('name') | join(', ')}}`.

| Filter | Does |
|---|---|
| `number` | text to number |
| `string` | anything to text |
| `json` | anything to JSON text |
| `trim`, `lower`, `upper` | tidy a text |
| `length`, `count` | how many (items of a list, letters of a text, fields of an object) |
| `first`, `last` | the first or last item |
| `keys` | an object's field names |
| `sum`, `average`, `min`, `max` | over a list of numbers; with a field name over a list of objects: `sum('price')` |
| `round(digits)`, `floor`, `ceil`, `abs` | numbers (`round` drops trailing zeros: 4.0 shows as `4`) |
| `fixed(digits)` | a text with exactly that many decimals: `{{4 | fixed(1)}}` is `4.0`. Use it for showing, not for sums. |
| `sort`, `sort('field')`, `sort('field', 'desc')` | order a list (numbers, and texts that hold numbers, in number order) |
| `reverse` | a list or a text backwards |
| `unique` | drop repeats |
| `pick('field')` | one field from each item |
| `where('field')`, `where('field', value)` | items whose field is set, or equals the value (`7` and `'7'` count as equal) |
| `where('field', value, 'gt')` | items whose field compares to the value another way: `is`, `isnt`, `gt`, `lt`, `gte`, `lte`, `contains`, `lacks` (the If step's checks) |
| `slice(start, end)` | part of a list or text |
| `join(', ')` | a list into one text |
| `split(',')` | a text into a list (pieces trimmed, empty ones dropped) |
| `lines` | a text into a list of its lines, each trimmed; empty and blank lines dropped |
| `replace('from', 'to')` | every occurrence |
| `glue(a, b)` | texts put end to end, never added up: `{{'Row ' | glue(n, ' of ', total)}}` (with `+`, two texts that hold numbers are added) |
| `match('pattern')`, `match('pattern', 1)`, `match('pattern', 0, 'i')` | what a regular expression finds in a text (nothing found: an empty text); the number picks a group in brackets, `'i'` ignores capitals |
| `contains(x)` | true/false: a list has the item, or a text has the piece (case ignored) |
| `csv` | a list of objects into CSV text |
| `default(x)` | `x` when the value is empty |
| `date('DD MMM YYYY HH:mm')` | format a time or date: `YYYY`, `MMM`, `MM`, `DD`, `HH`, `mm`, `ss` |
| `ago` | "5 minutes ago", "in 2 days" |
| `addDays(n)`, `addHours(n)`, `addMinutes(n)` | move a time; follow with `date(...)` to show it |

Handy combinations:

- `{{box | lines | count}}` lines typed into a multi-line box
- `{{rows | where('level', pick) | count}}` rows matching a dropdown's choice
- `{{rows | pick('level') | unique | sort}}` distinct values, for a dropdown's options
- `{{name | default('nobody yet')}}` a fallback while nothing is loaded
- `{{now | addDays(7) | date('DD MMM YYYY')}}` a date a week on
- `{{alias | trim | lower}}` tidy what a person typed before putting it into an address
