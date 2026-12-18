// Second half of component-notes.js (same shape). See that file for how examples are run.
'use strict';

module.exports = {
  replace: {
    when: 'every piece of a text should be swapped for another: a dash for a space, a prefix taken off.',
    not: 'you need a part of the text picked out: use Match (regex).',
    example: ({ add, wire, call, put }) => {
      const tidy = add('replace', { find: '-', with: ' ', note: 'Dashes in the category become spaces.' }, 620, 240);
      wire([call, 'json.products[0].category'], [tidy, 'text']); wire([tidy, 'value'], [put, 'value']);
    },
  },
  match: {
    when: 'a piece of a text is needed and a pattern can describe it: digits, an id, the part before a dash.',
    not: 'the value is a field of an answer: wire the field itself.',
    example: ({ add, wire, call, put }) => {
      const first = add('match', { pattern: '^\\w+', note: 'The first word of the title.' }, 620, 240);
      wire([call, 'json.products[0].title'], [first, 'text']); wire([first, 'value'], [put, 'value']);
    },
  },
  where: {
    when: 'only some rows of a list are wanted: one category, prices over a number.',
    not: 'the address can ask for less (a query like ?category=): let the site filter.',
    example: ({ add, wire, call }) => {
      const cheap = add('where', { field: 'price', op: 'lt', value: '20', note: 'Only products under 20.' }, 620, 240);
      const rows = add('set', { target: 'list', note: 'Shows the kept rows.' }, 900, 240);
      wire([call, 'json.products'], [cheap, 'list']); wire([call, 'done'], [rows, 'run']); wire([cheap, 'value'], [rows, 'value']);
    },
  },
  count: {
    when: 'you need how many items a list has.',
    not: 'the answer already gives a total: wire that field.',
    example: ({ add, wire, call, put }) => {
      const many = add('count', { note: 'How many products came back.' }, 620, 240);
      wire([call, 'json.products'], [many, 'list']); wire([many, 'value'], [put, 'value']);
    },
  },
  sum: {
    when: 'a list of numbers, or one field of every row, should be added up.',
    not: 'there are just two numbers: use Add.',
    example: ({ add, wire, call, put }) => {
      const all = add('sum', { field: 'stock', note: 'Everything in stock, all products together.' }, 620, 240);
      wire([call, 'json.products'], [all, 'list']); wire([all, 'value'], [put, 'value']);
    },
  },
  date: {
    when: 'a date or time should read well: 18 Dec 2026, 21:40.',
    not: 'you need to move a date (add days): use the date filters in a typed value.',
    example: ({ add, wire, put }) => {
      const today = add('date', { value: '{{now}}', format: 'DD MMM YYYY HH:mm', note: 'The time of the click, written out.' }, 620, 240);
      wire([today, 'value'], [put, 'value']);
    },
  },
  open: {
    when: 'the person should land on a page: a link built from an answer or from what they typed.',
    not: 'the address never changes: a Link part outside does it with no wiring.',
    example: ({ add, wire, call }) => {
      const go = add('open', { url: 'https://dummyjson.com/products/', note: 'Opens the first product in a new tab.' }, 620, 240);
      wire([call, 'json.products[0].id'], [go, 'url'], { at: 'https://dummyjson.com/products/'.length });
    },
  },
  copy: {
    when: 'a result is needed somewhere else: a mail, a chat, a sheet (format "table" pastes as rows).',
    not: 'the person should keep a file: use Download.',
    example: ({ add, wire, call }) => {
      const clip = add('copy', { note: 'Copies the first title.' }, 620, 240);
      wire([call, 'json.products[0].title'], [clip, 'value']);
    },
  },
  download: {
    when: 'a list or a text should be saved as a file: csv, json or text.',
    not: 'it is one short value: Copy is quicker.',
    example: ({ add, wire, call }) => {
      const file = add('download', { name: 'products.csv', format: 'csv', note: 'Saves the products as a sheet.' }, 620, 240);
      wire([call, 'json.products'], [file, 'value']);
    },
  },
  notify: {
    when: 'the person may be in another tab when the work ends.',
    not: 'they are looking at the page: a Status line is enough.',
    example: ({ add, wire, call }) => {
      const tell = add('notify', { text: 'The products are in.', title: 'Done', note: 'A desktop notification when the call is done.' }, 620, 240);
      wire([call, 'done'], [tell, 'run']);
    },
  },
  sound: {
    when: 'a long job ends, or something needs attention.',
    not: 'the action is quick and the result is on screen.',
    example: ({ add, wire, call }) => {
      const ding = add('sound', { kind: 'done', note: 'A short sound when the call is done.' }, 620, 240);
      wire([call, 'done'], [ding, 'run']);
    },
  },
  tab: {
    when: 'the browser tab should tell the state: a count on its icon, a new title, blinking.',
    not: 'the page is always in front.',
    example: ({ add, wire, call }) => {
      const mark = add('tab', { title: 'Products', badge: '', note: 'Shows the total on the tab\'s icon.' }, 620, 240);
      wire([call, 'json.total'], [mark, 'badge']);
    },
  },
  status: {
    when: 'the person should read what just happened, in the status bar.',
    not: 'the words belong in the page itself: put them into a label.',
    example: ({ add, wire, call }) => {
      const say = add('status', { text: 'Found  products.', note: 'Says how many came back.' }, 620, 240);
      wire([call, 'json.total'], [say, 'text'], { at: 'Found '.length });
    },
  },
  site: {
    when: 'the tool sits on a site and needs something from the address: an id in the path, a word in the query.',
    not: 'the value is in the page\'s content: use Read from the site.',
    example: ({ add, wire, put }) => {
      const here = add('site', { note: 'The address of the page the tool runs on.' }, 40, 240);
      wire([here, 'parts[1]'], [put, 'value']);
    },
  },
  read: {
    when: 'a text on the site is needed: a title, a number in a cell (All: every match as a list).',
    not: 'the site has an API that gives the same: a call is steadier than a selector.',
    example: ({ add, wire, call }) => {
      const title = add('read', { selector: 'h1', note: 'Reads the site\'s main heading.' }, 620, 240);
      const say = add('status', { text: '', note: 'Shows the heading in the status bar.' }, 900, 240);
      wire([call, 'done'], [title, 'run']); wire([title, 'value'], [say, 'text']);
    },
  },
  fill: {
    when: 'a value should be typed into one of the site\'s own boxes.',
    not: 'the box is a part of your page: use Put into a part.',
    example: ({ add, wire, call }) => {
      const type = add('fill', { selector: 'input[name=q]', note: 'Types the first title into the site\'s search box.' }, 620, 240);
      wire([call, 'json.products[0].title'], [type, 'value']);
    },
  },
  press: {
    when: 'one of the site\'s own buttons should be pressed for the person.',
    not: 'the button sends or deletes something and there is no Ask to confirm in front.',
    example: ({ add, wire, call }) => {
      const hit = add('press', { selector: 'button[type=submit]', note: 'Presses the site\'s search button.' }, 620, 240);
      wire([call, 'done'], [hit, 'run']);
    },
  },
  waitfor: {
    when: 'the site draws something late and the next action needs it.',
    not: 'a fixed pause is fine: use Wait.',
    example: ({ add, wire, call }) => {
      const there = add('waitfor', { selector: '#results', seconds: 10, note: 'Goes on once the results are on the page.' }, 620, 240);
      wire([call, 'done'], [there, 'run']);
    },
  },
  hide: {
    when: 'parts of the site are in the way: a banner, a side column.',
    not: 'only some rows should stay: use Filter the site.',
    example: ({ add, wire, call }) => {
      const away = add('hide', { selector: '.banner', note: 'Takes the banner off the page.' }, 620, 240);
      wire([call, 'done'], [away, 'run']);
    },
  },
  show: {
    when: 'what Hide or Filter the site took away should come back.',
    not: 'nothing was hidden by this tool.',
    example: ({ add, wire, call }) => {
      const back = add('show', { selector: '.banner', note: 'Brings the banner back.' }, 620, 240);
      wire([call, 'done'], [back, 'run']);
    },
  },
  highlight: {
    when: 'parts of the site should stand out: every row that has a word.',
    not: 'the others should disappear: use Filter the site.',
    example: ({ add, wire, call }) => {
      const mark = add('highlight', { selector: 'tr', color: '#fff3b0', note: 'Colors the rows that name the first category.' }, 620, 240);
      wire([call, 'json.products[0].category'], [mark, 'contains']);
    },
  },
  filter: {
    when: 'a long list on the site should shrink to the rows that have a text.',
    not: 'the rows are in a table of your own page: use Filter (Lists).',
    example: ({ add, wire, call }) => {
      const only = add('filter', { selector: 'tr', note: 'Keeps the site\'s rows that name the first category.' }, 620, 240);
      wire([call, 'json.products[0].category'], [only, 'text']);
    },
  },
  code: {
    more: [
      'The code is the body of an async function. What it returns is the output `result`. `throw new Error(\'why\')` ends the event with a red line in the status bar.',
      'It gets these names: `input` (the value wired into "Give it"), `values` (every part\'s value and every kept name: `values.word`), `get(\'a.path\')` (reads a path, fresh at that moment), `set(\'id\', value)` (puts a value into a part), `await request(url)` or `request({ method, url, headers, body })` (a call; gives the same answer as Call an API and doesn\'t throw on a 404: check `.ok`), `log(\'a note\')` (a status line), `await wait(seconds)`, and on site pages `site` and `row`.',
      'There is no `eval` anywhere: the code is written out as a real function at export, so it must be valid JavaScript on its own. `tools/check-page.js` compiles it and names the line of a mistake.',
      'A library file in the project\'s `libs/` folder that the page lists in `libraries` is loaded before the code runs. Use the build meant for a `<script>` tag.',
    ],
    when: 'no component does it: reshaping a list, a loop over rows, a sort with a rule of your own.',
    not: 'two or three components can do the same: wires can be read by anyone, code only by some.',
    example: ({ add, wire, call }) => {
      const names = add('code', { code: 'return input.map((p) => p.title).join(", ");', note: 'All titles as one line of text.' }, 620, 240);
      const say = add('status', { text: '', note: 'Shows the titles in the status bar.' }, 900, 240);
      wire([call, 'json.products'], [names, 'input']); wire([names, 'result'], [say, 'text']);
    },
  },
  raw: {
    more: [
      'Its `steps` are the runtime\'s own step objects, kept exactly as an old page had them. `Inside.importSteps` makes this component; don\'t write one for new work.',
    ],
    when: 'an old page was brought in and a step has no component (For each, a nested If).',
    not: 'you are building something new: use components, so the wires show what happens.',
    example: ({ add, wire, call }) => {
      const old = add('raw', { steps: [{ do: 'status', text: 'Kept as it was written.' }], note: 'Steps from an older page, run in order.' }, 620, 240);
      wire([call, 'done'], [old, 'run']);
    },
  },
};
