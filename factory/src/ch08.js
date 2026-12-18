// ch08.js: makes the six presets of chapter 8, "Lists and tables", with the inside model.
//   node factory/src/ch08.js [out folder, default: factory/]
// Run it again any time: it writes the same files. It stops loudly when a preset has a model
// problem, a check-page --strict line, or misses the format (see recheck.js).
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { recheck } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 08 · Lists and tables';
const TODOS = 'https://jsonplaceholder.typicode.com/todos?userId=2';
const USERS = 'https://jsonplaceholder.typicode.com/users';
const SHOP = 'https://dummyjson.com/products';
const PLACEHOLDER = 'JSONPlaceholder (jsonplaceholder.typicode.com) is a free practice API with made-up people and to-dos, no key, no sign-in.';
const DUMMY = 'DummyJSON (dummyjson.com) is a free practice API of a made-up shop, no key, no sign-in.';
const STATUS = { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, w: 30, h: 3 };

const made = [];
const finish = (p) => {
  const r = kit.save(p, OUT);
  made.push({ ...recheck(r.file), check: r.check });
};

// 08.01 A list in a table
{
  const p = kit.page({
    file: 'factory-08-01-a-list-in-a-table',
    title: '08.01 · A list in a table',
    chapter: 8,
    group: GROUP,
    description: 'Press the button, and the list the call gives back fills a table: one row for each item.',
    note: `Chapter 8, Lists and tables. ${PLACEHOLDER} Inside the button, the whole answer (a list of 20 to-dos) is wired into Put into a part, which fills the table.`,
  });
  kit.card(p, {
    title: 'A list in a table: one row for each item of the answer.',
    for: 'showing many things of the same shape at once.',
    in: 'a list from a call, wired into Put into a part.',
    out: 'a table with one row per item and one column per field.',
    when: 'the answer is a list. For one thing, labels are enough.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the list', style: 'primary', note: 'Go inside: clicked runs the call, then Put into a part fills the table.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'todos', type: 'table', empty: 'No rows yet. Press Get the list.', note: 'Shows the list. No columns are chosen, so it shows every field of a row.', x: 0, y: 2, w: 30, h: 8 });
  kit.part(p, { ...STATUS, y: 11 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: TODOS, note: 'Asks for the to-dos of made-up person 2. The answer is a list of 20.' }, 320, 80);
    const put = add('set', { target: 'todos', note: 'Puts the whole list into the table. Each item becomes a row.' }, 580, 80);
    const say = add('status', { text: 'The list is in the table.', note: 'Says the work is done, in the status bar.' }, 840, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([put, 'done'], [say, 'run']);
    wire([call, 'json'], [put, 'value']);
    pin(call, 'url', 'Address');
  });
  finish(p);
}

// 08.02 Choose the columns
{
  const p = kit.page({
    file: 'factory-08-02-choose-the-columns',
    title: '08.02 · Choose the columns',
    chapter: 8,
    group: GROUP,
    description: 'Each product in the answer has more than twenty fields. The table shows four of them, under headings of its own.',
    note: `Chapter 8, Lists and tables. ${DUMMY} The columns are a setting of the table, on the outside: select the table and look at Columns. The box under it shows the first row with every field, to compare.`,
  });
  kit.card(p, {
    title: 'Choose the columns: show only the fields that matter.',
    for: 'rows that hold more fields than anyone wants to read.',
    in: 'a list, and the table\'s Columns: a field and a heading for each.',
    out: 'a table with those columns only, in your order.',
    when: 'rows have many fields. With three or four, leave Columns empty.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the products', style: 'primary', note: 'Go inside: the call, then two Put into a part: the list into the table, the first row into the box.', x: 0, y: 0, w: 8 });
  kit.part(p, {
    id: 'shop',
    type: 'table',
    columns: [{ key: 'title', title: 'Product' }, { key: 'category', title: 'Kind' }, { key: 'price', title: 'Price' }, { key: 'dimensions.width', title: 'Width' }],
    empty: 'No rows yet. Press Get the products.',
    note: 'Its Columns name four fields, each with a heading. "dimensions.width" reaches a field one level down. The rows still hold every field.',
    x: 0, y: 2, w: 30, h: 8,
  });
  kit.part(p, { id: 'firstLabel', type: 'label', text: 'The first row as the call gave it, with every field:', note: 'Says what the box under it shows.', x: 0, y: 11, w: 30 });
  kit.part(p, { id: 'first', type: 'json', note: 'The first row, whole. Compare it with the four columns above.', x: 0, y: 12, w: 30, h: 7 });
  kit.part(p, { ...STATUS, y: 20 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: `${SHOP}?limit=8`, note: 'Asks for eight products. The list is one level down in the answer, under "products".' }, 320, 80);
    const put = add('set', { target: 'shop', note: 'Puts the list into the table. The table shows only its own columns.' }, 580, 80);
    const show = add('set', { target: 'first', note: 'Puts the first row, whole, into the box.' }, 840, 80);
    const say = add('status', { text: 'Eight products, four columns.', note: 'Says the work is done, in the status bar.' }, 1100, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([put, 'done'], [show, 'run']);
    wire([show, 'done'], [say, 'run']);
    wire([call, 'json.products'], [put, 'value']);
    wire([call, 'json.products[0]'], [show, 'value']);
    pin(call, 'url', 'Address');
  });
  finish(p);
}

// 08.03 The clicked row
{
  const p = kit.page({
    file: 'factory-08-03-the-clicked-row',
    title: '08.03 · The clicked row',
    chapter: 8,
    group: GROUP,
    description: 'Click a row of the table, and two labels show fields of that row, also fields the table has no column for.',
    note: `Chapter 8, Lists and tables. ${PLACEHOLDER} Go inside the table, not the button: its rowClicked event runs two Put into a part, and its "selected" output is the row that was clicked.`,
  });
  kit.card(p, {
    title: 'The clicked row: show more about one row.',
    for: 'a list on top and the details of one item under it.',
    in: 'the table\'s rowClicked event and its "selected" row.',
    out: 'fields of the clicked row, put into other parts.',
    when: 'a row has more to tell than its columns show.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the people', style: 'primary', note: 'Fills the table with ten made-up people. The idea of this preset is inside the table.', x: 0, y: 0, w: 8 });
  kit.part(p, {
    id: 'people',
    type: 'table',
    columns: [{ key: 'name', title: 'Name' }, { key: 'username', title: 'User name' }],
    empty: 'No rows yet. Press Get the people.',
    note: 'Go inside: rowClicked runs two Put into a part. They read fields of "selected", the clicked row.',
    x: 0, y: 2, w: 30, h: 8,
  });
  kit.part(p, { id: 'who', type: 'label', text: 'Click a row.', look: { bold: true }, note: 'The name of the clicked row.', x: 0, y: 11, w: 30 });
  kit.part(p, { id: 'more', type: 'label', text: '', note: 'The city and the company of the clicked row: two fields the table has no column for.', x: 0, y: 12, w: 30 });
  kit.part(p, { ...STATUS, y: 14 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: USERS, note: 'Asks for the ten made-up people.' }, 320, 80);
    const put = add('set', { target: 'people', note: 'Puts the list into the table.' }, 580, 80);
    const say = add('status', { text: 'Now click a row.', note: 'Says what to do next, in the status bar.' }, 840, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([put, 'done'], [say, 'run']);
    wire([call, 'json'], [put, 'value']);
    pin(call, 'url', 'Address');
  });
  kit.inside(p, 'people', ({ add, wire, SELF }) => {
    const putWho = add('set', { target: 'who', value: 'You clicked: ', note: 'The name of the clicked row, into the first label.' }, 320, 80);
    const putMore = add('set', { target: 'more', value: 'City: . Works at: .', note: 'Two more fields of the clicked row, into the second label. address.city sits one level down.' }, 580, 80);
    wire([SELF, 'rowClicked'], [putWho, 'run']);
    wire([putWho, 'done'], [putMore, 'run']);
    wire([SELF, 'selected.name'], [putWho, 'value'], { at: 'You clicked: '.length });
    // The later hole first, so the earlier position still counts from the typed text.
    wire([SELF, 'selected.company.name'], [putMore, 'value'], { at: 'City: . Works at: '.length });
    wire([SELF, 'selected.address.city'], [putMore, 'value'], { at: 'City: '.length });
  });
  finish(p);
}

// 08.04 Filter keeps some rows
{
  const p = kit.page({
    file: 'factory-08-04-filter-keeps-some-rows',
    title: '08.04 · Filter keeps some rows',
    chapter: 8,
    group: GROUP,
    description: 'Type a price and press Show: of twelve products, the table gets only those that cost more.',
    note: `Chapter 8, Lists and tables. ${DUMMY} Inside the button, the list goes through a Filter before it reaches the table: the Filter checks the price of each row against the number in the text box.`,
  });
  kit.card(p, {
    title: 'Filter keeps some rows: only the rows that pass a check go on.',
    for: 'cutting a list down to the rows you care about.',
    in: 'a list, a field name, a check (is, is more than ...) and a value.',
    out: 'a shorter list: the rows where the check holds.',
    when: 'the site sends every row. When the site can search, ask it there.',
  });
  kit.part(p, { id: 'leastLabel', type: 'label', text: 'Price above', note: 'Says what the text box is for.', x: 0, y: 0, w: 5 });
  kit.part(p, { id: 'least', type: 'textbox', value: '50', remember: false, note: 'The value the Filter checks each price against. Change it and press Show again.', x: 5, y: 0, w: 4 });
  kit.part(p, { id: 'go', type: 'button', text: 'Show', style: 'primary', note: 'Go inside: the call\'s list goes into a Filter, and what the Filter keeps goes into the table.', x: 10, y: 0, w: 6 });
  kit.part(p, {
    id: 'shop',
    type: 'table',
    columns: [{ key: 'title', title: 'Product' }, { key: 'category', title: 'Kind' }, { key: 'price', title: 'Price' }],
    empty: 'No rows. Press Show, or type a lower price.',
    note: 'Gets only the rows the Filter kept.',
    x: 0, y: 2, w: 30, h: 8,
  });
  kit.part(p, { ...STATUS, y: 11 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: `${SHOP}?limit=12&select=title,price,category`, note: 'Asks for twelve products with their title, price and kind.' }, 320, 80);
    const least = add('ref', { target: 'least', note: 'The price typed in the text box.' }, 320, 260);
    const keep = add('where', { field: 'price', op: 'gt', note: 'Keeps the rows whose price is more than the typed value. The other rows are dropped.' }, 580, 220);
    const put = add('set', { target: 'shop', note: 'Puts the kept rows into the table.' }, 840, 80);
    const say = add('status', { text: 'Showing the products that cost more than .', note: 'Says which rows are shown, in the status bar.' }, 1100, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([put, 'done'], [say, 'run']);
    wire([call, 'json.products'], [keep, 'list']);
    wire([least, 'value'], [keep, 'value']);
    wire([keep, 'value'], [put, 'value']);
    wire([least, 'value'], [say, 'text'], { at: 'Showing the products that cost more than '.length });
    pin(keep, 'field', 'Field to check');
    pin(keep, 'op', 'Check');
  });
  finish(p);
}

// 08.05 Count and Sum
{
  const p = kit.page({
    file: 'factory-08-05-count-and-sum',
    title: '08.05 · Count and Sum',
    chapter: 8,
    group: GROUP,
    description: 'Ten products come back. Count says how many rows there are, and Sum adds up how many of each are in stock.',
    note: `Chapter 8, Lists and tables. ${DUMMY} Inside the button, the same list is wired into three places: the table, a Count and a Sum. Sum has a Field setting ("stock"): the number it adds up from every row.`,
  });
  kit.card(p, {
    title: 'Count and Sum: one number about a whole list.',
    for: 'a total at a glance: how many rows, or a field added up.',
    in: 'a list. Sum also takes the name of a field that holds numbers.',
    out: 'Count: how many items. Sum: that field added up over all rows.',
    when: 'the total matters more than each row. Filter first to count some.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Count and add up', style: 'primary', note: 'Go inside: the list goes to the table, to Count and to Sum. Their numbers go into the badge and the label.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'howMany', type: 'badge', text: 'Not counted yet', tone: 'blue', note: 'Gets the number from Count.', x: 9, y: 0, w: 7 });
  kit.part(p, { id: 'total', type: 'label', text: 'Nothing added up yet.', look: { bold: true }, note: 'Gets the number from Sum.', x: 0, y: 2, w: 30 });
  kit.part(p, {
    id: 'shop',
    type: 'table',
    columns: [{ key: 'title', title: 'Product' }, { key: 'stock', title: 'In stock' }],
    empty: 'No rows yet. Press Count and add up.',
    note: 'The rows that are counted. Add up the "In stock" column yourself to check Sum.',
    x: 0, y: 4, w: 30, h: 9,
  });
  kit.part(p, { ...STATUS, y: 14 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: `${SHOP}?limit=10&select=title,price,stock`, note: 'Asks for ten products with their title, price and stock.' }, 320, 80);
    const put = add('set', { target: 'shop', note: 'Puts the list into the table, so you can see what is counted.' }, 580, 80);
    const count = add('count', { note: 'How many products the list has.' }, 580, 240);
    const putCount = add('set', { target: 'howMany', value: ' products', note: 'The number from Count, into the badge.' }, 840, 80);
    const sum = add('sum', { field: 'stock', note: 'Adds up the "stock" field of every product.' }, 840, 240);
    const putSum = add('set', { target: 'total', value: 'In stock, all together: ', note: 'The number from Sum, into the label.' }, 1100, 80);
    const say = add('status', { text: 'Counted and added up.', note: 'Says the work is done, in the status bar.' }, 1360, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([put, 'done'], [putCount, 'run']);
    wire([putCount, 'done'], [putSum, 'run']);
    wire([putSum, 'done'], [say, 'run']);
    wire([call, 'json.products'], [put, 'value']);
    wire([call, 'json.products'], [count, 'list']);
    wire([call, 'json.products'], [sum, 'list']);
    wire([count, 'value'], [putCount, 'value'], { at: 0 });
    wire([sum, 'value'], [putSum, 'value'], { at: 'In stock, all together: '.length });
    pin(sum, 'field', 'Field to add up');
  });
  finish(p);
}

// 08.06 Fill a dropdown from a list
{
  const p = kit.page({
    file: 'factory-08-06-fill-a-dropdown-from-a-list',
    title: '08.06 · Fill a dropdown from a list',
    chapter: 8,
    group: GROUP,
    description: 'Press the button, and the dropdown gets its choices from a call: the 24 kinds of product the shop has.',
    note: `Chapter 8, Lists and tables. ${DUMMY} Inside the button, the answer (a list of texts) is wired into Fill a dropdown. Inside the dropdown, changed puts the choice into the label, to show that a filled dropdown works like any other.`,
  });
  kit.card(p, {
    title: 'Fill a dropdown from a list: choices that come from a site.',
    for: 'a dropdown whose choices you can\'t know ahead of time.',
    in: 'a list from a call, wired into Fill a dropdown.',
    out: 'a dropdown with one choice for each item of the list.',
    when: 'the choices change over time. Fixed choices are typed in Options.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the choices', style: 'primary', note: 'Go inside: the call, then Fill a dropdown with the list it gave.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'kind', type: 'dropdown', options: ['Press the button first'], remember: false, note: 'Starts with one typed choice. After the button it holds the shop\'s kinds. Go inside to see what changed does.', x: 9, y: 0, w: 10 });
  kit.part(p, { id: 'chosen', type: 'label', text: 'Nothing chosen yet.', note: 'Shows the choice, each time the dropdown changes.', x: 0, y: 2, w: 30 });
  kit.part(p, { ...STATUS, y: 4 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: `${SHOP}/category-list`, note: 'Asks for the kinds of product. The answer is a list of 24 texts.' }, 320, 80);
    const fill = add('options', { target: 'kind', note: 'Makes each item of the list a choice of the dropdown.' }, 580, 80);
    const say = add('status', { text: 'The dropdown is filled. Pick a kind.', note: 'Says what to do next, in the status bar.' }, 840, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [fill, 'run']);
    wire([fill, 'done'], [say, 'run']);
    wire([call, 'json'], [fill, 'from']);
    pin(call, 'url', 'Address');
  });
  kit.inside(p, 'kind', ({ add, wire, SELF }) => {
    const put = add('set', { target: 'chosen', value: 'You chose: ', note: 'The dropdown\'s value, into the label.' }, 320, 80);
    wire([SELF, 'changed'], [put, 'run']);
    wire([SELF, 'value'], [put, 'value'], { at: 'You chose: '.length });
  });
  finish(p);
}

console.log(made.map((m) => `ok  ${m.name}  (${m.parts} parts, ${m.nodes} components inside)`).join('\n'));
console.log(`${made.length} presets of chapter 8 written to ${OUT}, all checks passed.`);
