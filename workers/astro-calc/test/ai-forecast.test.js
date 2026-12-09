import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_FORECAST_MODELS,
  buildAiForecastInput,
  buildWhyFromEvents,
  interpretForecastWithAI
} from "../src/ai-forecast.js";

const forecast = {
  calculation: { period: "day", label: "день" },
  events: [{
    transitPlanet: "Меркурий",
    natalPlanet: "Венера",
    aspect: "соединение",
    natalHouse: 7,
    closestAt: "2026-12-10T12:00:00.000Z",
    phase: "applying",
    transitRetrograde: false,
    priorityScore: 1.8,
    interpretation: {
      meaning: "Разговоры и договорённости становятся заметной темой.",
      advice: "Сформулируй важную мысль прямо."
    }
  }]
};

test("AI input contains only selected transit facts, not birth data or natal chart", () => {
  const input = buildAiForecastInput({ ...forecast, natal: { birthDate: "secret" } });
  assert.equal(input.events.length, 1);
  assert.equal(input.events[0].natalHouse, 7);
  assert.equal(JSON.stringify(input).includes("secret"), false);
});

test("AI interpretation uses a fixed model and returns deterministic why from source events", async () => {
  let requestedModel = "";
  const result = await interpretForecastWithAI(forecast, {
    async run(model, payload) {
      requestedModel = model;
      assert.equal(payload.response_format.type, "json_schema");
      return { response: JSON.stringify({
        forecast: "Разговор может помочь прояснить ожидания и найти общий язык.",
        recommendation: "Задай прямой вопрос и спокойно выслушай ответ.",
        caution: "Не считай молчание согласием на предложенные условия."
      }) };
    }
  });
  assert.equal(requestedModel, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  assert.match(result.why, /Меркурий/);
  assert.match(result.why, /Венера/);
  assert.match(result.why, /7-го дома/);
  assert.equal(result.sourceEventCount, 1);
});

test("AI interpretation rejects a planet absent from calculated events", async () => {
  await assert.rejects(() => interpretForecastWithAI(forecast, {
    async run() {
      return { response: JSON.stringify({
        forecast: "Сатурн потребует пересмотреть важные договорённости и ожидания.",
        recommendation: "Задай прямой вопрос и спокойно выслушай ответ.",
        caution: "Не считай молчание согласием на предложенные условия."
      }) };
    }
  }), /планету, которой нет/);
});

test("AI interpretation rejects missing binding and malformed forecast", async () => {
  await assert.rejects(() => interpretForecastWithAI(forecast, null), /не подключён/);
  assert.throws(() => buildAiForecastInput({ calculation: { period: "day", label: "день" }, events: [] }));
});

test("why is derived only from event data", () => {
  const input = buildAiForecastInput(forecast);
  const why = buildWhyFromEvents(input);
  assert.match(why, /соединение/);
  assert.match(why, /10 декабря/);
});


test("AI input preserves Russian transit phase labels from the calculator", () => {
  const applying = buildAiForecastInput({
    ...forecast,
    events: [{ ...forecast.events[0], phase: "сходящийся" }]
  });
  const exact = buildAiForecastInput({
    ...forecast,
    events: [{ ...forecast.events[0], phase: "точный" }]
  });
  const separating = buildAiForecastInput({
    ...forecast,
    events: [{ ...forecast.events[0], phase: "расходящийся" }]
  });
  const stationary = buildAiForecastInput({
    ...forecast,
    events: [{ ...forecast.events[0], phase: "почти неподвижный" }]
  });
  assert.equal(applying.events[0].phase, "сходящийся");
  assert.equal(exact.events[0].phase, "точный");
  assert.equal(separating.events[0].phase, "расходящийся");
  assert.equal(stationary.events[0].phase, "почти неподвижный");
  assert.throws(() => buildAiForecastInput({
    ...forecast,
    events: [{ ...forecast.events[0], phase: "invented" }]
  }), /неизвестная фаза/);
});
