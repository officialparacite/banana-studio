// A clicked row shows details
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
