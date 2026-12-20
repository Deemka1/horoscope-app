import test from "node:test";
import assert from "node:assert/strict";
import { getPersonalForecast } from "./personal-forecast.js";
import { buildForecastNarrative } from "./index.js";

test("resolves mars_square_moon_7 from the natal Moon house", () => {
  const natalChart = {
    planets: [
      { key: "moon", house: 7, longitude: 120 },
      { key: "mars", house: 2, longitude: 45 }
    ]
  };
  const currentTransits = {
    aspects: [
      {
        transitKey: "mars",
        natalKey: "moon",
        aspect: "квадрат",
        // Deliberately conflicting: implementation must use natalChart's house.
        natalHouse: 2,
        orb: 0.4
      }
    ]
  };

  const result = getPersonalForecast(natalChart, currentTransits);

  for (const field of ["meaning", "advice", "opportunity", "risk"]) {
    assert.equal(typeof result[field], "string", `forecast ${field} must be a string`);
    assert.ok(result[field].trim(), `forecast ${field} must not be empty`);
  }
});

test("returns a safe fallback when no library key matches", () => {
  const natalChart = { planets: [{ key: "moon", house: 7 }] };
  const currentTransits = {
    aspects: [{ transitKey: "sun", natalKey: "moon", aspect: "соединение" }]
  };

  const result = getPersonalForecast(natalChart, currentTransits);

  assert.equal(typeof result.meaning, "string");
  assert.ok(result.meaning.trim());
  assert.equal(typeof result.advice, "string");
  assert.equal(typeof result.opportunity, "string");
  assert.equal(typeof result.risk, "string");
});


test("uses distinct contextual fallback copy for unsupported outer-planet events", () => {
  const natalChart = { planets: [{ key: "moon", name: "Луна", house: 7 }] };
  const makeAspect = (transitKey) => ({
    aspects: [{ transitKey, natalKey: "moon", aspect: "квадрат" }]
  });

  const jupiter = getPersonalForecast(natalChart, makeAspect("jupiter"));
  const uranus = getPersonalForecast(natalChart, makeAspect("uranus"));

  assert.match(jupiter.meaning, /Юпитера/);
  assert.match(uranus.meaning, /Урана/);
  assert.notEqual(jupiter.meaning, uranus.meaning);
  assert.notEqual(jupiter.advice, uranus.advice);
  assert.doesNotMatch(jupiter.meaning, /В этот период важно быть внимательным/);
});

test("builds a human narrative and removes repeated interpretation text", () => {
  const repeated = "Тема отношений требует ясного разговора.";
  const unique = "Рабочие договорённости лучше уточнить заранее.";
  const narrative = buildForecastNarrative([
    { transitPlanet: "Солнце", natalPlanet: "Луна", interpretation: { meaning: repeated, advice: "Сделай паузу." } },
    { transitPlanet: "Уран", natalPlanet: "Луна", interpretation: { meaning: repeated, advice: "Проверь детали." } },
    { transitPlanet: "Юпитер", natalPlanet: "Меркурий", interpretation: { meaning: unique, advice: "Запиши план." } }
  ], "день");

  assert.equal(narrative.overview, repeated);
  assert.equal(narrative.focus, unique);
  assert.doesNotMatch(JSON.stringify(narrative), /повторяющихся аспектных тем|связка|ваша натальная/);
});

test("uses a library entry when the natal planet house is passed to the resolver", () => {
  const natalChart = { planets: [{ key: "moon", name: "Луна", house: 7 }] };
  const result = getPersonalForecast(natalChart, {
    aspects: [{ transitKey: "mars", natalKey: "moon", aspect: "квадрат" }]
  });

  assert.match(result.meaning, /^Ты будешь заводиться с пол-оборота/);
  assert.match(result.advice, /скажи прямо/i);
});

test("uses corrected fallback cases for missing library key", () => {
  const natalChart = { planets: [{ key: "venus", name: "Венера", house: 3 }] };
  const currentTransits = {
    aspects: [{ transitKey: "pluto", natalKey: "venus", aspect: "квадрат" }]
  };
  const result = getPersonalForecast(natalChart, currentTransits);
  for (const field of ["meaning", "advice", "opportunity", "risk"]) {
    assert.equal(typeof result[field], "string", `forecast ${field} must be a string`);
    assert.ok(result[field].trim(), `forecast ${field} must not be empty`);
  }
  assert.match(result.meaning, /Плутона/);
  assert.match(result.meaning, /Венере/);
  assert.doesNotMatch(result.meaning, /к Венеры/);
  assert.doesNotMatch(result.meaning, /с Венеры/);
  assert.doesNotMatch(result.meaning, /ты чувствуешь/i);
  assert.doesNotMatch(result.meaning, /В этот период важно быть внимательным/);
  assert.doesNotMatch(result.meaning, /^Транзит /);
});
