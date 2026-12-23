/* ALP web reader — progressive enhancement. Every page works without this file: it only adds the contents drawer,
   display settings, citation/note previews (a pop-up with a mouse or keyboard, a panel on touch screens), figures that
   open larger, the reading-progress line, "on this page" tracking, answer controls, copy buttons, search with the words
   marked on the page it opens, and offline reading. No dependencies. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  root.classList.add('js');
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };

  // how the reader is pointing right now: a tap must not trigger the hover and focus pop-ups made for a mouse and keyboard
  var touch = false;
  doc.addEventListener('pointerdown', function (e) { touch = e.pointerType === 'touch'; }, true);
  doc.addEventListener('keydown', function () { touch = false; }, true);

  /* ---------- matching words: one definition for the search page and for marking the words on a page ----------
     Ignores accents, Arabic vowel marks and tatweel, and the hamza/madda forms of alef (أ إ آ ٱ → ا), ى → ي, ة → ه,
     and invisible direction marks. */
  var match = {
    norm: function (s) {
      return s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200b-\u200f\u061c]/g, '')
        .replace(/\u0671/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647').toLowerCase();
    },
    // the same, char by char, so every position in the normalised text (n) maps back to the original (m)
    map: function (s) {
      var n = '', m = [];
      for (var i = 0; i < s.length; i++) {
        var k = s[i] < '\u0080' ? s[i].toLowerCase() : match.norm(s[i]);
        for (var j = 0; j < k.length; j++) { n += k[j]; m.push(i); }
      }
      m.push(s.length);
      return { n: n, m: m };
    },
    // a query → its words, and the whole phrase when there is more than one word
    query: function (q) {
      var nq = match.norm(q).replace(/\s+/g, ' ').trim(), terms = nq.split(' ').filter(function (t) { return t.length > 1; });
      return { terms: terms, phrase: terms.length > 1 ? nq : null };
    },
    // a match starts at the start of a word; words of three letters or fewer must match whole
    re: function (t) { return new RegExp('(^|[^\\p{L}\\p{N}])(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')' + (t.length <= 3 ? '(?![\\p{L}\\p{N}])' : ''), 'gu'); },
    hits: function (n, t, re) {
      var out = [], m; if (n.indexOf(t) < 0) return out;
      re = re || match.re(t); re.lastIndex = 0;
      while ((m = re.exec(n))) { out.push(m.index + m[1].length); re.lastIndex = m.index + m[0].length; }
      return out;
    },
    // where the words are in a normalised text: [start, end] pairs in order, none overlapping
    ranges: function (n, list) {
      var r = [], pos = 0;
      list.forEach(function (t) { match.hits(n, t).forEach(function (i) { r.push([i, i + t.length]); }); });
      r.sort(function (x, y) { return x[0] - y[0] || y[1] - x[1]; });
      return r.filter(function (x) { if (x[0] < pos) return false; pos = x[1]; return true; });
    }
  };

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
    // keyboard: once focus moves on past the drawer, it closes instead of covering the page
    nav.addEventListener('focusout', function (e) {
      var to = e.relatedTarget;
      if (to && !wide.matches && nav.classList.contains('open') && !nav.contains(to) && to !== btn) set(false);
    });
    // show the current chapter in the list: scroll the list only (scrollIntoView would move the page as well)
    var cur = $('a[aria-current="page"]', nav);
    if (cur && wide.matches) nav.scrollTop += cur.getBoundingClientRect().top - nav.getBoundingClientRect().top - (nav.clientHeight - cur.offsetHeight) / 2;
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

  /* ---------- previews: notes (same page) and citations (references data loaded on first use).
     Mouse and keyboard: a pop-up beside the link. Touch: a panel at the foot of the screen, with a link to the full entry;
     a second tap on the same citation follows it. ---------- */
  var REF_LINKS = 'a.cite, a[role="doc-biblioref"], a.footnote-ref, a[role="doc-noteref"]';
  function initPreviews() {
    // citations: a.cite (older books) or role="doc-biblioref" (the shared citation linker); notes: footnote refs
    var links = $$(REF_LINKS);
    var isCite = function (a) { return a.classList.contains('cite') || a.getAttribute('role') === 'doc-biblioref'; };
    if (!links.length) return;
    var tip = doc.createElement('div'); tip.className = 'preview'; tip.id = 'preview'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    doc.body.appendChild(tip);
    var refs = null, waiting = null, showT, hideT, owner = null, quiet = false;
    function loadRefs(cb) {
      if (refs) { cb(); return; }
      if (waiting) { waiting.push(cb); return; }
      waiting = [cb];
      var done = function () { refs = window.ALP_REFS || {}; var w = waiting; waiting = null; w.forEach(function (f) { f(); }); };
      var s = doc.createElement('script');
      s.src = (doc.body.getAttribute('data-root') || '') + (doc.body.getAttribute('data-refs') || 'assets/refs.js');
      s.onload = done; s.onerror = done;
      doc.head.appendChild(s);
    }
    function clean(el) {
      var c = el.cloneNode(true);
      $$('.footnote-backlink, [role="doc-backlink"], .ixa', c).forEach(function (x) { x.remove(); });   // before the links are unwrapped, or the return arrow stays
      $$('a', c).forEach(function (a) { var sp = doc.createElement('span'); sp.innerHTML = a.innerHTML; a.replaceWith(sp); });
      return c.innerHTML;
    }
    function content(a) {
      var href = a.getAttribute('href') || '', i = href.indexOf('#'), id = decodeURIComponent(href.slice(i + 1));
      var samePage = i === 0 || href.slice(0, i) === location.pathname.split('/').pop();
      if (samePage) { var t = doc.getElementById(id); if (t) return { k: isCite(a) ? 'Reference' : 'Note', h: clean(t) }; return null; }
      if (refs && refs[id]) return { k: 'Reference', h: refs[id] };
      return null;
    }
    // below the link if it fits, else above it, else on the side with more room, where a long note scrolls
    function place(a) {
      tip.style.maxHeight = '';
      var r = a.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, bar = $('.masthead');
      var below = innerHeight - r.bottom - 16, above = r.top - (bar ? bar.offsetHeight : 0) - 16, up = h > below && above > below;
      if (h > (up ? above : below)) { h = Math.max(120, up ? above : below); tip.style.maxHeight = h + 'px'; }
      tip.style.left = Math.min(Math.max(8, r.left + scrollX - w / 2 + r.width / 2), scrollX + doc.documentElement.clientWidth - w - 8) + 'px';
      tip.style.top = (up ? r.top + scrollY - h - 8 : r.bottom + scrollY + 8) + 'px';
      tip.scrollTop = 0;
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

    /* the touch panel */
    var sheet = null, from = null;
    function openSheet(a, c) {
      if (!sheet) {
        sheet = doc.createElement('div'); sheet.className = 'sheet'; sheet.id = 'sheet'; sheet.tabIndex = -1; sheet.hidden = true;
        sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-labelledby', 'sheet-k');
        sheet.innerHTML = '<div class="sheet-head"><span class="pv-k" id="sheet-k"></span><button type="button" class="btn">Close</button></div><div class="sheet-body"></div><a class="btn sheet-go"></a>';
        doc.body.appendChild(sheet);
        $('button', sheet).addEventListener('click', function () { closeSheet(true); });
        $('.sheet-go', sheet).addEventListener('click', function () { closeSheet(false); });
      }
      hide(); from = a;
      $('.pv-k', sheet).textContent = c.k; $('.sheet-body', sheet).innerHTML = c.h;
      var go = $('.sheet-go', sheet); go.href = a.getAttribute('href'); go.textContent = c.k === 'Note' ? 'Go to the note' : 'Go to the reference list';
      sheet.hidden = false; $('.sheet-body', sheet).scrollTop = 0;
      sheet.focus({ preventScroll: true });
      // keep the citation in view above the panel
      var over = a.getBoundingClientRect().bottom + 16 - (innerHeight - sheet.offsetHeight);
      if (over > 0) scrollBy({ top: over, behavior: reduce ? 'instant' : 'smooth' });
    }
    function closeSheet(back) {
      if (!sheet || sheet.hidden) return;
      sheet.hidden = true;
      if (back && from) { quiet = true; from.focus({ preventScroll: true }); quiet = false; }
      from = null;
    }

    links.forEach(function (a) {
      a.addEventListener('mouseenter', function () { if (touch) return; clearTimeout(showT); showT = setTimeout(function () { show(a); }, 250); });
      a.addEventListener('mouseleave', function () { clearTimeout(showT); hideT = setTimeout(hide, 200); });
      a.addEventListener('focus', function () { if (!touch && !quiet) show(a); });
      a.addEventListener('blur', function () { hideT = setTimeout(hide, 150); });
      a.addEventListener('click', function (e) {
        if (!touch || e.ctrlKey || e.metaKey || e.shiftKey || (sheet && !sheet.hidden && from === a)) return;
        e.preventDefault();
        var go = function () { var c = content(a); if (c) openSheet(a, c); else location.href = a.href; };
        if (isCite(a) && !refs && !content(a)) loadRefs(go); else go();
      });
    });
    tip.addEventListener('mouseenter', function () { clearTimeout(hideT); });
    tip.addEventListener('mouseleave', function () { hideT = setTimeout(hide, 200); });
    // a tap elsewhere closes the panel; scrolling does not (a scroll ends in pointercancel, not pointerup)
    doc.addEventListener('pointerup', function (e) { if (sheet && !sheet.hidden && !sheet.contains(e.target) && !e.target.closest(REF_LINKS)) closeSheet(false); });
    doc.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (!tip.hidden) hide(); closeSheet(true); });
  }

  /* ---------- figures: open an image larger, in a full-screen view that scrolls and zooms ---------- */
  function initFigures() {
    if (!window.HTMLDialogElement) return;
    var dlg = null, img, view, title, minus, plus, scale = 1, fit = 1, max = 1;
    function set(s) {
      var cx = view.scrollWidth ? (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth : 0.5, cy = view.scrollHeight ? (view.scrollTop + view.clientHeight / 2) / view.scrollHeight : 0;
      scale = Math.min(max, Math.max(fit, s));
      img.style.width = Math.round(img.naturalWidth * scale) + 'px';
      view.scrollLeft = cx * view.scrollWidth - view.clientWidth / 2; view.scrollTop = cy * view.scrollHeight - view.clientHeight / 2;
      minus.disabled = scale <= fit * 1.01; plus.disabled = scale >= max * 0.99;
      img.classList.toggle('in', scale > fit * 1.01);
    }
    function build() {
      dlg = doc.createElement('dialog'); dlg.className = 'zoom'; dlg.id = 'zoom'; dlg.setAttribute('aria-labelledby', 'zoom-t');
      dlg.innerHTML = '<div class="zoom-bar"><span id="zoom-t"></span><button type="button" class="btn" data-z="out" aria-label="Zoom out">\u2212</button>'
        + '<button type="button" class="btn" data-z="in" aria-label="Zoom in">+</button><button type="button" class="btn" data-z="close">Close</button></div>'
        + '<div class="zoom-view" tabindex="0" role="group" aria-label="Enlarged figure"><img alt=""></div>';
      doc.body.appendChild(dlg);
      img = $('img', dlg); view = $('.zoom-view', dlg); title = $('#zoom-t', dlg); minus = $('[data-z="out"]', dlg); plus = $('[data-z="in"]', dlg);
      minus.addEventListener('click', function () { set(scale / 1.4); });
      plus.addEventListener('click', function () { set(scale * 1.4); });
      $('[data-z="close"]', dlg).addEventListener('click', function () { dlg.close(); });
      img.addEventListener('click', function () { set(scale > fit * 1.01 ? fit : fit * 2.2); });
      view.addEventListener('click', function (e) { if (e.target === view) dlg.close(); });
      addEventListener('resize', function () { if (dlg.open && img.naturalWidth) { measure(); set(scale); } });
    }
    function measure() {
      fit = Math.min((view.clientWidth - 16) / img.naturalWidth, (view.clientHeight - 16) / img.naturalHeight);
      max = Math.max(fit * 4, 2);
    }
    function open(small, src, name, btn) {
      if (!dlg) build();
      title.textContent = name; img.alt = small.alt; img.removeAttribute('style'); img.removeAttribute('src');
      btn.focus({ preventScroll: true });        // closing the view returns here
      var shown = small.getBoundingClientRect().width;
      img.onload = function () {
        measure();
        // on a phone "fit" is hardly larger than on the page: start zoomed in, at the figure's top left corner
        set(img.naturalWidth * fit < shown * 1.4 ? Math.min(fit * 2.2, Math.max(fit, 1.5)) : fit);
        view.scrollLeft = 0; view.scrollTop = 0;
      };
      dlg.showModal(); img.src = src;
    }
    $$('.prose figure img').forEach(function (small) {
      var link = small.closest('a'), fig = small.closest('figure');
      if (small.matches('.icon, [role="presentation"]') || small.closest('[role="img"], button') || (link && !/\.(png|jpe?g|svg|webp|gif)(\?|$)/i.test(link.getAttribute('href') || ''))) return;
      var cap = $('figcaption', fig), num = cap && $('.num', cap), name = ((num || cap || {}).textContent || '').replace(/\s+/g, ' ').trim().replace(/[.:]$/, '');
      if (name.length > 60) name = name.slice(0, 60).replace(/\s+\S*$/, '') + '…';
      if ($$('img', fig).length > 1 && small.alt) name = (name ? name + ', ' : '') + small.alt.slice(0, 60).replace(/\s+\S*$/, '');
      name = name || 'Figure';
      var src = link ? link.getAttribute('href') : small.getAttribute('src');
      var b = doc.createElement('button'); b.type = 'button'; b.className = 'zoom-btn'; b.setAttribute('aria-label', 'Enlarge ' + name);   // the visible word is in the CSS: the page's own text stays as it is
      var block = small; while (block.parentElement !== fig) block = block.parentElement;
      block.after(b);
      b.addEventListener('click', function () { open(small, src, name, b); });
      small.classList.add('zooms');
      (link || small).addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(small, src, name, b); });
    });
  }

  /* ---------- wide tables: one that scrolls sideways can be reached and scrolled with the keyboard ---------- */
  function initTables() {
    var tables = $$('.prose table'), T;
    if (!tables.length) return;
    function sync() { tables.forEach(function (t) { if (t.scrollWidth > t.clientWidth + 1) t.tabIndex = 0; else t.removeAttribute('tabindex'); }); }
    sync();
    addEventListener('load', sync);
    addEventListener('resize', function () { clearTimeout(T); T = setTimeout(sync, 200); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(sync);
    var panel = $('#settings'); if (panel) panel.addEventListener('change', sync);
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
    var input = $('#q'), status = $('#search-status'), list = $('#results'), refBox = $('#results-refs'), refList = $('ol', refBox);
    var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    var data = null, T;
    function load(cb) {
      if (data) return cb();
      status.textContent = 'Loading the search index…';
      var s = doc.createElement('script'); s.src = doc.body.getAttribute('data-index') || 'assets/search-index.js';
      s.onload = function () { data = (window.ALP_SEARCH || []).map(function (d) { d.n = match.norm(d.x); d.nt = match.norm(d.t); return d; }); cb(); };
      s.onerror = function () { status.textContent = 'The search index could not be loaded.'; };
      doc.head.appendChild(s);
    }
    function snippet(d, terms, phrase) {
      var i = phrase ? d.n.indexOf(phrase) : -1; if (i < 0) i = (match.hits(d.n, terms[0])[0] || 0);
      i = match.map(d.x).m[i] || 0;
      var a = Math.max(0, i - 90), b = Math.min(d.x.length, i + 170);
      while (a > 0 && /\S/.test(d.x[a - 1])) a--;
      var s = (a > 0 ? '…' : '') + d.x.slice(a, b) + (b < d.x.length ? '…' : ''), r = match.map(s), out = '', pos = 0;
      match.ranges(r.n, (phrase ? [phrase] : []).concat(terms)).forEach(function (m) {
        var x = r.m[m[0]], y = r.m[m[1]]; out += esc(s.slice(pos, x)) + '<mark>' + esc(s.slice(x, y)) + '</mark>'; pos = y;
      });
      return out + esc(s.slice(pos));
    }
    var count = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };
    function run() {
      var q = input.value.trim(), mq = match.query(q), terms = mq.terms, phrase = mq.phrase;
      history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname);
      if (!terms.length) { list.innerHTML = ''; refBox.hidden = true; status.textContent = q ? 'Type at least two letters.' : ''; return; }
      load(function () {
        var hits = [[], []], res = terms.map(match.re);           // the book's text, then its reference entries
        data.forEach(function (d) {
          var score = 0;
          for (var k = 0; k < terms.length; k++) {
            var c = match.hits(d.n, terms[k], res[k]).length, ct = match.hits(d.nt, terms[k], res[k]).length ? 5 : 0;
            if (!c && !ct) return; score += Math.min(c, 10) + ct;
          }
          if (phrase) { var pc = d.n.split(phrase).length - 1; score += pc * 20 + (d.nt.indexOf(phrase) >= 0 ? 40 : 0); }
          hits[d.r ? 1 : 0].push({ d: d, s: score });
        });
        hits.forEach(function (h) { h.sort(function (a, b) { return b.s - a.s; }); });
        var nt = hits[0].length, nr = hits[1].length;
        status.textContent = nt + nr ? [nt ? count(nt, 'section', 'sections') : '', nr ? count(nr, 'reference', 'references') : ''].filter(Boolean).join(' and ')
          + (nt + nr === 1 ? ' matches' : ' match') + ' “' + q + '”' + (nt > 50 || nr > 50 ? ' (best 50 of each shown)' : '') : 'No results for “' + q + '”.';
        // ?q= lets the page mark the words; it then takes itself out of the address
        var item = function (h) {
          var d = h.d;
          return '<li><span class="where">' + esc(d.w) + '</span><a href="' + d.f + '?q=' + encodeURIComponent(q) + (d.i ? '#' + d.i : '') + '">' + esc(d.t) + '</a><p>' + snippet(d, terms, phrase) + '</p></li>';
        };
        list.innerHTML = hits[0].slice(0, 50).map(item).join('');
        refList.innerHTML = hits[1].slice(0, 50).map(item).join(''); refBox.hidden = !nr;
      });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
    input.addEventListener('input', function () { clearTimeout(T); T = setTimeout(run, 200); });
    var q0 = new URLSearchParams(location.search).get('q');
    if (q0) { input.value = q0; run(); }
  }

  /* ---------- a page opened from the search: mark the words, go to the first one in that section, step through the rest ---------- */
  function initFound() {
    var q = new URLSearchParams(location.search).get('q');
    if (!q || !$('.prose') || $('#search-form')) return;
    // the page keeps its own address (bookmarks; annotations are filed by address, and must not land on a "?q=" copy of the page)
    try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { /* file:// in some browsers */ }
    var mq = match.query(q); if (!mq.terms.length) return;
    // the page's text as one string, with the text node and position of every character; blocks are kept apart by a space
    var BLOCK = 'p, li, td, th, h1, h2, h3, h4, h5, h6, dt, dd, figcaption, caption, summary, div, section', flat = '', at = [], lastBlock = null, gap = true;
    $$('.page-head, .prose').forEach(function (box) {
      if (box.parentElement.closest('.prose')) return;          // a .prose section inside the page's .prose: already covered
      var w = doc.createTreeWalker(box, NodeFilter.SHOW_TEXT), t;
      while ((t = w.nextNode())) {
        var el = t.parentElement; if (el.closest('script, style, svg, button, .sr-only, [hidden]')) continue;
        var b = el.closest(BLOCK); if (b !== lastBlock) { flat += ' '; at.push(null); lastBlock = b; gap = true; }
        for (var i = 0; i < t.data.length; i++) { var sp = /\s/.test(t.data[i]); if (sp && gap) continue; gap = sp; flat += sp ? ' ' : t.data[i]; at.push([t, i]); }
      }
    });
    var f = match.map(flat), found = mq.phrase ? match.ranges(f.n, [mq.phrase]) : [];
    if (!found.length) found = match.ranges(f.n, mq.terms);
    if (!found.length) return;
    found = found.slice(0, 500);
    // last match first, so the positions of earlier ones stay right
    var groups = found.slice().reverse().map(function (r) {
      var pieces = [];                             // one per text node: [node, first, last]
      for (var i = f.m[r[0]]; i < f.m[r[1]]; i++) { var c = at[i], p = pieces[pieces.length - 1]; if (!c) continue; if (p && p[0] === c[0]) p[2] = c[1]; else pieces.push([c[0], c[1], c[1]]); }
      return pieces.reverse().map(function (p) {
        var t = p[0]; if (p[2] + 1 < t.length) t.splitText(p[2] + 1); if (p[1]) t = t.splitText(p[1]);
        var m = doc.createElement('mark'); m.className = 'found'; t.replaceWith(m); m.appendChild(t); return m;
      }).reverse();
    }).reverse();
    var bar = doc.createElement('div'), n = 0; bar.className = 'found-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Search matches on this page');
    bar.innerHTML = '<span role="status"></span><button type="button" class="btn" data-f="-1">Previous</button><button type="button" class="btn" data-f="1">Next</button><button type="button" class="btn" data-f="0">Clear</button>';
    doc.body.appendChild(bar);
    if (groups.length < 2) $$('[data-f="1"], [data-f="-1"]', bar).forEach(function (b) { b.hidden = true; });
    function go(k, how) {
      groups[n].forEach(function (m) { m.classList.remove('on'); });
      n = (k + groups.length) % groups.length;
      groups[n].forEach(function (m) { m.classList.add('on'); });
      for (var d = groups[n][0].closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      groups[n][0].scrollIntoView({ block: 'center', behavior: how });
      $('span', bar).textContent = (n + 1) + ' of ' + groups.length + ' for “' + q + '”';
    }
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var step = +b.getAttribute('data-f');
      if (step) { go(n + step, reduce ? 'instant' : 'smooth'); return; }
      $$('mark.found').forEach(function (m) { var p = m.parentNode; m.replaceWith.apply(m, Array.prototype.slice.call(m.childNodes)); p.normalize(); });
      bar.remove(); var main = $('#content'); if (main) main.focus({ preventScroll: true });
    });
    var target = location.hash && doc.getElementById(decodeURIComponent(location.hash.slice(1))), first = 0;
    if (target) for (var k = 0; k < groups.length; k++) if (target.compareDocumentPosition(groups[k][0]) & Node.DOCUMENT_POSITION_FOLLOWING) { first = k; break; }
    go(first, 'instant');
    if (doc.readyState !== 'complete') addEventListener('load', function () { setTimeout(function () { if (bar.isConnected && n === first) go(first, 'instant'); }, 0); });
  }

  /* ---------- offline reading (only on http/https; never on file://) ---------- */
  function initOffline() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    // a proof keeps no copies on the reader's device; one kept by an earlier proof goes now (its new sw.js deletes the copies and itself)
    if (doc.body.getAttribute('data-offline') === 'off') { navigator.serviceWorker.getRegistration().then(function (r) { if (r) return r.update(); }).catch(function () {}); return; }
    if (location.protocol === 'http:' && !/^(localhost|127\.)/.test(location.hostname)) return;
    navigator.serviceWorker.register((doc.body.getAttribute('data-root') || '') + 'sw.js').catch(function () {});
  }

  // initFound first: it cleans the address before Hypothesis reads it
  function start() { initFound(); initNav(); initSettings(); initAnnotate(); initProgress(); initOtp(); initPreviews(); initFigures(); initTables(); initAnswers(); initCopy(); initSearch(); initOffline(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})();
