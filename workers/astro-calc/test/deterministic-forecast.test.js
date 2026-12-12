import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { getDeterministicForecast } from "../src/deterministic-forecast.js";

test("object-shaped library resolves an event by its exact key", () => {
  const result = getDeterministicForecast({ key: "mercury_conjunction_sun_1" });
  assert.equal(
    result.meaning,
    "Меркурий сливается с Солнцем в первом доме. Твои мысли, слова и внешнее проявление сейчас работают в унисон. Легко говорить о себе и заявлять о своих идеях."
  );
  assert.equal(
    result.advice,
    "Сформулируй главную мысль, которую хочешь донести до других, и произнеси её прямо."
  );
  assert.ok(result.opportunity);
  assert.ok(result.risk);
});

test("object-shaped library resolves an exact Venus aspect key", () => {
  const result = getDeterministicForecast({ key: "venus_conjunction_sun_7" });
  assert.equal(
    result.meaning,
    "В партнёрских отношениях наступает период гармонии и притяжения. Ты особенно привлекателен для противоположного пола."
  );
});

test("unknown event returns the deterministic fallback shape", () => {
  const result = getDeterministicForecast({ key: "moon_house_7" });
  assert.deepEqual(Object.keys(result).sort(), ["advice", "meaning", "opportunity", "risk"]);
  assert.ok(Object.values(result).every((value) => typeof value === "string" && value.length > 0));
});

test("legacy personal AI route keeps its response envelope and does not call Workers AI", async () => {
  let calls = 0;
  const token = "test-preview-token-with-more-than-24-chars";
  const response = await worker.fetch(new Request("https://worker.test/forecast/ai", {
    method: "POST",
    headers: {
      Origin: "https://deemka1.github.io",
      "Content-Type": "application/json",
      "X-Astro-AI-Preview": token
    },
    body: JSON.stringify({ calculation: { period: "day" }, events: [{ transitKey: "moon", natalHouse: 7 }] })
  }), {
    AI_PREVIEW_TOKEN: token,
    AI: { async run() { calls += 1; throw new Error("AI must not be called"); } }
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.ok(body.aiInterpretation.forecast);
  assert.ok(body.aiInterpretation.recommendation);
  assert.ok(body.aiInterpretation.caution);
  assert.equal(body.aiInterpretation.source, "deterministic-library");
  assert.equal(calls, 0);
});

test("legacy public preview route returns a review-only deterministic candidate", async () => {
  let calls = 0;
  const token = "test-preview-token-with-more-than-24-chars";
  const snapshot = {
    schemaVersion: 1,
    status: "ready_for_generation",
    period: "this_week",
    cadence: "weekly",
    periodRange: "07–13.12.2026",
    source: { file: "horoscope.json", sha256: "test" },
    items: [{
      sign: "aries",
      facts: {
        date_ref: "07–13.12.2026",
        key_aspects: [{ key: "venus_house_8" }],
        key_event: null
      }
    }]
  };
  const response = await worker.fetch(new Request("https://worker.test/forecast/public-ai-preview", {
    method: "POST",
    headers: {
      Origin: "https://deemka1.github.io",
      "Content-Type": "application/json",
      "X-Astro-AI-Preview": token
    },
    body: JSON.stringify({ confirmLiveAI: true, snapshot })
  }), {
    AI_PREVIEW_TOKEN: token,
    AI: { async run() { calls += 1; throw new Error("AI must not be called"); } }
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.candidate.status, "needs_editorial_review");
  assert.equal(body.candidate.items[0].editorialStatus, "pending");
  assert.equal(body.candidate.publication.approved, false);
  assert.equal(body.candidate.publication.published, false);
  assert.ok(body.candidate.items[0].copy.focus);
  assert.equal(calls, 0);
});

test("health endpoint reports deterministic mode and keeps legacy health envelope", async () => {
  const response = await worker.fetch(new Request("https://worker.test/health", {
    headers: { Origin: "https://deemka1.github.io" }
  }), {});
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "ok");
  assert.equal(body.aiGenerator.enabled, false);
  assert.equal(body.aiGenerator.mode, "deterministic-library");
});


test("all 20 Mars-to-Sun house entries resolve from the deterministic library", () => {
  const keys = [
  "mars_conjunction_sun_1",
  "mars_conjunction_sun_4",
  "mars_conjunction_sun_7",
  "mars_conjunction_sun_10",
  "mars_square_sun_1",
  "mars_square_sun_4",
  "mars_square_sun_7",
  "mars_square_sun_10",
  "mars_trine_sun_1",
  "mars_trine_sun_4",
  "mars_trine_sun_7",
  "mars_trine_sun_10",
  "mars_opposition_sun_1",
  "mars_opposition_sun_4",
  "mars_opposition_sun_7",
  "mars_opposition_sun_10",
  "mars_sextile_sun_1",
  "mars_sextile_sun_4",
  "mars_sextile_sun_7",
  "mars_sextile_sun_10"
];
  for (const key of keys) {
    const result = getDeterministicForecast({ key });
    assert.ok(result.meaning, `${key} should resolve a meaning`);
    assert.ok(result.advice, `${key} should resolve advice`);
    assert.ok(result.opportunity, `${key} should resolve an opportunity`);
    assert.ok(result.risk, `${key} should resolve a risk`);
    assert.notEqual(result.meaning, "Для этого астрологического события пока нет отдельной интерпретации в библиотеке ASTRO.");
  }
});


test("all 20 Mars-to-Moon house entries resolve from the deterministic library", () => {
  const keys = [
  "mars_conjunction_moon_1",
  "mars_conjunction_moon_4",
  "mars_conjunction_moon_7",
  "mars_conjunction_moon_10",
  "mars_square_moon_1",
  "mars_square_moon_4",
  "mars_square_moon_7",
  "mars_square_moon_10",
  "mars_trine_moon_1",
  "mars_trine_moon_4",
  "mars_trine_moon_7",
  "mars_trine_moon_10",
  "mars_opposition_moon_1",
  "mars_opposition_moon_4",
  "mars_opposition_moon_7",
  "mars_opposition_moon_10",
  "mars_sextile_moon_1",
  "mars_sextile_moon_4",
  "mars_sextile_moon_7",
  "mars_sextile_moon_10"
];
  for (const key of keys) {
    const result = getDeterministicForecast({ key });
    assert.ok(result.meaning, `${key} should resolve a meaning`);
    assert.ok(result.advice, `${key} should resolve advice`);
    assert.ok(result.opportunity, `${key} should resolve an opportunity`);
    assert.ok(result.risk, `${key} should resolve a risk`);
    assert.notEqual(result.meaning, "Для этого астрологического события пока нет отдельной интерпретации в библиотеке ASTRO.");
  }
});
