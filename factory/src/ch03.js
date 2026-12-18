// Chapter 03, "Values and wires": five small presets, made with kit.js and checked.
//   node factory/src/ch03.js [out folder, default: factory/]
// Re-runnable: each run writes the same five files again.
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { verify } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 03 · Values and wires';
const STATUS = { id: 'status', type: 'status', text: 'Nothing has run yet.', w: 30, h: 3 };
const made = [];
const done = (p) => made.push(verify(kit.save(p, OUT).file));

// 03.01 A text box's value, wired into a label.
{
  const p = kit.page({
    file: 'factory-03-01-a-value-into-a-label',
    title: '03.01 · A value into a label',
    group: GROUP,
    description: 'Type a word and press Enter: a wire carries the text box\'s value into a label.',
    note: 'Chapter 3, Values and wires. Go inside the text box. Its "value" dot is wired to the Value of Put into a part, and its "enter" dot runs that component. Nothing is called on the internet here: the value comes from the page itself.',
  });
  kit.card(p, {
    title: 'A value into a label: a wire carries what you typed.',
    for: 'showing what one part holds in another part.',
    in: 'the text box\'s value, taken from its "value" dot.',
    out: 'the same text, put into the label when you press Enter.',
    when: 'a part should hand its value on. To follow every key, see 03.03.',
  });
  kit.part(p, { id: 'word', type: 'textbox', placeholder: 'Type a word, then press Enter', remember: false, note: 'Type here and press Enter. Go inside: its value is wired into Put into a part.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'shown', type: 'label', text: 'Your word shows up here.', look: { size: 18, bold: true }, note: 'Gets the text box\'s value each time Enter is pressed.', x: 0, y: 2, w: 30 });
  kit.part(p, { ...STATUS, note: 'Lists what ran and any error.', x: 0, y: 4 });
  kit.inside(p, 'word', ({ add, wire, SELF }) => {
    const put = add('set', { target: 'shown', note: 'Puts the wired value into the label below the box.' }, 320, 80);
    wire([SELF, 'enter'], [put, 'run']);
    wire([SELF, 'value'], [put, 'value']);
  });
  done(p);
}

// 03.02 A gap in a text, filled by a wire.
{
  const p = kit.page({
    file: 'factory-03-02-a-gap-in-a-text',
    title: '03.02 · A gap in a text',
    group: GROUP,
    description: 'A typed text with a gap in it: "Hello, ___!". A wire fills the gap with the name you type.',
    note: 'Chapter 3, Values and wires. Go inside the text box and look at the Value of Put into a part: typed words, with a gap between "Hello, " and "!". The wire from the "value" dot ends in that gap. Type a name, press Enter, and the gap is filled.',
  });
  kit.card(p, {
    title: 'A gap in a text: typed words around a wired value.',
    for: 'a sentence that is the same each time, except for one value.',
    in: 'a name, wired into the gap of "Hello, ___!".',
    out: 'the whole sentence with the name in its place.',
    when: 'a value needs words around it. For the bare value, see 03.01.',
  });
  kit.part(p, { id: 'name', type: 'textbox', placeholder: 'Type a name, then press Enter', remember: false, note: 'Type a name and press Enter. Go inside: its value fills the gap in the greeting.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'greeting', type: 'label', text: 'Hello, ___!', look: { size: 18, bold: true }, note: 'Shows the greeting once the gap is filled.', x: 0, y: 2, w: 30 });
  kit.part(p, { ...STATUS, note: 'Lists what ran and any error.', x: 0, y: 4 });
  kit.inside(p, 'name', ({ add, wire, SELF }) => {
    const text = 'Hello, !';
    const put = add('set', { target: 'greeting', value: text, note: 'Puts "Hello, ___!" into the label. The wire fills the gap with the name.' }, 320, 80);
    wire([SELF, 'enter'], [put, 'run']);
    wire([SELF, 'value'], [put, 'value'], { at: 'Hello, '.length });
  });
  done(p);
}

// 03.03 Another part, brought inside as a reference.
{
  const p = kit.page({
    file: 'factory-03-03-another-part-inside',
    title: '03.03 · Another part inside',
    group: GROUP,
    description: 'A label that follows a text box as you type: the text box is brought inside the label.',
    note: 'Chapter 3, Values and wires. Go inside the label. The component "A part of the page" stands for the text box, and its "value" dot is wired to the label\'s own Text. No event is wired, so the label follows every key you type.',
  });
  kit.card(p, {
    title: 'Another part inside: reach a value that lives elsewhere.',
    for: 'using the value of a part other than the one you are inside.',
    in: 'the text box, brought in with "A part of the page".',
    out: 'its value, live. Here it becomes the label\'s own text.',
    when: 'the value you need belongs to another part, not to this one.',
  });
  kit.part(p, { id: 'name', type: 'textbox', value: 'Mira', placeholder: 'Type a name', remember: false, note: 'Type here. The label below follows it, with no Enter and no button.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'echo', type: 'label', text: '', look: { size: 18, bold: true }, note: 'Go inside: the text box is brought in, and its value is wired to this label\'s Text.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'echo', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'name', note: 'Stands for the text box "name". Its value dot gives what is typed there.' }, 40, 80);
    wire([box, 'value'], [SELF, 'text']);
  });
  done(p);
}

// 03.04 One output, two inputs.
{
  const p = kit.page({
    file: 'factory-03-04-one-output-two-inputs',
    title: '03.04 · One output, two inputs',
    group: GROUP,
    description: 'One value, used twice: the typed name goes into a label and into a status line.',
    note: 'Chapter 3, Values and wires. Go inside the button. Two wires leave the same "value" dot: one ends in the gap of the greeting, the other in the gap of the status line. Press Greet and both show the name.',
  });
  kit.card(p, {
    title: 'One output, two inputs: draw a second wire from the same dot.',
    for: 'using one value in more than one place.',
    in: 'the name from the text box, taken once.',
    out: 'the name in the greeting and in the status line.',
    when: 'two components need the same value. A dot can feed many wires.',
  });
  kit.part(p, { id: 'name', type: 'textbox', value: 'Mira', placeholder: 'Type a name', remember: false, note: 'The name both wires carry.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'greet', type: 'button', text: 'Greet', style: 'primary', note: 'Go inside: one value dot, two wires.', x: 17, y: 0, w: 6 });
  kit.part(p, { id: 'greeting', type: 'label', text: 'Press Greet.', look: { size: 18, bold: true }, note: 'Gets "Hello, ___!" with the name in the gap.', x: 0, y: 2, w: 30 });
  kit.part(p, { ...STATUS, note: 'Shows the status line that got the same name.', x: 0, y: 4 });
  kit.inside(p, 'greet', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'name', note: 'The text box "name". Two wires start at its value dot.' }, 40, 240);
    const put = add('set', { target: 'greeting', value: 'Hello, !', note: 'First input: the name fills the gap in the greeting.' }, 320, 80);
    const say = add('status', { text: 'Greeted .', note: 'Second input: the same name fills the gap in this status line.' }, 600, 80);
    wire([SELF, 'clicked'], [put, 'run']);
    wire([put, 'done'], [say, 'run']);
    wire([box, 'value'], [put, 'value'], { at: 'Hello, '.length });
    wire([box, 'value'], [say, 'text'], { at: 'Greeted '.length });
  });
  done(p);
}

// 03.05 A pinned value, changed from outside.
{
  const p = kit.page({
    file: 'factory-03-05-a-pinned-value',
    title: '03.05 · A pinned value',
    group: GROUP,
    description: 'A value inside a button is pinned, so you can change it from outside without going in.',
    note: 'Chapter 3, Values and wires. Select the button (don\'t go inside): the panel shows a field named "What to say". That is the Value of the component inside, pinned. Change it, press Run, then press the button.',
  });
  kit.card(p, {
    title: 'A pinned value: change it without going inside.',
    for: 'a value inside a part that you change often.',
    in: 'words typed into the pin "What to say", in the panel outside.',
    out: 'the button puts those words into the label.',
    when: 'you tweak one field a lot. Leave the rest inside, out of the way.',
  });
  kit.part(p, { id: 'say', type: 'button', text: 'Say it', style: 'primary', note: 'Select it: the pin "What to say" shows outside. Go inside to see the pinned field.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'said', type: 'label', text: 'Press Say it.', look: { size: 18, bold: true }, note: 'Gets the pinned words when the button is pressed.', x: 0, y: 2, w: 30 });
  kit.part(p, { ...STATUS, note: 'Lists what ran and any error.', x: 0, y: 4 });
  kit.inside(p, 'say', ({ add, wire, pin, SELF }) => {
    const put = add('set', { target: 'said', value: 'Good morning!', note: 'Puts its Value into the label. The Value is pinned as "What to say".' }, 320, 80);
    wire([SELF, 'clicked'], [put, 'run']);
    pin(put, 'value', 'What to say');
  });
  done(p);
}

for (const m of made) console.log(`${m.name}: ${m.parts} parts, ${m.nodes} inside. ${m.check}`);
console.log(`chapter 03: ${made.length} presets made and checked.`);
