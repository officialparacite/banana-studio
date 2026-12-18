# Recipes

Made by `tools/run-recipes.js --write` from the files in `tools/recipes/`. Every recipe here was built with the kit, compiled without a problem, and passed `tools/check-page.js --strict`. They call public practice services that need no key and no sign-in.

Each recipe is one file that gives a function: it takes the kit and returns the page.

```js
// my-recipe.js
module.exports = (kit) => { const p = kit.page({ ... }); ...; return p; };
```

To build one into the builder's `pages/` folder, from the Banana Studio folder:

```bash
node -e "const kit = require('./factory/src/kit.js'); console.log(kit.save(require('./my-recipe.js')(kit), 'pages').check)"
```

How to read one:

- `kit.page`, `kit.card` and `kit.part` make the **outside**. The card holds the four beats: what the recipe is **for**, what **goes in**, what **comes out**, and **when** to use it. A part's `y` counts from under the card.
- Each `kit.inside(p, id, ...)` is the **inside** of one part (or of the page, with `kit.PAGE`): `add` puts a component there, `wire` connects an output to an input, `pin` shows a field outside.
- The kit's file names look like `factory-90-01-a-slug` (two numbers, then words). That is the kit's rule, made for the presets that ship. For a tool of the person's own with another file name, build with the model alone: see `tools.md`.
- Start from the recipe closest to the task and change the address, the paths and the parts. Look up every kind and field you add in `inside-components.md`.

## 1. Show a field of an answer

- **For**: showing one value out of an answer.
- **In**: nothing: the address is fixed.
- **Out**: the product's title, in the label.
- **When**: you need one field of what a call gives back.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-01-show-a-field', title: 'Show a field of an answer', group: 'Recipes',
    description: 'Press the button: one product is fetched and its title shows in a label.',
    note: 'Go inside the button: its click runs Call an API, and the answer\'s title is wired into Put into a part.' });
  kit.card(p, { for: 'showing one value out of an answer.', in: 'nothing: the address is fixed.', out: 'the product\'s title, in the label.', when: 'you need one field of what a call gives back.' });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the product', style: 'primary', note: 'Fetches product 1 and shows its title.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'title', type: 'label', text: 'The title shows up here.', look: { size: 18, bold: true }, note: 'Gets the title once the call is done.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const call = add('request', { url: 'https://dummyjson.com/products/1', note: 'Gets product 1.' }, 320, 80);
    const put = add('set', { target: 'title', note: 'Puts the title into the label.' }, 620, 80);
    wire([SELF, 'clicked'], [call, 'run']);        // event: the click runs the call
    wire([call, 'json.title'], [put, 'value']);    // value: also adds the event wire done -> run
  });
  return p;
};
```

## 2. A value in the address

- **For**: a search: what the person types becomes part of the address.
- **In**: the word in the text box, wired into a gap of the address.
- **Out**: the matching products, as rows of a table.
- **When**: the address differs by one value each time.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-02-value-in-the-address', title: 'A value in the address', group: 'Recipes',
    description: 'Type a word and press Enter: products that match it are listed.',
    note: 'Go inside the text box: its own value fills a gap in the address of Call an API.' });
  kit.card(p, { for: 'a search: what the person types becomes part of the address.', in: 'the word in the text box, wired into a gap of the address.', out: 'the matching products, as rows of a table.', when: 'the address differs by one value each time.' });
  kit.part(p, { id: 'word', type: 'textbox', placeholder: 'A word, like phone. Then press Enter', remember: false, note: 'The search word. Enter runs the search.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'found', type: 'table', columns: [{ key: 'title', title: 'Product' }, { key: 'price', title: 'Price' }], empty: 'Nothing found yet.', note: 'The products that match.', x: 0, y: 2, w: 30, h: 6 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 9, w: 30, h: 3 });
  kit.inside(p, 'word', ({ add, wire, SELF }) => {
    const start = 'https://dummyjson.com/products/search?q=';
    const call = add('request', { url: start + '&limit=5', note: 'Searches the products for the word.' }, 320, 80);
    const put = add('set', { target: 'found', note: 'Puts the products into the table.' }, 620, 80);
    wire([SELF, 'enter'], [call, 'run']);
    wire([SELF, 'value'], [call, 'url'], { at: start.length });   // the gap sits right after "q="
    wire([call, 'json.products'], [put, 'value']);
  });
  return p;
};
```

## 3. A POST

- **For**: sending data to a site.
- **In**: a title from the text box, wired into the body.
- **Out**: the id of the new post (this practice site always answers 101 and stores nothing).
- **When**: a call creates or changes something. Always ask first.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-03-a-post', title: 'A POST', group: 'Recipes',
    description: 'Type a title and press Send: it is posted, and the id the site gives back is shown.',
    note: 'Go inside the button: Ask to confirm comes first, then a call with method POST and a body. The text box is wired into the body\'s "title".' });
  kit.card(p, { for: 'sending data to a site.', in: 'a title from the text box, wired into the body.', out: 'the id of the new post (this practice site always answers 101 and stores nothing).', when: 'a call creates or changes something. Always ask first.' });
  kit.part(p, { id: 'title', type: 'textbox', placeholder: 'A title', value: 'Hello', remember: false, note: 'The title that is sent.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'send', type: 'button', text: 'Send', style: 'primary', note: 'Asks, then posts the title.', x: 17, y: 0, w: 5 });
  kit.part(p, { id: 'made', type: 'label', text: 'The new id shows up here.', note: 'Shows the id from the answer.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'send', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'title', note: 'Stands for the text box "title".' }, 40, 240);
    const ask = add('confirm', { text: 'Send this post?', note: 'Cancel ends everything after it.' }, 320, 80);
    const call = add('request', { method: 'POST', url: 'https://jsonplaceholder.typicode.com/posts', body: { title: '', userId: 1 }, note: 'Posts the title.' }, 620, 80);
    const put = add('set', { target: 'made', value: 'Made post number ', note: 'Shows the id the site gave.' }, 920, 80);
    wire([SELF, 'clicked'], [ask, 'run']);
    wire([ask, 'done'], [call, 'run']);
    wire([box, 'value'], [call, 'body'], { key: 'title' });      // a wire into one named text of the body
    wire([call, 'json.id'], [put, 'value'], { at: 'Made post number '.length });
  });
  return p;
};
```

## 4. A header

- **For**: sending a header with a call.
- **In**: the word in the text box, wired into the header x-hello.
- **Out**: the header as the site received it.
- **When**: a site wants a header: a key, a kind of content, a language.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-04-a-header', title: 'A header', group: 'Recipes',
    description: 'Press the button: a call goes out with a header of your own, and an echo site shows it came through.',
    note: 'Go inside the button: Headers sits under More options of Call an API. The text box is wired into the header "x-hello".' });
  kit.card(p, { for: 'sending a header with a call.', in: 'the word in the text box, wired into the header x-hello.', out: 'the header as the site received it.', when: 'a site wants a header: a key, a kind of content, a language.' });
  kit.part(p, { id: 'word', type: 'textbox', value: 'banana', remember: false, note: 'What goes into the header.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Send it', style: 'primary', note: 'Sends the call with the header.', x: 13, y: 0, w: 6 });
  kit.part(p, { id: 'back', type: 'label', text: 'What the site received shows up here.', note: 'Shows the header from the echo.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'word', note: 'Stands for the text box "word".' }, 40, 240);
    const call = add('request', { url: 'https://httpbin.org/headers', headers: { 'x-hello': '' }, note: 'An echo site: it answers with the headers it got.' }, 320, 80);
    const put = add('set', { target: 'back', note: 'Shows the header as received.' }, 620, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([box, 'value'], [call, 'headers'], { key: 'x-hello' });
    wire([call, 'json.headers["X-Hello"]'], [put, 'value']);     // a name with a dash goes in brackets
  });
  return p;
};
```

## 5. A token fetched once

- **For**: calls that need a token from another call.
- **In**: the practice site's public demo account (a made-up user).
- **Out**: the first name the site knows for that token.
- **When**: a token is needed by every call and is slow or wasteful to fetch each time.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-05-a-token-fetched-once', title: 'A token fetched once', group: 'Recipes',
    description: 'Press the button: a sign-in call gets a token, and a second call uses it in a header. Press again: only the second call runs.',
    note: 'Go inside the button: the first call has "Fetch once, then reuse" ticked. Its token is wired into the Authorization header of the second call.' });
  kit.card(p, { for: 'calls that need a token from another call.', in: 'the practice site\'s public demo account (a made-up user).', out: 'the first name the site knows for that token.', when: 'a token is needed by every call and is slow or wasteful to fetch each time.' });
  kit.part(p, { id: 'go', type: 'button', text: 'Who am I?', style: 'primary', note: 'Signs in once, then asks who the token belongs to.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'who', type: 'label', text: 'The name shows up here.', look: { size: 18, bold: true }, note: 'Shows the first name from the second call.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error. The second press lists one call less.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const ask = add('confirm', { text: 'Sign in with the demo account?', note: 'The sign-in is a POST, so ask first.' }, 320, 80);
    const login = add('request', { method: 'POST', url: 'https://dummyjson.com/auth/login', body: { username: 'emilys', password: 'emilyspass', expiresInMins: 30 }, once: true,
      note: 'Gets the token. Fetched once: later presses reuse the answer.' }, 620, 80);
    const me = add('request', { url: 'https://dummyjson.com/auth/me', headers: { authorization: 'Bearer ' }, note: 'Asks who the token belongs to.' }, 920, 80);
    const put = add('set', { target: 'who', note: 'Shows the first name.' }, 1220, 80);
    wire([SELF, 'clicked'], [ask, 'run']);
    wire([ask, 'done'], [login, 'run']);
    wire([login, 'json.accessToken'], [me, 'headers'], { key: 'authorization', at: 'Bearer '.length });
    wire([me, 'json.firstName'], [put, 'value']);
  });
  return p;
};
```

## 6. A table from a list

- **For**: a list that should be there as soon as the page opens.
- **In**: nothing: the page's own "opened" event starts it.
- **Out**: one row per product, with the columns the table names.
- **When**: an answer holds a list and the person should see all of it.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-06-a-table-from-a-list', title: 'A table from a list', group: 'Recipes',
    description: 'When the page opens, five products are fetched and shown as rows.',
    note: 'This wiring is inside the page itself, not inside a part: the page\'s "opened" event runs the call.' });
  kit.card(p, { for: 'a list that should be there as soon as the page opens.', in: 'nothing: the page\'s own "opened" event starts it.', out: 'one row per product, with the columns the table names.', when: 'an answer holds a list and the person should see all of it.' });
  kit.part(p, { id: 'rows', type: 'table', columns: [{ key: 'title', title: 'Product' }, { key: 'category', title: 'Category' }, { key: 'price', title: 'Price' }, { key: 'stock', title: 'In stock' }],
    empty: 'Loading...', note: 'One row per product. The columns pick what is shown.', x: 0, y: 0, w: 30, h: 7 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 8, w: 30, h: 3 });
  kit.inside(p, kit.PAGE, ({ add, wire, SELF }) => {
    const call = add('request', { url: 'https://dummyjson.com/products?limit=5&select=title,price,stock,category', note: 'Gets five products.' }, 320, 80);
    const put = add('set', { target: 'rows', note: 'Puts the list into the table.' }, 620, 80);
    wire([SELF, 'opened'], [call, 'run']);
    wire([call, 'json.products'], [put, 'value']);
  });
  return p;
};
```

## 7. A clicked row shows details

- **For**: a list on top and the details of one item below.
- **In**: the row that was clicked: the table gives it as "selected".
- **Out**: that product's description and picture.
- **When**: a list is too wide to show everything in its rows.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-07-a-clicked-row-shows-details', title: 'A clicked row shows details', group: 'Recipes',
    description: 'Click a product in the table: its details are fetched and shown below.',
    note: 'Go inside the table: its "rowClicked" event runs a call, and the clicked row\'s id (selected.id) fills a gap in the address.' });
  kit.card(p, { for: 'a list on top and the details of one item below.', in: 'the row that was clicked: the table gives it as "selected".', out: 'that product\'s description and picture.', when: 'a list is too wide to show everything in its rows.' });
  kit.part(p, { id: 'rows', type: 'table', columns: [{ key: 'title', title: 'Product' }, { key: 'price', title: 'Price' }], empty: 'Loading...', note: 'Click a row to see more about it.', x: 0, y: 0, w: 30, h: 7 });
  kit.part(p, { id: 'about', type: 'label', text: 'Click a row.', note: 'Shows the clicked product\'s description.', x: 0, y: 8, w: 20, h: 4 });
  kit.part(p, { id: 'picture', type: 'image', fit: 'contain', alt: 'The product', note: 'Shows the clicked product\'s picture.', x: 21, y: 8, w: 9, h: 6 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 15, w: 30, h: 3 });
  kit.inside(p, kit.PAGE, ({ add, wire, SELF }) => {
    const call = add('request', { url: 'https://dummyjson.com/products?limit=5&select=title,price', note: 'Gets five products for the table.' }, 320, 80);
    const put = add('set', { target: 'rows', note: 'Puts the list into the table.' }, 620, 80);
    wire([SELF, 'opened'], [call, 'run']);
    wire([call, 'json.products'], [put, 'value']);
  });
  kit.inside(p, 'rows', ({ add, wire, SELF }) => {
    const start = 'https://dummyjson.com/products/';
    const one = add('request', { url: start, note: 'Gets everything about the clicked product.' }, 320, 80);
    const text = add('set', { target: 'about', note: 'Shows the description.' }, 620, 80);
    const pic = add('set', { target: 'picture', note: 'Shows the picture.' }, 620, 240);
    wire([SELF, 'rowClicked'], [one, 'run']);
    wire([SELF, 'selected.id'], [one, 'url'], { at: start.length });
    wire([one, 'json.description'], [text, 'value']);
    wire([one, 'json.thumbnail'], [pic, 'value']);
  });
  return p;
};
```

## 8. Filter, count, sum

- **For**: working on a list after a call: keep some rows, count them, add a field up.
- **In**: the list of products, and a top price from the text box.
- **Out**: the kept rows in the table, and a sentence with their count and total stock.
- **When**: the site can't filter for you, or you need numbers about the rows.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-08-filter-count-sum', title: 'Filter, count, sum', group: 'Recipes',
    description: 'Press the button: products under the price you typed are listed, counted, and their stock is added up.',
    note: 'Go inside the button: Filter keeps some rows of the answer\'s list. Count and Sum read the kept rows. Join text makes one sentence of both.' });
  kit.card(p, { for: 'working on a list after a call: keep some rows, count them, add a field up.', in: 'the list of products, and a top price from the text box.', out: 'the kept rows in the table, and a sentence with their count and total stock.', when: 'the site can\'t filter for you, or you need numbers about the rows.' });
  kit.part(p, { id: 'top', type: 'textbox', value: '20', remember: false, note: 'The highest price to keep.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'go', type: 'button', text: 'Show cheaper ones', style: 'primary', note: 'Fetches, filters, counts and adds up.', x: 7, y: 0, w: 9 });
  kit.part(p, { id: 'sums', type: 'label', text: 'The numbers show up here.', note: 'Shows how many rows were kept and their total stock.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'rows', type: 'table', columns: [{ key: 'title', title: 'Product' }, { key: 'price', title: 'Price' }, { key: 'stock', title: 'In stock' }], empty: 'Nothing yet.', note: 'The kept rows.', x: 0, y: 4, w: 30, h: 7 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 12, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const limit = add('ref', { target: 'top', note: 'Stands for the text box "top".' }, 40, 300);
    const call = add('request', { url: 'https://dummyjson.com/products?limit=20&select=title,price,stock', note: 'Gets twenty products.' }, 320, 80);
    const kept = add('where', { field: 'price', op: 'lt', note: 'Keeps the rows whose price is under the typed number.' }, 620, 240);
    const many = add('count', { note: 'How many rows were kept.' }, 900, 320);
    const stock = add('sum', { field: 'stock', note: 'The stock of the kept rows, added up.' }, 900, 440);
    const words = add('join', { text: ' products,  in stock in all', note: 'One sentence of the two numbers.' }, 1160, 380);
    const table = add('set', { target: 'rows', note: 'Shows the kept rows.' }, 1160, 80);
    const label = add('set', { target: 'sums', note: 'Shows the sentence.' }, 1440, 80);
    wire([SELF, 'clicked'], [call, 'run']); wire([call, 'done'], [table, 'run']); wire([table, 'done'], [label, 'run']);
    wire([call, 'json.products'], [kept, 'list']); wire([limit, 'value'], [kept, 'value']);
    wire([kept, 'value'], [many, 'list']); wire([kept, 'value'], [stock, 'list']);
    wire([stock, 'value'], [words, 'text'], { at: ' products, '.length });   // the later gap first, so the earlier position stays right
    wire([many, 'value'], [words, 'text'], { at: 0 });
    wire([kept, 'value'], [table, 'value']); wire([words, 'value'], [label, 'value']);
  });
  return p;
};
```

## 9. A math chain

- **For**: numbers worked out step by step, each step visible as a component.
- **In**: an amount from the text box and a rate from a call.
- **Out**: a sentence: the amount in dollars, with two decimals.
- **When**: a result needs more than one operation. Round last.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-09-a-math-chain', title: 'A math chain', group: 'Recipes',
    description: 'Type an amount in euros and press the button: today\'s rate is fetched and the amount is shown in dollars.',
    note: 'Go inside the button: the rate from the answer and the typed amount go into Multiply, then Round, then Join text.' });
  kit.card(p, { for: 'numbers worked out step by step, each step visible as a component.', in: 'an amount from the text box and a rate from a call.', out: 'a sentence: the amount in dollars, with two decimals.', when: 'a result needs more than one operation. Round last.' });
  kit.part(p, { id: 'amount', type: 'textbox', value: '25', remember: false, note: 'An amount in euros.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'go', type: 'button', text: 'In dollars', style: 'primary', note: 'Fetches the rate and works the amount out.', x: 7, y: 0, w: 7 });
  kit.part(p, { id: 'result', type: 'label', text: 'The result shows up here.', look: { size: 18, bold: true }, note: 'Shows the amount in dollars.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const euros = add('ref', { target: 'amount', note: 'Stands for the text box "amount".' }, 40, 300);
    const call = add('request', { url: 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD', note: 'Gets today\'s rate from euros to dollars.' }, 320, 80);
    const times = add('multiply', { note: 'The amount times the rate.' }, 620, 240);
    const neat = add('round', { digits: '2', note: 'Two decimals, as money is written.' }, 860, 240);
    const words = add('join', { text: ' US dollars', note: 'The number with its unit.' }, 1100, 240);
    const put = add('set', { target: 'result', note: 'Shows the sentence.' }, 1340, 80);
    wire([SELF, 'clicked'], [call, 'run']); wire([call, 'done'], [put, 'run']);
    wire([euros, 'value'], [times, 'a']); wire([call, 'json.rates.USD'], [times, 'b']);
    wire([times, 'value'], [neat, 'value']);
    wire([neat, 'value'], [words, 'text'], { at: 0 });
    wire([words, 'value'], [put, 'value']);
  });
  return p;
};
```

## 10. Choose a text by a comparison

- **For**: a text that depends on a number, kept up to date by itself.
- **In**: the number in the text box.
- **Out**: one of two texts, in the label.
- **When**: only what is shown differs. When different actions should run, use If.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-10-choose-a-text-by-a-comparison', title: 'Choose a text by a comparison', group: 'Recipes',
    description: 'Type a temperature: the label says "Take a coat" or "No coat needed" as you type.',
    note: 'Go inside the label: no event is wired at all. The text box feeds Compare, Compare feeds Choose, and Choose feeds the label\'s own Text, so it follows every key.' });
  kit.card(p, { for: 'a text that depends on a number, kept up to date by itself.', in: 'the number in the text box.', out: 'one of two texts, in the label.', when: 'only what is shown differs. When different actions should run, use If.' });
  kit.part(p, { id: 'degrees', type: 'textbox', value: '12', remember: false, note: 'A temperature. The label follows it as you type.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'advice', type: 'label', text: '', look: { size: 18, bold: true }, note: 'Go inside: its Text is wired, so it can\'t be typed outside.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'advice', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'degrees', note: 'Stands for the text box "degrees".' }, 40, 80);
    const cold = add('compare', { op: 'lt', b: '15', note: 'Is it under 15 degrees?' }, 320, 80);
    const pick = add('choose', { then: 'Take a coat', else: 'No coat needed', note: 'Picks the words.' }, 600, 80);
    wire([box, 'value'], [cold, 'a']);
    wire([cold, 'value'], [pick, 'if']);
    wire([pick, 'value'], [SELF, 'text']);   // into the part itself: live, no event needed
  });
  return p;
};
```

## 11. A regex

- **For**: picking one piece out of a longer text.
- **In**: a line of text, and a pattern: two capital letters, a dash, digits.
- **Out**: the piece the pattern finds, or nothing.
- **When**: the piece has a shape a pattern can describe. A field of an answer needs no regex: wire the field.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-11-a-regex', title: 'A regex', group: 'Recipes',
    description: 'Paste a line of text: the order number in it is picked out and shown.',
    note: 'Go inside the label: Match (regex) takes the text box\'s value and a pattern, and gives what the pattern finds. Nothing found gives an empty text.' });
  kit.card(p, { for: 'picking one piece out of a longer text.', in: 'a line of text, and a pattern: two capital letters, a dash, digits.', out: 'the piece the pattern finds, or nothing.', when: 'the piece has a shape a pattern can describe. A field of an answer needs no regex: wire the field.' });
  kit.part(p, { id: 'line', type: 'textbox', value: 'Your order AB-1234 has shipped.', remember: false, note: 'A line with an order number in it.', x: 0, y: 0, w: 20 });
  kit.part(p, { id: 'number', type: 'label', text: '', look: { size: 18, bold: true }, note: 'Go inside: shows what the pattern finds, live.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'number', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'line', note: 'Stands for the text box "line".' }, 40, 80);
    const find = add('match', { pattern: '[A-Z][A-Z]-\\d+', note: 'Two capitals, a dash, then digits.' }, 320, 80);
    wire([box, 'value'], [find, 'text']);
    wire([find, 'value'], [SELF, 'text']);
  });
  return p;
};
```

## 12. Open a link built from an answer

- **For**: landing the person on a page whose address comes from a call.
- **In**: a place name, wired into the query of the call.
- **Out**: a new tab: a map at the place's latitude and longitude.
- **When**: the address can't be known before a call. A fixed address needs only a Link part.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-12-open-a-link-built-from-an-answer', title: 'Open a link built from an answer', group: 'Recipes',
    description: 'Type a place and press the button: it is looked up, and a map opens at its coordinates.',
    note: 'Go inside the button: the call\'s answer gives a latitude and a longitude. Both are wired into gaps of the address that Open a link opens.' });
  kit.card(p, { for: 'landing the person on a page whose address comes from a call.', in: 'a place name, wired into the query of the call.', out: 'a new tab: a map at the place\'s latitude and longitude.', when: 'the address can\'t be known before a call. A fixed address needs only a Link part.' });
  kit.part(p, { id: 'place', type: 'textbox', value: 'Lisbon', remember: false, note: 'A place to look up.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Open the map', style: 'primary', note: 'Looks the place up and opens a map there.', x: 13, y: 0, w: 8 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 2, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'place', note: 'Stands for the text box "place".' }, 40, 240);
    const start = 'https://geocoding-api.open-meteo.com/v1/search?count=1&name=';
    const call = add('request', { url: start, note: 'Finds the place and its coordinates.' }, 320, 80);
    const map = 'https://www.openstreetmap.org/#map=12/';
    const open = add('open', { url: map + '/', note: 'Opens a map at the coordinates.' }, 620, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([box, 'value'], [call, 'url'], { at: start.length });
    wire([call, 'json.results[0].longitude'], [open, 'url'], { at: map.length + 1 });   // the later gap first
    wire([call, 'json.results[0].latitude'], [open, 'url'], { at: map.length });
  });
  return p;
};
```

## 13. Parts on an existing site

- **For**: adding a tool to a site that already exists.
- **In**: the article's name, taken from the page's own address.
- **Out**: the short description under the title, and every section heading colored. The card and the status bar stay in a corner of the window.
- **When**: the person already works on that site and the tool should be right there.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-13-parts-on-an-existing-site', title: 'Parts on an existing site', group: 'Recipes',
    description: 'On any Wikipedia article: a button under the title that shows the article\'s short description and marks its headings.',
    note: 'A site page: its parts sit on top of an existing site. Go inside the button: Page address gives the article\'s name from the address, a call fetches its summary, and Highlight colors the headings.',
    site: { host: 'https://en.wikipedia.org', match: ['https://en.wikipedia.org/wiki/*'], designUrl: 'https://en.wikipedia.org/wiki/Banana' } });
  kit.card(p, { for: 'adding a tool to a site that already exists.', in: 'the article\'s name, taken from the page\'s own address.', out: 'the short description under the title, and every section heading colored. The card and the status bar stay in a corner of the window.', when: 'the person already works on that site and the tool should be right there.', status: true });
  kit.part(p, { id: 'sum', type: 'button', text: 'Sum it up', style: 'primary', note: 'Sits right after the article\'s title. Fetches the summary and marks the headings.', x: 0, y: 0, w: 7, place: { mode: 'in', anchor: '#firstHeading', where: 'after' } });
  kit.part(p, { id: 'short', type: 'label', text: 'The short description shows up here.', note: 'Sits under the button, in the site\'s own page. Shows the short description.', x: 0, y: 2, w: 16, h: 2, place: { mode: 'in', anchor: '#firstHeading', where: 'after' } });
  kit.inside(p, 'sum', ({ add, wire, SELF }) => {
    const here = add('site', { note: 'The address of the article, in pieces.' }, 40, 240);
    const start = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
    const call = add('request', { url: start, note: 'Gets the article\'s summary.' }, 320, 80);
    const put = add('set', { target: 'short', note: 'Shows the short description.' }, 620, 80);
    const mark = add('highlight', { selector: '#mw-content-text h2', color: '#fff3b0', note: 'Colors every section heading.' }, 920, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([here, 'parts[1]'], [call, 'url'], { at: start.length });   // /wiki/Banana: parts[0] is "wiki", parts[1] the name
    wire([call, 'json.description'], [put, 'value']);
    wire([put, 'done'], [mark, 'run']);
  });
  return p;
};
```

## 14. A small complete tool

- **For**: a whole small tool: choose, list, look closer, take a result away.
- **In**: a category from the dropdown, then a clicked row.
- **Out**: a table of products, a count, the clicked product's picture, and its title on the clipboard.
- **When**: you want a pattern to start a real tool from: one idea per part, each wired inside.

```js
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-14-a-small-complete-tool', title: 'Product finder', group: 'Recipes',
    description: 'Pick a category: its products are listed. Click one to see it, and copy its title.',
    note: 'Three insides. The page fills the dropdown when it opens. The dropdown fetches a category when it changes. The table shows the clicked row. The Copy button reads the table\'s clicked row.' });
  kit.card(p, { for: 'a whole small tool: choose, list, look closer, take a result away.', in: 'a category from the dropdown, then a clicked row.', out: 'a table of products, a count, the clicked product\'s picture, and its title on the clipboard.', when: 'you want a pattern to start a real tool from: one idea per part, each wired inside.' });
  kit.part(p, { id: 'category', type: 'dropdown', options: [], remember: false, note: 'The categories, filled when the page opens. Changing it lists that category.', x: 0, y: 0, w: 10 });
  kit.part(p, { id: 'howMany', type: 'badge', text: '0', tone: 'blue', note: 'How many products are listed.', x: 11, y: 0, w: 3 });
  kit.part(p, { id: 'copy', type: 'button', text: 'Copy the title', note: 'Copies the clicked product\'s title.', x: 22, y: 0, w: 8 });
  kit.part(p, { id: 'rows', type: 'table', columns: [{ key: 'title', title: 'Product' }, { key: 'price', title: 'Price' }, { key: 'rating', title: 'Rating' }], empty: 'Pick a category.', note: 'The products of the category. Click a row.', x: 0, y: 2, w: 20, h: 8 });
  kit.part(p, { id: 'picture', type: 'image', fit: 'contain', alt: 'The clicked product', note: 'The clicked product\'s picture.', x: 21, y: 2, w: 9, h: 8 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 11, w: 30, h: 3 });
  kit.inside(p, kit.PAGE, ({ add, wire, SELF }) => {
    const call = add('request', { url: 'https://dummyjson.com/products/category-list', once: true, note: 'Gets the names of all categories.' }, 320, 80);
    const fill = add('options', { target: 'category', note: 'One choice per category.' }, 620, 80);
    wire([SELF, 'opened'], [call, 'run']);
    wire([call, 'json'], [fill, 'from']);
  });
  kit.inside(p, 'category', ({ add, wire, SELF }) => {
    const start = 'https://dummyjson.com/products/category/';
    const call = add('request', { url: start + '?limit=10&select=title,price,rating,thumbnail', note: 'Gets the products of the chosen category.' }, 320, 80);
    const table = add('set', { target: 'rows', note: 'Lists them.' }, 620, 80);
    const badge = add('set', { target: 'howMany', note: 'Shows how many there are.' }, 620, 240);
    wire([SELF, 'changed'], [call, 'run']);
    wire([SELF, 'value'], [call, 'url'], { at: start.length });
    wire([call, 'json.products'], [table, 'value']);
    wire([call, 'json.total'], [badge, 'value']);
  });
  kit.inside(p, 'rows', ({ add, wire, SELF }) => {
    const pic = add('set', { target: 'picture', note: 'Shows the clicked row\'s picture.' }, 320, 80);
    wire([SELF, 'rowClicked'], [pic, 'run']);
    wire([SELF, 'selected.thumbnail'], [pic, 'value']);
  });
  kit.inside(p, 'copy', ({ add, wire, pin, SELF }) => {
    const row = add('ref', { target: 'rows', note: 'Stands for the table, to reach its clicked row.' }, 40, 240);
    const clip = add('copy', { note: 'Copies the title to the clipboard.' }, 320, 80);
    const say = add('status', { text: 'Copied.', note: 'Says so in the status bar.' }, 620, 80);
    wire([SELF, 'clicked'], [clip, 'run']);
    wire([row, 'selected.title'], [clip, 'value']);
    wire([clip, 'done'], [say, 'run']);
    pin(say, 'text', 'Words after copying');   // shows this field outside, under Pinned
  });
  return p;
};
```
