/* Menú «Cartel» de la portada (prototipo 30 dic 2026). Estilos en menu-cartel.css.
   Lee los apartados [01]–[08] que ya hay en la página (sirve igual en ES, EU y EN),
   construye el menú a pantalla completa y abre cada apartado como una hoja.
   Reutiliza el acordeón de la página: abrir una hoja es abrir su apartado
   (contadores, carpetas y fotos siguen funcionando igual). Sin JS no cambia nada. */
(() => {
  const d = document, html = d.documentElement;
  const secs = [...d.querySelectorAll('main > .acc')];
  const toggle = d.getElementById('menuToggle');
  if (!secs.length || !toggle || !('MutationObserver' in window)) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const L = {
    es: { menu: 'Menú', close: 'Cerrar', index: 'Índice', next: 'Siguiente', back: 'Volver al índice', tag: 'Gestión cultural artesanal', idx: 'Índice de la portada' },
    eu: { menu: 'Menua', close: 'Itxi', index: 'Aurkibidea', next: 'Hurrengoa', back: 'Aurkibidera itzuli', tag: 'Kultur kudeaketa artisaua', idx: 'Atariko aurkibidea' },
    en: { menu: 'Menu', close: 'Close', index: 'Index', next: 'Next', back: 'Back to the index', tag: 'Handcrafted cultural management', idx: 'Home page index' }
  }[(html.lang || 'es').slice(0, 2)] || null;
  if (!L) return;

  const arrow = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="19" y1="12" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>';
  const info = secs.map(s => ({
    sec: s, id: s.id,
    num: (s.querySelector('.c-num .label') || {}).textContent || '',
    title: ((s.querySelector('.sec-title') || {}).textContent || '').trim()
  }));
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- Capa del menú ---------- */
  const layer = d.createElement('div');
  layer.className = 'mc-menu-layer';
  layer.id = 'mcMenu';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.setAttribute('aria-label', L.idx);
  layer.inert = true;
  layer.innerHTML = '<ol class="mc-list">' + info.map((x, k) =>
    `<li><a class="mc-row" href="#${x.id}" data-mc="${x.id}" style="--k:${k}"><span class="mc-n">${esc(x.num)}</span><span class="mc-t"><span>${esc(x.title)}</span></span>${arrow.replace('<svg', '<svg class="mc-go"')}</a></li>`
  ).join('') + `</ol><p class="mc-foot"><strong>Musubigara®</strong><span>${esc(L.tag)}</span></p>`;
  d.body.appendChild(layer);

  /* ---------- «Siguiente» al pie de cada hoja ---------- */
  info.forEach((x, k) => {
    const nx = info[k + 1];
    const a = d.createElement('a');
    a.className = 'mc-next';
    if (nx) { a.href = '#' + nx.id; a.innerHTML = `<span class="mc-next-k">${esc(L.next)}</span><span class="mc-next-n">${esc(nx.num)}</span><span class="mc-next-t">${esc(nx.title)}</span>${arrow}`; }
    else { a.href = '#'; a.dataset.mcIndex = '1'; a.innerHTML = `<span class="mc-next-k">${esc(L.back)}</span><span class="mc-next-n">[00]</span><span class="mc-next-t">${esc(L.index)}</span>${arrow}`; }
    x.sec.appendChild(a);
  });


  /* cada título llena su fila (cartel tipográfico), sin pasar del alto de la fila ni del ancho */
  const fitRows = () => {
    const rows = [...layer.querySelectorAll('.mc-row')];
    const foot = layer.querySelector('.mc-foot');
    const hd = parseFloat(getComputedStyle(layer).paddingTop) || 56;
    const rowH = (window.innerHeight - hd - (foot ? foot.offsetHeight : 40)) / rows.length;
    const cap = Math.max(26, Math.min(rowH * .78, window.innerWidth * .11));
    rows.forEach(r => {
      const t = r.querySelector('.mc-t'), sp = t.firstElementChild;
      sp.style.fontSize = '100px';
      const w = sp.scrollWidth, avail = t.clientWidth;
      if (w && avail) sp.style.fontSize = Math.min(cap, 100 * avail / w * .98).toFixed(1) + 'px';
    });
  };
  let fitW = 0;
  const refit = () => { if (window.innerWidth === fitW) return; fitW = window.innerWidth; fitRows(); };
  window.addEventListener('resize', () => requestAnimationFrame(refit));

  html.classList.add('mc');
  const label = toggle.querySelector('.menu-toggle-label');
  const outside = () => [d.getElementById('film'), d.querySelector('main > .ticker'), d.querySelector('.site-footer'), d.getElementById('floatCta')].filter(Boolean);
  let current = null;

  const setToggle = state => {
    toggle.setAttribute('aria-expanded', String(state === 'menu'));
    toggle.setAttribute('aria-controls', 'mcMenu');
    if (label) label.textContent = state === 'menu' ? L.close : state === 'sheet' ? L.index : L.menu;
    toggle.setAttribute('aria-label', state === 'menu' ? L.close : state === 'sheet' ? L.index : L.menu);
  };
  const lock = on => html.classList.toggle('mc-lock', on);

  const openMenu = () => {
    fitW = 0; refit();
    html.classList.add('mc-menu'); layer.inert = false; lock(true); setToggle('menu');
    outside().forEach(el => { el.inert = true; });
    layer.scrollTop = 0;
    const first = layer.querySelector('.mc-row'); first && setTimeout(() => first.focus({ preventScroll: true }), reduced ? 0 : 350);
  };
  const closeMenu = () => {
    html.classList.remove('mc-menu'); layer.inert = true; setToggle(current ? 'sheet' : 'closed');
    layer.querySelectorAll('.is-picked').forEach(r => r.classList.remove('is-picked'));
    if (!current) { lock(false); outside().forEach(el => { el.inert = false; }); }
  };

  /* el acordeón de la página manda: una hoja está abierta si su apartado lo está */
  const show = sec => {
    if (current === sec) return;
    secs.forEach(s => { if (s !== sec && s.classList.contains('is-open')) s.querySelector('.acc-btn').click(); });
    secs.forEach(s => { if (s !== sec) s.classList.remove('mc-on'); });
    current = sec;
    sec.classList.add('mc-on'); sec.inert = false; sec.scrollTop = 0;
    html.classList.add('mc-sheet'); lock(true);
    outside().forEach(el => { el.inert = true; });
    secs.forEach(s => { if (s !== sec) s.inert = true; });
    if (html.classList.contains('mc-menu')) { html.classList.remove('mc-menu'); layer.inert = true; }
    setToggle('sheet');
    const b = sec.querySelector('.acc-btn'); b && b.focus({ preventScroll: true });
  };
  const hide = sec => {
    sec.classList.remove('mc-on');
    if (current !== sec) return;
    current = null;
    secs.forEach(s => { s.inert = false; });
    html.classList.remove('mc-sheet');
    if (location.hash === '#' + sec.id && history.replaceState) { try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {} }
    openMenu(); /* al cerrar una hoja se vuelve al índice, como en una app */
  };
  const mo = new MutationObserver(list => list.forEach(m => {
    const s = m.target;
    if (s.classList.contains('is-open')) show(s); else if (s.classList.contains('mc-on')) hide(s);
  }));
  secs.forEach(s => mo.observe(s, { attributes: true, attributeFilter: ['class'] }));
  const already = secs.find(s => s.classList.contains('is-open')); already && show(already);

  /* ---------- MENÚ de la barra ---------- */
  toggle.addEventListener('click', e => {
    e.preventDefault(); e.stopImmediatePropagation();
    if (html.classList.contains('mc-menu')) closeMenu();
    else if (current) current.querySelector('.acc-btn').click(); /* hoja → índice */
    else openMenu();
  }, true);

  /* ---------- Elegir en el menú: el título viaja hasta la hoja ---------- */
  const openFromMenu = (id, row) => {
    const sec = d.getElementById(id); if (!sec) return;
    const doOpen = () => {
      try { history.pushState(null, '', '#' + id); } catch (_) {}
      if (!sec.classList.contains('is-open')) sec.querySelector('.acc-btn').click(); else show(sec);
    };
    const t = row && row.querySelector('.mc-t > span');
    if (d.startViewTransition && !reduced && t) {
      t.style.viewTransitionName = 'mc-title';
      const vt = d.startViewTransition(() => { t.style.viewTransitionName = ''; doOpen(); });
      vt.finished.finally(() => { t.style.viewTransitionName = ''; });
    } else doOpen();
  };
  layer.addEventListener('click', e => {
    const row = e.target.closest('.mc-row'); if (!row) return;
    e.preventDefault(); e.stopPropagation();
    row.classList.add('is-picked');
    openFromMenu(row.dataset.mc, row);
  });
  /* el «toque» se ve al instante en iPhone */
  layer.addEventListener('touchstart', () => {}, { passive: true });

  /* «Volver al índice» de la última hoja */
  d.addEventListener('click', e => {
    const a = e.target.closest('.mc-next[data-mc-index]'); if (!a) return;
    e.preventDefault(); current && current.querySelector('.acc-btn').click();
  });

  /* Atrás del navegador (gesto de iPhone): sin apartado en la dirección → índice */
  window.addEventListener('popstate', () => {
    const id = location.hash.slice(1), sec = id && d.getElementById(id);
    if (current && (!sec || sec !== current)) {
      if (sec && sec.classList.contains('acc')) sec.querySelector('.acc-btn').click();
      else current.querySelector('.acc-btn').click();
    }
  });

  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (html.classList.contains('mc-menu')) { closeMenu(); toggle.focus(); }
    else if (current) current.querySelector('.acc-btn').click();
  });
  setToggle(current ? 'sheet' : 'closed');
})();
