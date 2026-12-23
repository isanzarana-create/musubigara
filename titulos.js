/* Títulos numerados en una sola línea (6 dic 2026).
   El CSS fija un tamaño contenido. Aquí:
   1) se mide cuánto cabe cada título antes del «+»;
   2) todos los títulos de la página se igualan al tamaño del que menos
      cabe (para que no haya unos grandes y otros pequeños), pero sin bajar
      del 70 % del tamaño normal;
   3) si un título largo sigue sin caber, solo ese se encoge un poco más. */
(() => {
  const fit = () => {
    const ts = [...document.querySelectorAll('.sec-title')];
    const data = ts.map((t) => {
      t.style.fontSize = '';
      const s = t.firstElementChild;
      const cs = getComputedStyle(t);
      const base = parseFloat(cs.fontSize);
      const avail = t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const w = s ? s.getBoundingClientRect().width : 0;
      const fitted = avail > 0 && w > avail ? base * avail / w * 0.98 : base;
      return { t, base, fitted };
    });
    if (!data.length) return;
    const max = Math.max(...data.map((d) => d.base));
    // escala común, expresada sobre el título de tamaño máximo
    const common = Math.min(max, ...data.map((d) => Math.max(d.fitted, d.base * 0.7) * max / d.base));
    data.forEach((d) => {
      const size = Math.min(d.fitted, common * d.base / max);
      if (Math.abs(size - d.base) > 0.5) d.t.style.fontSize = size + 'px';
    });
  };
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  // iPhone: al hacer scroll, Safari esconde sus barras y cambia SOLO el alto de la
  // ventana. Sin cambio de ancho los títulos no cambian: no se recalculan (12 dic 2026).
  let r, w = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === w) return;
    w = window.innerWidth;
    cancelAnimationFrame(r); r = requestAnimationFrame(fit);
  });
})();
/* Desplegable de 02 en la cabecera (22 dic 2026): Escape lo cierra sin mover
   el foco; vuelve a estar disponible al salir. */
(() => {
  const g = document.querySelector('.nav-group');
  if (!g) return;
  addEventListener('keydown', (e) => { if (e.key === 'Escape') g.classList.add('is-shut'); });
  g.addEventListener('pointerleave', () => g.classList.remove('is-shut'));
  g.addEventListener('focusout', (e) => { if (!g.contains(e.relatedTarget)) g.classList.remove('is-shut'); });
})();
/* iPhone: Safari solo pinta el estado «pulsado» (:active) si la página escucha los toques (23 dic 2026). */
document.addEventListener('touchstart', () => {}, { passive: true });
