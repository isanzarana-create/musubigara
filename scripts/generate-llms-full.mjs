#!/usr/bin/env node
// Genera llms-full.txt: el texto visible de cada página del sitemap (sin legales),
// precedido de una cabecera fija escrita a mano (llms-full.template.txt).
// Sirve a los buscadores de IA (ChatGPT, Perplexity, Gemini, Claude…) para leer la web
// entera en un solo fichero y citarla con su URL.
//
// Uso:
//   node scripts/generate-llms-full.mjs <carpeta-web> <dominio> <plantilla> <salida>
//
// La plantilla lleva el marcador {{CONTENT}}, que se sustituye por las páginas.
// Determinista (sin fechas): si no cambia ninguna página, el resultado es idéntico.
// Solo usa Node (sin dependencias), igual que generate-llms.mjs.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [, , root, domainArg, templateFile, outFile] = process.argv;
if (!root || !domainArg || !templateFile || !outFile) {
  console.error('Uso: node generate-llms-full.mjs <carpeta-web> <dominio> <plantilla> <salida>');
  process.exit(1);
}
const domain = domainArg.replace(/\/$/, '');
const LEGAL = /(aviso-legal|legal-notice|lege-oharra|politica-privacidad|privacy-policy|pribatutasun)/;

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');

// Elementos cuyo contenido no es texto de lectura (o se repite por accesibilidad).
const SKIP = new Set(['script', 'style', 'svg', 'noscript', 'template', 'nav', 'form', 'iframe', 'video', 'audio']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'li', 'dt', 'dd', 'tr', 'blockquote', 'figure', 'figcaption', 'ul', 'ol', 'dl', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'hr', 'details', 'summary']);

// Rótulos de interfaz sin contenido propio.
const NOISE = /^(Leer más|Irakurri gehiago|Read more|Ver más|Gehiago ikusi|See more|\+|×)$/i;

const textOf = (html) => {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const src = main ? main[1] : (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? '');
  const out = [];
  const stack = []; // etiquetas abiertas; cada una sabe si salta su contenido
  let skipDepth = 0;
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[5] !== undefined) {
      if (!skipDepth) out.push(decode(m[5]).replace(/\s+/g, ' '));
      continue;
    }
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    if (!closing) {
      if (VOID.has(tag) || m[4] === '/') {
        if (!skipDepth && (tag === 'br' || tag === 'hr')) out.push('\n');
        continue;
      }
      const skip =
        SKIP.has(tag) ||
        /\baria-hidden\s*=\s*["']true["']/i.test(attrs) ||
        /\bclass\s*=\s*["'][^"']*\b(sr-only|visually-hidden|skip-link)\b/i.test(attrs) ||
        /\bhidden\b(?!\s*=\s*["']false)/i.test(attrs.replace(/aria-hidden\s*=\s*["'][^"']*["']/gi, ''));
      stack.push({ tag, skip });
      if (skip) skipDepth++;
      if (!skipDepth) {
        if (/^h[1-3]$/.test(tag)) out.push(`\n\n${'#'.repeat(Number(tag[1]) + 1)} `);
        else if (tag === 'li') out.push('\n- ');
        else if (BLOCK.has(tag)) out.push('\n');
      }
    } else {
      // cierra hasta la etiqueta correspondiente (HTML tolerante)
      let i = stack.length - 1;
      while (i >= 0 && stack[i].tag !== tag) i--;
      if (i < 0) continue;
      while (stack.length > i) {
        const el = stack.pop();
        if (el.skip) skipDepth--;
      }
      if (!skipDepth) out.push(BLOCK.has(tag) ? '\n' : ' '); // separa «+90» de «eventos»
    }
  }
  return out
    .join('')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').replace(/ ([,.;:!?)»”®])/g, '$1').replace(/([(«“]) /g, '$1').trim())
    .filter((l) => !NOISE.test(l))
    .filter((l, i, a) => !(l === '-' || l === '' && a[i - 1] === ''))
    .join('\n')
    .replace(/^(#+ )\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const titleOf = (html) => {
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return t ? decode(t[1]).replace(/\s+/g, ' ').trim() : '';
};
const langOf = (html) => (html.match(/<html\b[^>]*\blang\s*=\s*["']([^"']+)/i)?.[1] ?? '').slice(0, 2);

const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
if (urls.length === 0) {
  console.error('El sitemap no contiene URLs; no se genera nada.');
  process.exit(1);
}
const fileFor = (url) => {
  if (!url.startsWith(domain)) return null;
  const path = url.slice(domain.length);
  const candidates = path.endsWith('/') ? [join(root, path, 'index.html')] : [join(root, path), join(root, path, 'index.html')];
  return candidates.find((f) => existsSync(f)) ?? null;
};

// Orden: castellano, euskera, inglés (como en llms.txt); dentro de cada idioma, el del sitemap.
const rank = (u) => (u.startsWith(`${domain}/eu/`) ? 1 : u.startsWith(`${domain}/en/`) ? 2 : 0);
const pages = [];
for (const url of urls.filter((u) => !LEGAL.test(u)).sort((a, b) => rank(a) - rank(b))) {
  const file = fileFor(url);
  if (!file) {
    console.warn(`Aviso: ${url} está en el sitemap pero no existe en disco; se omite.`);
    continue;
  }
  const html = readFileSync(file, 'utf8');
  const body = textOf(html);
  if (!body) continue;
  pages.push(`---\n\n# ${titleOf(html)}\n\nURL: ${url}\nIdioma: ${langOf(html) || 'es'}\n\n${body}`);
}

const tpl = readFileSync(templateFile, 'utf8');
if (!tpl.includes('{{CONTENT}}')) {
  console.error('La plantilla no contiene {{CONTENT}}.');
  process.exit(1);
}
const out = tpl.replace('{{CONTENT}}', pages.join('\n\n')).replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
writeFileSync(outFile, out);
console.log(`${outFile}: ${pages.length} páginas · ${Math.round(Buffer.byteLength(out) / 1024)} KB`);
