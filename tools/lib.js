// Shared helpers: headed Chromium on the second monitor (X=-1920, detected via System.Windows.Forms.Screen).
const { chromium } = require('playwright');

const WIN = ['--window-position=-1920,0', '--window-size=1920,1040'];
const ORIGIN = 'https://yamilavolpepsico.com';
const PAGES = { home: '/', herramientas: '/herramientas', escribime: '/escribime' };
const WIDTHS = [1440, 1280, 1024, 768, 390, 360];

async function launch() {
  // Playwright's bundled chromium-1255 fails with a Windows side-by-side error here; system Chrome works.
  return chromium.launch({ headless: false, channel: 'chrome', args: WIN });
}

// Scroll to the bottom in steps so lazy content loads, then back to the top.
async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  let last = 0;
  for (let i = 0; i < 60; i++) {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.evaluate((y) => window.scrollTo(0, y), Math.min(last + 500, h));
    await page.waitForTimeout(150);
    last += 500;
    if (last >= h) break;
  }
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
}

module.exports = { launch, settle, ORIGIN, PAGES, WIDTHS };
