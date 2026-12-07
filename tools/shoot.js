// Full-page screenshots of every page at every width.
// Usage: node tools/shoot.js [baseUrl] [outDir]   (defaults: original site -> reference/screenshots)
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN, PAGES, WIDTHS } = require('./lib');

const base = process.argv[2] || ORIGIN;
const out = path.resolve(process.argv[3] || path.join(__dirname, '..', 'reference', 'screenshots'));
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await launch();
  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    for (const [name, p] of Object.entries(PAGES)) {
      await page.goto(base + p, { waitUntil: 'domcontentloaded' });
      await settle(page);
      const file = path.join(out, `${name}-${w}.png`);
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled' });
      console.log(file, await page.evaluate(() => document.documentElement.scrollHeight));
    }
    await page.close();
  }
  await browser.close();
})();
