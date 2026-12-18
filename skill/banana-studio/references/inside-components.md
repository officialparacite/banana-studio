# Inside components

Made by `tools/make-skill-tables.js` from the product's catalog (`Inside.catalog` in `builder/inside/model.js`). Don't edit this file by hand: change the catalog or `tools/component-notes.js` and run the script again.

There are 43 kinds in 10 groups, in the order the palette **Inside components** shows them. A kind that is not on this page does not exist: never invent one, and never invent a field.

## How to read an entry

- **Kind** is the word you give to `add(kind, props, x, y)`. The title is what the person sees in the builder.
- **Role**: an *action* runs when an event reaches its `run` input, and sends `done` when it has finished. A *value* component has no `run`: it works out its output whenever something reads it. A *reference* stands for something that already exists (another part, the page's address).
- **Fields** are the `props`. "Takes a wire" says whether a value can be wired into the field. "More options" fields sit folded away in the **Details** panel; set them only when needed.
- **Outputs** are what a wire can start from. A name marked "goes deeper" can go on into the value: `json.products[0].title`.
- Every component also takes `note`: one sentence on what it is for. The kit refuses a component without it.

## Field types

| Type | What goes in |
|---|---|
| `text` | text with gaps: typed words, wires, or both |
| `value` | one value: a wire, a typed number or a typed text |
| `expr` | one value: a wire or a typed `{{ }}` value, no braces |
| `object` | named texts, each may take a wire (`key`) |
| `choice` | one of a fixed set |
| `yesno` | true or false |
| `number` | a typed number |
| `name` | a short name (letters, digits) |
| `part` | the id of a part of the page |
| `plain` | typed text, no wires |
| `color` | a color like `#fff3b0` |
| `code` | JavaScript |
| `steps` | a list of old steps |

## What the examples stand in

Each example below is the body of a `kit.inside(p, 'go', ...)` call on a button with the id `go`. These lines come first in every one, so `call` and `put` are ready:

```js
kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
  const call = add('request', { url: 'https://dummyjson.com/products?limit=5', note: 'Gets five products.' }, 320, 80);
  const put = add('set', { target: 'out', note: 'Shows the result in the label "out".' }, 900, 80);
  wire([SELF, 'clicked'], [call, 'run']);
  wire([call, 'done'], [put, 'run']);
  // the example's lines go here
});
```

The page also has a text box `name`, a dropdown `pick`, a second button `again`, a label `out`, a table `list` and a status bar. Every example is run by `tools/check-skill.js`, which fails when the model reports a problem for it.

## All kinds at a glance

| Group | Kind | Title | Role | In one line |
|---|---|---|---|---|
| Calls | `request` | Call an API | action | Asks a web address for data and gives back the answer. |
| Parts | `set` | Put into a part | action | Puts a value into a part of the page: a text, a number, rows for a table. |
| Parts | `options` | Fill a dropdown | action | Fills a dropdown with the items of a list. |
| Parts | `addrow` | Add a row | action | Adds one row to a table. |
| Parts | `click` | Press a button | action | Runs what another button does, and waits for it. |
| Parts | `ref` | A part of the page | reference | Gives the value of another part of the page. |
| Logic | `if` | If | action | Goes on along "yes" or along "no", then along "done". |
| Logic | `compare` | Compare | value | Gives yes or no: how a compares to b. |
| Logic | `choose` | Choose | value | Gives Then when If is yes. Otherwise gives Else. |
| Logic | `keep` | Remember | action | Keeps a value until the page closes, and gives it to what comes after. |
| Logic | `wait` | Wait | action | Pauses for some seconds. |
| Logic | `confirm` | Ask to confirm | action | Asks OK or Cancel. Cancel ends everything after it. |
| Logic | `stop` | Stop | action | Ends here. Nothing after it runs. |
| Math | `add` | Add | value | a plus b. |
| Math | `subtract` | Subtract | value | a minus b. |
| Math | `multiply` | Multiply | value | a times b. |
| Math | `divide` | Divide | value | a divided by b. |
| Math | `round` | Round | value | Rounds a number. |
| Text | `join` | Join text | value | One text made of typed words and wired values. |
| Text | `replace` | Replace | value | Swaps every piece of a text for another. |
| Text | `match` | Match (regex) | value | Gives what a pattern finds in a text. Nothing found gives an empty text. |
| Lists | `where` | Filter | value | Keeps the rows of a list where a field compares to a value. |
| Lists | `count` | Count | value | How many items a list has. |
| Lists | `sum` | Sum | value | Adds up a list of numbers, or one field of its rows. |
| Dates | `date` | Format a date | value | Shows a date or time the way you write it: DD MMM YYYY HH:mm. |
| Do | `open` | Open a link | action | Opens a web or mail address in a new tab. |
| Do | `copy` | Copy | action | Copies a value to the clipboard. |
| Do | `download` | Download | action | Saves a value as a file. |
| Do | `notify` | Notify | action | Shows a desktop notification. |
| Do | `sound` | Play a sound | action | Plays a short sound. |
| Do | `tab` | Tab title | action | Changes the browser tab: its title, a count on its icon, blinking. |
| Do | `status` | Status line | action | Writes a line in the status bar. |
| Site | `site` | Page address | reference | The address of the page the tool runs on, in pieces. |
| Site | `read` | Read from the site | action | Reads a text from the site and gives it. |
| Site | `fill` | Type into the site | action | Types a value into one of the site's boxes. |
| Site | `press` | Press on the site | action | Presses one of the site's buttons. |
| Site | `waitfor` | Wait until it shows | action | Waits until a part of the site is there. |
| Site | `hide` | Hide | action | Hides parts of the site. |
| Site | `show` | Show again | action | Shows parts of the site that were hidden. |
| Site | `highlight` | Highlight | action | Colors parts of the site. |
| Site | `filter` | Filter the site | action | Keeps the site's rows that have a text, and hides the others. |
| Code | `code` | Script | action | Runs your own JavaScript and gives what it returns. |
| Code | `raw` | Old steps | action | Steps kept as they were written, run in order. |

## Calls

### Call an API (`request`)

Asks a web address for data and gives back the answer. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `url` | Address | `text` | yes | no | must be filled |
| `method` | Method | `choice` | no | yes | one of: `GET` (GET), `POST` (POST), `PUT` (PUT), `PATCH` (PATCH), `DELETE` (DELETE); starts as `"GET"` |
| `headers` | Headers | `object` | yes | yes |  |
| `body` | Body | `object` | yes | yes |  |
| `as` | Answer name | `name` | no | yes |  |
| `once` | Fetch once, then reuse | `yesno` | no | yes |  |
| `continueOnError` | Keep going if it fails | `yesno` | no | yes |  |

Inputs: `run` (event), `url`, `headers`, `body`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `status` | status | number | no | no |
| `ok` | worked | yes/no | no | no |
| `text` | text | text | no | no |
| `json` | answer | anything | yes | no |
| `headers` | headers | anything | yes | yes |
| `url` | final address | text | no | yes |
| `ms` | time taken | number | no | yes |
| `done` | done | event | no | no |

- The address starts with `/` for the page's own site, or is a full `https://` address. A value wired into it is URL-encoded.
- The answer: `status`, `ok` (yes for 200 to 299), `text`, `json` (nothing when the answer isn't JSON), `headers` (lower-case names), `url`, `ms`. Go deeper into `json` and `headers` with a path: `json.products[0].title`, `headers.x-quota`.
- "Fetch once, then reuse" (`once`): the first good answer is reused while the page stays open. For tokens and lists that don't change.
- "Keep going if it fails" (`continueOnError`): a failed call doesn't end the event. Check its `ok` with an If next. Without it a failed call ends everything after it, with a red line in the status bar.
- A call that changes data (POST, PUT, PATCH, DELETE) needs Ask to confirm in front, and never runs from the page's `opened` or `timer`. The checker reports both.

```js
const one = add('request', { url: 'https://dummyjson.com/products/', note: 'Gets the first product of the list.' }, 620, 240);
wire([call, 'json.products[0].id'], [one, 'url'], { at: 'https://dummyjson.com/products/'.length });
```

- Use it when data lives behind a web address: read it (GET) or send something (POST, PUT, PATCH, DELETE).
- Not when the value is already on the page (wire it from the part) or in the address of the site (use Page address).

## Parts

### Put into a part (`set`)

Puts a value into a part of the page: a text, a number, rows for a table. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `target` | Into | `part` | no | no | must be filled; part types: `label`, `badge`, `textbox`, `dropdown`, `checkbox`, `date`, `file`, `link`, `progress`, `image`, `table`, `json` |
| `value` | Value | `text` | yes | no |  |
| `from` | Or a path | `expr` | yes | yes |  |

Inputs: `run` (event), `value`, `from`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const rows = add('set', { target: 'list', note: 'Fills the table with the products.' }, 620, 240);
wire([call, 'json.products'], [rows, 'value']);
```

- Use it when an answer, or anything worked out after an event, should show in a part: a text, a number, rows for a table.
- Not when the value comes only from other parts and value components: wire it into the part's own text instead, and it stays live.

### Fill a dropdown (`options`)

Fills a dropdown with the items of a list. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `target` | Dropdown | `part` | no | no | must be filled; part types: `dropdown` |
| `from` | List | `expr` | yes | no | must be filled |
| `label` | Show field | `plain` | no | no |  |
| `value` | Send field | `plain` | no | no |  |

Inputs: `run` (event), `from`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const fill = add('options', { target: 'pick', label: 'title', value: 'id', note: 'One choice per product: shows the title, gives the id.' }, 620, 240);
wire([call, 'json.products'], [fill, 'from']);
```

- Use it when a dropdown's choices come from a list in an answer.
- Not when the choices never change: type them in the dropdown's own options outside.

### Add a row (`addrow`)

Adds one row to a table. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `target` | Table | `part` | no | no | must be filled; part types: `table` |
| `value` | Row | `object` | yes | no | starts as `{}` |
| `from` | Or a path | `expr` | yes | yes |  |

Inputs: `run` (event), `value`, `from`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const row = add('addrow', { target: 'list', value: { title: '', price: '' }, note: 'Adds the first product as one row.' }, 620, 240);
wire([call, 'json.products[0].title'], [row, 'value'], { key: 'title' });
wire([call, 'json.products[0].price'], [row, 'value'], { key: 'price' });
```

- Use it when one more row should join a table and the rows already there should stay.
- Not when the whole list is new: use Put into a part with the list.

### Press a button (`click`)

Runs what another button does, and waits for it. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `target` | Button | `part` | no | no | must be filled; part types: `button` |

Inputs: `run` (event).

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const press = add('click', { target: 'again', note: 'Runs what the button "again" does, and waits for it.' }, 620, 240);
wire([call, 'done'], [press, 'run']);
```

- Use it when another button already does the work and this event should do the same.
- Not when you only need one of its values: wire that value instead.

### A part of the page (`ref`)

Gives the value of another part of the page. Role: reference.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `target` | Part | `part` | no | no | must be filled; part types: `label`, `badge`, `textbox`, `dropdown`, `checkbox`, `date`, `file`, `link`, `progress`, `image`, `table`, `json` |

Inputs: none.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | value | anything | yes | no |

```js
const box = add('ref', { target: 'name', note: 'Stands for the text box "name".' }, 40, 240);
wire([box, 'value'], [put, 'value']);
```

- Use it when a value you need belongs to another part of the page (a text box, a dropdown, a table's clicked row).
- Not when the value is the part you are inside: take it from the edge box ("This text box") instead.

## Logic

### If (`if`)

Goes on along "yes" or along "no", then along "done". Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `left` | Look at | `text` | yes | no |  |
| `op` | Check | `choice` | no | no | one of: `yes` (is yes), `no` (is no), `is` (is), `isnt` (isn't), `gt` (is more than), `lt` (is less than), `gte` (is at least), `lte` (is at most), `contains` (contains), `lacks` (doesn't contain), `empty` (is empty), `notempty` (isn't empty); starts as `"yes"` |
| `right` | Against | `text` | yes | no |  |
| `test` | Or one check | `expr` | yes | yes |  |

Inputs: `run` (event), `left`, `right`, `test`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `yes` | yes | event | no | no |
| `no` | no | event | no | no |
| `done` | done | event | no | no |

```js
const check = add('if', { op: 'gt', right: '0', note: 'Were any products found?' }, 620, 240);
const none = add('status', { text: 'Nothing found.', note: 'Says so in the status bar.' }, 900, 320);
wire([call, 'done'], [check, 'run']); wire([call, 'json.total'], [check, 'left']); wire([check, 'no'], [none, 'run']);
```

- Use it when different actions should run for yes and for no.
- Not when only a text or a number differs: Compare and Choose give the value with no branching.

### Compare (`compare`)

Gives yes or no: how a compares to b. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `a` | a | `value` | yes | no |  |
| `op` | Check | `choice` | no | no | one of: `is` (is), `isnt` (isn't), `gt` (is more than), `lt` (is less than), `gte` (is at least), `lte` (is at most), `contains` (contains); starts as `"is"` |
| `b` | b | `value` | yes | no |  |

Inputs: `a`, `b`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | yes/no | no | no |

```js
const cheap = add('compare', { op: 'lt', b: '20', note: 'Is the first price under 20?' }, 620, 240);
wire([call, 'json.products[0].price'], [cheap, 'a']); wire([cheap, 'value'], [put, 'value']);
```

- Use it when you need a yes or no as a value: for Choose, for an If's "Look at", for a checkbox.
- Not when you want to run different actions: use If.

### Choose (`choose`)

Gives Then when If is yes. Otherwise gives Else. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `if` | if | `value` | yes | no |  |
| `then` | then | `value` | yes | no |  |
| `else` | else | `value` | yes | no |  |

Inputs: `if`, `then`, `else`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | anything | no | no |

```js
const cheap = add('compare', { op: 'lt', b: '20', note: 'Is the first price under 20?' }, 620, 240);
const word = add('choose', { then: 'A bargain', else: 'Full price', note: 'Picks the words to show.' }, 800, 240);
wire([call, 'json.products[0].price'], [cheap, 'a']); wire([cheap, 'value'], [word, 'if']); wire([word, 'value'], [put, 'value']);
```

- Use it when one of two values should be used, picked by a yes or no.
- Not when there are more than two outcomes with actions of their own: use If.

### Remember (`keep`)

Keeps a value until the page closes, and gives it to what comes after. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `value` | Value | `text` | yes | no |  |
| `name` | Name | `name` | no | yes |  |
| `from` | Or a path | `expr` | yes | yes |  |

Inputs: `run` (event), `value`, `from`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | value | anything | yes | no |
| `done` | done | event | no | no |

```js
const kept = add('keep', { name: 'firstId', note: 'Keeps the first product id for later.' }, 620, 240);
wire([call, 'json.products[0].id'], [kept, 'value']);
```

- Use it when a value from now is needed later: by another event, or by another part (give it a name under More options).
- Not when the next component can take the value through a wire right away.

### Wait (`wait`)

Pauses for some seconds. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `seconds` | Seconds | `number` | no | no | must be filled; starts as `1` |

Inputs: `run` (event).

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const pause = add('wait', { seconds: 2, note: 'Two seconds before going on.' }, 620, 240);
wire([call, 'done'], [pause, 'run']);
```

- Use it when something needs a pause: a site that is slow to react, a message that should stay a moment.
- Not when you wait for a part of a site to appear: use Wait until it shows.

### Ask to confirm (`confirm`)

Asks OK or Cancel. Cancel ends everything after it. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Question | `text` | yes | no | must be filled; starts as `"Are you sure?"` |

Inputs: `run` (event), `text`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const ask = add('confirm', { text: 'Send this now?', note: 'Asks before the call that sends data.' }, 320, 240);
const send = add('request', { method: 'POST', url: 'https://jsonplaceholder.typicode.com/posts', body: { title: 'Hello' }, note: 'Sends one made-up post.' }, 620, 240);
wire([SELF, 'clicked'], [ask, 'run']); wire([ask, 'done'], [send, 'run']);
```

- Use it when the next action changes or sends something (POST, PUT, PATCH, DELETE, typing into a site).
- Not when the actions only read.

### Stop (`stop`)

Ends here. Nothing after it runs. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Last words | `text` | yes | no |  |

Inputs: `run` (event), `text`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const check = add('if', { op: 'is', right: '0', note: 'No products at all?' }, 620, 240);
const end = add('stop', { text: 'Nothing to show.', note: 'Ends here and says why.' }, 900, 240);
wire([call, 'done'], [check, 'run']); wire([call, 'json.total'], [check, 'left']); wire([check, 'yes'], [end, 'run']);
```

- Use it when the rest should not run: nothing was typed, nothing was found.
- Not when only one branch should be skipped: wire the If's other output instead.

## Math

### Add (`add`)

a plus b. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `a` | a | `value` | yes | no |  |
| `b` | b | `value` | yes | no |  |

Inputs: `a`, `b`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const total = add('add', { b: '5', note: 'The price plus 5 for postage.' }, 620, 240);
wire([call, 'json.products[0].price'], [total, 'a']); wire([total, 'value'], [put, 'value']);
```

- Use it when two numbers should be added.
- Not when you want two texts end to end (use Join text), or a whole list added up (use Sum).

### Subtract (`subtract`)

a minus b. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `a` | a | `value` | yes | no |  |
| `b` | b | `value` | yes | no |  |

Inputs: `a`, `b`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const left = add('subtract', { a: '100', note: 'How much of 100 is left after the price.' }, 620, 240);
wire([call, 'json.products[0].price'], [left, 'b']); wire([left, 'value'], [put, 'value']);
```

- Use it when you need the difference of two numbers.
- Not when one of the two is a text that is not a number.

### Multiply (`multiply`)

a times b. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `a` | a | `value` | yes | no |  |
| `b` | b | `value` | yes | no |  |

Inputs: `a`, `b`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const worth = add('multiply', { note: 'Price times how many are in stock.' }, 620, 240);
wire([call, 'json.products[0].price'], [worth, 'a']); wire([call, 'json.products[0].stock'], [worth, 'b']); wire([worth, 'value'], [put, 'value']);
```

- Use it when a number is taken several times: price times count, a rate times an amount.
- Not when one of the two is a text that is not a number.

### Divide (`divide`)

a divided by b. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `a` | a | `value` | yes | no |  |
| `b` | b | `value` | yes | no |  |

Inputs: `a`, `b`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const each = add('divide', { b: '12', note: 'The price spread over 12 months.' }, 620, 240);
wire([call, 'json.products[0].price'], [each, 'a']); wire([each, 'value'], [put, 'value']);
```

- Use it when you need a share, an average of two numbers, or a rate.
- Not when b can be 0 and you have no check in front of it.

### Round (`round`)

Rounds a number. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `value` | Number | `value` | yes | no |  |
| `digits` | Decimals | `value` | yes | yes |  |

Inputs: `value`, `digits`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const neat = add('round', { digits: '1', note: 'One decimal is enough to read.' }, 620, 240);
wire([call, 'json.products[0].rating'], [neat, 'value']); wire([neat, 'value'], [put, 'value']);
```

- Use it when a number has too many decimals to show.
- Not when the number is used in more math afterwards: round last.

## Text

### Join text (`join`)

One text made of typed words and wired values. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Text | `text` | yes | no |  |

Inputs: `text`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | text | no | no |

```js
const line = add('join', { text: 'Found  products', note: 'A sentence around the count.' }, 620, 240);
wire([call, 'json.total'], [line, 'text'], { at: 'Found '.length }); wire([line, 'value'], [put, 'value']);
```

- Use it when a value needs words around it, or several values make one text.
- Not when the text goes into an action's field: type the words there and wire the value into the gap.

### Replace (`replace`)

Swaps every piece of a text for another. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Text | `value` | yes | no |  |
| `find` | Find | `value` | yes | no |  |
| `with` | Put | `value` | yes | no |  |

Inputs: `text`, `find`, `with`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | text | no | no |

```js
const tidy = add('replace', { find: '-', with: ' ', note: 'Dashes in the category become spaces.' }, 620, 240);
wire([call, 'json.products[0].category'], [tidy, 'text']); wire([tidy, 'value'], [put, 'value']);
```

- Use it when every piece of a text should be swapped for another: a dash for a space, a prefix taken off.
- Not when you need a part of the text picked out: use Match (regex).

### Match (regex) (`match`)

Gives what a pattern finds in a text. Nothing found gives an empty text. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Text | `value` | yes | no |  |
| `pattern` | Pattern | `value` | yes | no | must be filled |
| `group` | Group | `value` | yes | yes |  |
| `ignoreCase` | Ignore capitals | `yesno` | no | yes |  |

Inputs: `text`, `pattern`, `group`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | text | no | no |

```js
const first = add('match', { pattern: '^\\w+', note: 'The first word of the title.' }, 620, 240);
wire([call, 'json.products[0].title'], [first, 'text']); wire([first, 'value'], [put, 'value']);
```

- Use it when a piece of a text is needed and a pattern can describe it: digits, an id, the part before a dash.
- Not when the value is a field of an answer: wire the field itself.

## Lists

### Filter (`where`)

Keeps the rows of a list where a field compares to a value. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `list` | List | `value` | yes | no |  |
| `field` | Field | `value` | yes | no |  |
| `op` | Check | `choice` | no | no | one of: `is` (is), `isnt` (isn't), `gt` (is more than), `lt` (is less than), `gte` (is at least), `lte` (is at most), `contains` (contains); starts as `"is"` |
| `value` | Value | `value` | yes | no |  |

Inputs: `list`, `field`, `value`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | list | no | no |

```js
const cheap = add('where', { field: 'price', op: 'lt', value: '20', note: 'Only products under 20.' }, 620, 240);
const rows = add('set', { target: 'list', note: 'Shows the kept rows.' }, 900, 240);
wire([call, 'json.products'], [cheap, 'list']); wire([call, 'done'], [rows, 'run']); wire([cheap, 'value'], [rows, 'value']);
```

- Use it when only some rows of a list are wanted: one category, prices over a number.
- Not when the address can ask for less (a query like ?category=): let the site filter.

### Count (`count`)

How many items a list has. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `list` | List | `value` | yes | no |  |

Inputs: `list`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const many = add('count', { note: 'How many products came back.' }, 620, 240);
wire([call, 'json.products'], [many, 'list']); wire([many, 'value'], [put, 'value']);
```

- Use it when you need how many items a list has.
- Not when the answer already gives a total: wire that field.

### Sum (`sum`)

Adds up a list of numbers, or one field of its rows. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `list` | List | `value` | yes | no |  |
| `field` | Field | `value` | yes | no |  |

Inputs: `list`, `field`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | number | no | no |

```js
const all = add('sum', { field: 'stock', note: 'Everything in stock, all products together.' }, 620, 240);
wire([call, 'json.products'], [all, 'list']); wire([all, 'value'], [put, 'value']);
```

- Use it when a list of numbers, or one field of every row, should be added up.
- Not when there are just two numbers: use Add.

## Dates

### Format a date (`date`)

Shows a date or time the way you write it: DD MMM YYYY HH:mm. Role: value.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `value` | Date | `value` | yes | no | starts as `"{{now}}"` |
| `format` | Format | `value` | yes | no | starts as `"DD MMM YYYY"` |

Inputs: `value`, `format`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | result | text | no | no |

```js
const today = add('date', { value: '{{now}}', format: 'DD MMM YYYY HH:mm', note: 'The time of the click, written out.' }, 620, 240);
wire([today, 'value'], [put, 'value']);
```

- Use it when a date or time should read well: 18 Dec 2026, 21:40.
- Not when you need to move a date (add days): use the date filters in a typed value.

## Do

### Open a link (`open`)

Opens a web or mail address in a new tab. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `url` | Address | `text` | yes | no | must be filled |

Inputs: `run` (event), `url`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const go = add('open', { url: 'https://dummyjson.com/products/', note: 'Opens the first product in a new tab.' }, 620, 240);
wire([call, 'json.products[0].id'], [go, 'url'], { at: 'https://dummyjson.com/products/'.length });
```

- Use it when the person should land on a page: a link built from an answer or from what they typed.
- Not when the address never changes: a Link part outside does it with no wiring.

### Copy (`copy`)

Copies a value to the clipboard. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `value` | Value | `text` | yes | no |  |
| `from` | Or a path | `expr` | yes | yes |  |
| `format` | As | `choice` | no | yes | one of: `text` (text), `table` (a table (pastes as rows)) |

Inputs: `run` (event), `value`, `from`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const clip = add('copy', { note: 'Copies the first title.' }, 620, 240);
wire([call, 'json.products[0].title'], [clip, 'value']);
```

- Use it when a result is needed somewhere else: a mail, a chat, a sheet (format "table" pastes as rows).
- Not when the person should keep a file: use Download.

### Download (`download`)

Saves a value as a file. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `value` | Value | `text` | yes | no |  |
| `from` | Or a path | `expr` | yes | yes |  |
| `name` | File name | `text` | yes | no | must be filled; starts as `"data.csv"` |
| `format` | Format | `choice` | no | no | one of: `csv` (CSV), `json` (JSON), `text` (Text); starts as `"csv"` |

Inputs: `run` (event), `value`, `from`, `name`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const file = add('download', { name: 'products.csv', format: 'csv', note: 'Saves the products as a sheet.' }, 620, 240);
wire([call, 'json.products'], [file, 'value']);
```

- Use it when a list or a text should be saved as a file: csv, json or text.
- Not when it is one short value: Copy is quicker.

### Notify (`notify`)

Shows a desktop notification. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Text | `text` | yes | no | must be filled; starts as `"Done"` |
| `title` | Title | `text` | yes | yes |  |

Inputs: `run` (event), `text`, `title`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const tell = add('notify', { text: 'The products are in.', title: 'Done', note: 'A desktop notification when the call is done.' }, 620, 240);
wire([call, 'done'], [tell, 'run']);
```

- Use it when the person may be in another tab when the work ends.
- Not when they are looking at the page: a Status line is enough.

### Play a sound (`sound`)

Plays a short sound. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `kind` | Sound | `choice` | no | no | one of: `ding` (Ding), `done` (Done), `alert` (Alert); starts as `"ding"` |

Inputs: `run` (event).

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const ding = add('sound', { kind: 'done', note: 'A short sound when the call is done.' }, 620, 240);
wire([call, 'done'], [ding, 'run']);
```

- Use it when a long job ends, or something needs attention.
- Not when the action is quick and the result is on screen.

### Tab title (`tab`)

Changes the browser tab: its title, a count on its icon, blinking. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `title` | Title | `text` | yes | no | starts as `"Done!"` |
| `badge` | Count on its icon | `text` | yes | no |  |
| `blink` | Blink until looked at | `yesno` | no | no |  |

Inputs: `run` (event), `title`, `badge`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const mark = add('tab', { title: 'Products', badge: '', note: 'Shows the total on the tab\'s icon.' }, 620, 240);
wire([call, 'json.total'], [mark, 'badge']);
```

- Use it when the browser tab should tell the state: a count on its icon, a new title, blinking.
- Not when the page is always in front.

### Status line (`status`)

Writes a line in the status bar. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `text` | Text | `text` | yes | no | must be filled; starts as `"Done"` |

Inputs: `run` (event), `text`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const say = add('status', { text: 'Found  products.', note: 'Says how many came back.' }, 620, 240);
wire([call, 'json.total'], [say, 'text'], { at: 'Found '.length });
```

- Use it when the person should read what just happened, in the status bar.
- Not when the words belong in the page itself: put them into a label.

## Site

### Page address (`site`)

The address of the page the tool runs on, in pieces. Role: reference.

No fields.

Inputs: none.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `url` | whole address | text | no | no |
| `host` | site | text | no | no |
| `path` | path | text | no | no |
| `parts` | pieces | list | yes | no |
| `query` | after the ? | anything | yes | no |
| `hash` | after the # | text | no | yes |
| `title` | title | text | no | yes |

```js
const here = add('site', { note: 'The address of the page the tool runs on.' }, 40, 240);
wire([here, 'parts[1]'], [put, 'value']);
```

- Use it when the tool sits on a site and needs something from the address: an id in the path, a word in the query.
- Not when the value is in the page's content: use Read from the site.

### Read from the site (`read`)

Reads a text from the site and gives it. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |
| `attr` | Read | `plain` | no | yes |  |
| `all` | Every match (a list) | `yesno` | no | yes |  |
| `as` | Name | `name` | no | yes |  |

Inputs: `run` (event), `selector`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `value` | what it read | text | yes | no |
| `done` | done | event | no | no |

```js
const title = add('read', { selector: 'h1', note: 'Reads the site\'s main heading.' }, 620, 240);
const say = add('status', { text: '', note: 'Shows the heading in the status bar.' }, 900, 240);
wire([call, 'done'], [title, 'run']); wire([title, 'value'], [say, 'text']);
```

- Use it when a text on the site is needed: a title, a number in a cell (All: every match as a list).
- Not when the site has an API that gives the same: a call is steadier than a selector.

### Type into the site (`fill`)

Types a value into one of the site's boxes. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |
| `value` | Type | `text` | yes | no | must be filled |

Inputs: `run` (event), `selector`, `value`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const type = add('fill', { selector: 'input[name=q]', note: 'Types the first title into the site\'s search box.' }, 620, 240);
wire([call, 'json.products[0].title'], [type, 'value']);
```

- Use it when a value should be typed into one of the site's own boxes.
- Not when the box is a part of your page: use Put into a part.

### Press on the site (`press`)

Presses one of the site's buttons. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |

Inputs: `run` (event), `selector`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const hit = add('press', { selector: 'button[type=submit]', note: 'Presses the site\'s search button.' }, 620, 240);
wire([call, 'done'], [hit, 'run']);
```

- Use it when one of the site's own buttons should be pressed for the person.
- Not when the button sends or deletes something and there is no Ask to confirm in front.

### Wait until it shows (`waitfor`)

Waits until a part of the site is there. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |
| `seconds` | At most (seconds) | `number` | no | yes | starts as `10` |

Inputs: `run` (event), `selector`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const there = add('waitfor', { selector: '#results', seconds: 10, note: 'Goes on once the results are on the page.' }, 620, 240);
wire([call, 'done'], [there, 'run']);
```

- Use it when the site draws something late and the next action needs it.
- Not when a fixed pause is fine: use Wait.

### Hide (`hide`)

Hides parts of the site. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |

Inputs: `run` (event), `selector`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const away = add('hide', { selector: '.banner', note: 'Takes the banner off the page.' }, 620, 240);
wire([call, 'done'], [away, 'run']);
```

- Use it when parts of the site are in the way: a banner, a side column.
- Not when only some rows should stay: use Filter the site.

### Show again (`show`)

Shows parts of the site that were hidden. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |

Inputs: `run` (event), `selector`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const back = add('show', { selector: '.banner', note: 'Brings the banner back.' }, 620, 240);
wire([call, 'done'], [back, 'run']);
```

- Use it when what Hide or Filter the site took away should come back.
- Not when nothing was hidden by this tool.

### Highlight (`highlight`)

Colors parts of the site. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |
| `contains` | Only if it has | `text` | yes | no |  |
| `color` | Color | `color` | no | yes | starts as `"#fff3b0"` |

Inputs: `run` (event), `selector`, `contains`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const mark = add('highlight', { selector: 'tr', color: '#fff3b0', note: 'Colors the rows that name the first category.' }, 620, 240);
wire([call, 'json.products[0].category'], [mark, 'contains']);
```

- Use it when parts of the site should stand out: every row that has a word.
- Not when the others should disappear: use Filter the site.

### Filter the site (`filter`)

Keeps the site's rows that have a text, and hides the others. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `selector` | Which part of the site | `text` | yes | no | must be filled |
| `text` | Keep rows with | `text` | yes | no |  |

Inputs: `run` (event), `selector`, `text`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

```js
const only = add('filter', { selector: 'tr', note: 'Keeps the site\'s rows that name the first category.' }, 620, 240);
wire([call, 'json.products[0].category'], [only, 'text']);
```

- Use it when a long list on the site should shrink to the rows that have a text.
- Not when the rows are in a table of your own page: use Filter (Lists).

## Code

### Script (`code`)

Runs your own JavaScript and gives what it returns. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `code` | JavaScript | `code` | no | no | must be filled; starts as `"// \"input\" is the value wired into \"Give it\".\nreturn input;"` |
| `input` | Give it | `text` | yes | no |  |
| `as` | Name | `name` | no | yes |  |

Inputs: `run` (event), `input`.

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `result` | result | anything | yes | no |
| `done` | done | event | no | no |

- The code is the body of an async function. What it returns is the output `result`. `throw new Error('why')` ends the event with a red line in the status bar.
- It gets these names: `input` (the value wired into "Give it"), `values` (every part's value and every kept name: `values.word`), `get('a.path')` (reads a path, fresh at that moment), `set('id', value)` (puts a value into a part), `await request(url)` or `request({ method, url, headers, body })` (a call; gives the same answer as Call an API and doesn't throw on a 404: check `.ok`), `log('a note')` (a status line), `await wait(seconds)`, and on site pages `site` and `row`.
- There is no `eval` anywhere: the code is written out as a real function at export, so it must be valid JavaScript on its own. `tools/check-page.js` compiles it and names the line of a mistake.
- A library file in the project's `libs/` folder that the page lists in `libraries` is loaded before the code runs. Use the build meant for a `<script>` tag.

```js
const names = add('code', { code: 'return input.map((p) => p.title).join(", ");', note: 'All titles as one line of text.' }, 620, 240);
const say = add('status', { text: '', note: 'Shows the titles in the status bar.' }, 900, 240);
wire([call, 'json.products'], [names, 'input']); wire([names, 'result'], [say, 'text']);
```

- Use it when no component does it: reshaping a list, a loop over rows, a sort with a rule of your own.
- Not when two or three components can do the same: wires can be read by anyone, code only by some.

### Old steps (`raw`)

Steps kept as they were written, run in order. Role: action.

| Field | Label | Type | Takes a wire | More options | Notes |
|---|---|---|---|---|---|
| `steps` | Steps | `steps` | no | no | starts as `[]` |

Inputs: `run` (event).

| Output | Label | Type | Goes deeper | More options |
|---|---|---|---|---|
| `done` | done | event | no | no |

- Its `steps` are the runtime's own step objects, kept exactly as an old page had them. `Inside.importSteps` makes this component; don't write one for new work.

```js
const old = add('raw', { steps: [{ do: 'status', text: 'Kept as it was written.' }], note: 'Steps from an older page, run in order.' }, 620, 240);
wire([call, 'done'], [old, 'run']);
```

- Use it when an old page was brought in and a step has no component (For each, a nested If).
- Not when you are building something new: use components, so the wires show what happens.

