// v0.1: 1200w WebP of each note from the full-size PNG (Chrome canvas encoder, no extra deps).
const fs = require('fs');
const path = require('path');
const { launch } = require('./lib');
const IMG = path.join(__dirname, '..', 'assets', 'img');
(async () => {
  const browser = await launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:8080/');
  for (const f of fs.readdirSync(IMG).filter((f) => /^nota-.*\.png$/.test(f))) {
    const url = await page.evaluate(async (src) => {
      const img = new Image(); img.src = src; await img.decode();
      const w = 1200, h = Math.round(img.naturalHeight * w / img.naturalWidth);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
      return `${h}|` + c.toDataURL('image/webp', 0.9);
    }, '/assets/img/' + f);
    const [h, data] = url.split('|');
    const out = path.join(IMG, 'r', f.replace('.png', `-1200x${h}.webp`));
    fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
    console.log(path.basename(out), fs.statSync(out).size);
  }
  await browser.close();
})();
