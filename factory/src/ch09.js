// Chapter 09, "Doing things": seven small presets, one action component each, made with kit.js and checked.
//   node factory/src/ch09.js [out folder, default: factory/]
// Re-runnable: each run writes the same files again.
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { verify } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 09 · Doing things';
const STATUS = { id: 'status', type: 'status', text: 'Nothing has run yet.', w: 30, h: 3 };
const made = [];
const done = (p) => made.push(verify(kit.save(p, OUT).file));

// 09.01 Open a link.
{
  const WIKI = 'https://en.wikipedia.org/wiki/';
  const p = kit.page({
    file: 'factory-09-01-open-a-link',
    title: '09.01 · Open a link',
    group: GROUP,
    description: 'Type the name of a thing and press Open: its Wikipedia article opens in a new tab.',
    note: 'Chapter 9, Doing things. Go inside the button. Its "clicked" dot runs Open a link. The Address is typed up to "/wiki/", and a wire from the text box fills the gap after it. Nothing is called here: the browser just opens the address.',
  });
  kit.card(p, {
    title: 'Open a link: send the person to an address.',
    for: 'opening a web page or a mail address in a new tab.',
    in: 'an address. Here: a typed start, then the word from the box.',
    out: 'nothing to wire on. A new tab opens, and "done" fires.',
    when: 'the next thing to do is on another page, not when you only need its data (call it, chapter 7).',
  });
  kit.part(p, { id: 'thing', type: 'textbox', value: 'Banana', placeholder: 'A thing, like Banana', remember: false, note: 'The word that ends the address. Go inside the button to see where it goes.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'go', type: 'button', text: 'Open', style: 'primary', note: 'Go inside: "clicked" runs Open a link.', x: 17, y: 0, w: 6 });
  kit.part(p, { ...STATUS, note: 'Says that a link was opened, or why it could not be.', x: 0, y: 2 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'thing', note: 'The text box "thing". Its value dot gives the typed word.' }, 40, 240);
    const open = add('open', { url: WIKI, note: 'Opens the Wikipedia article named by the word, in a new tab.' }, 320, 80);
    wire([SELF, 'clicked'], [open, 'run']);
    wire([box, 'value'], [open, 'url'], { at: WIKI.length });
  });
  done(p);
}

// 09.02 Copy.
{
  const p = kit.page({
    file: 'factory-09-02-copy',
    title: '09.02 · Copy',
    group: GROUP,
    description: 'Press Copy: the text in the box goes to the clipboard, ready to paste anywhere.',
    note: 'Chapter 9, Doing things. Go inside the button. Its "clicked" dot runs Copy, and Copy takes its Value from the text box through a wire. The status bar then says how many characters were copied. Paste into the second box to check.',
  });
  kit.card(p, {
    title: 'Copy: put a value on the clipboard.',
    for: 'handing a value to another program by paste.',
    in: 'a value. Here: the text box\'s value, by a wire.',
    out: 'nothing to wire on. The clipboard holds the text.',
    when: 'the person will paste it elsewhere, not when another part of this page needs it (wire it there).',
  });
  kit.part(p, { id: 'text', type: 'textbox', value: 'mira@example.com', placeholder: 'A text to copy', remember: false, note: 'What gets copied. Change it and press Copy again.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'copy', type: 'button', text: 'Copy', style: 'primary', note: 'Go inside: "clicked" runs Copy, with the box\'s value wired in.', x: 17, y: 0, w: 6 });
  kit.part(p, { id: 'try', type: 'textbox', placeholder: 'Paste here to check', remember: false, note: 'A place to paste, to see what was copied. Nothing is wired to it.', x: 0, y: 2, w: 16 });
  kit.part(p, { ...STATUS, note: 'Says how many characters were copied, after each press.', x: 0, y: 4 });
  kit.inside(p, 'copy', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'text', note: 'The text box "text". Its value dot gives what to copy.' }, 40, 240);
    const copy = add('copy', { note: 'Copies the wired value to the clipboard.' }, 320, 80);
    wire([SELF, 'clicked'], [copy, 'run']);
    wire([box, 'value'], [copy, 'value']);
  });
  done(p);
}

// 09.03 Download a file.
{
  const p = kit.page({
    file: 'factory-09-03-download-a-file',
    title: '09.03 · Download a file',
    group: GROUP,
    description: 'Press Save: the text in the box is saved as a file named shopping.txt.',
    note: 'Chapter 9, Doing things. Go inside the button. Download takes its Value from the text box, a File name, and a Format (Text here; CSV and JSON are for lists). The File name is pinned: select the button to change it from outside.',
  });
  kit.card(p, {
    title: 'Download a file: save a value on the computer.',
    for: 'keeping what the page shows as a file.',
    in: 'a value, a file name and a format (Text, CSV or JSON).',
    out: 'nothing to wire on. A file lands in the downloads folder.',
    when: 'the result should outlive the page, not when a paste is enough (see 09.02).',
  });
  kit.part(p, { id: 'list', type: 'textbox', value: 'bananas, oats, milk', placeholder: 'A short list', remember: false, note: 'The text that becomes the file\'s content.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'save', type: 'button', text: 'Save', style: 'primary', note: 'Go inside: "clicked" runs Download. The pin "File name" shows outside.', x: 17, y: 0, w: 6 });
  kit.part(p, { ...STATUS, note: 'Says that a file was saved, or why it could not be.', x: 0, y: 2 });
  kit.inside(p, 'save', ({ add, wire, pin, SELF }) => {
    const box = add('ref', { target: 'list', note: 'The text box "list". Its value dot gives the text to save.' }, 40, 240);
    const save = add('download', { name: 'shopping.txt', format: 'text', note: 'Saves the wired text as the file shopping.txt.' }, 320, 80);
    wire([SELF, 'clicked'], [save, 'run']);
    wire([box, 'value'], [save, 'value']);
    pin(save, 'name', 'File name');
  });
  done(p);
}

// 09.04 Notify.
{
  const p = kit.page({
    file: 'factory-09-04-notify',
    title: '09.04 · Notify',
    group: GROUP,
    description: 'Press Tell me: a desktop notification shows the words from the box.',
    note: 'Chapter 9, Doing things. Go inside the button. Notify has a Text (wired from the text box) and a Title (typed, under more options). The first time, the browser may ask if this page may show notifications.',
  });
  kit.card(p, {
    title: 'Notify: a message outside the page.',
    for: 'telling the person something while they look at another tab.',
    in: 'a text, and a title if you want one.',
    out: 'nothing to wire on. A desktop notification shows.',
    when: 'something finished or needs a look, not when the person is already watching (use a label or a status line).',
  });
  kit.part(p, { id: 'words', type: 'textbox', value: 'The tea is ready.', placeholder: 'What to say', remember: false, note: 'The words the notification shows.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'tell', type: 'button', text: 'Tell me', style: 'primary', note: 'Go inside: "clicked" runs Notify, with the words wired in.', x: 17, y: 0, w: 6 });
  kit.part(p, { ...STATUS, note: 'Says that a notification was sent, or why it could not be.', x: 0, y: 2 });
  kit.inside(p, 'tell', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'words', note: 'The text box "words". Its value dot gives the message.' }, 40, 240);
    const tell = add('notify', { title: 'Banana Studio', note: 'Shows a desktop notification with the wired words under the title "Banana Studio".' }, 320, 80);
    wire([SELF, 'clicked'], [tell, 'run']);
    wire([box, 'value'], [tell, 'text']);
  });
  done(p);
}

require('./ch09b')({ kit, done, GROUP, STATUS });

for (const m of made) console.log(`${m.name}: ${m.parts} parts, ${m.nodes} inside. ${m.check}`);
console.log(`chapter 09: ${made.length} presets made and checked.`);
