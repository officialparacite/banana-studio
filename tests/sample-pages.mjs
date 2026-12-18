// Small pages for the tests. Each test writes the ones it needs into its own throwaway
// folder; nothing here is read from the user's pages/. They call only the practice site
// (lib/practice.js: made-up people and tickets), by addresses on the page's own site.
//   orgChart(host)    a box for an alias, a button, the person's name and a table of their team
//   findPeople(host)  fetches the practice site's token once, then runs the search that needs it
//   preset(n, word)   a tiny Factory preset (group "Factory", every part and step noted)
//   WORDTOOLS         a small library for "Run JavaScript" steps

export function orgChart(host = 'https://example.com') {
  return {
    title: 'Org chart',
    description: 'Look up a person and their team.',
    host,
    path: '/banana/org-chart',
    theme: 'light',
    grid: 24,
    version: '0.0.3',
    components: [
      { id: 'frame', type: 'panel', title: 'Org chart', x: 0, y: 0, w: 30, h: 14 },
      { id: 'alias', type: 'textbox', placeholder: 'An alias, like mchen', x: 1, y: 2, w: 10, h: 1, onEnter: [{ do: 'click', target: 'find' }] },
      { id: 'find', type: 'button', text: 'Find', style: 'primary', x: 12, y: 2, w: 4, h: 1, onClick: [
        { do: 'request', url: '/practice/api/people/{{alias | trim | lower}}', as: 'person' },
        { do: 'set', target: 'who', value: '{{person.json.name}}, {{person.json.job_title}}' },
        { do: 'request', url: '/practice/api/people?team={{person.json.team}}', as: 'team' },
        { do: 'set', target: 'people', from: 'team.json' },
      ] },
      { id: 'who', type: 'label', text: 'Nobody yet', x: 1, y: 4, w: 28, h: 1 },
      { id: 'people', type: 'table', columns: [{ key: 'alias', title: 'Alias' }, { key: 'name', title: 'Name' }, { key: 'job_title', title: 'Title' }, { key: 'city', title: 'City' }], empty: 'Nobody yet', x: 1, y: 6, w: 28, h: 7 },
      { id: 'status', type: 'status', x: 0, y: 15, w: 30, h: 3 },
    ],
  };
}

export function findPeople(host = 'https://example.com') {
  return {
    title: 'Find people',
    description: 'Search the practice site, which wants a token first.',
    host,
    path: '/banana/find-people',
    theme: 'light',
    grid: 24,
    version: '0.0.1',
    components: [
      { id: 'frame', type: 'panel', title: 'Find people', x: 0, y: 0, w: 30, h: 14 },
      { id: 'q', type: 'textbox', placeholder: 'A word, like engineer', x: 1, y: 2, w: 10, h: 1, onEnter: [{ do: 'click', target: 'go' }] },
      { id: 'go', type: 'button', text: 'Search', style: 'primary', x: 12, y: 2, w: 4, h: 1, onClick: [
        { do: 'request', as: 'token', once: true, url: '/practice/api/token' },
        { do: 'request', method: 'POST', url: '/practice/api/secure-search', headers: { 'x-practice-token': '{{token.headers.x-practice-token}}' }, body: { q: '{{q | trim}}' } },
        { do: 'set', target: 'results', from: 'response.json.items' },
      ] },
      { id: 'results', type: 'table', empty: 'Nothing yet', x: 1, y: 4, w: 28, h: 9 },
      { id: 'status', type: 'status', x: 0, y: 15, w: 30, h: 3 },
    ],
  };
}

// A Factory preset as the server's first-start copy expects them: factory/factory-NN-word.json.
export function preset(n, word, host = 'http://127.0.0.1:7788') {
  const nn = String(n).padStart(2, '0');
  return {
    name: `factory-${nn}-${word}`,
    page: {
      title: `${nn} · ${word.replace(/^./, (c) => c.toUpperCase())}`,
      description: `A test preset (${word}).`,
      note: 'A preset written by a test.',
      group: 'Factory',
      host,
      path: `/banana/factory-${nn}-${word}`,
      theme: 'light',
      grid: 24,
      version: '0.0.0',
      components: [
        { id: 'frame', type: 'panel', title: word, note: 'The frame around the page.', x: 0, y: 0, w: 20, h: 8 },
        { id: 'load', type: 'button', text: 'Load the team', style: 'primary', note: 'Asks the practice site for a team.', x: 1, y: 2, w: 6, h: 1, onClick: [
          { do: 'request', url: '/practice/api/people?team=atlas', note: 'Everyone on the atlas team.' },
          { do: 'set', target: 'rows', from: 'response.json', note: 'Shows them in the table.' },
        ] },
        { id: 'rows', type: 'table', note: 'The people that came back.', x: 1, y: 4, w: 18, h: 3 },
        { id: 'status', type: 'status', note: 'Says what ran.', x: 0, y: 9, w: 20, h: 3 },
      ],
    },
  };
}

export const WORDTOOLS = `// A small library for the tests: wordtools.titleCase('maya chen') is 'Maya Chen'.
var wordtools = {
  titleCase: function (text) {
    return String(text).replace(/\\b[a-z]/g, function (c) { return c.toUpperCase(); });
  },
};
`;
