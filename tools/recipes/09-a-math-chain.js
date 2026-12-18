// A math chain
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-09-a-math-chain', title: 'A math chain', group: 'Recipes',
    description: 'Type an amount in euros and press the button: today\'s rate is fetched and the amount is shown in dollars.',
    note: 'Go inside the button: the rate from the answer and the typed amount go into Multiply, then Round, then Join text.' });
  kit.card(p, { for: 'numbers worked out step by step, each step visible as a component.', in: 'an amount from the text box and a rate from a call.', out: 'a sentence: the amount in dollars, with two decimals.', when: 'a result needs more than one operation. Round last.' });
  kit.part(p, { id: 'amount', type: 'textbox', value: '25', remember: false, note: 'An amount in euros.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'go', type: 'button', text: 'In dollars', style: 'primary', note: 'Fetches the rate and works the amount out.', x: 7, y: 0, w: 7 });
  kit.part(p, { id: 'result', type: 'label', text: 'The result shows up here.', look: { size: 18, bold: true }, note: 'Shows the amount in dollars.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const euros = add('ref', { target: 'amount', note: 'Stands for the text box "amount".' }, 40, 300);
    const call = add('request', { url: 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD', note: 'Gets today\'s rate from euros to dollars.' }, 320, 80);
    const times = add('multiply', { note: 'The amount times the rate.' }, 620, 240);
    const neat = add('round', { digits: '2', note: 'Two decimals, as money is written.' }, 860, 240);
    const words = add('join', { text: ' US dollars', note: 'The number with its unit.' }, 1100, 240);
    const put = add('set', { target: 'result', note: 'Shows the sentence.' }, 1340, 80);
    wire([SELF, 'clicked'], [call, 'run']); wire([call, 'done'], [put, 'run']);
    wire([euros, 'value'], [times, 'a']); wire([call, 'json.rates.USD'], [times, 'b']);
    wire([times, 'value'], [neat, 'value']);
    wire([neat, 'value'], [words, 'text'], { at: 0 });
    wire([words, 'value'], [put, 'value']);
  });
  return p;
};
