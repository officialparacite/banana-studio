// ch02.js: makes the six presets of chapter 02, "Going inside: events".
//   node factory/src/ch02.js [out folder, default: factory/]
// Each preset wires ONE event of one part (or of the page) to ONE visible effect: a Status line or
// Put into a part. Before it builds, it asks Inside.selfPorts() whether the part really gives that event,
// and after compiling it looks for the steps under the runtime list that event becomes.
// Re-runnable: it writes the same files each time, then checks every file it wrote (verify.js) and fails loudly.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const kit = require('./kit');
const { verifyAll } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 02 · Going inside: events';
const QUIET = 'Nothing to report yet. Errors would show here.';

const presets = [];
// owner: a part's id, or kit.PAGE. event: the name selfPorts gives ("clicked"). build adds parts, then the inside.
const preset = (file, title, owner, event, description, note, card, build) => presets.push(() => {
  const name = `factory-02-${file}`;
  const p = kit.page({ file: name, title: `02.${file.slice(0, 2)} · ${title}`, chapter: 2, group: GROUP, description, note });
  kit.card(p, card);
  build(p, (c) => kit.part(p, c));
  // Does the owner really give this event? Ask the model, not memory.
  const ownerNow = owner === kit.PAGE ? p : p.components.find((c) => c.id === owner);
  const port = kit.Inside.selfPorts(ownerNow).gives.find((g) => g.name === event && g.type === 'event');
  if (!port) throw new Error(`${name}: "${owner}" gives no event "${event}" (it gives: ${kit.Inside.selfPorts(ownerNow).gives.filter((g) => g.type === 'event').map((g) => g.name).join(', ') || 'none'}).`);
  const saved = kit.save(p, OUT);
  // The compiled file must hold steps under the list that event becomes (onClick, onEnter, ...), and nowhere else.
  const made = JSON.parse(fs.readFileSync(saved.file, 'utf8'));
  const lists = [made, ...made.components].flatMap((o) => ['onClick', 'onEnter', 'onChange', 'onSelect', 'onLoad', 'onTimer'].filter((ev) => Array.isArray(o[ev]) && o[ev].length).map((ev) => `${o.id || kit.PAGE}.${ev}`));
  if (lists.length !== 1 || lists[0] !== `${owner}.${port.event}`) throw new Error(`${name}: expected steps only in ${owner}.${port.event}, found ${lists.join(', ') || 'none'}.`);
  return { ...saved, event: `${owner} ${event} -> ${port.event}` };
});

preset('01-button-clicked', 'A button\'s clicked', 'press', 'clicked',
  'One button whose "clicked" is wired to a Status line, so each click writes a line in the status bar.',
  'Chapter 2, Going inside: events. Press Run and click the button: a line shows up in the status bar. Then, in Design, click the button and choose Go inside (or double-click it): one wire goes from the button\'s "clicked" dot to the "run" dot of a Status line. That wire is the whole idea.',
  { title: 'A button\'s clicked: when it is pressed, do this.',
    for: 'starting work when someone presses a button.',
    in: 'a click. Inside, the button gives it as the event "clicked".',
    out: 'whatever is wired to "clicked" runs. Here: one Status line.',
    when: 'the person decides when. To run by itself, use the page\'s opened.' },
  (p, part) => {
    part({ id: 'press', type: 'button', text: 'Press me', style: 'primary', note: 'Go inside: its "clicked" is wired to one Status line.', x: 0, y: 0, w: 8 });
    part({ id: 'status', type: 'status', text: 'Nothing has run yet. Click the button.', note: 'Shows a new line for each click.', x: 0, y: 2, w: 30, h: 4 });
    kit.inside(p, 'press', ({ add, wire, SELF }) => {
      const say = add('status', { text: 'The button was clicked.', note: 'Writes "The button was clicked." in the status bar.' }, 320, 80);
      wire([SELF, 'clicked'], [say, 'run']);
    });
  });

preset('02-text-box-enter', 'A text box\'s Enter', 'word', 'enter',
  'A text box whose "Enter pressed" is wired to Put into a part, so the label changes only when Enter is pressed.',
  'Chapter 2, Going inside: events. Press Run, type a word, and see that nothing happens until you press Enter. Go inside the text box: "Enter pressed" runs Put into a part, and the box\'s own value is wired into its Value, after the typed words "You typed: ".',
  { title: 'A text box\'s Enter: when Enter is pressed, do this.',
    for: 'doing something once the person has finished typing.',
    in: 'the Enter key: the event "Enter pressed", and the box\'s value.',
    out: 'whatever is wired to it runs. Here: the text goes into a label.',
    when: 'a box has one job, like a search. A text box has no "changed".' },
  (p, part) => {
    part({ id: 'word', type: 'textbox', placeholder: 'Type a word, then press Enter', remember: false, note: 'Go inside: its "Enter pressed" is wired to Put into a part.', x: 0, y: 0, w: 16 });
    part({ id: 'shown', type: 'label', text: 'Nothing yet. Press Enter in the box.', note: 'Gets "You typed: ..." each time Enter is pressed, and not before.', x: 0, y: 2, w: 30 });
    part({ id: 'status', type: 'status', text: QUIET, note: 'Stays quiet here: Put into a part writes no line. An error would show up in it.', x: 0, y: 4, w: 30, h: 3 });
    kit.inside(p, 'word', ({ add, wire, SELF }) => {
      const put = add('set', { target: 'shown', value: 'You typed: ', note: 'Puts "You typed: " and the text of the box into the label.' }, 320, 80);
      wire([SELF, 'enter'], [put, 'run']);
      wire([SELF, 'value'], [put, 'value'], { at: 'You typed: '.length });
    });
  });

preset('03-dropdown-changed', 'A dropdown\'s changed', 'drink', 'changed',
  'A dropdown whose "changed" is wired to a Status line that names the new choice.',
  'Chapter 2, Going inside: events. Press Run and pick another drink: each new choice writes a line in the status bar. Go inside the dropdown: "changed" runs a Status line, and the dropdown\'s choice is wired into its Text. A checkbox and a date picker give "changed" the same way.',
  { title: 'A dropdown\'s changed: when the choice changes, do this.',
    for: 'reacting at once when someone picks another option.',
    in: 'a new choice: the event "changed", and the choice itself.',
    out: 'whatever is wired to it runs. Here: a Status line with the choice.',
    when: 'a pick should act by itself. If a button follows, wire the button.' },
  (p, part) => {
    part({ id: 'drink', type: 'dropdown', options: ['Tea', 'Coffee', 'Water'], value: 'Tea', remember: false, note: 'Go inside: its "changed" is wired to one Status line.', x: 0, y: 0, w: 10 });
    part({ id: 'status', type: 'status', text: 'Nothing has run yet. Pick another drink.', note: 'Shows a new line for each new choice.', x: 0, y: 2, w: 30, h: 4 });
    kit.inside(p, 'drink', ({ add, wire, SELF }) => {
      const say = add('status', { text: 'You picked .', note: 'Writes "You picked Tea." (or the drink that was picked) in the status bar.' }, 320, 80);
      wire([SELF, 'changed'], [say, 'run']);
      wire([SELF, 'value'], [say, 'text'], { at: 'You picked '.length });
    });
  });

module.exports = { presets, preset, OUT, QUIET };
if (require.main === module) {
  require('./ch02b');
  for (const make of presets) { const r = make(); console.log(`wrote ${path.basename(r.file)}  (${r.event})`); }
  for (const line of verifyAll(OUT, 'factory-02-', { inside: true })) console.log(line);
  console.log(`chapter 02: ${presets.length} presets written and checked.`);
}
