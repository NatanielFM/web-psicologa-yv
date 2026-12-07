// v0.1: visual regression, section by section: reference/v0.1/antes/secciones vs despues/secciones.
// Sections touched in v0.1 are reported but expected to change. Output: reference/v0.1/diff/regresion/
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch').default || require('pixelmatch');

const R = path.join(__dirname, '..', 'reference', 'v0.1');
const OUT = path.join(R, 'diff', 'regresion');
fs.mkdirSync(OUT, { recursive: true });
const TOUCHED = /-(porque|trabajo|testimonios|escribime)-/;
let bad = 0;
for (const f of fs.readdirSync(path.join(R, 'antes', 'secciones')).sort()) {
  const a = PNG.sync.read(fs.readFileSync(path.join(R, 'antes', 'secciones', f)));
  const b = PNG.sync.read(fs.readFileSync(path.join(R, 'despues', 'secciones', f)));
  const touched = TOUCHED.test(f);
  let msg;
  if (a.width !== b.width || a.height !== b.height) msg = `tamaño ${a.width}x${a.height} → ${b.width}x${b.height}`;
  else {
    const out = new PNG({ width: a.width, height: a.height });
    const n = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 });
    if (n) fs.writeFileSync(path.join(OUT, f), PNG.sync.write(out));
    msg = `${n} px (${((100 * n) / (a.width * a.height)).toFixed(3)} %)`;
    if (n === 0) msg = 'idéntica';
  }
  if (!touched && msg !== 'idéntica') bad++;
  console.log(`${touched ? 'modificada' : (msg === 'idéntica' ? 'OK        ' : 'REGRESIÓN ')} ${f.padEnd(40)} ${msg}`);
}
console.log(bad ? `\n${bad} secciones no tocadas cambiaron` : '\nTodas las secciones no tocadas son idénticas');
process.exit(bad ? 1 : 0);
