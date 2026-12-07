// Find the width where the original switches between its desktop and mobile layouts.
const { launch, ORIGIN } = require('./lib');

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.goto(ORIGIN + '/', { waitUntil: 'networkidle' });
  const probe = () => page.evaluate(() => {
    const vis = (e) => e && e.offsetParent !== null;
    const logos = [...document.querySelectorAll('img[alt*="logo"]')].map(vis);
    const hero = [...document.querySelectorAll('img')].filter((i) => i.src.includes('imagen_hero')).map(vis);
    return JSON.stringify({ logos, hero, h: document.documentElement.scrollHeight });
  });
  let prev = null;
  for (let w = 1440; w >= 300; w -= 1) {
    await page.setViewportSize({ width: w, height: 900 });
    const s = await probe();
    if (s !== prev) console.log(w, s);
    prev = s;
    if (w > 1000) w -= 9; // coarse above 1000px; every px below
  }
  await browser.close();
})();
