// Read-only survey of the original: raw HTML, network resources and text per page.
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN, PAGES } = require('./lib');

const OUT = path.join(__dirname, '..', 'reference', 'raw');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  for (const [name, p] of Object.entries(PAGES)) {
    const reqs = [];
    const onReq = (r) => reqs.push({ url: r.url(), type: r.resourceType() });
    page.on('request', onReq);
    await page.goto(ORIGIN + p, { waitUntil: 'domcontentloaded' });
    await settle(page);
    page.off('request', onReq);
    fs.writeFileSync(path.join(OUT, `${name}.html`), await page.content());
    fs.writeFileSync(path.join(OUT, `${name}.requests.json`), JSON.stringify(reqs, null, 1));
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await page.evaluate(() => document.body.innerText));
    console.log(name, reqs.length, await page.evaluate(() => document.documentElement.scrollHeight));
  }
  await browser.close();
})();
