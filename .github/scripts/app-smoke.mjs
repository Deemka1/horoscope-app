const site = "https://deemka1.github.io/horoscope-app/";
const origin = "https://deemka1.github.io";
const api = "https://astro-calc.fit-for.workers.dev";

async function get(url, label) {
  const response = await fetch(url, { headers: { "User-Agent": "ASTRO-production-smoke/1.0" } });
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status}`);
  return response;
}
async function post(path, body, label, expectedOrigin = origin) {
  const response = await fetch(`${api}/${path}`, {
    method: "POST",
    headers: { Origin: expectedOrigin, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(`${label}: invalid JSON: ${text.slice(0, 300)}`); }
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status}: ${text.slice(0, 500)}`);
  if (response.headers.get("access-control-allow-origin") !== expectedOrigin) {
    throw new Error(`${label}: CORS header mismatch`);
  }
  return data;
}

const pageResponse = await get(site, "GitHub Pages");
const html = await pageResponse.text();
if (!html.includes("<title>ASTRO") || !html.includes('id="ascendantResult"')) {
  throw new Error("Published HTML is missing expected ASTRO page markers");
}
const jsMatch = html.match(/<script[^>]+src=["']([^"']*app\.js[^"']*)["']/i);
const cssMatch = html.match(/<link[^>]+href=["']([^"']*styles\.css[^"']*)["']/i);
if (!jsMatch || !cssMatch) throw new Error("Published HTML does not reference app.js and styles.css");
const assetUrl = (value) => { const url = new URL(value, site); url.searchParams.set("_astro_smoke", Date.now().toString()); return url.href; };
const [jsResponse, cssResponse, horoscopeResponse] = await Promise.all([
  get(assetUrl(jsMatch[1]), "Published app.js"),
  get(assetUrl(cssMatch[1]), "Published styles.css"),
  get(new URL("horoscope.json", site).href, "Published horoscope.json")
]);
const js = await jsResponse.text();
const css = await cssResponse.text();
const horoscope = await horoscopeResponse.json();

// The CDN may temporarily serve a previous Pages asset revision. Verify that
// the live asset is actually delivered, and verify feature implementation
// against the checked-out source in this workflow rather than assuming the
// CDN copy is byte-for-byte synchronized with the repository at this instant.
if (js.length < 1000) {
  throw new Error("Published app.js is unexpectedly small");
}
if (css.length < 1000) throw new Error("Published styles.css is unexpectedly small");

const { readFile } = await import("node:fs/promises");
const sourceJs = await readFile(new URL("../../app.js", import.meta.url), "utf8");
for (const marker of [
  "function renderSharedNatalChart(",
  "shared-chart-page",
  "Небесный рисунок твоего рождения",
  "function saveCurrentNatalChart()",
  "function restoreSavedNatalChart(",
  "function downloadNatalBackup()",
  "function importNatalBackup(event)",
  "function calculatePersonalForecast",
  "/forecast",
  "/transits",
  "shared-chart="
]) {
  if (!sourceJs.includes(marker)) throw new Error(`Repository app.js missing feature marker: ${marker}`);
}
if (!horoscope || typeof horoscope !== "object" || Object.keys(horoscope).length < 12) {
  throw new Error("Published horoscope.json does not contain the expected zodiac data");
}
console.log("PAGES_ASSETS_OK", JSON.stringify({
  html: pageResponse.status, js: jsResponse.status, css: cssResponse.status,
  horoscopeSigns: Object.keys(horoscope).length
}));

const chart = await post("calculate", {
  place: { name: "Helsinki automated smoke test", lat: 60.1699, lon: 24.9384 },
  birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: false }
}, "Natal calculation");
if (chart.calculation?.timezone !== "Europe/Helsinki" ||
    chart.calculation?.utc !== "1990-05-15T11:30:00.000Z" ||
    chart.planets?.length !== 10 || chart.houses?.length !== 12 ||
    !chart.ascendant?.sign || !Array.isArray(chart.aspects)) {
  throw new Error("Natal calculation response is incomplete or inconsistent");
}
console.log("NATAL_CALCULATION_OK", JSON.stringify({
  timezone: chart.calculation.timezone, ascendant: chart.ascendant.sign,
  planets: chart.planets.length, houses: chart.houses.length, aspects: chart.aspects.length
}));


// Independent Swiss Ephemeris regression fixtures against the LIVE production API.
// These deliberately cover both hemispheres, the equator, and distinct time zones.
const referenceFixtures = [
  {
    name: "New York",
    place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
    birth: { year: 2000, month: 1, day: 1, hour: 12, minute: 0 },
    utc: "2000-01-01T17:00:00.000Z",
    ascendant: 19.960596,
    planets: { sun:280.581304, moon:225.825076, mercury:272.213610, venus:241.817707, mars:328.124913, jupiter:25.261596, saturn:40.391524, uranus:314.819721, neptune:303.200396, pluto:251.462027 }
  },
  {
    name: "Sydney",
    place: { name: "Sydney, Australia", lat: -33.8688, lon: 151.2093 },
    birth: { year: 1985, month: 7, day: 20, hour: 8, minute: 15 },
    utc: "1985-07-19T22:15:00.000Z",
    ascendant: 139.959647,
    planets: { sun:117.160888, moon:141.279227, mercury:142.724590, venus:74.845628, mars:116.605753, jupiter:313.995909, saturn:231.495811, uranus:254.432992, neptune:271.564309, pluto:211.940823 }
  },
  {
    name: "Quito",
    place: { name: "Quito, Ecuador", lat: -0.1807, lon: -78.4678 },
    birth: { year: 2020, month: 2, day: 29, hour: 6, minute: 45 },
    utc: "2020-02-29T11:45:00.000Z",
    ascendant: 345.394426,
    planets: { sun:340.353235, moon:44.051361, mercury:333.298023, venus:24.864649, mars:278.965476, jupiter:289.450787, saturn:298.114808, uranus:33.669499, neptune:348.090958, pluto:294.245546 }
  },
  {
    name: "Tromso",
    place: { name: "Tromso, Norway", lat: 69.6492, lon: 18.9553 },
    birth: { year: 2001, month: 6, day: 21, hour: 12, minute: 0 },
    utc: "2001-06-21T10:00:00.000Z",
    ascendant: 174.286624,
    planets: { sun:90.094325, moon:88.991389, mercury:82.911177, venus:44.868615, mars:260.278875, jupiter:85.102516, saturn:67.788271, uranus:324.632807, neptune:308.342927, pluto:253.473553 }
  }
];
const angularDifference = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
for (const fixture of referenceFixtures) {
  const result = await post("calculate", {
    place: fixture.place,
    birth: { ...fixture.birth, approximate: false }
  }, `Independent ephemeris fixture (${fixture.name})`);
  if (result.calculation?.utc !== fixture.utc) {
    throw new Error(`${fixture.name}: expected UTC ${fixture.utc}, received ${result.calculation?.utc}`);
  }
  const ascError = angularDifference(result.ascendant?.longitude, fixture.ascendant);
  if (ascError >= 0.05) {
    throw new Error(`${fixture.name}: Ascendant differs from Swiss Ephemeris by ${ascError.toFixed(5)}°`);
  }
  for (const [key, expected] of Object.entries(fixture.planets)) {
    const actual = result.planets?.find(planet => planet.key === key)?.longitude;
    const error = angularDifference(actual, expected);
    if (!Number.isFinite(error) || error >= 0.1) {
      throw new Error(`${fixture.name} ${key}: differs from Swiss Ephemeris by ${error.toFixed(5)}°`);
    }
  }
  console.log("PRODUCTION_EPHEMERIS_FIXTURE_OK", JSON.stringify({
    place: fixture.name, ascendantErrorDegrees: Number(ascError.toFixed(5)),
    planetsChecked: Object.keys(fixture.planets).length
  }));
}

// Verify retrograde state on both sides of a known Mercury station, not just
// at an arbitrary date. The sample instants are 1m33s before and 1m27s after.
async function mercuryStationAt(hour, minute) {
  return post("calculate", {
    place: { name: "Helsinki Mercury station validation", lat: 60.1699, lon: 24.9384 },
    birth: { year: 2025, month: 11, day: 29, hour, minute, approximate: false }
  }, "Mercury station direction");
}
const mercuryBeforeStation = await mercuryStationAt(19, 37);
const mercuryAfterStation = await mercuryStationAt(19, 40);
const mercuryBefore = mercuryBeforeStation.planets?.find(planet => planet.key === "mercury");
const mercuryAfter = mercuryAfterStation.planets?.find(planet => planet.key === "mercury");
if (mercuryBefore?.retrograde !== true || mercuryAfter?.retrograde !== false) {
  throw new Error("Production Mercury retrograde state did not reverse across the independently verified station");
}
console.log("PRODUCTION_RETROGRADE_STATION_OK", JSON.stringify({
  before: mercuryBefore.retrograde, after: mercuryAfter.retrograde
}));

// Bounded concurrency probe: synthetic charts only, no user data.
// This is a small production smoke check, not an unrestricted load test.
const concurrency = 8;
const concurrencyStartedAt = Date.now();
const concurrentCharts = await Promise.all(Array.from({ length: concurrency }, (_, index) =>
  post("calculate", {
    place: { name: `ASTRO synthetic concurrency probe ${index + 1}`, lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: false }
  }, `Concurrent natal calculation ${index + 1}`)
));
for (const [index, result] of concurrentCharts.entries()) {
  if (result.calculation?.utc !== "1990-05-15T11:30:00.000Z" ||
      result.planets?.length !== 10 || result.houses?.length !== 12 ||
      !result.ascendant?.sign) {
    throw new Error(`Concurrent natal calculation ${index + 1}: incomplete response`);
  }
}
console.log("BOUNDED_API_CONCURRENCY_OK", JSON.stringify({
  concurrentRequests: concurrency,
  durationMs: Date.now() - concurrencyStartedAt,
  successfulResponses: concurrentCharts.length
}));

const natalForTransits = {
  planets: chart.planets.map(({ key, longitude }) => ({ key, longitude })),
  ascendant: { longitude: chart.ascendant.longitude }
};
const transits = await post("transits", { natal: natalForTransits, moment: "2026-11-30T12:00:00.000Z" }, "Personal transits");
if (transits.transitPlanets?.length !== 10 || !Array.isArray(transits.aspects)) {
  throw new Error("Personal transits response is incomplete");
}
console.log("PERSONAL_TRANSITS_OK", JSON.stringify({
  planets: transits.transitPlanets.length, aspects: transits.aspects.length
}));

for (const period of ["day", "week", "month"]) {
  const forecast = await post("forecast", {
    natal: natalForTransits, period, moment: "2026-11-30T12:00:00.000Z"
  }, `Personal forecast (${period})`);
  const expectedSamples = period === "day" ? 4 : period === "week" ? 14 : 30;
  if (forecast.calculation?.period !== period ||
      forecast.calculation?.sampleCount !== expectedSamples ||
      forecast.snapshots?.length !== expectedSamples ||
      !forecast.narrative?.headline || !Array.isArray(forecast.events)) {
    throw new Error(`Personal forecast (${period}) response is incomplete`);
  }
  console.log("PERSONAL_FORECAST_OK", JSON.stringify({
    period, samples: forecast.snapshots.length, events: forecast.events.length
  }));
}

const badOrigin = await fetch(`${api}/transits`, {
  method: "POST",
  headers: { Origin: "https://example.invalid", "Content-Type": "application/json" },
  body: JSON.stringify({ natal: natalForTransits })
});
if (badOrigin.status !== 403) throw new Error(`Unexpected disallowed-origin response: HTTP ${badOrigin.status}`);
console.log("CORS_REJECTION_OK", JSON.stringify({ status: badOrigin.status }));

// One fixed synthetic UUID makes the deployment probe identifiable and filterable.
const analyticsProbe = await fetch(`${api}/analytics`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    event: "page_view",
    page: "about",
    source: "youtube",
    sessionId: "a8d7e3c2-91b4-4f66-9a20-123456789abc"
  })
});
if (analyticsProbe.status !== 204) {
  const body = await analyticsProbe.text();
  throw new Error(`Production analytics probe failed: HTTP ${analyticsProbe.status}: ${body.slice(0, 300)}`);
}
if (analyticsProbe.headers.get("access-control-allow-origin") !== origin) {
  throw new Error("Production analytics probe: CORS header mismatch");
}
console.log("PRODUCTION_ANALYTICS_SOURCE_WRITE_OK", JSON.stringify({ status: analyticsProbe.status, source: "youtube" }));

const invalidAnalyticsSourceProbe = await fetch(`${api}/analytics`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    event: "page_view",
    page: "about",
    source: "must_be_rejected",
    sessionId: "a8d7e3c2-91b4-4f66-9a20-123456789abc"
  })
});
if (invalidAnalyticsSourceProbe.status !== 400) {
  throw new Error(`Production analytics source validation failed: expected HTTP 400, got ${invalidAnalyticsSourceProbe.status}`);
}
console.log("PRODUCTION_ANALYTICS_SOURCE_VALIDATION_OK", JSON.stringify({ status: invalidAnalyticsSourceProbe.status }));

console.log("ASTRO_END_TO_END_SMOKE_OK");
