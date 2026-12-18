#!/usr/bin/env node
/*
  Tarjetas para compartir (Open Graph), 1200×630, una por página e idioma.
  Lee de cada HTML el idioma, el titular y la etiqueta de cabecera, dibuja la
  tarjeta con los colores y las fuentes de la web y la guarda en /og/.
  Con --html actualiza además las metas og:image / twitter:image de la página.

  Uso (a mano, no lo lanza ninguna Action; necesita Playwright instalado):
    node scripts/generate-og.mjs            → solo dibuja las tarjetas
    node scripts/generate-og.mjs --html     → dibuja y pone las metas en los HTML

  Página nueva: basta con volver a ejecutarlo. Las páginas legales y de gracias
  usan la tarjeta de la portada de su idioma.
*/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML = process.argv.includes('--html');
const CLAIM = { es: 'Gestión Cultural Artesanal', eu: 'Kultur Kudeaketa Artisaua', en: 'Artisan Cultural Management' };
const HOME = { es: 'home-es', eu: 'home-eu', en: 'home-en' };

/* Fotos propias del repositorio: [patrón de ruta, foto, encuadre] */
const PHOTOS = [
  [/the-last-hidden-fox/, 'proyectos/the-last-hidden-fox.webp', '50% 55%'],
  [/gestion-cultural|kultur-kudeaketa|cultural-management/, 'fotos/ig-2026-10-05-yNuHb1.webp', '50% 60%'],
  [/eventos-culturales|ekitaldien-antolaketa|event-organisation/, 'fotos/ig-2026-10-29-K6u1CG.webp', '50% 50%'],
  [/galeria|gallery/, 'fotos/ig-2026-11-13-WdgN5u.webp', '50% 50%'],
  [/^(eu\/|en\/)?index\.html$/, 'fotos/ig-2026-10-24-umDjZG-limpia.webp', '60% 50%'],
];
const FALLBACK = /aviso-legal|lege-oharra|legal-notice|privacidad|pribatutasun|privacy|gracias|eskerrik|thank-you/;

/* Reparto del titular en líneas: «The Last / Hidden Fox», «Kultur / Kudeaketa» */
export const lines = (t) => {
  const w = t.split(' ');
  if (w.length < 3) return w;
  const cut = Math.ceil(w.length / 2);
  return [w.slice(0, cut).join(' '), w.slice(cut).join(' ')];
};

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : []);
const data = (p, mime) => `data:${mime};base64,${fs.readFileSync(path.join(ROOT, p)).toString('base64')}`;
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const card = ({ lang, title, tag, photo, pos, home }) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:100 900;src:url(${data('fonts/inter-latin-wght-normal.woff2', 'font/woff2')})}
@font-face{font-family:Plex;font-weight:400;src:url(${data('fonts/ibm-plex-mono-latin-400-normal.woff2', 'font/woff2')})}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#F4EEE1;color:#15120F;position:relative}
.top,.bot{position:absolute;left:0;right:0;height:84px;display:flex;align-items:center;padding:0 36px;font:400 23px/1 Plex;letter-spacing:.04em;text-transform:uppercase}
.top{top:0;border-bottom:1px solid rgba(21,18,15,.14);color:#C21838}
.bot{bottom:0;border-top:1px solid rgba(21,18,15,.14);justify-content:space-between}
.bot b{font:500 32px/1 Inter;letter-spacing:-.02em;text-transform:none}.bot b sup{font-size:.5em;vertical-align:.55em;line-height:0;font-weight:400}
.bot span{text-transform:none;color:#6B655B}
.mid{position:absolute;left:36px;top:84px;bottom:84px;display:flex;flex-direction:column;justify-content:center}
.ph{position:absolute;right:0;top:0;width:450px;height:630px;background:url(${photo ? data(photo, 'image/webp') : ''}) ${pos}/cover}
.has .bot,.has .top{right:450px}
h1{font:500 100px/1 Inter;letter-spacing:-.05em;text-transform:uppercase;white-space:nowrap}
h1 span{display:block;width:max-content}
h1 sup{font-size:.34em;vertical-align:1.1em;line-height:0;font-weight:400;letter-spacing:0}
</style><body class="${photo ? 'has' : ''}">
${photo ? '<div class="ph"></div>' : ''}
<div class="top">${tag}</div>
<div class="mid"><h1>${lines(title).map((l) => `<span>${l.replace('®', '<sup>®</sup>')}</span>`).join('')}</h1></div>
<div class="bot">${home ? '' : '<b>MUSUBIGARA<sup>®</sup></b>'}<span>musubigara.org</span></div>
<script>document.fonts.ready.then(()=>{const h=document.querySelector('h1'),max=${photo ? 678 : 1128};let w=Math.max(...[...h.children].map(s=>s.getBoundingClientRect().width));h.style.fontSize=Math.min(100*max/w,230)+'px';document.body.dataset.ok=1})</script>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
fs.mkdirSync(path.join(ROOT, 'og'), { recursive: true });

for (const f of walk(ROOT)) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  if (rel.startsWith('og/') || rel.startsWith('firma/')) continue;
  let html = fs.readFileSync(f, 'utf8');
  const lang = (html.match(/<html lang="(\w\w)/) || [])[1] || 'es';
  const home = /^(eu\/|en\/)?index\.html$/.test(rel);
  let name, alt;
  if (FALLBACK.test(rel)) { name = HOME[lang]; alt = `Musubigara® · ${CLAIM[lang]}`; }
  else {
    const title = home ? 'Musubigara®' : strip((html.match(/id="heroGiant"[^>]*>([\s\S]*?)<\/(?:p|h1)>/) || [])[1] || '');
    if (!title) { console.warn(`sin titular: ${rel}`); continue; }
    const cult = /^(gestion-cultural|eu\/kultur-kudeaketa|en\/cultural-management)\//.test(rel);
    const tag = home || cult ? CLAIM[lang] : strip((html.match(/unit-tag">([\s\S]*?)<\/span>/) || [])[1] || CLAIM[lang]).replace(/En directo desde Instagram|Zuzenean Instagrametik|Live from Instagram/, CLAIM[lang]);
    const ph = PHOTOS.find(([re]) => re.test(rel));
    name = home ? HOME[lang] : rel.replace(/\/index\.html$/, '').replace(/^(eu|en)\//, '').split('/').pop() + `-${lang}`;
    alt = home ? `Musubigara® · ${CLAIM[lang]}` : `${title} · Musubigara®`;
    await page.setContent(card({ lang, title, tag, photo: ph?.[1], pos: ph?.[2], home }));
    await page.waitForSelector('body[data-ok]');
    await page.screenshot({ path: path.join(ROOT, 'og', `${name}.jpg`), type: 'jpeg', quality: 86 });
  }
  if (HTML) {
    const url = `https://musubigara.org/og/${name}.jpg`;
    const next = html
      .replace(/(<meta property="og:image" content=")[^"]*/, `$1${url}`)
      .replace(/(<meta name="twitter:image" content=")[^"]*/, `$1${url}`)
      .replace(/(<meta property="og:image:type" content=")[^"]*/, '$1image/jpeg')
      .replace(/(<meta property="og:image:alt" content=")[^"]*/, `$1${alt}`);
    if (next !== html) fs.writeFileSync(f, next);
  }
}
await browser.close();
