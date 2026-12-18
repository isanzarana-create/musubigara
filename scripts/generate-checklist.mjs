#!/usr/bin/env node
/*
  Lista de comprobación de secretaría técnica (PDF A4, una página) en ES/EU/EN → /descargas/.
  El contenido resume la guía publicada; si cambia la guía, actualiza aquí los textos y ejecuta:
    node scripts/generate-checklist.mjs        (a mano; necesita Playwright)
*/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(import.meta.dirname, '..');
const font = (f) => `data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'fonts', f)).toString('base64')}`;

const DOCS = [
  {
    lang: 'es', file: 'lista-comprobacion-secretaria-tecnica-festival.pdf',
    title: 'Secretaría técnica', sub: 'Lista de comprobación para festivales y ciclos culturales',
    phases: [
      ['De 9 a 12 meses antes', ['Objetivos, formato y espacios definidos', 'Presupuesto preliminar por partidas', 'Convocatorias de ayudas que encajan, con sus plazos anotados', 'Comprobado si alguna ayuda hay que solicitarla antes de contratar']],
      ['De 6 a 9 meses antes', ['Bases publicadas (artistas, actividades o voluntariado), con criterios claros', 'Espacios reservados', 'Primera consulta al ayuntamiento sobre permisos y uso del espacio público', 'Solicitudes de financiación presentadas']],
      ['De 3 a 6 meses antes', ['Contratos con artistas y proveedores firmados', 'Por escrito, quién paga sonido, alojamiento y desplazamientos', 'Riders técnicos y de hospitalidad recibidos y revisados', 'Seguro de responsabilidad civil contratado', 'Permisos solicitados y, cuando proceda, plan de autoprotección', 'Plan de comunicación bilingüe e información de accesibilidad']],
      ['El último mes', ['Hojas de ruta, alojamientos y acreditaciones', 'Turnos de voluntariado', 'Reunión de coordinación con seguridad y emergencias', 'Carpeta única con toda la documentación vigente']],
      ['Después del festival', ['Pagos hechos y facturas recogidas', 'Cada factura, vinculada a su partida del presupuesto', 'Datos de público y documentación gráfica', 'Memoria de actividades', 'Cuenta justificativa presentada dentro de plazo']],
    ],
    note: 'Calendario orientativo, no un plazo legal: los plazos reales dependen de cada ayuntamiento y de cada convocatoria.',
    more: 'Guía completa', url: 'musubigara.org/guias/secretaria-tecnica-festival/',
  },
  {
    lang: 'eu', file: 'jaialdi-idazkaritza-teknikoa-egiaztapen-zerrenda.pdf',
    title: 'Idazkaritza teknikoa', sub: 'Jaialdi eta kultur zikloetarako egiaztapen-zerrenda',
    phases: [
      ['9-12 hilabete lehenago', ['Helburuak, formatua eta espazioak zehaztuta', 'Hasierako aurrekontua, partidaka xehatuta', 'Egokitzen diren dirulaguntza-deialdiak, epeak idatzita', 'Egiaztatuta dirulaguntzaren bat kontratatu aurretik eskatu behar den']],
      ['6-9 hilabete lehenago', ['Deialdien oinarriak argitaratuta (artistak, jarduerak edo boluntarioak), irizpide argiekin', 'Espazioak erreserbatuta', 'Udalari lehen kontsulta eginda, baimenei eta espazio publikoaren erabilerari buruz', 'Finantzaketa-eskabideak aurkeztuta']],
      ['3-6 hilabete lehenago', ['Artistekin eta hornitzaileekin egindako kontratuak sinatuta', 'Idatziz jasota nork ordaintzen dituen soinua, ostatua eta joan-etorriak', 'Rider teknikoak eta harrera-riderrak jasota eta berrikusita', 'Erantzukizun zibileko asegurua kontratatuta', 'Baimenak eskatuta eta, behar denean, autobabes-plana prest', 'Komunikazio-plan elebiduna eta irisgarritasunari buruzko informazioa']],
      ['Azken hilabetean', ['Ibilbide-orriak, ostatuak eta akreditazioak', 'Boluntarioen txandak', 'Koordinazio-bilera segurtasun- eta larrialdi-zerbitzuekin', 'Indarrean dagoen dokumentazio guztia karpeta bakar batean']],
      ['Jaialdiaren ondoren', ['Ordainketak eginda eta fakturak bilduta', 'Faktura bakoitza aurrekontuan dagokion partidari lotuta', 'Publikoaren datuak eta irudi-dokumentazioa', 'Jardueren memoria', 'Kontu justifikatzailea epearen barruan aurkeztuta']],
    ],
    note: 'Egutegi hau erreferentzia bat da, ez legezko epe bat: benetako epeak udal eta deialdi bakoitzaren araberakoak dira.',
    more: 'Gida osoa', url: 'musubigara.org/eu/gidak/jaialdi-idazkaritza-teknikoa/',
  },
  {
    lang: 'en', file: 'festival-technical-secretariat-checklist.pdf',
    title: 'Technical secretariat', sub: 'Checklist for festivals and cultural seasons',
    phases: [
      ['9 to 12 months ahead', ['Aims, format and venues defined', 'Preliminary itemised budget', 'Suitable grant calls identified, with their deadlines noted', 'Checked whether any grant must be applied for before contracting']],
      ['6 to 9 months ahead', ['Open-call terms published (artists, activities or volunteers), with clear criteria', 'Venues booked', 'First enquiry to the town council about permits and use of public space', 'Funding applications submitted']],
      ['3 to 6 months ahead', ['Contracts with artists and suppliers signed', 'In writing: who pays for sound, accommodation and travel', 'Technical and hospitality riders received and reviewed', 'Public liability insurance taken out', 'Permits applied for and, where required, a self-protection (emergency) plan', 'Bilingual communication plan and accessibility information']],
      ['The final month', ['Road sheets, accommodation and accreditation', 'Volunteer shifts', 'Coordination meeting with security and emergency services', 'A single folder with all current documents']],
      ['After the festival', ['Payments made and invoices collected', 'Every invoice matched to its budget line', 'Audience figures and photographic record', 'Activity report', 'Expense statement submitted within each call’s deadline']],
    ],
    note: 'This schedule is a reference, not a legal deadline: actual deadlines depend on each town council and each grant call.',
    more: 'Full guide', url: 'musubigara.org/en/guides/festival-technical-secretariat/',
  },
];

const html = (d) => `<!doctype html><html lang="${d.lang}"><head><meta charset="utf-8"><title>${d.title}: ${d.sub} | Musubigara®</title><style>
@font-face{font-family:Inter;font-weight:100 900;src:url(${font('inter-latin-wght-normal.woff2')})}
@font-face{font-family:Plex;font-weight:400;src:url(${font('ibm-plex-mono-latin-400-normal.woff2')})}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{width:210mm;height:296.5mm;padding:11mm 13mm;color:#15120F;background:#fff;font:400 8.6pt/1.4 Plex;display:flex;flex-direction:column;-webkit-print-color-adjust:exact}
h1{font:500 44pt/1 Inter;letter-spacing:-.055em;text-transform:uppercase;white-space:nowrap;margin:5mm 0 2mm -.6mm}
.k{display:flex;justify-content:space-between;font-size:8.6pt;border-bottom:.3mm solid #15120F;padding-bottom:3mm}
.k b{font:500 12pt/1 Inter;letter-spacing:-.02em}.k b sup{font-size:.5em;font-weight:400;line-height:0}
.s{color:#C21838;font-size:10.5pt;margin-bottom:5mm}
section{display:grid;grid-template-columns:48mm 1fr;gap:5mm;border-top:.2mm solid rgba(21,18,15,.3);padding:3.4mm 0;flex:1 1 auto}
h2{font:500 12.5pt/1.15 Inter;letter-spacing:-.025em}
h2 i{display:block;font:400 8.6pt/1.5 Plex;color:#C21838;letter-spacing:0}
li{list-style:none;position:relative;padding-left:6.5mm;margin-bottom:1.7mm;font-size:9.6pt;line-height:1.35}
li::before{content:"";position:absolute;left:0;top:.35mm;width:3.5mm;height:3.5mm;border:.3mm solid #15120F}
footer{border-top:.3mm solid #15120F;padding-top:3mm;display:grid;grid-template-columns:1fr 1fr;gap:8mm;color:#57524A}
a{color:#C21838;text-decoration:none}
</style></head><body>
<p class="k"><b>MUSUBIGARA<sup>®</sup></b><span>musubigara.org</span></p>
<h1>${d.title}</h1><p class="s">${d.sub}</p>
${d.phases.map(([t, l], i) => `<section><h2><i>0${i + 1}</i>${t}</h2><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('')}
<footer><p>${d.note}</p><p>${d.more}:<br><a href="https://${d.url}">${d.url.replace('/guides/', '/guides/<wbr>')}</a><br><a href="mailto:ignacio@musubigara.org">ignacio@musubigara.org</a></p></footer>
</body></html>`;

fs.mkdirSync(path.join(ROOT, 'descargas'), { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
for (const d of DOCS) {
  await p.setContent(html(d));
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.join(ROOT, 'descargas', d.file), preferCSSPageSize: true, printBackground: true, tagged: true });
}
await b.close();
