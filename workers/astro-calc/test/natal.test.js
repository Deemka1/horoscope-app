import test from "node:test";
import assert from "node:assert/strict";
import * as Astronomy from "astronomy-engine";
import { calculateAscendant, calculateNatalChart, calculateRetrograde } from "../src/index.js";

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
