// Side-by-side zoom of the same region in the original vs clone screenshot.
// Usage: node tools/zoom.js <page-width> <x> <y> <w> <h> [scale=3] → reference/diff/zoom.png
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const [, , key, X, Y, W, H, S = '3'] = process.argv;
const [x, y, w, h, s] = [X, Y, W, H, S].map(Number);
const R = path.join(__dirname, '..', 'reference');
const a = PNG.sync.read(fs.readFileSync(path.join(R, 'screenshots', 'frozen', `${key}.png`)));
const b = PNG.sync.read(fs.readFileSync(path.join(R, 'clone-screenshots', `${key}.png`)));
const out = new PNG({ width: w * s * 2 + 10, height: h * s });
out.data.fill(255);
[a, b].forEach((img, k) => {
  for (let yy = 0; yy < h * s; yy++) for (let xx = 0; xx < w * s; xx++) {
    const si = ((y + Math.floor(yy / s)) * img.width + (x + Math.floor(xx / s))) * 4;
    const di = (yy * out.width + xx + k * (w * s + 10)) * 4;
    img.data.copy(out.data, di, si, si + 4);
  }
});
fs.writeFileSync(path.join(R, 'diff', 'zoom.png'), PNG.sync.write(out));
console.log('ok');
