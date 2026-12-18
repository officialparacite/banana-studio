// ==UserScript==
// @name         Banana Studio bridge
// @namespace    banana-studio/bridge
// @version      __VERSION__
// @description  Lets the Banana Studio builder (http://127.0.0.1:7788) make calls with your browser's sign-in, and design parts on the sites you open from it.
// @icon         __ICON__
// @match        *://*/*
// @run-at       document-idle
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @connect      *
// ==/UserScript==

// Made by Banana Studio (runtime __RUNTIME_VERSION__): server.js builds it from bridge/bridge-template.js.
//
// On the builder's page (it has <meta name="banana-builder">) it makes the builder's calls
// through Tampermonkey, which sends the browser's cookies for each site, and passes design
// messages between the builder and the site tab. It only takes orders from the builder page
// itself (messages from its own address).
//
// On other sites it does nothing, unless the builder just opened that site to design parts on
// it (or you pick "Banana: design this page" in the Tampermonkey menu). Then it shows the
// designer there. The two tabs talk through this script's own storage.
(function () {
  'use strict';
  const VERSION = '__VERSION__';

  // ---------- runtime/banana.js ----------
  __RUNTIME__

  const KEY = { pick: 'banana:design-pick', open: 'banana:design', page: 'banana:design-page', close: 'banana:design-close', edit: 'banana:design-edit', select: 'banana:design-select', done: 'banana:design-done', ready: 'banana:design-ready' };
  const now = () => Date.now();

  // Which page this is can only be told once the page has loaded.
  const begin = () => (document.querySelector('meta[name="banana-builder"]') ? builderSide() : siteSide());
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin, { once: true });
  else begin();

  function builderSide() {
    const ORIGIN = location.origin;
    const reply = (msg) => window.postMessage(msg, ORIGIN);
    const hello = () => reply({ type: 'banana:bridge', version: VERSION });
    const parseHeaders = (raw) => {
      const out = {};
      for (const line of String(raw || '').split(/\r?\n/)) {
        const i = line.indexOf(':');
        if (i > 0) {
          const k = line.slice(0, i).trim().toLowerCase();
          out[k] = out[k] ? out[k] + ', ' + line.slice(i + 1).trim() : line.slice(i + 1).trim();
        }
      }
      return out;
    };
    window.addEventListener('message', (ev) => {
      if (ev.origin !== ORIGIN) return; // only the builder page itself
      const m = ev.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === 'banana:ping') return hello();
      if (m.type === 'banana:design-open') return GM_setValue(KEY.open, { session: m.session, origin: m.origin, name: m.name, page: m.page, extras: m.extras, selected: m.selected || null, ts: now() });
      if (m.type === 'banana:design-page') return GM_setValue(KEY.page, { session: m.session, page: m.page, selected: m.selected, convert: m.convert || null, pick: m.pick || null, ts: now() });
      if (m.type === 'banana:design-close') return GM_setValue(KEY.close, { session: m.session, ts: now() });
      if (m.type !== 'banana:request' || typeof m.id !== 'string' || !m.request) return;
      const req = m.request;
      const done = (result) => reply({ type: 'banana:response', id: m.id, ...result });
      // A picture ("binary") comes back as a data: address the builder's page can show.
      const binary = req.binary === true;
      const picture = (r) => {
        const headers = parseHeaders(r.responseHeaders);
        const type = String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        const bytes = new Uint8Array(r.response || new ArrayBuffer(0));
        let dataUrl = '';
        if (r.status >= 200 && r.status < 300 && /^image\/[\w.+-]+$/.test(type) && bytes.length <= 8 * 1024 * 1024) {
          let text = '';
          for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          dataUrl = `data:${type};base64,${btoa(text)}`;
        }
        return { status: r.status, url: r.finalUrl || req.url, headers, text: '', dataUrl };
      };
      try {
        GM_xmlhttpRequest({
          method: String(req.method || 'GET'),
          url: String(req.url),
          headers: req.headers || {},
          data: req.body,
          timeout: 60000,
          ...(binary ? { responseType: 'arraybuffer' } : {}),
          onload: (r) => done({ ok: true, response: binary ? picture(r) : { status: r.status, url: r.finalUrl || req.url, headers: parseHeaders(r.responseHeaders), text: r.responseText } }),
          onerror: (r) => done({ ok: false, error: `Tampermonkey could not make the call${r && r.error ? ': ' + r.error : ''}` }),
          ontimeout: () => done({ ok: false, error: 'the call took longer than 60 s' }),
          onabort: () => done({ ok: false, error: 'the call was stopped' }),
        });
      } catch (e) {
        done({ ok: false, error: String(e && e.message ? e.message : e) });
      }
    });
    // What the site tab does, passed on to the builder.
    const pass = (key, type) => GM_addValueChangeListener(key, (name, old, v) => { if (v && typeof v === 'object') reply({ type, ...v }); });
    pass(KEY.edit, 'banana:design-edit');
    pass(KEY.select, 'banana:design-select');
    pass(KEY.done, 'banana:design-done');
    pass(KEY.ready, 'banana:design-ready');
    pass(KEY.pick, 'banana:design-picked');
    hello();
  }

  function siteSide() {
    const opened = now();
    let designer = null;
    let session = null;
    let used = false; // a tab designed in once doesn't take later requests by itself (a new tab is opened for them)
    function start(d) {
      if (designer) designer.stop();
      used = true;
      session = d.session;
      GM_setValue(KEY.open, { ...d, claimed: true });
      document.documentElement.dataset.bananaDesigning = d.name || '';
      designer = Banana.designSite(d.page, {
        ...(d.extras || {}),
        name: d.name,
        selected: d.selected,
        onChange: (page) => GM_setValue(KEY.edit, { session, page, ts: now() }),
        onSelect: (id) => GM_setValue(KEY.select, { session, id, ts: now() }),
        onDone: () => {
          GM_setValue(KEY.done, { session, ts: now() });
          designer = null;
          delete document.documentElement.dataset.bananaDesigning;
        },
      });
      GM_setValue(KEY.ready, { session, url: location.href, ts: now() });
    }
    // The builder opened this tab to design on it: the request is fresh and for this site.
    const wanted = (d) => d && typeof d === 'object' && !d.claimed && d.origin === location.origin && now() - d.ts < 120000;
    const first = GM_getValue(KEY.open);
    if (wanted(first)) start(first);
    // ...or the request lands just after this tab opened.
    GM_addValueChangeListener(KEY.open, (name, old, d) => { if (!designer && !used && now() - opened < 20000 && wanted(d)) start(d); });
    GM_addValueChangeListener(KEY.page, (name, old, v) => {
      if (!designer || !v || v.session !== session) return;
      designer.update(v.page);
      if (v.selected !== undefined) designer.select(v.selected);
      if (v.convert) designer.convert(v.convert.id, v.convert.mode);
      if (v.pick) designer.pick((found) => GM_setValue(KEY.pick, { session, token: v.pick, ...found, ts: now() }));
    });
    GM_addValueChangeListener(KEY.close, (name, old, v) => {
      if (!designer || !v || v.session !== session) return;
      designer.stop();
      designer = null;
      delete document.documentElement.dataset.bananaDesigning;
    });
    GM_registerMenuCommand('Banana: design this page', () => {
      const d = GM_getValue(KEY.open);
      if (d && d.origin === location.origin) start({ ...d, claimed: false });
      else alert('In the Banana builder, open a page "On an existing site" for this site, then click "Design on the site".');
    });
  }
})();
