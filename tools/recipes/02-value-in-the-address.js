// A value in the address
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
