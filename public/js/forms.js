// Sends the site's forms without a page reload and shows errors beside the fields.
// Every form also works with this file missing: it posts normally and the server answers with a page.
(() => {
  const q = new URLSearchParams(location.search);

  document.querySelectorAll('form[data-api]').forEach(form => {
    const stamp = form.querySelector('input[name="t"]');
    if (stamp) stamp.value = Date.now();
    const status = form.querySelector('.f-status');
    const button = form.querySelector('button[type="submit"]');

    // Links such as /contact/?about=project preselect the matching option.
    form.querySelectorAll('[data-from-query]').forEach(el => {
      const v = q.get(el.dataset.fromQuery);
      if (v && [...el.options].some(o => o.value === v)) el.value = v;
    });

    const clear = () => {
      form.querySelectorAll('.err').forEach(e => { e.textContent = ''; });
      form.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
    };
    const show = errors => {
      let first;
      Object.entries(errors).forEach(([name, msg]) => {
        const slot = form.querySelector(`[data-err="${name}"]`);
        const field = form.querySelector(`[name="${name}"]`);
        if (slot) slot.textContent = msg;
        if (field) { field.setAttribute('aria-invalid', 'true'); first = first || field; }
      });
      if (first) first.focus();
    };

    form.addEventListener('submit', async e => {
      e.preventDefault();
      clear();
      status.className = 'f-status';
      status.textContent = 'Sending…';
      button.disabled = true;
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' } });
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.ok) {
          const done = document.createElement('div');
          done.className = 'f-done';
          done.setAttribute('role', 'status');
          done.tabIndex = -1;
          const h = document.createElement('h2'); h.textContent = 'Thank you.';
          const p = document.createElement('p'); p.textContent = form.dataset.done || 'We received it.';
          done.append(h, p);
          form.replaceWith(done);
          done.focus();
          return;
        }
        status.className = 'f-status bad';
        status.textContent = out.message || 'That did not go through. Please try again.';
        if (out.errors) show(out.errors);
      } catch (err) {
        status.className = 'f-status bad';
        status.textContent = 'We could not reach the server. Check your connection and try again.';
      }
      button.disabled = false;
    });
  });

  // Application form: only ask for a second adult when one is needed.
  const contact = document.querySelector('[data-contact]');
  if (contact) {
    const form = contact.closest('form');
    const age = form.querySelector('[name="age"]');
    const permission = form.querySelector('[data-permission]');
    const title = contact.querySelector('[data-contact-title]');
    const hint = contact.querySelector('[data-contact-hint]');
    const sync = () => {
      const by = form.querySelector('[name="submitted_by"]:checked').value;
      const self = by === 'self';
      const n = parseInt(age.value, 10);
      const need = !self || (Number.isFinite(n) && n < 18);
      contact.hidden = !need;
      contact.querySelectorAll('input').forEach(i => { i.disabled = !need; });
      permission.hidden = self;
      permission.querySelector('input').disabled = self;
      title.textContent = self ? 'A parent or guardian we can reach' : by === 'guardian' ? 'About you, the parent or guardian' : 'About you, the referring adult';
      hint.textContent = self ? 'Because you are under 18, we need an adult who knows you are applying.' : 'We will contact you first.';
    };
    form.addEventListener('change', sync);
    age.addEventListener('input', sync);
    sync();
  }
})();
