// Draws the image layout from layout.json.
// When the site is opened through the local editor (localhost), it also loads editor.js.
(function () {
  const canvas = document.getElementById('canvas');
  document.getElementById('year').textContent = new Date().getFullYear();

  const G = (window.Gallery = { canvas, layout: null, editing: false });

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
      if (it.src) {
        el.innerHTML = `<img src="${esc(it.src)}" alt="${esc(it.alt || '')}" loading="lazy" decoding="async" draggable="false">`;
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
    '<img alt="">' +
    '<button class="lb-close" aria-label="Close">×</button>' +
    '<button class="lb-prev" aria-label="Previous image">‹</button>' +
    '<button class="lb-next" aria-label="Next image">›</button>';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector('img');
  const phone = matchMedia('(max-width: 700px)');
  let list = [];
  let idx = 0;

  function show(i) {
    idx = (i + list.length) % list.length;
    lbImg.src = list[idx].src;
    lbImg.alt = list[idx].alt || '';
    // Load the neighbours in the background so arrowing through is instant
    [idx + 1, idx - 1].forEach((n) => { new Image().src = list[(n + list.length) % list.length].src; });
  }
  function openViewer(id) {
    list = G.layout.items
      .filter((it) => it.src && !(phone.matches && it.hideMobile))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const i = list.findIndex((it) => it.id === id);
    if (i < 0) return;
    show(i);
    lb.hidden = false;
    document.documentElement.classList.add('lb-open');
  }
  function closeViewer() {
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

  fetch('layout.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((layout) => {
      G.layout = layout;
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
