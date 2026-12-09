// Draws the image layout from layout.json.
// When the site is opened through the local editor (localhost), it also loads editor.js.
(function () {
  const canvas = document.getElementById('canvas');
  document.getElementById('year').textContent = new Date().getFullYear();

  const G = (window.Gallery = { canvas, layout: null, variants: {}, editing: false });

  // The lighter 1200 px copy shown on the page (the full image opens on click)
  G.displaySrc = (it) => (G.variants[it.src] && G.variants[it.src].web) || it.src;
  G.isVideo = (src) => /\.(mp4|webm|m4v)$/i.test(src || '');
  // A sharp copy of just the visible part of a zoomed-in crop, if it still matches the layout
  G.cropOf = (it) => {
    const c = G.variants['crop:' + it.id];
    const near = (a, b) => Math.abs(a - b) < 0.01;
    return c && c.src === it.src && near(c.fx, it.fx ?? 50) && near(c.fy, it.fy ?? 50)
      && near(c.zoom, it.zoom || 1) && near(c.ratio, it.w / it.h) ? c : null;
  };
  const webOf = (src) => (G.variants[src] && G.variants[src].web) || src;

  // Videos play silently on loop, but only while they're on screen.
  const videoWatcher = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
      }), { rootMargin: '200px' })
    : null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  G.position = function (el, it) {
    el.style.setProperty('--x', it.x);
    el.style.setProperty('--y', it.y);
    el.style.setProperty('--w', it.w);
    el.style.setProperty('--h', it.h);
    // Crop: which part of the image shows (focus point) and how far it's zoomed in
    el.style.setProperty('--fx', (it.fx ?? 50) + '%');
    el.style.setProperty('--fy', (it.fy ?? 50) + '%');
    el.style.setProperty('--zoom', it.zoom || 1);
    el.style.zIndex = it.z || 1;
  };

  G.updateHeight = function () {
    const bottom = G.layout.items.reduce((m, it) => Math.max(m, it.y + it.h), 0);
    canvas.style.setProperty('--ch', bottom + (G.editing ? 300 : 0));
  };

  G.render = function () {
    canvas.innerHTML = '';
    // On phones, images stack in reading order: top to bottom, then left to right.
    const order = [...G.layout.items].sort((a, b) => a.y - b.y || a.x - b.x);
    for (const it of G.layout.items) {
      const el = document.createElement('figure');
      el.className = 'item';
      el.dataset.id = it.id;
      if (it.src && G.isVideo(it.src)) {
        el.classList.add('is-video', 'loaded');
        if (it.poster) el.style.setProperty('--lqip', `url("${esc(it.poster)}")`);
        el.innerHTML = `<video muted loop playsinline preload="none"${it.poster ? ` poster="${esc(it.poster)}"` : ''} src="${esc(it.src)}" aria-label="${esc(it.alt || '')}"></video>`;
        const video = el.firstElementChild;
        if (videoWatcher) videoWatcher.observe(video); else { video.autoplay = true; }
      } else if (it.src) {
        const crop = !G.editing && G.cropOf(it);
        const v = crop || G.variants[it.src];
        if (crop) el.classList.add('precropped');
        // A tiny blurry preview fills the frame straight away; the real image fades in over it.
        if (v && v.lqip) el.style.setProperty('--lqip', `url("${v.lqip}")`);
        const nearTop = it.y < 900;
        el.innerHTML = `<img src="${esc(crop ? crop.web : G.displaySrc(it))}" alt="${esc(it.alt || '')}" loading="${nearTop ? 'eager' : 'lazy'}"${nearTop ? ' fetchpriority="high"' : ''} decoding="async" draggable="false">`;
        // Optional second image that slowly fades in and out over the first
        if (it.fadeSrc) el.insertAdjacentHTML('beforeend', `<img class="fade-alt" src="${esc(webOf(it.fadeSrc))}" alt="" loading="${nearTop ? 'eager' : 'lazy'}" decoding="async" draggable="false">`);
        const img = el.firstElementChild;
        const done = () => el.classList.add('loaded');
        if (img.complete && img.naturalWidth) done();
        else { img.addEventListener('load', done); img.addEventListener('error', done); }
      } else {
        el.classList.add('placeholder');
        el.innerHTML = `<span>${esc(it.label || 'Image')}</span>`;
      }
      el.classList.toggle('hide-mobile', !!it.hideMobile);
      el.style.order = order.indexOf(it);
      G.position(el, it);
      canvas.appendChild(el);
    }
    G.updateHeight();
    if (G.onRender) G.onRender();
  };

  // ---------- Full-size viewer ----------
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.hidden = true;
  lb.innerHTML =
    '<img alt=""><video controls playsinline hidden></video>' +
    '<button class="lb-close" aria-label="Close">×</button>' +
    '<button class="lb-prev" aria-label="Previous image">‹</button>' +
    '<button class="lb-next" aria-label="Next image">›</button>';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector('img');
  const lbVid = lb.querySelector('video');
  const phone = matchMedia('(max-width: 700px)');
  let list = [];
  let idx = 0;

  // Give the viewer its final size straight away (from the full image's real dimensions),
  // so it doesn't start small and jump when the full-size image arrives.
  function fit() {
    const it = list[idx];
    const v = it && G.variants[it.src];
    if (!v || !v.w) { lbImg.style.width = lbImg.style.height = ''; return; }
    const cs = getComputedStyle(lb);
    const aw = lb.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = lb.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const scale = Math.min(aw / v.w, ah / v.h, 1);
    lbImg.style.width = Math.round(v.w * scale) + 'px';
    lbImg.style.height = Math.round(v.h * scale) + 'px';
  }
  addEventListener('resize', () => { if (!lb.hidden) fit(); });

  function show(i) {
    idx = (i + list.length) % list.length;
    const it = list[idx];
    const video = G.isVideo(it.src);
    lbImg.hidden = video;
    lbVid.hidden = !video;
    if (video) {
      lbVid.src = it.src;
      lbVid.muted = false;
      lbVid.play().catch(() => {});
      return;
    }
    lbVid.pause();
    // Show the page copy at once (already downloaded), then swap in the full-size image.
    lbImg.src = G.displaySrc(it);
    lbImg.alt = it.alt || '';
    if (!lb.hidden) fit();
    if (it.src !== lbImg.getAttribute('src')) {
      const full = new Image();
      full.onload = () => { if (list[idx] === it) lbImg.src = it.src; };
      full.src = it.src;
    }
    // Get the neighbours' page copies ready so arrowing through is instant
    [idx + 1, idx - 1].forEach((n) => {
      const next = list[(n + list.length) % list.length];
      if (!G.isVideo(next.src)) new Image().src = G.displaySrc(next);
    });
  }
  function openViewer(id) {
    list = G.layout.items
      .filter((it) => it.src && !(phone.matches && it.hideMobile))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const i = list.findIndex((it) => it.id === id);
    if (i < 0) return;
    lb.hidden = false;
    show(i);
    document.documentElement.classList.add('lb-open');
  }
  function closeViewer() {
    lbVid.pause();
    lb.hidden = true;
    document.documentElement.classList.remove('lb-open');
  }

  canvas.addEventListener('click', (e) => {
    if (G.editing) return;
    const el = e.target.closest('.item');
    if (el && !el.classList.contains('placeholder')) openViewer(el.dataset.id);
  });
  lb.addEventListener('click', (e) => {
    if (e.target.closest('.lb-prev')) show(idx - 1);
    else if (e.target.closest('.lb-next')) show(idx + 1);
    else if (e.target === lbVid) return;
    else closeViewer();
  });
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeViewer();
    else if (e.key === 'ArrowLeft') show(idx - 1);
    else if (e.key === 'ArrowRight') show(idx + 1);
  });
  let touchX = null;
  lb.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 50) { e.preventDefault(); show(dx < 0 ? idx + 1 : idx - 1); }
  });

  Promise.all([
    fetch('layout.json', { cache: 'no-cache' }).then((r) => r.json()),
    fetch('images/variants.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ])
    .then(([layout, variants]) => {
      G.layout = layout;
      G.variants = variants;
      G.render();
      if (['localhost', '127.0.0.1'].includes(location.hostname)) {
        const s = document.createElement('script');
        s.src = 'js/editor.js';
        document.body.appendChild(s);
      }
    })
    .catch(() => {
      canvas.textContent = 'Could not load the image layout.';
    });
})();
