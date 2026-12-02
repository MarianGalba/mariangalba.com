// Sends the contact form through Web3Forms without leaving the page.
(function () {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const status = form.querySelector('.form-status');
  const button = form.querySelector('button[type="submit"]');

  function setStatus(text, kind) {
    status.textContent = text;
    status.dataset.kind = kind || '';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    if (form.access_key.value.startsWith('PASTE-')) {
      setStatus('The form isn’t connected yet. Please email hi@mariangalba.com instead.', 'error');
      return;
    }
    button.disabled = true;
    setStatus('Sending…');
    try {
      const data = Object.fromEntries(new FormData(form));
      const r = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok || result.success === false) throw new Error(result.message || 'Failed');
      form.reset();
      setStatus('Thanks! Your message has been sent. I’ll get back to you soon.', 'ok');
    } catch {
      setStatus('Sorry, something went wrong. Please email hi@mariangalba.com instead.', 'error');
    } finally {
      button.disabled = false;
    }
  });
})();
