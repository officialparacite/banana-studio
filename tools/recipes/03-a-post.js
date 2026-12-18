// A POST
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-03-a-post', title: 'A POST', group: 'Recipes',
    description: 'Type a title and press Send: it is posted, and the id the site gives back is shown.',
    note: 'Go inside the button: Ask to confirm comes first, then a call with method POST and a body. The text box is wired into the body\'s "title".' });
  kit.card(p, { for: 'sending data to a site.', in: 'a title from the text box, wired into the body.', out: 'the id of the new post (this practice site always answers 101 and stores nothing).', when: 'a call creates or changes something. Always ask first.' });
  kit.part(p, { id: 'title', type: 'textbox', placeholder: 'A title', value: 'Hello', remember: false, note: 'The title that is sent.', x: 0, y: 0, w: 16 });
  kit.part(p, { id: 'send', type: 'button', text: 'Send', style: 'primary', note: 'Asks, then posts the title.', x: 17, y: 0, w: 5 });
  kit.part(p, { id: 'made', type: 'label', text: 'The new id shows up here.', note: 'Shows the id from the answer.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'send', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'title', note: 'Stands for the text box "title".' }, 40, 240);
    const ask = add('confirm', { text: 'Send this post?', note: 'Cancel ends everything after it.' }, 320, 80);
    const call = add('request', { method: 'POST', url: 'https://jsonplaceholder.typicode.com/posts', body: { title: '', userId: 1 }, note: 'Posts the title.' }, 620, 80);
    const put = add('set', { target: 'made', value: 'Made post number ', note: 'Shows the id the site gave.' }, 920, 80);
    wire([SELF, 'clicked'], [ask, 'run']);
    wire([ask, 'done'], [call, 'run']);
    wire([box, 'value'], [call, 'body'], { key: 'title' });      // a wire into one named text of the body
    wire([call, 'json.id'], [put, 'value'], { at: 'Made post number '.length });
  });
  return p;
};
