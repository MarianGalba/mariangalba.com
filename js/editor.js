// Layout editor. Only loaded when the site runs on your Mac through "Edit website.command".
// Visitors to the real website never download this file.
(function () {
  const G = window.Gallery;
  const canvas = G.canvas;
  const UNITS = 1000; // canvas width in layout units
  const GRID = 5; // snap step in units (hold Shift to move freely)
  let selectedId = null;
  let dirty = false;

  // ---------- Styles for the editor only ----------
  const css = document.createElement('style');
  css.textContent = `
    .ed-bar{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;display:flex;align-items:center;gap:6px;
      padding:8px;background:#161616;color:#fff;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.25);font:500 13px Poppins,system-ui,sans-serif;white-space:nowrap}
    .ed-bar button{font:inherit;color:#fff;background:#2a2a2a;border:0;border-radius:9px;padding:8px 12px;cursor:pointer}
    .ed-bar button:hover{background:#3a3a3a}
    .ed-bar button:disabled{opacity:.35;cursor:default}
    .ed-bar button.primary{background:var(--accent)}
    .ed-bar button.danger:hover{background:#b3261e}
    .ed-bar .sep{width:1px;align-self:stretch;background:#333;margin:0 4px}
    .ed-bar .status{color:#aaa;padding:0 8px;min-width:90px}
    .ed-bar .sel{display:none;gap:6px}
    .ed-bar.has-sel .sel{display:flex}
    .ed-hint{position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:9999;font:12px Poppins,system-ui,sans-serif;color:#777;
      background:rgba(255,255,255,.9);padding:4px 10px;border-radius:8px;display:none}
    body.editing .ed-hint{display:block}
    body.editing .canvas{outline:1px dashed #cfcfcf;outline-offset:6px;
      background-image:linear-gradient(to right,rgba(0,0,0,.04) 1px,transparent 1px);background-size:10% 100%}
    body.editing .item{cursor:grab;touch-action:none}
    body.editing .item:hover{outline:1px solid rgba(43,108,255,.5)}
    body.editing .item.selected{outline:2px solid var(--accent)}
    body.editing .item.dragging{cursor:grabbing;opacity:.92}
    .item .handle{display:none}
    body.editing .item.selected .handle{display:block;position:absolute;right:0;bottom:0;width:16px;height:16px;z-index:2;
      background:#fff;border:2px solid var(--accent);border-radius:3px 0 0 0;cursor:nwse-resize}
    .ed-size{position:absolute;left:6px;top:6px;z-index:2;font:11px Poppins,system-ui,sans-serif;background:var(--accent);color:#fff;padding:2px 6px;border-radius:4px;display:none}
    body.editing .item.selected .ed-size{display:block}
    body.cropping .item.selected{cursor:move;outline:2px dashed var(--accent)}
    body.editing .item.hide-mobile::after{content:'Hidden on phone';position:absolute;right:6px;top:6px;z-index:2;
      font:11px Poppins,system-ui,sans-serif;background:rgba(17,17,17,.75);color:#fff;padding:2px 6px;border-radius:4px}
    .ed-bar .crop-tools{display:none;gap:6px;align-items:center}
    .ed-bar.cropping .crop-tools{display:flex}
    .ed-bar.cropping .sel,.ed-bar.cropping .main-tools{display:none!important}
    .ed-bar button.on{background:#fff;color:#111}
    .ed-bar input[type=range]{width:110px;accent-color:var(--accent)}
    .ed-bar label{color:#aaa;padding-left:6px}
    @media (max-width:700px){.ed-bar,.ed-hint{display:none!important}}
  `;
  document.head.appendChild(css);

  // ---------- Toolbar ----------
  const bar = document.createElement('div');
  bar.className = 'ed-bar';
  bar.innerHTML = `
    <button data-act="toggle" class="primary main-tools">Edit layout</button>
    <span class="edit-only" style="display:none;gap:6px;align-items:center">
      <span class="main-tools" style="display:flex;gap:6px;align-items:center">
        <button data-act="add">Add images</button>
        <button data-act="save">Save</button>
        <span class="status"></span>
      </span>
      <span class="crop-tools">
        <span style="color:#aaa;padding:0 4px">Shape</span>
        <button data-ratio="original">Original</button>
        <button data-ratio="1">1:1</button>
        <button data-ratio="0.8">4:5</button>
        <button data-ratio="0.75">3:4</button>
        <button data-ratio="0.6667">2:3</button>
        <button data-ratio="1.5">3:2</button>
        <button data-ratio="1.7778">16:9</button>
        <label for="ed-zoom">Zoom</label>
        <input id="ed-zoom" type="range" min="1" max="3" step="0.01" value="1">
        <span class="sep"></span>
        <button data-act="cropreset">Reset</button>
        <button data-act="cropdone" class="primary">Done</button>
      </span>
      <span class="sel">
        <span class="sep"></span>
        <button data-act="crop">Crop</button>
        <button data-act="replace">Replace image</button>
        <button data-act="fade">Add fade image</button>
        <button data-act="alt">Description</button>
        <button data-act="mobile">Hide on phone</button>
        <button data-act="front">Bring to front</button>
        <button data-act="back">Send to back</button>
        <button data-act="delete" class="danger">Remove</button>
      </span>
    </span>`;
  document.body.appendChild(bar);

  const hint = document.createElement('div');
  hint.className = 'ed-hint';
  hint.textContent = 'Drag to move · drag the corner to resize · hold ⌥ Option while resizing to crop · hold Shift for fine moves · arrow keys nudge';
  document.body.appendChild(hint);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
  fileInput.accept = IMAGE_TYPES + ',video/mp4,video/webm';
  fileInput.style.display = 'none';
  document.body.appendChild(fileInput);

  const statusEl = bar.querySelector('.status');
  const editOnly = bar.querySelector('.edit-only');
  const saveBtn = bar.querySelector('[data-act="save"]');

  function setStatus(text) { statusEl.textContent = text; }
  function markDirty() {
    dirty = true;
    setStatus('Unsaved changes');
    saveBtn.classList.add('primary');
  }

  // ---------- Helpers ----------
  const items = () => G.layout.items;
  const find = (id) => items().find((it) => it.id === id);
  const elFor = (id) => canvas.querySelector(`.item[data-id="${CSS.escape(id)}"]`);
  const round = (v) => Math.round(v * 10) / 10;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const newId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function decorate() {
    // Called after every render: add resize handles and size labels.
    if (!G.editing) return;
    canvas.querySelectorAll('.item').forEach((el) => {
      if (!el.querySelector('.handle')) {
        el.insertAdjacentHTML('beforeend', '<div class="handle"></div><div class="ed-size"></div>');
      }
      el.classList.toggle('selected', el.dataset.id === selectedId);
    });
    updateSizeLabel();
  }
  G.onRender = decorate;

  function updateSizeLabel() {
    const it = selectedId && find(selectedId);
    const el = it && elFor(selectedId);
    if (el) el.querySelector('.ed-size').textContent = `${Math.round(it.w / 10)}% wide`;
  }

  function select(id) {
    if (cropping && id !== selectedId) endCrop();
    selectedId = id;
    canvas.querySelectorAll('.item').forEach((el) => el.classList.toggle('selected', el.dataset.id === id));
    bar.classList.toggle('has-sel', !!id);
    const it = id && find(id);
    const isVid = it && G.isVideo(it.src);
    bar.querySelector('[data-act="crop"]').disabled = !(it && it.src) || isVid;
    const fadeBtn = bar.querySelector('[data-act="fade"]');
    fadeBtn.disabled = !(it && it.src) || isVid;
    fadeBtn.textContent = it && it.fadeSrc ? 'Remove fade image' : 'Add fade image';
    bar.querySelector('[data-act="mobile"]').textContent = it && it.hideMobile ? 'Show on phone' : 'Hide on phone';
    updateSizeLabel();
  }

  function toggleMobile() {
    const it = find(selectedId);
    if (!it) return;
    if (it.hideMobile) delete it.hideMobile; else it.hideMobile = true;
    G.render();
    select(it.id);
    markDirty();
  }

  // ---------- Crop ----------
  let cropping = false;
  const zoomInput = bar.querySelector('#ed-zoom');
  const MOVE_HINT = hint.textContent;
  const CROP_HINT = 'Drag the image to choose what shows · pick a shape, or drag the corner to any shape · Zoom crops in tighter';

  function naturalRatio(it) {
    const img = elFor(it.id)?.querySelector('img');
    return img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : it.w / it.h;
  }

  function highlightRatio() {
    const it = selectedId && find(selectedId);
    if (!it) return;
    const r = it.w / it.h;
    bar.querySelectorAll('[data-ratio]').forEach((b) => {
      const v = b.dataset.ratio === 'original' ? naturalRatio(it) : +b.dataset.ratio;
      b.classList.toggle('on', Math.abs(v - r) / v < 0.015);
    });
  }

  function startCrop() {
    const it = selectedId && find(selectedId);
    if (!it || !it.src) return;
    cropping = true;
    document.body.classList.add('cropping');
    bar.classList.add('cropping');
    zoomInput.value = it.zoom || 1;
    hint.textContent = CROP_HINT;
    highlightRatio();
  }

  function endCrop() {
    cropping = false;
    document.body.classList.remove('cropping');
    bar.classList.remove('cropping');
    hint.textContent = MOVE_HINT;
  }

  function refreshSelected(it) {
    G.position(elFor(it.id), it);
    G.updateHeight();
    updateSizeLabel();
    highlightRatio();
    markDirty();
  }

  function setRatio(r) {
    const it = find(selectedId);
    if (!it) return;
    it.h = round(it.w / r); // keep the width, change the height
    refreshSelected(it);
  }

  function resetCrop() {
    const it = find(selectedId);
    if (!it) return;
    delete it.fx; delete it.fy; delete it.zoom;
    it.h = round(it.w / naturalRatio(it));
    zoomInput.value = 1;
    refreshSelected(it);
  }

  zoomInput.addEventListener('input', () => {
    const it = find(selectedId);
    if (!it) return;
    const z = +zoomInput.value;
    if (z <= 1.001) delete it.zoom; else it.zoom = Math.round(z * 100) / 100;
    refreshSelected(it);
  });

  function normaliseZ() {
    [...items()].sort((a, b) => (a.z || 1) - (b.z || 1)).forEach((it, i) => (it.z = i + 1));
  }

  function naturalSize(url) {
    if (G.isVideo(url)) {
      return new Promise((resolve, reject) => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => resolve({ w: v.videoWidth, h: v.videoHeight });
        v.onerror = reject;
        v.src = url;
      });
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = reject;
      img.src = url;
    });
  }

  async function upload(file) {
    const r = await fetch('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Upload failed');
    lastPoster = data.poster || '';
    return data.src;
  }
  let lastPoster = '';

  function pickFiles(multiple) {
    fileInput.multiple = multiple;
    fileInput.value = '';
    return new Promise((resolve) => {
      fileInput.onchange = () => resolve([...fileInput.files]);
      fileInput.click();
    });
  }

  // ---------- Actions ----------
  async function addImages() {
    const files = await pickFiles(true);
    if (!files.length) return;
    let bottom = items().reduce((m, it) => Math.max(m, it.y + it.h), 0) + 40;
    let x = 0;
    let rowH = 0;
    for (const file of files) {
      setStatus(`Uploading ${file.name}…`);
      try {
        const src = await upload(file);
        const size = await naturalSize(src);
        const w = 300;
        const h = round((w * size.h) / size.w);
        if (x + w > UNITS) { x = 0; bottom += rowH + 40; rowH = 0; }
        const it = { id: newId(), src, alt: '', x, y: bottom, w, h, z: items().length + 1 };
        if (lastPoster) it.poster = lastPoster;
        items().push(it);
        x += w + 40;
        rowH = Math.max(rowH, h);
        selectedId = it.id;
      } catch (e) {
        alert(`Could not add ${file.name}: ${e.message}`);
      }
    }
    G.render();
    select(selectedId);
    markDirty();
    elFor(selectedId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function replaceImage() {
    const it = find(selectedId);
    if (!it) return;
    const [file] = await pickFiles(false);
    if (!file) return;
    setStatus('Uploading…');
    try {
      it.src = await upload(file);
      if (lastPoster) it.poster = lastPoster; else delete it.poster;
      const size = await naturalSize(it.src);
      it.h = round((it.w * size.h) / size.w); // keep width, match the new image's shape
      delete it.label; delete it.fx; delete it.fy; delete it.zoom;
      G.render();
      select(it.id);
      markDirty();
    } catch (e) {
      alert('Could not replace the image: ' + e.message);
      setStatus(dirty ? 'Unsaved changes' : '');
    }
  }

  // A second image that slowly crossfades with this one (e.g. another colour of the same render)
  async function toggleFade() {
    const it = find(selectedId);
    if (!it) return;
    if (it.fadeSrc) {
      delete it.fadeSrc;
    } else {
      fileInput.accept = IMAGE_TYPES;
      const [file] = await pickFiles(false);
      fileInput.accept = IMAGE_TYPES + ',video/mp4,video/webm';
      if (!file) return;
      setStatus('Uploading…');
      try { it.fadeSrc = await upload(file); }
      catch (e) { alert('Could not add the fade image: ' + e.message); setStatus(dirty ? 'Unsaved changes' : ''); return; }
    }
    G.render();
    select(it.id);
    markDirty();
  }

  function editAlt() {
    const it = find(selectedId);
    if (!it) return;
    const text = prompt('Short description of this image (read by screen readers and search engines):', it.alt || '');
    if (text === null) return;
    it.alt = text.trim();
    G.render();
    select(it.id);
    markDirty();
  }

  function zOrder(toFront) {
    const it = find(selectedId);
    if (!it) return;
    const zs = items().map((i) => i.z || 1);
    it.z = toFront ? Math.max(...zs) + 1 : Math.min(...zs) - 1;
    normaliseZ();
    items().forEach((i) => { const el = elFor(i.id); if (el) el.style.zIndex = i.z; });
    markDirty();
  }

  function removeSelected() {
    const i = items().findIndex((it) => it.id === selectedId);
    if (i < 0) return;
    items().splice(i, 1);
    select(null);
    G.render();
    markDirty();
  }

  async function save() {
    setStatus('Saving…');
    try {
      const r = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(G.layout, null, 2),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Save failed');
      dirty = false;
      saveBtn.classList.remove('primary');
      setStatus('Saved ✓');
    } catch (e) {
      setStatus('Not saved');
      alert('Could not save. Is the editor window (Terminal) still open?\n\n' + e.message);
    }
  }

  function toggleEditing() {
    G.editing = !G.editing;
    document.body.classList.toggle('editing', G.editing);
    editOnly.style.display = G.editing ? 'flex' : 'none';
    bar.querySelector('[data-act="toggle"]').textContent = G.editing ? 'Preview' : 'Edit layout';
    bar.querySelector('[data-act="toggle"]').classList.toggle('primary', !G.editing);
    if (!G.editing) select(null);
    G.render();
  }

  bar.addEventListener('click', (e) => {
    const ratioBtn = e.target.closest('[data-ratio]');
    if (ratioBtn) {
      const it = find(selectedId);
      if (it) setRatio(ratioBtn.dataset.ratio === 'original' ? naturalRatio(it) : +ratioBtn.dataset.ratio);
      return;
    }
    const act = e.target.closest('button')?.dataset.act;
    ({
      crop: startCrop,
      mobile: toggleMobile,
      fade: toggleFade,
      cropreset: resetCrop,
      cropdone: endCrop,
      toggle: toggleEditing,
      add: addImages,
      save,
      replace: replaceImage,
      alt: editAlt,
      front: () => zOrder(true),
      back: () => zOrder(false),
      delete: removeSelected,
    })[act]?.();
  });

  // ---------- Drag to move / resize ----------
  canvas.addEventListener('pointerdown', (e) => {
    if (!G.editing || e.button !== 0) return;
    const el = e.target.closest('.item');
    if (!el) { select(null); return; }
    e.preventDefault();
    const it = find(el.dataset.id);
    select(it.id); // (selecting a different image ends cropping)

    const resizing = e.target.classList.contains('handle');
    const panning = cropping && !resizing; // in crop mode, dragging moves the picture inside its frame
    const scale = canvas.clientWidth / UNITS; // screen pixels per unit
    const start = { px: e.clientX, py: e.clientY, x: it.x, y: it.y, w: it.w, h: it.h, fx: it.fx ?? 50, fy: it.fy ?? 50 };
    let moved = false;
    el.setPointerCapture(e.pointerId);
    el.classList.add('dragging');

    const onMove = (ev) => {
      const dx = (ev.clientX - start.px) / scale;
      const dy = (ev.clientY - start.py) / scale;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return;
      moved = true;
      const snap = (v) => (ev.shiftKey ? round(v) : Math.round(v / GRID) * GRID);
      if (panning) {
        // How far the picture overflows its frame, in screen pixels
        const img = el.querySelector('img');
        const bw = el.clientWidth, bh = el.clientHeight;
        const s = Math.max(bw / img.naturalWidth, bh / img.naturalHeight) * (it.zoom || 1);
        const ox = img.naturalWidth * s - bw, oy = img.naturalHeight * s - bh;
        if (ox > 0.5) it.fx = clamp(round(start.fx - ((ev.clientX - start.px) / ox) * 100), 0, 100);
        if (oy > 0.5) it.fy = clamp(round(start.fy - ((ev.clientY - start.py) / oy) * 100), 0, 100);
      } else if (resizing) {
        const w = clamp(snap(start.w + dx), 30, UNITS - it.x);
        it.w = w;
        // Normally keep the frame's shape; in crop mode (or holding Option) any shape goes.
        it.h = ev.altKey || cropping ? Math.max(30, snap(start.h + dy)) : round((w * start.h) / start.w);
      } else {
        it.x = clamp(snap(start.x + dx), 0, UNITS - it.w);
        it.y = Math.max(0, snap(start.y + dy));
      }
      G.position(el, it);
      G.updateHeight();
      updateSizeLabel();
    };
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.classList.remove('dragging');
      if (moved) { markDirty(); G.render(); select(it.id); if (cropping) highlightRatio(); }
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  });

  // ---------- Keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (!G.editing) return;
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); return; }
    const it = selectedId && find(selectedId);
    if (!it || e.target.matches('input, textarea')) return;
    const step = e.shiftKey ? 10 : 1;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      it.x = clamp(it.x + moves[e.key][0], 0, UNITS - it.w);
      it.y = Math.max(0, it.y + moves[e.key][1]);
      G.position(elFor(it.id), it);
      G.updateHeight();
      markDirty();
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      removeSelected();
    } else if (e.key === 'Escape') {
      if (cropping) endCrop(); else select(null);
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (dirty) { e.preventDefault(); e.returnValue = ''; }
  });
})();
