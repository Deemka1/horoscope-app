import test from "node:test";
import assert from "node:assert/strict";
import { getPersonalForecast } from "./personal-forecast.js";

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

  assert.deepEqual(result, {
    meaning: "В партнерских отношениях накапливается эмоциональное напряжение. Возможны обиды и взаимные претензии.",
    advice: "Не превращай эмоции в оружие. Говори о своих чувствах через 'я-сообщения' (Я чувствую..., когда...).",
    opportunity: "Возможность выяснить накопившиеся претензии и наконец расставить точки над i.",
    risk: "Разрыв отношений из-за неумения сдерживать гнев."
  });
});

test("returns a safe fallback when no library key matches", () => {
  const natalChart = { planets: [{ key: "moon", house: 7 }] };
  const currentTransits = {
    aspects: [{ transitKey: "sun", natalKey: "moon", aspect: "соединение" }]
  };

  const result = getPersonalForecast(natalChart, currentTransits);

  assert.equal(result.meaning, "В этот период важно быть внимательным к своим реакциям.");
  assert.equal(typeof result.advice, "string");
  assert.equal(typeof result.opportunity, "string");
  assert.equal(typeof result.risk, "string");
});
