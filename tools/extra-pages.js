// Screenshot pages not in the menu (sitemap-only product page and the 404) — read-only.
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN } = require('./lib');

const OUT = path.join(__dirname, '..', 'reference', 'screenshots', 'extra');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await launch();
  for (const w of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    for (const [name, p] of [['sesion-1x1', '/sesion-1x1'], ['404', '/pagina-inexistente-xyz']]) {
      await page.goto(ORIGIN + p, { waitUntil: 'domcontentloaded' });
      await settle(page);
      await page.screenshot({ path: path.join(OUT, `${name}-${w}.png`), fullPage: true });
      if (w === 1440) {
        fs.writeFileSync(path.join(__dirname, '..', 'reference', 'raw', `${name}.txt`), await page.evaluate(() => document.title + '\n' + document.body.innerText));
        fs.writeFileSync(path.join(__dirname, '..', 'reference', 'raw', `${name}.html`), await page.content());
      }
    }
    await page.close();
  }
  await browser.close();
})();
