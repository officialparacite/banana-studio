// A regex
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-11-a-regex', title: 'A regex', group: 'Recipes',
    description: 'Paste a line of text: the order number in it is picked out and shown.',
    note: 'Go inside the label: Match (regex) takes the text box\'s value and a pattern, and gives what the pattern finds. Nothing found gives an empty text.' });
  kit.card(p, { for: 'picking one piece out of a longer text.', in: 'a line of text, and a pattern: two capital letters, a dash, digits.', out: 'the piece the pattern finds, or nothing.', when: 'the piece has a shape a pattern can describe. A field of an answer needs no regex: wire the field.' });
  kit.part(p, { id: 'line', type: 'textbox', value: 'Your order AB-1234 has shipped.', remember: false, note: 'A line with an order number in it.', x: 0, y: 0, w: 20 });
  kit.part(p, { id: 'number', type: 'label', text: '', look: { size: 18, bold: true }, note: 'Go inside: shows what the pattern finds, live.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'number', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'line', note: 'Stands for the text box "line".' }, 40, 80);
    const find = add('match', { pattern: '[A-Z][A-Z]-\\d+', note: 'Two capitals, a dash, then digits.' }, 320, 80);
    wire([box, 'value'], [find, 'text']);
    wire([find, 'value'], [SELF, 'text']);
  });
  return p;
};
