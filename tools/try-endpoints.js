#!/usr/bin/env node
// Tries every public address the Factory presets may call, live, and prints one line each:
//
//   node tools/try-endpoints.js            one line per address, exit 1 when any fails
//   node tools/try-endpoints.js --json     the same as JSON (for saving a run)
//
// A line says: method, address, status, time, content type, the CORS header
// access-control-allow-origin (sent with an Origin like the builder's), and a short shape of
// the answer. For a site page (parts on an existing site) it counts the CSS selectors a preset
// uses instead. Node's own modules only (fetch is built into Node 20+). The tests never run
// this file: they must not call the internet.
'use strict';

const ORIGIN = 'http://127.0.0.1:7788';
const AGENT = 'BananaStudio-try-endpoints/1.0 (https://example.com/banana-studio)';
const TIMEOUT_MS = 15000;

// expect: the status that counts as working. sel: selectors a site preset uses, each with a
// pattern that finds it in the page's HTML (a rough count, no DOM here).
const ENDPOINTS = [
  // jsonplaceholder: made-up users, posts, todos. Writes are faked (nothing is stored).
  { name: 'placeholder user', url: 'https://jsonplaceholder.typicode.com/users/3' },
  { name: 'placeholder posts of a user', url: 'https://jsonplaceholder.typicode.com/posts?userId=3' },
  { name: 'placeholder todos', url: 'https://jsonplaceholder.typicode.com/todos?userId=1' },
  { name: 'placeholder new post', method: 'POST', url: 'https://jsonplaceholder.typicode.com/posts', body: { title: 'Hello', body: 'From a test', userId: 1 }, expect: 201 },
  { name: 'placeholder unknown user', url: 'https://jsonplaceholder.typicode.com/users/999', expect: 404 },
  // dummyjson: made-up shop data, and a login that answers with a token.
  { name: 'dummyjson products', url: 'https://dummyjson.com/products?limit=5&select=title,price,rating,stock,category' },
  { name: 'dummyjson one product', url: 'https://dummyjson.com/products/1' },
  { name: 'dummyjson search', url: 'https://dummyjson.com/products/search?q=phone&limit=3' },
  { name: 'dummyjson categories', url: 'https://dummyjson.com/products/category-list' },
  { name: 'dummyjson quote', url: 'https://dummyjson.com/quotes/random' },
  { name: 'dummyjson login', method: 'POST', url: 'https://dummyjson.com/auth/login', body: { username: 'emilys', password: 'emilyspass', expiresInMins: 30 } },
  { name: 'dummyjson me (token)', url: 'https://dummyjson.com/auth/me', headers: (done) => ({ authorization: `Bearer ${(done['dummyjson login'] && done['dummyjson login'].json && done['dummyjson login'].json.accessToken) || 'none'}` }) },
  { name: 'dummyjson me (no token)', url: 'https://dummyjson.com/auth/me', expect: 401 },
  // httpbin: echoes what it was sent, and answers any status on request.
  { name: 'httpbin get', url: 'https://httpbin.org/get?city=Lisbon' },
  { name: 'httpbin post', method: 'POST', url: 'https://httpbin.org/post', body: { name: 'Sam', count: 3 } },
  { name: 'httpbin headers', url: 'https://httpbin.org/headers', headers: { 'x-hello': 'banana' } },
  { name: 'httpbin bearer', url: 'https://httpbin.org/bearer', headers: { authorization: 'Bearer practice-token' } },
  { name: 'httpbin answer headers', url: 'https://httpbin.org/response-headers?x-quota=7&x-plan=free' },
  { name: 'httpbin status 404', url: 'https://httpbin.org/status/404', expect: 404 },
  { name: 'httpbin status 500', url: 'https://httpbin.org/status/500', expect: 500 },
  { name: 'httpbin delay 2s', url: 'https://httpbin.org/delay/2' },
  // postman-echo: the same idea as httpbin, as a spare.
  { name: 'postman-echo get', url: 'https://postman-echo.com/get?city=Lisbon' },
  { name: 'postman-echo post', method: 'POST', url: 'https://postman-echo.com/post', body: { name: 'Sam' } },
  { name: 'postman-echo status 404', url: 'https://postman-echo.com/status/404', expect: 404 },
  // open-meteo: weather numbers and a place search, no key.
  { name: 'open-meteo now', url: 'https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.14&current=temperature_2m,wind_speed_10m,relative_humidity_2m' },
  { name: 'open-meteo 7 days', url: 'https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.14&daily=temperature_2m_max,temperature_2m_min&timezone=auto' },
  { name: 'open-meteo place search', url: 'https://geocoding-api.open-meteo.com/v1/search?name=Lisbon&count=3' },
  // Wikipedia's page summary: a text and a picture for a title.
  { name: 'wikipedia summary', url: 'https://en.wikipedia.org/api/rest_v1/page/summary/Banana' },
  { name: 'wikipedia summary, spaces', url: 'https://en.wikipedia.org/api/rest_v1/page/summary/Golden%20Gate%20Bridge' },
  { name: 'wikipedia summary unknown', url: 'https://en.wikipedia.org/api/rest_v1/page/summary/Zzqxj_no_such_page_42', expect: 404 },
  // dog.ceo: random dog pictures.
  { name: 'dog.ceo random', url: 'https://dog.ceo/api/breeds/image/random' },
  { name: 'dog.ceo breeds', url: 'https://dog.ceo/api/breeds/list/all' },
  { name: 'dog.ceo one breed', url: 'https://dog.ceo/api/breed/beagle/images/random' },
  // Better ones, if they hold up: money rates, countries, a demo API with numbers.
  { name: 'frankfurter rates', url: 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP,JPY' },
  // Dropped after run 1 (18 Dec): api.frankfurter.app (moved to api.frankfurter.dev, answers 301),
  // restcountries.com v3.1 (answers {"success":false} "This API version has been deprecated").
  { name: 'pokeapi', url: 'https://pokeapi.co/api/v2/pokemon/pikachu' },
  { name: 'hn top stories', url: 'https://hacker-news.firebaseio.com/v0/topstories.json' },
  { name: 'hn one item', url: (done) => `https://hacker-news.firebaseio.com/v0/item/${(done['hn top stories'] && Array.isArray(done['hn top stories'].json) && done['hn top stories'].json[0]) || 1}.json` },
  { name: 'github repo', url: 'https://api.github.com/repos/nodejs/node' },
  { name: 'open library search', url: 'https://openlibrary.org/search.json?q=dune&limit=3&fields=title,author_name,first_publish_year' },
  // The page a preset of its own lives on (host + a made-up path): it must answer Not Found.
  { name: 'example.com made-up path', url: 'https://example.com/banana/factory-04-02-tip', expect: 404 },
  // Sites for "parts on an existing site".
  { name: 'wikipedia article page', url: 'https://en.wikipedia.org/wiki/Banana', html: true, sel: [
    ['#firstHeading', /id="firstHeading"/g],
    ['.mw-page-title-main (title text)', /class="mw-page-title-main"/g],
    ['#mw-content-text', /id="mw-content-text"/g],
    ['#mw-content-text p (paragraphs)', /<p[ >]/g],
    ['h2 (section headings)', /<h2[ >]/g],
    ['table.infobox', /<table class="infobox[ "]/g],
    ['sup.reference (footnote marks)', /<sup[^>]*class="[^"]*\breference\b/g],
    ['#mw-content-text a (links)', /<a [^>]*href="(\.\/|\/wiki\/)/g],
    ['img (pictures)', /<img /g],
    ['#searchInput (search box)', /id="searchInput"/g],
  ] },
  { name: 'wikipedia other article', url: 'https://en.wikipedia.org/wiki/Lisbon', html: true, sel: [
    ['#firstHeading', /id="firstHeading"/g],
    ['h2', /<h2[ >]/g],
    ['table.infobox', /<table class="infobox[ "]/g],
    ['sup.reference', /<sup[^>]*class="[^"]*\breference\b/g],
  ] },
  { name: 'hacker news front page', url: 'https://news.ycombinator.com/', html: true, sel: [
    ['tr.athing (story rows, id = story id)', /<tr class="athing[^"]*" id="\d+"/g],
    ['.titleline > a (story links)', /<span class="titleline"><a /g],
    ['span.score (points)', /<span class="score"/g],
    ['span.age (when)', /<span class="age"/g],
    ['span.rank (1., 2., ...)', /<span class="rank">/g],
    ['span.age[title] (time, ISO)', /<span class="age" title="/g],
    ['.subline a[href^="item?id="] (comments link)', /<a href="item\?id=\d+">\d+&nbsp;comment/g],
    ['span.sitestr (site of the link)', /class="sitestr"/g],
    ['td.subtext', /class="subtext"/g],
    ['input[name=q] (search)', /name="q"/g],
  ] },
  { name: 'hacker news second page', url: 'https://news.ycombinator.com/news?p=2', html: true, sel: [
    ['tr.athing', /<tr class="athing[^"]*" id="\d+"/g],
    ['span.score', /<span class="score"/g],
  ] },
];

// A short picture of a value: {a, b, c{d, e}} for objects, [10 × {...}] for lists.
function shape(v, depth = 0) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return v.length ? `[${v.length} × ${shape(v[0], depth + 1)}]` : '[]';
  if (typeof v === 'object') {
    const keys = Object.keys(v);
    if (depth >= 2) return `{${keys.length} fields}`;
    const shown = keys.slice(0, depth ? 5 : 9).map((k) => (v[k] && typeof v[k] === 'object' ? `${k}${shape(v[k], depth + 1)}` : k));
    return `{${shown.join(', ')}${keys.length > shown.length ? `, +${keys.length - shown.length}` : ''}}`;
  }
  return typeof v === 'string' ? `"${v.slice(0, 24)}${v.length > 24 ? '…' : ''}"` : String(v);
}

async function tryOne(e, done) {
  const method = e.method || 'GET';
  const headers = { 'user-agent': AGENT, origin: ORIGIN, accept: e.html ? 'text/html' : 'application/json, */*', ...(typeof e.headers === 'function' ? e.headers(done) : e.headers || {}) };
  let body;
  if (e.body !== undefined) { body = JSON.stringify(e.body); headers['content-type'] = 'application/json'; }
  const started = Date.now();
  const url = typeof e.url === 'function' ? e.url(done) : e.url;
  const out = { name: e.name, method, url, expect: e.expect || 200 };
  try {
    const res = await fetch(url, { method, headers, body, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await res.text();
    out.status = res.status;
    out.ms = Date.now() - started;
    out.type = (res.headers.get('content-type') || '').split(';')[0];
    out.cors = res.headers.get('access-control-allow-origin') || '-';
    out.limit = res.headers.get('x-ratelimit-limit') || res.headers.get('ratelimit-limit') || '';
    out.remaining = res.headers.get('x-ratelimit-remaining') || res.headers.get('ratelimit-remaining') || '';
    if (e.html) {
      out.shape = e.sel.map(([sel, re]) => `${sel}: ${(text.match(re) || []).length}`).join('; ');
      out.missing = e.sel.filter(([, re]) => !(text.match(re) || []).length).map(([sel]) => sel);
    } else {
      try { out.json = JSON.parse(text); out.shape = shape(out.json); } catch (err) { out.shape = `text, ${text.length} chars: ${text.slice(0, 40).replace(/\s+/g, ' ')}`; }
    }
    out.ok = out.status === out.expect && !(out.missing && out.missing.length);
  } catch (err) {
    out.ms = Date.now() - started;
    out.status = 0;
    out.ok = false;
    out.shape = `no answer: ${err.cause ? err.cause.code || err.cause.message : err.message}`;
  }
  return out;
}

async function main() {
  const asJson = process.argv.includes('--json');
  const done = {};
  const rows = [];
  for (const e of ENDPOINTS) {
    const r = await tryOne(e, done); // one at a time: gentle on the sites, and the token call needs the login first
    done[e.name] = r;
    rows.push(r);
    if (!asJson) {
      const lim = r.limit ? ` limit ${r.limit}${r.remaining ? `/${r.remaining} left` : ''}` : '';
      console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.method.padEnd(4)} ${r.url}  ${r.status}${r.status !== r.expect ? ` (wanted ${r.expect})` : ''} ${r.ms}ms ${r.type || '-'} cors:${r.cors || '-'}${lim}  ${r.shape}`);
    }
  }
  const failed = rows.filter((r) => !r.ok);
  if (asJson) console.log(JSON.stringify({ at: new Date().toISOString(), rows: rows.map(({ json, ...r }) => r) }, null, 2));
  else console.log(`\n${rows.length - failed.length} of ${rows.length} answered as expected${failed.length ? `; failed: ${failed.map((r) => r.name).join(', ')}` : ''}.`);
  process.exit(failed.length ? 1 : 0);
}

main();
