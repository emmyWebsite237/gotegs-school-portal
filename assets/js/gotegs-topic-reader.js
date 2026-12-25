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
    const topicCardH3 = sec.querySelector('.note-topic-card h3');
    const headingEl = topicCardH3 || sec.querySelector('h2, h3, .note-week-title');
    let title = cleanText(headingEl ? headingEl.textContent : `Topic ${idx + 1}`);
    title = title.replace(/^TOPIC:\s*/i, '').trim();
    if (badge && title.toLowerCase().startsWith(badge.toLowerCase())) {
      title = title.slice(badge.length).replace(/^[\s:—–-]+/, '').trim() || badge;
    }
    return title || badge;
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
    const subjectTitle = cleanText(
      (docHeader && docHeader.querySelector('h1, h2') && docHeader.querySelector('h1, h2').textContent) ||
      document.title.replace(/\|.*$/, '')
    );

    const pathMatch = noteKey.match(/(jss|sss)\/(jss[1-3]|sss[1-3])\/(term[1-3])/i);
    const termLabel = pathMatch
      ? `${pathMatch[2].toUpperCase()} • ${pathMatch[3].replace(/term/i, 'Term ')}`
      : 'Approved Lesson Note';
    const backSubjectsHref = pathMatch
      ? `/lesson-notes/${pathMatch[1].toLowerCase()}/${pathMatch[2].toLowerCase()}/${pathMatch[3].toLowerCase()}.html`
      : '/student/lesson-notes/index.html';

    const topics = [];
    if (schemeCard) {
      topics.push({
        id: 'overview',
        badge: 'Overview',
        title: 'Scheme of Work & Term Syllabus',
        element: schemeCard,
        minutes: estimateMinutes(schemeCard),
      });
    }

    weekSections.forEach((sec, idx) => {
      const badgeEl = sec.querySelector('.note-week-badge');
      const badge = cleanText(badgeEl ? badgeEl.textContent : `Week ${idx + 1}`);
      const title = extractTopicTitle(sec, badge, idx);
      topics.push({
        id: `topic-${idx + 1}`,
        badge,
        title,
        element: sec,
        minutes: estimateMinutes(sec),
      });
    });

    const totalMinutes = topics.reduce((acc, t) => acc + t.minutes, 0);

    document.body.classList.add('gtr-active');

    const wrap = document.createElement('div');
    wrap.className = 'gtr-wrap';

    // -------- VIEW A: Topic Index Hub --------
    const hub = document.createElement('section');
    hub.className = 'gtr-hub';
    hub.setAttribute('aria-label', 'Subject Topic Hub');
    hub.innerHTML = `
      <div class="gtr-hub-hero">
        <div>
          <div>
            <a href="${backSubjectsHref}" class="gtr-hub-crumb">&larr; Back to Subject List</a>
            <span class="gtr-hub-kicker">${termLabel}</span>
          </div>
          <h1>${subjectTitle}</h1>
          <p>${topics.length} separated study topics (~${totalMinutes} min total). Open one topic at a time for focused reading without endless scrolling.</p>
        </div>
        <div class="gtr-hub-progress-box">
          <div class="gtr-hub-progress-top">
            <span>Progress</span>
            <span id="gtrHubPct">0%</span>
          </div>
          <div class="gtr-progress-track">
            <div class="gtr-progress-fill" id="gtrHubFill"></div>
          </div>
          <button type="button" class="gtr-resume-btn" id="gtrResumeBtn">Start Topic 1 &rarr;</button>
        </div>
      </div>
      <div class="gtr-hub-grid" id="gtrHubGrid"></div>
    `;

    // -------- VIEW B: Focused Single-Topic Reader --------
    const reader = document.createElement('div');
    reader.className = 'gtr-reader gtr-hidden';

    const sidebar = document.createElement('aside');
    sidebar.className = 'gtr-sidebar';
    sidebar.setAttribute('aria-label', 'Lesson Topics');
    sidebar.innerHTML = `
      <div class="gtr-sidebar-head">
        <strong>${subjectTitle}</strong>
        <button type="button" class="gtr-hub-return-btn" id="gtrBackHubSide">&larr; All Topics Hub</button>
      </div>
      <div class="gtr-progress-track" style="margin-bottom:0.85rem;">
        <div class="gtr-progress-fill" id="gtrSideFill"></div>
      </div>
      <nav class="gtr-topic-list" id="gtrTopicList"></nav>
    `;

    const mainCol = document.createElement('div');
    mainCol.className = 'gtr-main';

    const toolbar = document.createElement('div');
    toolbar.className = 'gtr-toolbar';
    toolbar.innerHTML = `
      <div class="gtr-toolbar-left">
        <button type="button" class="gtr-hub-return-btn" id="gtrBackHubTop">&larr; All Topics</button>
        <button type="button" class="gtr-mobile-toggle" id="gtrMobileToggle">Switch Topic</button>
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
    footerNav.className = 'gtr-footer-nav';
    footerNav.innerHTML = `
      <button type="button" class="gtr-nav-btn" id="gtrPrevBtn">&larr; Previous Topic</button>
      <button type="button" class="gtr-complete-btn" id="gtrDoneBtn">Mark Topic Read</button>
      <button type="button" class="gtr-nav-btn gtr-nav-btn--primary" id="gtrNextBtn">Next Topic &rarr;</button>
    `;

    const pageHost = noteDoc.closest('.note-page-shell') || noteDoc.parentNode;
    sheet.appendChild(noteDoc);
    sheet.appendChild(footerNav);
    mainCol.appendChild(toolbar);
    mainCol.appendChild(sheet);
    reader.appendChild(sidebar);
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
    const sideFill = sidebar.querySelector('#gtrSideFill');
    const listEl = sidebar.querySelector('#gtrTopicList');
    const curBadge = toolbar.querySelector('#gtrCurrentBadge');
    const readTime = toolbar.querySelector('#gtrReadTime');
    const prevBtn = footerNav.querySelector('#gtrPrevBtn');
    const nextBtn = footerNav.querySelector('#gtrNextBtn');
    const doneBtn = footerNav.querySelector('#gtrDoneBtn');
    const mobileToggle = toolbar.querySelector('#gtrMobileToggle');

    let activeIndex = -1;
    let fontScale = 1;

    function updateProgressUi() {
      const total = topics.length;
      const done = topics.filter(t => doneSet.has(t.id)).length;
      const pct = Math.round((done / total) * 100);
      hubPct.textContent = `${done}/${total} (${pct}%)`;
      hubFill.style.width = `${pct}%`;
      sideFill.style.width = `${pct}%`;

      const nextUnread = topics.findIndex(t => !doneSet.has(t.id));
      if (nextUnread === -1) {
        resumeBtn.textContent = 'Review from Start →';
      } else if (done === 0) {
        resumeBtn.textContent = 'Start Reading →';
      } else {
        resumeBtn.textContent = `Resume ${topics[nextUnread].badge} →`;
      }
    }

    function renderHub() {
      updateProgressUi();
      hubGrid.innerHTML = '';
      topics.forEach((t, idx) => {
        const isDone = doneSet.has(t.id);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'gtr-card' + (isDone ? ' is-done' : '');
        card.innerHTML = `
          <div>
            <div class="gtr-card-top">
              <span class="gtr-card-badge">${t.badge}</span>
              <span class="gtr-card-status">${isDone ? '✓ Completed' : 'Unread'}</span>
            </div>
            <h3>${t.title}</h3>
          </div>
          <div class="gtr-card-meta">
            <span>~${t.minutes} min read</span>
            <span class="gtr-card-open">Open topic &rarr;</span>
          </div>
        `;
        card.addEventListener('click', () => openTopic(idx));
        hubGrid.appendChild(card);
      });
    }

    function renderSidebar() {
      updateProgressUi();
      listEl.innerHTML = '';
      topics.forEach((t, idx) => {
        const isDone = doneSet.has(t.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gtr-topic-btn' + (idx === activeIndex ? ' is-active' : '') + (isDone ? ' is-done' : '');
        const num = isDone ? '✓' : (t.id === 'overview' ? '§' : String(idx));
        btn.innerHTML = `
          <span class="gtr-topic-num">${num}</span>
          <span class="gtr-topic-meta">
            <span class="gtr-topic-label">${t.badge}</span>
            <span class="gtr-topic-title">${t.title}</span>
          </span>
        `;
        btn.addEventListener('click', () => {
          openTopic(idx);
          sidebar.classList.remove('is-open');
        });
        listEl.appendChild(btn);
      });
    }

    function showHub() {
      activeIndex = -1;
      reader.classList.add('gtr-hidden');
      hub.classList.remove('gtr-hidden');
      if (history.replaceState) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      renderHub();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function openTopic(idx) {
      if (idx < 0 || idx >= topics.length) return;
      activeIndex = idx;
      const cur = topics[activeIndex];

      hub.classList.add('gtr-hidden');
      reader.classList.remove('gtr-hidden');

      if (docHeader) {
        docHeader.classList.toggle('gtr-hidden', cur.id !== 'overview');
      }
      topics.forEach((t, i) => {
        t.element.classList.toggle('gtr-hidden', i !== activeIndex);
      });

      curBadge.textContent = cur.badge;
      readTime.textContent = `~${cur.minutes} min read`;
      prevBtn.disabled = activeIndex === 0;
      nextBtn.disabled = activeIndex === topics.length - 1;
      nextBtn.textContent = activeIndex === topics.length - 1 ? 'End of Note' : 'Next Topic →';

      const isDone = doneSet.has(cur.id);
      doneBtn.classList.toggle('is-done', isDone);
      doneBtn.textContent = isDone ? '✓ Marked Read' : 'Mark Topic Read';

      if (history.replaceState) {
        history.replaceState(null, '', `#${cur.id}`);
      }
      renderSidebar();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    resumeBtn.addEventListener('click', () => {
      const nextUnread = topics.findIndex(t => !doneSet.has(t.id));
      openTopic(nextUnread >= 0 ? nextUnread : 0);
    });

    sidebar.querySelector('#gtrBackHubSide').addEventListener('click', showHub);
    toolbar.querySelector('#gtrBackHubTop').addEventListener('click', showHub);
    prevBtn.addEventListener('click', () => openTopic(activeIndex - 1));
    nextBtn.addEventListener('click', () => {
      if (activeIndex < topics.length - 1) openTopic(activeIndex + 1);
    });
    doneBtn.addEventListener('click', () => {
      const id = topics[activeIndex].id;
      if (doneSet.has(id)) doneSet.delete(id);
      else doneSet.add(id);
      saveProgress();
      openTopic(activeIndex);
    });
    mobileToggle.addEventListener('click', () => sidebar.classList.toggle('is-open'));

    toolbar.querySelector('#gtrFontDown').addEventListener('click', () => {
      fontScale = Math.max(0.88, +(fontScale - 0.08).toFixed(2));
      sheet.style.setProperty('--gtr-font-scale', fontScale);
    });
    toolbar.querySelector('#gtrFontUp').addEventListener('click', () => {
      fontScale = Math.min(1.28, +(fontScale + 0.08).toFixed(2));
      sheet.style.setProperty('--gtr-font-scale', fontScale);
    });

    document.addEventListener('keydown', (e) => {
      if (activeIndex < 0) return;
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && activeIndex < topics.length - 1) openTopic(activeIndex + 1);
      if (e.key === 'ArrowLeft' && activeIndex > 0) openTopic(activeIndex - 1);
      if (e.key === 'Escape') showHub();
    });

    const hash = location.hash.replace(/^#/, '');
    const initialIdx = hash ? topics.findIndex(t => t.id === hash) : -1;
    if (initialIdx >= 0) {
      openTopic(initialIdx);
    } else {
      showHub();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
