// ch02b.js: presets 4 to 6 of chapter 02 (the second half of ch02.js, which loads this file).
// Run the chapter with: node factory/src/ch02.js
'use strict';
const kit = require('./kit');
const { preset, QUIET } = require('./ch02');

// Made-up people for the table.
const PEOPLE = [
  { name: 'Ada Moreau', city: 'Lyon' },
  { name: 'Ben Okoro', city: 'Leeds' },
  { name: 'Chloe Tanaka', city: 'Osaka' },
];

preset('04-table-row-clicked', 'A table\'s row clicked', 'team', 'rowClicked',
  'A table whose "row clicked" is wired to Put into a part, so a label names the person in the clicked row.',
  'Chapter 2, Going inside: events. Press Run and click a row: the label names that person. Go inside the table: "row clicked" runs Put into a part, and the name field of the clicked row is wired into its Value. The second, lower wire is not an event: it only gives the table its rows, from the JSON box.',
  { title: 'A table\'s row clicked: when a row is clicked, do this.',
    for: 'acting on the one row a person picks from a list.',
    in: 'a click on a row: the event "row clicked", and the clicked row.',
    out: 'whatever is wired to it runs. Here: the row\'s name goes into a label.',
    when: 'rows lead somewhere: details, a link. Not for rows only to read.' },
  (p, part) => {
    part({ id: 'team', type: 'table', columns: [{ key: 'name', title: 'Name' }, { key: 'city', title: 'City' }], empty: 'No rows yet', note: 'Go inside: its "row clicked" is wired to Put into a part.', x: 0, y: 0, w: 17, h: 6 });
    part({ id: 'people', type: 'json', value: PEOPLE, note: 'Three made-up people. The table takes its rows from this box.', x: 18, y: 0, w: 12, h: 6 });
    part({ id: 'picked', type: 'label', text: 'No row clicked yet.', note: 'Gets "You clicked ..." with the name in the clicked row.', x: 0, y: 7, w: 30 });
    part({ id: 'status', type: 'status', text: QUIET, note: 'Stays quiet here: Put into a part writes no line. An error would show up in it.', x: 0, y: 9, w: 30, h: 3 });
    kit.inside(p, 'team', ({ add, wire, SELF }) => {
      const put = add('set', { target: 'picked', value: 'You clicked ', note: 'Puts "You clicked " and the name in the clicked row into the label.' }, 320, 80);
      const rows = add('ref', { target: 'people', note: 'The list in the JSON box. It is wired into the table\'s Rows, so the table has something to click.' }, 40, 220);
      wire([SELF, 'rowClicked'], [put, 'run']);
      wire([SELF, 'selected.name'], [put, 'value'], { at: 'You clicked '.length });
      wire([rows, 'value'], [SELF, 'rows']);
    });
  });

preset('05-page-opened', 'The page\'s opened', kit.PAGE, 'opened',
  'The page\'s own "opened" is wired to Put into a part, so a label is filled in by itself when the page opens.',
  'Chapter 2, Going inside: events. Press Run: the label is filled in at once, with nobody clicking. The page has an inside of its own: in Design, click an empty spot of the page and choose Go inside. There, "opened" runs Put into a part.',
  { title: 'The page\'s opened: when the page opens, do this.',
    for: 'work that should run by itself, once, at the start.',
    in: 'nothing from the person: the page gives the event "opened".',
    out: 'whatever is wired to it runs. Here: a label gets the time of opening.',
    when: 'the page should arrive ready. Not for work that changes data.' },
  (p, part) => {
    part({ id: 'shown', type: 'label', text: 'Waiting for the page to open.', note: 'Gets "Opened at ..." once, when the page opens.', x: 0, y: 0, w: 30 });
    part({ id: 'status', type: 'status', text: QUIET, note: 'Stays quiet here: Put into a part writes no line. An error would show up in it.', x: 0, y: 2, w: 30, h: 3 });
    kit.inside(p, kit.PAGE, ({ add, wire, SELF }) => {
      const put = add('set', { target: 'shown', value: 'Opened at {{now | date(\'HH:mm:ss\')}}. This ran by itself, once.', note: 'Puts the time the page opened into the label.' }, 320, 80);
      wire([SELF, 'opened'], [put, 'run']);
    });
  });

preset('06-page-timer', 'The page\'s timer', kit.PAGE, 'timer',
  'The page\'s own timer is wired to a Status line, so a new line with the time shows up every six seconds.',
  'Chapter 2, Going inside: events. Press Run and wait: every six seconds a line is added to the status bar. The page\'s settings hold how often (Every: 0.1 minutes here, so you need not wait long; a real page would use minutes). Go inside the page: "every few minutes" runs a Status line.',
  { title: 'The page\'s timer: every so often, do this.',
    for: 'work that repeats while the page stays open.',
    in: 'nothing from the person: the page gives the event "every few minutes".',
    out: 'whatever is wired to it runs, again and again. Here: a Status line.',
    when: 'something should stay fresh, like a count. Not for changing data.' },
  (p, part) => {
    p.every = 0.1;
    part({ id: 'hint', type: 'label', text: 'Wait six seconds. Each time the timer goes off, a line is added below.', note: 'Says what to wait for. The timer itself is the page\'s: there is no part for it.', x: 0, y: 0, w: 30 });
    part({ id: 'status', type: 'status', text: 'Nothing has run yet. The first line comes after six seconds.', note: 'Shows a new line each time the timer goes off, newest first.', x: 0, y: 2, w: 30, h: 4 });
    kit.inside(p, kit.PAGE, ({ add, wire, SELF }) => {
      const say = add('status', { text: 'The timer went off at {{now | date(\'HH:mm:ss\')}}.', note: 'Writes the time in the status bar, each time the timer goes off.' }, 320, 80);
      wire([SELF, 'timer'], [say, 'run']);
    });
  });
