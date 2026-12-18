// Chapter 04, "Math": five small presets, made with kit.js and checked.
//   node factory/src/ch04.js [out folder, default: factory/]
// Re-runnable: each run writes the same five files again.
// Every preset here is one row that reads like a sum: [box] sign [box] = result.
// The math sits inside the result label and is wired to its Text, so no event is needed.
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { verify } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 04 · Math';
const SIGN = { size: 18, bold: true, align: 'center' };
const RESULT = { size: 18, bold: true };
const made = [];
const done = (p) => made.push(verify(kit.save(p, OUT).file));

// The row: a box, a sign, a box (or a dropdown), a second sign, the result label.
function row(p, { left, sign, right, equals = '=', equalsW = 2, result }) {
  kit.part(p, { type: 'textbox', remember: false, x: 0, y: 0, w: 6, ...left });
  kit.part(p, { id: 'sign', type: 'label', text: sign, look: SIGN, note: 'Only a sign, so the row reads like a sum.', x: 6, y: 0, w: 2 });
  kit.part(p, { type: 'textbox', remember: false, x: 8, y: 0, w: 6, ...right });
  kit.part(p, { id: 'equals', type: 'label', text: equals, look: SIGN, note: 'Only words between the numbers and the result.', x: 14, y: 0, w: equalsW });
  kit.part(p, { type: 'label', text: '', look: RESULT, x: 14 + equalsW, y: 0, w: 30 - 14 - equalsW, ...result });
}

// 04.01 Add.
{
  const p = kit.page({
    file: 'factory-04-01-add',
    title: '04.01 · Add',
    group: GROUP,
    description: 'Two numbers and their sum: Add, wired between two text boxes and a label.',
    note: 'Chapter 4, Math. Go inside the label on the right. The two text boxes are brought in, both go into Add, and Add goes to the label\'s Text. There is no button and no event: change a number and the sum follows.',
  });
  kit.card(p, {
    title: 'Add: a plus b.',
    for: 'the sum of two numbers.',
    in: 'two numbers, wired into a and b of Add.',
    out: 'a plus b, wired to the label\'s Text.',
    when: 'you need a total of two values. Math works all the time, with no event.',
  });
  row(p, {
    left: { id: 'a', value: '2', note: 'The first number. Inside the result label it goes into a of Add.' },
    sign: '+',
    right: { id: 'b', value: '3', note: 'The second number. It goes into b of Add.' },
    result: { id: 'result', note: 'Go inside: Add writes this text. It follows the boxes as you type.' },
  });
  kit.inside(p, 'result', ({ add, wire, SELF }) => {
    const a = add('ref', { target: 'a', note: 'The first box. A text that holds a number counts as that number.' }, 40, 80);
    const b = add('ref', { target: 'b', note: 'The second box.' }, 40, 220);
    const plus = add('add', { note: 'a plus b: here 2 plus 3.' }, 320, 140);
    wire([a, 'value'], [plus, 'a']);
    wire([b, 'value'], [plus, 'b']);
    wire([plus, 'value'], [SELF, 'text']);
  });
  done(p);
}

// 04.02 Subtract.
{
  const p = kit.page({
    file: 'factory-04-02-subtract',
    title: '04.02 · Subtract',
    group: GROUP,
    description: 'What is left of a budget: Subtract takes what was spent away from what you had.',
    note: 'Chapter 4, Math. Go inside the label on the right: the budget goes into a of Subtract, the spending into b. The order matters here: swap the two wires and the answer changes its sign. No event is wired: it follows as you type.',
  });
  kit.card(p, {
    title: 'Subtract: a minus b.',
    for: 'what is left, or how far apart two numbers are.',
    in: 'the budget into a, what was spent into b.',
    out: 'a minus b: what is left. Below zero means too much was spent.',
    when: 'the order of the two matters. Math works all the time, with no event.',
  });
  row(p, {
    left: { id: 'budget', value: '50', note: 'What you had. It goes into a of Subtract.' },
    sign: '-',
    right: { id: 'spent', value: '18', note: 'What you spent. It goes into b of Subtract.' },
    result: { id: 'left', note: 'Go inside: Subtract writes this text. It shows what is left.' },
  });
  kit.inside(p, 'left', ({ add, wire, SELF }) => {
    const had = add('ref', { target: 'budget', note: 'The budget box.' }, 40, 80);
    const spent = add('ref', { target: 'spent', note: 'The spent box.' }, 40, 220);
    const minus = add('subtract', { note: 'a minus b: the budget minus what was spent. Here 50 minus 18.' }, 320, 140);
    wire([had, 'value'], [minus, 'a']);
    wire([spent, 'value'], [minus, 'b']);
    wire([minus, 'value'], [SELF, 'text']);
  });
  done(p);
}

// 04.03 Multiply, then Round: a price times a quantity.
{
  const p = kit.page({
    file: 'factory-04-03-multiply-and-round',
    title: '04.03 · Multiply and Round',
    group: GROUP,
    description: 'A price times a quantity: Multiply, then Round to two decimals.',
    note: 'Chapter 4, Math. Go inside the label on the right: price and quantity go into Multiply, and Multiply goes through Round. Without Round, 1.10 times 3 shows as 3.3000000000000003, because of how computers keep decimals. Round drops zeros at the end, so 3.30 shows as 3.3.',
  });
  kit.card(p, {
    title: 'Multiply and Round: a price times a quantity.',
    for: 'a cost: so much each, times how many.',
    in: 'the price into a, the quantity into b. The product goes into Round.',
    out: 'price times quantity, kept to 2 decimals.',
    when: 'decimals are in play: Round tidies them. Math needs no event.',
  });
  row(p, {
    left: { id: 'price', value: '1.10', note: 'The price of one. It goes into a of Multiply.' },
    sign: '×',
    right: { id: 'qty', value: '3', note: 'How many. It goes into b of Multiply.' },
    result: { id: 'cost', note: 'Go inside: Multiply, then Round, write this text.' },
  });
  kit.inside(p, 'cost', ({ add, wire, SELF }) => {
    const price = add('ref', { target: 'price', note: 'The price box.' }, 40, 80);
    const qty = add('ref', { target: 'qty', note: 'The quantity box.' }, 40, 220);
    const times = add('multiply', { note: 'a times b: the price times the quantity.' }, 320, 140);
    const round = add('round', { digits: '2', note: 'Keeps 2 decimals, so 3.3000000000000003 becomes 3.3.' }, 600, 140);
    wire([price, 'value'], [times, 'a']);
    wire([qty, 'value'], [times, 'b']);
    wire([times, 'value'], [round, 'value']);
    wire([round, 'value'], [SELF, 'text']);
  });
  done(p);
}

// 04.04 Divide: an average.
{
  const p = kit.page({
    file: 'factory-04-04-divide',
    title: '04.04 · Divide',
    group: GROUP,
    description: 'An average: the points of a season divided by the number of games.',
    note: 'Chapter 4, Math. Go inside the label on the right: the points go into a of Divide, the games into b. Round (from 04.03) keeps 2 decimals, so 47 over 6 shows as 7.83. The games are a dropdown that starts at 1, because dividing by 0 gives no useful number.',
  });
  kit.card(p, {
    title: 'Divide: an average.',
    for: 'an average, a share, a "per game" or "per person" number.',
    in: 'the total into a, how many into b. The answer goes into Round.',
    out: 'a divided by b: the points for each game, to 2 decimals.',
    when: 'a total is spread over a count, not when b can be 0. No event needed.',
  });
  row(p, {
    left: { id: 'points', value: '47', note: 'All the points of the season. It goes into a of Divide.' },
    sign: '÷',
    right: { id: 'games', type: 'dropdown', options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], value: '6', note: 'How many games. It goes into b of Divide. It starts at 1, so b is never 0.' },
    result: { id: 'average', note: 'Go inside: Divide, then Round, write this text: the points for each game.' },
  });
  kit.inside(p, 'average', ({ add, wire, SELF }) => {
    const points = add('ref', { target: 'points', note: 'The points box: the total.' }, 40, 80);
    const games = add('ref', { target: 'games', note: 'The games dropdown: how many.' }, 40, 220);
    const over = add('divide', { note: 'a divided by b: the points divided by the games.' }, 320, 140);
    const round = add('round', { digits: '2', note: 'Keeps 2 decimals: 7.833333333333333 becomes 7.83.' }, 600, 140);
    wire([points, 'value'], [over, 'a']);
    wire([games, 'value'], [over, 'b']);
    wire([over, 'value'], [round, 'value']);
    wire([round, 'value'], [SELF, 'text']);
  });
  done(p);
}

// 04.05 A small chain: total, tax, a rounded result.
{
  const p = kit.page({
    file: 'factory-04-05-a-small-chain',
    title: '04.05 · A small chain',
    group: GROUP,
    description: 'Total, tax and a rounded result: four math components in a row.',
    note: 'Chapter 4, Math. Go inside the label on the right and read it left to right: Multiply makes the total, a second Multiply takes the tax from it, Add puts the two together, Round tidies the result. The total feeds two components, as in 03.04. The tax rate is pinned, so you can change it from outside.',
  });
  kit.card(p, {
    title: 'A small chain: total, tax, a rounded result.',
    for: 'a number that takes a few steps to work out.',
    in: 'a price and a quantity. The tax rate is typed inside, and pinned.',
    out: 'price times quantity, plus tax, kept to 2 decimals.',
    when: 'one sum feeds the next. Math works all the time, with no event.',
  });
  row(p, {
    left: { id: 'price', value: '19.99', note: 'The price of one. It goes into a of the first Multiply.' },
    sign: '×',
    right: { id: 'qty', value: '3', note: 'How many. It goes into b of the first Multiply.' },
    equals: 'plus tax =',
    equalsW: 5,
    result: { id: 'withTax', note: 'Go inside: the chain writes this text. Select it to see the pin "Tax rate".' },
  });
  kit.inside(p, 'withTax', ({ add, wire, pin, SELF }) => {
    const price = add('ref', { target: 'price', note: 'The price box.' }, 40, 80);
    const qty = add('ref', { target: 'qty', note: 'The quantity box.' }, 40, 220);
    const total = add('multiply', { note: 'The total: the price times the quantity. Here 59.97.' }, 320, 140);
    const tax = add('multiply', { b: '0.08', note: 'The tax: the total times the rate. 0.08 means 8 in a hundred.' }, 600, 280);
    const both = add('add', { note: 'The total plus the tax.' }, 880, 140);
    const round = add('round', { digits: '2', note: 'Keeps 2 decimals: 64.7676 becomes 64.77.' }, 1160, 140);
    wire([price, 'value'], [total, 'a']);
    wire([qty, 'value'], [total, 'b']);
    wire([total, 'value'], [tax, 'a']);
    wire([total, 'value'], [both, 'a']);
    wire([tax, 'value'], [both, 'b']);
    wire([both, 'value'], [round, 'value']);
    wire([round, 'value'], [SELF, 'text']);
    pin(tax, 'b', 'Tax rate');
  });
  done(p);
}

for (const m of made) console.log(`${m.name}: ${m.parts} parts, ${m.nodes} inside. ${m.check}`);
console.log(`chapter 04: ${made.length} presets made and checked.`);
