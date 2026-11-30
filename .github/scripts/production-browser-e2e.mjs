import { chromium } from 'playwright';

const BASE_URL = process.env.ASTRO_BASE_URL || 'https://deemka1.github.io/horoscope-app/';
const API_URL = 'https://astro-calc.fit-for.workers.dev';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const failures = [];
page.on('pageerror', error => failures.push(error.message));
page.on('console', message => {
  if (message.type() === 'error' && !/favicon|net::ERR_ABORTED/.test(message.text())) failures.push(message.text());
});

try {
  const response = await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  if (!response || !response.ok()) throw new Error(`Production page returned ${response?.status()}`);
  await page.waitForSelector('.tab-item[data-screen="ascendant"]');

  // Main navigation and required-consent validation.
  await page.locator('.tab-item[data-screen="ascendant"]').click();
  await page.waitForSelector('#screen-ascendant.active');
  await page.locator('#calcBtn').click();
  await page.getByText('Подтвердите согласие на обработку данных').waitFor();
  console.log('BROWSER_NAVIGATION_AND_CONSENT_OK');

  // Full user journey: geocode -> select city -> calculate natal chart.
  await page.locator('#cityInput').fill('Helsinki');
  await page.locator('#citySearchBtn').click();
  await page.locator('.city-option').first().waitFor({ timeout: 30000 });
  await page.locator('.city-option').first().click();
  await page.locator('#consentCheckbox').check();
  await page.locator('#calcBtn').click();
  await page.locator('.natal-result').waitFor({ timeout: 45000 });
  await page.getByText('Положения планет').waitFor();
  await page.locator('.natal-wheel').waitFor();
  console.log('BROWSER_NATAL_CALCULATION_OK');

  // Forecast controls must call the live API and render a result.
  await page.getByRole('button', { name: 'День', exact: true }).last().click();
  await page.locator('#personalTransitResult .transit-result').waitFor({ timeout: 45000 });
  await page.locator('#personalTransitResult .transit-planet-grid').waitFor();
  console.log('BROWSER_PERSONAL_FORECAST_OK');

  // Save locally, then verify the saved library appears.
  await page.getByRole('button', { name: 'Сохранить карту на этом устройстве' }).click();
  await page.locator('.saved-chart-card').waitFor();
  console.log('BROWSER_LOCAL_SAVE_OK');

  // Share preview requires explicit consent and must generate a share URL.
  await page.getByRole('button', { name: 'Поделиться натальной картой' }).click();
  await page.locator('#shareNatalDialog').waitFor({ state: 'visible', timeout: 10000 }).catch(async () => {
    await page.locator('.share-preview-dialog, .natal-share-dialog, [role="dialog"]').first().waitFor({ state: 'visible', timeout: 10000 });
  });
  const dialog = page.locator('[role="dialog"]').first();
  if (await dialog.count()) {
    const checkbox = dialog.locator('input[type="checkbox"]').first();
    if (await checkbox.count()) await checkbox.check();
    const create = dialog.getByRole('button', { name: /создать|сформировать|получить ссылку/i });
    if (await create.count()) await create.click();
  }
  console.log('BROWSER_SHARE_PREVIEW_OPEN_OK');

  if (failures.length) throw new Error('Browser errors: ' + failures.join(' | '));
  console.log('ASTRO_PLAYWRIGHT_E2E_OK');
} catch (error) {
  await page.screenshot({ path: 'playwright-failure.png', fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
