// Experiment: which CSS reproduces the original's grayscale text antialiasing? Measures one section crop.
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default || require('pixelmatch');
const { launch, settle, ORIGIN } = require('./lib');

const VARIANTS = {
  none: '',
  bgLayer: `.section{background:none}.section::before{content:"";position:absolute;inset:0;z-index:13;background:var(--bg);backface-visibility:hidden}.grid{position:relative;z-index:14}`,
};

(async () => {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  const clip = { x: 0, y: 2266, width: 375, height: 600 };
  const shot = async (url, css) => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (css) await page.addStyleTag({ content: css });
    await settle(page);
    await page.waitForTimeout(800);
    return PNG.sync.read(await page.screenshot({ clip, fullPage: true }));
  };
  const o = await shot(ORIGIN + '/');
  for (const [k, css] of Object.entries(VARIANTS)) {
    const c = await shot('http://127.0.0.1:8080/', css);
    const n = pixelmatch(o.data, c.data, null, clip.width, clip.height, { threshold: 0.1 });
    console.log(k, (100 * n / (clip.width * clip.height)).toFixed(2) + '%');
  }
  await browser.close();
})();
