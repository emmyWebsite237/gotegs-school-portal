// Go-Tegs Collegiate Topic Hub & Single-Topic Reader
// Two-stage experience inspired by topic-by-topic mastery, styled in Go-Tegs's
// distinct warm-paper, forest-green & Newsreader editorial textbook template.
(function () {
  if (window.__gotegsTopicReaderInit) return;
  window.__gotegsTopicReaderInit = true;

  function estimateMinutes(el) {
    const words = (el.innerText || el.textContent || '').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 190));
  }

  function cleanText(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function extractTopicTitle(sec, badge, idx) {
    const topicCardHeading = sec.querySelector('.note-topic-card h2, .note-topic-card h3');
    const headingEl = topicCardHeading || sec.querySelector('h2, h3, .note-week-title');
    let title = cleanText(headingEl ? headingEl.textContent : `Week ${idx + 1}`);
    title = title.replace(/^TOPIC:\s*/i, '').trim();
    if (badge && title.toLowerCase().startsWith(badge.toLowerCase())) {
      title = title.slice(badge.length).replace(/^[\s:—–-]+/, '').trim() || badge;
    }
    return title || badge;
  }

  function toShortWk(badge, idx) {
    const m = String(badge || '').match(/(\d+)/);
    if (m) return `Wk${m[1]}`;
    const wordMap = {
      one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
      seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    };
    const wm = String(badge || '').toLowerCase().match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/);
    if (wm) return `Wk${wordMap[wm[1]]}`;
    return `Wk${idx + 1}`;
  }

  function boot() {
    const noteDoc = document.getElementById('noteDocument') || document.querySelector('.note-document');
    if (!noteDoc) return;

    const weekSections = Array.from(noteDoc.querySelectorAll('.note-week-section'));
    if (weekSections.length < 2) return;

    const scriptTag = document.querySelector('script[data-note-key]');
    const noteKey = (scriptTag && scriptTag.getAttribute('data-note-key')) || location.pathname;
    const progressStoreKey = 'gotegs_topic_progress::' + noteKey;

    let doneSet = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(progressStoreKey) || '[]');
      if (Array.isArray(saved)) doneSet = new Set(saved);
    } catch {}

    function saveProgress() {
      try {
        localStorage.setItem(progressStoreKey, JSON.stringify(Array.from(doneSet)));
      } catch {}
    }

    const schemeCard = noteDoc.querySelector('.note-scheme-card');
    const docHeader = noteDoc.querySelector('.note-doc-header');
    const heroH1 = document.querySelector('.note-card-hero h1');
    const subjectTitle = cleanText(
      (heroH1 && heroH1.textContent) ||
      (docHeader && docHeader.querySelector('h1, h2') && docHeader.querySelector('h1, h2').textContent) ||
      document.title.replace(/[—|].*$/, '')
    );

    const pathMatch = noteKey.match(/(jss|sss)\/(jss[1-3]|sss[1-3])\/(term[1-3])/i);
    const termLabel = pathMatch
      ? `${pathMatch[2].toUpperCase()} • ${pathMatch[3].replace(/term/i, 'Term ')}`
      : 'Approved Lesson Note';
    const backSubjectsHref = pathMatch
      ? `/lesson-notes/${pathMatch[1].toLowerCase()}/${pathMatch[2].toLowerCase()}/${pathMatch[3].toLowerCase()}.html`
      : '/student/lesson-notes/index.html';

    // Build ONLY Week topics (Scheme of Work sits directly on the selection Hub page!)
    const topics = weekSections.map((sec, idx) => {
      const badgeEl = sec.querySelector('.note-week-badge');
      const rawBadge = cleanText(badgeEl ? badgeEl.textContent : `Week ${idx + 1}`);
      const shortWk = toShortWk(rawBadge, idx);
      const title = extractTopicTitle(sec, rawBadge, idx);
      return {
        id: `wk${idx + 1}`,
        badge: shortWk,
        fullBadge: rawBadge,
        title,
        element: sec,
        minutes: estimateMinutes(sec),
      };
    });

    const totalMinutes = topics.reduce((acc, t) => acc + t.minutes, 0);

    document.body.classList.add('gtr-active');

    const wrap = document.createElement('div');
    wrap.className = 'gtr-wrap';

    // -------- VIEW A: Scheme of Work + Wk1/Wk2 Button Hub --------
    const hub = document.createElement('section');
    hub.className = 'gtr-hub';
    hub.setAttribute('aria-label', 'Scheme of Work and Week Selector');
    hub.innerHTML = `
      <div class="gtr-hub-hero">
        <div>
          <div>
            <a href="${backSubjectsHref}" class="gtr-hub-crumb">&larr; Back to Subject List</a>
            <span class="gtr-hub-kicker">${termLabel}</span>
          </div>
          <h1>${subjectTitle}</h1>
          <p>${topics.length} weekly topics (~${totalMinutes} min total). Review the Scheme of Work below, then tap any <strong>Wk</strong> button to open just that topic for studying and writing.</p>
        </div>
        <div class="gtr-hub-progress-box">
          <div class="gtr-hub-progress-top">
            <span>Progress</span>
            <span id="gtrHubPct">0%</span>
          </div>
          <div class="gtr-progress-track">
            <div class="gtr-progress-fill" id="gtrHubFill"></div>
          </div>
          <button type="button" class="gtr-resume-btn" id="gtrResumeBtn">Open Wk1 &rarr;</button>
        </div>
      </div>
      <div class="gtr-hub-scheme" id="gtrHubScheme"></div>
      <div class="gtr-wk-section-head">
        <h2>Select a Week Topic</h2>
        <span>Tap a week button below to open that single note. To switch weeks, return to this page.</span>
      </div>
      <div class="gtr-wk-grid" id="gtrHubGrid"></div>
    `;

    // Move the Scheme of Work directly onto the Hub page (first thing below hero!)
    const hubSchemeHost = hub.querySelector('#gtrHubScheme');
    if (schemeCard) {
      hubSchemeHost.appendChild(schemeCard);
    } else {
      hubSchemeHost.classList.add('gtr-hidden');
    }

    // -------- VIEW B: Focused Single-Week Topic Page (No Sidebar, No Prev/Next!) --------
    const reader = document.createElement('div');
    reader.className = 'gtr-reader gtr-reader--single gtr-hidden';

    const mainCol = document.createElement('div');
    mainCol.className = 'gtr-main';

    const toolbar = document.createElement('div');
    toolbar.className = 'gtr-toolbar';
    toolbar.innerHTML = `
      <div class="gtr-toolbar-left">
        <button type="button" class="gtr-hub-return-btn" id="gtrBackHubTop">&larr; Back to Weeks &amp; Scheme</button>
      </div>
      <div class="gtr-toolbar-right">
        <span class="gtr-pill" id="gtrCurrentBadge"></span>
        <span class="gtr-read-time" id="gtrReadTime"></span>
        <button type="button" class="gtr-font-btn" id="gtrFontDown" title="Smaller text">A&minus;</button>
        <button type="button" class="gtr-font-btn" id="gtrFontUp" title="Larger text">A+</button>
      </div>
    `;

    const sheet = document.createElement('article');
    sheet.className = 'gtr-sheet';

    const footerNav = document.createElement('div');
    footerNav.className = 'gtr-footer-nav gtr-footer-nav--single';
    footerNav.innerHTML = `
      <button type="button" class="gtr-nav-btn" id="gtrBackHubBottom">&larr; Back to Week Selection</button>
      <button type="button" class="gtr-complete-btn" id="gtrDoneBtn">Mark Topic Read</button>
    `;

    if (docHeader) docHeader.classList.add('gtr-hidden');
    const pageHost = noteDoc.closest('.note-page-shell') || noteDoc.parentNode;
    sheet.appendChild(noteDoc);
    sheet.appendChild(footerNav);
    mainCol.appendChild(toolbar);
    mainCol.appendChild(sheet);
    reader.appendChild(mainCol);

    wrap.appendChild(hub);
    wrap.appendChild(reader);

    if (pageHost && pageHost.classList && pageHost.classList.contains('note-page-shell')) {
      pageHost.replaceWith(wrap);
    } else {
      const footerPlaceholder = document.getElementById('footer-placeholder');
      if (footerPlaceholder) {
        footerPlaceholder.parentNode.insertBefore(wrap, footerPlaceholder);
      } else {
        document.body.appendChild(wrap);
      }
    }

    const hubGrid = hub.querySelector('#gtrHubGrid');
    const hubPct = hub.querySelector('#gtrHubPct');
    const hubFill = hub.querySelector('#gtrHubFill');
    const resumeBtn = hub.querySelector('#gtrResumeBtn');
    const curBadge = toolbar.querySelector('#gtrCurrentBadge');
    const readTime = toolbar.querySelector('#gtrReadTime');
    const doneBtn = footerNav.querySelector('#gtrDoneBtn');

    let activeIndex = -1;
    let fontScale = 1;

    function updateProgressUi() {
      const total = topics.length;
      const done = topics.filter(t => doneSet.has(t.id)).length;
      const pct = total ? Math.round((done / total) * 100) : 0;
      hubPct.textContent = `${done}/${total} (${pct}%)`;
      hubFill.style.width = `${pct}%`;

      const nextUnread = topics.findIndex(t => !doneSet.has(t.id));
      if (nextUnread === -1) {
        resumeBtn.textContent = 'Review Wk1 →';
      } else if (done === 0) {
        resumeBtn.textContent = `Open ${topics[0].badge} →`;
      } else {
        resumeBtn.textContent = `Resume ${topics[nextUnread].badge} →`;
      }
    }

    function renderHub() {
      updateProgressUi();
      hubGrid.innerHTML = '';
      topics.forEach((t, idx) => {
        const isDone = doneSet.has(t.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gtr-wk-btn' + (isDone ? ' is-done' : '');
        btn.innerHTML = `
          <span class="gtr-wk-pill">${t.badge}</span>
          <span class="gtr-wk-body">
            <span class="gtr-wk-title">${t.title}</span>
            <span class="gtr-wk-meta">~${t.minutes} min read${isDone ? ' &bull; &#10003; Read' : ''}</span>
          </span>
          <span class="gtr-wk-arrow" aria-hidden="true">${isDone ? '&#10003;' : '&rarr;'}</span>
        `;
        btn.addEventListener('click', () => openTopic(idx, true));
        hubGrid.appendChild(btn);
      });
    }

    function showHub(pushHist) {
      activeIndex = -1;
      reader.classList.add('gtr-hidden');
      hub.classList.remove('gtr-hidden');
      if (pushHist && history.pushState) {
        history.pushState({ view: 'hub' }, '', location.pathname + location.search);
      } else if (history.replaceState && location.hash) {
        history.replaceState({ view: 'hub' }, '', location.pathname + location.search);
      }
      renderHub();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function openTopic(idx, pushHist) {
      if (idx < 0 || idx >= topics.length) return;
      activeIndex = idx;
      const cur = topics[activeIndex];

      hub.classList.add('gtr-hidden');
      reader.classList.remove('gtr-hidden');

      topics.forEach((t, i) => {
        t.element.classList.toggle('gtr-hidden', i !== activeIndex);
      });

      curBadge.textContent = `${cur.badge} • ${cur.fullBadge}`;
      readTime.textContent = `~${cur.minutes} min read`;

      const isDone = doneSet.has(cur.id);
      doneBtn.classList.toggle('is-done', isDone);
      doneBtn.textContent = isDone ? '✓ Marked Read' : `Mark ${cur.badge} Read`;

      if (pushHist && history.pushState) {
        history.pushState({ view: 'topic', id: cur.id }, '', `#${cur.id}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    resumeBtn.addEventListener('click', () => {
      const nextUnread = topics.findIndex(t => !doneSet.has(t.id));
      openTopic(nextUnread >= 0 ? nextUnread : 0, true);
    });

    toolbar.querySelector('#gtrBackHubTop').addEventListener('click', () => showHub(true));
    footerNav.querySelector('#gtrBackHubBottom').addEventListener('click', () => showHub(true));
    doneBtn.addEventListener('click', () => {
      const cur = topics[activeIndex];
      if (!cur) return;
      if (doneSet.has(cur.id)) doneSet.delete(cur.id);
      else doneSet.add(cur.id);
      saveProgress();
      const isDone = doneSet.has(cur.id);
      doneBtn.classList.toggle('is-done', isDone);
      doneBtn.textContent = isDone ? '✓ Marked Read' : `Mark ${cur.badge} Read`;
      updateProgressUi();
    });

    toolbar.querySelector('#gtrFontDown').addEventListener('click', () => {
      fontScale = Math.max(0.88, +(fontScale - 0.08).toFixed(2));
      sheet.style.setProperty('--gtr-font-scale', fontScale);
    });
    toolbar.querySelector('#gtrFontUp').addEventListener('click', () => {
      fontScale = Math.min(1.28, +(fontScale + 0.08).toFixed(2));
      sheet.style.setProperty('--gtr-font-scale', fontScale);
    });

    window.addEventListener('popstate', () => {
      const h = location.hash.replace(/^#/, '');
      const idx = h ? topics.findIndex(t => t.id === h) : -1;
      if (idx >= 0) openTopic(idx, false);
      else showHub(false);
    });

    document.addEventListener('keydown', (e) => {
      if (activeIndex < 0) return;
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === 'Escape') showHub(true);
    });

    const hash = location.hash.replace(/^#/, '');
    const initialIdx = hash ? topics.findIndex(t => t.id === hash || hash === `topic-${topics.indexOf(t) + 1}`) : -1;
    if (initialIdx >= 0) {
      openTopic(initialIdx, false);
    } else {
      showHub(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
