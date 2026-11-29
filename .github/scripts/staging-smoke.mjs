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
