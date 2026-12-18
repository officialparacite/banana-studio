// The hand-written half of references/inside-components.md: for each component kind, when to use
// it, when not, and a short example. make-skill-tables.js joins this with Inside.catalog.
//
// Each example is a real function. check-skill.js runs it inside the page of example-page.js and
// fails when the model reports a problem, so no example is typed from memory. The lines shown in
// the skill are the function's own source.
//
// Inside every example these are ready (see example-page.js):
//   call  a Call an API node, run by the button's click: GET https://dummyjson.com/products?limit=5
//   put   a Put into a part node aimed at the label "out", run when the call is done
'use strict';

module.exports = {
  request: {
    more: [
      'The address starts with `/` for the page\'s own site, or is a full `https://` address. A value wired into it is URL-encoded.',
      'The answer: `status`, `ok` (yes for 200 to 299), `text`, `json` (nothing when the answer isn\'t JSON), `headers` (lower-case names), `url`, `ms`. Go deeper into `json` and `headers` with a path: `json.products[0].title`, `headers.x-quota`.',
      '"Fetch once, then reuse" (`once`): the first good answer is reused while the page stays open. For tokens and lists that don\'t change.',
      '"Keep going if it fails" (`continueOnError`): a failed call doesn\'t end the event. Check its `ok` with an If next. Without it a failed call ends everything after it, with a red line in the status bar.',
      'A call that changes data (POST, PUT, PATCH, DELETE) needs Ask to confirm in front, and never runs from the page\'s `opened` or `timer`. The checker reports both.',
    ],
    when: 'data lives behind a web address: read it (GET) or send something (POST, PUT, PATCH, DELETE).',
    not: 'the value is already on the page (wire it from the part) or in the address of the site (use Page address).',
    example: ({ add, wire, call }) => {
      const one = add('request', { url: 'https://dummyjson.com/products/', note: 'Gets the first product of the list.' }, 620, 240);
      wire([call, 'json.products[0].id'], [one, 'url'], { at: 'https://dummyjson.com/products/'.length });
    },
  },
  set: {
    when: 'an answer, or anything worked out after an event, should show in a part: a text, a number, rows for a table.',
    not: 'the value comes only from other parts and value components: wire it into the part\'s own text instead, and it stays live.',
    example: ({ add, wire, call }) => {
      const rows = add('set', { target: 'list', note: 'Fills the table with the products.' }, 620, 240);
      wire([call, 'json.products'], [rows, 'value']);
    },
  },
  options: {
    when: 'a dropdown\'s choices come from a list in an answer.',
    not: 'the choices never change: type them in the dropdown\'s own options outside.',
    example: ({ add, wire, call }) => {
      const fill = add('options', { target: 'pick', label: 'title', value: 'id', note: 'One choice per product: shows the title, gives the id.' }, 620, 240);
      wire([call, 'json.products'], [fill, 'from']);
    },
  },
  addrow: {
    when: 'one more row should join a table and the rows already there should stay.',
    not: 'the whole list is new: use Put into a part with the list.',
    example: ({ add, wire, call }) => {
      const row = add('addrow', { target: 'list', value: { title: '', price: '' }, note: 'Adds the first product as one row.' }, 620, 240);
      wire([call, 'json.products[0].title'], [row, 'value'], { key: 'title' });
      wire([call, 'json.products[0].price'], [row, 'value'], { key: 'price' });
    },
  },
  click: {
    when: 'another button already does the work and this event should do the same.',
    not: 'you only need one of its values: wire that value instead.',
    example: ({ add, wire, call }) => {
      const press = add('click', { target: 'again', note: 'Runs what the button "again" does, and waits for it.' }, 620, 240);
      wire([call, 'done'], [press, 'run']);
    },
  },
  ref: {
    when: 'a value you need belongs to another part of the page (a text box, a dropdown, a table\'s clicked row).',
    not: 'the value is the part you are inside: take it from the edge box ("This text box") instead.',
    example: ({ add, wire, put }) => {
      const box = add('ref', { target: 'name', note: 'Stands for the text box "name".' }, 40, 240);
      wire([box, 'value'], [put, 'value']);
    },
  },
  if: {
    when: 'different actions should run for yes and for no.',
    not: 'only a text or a number differs: Compare and Choose give the value with no branching.',
    example: ({ add, wire, call }) => {
      const check = add('if', { op: 'gt', right: '0', note: 'Were any products found?' }, 620, 240);
      const none = add('status', { text: 'Nothing found.', note: 'Says so in the status bar.' }, 900, 320);
      wire([call, 'done'], [check, 'run']); wire([call, 'json.total'], [check, 'left']); wire([check, 'no'], [none, 'run']);
    },
  },
  compare: {
    when: 'you need a yes or no as a value: for Choose, for an If\'s "Look at", for a checkbox.',
    not: 'you want to run different actions: use If.',
    example: ({ add, wire, call, put }) => {
      const cheap = add('compare', { op: 'lt', b: '20', note: 'Is the first price under 20?' }, 620, 240);
      wire([call, 'json.products[0].price'], [cheap, 'a']); wire([cheap, 'value'], [put, 'value']);
    },
  },
  choose: {
    when: 'one of two values should be used, picked by a yes or no.',
    not: 'there are more than two outcomes with actions of their own: use If.',
    example: ({ add, wire, call, put }) => {
      const cheap = add('compare', { op: 'lt', b: '20', note: 'Is the first price under 20?' }, 620, 240);
      const word = add('choose', { then: 'A bargain', else: 'Full price', note: 'Picks the words to show.' }, 800, 240);
      wire([call, 'json.products[0].price'], [cheap, 'a']); wire([cheap, 'value'], [word, 'if']); wire([word, 'value'], [put, 'value']);
    },
  },
  keep: {
    when: 'a value from now is needed later: by another event, or by another part (give it a name under More options).',
    not: 'the next component can take the value through a wire right away.',
    example: ({ add, wire, call }) => {
      const kept = add('keep', { name: 'firstId', note: 'Keeps the first product id for later.' }, 620, 240);
      wire([call, 'json.products[0].id'], [kept, 'value']);
    },
  },
  wait: {
    when: 'something needs a pause: a site that is slow to react, a message that should stay a moment.',
    not: 'you wait for a part of a site to appear: use Wait until it shows.',
    example: ({ add, wire, call }) => {
      const pause = add('wait', { seconds: 2, note: 'Two seconds before going on.' }, 620, 240);
      wire([call, 'done'], [pause, 'run']);
    },
  },
  confirm: {
    when: 'the next action changes or sends something (POST, PUT, PATCH, DELETE, typing into a site).',
    not: 'the actions only read.',
    example: ({ add, wire, SELF, call }) => {
      const ask = add('confirm', { text: 'Send this now?', note: 'Asks before the call that sends data.' }, 320, 240);
      const send = add('request', { method: 'POST', url: 'https://jsonplaceholder.typicode.com/posts', body: { title: 'Hello' }, note: 'Sends one made-up post.' }, 620, 240);
      wire([SELF, 'clicked'], [ask, 'run']); wire([ask, 'done'], [send, 'run']);
    },
  },
  stop: {
    when: 'the rest should not run: nothing was typed, nothing was found.',
    not: 'only one branch should be skipped: wire the If\'s other output instead.',
    example: ({ add, wire, call }) => {
      const check = add('if', { op: 'is', right: '0', note: 'No products at all?' }, 620, 240);
      const end = add('stop', { text: 'Nothing to show.', note: 'Ends here and says why.' }, 900, 240);
      wire([call, 'done'], [check, 'run']); wire([call, 'json.total'], [check, 'left']); wire([check, 'yes'], [end, 'run']);
    },
  },
  add: {
    when: 'two numbers should be added.',
    not: 'you want two texts end to end (use Join text), or a whole list added up (use Sum).',
    example: ({ add, wire, call, put }) => {
      const total = add('add', { b: '5', note: 'The price plus 5 for postage.' }, 620, 240);
      wire([call, 'json.products[0].price'], [total, 'a']); wire([total, 'value'], [put, 'value']);
    },
  },
  subtract: {
    when: 'you need the difference of two numbers.',
    not: 'one of the two is a text that is not a number.',
    example: ({ add, wire, call, put }) => {
      const left = add('subtract', { a: '100', note: 'How much of 100 is left after the price.' }, 620, 240);
      wire([call, 'json.products[0].price'], [left, 'b']); wire([left, 'value'], [put, 'value']);
    },
  },
  multiply: {
    when: 'a number is taken several times: price times count, a rate times an amount.',
    not: 'one of the two is a text that is not a number.',
    example: ({ add, wire, call, put }) => {
      const worth = add('multiply', { note: 'Price times how many are in stock.' }, 620, 240);
      wire([call, 'json.products[0].price'], [worth, 'a']); wire([call, 'json.products[0].stock'], [worth, 'b']); wire([worth, 'value'], [put, 'value']);
    },
  },
  divide: {
    when: 'you need a share, an average of two numbers, or a rate.',
    not: 'b can be 0 and you have no check in front of it.',
    example: ({ add, wire, call, put }) => {
      const each = add('divide', { b: '12', note: 'The price spread over 12 months.' }, 620, 240);
      wire([call, 'json.products[0].price'], [each, 'a']); wire([each, 'value'], [put, 'value']);
    },
  },
  round: {
    when: 'a number has too many decimals to show.',
    not: 'the number is used in more math afterwards: round last.',
    example: ({ add, wire, call, put }) => {
      const neat = add('round', { digits: '1', note: 'One decimal is enough to read.' }, 620, 240);
      wire([call, 'json.products[0].rating'], [neat, 'value']); wire([neat, 'value'], [put, 'value']);
    },
  },
  join: {
    when: 'a value needs words around it, or several values make one text.',
    not: 'the text goes into an action\'s field: type the words there and wire the value into the gap.',
    example: ({ add, wire, call, put }) => {
      const line = add('join', { text: 'Found  products', note: 'A sentence around the count.' }, 620, 240);
      wire([call, 'json.total'], [line, 'text'], { at: 'Found '.length }); wire([line, 'value'], [put, 'value']);
    },
  },
};
