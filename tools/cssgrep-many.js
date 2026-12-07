// Run cssgrep for several patterns and write all results to one file.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , css, out, ...pats] = process.argv;
const res = pats.map((p) => `===== ${p}\n` + execFileSync(process.execPath, [path.join(__dirname, 'cssgrep.js'), css, p, '120'], { encoding: 'utf8', maxBuffer: 1e8 })).join('\n');
fs.writeFileSync(out, res);
console.log(res.length);
