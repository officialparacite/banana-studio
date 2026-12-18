// The practice site: a small made-up "Team Directory" served by the builder's own server at
// /practice, for trying pages and examples without a real site. Everybody in it is
// invented. It needs no sign-in, so the same page shows the same data for anyone.
//
//   /practice                         the directory's home page
//   /practice/people/<alias>          one person's page (for "parts on an existing site")
//   /practice/tickets                 a page with a table of tickets
//   /practice/api/people[?team=&q=]   everyone, as JSON
//   /practice/api/people/<alias>      one person (404 with {"error":"not-found"} when unknown)
//   /practice/api/tickets[?state=]    { items, total }
//   /practice/api/tickets/<id>        one ticket
//   POST /practice/api/tickets/<id>/close | /reopen     changes a ticket (in memory only)
//   POST /practice/api/reset          puts the tickets back
//   /practice/api/token               answers with an x-practice-token header
//   POST /practice/api/secure-search  { q }: needs that header (403 without it)
//   POST /practice/api/graphql        { operationName: "Person" | "Team", variables }
//   /practice/photo/<alias>.svg       a drawn picture of initials
//   /practice/badge/<alias>.svg       the same, but only for requests that say they come from this site
//   /practice/recording.json          a made-up Kiro Recorder recording to practise with
//
// Nothing here is stored: the tickets go back to how they were when the server restarts.
'use strict';

const crypto = require('node:crypto');

const PEOPLE = [
  ['ohaddad', 'Omar Haddad', 'Director, Platform', 'platform', 'Seattle', 8, null, '2012-03-05', 5401],
  ['mchen', 'Maya Chen', 'Engineering Manager', 'atlas', 'Seattle', 6, 'ohaddad', '2019-04-15', 2804],
  ['lpark', 'Leo Park', 'Engineering Manager', 'borealis', 'Austin', 6, 'ohaddad', '2017-09-18', 3378],
  ['zmartin', 'Zoe Martin', 'Program Manager', 'comet', 'Dublin', 6, 'ohaddad', '2020-01-13', 2531],
  ['samr', 'Sam Rivera', 'Software Engineer', 'atlas', 'Seattle', 5, 'mchen', '2021-06-07', 2020],
  ['apatel', 'Anika Patel', 'Senior Engineer', 'atlas', 'Toronto', 6, 'mchen', '2016-11-28', 3672],
  ['pdas', 'Priya Das', 'Software Engineer', 'atlas', 'Seattle', 4, 'mchen', '2023-08-21', 1215],
  ['jokafor', 'Jide Okafor', 'Support Engineer', 'borealis', 'Austin', 4, 'lpark', '2022-02-14', 1768],
  ['hnguyen', 'Hanh Nguyen', 'Data Engineer', 'borealis', 'Austin', 5, 'lpark', '2020-10-05', 2265],
  ['ekim', 'Eun Kim', 'Designer', 'comet', 'Dublin', 5, 'zmartin', '2021-03-22', 2097],
  ['rsilva', 'Rafael Silva', 'Technical Writer', 'comet', 'Lisbon', 4, 'zmartin', '2024-05-06', 957],
  ['tberg', 'Tove Berg', 'Software Engineer', 'comet', 'Dublin', 5, 'zmartin', '2018-07-30', 3063],
].map(([alias, name, job_title, team, city, level, manager, start_date, tenure_days]) => ({ alias, name, job_title, team, city, level, manager, start_date, tenure_days }));

const TICKETS = () => [
  ['T-101', 'Search is slow on Mondays', 'open', 'samr', 3],
  ['T-102', 'Export misses the last row', 'open', 'apatel', 5],
  ['T-103', 'Typo on the sign-in page', 'done', 'rsilva', 1],
  ['T-104', 'Blocking: release checklist', 'open', 'mchen', 8],
  ['T-105', 'Update the help pages', 'done', 'rsilva', 2],
  ['T-106', 'Dark theme for the dashboard', 'open', 'ekim', 5],
  ['T-107', 'Nightly job fails on leap days', 'open', 'hnguyen', 3],
  ['T-108', 'Move the support queue', 'done', 'jokafor', 2],
  ['T-109', 'Speed up the build', 'open', 'tberg', 5],
  ['T-110', 'Rename the Atlas service', 'open', 'pdas', 1],
].map(([id, title, state, owner, points]) => ({ id, title, state, owner, points }));

let tickets = TICKETS();
const TOKEN = `practice-${crypto.randomBytes(6).toString('hex')}`;

const person = (alias) => PEOPLE.find((p) => p.alias === alias);
const full = (p) => ({ ...p, email: `${p.alias}@example.com`, photo: `/practice/photo/${p.alias}.svg`, reports: PEOPLE.filter((q) => q.manager === p.alias).map((q) => ({ alias: q.alias })) });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const initials = (name) => name.split(/\s+/).map((w) => w[0]).join('').toUpperCase();
const COLORS = ['#2f6bff', '#7c3aed', '#0f9d58', '#d9480f', '#c2255c', '#1098ad'];

function photo(p) {
  const color = COLORS[PEOPLE.indexOf(p) % COLORS.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><rect width="120" height="120" rx="14" fill="${color}"/><text x="60" y="76" font-family="Helvetica, Arial, sans-serif" font-size="46" font-weight="700" fill="#fff" text-anchor="middle">${esc(initials(p.name))}</text></svg>`;
}

const STYLE = `body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2733;background:#f3f4f6}
header.top{display:flex;align-items:center;gap:16px;padding:12px 24px;background:#1e293b;color:#fff}
header.top a{color:#fff;text-decoration:none;font-weight:700}header.top .grow{flex:1}
#search{width:240px;height:34px;padding:0 10px;border:1px solid #cbd5e1;border-radius:6px;font:inherit}
#go{height:34px;padding:0 14px;border:0;border-radius:6px;background:#334155;color:#fff;font:inherit;cursor:pointer}
main{max-width:980px;margin:24px auto;padding:0 24px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:18px 22px;margin-bottom:18px}
h1.name{margin:0 0 2px;font-size:26px}p.title{margin:0;color:#64748b}
.who{display:flex;gap:18px;align-items:center}.who img{width:84px;height:84px;border-radius:12px}
dl.facts{display:grid;grid-template-columns:120px 1fr;gap:4px 12px;margin:14px 0 0}dl.facts dt{color:#64748b}dl.facts dd{margin:0}
table{width:100%;border-collapse:collapse}th{text-align:left;font-size:12px;color:#64748b;padding:6px 8px;border-bottom:1px solid #e2e8f0}
td{padding:8px;border-bottom:1px solid #f1f5f9}tr.person-row td a,td a{color:#1d4ed8;text-decoration:none}
h2{font-size:14px;letter-spacing:.04em;text-transform:uppercase;color:#64748b;margin:0 0 10px}
p.bio{margin:12px 0 0}ul.people{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
ul.people li{padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff}.note{color:#64748b;font-size:13px}`;

function shell(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} · Team Directory</title><style>${STYLE}</style></head>
<body><header class="top"><a id="home" href="/practice">Team Directory</a><a href="/practice/tickets">Tickets</a><span class="grow"></span>
<form id="searchform" action="/practice" method="get" style="display:flex;gap:8px"><input id="search" name="q" placeholder="Search people" autocomplete="off"><button id="go" type="submit">Search</button></form></header>
<main>${body}</main></body></html>`;
}

function homePage(q) {
  const want = String(q || '').trim().toLowerCase();
  const list = PEOPLE.filter((p) => !want || `${p.name} ${p.alias} ${p.job_title} ${p.team}`.toLowerCase().includes(want));
  return shell('Home', `<div class="card"><h2>${want ? `People matching "${esc(want)}"` : 'Everyone'}</h2>
<ul class="people" id="people">${list.map((p) => `<li class="person" data-alias="${p.alias}" data-team="${p.team}"><a href="/practice/people/${p.alias}">${esc(p.name)}</a><br><span class="note">${esc(p.job_title)} · ${esc(p.team)}</span></li>`).join('')}</ul>
<p class="note" id="count">${list.length} ${list.length === 1 ? 'person' : 'people'}</p></div>
<div class="card"><p class="note">This is Banana Studio's practice site. Everyone here is made up.</p></div>`);
}

function personPage(p) {
  const boss = p.manager ? person(p.manager) : null;
  const reports = PEOPLE.filter((q) => q.manager === p.alias);
  const team = PEOPLE.filter((q) => q.team === p.team);
  return shell(p.name, `<div class="card profile" id="profile" data-alias="${p.alias}"><div class="who"><img id="photo" src="/practice/photo/${p.alias}.svg" alt="">
<div><h1 class="name">${esc(p.name)}</h1><p class="title">${esc(p.job_title)}</p></div></div>
<dl class="facts"><dt>Alias</dt><dd class="alias">${p.alias}</dd><dt>Team</dt><dd class="team">${esc(p.team)}</dd><dt>City</dt><dd class="city">${esc(p.city)}</dd>
<dt>Level</dt><dd class="level">${p.level}</dd><dt>Started</dt><dd class="started">${p.start_date}</dd>
<dt>Manager</dt><dd class="manager">${boss ? `<a href="/practice/people/${boss.alias}">${esc(boss.name)}</a>` : 'nobody'}</dd></dl>
<p class="bio">${esc(p.name.split(' ')[0])} works on the ${esc(p.team)} team in ${esc(p.city)}.</p></div>
<div class="card"><h2>${reports.length ? 'Direct reports' : 'Teammates'}</h2>
<table id="team"><thead><tr><th>Name</th><th>Title</th><th>City</th><th>Level</th></tr></thead><tbody>
${(reports.length ? reports : team.filter((q) => q.alias !== p.alias)).map((q) => `<tr class="person-row" data-alias="${q.alias}"><td><a href="/practice/people/${q.alias}">${esc(q.name)}</a></td><td>${esc(q.job_title)}</td><td>${esc(q.city)}</td><td>${q.level}</td></tr>`).join('\n')}
</tbody></table></div>`);
}

function ticketsPage() {
  return shell('Tickets', `<div class="card"><h2>Tickets</h2><table id="tickets"><thead><tr><th>Id</th><th>Title</th><th>State</th><th>Owner</th><th>Points</th></tr></thead><tbody>
${tickets.map((t) => `<tr class="ticket" data-id="${t.id}" data-state="${t.state}"><td>${t.id}</td><td><a href="/practice/api/tickets/${t.id}">${esc(t.title)}</a></td><td class="state">${t.state}</td><td>${t.owner}</td><td>${t.points}</td></tr>`).join('\n')}
</tbody></table><p class="note" id="summary">${tickets.filter((t) => t.state === 'open').length} open, ${tickets.filter((t) => t.state === 'done').length} done</p></div>`);
}

// A made-up Kiro Recorder recording of a visit to the directory: noise, repeats, and the calls worth keeping.
function recording(origin) {
  const call = (method, path, extra = {}) => ({ method, url: `${origin}${path}`, resourceType: 'Fetch', status: 200, mimeType: 'application/json',
    requestHeaders: { Cookie: 'visit=1', 'User-Agent': 'Mozilla/5.0', 'sec-fetch-mode': 'cors', Accept: '*/*', ...(extra.headers || {}) }, responseHeaders: { 'Content-Type': 'application/json' }, ...extra, headers: undefined });
  return { recorder: 'Kiro Recorder', startUrl: `${origin}/practice/people/mchen`, title: 'Maya Chen · Team Directory', network: [
    { method: 'GET', url: `${origin}/practice/people/mchen`, resourceType: 'Document', status: 200, mimeType: 'text/html' },
    { method: 'GET', url: `${origin}/practice/photo/mchen.svg`, resourceType: 'Image', status: 200, mimeType: 'image/svg+xml' },
    { method: 'POST', url: 'https://metrics.example.com/v1/events', resourceType: 'Fetch', status: 204, requestBody: '{"event":"view"}' },
    { method: 'OPTIONS', url: `${origin}/practice/api/secure-search`, resourceType: 'Other', status: 204 },
    call('GET', '/practice/api/people/mchen', { responseBody: JSON.stringify(full(person('mchen'))) }),
    call('GET', '/practice/api/people/mchen', { responseBody: JSON.stringify(full(person('mchen'))) }),
    call('GET', '/practice/api/tickets?state=open', { responseBody: JSON.stringify({ items: TICKETS().filter((t) => t.state === 'open'), total: 7 }) }),
    { method: 'POST', url: 'https://analytics.example.com/collect', resourceType: 'XHR', status: 200, requestBody: 'v=1' },
    call('POST', '/practice/api/graphql', { headers: { 'content-type': 'application/json' }, requestBody: JSON.stringify({ operationName: 'Team', variables: { team: 'atlas' }, query: 'query Team($team: String) { team(name: $team) { name members { alias name } } }' }),
      responseBody: JSON.stringify({ data: { team: { name: 'atlas', members: PEOPLE.filter((p) => p.team === 'atlas').map((p) => ({ alias: p.alias, name: p.name })) } } }) }),
    call('POST', '/practice/api/secure-search', { headers: { 'content-type': 'application/json', 'x-practice-token': 'practice-recorded-0001' }, requestBody: '{"q":"engineer"}',
      responseBody: JSON.stringify({ items: PEOPLE.filter((p) => /engineer/i.test(p.job_title)).map((p) => ({ alias: p.alias, name: p.name, job_title: p.job_title })) }) }),
    call('GET', '/practice/api/people/mchen', { responseBody: JSON.stringify(full(person('mchen'))) }),
  ] };
}

// Answers a request under /practice or /banana. "send(status, body, type, extraHeaders)" writes it.
// Returns false when the address isn't one of this site's.
async function handle(req, url, send, readBody) {
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const json = (status, obj, extra) => send(status, obj, 'application/json; charset=utf-8', extra);
  const html = (status, text) => send(status, text, 'text/html; charset=utf-8');
  const origin = `http://${req.headers.host}`;

  // An exported page of its own lives at /banana/<name> on this site until its script is installed.
  if (p.startsWith('/banana/')) {
    return html(404, shell('Not Found', `<div class="card"><h1 class="name">Not Found</h1><p class="note">Nothing lives at ${esc(p)} yet. A Banana Studio page exported for this address shows here once its script is installed in Tampermonkey.</p></div>`));
  }
  if (p !== '/practice' && !p.startsWith('/practice/')) return false;
  const parts = p.split('/').filter(Boolean).slice(1); // after "practice"
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (!parts.length) return get ? html(200, homePage(url.searchParams.get('q'))) : json(405, { error: 'only GET here' });
  if (parts[0] === 'people' && parts.length === 2 && get) {
    const who = person(parts[1].toLowerCase());
    return who ? html(200, personPage(who)) : html(404, shell('Not Found', '<div class="card"><h1 class="name">Not Found</h1><p class="note">Nobody has that alias.</p></div>'));
  }
  if (parts[0] === 'tickets' && parts.length === 1 && get) return html(200, ticketsPage());
  if ((parts[0] === 'photo' || parts[0] === 'badge') && parts.length === 2 && get) {
    const who = person(parts[1].replace(/\.svg$/, '').toLowerCase());
    if (!who) return json(404, { error: 'not-found' });
    // The badge picture is only for this site's own pages, as a site that wants a sign-in would be.
    if (parts[0] === 'badge' && !String(req.headers.referer || '').startsWith(origin)) return send(403, 'This picture is only for pages of this site.', 'text/plain; charset=utf-8');
    return send(200, photo(who), 'image/svg+xml');
  }
  if (parts[0] === 'recording.json' && get) return send(200, JSON.stringify(recording(origin), null, 2), 'application/json; charset=utf-8', { 'Content-Disposition': 'attachment; filename="practice-recording.json"' });

  if (parts[0] !== 'api') return json(404, { error: 'not-found' });
  const [, what, id, action] = parts;
  let body = {};
  if (!get) {
    try { body = JSON.parse((await readBody(req)) || '{}'); } catch (e) { return json(400, { error: 'the body must be JSON' }); }
  }
  if (what === 'people' && !id && get) {
    const team = url.searchParams.get('team');
    const q = String(url.searchParams.get('q') || '').toLowerCase();
    return json(200, PEOPLE.filter((x) => (!team || x.team === team) && (!q || `${x.name} ${x.alias} ${x.job_title}`.toLowerCase().includes(q))).map(full));
  }
  if (what === 'people' && id && !action && get) {
    const who = person(id.toLowerCase());
    return who ? json(200, full(who)) : json(404, { error: 'not-found' });
  }
  if (what === 'tickets' && !id && get) {
    const state = url.searchParams.get('state');
    const items = tickets.filter((t) => !state || t.state === state);
    return json(200, { items, total: items.length });
  }
  if (what === 'tickets' && id) {
    const t = tickets.find((x) => x.id.toLowerCase() === id.toLowerCase());
    if (!t) return json(404, { error: 'not-found' });
    if (!action && get) return json(200, t);
    if ((action === 'close' || action === 'reopen') && req.method === 'POST') {
      t.state = action === 'close' ? 'done' : 'open';
      return json(200, { ...t, changed: true });
    }
  }
  if (what === 'reset' && req.method === 'POST') { tickets = TICKETS(); return json(200, { reset: true, total: tickets.length }); }
  if (what === 'token' && get) return send(200, '<p>Here is your token, in the x-practice-token header.</p>', 'text/html; charset=utf-8', { 'x-practice-token': TOKEN });
  if (what === 'secure-search' && req.method === 'POST') {
    if (req.headers['x-practice-token'] !== TOKEN) return json(403, { error: 'bad or missing x-practice-token: fetch one from /practice/api/token first' });
    const q = String(body.q || '').toLowerCase();
    return json(200, { items: PEOPLE.filter((x) => `${x.name} ${x.job_title} ${x.team}`.toLowerCase().includes(q)).map((x) => ({ alias: x.alias, name: x.name, job_title: x.job_title })) });
  }
  if (what === 'graphql' && req.method === 'POST') {
    const vars = body.variables || {};
    if (body.operationName === 'Person') { const who = person(String(vars.alias || '').toLowerCase()); return json(200, { data: { person: who ? full(who) : null } }); }
    if (body.operationName === 'Team') return json(200, { data: { team: { name: vars.team, members: PEOPLE.filter((x) => x.team === vars.team).map((x) => ({ alias: x.alias, name: x.name })) } } });
    return json(400, { errors: [{ message: 'unknown operationName: use Person or Team' }] });
  }
  return json(404, { error: 'not-found' });
}

module.exports = { handle, PEOPLE, TICKETS };
