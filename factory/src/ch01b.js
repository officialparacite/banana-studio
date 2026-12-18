// ch01b.js: presets 5 to 8 of chapter 01 (the second half of ch01.js, which loads this file).
// Run the chapter with: node factory/src/ch01.js
'use strict';
const { preset, GRAY, PICTURE } = require('./ch01');

// Made-up people for the table.
const PEOPLE = [
  { name: 'Ada Moreau', city: 'Lyon', tickets: 3 },
  { name: 'Ben Okoro', city: 'Leeds', tickets: 0 },
  { name: 'Chloe Tanaka', city: 'Osaka', tickets: 5 },
];

preset('05-table-and-json-box', 'Table and JSON box',
  'A JSON box that holds a list of three made-up people, and a table that shows the same list as rows.',
  'Chapter 1, Parts and looks. The JSON box shows a value just as it is; the table shows a list as rows, with the columns you pick. Here the table\'s Rows name the JSON box in double braces, so it shows that list. Press Run and click a row: the label names it.',
  { title: 'Table and JSON box: showing a list.',
    for: 'showing data: a list as rows, or any value as it is.',
    in: 'a list of things with named fields, such as name and city.',
    out: 'the rows, and the row that was clicked (its "selected").',
    when: 'rows for people to read: a table. To look into a value: a JSON box.' },
  (p, part) => {
    part({ id: 'people', type: 'json', value: PEOPLE, note: 'A JSON box holding a list of three people. It shows the value exactly as it is, fields and all.', x: 0, y: 0, w: 12, h: 8 });
    part({ id: 'team', type: 'table', rows: '{{people}}', columns: [{ key: 'name', title: 'Name' }, { key: 'city', title: 'City' }, { key: 'tickets', title: 'Open tickets' }], empty: 'No rows yet', note: 'Shows the list in the JSON box as rows. Columns picks the fields and gives each a title.', x: 13, y: 0, w: 17, h: 6 });
    part({ id: 'picked', type: 'label', text: 'Clicked: {{team.selected.name | default(\'no row yet\')}}', look: GRAY, note: 'Names the clicked row: the table keeps it as "selected".', x: 13, y: 7, w: 17 });
  });

preset('06-image-and-progress-bar', 'Image and progress bar',
  'One picture shown two ways (whole, and filling its box), and two progress bars: one fixed, one that follows a text box.',
  'Chapter 1, Parts and looks. The picture is a public one from Wikimedia Commons (the thumbnail of Wikipedia\'s Banana article). Look at Fit on the two images, and at Value and Out of on the bars. Press Run and change the number in the box: the second bar follows.',
  { title: 'Image and progress bar: a picture, and how far along.',
    for: 'showing a picture by its address, and a part of a whole.',
    in: 'an https address for the image. A value and a maximum for the bar.',
    out: 'the picture. A filled bar, with the percent beside it if you like.',
    when: 'a look says more than words. For an exact number, use a label.' },
  (p, part) => {
    part({ id: 'whole', type: 'image', src: PICTURE, fit: 'contain', alt: 'Bananas of several kinds', note: 'Fit is contain: the whole picture shows, with room left over at the sides.', x: 0, y: 0, w: 14, h: 6 });
    part({ id: 'filled', type: 'image', src: PICTURE, fit: 'cover', alt: 'Bananas of several kinds, cut to fill the box', note: 'Fit is cover: the picture fills the box, and its edges are cut off.', x: 16, y: 0, w: 14, h: 6 });
    part({ id: 'fixed', type: 'progress', value: 40, max: 100, showText: false, note: 'A fixed bar: 40 out of 100, with the percent text turned off.', x: 0, y: 7, w: 30 });
    part({ id: 'done', type: 'textbox', value: '4', placeholder: 'Done, 0 to 12', remember: false, note: 'How many of 12 are done. The bar beside it reads this box.', x: 0, y: 9, w: 8 });
    part({ id: 'bar', type: 'progress', value: '{{done}}', max: 12, note: 'Value names the box in double braces and Out of is 12, so 4 shows as 33%.', x: 9, y: 9, w: 21 });
  });

preset('07-panels-group-boxes-dividers', 'Panels, group boxes, dividers',
  'A panel and a group box, each holding one part, with a divider and a label under them.',
  'Chapter 1, Parts and looks. In Design, drag the panel or the group box: the part inside moves with it, because its cells lie fully inside. The divider is only a line; its look sets the color and how thick it is.',
  { title: 'Panels, group boxes, dividers: keeping parts together.',
    for: 'putting parts that belong together in one frame.',
    in: 'a Title. Parts dropped fully inside move with the frame.',
    out: 'nothing: these hold other parts and have no value.',
    when: 'a page has more than one topic. A tiny page needs none.' },
  (p, part) => {
    part({ id: 'trip', type: 'panel', title: 'Trip', note: 'A panel: a card whose first row is its title bar, so parts start two rows down.', x: 0, y: 0, w: 14, h: 5 });
    part({ id: 'tripText', type: 'label', text: 'Lisbon to Porto, by train.', note: 'Sits fully inside the panel, so it moves with it.', x: 1, y: 2, w: 12, h: 2 });
    part({ id: 'options', type: 'groupbox', title: 'Options', note: 'A group box: a thin frame with its title on the top edge. Parts start one row down.', x: 15, y: 0, w: 15, h: 5 });
    part({ id: 'seat', type: 'checkbox', text: 'Window seat', value: true, remember: false, note: 'Sits fully inside the group box, so it moves with it.', x: 16, y: 2, w: 13 });
    part({ id: 'line', type: 'divider', look: { border: '#c98a00', borderWidth: 2 }, note: 'A divider: one line across. Its look gives the color and a thickness of 2.', x: 0, y: 6, w: 30 });
    part({ id: 'below', type: 'label', text: 'Under the line: a part that belongs to neither frame.', look: GRAY, note: 'A label outside both frames. It stays put when they move.', x: 0, y: 7, w: 30 });
  });

preset('08-colors-sizes-and-looks', 'Colors, sizes and the Look sections',
  'The page has a look of its own (accent, background, corners, font), and three parts add a look on top of it.',
  'Chapter 1, Parts and looks. In Design, click an empty spot and open the page\'s Look: the main button and the text box take their color, corners and font from it. Then click the first three parts and open each one\'s Look to see what it changes.',
  { title: 'Colors, sizes and the Look sections: how things look.',
    for: 'changing color, text size, corners, borders and shadow.',
    in: 'the Look of the page (for every part) or of one part (for itself).',
    out: 'the same parts, looking different. Values and clicks stay as they were.',
    when: 'set the page\'s Look first. Style one part only to make it stand out.' },
  (p, part) => {
    p.look = { accent: '#0f766e', background: '#f8fafc', radius: 14, font: 'rounded' };
    part({ id: 'big', type: 'label', text: 'Big, bold and centered', look: { size: 22, bold: true, align: 'center', color: '#0f766e' }, note: 'Its look: text size 22, bold, centered, in a color.', x: 0, y: 0, w: 30, h: 2 });
    part({ id: 'boxed', type: 'label', text: 'A background, a border, round corners and a soft shadow.', look: { background: '#ecfeff', border: '#06b6d4', borderWidth: 2, radius: 12, shadow: 'soft', italic: true }, note: 'Its look: background, border color and width, corner radius, shadow, italic.', x: 0, y: 3, w: 30, h: 2 });
    part({ id: 'own', type: 'button', text: 'Colors of its own', look: { background: '#7c3aed', color: '#ffffff', hover: '#5b21b6', radius: 20, bold: true }, note: 'Its look: a background, a text color, another color while the pointer is over it, rounder corners.', x: 0, y: 6, w: 10 });
    part({ id: 'main', type: 'button', text: 'The page\'s accent', style: 'primary', note: 'No look of its own: a main button takes the page\'s accent color, corners and font.', x: 11, y: 6, w: 9 });
    part({ id: 'box', type: 'textbox', placeholder: 'Follows the page', remember: false, note: 'No look of its own: its corners and font come from the page\'s look.', x: 21, y: 6, w: 9 });
  });
