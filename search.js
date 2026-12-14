/* Site search (work list 3.109, 2026-11-30). Runs in the browser on
   /search.html: the index (/search-index.json) is made from the site's own
   pages by tools/web-research/build-search-index.js, so nothing is sent to a
   search service while you type.
   What a search finds or misses is counted the same cookie-free way as page
   views and downloads (count.js): one row in our own Google Sheet with the
   words you searched for, whether anything was found, the page and the
   language. Not sent: anything that looks like an e-mail address, and
   nothing at all from crawlers or outside the two sites. It tells us which
   devices and features people look for and do not find here. */
(function () {
  'use strict';
  // the menu loads it on every page, the search page once more: one copy runs
  if (window.__siteSearch) return;
  var COUNT_URL = 'https://script.google.com/macros/s/AKfycbyx9RacY_l5KDK0RBBmLk41uKv3McyR_UJmCTWqnRqklh6fYgeXvYecddcQDGzRx5-F/exec';
  var BM = /bacmanager/i.test(location.hostname) || document.documentElement.getAttribute('data-site') === 'bm';
  var STOP = { the: 1, a: 1, an: 1, of: 1, for: 1, to: 1, and: 1, or: 1, with: 1, how: 1, in: 1, on: 1, my: 1, is: 1, manager: 1 };   // manager: our name, one word in the pages ('SE90K Manager')
  // a few words people use for what the pages call otherwise
  var SYN = {
    vfd: ['drive', 'inverter'], drives: ['drive'], frequency: ['drive'], converter: ['drive'],
    pv: ['solar', 'inverter'], solar: ['pv', 'inverter'], photovoltaic: ['solar', 'pv'],
    kwh: ['energy', 'meter'], power: ['energy', 'meter'], meters: ['meter'], metering: ['meter'],
    ev: ['charger', 'charging'], charger: ['ev', 'charging'], wallbox: ['charger', 'ev'],
    plc: ['s7', 'siemens'], s7: ['siemens', 'plc'], tia: ['siemens', 's7'],
    hvac: ['chiller', 'ahu', 'bacnet'], ahu: ['air', 'handling'], ac: ['chiller', 'vrf'],
    genset: ['generator'], generator: ['genset'], ha: ['home', 'assistant'],
    scan: ['scanner'], scanner: ['scan'], simulator: ['slave', 'simulate'], slave: ['simulator'],
    gateway: ['gateway', 'bridge'], bridge: ['gateway'], log: ['logger', 'historian'], logger: ['log', 'historian'],
    trend: ['trend', 'historian'], alarm: ['alarms'], hmi: ['dashboard', 'runtime'], dashboard: ['hmi'],
    script: ['scripting', 'structured'], editor: ['scripting', 'structured'], st: ['structured', 'scripting']
  };
  var W = { n: 10, t: 6, u: 6, h1: 5, k: 4, d: 3, x: 1, c: 2 };   // c: part and document numbers from the page's text

  function norm(s) {
    s = String(s || '').toLowerCase();
    s = s.replace(/['\u2019]s\b/g, '');   // "Vertiv's SL-28170" (2026-12-14 SearchMiss): the possessive is not a word
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
    return s.replace(/&[a-z]+;/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function tokens(q) { return norm(q).split(' ').filter(function (t) { return t && !STOP[t]; }); }

  var IDX = null, idxP = null;
  // the index, fetched once, when the search page opens or a search box is first used
  function loadIdx() {
    if (!idxP) idxP = fetch('/search-index.json').then(function (r) { return r.json(); }).then(function (list) { IDX = prep(list.pages || list); return IDX; });
    return idxP;
  }
  function prep(list) {
    return list.map(function (e) {
      var f = {};
      ['n', 't', 'u', 'h1', 'k', 'd', 'x', 'c'].forEach(function (k) { var v = norm(k === 'u' ? String(e.u || '').replace(/\.html$/, '') : e[k]); f[k] = { s: ' ' + v + ' ', w: v.split(' '), c: v.replace(/ /g, '') }; });
      return { e: e, f: f };
    });
  }
  // how well one word (or one of its alternatives) matches one page: its best field,
  // and a quarter of the others (a guide with the model in its name, title and address
  // comes before a page that names the model once)
  function wordScore(p, t) {
    var alts = [t].concat(SYN[t] || []);
    if (t.length > 3 && /s$/.test(t)) alts.push(t.slice(0, -1));
    // model names the pages spell otherwise (2026-12-12 SearchMiss: 'SE90K Manager', 'smatrdongle')
    if (/dongle$/.test(t)) alts.push('sdongle', 'dongle');
    if (/^se\d+k(us)?$/.test(t)) alts.push('solaredge');
    if (/^s[gh]\d{2,}/.test(t)) alts.push('sungrow');   // 'SG3125HV-MV' (2026-12-12)
    var per = {}, hasDigit = /\d/.test(t);
    alts.forEach(function (a, i) {
      var mul = i === 0 ? 1 : 0.6;
      Object.keys(W).forEach(function (k) {
        var fld = p.f[k], sc = 0;
        if (fld.s.indexOf(' ' + a + ' ') >= 0) sc = W[k];
        else if (a.length >= 2 && fld.w.some(function (w) { return w.indexOf(a) === 0; })) sc = W[k] * 0.55;
        // a model number written with or without its space or dash: "sdm 630", "sun2000", "atv-320"
        else if (hasDigit && a.length >= 3 && fld.c.indexOf(a) >= 0) sc = W[k] * 0.8;
        if (sc * mul > (per[k] || 0)) per[k] = sc * mul;
      });
    });
    var v = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, b) { return b - a; });
    if (!v.length || !v[0]) return 0;
    return v[0] + 0.25 * v.slice(1).reduce(function (a, b) { return a + b; }, 0);
  }
  function search(q) {
    var ts = tokens(q);
    if (!ts.length || !IDX) return { all: [], near: [] };
    // "sdm 630" also as "sdm630"
    var joined = ts.length > 1 ? ts.join('') : null;
    var all = [], near = [];
    IDX.forEach(function (p) {
      var per = ts.map(function (t) { return wordScore(p, t); });
      var j = joined && /\d/.test(joined) ? wordScore(p, joined) : 0;
      var hit = per.filter(function (s) { return s > 0; }).length;
      var sum = per.reduce(function (a, b) { return a + b; }, 0);
      if (hit === ts.length || j >= 4) all.push({ p: p, s: Math.max(sum, j * ts.length) });
      else if (hit > 0 && ts.length > 1) near.push({ p: p, s: sum });
    });
    var by = function (a, b) { return b.s - a.s; };
    return { all: all.sort(by).slice(0, 25), near: near.sort(by).slice(0, 8) };
  }

  // ── counting what was searched ──
  var sent = {};
  // Counted when the typing has stopped this long. 1.5 s was too short: a slow typist left
  // SCR, SCRI, SCRIPT EDI, SCRIPT EDIT and SCRIPT EDITOR as five rows (2026-12-11). Only the
  // newest words wait; words still waiting when the page is left are sent then.
  var IDLE_MS = 5000, waitFn = null, waitT = null;
  function countLater(fn) { clearTimeout(waitT); waitFn = fn; waitT = setTimeout(countWaiting, IDLE_MS); }
  function countWaiting() { clearTimeout(waitT); var f = waitFn; waitFn = null; if (f) f(); }
  function countDrop() { clearTimeout(waitT); waitFn = null; }
  window.addEventListener('pagehide', countWaiting);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') countWaiting(); });
  function live() {
    var nav = window.navigator || {};
    if (nav.webdriver && !window.__searchCountAnyHost) return false;
    if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(nav.userAgent || '') && !window.__searchCountAnyHost) return false;
    return window.__searchCountAnyHost || /^(www\.)?(modbusmanager|bacmanager)\.com$/i.test(location.hostname || '');
  }
  function cleanQ(q) {
    return String(q || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
      .replace(/^[=+\-@\s]+/, '');                     // a spreadsheet must not read it as a formula
  }
  function countSearch(q, n) {
    var clean = cleanQ(q);
    var key = norm(clean);
    if (key.length < 2 || sent[key]) return;
    if (/\S+@\S+\.\S+/.test(clean)) return;           // an e-mail address is not a search
    sent[key] = 1;
    if (!live() || typeof navigator.sendBeacon !== 'function') return;
    try {
      var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
      navigator.sendBeacon(COUNT_URL, JSON.stringify({ site: location.hostname, product: n ? 'Search' : 'SearchMiss', version: clean,
        page: location.pathname, referrer: document.referrer || '', lang: navigator.language || '', tz: tz }));
    } catch (e) {}
  }

  // ── the page ──
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function item(r) {
    var e = r.p.e;
    return '<li class="sr-item"><a href="' + esc(e.u) + '"><span class="sr-t">' + esc(e.n || e.t) + '</span>' +
      (e.n && e.n !== e.t ? '<span class="sr-sub">' + esc(e.t) + '</span>' : '') + '<span class="sr-u">' + esc(e.u) + '</span></a>' +
      (e.d ? '<p>' + esc(e.d) + '</p>' : '') + '</li>';
  }
  function missHtml(q) {
    var subj = encodeURIComponent((BM ? 'BACnet device guide request: ' : 'Device guide request: ') + q);
    return '<div class="sr-miss"><h2>Nothing on &ldquo;' + esc(q) + '&rdquo; here yet</h2>' +
      '<p>We have noted the search &mdash; it is how we choose the next guides.</p><ul>' +
      (BM ? '<li><a href="/bacnet-devices.html">All BACnet device guides</a> &mdash; chillers, AHUs, VRF, drives, pumps and more.</li>'
          : '<li><a href="/register-map-service.html">Send us the device&rsquo;s Modbus register map (PDF)</a> &mdash; we turn it into a ready workspace.</li>' +
            '<li><a href="/modbus-device-guides.html">All Modbus device guides</a> &mdash; inverters, meters, drives, PLCs.</li>') +
      '<li><a href="mailto:' + (BM ? 'support@bacmanager.com' : 'support@modbusmanager.com') + '?subject=' + subj + '">Tell us which device you need</a> &mdash; one line is enough.</li>' +
      '</ul></div>';
  }
  function render(q) {
    var out = document.getElementById('srResults'), info = document.getElementById('srInfo');
    if (!out) return;
    var t = String(q || '').trim();
    if (!t) { out.innerHTML = ''; if (info) info.textContent = ''; return { n: 0 }; }
    var r = search(t);
    if (r.all.length) {
      out.innerHTML = '<ol class="sr-list">' + r.all.map(item).join('') + '</ol>';
      if (info) info.textContent = r.all.length + (r.all.length === 1 ? ' page' : ' pages');
    } else {
      out.innerHTML = missHtml(t) + (r.near.length ? '<h3 class="sr-near">Pages with some of the words</h3><ol class="sr-list">' + r.near.map(item).join('') + '</ol>' : '');
      if (info) info.textContent = '';
    }
    return { n: r.all.length, first: r.all[0] && r.all[0].p.e.u };
  }

  function init() {
    var inp = document.getElementById('srQ');
    if (!inp) return;
    var last = { n: 0 };
    var q0 = '', c0 = false; try { var sp = new URLSearchParams(location.search); q0 = sp.get('q') || ''; c0 = sp.get('c') === '1'; } catch (e) {}
    // a search box already counted these words before it brought the visitor here (&c=1)
    if (q0 && c0) sent[norm(cleanQ(q0))] = 1;
    function run(fromTyping) {
      var q = inp.value;
      // typed before the index arrived: it runs when the index is there (it showed
      // "nothing found" and counted a miss)
      if (!IDX) return;
      last = render(q) || { n: 0 };
      try { history.replaceState(null, '', q.trim() ? '?q=' + encodeURIComponent(q.trim()) : location.pathname); } catch (e) {}
      // counted when the typing stops, not at every letter
      var n = last.n;
      if (!q.trim()) countDrop();
      else if (fromTyping) countLater(function () { countSearch(q, n); });
      else { countDrop(); countSearch(q, n); }
    }
    inp.addEventListener('input', function () { run(true); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!IDX) return;
        countDrop(); countSearch(inp.value, last.n);
        if (last.first) location.href = last.first;
      }
    });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('#srResults a');
      if (a && IDX && inp.value.trim()) { countDrop(); countSearch(inp.value, last.n); }
    });
    loadIdx().then(function () {
      if (q0) { inp.value = q0; run(false); }
      else if (inp.value) run(true);
    }).catch(function () {
      var info = document.getElementById('srInfo'); if (info) info.textContent = 'The search index did not load.';
    });
    try { inp.focus(); } catch (e) {}
  }
  // ── the search box in the menu and on the guides hub (2026-11-30) ──
  // Results as you type (the best six), arrows and Enter to open one; Enter with
  // nothing found goes to the search page with its "what we can do" box. Counted
  // like the search page: when the typing stops (IDLE_MS), or at Enter / a click.
  function initBoxes() {
    [].forEach.call(document.querySelectorAll('input.ns-in'), function (inp) {
      var form = inp.form, drop = form && form.querySelector('.ns-drop');
      if (!form || !drop) return;
      var last = { all: [] }, sel = -1, counted = false;
      function allUrl(q) { return '/search.html?q=' + encodeURIComponent(q) + (counted ? '&c=1' : ''); }
      function paint() {
        var q = inp.value.trim();
        if (!q || !IDX) { drop.hidden = true; drop.innerHTML = ''; return; }
        last = search(q); sel = -1;
        var top = last.all.slice(0, 6);
        drop.innerHTML = (top.length ? top.map(function (x, i) { var e = x.p.e;
            return '<a class="nd-r" role="option" href="' + esc(e.u) + '"><span class="nd-t">' + esc(e.n || e.t) + '</span><span class="nd-u">' + esc(e.u) + '</span></a>'; }).join('')
          : '<div class="nd-none">No page for &ldquo;' + esc(q) + '&rdquo; yet &mdash; Enter shows what we can do</div>') +
          '<a class="nd-all" href="' + esc(allUrl(q)) + '">' + (top.length ? 'All results for &ldquo;' + esc(q) + '&rdquo; &rarr;' : 'What we can do &rarr;') + '</a>';
        drop.hidden = false;
      }
      function mark() { [].forEach.call(drop.querySelectorAll('.nd-r'), function (a, i) { a.classList.toggle('on', i === sel); }); }
      function countNow() { countDrop(); if (inp.value.trim()) { countSearch(inp.value, last.all.length); counted = true; } }
      inp.addEventListener('focus', function () { loadIdx().then(paint, function () {}); });
      inp.addEventListener('input', function () {
        counted = false;
        loadIdx().then(paint, function () {});
        var q = inp.value;
        if (!q.trim()) countDrop();
        else countLater(function () { if (IDX) { countSearch(q, search(q).all.length); counted = true; } });
      });
      inp.addEventListener('keydown', function (e) {
        var n = drop.querySelectorAll('.nd-r').length;
        if (e.key === 'ArrowDown' && n) { e.preventDefault(); sel = (sel + 1) % n; mark(); }
        else if (e.key === 'ArrowUp' && n) { e.preventDefault(); sel = (sel - 1 + n) % n; mark(); }
        else if (e.key === 'Escape') drop.hidden = true;
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = inp.value.trim(), pickI = sel;
        if (!q) return;
        loadIdx().then(function () {
          last = search(q);
          countNow();
          var pick = last.all[pickI >= 0 ? pickI : 0];
          location.href = pick ? pick.p.e.u : allUrl(q);
        }, function () { location.href = '/search.html?q=' + encodeURIComponent(q); });
      });
      // a click on a result counts first (the page is gone after it)
      drop.addEventListener('mousedown', function (e) {
        var a = e.target.closest && e.target.closest('a');
        if (!a) return;
        countNow();
        if (a.classList.contains('nd-all')) a.href = allUrl(inp.value.trim());
      });
      inp.addEventListener('blur', function () { setTimeout(function () { drop.hidden = true; }, 200); });
    });
  }

  window.__siteSearch = { search: function (q) { return search(q); }, tokens: tokens, norm: norm };
  function start() { init(); initBoxes(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
