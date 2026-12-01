const base = "https://astro-calc-staging.fit-for.workers.dev";
const origin = "https://deemka1.github.io";
const geoResponse = await fetch(`${base}/geocode?q=Helsinki`, { headers: { Origin: origin } });
if (!geoResponse.ok) throw new Error(`Geocode HTTP ${geoResponse.status}`);
const geo = await geoResponse.json();
if (!Array.isArray(geo.places) || geo.places.length === 0) throw new Error("No geocoding candidates");
const response = await fetch(`${base}/calculate`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ place: { name: "Helsinki smoke test", lat: 60.1699, lon: 24.9384 }, birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: false } }) });
if (!response.ok) throw new Error(`Calculate HTTP ${response.status}: ${await response.text()}`);
const chart = await response.json();
if (chart.calculation?.timezone !== "Europe/Helsinki") throw new Error("Wrong timezone");
if (chart.calculation?.utc !== "1990-05-15T11:30:00.000Z") throw new Error("Wrong UTC conversion");
if (chart.calculation?.timeAccuracy !== "exact") throw new Error("Wrong time accuracy");
if (!chart.ascendant?.sign || chart.planets?.length !== 10 || chart.houses?.length !== 12 || !Array.isArray(chart.aspects)) throw new Error("Incomplete natal chart");
if (response.headers.get("access-control-allow-origin") !== origin) throw new Error("CORS mismatch");
console.log("STAGING_SMOKE_OK", JSON.stringify({ geocodeCandidates: geo.places.length, timezone: chart.calculation.timezone, utc: chart.calculation.utc, ascendant: chart.ascendant, planets: chart.planets.length, houses: chart.houses.length, aspects: chart.aspects.length }));

async function calculateAt(hour, minute) {
  const response = await fetch(`${base}/calculate`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      place: { name: "Helsinki station test", lat: 60.1699, lon: 24.9384 },
      birth: { year: 2025, month: 11, day: 29, hour, minute, approximate: false }
    })
  });
  if (!response.ok) throw new Error(`Station calculation HTTP ${response.status}: ${await response.text()}`);
  return response.json();
}
const beforeStation = await calculateAt(19, 37); // 17:37 UTC, 1m33s before Mercury station
const afterStation = await calculateAt(19, 40);  // 17:40 UTC, 1m27s after Mercury station
const mercuryBefore = beforeStation.planets.find(planet => planet.key === "mercury");
const mercuryAfter = afterStation.planets.find(planet => planet.key === "mercury");
if (mercuryBefore?.retrograde !== true) throw new Error("Mercury should be retrograde immediately before station");
if (mercuryAfter?.retrograde !== false) throw new Error("Mercury should be direct immediately after station");
console.log("STAGING_STATION_OK", JSON.stringify({ before: mercuryBefore, after: mercuryAfter }));

const natal = {
  planets: chart.planets.map(({ key, longitude }) => ({ key, longitude })),
  ascendant: { longitude: chart.ascendant.longitude }
};
const transitsResponse = await fetch(`${base}/transits`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ natal, moment: "2026-12-01T12:00:00.000Z" })
});
if (!transitsResponse.ok) throw new Error(`STAGING transits HTTP ${transitsResponse.status}: ${await transitsResponse.text()}`);
const transits = await transitsResponse.json();
if (transits.transitPlanets?.length !== 10 || !Array.isArray(transits.aspects)) throw new Error("STAGING returned an incomplete transit result");
if (transitsResponse.headers.get("access-control-allow-origin") !== origin) throw new Error("STAGING transits CORS mismatch");
console.log("STAGING_TRANSITS_OK", JSON.stringify({ planets: transits.transitPlanets.length, aspects: transits.aspects.length }));

const forecastResponse = await fetch(`${base}/forecast`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ natal, period: "month", moment: "2026-12-01T12:00:00.000Z" })
});
if (!forecastResponse.ok) throw new Error(`STAGING forecast HTTP ${forecastResponse.status}: ${await forecastResponse.text()}`);
const forecast = await forecastResponse.json();
if (forecast.calculation?.period !== "month" || forecast.calculation?.sampleCount !== 30 ||
    forecast.snapshots?.length !== 30 || !Array.isArray(forecast.events)) {
  throw new Error("STAGING returned an incomplete monthly forecast");
}
if (forecastResponse.headers.get("access-control-allow-origin") !== origin) throw new Error("STAGING forecast CORS mismatch");
console.log("STAGING_FORECAST_OK", JSON.stringify({ samples: forecast.snapshots.length, events: forecast.events.length }));

const secondChartResponse = await fetch(`${base}/calculate`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    place: { name: "New York compatibility smoke test", lat: 40.7128, lon: -74.0060 },
    birth: { year: 1988, month: 8, day: 22, hour: 9, minute: 15, approximate: false }
  })
});
if (!secondChartResponse.ok) throw new Error(`STAGING second chart HTTP ${secondChartResponse.status}: ${await secondChartResponse.text()}`);
const secondChart = await secondChartResponse.json();
const compatibilityResponse = await fetch(`${base}/compatibility`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    first: { planets: chart.planets, ascendant: chart.ascendant, calculation: chart.calculation },
    second: { planets: secondChart.planets, ascendant: secondChart.ascendant, calculation: secondChart.calculation }
  })
});
if (!compatibilityResponse.ok) throw new Error(`STAGING compatibility HTTP ${compatibilityResponse.status}: ${await compatibilityResponse.text()}`);
const compatibility = await compatibilityResponse.json();
if (compatibility.summary?.aspectCount !== compatibility.aspects?.length ||
    !Array.isArray(compatibility.houseOverlays) || compatibility.calculation?.houseOverlaysAvailable !== true) {
  throw new Error("STAGING returned an incomplete compatibility result");
}
if (compatibilityResponse.headers.get("access-control-allow-origin") !== origin) throw new Error("STAGING compatibility CORS mismatch");
console.log("STAGING_COMPATIBILITY_OK", JSON.stringify({ aspects: compatibility.aspects.length, houseOverlays: compatibility.houseOverlays.length }));

const natal = { planets: chart.planets.map(({ key, longitude }) => ({ key, longitude })), ascendant: { longitude: chart.ascendant.longitude } };
const compatibilityChartResponse = await fetch(`${base}/calculate`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ place: { name: "New York compatibility smoke test", lat: 40.7128, lon: -74.0060 }, birth: { year: 1988, month: 8, day: 22, hour: 9, minute: 15, approximate: false } }) });
if (!compatibilityChartResponse.ok) throw new Error(`Staging second chart HTTP ${compatibilityChartResponse.status}: ${await compatibilityChartResponse.text()}`);
const secondChart = await compatibilityChartResponse.json();
const compatibilityResponse = await fetch(`${base}/compatibility`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ first: { planets: chart.planets, ascendant: chart.ascendant, calculation: chart.calculation }, second: { planets: secondChart.planets, ascendant: secondChart.ascendant, calculation: secondChart.calculation } }) });
if (!compatibilityResponse.ok) throw new Error(`Staging compatibility HTTP ${compatibilityResponse.status}: ${await compatibilityResponse.text()}`);
const compatibility = await compatibilityResponse.json();
if (compatibility.summary?.aspectCount !== compatibility.aspects?.length || !Array.isArray(compatibility.houseOverlays)) throw new Error("Staging compatibility returned an incomplete result");
if (compatibilityResponse.headers.get("access-control-allow-origin") !== origin) throw new Error("Staging compatibility CORS mismatch");
console.log("STAGING_COMPATIBILITY_OK", JSON.stringify({ aspects: compatibility.aspects.length, houseOverlays: compatibility.houseOverlays.length }));
