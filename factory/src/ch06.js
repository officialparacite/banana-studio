// Chapter 06, Text: four presets. Run again any time:
//   node factory/src/ch06.js [out folder, default: factory/]
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { finish } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 06 · Text';
const BIG = { size: 18, bold: true };

// 06.01 Join text
{
  const p = kit.page({
    file: 'factory-06-01-join-text',
    title: '06.01 · Join text',
    chapter: 6,
    group: GROUP,
    description: 'Two boxes and some typed words become one sentence.',
    note: 'Chapter 6, Text. Type in either box and the sentence follows. Go inside the hello label: Join text holds typed words with two holes, and each box is wired into one hole.',
  });
  kit.card(p, {
    title: 'Join text: typed words with values in between.',
    for: 'making one text out of words and values.',
    in: 'typed words, and any number of values wired into holes.',
    out: 'one text. Here "Hello Mina, welcome to Lisbon."',
    when: 'a value needs words around it. A wire alone fills the whole text.',
  });
  kit.part(p, { id: 'first', type: 'textbox', value: 'Mina', placeholder: 'a first name', remember: false, note: 'A made-up first name. It fills the first hole.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'town', type: 'textbox', value: 'Lisbon', placeholder: 'a town', remember: false, note: 'A town. It fills the second hole.', x: 9, y: 0, w: 8 });
  kit.part(p, { id: 'hello', type: 'label', look: BIG, note: 'Go inside: Join text is wired into this text.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'hello', ({ add, wire, pin, SELF }) => {
    const words = 'Hello , welcome to .';
    const name = add('ref', { target: 'first', note: 'The name typed in the first box.' }, 40, 80);
    const place = add('ref', { target: 'town', note: 'The town typed in the second box.' }, 40, 220);
    const sentence = add('join', { text: words, note: 'Typed words with two holes: one for the name, one for the town.' }, 320, 80);
    // The later hole first, so the earlier place in the text stays where it is.
    wire([place, 'value'], [sentence, 'text'], { at: 'Hello , welcome to '.length });
    wire([name, 'value'], [sentence, 'text'], { at: 'Hello '.length });
    wire([sentence, 'value'], [SELF, 'text']);
    pin(sentence, 'text', 'Sentence');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'hello', { first: 'Mina', town: 'Lisbon' }, 'Hello Mina, welcome to Lisbon.');
  finish.shows(saved, 'hello', { first: '7', town: '11' }, 'Hello 7, welcome to 11.');
}

// 06.02 Replace
{
  const p = kit.page({
    file: 'factory-06-02-replace',
    title: '06.02 · Replace',
    chapter: 6,
    group: GROUP,
    description: 'A title with spaces becomes a file name with dashes.',
    note: 'Chapter 6, Text. Replace swaps every space, not only the first. Go inside the label: Find and Put are pinned, so you can try other swaps from the outside.',
  });
  kit.card(p, {
    title: 'Replace: swap every piece of a text for another.',
    for: 'changing a piece of a text wherever it shows up.',
    in: 'a text, the piece to find, and what to put there.',
    out: 'the text with every find swapped. Here "Trip-notes-for-May".',
    when: 'the piece is always the same. For a pattern, use Match (06.03).',
  });
  kit.part(p, { id: 'heading', type: 'textbox', value: 'Trip notes for May', placeholder: 'a title', remember: false, note: 'The text that Replace works on.', x: 0, y: 0, w: 14 });
  kit.part(p, { id: 'fileName', type: 'label', look: BIG, note: 'Go inside: Replace is wired into this text.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'fileName', ({ add, wire, pin, SELF }) => {
    const box = add('ref', { target: 'heading', note: 'The title typed in the box.' }, 40, 80);
    const swap = add('replace', { find: ' ', with: '-', note: 'Puts a dash where each space was.' }, 320, 80);
    wire([box, 'value'], [swap, 'text']);
    wire([swap, 'value'], [SELF, 'text']);
    pin(swap, 'find', 'Find');
    pin(swap, 'with', 'Put');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'fileName', { heading: 'Trip notes for May' }, 'Trip-notes-for-May');
}

// 06.03 Match with a regular expression
{
  const p = kit.page({
    file: 'factory-06-03-match-a-number',
    title: '06.03 · Match pulls a number out of a text',
    chapter: 6,
    group: GROUP,
    description: 'From "Order #1234 is on its way", Match gives 1234.',
    note: 'Chapter 6, Text. The pattern \\d+ means "one or more digits": change the text and the number follows. Take the digits out and the label is empty, because nothing found gives an empty text.',
  });
  kit.card(p, {
    title: 'Match: pull a piece out of a text with a pattern.',
    for: 'getting one piece out of a longer text.',
    in: 'a text and a pattern (a regular expression). Here \\d+, for digits.',
    out: 'the first piece the pattern finds. Here 1234. Nothing found: empty.',
    when: 'you know the shape, not the exact words. For a fixed word: Replace.',
  });
  kit.part(p, { id: 'line', type: 'textbox', value: 'Order #1234 is on its way', placeholder: 'a line with a number in it', remember: false, note: 'The text that Match looks through.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'numberLabel', type: 'label', text: 'Order number:', note: 'Says what the next label shows.', x: 0, y: 2, w: 7 });
  kit.part(p, { id: 'number', type: 'label', look: BIG, note: 'Go inside: Match is wired into this text.', x: 7, y: 2, w: 10 });
  kit.inside(p, 'number', ({ add, wire, pin, SELF }) => {
    const box = add('ref', { target: 'line', note: 'The line typed in the box.' }, 40, 80);
    const digits = add('match', { pattern: '\\d+', note: 'Finds the first run of digits: the order number.' }, 320, 80);
    wire([box, 'value'], [digits, 'text']);
    wire([digits, 'value'], [SELF, 'text']);
    pin(digits, 'pattern', 'Pattern');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'number', { line: 'Order #1234 is on its way' }, '1234');
  finish.shows(saved, 'number', { line: 'No order yet' }, '');
}

// 06.04 Format a date
{
  const p = kit.page({
    file: 'factory-06-04-format-a-date',
    title: '06.04 · Format a date',
    chapter: 6,
    group: GROUP,
    description: 'Pick a day, and the label shows it the way people write it.',
    note: 'Chapter 6, Text. A date picker gives a text like 2026-01-31, and Format a date turns it into 31 Jan 2026. Go inside the label and change the pinned format: try DD/MM/YYYY or MMM YYYY.',
  });
  kit.card(p, {
    title: 'Format a date: show a day the way you write it.',
    for: 'showing a date or a time in your own form.',
    in: 'a date (2026-01-31) and a format made of YYYY, MMM, MM, DD, HH, mm.',
    out: 'a text. Here "31 Jan 2026".',
    when: 'a date is shown to a person. Keep the raw date for sums and calls.',
  });
  kit.part(p, { id: 'day', type: 'date', value: '2026-01-31', remember: false, note: 'The day to show. Its value is a text like 2026-01-31.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'pretty', type: 'label', look: BIG, note: 'Go inside: Format a date is wired into this text.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'pretty', ({ add, wire, pin, SELF }) => {
    const picked = add('ref', { target: 'day', note: 'The day chosen in the date picker.' }, 40, 80);
    const shown = add('date', { format: 'DD MMM YYYY', note: 'Writes the day as day, short month, year.' }, 320, 80);
    wire([picked, 'value'], [shown, 'value']);
    wire([shown, 'value'], [SELF, 'text']);
    pin(shown, 'format', 'Format');
  });
  const saved = finish(p, OUT);
  finish.shows(saved, 'pretty', { day: '2026-01-31' }, '31 Jan 2026');
  finish.shows(saved, 'pretty', { day: '2026-12-01' }, '01 Dec 2026');
}
