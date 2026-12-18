// How to fix each problem compile can report, by its code. make-skill-tables.js puts these next
// to the sentences it reads from the model. check-skill.js fails when a code has no fix here.
'use strict';

module.exports = {
  twin: 'Two things share an id. Add components with `add` and wires with `wire` (they number themselves) instead of writing ids by hand. Remove one of the two and add it again.',
  unknown: 'The `kind` is not in the catalog. Look the kind up in `inside-components.md` and use its exact word.',
  missing: 'A field that must be filled is empty (marked "must be filled" in `inside-components.md`). Type a value, wire one in, or for a part field give the id of a part.',
  gone: 'The field names a part id that is not on the page (often after a rename). Point it at the new id: `Inside.setField(inside, nodeId, "target", newId)`.',
  wrongpart: 'The part exists but is of a type this field can\'t use (Fill a dropdown needs a dropdown, Add a row a table, Press a button a button). The field\'s "part types" list says which.',
  nowire: 'The text holds `{{wire:id}}` but no wire with that id ends in this field. Wire a value in with `wire(...)`, or take the gap out of the text. Never type a gap by hand.',
  pattern: 'The pattern of a Match (regex) is not a valid regular expression. Check brackets and backslashes (in JavaScript source a backslash is written twice).',
  badwire: 'A wire starts or ends at a component that was removed, or names an output the component doesn\'t have. Remove the wire. Check the output\'s name in `inside-components.md` or in the part table of `page-file.md`.',
  nofield: 'A wire ends at an input that isn\'t there: a misspelled field, a field that takes no wire, or a text the part doesn\'t take. Use an input from the component\'s "Inputs" line.',
  mismatch: 'An event was wired into a field, or a value into `run`. Events go only into `run`; values go only into fields and into the part\'s own texts.',
  nohole: 'The wire is in the list but the field\'s text has no gap for it (the text was overwritten after wiring). Set the text first, then wire, or remove the wire and wire it again.',
  twice: 'Two event paths reach the same action in one event, so it would run twice. Wire it once. To run something after both ways of an If, wire it from the If\'s `done`.',
  unrun: 'An action has nothing wired into `run`. Wire an event to it: the part\'s event, or the `done` of the action before it.',
  crowded: 'Two wires go into the same text of the part. A part\'s text takes one wire. To make one text of several values, put a Join text in front.',
  answer: 'A call\'s answer (straight, or through value components) was wired into the part\'s own text. Add Put into a part after the call, aimed at the part, and wire the answer into its Value.',
  loop: 'Value components feed each other in a circle, so none can be worked out. Take one of the wires out.',
};
