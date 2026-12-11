import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { generatePublicForecastCandidate } from "../src/public-forecast-batch.js";

const copy = {
  focus: "Секстиль Венеры и Марса помогает согласовать общие ресурсы и рабочие вопросы: обсуди условия заранее, сравни ожидания и проверь, насколько выбранный вариант отвечает реальным потребностям. Не подменяй конкретные условия общими обещаниями и оставь время на уточнения.",
  do: "Сверь финансовые условия и письменно зафиксируй договорённости до окончательного решения.",
  avoid: "Не соглашайся на расплывчатые условия без проверки деталей."
};

function makeSnapshot(sign = "aries") {
  return {
    schemaVersion: 1,
    status: "ready_for_generation",
    period: "this_week",
    cadence: "weekly",
    periodRange: "07–13.12.2026",
    source: { file: "horoscope.json", sha256: "test" },
    items: [{
      sign,
      facts: {
        date_ref: "07–13.12.2026",
        sky_snapshot: {
          sun: { planet: "Солнце", sign: "Стрелец", retrograde: false },
          moon: { planet: "Луна", sign: "Козерог", retrograde: false },
          mercury: { planet: "Меркурий", sign: "Стрелец", retrograde: false },
          venus: { planet: "Венера", sign: "Скорпион", retrograde: false },
          mars: { planet: "Марс", sign: "Дева", retrograde: false }
        },
        key_aspects: [{
          title: "Венера — Марс: секстиль",
          aspect: "секстиль",
          orb: 0.48,
          houses: [8, 6],
          interpretation: "Пространство для сотрудничества в общих ресурсах и рабочих вопросах."
        }],
        key_event: null
      }
    }]
  };
}

function mockQwen() {
  const calls = [];
  return {
    calls,
    ai: {
      async run(model, payload) {
        calls.push({ model, payload });
        return { choices: [{ message: { content: JSON.stringify(copy) } }] };
      }
    }
  };
}

test("public Qwen generator makes one call and returns a review-only candidate", async () => {
  const mock = mockQwen();
  const candidate = await generatePublicForecastCandidate(makeSnapshot(), mock.ai, { confirmLiveAI: true });

  assert.equal(mock.calls.length, 1);
  assert.equal(mock.calls[0].model, "@cf/qwen/qwen3.8-27b");
  assert.match(mock.calls[0].payload.messages[0].content, /назови планету из конкретного key_aspects или key_event и сам аспект/);
  assert.equal(candidate.status, "needs_editorial_review");
  assert.equal(candidate.itemCount, 1);
  assert.equal(candidate.items[0].sign, "aries");
  assert.equal(candidate.items[0].editorialStatus, "pending");
  assert.equal(candidate.publication.approved, false);
  assert.equal(candidate.publication.published, false);
});

test("public Qwen generator refuses to run without explicit live confirmation", async () => {
  const mock = mockQwen();
  await assert.rejects(
    () => generatePublicForecastCandidate(makeSnapshot(), mock.ai),
    /confirmLiveAI=true/
  );
  assert.equal(mock.calls.length, 0);
});

test("public Qwen generator makes no retry after a Cloudflare quota error", async () => {
  let calls = 0;
  const ai = {
    async run() {
      calls += 1;
      throw new Error("Cloudflare 4006: daily free allocation exhausted");
    }
  };
  await assert.rejects(
    () => generatePublicForecastCandidate(makeSnapshot(), ai, { confirmLiveAI: true }),
    /4006/
  );
  assert.equal(calls, 1);
});

test("public Qwen generator rejects a snapshot without transit events before calling AI", async () => {
  const mock = mockQwen();
  const snapshot = makeSnapshot();
  snapshot.items[0].facts.key_aspects = [];
  snapshot.items[0].facts.key_event = null;
  await assert.rejects(
    () => generatePublicForecastCandidate(snapshot, mock.ai, { confirmLiveAI: true }),
    /пустые факты/
  );
  assert.equal(mock.calls.length, 0);
});

test("public Qwen generator rejects copy that is not grounded in a specific transit", async () => {
  const mock = mockQwen();
  mock.ai.run = async () => ({
    response: {
      focus: "В этот период полезно спокойно пересмотреть планы, расставить приоритеты и уделить внимание текущим задачам. Не торопись с решениями, сравни варианты и оставь время на уточнения.",
      do: copy.do,
      avoid: copy.avoid
    }
  });
  await assert.rejects(
    () => generatePublicForecastCandidate(makeSnapshot(), mock.ai, { confirmLiveAI: true }),
    /конкретным транзитным событием/
  );
});


test("public Qwen generator rejects generic copy that names a planet but omits the transit aspect", async () => {
  const mock = mockQwen();
  mock.ai.run = async () => ({
    response: {
      focus: "Венера связывает личные ценности с практическими договорённостями: обсуди условия заранее, сравни ожидания и проверь, насколько выбранный вариант отвечает твоим реальным потребностям. Не подменяй конкретные условия общими обещаниями и оставь время на уточнения.",
      do: copy.do,
      avoid: copy.avoid
    }
  });
  await assert.rejects(
    () => generatePublicForecastCandidate(makeSnapshot(), mock.ai, { confirmLiveAI: true }),
    /конкретным транзитным событием/
  );
});

test("public preview route exposes read-only safety health without invoking AI", async () => {
  let calls = 0;
  const response = await worker.fetch(new Request("https://worker.test/health", {
    headers: { Origin: "https://deemka1.github.io" }
  }), { AI: { async run() { calls += 1; } } });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.aiGenerator.safetyRevision, "2026-12-11-public-forecast-one-sign-v1");
  assert.equal(body.aiGenerator.quotaExhaustionStopsFallback, true);
  assert.equal(body.aiGenerator.qwenOpenAiChoicesParser, true);
  assert.equal(body.aiGenerator.publicForecastOneSignPreview, true);
  assert.equal(calls, 0);
});

test("public preview route permits only confirmed Aries weekly pilot and never publishes", async () => {
  const mock = mockQwen();
  const response = await worker.fetch(new Request("https://worker.test/forecast/public-ai-preview", {
    method: "POST",
    headers: {
      Origin: "https://deemka1.github.io",
      "Content-Type": "application/json",
      "X-Astro-AI-Preview": "a".repeat(32)
    },
    body: JSON.stringify({ confirmLiveAI: true, snapshot: makeSnapshot() })
  }), { AI_PREVIEW_TOKEN: "a".repeat(32), AI: mock.ai });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(mock.calls.length, 1);
  assert.equal(body.candidate.status, "needs_editorial_review");
  assert.equal(body.candidate.publication.approved, false);
  assert.equal(body.candidate.publication.published, false);
});

test("public preview route rejects another sign or period before any model call", async () => {
  const mock = mockQwen();
  const snapshot = makeSnapshot("taurus");
  const response = await worker.fetch(new Request("https://worker.test/forecast/public-ai-preview", {
    method: "POST",
    headers: {
      Origin: "https://deemka1.github.io",
      "Content-Type": "application/json",
      "X-Astro-AI-Preview": "a".repeat(32)
    },
    body: JSON.stringify({ confirmLiveAI: true, snapshot })
  }), { AI_PREVIEW_TOKEN: "a".repeat(32), AI: mock.ai });

  assert.equal(response.status, 400);
  assert.equal(mock.calls.length, 0);
});
