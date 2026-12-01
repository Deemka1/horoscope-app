const base = "https://astro-calc.fit-for.workers.dev";
const origin = "https://deemka1.github.io";

const geoResponse = await fetch(`${base}/geocode?q=Helsinki`, {
  headers: { Origin: origin }
});
if (!geoResponse.ok) throw new Error(`Production geocode HTTP ${geoResponse.status}: ${await geoResponse.text()}`);
const geo = await geoResponse.json();
if (!Array.isArray(geo.places) || geo.places.length === 0) {
  throw new Error("Production geocoding returned no places");
}
if (geoResponse.headers.get("access-control-allow-origin") !== origin) {
  throw new Error("Production geocode CORS mismatch");
}

const response = await fetch(`${base}/calculate`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    place: { name: "Helsinki production smoke test", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: false }
  })
});
if (!response.ok) throw new Error(`Production calculate HTTP ${response.status}: ${await response.text()}`);
const chart = await response.json();
if (chart.calculation?.timezone !== "Europe/Helsinki") throw new Error("Production timezone mismatch");
if (chart.calculation?.utc !== "1990-05-15T11:30:00.000Z") throw new Error("Production UTC conversion mismatch");
if (chart.calculation?.timeAccuracy !== "exact") throw new Error("Production time accuracy mismatch");
if (!chart.ascendant?.sign || chart.planets?.length !== 10 || chart.houses?.length !== 12 || !Array.isArray(chart.aspects)) {
  throw new Error("Production returned an incomplete natal chart");
}
if (response.headers.get("access-control-allow-origin") !== origin) {
  throw new Error("Production calculate CORS mismatch");
}
console.log("PRODUCTION_SMOKE_OK", JSON.stringify({
  timezone: chart.calculation.timezone,
  utc: chart.calculation.utc,
  ascendant: chart.ascendant,
  planets: chart.planets.length,
  houses: chart.houses.length,
  aspects: chart.aspects.length
}));

// Verify the compatibility route using two real natal charts produced by
// the same production Worker. This catches stale Worker deployments that
// still serve /calculate but do not yet expose /compatibility.
const secondChartResponse = await fetch(`${base}/calculate`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({
    place: { name: "Stockholm compatibility smoke test", lat: 59.3293, lon: 18.0686 },
    birth: { year: 1992, month: 8, day: 21, hour: 9, minute: 15, approximate: false }
  })
});
if (!secondChartResponse.ok) {
  throw new Error(`Production second calculate HTTP ${secondChartResponse.status}: ${await secondChartResponse.text()}`);
}
const secondChart = await secondChartResponse.json();

const compatibilityResponse = await fetch(`${base}/compatibility`, {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ first: chart, second: secondChart })
});
if (!compatibilityResponse.ok) {
  throw new Error(`Production compatibility HTTP ${compatibilityResponse.status}: ${await compatibilityResponse.text()}`);
}
const compatibility = await compatibilityResponse.json();
if (!Number.isInteger(compatibility.summary?.aspectCount) ||
    !Array.isArray(compatibility.aspects) ||
    compatibility.summary.aspectCount !== compatibility.aspects.length ||
    !compatibility.calculation?.houseOverlaysAvailable) {
  throw new Error("Production compatibility returned an incomplete or inconsistent result");
}
if (compatibilityResponse.headers.get("access-control-allow-origin") !== origin) {
  throw new Error("Production compatibility CORS mismatch");
}
console.log("PRODUCTION_COMPATIBILITY_OK", JSON.stringify({
  aspectCount: compatibility.summary.aspectCount,
  supportive: compatibility.summary.supportive,
  challenging: compatibility.summary.challenging,
  houseOverlaysAvailable: compatibility.calculation.houseOverlaysAvailable
}));
