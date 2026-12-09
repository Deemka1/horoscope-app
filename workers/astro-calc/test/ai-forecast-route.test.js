import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const token = "local-test-token-with-at-least-24-chars";
const forecast = {
  calculation: { period: "day", label: "день" },
  events: [{
    transitPlanet: "Меркурий",
    natalPlanet: "Венера",
    aspect: "соединение",
    natalHouse: 7,
    closestAt: "2026-12-10T12:00:00.000Z",
    phase: "applying",
    priorityScore: 1.8,
    interpretation: {
      meaning: "Разговоры и договорённости становятся заметной темой.",
      advice: "Сформулируй важную мысль прямо."
    }
  }]
};

function request(previewToken) {
  const headers = {
    Origin: "https://deemka1.github.io",
    "Content-Type": "application/json"
  };
  if (previewToken) headers["X-Astro-AI-Preview"] = previewToken;
  return new Request("https://astro-calc-staging.workers.dev/forecast/ai", {
    method: "POST",
    headers,
    body: JSON.stringify(forecast)
  });
}

test("AI shadow route is disabled until a server-side token is configured", async () => {
  const response = await worker.fetch(request(token), {
    ALLOWED_ORIGINS: "https://deemka1.github.io"
  });
  assert.equal(response.status, 503);
});

test("AI shadow route rejects an invalid preview token before inference", async () => {
  let called = false;
  const response = await worker.fetch(request("wrong-token"), {
    ALLOWED_ORIGINS: "https://deemka1.github.io",
    AI_PREVIEW_TOKEN: token,
    AI: { async run() { called = true; return {}; } }
  });
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("AI shadow route returns an interpretation only after authorized inference", async () => {
  const response = await worker.fetch(request(token), {
    ALLOWED_ORIGINS: "https://deemka1.github.io",
    AI_PREVIEW_TOKEN: token,
    AI: {
      async run() {
        return { response: JSON.stringify({
          forecast: "Разговор может помочь прояснить ожидания и найти общий язык.",
          recommendation: "Задай прямой вопрос и спокойно выслушай ответ.",
          caution: "Не считай молчание согласием на предложенные условия."
        }) };
      }
    }
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.aiInterpretation.why, /7-го дома/);
  assert.equal(body.aiInterpretation.model, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
});
