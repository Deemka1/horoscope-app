import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

test("read-only health endpoint exposes the deployed AI safety revision without calling AI", async () => {
  const request = new Request("https://astro-calc-staging.fit-for.workers.dev/health", {
    method: "GET",
    headers: { Origin: "https://deemka1.github.io" }
  });
  const response = await worker.fetch(request, {
    ALLOWED_ORIGINS: "https://deemka1.github.io"
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://deemka1.github.io");
  const body = await response.json();
  assert.equal(body.status, "ok");
  assert.equal(body.aiGenerator.safetyRevision, "2026-12-11-public-forecast-one-sign-v1");
  assert.equal(body.aiGenerator.quotaExhaustionStopsFallback, true);
  assert.equal(body.aiGenerator.qwenOpenAiChoicesParser, true);
  assert.equal(body.aiGenerator.publicForecastOneSignPreview, true);
});
