// Filter, count, sum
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
