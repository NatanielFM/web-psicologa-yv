// Download every asset of the original at full resolution into assets/, and record origins.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'public');
const A = 'https://assets.zyrosite.com/ikNzv8EcjYeqo3H4/';
const GF = (fam, w) => `https://cdn.zyrosite.com/u1/google-fonts/font-file?family=${fam}:wght@${w}&subset=latin&display=swap`;

const files = {
  'assets/img/logo.svg': A + 'recurso-1-RK8UIjldJgWgBzv7.svg',
  'assets/img/hero.png': A + 'imagen_hero-93QxVM6oBIZOmrSL.png',
  'assets/img/nota-1-miras-alrededor.png': A + 'recurso-1-3x-8-oeMLymGqMZUM6ZCh.png',
  'assets/img/nota-2-mas-seguro.png': A + 'recurso-3-3x-uFlEYwYmLwRykJhD.png',
  'assets/img/nota-3-la-comida.png': A + 'recurso-2-3x-HgRrzn0yUiAGIEQP.png',
  'assets/img/foto-2021.png': A + 'mesa-de-trabajo-12-cgaIQ3tN6ROo4iDW.png',
  'assets/img/foto-2024.png': A + 'mesa-de-trabajo-22-4xREWn9tOPAYzZV8.png',
  'assets/img/foto-2026-auditorio.png': A + 'mesa-de-trabajo-32-Ed1utBBOkLH8zWlS.png',
  'assets/img/foto-2026-sillon.png': A + 'mesa-de-trabajo-321-2UGxwVnH5OqVY3c4.png',
  'assets/img/burbuja-plato.png': A + 'recurso-5-3x-fDoyV1WR1quT02nT.png',
  'assets/img/burbuja-nube.png': A + 'recurso-6-3x-cOAnUsO7I46NpVr3.png',
  'assets/img/burbuja-sillon.png': A + 'recurso-7-3x-4HmhapUoLtJ0kDV4.png',
  'assets/img/testimonio-1.jpg': A + 'mesa-de-trabajo-4231-lkPBEN7gbjU6I4bx.jpg',
  'assets/img/testimonio-2.jpg': A + 'mesa-de-trabajo-3231-4XNLOmWr6wrtFCz4.jpg',
  'assets/img/testimonio-3.jpg': A + 'mesa-de-trabajo-2231-5l9dLkfYeZe9slfM.jpg',
  'assets/img/testimonio-4.jpg': A + 'mesa-de-trabajo-1231-Rw54sQyagMfEuVJd.jpg',
  'assets/img/libros/repisa.png': A + 'repisa_3-y5L2ExwR26vLFCft.png',
  'assets/img/libros/lomo-1-la-palabra-magica.png': A + 'lomo_libro1-F1C8gDHcpUZpnSOY.png',
  'assets/img/libros/lomo-2-recurso-1.png': A + 'lomo_libro_2-lOMp31igvr4Quqmz.png',
  'assets/img/libros/lomo-3-recurso-2.png': A + 'lomo_libro_3-hdbAL4s4HNFWloDM.png',
  'assets/img/libros/lomo-4-antes-de-que-se-enfrie.png': A + 'lomo_libro_4-fFgEzW1HwW9zx9bE.png',
  'assets/img/libros/lomo-5-las-cosas-por-limpiar.png': A + 'lomo_libro_5-euBrU0kfA0LGPx3n.png',
  'assets/img/libros/lomo-6-dias-sin-ti.png': A + 'lomo_libro_6-OxoscwNbjMVYpjz6.png',
  'assets/img/libros/lomo-7-romper-el-circulo.png': A + 'lomo_libro_7-AFzk5VtfrR1ODBxp.png',
  'assets/img/libros/lomo-8-habitos-atomicos.png': A + 'lomo_libro_8-tjbkqUbVs4I9ObO1.png',
  'assets/fonts/crimson-pro-regular.woff2': A + 'Crimson%20Pro%20Regular.woff2',
  'assets/fonts/crimson-pro-bold-italic.woff2': A + 'Crimson%20Pro%20Bold%20Italic.woff2',
  'assets/fonts/poppins-400-latin.woff2': GF('Poppins', 400),
  'assets/fonts/poppins-500-latin.woff2': GF('Poppins', 500),
  'assets/fonts/poppins-600-latin.woff2': GF('Poppins', 600),
  'assets/fonts/poppins-700-latin.woff2': GF('Poppins', 700),
  'assets/fonts/inter-300-latin.woff2': GF('Inter', 300),
  'assets/fonts/inter-400-latin.woff2': GF('Inter', 400),
  'assets/fonts/inter-700-latin.woff2': GF('Inter', 700),
};

(async () => {
  const manifest = [];
  for (const [dest, url] of Object.entries(files)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(path.join(ROOT, dest)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, dest), buf);
    manifest.push({ file: dest, source: url, bytes: buf.length, type: res.headers.get('content-type') });
    console.log(dest, buf.length, res.headers.get('content-type'));
  }
  fs.writeFileSync(path.join(__dirname, '..', 'reference', 'assets-manifest.json'), JSON.stringify(manifest, null, 1));
})();
