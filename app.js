/* JEE Main PYQ Test Platform — app.js  (build 1.0.0) */
'use strict';
(function () {
  var BUILD = '1.2.0';
  var DATA = window.PAPERS || { papers: [] };
  var PAPERS = DATA.papers || [];
  var PAPER_BY_ID = {};
  PAPERS.forEach(function (p) { PAPER_BY_ID[p.id] = p; });

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var app = $('#app');
  var topbarIdentity = $('#examIdentity');
  var timerEl = $('#timer');
  var footer = $('#footer');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function imgSrc(p) {
    if (window.IMG_DATA && window.IMG_DATA[p]) return window.IMG_DATA[p];
    return 'img/' + p;
  }
  function imgTag(q, path, alt, eager) {
    var d = (q.dims && q.dims[path.split('/')[1]]) || null;
    var wpt = d && d[2] ? d[2] : 500;
    var hpt = d && d[3] ? d[3] : 40;
    return '<img class="qimg" data-wpt="' + wpt + '" data-hpt="' + hpt + '" src="' + imgSrc(path) +
      '" alt="' + esc(alt) + '"' + (eager ? ' loading="eager"' : ' loading="lazy"') + ' decoding="async">';
  }

  /* Draw every image of a question at one common scale so the stem and the options
     match the printed paper. The stem always fits the column; options are never
     smaller than a readable floor and never wider than the column. */
  function scaleImages(root) {
    if (!root) return;
    var blocks = root.querySelectorAll('.qblock');
    if (blocks.length && !state.zoomUser) {
      var fb = blocks[0], ims = fb.querySelectorAll('img.qimg'), ref0 = 0;
      Array.prototype.forEach.call(ims, function (im) {
        if (im.closest('.stem')) ref0 = Math.max(ref0, parseFloat(im.getAttribute('data-wpt')) || 0);
      });
      if (!ref0) Array.prototype.forEach.call(ims, function (im) { ref0 = Math.max(ref0, parseFloat(im.getAttribute('data-wpt')) || 0); });
      var w0 = (fb.clientWidth - 2) || 320;
      if (ref0) {
        var fit0 = w0 / ref0;
        if (fit0 * 11 < 12) {
          var need = 12 / (fit0 * 11), pick = 0;
          for (var zi = 0; zi < ZOOM.length; zi++) {
            if (ZOOM[zi] > 2) break;
            pick = zi;
            if (ZOOM[zi] >= need) break;
          }
          state.zoomIdx = pick;
        }
      }
    }
    Array.prototype.forEach.call(blocks, function (block) {
      var imgs = block.querySelectorAll('img.qimg');
      if (!imgs.length) return;
      var width = block.clientWidth - 2;
      if (width < 120) width = 320;
      var stemW = 0, anyW = 0;
      Array.prototype.forEach.call(imgs, function (im) {
        var w = parseFloat(im.getAttribute('data-wpt')) || 0;
        anyW = Math.max(anyW, w);
        if (im.closest('.stem')) stemW = Math.max(stemW, w);
      });
      var refW = stemW || anyW;
      if (!refW) return;
      var fit = width / refW;
      var zoom = ZOOM[state.zoomIdx] || 1;
      var stemScale = fit * zoom;
      Array.prototype.forEach.call(imgs, function (im) {
        var w = parseFloat(im.getAttribute('data-wpt')) || 0;
        if (!w) return;
        var isOpt = !im.closest('.stem');
        var avail = width;
        if (isOpt && im.parentElement) {
          // inside an option row: subtract the radio tag, the gap and the padding
          avail = Math.max(80, im.parentElement.clientWidth - 58);
        }
        var sc = isOpt ? Math.min(Math.max(1.7, stemScale), avail / w) : stemScale;
        im.style.width = Math.round(w * sc) + 'px';
        im.style.height = 'auto';
      });
      block.classList.toggle('zoomed', stemScale > fit + 0.01);
    });
    var zv = document.getElementById('zoomVal');
    if (zv) zv.textContent = Math.round((ZOOM[state.zoomIdx] || 1) * 100) + '%';
  }
  function fmtClock(ms) {
    if (ms < 0) ms = 0;
    var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h > 0 ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function fmtDur(ms) {
    var t = Math.round(ms / 1000), m = Math.floor(t / 60), s = t % 60;
    return m + 'm ' + String(s).padStart(2, '0') + 's';
  }
  function fmtDate(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' +
      d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }

  /* ---------------- storage (IndexedDB with localStorage fallback) ---------------- */
  var _db = null, USE_LS = false, LSKEY = 'jeepyq:';

  function openDB() {
    return new Promise(function (res, rej) {
      if (_db) return res(_db);
      var req, settled = false;
      var timer = setTimeout(function () {
        if (!settled) { settled = true; rej(new Error('storage timeout')); }
      }, 1500);
      function fail(e) { if (settled) return; settled = true; clearTimeout(timer); rej(e); }
      try { req = indexedDB.open('jee-pyq', 1); } catch (e) { return fail(e); }
      if (!req || typeof req !== 'object') return fail(new Error('no indexeddb'));
      req.onupgradeneeded = function (e) {
        try {
          var db = e.target.result;
          if (!db.objectStoreNames.contains('attempts')) db.createObjectStore('attempts', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
        } catch (err) { }
      };
      req.onsuccess = function (e) {
        if (settled) return;
        settled = true; clearTimeout(timer); _db = e.target.result; res(_db);
      };
      req.onerror = function (e) { fail((e.target && e.target.error) || new Error('idb')); };
      req.onblocked = function () { fail(new Error('idb blocked')); };
    });
  }
  var MEM = {};
  function safeLS() { try { return window.localStorage; } catch (e) { return null; } }
  function lsGet(store, key) {
    var ls = safeLS();
    if (ls) { try { var v = ls.getItem(LSKEY + store + ':' + key); if (v) return JSON.parse(v); } catch (e) { } }
    return MEM[store + ':' + key];
  }
  function lsSet(store, key, val) {
    var ls = safeLS();
    if (ls) { try { ls.setItem(LSKEY + store + ':' + key, JSON.stringify(val)); return; } catch (e) { } }
    MEM[store + ':' + key] = val;
  }
  function lsAll(store) {
    var out = [];
    var ls = safeLS();
    if (ls) {
      try {
        for (var i = 0; i < ls.length; i++) {
          var k = ls.key(i);
          if (k && k.indexOf(LSKEY + store + ':') === 0) out.push(JSON.parse(ls.getItem(k)));
        }
      } catch (e) { }
    }
    Object.keys(MEM).forEach(function (k) { if (k.indexOf(store + ':') === 0) out.push(MEM[k]); });
    return out;
  }
  function lsDel(store, key) {
    var ls = safeLS();
    if (ls) { try { ls.removeItem(LSKEY + store + ':' + key); } catch (e) { } }
    delete MEM[store + ':' + key];
  }

  function dbPut(store, val) {
    if (USE_LS) { lsSet(store, val.id || val.k, val); return Promise.resolve(true); }
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, 'readwrite');
        t.objectStore(store).put(val);
        t.oncomplete = function () { res(true); };
        t.onerror = function (e) { rej(e.target.error); };
      });
    }).catch(function (e) { fallback(e); return dbPut(store, val); });
  }
  function dbGet(store, key) {
    if (USE_LS) return Promise.resolve(lsGet(store, key));
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, 'readonly');
        var r = t.objectStore(store).get(key);
        r.onsuccess = function () { res(r.result); };
        r.onerror = function (e) { rej(e.target.error); };
      });
    }).catch(function (e) { fallback(e); return dbGet(store, key); });
  }
  function dbAll(store) {
    if (USE_LS) return Promise.resolve(lsAll(store));
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, 'readonly');
        var r = t.objectStore(store).getAll();
        r.onsuccess = function () { res(r.result || []); };
        r.onerror = function (e) { rej(e.target.error); };
      });
    }).catch(function (e) { fallback(e); return dbAll(store); });
  }
  function dbDel(store, key) {
    if (USE_LS) { lsDel(store, key); return Promise.resolve(true); }
    return openDB().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, 'readwrite');
        t.objectStore(store).delete(key);
        t.oncomplete = function () { res(true); };
        t.onerror = function (e) { rej(e.target.error); };
      });
    }).catch(function (e) { fallback(e); return dbDel(store, key); });
  }
  function fallback(e) {
    if (!USE_LS) {
      USE_LS = true;
      console.warn('IndexedDB unavailable, using localStorage:', e && e.message);
    }
  }

  /* ---------------- paper helpers ---------------- */
  function testQuestions(paper) {
    return paper.questions.filter(function (q) { return q.included !== false; });
  }
  function subjectOf(paper, q) {
    for (var i = 0; i < paper.subjects.length; i++) {
      var s = paper.subjects[i];
      if (q.n >= s.from && q.n <= s.to) return s;
    }
    return paper.subjects[0];
  }
  function identityShort(paper) {
    return 'JEE Main ' + paper.year + ' · ' + paper.dateLabel + ' · Shift ' + paper.shift;
  }
  function identityFull(paper) {
    return 'JEE Main ' + paper.year + ' | ' + paper.dateLabel + ' | Shift ' + paper.shift;
  }

  /* ---------------- state ---------------- */
  var ZOOM = [1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  var state = {
    view: 'home',
    zoomIdx: 0,
    session: null,
    paper: null,
    questions: [],
    attempts: [],
    reviewFilter: 'all',
    subjectTab: 0
  };

  /* ---------------- boot ---------------- */
  function boot() {
    var z = lsGet('meta', 'zoom');
    if (typeof z === 'number' && z >= 0 && z < ZOOM.length) { state.zoomIdx = z; state.zoomUser = true; }
    try {
      $('#buildStamp').textContent = 'Build v' + BUILD + ' · ' + (DATA.generated || '');
      $('#bankInfo').textContent = PAPERS.length + ' papers · ' + totalQuestions() + ' questions';
    } catch (e) { }
    if (!PAPERS.length) { showFatal('Question bank data did not load. Open the extracted folder (index.html together with the data/ and img/ folders), or use the single-file build.'); return; }
    try {
      renderHome();
    } catch (e) {
      showFatal(e);
      return;
    }
    // storage loads in the background; the home screen is already usable
    dbAll('attempts').then(function (list) {
      state.attempts = (list || []).filter(function (a) { return a && a.paperId; });
      return dbGet('kv', 'session');
    }).then(function (sess) {
      if (sess && sess.v && sess.v.paperId && PAPER_BY_ID[sess.v.paperId]) {
        var p = PAPER_BY_ID[sess.v.paperId];
        state.session = sess.v;
        state.paper = p;
        state.questions = testQuestions(p);
        state.view = 'home';
        var left = sess.v.startedAt + sess.v.durationMs - Date.now();
        modal('Test in progress', '<p><b>' + esc(identityFull(p)) + '</b></p>' +
          '<p class="small muted">You left this paper unfinished. The timer has kept running: ' +
          (left > 0 ? fmtClock(left) + ' left.' : 'time is over.') + '</p>',
          [{ label: left > 0 ? 'Resume test' : 'Open and submit', cls: 'primary', act: function () { closeModal(); openExam(); } },
           { label: 'Discard and go home', cls: '', act: function () { closeModal(); state.session = null; dbDel('kv', 'session'); renderHome(); } }]);
      } else if (state.view === 'home' && !state.session) {
        renderHome();
      }
    }).catch(function (e) {
      console.warn('storage unavailable:', e && e.message);
    });
  }

  function showFatal(err) {
    var msg = (err && err.message) ? err.message : String(err || 'Unknown error');
    app.innerHTML = '<div class="card pad" style="border-color:#d93a3f">' +
      '<h2 style="color:#b02a2f;margin-top:0">The app could not start</h2>' +
      '<p class="small">' + esc(msg) + '</p>' +
      '<p class="small muted">Open this page in Chrome, Edge or Safari. If you are using the folder version, make sure index.html sits next to the data/ and img/ folders.</p>' +
      '<button class="btn" data-act="reload">Reload</button></div>';
  }
  function totalQuestions() {
    return PAPERS.reduce(function (a, p) { return a + testQuestions(p).length; }, 0);
  }
  function attemptedIds() {
    var s = {};
    state.attempts.forEach(function (a) { s[a.paperId] = true; });
    return s;
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    state.view = 'home';
    state.session = null;
    topbarIdentity.hidden = true;
    timerEl.hidden = true;
    stopTimer();
    var attempted = attemptedIds();
    var remaining = PAPERS.filter(function (p) { return !attempted[p.id]; });
    var done = PAPERS.length - remaining.length;
    var best = 0;
    state.attempts.forEach(function (a) { if (a.result && a.result.score > best) best = a.result.score; });
    var recent = state.attempts.slice().sort(function (a, b) { return b.submittedAt - a.submittedAt; }).slice(0, 3);

    app.innerHTML =
      '<div class="hero">' +
      '<div class="eyebrow">Rpyp · JEE Main PYQ</div>' +
      '<h1>Practice the real papers</h1>' +
      '<p class="muted small">Real NTA papers · original questions, diagrams and official answer keys · 180 minutes · 300 marks</p>' +
      (remaining.length
        ? '<button class="btn primary btn-lg wide" data-act="take">TAKE A TEST</button>' +
          '<p class="small muted center" style="margin:10px 0 0">A random paper you have not attempted yet will be picked</p>'
        : '<div class="card pad" style="margin-top:6px"><b>All ' + PAPERS.length + ' papers attempted.</b>' +
          '<p class="small muted" style="margin:6px 0 10px">Every paper is used once as a fresh test. You can reattempt any paper from its history page.</p>' +
          '<button class="btn primary wide" data-act="history">OPEN ATTEMPT HISTORY</button></div>') +
      '<div class="statgrid">' +
      statCard(remaining.length, 'Papers left') +
      statCard(done, 'Papers attempted') +
      statCard(state.attempts.length, 'Total attempts') +
      statCard(best, 'Best score / 300') +
      '</div></div>' +
      '<div class="section-title"><h2>Recent attempts</h2><button class="btn ghost small" data-act="history">View all</button></div>' +
      (recent.length ? '<div class="card pad">' + recent.map(attemptRow).join('') + '</div>'
        : '<div class="card pad muted small">No attempts yet. Tap TAKE A TEST to begin your first paper.</div>') +
      '<div class="section-title"><h2>Question bank</h2><button class="btn ghost small" data-act="library">All papers</button></div>' +
      '<div class="card pad small muted">' + PAPERS.length + ' examination papers, ' + totalQuestions() +
      ' questions, fixed question sets. Numerical questions are pre-selected at build time — every attempt of a paper uses the same set.</div>';
  }
  function statCard(v, l) {
    return '<div class="stat"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>';
  }
  function attemptRow(a) {
    var p = PAPER_BY_ID[a.paperId];
    if (!p) return '';
    var r = a.result || {};
    return '<div class="att-row">' +
      '<div class="att-main"><b>' + esc(identityShort(p)) + '</b>' +
      '<span>' + esc(p.name) + ' · attempted ' + esc(fmtDate(a.submittedAt)) + '</span></div>' +
      '<div class="att-score"><b>' + (r.score != null ? r.score : '-') + '<span class="muted" style="font-size:13px">/300</span></b>' +
      '<div class="small muted">' + (r.accuracy != null ? r.accuracy.toFixed(1) : '0') + '% accuracy</div></div>' +
      '<button class="btn small" data-act="open-attempt" data-id="' + esc(a.id) + '">View analysis</button>' +
      '</div>';
  }

  /* ---------------- brief ---------------- */
  function renderBrief(paper, mode) {
    state.view = 'brief';
    state.paper = paper;
    topbarIdentity.hidden = true;
    timerEl.hidden = true;
    var qs = testQuestions(paper);
    var subj = paper.subjects.map(function (s) {
      var n = qs.filter(function (q) { return q.n >= s.from && q.n <= s.to; }).length;
      return s.name + ': ' + n;
    }).join(' · ');
    app.innerHTML =
      '<div class="card pad">' +
      '<div class="small muted" style="text-transform:uppercase;letter-spacing:.6px;font-weight:700">Examination paper</div>' +
      '<h1 style="margin:6px 0 2px">' + esc(identityFull(paper)) + '</h1>' +
      '<div class="muted small">' + esc(paper.name) + '</div>' +
      '<div class="hr"></div>' +
      '<div class="brief-list">' +
      briefItem('Questions', qs.length + ' (' + subj + ')') +
      briefItem('Duration', paper.durationMin + ' minutes') +
      briefItem('Maximum marks', paper.maxMarks) +
      briefItem('Marking scheme', 'Correct +' + paper.marking.correct + ' · Incorrect ' + paper.marking.incorrect + ' · Unattempted 0') +
      briefItem('Numerical questions', paper.numericalNote || 'As per original paper') +
      briefItem('Answer key', 'Official key from the source paper') +
      '</div>' +
      '<p class="small muted">Instructions: the timer starts when you tap Start. Answers and question status are saved automatically — you can refresh or leave the page and come back. Submitting is final for this attempt; you can reattempt the paper later from its history page.</p>' +
      '<div class="row">' +
      '<button class="btn primary btn-lg" style="flex:1" data-act="start" data-id="' + esc(paper.id) + '">' + (mode === 'reattempt' ? 'START REATTEMPT' : 'START EXAM') + '</button>' +
      '<button class="btn" data-act="home">Back</button>' +
      '</div></div>';
  }
  function briefItem(k, v) {
    return '<div class="brief-item"><span class="muted">' + esc(k) + '</span><b>' + esc(v) + '</b></div>';
  }

  /* ---------------- exam ---------------- */
  var timerHandle = null;

  function newSession(paper) {
    return {
      paperId: paper.id,
      startedAt: Date.now(),
      durationMs: paper.durationMin * 60000,
      answers: {}, marked: {}, visited: {}, times: {},
      current: 0,
      lastTs: Date.now()
    };
  }
  function startExam(paperId) {
    var paper = PAPER_BY_ID[paperId];
    if (!paper) return;
    state.paper = paper;
    state.questions = testQuestions(paper);
    state.session = newSession(paper);
    state.subjectTab = 0;
    openExam();
  }
  function openExam() {
    state.view = 'exam';
    try { history.pushState({ exam: true }, ''); } catch (e) { }
    topbarIdentity.hidden = false;
    timerEl.hidden = false;
    topbarIdentity.textContent = identityFull(state.paper);
    state.session.visited[state.questions[state.session.current].id] = 1;
    state.session.lastTs = Date.now();
    renderExam();
    startTimer();
    saveSession();
  }
  function saveSession() {
    if (!state.session) return;
    dbPut('kv', { k: 'session', v: state.session }).catch(function (e) { console.warn(e); });
  }
  function startTimer() {
    stopTimer();
    tick();
    timerHandle = setInterval(tick, 500);
  }
  function stopTimer() {
    if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
  }
  function remainingMs() {
    if (!state.session) return 0;
    return state.session.startedAt + state.session.durationMs - Date.now();
  }
  function tick() {
    var rem = remainingMs();
    if (!state.session) return;
    timerEl.textContent = fmtClock(rem);
    timerEl.classList.toggle('warn', rem <= 15 * 60000 && rem > 5 * 60000);
    timerEl.classList.toggle('crit', rem <= 5 * 60000);
    if (rem <= 0) {
      stopTimer();
      submitExam(true);
    }
  }
  function currentQ() { return state.questions[state.session.current]; }
  function hasAnswer(q) {
    var a = state.session.answers[q.id];
    return a !== undefined && a !== null && String(a).trim() !== '';
  }
  function qStatus(q) {
    var id = q.id;
    if (!state.session.visited[id]) return 'notvisited';
    if (state.session.marked[id]) return hasAnswer(q) ? 'answered-marked' : 'marked';
    return hasAnswer(q) ? 'answered' : 'notanswered';
  }
  function goTo(idx, opts) {
    opts = opts || {};
    var s = state.session;
    if (idx < 0 || idx >= state.questions.length) return;
    var prev = state.questions[s.current];
    if (prev) s.times[prev.id] = (s.times[prev.id] || 0) + Math.max(0, Date.now() - s.lastTs);
    s.lastTs = Date.now();
    s.current = idx;
    s.visited[state.questions[idx].id] = 1;
    renderExam();
    saveSession();
    if (opts.scroll) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  function renderExam() {
    var paper = state.paper, s = state.session, q = currentQ();
    var subj = subjectOf(paper, q);
    var subjIdx = paper.subjects.indexOf(subj);
    state.subjectTab = subjIdx;
    var total = state.questions.length;

    app.innerHTML =
      '<div class="exam-shell">' +
      '<div class="qpanel">' +
      '<div class="qhead"><div><span class="qno">Question ' + q.n + '</span> ' +
      '<span class="qtype">· ' + esc(subj.name) + ' · ' + (q.type === 'mcq' ? 'MCQ (+' + paper.marking.correct + '/' + paper.marking.incorrect + ')' : 'Numerical (+' + paper.marking.correct + '/' + paper.marking.incorrect + ')') +
      '</span></div><div class="row" style="gap:8px">' +
      '<div class="zoomctl"><button data-act="zoom-out" aria-label="Smaller">A−</button>' +
      '<span id="zoomVal">100%</span>' +
      '<button data-act="zoom-in" aria-label="Bigger">A+</button></div>' +
      '<button class="btn ghost small" data-act="zoom" style="min-height:32px;padding:2px 10px">Enlarge</button>' +
      '<span class="small muted">' + (s.current + 1) + ' / ' + total + '</span></div></div>' +
      '<div class="qbody qblock">' + questionHTML(q, { interactive: true }) + '</div>' +
      '<div class="qfoot">' +
      '<button class="btn" data-act="prev">Previous</button>' +
      '<button class="btn" data-act="clear">Clear Response</button>' +
      '<button class="btn" data-act="mark">' + (s.marked[q.id] ? 'Unmark Review' : 'Mark for Review') + '</button>' +
      '<button class="btn" data-act="mark-next">Mark &amp; Next</button>' +
      '<button class="btn primary" data-act="save-next">Save &amp; Next</button>' +
      '</div></div>' +
      paletteHTML() +
      '</div>' +
      '<div class="row" style="margin-top:12px">' +
      '<button class="btn mobile-palette-btn" data-act="palette">Question palette</button>' +
      '<div class="spacer"></div>' +
      '<button class="btn danger" data-act="submit">Submit Test</button>' +
      '</div>';
    updatePalette();
    scaleImages($('.qpanel'));
  }

  function questionHTML(q, o) {
    var paper = state.paper, s = state.session;
    var h = '<div class="stem">' + q.stem.map(function (im) {
      return imgTag(q, im, 'Question ' + q.n, true).replace('<img ', '<img data-act="zoom" ');
    }).join('') + '</div>';
    if (q.type === 'mcq') {
      h += '<div class="opts">' + q.options.map(function (op) {
        var sel = String(s.answers[q.id]) === String(op.n);
        return '<button class="opt' + (sel ? ' sel' : '') + '" data-act="opt" data-n="' + op.n + '" role="radio" aria-checked="' + sel + '">' +
          '<span class="tag" aria-hidden="true"></span>' +
          imgTag(q, op.img, 'Option ' + op.n, true) +
          '</button>';
      }).join('') + '</div>';
    } else {
      var v = s.answers[q.id] != null ? esc(s.answers[q.id]) : '';
      h += '<div class="numwrap"><input id="numAns" type="text" inputmode="decimal" autocomplete="off" ' +
        'placeholder="Enter your numerical answer" value="' + v + '">' +
        '<button class="btn" data-act="clear">Clear</button></div>' +
        '<p class="small muted" id="numHint" style="margin-top:8px">Numerical value question — digits, a decimal point and a minus sign are accepted. Correct +' +
        paper.marking.correct + ', incorrect ' + paper.marking.incorrect + '.</p>';
    }
    return h;
  }

  function paletteHTML() {
    var paper = state.paper;
    var tabs = paper.subjects.map(function (s, i) {
      return '<button data-act="subject" data-i="' + i + '" class="' + (i === state.subjectTab ? 'on' : '') + '">' + esc(s.name) + '</button>';
    }).join('');
    var subj = paper.subjects[state.subjectTab];
    var qs = state.questions.filter(function (q) { return q.n >= subj.from && q.n <= subj.to; });
    var grid = qs.map(function (q) {
      var st = qStatus(q);
      var cls = st === 'notvisited' ? '' : ' ' + st;
      var cur = state.questions[state.session.current].id === q.id ? ' current' : '';
      return '<button class="pbtn' + cls + cur + '" data-act="goto-q" data-n="' + q.n + '">' + q.n + '</button>';
    }).join('');
    return '<aside class="palette" id="palette">' +
      '<div class="phead"><span>Question Palette</span><button class="btn ghost small" data-act="palette-close" style="min-height:30px;padding:2px 8px">Close</button></div>' +
      '<div class="subj-tabs">' + tabs + '</div>' +
      '<div class="pgrid">' + grid + '</div>' +
      '<div class="legend">' +
      legend('nv', 'Not visited') + legend('na', 'Not answered') + legend('an', 'Answered') +
      legend('mk', 'Marked for review') + legend('am', 'Answered &amp; marked') +
      '</div></aside>';
  }
  function legend(cls, label) {
    return '<div><span class="sw ' + cls + '"></span>' + label + '</div>';
  }
  function updatePalette() {
    var p = $('#palette');
    if (!p) return;
    var paper = state.paper;
    var subj = paper.subjects[state.subjectTab];
    var qs = state.questions.filter(function (q) { return q.n >= subj.from && q.n <= subj.to; });
    var curId = state.questions[state.session.current].id;
    qs.forEach(function (q) {
      var btn = p.querySelector('.pbtn[data-n="' + q.n + '"]');
      if (!btn) return;
      var st = qStatus(q);
      btn.className = 'pbtn' + (st === 'notvisited' ? '' : ' ' + st) + (q.id === curId ? ' current' : '');
    });
  }

  function answerOption(n) {
    var q = currentQ(), s = state.session;
    s.answers[q.id] = n;
    Array.prototype.forEach.call(document.querySelectorAll('.opt[data-act="opt"]'), function (el) {
      el.classList.toggle('sel', el.getAttribute('data-n') === String(n));
    });
    updatePalette();
    saveSession();
  }
  function setNum(val) {
    var q = currentQ(), s = state.session;
    if (val === '') delete s.answers[q.id]; else s.answers[q.id] = val;
    saveSession();
    updatePalette();
  }
  function clearResponse() {
    var q = currentQ(), s = state.session;
    delete s.answers[q.id];
    Array.prototype.forEach.call(document.querySelectorAll('.opt[data-act="opt"]'), function (el) { el.classList.remove('sel'); });
    var inp = document.getElementById('numAns');
    if (inp) { inp.value = ''; inp.focus(); }
    updatePalette();
    saveSession();
  }
  function markToggle() {
    var q = currentQ(), s = state.session;
    if (s.marked[q.id]) delete s.marked[q.id]; else s.marked[q.id] = true;
    var b = document.querySelector('[data-act="mark"]');
    if (b) b.textContent = s.marked[q.id] ? 'Unmark Review' : 'Mark for Review';
    updatePalette();
    saveSession();
  }
  function saveAndNext() {
    var s = state.session;
    if (s.current < state.questions.length - 1) goTo(s.current + 1);
    else { renderExam(); saveSession(); }
  }

  /* ---------------- submit ---------------- */
  function summarize() {
    var s = state.session, c = { answered: 0, notAnswered: 0, marked: 0, notVisited: 0, total: state.questions.length };
    state.questions.forEach(function (q) {
      var st = qStatus(q);
      if (st === 'answered' || st === 'answered-marked') c.answered++;
      else if (st === 'notanswered') c.notAnswered++;
      else if (st === 'notvisited') c.notVisited++;
      if (st === 'marked' || st === 'answered-marked') c.marked++;
    });
    c.unattempted = c.notAnswered + c.notVisited;
    return c;
  }
  function confirmSubmit(auto) {
    var c = summarize();
    var body =
      '<div class="sumline"><span>Total questions</span><b>' + c.total + '</b></div>' +
      '<div class="sumline"><span>Answered</span><b style="color:var(--green)">' + c.answered + '</b></div>' +
      '<div class="sumline"><span>Not answered</span><b style="color:var(--red)">' + (c.notAnswered + c.notVisited) + '</b></div>' +
      '<div class="sumline"><span>Marked for review</span><b style="color:var(--purple)">' + c.marked + '</b></div>' +
      '<p class="small muted" style="margin-top:12px">' + (auto ? 'Time is over. The test will be submitted now.' : 'Once submitted, this attempt is final and the paper will not appear again as a fresh test.') + '</p>';
    modal(auto ? 'Time over — submit test' : 'Submit test?', body, [
      { label: 'Submit now', cls: 'primary', act: function () { closeModal(); submitExam(false); } },
      auto ? null : { label: 'Keep attempting', cls: '', act: closeModal }
    ].filter(Boolean));
  }
  function submitExam(auto) {
    var s = state.session, paper = state.paper;
    if (!s) return;
    if (!auto) { /* already confirmed */ }
    var prev = currentQ();
    if (prev) s.times[prev.id] = (s.times[prev.id] || 0) + Math.max(0, Date.now() - s.lastTs);
    var submittedAt = Date.now();
    var attempt = {
      id: 'att-' + submittedAt.toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      paperId: paper.id,
      startedAt: s.startedAt,
      submittedAt: submittedAt,
      answers: s.answers,
      marked: s.marked,
      times: s.times,
      result: computeResult(paper, s, submittedAt)
    };
    stopTimer();
    dbPut('attempts', attempt).then(function () {
      return dbDel('kv', 'session');
    }).then(function () {
      state.attempts.push(attempt);
      state.session = null;
      showResult(attempt.id);
    }).catch(function (e) {
      console.error(e);
      alert('Could not save the attempt: ' + e.message);
    });
  }

  function normAnswer(v) {
    return String(v == null ? '' : v).replace(/\s+/g, '').replace(/,/g, '').replace(/^\+/, '');
  }
  function isCorrect(q, val) {
    if (q.bonus) return true;
    if (val === undefined || val === null || String(val).trim() === '') return false;
    if (q.accepted && q.accepted.length) {
      return q.accepted.some(function (x) { return normAnswer(x) === normAnswer(val); });
    }
    if (q.type === 'mcq') return String(val) === String(q.answer);
    var a = normAnswer(val), b = normAnswer(q.answer);
    if (a === b) return true;
    var fa = parseFloat(a), fb = parseFloat(b);
    if (!isNaN(fa) && !isNaN(fb)) return Math.abs(fa - fb) < 1e-6;
    return a.toLowerCase() === b.toLowerCase();
  }
  function computeResult(paper, s, submittedAt) {
    var qs = testQuestions(paper);
    var res = {
      score: 0, maxMarks: paper.maxMarks, correct: 0, incorrect: 0, unattempted: 0, attempted: 0,
      accuracy: 0, timeSpentMs: submittedAt - s.startedAt, subjects: {}
    };
    paper.subjects.forEach(function (sub) {
      res.subjects[sub.key] = { name: sub.name, score: 0, correct: 0, incorrect: 0, unattempted: 0, attempted: 0, accuracy: 0, timeMs: 0, max: sub.maxMarks || 100 };
    });
    qs.forEach(function (q) {
      var sub = subjectOf(paper, q);
      var rs = res.subjects[sub.key];
      rs.timeMs += (s.times && s.times[q.id]) || 0;
      if (q.bonus) {
        res.correct++; rs.correct++; res.score += paper.marking.correct; rs.score += paper.marking.correct;
        return;
      }
      if (!hasAnswerIn(s, q)) {
        res.unattempted++; rs.unattempted++;
      } else {
        res.attempted++; rs.attempted++;
        if (isCorrect(q, s.answers[q.id])) {
          res.correct++; rs.correct++; res.score += paper.marking.correct; rs.score += paper.marking.correct;
        } else {
          res.incorrect++; rs.incorrect++; res.score += paper.marking.incorrect; rs.score += paper.marking.incorrect;
        }
      }
    });
    res.accuracy = res.attempted ? (res.correct / res.attempted) * 100 : 0;
    res.attemptPercent = qs.length ? (res.attempted / qs.length) * 100 : 0;
    res.avgTimePerAttemptedMs = res.attempted ? res.timeSpentMs / res.attempted : 0;
    Object.keys(res.subjects).forEach(function (k) {
      var rs = res.subjects[k];
      rs.accuracy = rs.attempted ? (rs.correct / rs.attempted) * 100 : 0;
    });
    return res;
  }
  function hasAnswerIn(s, q) {
    var a = s.answers[q.id];
    return a !== undefined && a !== null && String(a).trim() !== '';
  }

  /* ---------------- result ---------------- */
  function showResult(attemptId) {
    var a = state.attempts.filter(function (x) { return x.id === attemptId; })[0];
    if (!a) { renderHome(); return; }
    renderResult(a);
  }
  function renderResult(a) {
    state.view = 'result';
    var paper = PAPER_BY_ID[a.paperId];
    if (!paper) { renderHome(); return; }
    topbarIdentity.hidden = true; timerEl.hidden = true; stopTimer();
    var r = a.result || computeResult(paper, { answers: a.answers, times: a.times, startedAt: a.startedAt }, a.submittedAt);
    var subjRows = paper.subjects.map(function (sub) {
      var s = r.subjects[sub.key] || {};
      return '<tr><td>' + esc(sub.name) + '</td><td>' + (s.score || 0) + ' / ' + (s.max || 100) + '</td><td>' + (s.correct || 0) +
        '</td><td>' + (s.incorrect || 0) + '</td><td>' + (s.unattempted || 0) + '</td><td>' + (s.accuracy || 0).toFixed(1) + '%</td><td>' +
        fmtDur(s.timeMs || 0) + '</td></tr>';
    }).join('');

    app.innerHTML =
      '<div class="card pad">' +
      '<div class="small muted" style="text-transform:uppercase;letter-spacing:.6px;font-weight:700">Result</div>' +
      '<h1 style="margin:6px 0 2px">' + esc(identityFull(paper)) + '</h1>' +
      '<div class="muted small">' + esc(paper.name) + ' · attempted ' + esc(fmtDate(a.submittedAt)) + '</div>' +
      '<div class="hr"></div>' +
      '<div class="score-hero">' +
      '<div><div class="muted small">Total score</div><div class="bigscore">' + r.score + '<span style="font-size:18px;color:#7a8594"> / ' + r.maxMarks + '</span></div>' +
      '<div class="small muted" style="margin-top:4px">' + r.correct + ' correct · ' + r.incorrect + ' incorrect · ' + r.unattempted + ' unattempted</div></div>' +
      '<div><div class="muted small">Accuracy</div><div class="bigscore">' + r.accuracy.toFixed(1) + '<span style="font-size:18px;color:#7a8594">%</span></div>' +
      '<div class="small muted" style="margin-top:4px">' + r.attempted + ' attempted (' + (r.attemptPercent || 0).toFixed(0) + '%) · time ' + fmtDur(r.timeSpentMs) +
      ' · avg ' + fmtDur(r.avgTimePerAttemptedMs || 0) + ' per attempted question</div></div>' +
      '</div>' +
      '<div class="statgrid" style="margin-top:16px">' +
      statCard(r.correct, 'Correct') + statCard(r.incorrect, 'Incorrect') +
      statCard(r.unattempted, 'Unattempted') + statCard((r.attemptPercent || 0).toFixed(0) + '%', 'Attempted') +
      '</div></div>' +

      '<div class="section-title"><h2>Subject-wise performance</h2></div>' +
      '<div class="card" style="overflow:auto"><table class="tbl"><thead><tr><th>Subject</th><th>Score</th><th>Correct</th><th>Incorrect</th><th>Unattempted</th><th>Accuracy</th><th>Time</th></tr></thead><tbody>' +
      subjRows + '</tbody></table></div>' +

      '<div class="section-title"><h2>AI coach</h2></div>' +
      '<div class="card pad">' +
      '<p class="small muted">Powered by Google Gemini through a secure server. It reads only this attempt\'s numbers. It never changes your score or the official answer key.</p>' +
      '<div class="row">' +
      '<button class="btn primary" data-act="ai-analysis" data-id="' + esc(a.id) + '">Analyse this attempt</button>' +
      (state.attempts.filter(function (x) { return x.paperId === paper.id; }).length > 1
        ? '<button class="btn" data-act="ai-compare" data-id="' + esc(a.id) + '">Compare with my earlier attempts</button>' : '') +
      '</div><div id="aiOut" style="margin-top:12px"></div></div>' +

      '<div class="section-title"><h2>Historical reference</h2></div>' +
      '<div class="card pad small muted">No verified shift-wise marks-versus-percentile data is bundled with this app, so no percentile estimate is shown for this paper. Your marks above are the exact score of this attempt against the official answer key. (Estimates are deliberately not generated.)</div>' +

      '<div class="section-title"><h2>Question-wise analysis</h2></div>' +
      '<div class="filters" id="filters">' +
      filterBtn('all', 'All') + filterBtn('correct', 'Correct') + filterBtn('incorrect', 'Incorrect') +
      filterBtn('unattempted', 'Unattempted') + filterBtn('marked', 'Marked for review') +
      '</div><div id="reviewList"></div>' +

      '<div class="row" style="margin-top:16px">' +
      '<button class="btn" data-act="home">Home</button>' +
      '<button class="btn" data-act="history">Attempt history</button>' +
      '<button class="btn primary" data-act="reattempt" data-id="' + esc(paper.id) + '">Reattempt this paper</button>' +
      '</div>';
    state.reviewFilter = 'all';
    renderReview(a);
  }
  function filterBtn(k, label) {
    return '<button data-act="filter" data-f="' + k + '" class="' + (state.reviewFilter === k ? 'on' : '') + '">' + label + '</button>';
  }
  function renderReview(a) {
    var paper = PAPER_BY_ID[a.paperId];
    var qs = testQuestions(paper);
    var sLike = { answers: a.answers, times: a.times, startedAt: a.startedAt };
    var list = qs.filter(function (q) {
      var st = reviewStatus(q, a);
      switch (state.reviewFilter) {
        case 'correct': return st === 'correct';
        case 'incorrect': return st === 'incorrect';
        case 'unattempted': return st === 'unattempted';
        case 'marked': return !!(a.marked && a.marked[q.id]);
        default: return true;
      }
    });
    var html = list.map(function (q) {
      var sub = subjectOf(paper, q);
      var st = reviewStatus(q, a);
      var my = a.answers ? a.answers[q.id] : undefined;
      var has = my !== undefined && my !== null && String(my).trim() !== '';
      var chip = st === 'correct' ? '<span class="chip g">Correct +' + paper.marking.correct + '</span>'
        : st === 'incorrect' ? '<span class="chip r">Incorrect ' + paper.marking.incorrect + '</span>'
          : '<span class="chip n">Unattempted 0</span>';
      var body = '<div class="stem">' + q.stem.map(function (im) {
        return imgTag(q, im, 'Question ' + q.n, false);
      }).join('') + '</div>';
      if (q.type === 'mcq') {
        body += '<div class="opts">' + q.options.map(function (op) {
          var cls = '';
          if (String(op.n) === String(q.answer)) cls = ' rev-correct';
          else if (has && String(op.n) === String(my)) cls = ' rev-wrong';
          return '<div class="opt' + cls + '"><span class="tag" aria-hidden="true"></span>' +
            imgTag(q, op.img, 'Option ' + op.n, false) + '</div>';
        }).join('') + '</div>';
      }
      body += '<div class="ansline">' +
        '<div class="ansbox"><b>Your answer</b>' + (has ? esc(my) : '—') + '</div>' +
        '<div class="ansbox"><b>Official answer</b>' + esc(q.answer) + '</div>' +
        '<div class="ansbox"><b>Time on question</b>' + fmtDur((a.times && a.times[q.id]) || 0) + '</div>' +
        '</div>';
      return '<div class="review-item"><div class="review-head"><span>Q' + q.n + ' · ' + esc(sub.name) + ' · ' + (q.type === 'mcq' ? 'MCQ' : 'Numerical') +
        (a.marked && a.marked[q.id] ? ' · <span class="chip m">Marked</span>' : '') + '</span>' +
        '<span class="row" style="gap:8px">' + chip +
        '<button class="btn small" data-act="ai-q" data-att="' + esc(a.id) + '" data-q="' + q.n + '">Explain</button></span></div>' +
        '<div class="review-body qblock">' + body + '</div>' +
        '<div class="ai-q" data-q="' + q.n + '" style="padding:0 13px 13px"></div></div>';
    }).join('');
    var el = $('#reviewList');
    if (el) {
      el.innerHTML = html || '<div class="card pad muted small">No questions in this filter.</div>';
      scaleImages(el);
    }
    var f = $('#filters');
    if (f) Array.prototype.forEach.call(f.children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-f') === state.reviewFilter);
    });
  }
  function reviewStatus(q, a) {
    var my = a.answers ? a.answers[q.id] : undefined;
    var has = my !== undefined && my !== null && String(my).trim() !== '';
    if (!has) return 'unattempted';
    return isCorrect(q, my) ? 'correct' : 'incorrect';
  }

  /* ---------------- history ---------------- */
  function renderHistory() {
    state.view = 'history';
    topbarIdentity.hidden = true; timerEl.hidden = true; stopTimer();
    var list = state.attempts.slice().sort(function (a, b) { return b.submittedAt - a.submittedAt; });
    app.innerHTML =
      '<div class="section-title"><h2>Attempt history</h2><button class="btn ghost small" data-act="home">Home</button></div>' +
      (list.length ? '<div class="card pad">' + list.map(function (a) {
        var p = PAPER_BY_ID[a.paperId]; if (!p) return '';
        var r = a.result || {};
        return '<div class="att-row"><div class="att-main"><b>' + esc(identityFull(p)) + '</b>' +
          '<span>Attempted ' + esc(fmtDate(a.submittedAt)) + ' · time ' + fmtDur(r.timeSpentMs || 0) +
          ' · accuracy ' + (r.accuracy || 0).toFixed(1) + '%</span></div>' +
          '<div class="att-score"><b>' + (r.score != null ? r.score : '-') + '<span class="muted" style="font-size:13px">/300</span></b></div>' +
          '<div class="row"><button class="btn small" data-act="open-attempt" data-id="' + esc(a.id) + '">Open analysis</button>' +
          '<button class="btn small" data-act="reattempt" data-id="' + esc(p.id) + '">Reattempt</button></div></div>';
      }).join('') + '</div>' : '<div class="card pad muted small">No attempts yet.</div>') +
      '<div class="section-title"><h2>Backup</h2></div>' +
      '<div class="card pad"><p class="small muted">Your attempts are stored on this device. Export a backup file to keep them safe or move them to another device.</p>' +
      '<div class="row"><button class="btn" data-act="export">Export data</button>' +
      '<label class="btn" style="cursor:pointer">Import backup<input type="file" id="importFile" accept="application/json,.json" hidden></label></div></div>';
  }

  /* ---------------- library ---------------- */
  function renderLibrary() {
    state.view = 'library';
    topbarIdentity.hidden = true; timerEl.hidden = true; stopTimer();
    var attempted = attemptedIds();
    var best = {};
    state.attempts.forEach(function (a) {
      if (!best[a.paperId] || a.result.score > best[a.paperId]) best[a.paperId] = a.result.score;
    });
    app.innerHTML =
      '<div class="section-title"><h2>All papers (' + PAPERS.length + ')</h2><button class="btn ghost small" data-act="home">Home</button></div>' +
      '<div class="card pad">' + PAPERS.map(function (p) {
        var qs = testQuestions(p).length;
        return '<div class="lib-row"><div class="att-main"><b>' + esc(identityFull(p)) + '</b>' +
          '<span>' + qs + ' questions · ' + p.durationMin + ' min · ' + p.maxMarks + ' marks' +
          (attempted[p.id] ? ' · best ' + best[p.id] + '/300' : '') + '</span></div>' +
          (attempted[p.id]
            ? '<button class="btn small" data-act="reattempt" data-id="' + esc(p.id) + '">Reattempt</button>'
            : '<button class="btn small primary" data-act="brief" data-id="' + esc(p.id) + '">Start</button>') +
          '</div>';
      }).join('') + '</div>';
  }

  /* ---------------- modal ---------------- */
  function modal(title, bodyHTML, buttons) {
    var root = $('#modalRoot');
    root.innerHTML = '<div class="modal-back" data-act="modal-bg"><div class="modal" role="dialog" aria-modal="true">' +
      '<h3>' + esc(title) + '</h3><div class="mbody">' + bodyHTML + '</div>' +
      '<div class="mfoot">' + buttons.map(function (b, i) {
        return '<button class="btn ' + (b.cls || '') + '" data-mbtn="' + i + '">' + esc(b.label) + '</button>';
      }).join('') + '</div></div></div>';
    buttons.forEach(function (b, i) {
      root.querySelector('[data-mbtn="' + i + '"]').addEventListener('click', b.act);
    });
    root.querySelector('.modal-back').addEventListener('click', function (e) {
      if (e.target === this && buttons.length > 1) closeModal();
    });
  }
  function closeModal() { $('#modalRoot').innerHTML = ''; }

  /* ---------------- AI (Gemini via the Worker) ---------------- */
  var AI_ENDPOINT = (window.RPYP_CONFIG && window.RPYP_CONFIG.aiEndpoint) || 'api/ai';

  function aiKey(attemptId, mode, qn) { return 'jeepyq:ai:' + attemptId + ':' + mode + (qn ? ':' + qn : ''); }
  function aiCacheGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function aiCacheSet(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {
      // storage full: drop the oldest AI entries
      try {
        var keys = [];
        for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (kk && kk.indexOf('jeepyq:ai:') === 0) keys.push(kk); }
        keys.slice(0, 5).forEach(function (kk) { localStorage.removeItem(kk); });
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e2) { }
    }
  }

  function attemptDigestForAI(a) {
    var p = PAPER_BY_ID[a.paperId];
    var r = a.result || {};
    var qs = testQuestions(p).map(function (q) {
      var st = reviewStatus(q, a);
      var my = a.answers ? a.answers[q.id] : undefined;
      return {
        n: q.n, subject: subjectOf(p, q).name, type: q.type, status: st,
        my: (my === undefined || my === null || my === '') ? null : String(my),
        correct: String(q.answer),
        time_s: Math.round(((a.times && a.times[q.id]) || 0) / 1000)
      };
    });
    var subs = p.subjects.map(function (sub) {
      var ss = (r.subjects || {})[sub.key] || {};
      return {
        subject: sub.name, score: ss.score, max: ss.max, correct: ss.correct, incorrect: ss.incorrect,
        unattempted: ss.unattempted, attempted: ss.attempted,
        accuracy: +(ss.accuracy || 0).toFixed(1), time_s: Math.round((ss.timeMs || 0) / 1000)
      };
    });
    return {
      paper: identityFull(p),
      total: {
        score: r.score, max: r.maxMarks, correct: r.correct, incorrect: r.incorrect,
        unattempted: r.unattempted, attempted: r.attempted,
        accuracy: +(r.accuracy || 0).toFixed(1),
        attempt_percent: +((r.attemptPercent || 0)).toFixed(1),
        time_s: Math.round((r.timeSpentMs || 0) / 1000)
      },
      subjects: subs,
      questions: qs
    };
  }

  function aiCall(mode, data) {
    return fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: mode, data: data })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok || j.error) {
          var msg = j.message || j.error || ('HTTP ' + res.status);
          var err = new Error(msg);
          err.code = j.error || ('http_' + res.status);
          throw err;
        }
        return j.text || '';
      });
    });
  }

  function imgToB64(src) {
    return fetch(src).then(function (r) {
      if (!r.ok) throw new Error('image ' + src);
      return r.blob();
    }).then(function (b) {
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () { res({ mime: b.type || 'image/png', data: String(fr.result).split(',')[1] }); };
        fr.onerror = rej;
        fr.readAsDataURL(b);
      });
    });
  }

  function aiErrorHTML(e) {
    var msg = (e && e.message) || 'Unknown error';
    var hint = '';
    if (e && e.code === 'ai_not_configured') hint = 'Set GEMINI_API_KEY as a Worker secret in Cloudflare, then reload.';
    else if (e && (e.code === 'upstream_unreachable' || e.code === 'gemini_error')) hint = 'Gemini could not be reached. Your result is unaffected — try again later.';
    else if (String(msg).indexOf('Failed to fetch') >= 0 || String(msg).indexOf('NetworkError') >= 0) hint = 'The AI endpoint is not reachable. AI features need the site to be served by the Worker (they do not work from a local file).';
    return '<div class="imgfail" style="border-color:var(--amber);color:var(--amber);background:#fffbeb">' +
      esc(msg) + (hint ? '<br><span class="small">' + esc(hint) + '</span>' : '') + '</div>';
  }

  function runAI(mode, attemptId, btn, outEl, qn) {
    var a = state.attempts.filter(function (x) { return x.id === attemptId; })[0];
    if (!a) return;
    var key = aiKey(attemptId, mode, qn);
    var cached = aiCacheGet(key);
    if (cached && cached.text) { outEl.innerHTML = '<div class="ai-out">' + esc(cached.text) + '</div>'; return; }
    var oldLabel = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Thinking…'; }
    outEl.innerHTML = '<div class="small muted">Asking Gemini…</div>';

    var work;
    if (mode === 'question') {
      var p = PAPER_BY_ID[a.paperId];
      var q = testQuestions(p).filter(function (x) { return x.n === qn; })[0];
      var srcs = q.stem.map(function (im) { return imgSrc(im); })
        .concat((q.options || []).map(function (o) { return imgSrc(o.img); }));
      work = Promise.all(srcs.map(function (src) { return imgToB64(src).catch(function () { return null; }); }))
        .then(function (imgs) {
          return aiCall('question', {
            n: q.n, subject: subjectOf(p, q).name, answer: String(q.answer),
            images: imgs.filter(Boolean)
          });
        });
    } else if (mode === 'compare') {
      var same = state.attempts.filter(function (x) { return x.paperId === a.paperId; })
        .sort(function (x, y) { return x.submittedAt - y.submittedAt; })
        .map(function (x, i) { return { attempt: i + 1, submitted: new Date(x.submittedAt).toISOString(), digest: attemptDigestForAI(x) }; });
      work = aiCall('compare', same);
    } else {
      work = aiCall('analysis', attemptDigestForAI(a));
    }

    work.then(function (text) {
      aiCacheSet(key, { text: text, at: Date.now() });
      outEl.innerHTML = '<div class="ai-out">' + esc(text) + '</div>';
    }).catch(function (e) {
      outEl.innerHTML = aiErrorHTML(e);
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = oldLabel; }
    });
  }

  /* ---------------- export / import ---------------- */
  function exportData() {
    var payload = { app: 'jee-main-pyq', build: BUILD, exportedAt: new Date().toISOString(), attempts: state.attempts };
    var blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'jee-pyq-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(reader.result);
        if (!obj || !Array.isArray(obj.attempts)) throw new Error('Not a valid backup file');
        var existing = {};
        state.attempts.forEach(function (a) { existing[a.id] = true; });
        var added = 0;
        var chain = Promise.resolve();
        obj.attempts.forEach(function (a) {
          if (!a || !a.id || existing[a.id] || !PAPER_BY_ID[a.paperId]) return;
          chain = chain.then(function () { return dbPut('attempts', a); }).then(function () { state.attempts.push(a); added++; });
        });
        chain.then(function () {
          modal('Backup imported', '<p>' + added + ' attempt(s) added. Existing attempts were left untouched.</p>',
            [{ label: 'OK', cls: 'primary', act: function () { closeModal(); renderHistory(); } }]);
        });
      } catch (e) {
        modal('Import failed', '<p>' + esc(e.message) + '</p>', [{ label: 'OK', cls: 'primary', act: closeModal }]);
      }
    };
    reader.readAsText(file);
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'modal-bg') return;
    switch (act) {
      case 'take': {
        var attempted = attemptedIds();
        var pool = PAPERS.filter(function (p) { return !attempted[p.id]; });
        if (!pool.length) {
          modal('No fresh papers left', '<p>All ' + PAPERS.length + ' papers have been attempted. Open a paper from your history to reattempt it — the new attempt is stored separately.</p>',
            [{ label: 'History', cls: 'primary', act: function () { closeModal(); renderHistory(); } }, { label: 'Close', act: closeModal }]);
          return;
        }
        var pick = pool[Math.floor(Math.random() * pool.length)];
        renderBrief(pick, 'fresh');
        break;
      }
      case 'brief': renderBrief(PAPER_BY_ID[t.getAttribute('data-id')], 'fresh'); break;
      case 'start': startExam(t.getAttribute('data-id')); break;
      case 'reattempt': {
        var pid = t.getAttribute('data-id');
        var paper = PAPER_BY_ID[pid];
        modal('Reattempt this paper?', '<p>' + esc(identityFull(paper)) + '</p><p class="small muted">A new attempt will be stored separately. Your earlier attempt is kept unchanged.</p>',
          [{ label: 'Start reattempt', cls: 'primary', act: function () { closeModal(); startExam(pid); } }, { label: 'Cancel', act: closeModal }]);
        break;
      }
      case 'home': renderHome(); break;
      case 'history': renderHistory(); break;
      case 'library': renderLibrary(); break;
      case 'open-attempt': showResult(t.getAttribute('data-id')); break;
      case 'opt': answerOption(parseInt(t.getAttribute('data-n'), 10)); break;
      case 'clear': clearResponse(); break;
      case 'mark': markToggle(); break;
      case 'mark-next': markToggle(); saveAndNext(); break;
      case 'save-next': saveAndNext(); break;
      case 'prev': goTo(state.session.current - 1, { scroll: true }); break;
      case 'submit': confirmSubmit(false); break;
      case 'subject': {
        var i = parseInt(t.getAttribute('data-i'), 10);
        var sub = state.paper.subjects[i];
        var idx = state.questions.findIndex(function (q) { return q.n >= sub.from && q.n <= sub.to; });
        state.subjectTab = i;
        goTo(idx >= 0 ? idx : state.session.current, { scroll: true });
        break;
      }
      case 'goto-q': {
        var n = parseInt(t.getAttribute('data-n'), 10);
        var j = state.questions.findIndex(function (q) { return q.n === n; });
        if (j >= 0) { goTo(j, { scroll: true }); closePalette(); }
        break;
      }
      case 'reload': location.reload(); break;
      case 'zoom-in': setZoom(state.zoomIdx + 1); break;
      case 'zoom-out': setZoom(state.zoomIdx - 1); break;
      case 'zoom': openZoom(); break;
      case 'zoom-close': closeZoom(); break;
      case 'palette': {
        var pal = $('#palette');
        if (pal) pal.classList.add('open');
        break;
      }
      case 'palette-close': closePalette(); break;
      case 'filter': {
        state.reviewFilter = t.getAttribute('data-f');
        var at = currentReviewAttempt();
        if (at) renderReview(at);
        break;
      }
      case 'export': exportData(); break;
      case 'ai-analysis': runAI('analysis', t.getAttribute('data-id'), t, $('#aiOut')); break;
      case 'ai-compare': runAI('compare', t.getAttribute('data-id'), t, $('#aiOut')); break;
      case 'ai-q': {
        var qn = parseInt(t.getAttribute('data-q'), 10);
        var out = document.querySelector('.ai-q[data-q="' + qn + '"]');
        if (out) runAI('question', t.getAttribute('data-att'), t, out, qn);
        break;
      }
    }
  });
  function setZoom(i) {
    state.zoomUser = true;
    state.zoomIdx = Math.max(0, Math.min(ZOOM.length - 1, i));
    lsSet('meta', 'zoom', state.zoomIdx);
    scaleImages($('.qpanel'));
  }

  function openZoom() {
    var q = currentQ();
    if (!q) return;
    var body = q.stem.map(function (im) { return imgTag(q, im, 'Question ' + q.n, true); }).join('');
    if (q.type === 'mcq') {
      body += '<div class="hr"></div>' + q.options.map(function (op) {
        return '<div style="margin-bottom:14px">' + imgTag(q, op.img, 'Option ' + op.n, true) + '</div>';
      }).join('');
    }
    $('#zoomRoot').innerHTML = '<div class="zoom-back"><div class="zoom-head"><b>Question ' + q.n + ' · ' + esc(subjectOf(state.paper, q).name) + '</b>' +
      '<button class="btn small" data-act="zoom-close">Close</button></div>' +
      '<div class="zoom-body"><p class="zoom-note">Scroll sideways to read the full line.</p>' + body + '</div></div>';
    document.body.style.overflow = 'hidden';
  }
  function closeZoom() {
    $('#zoomRoot').innerHTML = '';
    document.body.style.overflow = '';
  }
  function closePalette() {
    var pal = $('#palette');
    if (pal) pal.classList.remove('open');
  }
  var lastAttemptId = null;
  function currentReviewAttempt() {
    return state.attempts.filter(function (x) { return x.id === lastAttemptId; })[0];
  }

  // keep track of the attempt being reviewed
  var _showResult = showResult;
  showResult = function (id) { lastAttemptId = id; _showResult(id); };

  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'numAns') return;
    var raw = e.target.value;
    var clean = raw.replace(/[^0-9.\-]/g, '');
    if (clean !== raw) {
      var pos = e.target.selectionStart - (raw.length - clean.length);
      e.target.value = clean;
      try { e.target.setSelectionRange(pos, pos); } catch (err) { }
    }
    var bad = (clean.split('-').length > 2) || (clean.split('.').length > 2) || (clean.indexOf('-') > 0);
    var hint = document.getElementById('numHint');
    if (hint) {
      hint.textContent = bad ? 'That does not look like a valid number.' : 'Numerical value question — digits, a decimal point and a minus sign are accepted.';
      hint.style.color = bad ? 'var(--red)' : '';
    }
    setNum(clean);
  });
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'importFile' && e.target.files && e.target.files[0]) {
      importData(e.target.files[0]);
      e.target.value = '';
    }
  });
  document.addEventListener('keydown', function (e) {
    if (state.view !== 'exam' || !state.session) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowRight') saveAndNext();
    if (e.key === 'ArrowLeft') goTo(state.session.current - 1, { scroll: true });
    if (/^[1-4]$/.test(e.key) && currentQ().type === 'mcq') answerOption(parseInt(e.key, 10));
  });
  window.addEventListener('beforeunload', function (e) {
    if (state.view === 'exam' && state.session) {
      saveSession();
      e.preventDefault();
      e.returnValue = 'Your test is still running. Leave and the timer keeps going.';
      return e.returnValue;
    }
  });

  window.addEventListener('popstate', function () {
    if (state.view !== 'exam' || !state.session) return;
    try { history.pushState({ exam: true }, ''); } catch (e) { }
    modal('Leave the test?', '<p>Your answers are saved and the timer keeps running, but you will return to the home screen.</p>' +
      '<p class="small muted">Use <b>Question palette</b> to move between questions. Submit from the test screen when you are done.</p>',
      [{ label: 'Stay in the test', cls: 'primary', act: closeModal },
       { label: 'Leave to home', cls: '', act: function () { closeModal(); state.session = null; dbDel('kv', 'session'); renderHome(); } }]);
  });

  var _rsz;
  window.addEventListener('resize', function () {
    clearTimeout(_rsz);
    _rsz = setTimeout(function () {
      if (state.view === 'exam') scaleImages($('.qpanel'));
      else if (state.view === 'result') scaleImages($('#reviewList'));
    }, 150);
  });

  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.className.indexOf('qimg') >= 0) {
      var sp = document.createElement('span');
      sp.className = 'imgfail';
      sp.textContent = 'This image could not load. If you deployed the site, re-upload the img folder (file: ' + t.getAttribute('src') + ').';
      if (t.parentNode) t.parentNode.replaceChild(sp, t);
    }
  }, true);

  window.addEventListener('error', function (e) {
    if (!document.querySelector('#app .hero') && !document.querySelector('#app .qpanel')) {
      showFatal(e.error || e.message);
    }
  });
  window.addEventListener('unhandledrejection', function (e) {
    if (!document.querySelector('#app .hero') && !document.querySelector('#app .qpanel')) {
      showFatal(e.reason || 'Unhandled error');
    }
  });

  try { boot(); } catch (e) { showFatal(e); }
})();
