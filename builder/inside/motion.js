// Motion and sound for the inside canvas. It only listens to the canvas's events
// (inside:open, inside:step, ...) and animates what the canvas drew. It never moves a
// node's left/top and never touches the world's transform. Its own short-lived elements
// carry the class "in-fx" and are always removed. Without GSAP, or with reduced motion,
// states change at once and nothing travels.
(function () {
  'use strict';
  if (window.InsideMotion) return;

  var KEY = 'banana:inside-sound';
  var SVG = 'http://www.w3.org/2000/svg';
  var COLORS = { event: '#b392ff', text: '#6cb6ff', number: '#ffb547', yesno: '#7ee787', list: '#dfe9e2', any: '#c9d1d9' };
  var RED = '#ff6b6b';
  var forced = null; // InsideMotion.reduce(true|false) for tests; null follows the system
  var query = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var live = new Set(); // every in-fx element now on the page
  var lit = new Map(); // node id -> the header glowing while its step runs
  var wires = new Map(); // wire id -> { d, color, width }: where a wire was, for when it goes
  var lastFrom = null; // the rectangle the inside opened from
  var lastRect = null; // where #inside was on the screen
  var pointer = null; // the last pointer place, for a refused connection

  var gs = function () { return window.gsap || null; };
  var reduced = function () { return forced !== null ? forced : !!(query && query.matches); };
  var moving = function () { return !!gs() && !reduced(); };
  var root = function () { return document.getElementById('inside'); };
  var esc = function (s) { return window.CSS && CSS.escape ? CSS.escape(String(s)) : String(s).replace(/["\\\]]/g, '\\$&'); };
  var idOf = function (x) { return x && typeof x === 'object' ? x.id : x; };
  var find = function (sel) { var r = root(); return r ? r.querySelector(sel) : null; };
  var nodeEl = function (id) { return id == null ? null : find('.in-node[data-node="' + esc(id) + '"]'); };
  var wireEl = function (id) { return id == null ? null : find('path.in-wire[data-wire="' + esc(id) + '"]'); };
  var world = function () { return find('.in-world'); };
  var wireSvg = function () { return find('svg.in-wires'); };

  // An element may be drawn just after its event: look now, then once more on the next frame.
  function soon(get, then) {
    var el = get();
    if (el) return then(el);
    requestAnimationFrame(function () { var again = get(); if (again) then(again); });
  }

  // ---------- short-lived elements ----------
  function fx(el, parent, ms) {
    el.classList.add('in-fx');
    el.setAttribute('aria-hidden', 'true');
    el.style.pointerEvents = 'none';
    parent.appendChild(el);
    live.add(el);
    el._fxTimer = setTimeout(function () { drop(el); }, (ms || 1000) + 1500); // a safety net: nothing stays behind
    return el;
  }
  function drop(el) {
    if (!el) return;
    clearTimeout(el._fxTimer);
    live.delete(el);
    var g = gs();
    if (g) g.killTweensOf(el);
    if (el._fxDone) { var done = el._fxDone; el._fxDone = null; done(); }
    if (el.parentNode) el.parentNode.removeChild(el);
  }
  function dropAll() { Array.from(live).forEach(drop); }

  // ---------- places and colors ----------
  // The world may be panned and zoomed: a place on the screen as a place in the world.
  function toWorld(cx, cy) {
    var w = world();
    if (!w) return { x: cx, y: cy, scale: 1 };
    var r = w.getBoundingClientRect(), scale = 1;
    try { scale = new DOMMatrixReadOnly(getComputedStyle(w).transform).a || 1; } catch (e) { scale = 1; }
    return { x: (cx - r.left) / scale, y: (cy - r.top) / scale, scale: scale };
  }
  function wireLook(path) {
    var cs = getComputedStyle(path);
    var color = cs.stroke && cs.stroke !== 'none' ? cs.stroke : COLORS[path.getAttribute('data-type')] || COLORS.any;
    return { d: path.getAttribute('d') || '', color: color, width: parseFloat(cs.strokeWidth) || 2 };
  }
  function remember() {
    var r = root();
    if (!r) return;
    var box = r.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) lastRect = { left: box.left, top: box.top, width: box.width, height: box.height };
    r.querySelectorAll('path.in-wire[data-wire]').forEach(function (p) { wires.set(p.getAttribute('data-wire'), wireLook(p)); });
  }
  // The color a node's header glows in: its group's color when the canvas gives one.
  function groupColor(node, head) {
    var cs = getComputedStyle(node);
    var named = (cs.getPropertyValue('--group') || cs.getPropertyValue('--group-color') || '').trim();
    if (named) return named;
    var bg = head ? getComputedStyle(head).backgroundColor : '';
    if (bg && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)|transparent/.test(bg)) return bg;
    return COLORS.event;
  }
  function rectOf(r) {
    if (!r) return null;
    var left = r.left != null ? r.left : r.x, top = r.top != null ? r.top : r.y;
    if (![left, top, r.width, r.height].every(function (n) { return typeof n === 'number' && isFinite(n); })) return null;
    return r.width > 0 && r.height > 0 ? { left: left, top: top, width: r.width, height: r.height } : null;
  }

  // ---------- open and close ----------
  function onOpen(detail) {
    var r = root(), g = gs();
    dropAll(); lit.clear(); wires.clear();
    lastFrom = rectOf(detail && detail.fromRect);
    if (!r) return;
    if (g) { g.killTweensOf(r); g.set(r, { clearProps: 'transform,opacity,transformOrigin' }); }
    remember();
    speaker();
    requestAnimationFrame(function () { remember(); speaker(); });
    if (!moving()) return;
    var box = r.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return grow(r, box);
    // The event came before the canvas was shown: grow it on the next frame, before it is first painted.
    var from = lastFrom;
    requestAnimationFrame(function () {
      var later = r.getBoundingClientRect();
      if (lastFrom === from && moving() && later.width > 0 && later.height > 0) grow(r, later);
    });
  }
  function grow(r, box) {
    var g = gs();
    if (lastFrom) {
      g.fromTo(r, {
        scaleX: Math.max(0.04, lastFrom.width / box.width), scaleY: Math.max(0.04, lastFrom.height / box.height), opacity: 0.25,
        transformOrigin: (lastFrom.left + lastFrom.width / 2 - box.left) + 'px ' + (lastFrom.top + lastFrom.height / 2 - box.top) + 'px',
      }, { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.32, ease: 'power3.out', clearProps: 'transform,opacity,transformOrigin' });
    } else {
      g.fromTo(r, { opacity: 0 }, { opacity: 1, duration: 0.14, ease: 'power1.out', clearProps: 'opacity' });
    }
  }
  // The canvas empties #inside as it closes, so the way back is drawn with a stand-in sheet
  // that shrinks to the part's rectangle (or just fades when there is none).
  function onClose() {
    var r = root(), g = gs();
    var box = r ? r.getBoundingClientRect() : null;
    var at = box && box.width > 0 && box.height > 0 ? box : lastRect;
    var bg = r ? getComputedStyle(r).backgroundColor : '';
    dropAll(); lit.clear(); wires.clear();
    if (r && g) { g.killTweensOf(r); g.set(r, { clearProps: 'transform,opacity,transformOrigin' }); }
    var from = lastFrom;
    lastFrom = null; lastRect = null;
    if (!moving() || !at) return;
    var sheet = document.createElement('div');
    sheet.style.cssText = 'position:fixed;z-index:9999;border-radius:6px;left:' + at.left + 'px;top:' + at.top + 'px;width:' + at.width + 'px;height:' + at.height + 'px;';
    sheet.style.background = bg && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)|transparent/.test(bg) ? bg : '#1f242c';
    fx(sheet, document.body, 320);
    if (from) {
      g.fromTo(sheet, { scaleX: 1, scaleY: 1, opacity: 0.92, transformOrigin: (from.left + from.width / 2 - at.left) + 'px ' + (from.top + from.height / 2 - at.top) + 'px' },
        { scaleX: Math.max(0.04, from.width / at.width), scaleY: Math.max(0.04, from.height / at.height), opacity: 0, duration: 0.3, ease: 'power3.out', onComplete: function () { drop(sheet); } });
    } else {
      g.fromTo(sheet, { opacity: 0.8 }, { opacity: 0, duration: 0.14, ease: 'power1.in', onComplete: function () { drop(sheet); } });
    }
  }

  // ---------- a node pops in ----------
  function onNodeAdded(detail) {
    if (!moving()) return;
    var id = idOf(detail && detail.node);
    soon(function () { return nodeEl(id); }, function (el) {
      gs().fromTo(el, { scale: 0.85 }, { scale: 1, duration: 0.22, ease: 'back.out(2.4)', clearProps: 'transform', overwrite: 'auto' });
    });
  }

  // ---------- the live wire catches a dot ----------
  // x, y may be a place in the world or on the screen: the nearer dot decides.
  function dotNear(x, y) {
    var r = root(), best = null;
    if (!r) return null;
    r.querySelectorAll('.in-dot').forEach(function (dot) {
      var b = dot.getBoundingClientRect();
      if (!b.width && !b.height) return;
      var cx = b.left + b.width / 2, cy = b.top + b.height / 2, w = toWorld(cx, cy);
      var far = Math.min(Math.hypot(cx - x, cy - y), Math.hypot(w.x - x, w.y - y));
      if (far <= 14 && (!best || far < best.far)) best = { dot: dot, far: far, x: w.x, y: w.y };
    });
    return best;
  }
  function ring(x, y, color, ms) {
    var w = world();
    if (!w) return null;
    var el = document.createElement('div');
    el.style.cssText = 'position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;box-sizing:border-box;left:' + x + 'px;top:' + y + 'px;';
    el.style.border = '2px solid ' + color;
    return fx(el, w, ms);
  }
  function onSnap(detail) {
    if (!detail || !detail.on || !moving()) return;
    var x = Number(detail.x), y = Number(detail.y);
    if (!isFinite(x) || !isFinite(y)) return;
    var near = dotNear(x, y), g = gs();
    var color = near ? COLORS[near.dot.getAttribute('data-type')] || COLORS.any : COLORS.any;
    var el = ring(near ? near.x : x, near ? near.y : y, color, 300);
    if (el) g.fromTo(el, { scale: 0.5, opacity: 0.95 }, { scale: 2.6, opacity: 0, duration: 0.3, ease: 'power2.out', onComplete: function () { drop(el); } });
    if (near) g.fromTo(near.dot, { scale: 1.7 }, { scale: 1, duration: 0.26, ease: 'back.out(3)', clearProps: 'transform', overwrite: 'auto' });
  }

  // ---------- a wire connects, a wire goes ----------
  function stroke(look, extra) {
    var p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', look.d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', look.color);
    p.setAttribute('stroke-width', String(look.width + (extra || 0)));
    p.setAttribute('stroke-linecap', 'round');
    return p;
  }
  function onWireAdded(detail) {
    var id = idOf(detail && detail.wire);
    play('connect');
    soon(function () { return wireEl(id); }, function (path) {
      var look = wireLook(path), svg = path.ownerSVGElement;
      wires.set(String(id), look);
      if (!moving() || !svg || !look.d) return;
      var length = 0;
      try { length = path.getTotalLength(); } catch (e) { length = 0; }
      if (!length) return;
      // A copy draws itself in from the start; the real wire (and its own dashes) waits unseen below it.
      var copy = stroke(look, 0.5), before = path.style.opacity;
      copy.style.strokeDasharray = length + ' ' + length;
      copy.style.strokeDashoffset = String(length);
      path.style.opacity = '0';
      copy._fxDone = function () { if (before) path.style.opacity = before; else path.style.removeProperty('opacity'); };
      fx(copy, svg, 250);
      gs().to(copy, { strokeDashoffset: 0, duration: 0.25, ease: 'power2.out', onComplete: function () { drop(copy); } });
    });
  }
  function onWireRemoved(detail) {
    var id = idOf(detail && detail.wire), path = wireEl(id), svg = wireSvg();
    var look = path ? wireLook(path) : wires.get(String(id));
    play('disconnect');
    wires.delete(String(id));
    if (!moving() || !svg || !look || !look.d) return;
    var streak = stroke(look, 3);
    fx(streak, svg, 220);
    gs().fromTo(streak, { opacity: 0.85 }, { opacity: 0, duration: 0.22, ease: 'power1.out', onComplete: function () { drop(streak); } });
  }

  // ---------- a step runs ----------
  function glow(color) { return color + ' 0px 0px 0px 1px, ' + color + ' 0px 0px 14px 2px'; }
  var NO_GLOW = 'rgba(0,0,0,0) 0px 0px 0px 0px, rgba(0,0,0,0) 0px 0px 0px 0px';
  function unlight(id, fade) {
    var head = lit.get(id), g = gs();
    if (!head) return;
    lit.delete(id);
    if (g) g.killTweensOf(head, 'boxShadow');
    if (fade && moving()) g.to(head, { boxShadow: NO_GLOW, duration: 0.35, ease: 'power1.out', clearProps: 'boxShadow' });
    else head.style.removeProperty('box-shadow');
  }
  function pulse(path) {
    var svg = path.ownerSVGElement, look = wireLook(path), g = gs();
    if (!svg || !look.d) return;
    var dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '4');
    dot.setAttribute('fill', '#ffffff');
    dot.setAttribute('stroke', look.color);
    dot.setAttribute('stroke-width', '2');
    fx(dot, svg, 450);
    var done = function () { drop(dot); };
    if (window.MotionPathPlugin) {
      g.fromTo(dot, { opacity: 1 }, { motionPath: { path: path }, opacity: 1, duration: 0.45, ease: 'power1.inOut', onComplete: done });
    } else {
      var length = path.getTotalLength(), at = { t: 0 };
      g.to(at, { t: 1, duration: 0.45, ease: 'power1.inOut', onComplete: done, onUpdate: function () {
        var p = path.getPointAtLength(at.t * length);
        dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
      } });
    }
  }
  function onStep(detail) {
    var id = idOf(detail && detail.node), node = nodeEl(id), g = gs(), r = root();
    if (!detail || id == null) return;
    if (detail.phase === 'start') {
      if (!node) return;
      var head = node.querySelector('.in-head') || node;
      unlight(id, false);
      lit.set(id, head);
      if (moving()) g.to(head, { boxShadow: glow(groupColor(node, head)), duration: 0.12, ease: 'power1.out', overwrite: 'auto' });
      else head.style.boxShadow = glow(groupColor(node, head));
      if (moving()) r.querySelectorAll('path.in-wire[data-to="' + esc(id) + '"]:not(.is-live)').forEach(pulse);
      return;
    }
    if (detail.phase !== 'end') return;
    var failed = detail.ok === false;
    unlight(id, !failed);
    if (failed) play('fail');
    else if (r && !r.querySelector('path.in-wire[data-from="' + esc(id) + '"]')) play('done'); // nothing leads on from here: the run's last node
    if (!node) return;
    if (!failed) {
      if (moving()) g.fromTo(node, { filter: 'brightness(1.45)' }, { filter: 'brightness(1)', duration: 0.35, ease: 'power1.out', clearProps: 'filter', overwrite: 'auto' });
      return;
    }
    // A failed step: red for a second, and a shake (6 px, three times) when things may move.
    clearTimeout(node._fxRed);
    if (g) g.killTweensOf(node, 'boxShadow,x');
    node.style.boxShadow = glow(RED);
    node._fxRed = setTimeout(function () {
      if (moving()) gs().to(node, { boxShadow: NO_GLOW, duration: 0.25, clearProps: 'boxShadow' });
      else node.style.removeProperty('box-shadow');
    }, 1000);
    if (moving()) g.fromTo(node, { x: 0 }, { keyframes: { x: [0, -6, 6, -6, 6, -6, 6, 0], ease: 'none' }, duration: 0.42, overwrite: 'auto', onComplete: function () { g.set(node, { clearProps: 'transform' }); } });
  }

  // ---------- a connection the model refused ----------
  function onRefused() {
    if (!moving()) return;
    var g = gs(), path = find('path.in-wire.is-live'), at = null;
    if (path) {
      try { at = path.getPointAtLength(path.getTotalLength()); } catch (e) { at = null; }
      // GSAP moves an SVG shape with its transform attribute: put back what the wire had before.
      var hadMove = path.getAttribute('transform'), hadOrigin = path.style.transformOrigin;
      g.fromTo(path, { x: 0 }, { keyframes: { x: [0, -5, 5, 0], ease: 'none' }, duration: 0.18, overwrite: 'auto', onComplete: function () {
        g.set(path, { clearProps: 'transform' });
        if (hadMove === null) path.removeAttribute('transform'); else path.setAttribute('transform', hadMove);
        if (hadOrigin) path.style.transformOrigin = hadOrigin; else path.style.removeProperty('transform-origin');
        if (!path.getAttribute('style')) path.removeAttribute('style');
      } });
    }
    if (!at && pointer) at = toWorld(pointer.x, pointer.y);
    var el = at ? ring(at.x, at.y, RED, 260) : null;
    if (el) g.fromTo(el, { x: 0, opacity: 1 }, { keyframes: { x: [0, -6, 6, 0], ease: 'none' }, opacity: 0, duration: 0.26, onComplete: function () { drop(el); } });
  }

  // ---------- sounds: made with WebAudio, no files, off until asked for ----------
  var audio = null, soundIsOn = false, heard = [], lastDone = 0;
  try { soundIsOn = window.localStorage.getItem(KEY) === '1'; } catch (e) { soundIsOn = false; }
  var NOTES = {
    connect: [{ f: 880, t: 0, d: 0.05, v: 0.05 }],
    disconnect: [{ f: 420, t: 0, d: 0.06, v: 0.05 }],
    done: [{ f: 660, t: 0, d: 0.09, v: 0.05 }, { f: 990, t: 0.1, d: 0.12, v: 0.05 }],
    fail: [{ f: 82, t: 0, d: 0.18, v: 0.14, wave: 'triangle' }],
  };
  function play(name) {
    if (!soundIsOn || !NOTES[name]) return;
    if (name === 'done') { var now = Date.now(); if (now - lastDone < 250) return; lastDone = now; }
    heard.push(name);
    if (heard.length > 40) heard.shift();
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audio) audio = new Ctx();
      if (audio.state === 'suspended') audio.resume();
      NOTES[name].forEach(function (n) {
        var osc = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + n.t;
        osc.type = n.wave || 'sine';
        osc.frequency.value = n.f;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(n.v, at + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + n.d);
        osc.connect(gain); gain.connect(audio.destination);
        osc.start(at); osc.stop(at + n.d + 0.02);
      });
    } catch (e) { /* no sound on this machine: the picture still works */ }
  }
  function paint(button) {
    button.textContent = soundIsOn ? '🔊' : '🔇';
    button.title = soundIsOn ? 'Sound is on. Click to turn it off.' : 'Sound is off. Click to turn it on.';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', soundIsOn ? 'true' : 'false');
  }
  // A small speaker button in the canvas's top strip, when the canvas has one.
  function speaker() {
    var top = find('.in-top');
    if (!top) return;
    var button = top.querySelector('button.in-sound');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'in-sound';
      button.style.cssText = 'background:none;border:0;padding:2px 6px;font:inherit;color:inherit;cursor:pointer;opacity:.8;';
      button.addEventListener('click', function () { sound(!soundIsOn); if (soundIsOn) play('connect'); });
      top.appendChild(button);
    }
    paint(button);
  }
  function sound(on) {
    soundIsOn = !!on;
    try { if (soundIsOn) window.localStorage.setItem(KEY, '1'); else window.localStorage.removeItem(KEY); } catch (e) { /* not remembered */ }
    document.querySelectorAll('button.in-sound').forEach(paint);
    return soundIsOn;
  }

  // ---------- listening ----------
  var HANDLERS = {
    'inside:open': onOpen, 'inside:close': onClose, 'inside:node-added': onNodeAdded, 'inside:snap': onSnap,
    'inside:wire-added': onWireAdded, 'inside:wire-removed': onWireRemoved, 'inside:step': onStep, 'inside:refused': onRefused,
    'inside:changed': function () { remember(); speaker(); },
    'inside:select': speaker, // the top strip may have been redrawn: keep the speaker button in it
  };
  Object.keys(HANDLERS).forEach(function (name) {
    document.addEventListener(name, function (ev) {
      try { HANDLERS[name](ev.detail || {}); } catch (e) { if (window.console) console.warn('InsideMotion: ' + name + ': ' + (e && e.message)); }
    });
  });
  document.addEventListener('pointermove', function (ev) { pointer = { x: ev.clientX, y: ev.clientY }; }, { passive: true, capture: true });
  if (gs() && window.MotionPathPlugin) gs().registerPlugin(window.MotionPathPlugin);

  window.InsideMotion = {
    sound: sound,
    soundOn: function () { return soundIsOn; },
    // true or false overrides the system's "reduce motion" setting (for tests); null follows it again.
    reduce: function (v) { forced = v === true || v === false ? v : null; if (reduced()) dropAll(); return reduced(); },
    reduced: reduced,
    heard: function () { return heard.slice(); }, // the sounds asked for so far, by name
    busy: function () { return live.size; }, // how many in-fx elements are on the page
    clear: dropAll,
  };
})();
