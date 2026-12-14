#!/usr/bin/env node
/*
  Control de calidad SEO antes de publicar.

  Comprueba, en todas las páginas HTML de la web:
    1. Que cada bloque JSON-LD es JSON válido.
    2. Que TODA imagen declarada como ImageObject lleva los cinco campos que
       pide el informe «Metadatos de imagen» de Google Search Console:
       creator, creditText, copyrightNotice, license y acquireLicensePage.
       (Origen: avisos de GSC del 10 nov 2026 por falta de creator y
       copyrightNotice.)
    3. Que cada URL del sitemap.xml tiene un <lastmod> igual o posterior a la
       fecha del último cambio real de su página. Si el sitemap dice que una
       página no ha cambiado, Google no tiene motivo para reprocesarla y
       sigue mostrando avisos ya corregidos.
    4. Que toda imagen local que usa una página (src, srcset, og:image…)
       existe de verdad en el repositorio. (Origen: 6 dic 2026, el robot de
       Instagram borró dos fotos que seguían en la portada y en Gestión
       Cultural y la web quedó con huecos vacíos en móvil durante días.)
    5. Seguridad: que _headers tiene las cabeceras de seguridad y que cada
       <script> en línea tiene su huella en la Content-Security-Policy (si no,
       el navegador lo bloquearía). Ver el bloque 5 más abajo.

  Uso:
    node scripts/check-seo.mjs                 → solo comprueba (sale con error si algo falla)
    node scripts/check-seo.mjs --fix-sitemap   → además pone al día los <lastmod>

  Opciones:
    --root <carpeta>   carpeta publicada (por defecto, la raíz del repositorio)
*/
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const FIX = args.includes('--fix-sitemap');
const rootIdx = args.indexOf('--root');
const ROOT = path.resolve(rootIdx !== -1 ? args[rootIdx + 1] : '.');
const REQUIRED = ['creator', 'creditText', 'copyrightNotice', 'license', 'acquireLicensePage'];

const errors = [];
const fail = (msg) => errors.push(msg);

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

function git(argv) {
  try {
    return execFileSync('git', argv, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, TZ: 'Europe/Madrid' } }).trim();
  } catch { return ''; }
}

/* Fecha (Europe/Madrid) del último cambio de un fichero: hoy si tiene cambios
   sin confirmar; si no, la del último commit que lo tocó. */
function lastChange(file) {
  const rel = path.relative(ROOT, file);
  if (git(['status', '--porcelain', '--', rel])) return today();
  return git(['log', '-1', '--format=%cd', '--date=format-local:%Y-%m-%d', '--', rel]) || null;
}

async function htmlFiles(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await htmlFiles(p));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function walkImages(node, where, file) {
  if (Array.isArray(node)) { node.forEach((n, i) => walkImages(n, `${where}[${i}]`, file)); return; }
  if (!node || typeof node !== 'object') return;
  const types = [].concat(node['@type'] || []);
  if (types.includes('ImageObject')) {
    const missing = REQUIRED.filter((k) => node[k] === undefined || node[k] === '');
    if (node.creator && typeof node.creator === 'object' && !node.creator.name) missing.push('creator.name');
    if (missing.length) {
      fail(`${file}: imagen ${node.contentUrl || node.url || '(sin URL)'} en ${where || 'raíz'} sin: ${missing.join(', ')}`);
    }
  }
  for (const [k, v] of Object.entries(node)) walkImages(v, where ? `${where}.${k}` : k, file);
}

/* 1 y 2: JSON-LD válido y licencias completas en todas las imágenes */
const files = await htmlFiles(ROOT);
let images = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  const html = await fs.readFile(f, 'utf8');
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, body] of blocks) {
    let data;
    try { data = JSON.parse(body); } catch (e) { fail(`${rel}: JSON-LD no válido (${e.message})`); continue; }
    walkImages(data, '', rel);
    images += (body.match(/"ImageObject"/g) || []).length;
  }
}

/* 4: imágenes locales que existen de verdad */
let localImgs = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  const html = await fs.readFile(f, 'utf8');
  const refs = new Set();
  for (const [, v] of html.matchAll(/(?:src|srcset|href|content)=["']([^"']+)["']/gi)) {
    for (const part of v.split(',')) {
      let u = part.trim().split(/\s+/)[0];
      if (!u) continue;
      if (u.startsWith('https://musubigara.org/')) u = u.slice('https://musubigara.org'.length);
      if (!u.startsWith('/') || u.startsWith('//')) continue;
      if (!/\.(webp|png|jpe?g|gif|svg|avif)$/i.test(u.split(/[?#]/)[0])) continue;
      refs.add(decodeURIComponent(u.split(/[?#]/)[0]));
    }
  }
  for (const u of refs) {
    localImgs++;
    try { await fs.access(path.join(ROOT, u)); } catch { fail(`${rel}: imagen rota (no existe ${u})`); }
  }
}
console.log(`Comprobadas ${localImgs} referencias a imágenes locales.`);

/* 3: <lastmod> del sitemap al día */
const sitemapPath = path.join(ROOT, 'sitemap.xml');
let sitemap = '';
try { sitemap = await fs.readFile(sitemapPath, 'utf8'); } catch { fail('No se encuentra sitemap.xml'); }
let fixed = 0;
if (sitemap) {
  /* 3a: estructura. Cada <url> debe llevar exactamente un <loc>: si se pierde un
     </url><url> al generar o editar a mano, el bloque se traga la URL siguiente y
     Google deja de descubrirla, pero el resto de comprobaciones no lo ven porque
     solo miran el primer <loc> de cada bloque. */
  const aperturas = (sitemap.match(/<url>/g) || []).length;
  const cierres = (sitemap.match(/<\/url>/g) || []).length;
  const totalLocs = (sitemap.match(/<loc>/g) || []).length;
  if (aperturas !== cierres) fail(`sitemap: ${aperturas} <url> y ${cierres} </url> (no cuadran)`);
  if (totalLocs !== aperturas) fail(`sitemap: ${totalLocs} <loc> para ${aperturas} <url> (algun bloque tiene mas de una URL)`);
  for (const bloque of sitemap.match(/<url>[\s\S]*?<\/url>/g) || []) {
    const locs = bloque.match(/<loc>([^<]+)<\/loc>/g) || [];
    if (locs.length !== 1) fail(`sitemap: un bloque <url> tiene ${locs.length} <loc> (${locs.join(', ') || 'ninguno'})`);
  }

  sitemap = sitemap.replace(/<url>([\s\S]*?)<\/url>/g, (block, inner) => {
    const loc = (inner.match(/<loc>([^<]+)<\/loc>/) || [])[1];
    if (!loc) return block;
    const urlPath = new URL(loc).pathname;
    const file = path.join(ROOT, decodeURIComponent(urlPath), urlPath.endsWith('/') ? 'index.html' : '');
    const changed = lastChange(file);
    if (!changed) { fail(`sitemap: ${loc} no corresponde a ningún fichero (${path.relative(ROOT, file)})`); return block; }
    const lm = (inner.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1];
    if (lm && lm.slice(0, 10) >= changed) return block;
    if (FIX) {
      fixed++;
      return lm ? block.replace(/<lastmod>[^<]+<\/lastmod>/, `<lastmod>${changed}</lastmod>`)
                : block.replace(/(<loc>[^<]+<\/loc>)/, `$1\n    <lastmod>${changed}</lastmod>`);
    }
    fail(`sitemap: ${loc} tiene lastmod ${lm || '(ninguno)'} pero la página cambió el ${changed}`);
    return block;
  });
  if (FIX && fixed) await fs.writeFile(sitemapPath, sitemap, 'utf8');
}

/* 4: iconos de la firma de correo (Gmail los enlaza desde musubigara.org/firma/; nunca borrar ni renombrar) */
for (const icon of ['instagram', 'whatsapp', 'phone', 'web']) {
  const p = path.join(ROOT, 'firma', `${icon}.png`);
  try {
    const buf = await fs.readFile(p);
    if (buf.length < 200 || buf.toString('latin1', 1, 4) !== 'PNG') fail(`firma/${icon}.png no es un PNG válido (rompe la firma de correo)`);
  } catch { fail(`Falta firma/${icon}.png: la firma de correo de Gmail lo usa y saldría rota`); }
}

/* 5: seguridad (12 dic 2026). La cabecera Content-Security-Policy de _headers solo deja ejecutar los
   scripts propios (/*.js) y los <script> en línea cuya huella SHA-256 figura en ella. Si alguien cambia
   un <script> en línea (aunque sea un espacio), su huella cambia y el navegador lo BLOQUEA: la web
   seguiría viéndose, pero sin animaciones, menú ni galería. Este control lo detecta antes de publicar.
   Arreglo: copia la huella que indica el error en la línea Content-Security-Policy de _headers
   (script-src) y quita las que ya no use ninguna página. */
{
  const { createHash } = await import('node:crypto');
  let headers = '';
  try { headers = await fs.readFile(path.join(ROOT, '_headers'), 'utf8'); } catch { fail('Falta _headers (cabeceras de seguridad)'); }
  const csp = (headers.match(/^\s*Content-Security-Policy:\s*(.+)$/m) || [])[1] || '';
  if (headers && !csp) fail('_headers: falta la cabecera Content-Security-Policy');
  for (const h of ['Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy']) {
    if (headers && !new RegExp(`^\\s*${h}:`, 'm').test(headers)) fail(`_headers: falta la cabecera de seguridad ${h}`);
  }
  const scriptSrc = (csp.match(/script-src([^;]*)/) || [])[1] || '';
  for (const file of files) {
    const html = await fs.readFile(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      const [, attrs, body] = m;
      if (/src=/.test(attrs)) {
        const src = (attrs.match(/src="([^"]+)"/) || [])[1] || '';
        if (/^(https?:)?\/\//.test(src) && !scriptSrc.includes(new URL(src, 'https://musubigara.org').origin)) {
          fail(`${rel}: script externo ${src} no permitido por la CSP (seguridad): no cargues código de otros dominios`);
        }
        continue;
      }
      if (/application\/(ld\+)?json/.test(attrs)) continue;
      const hash = `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
      if (csp && !scriptSrc.includes(hash)) fail(`${rel}: <script> en línea bloqueado por la CSP. Añade ${hash} a script-src en _headers`);
    }
    if (/\son[a-z]+\s*=\s*["']/i.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) {
      fail(`${rel}: atributo on…= (onclick, onload…) en el HTML; la CSP lo bloquea. Usa un fichero .js`);
    }
  }
}

console.log(`Revisadas ${files.length} páginas y ${images} imágenes en datos estructurados.`);
if (FIX) console.log(`lastmod actualizados en el sitemap: ${fixed}`);
if (errors.length) {
  console.error(`\n✗ ${errors.length} problema(s):\n- ` + errors.join('\n- '));
  process.exit(1);
}
console.log('✓ Todo correcto.');
