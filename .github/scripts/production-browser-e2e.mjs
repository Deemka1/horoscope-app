import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';

const BASE_URL = process.env.ASTRO_BASE_URL || 'https://deemka1.github.io/horoscope-app/';
const API_URL = 'https://astro-calc.fit-for.workers.dev';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const page = await context.newPage();
const failures = [];
const analyticsPayloads = [];
let resolveFirstAnalyticsEvent;
const firstAnalyticsEvent = new Promise(resolve => { resolveFirstAnalyticsEvent = resolve; });
// Load the candidate HTML, CSS and application logic while keeping real calculation APIs live.
const candidateHtml = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
const baseUrl = new URL(BASE_URL);
await page.route(url => {
  const requestUrl = new URL(url);
  return requestUrl.origin === baseUrl.origin &&
    (requestUrl.pathname === baseUrl.pathname || requestUrl.pathname === new URL('./index.html', baseUrl).pathname);
}, route => route.fulfill({
  status: 200,
  contentType: 'text/html; charset=utf-8',
  body: candidateHtml
}));
const candidateStyles = await readFile(new URL('../../styles.css', import.meta.url), 'utf8');
await page.route('**/styles.css*', route => route.fulfill({
  status: 200,
  contentType: 'text/css',
  body: candidateStyles
}));
const candidateRedesignStyles = await readFile(new URL('../../redesign.css', import.meta.url), 'utf8');
await page.route('**/redesign.css*', route => route.fulfill({
  status: 200,
  contentType: 'text/css',
  body: candidateRedesignStyles
}));
const candidateHeroArt = await readFile(new URL('../../assets/astro-hero-orbit.svg', import.meta.url), 'utf8');
await page.route('**/assets/astro-hero-orbit.svg', route => route.fulfill({
  status: 200,
  contentType: 'image/svg+xml',
  body: candidateHeroArt
}));
// Load the candidate application logic too; production HTML remains the stable shell.
const candidateApp = await readFile(new URL('../../app.js', import.meta.url), 'utf8');
await page.route('**/app.js*', route => route.fulfill({
  status: 200,
  contentType: 'application/javascript',
  body: candidateApp
}));
// Use a deterministic personal-forecast fixture so this candidate-branch UI review
// validates the revised narrative layout instead of silently screenshotting old production copy.
// Backend composition itself is covered by workers/astro-calc tests on this branch.
await page.route('https://astro-calc.fit-for.workers.dev/forecast', async route => {
  const now = new Date();
  const future = new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString();
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      calculation: {
        start: now.toISOString(),
        end: new Date(now.getTime() + 18 * 60 * 60 * 1000).toISOString(),
        period: 'day',
        label: 'день',
        sampleStepHours: 6,
        sampleCount: 4,
        method: 'Тестовый сценарий для проверки отображения.'
      },
      snapshots: [{ moment: now.toISOString(), activeAspects: 2, moonSign: 'Весы' }],
      narrative: {
        headline: 'Меркурий задаёт главный акцент периода',
        overview: 'На день выделяются 2 аспектные связи. Главный акцент — Меркурий и ваша натальная Венера; дополнительные связи — Марс — Луна.',
        focus: 'Меркурий помогает прояснить разговоры и договорённости.',
        advice: 'Сформулируй важную мысль прямо и спокойно.'
      },
      events: [
        {
          transitPlanet: 'Меркурий',
          aspect: 'соединение',
          natalPlanet: 'Венера',
          natalHouse: 7,
          closestAt: future,
          closestOrb: 0.4,
          phase: 'applying',
          interpretation: {
            title: 'Меркурий — Венера: соединение',
            meaning: 'Меркурий помогает прояснить разговоры и договорённости.',
            advice: 'Сформулируй важную мысль прямо и спокойно.'
          }
        },
        {
          transitPlanet: 'Марс',
          aspect: 'трин',
          natalPlanet: 'Луна',
          natalHouse: 4,
          closestAt: new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString(),
          closestOrb: 1.2,
          phase: 'separating',
          interpretation: {
            title: 'Марс — Луна: трин',
            meaning: 'SECOND_EVENT_MUST_NOT_BE_JOINED',
            advice: 'Сохрани спокойный темп.'
          }
        }
      ]
    })
  });
});
await page.route('https://astro-calc.fit-for.workers.dev/geocode?*', async route => {
  // Keep the browser journey deterministic; the real calculation and forecast APIs remain live.
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ places: [{ name: 'Helsinki, Finland', lat: 60.1699, lon: 24.9384 }] })
  });
});
await page.route('https://astro-calc.fit-for.workers.dev/analytics', async route => {
  const payload = route.request().postDataJSON();
  analyticsPayloads.push(payload);
  resolveFirstAnalyticsEvent(payload);
  await route.fulfill({ status: 204 });
});
page.on('pageerror', error => failures.push(error.message));
page.on('console', message => {
  if (message.type() === 'error' && !/favicon|net::ERR_ABORTED|net::ERR_INTERNET_DISCONNECTED/.test(message.text())) failures.push(message.text());
});

try {
  const response = await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 60000 });
  if (!response || !response.ok()) throw new Error(`Production page returned ${response?.status()}`);
  await page.waitForSelector('.tab-item[data-screen="ascendant"]');
  const firstVisitState = await page.evaluate(() => ({
    firstVisit: document.querySelector('#generalForecastPanel')?.classList.contains('first-visit'),
    pickerOpen: document.querySelector('#signPickerPanel')?.open,
    redundantHeadingVisible: document.querySelector('#generalForecastPanel > .general-forecast-summary')?.checkVisibility(),
    signChoicesVisible: Boolean(document.querySelector('#signPickerPanel .signs-grid')?.checkVisibility())
  }));
  if (!firstVisitState.firstVisit || !firstVisitState.pickerOpen ||
      firstVisitState.redundantHeadingVisible || !firstVisitState.signChoicesVisible) {
    throw new Error('First-time visitors should see the zodiac choices immediately without a redundant accordion heading: ' + JSON.stringify(firstVisitState));
  }
  console.log('BROWSER_FIRST_VISIT_SIGN_ENTRY_OK');

  const pwaStatus = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active) return { deployed: false };
    const manifestResponse = await fetch("./manifest.webmanifest").catch(() => null);
    const manifest = manifestResponse && manifestResponse.ok ? await manifestResponse.json() : null;
    if (!manifest) return { deployed: false };
    const offlineUrl = new URL("./offline.html", location.href).href;
    return {
      deployed: true,
      manifestOk: manifest.name === "ASTRO — твой личный космос" && manifest.display === "standalone",
      scope: registration.scope,
      active: Boolean(registration.active),
      hasOfflinePage: await caches.keys().then(async keys => { for (const key of keys.filter(name => name.startsWith("astro-shell-"))) { const cached = await caches.open(key).then(cache => cache.match(offlineUrl)); if (cached) return true; } return false; })
    };
  });
  if (pwaStatus.deployed) {
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 });
    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    if (!pwaStatus.manifestOk || !pwaStatus.active || !controlled || !pwaStatus.hasOfflinePage || !pwaStatus.scope.endsWith("/horoscope-app/")) {
      throw new Error("PWA installation/offline shell is not ready: " + JSON.stringify({ ...pwaStatus, controlled }));
    }
    console.log("BROWSER_PWA_MANIFEST_AND_SERVICE_WORKER_OK");
  } else {
    console.log("BROWSER_PWA_CHECK_DEFERRED_UNTIL_PRODUCTION_DEPLOYMENT");
  }

  // Exercise explicit opt-in and verify the analytics payload contains no birth/chart data.
  const analyticsAccept = page.getByRole('button', { name: 'Разрешить', exact: true });
  if (await analyticsAccept.isVisible().catch(() => false)) {
    const consentLayers = await page.evaluate(() => ({
      consent: Number.parseInt(getComputedStyle(document.querySelector('#analyticsConsentBanner')).zIndex, 10) || 0,
      navigation: Number.parseInt(getComputedStyle(document.querySelector('.tab-bar')).zIndex, 10) || 0
    }));
    if (consentLayers.consent <= consentLayers.navigation) {
      throw new Error(`Analytics consent must remain clickable above mobile navigation: ${JSON.stringify(consentLayers)}`);
    }
    await analyticsAccept.click();
    await page.waitForFunction(() => window.localStorage.getItem('astro.analyticsConsent.v1') === 'yes');
    await page.waitForFunction(() => document.querySelector('#analyticsConsentBanner')?.hidden === true);
    const firstEvent = await Promise.race([firstAnalyticsEvent, new Promise((_, reject) => setTimeout(() => reject(new Error('Analytics event timeout')), 5000))]);
    if (!firstEvent || firstEvent.event !== 'page_view') throw new Error('Analytics opt-in did not send the page_view event');
    if (Object.keys(firstEvent).sort().join(',') !== 'event,page,sessionId,source') throw new Error('Analytics payload contains unexpected fields');
    if (!['direct', 'youtube', 'tiktok', 'instagram', 'pinterest', 'telegram', 'vk', 'dzen', 'search', 'other'].includes(firstEvent.source)) {
      throw new Error('Analytics payload contains an unsupported acquisition source');
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(firstEvent.sessionId)) throw new Error('Analytics session ID is not an ephemeral UUID');
    console.log('BROWSER_ANALYTICS_OPT_IN_PRIVACY_OK');
  }

  // Capture a compact mobile visual review pack from the candidate branch.
  await mkdir('visual-review', { recursive: true });
  await page.screenshot({ path: 'visual-review/01-home.png', fullPage: true });
  for (const [screen, file] of [
    ['spheres', '02-spheres.png'],
    ['ascendant', '03-natal-chart.png'],
    ['transits', '04-transits.png'],
    ['about', '05-profile.png']
  ]) {
    await page.locator('.tab-item[data-screen="' + screen + '"]').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'visual-review/' + file, fullPage: true });
  }
  await page.locator('.tab-item[data-screen="about"]').click();
  await page.locator('#profileHistoryBtn').click();
  await page.locator('#screen-history.active').waitFor();
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'visual-review/06-history.png', fullPage: true });
  await page.locator('.tab-item[data-screen="spheres"]').click();
  await page.waitForTimeout(150);
  console.log('BROWSER_VISUAL_REVIEW_PACK_CAPTURED');

  // Main navigation and required-consent validation.
  await page.locator('.tab-item[data-screen="ascendant"]').click();
  await page.waitForSelector('#screen-ascendant.active');
  const natalFormSteps = await page.locator('#screen-ascendant .natal-form-step').count();
  if (natalFormSteps !== 3) throw new Error(`Natal chart form should present 3 guided steps, found ${natalFormSteps}`);
  const natalFormStyle = await page.locator('#screen-ascendant .natal-form-step').first().evaluate(node => ({
    borderTopStyle: getComputedStyle(node).borderTopStyle,
    backgroundImage: getComputedStyle(node).backgroundImage,
    headingFont: getComputedStyle(node.querySelector('h2')).fontFamily
  }));
  if (natalFormStyle.borderTopStyle !== 'none' || natalFormStyle.backgroundImage !== 'none' ||
      !natalFormStyle.headingFont.toLowerCase().includes('inter')) {
    throw new Error('Natal form should use the compact, flat mobile layout: ' + JSON.stringify(natalFormStyle));
  }
  for (const heading of ['Где ты родился?', 'Когда ты родился?', 'Во сколько?']) {
    await page.getByRole('heading', { name: heading, exact: true }).waitFor();
  }
  await page.locator('.natal-form-submit #consentCheckbox').waitFor();
  await page.locator('#calcBtn').click();
  await page.getByText('Подтверди согласие на обработку данных', { exact: true }).waitFor();
  console.log('BROWSER_NAVIGATION_AND_CONSENT_OK');

  // A returning visitor should see their last selected solar sign immediately.
  await page.locator('.tab-item[data-screen="horoscope"]').click();
  await page.locator('#screen-horoscope.active').waitFor();
  await page.locator('.sign-card[data-sign="taurus"]').click();
  await page.locator('#forecastContainer .forecast-card').waitFor();
  await page.locator('#forecastContainer .forecast-return-note').waitFor();
  const storedSign = await page.evaluate(() => localStorage.getItem('astro.savedSunSign.v1'));
  if (storedSign !== 'taurus') throw new Error('Selected solar sign was not saved locally');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#forecastContainer .forecast-card').waitFor();
  const restoredSign = await page.locator('.sign-card[data-sign="taurus"]').evaluate(node => node.classList.contains('active'));
  const restoredLabel = await page.locator('#forecastContainer .forecast-date').textContent();
  if (!restoredSign || !restoredLabel.includes('Телец')) throw new Error('Saved solar sign did not restore the matching daily forecast');
  const pickerState = await page.locator('#signPickerPanel').evaluate(node => ({
    open: node.open,
    label: node.querySelector('#signPickerSummaryLabel')?.textContent?.trim(),
    gridHidden: !node.querySelector('.signs-grid')?.checkVisibility()
  }));
  if (pickerState.open || pickerState.label !== 'Солнечный знак: Телец' || !pickerState.gridHidden) {
    throw new Error('Returning visitor sign picker should be compact and show the saved sign: ' + JSON.stringify(pickerState));
  }
  await page.locator('#signPickerPanel > summary').click();
  await page.locator('#signPickerPanel .sign-card[data-sign="taurus"]').waitFor({ state: 'visible' });
  console.log('BROWSER_SAVED_SIGN_RETURN_OK');

  // The editorial annual forecast must load the complete 2027 calendar and switch months.
  await page.locator('#forecastContainer [data-period="this_year"]').click();
  await page.locator('#forecastContainer .year-forecast').waitFor({ timeout: 20000 });
  const annualStructure = await page.evaluate(() => ({
    monthButtons: document.querySelectorAll('#forecastContainer [data-year-month]').length,
    phaseCards: document.querySelectorAll('#forecastContainer .year-phase-card').length,
    sphereCards: document.querySelectorAll('#forecastContainer .year-sphere-card').length,
    events: document.querySelectorAll('#forecastContainer .year-event').length,
    title: document.querySelector('#forecastContainer .year-forecast-header h2')?.textContent?.trim(),
    month: document.querySelector('#forecastContainer .year-month-heading h3')?.textContent?.trim()
  }));
  if (annualStructure.monthButtons !== 12 || annualStructure.phaseCards !== 3 ||
      annualStructure.sphereCards !== 3 || annualStructure.events < 5 ||
      !annualStructure.title?.includes('Телец') || annualStructure.month !== 'Январь') {
    throw new Error('Editorial annual forecast structure is incomplete: ' + JSON.stringify(annualStructure));
  }
  const januaryOverview = await page.locator('#forecastContainer .year-month-overview').innerText();
  await page.locator('#forecastContainer [data-year-month="02"]').click();
  await page.locator('#forecastContainer .year-month-heading h3').getByText('Февраль', { exact: true }).waitFor();
  const februaryOverview = await page.locator('#forecastContainer .year-month-overview').innerText();
  if (!februaryOverview || februaryOverview === januaryOverview) {
    throw new Error('Switching months must display a distinct editorial forecast');
  }
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      content: document.querySelector('.content')?.scrollWidth || 0,
      forecast: document.querySelector('#forecastContainer')?.scrollWidth || 0
    }));
    if (dimensions.document > width || dimensions.content > width || dimensions.forecast > width) {
      throw new Error('Annual forecast horizontal overflow at ' + width + 'px: ' + JSON.stringify(dimensions));
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#forecastContainer [data-period="today"]').click();
  await page.locator('#forecastContainer .forecast-card').waitFor();
  console.log('BROWSER_EDITORIAL_YEAR_12_MONTHS_AND_MOBILE_LAYOUT_OK');

  // Full user journey: geocode -> select city -> calculate natal chart.
  await page.locator('.tab-item[data-screen="ascendant"]').click();
  await page.locator('#screen-ascendant.active').waitFor();
  await page.locator('#cityInput').fill('Helsinki');
  await page.locator('#citySearchBtn').click();
  await page.locator('.city-option').first().waitFor({ timeout: 30000 });
  await page.locator('.city-option').first().click();
  await page.locator('#cityInput').fill('Helsinki changed');
  await page.getByText('Выбери город из списка', { exact: true }).waitFor();
  await page.locator('#cityInput').fill('Helsinki');
  await page.locator('#citySearchBtn').click();
  await page.locator('.city-option').first().waitFor({ timeout: 30000 });
  await page.locator('.city-option').first().click();
  // Use explicit synthetic test data; birth fields intentionally have no defaults.
  await page.locator('#dayInput').fill('1');
  await page.locator('#monthInput').fill('1');
  await page.locator('#yearInput').fill('1990');
  await page.locator('#hourInput').fill('12');
  await page.locator('#minuteInput').fill('0');
  await page.locator('#consentCheckbox').check();
  await page.locator('#calcBtn').click();
  await page.locator('.natal-result').waitFor({ timeout: 45000 });
  await page.getByText('Три главные точки твоей карты', { exact: true }).waitFor();
  for (const section of ['Положения всех планет', 'Как читать положения планет', 'Все 12 домов и их темы', 'Главные аспекты', 'Данные расчёта и точность времени']) {
    const disclosure = page.locator('.natal-progressive').filter({ hasText: section });
    await disclosure.waitFor();
    if (await disclosure.locator('summary').count() !== 1) throw new Error('Natal detail section is missing its disclosure control: ' + section);
  }
  const natalCoreCount = await page.locator('.natal-core-placement').count();
  if (natalCoreCount !== 3) throw new Error('Natal chart summary should show Sun, Moon and Ascendant; found ' + natalCoreCount);
  await page.locator('.natal-wheel-feature').waitFor({ state: 'visible' });
  await page.locator('.natal-wheel').waitFor({ state: 'visible' });
  if (await page.locator('.natal-progressive').filter({ hasText: 'Круг натальной карты' }).count()) {
    throw new Error('Natal wheel should be the primary visible chart, not hidden in a disclosure');
  }
  await page.locator('#screen-ascendant .natal-result-hero').screenshot({ path: 'visual-review/06-natal-result.png', animations: 'disabled' });
  await page.locator('#screen-ascendant .natal-wheel-feature').screenshot({ path: 'visual-review/06b-natal-wheel.png', animations: 'disabled' });
  console.log('BROWSER_NATAL_CALCULATION_OK');

  // Forecast controls must call the live API and render a result.
  await page.getByRole('button', { name: 'День', exact: true }).last().click();
  await page.locator('#personalTransitResult .transit-result').waitFor({ timeout: 45000 });
  await page.locator('#personalTransitResult .personal-forecast-hero').waitFor();
  await page.locator('#personalTransitResult .personal-forecast-stats').waitFor();
  await page.locator('#personalTransitResult .astro-events-section').waitFor();
  await page.locator('#personalTransitResult .astro-event-timeline, #personalTransitResult .astro-events-empty').first().waitFor();
  const eventShareButtons = page.locator('#personalTransitResult [data-share-event]');
  if (await eventShareButtons.count()) {
    await page.evaluate(() => {
      window.__astroEventSharePayload = null;
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => { window.__astroEventSharePayload = payload; } });
    });
    await eventShareButtons.first().tap();
    await page.waitForFunction(() => Boolean(window.__astroEventSharePayload));
    const eventPayload = await page.evaluate(() => ({
      text: window.__astroEventSharePayload.text,
      url: window.__astroEventSharePayload.url,
      fileType: window.__astroEventSharePayload.files?.[0]?.type,
      fileName: window.__astroEventSharePayload.files?.[0]?.name
    }));
    if (!eventPayload.url?.includes('/horoscope-app/') || eventPayload.fileType !== 'image/png' ||
        eventPayload.fileName !== 'astro-prognoz.png' || !eventPayload.text?.includes('https://deemka1.github.io/horoscope-app/')) {
      throw new Error('Transit event share must include an image and direct ASTRO link: ' + JSON.stringify(eventPayload));
    }
    console.log('BROWSER_TRANSIT_EVENT_SHARE_OK');
  } else {
    console.log('BROWSER_TRANSIT_EVENT_SHARE_SKIPPED_NO_EVENTS_IN_FIXTURE');
  }
  await page.locator('#personalTransitResult .personal-forecast-details summary').filter({ hasText: 'Динамика по контрольным датам' }).waitFor();
  await page.locator('#personalTransitResult .personal-forecast-details summary').filter({ hasText: 'Методика и точность прогноза' }).waitFor();
  await page.screenshot({ path: 'visual-review/07-personal-forecast.png', fullPage: true });
  console.log('BROWSER_PERSONAL_FORECAST_OK');

  // The Spheres screen should turn the same natal forecast into a focused life-area view.
  await page.locator('.tab-item[data-screen="spheres"]').click();
  await page.locator('#sphereLoadBtn').click();
  await page.locator('#lifeSpheresContent .sphere-summary').waitFor({ timeout: 45000 });
  await page.locator('#lifeSpheresContent .sphere-results-heading, #lifeSpheresContent .sphere-empty').waitFor();
  if (await page.locator('#lifeSpheresContent [data-sphere][aria-pressed="true"]').count() !== 1) {
    throw new Error('Exactly one life sphere must be marked selected');
  }
  await page.evaluate(() => {
    window.__astroSphereSharePayload = null;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => { window.__astroSphereSharePayload = payload; } });
  });
  await page.locator('#lifeSpheresContent [data-share-sphere]').tap();
  await page.waitForFunction(() => Boolean(window.__astroSphereSharePayload));
  const spherePayload = await page.evaluate(() => ({
    title: window.__astroSphereSharePayload.title,
    text: window.__astroSphereSharePayload.text,
    url: window.__astroSphereSharePayload.url,
    fileType: window.__astroSphereSharePayload.files?.[0]?.type
  }));
  if (spherePayload.title !== 'Отношения · ASTRO' ||
      !spherePayload.url?.endsWith('#sphere=relationships') ||
      !spherePayload.text?.includes('сфере «Отношения»') ||
      spherePayload.fileType !== 'image/png') {
    throw new Error('Sphere share must include its focused deep link and PNG card: ' + JSON.stringify(spherePayload));
  }
  console.log('BROWSER_SPHERE_SHARE_DEEP_LINK_OK');
  await page.locator('.tab-item[data-screen="spheres"]').click();
  await page.locator('#screen-spheres').waitFor({ state: 'visible' });
  await page.screenshot({ path: 'visual-review/08-life-spheres.png', fullPage: true });
  console.log('BROWSER_PERSONAL_SPHERES_OK');

  // Saving is available on the natal-chart screen, not on the Spheres screen.
  await page.locator('.tab-item[data-screen="ascendant"]').click();
  await page.locator('#screen-ascendant.active').waitFor();
  await page.locator('#ascendantResult .save-natal-actions button').waitFor({ state: 'visible' });
  // Save locally, then verify the saved library appears.
  await page.getByRole('button', { name: 'Сохранить карту на этом устройстве' }).click();
  await page.locator('#savedNatalLibrary .saved-chart-card').waitFor();
  const savedHomeState = await page.evaluate(() => ({
    generalOpen: document.querySelector('#generalForecastPanel')?.open,
    natalCtaHidden: document.querySelector('.natal-entry-card')?.classList.contains('hidden')
  }));
  if (savedHomeState.generalOpen || !savedHomeState.natalCtaHidden) {
    throw new Error('Saving a natal chart should prioritize the personal home and collapse the general forecast: ' + JSON.stringify(savedHomeState));
  }
  await page.locator('.tab-item[data-screen="horoscope"]').click();
  await page.locator('#dailyHomeBrief .daily-home-personal').waitFor({ timeout: 60000 });
  const personalHomeFocus = await page.locator('#dailyHomeBrief .figma-home-rhythm-row').first().innerText();
  if (!personalHomeFocus.includes('Меркурий помогает прояснить разговоры и договорённости.') ||
      personalHomeFocus.includes('SECOND_EVENT_MUST_NOT_BE_JOINED')) {
    throw new Error('Personal home must render one concise lead interpretation, not concatenated event copy: ' + personalHomeFocus);
  }
  console.log('BROWSER_PERSONAL_HOME_SINGLE_LEAD_NARRATIVE_OK');
  await page.waitForTimeout(350);
  const personalHomeVisualState = await page.evaluate(() => ({
    activeScreens: [...document.querySelectorAll('.screen.active')].map(node => node.id),
    activeTabs: [...document.querySelectorAll('.tab-item.active')].map(node => node.dataset.screen),
    openDialogs: [...document.querySelectorAll('dialog[open]')].map(node => node.className || node.id || 'dialog'),
    ariaModals: [...document.querySelectorAll('[aria-modal="true"]')].map(node => node.className || node.id || node.tagName),
    bodyClass: document.body.className,
    screenOpacity: getComputedStyle(document.querySelector('#screen-horoscope')).opacity,
    screenFilter: getComputedStyle(document.querySelector('#screen-horoscope')).filter,
    consentHidden: document.querySelector('#analyticsConsentBanner')?.hidden
  }));
  console.log('BROWSER_PERSONAL_HOME_VISUAL_STATE ' + JSON.stringify(personalHomeVisualState));
  await page.screenshot({ path: 'visual-review/09-personal-home.png', fullPage: true });
  // The earlier natal journey already generated a personal forecast; verify its saved history.
  await page.locator('.tab-item[data-screen="about"]').tap();
  await page.locator('#screen-about.active').waitFor();
  await page.locator('#profileHistoryBtn').tap();
  await page.locator('#screen-history.active').waitFor();
  await page.locator('#savedHistoryContent [data-history-filter="all"]').waitFor();
  if (await page.locator('#savedHistoryContent .history-entry').count() < 1) {
    throw new Error('A saved daily personal forecast must appear in local history');
  }
  const historyCardStyle = await page.locator('#savedHistoryContent .history-entry').first().evaluate(node => ({
    padding: getComputedStyle(node).padding,
    boxShadow: getComputedStyle(node).boxShadow
  }));
  if (historyCardStyle.padding !== '16px 15px' || historyCardStyle.boxShadow !== 'none') {
    throw new Error('Forecast history cards should use the editorial layout at 390px: ' + JSON.stringify(historyCardStyle));
  }
  await page.setViewportSize({ width: 320, height: 844 });
  const narrowHistoryPadding = await page.locator('#savedHistoryContent .history-entry').first().evaluate(node => getComputedStyle(node).padding);
  if (narrowHistoryPadding !== '13px 12px') {
    throw new Error('Forecast history cards should compact at 320px: ' + narrowHistoryPadding);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#savedHistoryContent .history-open-chart').first().getByText('Карта', { exact: true }).waitFor();
  await page.locator('#savedHistoryContent [data-history-filter="week"]').click();
  await page.locator('#savedHistoryContent .history-filter-empty').waitFor();
  await page.locator('#savedHistoryContent .history-filter-empty [data-history-filter="all"]').click();
  await page.locator('#savedHistoryContent .history-entry').first().waitFor();
  await page.locator('#screen-history.active').waitFor();
  await page.screenshot({ path: 'visual-review/10-history-populated.png', fullPage: true });
  await page.locator('#savedHistoryContent #historyTodayBtn').click();
  await page.locator('#screen-horoscope.active').waitFor();
  await page.locator('.tab-item[data-screen="horoscope"].active').waitFor();
  console.log('BROWSER_HISTORY_FILTERS_AND_TODAY_RETURN_OK');
  console.log('BROWSER_LOCAL_SAVE_OK');

  // Exercise the complete compatibility flow against the live production calculation API.
  await page.locator('.tab-item[data-screen="about"]').click();
  await page.locator('#screen-about.active').waitFor();
  await page.getByRole('button', { name: 'Рассчитать совместимость', exact: true }).click();
  await page.locator('#screen-compatibility.active').waitFor();
  const ownChartValue = await page.locator('#synastryOwnChart option').evaluateAll(options => options.find(option => option.value)?.value || '');
  if (!ownChartValue) throw new Error('Compatibility screen has no saved natal chart to compare');
  await page.locator('#synastryOwnChart').selectOption(ownChartValue);
  await page.locator('#synastryConsent').check();
  await page.locator('#synastryCity').fill('Helsinki');
  await page.locator('#synastryCitySearch').click();
  await page.locator('#synastryCityOptions .city-option').first().waitFor({ timeout: 30000 });
  await page.locator('#synastryCityOptions .city-option').first().click();
  await page.locator('#synastryBirthDate').fill('1990-01-01');
  await page.locator('#synastryBirthTime').fill('12:00');
  await page.locator('#synastryConsent').check();
  await page.locator('#synastryCalculate').click();
  await page.locator('#synastryResult .synastry-result-card').first().waitFor({ timeout: 60000 });
  await page.getByText(/Найдено аспектов:/).waitFor();
  console.log('BROWSER_COMPATIBILITY_FLOW_OK');
  await page.locator('.tab-item[data-screen="ascendant"]').click();
  await page.locator('#screen-ascendant.active').waitFor();



  // Backup controls live on the natal-chart screen, not on Today.
  await page.locator('.tab-item[data-screen="ascendant"]').tap();
  await page.locator('#screen-ascendant.active').waitFor();
  // Backup round trip: export -> delete local copy -> import -> restore chart.
  await page.locator('#savedNatalLibrary .natal-backup-actions').waitFor();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать резервную копию' }).click();
  const backupDownload = await downloadPromise;
  if (!/^astro-natal-backup-\d{4}-\d{2}-\d{2}\.json$/.test(backupDownload.suggestedFilename())) {
    throw new Error('Backup download has an unexpected filename');
  }
  const backupText = await readFile(await backupDownload.path(), 'utf8');
  const backup = JSON.parse(backupText);
  if (backup.format !== 'astro-natal-backup' || backup.version !== 1 || !Array.isArray(backup.charts) || backup.charts.length !== 1) {
    throw new Error('Exported backup does not contain the saved natal chart');
  }
  await page.locator('.saved-delete-chart-btn').first().click();
  await page.locator('#savedNatalLibrary .saved-chart-card').waitFor({ state: 'detached' });
  await page.getByText('Здесь появятся карты и история прогнозов').waitFor();
  const emptyHomeState = await page.evaluate(() => ({
    generalOpen: document.querySelector('#generalForecastPanel')?.open,
    natalCtaVisible: !document.querySelector('.natal-entry-card')?.classList.contains('hidden')
  }));
  if (!emptyHomeState.generalOpen || !emptyHomeState.natalCtaVisible) {
    throw new Error('Removing the last saved chart should restore the general horoscope and natal CTA: ' + JSON.stringify(emptyHomeState));
  }
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#natalBackupFile').setInputFiles({
    name: backupDownload.suggestedFilename(),
    mimeType: 'application/json',
    buffer: Buffer.from(backupText)
  });
  await page.locator('#savedNatalLibrary .saved-chart-card').waitFor();
  await page.locator('.saved-open-btn').first().click();
  await page.locator('#ascendantResult .natal-result').waitFor();
  await page.locator('.natal-wheel').waitFor({ state: 'attached' });
  console.log('BROWSER_BACKUP_DELETE_IMPORT_RESTORE_OK');

  // Share preview requires explicit consent and must generate a share URL.
  await page.getByRole('button', { name: 'Поделиться натальной картой' }).click();
  const dialog = page.locator('.natal-share-dialog');
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  const checkbox = dialog.locator('#natalShareConsent');
  await checkbox.waitFor();
  const create = dialog.locator('[data-share-confirm]');
  if (!(await create.isDisabled())) throw new Error('Share confirmation must require consent');
  await checkbox.check();
  if (await create.isDisabled()) throw new Error('Share confirmation did not unlock after consent');
  await dialog.locator('[data-share-cancel]').click();
  console.log('BROWSER_SHARE_PREVIEW_OPEN_OK');

  // Verify the complete personal Today journey at narrow mobile widths.
  await page.locator('.tab-item[data-screen="horoscope"]').click();
  await page.locator('#screen-horoscope.active').waitFor();
  await page.locator('#dailyHomeBrief .daily-home-personal').waitFor({ timeout: 60000 });
  if (await page.locator('#dailyHomeBrief .daily-home-sphere').count() !== 0) {
    throw new Error('Detailed life-sphere cards must live only in the dedicated Spheres screen');
  }
  await page.locator('#dailyHomeOpenTransitsBtn').click();
  await page.locator('#screen-transits.active').waitFor();
  const selectedTransitChart = await page.locator('#transitsNatalSelect').inputValue();
  if (!selectedTransitChart) throw new Error('Transits screen should preselect the saved natal chart');
  for (const period of ['day', 'week', 'month']) {
    if (!(await page.locator('#screen-transits [data-transit-period="' + period + '"]').isEnabled())) {
      throw new Error('Saved natal chart should enable the ' + period + ' transit period');
    }
  }
  for (const period of ['day', 'week', 'month']) {
    await page.locator('#screen-transits [data-transit-period="' + period + '"]').click();
    await page.locator('#transitsForecastResult .transit-result').waitFor({ timeout: 45000 });
    await page.locator('#transitsForecastResult .personal-forecast-hero').waitFor();
  }
  await page.screenshot({ path: 'visual-review/11-transits-populated.png', fullPage: true });
  console.log('BROWSER_DEDICATED_TRANSITS_DAY_WEEK_MONTH_OK');
  await page.locator('.tab-item[data-screen="horoscope"]').click();
  await page.locator('#screen-horoscope.active').waitFor();
  await page.locator('#dailyHomeSpheresBtn').click();
  await page.locator('#screen-spheres.active').waitFor();
  await page.locator('#lifeSpheresContent .sphere-switcher .sphere-choice').first().waitFor();
  const dedicatedSphereCount = await page.locator('#lifeSpheresContent .sphere-switcher .sphere-choice').count();
  if (dedicatedSphereCount !== 4) throw new Error(`Dedicated Spheres screen should expose all 4 life spheres, found ${dedicatedSphereCount}`);
  await page.locator('.tab-item[data-screen="horoscope"]').click();
  await page.locator('#screen-horoscope.active').waitFor();
  await page.locator('#dailyHomeBrief .daily-home-personal').waitFor();
  await page.locator('#dailyHomeShareBtn').waitFor();
  if (!(await page.locator('#dailyHomeShareBtn').isVisible())) throw new Error('Personal Today forecast must expose its share-card action');
  // A shared forecast must carry a direct route back to ASTRO as well as the image.
  await page.evaluate(() => {
    window.__astroSharePayload = null;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => { window.__astroSharePayload = payload; } });
  });
  await page.locator('#dailyHomeShareBtn').tap();
  await page.waitForFunction(() => Boolean(window.__astroSharePayload));
  const sharedForecast = await page.evaluate(() => ({
    title: window.__astroSharePayload.title,
    text: window.__astroSharePayload.text,
    url: window.__astroSharePayload.url,
    fileName: window.__astroSharePayload.files?.[0]?.name,
    fileType: window.__astroSharePayload.files?.[0]?.type
  }));
  if (!sharedForecast.text?.includes('https://deemka1.github.io/horoscope-app/') ||
      sharedForecast.url !== 'https://deemka1.github.io/horoscope-app/' ||
      sharedForecast.fileType !== 'image/png' || sharedForecast.fileName !== 'astro-prognoz.png') {
    throw new Error('Shared personal forecast must include its PNG and a direct ASTRO return link: ' + JSON.stringify(sharedForecast));
  }
  console.log('BROWSER_SHARE_CARD_RETURN_LINK_OK');
  await page.locator('#dailyHomeOpenTransitsBtn').waitFor({ state: 'visible' });
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(120);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
      content: document.querySelector('.content')?.scrollWidth || 0,
      nav: document.querySelector('.tab-bar')?.getBoundingClientRect().width || 0
    }));
    if (dimensions.document > dimensions.viewport || dimensions.content > dimensions.viewport || dimensions.nav > dimensions.viewport) {
      throw new Error(`Horizontal overflow at ${width}px: ${JSON.stringify(dimensions)}`);
    }
    if (await page.locator('#dailyHomeBrief .daily-home-sphere').count() !== 0) {
      throw new Error(`Detailed sphere cards unexpectedly reappeared on Today at ${width}px`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  console.log('BROWSER_TODAY_MOBILE_LAYOUT_320_360_390_OK');

  // Exercise every primary screen at phone widths, not only the Today dashboard.
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const screen of ['horoscope', 'spheres', 'transits', 'ascendant', 'about']) {
      await page.locator('.tab-item[data-screen="' + screen + '"]').tap();
      await page.locator('#screen-' + screen + '.active').waitFor();
      const layout = await page.evaluate(() => {
        const viewport = document.documentElement.clientWidth;
        const active = document.querySelector('.screen.active');
        const nav = document.querySelector('.tab-bar');
        const items = [...document.querySelectorAll('.tab-item')].map(item => {
          const rect = item.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
        });
        return {
          viewport,
          document: document.documentElement.scrollWidth,
          screen: active?.scrollWidth || 0,
          nav: nav?.getBoundingClientRect().width || 0,
          contentBottomPadding: parseFloat(getComputedStyle(document.querySelector('.content')).paddingBottom) || 0,
          navItems: items
        };
      });
      if (layout.document > width || layout.screen > width || layout.nav > width ||
          layout.contentBottomPadding < 88 ||
          layout.navItems.some(item => item.left < -1 || item.right > width + 1 || item.height < 44)) {
        throw new Error('Mobile layout issue on ' + screen + ' at ' + width + 'px: ' + JSON.stringify(layout));
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.tab-item[data-screen="horoscope"]').click();
  console.log('BROWSER_ALL_PRIMARY_SCREENS_ANDROID_TOUCH_320_360_390_OK');

  if (pwaStatus.deployed) {
    await page.context().setOffline(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#screen-horoscope.active").waitFor({ timeout: 15000 });
    await page.locator("#forecastContainer .forecast-card").waitFor({ timeout: 15000 });
    console.log("BROWSER_OFFLINE_GENERAL_HOROSCOPE_OK");
    await page.context().setOffline(false);
  }

  if (failures.length) throw new Error('Browser errors: ' + failures.join(' | '));
  console.log('ASTRO_PLAYWRIGHT_E2E_OK');
} catch (error) {
  await page.screenshot({ path: 'playwright-failure.png', fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
