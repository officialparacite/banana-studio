// The JavaScript of chapter 10's Script components, written as real functions so that
// try.js can run exactly this code (no eval). ch10.js puts each function's body into a Script.
// The names a Script gets from the runtime: input, values, get, set, request, log, wait.
'use strict';

// 10.01: changes its input and gives a result with two fields.
async function sortWords(input) {
  // "input" is the text wired into "Give it".
  const words = String(input).split(',').map((w) => w.trim()).filter(Boolean);
  words.sort();
  // What you return is the result. It can have fields: wire from result.sorted or result.count.
  return { sorted: words.join(', '), count: words.length };
}

// 10.02: makes its own calls with request, one after the other.
async function askUsers(input, request) {
  // "input" is how many users to ask for (5 at most). One call each, in a loop.
  const many = Math.min(Number(input) || 1, 5);
  const names = [];
  for (let n = 1; n <= many; n++) {
    const answer = await request('https://jsonplaceholder.typicode.com/users/' + n);
    if (!answer.ok) throw new Error('User ' + n + ' answered ' + answer.status);
    names.push(answer.json.name);
  }
  return { names: names.join(', '), count: names.length };
}

// 10.03: a job no ready-made component does.
async function capitals(input) {
  // A capital first letter for every word.
  const words = String(input).split(' ').filter(Boolean);
  return words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

// The lines between a function's first { and last }, without their two spaces of indent.
function body(fn) {
  const src = fn.toString();
  const lines = src.slice(src.indexOf('{') + 1, src.lastIndexOf('}')).split('\n');
  return lines.filter((l, i) => l.trim() || (i > 0 && i < lines.length - 1)).map((l) => l.replace(/^ {2}/, '')).join('\n');
}

module.exports = { sortWords, askUsers, capitals, body };
