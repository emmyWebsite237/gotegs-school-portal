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

  // Disable image dragging on all elements & enable fast side-drag scrolling + horizontal table drag
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('img').forEach(img => {
      img.setAttribute('draggable', 'false');
    });

    // Horizontal drag-scroll on wide tables (especially Scheme of Work)
    document.querySelectorAll('.note-table-scroll').forEach(box => {
      let dragging = false, startX = 0, startLeft = 0;
      box.addEventListener('pointerdown', e => {
        if (e.button && e.button !== 0) return;
        dragging = true;
        startX = e.clientX;
        startLeft = box.scrollLeft;
        box.classList.add('is-dragging');
      });
      window.addEventListener('pointermove', e => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        box.scrollLeft = startLeft - dx;
      });
      const stop = () => {
        if (!dragging) return;
        dragging = false;
        box.classList.remove('is-dragging');
      };
      window.addEventListener('pointerup', stop);
      window.addEventListener('pointercancel', stop);
    });

    // Right-edge side drag rail for fast page scrolling
    if (document.getElementById('noteDocument')) {
      const scroller = document.createElement('div');
      scroller.className = 'note-side-scroller';
      scroller.setAttribute('aria-label', 'Fast scroll bar');
      scroller.innerHTML = '<div class="note-side-track"><div class="note-side-thumb"><span class="note-side-pill" id="noteSidePill">Top</span></div></div>';
      document.body.appendChild(scroller);

      const track = scroller.querySelector('.note-side-track');
      const thumb = scroller.querySelector('.note-side-thumb');
      const pill = scroller.querySelector('#noteSidePill');
      const sections = Array.from(document.querySelectorAll('.note-week-section'));

      function currentLabel() {
        const y = window.scrollY + window.innerHeight * 0.25;
        let label = 'Top / Scheme';
        for (const sec of sections) {
          if (sec.offsetTop <= y) {
            const badge = sec.querySelector('.note-week-badge');
            if (badge) label = badge.textContent.trim();
          }
        }
        return label;
      }

      function syncThumb() {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll < 300) {
          scroller.classList.remove('is-visible');
          return;
        }
        scroller.classList.add('is-visible');
        const trackH = track.clientHeight || 1;
        const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        const thumbH = Math.max(44, Math.min(86, trackH * 0.14));
        thumb.style.height = thumbH + 'px';
        thumb.style.top = (ratio * (trackH - thumbH)) + 'px';
        pill.textContent = currentLabel();
      }

      function scrollToClientY(clientY) {
        const rect = track.getBoundingClientRect();
        const thumbH = thumb.offsetHeight || 48;
        const usable = Math.max(1, rect.height - thumbH);
        const rel = Math.min(usable, Math.max(0, clientY - rect.top - thumbH / 2));
        const ratio = rel / usable;
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: ratio * maxScroll, behavior: 'auto' });
        pill.textContent = currentLabel();
      }

      let sideDragging = false;
      scroller.addEventListener('pointerdown', e => {
        e.preventDefault();
        sideDragging = true;
        scroller.classList.add('is-dragging');
        if (scroller.setPointerCapture) {
          try { scroller.setPointerCapture(e.pointerId); } catch {}
        }
        scrollToClientY(e.clientY);
      });
      scroller.addEventListener('pointermove', e => {
        if (!sideDragging) return;
        scrollToClientY(e.clientY);
      });
      const stopSide = () => {
        if (!sideDragging) return;
        sideDragging = false;
        scroller.classList.remove('is-dragging');
      };
      scroller.addEventListener('pointerup', stopSide);
      scroller.addEventListener('pointercancel', stopSide);
      window.addEventListener('scroll', syncThumb, { passive: true });
      window.addEventListener('resize', syncThumb, { passive: true });
      syncThumb();
    }
  });
})();
