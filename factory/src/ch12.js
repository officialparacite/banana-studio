// ch12.js: makes the four presets of chapter 12, "Small complete tools", with the inside model.
//   node factory/src/ch12.js [out folder, default: factory/]
// Run it again any time: it writes the same files. It stops loudly when a preset has a model
// problem, a check-page --strict line, or misses the format (see recheck.js).
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { recheck } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 12 · Small complete tools';
const SHOP = 'https://dummyjson.com/products';
const PLACEHOLDER = 'JSONPlaceholder (jsonplaceholder.typicode.com) is a free practice API with made-up people and to-dos, no key, no sign-in.';
const DUMMY = 'DummyJSON (dummyjson.com) is a free practice API of a made-up shop, no key, no sign-in.';
const STATUS = { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, w: 30, h: 3 };

const made = [];
const finish = (p) => {
  const r = kit.save(p, OUT);
  made.push({ ...recheck(r.file, { maxParts: 8 }), check: r.check });
};
// Enter in a text box presses the button, so the work is wired in one place only.
const enterPresses = (p, box, button) => kit.inside(p, box, ({ add, wire, SELF }) => {
  const press = add('click', { target: button, note: 'Enter in the text box does what the button does.' }, 320, 80);
  wire([SELF, 'enter'], [press, 'run']);
});

// 12.01 Weather for a place
{
  const GEO = 'https://geocoding-api.open-meteo.com/v1/search?count=1&name=';
  const WEATHER = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,wind_speed_10m,relative_humidity_2m&latitude=&longitude=';
  const p = kit.page({
    file: 'factory-12-01-weather-for-a-place',
    title: '12.01 · Weather for a place',
    chapter: 12,
    group: GROUP,
    description: 'Type a town and press the button: one call finds the place, a second asks for the weather there now, and a card shows it.',
    note: 'Chapter 12, Small complete tools. Open-Meteo (open-meteo.com) is a free weather service, no key, no sign-in. Inside the button: a call finds the place, an If checks that something was found, and a second call uses the latitude and longitude of the place. Inside the text box, Enter presses the button.',
  });
  kit.card(p, {
    title: 'Weather for a place: two calls in a row, with an If between them.',
    for: 'a tool where the first answer is needed to ask the second question.',
    in: 'a typed place name.',
    out: 'the place, and its temperature, wind and humidity now.',
    when: 'one address finds a thing and another tells you about it.',
  });
  kit.part(p, { id: 'place', type: 'textbox', value: 'Lisbon', placeholder: 'A town or city', remember: false, note: 'The place to look for. Enter does the same as the button: go inside to see how.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the weather', style: 'primary', note: 'Go inside: find the place, check that there is one, ask for its weather, fill the card.', x: 13, y: 0, w: 8 });
  kit.part(p, { id: 'box', type: 'panel', title: 'Weather now', note: 'The weather card. Its three labels are filled from inside the button.', x: 0, y: 2, w: 30, h: 7 });
  kit.part(p, { id: 'spot', type: 'label', text: 'No place yet.', look: { bold: true }, note: 'The place that was found, with its country.', x: 1, y: 4, w: 28 });
  kit.part(p, { id: 'temp', type: 'label', text: '', look: { size: 28, bold: true }, note: 'The temperature there now, with its unit.', x: 1, y: 5, w: 28, h: 2 });
  kit.part(p, { id: 'wind', type: 'label', text: '', note: 'Wind and humidity there now.', x: 1, y: 7, w: 28 });
  kit.part(p, { ...STATUS, y: 10 });
  enterPresses(p, 'place', 'go');
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const place = add('ref', { target: 'place', note: 'The place typed in the text box.' }, 40, 260);
    const geo = add('request', { url: GEO, note: 'Looks for the typed place. The answer has a list, "results", with the best match first.' }, 320, 80);
    const found = add('if', { op: 'notempty', note: 'Was a place found? Yes goes on to the weather. No says so in the card.' }, 580, 80);
    const weather = add('request', { url: WEATHER, note: 'Asks for the weather now at the latitude and longitude of the place.' }, 840, 80);
    const putSpot = add('set', { target: 'spot', value: ', ', note: 'The name and the country of the place, into the first label.' }, 1100, 80);
    const putTemp = add('set', { target: 'temp', value: ' ', note: 'The temperature and its unit, into the big label.' }, 1360, 80);
    const putWind = add('set', { target: 'wind', value: 'Wind:  km/h. Humidity:  %.', note: 'Wind speed and humidity, into the last label.' }, 1620, 80);
    const say = add('status', { text: 'Got the weather for .', note: 'Says the work is done, in the status bar.' }, 1880, 80);
    const none = add('set', { target: 'spot', value: 'No place called "". Try another name.', note: 'Nothing was found: says so where the place would be.' }, 840, 260);
    const noTemp = add('set', { target: 'temp', value: '', note: 'Empties the temperature, so no old one stays.' }, 1100, 260);
    const noWind = add('set', { target: 'wind', value: '', note: 'Empties the wind line too.' }, 1360, 260);
    wire([SELF, 'clicked'], [geo, 'run']);
    wire([geo, 'done'], [found, 'run']);
    wire([found, 'yes'], [weather, 'run']);
    wire([weather, 'done'], [putSpot, 'run']);
    wire([putSpot, 'done'], [putTemp, 'run']);
    wire([putTemp, 'done'], [putWind, 'run']);
    wire([putWind, 'done'], [say, 'run']);
    wire([found, 'no'], [none, 'run']);
    wire([none, 'done'], [noTemp, 'run']);
    wire([noTemp, 'done'], [noWind, 'run']);
    // Values. Where a text has two holes, the later one is wired first, so "at" counts in the typed text.
    wire([place, 'value'], [geo, 'url'], { at: GEO.length });
    wire([geo, 'json.results[0].name'], [found, 'left']);
    wire([geo, 'json.results[0].longitude'], [weather, 'url'], { at: WEATHER.length });
    wire([geo, 'json.results[0].latitude'], [weather, 'url'], { at: WEATHER.indexOf('&longitude=') });
    wire([geo, 'json.results[0].country'], [putSpot, 'value'], { at: 2 });
    wire([geo, 'json.results[0].name'], [putSpot, 'value'], { at: 0 });
    wire([weather, 'json.current_units.temperature_2m'], [putTemp, 'value'], { at: 1 });
    wire([weather, 'json.current.temperature_2m'], [putTemp, 'value'], { at: 0 });
    wire([weather, 'json.current.relative_humidity_2m'], [putWind, 'value'], { at: 'Wind:  km/h. Humidity: '.length });
    wire([weather, 'json.current.wind_speed_10m'], [putWind, 'value'], { at: 'Wind: '.length });
    wire([geo, 'json.results[0].name'], [say, 'text'], { at: 'Got the weather for '.length });
    wire([place, 'value'], [none, 'value'], { at: 'No place called "'.length });
    pin(geo, 'url', 'Place search address');
    pin(weather, 'url', 'Weather address');
  });
  finish(p);
}

// 12.02 Product finder
{
  const SEARCH = `${SHOP}/search?limit=8&select=title,price,rating,stock,thumbnail,description&q=`;
  const p = kit.page({
    file: 'factory-12-02-product-finder',
    title: '12.02 · Product finder',
    chapter: 12,
    group: GROUP,
    description: 'Type a word and press Find: the products for that word fill a table, and a click on a row shows its picture and description.',
    note: `Chapter 12, Small complete tools. ${DUMMY} Three insides to visit: the button (search, fill the table, reset the details), the table (rowClicked fills the details panel) and the text box (Enter presses the button).`,
  });
  kit.card(p, {
    title: 'Product finder: a search, a table of results, details of one.',
    for: 'finding one thing among many and reading more about it.',
    in: 'a search word, then a click on a row.',
    out: 'a table of matches, and the picture and text of the clicked one.',
    when: 'a site has a search address and each result has more to show.',
  });
  kit.part(p, { id: 'word', type: 'textbox', value: 'phone', placeholder: 'A word, like phone or oil', remember: false, note: 'The word to search for. Enter does the same as the button.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Find', style: 'primary', note: 'Go inside: the search word goes into the address, the products into the table, and the details are reset.', x: 13, y: 0, w: 6 });
  kit.part(p, {
    id: 'found',
    type: 'table',
    columns: [{ key: 'title', title: 'Product' }, { key: 'price', title: 'Price' }, { key: 'rating', title: 'Rating' }],
    empty: 'No products here. Type a word and press Find.',
    note: 'The products found. Go inside: rowClicked fills the Details panel from the clicked row.',
    x: 0, y: 2, w: 30, h: 7,
  });
  kit.part(p, { id: 'details', type: 'panel', title: 'Details', note: 'Holds the picture, the name and the description of the clicked product.', x: 0, y: 10, w: 30, h: 8 });
  kit.part(p, { id: 'pic', type: 'image', fit: 'contain', alt: 'The picture of the clicked product', note: 'The picture of the clicked product. Hidden until a row is clicked.', x: 1, y: 12, w: 6, h: 5 });
  kit.part(p, { id: 'name', type: 'label', text: 'Click a row to see it here.', look: { bold: true }, note: 'The name of the clicked product and how many are in stock.', x: 8, y: 12, w: 21 });
  kit.part(p, { id: 'about', type: 'label', text: '', note: 'The description of the clicked product: a field the table has no column for.', x: 8, y: 13, w: 21, h: 4 });
  kit.part(p, { ...STATUS, y: 19 });
  enterPresses(p, 'word', 'go');
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const word = add('ref', { target: 'word', note: 'The word typed in the text box.' }, 40, 260);
    const call = add('request', { url: SEARCH, note: 'Searches the shop for the word. At most eight products come back, under "products".' }, 320, 80);
    const put = add('set', { target: 'found', note: 'Puts the products into the table.' }, 580, 80);
    const noPic = add('set', { target: 'pic', value: '', note: 'Takes the old picture away: the details belong to the last search.' }, 840, 80);
    const hint = add('set', { target: 'name', value: 'Click a row to see it here.', note: 'Puts the hint back where the name goes.' }, 1100, 80);
    const noAbout = add('set', { target: 'about', value: '', note: 'Empties the old description.' }, 1360, 80);
    const say = add('status', { text: 'The shop has  products for "". Click a row.', note: 'Says how many products the shop has for the word.' }, 1620, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([put, 'done'], [noPic, 'run']);
    wire([noPic, 'done'], [hint, 'run']);
    wire([hint, 'done'], [noAbout, 'run']);
    wire([noAbout, 'done'], [say, 'run']);
    wire([word, 'value'], [call, 'url'], { at: SEARCH.length });
    wire([call, 'json.products'], [put, 'value']);
    wire([word, 'value'], [say, 'text'], { at: 'The shop has  products for "'.length });
    wire([call, 'json.total'], [say, 'text'], { at: 'The shop has '.length });
    pin(call, 'url', 'Search address');
  });
  kit.inside(p, 'found', ({ add, wire, SELF }) => {
    const putPic = add('set', { target: 'pic', note: 'The picture address of the clicked row, into the picture.' }, 320, 80);
    const putName = add('set', { target: 'name', value: ' ( in stock)', note: 'The name and the stock of the clicked row, into the bold label.' }, 580, 80);
    const putAbout = add('set', { target: 'about', note: 'The description of the clicked row, into the last label.' }, 840, 80);
    wire([SELF, 'rowClicked'], [putPic, 'run']);
    wire([putPic, 'done'], [putName, 'run']);
    wire([putName, 'done'], [putAbout, 'run']);
    wire([SELF, 'selected.thumbnail'], [putPic, 'value']);
    wire([SELF, 'selected.stock'], [putName, 'value'], { at: ' ('.length });
    wire([SELF, 'selected.title'], [putName, 'value'], { at: 0 });
    wire([SELF, 'selected.description'], [putAbout, 'value']);
  });
  finish(p);
}

// 12.03 Look up a word
{
  const WIKI = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
  const p = kit.page({
    file: 'factory-12-03-look-up-a-word',
    title: '12.03 · Look up a word',
    chapter: 12,
    group: GROUP,
    description: 'Type a word and press Look up: a short summary of it shows up with a picture and a link to the whole article.',
    note: 'Chapter 12, Small complete tools. Wikipedia\'s summary address (en.wikipedia.org/api/rest_v1/page/summary/) is public, no key, no sign-in. Inside the button, the call keeps going if it fails and a Choose gives the title or a "nothing found" line, so a word with no article empties the card. Try a thing, like Banana or Golden Gate Bridge.',
  });
  kit.card(p, {
    title: 'Look up a word: a summary, a picture and a link.',
    for: 'a quick look at what a word means, without leaving the page.',
    in: 'a typed word: the title of an article.',
    out: 'its title, a one-line description, a summary, a picture, a link.',
    when: 'one call gives several fields and each belongs in its own part.',
  });
  kit.part(p, { id: 'word', type: 'textbox', value: 'Banana', placeholder: 'A thing, like Banana', remember: false, note: 'The word to look up. Enter does the same as the button.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Look up', style: 'primary', note: 'Go inside: one call, a Choose for the title, then five Put into a part.', x: 13, y: 0, w: 6 });
  kit.part(p, { id: 'head', type: 'label', text: 'Nothing looked up yet.', look: { size: 18, bold: true }, note: 'The title of the article, or a line that says nothing was found.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'short', type: 'label', text: '', look: { italic: true }, note: 'The one-line description of the article.', x: 0, y: 3, w: 30 });
  kit.part(p, { id: 'pic', type: 'image', fit: 'contain', alt: 'The picture of the article', note: 'The picture of the article. Hidden while there is none.', x: 0, y: 5, w: 10, h: 7 });
  kit.part(p, { id: 'text', type: 'label', text: '', note: 'The summary: the first lines of the article. It is ten rows tall, so a long summary fits.', x: 11, y: 5, w: 19, h: 10 });
  kit.part(p, { id: 'more', type: 'link', text: 'Read the whole article', url: 'https://en.wikipedia.org/wiki/Main_Page', note: 'Opens the article in a new tab. It starts at the front page of Wikipedia. After a look-up its address comes from the answer.', x: 0, y: 16, w: 12 });
  kit.part(p, { ...STATUS, y: 18 });
  enterPresses(p, 'word', 'go');
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const word = add('ref', { target: 'word', note: 'The word typed in the text box.' }, 40, 260);
    const call = add('request', { url: WIKI, continueOnError: true, note: 'Asks for the summary of the article with that title. It keeps going if there is none, so the card can say so.' }, 320, 80);
    const title = add('choose', { else: 'Nothing found for that word. Check the spelling and the capitals.', note: 'Gives the title when the call went well. Otherwise gives the "nothing found" line.' }, 580, 240);
    const putHead = add('set', { target: 'head', note: 'What Choose gave, into the big label.' }, 840, 80);
    const putShort = add('set', { target: 'short', note: 'The one-line description, into the second label.' }, 1100, 80);
    const putPic = add('set', { target: 'pic', note: 'The picture address, into the picture.' }, 1360, 80);
    const putText = add('set', { target: 'text', note: 'The summary, into the wide label.' }, 1620, 80);
    const putMore = add('set', { target: 'more', note: 'The address of the whole article, into the link.' }, 1880, 80);
    const say = add('status', { text: 'Looked up "".', note: 'Says which word was looked up, in the status bar.' }, 2140, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [putHead, 'run']);
    wire([putHead, 'done'], [putShort, 'run']);
    wire([putShort, 'done'], [putPic, 'run']);
    wire([putPic, 'done'], [putText, 'run']);
    wire([putText, 'done'], [putMore, 'run']);
    wire([putMore, 'done'], [say, 'run']);
    wire([word, 'value'], [call, 'url'], { at: WIKI.length });
    wire([call, 'ok'], [title, 'if']);
    wire([call, 'json.title'], [title, 'then']);
    wire([title, 'value'], [putHead, 'value']);
    wire([call, 'json.description'], [putShort, 'value']);
    wire([call, 'json.thumbnail.source'], [putPic, 'value']);
    wire([call, 'json.extract'], [putText, 'value']);
    wire([call, 'json.content_urls.desktop.page'], [putMore, 'value']);
    wire([word, 'value'], [say, 'text'], { at: 'Looked up "'.length });
    pin(call, 'url', 'Address');
  });
  finish(p);
}

// 12.04 To-do counter
{
  const TODOS = 'https://jsonplaceholder.typicode.com/todos?userId=';
  const p = kit.page({
    file: 'factory-12-04-to-do-counter',
    title: '12.04 · To-do counter',
    chapter: 12,
    group: GROUP,
    description: 'Pick a person and press Count: a badge says how many of their to-dos are done, a bar shows the share, and a table lists what is left.',
    note: `Chapter 12, Small complete tools. ${PLACEHOLDER} Inside the button, one list goes two ways: a Filter keeps the done rows for a Count, another Filter keeps the rows still to do for the table. Multiply, Divide and Round turn the two counts into a percent for the bar.`,
  });
  kit.card(p, {
    title: 'To-do counter: how much of a list is done.',
    for: 'the score of a list whose rows have a yes or no field.',
    in: 'the number of a person, picked in the dropdown.',
    out: 'done and total as numbers, the share as a bar, the rest as rows.',
    when: 'a list has a done field and you want the score, not every row.',
  });
  kit.part(p, { id: 'whoLabel', type: 'label', text: 'Person number', note: 'Says what the dropdown is for.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'who', type: 'dropdown', options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], value: '1', remember: false, note: 'Whose to-dos to count: one of ten made-up people.', x: 6, y: 0, w: 4 });
  kit.part(p, { id: 'go', type: 'button', text: 'Count', style: 'primary', note: 'Go inside: one call, two Filters, two Counts and a little math feed the badge, the bar and the table.', x: 11, y: 0, w: 6 });
  kit.part(p, { id: 'score', type: 'badge', text: 'Not counted yet', tone: 'green', note: 'How many are done, out of how many.', x: 18, y: 0, w: 12 });
  kit.part(p, { id: 'bar', type: 'progress', value: 0, max: 100, showText: true, note: 'The share that is done, as a percent from 0 to 100.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'rest', type: 'table', columns: [{ key: 'title', title: 'Still to do' }], empty: 'Nothing to show yet. Press Count.', note: 'The to-dos that are not done yet.', x: 0, y: 4, w: 30, h: 8 });
  kit.part(p, { ...STATUS, y: 13 });
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const who = add('ref', { target: 'who', note: 'The person number chosen in the dropdown.' }, 40, 260);
    const call = add('request', { url: TODOS, note: 'Asks for the to-dos of that person. The answer is a list. Each row has "completed": true or false.' }, 320, 80);
    const doneRows = add('where', { field: 'completed', op: 'is', value: 'true', note: 'Keeps the rows that are done.' }, 580, 240);
    const openRows = add('where', { field: 'completed', op: 'is', value: 'false', note: 'Keeps the rows that are still to do.' }, 580, 400);
    const putRest = add('set', { target: 'rest', note: 'The rows still to do, into the table.' }, 840, 80);
    const doneCount = add('count', { note: 'How many are done.' }, 840, 240);
    const allCount = add('count', { note: 'How many there are in all.' }, 840, 400);
    const putScore = add('set', { target: 'score', value: ' of  done', note: 'Both counts, into the badge.' }, 1100, 80);
    const times = add('multiply', { b: '100', note: 'The done count times 100.' }, 1100, 240);
    const share = add('divide', { note: 'Divided by the count of all: the percent that is done.' }, 1360, 240);
    const whole = add('round', { note: 'Rounds the percent to a whole number. With 20 to-dos it already is one. With 7 it would not be.' }, 1620, 240);
    const putBar = add('set', { target: 'bar', note: 'The percent, into the bar.' }, 1880, 80);
    const say = add('status', { text: 'Counted the to-dos of person .', note: 'Says whose to-dos were counted, in the status bar.' }, 2140, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [putRest, 'run']);
    wire([putRest, 'done'], [putScore, 'run']);
    wire([putScore, 'done'], [putBar, 'run']);
    wire([putBar, 'done'], [say, 'run']);
    wire([who, 'value'], [call, 'url'], { at: TODOS.length });
    wire([call, 'json'], [doneRows, 'list']);
    wire([call, 'json'], [openRows, 'list']);
    wire([call, 'json'], [allCount, 'list']);
    wire([doneRows, 'value'], [doneCount, 'list']);
    wire([openRows, 'value'], [putRest, 'value']);
    wire([allCount, 'value'], [putScore, 'value'], { at: ' of '.length });
    wire([doneCount, 'value'], [putScore, 'value'], { at: 0 });
    wire([doneCount, 'value'], [times, 'a']);
    wire([times, 'value'], [share, 'a']);
    wire([allCount, 'value'], [share, 'b']);
    wire([share, 'value'], [whole, 'value']);
    wire([whole, 'value'], [putBar, 'value']);
    wire([who, 'value'], [say, 'text'], { at: 'Counted the to-dos of person '.length });
    pin(call, 'url', 'Address');
  });
  finish(p);
}

console.log(made.map((m) => `ok  ${m.name}  (${m.parts} parts, ${m.nodes} components inside)`).join('\n'));
console.log(`${made.length} presets of chapter 12 written to ${OUT}, all checks passed.`);
