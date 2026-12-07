// Structural + style extraction from the original (read-only). Writes reference/raw/<page>.layout.json
const fs = require('fs');
const path = require('path');
const { launch, settle, ORIGIN, PAGES } = require('./lib');

const OUT = path.join(__dirname, '..', 'reference', 'raw');
const W = Number(process.argv[2] || 1440);

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: W, height: 900 } });
  for (const [name, p] of Object.entries(PAGES)) {
    await page.goto(ORIGIN + p, { waitUntil: 'domcontentloaded' });
    await settle(page);
    const data = await page.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return [+(b.x).toFixed(1), +(b.y + scrollY).toFixed(1), +(b.width).toFixed(1), +(b.height).toFixed(1)]; };
      const pick = (el, props) => { const cs = getComputedStyle(el); return Object.fromEntries(props.map((k) => [k, cs.getPropertyValue(k)])); };
      const TXT = ['font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-align', 'color', 'text-decoration-line'];
      const BOX = ['background-color', 'background-image', 'padding', 'margin', 'border', 'border-radius', 'box-shadow', 'max-width', 'gap', 'display', 'position', 'top', 'z-index', 'opacity', 'transform', 'rotate'];
      const clean = (html) => html.replace(/ srcset="[^"]*"/g, '').replace(/ data-v-[a-z0-9]+=""/g, '').replace(/<!--[\[\]]?-->/g, '');
      const headStyles = [...document.querySelectorAll('head style')].map((s) => s.textContent).filter((t) => t.length < 20000);
      const rootVars = {};
      for (const el of [document.documentElement, document.body, ...document.querySelectorAll('[class*="page"], main, #app > div')]) {
        const s = el.getAttribute('style'); if (s) rootVars[el.tagName + '.' + el.className.toString().slice(0, 40)] = s;
      }
      const blocks = [...document.querySelectorAll('.block, header, footer, [class*="block-header"], [class*="block--"]')].filter((b, i, a) => !a.some((o) => o !== b && o.contains(b) && o.matches('.block')))
        .map((b) => ({
          tag: b.tagName, id: b.id, cls: b.className.toString(), style: b.getAttribute('style'), box: box(b), css: pick(b, BOX),
          layout: [...b.querySelectorAll('.block-layout')].map((l) => ({ cls: l.className.toString(), style: l.getAttribute('style'), box: box(l), css: pick(l, ['grid-template-rows', 'grid-template-columns', 'padding', 'max-width', 'min-height']) })),
          bg: [...b.querySelectorAll('.block-background')].map((g) => ({ style: g.getAttribute('style'), css: pick(g, ['background-color', 'background-image']), html: clean(g.innerHTML).slice(0, 600) })),
          elements: [...b.querySelectorAll('.layout-element')].map((e) => ({
            cls: e.className.toString(), style: e.getAttribute('style'), box: box(e), visible: e.offsetParent !== null,
            comp: (e.querySelector('.layout-element__component') || e).className.toString(),
            html: clean(e.innerHTML).slice(0, 4000),
            texts: [...e.querySelectorAll('h1,h2,h3,h4,h5,h6,p,a,span,li,button,label,input,textarea')].filter((t) => t.offsetParent !== null).map((t) => ({ tag: t.tagName, text: (t.innerText || t.value || '').slice(0, 80), box: box(t), css: pick(t, TXT.concat(['margin', 'padding', 'background-color', 'border', 'border-radius'])) })),
          })),
        }));
      return { title: document.title, headStyles, rootVars, bodyCss: pick(document.body, TXT.concat(BOX)), blocks, scrollHeight: document.documentElement.scrollHeight };
    });
    fs.writeFileSync(path.join(OUT, `${name}.layout-${W}.json`), JSON.stringify(data, null, 1));
    console.log(name, W, 'blocks', data.blocks.length, data.blocks.map((b) => `${b.tag}#${b.id}[${b.box}]`).join(' | '));
  }
  await browser.close();
})();
