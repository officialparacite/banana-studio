// Show a field of an answer
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-01-show-a-field', title: 'Show a field of an answer', group: 'Recipes',
    description: 'Press the button: one product is fetched and its title shows in a label.',
    note: 'Go inside the button: its click runs Call an API, and the answer\'s title is wired into Put into a part.' });
  kit.card(p, { for: 'showing one value out of an answer.', in: 'nothing: the address is fixed.', out: 'the product\'s title, in the label.', when: 'you need one field of what a call gives back.' });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the product', style: 'primary', note: 'Fetches product 1 and shows its title.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'title', type: 'label', text: 'The title shows up here.', look: { size: 18, bold: true }, note: 'Gets the title once the call is done.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const call = add('request', { url: 'https://dummyjson.com/products/1', note: 'Gets product 1.' }, 320, 80);
    const put = add('set', { target: 'title', note: 'Puts the title into the label.' }, 620, 80);
    wire([SELF, 'clicked'], [call, 'run']);        // event: the click runs the call
    wire([call, 'json.title'], [put, 'value']);    // value: also adds the event wire done -> run
  });
  return p;
};
