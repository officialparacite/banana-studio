// A table from a list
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
