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

module.exports = { resetear, sql, abrirDesdeAgendar, elegirPrimerHorario, completarDatos };
