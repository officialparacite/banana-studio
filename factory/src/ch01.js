// ch01.js: makes the eight presets of chapter 01, "Parts and looks" (the outside only: no inside, no steps).
//   node factory/src/ch01.js [out folder, default: factory/]
// Re-runnable: it writes the same files each time, then checks every file it wrote (verify.js) and fails loudly.
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { verifyAll } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 01 · Parts and looks';
const GRAY = { color: '#64748b' };
// A public picture: the thumbnail the Wikipedia summary of "Banana" gives (tried live by ../../try.js).
const PICTURE = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Bananavarieties.jpg/330px-Bananavarieties.jpg';

const presets = [];
const preset = (file, title, description, note, card, build) => presets.push(() => {
  const p = kit.page({ file: `factory-01-${file}`, title: `01.${file.slice(0, 2)} · ${title}`, chapter: 1, group: GROUP, description, note });
  kit.card(p, card);
  build(p, (c) => kit.part(p, c));
  return kit.save(p, OUT);
});

preset('01-labels-and-badges', 'Labels and badges',
  'Labels show text on one line or several, and badges are small pills for a state or a count.',
  'Chapter 1, Parts and looks. Nothing here does anything: it is only the outside. Click each part in Design and look at its Text, and at a badge\'s Tone. A label taller than one row wraps its text.',
  { title: 'Labels and badges: words on the page.',
    for: 'showing text: a heading, a few lines, a small state.',
    in: 'the Text you type. A badge also takes a Tone, its color.',
    out: 'the same text, as the part\'s value for other parts to read.',
    when: 'people only read it. For typing, use a text box.' },
  (p, part) => {
    part({ id: 'heading', type: 'label', text: 'Ticket 42: the printer on floor 2 is out of paper', note: 'A label on one row: a heading.', x: 0, y: 0, w: 30 });
    part({ id: 'lines', type: 'label', text: 'Opened by Maya Chen.\nSeen by the help desk.\nA new box of paper is on its way.', note: 'A label three rows tall. Each new line in its Text starts a new row, and long lines wrap.', x: 0, y: 1, w: 30, h: 3 });
    part({ id: 'tagPlain', type: 'badge', text: 'Printer', tone: 'neutral', note: 'Tone neutral: gray, for a plain tag.', x: 0, y: 5, w: 5 });
    part({ id: 'tagBlue', type: 'badge', text: '3 replies', tone: 'blue', note: 'Tone blue: for a count or a fact.', x: 6, y: 5, w: 5 });
    part({ id: 'tagGreen', type: 'badge', text: 'Open', tone: 'green', note: 'Tone green: for a good state.', x: 12, y: 5, w: 5 });
    part({ id: 'tagYellow', type: 'badge', text: 'Waiting', tone: 'yellow', note: 'Tone yellow: for something to keep an eye on.', x: 18, y: 5, w: 5 });
    part({ id: 'tagRed', type: 'badge', text: 'Late', tone: 'red', note: 'Tone red: for something wrong.', x: 24, y: 5, w: 5 });
  });

preset('02-text-boxes', 'Text boxes',
  'Four text boxes (plain, with a starting text, with several lines, a password) and a label that shows what two of them hold.',
  'Chapter 1, Parts and looks. Press Run and type in the first two boxes: the label under them follows as you type, because its Text names the boxes in double braces. Remember is off here, so the boxes start the same each time.',
  { title: 'Text boxes: where people type.',
    for: 'taking a word, a number, a few lines or a password.',
    in: 'what the person types. You set the gray hint and a starting text.',
    out: 'the text, as the box\'s value. A label can show it as it changes.',
    when: 'the answer is free text. For a fixed set of choices, use a dropdown.' },
  (p, part) => {
    part({ id: 'name', type: 'textbox', placeholder: 'Your first name', remember: false, note: 'A plain box. The gray words are its Placeholder: a hint that goes away when you type.', x: 0, y: 0, w: 14 });
    part({ id: 'city', type: 'textbox', value: 'Lisbon', placeholder: 'Your city', remember: false, note: 'A box with a starting text (its Value).', x: 15, y: 0, w: 15 });
    part({ id: 'hello', type: 'label', text: 'Hello, {{name | default(\'you\')}}, from {{city}}.', note: 'Follows the two boxes above: its Text names them in double braces.', x: 0, y: 2, w: 30 });
    part({ id: 'about', type: 'textbox', multiline: true, placeholder: 'A few lines about the trip', remember: false, note: 'Several lines is ticked, and the box is three rows tall.', x: 0, y: 4, w: 30, h: 3 });
    part({ id: 'secret', type: 'textbox', password: true, placeholder: 'A password (shown as dots)', note: 'Password is ticked: what you type shows as dots, and it is never remembered.', x: 0, y: 8, w: 14 });
  });

preset('03-dropdown-checkbox-date', 'Dropdown, checkbox, date',
  'Three ways to choose (one of a list, yes or no, a day) and a label that shows the choices.',
  'Chapter 1, Parts and looks. Press Run and change each part: the label at the bottom follows. The second dropdown shows one text and gives another: look at its Options.',
  { title: 'Dropdown, checkbox, date: choosing instead of typing.',
    for: 'answers from a fixed set: one of a list, yes or no, a day.',
    in: 'a click. You set the options and the starting choice.',
    out: 'the chosen text, true or false, or a day like 2026-01-31.',
    when: 'only some answers are right. For free text, use a text box.' },
  (p, part) => {
    part({ id: 'drink', type: 'dropdown', options: ['Tea', 'Coffee', 'Water'], value: 'Tea', remember: false, note: 'A dropdown with three plain options. Its value is the chosen text.', x: 0, y: 0, w: 9 });
    part({ id: 'size', type: 'dropdown', options: [{ label: 'Small cup', value: 'S' }, { label: 'Large cup', value: 'L' }], value: 'S', remember: false, note: 'Each option has a label (shown) and a value (given): "Small cup" gives S.', x: 10, y: 0, w: 9 });
    part({ id: 'sugar', type: 'checkbox', text: 'With sugar', value: false, remember: false, note: 'A checkbox. Its value is true when ticked, false when not.', x: 20, y: 0, w: 10 });
    part({ id: 'day', type: 'date', value: '{{today}}', remember: false, note: 'A date picker that starts on today. Its value looks like 2026-01-31.', x: 0, y: 2, w: 9 });
    part({ id: 'order', type: 'label', text: '{{drink}}, size {{size}}, {{sugar ? \'with sugar\' : \'no sugar\'}}, for {{day}}', note: 'Follows the four parts above, so you can see the value each one gives.', x: 0, y: 4, w: 30 });
  });

preset('04-buttons-and-links', 'Buttons and links',
  'Three buttons (main, plain, with a keyboard shortcut) and two links (a site in a new tab, a mail address).',
  'Chapter 1, Parts and looks. The buttons do nothing yet: a button only sends "clicked", and chapter 2 shows how to wire that inside. The links work as they are: press Run and click one.',
  { title: 'Buttons and links: things to click.',
    for: 'starting something (a button) or going somewhere (a link).',
    in: 'a click, or the button\'s shortcut key.',
    out: 'a button gives "clicked". A link opens its address.',
    when: 'a click should do work: a button. Only open a page: a link.' },
  (p, part) => {
    part({ id: 'save', type: 'button', text: 'Save', style: 'primary', note: 'The main button: Style is primary, so it is filled. Keep one per page.', x: 0, y: 0, w: 6 });
    part({ id: 'cancel', type: 'button', text: 'Cancel', note: 'A plain button, for everything that is not the main thing.', x: 7, y: 0, w: 6 });
    part({ id: 'refresh', type: 'button', text: 'Refresh (Alt+R)', key: 'Alt+R', note: 'A button with a Shortcut: pressing Alt+R is the same as a click.', x: 14, y: 0, w: 9 });
    part({ id: 'site', type: 'link', text: 'Open example.com in a new tab', url: 'https://example.com/', note: 'A link to a web address. New tab is on, as it is unless you turn it off.', x: 0, y: 2, w: 14 });
    part({ id: 'mail', type: 'link', text: 'Write to the help desk', url: 'mailto:help@example.com', newTab: false, note: 'A link to a mail address: it opens your mail program. New tab is off.', x: 15, y: 2, w: 15 });
  });

module.exports = { presets, preset, OUT, GRAY, PICTURE };
if (require.main === module) {
  require('./ch01b');
  for (const make of presets) console.log(`wrote ${path.basename(make().file)}`);
  for (const line of verifyAll(OUT, 'factory-01-', { inside: false })) console.log(line);
  console.log(`chapter 01: ${presets.length} presets written and checked.`);
}
