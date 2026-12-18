// A header
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-04-a-header', title: 'A header', group: 'Recipes',
    description: 'Press the button: a call goes out with a header of your own, and an echo site shows it came through.',
    note: 'Go inside the button: Headers sits under More options of Call an API. The text box is wired into the header "x-hello".' });
  kit.card(p, { for: 'sending a header with a call.', in: 'the word in the text box, wired into the header x-hello.', out: 'the header as the site received it.', when: 'a site wants a header: a key, a kind of content, a language.' });
  kit.part(p, { id: 'word', type: 'textbox', value: 'banana', remember: false, note: 'What goes into the header.', x: 0, y: 0, w: 12 });
  kit.part(p, { id: 'go', type: 'button', text: 'Send it', style: 'primary', note: 'Sends the call with the header.', x: 13, y: 0, w: 6 });
  kit.part(p, { id: 'back', type: 'label', text: 'What the site received shows up here.', note: 'Shows the header from the echo.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const box = add('ref', { target: 'word', note: 'Stands for the text box "word".' }, 40, 240);
    const call = add('request', { url: 'https://httpbin.org/headers', headers: { 'x-hello': '' }, note: 'An echo site: it answers with the headers it got.' }, 320, 80);
    const put = add('set', { target: 'back', note: 'Shows the header as received.' }, 620, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([box, 'value'], [call, 'headers'], { key: 'x-hello' });
    wire([call, 'json.headers["X-Hello"]'], [put, 'value']);     // a name with a dash goes in brackets
  });
  return p;
};
