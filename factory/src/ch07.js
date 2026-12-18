// ch07.js: makes the seven presets of chapter 07, "Calls", with kit.js and the inside model.
//   node factory/src/ch07.js [out folder, default: factory/] [only this number, like 03]
// Run it again any time: it writes the same files. It fails loudly when a preset has a model
// problem, a check-page --strict line, or when compiling the saved file again changes it.
'use strict';
const path = require('node:path');
const kit = require('./kit');
const { verify } = require('./verify');

const GROUP = 'Factory 07 · Calls';
const USERS = 'https://jsonplaceholder.typicode.com/users/';
const PRESETS = [];

// A text with numbered gaps: 'Name: %0 (%1)'. plain() is the typed text without the gaps.
const plain = (template) => template.replace(/%\d/g, '');
// holes() wires one source into each gap, last gap first, so the places of the earlier ones stay right.
function holes(wire, to, template, sources, opts = {}) {
  const found = [];
  let typed = '';
  let last = 0;
  template.replace(/%(\d)/g, (m, d, i) => {
    typed += template.slice(last, i);
    found.push({ at: typed.length, from: sources[Number(d)] });
    last = i + m.length;
    return m;
  });
  for (const h of found.reverse()) wire(h.from, to, { at: h.at, ...opts });
}
const statusBar = (p, y) => kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call with its status number and time, and any error.', x: 0, y, w: 30, h: 3 });

// ---- 07.01: a plain GET, one field of the answer shown in a label ----
PRESETS.push(() => {
  const API = 'https://jsonplaceholder.typicode.com/posts/1';
  const SHOW = 'Title: %0';
  const p = kit.page({
    file: 'factory-07-01-a-call-shown-in-a-label',
    title: '07.01 · A call shown in a label',
    chapter: 7,
    group: GROUP,
    description: 'Press the button: one call asks a fixed address for a post, and its title lands in a label.',
    note: 'The smallest call there is. JSONPlaceholder (jsonplaceholder.typicode.com) is a free practice site with made-up posts: no key, no sign-in. Go inside the button: clicked runs Call an API, and a wire takes the title of the answer to the label.',
  });
  kit.card(p, {
    title: 'A call shown in a label: ask an address, show one field.',
    for: 'getting data from a web address and showing it.',
    in: 'only the address, typed into Call an API. The method stays GET.',
    out: 'status 200 and JSON with userId, id, title, body. The title goes to the label.',
    when: 'the address never changes. For a typed value in it, see 07.02.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the post', style: 'primary', note: 'Go inside: clicked runs the call, then Put into a part.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'title', type: 'label', text: 'Press the button.', note: 'The title field of the answer is put here.', x: 0, y: 2, w: 30, h: 2 });
  statusBar(p, 5);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: API, as: 'post', note: 'Asks for post number 1. Nothing goes in but the address.' }, 320, 80);
    const put = add('set', { target: 'title', value: plain(SHOW), note: 'Puts the title of the answer into the label.' }, 580, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    holes(wire, [put, 'value'], SHOW, [[call, 'json.title']]);
    pin(call, 'url', 'Address to ask');
  });
  return p;
});

// ---- 07.02: a value typed by the user goes into the address ----
PRESETS.push(() => {
  const SHOW = 'Name: %0, from %1';
  const ASKED = 'Asked: %0';
  const p = kit.page({
    file: 'factory-07-02-value-in-the-address',
    title: '07.02 · A value in the address',
    chapter: 7,
    group: GROUP,
    description: 'Type a number from 1 to 10 and press Look up: the number is wired into the end of the address.',
    note: 'JSONPlaceholder has ten made-up users, one address each: /users/1 to /users/10. Go inside the button: the text box is on the left, and its wire ends in a hole at the end of the Address. The gray label shows the address as it was sent.',
  });
  kit.card(p, {
    title: 'A value in the address: ask for one thing by its number.',
    for: 'calls whose address names what you want, like /users/3.',
    in: 'what the user typed, wired into a hole in the Address.',
    out: 'the answer for that one user: name, address.city and more.',
    when: 'a site has one address per thing. Not for a fixed address: 07.01.',
  });
  kit.part(p, { id: 'number', type: 'textbox', value: '3', placeholder: '1 to 10', remember: false, note: 'The user types a number here. It goes into the address.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'go', type: 'button', text: 'Look up', style: 'primary', note: 'Go inside: the text box feeds the address of the call.', x: 7, y: 0, w: 6 });
  kit.part(p, { id: 'name', type: 'label', text: 'Type a number, then Look up.', note: 'The name and the city of the answer are put here.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'asked', type: 'label', text: '', look: { color: '#64748b' }, note: 'The address that was called, with the typed number in it.', x: 0, y: 3, w: 30 });
  statusBar(p, 5);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const typed = add('ref', { target: 'number', note: 'The number typed in the text box.' }, 40, 220);
    const call = add('request', { url: USERS, as: 'user', note: 'Asks for one user. The typed number fills the hole at the end of the address.' }, 320, 80);
    const putName = add('set', { target: 'name', value: plain(SHOW), note: 'Puts name and address.city of the answer into the first label.' }, 580, 80);
    const putAsked = add('set', { target: 'asked', value: plain(ASKED), note: 'Shows the address as it was sent, number and all.' }, 840, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [putName, 'run']);
    wire([putName, 'done'], [putAsked, 'run']);
    wire([typed, 'value'], [call, 'url'], { at: USERS.length });
    holes(wire, [putName, 'value'], SHOW, [[call, 'json.name'], [call, 'json.address.city']]);
    holes(wire, [putAsked, 'value'], ASKED, [[call, 'url']]);
    pin(call, 'url', 'Address to ask');
  });
  return p;
});

// ---- 07.03: several fields of one answer go into several parts ----
PRESETS.push(() => {
  const API = 'https://dummyjson.com/products/1';
  const PRICE = 'Price: %0';
  const p = kit.page({
    file: 'factory-07-03-several-fields-several-parts',
    title: '07.03 · Several fields, several parts',
    chapter: 7,
    group: GROUP,
    description: 'One call for a made-up product; its name, price and picture each go to a part of their own.',
    note: 'DummyJSON (dummyjson.com) is a free practice shop with made-up products: no key, no sign-in. Go inside the button: three wires leave the same Call an API, one per field (title, price, thumbnail), and each ends in its own Put into a part.',
  });
  kit.card(p, {
    title: 'Several fields, several parts: one answer feeds many parts.',
    for: 'showing more than one thing from the same answer.',
    in: 'only the address of the product.',
    out: 'JSON with many fields. Three are used: title, price, thumbnail.',
    when: 'one call holds all you need. Don\'t call three times for three fields.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Get the product', style: 'primary', note: 'Go inside: one call, then three Put into a part, one per field.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'picture', type: 'image', src: '', fit: 'contain', alt: 'The product', note: 'Gets the thumbnail field: the address of a picture. Hidden until then.', x: 0, y: 2, w: 6, h: 6 });
  kit.part(p, { id: 'name', type: 'label', text: 'Press the button.', look: { bold: true }, note: 'Gets the title field: the product\'s name.', x: 7, y: 2, w: 23, h: 2 });
  kit.part(p, { id: 'price', type: 'badge', text: 'Price: ?', tone: 'green', note: 'Gets the price field, a number.', x: 7, y: 4, w: 8 });
  statusBar(p, 9);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const call = add('request', { url: API, as: 'product', note: 'Asks for product number 1. The answer holds every field used here.' }, 320, 80);
    const putName = add('set', { target: 'name', value: '', note: 'The title field goes into the bold label.' }, 580, 80);
    const putPrice = add('set', { target: 'price', value: plain(PRICE), note: 'The price field goes into the green badge, after the word Price.' }, 840, 80);
    const putPicture = add('set', { target: 'picture', value: '', note: 'The thumbnail field is a picture address: the image shows it.' }, 1100, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [putName, 'run']);
    wire([putName, 'done'], [putPrice, 'run']);
    wire([putPrice, 'done'], [putPicture, 'run']);
    wire([call, 'json.title'], [putName, 'value']);
    holes(wire, [putPrice, 'value'], PRICE, [[call, 'json.price']]);
    wire([call, 'json.thumbnail'], [putPicture, 'value']);
    pin(call, 'url', 'Address to ask');
  });
  return p;
});

// ---- 07.04: a POST with a body ----
PRESETS.push(() => {
  const API = 'https://jsonplaceholder.typicode.com/posts';
  const ASK = 'Send "%0" to the practice site?';
  const SHOW = 'Status %0. Saved as number %1 with the title "%2".';
  const p = kit.page({
    file: 'factory-07-04-a-post-with-a-body',
    title: '07.04 · A POST with a body',
    chapter: 7,
    group: GROUP,
    description: 'Type a title and press Send: the call is a POST, and the title travels in its body.',
    note: 'JSONPlaceholder takes the POST and answers as if it saved it, but stores nothing, so it is safe to press. Go inside the button: the Method is POST, and the Body has two named texts, title (wired from the text box) and body (typed). Ask to confirm comes first, because a POST may change data.',
  });
  kit.card(p, {
    title: 'A POST with a body: send something to a site.',
    for: 'adding or changing something on a site.',
    in: 'Method POST, the address, and a Body: title (the text box) and body.',
    out: 'status 201 and what was saved, with a new id (always 101 here).',
    when: 'the site should keep what you send. To only read, use GET: 07.01.',
  });
  kit.part(p, { id: 'what', type: 'textbox', value: 'Buy bananas', placeholder: 'A title', remember: false, note: 'The title to send. It goes into the body of the call.', x: 0, y: 0, w: 14 });
  kit.part(p, { id: 'go', type: 'button', text: 'Send', style: 'primary', note: 'Go inside: Ask to confirm, then the POST, then the answer into the label.', x: 15, y: 0, w: 6 });
  kit.part(p, { id: 'answer', type: 'label', text: 'Nothing sent yet.', note: 'What the site answered: the status, the new id and the title it got.', x: 0, y: 2, w: 30, h: 2 });
  statusBar(p, 5);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const typed = add('ref', { target: 'what', note: 'The title typed in the text box.' }, 40, 220);
    const ask = add('confirm', { text: plain(ASK), note: 'Asks before sending. Cancel ends here, and nothing is sent.' }, 320, 80);
    const call = add('request', { method: 'POST', url: API, body: { title: '', body: 'Sent from a Banana Studio preset.' }, as: 'saved', note: 'Sends the body as JSON. Its title is the wire from the text box.' }, 580, 80);
    const put = add('set', { target: 'answer', value: plain(SHOW), note: 'Shows the status, and the id and title that came back.' }, 840, 80);
    wire([SELF, 'clicked'], [ask, 'run']);
    wire([ask, 'done'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    holes(wire, [ask, 'text'], ASK, [[typed, 'value']]);
    wire([typed, 'value'], [call, 'body'], { key: 'title' });
    holes(wire, [put, 'value'], SHOW, [[call, 'status'], [call, 'json.id'], [call, 'json.title']]);
    pin(call, 'method', 'Method');
    pin(call, 'body', 'Body to send');
  });
  return p;
});

// ---- 07.05: sending a header ----
PRESETS.push(() => {
  const API = 'https://httpbin.org/headers';
  const SHOW = 'The site got X-Banana: %0';
  const p = kit.page({
    file: 'factory-07-05-sending-a-header',
    title: '07.05 · Sending a header',
    chapter: 7,
    group: GROUP,
    description: 'Type a word and press the button: the word rides along as a header, and the site says what it got.',
    note: 'httpbin (httpbin.org) is a free echo site: /headers answers with the headers it was sent. Go inside the button and open more options on Call an API: Headers has one named text, X-Banana, filled by the wire from the text box.',
  });
  kit.card(p, {
    title: 'Sending a header: a named extra that rides with the call.',
    for: 'sites that want something extra with each call, like a token.',
    in: 'the address, plus one header: X-Banana, from the text box.',
    out: 'the headers the site got, as JSON. X-Banana is among them.',
    when: 'a site\'s docs name a header. What you ask for goes in the address.',
  });
  kit.part(p, { id: 'word', type: 'textbox', value: 'ripe', placeholder: 'A word', remember: false, note: 'The word to send in the header X-Banana.', x: 0, y: 0, w: 10 });
  kit.part(p, { id: 'go', type: 'button', text: 'Send the header', style: 'primary', note: 'Go inside: the call has a header, filled from the text box.', x: 11, y: 0, w: 8 });
  kit.part(p, { id: 'got', type: 'label', text: 'Nothing sent yet.', note: 'The header as the site got it, read from the answer.', x: 0, y: 2, w: 30 });
  statusBar(p, 4);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const typed = add('ref', { target: 'word', note: 'The word typed in the text box.' }, 40, 220);
    const call = add('request', { url: API, headers: { 'X-Banana': '' }, as: 'echo', note: 'Asks httpbin which headers it got. Sends X-Banana with the typed word.' }, 320, 80);
    const put = add('set', { target: 'got', value: plain(SHOW), note: 'Reads X-Banana back out of the answer and shows it.' }, 580, 80);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [put, 'run']);
    wire([typed, 'value'], [call, 'headers'], { key: 'X-Banana' });
    holes(wire, [put, 'value'], SHOW, [[call, 'json.headers.X-Banana']]);
    pin(call, 'headers', 'Headers to send');
  });
  return p;
});

// ---- 07.06: a token fetched once, then reused in a second call ----
PRESETS.push(() => {
  const TOKEN = 'https://httpbin.org/uuid';
  const API = 'https://httpbin.org/bearer';
  const BEARER = 'Bearer %0';
  const USED = 'Token in use: %0';
  const SAID = 'The site got: %0. Accepted: %1';
  const p = kit.page({
    file: 'factory-07-06-fetch-once-then-reuse',
    title: '07.06 · Fetch once, then reuse',
    chapter: 7,
    group: GROUP,
    description: 'Two calls in a row: the first fetches a token one time, the second sends it in a header on every press.',
    note: 'httpbin\'s /uuid stands in for a site\'s token address: asked twice, it gives two different random texts. /bearer answers with the token it was sent. Press the button twice: the token stays the same, and the Status bar lists /bearer twice but /uuid once, because the first call has "Fetch once, then reuse" ticked and is not sent again while the page stays open. Go inside to find the tick under more options.',
  });
  kit.card(p, {
    title: 'Fetch once, then reuse: get a token one time, send it every time.',
    for: 'sites that want a token, fetched first, with every call.',
    in: 'call 1: only its address. Call 2: the token of call 1, in a header.',
    out: 'call 1: a token (a random text). Call 2: the token the site got.',
    when: 'a token stays good for a while. Untick it if each call needs a new one.',
  });
  kit.part(p, { id: 'go', type: 'button', text: 'Call with the token', style: 'primary', note: 'Go inside: two calls. The first is fetched once, the second runs on every press.', x: 0, y: 0, w: 10 });
  kit.part(p, { id: 'used', type: 'label', text: 'Press the button, then press it again.', note: 'The token of the first call. It stays the same on the second press.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'said', type: 'label', text: '', look: { color: '#64748b' }, note: 'What the second call answered: the token the site got, and whether it took it.', x: 0, y: 3, w: 30, h: 2 });
  statusBar(p, 6);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const first = add('request', { url: TOKEN, as: 'token', once: true, note: 'Fetches the token. Fetch once, then reuse is ticked: later presses skip the call and get the same answer.' }, 320, 80);
    const second = add('request', { url: API, headers: { Authorization: plain(BEARER) }, as: 'check', note: 'The call that needs the token. Its Authorization header is the word Bearer, then the token.' }, 580, 80);
    const putUsed = add('set', { target: 'used', value: plain(USED), note: 'Shows the token, so you can see it stay the same.' }, 840, 80);
    const putSaid = add('set', { target: 'said', value: plain(SAID), note: 'Shows the token the site got and its yes or no.' }, 1100, 80);
    wire([SELF, 'clicked'], [first, 'run']);
    wire([first, 'done'], [second, 'run']);
    wire([second, 'done'], [putUsed, 'run']);
    wire([putUsed, 'done'], [putSaid, 'run']);
    holes(wire, [second, 'headers'], BEARER, [[first, 'json.uuid']], { key: 'Authorization' });
    holes(wire, [putUsed, 'value'], USED, [[first, 'json.uuid']]);
    holes(wire, [putSaid, 'value'], SAID, [[second, 'json.token'], [second, 'json.authenticated']]);
    pin(first, 'once', 'Fetch the token once');
  });
  return p;
});

// ---- 07.07: a call that fails (404), Keep going if it fails, and a message for the user ----
PRESETS.push(() => {
  const FOUND = 'Found: %0';
  const MISSING = 'No user has the number %0. The site answered %1.';
  const p = kit.page({
    file: 'factory-07-07-a-call-that-fails',
    title: '07.07 · A call that fails',
    chapter: 7,
    group: GROUP,
    description: 'Look up user 99, who is not there: the call fails with 404, the steps keep going, and the label says so in plain words.',
    note: 'JSONPlaceholder has users 1 to 10, so /users/99 answers 404. Without "Keep going if it fails" everything stops at the call and the label never changes. With it ticked, the next component still runs: go inside the button to see If look at the call\'s ok and go along yes or no. Try 99, then 3.',
  });
  kit.card(p, {
    title: 'A call that fails: keep going, and tell the user.',
    for: 'calls that may not find what was asked for.',
    in: 'a typed number in the address. 99 is not there.',
    out: 'status 404 and ok = no. If reads ok and picks the message.',
    when: 'a miss is normal and needs kind words. Not to hide real errors.',
  });
  kit.part(p, { id: 'number', type: 'textbox', value: '99', placeholder: '1 to 10, or 99', remember: false, note: 'The number to look up. 1 to 10 are there; 99 is not.', x: 0, y: 0, w: 6 });
  kit.part(p, { id: 'go', type: 'button', text: 'Look up', style: 'primary', note: 'Go inside: the call keeps going when it fails, and If picks what to say.', x: 7, y: 0, w: 6 });
  kit.part(p, { id: 'result', type: 'label', text: 'Press Look up.', note: 'The name when the user is there, or a plain message when not.', x: 0, y: 2, w: 30, h: 2 });
  statusBar(p, 5);
  kit.inside(p, 'go', ({ add, wire, pin, SELF }) => {
    const typed = add('ref', { target: 'number', note: 'The number typed in the text box.' }, 40, 220);
    const call = add('request', { url: USERS, as: 'user', continueOnError: true, note: 'Asks for that user. Keep going if it fails is ticked, so a 404 does not stop what comes after.' }, 320, 80);
    const check = add('if', { left: '', op: 'is', right: 'true', note: 'Did the call work? Looks at its ok: yes for 200, no for 404.' }, 580, 80);
    const found = add('set', { target: 'result', value: plain(FOUND), note: 'On yes: the user\'s name goes into the label.' }, 840, 80);
    const missing = add('set', { target: 'result', value: plain(MISSING), note: 'On no: a plain message with the number and the status the site gave.' }, 840, 220);
    wire([SELF, 'clicked'], [call, 'run']);
    wire([call, 'done'], [check, 'run']);
    wire([check, 'yes'], [found, 'run']);
    wire([check, 'no'], [missing, 'run']);
    wire([typed, 'value'], [call, 'url'], { at: USERS.length });
    wire([call, 'ok'], [check, 'left']);
    holes(wire, [found, 'value'], FOUND, [[call, 'json.name']]);
    holes(wire, [missing, 'value'], MISSING, [[typed, 'value'], [call, 'status']]);
    pin(call, 'continueOnError', 'Keep going if it fails');
  });
  return p;
});

// ---- run ----
function main() {
  const out = process.argv[2] && !/^\d\d$/.test(process.argv[2]) ? process.argv[2] : path.join(__dirname, '..');
  const only = process.argv.slice(2).find((a) => /^\d\d$/.test(a));
  let bad = 0;
  for (const make of PRESETS) {
    let name = '?';
    try {
      const p = make();
      name = p.path ? p.path.replace('/banana/', '') : p.title;
      if (only && !name.startsWith(`factory-07-${only}-`)) continue;
      const r = kit.save(p, out);
      // Checks on the file as it was saved: verify.js.
      verify(r.file);
      console.log(`ok  ${path.basename(r.file)}  problems 0, same after a second compile\n    ${r.check.split('\n').join('\n    ')}`);
    } catch (e) {
      bad += 1;
      console.error(`FAILED  ${name}\n  ${e.message}`);
    }
  }
  if (bad) { console.error(`${bad} preset(s) failed.`); process.exit(1); }
}
main();
