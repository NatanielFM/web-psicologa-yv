// Tests e2e: levantan el servidor de PHP contra la base de tests (yv_test) y usan el Chrome instalado.
// Necesitan MySQL local corriendo (.\dev\mysql.ps1). Correr: npm run e2e
const { defineConfig, devices } = require('@playwright/test');

const PHP = process.env.PHP_BIN || 'php';
const PUERTO = 8097;

module.exports = defineConfig({
  testDir: 'tests/e2e',
  // Una sola base de tests compartida: de a un test por vez.
  workers: 1,
  fullyParallel: false,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${PUERTO}`,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
  webServer: {
    command: `"${PHP}" -S 127.0.0.1:${PUERTO} -t public dev/router.php`,
    url: `http://127.0.0.1:${PUERTO}/api/salud`,
    env: { YV_ENTORNO: 'test' },
    reuseExistingServer: false,
    stderr: 'ignore', // php -S escribe cada pedido en stderr
  },
});
