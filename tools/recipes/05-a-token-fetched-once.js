// A token fetched once
module.exports = (kit) => {
  const p = kit.page({ file: 'factory-90-05-a-token-fetched-once', title: 'A token fetched once', group: 'Recipes',
    description: 'Press the button: a sign-in call gets a token, and a second call uses it in a header. Press again: only the second call runs.',
    note: 'Go inside the button: the first call has "Fetch once, then reuse" ticked. Its token is wired into the Authorization header of the second call.' });
  kit.card(p, { for: 'calls that need a token from another call.', in: 'the practice site\'s public demo account (a made-up user).', out: 'the first name the site knows for that token.', when: 'a token is needed by every call and is slow or wasteful to fetch each time.' });
  kit.part(p, { id: 'go', type: 'button', text: 'Who am I?', style: 'primary', note: 'Signs in once, then asks who the token belongs to.', x: 0, y: 0, w: 8 });
  kit.part(p, { id: 'who', type: 'label', text: 'The name shows up here.', look: { size: 18, bold: true }, note: 'Shows the first name from the second call.', x: 0, y: 2, w: 30 });
  kit.part(p, { id: 'status', type: 'status', text: 'Nothing has run yet.', note: 'Lists each call and any error. The second press lists one call less.', x: 0, y: 4, w: 30, h: 3 });
  kit.inside(p, 'go', ({ add, wire, SELF }) => {
    const ask = add('confirm', { text: 'Sign in with the demo account?', note: 'The sign-in is a POST, so ask first.' }, 320, 80);
    const login = add('request', { method: 'POST', url: 'https://dummyjson.com/auth/login', body: { username: 'emilys', password: 'emilyspass', expiresInMins: 30 }, once: true,
      note: 'Gets the token. Fetched once: later presses reuse the answer.' }, 620, 80);
    const me = add('request', { url: 'https://dummyjson.com/auth/me', headers: { authorization: 'Bearer ' }, note: 'Asks who the token belongs to.' }, 920, 80);
    const put = add('set', { target: 'who', note: 'Shows the first name.' }, 1220, 80);
    wire([SELF, 'clicked'], [ask, 'run']);
    wire([ask, 'done'], [login, 'run']);
    wire([login, 'json.accessToken'], [me, 'headers'], { key: 'authorization', at: 'Bearer '.length });
    wire([me, 'json.firstName'], [put, 'value']);
  });
  return p;
};
