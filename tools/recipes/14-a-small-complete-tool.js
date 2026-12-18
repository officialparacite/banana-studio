// A small complete tool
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
