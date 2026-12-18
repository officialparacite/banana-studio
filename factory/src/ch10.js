// Chapter 10, Script: three presets. Run again any time:
//   node factory/src/ch10.js [out folder, default: factory/]
// The JavaScript of each Script is a real function in ch10-code.js (try.js runs the same code live).
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { finish } = require('./verify');
const code = require('./ch10-code');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 10 · Script';
const BIG = { size: 18, bold: true };

// The compiled Script step of a button, and a check that it holds this function's lines.
function scriptOf(saved, buttonId, fn) {
  const step = saved.components.find((c) => c.id === buttonId).onClick.find((s) => s.do === 'code');
  if (!step || step.code !== code.body(fn)) throw new Error(`${saved.title}: the Script of "${buttonId}" does not hold ${fn.name}.`);
  return step;
}
async function gives(fn, input, want) {
  const got = await fn(input);
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${fn.name}(${JSON.stringify(input)}) gives ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}.`);
  console.log(`    ${fn.name}(${JSON.stringify(input)}) gives ${JSON.stringify(got)}`);
}

(async () => {
  // 10.01 A Script changes its input and gives a result
  {
    const p = kit.page({
      file: 'factory-10-01-script-input-and-result',
      title: '10.01 · A Script changes its input',
      chapter: 10,
      group: GROUP,
      description: 'Type words with commas, press the button, and a Script gives them back sorted.',
      note: 'Chapter 10, Script. Go inside the button: the box is wired into "Give it" of the Script, and the code reads it as input. What the code returns is the result, and its fields sorted and count are wired on like the fields of a call.',
    });
    kit.card(p, {
      title: 'Script: your own JavaScript, with an input and a result.',
      for: 'a few lines of your own JavaScript in the middle of the wires.',
      in: 'one value, wired into "Give it". The code reads it as input.',
      out: 'what the code returns: the result. Here it has sorted and count.',
      when: 'no component does the job, like sorting. See 10.03 for when not.',
    });
    kit.part(p, { id: 'fruits', type: 'textbox', value: 'pear, apple, fig, cherry', placeholder: 'words with commas between', remember: false, note: 'The words that go into the Script.', x: 0, y: 0, w: 16 });
    kit.part(p, { id: 'sort', type: 'button', text: 'Sort them', style: 'primary', note: 'Go inside: clicked runs the Script, then Put into a part, then a status line.', x: 17, y: 0, w: 6 });
    kit.part(p, { id: 'sorted', type: 'label', text: 'Press Sort them.', look: BIG, note: 'The sorted words, put here from the result of the Script.', x: 0, y: 2, w: 30 });
    kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Says how many words the Script counted, or what went wrong in the code.', x: 0, y: 4, w: 30, h: 3 });
    kit.inside(p, 'sort', ({ add, wire, SELF }) => {
      const box = add('ref', { target: 'fruits', note: 'The words typed in the box.' }, 40, 220);
      const script = add('code', { code: code.body(code.sortWords), as: 'fruitList', note: 'Cuts the text at the commas, sorts the words and counts them.' }, 320, 80);
      const put = add('set', { target: 'sorted', value: 'Sorted: ', note: 'The field "sorted" of the result, into the label.' }, 580, 80);
      const say = add('status', { text: 'The Script sorted  words.', note: 'The field "count" of the result, in a status line.' }, 840, 80);
      // Events first, then values.
      wire([SELF, 'clicked'], [script, 'run']);
      wire([script, 'done'], [put, 'run']);
      wire([put, 'done'], [say, 'run']);
      wire([box, 'value'], [script, 'input']);
      wire([script, 'result.sorted'], [put, 'value'], { at: 'Sorted: '.length });
      wire([script, 'result.count'], [say, 'text'], { at: 'The Script sorted '.length });
    });
    const saved = finish(p, OUT);
    const step = scriptOf(saved, 'sort', code.sortWords);
    if (step.input !== '{{fruits}}' || step.as !== 'fruitList') throw new Error('10.01: the Script is not fed by the box.');
    await gives(code.sortWords, 'pear, apple, fig, cherry', { sorted: 'apple, cherry, fig, pear', count: 4 });
  }

  // 10.02 A Script makes calls itself with request
  {
    const p = kit.page({
      file: 'factory-10-02-script-makes-calls',
      title: '10.02 · A Script makes calls itself',
      chapter: 10,
      group: GROUP,
      description: 'Pick how many users to ask for, and one Script makes that many calls in a loop.',
      note: 'Chapter 10, Script. JSONPlaceholder (jsonplaceholder.typicode.com) is a free practice API with ten made-up users, no key, no sign-in. Go inside the button: there is no Call an API, the Script calls request once per user, and the status bar still lists every call.',
    });
    kit.card(p, {
      title: 'request in a Script: several calls in a loop.',
      for: 'calls that repeat, or depend on each other in your own way.',
      in: 'a number, wired into "Give it". The code calls request that often.',
      out: 'a result with names (one text) and count.',
      when: 'you need a loop of calls. For one call, use Call an API (chapter 7).',
    });
    kit.part(p, { id: 'manyLabel', type: 'label', text: 'How many users', note: 'Says what the dropdown is for.', x: 0, y: 0, w: 7 });
    kit.part(p, { id: 'many', type: 'dropdown', options: ['1', '2', '3', '4', '5'], value: '3', remember: false, note: 'How many calls the Script makes. It goes in as input.', x: 7, y: 0, w: 4 });
    kit.part(p, { id: 'ask', type: 'button', text: 'Ask for them', style: 'primary', note: 'Go inside: clicked runs one Script. The calls happen in its code.', x: 12, y: 0, w: 7 });
    kit.part(p, { id: 'names', type: 'label', text: 'Pick a number, then Ask for them.', note: 'The names of the made-up users, put here from the result.', x: 0, y: 2, w: 30, h: 2 });
    kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call the Script made, and the line at the end.', x: 0, y: 5, w: 30, h: 4 });
    kit.inside(p, 'ask', ({ add, wire, SELF }) => {
      const pick = add('ref', { target: 'many', note: 'The number chosen in the dropdown.' }, 40, 220);
      const script = add('code', { code: code.body(code.askUsers), as: 'people', note: 'Asks for user 1, 2, 3 and so on, one call each, and keeps each name.' }, 320, 80);
      const put = add('set', { target: 'names', value: 'Names: ', note: 'The field "names" of the result, into the label.' }, 580, 80);
      const say = add('status', { text: 'One Script made  calls.', note: 'The field "count" of the result, in a status line.' }, 840, 80);
      wire([SELF, 'clicked'], [script, 'run']);
      wire([script, 'done'], [put, 'run']);
      wire([put, 'done'], [say, 'run']);
      wire([pick, 'value'], [script, 'input']);
      wire([script, 'result.names'], [put, 'value'], { at: 'Names: '.length });
      wire([script, 'result.count'], [say, 'text'], { at: 'One Script made '.length });
    });
    const saved = finish(p, OUT);
    const step = scriptOf(saved, 'ask', code.askUsers);
    if (step.input !== '{{many}}' || step.as !== 'people') throw new Error('10.02: the Script is not fed by the dropdown.');
  }

  // 10.03 A Script next to ordinary components
  {
    const p = kit.page({
      file: 'factory-10-03-script-or-a-component',
      title: '10.03 · Script or a component?',
      chapter: 10,
      group: GROUP,
      description: 'One text, two jobs: Join text does the first, and only a Script can do the second.',
      note: 'Chapter 10, Script. Go inside the first label: one Join text, no code, and it follows the box as you type. Then go inside the button: a Script, because no component gives every word a capital letter.',
    });
    kit.card(p, {
      title: 'Script or a component: which one for the job?',
      for: 'choosing between a ready-made component and a Script.',
      in: 'the same text, once into a Join text and once into a Script.',
      out: 'Join text puts words around it. The Script gives each word a capital.',
      when: 'no component does it: a loop, a sort. Not for joining, sums or checks.',
    });
    kit.part(p, { id: 'phrase', type: 'textbox', value: 'the old stone bridge', placeholder: 'a few words', remember: false, note: 'The text that both jobs start from.', x: 0, y: 0, w: 14 });
    kit.part(p, { id: 'around', type: 'label', note: 'Job 1, no Script: go inside, a Join text puts words around the box. It follows as you type.', x: 0, y: 2, w: 30 });
    kit.part(p, { id: 'tidy', type: 'button', text: 'Capital letters', style: 'primary', note: 'Job 2, a Script: go inside. No component gives every word a capital.', x: 0, y: 4, w: 8 });
    kit.part(p, { id: 'tidied', type: 'label', text: 'Press Capital letters.', look: BIG, note: 'The text with capitals, put here from the result of the Script.', x: 9, y: 4, w: 21 });
    kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Shows that the Script ran, or what went wrong in the code.', x: 0, y: 6, w: 30, h: 3 });
    kit.inside(p, 'around', ({ add, wire, SELF }) => {
      const box = add('ref', { target: 'phrase', note: 'The words typed in the box.' }, 40, 80);
      const words = add('join', { text: 'A page about "".', note: 'Words around a value: Join text does this. No Script needed.' }, 320, 80);
      wire([box, 'value'], [words, 'text'], { at: 'A page about "'.length });
      wire([words, 'value'], [SELF, 'text']);
    });
    kit.inside(p, 'tidy', ({ add, wire, SELF }) => {
      const box = add('ref', { target: 'phrase', note: 'The same words typed in the box.' }, 40, 220);
      const script = add('code', { code: code.body(code.capitals), as: 'withCapitals', note: 'Gives every word a capital first letter. No component does this, so it is a Script.' }, 320, 80);
      const put = add('set', { target: 'tidied', note: 'The result of the Script, into the label.' }, 580, 80);
      wire([SELF, 'clicked'], [script, 'run']);
      wire([script, 'done'], [put, 'run']);
      wire([box, 'value'], [script, 'input']);
      wire([script, 'result'], [put, 'value']);
    });
    const saved = finish(p, OUT);
    scriptOf(saved, 'tidy', code.capitals);
    finish.shows(saved, 'around', { phrase: 'the old stone bridge' }, 'A page about "the old stone bridge".');
    await gives(code.capitals, 'the old STONE bridge', 'The Old Stone Bridge');
  }
})().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
