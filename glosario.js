/* Buscador del glosario (ES/EU/EN): filtra términos sin recargar; sin JS la lista completa sigue visible. */
(() => {
  const q = document.getElementById('glQ'); if (!q) return;
  const terms = [...document.querySelectorAll('.gl-term')], groups = [...document.querySelectorAll('.gl-group')];
  const cnt = document.getElementById('glCount'), none = document.getElementById('glNone'), tpl = cnt.dataset.tpl;
  const n = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  terms.forEach(t => { t._q = n(t.textContent); });
  const run = () => {
    const v = n(q.value.trim()); let k = 0;
    terms.forEach(t => { const ok = !v || t._q.includes(v); t.hidden = !ok; if (ok) k++; });
    groups.forEach(g => { g.hidden = !g.querySelector('.gl-term:not([hidden])'); });
    cnt.textContent = tpl.replace('{n}', k); none.style.display = k ? 'none' : 'block';
  };
  q.addEventListener('input', run); run();
})();
