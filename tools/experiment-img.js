// Experiment: does serving the CDN rendition (instead of the full-res file) remove the hero diff?
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default || require('pixelmatch');
const { launch, settle, ORIGIN } = require('./lib');

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const shot = async (url, swap) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (swap) await page.evaluate(() => { document.querySelector('.hero__img img').src = 'https://assets.zyrosite.com/cdn-cgi/image/format=auto,w=768,h=972,fit=crop/ikNzv8EcjYeqo3H4/imagen_hero-93QxVM6oBIZOmrSL.png'; });
    await settle(page);
    await page.waitForTimeout(800);
    return PNG.sync.read(await page.screenshot({ clip: { x: 758, y: 218, width: 566, height: 716 } }));
  };
  const o = await shot(ORIGIN + '/');
  for (const swap of [false, true]) {
    const c = await shot('http://127.0.0.1:8080/', swap);
    const n = pixelmatch(o.data, c.data, null, 566, 716, { threshold: 0.1 });
    console.log(swap ? 'CDN rendition' : 'full-res file', (100 * n / (566 * 716)).toFixed(2) + '%');
  }
  await browser.close();
})();
