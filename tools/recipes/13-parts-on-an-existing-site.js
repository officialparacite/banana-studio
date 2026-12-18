// Parts on an existing site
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
