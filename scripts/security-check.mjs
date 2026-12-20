#!/usr/bin/env node
/*
  Vigilancia de ciberseguridad de las webs de Ignacio en Netlify (12 dic 2026).
  La ejecuta a diario la Action «Seguridad webs» (.github/workflows/seguridad-webs.yml) desde GitHub,
  que sí puede llegar a todos los dominios. La tarea programada «Ciberseguridad · webs de Netlify»
  lee su resultado y corrige lo que falle.

  Comprueba en cada web:
    - que http:// redirige a https:// y que la portada responde 200;
    - las cabeceras de seguridad (HSTS ≥ 1 año, CSP con default-src/object-src/base-uri/frame-ancestors,
      nosniff, anti-clickjacking, Referrer-Policy, Permissions-Policy);
    - que el certificado TLS caduca dentro de más de 20 días;
    - que no se publican ficheros sensibles (.git, .env, copias, claves…);
    - que la portada no carga scripts de dominios fuera de la lista permitida;
    - (15 dic 2026, lista de 10 puntos) que TODAS las páginas del sitemap van por HTTPS y no cargan nada por http://,
      que no se ven ficheros internos del repositorio, que las API privadas rechazan a quien no tiene sesión y que
      ningún error enseña datos internos (trazas, rutas del servidor, consultas o claves).

  Uso: node scripts/security-check.mjs            → informe y sale con error si algo falla
       node scripts/security-check.mjs --json     → además escribe seguridad-informe.json
*/
import tls from 'node:tls';
import fs from 'node:fs/promises';

const SITES = [
  { host: 'musubigara.org', scripts: [] },
  { host: 'ultratraillarre.org', scripts: ['static.cloudflareinsights.com'] },
  { host: 'kimutxalaparta.org', scripts: [] },
  { host: 'codefestlive.org', scripts: ['eomail5.com', 'static.cloudflareinsights.com'] },
  { host: 'inaxiocrm.netlify.app', scripts: [] },
];
const SENSITIVE = ['/.git/config', '/.env', '/.env.local', '/netlify.toml.bak', '/backup.zip', '/.DS_Store', '/id_rsa', '/wp-login.php', '/.netlify/state.json'];
const MIN_CERT_DAYS = 20;
/* Punto 10: ficheros de trabajo del repositorio que no deben verse desde la web. */
const INTERNAL = ['/README.md', '/LEEME.md', '/CLAUDE.md', '/.claude/CLAUDE.md', '/package.json', '/package-lock.json', '/netlify.toml', '/_headers', '/_redirects',
  '/scripts/security-check.mjs', '/llms.template.txt', '/gallery-pending.json', '/docs/HOJA-CALCULO.md', '/tools/make-netlify.mjs', '/tools/build.py'];
/* Punto 8: API privadas. Una petición normal SIN sesión tiene que ser rechazada. */
const PRIVATE_API = {
  'inaxiocrm.netlify.app': ['/api/copias', '/api/tesoreria', '/api/preferencias', '/api/icloud/diagnostico', '/api/entreno-datos'],
  'ultratraillarre.org': ['/api/preinscripciones-resumen'],
};
/* Punto 9: huellas de un error que enseña lo que no debe. */
const LEAK = /\bat [\w.<>]+ \(?(?:file:|\/)[^\s)]+:\d+:\d+|\/var\/task|node_modules|Traceback \(most recent|PGRST\d|SQLSTATE|relation "[^"]+" does not exist|SUPABASE_SERVICE_ROLE|sb_secret_/;
const MAX_PAGES = 120;

const problems = [];
const warnings = [];
const report = {};

function certDays(host) {
  return new Promise((resolve) => {
    const s = tls.connect({ host, port: 443, servername: host, timeout: 10000 }, () => {
      const c = s.getPeerCertificate();
      s.end();
      resolve(c && c.valid_to ? Math.floor((new Date(c.valid_to) - Date.now()) / 864e5) : null);
    });
    s.on('error', () => resolve(null));
    s.on('timeout', () => { s.destroy(); resolve(null); });
  });
}

/* Petición con un reintento (un fallo de red puntual no es un problema de seguridad). Devuelve
   status, cabeceras y cuerpo ya leído: un cuerpo sin leer deja la conexión ocupada y las siguientes
   peticiones se quedan colgadas. */
async function get(url) {
  let last;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'SeguridadWebs-Musubigara/1.0' } });
      const body = await r.text();
      return { status: r.status, headers: r.headers, body };
    } catch (e) { last = e; await new Promise((ok) => setTimeout(ok, 3000)); }
  }
  throw last;
}

for (const site of SITES) {
  const { host } = site;
  const r = (report[host] = { problems: [], warnings: [] });
  const bad = (m) => { r.problems.push(m); problems.push(`${host}: ${m}`); };
  const warn = (m) => { r.warnings.push(m); warnings.push(`${host}: ${m}`); };
  try {
    const http = await get(`http://${host}/`);
    const loc = http.headers.get('location') || '';
    if (!(http.status >= 300 && http.status < 400 && loc.startsWith('https://'))) bad(`http:// no redirige a https:// (status ${http.status})`);

    const res = await get(`https://${host}/`);
    if (res.status !== 200) bad(`la portada responde ${res.status}`);
    const h = res.headers;
    const hsts = h.get('strict-transport-security') || '';
    const maxAge = Number((hsts.match(/max-age=(\d+)/) || [])[1] || 0);
    if (maxAge < 31536000) bad(`HSTS ausente o menor de 1 año (${hsts || 'ninguna'})`);
    const csp = h.get('content-security-policy') || '';
    if (!csp) bad('falta Content-Security-Policy');
    for (const d of ["default-src", "object-src 'none'", 'base-uri', 'frame-ancestors']) if (csp && !csp.includes(d)) bad(`CSP sin ${d}`);
    if (/script-src[^;]*'unsafe-(inline|eval)'/.test(csp)) bad("CSP permite 'unsafe-inline' o 'unsafe-eval' en scripts");
    if ((h.get('x-content-type-options') || '').toLowerCase() !== 'nosniff') bad('falta X-Content-Type-Options: nosniff');
    if (!h.get('x-frame-options') && !/frame-ancestors/.test(csp)) bad('sin protección contra clickjacking');
    if (!h.get('referrer-policy')) bad('falta Referrer-Policy');
    if (!h.get('permissions-policy')) warn('falta Permissions-Policy');
    if (!h.get('cross-origin-opener-policy')) warn('falta Cross-Origin-Opener-Policy');
    const server = h.get('x-powered-by');
    if (server) warn(`expone X-Powered-By: ${server}`);
    r.headers = { hsts, csp: csp.slice(0, 400) };

    const html = res.body;
    const ext = [...html.matchAll(/<script[^>]+src="(https?:)?\/\/([^/"]+)/g)].map((m) => m[2]).filter((d) => d !== host);
    for (const d of new Set(ext)) if (!site.scripts.includes(d)) bad(`la portada carga un script de un dominio no autorizado: ${d}`);

    for (const p of SENSITIVE) {
      const s = await get(`https://${host}${p}`);
      const body = s.body;
      // Las SPA (CRM) devuelven index.html en cualquier ruta: solo es problema si NO es HTML.
      if (s.status === 200 && !/^\s*<!doctype html|^\s*<html/i.test(body)) bad(`fichero sensible accesible: ${p}`);
    }

    for (const p of INTERNAL) {
      const s = await get(`https://${host}${p}`);
      if (s.status === 200 && !/^\s*<!doctype html|^\s*<html/i.test(s.body)) bad(`fichero interno visible desde la web: ${p}`);
    }

    // Punto 1: todas las páginas del sitemap, por HTTPS y sin cargar nada por http://
    const sm = await get(`https://${host}/sitemap.xml`);
    const locs = sm.status === 200 ? [...sm.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).filter((u) => !/\.xml$/.test(u)) : [];
    for (const u of locs) if (!u.startsWith('https://')) bad(`el sitemap enlaza una página sin https: ${u}`);
    let pages = 0;
    for (const u of locs.filter((x) => x.startsWith(`https://${host}/`)).slice(0, MAX_PAGES)) {
      const pg = await get(u);
      pages++;
      if (pg.status !== 200) { warn(`${u} responde ${pg.status}`); continue; }
      if (!pg.headers.get('strict-transport-security')) bad(`${u} sin HSTS`);
      const inseguro = pg.body.match(/<(?:script|img|iframe|source|video|audio|form|link(?=[^>]+rel="(?:stylesheet|preload|icon)"))[^>]+(?:src|href|srcset|action)="http:\/\/[^"]+/i);
      if (inseguro) bad(`${u} carga o envía algo por http:// (${inseguro[0].slice(-80)})`);
    }
    r.paginas = pages;

    // Puntos 8 y 9: API privadas cerradas y errores sin datos internos
    for (const p of PRIVATE_API[host] || []) {
      const a = await get(`https://${host}${p}`);
      if (![401, 403, 404, 405].includes(a.status)) bad(`${p} no rechaza una petición sin sesión (responde ${a.status})`);
      if (LEAK.test(a.body)) bad(`${p} enseña datos internos en el error`);
    }
    const nf = await get(`https://${host}/pagina-que-no-existe-seguridad`);
    if (LEAK.test(nf.body.slice(0, 20000)) && !/^\s*<!doctype html/i.test(nf.body)) bad('la página de error enseña datos internos');

    const days = await certDays(host);
    r.certDays = days;
    if (days === null) warn('no se pudo leer el certificado TLS');
    else if (days < MIN_CERT_DAYS) bad(`el certificado TLS caduca en ${days} días`);
  } catch (e) {
    bad(`no responde (${e.message})`);
  }
}

/* CRM: el registro de cuentas nuevas en su Supabase debe estar cerrado (paso «Seguridad 2/8», 16 dic 2026).
   La clave pública (anon) va dentro de la propia web del CRM: no es secreta. Solo se lee la configuración. */
try {
  const crm = 'https://inaxiocrm.netlify.app';
  const html = (await get(`${crm}/`)).body;
  const urls = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => crm + m[1]);
  let base = null, key = null;
  for (const u of urls) {
    const js = (await get(u)).body;
    base ||= (js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/) || [])[0];
    key ||= (js.match(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}|sb_publishable_[A-Za-z0-9_-]{10,}/) || [])[0];
    if (base && key) break;
  }
  if (base && key) {
    const r = await fetch(`${base}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(15000) });
    const s = await r.json();
    report['inaxiocrm.netlify.app'].supabaseRegistroAbierto = s.disable_signup !== true;
    if (s.disable_signup !== true) {
      const m = 'Supabase del CRM: el registro de cuentas nuevas sigue ABIERTO (desactiva «Allow new users to sign up»)';
      report['inaxiocrm.netlify.app'].warnings.push(m); warnings.push(`inaxiocrm.netlify.app: ${m}`);
    }
  } else warnings.push('inaxiocrm.netlify.app: no se pudo localizar la configuración de Supabase en la web del CRM');
} catch (e) {
  warnings.push(`inaxiocrm.netlify.app: no se pudo comprobar el registro de Supabase (${e.message})`);
}

/* Larre: los datos sensibles de voluntarios y preinscripción se cifran con DATOS_CLAVE (20 dic 2026).
   /api/preinscripcion solo dice sí/no; sin la clave esos datos no se guardan en el almacén (aviso, no fallo). */
try {
  const r = await fetch('https://ultratraillarre.org/api/preinscripcion', { signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  const larre = report['ultratraillarre.org'] || (report['ultratraillarre.org'] = { problems: [], warnings: [] });
  larre.cifradoDatos = j.cifrado === true;
  if (j.cifrado === false) {
    const m = 'falta DATOS_CLAVE en Netlify: los datos sensibles de voluntarios y preinscripción no se cifran';
    larre.warnings.push(m); warnings.push(`ultratraillarre.org: ${m}`);
  }
} catch (e) {
  warnings.push(`ultratraillarre.org: no se pudo comprobar el cifrado de datos (${e.message})`);
}

console.log('Vigilancia de seguridad de las webs de Netlify\n');
for (const [host, r] of Object.entries(report)) {
  console.log(`${r.problems.length ? '✗' : '✓'} ${host}  (certificado: ${r.certDays ?? '?'} días; páginas revisadas: ${r.paginas ?? 0})`);
  for (const p of r.problems) console.log(`   ✗ ${p}`);
  for (const w of r.warnings) console.log(`   · ${w}`);
}
const crmInfo = report['inaxiocrm.netlify.app'] || {};
console.log(`\nCifrado de datos de Larre (DATOS_CLAVE): ${(report['ultratraillarre.org'] || {}).cifradoDatos === undefined ? 'no comprobado' : report['ultratraillarre.org'].cifradoDatos ? 'activo ✓' : 'SIN CLAVE (pendiente)'}`);
console.log(`\nRegistro de cuentas nuevas en el Supabase del CRM: ${crmInfo.supabaseRegistroAbierto === undefined ? 'no comprobado' : crmInfo.supabaseRegistroAbierto ? 'ABIERTO (pendiente de cerrar)' : 'cerrado ✓'}`);
for (const w of warnings.filter((x) => !Object.values(report).some((r) => r.warnings.some((y) => x.endsWith(y))))) console.log(`   · ${w}`);
if (process.argv.includes('--json')) {
  await fs.writeFile('seguridad-informe.json', JSON.stringify({ fecha: new Date().toISOString(), problemas: problems, avisos: warnings, webs: report }, null, 2));
}
if (problems.length) {
  console.error(`\n✗ ${problems.length} problema(s) de seguridad.`);
  process.exit(1);
}
console.log('\n✓ Todo correcto.');
