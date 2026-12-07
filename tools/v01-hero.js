// v0.1 parte 2: capturas del hero (viewport) antes/después de los botones de contacto.
// Usage: node tools/v01-hero.js <antes|despues> [base=http://127.0.0.1:8080]
// Output: reference/v0.1/contacto/<tag>/hero-<w>.png
const fs = require('fs');
const path = require('path');
const { launch, settle } = require('./lib');

const tag = process.argv[2];
if (!['antes', 'despues'].includes(tag)) throw new Error('tag must be antes|despues');
const BASE = process.argv[3] || 'http://127.0.0.1:8080';
const OUT = path.join(__dirname, '..', 'reference', 'v0.1', 'contacto', tag);
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await launch();
  for (const [w, h] of [[1440, 900], [768, 1024], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'html{scrollbar-width:none}' });
    await page.mouse.move(0, 0);
    await settle(page);
    await page.screenshot({ path: path.join(OUT, `hero-${w}.png`), animations: 'disabled' });
    await page.close();
  }
  await browser.close();
  console.log('ok', OUT);
})();
