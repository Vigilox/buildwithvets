// Build With Vets. Split-screen hero and story cards share one transition:
// the next picture wipes up over the last one behind a gold edge.
(() => {
  const VETS = [
    { id: 'army',       branch: 'U.S. Army',         then: 'Combat uniform',      now: 'Site superintendent' },
    { id: 'marines',    branch: 'U.S. Marine Corps', then: 'Combat utilities',    now: 'Concrete foreman, mentoring apprentices' },
    { id: 'navy',       branch: 'U.S. Navy',         then: 'Service dress',       now: 'Electrical design lead' },
    { id: 'airforce',   branch: 'U.S. Air Force',    then: 'Service dress',       now: 'Project manager, schedule and budget' },
    { id: 'spaceforce', branch: 'U.S. Space Force',  then: 'Service dress',       now: 'Site planning lead' },
    { id: 'coastguard', branch: 'U.S. Coast Guard',  then: 'Operational uniform', now: 'Finish-out supervisor' }
  ];
  const img = (id, kind) => `/assets/${id}-${kind}.jpg`;
  const clip = id => `/assets/${id}-clip.mp4`; // 8 s: uniform at 0 s, construction role at 8 s
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WIPE = 700, HOLD = 8200;
  const $ = id => document.getElementById(id);
  const play = v => { const p = v.play(); if (p) p.catch(() => {}); };

  /* ---------- hero ---------- */
  const L = $('L'), R = $('R'), idx = $('idx');
  idx.innerHTML = VETS.map((v, i) =>
    `<button type="button" data-i="${i}" aria-label="${v.branch}" aria-pressed="false">${i + 1}</button>`).join('');

  function media(src) {
    if (!/\.mp4$/.test(src)) { const im = new Image(); im.src = src; im.alt = ''; return im; }
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = src;
    return v;
  }
  // Wipe the next picture up over whatever the half is showing.
  function wipe(half, src) {
    const old = [...half.querySelectorAll('.m')], el = media(src);
    el.className = 'm new';
    half.classList.remove('wipe');
    half.insertBefore(el, half.querySelector('.edge'));
    void half.offsetWidth;
    half.classList.add('wipe'); // edge and picture start on the same frame
    if (el.tagName === 'VIDEO') play(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
    setTimeout(() => old.forEach(o => o.remove()), reduce ? 0 : WIPE + 60);
  }

  let cur = -1, timer, seen = true;
  function show(i) {
    if (i === cur) return;
    cur = i; const v = VETS[i];
    wipe(L, img(v.id, 'service'));
    wipe(R, reduce ? img(v.id, 'site') : clip(v.id));
    $('branch').textContent = v.branch;
    $('pThen').textContent = v.then;
    $('pNow').textContent = v.now;
    [...idx.children].forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-pressed', j === i); });
    queue();
  }
  function queue() {
    clearTimeout(timer);
    if (!reduce && seen && !document.hidden) timer = setTimeout(() => show((cur + 1) % VETS.length), HOLD);
  }
  idx.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  document.addEventListener('visibilitychange', queue);
  // stop cycling once the hero is scrolled away, so six clips are not fetched behind the reader's back
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { seen = es[0].isIntersecting; queue(); }, { threshold: .15 }).observe($('hero'));
  }
  show(0);

  /* ---------- story cards ---------- */
  const box = $('cards');
  box.innerHTML = VETS.map((v, i) => {
    const role = v.now.toLowerCase(), short = v.branch.replace('U.S. ', '');
    const after = reduce
      ? `<img class="site" src="${img(v.id, 'site')}" alt="" loading="lazy">`
      : `<video class="site" src="${clip(v.id)}" poster="${img(v.id, 'service')}" muted playsinline preload="none"></video>`;
    return `<article class="card" tabindex="0" role="button" data-i="${i}" aria-pressed="false" aria-label="${v.branch}: show the construction role">
  <div class="pic"><img src="${img(v.id, 'service')}" alt="Veteran in ${v.branch} ${v.then.toLowerCase()}" loading="lazy">${after}<i class="edge"></i><span class="st"><b>Then</b> · Service</span></div>
  <div class="meta"><h3>${v.branch}</h3><div class="tn"><div>Then<b>${v.then}</b></div><div>Now<b>${v.now}</b></div></div>
  <p>Served in the ${short}. Now leads as ${role} and trains the next crew.</p></div></article>`;
  }).join('');

  function set(card, on) {
    if (card.classList.contains('on') === on) return;
    card.classList.toggle('on', on);
    card.setAttribute('aria-pressed', on);
    card.querySelector('.st').innerHTML = on ? '<b>Now</b> · Construction' : '<b>Then</b> · Service';
    const v = card.querySelector('video');
    if (!v) return;
    if (on) { try { v.currentTime = 0; } catch (e) {} play(v); }
    else { v.pause(); setTimeout(() => { if (!card.classList.contains('on')) try { v.currentTime = 0; } catch (e) {} }, WIPE); }
  }
  const fine = matchMedia('(hover:hover)').matches;
  const cards = [...box.children];
  cards.forEach(c => {
    if (fine) {
      c.addEventListener('mouseenter', () => set(c, true));
      c.addEventListener('mouseleave', () => { if (document.activeElement !== c) set(c, false); });
    }
    c.addEventListener('focus', () => { if (c.matches(':focus-visible')) set(c, true); });
    c.addEventListener('blur', () => set(c, false));
    c.addEventListener('click', () => { if (!fine) set(c, !c.classList.contains('on')); });
    c.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(c, !c.classList.contains('on')); }
    });
  });
  // touch screens: play each card once as it scrolls into view
  if (!fine && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { setTimeout(() => set(e.target, true), 400); io.unobserve(e.target); }
    }), { threshold: .6 });
    cards.forEach(c => io.observe(c));
  }
})();
