import test from "node:test";
import assert from "node:assert/strict";
import { calculateAscendant, calculateNatalChart } from "../src/index.js";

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
\ntest("Approximate birth time is explicitly marked in the result", () => {
  const chart = calculateNatalChart({
    place: { name: "Helsinki, Finland", lat: 60.1699, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30, approximate: true }
  });
  assert.equal(chart.calculation.timeAccuracy, "approximate");
});

test("Out-of-range geographic coordinates are rejected", () => {
  assert.throws(() => calculateNatalChart({
    place: { name: "Invalid", lat: 120, lon: 24.9384 },
    birth: { year: 1990, month: 5, day: 15, hour: 14, minute: 30 }
  }));
});
