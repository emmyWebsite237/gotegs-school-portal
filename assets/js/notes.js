// Go-Tegs Lesson Notes Runtime
// Links directly to protected standalone subject note pages (view-only, no downloads).

(function () {
  if (window.__gotegsNotesBooted) return;
  window.__gotegsNotesBooted = true;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function slugify(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
  }

  function sectionForClass(value) {
    return String(value || '').trim().toLowerCase().startsWith('jss') ? 'jss' : 'sss';
  }

  function classFolder(value) {
    const m = String(value || '').trim().toLowerCase().match(/(jss|sss|ss)\s*([1-3])/i);
    return m ? `${m[1].toLowerCase() === 'jss' ? 'jss' : 'sss'}${m[2]}` : slugify(value);
  }

  function termFolder(value) {
    const m = String(value || '').match(/(1|2|3)/);
    return m ? `term${m[1]}` : slugify(value);
  }

  function notePageUrl(className, term, subject) {
    return `/lesson-notes/${sectionForClass(className)}/${classFolder(className)}/${termFolder(term)}/${slugify(subject)}.html`;
  }

  let catalogPromise = null;
  function loadCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch('/assets/data/notes-catalog.json', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : { paths: [] }))
        .then(d => new Set(Array.isArray(d?.paths) ? d.paths : []))
        .catch(() => new Set());
    }
    return catalogPromise;
  }

  async function pageExists(url) {
    const catalog = await loadCatalog();
    if (catalog.size > 0) return catalog.has(url);
    try {
      const response = await fetch(url, { method: 'HEAD', credentials: 'same-origin', cache: 'no-store' });
      return response.ok;
    } catch (error) {
      console.warn('Could not check lesson-note page:', error);
      return false;
    }
  }

  function wirePublicNoteCells() {
    const cells = document.querySelectorAll('.note-file[data-subject]');
    if (!cells.length) return;

    cells.forEach(cell => {
      const className = cell.dataset.class || '';
      const term = cell.dataset.term || '';
      const subject = cell.dataset.subject || '';
      const targetUrl = notePageUrl(className, term, subject);

      cell.innerHTML = '<span class="note-checking">Checking…</span>';

      (async () => {
        const exists = await pageExists(targetUrl);
        if (exists) {
          cell.innerHTML = `
            <div class="note-actions-wrap">
              <a class="btn-note-view" href="${targetUrl}">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                <span>View Note</span>
              </a>
            </div>
          `;
        } else {
          cell.innerHTML = '<span class="note-pending">Not uploaded yet</span>';
        }
      })();
    });
  }

  function wireAdminNotesTable() {
    const rows = document.querySelectorAll('.admin-notes-table tr[data-subject]');
    if (!rows.length) return;

    rows.forEach(row => {
      const subject = row.dataset.subject || '';
      const className = row.dataset.class || '';
      const term = row.dataset.term || '';
      const targetUrl = notePageUrl(className, term, subject);
      const fileCell = row.querySelector('td:nth-child(2)');
      const actionCell = row.querySelector('td:nth-child(3)');
      const status = row.querySelector('.upload-status');

      if (fileCell) fileCell.innerHTML = `<code>${escapeHtml(targetUrl)}</code>`;
      if (actionCell) actionCell.innerHTML = `<a class="btn-note-view" href="${targetUrl}">View Note</a>`;
      if (status) status.textContent = 'Checking note page…';

      pageExists(targetUrl).then(exists => {
        if (status) {
          status.textContent = exists ? 'Available on site' : 'Not published yet';
          status.classList.toggle('saved', exists);
          status.classList.toggle('error', !exists);
        }
      });
    });
  }

  function init() {
    wirePublicNoteCells();
    wireAdminNotesTable();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
