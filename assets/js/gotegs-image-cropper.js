// Go-Tegs Square/Circular Profile Picture Cropper Modal (inspired by simpleUNIBEN)
// Zero-dependency drag, zoom, rotate, and 400x400 JPEG canvas export.
(function () {
  function openCropper(imageSrc, onCrop, onCancel) {
    let scale = 1;
    let rotation = 0;
    let offset = { x: 0, y: 0 };
    let dragging = false;
    let dragStart = { x: 0, y: 0 };

    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.78);display:flex;align-items:center;justify-content:center;padding:1rem;backdrop-filter:blur(4px);';
    overlay.innerHTML = `
      <div style="background:#ffffff;border:1px solid #e2ddd2;border-radius:20px;max-width:380px;width:100%;padding:1.35rem;box-shadow:0 24px 60px rgba(0,0,0,0.35);font-family:'Inter',system-ui,sans-serif;color:#17202a;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ece8de;padding-bottom:0.75rem;margin-bottom:0.85rem;">
          <strong style="font-size:0.98rem;color:#14532d;">Adjust Profile Picture</strong>
          <button type="button" data-role="cancel" style="border:0;background:#f1f5f9;width:30px;height:30px;border-radius:8px;font-size:1.15rem;cursor:pointer;color:#475569;">&times;</button>
        </div>
        <p style="font-size:0.78rem;color:#52606d;text-align:center;margin:0 0 0.85rem;">Drag to position, zoom in or rotate to center your face inside the frame.</p>
        <div data-role="stage" style="position:relative;width:240px;height:240px;margin:0 auto 1rem;border-radius:50%;overflow:hidden;border:3px solid #14532d;background:#0f172a;cursor:grab;touch-action:none;user-select:none;">
          <img data-role="img" src="${imageSrc}" alt="Preview" draggable="false" style="position:absolute;top:50%;left:50%;max-width:none;transform:translate(-50%,-50%);pointer-events:none;" />
        </div>
        <div style="display:flex;align-items:center;gap:0.65rem;margin-bottom:0.9rem;">
          <span style="font-size:0.75rem;font-weight:700;color:#52606d;">Zoom</span>
          <input data-role="zoom" type="range" min="1" max="3" step="0.02" value="1" style="flex:1;accent-color:#14532d;" />
          <button type="button" data-role="rotate" style="border:1px solid #d5d0c5;background:#faf8f4;color:#17202a;border-radius:8px;padding:0.35rem 0.65rem;font-size:0.75rem;font-weight:700;cursor:pointer;">Rotate 90&deg;</button>
        </div>
        <div style="display:flex;gap:0.65rem;">
          <button type="button" data-role="cancel" style="flex:1;padding:0.68rem;border-radius:10px;border:1px solid #d5d0c5;background:#f8fafc;color:#475569;font-weight:700;font-size:0.86rem;cursor:pointer;">Cancel</button>
          <button type="button" data-role="apply" style="flex:1;padding:0.68rem;border-radius:10px;border:0;background:#14532d;color:#ffffff;font-weight:700;font-size:0.86rem;cursor:pointer;">Use Photo</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const stage = overlay.querySelector('[data-role="stage"]');
    const img = overlay.querySelector('[data-role="img"]');
    const zoomInput = overlay.querySelector('[data-role="zoom"]');
    const rotateBtn = overlay.querySelector('[data-role="rotate"]');
    const applyBtn = overlay.querySelector('[data-role="apply"]');
    const cancelBtns = overlay.querySelectorAll('[data-role="cancel"]');

    const stageSize = 240;

    function fitBase() {
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      const aspect = natW / natH;
      if (aspect > 1) {
        img.style.height = `${stageSize}px`;
        img.style.width = `${stageSize * aspect}px`;
      } else {
        img.style.width = `${stageSize}px`;
        img.style.height = `${stageSize / aspect}px`;
      }
      paint();
    }

    function paint() {
      img.style.transform = `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation}deg) scale(${scale})`;
    }

    if (img.complete) fitBase();
    else img.addEventListener('load', fitBase);

    const startDrag = (x, y) => {
      dragging = true;
      stage.style.cursor = 'grabbing';
      dragStart = { x: x - offset.x, y: y - offset.y };
    };
    const moveDrag = (x, y) => {
      if (!dragging) return;
      offset = { x: x - dragStart.x, y: y - dragStart.y };
      paint();
    };
    const endDrag = () => {
      dragging = false;
      stage.style.cursor = 'grab';
    };

    stage.addEventListener('mousedown', e => startDrag(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => moveDrag(e.clientX, e.clientY));
    window.addEventListener('mouseup', endDrag);
    stage.addEventListener('touchstart', e => {
      if (e.touches.length === 1) startDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (e.touches.length === 1) moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchend', endDrag);

    zoomInput.addEventListener('input', () => {
      scale = parseFloat(zoomInput.value) || 1;
      paint();
    });

    rotateBtn.addEventListener('click', () => {
      rotation = (rotation + 90) % 360;
      paint();
    });

    function cleanup() {
      window.removeEventListener('mousemove', moveDrag);
      window.removeEventListener('mouseup', endDrag);
      overlay.remove();
    }

    cancelBtns.forEach(b => b.addEventListener('click', () => {
      cleanup();
      if (onCancel) onCancel();
    }));

    applyBtn.addEventListener('click', () => {
      const outSize = 400;
      const ratio = outSize / stageSize;
      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outSize, outSize);
      ctx.save();
      ctx.translate(outSize / 2 + offset.x * ratio, outSize / 2 + offset.y * ratio);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(scale, scale);

      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      const aspect = natW / natH;
      let drawW = outSize;
      let drawH = outSize;
      if (aspect > 1) drawW = outSize * aspect;
      else drawH = outSize / aspect;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      cleanup();
      if (onCrop) onCrop(dataUrl);
    });
  }

  window.GoTegsImageCropper = { open: openCropper };
})();
