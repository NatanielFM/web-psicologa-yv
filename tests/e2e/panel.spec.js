// Panel /admin, en desktop y mobile (ver playwright.config.js).
const { test, expect } = require('@playwright/test');
const { resetear, sql, entrarAlPanel, hoyAr, masDias, iso, cargarTurno, seOfrece, irASemanaDe } = require('./ayuda');

test.beforeEach(() => resetear());

/** Un día (lunes a sábado) con al menos 2 días de margen, para que el día siguiente caiga en la misma semana. */
function diaDePrueba() {
  let d = masDias(hoyAr(), 2);
  const domingo = (f) => new Date(f + 'T12:00:00Z').getUTCDay() === 0;
  if (domingo(d)) d = masDias(d, 1);
  return d;
}

/** Mueve el turno: arrastrando en desktop, con «Mover a…» en el celular. */
async function mover(page, isMobile, nombre, fecha, hora) {
  const tarjeta = page.locator('.tarjeta', { hasText: nombre });
  if (!isMobile) {
    await tarjeta.dragTo(page.locator(`.zona--libre[data-inicio="${iso(fecha, hora)}"]`));
  } else {
    await tarjeta.click();
    await page.getByRole('button', { name: 'Mover a…' }).click();
    await page.locator('#mover-fecha').fill(fecha);
    await page.locator('#mover-fecha').dispatchEvent('change');
    await page.getByRole('dialog').locator('.hora', { hasText: hora }).click();
  }
  await expect(page.getByText('Tenés 1 cambio sin guardar')).toBeVisible();
}

test('login: contraseña incorrecta y bloqueo después de varios intentos', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveTitle(/Panel/);
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex');
  for (let i = 1; i <= 5; i++) {
    await page.getByLabel('Contraseña').fill('no-es-esta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toContainText(i < 5 ? 'La contraseña no es correcta.' : '');
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  }
  await page.getByLabel('Contraseña').fill('panel-test-2026');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('Demasiados intentos fallidos. Probá de nuevo en');
  await expect(page.locator('.tablero')).toHaveCount(0);

  // Pasado el bloqueo (se simula borrando los intentos), entra.
  sql('DELETE FROM login_intentos');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('.tablero')).toBeVisible();
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByLabel('Contraseña')).toBeVisible();
  expect((await page.request.get('/api/admin/semana')).status()).toBe(401);
});

test('criterio de Mauro: mover y guardar cambia lo que ven los pacientes; descartar no', async ({ page, isMobile }) => {
  const d12 = diaDePrueba();
  const d13 = masDias(d12, 1);
  cargarTurno({ codigo: 'YV-1212', nombre: 'Mauro Gómez', fecha: d12, hora: '18:00' });

  // Un cliente nuevo no ve el 12 a las 18:00.
  expect(await seOfrece(page, 'PRESENCIAL', d12, '18:00')).toBe(false);
  expect(await seOfrece(page, 'PRESENCIAL', d13, '18:00')).toBe(true);

  await entrarAlPanel(page);
  await irASemanaDe(page, d12);

  // Mueve pero descarta: nada cambia para los clientes.
  await mover(page, isMobile, 'Mauro Gómez', d13, '18:00');
  expect(await seOfrece(page, 'PRESENCIAL', d12, '18:00')).toBe(false);
  expect(await seOfrece(page, 'PRESENCIAL', d13, '18:00')).toBe(true);
  await page.getByRole('button', { name: 'Descartar' }).click();
  await expect(page.getByText('Tenés 1 cambio sin guardar')).toBeHidden();
  expect(await seOfrece(page, 'PRESENCIAL', d12, '18:00')).toBe(false);
  expect(await seOfrece(page, 'PRESENCIAL', d13, '18:00')).toBe(true);

  // Mueve y guarda: ahora el 12 a las 18:00 está libre y el 13 no.
  await mover(page, isMobile, 'Mauro Gómez', d13, '18:00');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: 'Cambios guardados' })).toBeVisible();
  const aviso = decodeURIComponent(await dialogo.getByRole('link', { name: /Avisar por WhatsApp/ }).getAttribute('href'));
  expect(aviso).toContain('https://wa.me/5493764000111?text=Hola Mauro Gómez, te escribo para avisarte que tu turno presencial pasó al ');
  expect(aviso).toContain('a las 18:00');
  await dialogo.getByRole('button', { name: 'Listo' }).click();

  expect(await seOfrece(page, 'PRESENCIAL', d12, '18:00')).toBe(true);
  expect(await seOfrece(page, 'PRESENCIAL', d13, '18:00')).toBe(false);
  await expect(page.locator(`.dia__cab[data-fecha="${d13}"] + .dia__cuerpo .tarjeta`, { hasText: 'Mauro Gómez' })).toBeVisible();
});

test('mover a un horario fuera de la disponibilidad pide confirmación; a uno ocupado no se puede', async ({ page }) => {
  const dia = diaDePrueba();
  cargarTurno({ codigo: 'YV-2001', nombre: 'Ana Ruiz', fecha: dia, hora: '10:00' });
  cargarTurno({ codigo: 'YV-2002', nombre: 'Beto Sosa', fecha: dia, hora: '11:00', telefono: '5493764000222' });
  await entrarAlPanel(page);
  await irASemanaDe(page, dia);

  // A las 21:00 no hay franja: se puede, con advertencia.
  await page.locator('.tarjeta', { hasText: 'Ana Ruiz' }).click();
  await page.getByRole('button', { name: 'Mover a…' }).click();
  await page.locator('#mover-hora').fill('21:00');
  await page.getByRole('button', { name: 'Usar este horario' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: 'Fuera de tu disponibilidad' })).toBeVisible();
  await dialogo.getByRole('button', { name: 'Guardar igual' }).click();
  await expect(page.getByRole('heading', { name: 'Cambios guardados' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Listo' }).click();
  expect(sql("SELECT TIME(CONVERT_TZ(inicio, '+00:00', '-03:00')) AS h FROM turnos WHERE codigo = 'YV-2001'")[0].h).toBe('21:00:00');

  // Sobre el horario de Beto: el servidor lo rechaza y no se guarda nada.
  await page.locator('.tarjeta', { hasText: 'Ana Ruiz' }).click();
  await page.getByRole('button', { name: 'Mover a…' }).click();
  await page.locator('#mover-hora').fill('11:20');
  await page.getByRole('button', { name: 'Usar este horario' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('heading', { name: 'No se pudieron guardar los cambios' })).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('ya está el turno de Beto Sosa');
  await page.getByRole('dialog').getByRole('button', { name: 'Entendido' }).click();
  await page.getByRole('button', { name: 'Descartar' }).click();
  expect(sql("SELECT TIME(CONVERT_TZ(inicio, '+00:00', '-03:00')) AS h FROM turnos WHERE codigo = 'YV-2001'")[0].h).toBe('21:00:00');
});

test('reserva virtual confirmada desde el panel al marcar el pago', async ({ page }) => {
  const r = await page.request.get('/api/disponibilidad?modalidad=VIRTUAL');
  const dias = (await r.json()).dias;
  const inicio = dias[Object.keys(dias)[0]][0].inicio;
  const reserva = await page.request.post('/api/turnos', { data: { modalidad: 'VIRTUAL', inicio, nombre: 'Lucía Pérez', telefono: '376 4123456', email: 'lucia@example.com', acepta_privacidad: true } });
  const { codigo } = await reserva.json();

  await entrarAlPanel(page);
  await expect(page.getByRole('button', { name: '1 nuevo' })).toBeVisible();
  await page.getByRole('button', { name: '1 pago por verificar' }).click();
  await page.getByRole('button', { name: /Lucía Pérez/ }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByText('Esperando pago', { exact: true })).toBeVisible();
  await dialogo.getByRole('button', { name: 'Marcar pago recibido' }).click();

  await expect(page.getByRole('heading', { name: 'Pago registrado' })).toBeVisible();
  const aviso = decodeURIComponent(await page.getByRole('dialog').getByRole('link', { name: /Avisar por WhatsApp/ }).getAttribute('href'));
  expect(aviso).toContain('https://wa.me/5493764123456?text=Hola Lucía Pérez, recibí tu pago.');
  expect(aviso).toContain('https://meet.example/abc');
  expect(sql(`SELECT estado FROM turnos WHERE codigo = '${codigo}'`)[0].estado).toBe('CONFIRMADO');
  await page.getByRole('dialog').getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('button', { name: /pago por verificar/ })).toHaveCount(0);
});

test('cancelar un turno libera el horario y ofrece avisar por WhatsApp', async ({ page }) => {
  const dia = diaDePrueba();
  cargarTurno({ codigo: 'YV-3001', nombre: 'Carla Duarte', fecha: dia, hora: '16:00' });
  expect(await seOfrece(page, 'PRESENCIAL', dia, '16:00')).toBe(false);

  await entrarAlPanel(page);
  await page.getByRole('button', { name: 'Lista' }).click();
  await page.getByLabel('Buscar por nombre').fill('carla');
  await page.getByRole('button', { name: /Carla Duarte/ }).click();
  await page.getByRole('button', { name: 'Cancelar turno' }).click();
  await expect(page.getByRole('heading', { name: '¿Cancelar este turno?' })).toBeVisible();
  await page.getByRole('button', { name: 'Sí, cancelar' }).click();
  await expect(page.getByRole('heading', { name: 'Turno cancelado' })).toBeVisible();
  const aviso = decodeURIComponent(await page.getByRole('dialog').getByRole('link', { name: /Avisar por WhatsApp/ }).getAttribute('href'));
  expect(aviso).toContain('te aviso que el turno presencial del');

  expect(sql("SELECT estado FROM turnos WHERE codigo = 'YV-3001'")[0].estado).toBe('CANCELADO');
  expect(await seOfrece(page, 'PRESENCIAL', dia, '16:00')).toBe(true);
});

test('cargar un turno a mano desde el panel', async ({ page }) => {
  const dia = diaDePrueba();
  await entrarAlPanel(page);
  await page.locator('[data-accion="nuevo"]').click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByLabel('Día').fill(dia);
  await dialogo.getByLabel('Día').dispatchEvent('change');
  await dialogo.locator('.hora', { hasText: '09:00' }).click();
  await dialogo.getByLabel('Nombre y apellido').fill('Paciente por WhatsApp');
  await dialogo.getByLabel('WhatsApp').fill('3764 555666');
  await dialogo.getByRole('button', { name: 'Guardar turno' }).click();
  await expect(page.getByText(/Turno cargado: Paciente por WhatsApp/)).toBeVisible();
  await expect(page.locator('.tarjeta', { hasText: 'Paciente por WhatsApp' })).toBeVisible();
  expect(await seOfrece(page, 'PRESENCIAL', dia, '09:00')).toBe(false);
  expect(sql("SELECT estado, origen, telefono FROM turnos WHERE nombre = 'Paciente por WhatsApp'")[0]).toEqual({ estado: 'CONFIRMADO', origen: 'PANEL', telefono: '5493764555666' });
});

test('soltar sobre el encabezado de un día mantiene la hora si está libre; si no, pide elegir otra', async ({ page, isMobile }) => {
  test.skip(isMobile, 'arrastre con mouse: en el celular se usa «Mover a…» (probado arriba)');
  const dia = diaDePrueba();
  const otro = masDias(dia, 1);
  cargarTurno({ codigo: 'YV-4001', nombre: 'Ana Ruiz', fecha: dia, hora: '10:00' });
  cargarTurno({ codigo: 'YV-4002', nombre: 'Beto Sosa', fecha: dia, hora: '11:00', telefono: '5493764000222' });
  cargarTurno({ codigo: 'YV-4003', nombre: 'Ocupa Once', fecha: otro, hora: '11:00', telefono: '5493764000333' });
  await entrarAlPanel(page);
  await irASemanaDe(page, dia);

  await page.locator('.tarjeta', { hasText: 'Ana Ruiz' }).dragTo(page.locator(`.dia__cab[data-fecha="${otro}"]`));
  await expect(page.locator('.tarjeta--movida', { hasText: 'Ana Ruiz' })).toContainText('10:00');
  await expect(page.locator(`.dia__cab[data-fecha="${otro}"] + .dia__cuerpo .tarjeta`, { hasText: 'Ana Ruiz' })).toBeVisible();

  await page.locator('.tarjeta', { hasText: 'Beto Sosa' }).dragTo(page.locator(`.dia__cab[data-fecha="${otro}"]`));
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toContainText('A las 11:00 ya hay otro turno');
  await dialogo.locator('.hora', { hasText: '12:00' }).click();
  await expect(page.getByText('Tenés 2 cambios sin guardar')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('heading', { name: 'Cambios guardados' })).toBeVisible();
  const horas = sql("SELECT codigo, DATE(CONVERT_TZ(inicio, '+00:00', '-03:00')) AS f, TIME(CONVERT_TZ(inicio, '+00:00', '-03:00')) AS h FROM turnos WHERE codigo IN ('YV-4001', 'YV-4002') ORDER BY codigo");
  expect(horas).toEqual([{ codigo: 'YV-4001', f: otro, h: '10:00:00' }, { codigo: 'YV-4002', f: otro, h: '12:00:00' }]);
});
