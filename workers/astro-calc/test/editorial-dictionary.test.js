import test from "node:test";
import assert from "node:assert/strict";
import { interpretForecastEvent } from "../src/index.js";

const houses = {
  1: "самопредъявление и первое впечатление",
  2: "личные деньги и ресурсы",
  3: "близкое окружение, переписка и короткие поездки",
  4: "дом и семья",
  5: "творчество, романтика и самовыражение",
  6: "работа, рутина и здоровье",
  7: "партнёрство и отношения один на один",
  8: "общие деньги и глубокие обязательства",
  9: "поездки, обучение и мировоззрение",
  10: "карьера и общественная роль",
  11: "друзья, планы и единомышленники",
  12: "отдых, завершение и скрытые темы"
};
const aspects = {
  "соединение": "opportunity",
  "трин": "opportunity",
  "секстиль": "opportunity",
  "квадрат": "caution",
  "оппозиция": "mixed"
};
const planets = {
  sun: ["Солнце", "свести разговор к своей точке зрения"],
  moon: ["Луна", "принять эмоцию за факт"],
  venus: ["Венера", "желание сохранить приятную атмосферу подтолкнёт к недосказанности"],
  mars: ["Марс", "сказать резче, чем хотел"],
  jupiter: ["Юпитер", "пообещать больше, чем реально успеешь"],
  saturn: ["Сатурн", "уйти в формальность и потерять живой смысл"],
  uranus: ["Уран", "сказать неожиданное, что не успел обдумать"],
  neptune: ["Нептун", "туман в деталях — кажется яснее, чем есть"],
  pluto: ["Плутон", "давить на собеседника сильнее, чем осознаёшь"]
};

test("Mercury editorial dictionary composes all 12 houses, 9 natal planets and 5 aspects", () => {
  for (const [houseNumber, houseTheme] of Object.entries(houses)) {
    for (const [planetKey, [planetName, expectedRisk]] of Object.entries(planets)) {
      for (const [aspectName, expectedValence] of Object.entries(aspects)) {
        const result = interpretForecastEvent({
          transitPlanet: "Меркурий",
          transitKey: "mercury",
          natalPlanet: planetName,
          natalKey: planetKey,
          natalHouse: Number(houseNumber),
          aspect: aspectName,
          phase: "точный",
          transitRetrograde: false
        });
        assert.match(result.meaning, new RegExp(houseTheme.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
        assert.equal(result.risk, expectedRisk, planetKey + " risk must override aspect generic risk");
        assert.equal(result.editorialValence, expectedValence);
        assert.ok(result.opportunity && result.advice, "all dictionary combinations must produce reviewed copy");
      }
    }
  }
});

test("non-Mercury transits do not borrow Mercury editorial copy", () => {
  const result = interpretForecastEvent({
    transitPlanet: "Венера",
    transitKey: "venus",
    natalPlanet: "Сатурн",
    natalKey: "saturn",
    natalHouse: 10,
    aspect: "квадрат",
    phase: "точный",
    transitRetrograde: false
  });
  assert.equal(result.risk, null);
  assert.equal(result.opportunity, null);
});
