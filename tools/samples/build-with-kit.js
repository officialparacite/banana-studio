// A page built with the kit. The kit compiles, checks (model and check-page --strict) and saves in one call.
//   node build-with-kit.js [out folder]      run it from the Banana Studio folder, or set BANANA_KIT
'use strict';
const path = require('node:path');
const kit = require(process.env.BANANA_KIT || path.join(process.cwd(), 'factory', 'src', 'kit.js'));

const p = kit.page({ file: 'factory-90-00-weather-now', title: 'Weather now', group: 'My tools',
  description: 'Press the button to see the temperature in Lisbon right now.',
  note: 'Go inside the button: its click runs a call, and the temperature from the answer fills a gap in the label\'s sentence.' });
kit.card(p, { for: 'one number from a public weather service.', in: 'nothing: the place is fixed in the address.', out: 'a sentence with the temperature.', when: 'you want the smallest page that calls something.' });
kit.part(p, { id: 'ask', type: 'button', text: 'How warm is it?', style: 'primary', note: 'Fetches the weather.', x: 0, y: 0, w: 9 });
kit.part(p, { id: 'answer', type: 'label', text: 'Press the button.', look: { size: 18, bold: true }, note: 'Shows the temperature.', x: 0, y: 2, w: 30 });
kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
kit.inside(p, 'ask', ({ add, wire, SELF }) => {
  const call = add('request', { url: 'https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.14&current=temperature_2m', note: 'Gets the weather in Lisbon.' }, 320, 80);
  const put = add('set', { target: 'answer', value: 'It is  degrees in Lisbon.', note: 'Puts the sentence into the label.' }, 620, 80);
  wire([SELF, 'clicked'], [call, 'run']);
  wire([call, 'json.current.temperature_2m'], [put, 'value'], { at: 'It is '.length });
});
const saved = kit.save(p, process.argv[2] || path.join(kit.REPO, 'pages'));
console.log(`wrote ${saved.file}\n${saved.check}`);
