/* MUSUBIGARA® · Portada en movimiento (22 dic 2026). Sin dependencias.
   Las animaciones viven en portada.css; aquí solo se traduce el scroll y
   el arrastre a movimiento. Nada se ejecuta si no está en pantalla. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* ---------- 1) Portada «Cartel» ----------
     Filas que se cruzan solas y se aceleran con el scroll. Se detienen cuando la
     portada sale de la pantalla. */
  const film = document.getElementById('film');
  if (film) {
    const box = film.querySelector('.hero-center'), ct = film.querySelector('.ct');
    const proto = ct.firstElementChild, LINE = 0.86;     /* igual que el line-height de .ct-r */
    const SPEED = reduced ? 12 : 50;                      /* píxeles por segundo */
    let rows = [], done = '';

    /* nº impar y exacto de filas: la del centro, maciza; ninguna cortada */
    const setup = () => {
      const H = box.clientHeight, ideal = innerWidth * (innerWidth < 760 ? 0.26 : 0.155) * LINE;
      let n = Math.max(3, Math.round(H / ideal)); if (n % 2 === 0) n += H / ideal > n ? 1 : -1;
      const size = H / n / LINE;
      ct.style.setProperty('--s', size.toFixed(2) + 'px');
      const w = ct.firstElementChild.firstElementChild.getBoundingClientRect().width;
      const key = [n, size.toFixed(1), w.toFixed(1)].join();
      if (key === done) return;                           /* nada ha cambiado (p. ej. al llegar las fuentes) */
      done = key;
      const copies = Math.ceil(innerWidth / w) + 1;       /* las justas para no dejar huecos */
      while (ct.children.length > n) ct.lastElementChild.remove();
      while (ct.children.length < n) ct.append(proto.cloneNode(true));
      rows.forEach((a) => a.cancel());
      rows = [...ct.children].map((el, i) => {
        el.classList.toggle('is-solid', i === n >> 1);
        while (el.children.length > copies) el.lastElementChild.remove();
        while (el.children.length < copies) el.append(el.firstElementChild.cloneNode(true));
        const path = [{ transform: `translate3d(${-w}px,0,0)` }, { transform: 'translate3d(0,0,0)' }];
        const T = w / SPEED * 1000;
        /* la animación la mueve la tarjeta gráfica: no gasta CPU ni batería en cada fotograma */
        const a = el.animate(i % 2 ? path : path.reverse(), { duration: T, iterations: Infinity });
        a.currentTime = (i * 0.37 % 1) * T;
        return a;
      });
    };
    setup();
    if (document.fonts) document.fonts.ready.then(setup);
    let W = innerWidth, H = box.clientHeight;
    addEventListener('resize', () => { if (innerWidth !== W || box.clientHeight !== H) { W = innerWidth; H = box.clientHeight; setup(); } });

    /* el scroll acelera las filas; al parar, vuelven solas a su ritmo */
    let rate = 1, lastY = scrollY, raf = 0;
    const calm = () => {
      const y = scrollY, want = 1 + Math.min(14, Math.abs(y - lastY) * 0.6); lastY = y;
      rate += (want - rate) * (want > rate ? 0.35 : 0.08);
      if (rate < 1.03) rate = 1;
      rows.forEach((a) => a.updatePlaybackRate(rate));
      raf = rate === 1 ? 0 : requestAnimationFrame(calm);
    };
    if (!reduced) addEventListener('scroll', () => { if (!raf && scrollY < innerHeight) raf = requestAnimationFrame(calm); }, { passive: true });
    new IntersectionObserver(([e]) => rows.forEach((a) => (e.isIntersecting ? a.play() : a.pause()))).observe(film);
  }

  /* ---------- Cifras: cuentan desde cero cada vez que se abre su apartado ----------
     El contador de la página cuenta una sola vez y, en Safari, podía gastarse con el
     apartado aún cerrado. Aquí arranca al abrir y cuando la cifra está a la vista.
     También con «reducir movimiento»: cambia el número, no se desplaza nada. */
  const lang = document.documentElement.lang === 'en' ? 'en-GB' : 'es-ES';   /* en euskera, punto de millar como en castellano */
  document.querySelectorAll('.acc').forEach((sec) => {
    const nums = [...sec.querySelectorAll('[data-count]')];
    if (!nums.length) return;
    let open = false, turn = 0;
    nums.forEach((n) => { n.dataset.counted = '1'; });   /* desactiva el contador de la página */
    const show = (n, v) => { n.textContent = (n.dataset.prefix || '') + v.toLocaleString(lang, { useGrouping: 'always' }); };
    const run = (n, wait) => {
      const to = +n.dataset.count, mine = turn, dur = to > 100 ? 1700 : 1200, t0 = performance.now() + wait;
      const step = (now) => {
        if (mine !== turn) return;
        const t = Math.min(1, Math.max(0, (now - t0) / dur));
        show(n, Math.round(to * (1 - Math.pow(1 - t, 3))));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((es) => es.filter((e) => e.isIntersecting && open).forEach((e, i) => { io.unobserve(e.target); run(e.target, i * 90); }));
    new MutationObserver(() => {
      const now = sec.classList.contains('is-open');
      if (now === open) return;
      open = now; turn++; io.disconnect();
      nums.forEach((n) => show(n, open ? 0 : +n.dataset.count));
      if (open) { const mine = turn; setTimeout(() => { if (mine === turn) nums.forEach((n) => io.observe(n)); }, 380); }
    }).observe(sec, { attributes: true, attributeFilter: ['class'] });
  });

  /* ---------- 2) [02]: la foto cambia con el subapartado apuntado ---------- */
  const shots = [...document.querySelectorAll('.sub-photo img')];
  document.querySelectorAll('.sub-row .who-link').forEach((a, i) => {
    const show = () => {
      if (!shots[i] || shots[i].classList.contains('is-on')) return;
      shots.forEach((s) => { s.classList.toggle('was-on', s.classList.contains('is-on')); s.classList.remove('is-on'); });
      shots[i].classList.add('is-on');
    };
    a.addEventListener('pointerenter', show); a.addEventListener('focus', show);
  });

  /* ---------- 3) [07]: lámina infinita de fotos, se arrastra en cualquier dirección ----------
     Solo escritorio con ratón; en móvil y tableta sigue la cinta deslizable.
     Usa las fotos de la galería (gallery-data.js), que se piden al abrir [07]. */
  const sec = document.getElementById('imagenes');
  const sheet = sec && sec.querySelector('.sheet');
  if (sheet && matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) {
    const btn = sec.querySelector('.acc-btn');
    const start = () => {
      if (!sec.classList.contains('is-open') || sheet.dataset.on) return;
      sheet.dataset.on = '1';
      const s = document.createElement('script');
      s.src = '/gallery-data.js';
      s.onload = () => build((window.MUSUBI_GALLERY || {}).photos || []);
      document.head.append(s);
    };
    new MutationObserver(start).observe(sec, { attributes: true, attributeFilter: ['class'] });
    btn.addEventListener('pointerenter', () => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = '/gallery-data.js'; document.head.append(l); }, { once: true });
    start();

    function build(photos) {
      if (photos.length < 6) return;               /* con pocas fotos se queda la tira */
      sheet.hidden = false;
      const W = sheet.clientWidth, H = sheet.clientHeight, gap = 18;
      const size = Math.round(Math.min(300, Math.max(210, W / 5.4))), cell = size + gap;
      const cols = Math.ceil(W / cell) + 2, rows = Math.ceil(H / cell) + 2;
      const tiles = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const ph = photos[(c + r * 3) % photos.length], d = document.createElement('div'), im = new Image();
        d.className = 'sheet-t'; d.style.width = d.style.height = size + 'px';
        im.src = '/fotos/' + ph.file + '-400.webp'; im.alt = ''; im.draggable = false; im.decoding = 'async';
        d.append(im); sheet.append(d); tiles.push({ d, x: c * cell, y: r * cell + (c % 2) * cell / 2 });
      }
      const hint = document.createElement('span');
      hint.className = 'sheet-hint mono'; hint.textContent = sheet.dataset.hint; sheet.append(hint);

      let x = -cell / 2, y = -cell / 2, vx = 0, vy = 0, drag = null, moved = 0, raf = 0;
      const wrap = (v, m) => ((v % m) + m) % m;
      const place = () => tiles.forEach((t) => {
        t.d.style.transform = `translate3d(${wrap(t.x + x, cols * cell) - cell}px,${wrap(t.y + y, rows * cell) - cell}px,0)`;
      });
      const glide = () => {                         /* inercia al soltar */
        x += vx; y += vy; vx *= 0.94; vy *= 0.94; place();
        raf = Math.abs(vx) + Math.abs(vy) > 0.15 ? requestAnimationFrame(glide) : 0;
      };
      sheet.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        cancelAnimationFrame(raf); raf = 0; vx = vy = moved = 0; drag = { x: e.clientX, y: e.clientY };
        sheet.setPointerCapture(e.pointerId); sheet.classList.add('is-drag');
      });
      sheet.addEventListener('pointermove', (e) => {
        if (!drag) return;
        vx = e.clientX - drag.x; vy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
        moved += Math.abs(vx) + Math.abs(vy); x += vx; y += vy;
        if (moved > 6) sheet.classList.add('is-used');
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; place(); });
      });
      const drop = (e) => {
        if (!drag) return;
        drag = null; sheet.classList.remove('is-drag');
        if (e.type === 'pointerup' && moved < 6) { location.href = sec.querySelector('.gal-cta .btn-block').href; return; }
        if (!reduced) { cancelAnimationFrame(raf); raf = requestAnimationFrame(glide); }
      };
      sheet.addEventListener('pointerup', drop); sheet.addEventListener('pointercancel', drop);
      place();
    }
  }

  /* ---------- Contacto: el formulario sabe de qué página viene la visita (23 dic 2026) ----------
     Quien llega a #contacto desde una página de la web encuentra ya elegido su perfil
     (ayuntamiento, festival o artista) y el correo de Netlify trae la página de origen en
     «origen». Solo se lee la dirección de la propia web (nada personal, sin cookies). */
  const form = document.querySelector('form[name="contacto"]');
  if (form) {
    let from = '';
    try { const r = new URL(document.referrer); if (r.origin === location.origin) from = r.pathname; } catch (e) { /* sin origen */ }
    const here = location.pathname;
    if (from && from !== here) {
      const o = form.querySelector('input[name="origen"]'); if (o) o.value = from;
      const sel = form.querySelector('select[name="perfil"]');
      const map = [
        [/programacion-cultural-ayuntamientos|kultur-programazioa-udalentzat|cultural-programming-for-councils|contratar-artistas-fiestas|herri-jaietarako-artistak|booking-artists-local|informes\/|txostenak\/|reports\//, 'Ayuntamiento o institución'],
        [/organizacion-eventos-culturales|kultur-ekitaldien-antolaketa|cultural-event-organisation|secretaria-tecnica-festival|jaialdi-idazkaritza-teknikoa|festival-technical-secretariat/, 'Festival u organizador'],
        [/dossier-artistico|dosier-artistikoa|\/artistas\/|\/artistak\/|\/artists\//, 'Artista o grupo'],
      ];
      const hit = map.find(([re]) => re.test(from));
      if (sel && hit && !sel.dataset.touched && [...sel.options].some((op) => op.value === hit[1])) sel.value = hit[1];
      sel && sel.addEventListener('change', () => { sel.dataset.touched = '1'; }, { once: true });
    }
  }
})();
