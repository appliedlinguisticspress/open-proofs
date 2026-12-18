/* ALP web reader — progressive enhancement. Every page works without this file: it only adds the contents drawer,
   display settings, citation/note previews, the reading-progress line, "on this page" tracking, answer controls,
   copy buttons, search and offline reading. No dependencies. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  root.classList.add('js');
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };

  /* ---------- contents drawer (narrow screens): the header link becomes a disclosure button ---------- */
  function initNav() {
    var nav = $('#book-nav'), link = $('#nav-toggle');
    if (!nav || !link) return;
    var wide = matchMedia('(min-width: 1100px)');
    var btn = doc.createElement('button');
    btn.type = 'button'; btn.className = link.className; btn.id = link.id; btn.innerHTML = link.innerHTML;
    btn.setAttribute('aria-controls', 'book-nav'); btn.setAttribute('aria-expanded', 'false');
    link.replaceWith(btn);
    function set(open) {
      nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
      if (open) { var cur = $('a[aria-current="page"]', nav) || $('a', nav); if (cur) cur.focus(); }
    }
    btn.addEventListener('click', function () {
      if (wide.matches) { var a = $('a[aria-current="page"]', nav) || $('a', nav); if (a) a.focus(); return; }
      set(!nav.classList.contains('open'));
    });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('open')) { set(false); btn.focus(); } });
    doc.addEventListener('click', function (e) { if (nav.classList.contains('open') && !nav.contains(e.target) && !btn.contains(e.target)) set(false); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a') && !wide.matches) set(false); });
    var cur = $('a[aria-current="page"]', nav);
    if (cur && wide.matches) cur.scrollIntoView({ block: 'center' });
  }

  /* ---------- display settings: theme + text size ---------- */
  function initSettings() {
    var btn = $('#settings-toggle'), panel = $('#settings');
    if (!btn || !panel) return;
    btn.hidden = false;
    var theme = store.get('alp-theme') || 'auto', size = store.get('alp-size') || 'm';
    $$('input[name="theme"]', panel).forEach(function (i) { i.checked = i.value === theme; });
    $$('input[name="size"]', panel).forEach(function (i) { i.checked = i.value === size; });
    panel.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'theme') { store.set('alp-theme', t.value); if (t.value === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t.value); }
      if (t.name === 'size') { store.set('alp-size', t.value); if (t.value === 'm') root.removeAttribute('data-size'); else root.setAttribute('data-size', t.value); }
    });
    function set(open) { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { var c = $('input:checked', panel); if (c) c.focus(); } }
    btn.addEventListener('click', function () { set(panel.hidden); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { set(false); btn.focus(); } });
    doc.addEventListener('click', function (e) { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) set(false); });
  }

  /* ---------- annotations: Hypothesis, opt-in. Nothing is requested from hypothes.is until the reader turns it on;
     the choice is remembered on this device. Turning it off reloads the page without it. ---------- */
  function initAnnotate() {
    var btn = $('#annotate-toggle');
    if (!btn) return;
    btn.hidden = false;
    function load() {
      if (window.__alpHypothesis) return;
      window.__alpHypothesis = true;
      var cfg = doc.createElement('script'); cfg.type = 'application/json'; cfg.className = 'js-hypothesis-config';
      cfg.textContent = JSON.stringify({ openSidebar: false, showHighlights: 'always', theme: 'classic' });
      doc.head.appendChild(cfg);
      var s = doc.createElement('script'); s.src = 'https://hypothes.is/embed.js'; s.async = true; doc.head.appendChild(s);
      btn.setAttribute('aria-pressed', 'true');
      btn.title = 'Annotations are on (Hypothesis). Select text to annotate. Click to turn off.';
    }
    if (store.get('alp-annotate') === 'on') load();
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-pressed') === 'true') { store.set('alp-annotate', 'off'); location.reload(); return; }
      store.set('alp-annotate', 'on'); load();
    });
  }

  /* ---------- reading progress + on-this-page tracking ---------- */
  function initProgress() {
    var bar = $('.progress'), body = $('.prose');
    if (!bar || !body) return;
    var ticking = false;
    function update() {
      ticking = false;
      var r = body.getBoundingClientRect(), total = r.height - innerHeight * 0.6;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
      bar.style.transform = 'scaleX(' + p.toFixed(3) + ')';
    }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }
  function initOtp() {
    var otp = $('.otp');
    if (!otp) return;
    var wide = matchMedia('(min-width: 1400px)');
    function sync() { if (wide.matches) otp.open = true; }
    sync(); wide.addEventListener && wide.addEventListener('change', sync);
    if (!('IntersectionObserver' in window)) return;
    var links = $$('a[href^="#"]', otp), map = {};
    links.forEach(function (a) { var h = doc.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); if (h) map[h.id] = a; });
    var heads = Object.keys(map).map(function (id) { return doc.getElementById(id); });
    var io = new IntersectionObserver(function () {
      var cur = null;
      heads.forEach(function (h) { if (h.getBoundingClientRect().top < innerHeight * 0.3) cur = h; });
      links.forEach(function (a) { a.classList.remove('current'); a.removeAttribute('aria-current'); });
      if (cur) { map[cur.id].classList.add('current'); map[cur.id].setAttribute('aria-current', 'location'); }
    }, { rootMargin: '0px 0px -70% 0px' });
    heads.forEach(function (h) { io.observe(h); });
  }

  /* ---------- previews: notes (same page) and citations (references data loaded on first use) ---------- */
  function initPreviews() {
    // citations: a.cite (older books) or role="doc-biblioref" (the shared citation linker); notes: footnote refs
    var links = $$('a.cite, a[role="doc-biblioref"], a.footnote-ref, a[role="doc-noteref"]');
    var isCite = function (a) { return a.classList.contains('cite') || a.getAttribute('role') === 'doc-biblioref'; };
    if (!links.length) return;
    var tip = doc.createElement('div'); tip.className = 'preview'; tip.id = 'preview'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    doc.body.appendChild(tip);
    var refs = null, loading = false, showT, hideT, owner = null;
    function loadRefs(cb) {
      if (refs || loading) { if (refs) cb(); return; }
      var s = doc.createElement('script'); loading = true;
      s.src = (doc.body.getAttribute('data-root') || '') + 'assets/refs.js';
      s.onload = function () { refs = window.ALP_REFS || {}; cb(); }; s.onerror = function () { refs = {}; };
      doc.head.appendChild(s);
    }
    function clean(el) {
      var c = el.cloneNode(true);
      $$('a', c).forEach(function (a) { var sp = doc.createElement('span'); sp.innerHTML = a.innerHTML; a.replaceWith(sp); });
      $$('.footnote-backlink, [role="doc-backlink"], .ixa', c).forEach(function (x) { x.remove(); });
      return c.innerHTML;
    }
    function content(a) {
      var href = a.getAttribute('href') || '', i = href.indexOf('#'), id = decodeURIComponent(href.slice(i + 1));
      var samePage = i === 0 || href.slice(0, i) === location.pathname.split('/').pop();
      if (samePage) { var t = doc.getElementById(id); if (t) return { k: isCite(a) ? 'Reference' : 'Note', h: clean(t) }; return null; }
      if (refs && refs[id]) return { k: 'Reference', h: refs[id] };
      return null;
    }
    function place(a) {
      var r = a.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      var left = Math.min(Math.max(8, r.left + scrollX - w / 2 + r.width / 2), scrollX + doc.documentElement.clientWidth - w - 8);
      var top = r.bottom + scrollY + 8;
      if (r.bottom + h + 16 > innerHeight && r.top - h - 8 > 0) top = r.top + scrollY - h - 8;
      tip.style.left = left + 'px'; tip.style.top = top + 'px';
    }
    function show(a) {
      clearTimeout(hideT);
      var go = function () {
        var c = content(a); if (!c) return;
        tip.innerHTML = '<span class="pv-k">' + c.k + '</span>' + c.h; tip.hidden = false; place(a);
        if (owner && owner !== a) owner.removeAttribute('aria-describedby');
        owner = a; a.setAttribute('aria-describedby', 'preview');
      };
      if (isCite(a) && !refs) loadRefs(go); else go();
    }
    function hide() { tip.hidden = true; if (owner) owner.removeAttribute('aria-describedby'); owner = null; }
    links.forEach(function (a) {
      a.addEventListener('mouseenter', function () { clearTimeout(showT); showT = setTimeout(function () { show(a); }, 250); });
      a.addEventListener('mouseleave', function () { clearTimeout(showT); hideT = setTimeout(hide, 200); });
      a.addEventListener('focus', function () { show(a); });
      a.addEventListener('blur', function () { hideT = setTimeout(hide, 150); });
    });
    tip.addEventListener('mouseenter', function () { clearTimeout(hideT); });
    tip.addEventListener('mouseleave', function () { hideT = setTimeout(hide, 200); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !tip.hidden) hide(); });
  }

  /* ---------- answers: show/hide all; open everything for printing ---------- */
  function initAnswers() {
    var all = $$('details.answer');
    if (!all.length) return;
    var first = all[0].closest('ol, ul') || all[0];
    var bar = doc.createElement('div'); bar.className = 'answers-toggle';
    bar.innerHTML = '<button type="button" class="btn" data-a="open">Show all answers</button><button type="button" class="btn" data-a="close">Hide all answers</button>';
    first.parentNode.insertBefore(bar, first);
    bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var o = b.getAttribute('data-a') === 'open'; all.forEach(function (d) { d.open = o; }); });
    var was = [];
    addEventListener('beforeprint', function () { was = all.map(function (d) { return d.open; }); all.forEach(function (d) { d.open = true; }); });
    addEventListener('afterprint', function () { all.forEach(function (d, i) { d.open = was[i]; }); });
  }

  /* ---------- copy buttons (citations) ---------- */
  function initCopy() {
    $$('[data-copy]').forEach(function (src) {
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'btn copy'; b.textContent = 'Copy';
      b.setAttribute('aria-label', 'Copy ' + (src.getAttribute('data-copy') || 'citation'));
      var live = $('#copy-status');
      b.addEventListener('click', function () {
        var text = (src.querySelector('pre') || src).innerText.replace(/\s*Copy$/, '').trim();
        var done = function () { b.textContent = 'Copied'; if (live) live.textContent = (src.getAttribute('data-copy') || 'Citation') + ' copied to the clipboard'; setTimeout(function () { b.textContent = 'Copy'; }, 2000); };
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {}); else {
          var r = doc.createRange(); r.selectNodeContents(src); var s = getSelection(); s.removeAllRanges(); s.addRange(r); try { doc.execCommand('copy'); done(); } catch (e) { /* */ }
        }
      });
      src.appendChild(b);
    });
  }

  /* ---------- search (search.html): data from assets/search-index.js, works offline and from file:// ---------- */
  function initSearch() {
    var form = $('#search-form'); if (!form) return;
    var input = $('#q'), status = $('#search-status'), list = $('#results');
    // search ignores accents, Arabic vowel marks and tatweel, and the hamza/madda forms of alef (أ إ آ ٱ → ا), ى → ي,
    // ة → ه, invisible direction marks; char by char, so every position in the normalised text maps back to the original
    var normMap = function (s) {
      var n = '', m = [];
      for (var i = 0; i < s.length; i++) {
        var c = s[i], k = c.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200b-\u200f\u061c]/g, '')
          .replace(/\u0671/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647').toLowerCase();
        for (var j = 0; j < k.length; j++) { n += k[j]; m.push(i); }
      }
      m.push(s.length);
      return { n: n, m: m };
    };
    var norm = function (s) { return normMap(s).n; };
    var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    var data = null, T;
    function load(cb) {
      if (data) return cb();
      status.textContent = 'Loading the search index…';
      var s = doc.createElement('script'); s.src = 'assets/search-index.js';
      s.onload = function () { data = (window.ALP_SEARCH || []).map(function (d) { var r = normMap(d.x); d.n = r.n; d.m = r.m; d.nt = norm(d.t); return d; }); cb(); };
      s.onerror = function () { status.textContent = 'The search index could not be loaded.'; };
      doc.head.appendChild(s);
    }
    var reEsc = function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var wordRe = function (t) { return new RegExp('(^|[^\\p{L}\\p{N}])(' + reEsc(t) + ')' + (t.length <= 3 ? '(?![\\p{L}\\p{N}])' : ''), 'gu'); };
    function hitsOf(n, t) { var re = wordRe(t), out = [], m; while ((m = re.exec(n))) { out.push(m.index + m[1].length); re.lastIndex = m.index + m[0].length; } return out; }
    function snippet(d, terms, phrase) {
      var i = phrase ? d.n.indexOf(phrase) : -1; if (i < 0) i = (hitsOf(d.n, terms[0])[0] || 0);
      i = d.m[i] || 0;
      var a = Math.max(0, i - 90), b = Math.min(d.x.length, i + 170);
      while (a > 0 && /\S/.test(d.x[a - 1])) a--;
      var s = (a > 0 ? '…' : '') + d.x.slice(a, b) + (b < d.x.length ? '…' : ''), r = normMap(s), ns = r.n, out = '', pos = 0, marks = [];
      (phrase ? [phrase] : []).concat(terms).forEach(function (t) { hitsOf(ns, t).forEach(function (j) { marks.push([r.m[j], r.m[j + t.length]]); }); });
      marks.sort(function (x, y) { return x[0] - y[0] || y[1] - x[1]; });
      marks.forEach(function (m) { if (m[0] < pos) return; out += esc(s.slice(pos, m[0])) + '<mark>' + esc(s.slice(m[0], m[1])) + '</mark>'; pos = m[1]; });
      return out + esc(s.slice(pos));
    }
    function run() {
      var q = input.value.trim(), nq = norm(q).replace(/\s+/g, ' '), terms = nq.split(' ').filter(function (t) { return t.length > 1; });
      var phrase = terms.length > 1 ? nq : null;
      history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname);
      if (!terms.length) { list.innerHTML = ''; status.textContent = q ? 'Type at least two letters.' : ''; return; }
      load(function () {
        var hits = [];
        data.forEach(function (d) {
          var score = 0;
          for (var k = 0; k < terms.length; k++) {
            var c = hitsOf(d.n, terms[k]).length, ct = hitsOf(d.nt, terms[k]).length ? 5 : 0;
            if (!c && !ct) return; score += Math.min(c, 10) + ct;
          }
          if (phrase) { var pc = d.n.split(phrase).length - 1; score += pc * 20 + (d.nt.indexOf(phrase) >= 0 ? 40 : 0); }
          hits.push({ d: d, s: score });
        });
        hits.sort(function (a, b) { return b.s - a.s; });
        status.textContent = hits.length ? hits.length + (hits.length === 1 ? ' section matches' : ' sections match') + ' “' + q + '”' + (hits.length > 50 ? ' (best 50 shown)' : '') : 'No results for “' + q + '”.';
        list.innerHTML = hits.slice(0, 50).map(function (h) {
          var d = h.d;
          return '<li><span class="where">' + esc(d.w) + '</span><a href="' + d.f + (d.i ? '#' + d.i : '') + '">' + esc(d.t) + '</a><p>' + snippet(d, terms, phrase) + '</p></li>';
        }).join('');
      });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
    input.addEventListener('input', function () { clearTimeout(T); T = setTimeout(run, 200); });
    var q0 = new URLSearchParams(location.search).get('q');
    if (q0) { input.value = q0; run(); }
  }

  /* ---------- offline reading (only on http/https; never on file://) ---------- */
  function initOffline() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    if (location.protocol === 'http:' && !/^(localhost|127\.)/.test(location.hostname)) return;
    navigator.serviceWorker.register((doc.body.getAttribute('data-root') || '') + 'sw.js').catch(function () {});
  }

  function start() { initNav(); initSettings(); initAnnotate(); initProgress(); initOtp(); initPreviews(); initAnswers(); initCopy(); initSearch(); initOffline(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
