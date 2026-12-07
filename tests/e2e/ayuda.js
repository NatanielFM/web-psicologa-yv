// Ayudas compartidas por los tests e2e.
const { execFileSync } = require('child_process');
const path = require('path');
const { expect } = require('@playwright/test');

const PHP = process.env.PHP_BIN || 'php';
const BASE = path.join(__dirname, 'base.php');

/** Deja la base de tests vacía con la semana de 08 a 20 h todos los días. */
function resetear() {
  execFileSync(PHP, [BASE, 'reset']);
}

/** Ejecuta SQL en la base de tests y devuelve las filas. */
function sql(consulta) {
  const salida = execFileSync(PHP, [BASE, 'sql', consulta]).toString();
  return salida ? JSON.parse(salida) : [];
}

/** Abre la ventana desde uno de los botones de la sección "Agendá tu sesión". */
async function abrirDesdeAgendar(page, modalidad) {
  await page.goto('/');
  const item = page.locator(`.acc__item--${modalidad}`);
  await item.locator('summary').click();
  await item.getByRole('button', { name: `Agendar sesión ${modalidad}` }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: 'Elegí el día' })).toBeVisible();
  return dialogo;
}

/** Elige el primer día con lugar y el primer horario; devuelve el inicio ISO elegido. */
async function elegirPrimerHorario(dialogo) {
  await dialogo.locator('.cal__dia:not([disabled])').first().click();
  await expect(dialogo.getByRole('heading', { name: 'Elegí el horario' })).toBeVisible();
  const hora = dialogo.locator('.reserva__hora').first();
  const inicio = await hora.getAttribute('data-inicio');
  await hora.click();
  await expect(dialogo.getByRole('heading', { name: 'Tus datos' })).toBeVisible();
  return inicio;
}

async function completarDatos(dialogo, { nombre = 'Lucía Pérez', telefono = '376 4123456', email = 'lucia@example.com' } = {}) {
  await dialogo.getByLabel('Nombre y apellido').fill(nombre);
  await dialogo.getByLabel('WhatsApp').fill(telefono);
  await dialogo.getByLabel('Email').fill(email);
  await dialogo.getByLabel(/Leí y acepto/).check();
}

const CLAVE_PANEL = 'panel-test-2026'; // la de tests/datos-test.php (CLAVE_PANEL_TEST)

async function entrarAlPanel(page) {
  await page.goto('/admin');
  await page.getByLabel('Contraseña').fill(CLAVE_PANEL);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('.tablero')).toBeVisible();
}

/** Fechas argentinas (AAAA-MM-DD) y conversión a ISO UTC. Argentina: UTC−3 fijo. */
const hoyAr = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const masDias = (fecha, n) => { const [y, m, d] = fecha.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const iso = (fecha, hora) => { const [y, m, d] = fecha.split('-').map(Number); const [h, mi] = hora.split(':').map(Number); return new Date(Date.UTC(y, m - 1, d, h + 3, mi)).toISOString().replace('.000Z', 'Z'); };
const aDb = (isoUtc) => isoUtc.replace('T', ' ').replace('Z', '');

/** Carga un turno directo en la base de tests. */
function cargarTurno({ codigo, nombre, fecha, hora, modalidad = 'PRESENCIAL', estado = 'CONFIRMADO', telefono = '5493764000111', venceEn = null }) {
  const inicio = iso(fecha, hora);
  const fin = new Date(new Date(inicio).getTime() + 50 * 60e3).toISOString().replace('.000Z', 'Z');
  sql(`INSERT INTO turnos (codigo, modalidad, inicio, fin, estado, nombre, telefono, email, monto, vence_en, origen, visto_en)
       VALUES ('${codigo}', '${modalidad}', '${aDb(inicio)}', '${aDb(fin)}', '${estado}', '${nombre}', '${telefono}', '', 50000,
       ${venceEn ? `'${aDb(venceEn)}'` : 'NULL'}, 'PANEL', UTC_TIMESTAMP())`);
  return inicio;
}

/** ¿La web le ofrece ese horario a un paciente nuevo? */
async function seOfrece(page, modalidad, fecha, hora) {
  const r = await (await page.request.get(`/api/disponibilidad?modalidad=${modalidad}&desde=${fecha}&hasta=${fecha}`)).json();
  return (r.dias[fecha] || []).some((h) => h.hora === hora);
}

/** Avanza el tablero hasta la semana que contiene la fecha. */
async function irASemanaDe(page, fecha) {
  for (let i = 0; i < 4 && !(await page.locator(`.dia__cab[data-fecha="${fecha}"]`).count()); i++) {
    await page.getByRole('button', { name: 'Semana siguiente' }).click();
    await page.waitForTimeout(150);
  }
  await expect(page.locator(`.dia__cab[data-fecha="${fecha}"]`)).toBeVisible();
}

module.exports = {
  resetear, sql, abrirDesdeAgendar, elegirPrimerHorario, completarDatos,
  entrarAlPanel, hoyAr, masDias, iso, cargarTurno, seOfrece, irASemanaDe,
};
