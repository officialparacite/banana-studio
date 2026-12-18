// Chapter 11, second half (11.04 to 11.06). Run through ch11.js, not on its own.
'use strict';

module.exports = ({ kit, done, GROUP, WIKI, TRY }) => {
  // 11.04 Reading a text from the site into a part.
  {
    const p = kit.page({
      file: 'factory-11-04-read-a-text-from-the-site',
      title: '11.04 · Read a text from the site',
      group: GROUP,
      site: WIKI,
      description: 'On a Wikipedia article, a label in the corner shows the title it read from the page.',
      note: `Chapter 11, Parts on an existing site. This logic is inside the page, not inside a part: click an empty spot of the board and Go inside. When the page opens, Read from the site takes the text of #firstHeading, and a wire carries it into the label. The selector is pinned as "What to read". In the builder the component only says what it would read, so the label keeps its first text there.${TRY}`,
    });
    kit.card(p, {
      title: 'Read from the site: take a text the site shows.',
      for: 'using something that is on the site\'s page in your own parts.',
      in: 'a selector: #firstHeading, the article\'s title.',
      out: 'the text of the first match, on the "value" dot.',
      when: 'no call gives the value. If the site has an API for it, call that instead.',
      status: true,
    });
    kit.part(p, { id: 'seen', type: 'label', text: 'The title shows here on the site.', look: { bold: true }, note: 'Stays in the bottom left corner. Gets the title that was read from the page.', x: 0, y: 0, w: 18, place: { mode: 'fixed', left: 20, bottom: 20 } });
    kit.inside(p, kit.PAGE, ({ add, wire, pin, SELF }) => {
      const read = add('read', { selector: '#firstHeading', note: 'Reads the article\'s title from the site\'s page.' }, 320, 80);
      const put = add('set', { target: 'seen', value: 'You are reading: ', note: 'Puts the title that was read into the label, after "You are reading: ".' }, 600, 80);
      wire([SELF, 'opened'], [read, 'run']);
      wire([read, 'done'], [put, 'run']);
      wire([read, 'value'], [put, 'value'], { at: 'You are reading: '.length });
      pin(read, 'selector', 'What to read');
    });
    done(p);
  }

  // 11.05 Highlighting and filtering what the site shows.
  {
    const PARAS = '#mw-content-text p';
    const p = kit.page({
      file: 'factory-11-05-highlight-and-filter',
      title: '11.05 · Highlight and filter',
      group: GROUP,
      site: WIKI,
      description: 'On a Wikipedia article, type a word: one button colors the paragraphs that have it, the other hides the paragraphs that don\'t.',
      note: `Chapter 11, Parts on an existing site. Go inside each button. Both work on the same selector, #mw-content-text p (every paragraph of the article), and both take the word from the text box by a wire. Highlight colors the matches and leaves the rest. Filter the site hides the rest. To get every paragraph back, empty the box and press Only these. With an empty box, Highlight colors every paragraph.${TRY}`,
    });
    kit.card(p, {
      title: 'Highlight and Filter the site: change what the site shows.',
      for: 'finding the few rows or paragraphs that matter on a long page.',
      in: 'a selector for the pieces, and a word they must have.',
      out: 'nothing to wire on. Matches get a color, or the others are hidden.',
      when: 'the site has no filter of its own. An empty word in Filter shows all again.',
      status: true,
    });
    kit.part(p, { id: 'tools', type: 'panel', title: 'Find in this article', note: 'A small box that stays in the bottom left corner and holds the word and the two buttons.', x: 0, y: 0, w: 18, h: 6, place: { mode: 'fixed', left: 20, bottom: 20 } });
    kit.part(p, { id: 'word', type: 'textbox', value: 'potassium', placeholder: 'A word', remember: false, note: 'The word both buttons look for. Empty it and press Only these to show every paragraph again.', x: 1, y: 2, w: 16 });
    kit.part(p, { id: 'mark', type: 'button', text: 'Highlight', style: 'primary', note: 'Go inside: Highlight colors the paragraphs that have the word.', x: 1, y: 4, w: 8 });
    kit.part(p, { id: 'only', type: 'button', text: 'Only these', note: 'Go inside: Filter the site hides the paragraphs that don\'t have the word.', x: 9, y: 4, w: 8 });
    kit.inside(p, 'mark', ({ add, wire, SELF }) => {
      const box = add('ref', { target: 'word', note: 'The text box "word". Its value dot gives the word to look for.' }, 40, 240);
      const mark = add('highlight', { selector: PARAS, color: '#fff3b0', note: 'Colors every paragraph of the article that has the word, in light yellow.' }, 320, 80);
      wire([SELF, 'clicked'], [mark, 'run']);
      wire([box, 'value'], [mark, 'contains']);
    });
    kit.inside(p, 'only', ({ add, wire, SELF }) => {
      const box = add('ref', { target: 'word', note: 'The text box "word". Its value dot gives the word to keep.' }, 40, 240);
      const keepRows = add('filter', { selector: PARAS, note: 'Hides every paragraph of the article that does not have the word.' }, 320, 80);
      wire([SELF, 'clicked'], [keepRows, 'run']);
      wire([box, 'value'], [keepRows, 'text']);
    });
    done(p);
  }

  // 11.06 One copy of a part in every row of a list on the site.
  {
    const ITEM = 'https://news.ycombinator.com/item?id=';
    const p = kit.page({
      file: 'factory-11-06-one-copy-in-every-row',
      title: '11.06 · One copy in every row',
      group: GROUP,
      site: { host: 'https://news.ycombinator.com', match: ['https://news.ycombinator.com/', 'https://news.ycombinator.com/news*'], designUrl: 'https://news.ycombinator.com/' },
      description: 'On the front page of Hacker News, every story row gets its own Copy link button.',
      note: 'Chapter 11, Parts on an existing site. Select the button and look at "On the site": In the page, at the end of tr.athing .titleline, with "One copy in every row" on. The site has 30 such rows, so there are 30 buttons. Go inside: the Value of Copy ends in {{row.id}}, typed by hand, because each copy knows its own row (row.id is the story\'s number). In the builder, press "Design on the site" to see the copies. To try it for real: Export, install, and open news.ycombinator.com.',
    });
    kit.card(p, {
      title: 'One copy in every row: the same part, once per row.',
      for: 'an action that belongs to each row of a list on the site.',
      in: 'a selector that matches one element in every row, and "every row" on.',
      out: 'one button per row. Each knows its row: row.id, row.text, row.index.',
      when: 'the site lists things and each needs the same control, not for one tool about the whole list.',
      status: true,
    });
    kit.part(p, { id: 'copyLink', type: 'button', text: 'Copy link', note: 'One copy sits at the end of every story\'s title line. Go inside: it copies the address of that story\'s page.', x: 0, y: 0, w: 6, place: { mode: 'in', anchor: 'tr.athing .titleline', where: 'end', each: true } });
    kit.inside(p, 'copyLink', ({ add, wire, SELF }) => {
      const copy = add('copy', { value: `${ITEM}{{row.id}}`, note: 'Copies the address of this row\'s story page. {{row.id}} is the number of the story in the row this copy sits in.' }, 320, 80);
      const say = add('status', { text: 'Copied the link of story {{row.id}}.', note: 'A line in the status bar of the card, with the row\'s story number.' }, 600, 80);
      wire([SELF, 'clicked'], [copy, 'run']);
      wire([copy, 'done'], [say, 'run']);
    });
    done(p);
  }
};
