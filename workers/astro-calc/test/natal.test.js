import test from "node:test";
import assert from "node:assert/strict";
import * as Astronomy from "astronomy-engine";
import worker, { calculateAscendant, calculateNatalChart, calculateRetrograde, calculateAspects, calculatePersonalForecast, calculateSynastry, recordAnalyticsEvent } from "../src/index.js";

test("Ascendant is a valid tropical longitude", () => {
  const date = new Date("2000-01-01T12:00:00.000Z");
  const value = calculateAscendant(date, 55.7558, 37.6173);
  assert.ok(value >= 0 && value < 360);
});

test("Ascendant calculation uses geographic latitude", () => {
  const date = new Date("2000-01-01T12:00:00.000Z");
  const atEquator = calculateAscendant(date, 0, 37.6173);
  const atNorthernLatitude = calculateAscendant(date, 55.7558, 37.6173);
  assert.ok(Math.abs(((atEquator - atNorthernLatitude + 540) % 360) - 180) > 0.1);
});

test("Natal chart contains ten planets, twelve Whole Sign houses and aspects", () => {
  const chart = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  assert.equal(chart.planets.length, 10);
  assert.equal(chart.houses.length, 12);
  assert.equal(chart.calculation.houseSystem, "Whole Sign");
  assert.match(chart.calculation.timezone, /^Europe\//);
  assert.ok(chart.ascendant.longitude >= 0 && chart.ascendant.longitude < 360);
  assert.ok(chart.planets.every((planet) => Number.isInteger(planet.house) && planet.house >= 1 && planet.house <= 12));
  assert.ok(chart.aspects.every((aspect) => aspect.orb >= 0));
});

test("Nonexistent local time during DST jump is rejected", () => {
  assert.throws(() => calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 2024, month: 3, day: 31, hour: 3, minute: 30 }
  }), /ambiguous|exist|time|DateTime|multiple|gap/i);
});


test("DST gaps and repeated wall times are rejected in multiple time zones", () => {
  const cases = [
    {
      name: "New York spring gap",
      place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
      birth: { year: 2024, month: 3, day: 10, hour: 2, minute: 30 }
    },
    {
      name: "New York autumn fold",
      place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
      birth: { year: 2024, month: 11, day: 3, hour: 1, minute: 30 }
    },
    {
      name: "Sydney spring gap",
      place: { name: "Sydney, Australia", lat: -33.8688, lon: 151.2093 },
      birth: { year: 2024, month: 10, day: 6, hour: 2, minute: 30 }
    },
    {
      name: "Sydney autumn fold",
      place: { name: "Sydney, Australia", lat: -33.8688, lon: 151.2093 },
      birth: { year: 2024, month: 4, day: 7, hour: 2, minute: 30 }
    }
  ];

  for (const fixture of cases) {
    assert.throws(
      () => calculateNatalChart({ place: fixture.place, birth: fixture.birth }),
      undefined,
      fixture.name
    );
  }
});

test("Invalid calendar dates are rejected", () => {
  assert.throws(() => calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 2, day: 30, hour: 12, minute: 0 }
  }));
});

test("Ascendant matches an independent Swiss Ephemeris reference", () => {
  // 1990-05-15 14:30 in Helsinki (UTC+03:00), Swiss Ephemeris Asc = 167.8339°.
  // The result should be effectively identical; this engine's documented ephemeris
  // accuracy is much finer than the deliberately generous 0.05° test tolerance.
  const value = calculateAscendant(
    new Date("1990-05-15T11:30:00.000Z"),
    60.1699,
    24.9384
  );
  const difference = Math.abs(((value - 167.8339 + 540) % 360) - 180);
  assert.ok(difference < 0.05, `expected ~167.8339°, received ${value}°`);
});

test("Repeated local time during DST fallback is rejected", () => {
  assert.throws(() => calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 2024, month: 10, day: 27, hour: 3, minute: 30 }
  }));
});

test("Planet longitudes match independent Swiss Ephemeris reference values", () => {
  const chart = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const expected = {
    sun: 54.376030,
    moon: 296.904539,
    mercury: 38.014987,
    venus: 12.794554,
    mars: 348.318381,
    jupiter: 99.537751,
    saturn: 295.249796,
    uranus: 279.184427,
    neptune: 284.353213,
    pluto: 226.168020
  };
  for (const planet of chart.planets) {
    const difference = Math.abs(((planet.longitude - expected[planet.key] + 540) % 360) - 180);
    assert.ok(difference < 0.1, `${planet.key}: expected ~${expected[planet.key]}°, received ${planet.longitude}°`);
  }
});


test("Exact local birth time is preserved and marked exact", () => {
  const chart = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 16, minute: 7 }
  });
  assert.equal(chart.calculation.localTime, "1990-05-15T16:07");
  assert.equal(chart.calculation.timeAccuracy, "exact");
  assert.equal(chart.calculation.utc, "1990-05-15T13:07:00.000Z");
});

test("Approximate birth time is explicitly marked in the result", () => {
  const chart = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: true }
  });
  assert.equal(chart.calculation.timeAccuracy, "approximate");
});


test("Retrograde direction matches independent Swiss Ephemeris station fixtures", () => {
  // Station instants were independently located with Swiss Ephemeris 2.10.03.
  // Check six hours on either side, where the expected longitude direction is stable.
  const cases = [
    ["Mercury", Astronomy.Body.Mercury, "2025-11-29T17:38:33.000Z", true, false],
    ["Venus", Astronomy.Body.Venus, "2026-11-14T00:27:30.000Z", true, false],
    ["Mars", Astronomy.Body.Mars, "2027-01-10T12:59:27.000Z", false, true],
    ["Jupiter", Astronomy.Body.Jupiter, "2026-03-11T03:30:08.000Z", true, false],
    ["Saturn", Astronomy.Body.Saturn, "2026-12-10T23:31:02.000Z", true, false],
    ["Uranus", Astronomy.Body.Uranus, "2026-09-10T18:27:19.000Z", false, true],
    ["Neptune", Astronomy.Body.Neptune, "2026-12-12T22:17:21.000Z", true, false],
    ["Pluto", Astronomy.Body.Pluto, "2026-10-16T02:40:15.000Z", true, false]
  ];

  for (const [name, body, station, beforeExpected, afterExpected] of cases) {
    const stationMs = Date.parse(station);
    const before = calculateRetrograde(body, new Date(stationMs - 6 * 60 * 60 * 1000));
    const after = calculateRetrograde(body, new Date(stationMs + 6 * 60 * 60 * 1000));
    assert.equal(before, beforeExpected, `${name}: direction six hours before station`);
    assert.equal(after, afterExpected, `${name}: direction six hours after station`);
  }
});

test("Out-of-range geographic coordinates are rejected", () => {
  assert.throws(() => calculateNatalChart({
    place: { name: "Invalid", lat: 120, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  }));
});


test("Natal positions match independent Swiss Ephemeris fixtures across hemispheres and time zones", () => {
  // Reference values generated independently with Swiss Ephemeris 2.10.03
  // (geocentric tropical ecliptic longitudes; Whole Sign Ascendant reference).
  // These cases deliberately span north/south hemispheres, the equator,
  // negative/positive longitude, leap day, and historical timezone offsets.
  const fixtures = [
    {
      name: "New York",
      place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
      birth: { year: 2000, month: 1, day: 1, hour: 12, minute: 0 },
      utc: "2000-01-01T17:00:00.000Z",
      ascendant: 19.960596,
      planets: {
        sun: 280.581304, moon: 225.825076, mercury: 272.213610,
        venus: 241.817707, mars: 328.124913, jupiter: 25.261596,
        saturn: 40.391524, uranus: 314.819721, neptune: 303.200396,
        pluto: 251.462027
      }
    },
    {
      name: "Sydney",
      place: { name: "Sydney, Australia", lat: -33.8688, lon: 151.2093 },
      birth: { year: 1985, month: 7, day: 20, hour: 8, minute: 15 },
      utc: "1985-07-19T22:15:00.000Z",
      ascendant: 139.959647,
      planets: {
        sun: 117.160888, moon: 141.279227, mercury: 142.724590,
        venus: 74.845628, mars: 116.605753, jupiter: 313.995909,
        saturn: 231.495811, uranus: 254.432992, neptune: 271.564309,
        pluto: 211.940823
      }
    },
    {
      name: "Quito",
      place: { name: "Quito, Ecuador", lat: -0.1807, lon: -78.4678 },
      birth: { year: 2020, month: 2, day: 29, hour: 6, minute: 45 },
      utc: "2020-02-29T11:45:00.000Z",
      ascendant: 345.394426,
      planets: {
        sun: 340.353235, moon: 44.051361, mercury: 333.298023,
        venus: 24.864649, mars: 278.965476, jupiter: 289.450787,
        saturn: 298.114808, uranus: 33.669499, neptune: 348.090958,
        pluto: 294.245546
      }
    },
    {
      name: "Moscow",
      place: { name: "Moscow, Russia", lat: 55.7558, lon: 37.6173 },
      birth: { year: 1975, month: 11, day: 3, hour: 23, minute: 10 },
      utc: "1975-11-03T20:10:00.000Z",
      ascendant: 135.409236,
      planets: {
        sun: 220.783614, moon: 224.841631, mercury: 205.999398,
        venus: 174.259208, mars: 92.614604, jupiter: 16.956120,
        saturn: 122.862880, uranus: 213.322017, neptune: 250.405529,
        pluto: 190.325518
      }
    },
    {
      name: "Tromso",
      place: { name: "Tromso, Norway", lat: 69.6492, lon: 18.9553 },
      birth: { year: 2001, month: 6, day: 21, hour: 12, minute: 0 },
      utc: "2001-06-21T10:00:00.000Z",
      ascendant: 174.286624,
      planets: {
        sun: 90.094325, moon: 88.991389, mercury: 82.911177,
        venus: 44.868615, mars: 260.278875, jupiter: 85.102516,
        saturn: 67.788271, uranus: 324.632807, neptune: 308.342927,
        pluto: 253.473553
      }
    },
    {
      name: "Singapore",
      place: { name: "Singapore", lat: 1.3521, lon: 103.8198 },
      birth: { year: 2023, month: 10, day: 29, hour: 12, minute: 0 },
      utc: "2023-10-29T04:00:00.000Z",
      ascendant: 288.937407,
      planets: {
        sun: 215.467287, moon: 39.641875, mercury: 221.210638,
        venus: 169.142585, mars: 221.601969, jupiter: 41.191886,
        saturn: 330.545865, uranus: 51.697629, neptune: 355.283730,
        pluto: 297.972009
      }
    },
    {
      name: "Reykjavik",
      place: { name: "Reykjavik, Iceland", lat: 64.1466, lon: -21.9426 },
      birth: { year: 1980, month: 12, day: 21, hour: 12, minute: 0 },
      utc: "1980-12-21T12:00:00.000Z",
      ascendant: 274.839006,
      planets: {
        sun: 269.790672, moon: 86.373944, mercury: 264.192032,
        venus: 244.031905, mars: 292.624290, jupiter: 188.592044,
        saturn: 189.075352, uranus: 237.858686, neptune: 262.663138,
        pluto: 203.959297
      }
    },
    {
      name: "Buenos Aires",
      place: { name: "Buenos Aires, Argentina", lat: -34.6037, lon: -58.3816 },
      birth: { year: 1995, month: 4, day: 2, hour: 12, minute: 0 },
      utc: "1995-04-02T15:00:00.000Z",
      ascendant: 72.195359,
      planets: {
        sun: 12.406674, moon: 41.155518, mercury: 0.575719,
        venus: 336.480914, mars: 133.632733, jupiter: 255.381502,
        saturn: 348.332665, uranus: 300.030362, neptune: 295.374148,
        pluto: 240.362942
      }
    },
    {
      name: "Tokyo",
      place: { name: "Tokyo, Japan", lat: 35.6762, lon: 139.6503 },
      birth: { year: 2011, month: 3, day: 11, hour: 14, minute: 46 },
      utc: "2011-03-11T05:46:00.000Z",
      ascendant: 134.498597,
      planets: {
        sun: 350.305830, moon: 60.127462, mercury: 2.811684,
        venus: 310.820502, mars: 342.780730, jupiter: 10.130993,
        saturn: 195.635084, uranus: 359.954982, neptune: 329.197353,
        pluto: 277.285427
      }
    },
    {
      name: "Longyearbyen high Arctic latitude",
      place: { name: "Longyearbyen, Svalbard", lat: 78.2232, lon: 15.6469 },
      birth: { year: 1990, month: 1, day: 15, hour: 12, minute: 0 },
      utc: "1990-01-15T11:00:00.000Z",
      ascendant: 338.396653,
      planets: {
        sun: 295.035826, moon: 166.980168, mercury: 281.374455,
        venus: 300.710349, mars: 259.879432, jupiter: 93.370881,
        saturn: 287.309601, uranus: 276.610869, neptune: 282.564233,
        pluto: 227.427361
      }
    },
    {
      name: "Utqiagvik Arctic Alaska",
      place: { name: "Utqiagvik, Alaska, USA", lat: 71.2906, lon: -156.7887 },
      birth: { year: 2000, month: 6, day: 1, hour: 12, minute: 0 },
      utc: "2000-06-01T20:00:00.000Z",
      ascendant: 153.753974,
      planets: {
        sun: 71.607841, moon: 62.126815, mercury: 93.872661,
        venus: 68.999149, mars: 80.069111, jupiter: 53.689301,
        saturn: 53.243356, uranus: 320.801630, neptune: 306.416699,
        pluto: 251.538286
      }
    },
    {
      name: "Singapore near equator",
      place: { name: "Singapore", lat: 1.3521, lon: 103.8198 },
      birth: { year: 2000, month: 6, day: 1, hour: 12, minute: 0 },
      utc: "2000-06-01T04:00:00.000Z",
      ascendant: 141.737385,
      planets: {
        sun: 70.968756, moon: 52.244060, mercury: 92.931706,
        venus: 68.179877, mars: 79.614862, jupiter: 53.534845,
        saturn: 53.160180, uranus: 320.805490, neptune: 306.424947,
        pluto: 251.556353
      }
    },
    {
      name: "Reykjavik",
      place: { name: "Reykjavik, Iceland", lat: 64.1466, lon: -21.9426 },
      birth: { year: 1980, month: 12, day: 1, hour: 12, minute: 0 },
      utc: "1980-12-01T12:00:00.000Z",
      ascendant: 258.622326,
      planets: {
        sun: 249.459026, moon: 182.365254, mercury: 233.518238,
        venus: 219.177867, mars: 277.173686, jupiter: 186.103843,
        saturn: 187.781844, uranus: 236.689878, neptune: 261.910856,
        pluto: 203.442586
      }
    },
    {
      name: "Buenos Aires",
      place: { name: "Buenos Aires, Argentina", lat: -34.6037, lon: -58.3816 },
      birth: { year: 1995, month: 7, day: 9, hour: 12, minute: 0 },
      utc: "1995-07-09T15:00:00.000Z",
      ascendant: 185.747440,
      planets: {
        sun: 106.945373, moon: 247.004412, mercury: 88.251749,
        venus: 95.319898, mars: 173.193173, jupiter: 246.403604,
        saturn: 354.743081, uranus: 298.975663, neptune: 294.366837,
        pluto: 238.056761
      }
    },
    {
      name: "Tokyo",
      place: { name: "Tokyo, Japan", lat: 35.6762, lon: 139.6503 },
      birth: { year: 2010, month: 3, day: 21, hour: 6, minute: 0 },
      utc: "2010-03-20T21:00:00.000Z",
      ascendant: 4.641287,
      planets: {
        sun: 0.143394, moon: 58.107186, mercury: 6.401060,
        venus: 16.582586, mars: 120.902876, jupiter: 344.641069,
        saturn: 181.377174, uranus: 356.776800, neptune: 327.393342,
        pluto: 275.341818
      }
    }
  ];

  for (const fixture of fixtures) {
    const chart = calculateNatalChart({ place: fixture.place, birth: fixture.birth });
    assert.equal(chart.calculation.utc, fixture.utc, `${fixture.name}: UTC conversion`);
    const ascDifference = Math.abs(((chart.ascendant.longitude - fixture.ascendant + 540) % 360) - 180);
    assert.ok(ascDifference < 0.05, `${fixture.name}: expected Ascendant ~${fixture.ascendant}°, received ${chart.ascendant.longitude}°`);
    for (const planet of chart.planets) {
      const expected = fixture.planets[planet.key];
      const difference = Math.abs(((planet.longitude - expected + 540) % 360) - 180);
      assert.ok(difference < 0.1, `${fixture.name} ${planet.key}: expected ~${expected}°, received ${planet.longitude}°`);
    }
  }
});


test("Ascendant remains defined at near-polar latitude across solstices", () => {
  for (const date of [
    new Date("2024-06-21T12:00:00.000Z"),
    new Date("2024-12-21T12:00:00.000Z")
  ]) {
    const value = calculateAscendant(date, 89, 0);
    assert.ok(Number.isFinite(value) && value >= 0 && value < 360);
  }
});

test("Historical timezone offsets are resolved from the selected location", () => {
  const helsinki1942 = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1942, month: 6, day: 1, hour: 12, minute: 0 }
  });
  assert.equal(helsinki1942.calculation.timezone, "Europe/Helsinki");
  assert.equal(helsinki1942.calculation.utcOffset, "+03:00");
  assert.equal(helsinki1942.calculation.utc, "1942-06-01T09:00:00.000Z");

  const moscow2010 = calculateNatalChart({
    place: { name: "Moscow, Russia", lat: 55.7558, lon: 37.6173 },
    birth: { year: 2010, month: 7, day: 1, hour: 12, minute: 0 }
  });
  assert.equal(moscow2010.calculation.timezone, "Europe/Moscow");
  assert.equal(moscow2010.calculation.utcOffset, "+04:00");
  assert.equal(moscow2010.calculation.utc, "2010-07-01T08:00:00.000Z");
});

test("Valid local times on both sides of a DST transition retain their proper offsets", () => {
  const before = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 2024, month: 3, day: 31, hour: 1, minute: 30 }
  });
  const after = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 2024, month: 3, day: 31, hour: 4, minute: 30 }
  });
  assert.equal(before.calculation.utcOffset, "+02:00");
  assert.equal(after.calculation.utcOffset, "+03:00");
  assert.equal(before.calculation.utc, "2024-03-30T23:30:00.000Z");
  assert.equal(after.calculation.utc, "2024-03-31T01:30:00.000Z");
});

test("Retrograde calculation rejects invalid instants and always returns a boolean", () => {
  assert.throws(() => calculateRetrograde(Astronomy.Body.Mercury, new Date("invalid")), RangeError);
  for (const body of [
    Astronomy.Body.Mercury, Astronomy.Body.Venus, Astronomy.Body.Mars,
    Astronomy.Body.Jupiter, Astronomy.Body.Saturn, Astronomy.Body.Uranus,
    Astronomy.Body.Neptune, Astronomy.Body.Pluto
  ]) {
    const result = calculateRetrograde(body, new Date("2026-11-30T00:00:00.000Z"));
    assert.equal(typeof result, "boolean");
  }
});


test("Personal transits compare current planets with all natal planets", async () => {
  const { calculateTransits } = await import("../src/index.js");
  const natal = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const result = calculateTransits({
    natal: { planets: natal.planets, ascendant: natal.ascendant },
    moment: "2026-11-30T09:00:00.000Z"
  });

  assert.equal(result.calculation.moment, "2026-11-30T09:00:00.000Z");
  assert.equal(result.transitPlanets.length, 10);
  assert.ok(result.transitPlanets.every((planet) =>
    Number.isFinite(planet.longitude) && planet.longitude >= 0 && planet.longitude < 360 &&
    Number.isInteger(planet.house) && planet.house >= 1 && planet.house <= 12
  ));
  assert.ok(result.aspects.every((aspect) =>
    aspect.orb >= 0 && aspect.orb <= 3 &&
    ["точный", "сходящийся", "расходящийся", "почти неподвижный"].includes(aspect.phase)
  ));
  assert.ok(result.aspects.length > 0);
});

test("Personal transit calculation rejects incomplete or malformed natal data", async () => {
  const { calculateTransits } = await import("../src/index.js");
  assert.throws(() => calculateTransits({}), /натальную карту/i);
  assert.throws(() => calculateTransits({
    natal: { planets: [], ascendant: { longitude: 10 } }
  }), /10 планет/i);
  assert.throws(() => calculateTransits({
    natal: {
      planets: Array.from({ length: 10 }, (_, index) => ({
        key: ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"][index],
        longitude: index === 0 ? 360 : index * 20
      })),
      ascendant: { longitude: 10 }
    }
  }), /положения планет/i);
  assert.throws(() => calculateTransits({
    natal: {
      planets: Array.from({ length: 10 }, (_, index) => ({
        key: ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"][index],
        longitude: index * 20
      })),
      ascendant: { longitude: 10 }
    },
    moment: "not-a-date"
  }), /дата расчёта/i);
});


test("POST /transits exposes the personal transit calculation through the Worker API", async () => {
  const natal = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const request = new Request("https://astro-calc.test/transits", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://deemka1.github.io"
    },
    body: JSON.stringify({
      natal: { planets: natal.planets, ascendant: natal.ascendant },
      moment: "2026-11-30T09:00:00.000Z"
    })
  });
  const response = await worker.fetch(request, {});
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.calculation.moment, "2026-11-30T09:00:00.000Z");
  assert.equal(result.transitPlanets.length, 10);
  assert.ok(Array.isArray(result.aspects));
});


// Regression coverage for generated personalized interpretation fields.
// Keep API response summary wording covered by the same forecast contract test.
test("Personal forecast samples the selected period and groups active transit aspects", () => {
  const natal = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const result = calculatePersonalForecast({
    natal: { planets: natal.planets, ascendant: natal.ascendant },
    period: "week",
    moment: "2026-11-30T09:00:00.000Z"
  });
  assert.equal(result.calculation.period, "week");
  assert.equal(result.calculation.sampleCount, 14);
  assert.equal(result.snapshots.length, 14);
  assert.ok(result.events.every((event) =>
    event.sampleCount >= 1 && event.closestOrb >= 0 &&
    ["соединение", "секстиль", "квадрат", "трин", "оппозиция"].includes(event.aspect)
  ));
  assert.ok(result.events.every((event) =>
    event.interpretation &&
    typeof event.interpretation.meaning === "string" &&
    event.interpretation.meaning.length > 40 &&
    typeof event.interpretation.advice === "string" &&
    Number.isFinite(event.priorityScore) &&
    ["главная тема", "заметная тема", "дополнительный фон"].includes(event.priority)
  ));
  assert.ok(result.narrative && result.narrative.headline && result.narrative.overview &&
    result.narrative.focus && result.narrative.advice);
  assert.equal(result.narrative.focus, result.events[0].interpretation.meaning);
  assert.ok(!result.narrative.focus.includes(result.events[1]?.interpretation?.meaning || "__no-second-event__"));
  assert.match(result.narrative.overview, /аспектных связей/);
  assert.doesNotMatch(result.narrative.overview, /повторяющихся аспектных тем/);
  assert.ok(result.snapshots[0].moment < result.snapshots.at(-1).moment);
});

test("Personal forecast rejects unknown periods and invalid moments", () => {
  const natal = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const input = { natal: { planets: natal.planets, ascendant: natal.ascendant } };
  assert.throws(() => calculatePersonalForecast({ ...input, period: "year" }), /период/i);
  assert.throws(() => calculatePersonalForecast({ ...input, period: "day", moment: "bad-date" }), /дата прогноза/i);
});

test("POST /forecast exposes period forecast through the Worker API", async () => {
  const natal = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const request = new Request("https://astro-calc.test/forecast", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://deemka1.github.io" },
    body: JSON.stringify({
      natal: { planets: natal.planets, ascendant: natal.ascendant },
      period: "day",
      moment: "2026-11-30T09:00:00.000Z"
    })
  });
  const response = await worker.fetch(request, {});
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.calculation.sampleCount, 4);
  assert.equal(result.snapshots.length, 4);
});


test("Analytics accepts only allowlisted event metadata and writes no user payload", () => {
  let recorded;
  const env = { ASTRO_EVENTS: { writeDataPoint: (point) => { recorded = point; } } };
  const input = {
    event: "natal_calculation_succeeded",
    page: "natal",
    sessionId: "123e4567-e89b-42d3-a456-426614174000"
  };
  recordAnalyticsEvent(input, env);
  assert.deepEqual(recorded, {
    blobs: ["natal_calculation_succeeded", "natal", "direct"],
    doubles: [1],
    indexes: [input.sessionId]
  });
});

test("Analytics accepts the privacy-safe natal funnel events", () => {
  const events = [
    "natal_entry_cta_clicked",
    "natal_city_search_started",
    "natal_city_search_succeeded",
    "natal_city_search_failed",
    "natal_city_selected"
  ];
  for (const event of events) {
    let recorded;
    recordAnalyticsEvent({
      event,
      page: event === "natal_entry_cta_clicked" ? "horoscope" : "natal",
      source: "direct",
      sessionId: "123e4567-e89b-42d3-a456-426614174000"
    }, { ASTRO_EVENTS: { writeDataPoint: (point) => { recorded = point; } } });
    assert.deepEqual(recorded.blobs, [event, event === "natal_entry_cta_clicked" ? "horoscope" : "natal", "direct"]);
    assert.deepEqual(Object.keys(recorded).sort(), ["blobs", "doubles", "indexes"]);
  }
});

test("Analytics rejects arbitrary event names, pages and malformed session IDs", () => {
  const env = { ASTRO_EVENTS: { writeDataPoint: () => assert.fail("must not write") } };
  const valid = { event: "page_view", page: "horoscope", sessionId: "123e4567-e89b-42d3-a456-426614174000" };
  assert.throws(() => recordAnalyticsEvent({ ...valid, event: "custom_payload" }, env), /событие аналитики/i);
  assert.throws(() => recordAnalyticsEvent({ ...valid, page: "birthplace=Moscow" }, env), /событие аналитики/i);
  assert.throws(() => recordAnalyticsEvent({ ...valid, sessionId: "not-a-session" }, env), /событие аналитики/i);
  assert.throws(() => recordAnalyticsEvent({ ...valid, source: "raw-referrer.example/path" }, env), /событие аналитики/i);
});

test("POST /analytics records an allowlisted acquisition source", async () => {
  let recorded;
  const request = new Request("https://astro-calc.test/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://deemka1.github.io" },
    body: JSON.stringify({
      event: "natal_calculation_succeeded",
      page: "natal",
      source: "youtube",
      sessionId: "123e4567-e89b-42d3-a456-426614174000"
    })
  });
  const response = await worker.fetch(request, {
    ASTRO_EVENTS: { writeDataPoint: (point) => { recorded = point; } }
  });
  assert.equal(response.status, 204);
  assert.deepEqual(recorded.blobs, ["natal_calculation_succeeded", "natal", "youtube"]);
});

test("POST /analytics records an opted-in event and returns no content", async () => {
  let recorded;
  const request = new Request("https://astro-calc.test/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://deemka1.github.io" },
    body: JSON.stringify({
      event: "page_view",
      page: "horoscope",
      sessionId: "123e4567-e89b-42d3-a456-426614174000"
    })
  });
  const response = await worker.fetch(request, {
    ASTRO_EVENTS: { writeDataPoint: (point) => { recorded = point; } }
  });
  assert.equal(response.status, 204);
  assert.deepEqual(recorded.blobs, ["page_view", "horoscope", "direct"]);
});


test("Aspect classification respects exact angles, configured orbs and wraparound", () => {
  const cases = [
    ["соединение", 0, 8],
    ["секстиль", 60, 4],
    ["квадрат", 90, 6],
    ["трин", 120, 6],
    ["оппозиция", 180, 8]
  ];
  const makePair = (angle, orb, firstKey = "mercury") => [
    { key: firstKey, name: firstKey, longitude: 10 },
    { key: "mars", name: "Mars", longitude: 10 + angle + orb }
  ];
  for (const [name, exact, baseOrb] of cases) {
    const inside = calculateAspects(makePair(exact, baseOrb));
    assert.equal(inside.length, 1, name + ": exact configured orb is included");
    assert.equal(inside[0].aspect, name);
    const outside = calculateAspects(makePair(exact, baseOrb + 0.02));
    assert.equal(outside.length, 0, name + ": values outside configured orb are excluded");
  }

  // Luminaries intentionally receive a two-degree wider orb.
  assert.equal(calculateAspects(makePair(90, 8, "sun")).length, 1);
  assert.equal(calculateAspects(makePair(90, 8.02, "sun")).length, 0);

  // Angular separation is circular: 359° and 1° form a 2° conjunction.
  const wrapped = calculateAspects([
    { key: "mercury", name: "Mercury", longitude: 359 },
    { key: "mars", name: "Mars", longitude: 1 }
  ]);
  assert.equal(wrapped.length, 1);
  assert.equal(wrapped[0].aspect, "соединение");
  assert.equal(wrapped[0].orb, 2);
});

test("Aspect calculation emits at most one major aspect per planet pair", () => {
  const planets = [
    { key: "sun", name: "Sun", longitude: 0 },
    { key: "moon", name: "Moon", longitude: 180 },
    { key: "mercury", name: "Mercury", longitude: 60 }
  ];
  const result = calculateAspects(planets);
  const pairs = result.map((item) => [item.planet1, item.planet2].sort().join(":"));
  assert.equal(new Set(pairs).size, pairs.length);
  assert.ok(result.every((item) => item.orb >= 0 && Number.isFinite(item.orb)));
});


test("Nearby locations on opposite sides of timezone borders resolve independently", () => {
  const fixtures = [
    {
      name: "Badajoz, Spain",
      place: { name: "Badajoz, Spain", lat: 38.8794, lon: -6.9707 },
      timezone: "Europe/Madrid",
      offset: "+01:00",
      utc: "2024-01-15T11:00:00.000Z"
    },
    {
      name: "Elvas, Portugal",
      place: { name: "Elvas, Portugal", lat: 38.8815, lon: -7.1630 },
      timezone: "Europe/Lisbon",
      offset: "+00:00",
      utc: "2024-01-15T12:00:00.000Z"
    },
    {
      name: "Raxaul, India",
      place: { name: "Raxaul, India", lat: 26.9797, lon: 84.8500 },
      timezone: "Asia/Kolkata",
      offset: "+05:30",
      utc: "2024-01-15T06:30:00.000Z"
    },
    {
      name: "Birgunj, Nepal",
      place: { name: "Birgunj, Nepal", lat: 27.0104, lon: 84.8774 },
      timezone: "Asia/Kathmandu",
      offset: "+05:45",
      utc: "2024-01-15T06:15:00.000Z"
    }
  ];

  for (const fixture of fixtures) {
    const chart = calculateNatalChart({
      place: fixture.place,
      birth: { year: 2024, month: 1, day: 15, hour: 12, minute: 0 }
    });
    assert.equal(chart.calculation.timezone, fixture.timezone, fixture.name + ": timezone polygon");
    assert.equal(chart.calculation.utcOffset, fixture.offset, fixture.name + ": historical offset");
    assert.equal(chart.calculation.utc, fixture.utc, fixture.name + ": local-to-UTC conversion");
  }
});


test("Synastry compares two natal charts and reports major aspects without birth details", () => {
  const first = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const second = calculateNatalChart({
    place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
    birth: { year: 1988, month: 8, day: 22, hour: 9, minute: 15 }
  });
  const result = calculateSynastry({
    first: { planets: first.planets, ascendant: first.ascendant, calculation: first.calculation },
    second: { planets: second.planets, ascendant: second.ascendant, calculation: second.calculation }
  });
  assert.equal(result.calculation.houseSystem, "Whole Sign");
  assert.ok(result.aspects.length > 0);
  assert.equal(result.summary.aspectCount, result.aspects.length);
  assert.ok(result.aspects.every((item) => item.orb >= 0 && item.orb <= 10));
  assert.ok(result.aspects.every((item) => item.meaning && item.themes.length === 2));
  assert.equal(result.houseOverlays.length, 20);
  assert.equal("birth" in result, false);
  assert.equal("place" in result, false);
});

test("Synastry omits house overlays when either birth time is approximate", () => {
  const first = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: true }
  });
  const second = calculateNatalChart({
    place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
    birth: { year: 1988, month: 8, day: 22, hour: 9, minute: 15 }
  });
  const result = calculateSynastry({
    first: { planets: first.planets, ascendant: first.ascendant, calculation: first.calculation },
    second: { planets: second.planets, ascendant: second.ascendant, calculation: second.calculation }
  });
  assert.equal(result.calculation.houseOverlaysAvailable, false);
  assert.equal(result.houseOverlays.length, 0);
  assert.ok(result.aspects.length > 0);
});

test("Synastry rejects incomplete or invalid natal charts", () => {
  assert.throws(() => calculateSynastry({ first: {}, second: {} }), /натальные карты/i);
  const chart = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const valid = { planets: chart.planets, ascendant: chart.ascendant };
  assert.throws(() => calculateSynastry({ first: valid, second: { ...valid, planets: valid.planets.slice(1) } }), /10 планет/i);
});

test("POST /compatibility exposes synastry through the Worker API", async () => {
  const first = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  });
  const second = calculateNatalChart({
    place: { name: "New York, USA", lat: 40.7128, lon: -74.0060 },
    birth: { year: 1988, month: 8, day: 22, hour: 9, minute: 15 }
  });
  const request = new Request("https://astro-calc.test/compatibility", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://deemka1.github.io" },
    body: JSON.stringify({
      first: { planets: first.planets, ascendant: first.ascendant, calculation: first.calculation },
      second: { planets: second.planets, ascendant: second.ascendant, calculation: second.calculation }
    })
  });
  const response = await worker.fetch(request, {});
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.summary.aspectCount, result.aspects.length);
});
