// Go-Tegs Lesson Note Content Protection Runtime
// Blocks copying, right-click saving, dragging, printing/Save-as-PDF, and save shortcuts.

(function () {
  if (window.__gotegsNoteProtectLoaded) return;
  window.__gotegsNoteProtectLoaded = true;

  let toastTimer = null;

  function showProtectToast(message) {
    let toast = document.getElementById('noteProtectToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'noteProtectToast';
      toast.className = 'note-protect-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message || 'Copying and downloading are disabled on lesson notes.';
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
  }

  function blockEvent(e, msg) {
    e.preventDefault();
    e.stopPropagation();
    try {
      const sel = window.getSelection ? window.getSelection() : null;
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    } catch {}
    if (msg) showProtectToast(msg);
    return false;
  }

  document.addEventListener('contextmenu', e => blockEvent(e, 'Right-click is disabled on lesson notes.'), true);
  document.addEventListener('copy', e => blockEvent(e, 'Copying lesson notes is disabled.'), true);
  document.addEventListener('cut', e => blockEvent(e, 'Copying lesson notes is disabled.'), true);
  document.addEventListener('selectstart', e => {
    if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
    e.preventDefault();
    return false;
  }, true);
  document.addEventListener('dragstart', e => blockEvent(e), true);

  document.addEventListener('keydown', e => {
    const key = String(e.key || '').toLowerCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;

    if (e.key === 'F12') {
      return blockEvent(e, 'Developer tools shortcut is disabled on this page.');
    }
    if (ctrlOrMeta && ['s', 'p', 'c', 'x', 'a', 'u'].includes(key)) {
      const msg = key === 'p' || key === 's'
        ? 'Downloading and printing lesson notes are disabled.'
        : 'Copying lesson notes is disabled.';
      return blockEvent(e, msg);
    }
    if (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 's'].includes(key)) {
      return blockEvent(e, 'This shortcut is disabled on lesson notes.');
    }
  }, true);

  window.addEventListener('beforeprint', () => {
    const doc = document.querySelector('.note-card');
    if (doc) doc.style.visibility = 'hidden';
  });

  window.addEventListener('afterprint', () => {
    const doc = document.querySelector('.note-card');
    if (doc) doc.style.visibility = '';
  });

  // Disable image dragging on all elements
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('img').forEach(img => {
      img.setAttribute('draggable', 'false');
    });
  });
})();
