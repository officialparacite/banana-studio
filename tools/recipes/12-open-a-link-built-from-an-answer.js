// Open a link built from an answer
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
