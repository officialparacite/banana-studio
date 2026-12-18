// Chapter 11, "Parts on an existing site": six small presets of kind "site", made with kit.js and checked.
//   node factory/src/ch11.js [out folder, default: factory/]
// Re-runnable: each run writes the same files again. 11.01 to 11.05 run on English Wikipedia articles,
// 11.06 on the front page of Hacker News. In the builder, site components only say what they would do:
// each page note says to Export, install, and open a matching page.
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { verify } = require('./verify');

const OUT = process.argv[2] || path.join(__dirname, '..');
const GROUP = 'Factory 11 · Parts on an existing site';
const WIKI = { host: 'https://en.wikipedia.org', match: ['https://en.wikipedia.org/wiki/*'], designUrl: 'https://en.wikipedia.org/wiki/Banana' };
const TRY = ' In the builder, press "Design on the site" to see where the part sits. To try it for real: Export, install, and open any article of English Wikipedia.';
const made = [];
const done = (p) => made.push(verify(kit.save(p, OUT).file));

// 11.01 A button placed in the page, next to an element.
{
  const p = kit.page({
    file: 'factory-11-01-a-button-in-the-page',
    title: '11.01 · A button in the page',
    group: GROUP,
    site: WIKI,
    description: 'On a Wikipedia article, a button sits right after the title and copies the article\'s address.',
    note: `Chapter 11, Parts on an existing site. Select the button and look at "On the site" in its Settings: In the page, next to #firstHeading (the article's title), after it. It becomes part of the site's page: it sits in the title's row and the site makes room for it.${TRY}`,
  });
  kit.card(p, {
    title: 'In the page: a part next to one of the site\'s own elements.',
    for: 'a control that belongs to something the site shows.',
    in: 'a selector for the element (#firstHeading) and a side: after.',
    out: 'the button, as part of the page, right after the title.',
    when: 'the part is about one element. For a tool about the whole page, see 11.03.',
    status: true,
  });
  kit.part(p, { id: 'copyAddress', type: 'button', text: 'Copy this address', note: 'Placed in the page, after the article\'s title. Go inside: it copies the page address.', x: 0, y: 0, w: 9, place: { mode: 'in', anchor: '#firstHeading', where: 'after' } });
  kit.inside(p, 'copyAddress', ({ add, wire, SELF }) => {
    const here = add('site', { note: 'The address of the article the button sits on.' }, 40, 240);
    const copy = add('copy', { note: 'Copies the article\'s address to the clipboard.' }, 320, 80);
    wire([SELF, 'clicked'], [copy, 'run']);
    wire([here, 'url'], [copy, 'value']);
  });
  done(p);
}

// 11.02 A floating part.
{
  const API = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
  const p = kit.page({
    file: 'factory-11-02-a-floating-part',
    title: '11.02 · A floating part',
    group: GROUP,
    site: WIKI,
    description: 'On a Wikipedia article, a small link hangs just above the title and opens the article\'s summary as data.',
    note: `Chapter 11, Parts on an existing site. Select the link and look at "On the site": Floating, over #firstHeading, 26 pixels up from its top left corner. It moves with the title and pushes nothing aside. Go inside the link: Page address gives the article's name, and Join text builds the link's address from it.${TRY}`,
  });
  kit.card(p, {
    title: 'Floating: a part that hangs over an element.',
    for: 'a small extra that must not move the site\'s content.',
    in: 'a selector for the element, and how far across and down from its corner.',
    out: 'the link, over the page, moving with the title.',
    when: 'the site\'s layout is tight. If the part may push content aside, see 11.01.',
  });
  kit.part(p, { id: 'asData', type: 'link', text: 'This article as data', url: `${API}Banana`, note: 'Floats just above the article\'s title. Go inside: its address is built from the page address.', x: 0, y: 0, w: 9, place: { mode: 'float', anchor: '#firstHeading', dx: 0, dy: -26 } });
  kit.inside(p, 'asData', ({ add, wire, SELF }) => {
    const here = add('site', { note: 'The address of the article, in pieces. Counted from 0, piece 1 is its name, like Banana.' }, 40, 80);
    const join = add('join', { text: API, note: 'The summary address of Wikipedia, with the article\'s name in the gap at its end.' }, 320, 80);
    wire([here, 'parts[1]'], [join, 'text'], { at: API.length });
    wire([join, 'value'], [SELF, 'url']);
  });
  done(p);
}

// 11.03 A part that stays on screen.
{
  const p = kit.page({
    file: 'factory-11-03-a-part-that-stays-on-screen',
    title: '11.03 · A part that stays on screen',
    group: GROUP,
    site: WIKI,
    description: 'On a Wikipedia article, two buttons stay in the bottom left corner while you scroll: one hides the footnote marks, one shows them again.',
    note: `Chapter 11, Parts on an existing site. Select a button and look at "On the site": On screen, 20 pixels from the left, and 20 or 64 from the bottom. Scroll the article: the buttons stay. Inside each is one component: Hide, or Show again, with the selector sup.reference (every footnote mark).${TRY}`,
  });
  kit.card(p, {
    title: 'On screen: a part that stays put while the page scrolls.',
    for: 'a tool you want at hand anywhere on a long page.',
    in: 'a corner and two distances in pixels.',
    out: 'the buttons, in the same spot of the window all the time.',
    when: 'the part is about the whole page. It can\'t break the site\'s layout.',
    status: true,
  });
  kit.part(p, { id: 'hideMarks', type: 'button', text: 'Hide footnote marks', style: 'primary', note: 'Stays in the bottom left corner. Go inside: Hide, for every footnote mark.', x: 0, y: 0, w: 10, place: { mode: 'fixed', left: 20, bottom: 64 } });
  kit.part(p, { id: 'showMarks', type: 'button', text: 'Show them again', note: 'Stays just under the first button. Go inside: Show again, for the same marks.', x: 0, y: 2, w: 10, place: { mode: 'fixed', left: 20, bottom: 20 } });
  kit.inside(p, 'hideMarks', ({ add, wire, SELF }) => {
    const hide = add('hide', { selector: 'sup.reference', note: 'Hides every footnote mark of the article, like [1] and [2].' }, 320, 80);
    wire([SELF, 'clicked'], [hide, 'run']);
  });
  kit.inside(p, 'showMarks', ({ add, wire, SELF }) => {
    const show = add('show', { selector: 'sup.reference', note: 'Brings the footnote marks back as they were.' }, 320, 80);
    wire([SELF, 'clicked'], [show, 'run']);
  });
  done(p);
}

require('./ch11b')({ kit, done, GROUP, WIKI, TRY });

for (const m of made) console.log(`${m.name}: ${m.parts} parts, ${m.nodes} inside. ${m.check}`);
console.log(`chapter 11: ${made.length} presets made and checked.`);
