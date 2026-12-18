// Chapter 05, Logic: four presets. Run again any time:
//   node factory/src/ch05.js [out folder, default: factory/]
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { finish } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 05 · Logic';
const GRAY = { color: '#64748b' };
const BIG = { size: 18, bold: true };

// 05.01 Compare gives yes or no
{
  const p = kit.page({
    file: 'factory-05-01-compare-gives-yes-or-no',
    title: '05.01 · Compare gives yes or no',
    chapter: 5,
    group: GROUP,
    description: 'Type a basket total, and Compare says if it is 50 or more.',
    note: 'Chapter 5, Logic. Change the number and watch the answer flip between true and false. Go inside the answer label: the box goes into Compare, and Compare goes into the text of the label.',
  });
  kit.card(p, {
    title: 'Compare gives yes or no: is this number big enough?',
    for: 'asking one question about a value.',
    in: 'two values (a and b) and a check, like "is at least".',
    out: 'yes or no. On the page it reads true or false.',
    when: 'something depends on a value. For a text from it, add Choose (05.02).',
  });
  kit.part(p, { id: 'totalLabel', type: 'label', text: 'Basket total', note: 'Says what the box is for.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'total', type: 'textbox', value: '42', placeholder: 'a number', remember: false, note: 'The number that Compare looks at. Try 42, then 50, then 80.', x: 6, y: 0, w: 5 });
  kit.part(p, { id: 'question', type: 'label', text: 'Is it 50 or more?', look: GRAY, note: 'The question that Compare answers.', x: 0, y: 2, w: 8 });
  kit.part(p, { id: 'answer', type: 'label', look: BIG, note: 'Go inside: Compare is wired into this text, so it follows the box as you type.', x: 8, y: 2, w: 6 });
  kit.inside(p, 'answer', ({ add, wire, pin, SELF }) => {
    const box = add('ref', { target: 'total', note: 'The basket total typed in the box.' }, 40, 80);
    const enough = add('compare', { op: 'gte', b: '50', note: 'Is the total at least 50? Gives yes or no.' }, 320, 80);
    wire([box, 'value'], [enough, 'a']);
    wire([enough, 'value'], [SELF, 'text']);
    pin(enough, 'b', 'Free delivery from');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'answer', { total: '42' }, 'false');
  finish.shows(saved, 'answer', { total: '50' }, 'true');
}

// 05.02 Choose picks one of two texts
{
  const p = kit.page({
    file: 'factory-05-02-choose-one-of-two-texts',
    title: '05.02 · Choose picks one of two texts',
    chapter: 5,
    group: GROUP,
    description: 'The basket says "Free delivery" from 50 up, and "Add N more" below that.',
    note: 'Chapter 5, Logic. Builds on 05.01: Compare still gives yes or no, and Choose turns that into one of two texts. Go inside the advice label and follow the wires from left to right.',
  });
  kit.card(p, {
    title: 'Choose: one text when yes, another when no.',
    for: 'showing one of two values, picked by a yes or no.',
    in: 'a yes or no (if), a value for yes (then), a value for no (else).',
    out: 'one of the two values. Here "Free delivery" or "Add 8 more ...".',
    when: 'a text depends on a check. For two different actions, use If (05.03).',
  });
  kit.part(p, { id: 'totalLabel', type: 'label', text: 'Basket total', note: 'Says what the box is for.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'total', type: 'textbox', value: '42', placeholder: 'a number', remember: false, note: 'The basket total. Below 50 the advice says how much is missing.', x: 6, y: 0, w: 5 });
  kit.part(p, { id: 'advice', type: 'label', look: BIG, note: 'Go inside: Choose is wired into this text. It shows one of two texts.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'advice', ({ add, wire, pin, SELF }) => {
    const words = 'Add  more for free delivery';
    const box = add('ref', { target: 'total', note: 'The basket total typed in the box.' }, 40, 80);
    const enough = add('compare', { op: 'gte', b: '50', note: 'Is the total at least 50? This yes or no goes into "if" of Choose.' }, 320, 80);
    const missing = add('subtract', { a: '50', note: '50 minus the total: how much is still missing.' }, 320, 220);
    const addMore = add('join', { text: words, note: 'Makes the text for no: "Add 8 more for free delivery".' }, 580, 220);
    const pick = add('choose', { then: 'Free delivery', note: 'Gives "Free delivery" when Compare says yes. Otherwise gives the Join text.' }, 840, 80);
    wire([box, 'value'], [enough, 'a']);
    wire([box, 'value'], [missing, 'b']);
    wire([missing, 'value'], [addMore, 'text'], { at: 'Add '.length });
    wire([enough, 'value'], [pick, 'if']);
    wire([addMore, 'value'], [pick, 'else']);
    wire([pick, 'value'], [SELF, 'text']);
    pin(pick, 'then', 'Text when yes');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'advice', { total: '42' }, 'Add 8 more for free delivery');
  finish.shows(saved, 'advice', { total: '50' }, 'Free delivery');
}

// 05.03 If sends a click down a yes path or a no path
{
  const p = kit.page({
    file: 'factory-05-03-if-yes-path-or-no-path',
    title: '05.03 · If sends a click down one of two paths',
    chapter: 5,
    group: GROUP,
    description: 'Press Continue with the box ticked, then without: the click takes the yes path or the no path.',
    note: 'Chapter 5, Logic. Go inside the button: the click runs If, which has three dots on its right. Only one of "yes" and "no" runs, then "done" runs either way.',
  });
  kit.card(p, {
    title: 'If: do one thing when yes, another when no.',
    for: 'a click that should do different things.',
    in: 'an event (the click) and a value to look at (the checkbox).',
    out: 'three events: yes, no, and done (after either one).',
    when: 'the actions differ. To only pick a text, Choose (05.02) is smaller.',
  });
  kit.part(p, { id: 'agree', type: 'checkbox', text: 'I have read the rules', value: false, remember: false, note: 'The value that If looks at: ticked is yes, empty is no.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Continue', style: 'primary', note: 'Go inside: clicked runs If. Its yes and no dots each go to their own Put into a part.', x: 13, y: 0, w: 6 });
  kit.part(p, { id: 'says', type: 'label', text: 'Tick the box or leave it empty, then press Continue.', look: BIG, note: 'Shows which path the click took.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Shows the line written from the done dot, after either path.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'agree', note: 'The checkbox: yes when ticked.' }, 40, 220);
    const check = add('if', { op: 'yes', note: 'Looks at the checkbox. Yes goes on along "yes", no along "no".' }, 320, 80);
    const thanks = add('set', { target: 'says', value: 'Yes path: thanks, going on.', note: 'Runs only on the yes path.' }, 580, 80);
    const first = add('set', { target: 'says', value: 'No path: please tick the box first.', note: 'Runs only on the no path.' }, 580, 220);
    const after = add('status', { text: 'If is done. The box was ', note: 'Runs after either path, from the done dot.' }, 580, 360);
    // Events first, then values.
    wire([SELF, 'clicked'], [check, 'run']);
    wire([check, 'yes'], [thanks, 'run']);
    wire([check, 'no'], [first, 'run']);
    wire([check, 'done'], [after, 'run']);
    wire([box, 'value'], [check, 'left']);
    wire([box, 'value'], [after, 'text'], { at: 'If is done. The box was '.length });
  });
  finish(p, OUT);
}

// 05.04 Compare with "contains" on a typed text
{
  const p = kit.page({
    file: 'factory-05-04-compare-contains',
    title: '05.04 · Compare with "contains"',
    chapter: 5,
    group: GROUP,
    description: 'Type a message, and the label says if it has the word "urgent" in it.',
    note: 'Chapter 5, Logic. Compare can also look inside a text, and capitals do not matter: URGENT and urgent both count. Go inside the verdict label: the word to look for is pinned, so you can change it from the outside too.',
  });
  kit.card(p, {
    title: 'Compare with "contains": does this text have that word?',
    for: 'checking if a text has a piece in it.',
    in: 'a text (a) and the piece to look for (b). Capitals do not matter.',
    out: 'yes or no. Here Choose turns it into "Marked urgent" or "Not urgent".',
    when: 'you look for a fixed word. To pull a piece out, use Match (06.03).',
  });
  kit.part(p, { id: 'message', type: 'textbox', value: 'Please fix the printer today, it is URGENT', placeholder: 'a message', remember: false, note: 'The text that Compare looks into. Take the word out and watch the verdict.', x: 0, y: 0, w: 22 });
  kit.part(p, { id: 'verdict', type: 'label', look: BIG, note: 'Go inside: Compare (contains) goes into Choose, and Choose into this text.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'verdict', ({ add, wire, pin, SELF }) => {
    const box = add('ref', { target: 'message', note: 'The message typed in the box.' }, 40, 80);
    const has = add('compare', { op: 'contains', b: 'urgent', note: 'Does the message have "urgent" in it? Gives yes or no.' }, 320, 80);
    const pick = add('choose', { then: 'Marked urgent', else: 'Not urgent', note: 'Turns the yes or no into words a person can read.' }, 580, 80);
    wire([box, 'value'], [has, 'a']);
    wire([has, 'value'], [pick, 'if']);
    wire([pick, 'value'], [SELF, 'text']);
    pin(has, 'b', 'Word to look for');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'verdict', { message: 'Please fix the printer today, it is URGENT' }, 'Marked urgent');
  finish.shows(saved, 'verdict', { message: 'Please fix the printer today' }, 'Not urgent');
}
