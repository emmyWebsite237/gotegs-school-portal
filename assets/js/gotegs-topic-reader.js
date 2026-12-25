// Go-Tegs Collegiate Single-Topic Reader
// Automatically separates every lesson note into focused one-topic-at-a-time study pages
// with reading time, completion tracking, keyboard arrows, and warm academic textbook styling.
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

  function boot() {
    const noteDoc = document.getElementById('noteDocument') || document.querySelector('.note-document');
    if (!noteDoc) return;

    const weekSections = Array.from(noteDoc.querySelectorAll('.note-week-section'));
    if (weekSections.length < 2) return; // Nothing to split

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

    const topics = [];
    if (schemeCard) {
      topics.push({
        id: 'overview',
        badge: 'Overview',
        title: 'Scheme of Work',
        element: schemeCard,
        minutes: estimateMinutes(schemeCard),
      });
    }

    weekSections.forEach((sec, idx) => {
      const badgeEl = sec.querySelector('.note-week-badge');
      const headingEl = sec.querySelector('h2, h3, .note-week-title');
      const badge = cleanText(badgeEl ? badgeEl.textContent : `Topic ${idx + 1}`);
      let title = cleanText(headingEl ? headingEl.textContent : `Topic ${idx + 1}`);
      if (badge && title.toLowerCase().startsWith(badge.toLowerCase())) {
        title = title.slice(badge.length).replace(/^[\s:—–-]+/, '').trim() || badge;
      }
      topics.push({
        id: `topic-${idx + 1}`,
        badge,
        title,
        element: sec,
        minutes: estimateMinutes(sec),
      });
    });

    document.body.classList.add('gtr-active');

    const shell = document.createElement('div');
    shell.className = 'gtr-shell';

    const sidebar = document.createElement('aside');
    sidebar.className = 'gtr-sidebar';
    sidebar.setAttribute('aria-label', 'Lesson Topics');
    sidebar.innerHTML = `
      <div class="gtr-sidebar-brand">
        <strong>${subjectTitle}</strong>
      </div>
      <div class="gtr-progress-wrap">
        <div class="gtr-progress-label">
          <span>Study Progress</span>
          <span id="gtrProgressText">0%</span>
        </div>
        <div class="gtr-progress-track">
          <div class="gtr-progress-fill" id="gtrProgressFill"></div>
        </div>
      </div>
      <nav class="gtr-topic-list" id="gtrTopicList"></nav>
    `;

    const mainCol = document.createElement('div');
    mainCol.className = 'gtr-main';

    const headerBar = document.createElement('div');
    headerBar.className = 'gtr-header-bar';
    headerBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
        <a href="/student/lesson-notes/index.html" class="gtr-back-link">&larr; All Subjects</a>
        <button type="button" class="gtr-mobile-toggle" id="gtrMobileToggle">Topics (${topics.length})</button>
      </div>
      <div class="gtr-reader-meta">
        <span class="gtr-pill" id="gtrCurrentBadge">${topics[0].badge}</span>
        <span id="gtrReadTime">~${topics[0].minutes} min read</span>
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

    // Mount reader replacing original full-scroll container
    const pageHost = noteDoc.closest('.note-page-shell') || noteDoc.parentNode;
    sheet.appendChild(noteDoc);
    sheet.appendChild(footerNav);
    mainCol.appendChild(headerBar);
    mainCol.appendChild(sheet);
    shell.appendChild(sidebar);
    shell.appendChild(mainCol);

    if (pageHost && pageHost.classList && pageHost.classList.contains('note-page-shell')) {
      pageHost.replaceWith(shell);
    } else if (sheet.parentNode !== mainCol) {
      document.body.appendChild(shell);
    } else {
      const footerPlaceholder = document.getElementById('footer-placeholder');
      if (footerPlaceholder) {
        footerPlaceholder.parentNode.insertBefore(shell, footerPlaceholder);
      } else {
        document.body.appendChild(shell);
      }
    }

    const listEl = sidebar.querySelector('#gtrTopicList');
    const progText = sidebar.querySelector('#gtrProgressText');
    const progFill = sidebar.querySelector('#gtrProgressFill');
    const curBadge = headerBar.querySelector('#gtrCurrentBadge');
    const readTime = headerBar.querySelector('#gtrReadTime');
    const prevBtn = footerNav.querySelector('#gtrPrevBtn');
    const nextBtn = footerNav.querySelector('#gtrNextBtn');
    const doneBtn = footerNav.querySelector('#gtrDoneBtn');
    const mobileToggle = headerBar.querySelector('#gtrMobileToggle');

    let activeIndex = 0;

    function checkHash() {
      const hash = location.hash.replace(/^#/, '');
      if (!hash) return;
      const idx = topics.findIndex(t => t.id === hash);
      if (idx >= 0) activeIndex = idx;
    }

    function renderSidebar() {
      const total = topics.length;
      const completed = topics.filter(t => doneSet.has(t.id)).length;
      const pct = Math.round((completed / total) * 100);
      progText.textContent = `${completed}/${total} (${pct}%)`;
      progFill.style.width = `${pct}%`;

      listEl.innerHTML = '';
      topics.forEach((t, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gtr-topic-btn' + (idx === activeIndex ? ' is-active' : '') + (doneSet.has(t.id) ? ' is-done' : '');
        const numText = doneSet.has(t.id) ? '✓' : (t.id === 'overview' ? '§' : String(idx));
        btn.innerHTML = `
          <span class="gtr-topic-num">${numText}</span>
          <span class="gtr-topic-meta">
            <span class="gtr-topic-label">${t.badge}</span>
            <span class="gtr-topic-title">${t.title}</span>
          </span>
        `;
        btn.addEventListener('click', () => {
          goTo(idx);
          sidebar.classList.remove('is-open');
        });
        listEl.appendChild(btn);
      });
    }

    function goTo(index) {
      if (index < 0 || index >= topics.length) return;
      activeIndex = index;
      const cur = topics[activeIndex];

      if (docHeader) {
        docHeader.classList.toggle('gtr-hidden', cur.id !== 'overview');
      }
      topics.forEach((t, idx) => {
        t.element.classList.toggle('gtr-hidden', idx !== activeIndex);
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

    prevBtn.addEventListener('click', () => goTo(activeIndex - 1));
    nextBtn.addEventListener('click', () => goTo(activeIndex + 1));
    doneBtn.addEventListener('click', () => {
      const id = topics[activeIndex].id;
      if (doneSet.has(id)) doneSet.delete(id);
      else doneSet.add(id);
      saveProgress();
      goTo(activeIndex);
    });
    mobileToggle.addEventListener('click', () => {
      sidebar.classList.toggle('is-open');
    });

    document.addEventListener('keydown', (e) => {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && activeIndex < topics.length - 1) goTo(activeIndex + 1);
      if (e.key === 'ArrowLeft' && activeIndex > 0) goTo(activeIndex - 1);
    });

    checkHash();
    goTo(activeIndex);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
