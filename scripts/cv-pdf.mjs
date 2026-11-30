// PDF životopisů z HTML zdrojů v cv/ (A4, 1 strana) → public/ (web je nabízí ke stažení v Kontaktu).
//
//   npm run cv:pdf
//
// Chromium z Playwrightu, stejně jako Chrome --headless --print-to-pdf --no-pdf-header-footer (původní postup
// z macOS v hlavičce HTML). Písmo Inter se načítá z Google Fonts (potřeba síť). Kontroluje, že obsah hlavního
// sloupce i boční lišty se vejde na A4 (přetečení se v PDF ořízne) a že PDF má právě 1 stranu.
// Texty drž v souladu se src/data/cv.ts.
import { chromium } from 'playwright';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..');
const jobs = [
  ['cv/Antonin_Pecka_CV_CS.html', 'public/Antonin_Pecka_CV.pdf'],
  ['cv/Antonin_Pecka_CV_EN.html', 'public/Antonin_Pecka_CV_EN.pdf'],
];
const browser = await chromium.launch();
let fail = false;
for (const [src, out] of jobs) {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 } });
  await page.goto(pathToFileURL(join(root, src)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  const fit = await page.evaluate(() => {
    const h = document.body.clientHeight;
    return { page: h, main: document.querySelector('main').scrollHeight, aside: document.querySelector('aside').scrollHeight, inter: document.fonts.check('600 12px Inter') };
  });
  await page.pdf({ path: join(root, out), preferCSSPageSize: true, printBackground: true });
  const pages = (readFileSync(join(root, out), 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  const ok = pages === 1 && fit.main <= fit.page && fit.aside <= fit.page && fit.inter;
  if (!ok) fail = true;
  console.log(`${out}: ${pages} str., ${Math.round(statSync(join(root, out)).size / 1024)} KB, obsah ${fit.main} / ${fit.aside} px z ${fit.page}, Inter ${fit.inter} → ${ok ? 'OK' : 'CHYBA'}`);
  await page.close();
}
await browser.close();
process.exit(fail ? 1 : 0);
