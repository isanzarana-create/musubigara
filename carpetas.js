/* MUSUBIGARA® · Proyectos en carpetas (29 dic 2026). Sin dependencias.
   Lee los proyectos del propio HTML (.proj-grid): para añadir uno basta con añadir
   su <li>. La fila no se acaba nunca, se lanza con el dedo o el ratón y para siempre
   en una carpeta. Solo trabaja mientras se mueve. */
(() => {
  const sec = document.getElementById('proyectos'), lista = sec && sec.querySelector('.proj-grid');
  if (!lista) return;
  const fichas = [...lista.querySelectorAll('.proj')], N = fichas.length;
  if (N < 3) return;
  const T = {
    es: ['Proyectos', 'Proyecto anterior', 'Proyecto siguiente', 'Todos los proyectos'],
    eu: ['Proiektuak', 'Aurreko proiektua', 'Hurrengo proiektua', 'Proiektu guztiak'],
    en: ['Projects', 'Previous project', 'Next project', 'All projects'],
  }[document.documentElement.lang.slice(0, 2)] || ['Projects', 'Previous', 'Next', 'All'];
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LADO = 11;                                   /* carpetas a cada lado de la del centro */
  const mod = (n, m) => ((n % m) + m) % m;
  const datos = fichas.map((f) => ({
    f, nombre: f.querySelector('.proj-name').textContent.trim(), num: f.querySelector('.proj-num').textContent,
    img: f.querySelector('.proj-media img'), ir: f.querySelector('a.proj-link, .proj-go--main'),
  }));

  const flecha = (d) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const fila = document.createElement('div');
  fila.className = 'fila';
  fila.innerHTML = `<div class="pasillo" tabindex="0" role="slider" aria-label="${T[0]}" aria-valuemin="1" aria-valuemax="${N}"></div>
    <div class="fila-b"><button type="button" data-p="-1" aria-label="${T[1]}">${flecha('M20 12H5M11 6l-6 6 6 6')}</button><button type="button" data-p="1" aria-label="${T[2]}">${flecha('M4 12h15M13 6l6 6-6 6')}</button></div>
    <ul class="fila-i" aria-label="${T[3]}">${datos.map((d, i) => `<li><button type="button" data-n="${i}"><small>${d.num}</small><span></span></button></li>`).join('')}</ul>`;
  fila.querySelectorAll('.fila-i span').forEach((s, i) => { s.textContent = datos[i].nombre; });
  lista.before(fila);
  lista.classList.add('en-carpetas');
  lista.setAttribute('aria-live', 'polite');
  const z = fila.querySelector('.pasillo'), indice = [...fila.querySelectorAll('.fila-i button')];

  let C = [], pos = 0, vel = 0, meta = null, raf = 0, ult = 0, act = -1, listo = false;

  const crea = () => {
    C = Array.from({ length: LADO * 2 + 1 }, () => {
      const e = document.createElement('div');
      e.className = 'carp'; e.setAttribute('aria-hidden', 'true');
      e.innerHTML = '<div class="carp-b"></div><div class="carp-f"></div><div class="carp-d"><span class="carp-p"></span><b class="carp-n"></b></div>';
      z.append(e);
      return { e, s: null, k: -1 };
    });
  };
  const viste = (o, k) => {
    const d = datos[k], e = o.e;
    e.className = 'carp k' + (k % 5);
    e.querySelector('.carp-p').textContent = d.num;
    e.querySelector('.carp-p').style.left = (k % 5) * 17 + '%';
    e.querySelector('.carp-d').style.borderTopLeftRadius = k % 5 ? '10px' : 0;
    const n = e.querySelector('.carp-n');
    n.textContent = d.nombre.replace('®', '');
    if (d.nombre.includes('®')) { const r = document.createElement('sup'); r.textContent = '®'; n.append(r); }
    const foto = e.querySelector('.carp-f');
    foto.textContent = ''; foto.style.display = d.img ? '' : 'none';
    if (d.img) {
      const im = new Image();
      im.alt = ''; im.draggable = false; im.decoding = 'async'; im.src = d.img.getAttribute('src');
      im.style.objectPosition = d.img.style.objectPosition || '50% 50%';
      foto.append(im);
    }
  };
  const coloca = () => {
    const W = z.clientWidth;
    if (!W || !C.length) return;
    const m = W < 760, px = m ? 25 : 34, py = m ? 13 : 15, izq = m ? 184 : 280, der = m ? 116 : 190, ce = Math.round(pos);
    C.forEach((o, i) => {
      const s = ce + i - LADO, k = mod(s, N);
      if (o.s !== s) { o.s = s; if (o.k !== k) { o.k = k; viste(o, k); } }
      const q = s - pos, f = Math.max(0, 1 - Math.abs(q)), g = f * f * (3 - 2 * f);
      const hueco = Math.sign(q) * Math.min(1, Math.abs(q)) * (q < 0 ? izq : der);
      const x = q * px + hueco, y = -q * py - hueco * (m ? 0.36 : 0.3) - g * 8, st = o.e.style;
      st.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) skewY(${(-30 + 26 * g).toFixed(2)}deg) scale(${(0.56 + 0.5 * g).toFixed(3)},${(0.86 + 0.2 * g).toFixed(3)})`;
      st.zIndex = 100 - Math.round(q * 2);
      st.opacity = Math.abs(q) > LADO - 1 ? Math.max(0, LADO - Math.abs(q)) : 1;
      st.setProperty('--g', g.toFixed(3));
      o.e.classList.toggle('centro', Math.abs(q) < 0.5);
    });
    const n = mod(ce, N);
    if (n === act) return;
    act = n;
    datos.forEach((d, i) => { d.f.classList.toggle('es-esta', i === n); d.f.classList.toggle('cambia', i === n && listo); });
    indice.forEach((b, i) => b.setAttribute('aria-current', String(i === n)));
    z.setAttribute('aria-valuenow', n + 1); z.setAttribute('aria-valuetext', datos[n].nombre);
  };

  /* inercia: el impulso se frena solo y acaba siempre en una carpeta */
  let x0 = null, movido = false, ex = 0, et = 0;
  const bucle = (t) => {
    raf = 0;
    if (x0 && movido) return;
    const dt = Math.min(40, t - (ult || t)); ult = t;
    if (meta === null) {
      vel *= Math.pow(0.955, dt / 16.7);
      if (Math.abs(vel) < 0.022) meta = Math.round(pos + vel * 6); else pos += vel * dt / 16.7;
    }
    if (meta !== null) {
      const d = meta - pos;
      pos += d * (1 - Math.pow(0.86, dt / 16.7));
      if (Math.abs(d) < 0.003) { pos = meta; meta = null; vel = 0; coloca(); return; }
    }
    coloca();
    raf = requestAnimationFrame(bucle);
  };
  const anda = () => { if (!raf) { ult = 0; raf = requestAnimationFrame(bucle); } };
  const ve = (n) => { vel = 0; meta = n; anda(); };
  const paso = (d) => ve((meta === null ? Math.round(pos) : meta) + d);
  const cerca = (n) => { const c = Math.round(pos); let d = mod(n - c, N); if (d > N / 2) d -= N; ve(c + d); };
  const abre = () => datos[act].ir.click();

  z.addEventListener('pointerdown', (e) => {
    movido = false;
    if (e.button || !e.isPrimary) return;
    x0 = [e.clientX, pos]; ex = e.clientX; et = e.timeStamp; vel = 0; meta = null;
  });
  addEventListener('pointermove', (e) => {
    if (!x0 || !e.isPrimary) return;
    const d = e.clientX - x0[0];
    if (!movido && Math.abs(d) < 6) return;
    if (!movido) { movido = true; z.classList.add('coge'); }
    const largo = z.clientWidth < 760 ? 70 : 120, dt = Math.max(1, e.timeStamp - et);
    vel = vel * 0.6 - (e.clientX - ex) / largo / dt * 16.7 * 0.4;
    ex = e.clientX; et = e.timeStamp; pos = x0[1] - d / largo;
    coloca();
  });
  const suelta = (e) => {
    if (!x0 || !e.isPrimary) return;
    x0 = null; z.classList.remove('coge');
    if (!movido) { if (pos !== Math.round(pos)) ve(Math.round(pos)); return; }
    if (e.timeStamp - et > 90) vel = 0;
    vel = calma ? 0 : Math.max(-1.1, Math.min(1.1, vel));
    anda();
  };
  addEventListener('pointerup', suelta); addEventListener('pointercancel', suelta);
  /* toque sin arrastrar: la del centro abre el proyecto; las demás vienen al centro */
  z.addEventListener('click', (e) => {
    if (movido) return;
    const c = e.target.closest('.carp'), o = c && C.find((v) => v.e === c);
    if (!o) return;
    if (Math.abs(o.s - pos) < 0.5) abre(); else ve(o.s);
  });
  z.addEventListener('dragstart', (e) => e.preventDefault());
  z.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); paso(d); } else if (e.key === 'Enter') { e.preventDefault(); abre(); }
  });
  fila.querySelector('.fila-b').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) paso(+b.dataset.p); });
  fila.querySelector('.fila-i').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) cerca(+b.dataset.n); });

  /* las carpetas (y sus fotos) se crean al abrir el apartado, y la fila entra lanzada */
  const entra = () => {
    if (!sec.classList.contains('is-open')) return;
    if (!C.length) crea();
    cancelAnimationFrame(raf); raf = 0; vel = 0; meta = null;
    pos = calma ? -2 : -7; coloca();
    setTimeout(() => { listo = true; if (!x0) ve(0); }, 260);
  };
  let abierto = false;
  const mira = () => { const a = sec.classList.contains('is-open'); if (a !== abierto) { abierto = a; entra(); } };
  new MutationObserver(mira).observe(sec, { attributes: true, attributeFilter: ['class'] });
  mira();
  addEventListener('resize', coloca);
})();
