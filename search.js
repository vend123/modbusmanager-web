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
  var COUNT_URL = 'https://script.google.com/macros/s/AKfycbyx9RacY_l5KDK0RBBmLk41uKv3McyR_UJmCTWqnRqklh6fYgeXvYecddcQDGzRx5-F/exec';
  var BM = /bacmanager/i.test(location.hostname) || document.documentElement.getAttribute('data-site') === 'bm';
  var STOP = { the: 1, a: 1, an: 1, of: 1, for: 1, to: 1, and: 1, or: 1, with: 1, how: 1, in: 1, on: 1, my: 1, is: 1 };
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
    trend: ['trend', 'historian'], alarm: ['alarms'], hmi: ['dashboard', 'runtime'], dashboard: ['hmi']
  };
  var W = { n: 10, t: 6, u: 6, h1: 5, k: 4, d: 3, x: 1 };

  function norm(s) {
    s = String(s || '').toLowerCase();
    try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) {}
    return s.replace(/&[a-z]+;/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function tokens(q) { return norm(q).split(' ').filter(function (t) { return t && !STOP[t]; }); }

  var IDX = null;
  function prep(list) {
    return list.map(function (e) {
      var f = {};
      ['n', 't', 'u', 'h1', 'k', 'd', 'x'].forEach(function (k) { var v = norm(k === 'u' ? String(e.u || '').replace(/\.html$/, '') : e[k]); f[k] = { s: ' ' + v + ' ', w: v.split(' '), c: v.replace(/ /g, '') }; });
      return { e: e, f: f };
    });
  }
  // how well one word (or one of its alternatives) matches one page: its best field,
  // and a quarter of the others (a guide with the model in its name, title and address
  // comes before a page that names the model once)
  function wordScore(p, t) {
    var alts = [t].concat(SYN[t] || []);
    if (t.length > 3 && /s$/.test(t)) alts.push(t.slice(0, -1));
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
  function live() {
    var nav = window.navigator || {};
    if (nav.webdriver && !window.__searchCountAnyHost) return false;
    if (/bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(nav.userAgent || '') && !window.__searchCountAnyHost) return false;
    return window.__searchCountAnyHost || /^(www\.)?(modbusmanager|bacmanager)\.com$/i.test(location.hostname || '');
  }
  function countSearch(q, n) {
    var clean = String(q || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
      .replace(/^[=+\-@\s]+/, '');                     // a spreadsheet must not read it as a formula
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
    var timer = null, last = { n: 0 };
    var q0 = ''; try { q0 = new URLSearchParams(location.search).get('q') || ''; } catch (e) {}
    function run(fromTyping) {
      var q = inp.value;
      // typed before the index arrived: it runs when the index is there (it showed
      // "nothing found" and counted a miss)
      if (!IDX) return;
      last = render(q) || { n: 0 };
      try { history.replaceState(null, '', q.trim() ? '?q=' + encodeURIComponent(q.trim()) : location.pathname); } catch (e) {}
      clearTimeout(timer);
      // counted when the typing stops, not at every letter
      if (q.trim()) timer = setTimeout(function () { countSearch(q, last.n); }, fromTyping ? 1500 : 0);
    }
    inp.addEventListener('input', function () { run(true); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!IDX) return;
        clearTimeout(timer); countSearch(inp.value, last.n);
        if (last.first) location.href = last.first;
      }
    });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('#srResults a');
      if (a && IDX && inp.value.trim()) { clearTimeout(timer); countSearch(inp.value, last.n); }
    });
    fetch('/search-index.json').then(function (r) { return r.json(); }).then(function (list) {
      IDX = prep(list.pages || list);
      if (q0) { inp.value = q0; run(false); }
      else if (inp.value) run(true);
    }).catch(function () {
      var info = document.getElementById('srInfo'); if (info) info.textContent = 'The search index did not load.';
    });
    try { inp.focus(); } catch (e) {}
  }
  window.__siteSearch = { search: function (q) { return search(q); }, tokens: tokens, norm: norm };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
