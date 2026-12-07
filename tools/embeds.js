// Dump embed srcdocs, links, images and block structure from the original (read-only).
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN, PAGES } = require('./lib');

const OUT = path.join(__dirname, '..', 'reference', 'raw');

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [name, p] of Object.entries(PAGES)) {
    await page.goto(ORIGIN + p, { waitUntil: 'domcontentloaded' });
    await settle(page);
    const data = await page.evaluate(() => {
      const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y + scrollY), Math.round(b.width), Math.round(b.height)]; };
      return {
        embeds: [...document.querySelectorAll('iframe')].map((f) => ({ box: r(f), src: f.src, srcdoc: f.srcdoc })),
        links: [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.getAttribute('href'), target: a.target, text: a.innerText.trim(), box: r(a), visible: a.offsetParent !== null })),
        imgs: [...document.querySelectorAll('img')].map((i) => ({ src: i.currentSrc || i.src, srcset: i.srcset, alt: i.alt, box: r(i), visible: i.offsetParent !== null, fit: getComputedStyle(i).objectFit, pos: getComputedStyle(i).objectPosition })),
        bgs: [...document.querySelectorAll('*')].map((e) => [e, getComputedStyle(e).backgroundImage]).filter(([, b]) => b && b !== 'none').map(([e, b]) => ({ tag: e.tagName, cls: e.className.toString().slice(0, 80), bg: b.slice(0, 300), box: r(e) })),
        blocks: [...document.querySelectorAll('section, header, footer, [class*="block"]')].filter((e) => e.offsetParent !== null || e.tagName === 'HEADER').slice(0, 200).map((e) => ({ tag: e.tagName, id: e.id, cls: e.className.toString().slice(0, 120), box: r(e) })),
      };
    });
    fs.writeFileSync(path.join(OUT, `${name}.dom.json`), JSON.stringify(data, null, 1));
    data.embeds.forEach((e, i) => fs.writeFileSync(path.join(OUT, `${name}.embed${i}.html`), e.srcdoc || e.src));
    console.log(name, 'embeds', data.embeds.length, 'links', data.links.length, 'imgs', data.imgs.length, 'bgs', data.bgs.length);
  }
  await browser.close();
})();
