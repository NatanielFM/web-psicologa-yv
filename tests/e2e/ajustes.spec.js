// Disponibilidad y configuración desde el panel, en desktop y mobile.
const { test, expect } = require('@playwright/test');
const { resetear, sql, entrarAlPanel, hoyAr, masDias, cargarTurno, seOfrece } = require('./ayuda');

test.beforeEach(() => resetear());

const NOMBRES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const nombreDia = (fecha) => NOMBRES[new Date(fecha + 'T12:00:00Z').getUTCDay()];

test('edición de la semana tipo: cambia lo que se ofrece y avisa de los turnos que quedan afuera', async ({ page }) => {
  const dia = masDias(hoyAr(), 3);
  cargarTurno({ codigo: 'YV-5001', nombre: 'Turno de la Tarde', fecha: dia, hora: '16:00' });
  expect(await seOfrece(page, 'PRESENCIAL', dia, '10:00')).toBe(true);
  expect(await seOfrece(page, 'VIRTUAL', dia, '10:00')).toBe(true);

  await entrarAlPanel(page);
  await page.getByRole('button', { name: 'Horarios' }).click();
  const seccion = page.locator('.dia-tipo', { has: page.getByRole('heading', { name: nombreDia(dia), exact: true }) });
  await seccion.getByLabel('Hasta').fill('12:00');
  await seccion.getByLabel('Virtual').uncheck();
  await expect(page.getByText('Tenés cambios sin guardar.')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar horarios' }).click();
  await expect(page.getByText('Horarios guardados.')).toBeVisible();

  // Los pacientes ven el cambio enseguida.
  expect(await seOfrece(page, 'PRESENCIAL', dia, '10:00')).toBe(true);
  expect(await seOfrece(page, 'PRESENCIAL', dia, '14:00')).toBe(false);
  expect(await seOfrece(page, 'VIRTUAL', dia, '10:00')).toBe(false);

  // El turno de las 16:00 no se borra: se avisa.
  await expect(page.getByText('Estos turnos quedan fuera de tu disponibilidad actual.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turno de la Tarde' })).toBeVisible();
  expect(sql("SELECT estado FROM turnos WHERE codigo = 'YV-5001'")[0].estado).toBe('CONFIRMADO');

  // Agregar una segunda franja y una que se pisa: el servidor la rechaza y no cambia nada.
  await seccion.getByRole('button', { name: /Agregar horario/ }).click();
  await seccion.locator('.franja').nth(1).getByLabel('Desde').fill('11:00');
  await page.getByRole('button', { name: 'Guardar horarios' }).click();
  await expect(page.getByRole('alert')).toContainText('tiene dos franjas que se pisan');
  expect(await seOfrece(page, 'PRESENCIAL', dia, '14:00')).toBe(false);
});

test('bloquear y desbloquear días', async ({ page }) => {
  const dia = masDias(hoyAr(), 3);
  await entrarAlPanel(page);
  await page.getByRole('button', { name: 'Horarios' }).click();
  const form = page.locator('.bloqueo-form');
  await form.getByLabel('Desde', { exact: true }).fill(dia);
  await form.getByLabel('Hasta (inclusive)').fill(dia);
  await form.getByLabel(/Motivo/).fill('Feriado');
  await form.getByRole('button', { name: 'Bloquear' }).click();
  await expect(page.getByText('Bloqueo guardado')).toBeVisible();
  await expect(page.locator('.bloqueo')).toContainText('Feriado');
  expect(await seOfrece(page, 'PRESENCIAL', dia, '10:00')).toBe(false);

  // Solo unas horas del día siguiente.
  const otro = masDias(dia, 1);
  await form.getByLabel('Desde', { exact: true }).fill(otro);
  await form.getByLabel('Solo algunas horas de ese día').check();
  await form.getByLabel('De', { exact: true }).fill('14:00');
  await form.getByLabel('A', { exact: true }).fill('16:00');
  await form.getByRole('button', { name: 'Bloquear' }).click();
  await expect(page.locator('.bloqueo')).toHaveCount(2);
  expect(await seOfrece(page, 'PRESENCIAL', otro, '14:00')).toBe(false);
  expect(await seOfrece(page, 'PRESENCIAL', otro, '16:00')).toBe(true);

  await page.locator('.bloqueo', { hasText: 'Feriado' }).getByRole('button', { name: /Quitar/ }).click();
  await expect(page.locator('.bloqueo')).toHaveCount(1);
  expect(await seOfrece(page, 'PRESENCIAL', dia, '10:00')).toBe(true);
});

test('ajustes: precios y datos de transferencia llegan a la reserva; los errores se marcan', async ({ page }) => {
  await entrarAlPanel(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByLabel('Sesión virtual').fill('60000');
  await page.getByLabel('Alias').fill('nuevo.alias.mp');
  await page.getByLabel('CVU').fill('123');
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await expect(page.getByText('El CVU tiene 22 números.')).toBeVisible();
  await expect(page.getByLabel('CVU')).toBeFocused();
  expect((await (await page.request.get('/api/reserva')).json()).precio_virtual).toBe(50000);

  await page.getByLabel('CVU').fill('0000003100000000000009');
  await page.getByRole('button', { name: 'Guardar ajustes' }).click();
  await expect(page.getByText('Ajustes guardados.')).toBeVisible();
  expect((await (await page.request.get('/api/reserva')).json()).precio_virtual).toBe(60000);

  // Una reserva virtual nueva muestra los datos nuevos.
  const dias = (await (await page.request.get('/api/disponibilidad?modalidad=VIRTUAL')).json()).dias;
  const inicio = dias[Object.keys(dias)[0]][0].inicio;
  const r = await (await page.request.post('/api/turnos', { data: { modalidad: 'VIRTUAL', inicio, nombre: 'Prueba Ajustes', telefono: '3764123456', email: 'p@example.com', acepta_privacidad: true } })).json();
  expect([r.monto, r.pago.alias, r.pago.cvu]).toEqual([60000, 'nuevo.alias.mp', '0000003100000000000009']);
});
