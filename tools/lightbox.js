// Record the image lightbox of the original (read-only): DOM, styles, navigation, close.
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN } = require('./lib');
const OUT = path.join(__dirname, '..', 'reference', 'interactions');

(async () => {
  const browser = await launch();
  const log = {};
  for (const w of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
    await settle(page);
    const img = page.locator('#sobre-mi img[src*="mesa-de-trabajo-12"]').filter({ visible: true }).first();
    await img.scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
    await img.click({ force: true }); await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `lightbox-${w}.png`) });
    log[w] = await page.evaluate(() => {
      const cand = [...document.querySelectorAll('body *')].filter((e) => { const cs = getComputedStyle(e); return cs.position === 'fixed' && e.getBoundingClientRect().width > 200; });
      const root = cand[0];
      if (!root) return null;
      const st = (e) => { const cs = getComputedStyle(e); const b = e.getBoundingClientRect(); return { tag: e.tagName, cls: e.className.toString(), box: [b.x, b.y, b.width, b.height].map(Math.round), bg: cs.backgroundColor, z: cs.zIndex, color: cs.color, objectFit: cs.objectFit, pad: cs.padding, font: cs.font, opacity: cs.opacity, transition: cs.transition, src: e.currentSrc || '' }; };
      return { html: root.outerHTML.replace(/ data-v-[a-z0-9]+=""/g, '').replace(/ srcset="[^"]*"/g, '').slice(0, 5000), nodes: [root, ...root.querySelectorAll('*')].slice(0, 40).map(st), bodyOverflow: getComputedStyle(document.body).overflow };
    });
    const next = page.locator('.lightbox button').filter({ visible: true });
    log[w + '_buttons'] = await next.evaluateAll((bs) => bs.map((b) => ({ cls: b.className, label: b.getAttribute('aria-label') || b.title || b.innerText, box: b.getBoundingClientRect().toJSON(), html: b.innerHTML.slice(0, 600) })));
    const right = page.locator('.lightbox button[class*="right"], .lightbox button[class*="next"]').filter({ visible: true }).first();
    if (await right.count()) { await right.click({ timeout: 5000 }); await page.waitForTimeout(800); await page.screenshot({ path: path.join(OUT, `lightbox-${w}-next.png`) }); log[w + '_afterNext'] = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => getComputedStyle(i.closest('[style]') || i).position && i.getBoundingClientRect().width > 300 && i.getBoundingClientRect().top < 900).map((i) => i.currentSrc.replace(/.*\//, ''))); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(700);
    log[w + '_afterEsc'] = await page.evaluate(() => [...document.querySelectorAll('body *')].some((e) => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().width > 200));
    await page.close();
  }
  fs.writeFileSync(path.join(OUT, 'lightbox.json'), JSON.stringify(log, null, 1));
  await browser.close();
  console.log(JSON.stringify(log, null, 1).slice(0, 7000));
})();
