#!/usr/bin/env node
// Works out a {{ }} value without the builder, against values you give it.
//
//   node tools/try.js "{{rows | where('level', pick) | count}}" '{"rows": [{"level": 7}], "pick": "7"}'
//   node tools/try.js "Hello {{name | default('you')}}"
//   node tools/try.js --file answer.json "{{response.json.items | pick('name') | join(', ')}}"
//
// The values are what the page would hold: part ids, kept names, call answers. With --file,
// the file's JSON is the answer of a call kept as "response" (response.json is that JSON).
// Prints the result as JSON (a text, a number, a list...), or what is wrong with the expression.
'use strict';

const fs = require('node:fs');
const { loadRuntime } = require('../lib/export');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Works out a {{ }} value without the builder.

  node tools/try.js "<text with {{ }}>" ['{"name": "value", ...}']
  node tools/try.js --file answer.json "<text>"      answer.json is a call's answer, kept as "response"
  node tools/try.js --url "/api/people/{{alias}}" '{"alias": "a/b"}'   as a call's address (values URL-encoded)

Prints the result as JSON, or what is wrong. It works out values only: it doesn't run steps or code.`);
  process.exit(0);
}
const asUrl = args.includes('--url');
if (asUrl) args.splice(args.indexOf('--url'), 1);
let values = {};
const at = args.indexOf('--file');
if (at >= 0) {
  const json = JSON.parse(fs.readFileSync(args[at + 1], 'utf8'));
  values.response = { status: 200, ok: true, json, text: JSON.stringify(json), headers: {} };
  args.splice(at, 2);
}
const [text, more] = args;
if (!text) {
  console.error('Give a text with {{ }}, and optionally the values as JSON. For example:\n  node tools/try.js "{{a + b}}" \'{"a": 1, "b": 2}\'');
  process.exit(2);
}
if (more) values = { ...values, ...JSON.parse(more) };
const { Banana } = loadRuntime();
const scope = { now: Date.now(), today: Banana._.formatDate(Date.now(), 'YYYY-MM-DD'), ...values };
try {
  const only = /^\{\{\s*([^{}]+?)\s*\}\}$/.exec(text.trim());
  const out = asUrl ? Banana._.fillUrl(text, scope) : only ? Banana._.evalExpr(scope, only[1]) : Banana._.fill(text, scope);
  console.log(JSON.stringify(out, null, 2));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
