#!/usr/bin/env node
// Calls the public addresses the recipes and samples use, once each, and checks that every field
// the recipes wire from is in the real answer. Needs the internet, so check-skill.js does not run it.
//   node tools/try-recipes-live.js
'use strict';
const at = (v, p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), v);
const CALLS = [
  ['recipe 1, 7', 'https://dummyjson.com/products/1', {}, ['title', 'description', 'thumbnail']],
  ['recipe 2', 'https://dummyjson.com/products/search?q=phone&limit=5', {}, ['products.0.title', 'products.0.price']],
  ['recipe 3', 'https://jsonplaceholder.typicode.com/posts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Hello', userId: 1 }) }, ['id']],
  ['recipe 4', 'https://httpbin.org/headers', { headers: { 'x-hello': 'banana' } }, ['headers.X-Hello']],
  ['recipe 6, 8, examples', 'https://dummyjson.com/products?limit=5&select=title,price,stock,category,rating', {}, ['products.0.title', 'products.0.stock', 'products.0.category', 'products.0.rating', 'products.0.id', 'total']],
  ['recipe 9', 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD', {}, ['rates.USD']],
  ['recipe 12', 'https://geocoding-api.open-meteo.com/v1/search?count=1&name=Lisbon', {}, ['results.0.latitude', 'results.0.longitude']],
  ['recipe 13', 'https://en.wikipedia.org/api/rest_v1/page/summary/Banana', {}, ['description']],
  ['recipe 14', 'https://dummyjson.com/products/category-list', {}, ['0']],
  ['recipe 14', 'https://dummyjson.com/products/category/beauty?limit=10&select=title,price,rating,thumbnail', {}, ['products.0.thumbnail', 'total']],
  ['SKILL.md sample', 'https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.14&current=temperature_2m', {}, ['current.temperature_2m']],
  ['tools.md sample', 'https://dog.ceo/api/breeds/image/random', {}, ['message']],
];
(async () => {
  let bad = 0;
  const one = async (name, url, opts, paths) => {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
      const json = await r.json();
      const missing = paths.filter((p) => at(json, p) == null);
      if (!r.ok || missing.length) bad += 1;
      console.log(`${r.ok && !missing.length ? 'ok  ' : 'FAIL'} ${r.status} ${name}: ${url.slice(0, 80)}${missing.length ? `  missing: ${missing.join(', ')}` : ''}`);
      return json;
    } catch (e) { bad += 1; console.log(`FAIL ${name}: ${url.slice(0, 80)}  ${e.message}`); return null; }
  };
  for (const c of CALLS) await one(...c);
  // recipe 5: the token from the first call goes into the header of the second
  const login = await one('recipe 5 (sign-in)', 'https://dummyjson.com/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'emilys', password: 'emilyspass', expiresInMins: 30 }) }, ['accessToken']);
  if (login && login.accessToken) await one('recipe 5 (who am I)', 'https://dummyjson.com/auth/me', { headers: { authorization: `Bearer ${login.accessToken}` } }, ['firstName']);
  console.log(bad ? `${bad} call(s) failed.` : 'Every call answered with the fields the recipes use.');
  process.exit(bad ? 1 : 0);
})();
