// Choose a text by a comparison
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-10-choose-a-text-by-a-comparison', title: 'Choose a text by a comparison', group: 'Recipes',
    description: 'Type a temperature: the label says "Take a coat" or "No coat needed" as you type.',
    note: 'Go inside the label: no event is wired at all. The text box feeds Compare, Compare feeds Choose, and Choose feeds the label\'s own Text, so it follows every key.' });
  kit.card(p, { for: 'a text that depends on a number, kept up to date by itself.', in: 'the number in the text box.', out: 'one of two texts, in the label.', when: 'only what is shown differs. When different actions should run, use If.' });
  kit.part(p, { id: 'degrees', type: 'textbox', value: '12', remember: false, note: 'A temperature. The label follows it as you type.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'advice', type: 'label', text: '', look: { size: 18, bold: true }, note: 'Go inside: its Text is wired, so it can\'t be typed outside.', x: 0, y: 2, w: 30 });
  kit.inside(p, 'advice', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'degrees', note: 'Stands for the text box "degrees".' }, 40, 80);
    const cold = add('compare', { op: 'lt', b: '15', note: 'Is it under 15 degrees?' }, 320, 80);
    const pick = add('choose', { then: 'Take a coat', else: 'No coat needed', note: 'Picks the words.' }, 600, 80);
    wire([box, 'value'], [cold, 'a']);
    wire([cold, 'value'], [pick, 'if']);
    wire([pick, 'value'], [SELF, 'text']);   // into the part itself: live, no event needed
  });
  return p;
};
