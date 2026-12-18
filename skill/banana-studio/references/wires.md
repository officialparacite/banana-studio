# Wires

A wire goes from one output to one input. It says exactly where a value comes from and where it goes, so nobody has to guess which answer a text reads.

## Two kinds of connection

- **Event**: from an event output to an action's `run`. "When this happens, do that." Event outputs are the part's own events (`clicked`, `enter`, `changed`, `rowClicked`; the page's `opened`, `timer`), every action's `done`, and an If's `yes` and `no`.
- **Value**: from any other output to a field of a component, or to one of the part's own texts.

An event never goes into a field, and a value never goes into `run`.

## The six signal types

| Type | Wire color in the builder | Examples |
|---|---|---|
| event | violet, dashed | `clicked`, `done`, `yes` |
| text | sky blue | a text box's `value`, a call's `text`, Join text |
| number | amber | a call's `status`, Count, Sum, Add |
| yes/no | green | a call's `ok`, a checkbox's `value`, Compare |
| list | pale, with beads | a table's `value`, Filter |
| anything | light gray | a call's `json`, a path into an answer before the call was tested |

How the type of an output is found (`Inside.typeOf(page, ownerId, [node, output], lastValues?)`):

1. The catalog gives each output a type (`inside-components.md`), and each part type gives its values a type (`page-file.md`).
2. A path into an answer (`json.products[0].title`) is "anything" until the call has been tested. In the builder, **Test this call** in the **Details** panel runs the call; after that the path takes the type of the real value and its wire takes that color.
3. An output that does not exist is "anything", and `compile` reports the wire.

Types are for reading the canvas. They don't block a wire: a number may go into a text field, and it is written out as text.

## Paths: going deeper into a value

An output marked "goes deeper" can be followed by a path, in the wire's `from`:

- `json.title`, `json.current.temperature_2m`: fields.
- `json.products[0].title`, `parts[1]`: items of a list, counted from 0.
- `json.headers["X-Hello"]`: a name with a dash, a space or a dot goes in brackets and quotes.
- `selected.title`: a field of a table's clicked row.

A value component (Add, Join text, Filter, ...) has one output, `value`, and it takes no path. To read a field of a row, wire from the source that has it.

## Gaps in texts

A field of type `text` can hold typed words and wired values together. The place a wire fills is a gap.

```js
const put = add('set', { target: 'answer', value: 'It is  degrees in Lisbon.', note: '...' }, 620, 80);
wire([call, 'json.current.temperature_2m'], [put, 'value'], { at: 'It is '.length });
```

- `at` is the position in the typed text where the gap goes. Without `at`, the wire **replaces** the whole text.
- For two gaps in one text, wire the later position first, so the earlier position still counts right (recipes 8 and 12).
- For a field of named texts (a call's Headers and Body, a row of Add a row), name the text with `key`: `wire([box, 'value'], [call, 'headers'], { key: 'x-hello' })`. A key that is not there yet is added. `at` works inside that text (recipe 5: `'Bearer '` and then the token).
- A field of type `value` or `expr` always takes the wire whole.
- Typed `{{ }}` values still work in any text (`expressions.md`). `\{{x}}` is shown as typed.
- In an address, a wired value is URL-encoded for you.

## One in, many out

- An input takes **one** wire. A second wire into the same place replaces the first. A `text` field can hold several gaps, each with its own wire.
- An output can feed **many** inputs.
- Each of the part's own texts takes one wire.

## The `done` to `run` wire that connect adds

When a value is wired from one action into another action that nothing runs yet, the model also adds an event wire from the first action's `done` to the second's `run`. So this is enough to fetch and then show:

```js
wire([SELF, 'clicked'], [call, 'run']);
wire([call, 'json.title'], [put, 'value']);   // also wires call.done -> put.run
```

It is not added when the second action is already run by something, or when it would make a circle. When an action must wait for one that gives it no value, wire `done` to `run` yourself.

## Live values against values after an action

A part's own text can be fed in two ways. They are not the same.

- **Live**: wire a value into the part itself, `wire([pick, 'value'], [SELF, 'text'])`. No event is involved. The text follows its sources at every key press. Only these may feed it: the part's own values, references (A part of the page, Page address), and value components fed by those. Recipes 10 and 11.
- **After an action**: an answer of a call (or of Script, Read from the site, Remember) exists only once the action has run. It can't be wired into the part itself. Add **Put into a part** after the action, aim it at the part, and wire the answer into its Value. Recipe 1.

A wire into the part fills the whole text. For "Total: 12", put a Join text in front.

## What connect refuses

`Inside.canConnect(inside, from, to, owner)` gives `{ ok: true }` or `{ ok: false, why }`. `Inside.connect` (and the kit's `wire`) throws an error with the same sentence. The sentences, read from the model:

<!-- made:refusals -->
- "A wire needs a start and an end."
- "There is no such output."
- "That component is gone."
- "A component can't be wired to itself."
- "An event can only go into "run"."
- "There is no such input."
- "An answer can't go straight into the part. Use Put into a part, wired after the call."
- "These two are wired already."
- "Only an event can go into "run". Drop a value on one of the fields."
- "That would go round in a circle."
<!-- /made:refusals -->

## Every problem compile can report

`Inside.problems(page)` (the same list as `Inside.compile(page).problems`) gives `{ part, node, wire, field, code, text }` for each. `text` is a plain sentence that names the component as the person sees it: show it as it is. A page with problems still compiles to the best page it can, but don't hand it over: fix every one. The kit's `save` refuses to write a page that has any.

Made by `tools/make-skill-tables.js` from the sentences in `builder/inside/model.js`:

<!-- made:problems -->
| Code | The sentence (`...` is a name filled in) | How to fix it |
|---|---|---|
| `twin` | Two components inside ... have the same id ("..."). Remove one and add it again. | Two things share an id. Add components with `add` and wires with `wire` (they number themselves) instead of writing ids by hand. Remove one of the two and add it again. |
| `unknown` | There is a component of a kind that isn't known here ("..."). Remove it. | The `kind` is not in the catalog. Look the kind up in `inside-components.md` and use its exact word. |
| `missing` | ...: pick a part for "...". | A field that must be filled is empty (marked "must be filled" in `inside-components.md`). Type a value, wire one in, or for a part field give the id of a part. |
| `gone` | ...: the part "..." is gone. Pick another. | The field names a part id that is not on the page (often after a rename). Point it at the new id: `Inside.setField(inside, nodeId, "target", newId)`. |
| `wrongpart` | ...: "..." can't be used for "...". Pick another part. | The part exists but is of a type this field can't use (Fill a dropdown needs a dropdown, Add a row a table, Press a button a button). The field's "part types" list says which. |
| `missing` | ...: fill in "...". | A field that must be filled is empty (marked "must be filled" in `inside-components.md`). Type a value, wire one in, or for a part field give the id of a part. |
| `nowire` | ...: "..." has a gap that no wire fills. Wire a value in, or take the gap out. | The text holds `{{wire:id}}` but no wire with that id ends in this field. Wire a value in with `wire(...)`, or take the gap out of the text. Never type a gap by hand. |
| `pattern` | ...: "..." isn't a pattern that can be read. | The pattern of a Match (regex) is not a valid regular expression. Check brackets and backslashes (in JavaScript source a backslash is written twice). |
| `twin` | Two wires have the same id ("..."). Remove one and wire it again. | Two things share an id. Add components with `add` and wires with `wire` (they number themselves) instead of writing ids by hand. Remove one of the two and add it again. |
| `badwire` | A wire starts at "..." of ..., which gives nothing by that name. Remove the wire. | A wire starts or ends at a component that was removed, or names an output the component doesn't have. Remove the wire. Check the output's name in `inside-components.md` or in the part table of `page-file.md`. |
| `badwire` | A wire starts at a component that is gone. Remove the wire. | A wire starts or ends at a component that was removed, or names an output the component doesn't have. Remove the wire. Check the output's name in `inside-components.md` or in the part table of `page-file.md`. |
| `nofield` | ... has no input named "...". Remove the wire. | A wire ends at an input that isn't there: a misspelled field, a field that takes no wire, or a text the part doesn't take. Use an input from the component's "Inputs" line. |
| `mismatch` | An event can't go into "..." of .... Wire a value there. | An event was wired into a field, or a value into `run`. Events go only into `run`; values go only into fields and into the part's own texts. |
| `badwire` | A wire goes to a component that is gone. Remove the wire. | A wire starts or ends at a component that was removed, or names an output the component doesn't have. Remove the wire. Check the output's name in `inside-components.md` or in the part table of `page-file.md`. |
| `mismatch` | Only an event can go into "run" of .... Wire the value into one of its fields. | An event was wired into a field, or a value into `run`. Events go only into `run`; values go only into fields and into the part's own texts. |
| `nofield` | ... has no input named "...". Remove the wire. | A wire ends at an input that isn't there: a misspelled field, a field that takes no wire, or a text the part doesn't take. Use an input from the component's "Inputs" line. |
| `mismatch` | An event can only go into "run". It can't fill "..." of .... | An event was wired into a field, or a value into `run`. Events go only into `run`; values go only into fields and into the part's own texts. |
| `nohole` | A wire goes into "..." of ..., but that field has no place for it. Remove the wire and wire it again. | The wire is in the list but the field's text has no gap for it (the text was overwritten after wiring). Set the text first, then wire, or remove the wire and wire it again. |
| `twice` | ... is reached twice when ... sends "...". It runs once. To run something after both ways of an If, wire it from the If's "done". | Two event paths reach the same action in one event, so it would run twice. Wire it once. To run something after both ways of an If, wire it from the If's `done`. |
| `unrun` | Nothing runs .... Wire an event into its "run". | An action has nothing wired into `run`. Wire an event to it: the part's event, or the `done` of the action before it. |
| `crowded` | ... takes one wire into "...". The first one is used. | Two wires go into the same text of the part. A part's text takes one wire. To make one text of several values, put a Join text in front. |
| `answer` | ... can't take the answer of ... through a wire. Use Put into a part, wired after the .... | A call's answer (straight, or through value components) was wired into the part's own text. Add Put into a part after the call, aimed at the part, and wire the answer into its Value. |
| `loop` | These feed each other in a circle: .... Take one wire out. | Value components feed each other in a circle, so none can be worked out. Take one of the wires out. |
<!-- /made:problems -->

`compile` checks the wiring. `tools/check-page.js --strict` checks the rest of the page (overlaps, missing notes, no status bar, a call that changes data with no Ask to confirm). Run both: see `tools.md`.
