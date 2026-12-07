// Flujo de reserva del paciente, en desktop y mobile (ver playwright.config.js).
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { resetear, sql, abrirDesdeAgendar, elegirPrimerHorario, completarDatos } = require('./ayuda');

test.beforeEach(() => resetear());

test('reserva presencial completa', async ({ page }) => {
  const dialogo = await abrirDesdeAgendar(page, 'presencial');
  await expect(dialogo.getByText('Paso 2 de 4')).toBeVisible();
  const inicio = await elegirPrimerHorario(dialogo);
  await completarDatos(dialogo, { nombre: 'Mauro Gómez', telefono: '0376 15 412-3456' });
  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();

  await expect(dialogo.getByRole('heading', { name: 'Turno reservado', exact: true })).toBeVisible();
  const codigo = (await dialogo.locator('.reserva__fila', { hasText: 'Código de turno' }).locator('dd').innerText()).trim();
  expect(codigo).toMatch(/^YV-\d{4}$/);
  await expect(dialogo.getByText('Calle Falsa 123')).toBeVisible();
  await expect(dialogo.getByText('$45.000 (se abona en el consultorio)')).toBeVisible();
  await expect(dialogo.getByText(/no envío confirmaciones por email/)).toBeVisible();

  const wa = dialogo.getByRole('link', { name: /Avisame por WhatsApp/ });
  const href = decodeURIComponent(await wa.getAttribute('href'));
  expect(href).toContain('https://wa.me/5493764000000?text=Hola Yamila, reservé un turno presencial para el ');
  expect(href).toContain(`Código ${codigo}`);

  const [descarga] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: 'Agregar a mi calendario' }).click()]);
  expect(descarga.suggestedFilename()).toBe(`turno-${codigo}.ics`);
  const ics = fs.readFileSync(await descarga.path(), 'utf8');
  expect(ics).toContain('BEGIN:VEVENT');
  expect(ics).toContain('DTSTART:' + inicio.replace(/[-:]/g, ''));
  expect(ics).toContain('LOCATION:Calle Falsa 123');

  const [turno] = sql(`SELECT estado, telefono, nombre, vence_en FROM turnos WHERE codigo = '${codigo}'`);
  expect(turno).toEqual({ estado: 'CONFIRMADO', telefono: '5493764123456', nombre: 'Mauro Gómez', vence_en: null });

  await dialogo.getByRole('button', { name: 'Listo' }).click();
  await expect(dialogo).toBeHidden();
});

test('reserva virtual queda pendiente de pago con los datos para transferir', async ({ page, context, browserName }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.locator('.hero__cta').getByRole('link', { name: 'Agendar sesión' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: '¿Cómo querés que sea la sesión?' })).toBeVisible();
  await dialogo.getByRole('button', { name: /Virtual/ }).click();
  await elegirPrimerHorario(dialogo);
  await completarDatos(dialogo);
  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();

  await expect(dialogo.getByRole('heading', { name: 'Turno reservado: pendiente de pago' })).toBeVisible();
  await expect(dialogo.getByText(/Para confirmarlo, transferí \$50\.000\. Tenés hasta el (lunes|martes|miércoles|jueves|viernes|sábado|domingo) \d{2}\/\d{2} a las \d{2}:\d{2}\./)).toBeVisible();
  await expect(dialogo.getByText('alias.prueba')).toBeVisible();
  await expect(dialogo.getByText('0000003100000000000001')).toBeVisible();
  await expect(dialogo.getByText('Titular Prueba')).toBeVisible();
  await expect(dialogo.getByText(/se confirma cuando verifico el pago/)).toBeVisible();

  await dialogo.getByRole('button', { name: 'Copiar Alias' }).click();
  await expect(dialogo.getByRole('button', { name: 'Copiado Alias' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('alias.prueba');

  const codigo = (await dialogo.locator('.reserva__fila', { hasText: 'Concepto' }).locator('dd span').first().innerText()).trim();
  const href = decodeURIComponent(await dialogo.getByRole('link', { name: /Enviar el comprobante por WhatsApp/ }).getAttribute('href'));
  expect(href).toContain(`Te envío el comprobante de la transferencia de $50.000. Código ${codigo}`);

  const [turno] = sql(`SELECT estado, monto, vence_en IS NOT NULL AS tiene_plazo FROM turnos WHERE codigo = '${codigo}'`);
  expect(turno).toEqual({ estado: 'PENDIENTE_PAGO', monto: 50000, tiene_plazo: 1 });
});

test('valida los datos y muestra los errores junto a cada campo', async ({ page }) => {
  const dialogo = await abrirDesdeAgendar(page, 'virtual');
  await elegirPrimerHorario(dialogo);
  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();
  await expect(dialogo.getByText('Completá este dato.')).toHaveCount(3);
  await expect(dialogo.getByText('Para reservar necesitás aceptar la política de privacidad.')).toBeVisible();
  await expect(dialogo.getByLabel('Nombre y apellido')).toBeFocused();
  await expect(dialogo.getByLabel('Nombre y apellido')).toHaveAttribute('aria-invalid', 'true');

  // El servidor revisa el teléfono y el nombre completo.
  await completarDatos(dialogo, { nombre: 'Lucía', telefono: '12345' });
  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();
  await expect(dialogo.getByText('Escribí tu nombre y apellido.')).toBeVisible();
  await expect(dialogo.getByText(/Revisá el número: código de área sin 0/)).toBeVisible();
  expect(sql('SELECT COUNT(*) AS n FROM turnos')[0].n).toBe(0);
});

test('si otra persona toma el horario mientras completo los datos, veo la lista actualizada', async ({ page }) => {
  const dialogo = await abrirDesdeAgendar(page, 'virtual');
  const inicio = await elegirPrimerHorario(dialogo);
  await completarDatos(dialogo);

  // Otra persona reserva ese mismo horario justo antes.
  const otra = await page.request.post('/api/turnos', {
    data: { modalidad: 'PRESENCIAL', inicio, nombre: 'Otra Persona', telefono: '3764999999', email: 'otra@example.com', acepta_privacidad: true },
  });
  expect(otra.status()).toBe(200);

  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();
  await expect(dialogo.getByRole('alert')).toHaveText('Ese horario se acaba de ocupar. Elegí otro de la lista actualizada.');
  await expect(dialogo.getByRole('heading', { name: 'Elegí el horario' })).toBeVisible();
  await expect(dialogo.locator(`.reserva__hora[data-inicio="${inicio}"]`)).toHaveCount(0);
  expect(sql('SELECT COUNT(*) AS n FROM turnos')[0].n).toBe(1);
});

test('un turno virtual que vence sin pagar libera el horario', async ({ page }) => {
  let dialogo = await abrirDesdeAgendar(page, 'virtual');
  const inicio = await elegirPrimerHorario(dialogo);
  await completarDatos(dialogo);
  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();
  await expect(dialogo.getByRole('heading', { name: 'Turno reservado: pendiente de pago' })).toBeVisible();

  // Mientras el plazo corre, nadie más lo ve.
  const fecha = inicio.slice(0, 10);
  const libres = async () => (await (await page.request.get(`/api/disponibilidad?modalidad=PRESENCIAL&desde=${fecha}&hasta=${fecha}`)).json()).dias;
  const ofrecido = (dias) => Object.values(dias).flat().some((h) => h.inicio === inicio);
  expect(ofrecido(await libres())).toBe(false);

  // Pasa el plazo (sin que corra ningún cron): el horario vuelve a ofrecerse.
  sql(`UPDATE turnos SET vence_en = UTC_TIMESTAMP() - INTERVAL 1 MINUTE`);
  expect(ofrecido(await libres())).toBe(true);
  dialogo = await abrirDesdeAgendar(page, 'presencial');
  await dialogo.locator('.cal__dia:not([disabled])').first().click();
  await expect(dialogo.locator(`.reserva__hora[data-inicio="${inicio}"]`)).toBeVisible();
});

test('después de reservar, el turno queda guardado en el dispositivo', async ({ page }) => {
  let dialogo = await abrirDesdeAgendar(page, 'presencial');
  await elegirPrimerHorario(dialogo);
  await completarDatos(dialogo);
  await dialogo.getByRole('button', { name: 'Reservar turno' }).click();
  await expect(dialogo.getByRole('heading', { name: 'Turno reservado', exact: true })).toBeVisible();
  const cuando = await dialogo.locator('.reserva__cuando').innerText();
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();

  await page.reload();
  await page.locator('.hero__cta').getByRole('link', { name: 'Agendar sesión' }).click();
  dialogo = page.getByRole('dialog');
  await expect(dialogo.getByText(/Ya reservaste un turno para el/)).toBeVisible();
  await dialogo.getByRole('button', { name: 'Ver los datos de ese turno' }).click();
  await expect(dialogo.locator('.reserva__cuando')).toHaveText(cuando);
});

test('se maneja con teclado: Escape cierra y el foco vuelve al botón', async ({ page, isMobile }) => {
  test.skip(isMobile, 'teclado: solo desktop');
  await page.goto('/');
  const boton = page.locator('.hero__cta').getByRole('link', { name: 'Agendar sesión' });
  await boton.focus();
  await page.keyboard.press('Enter');
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('heading', { name: '¿Cómo querés que sea la sesión?' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialogo.getByRole('button', { name: /Presencial/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(boton).toBeFocused();
});

test('si el sistema de turnos no responde, ofrece escribir por WhatsApp', async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'sin_base', mensaje: 'El sistema de turnos no está disponible en este momento. Probá de nuevo en unos minutos o escribime por WhatsApp.' }) }));
  await page.goto('/');
  await page.locator('.hero__cta').getByRole('link', { name: 'Agendar sesión' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByRole('alert')).toContainText('no está disponible');
  await expect(dialogo.getByRole('link', { name: /Escribirme por WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=/);
  await expect(dialogo.getByRole('button', { name: 'Probar de nuevo' })).toBeVisible();
});
