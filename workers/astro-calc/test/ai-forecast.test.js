import test from "node:test";
import assert from "node:assert/strict";
import { buildWhyFromEvents, interpretForecastWithAI } from "../src/ai-forecast.js";

const forecast = {
  calculation: { period: "day", label: "на сегодня" },
  events: [{
    transitPlanet: "Меркурий",
    aspect: "соединение",
    natalPlanet: "Венера",
    natalHouse: 7,
    closestAt: "2026-12-10T12:00:00.000Z",
    phase: "точный",
    transitRetrograde: false,
    interpretation: {
      meaning: "Общение и взаимопонимание выходят на первый план.",
      advice: "Обсуди важный вопрос спокойно и прямо.",
      opportunity: "Обсуждать отношения и договариваться может быть проще.",
      risk: "Желание сохранить приятную атмосферу может подтолкнуть к недосказанности."
    },
    priorityScore: 10
  }]
};

test("AI forecast retries when Russian copy contains English fragments", async () => {
  const calls = [];
  const ai = {
    async run(model, payload) {
      calls.push({ model, payload });
      if (calls.length === 1) {
        return {
          response: {
            forecast: "With Меркурий акцентирует общение и помогает прояснить отношения.",
            recommendation: "Обсуди один важный вопрос спокойно и прямо.",
            caution: "Не торопись с выводами, если собеседник выражается неоднозначно."
          }
        };
      }
      return {
        response: {
          forecast: "Разговоры и обмен идеями могут помочь прояснить отношения и договориться о важном.",
          recommendation: "Выдели время для спокойного разговора и заранее сформулируй главный вопрос.",
          caution: "Не додумывай за собеседника скрытый смысл его слов — сначала уточни."
        }
      };
    }
  };

  const result = await interpretForecastWithAI(forecast, ai);
  assert.equal(calls.length, 2);
  assert.equal(result.forecast.startsWith("10 декабря 2026 г.: Разговоры"), true);
  assert.equal(result.model, "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  assert.match(calls[0].payload.messages[0].content, /исключительно на грамотном естественном русском языке/);
  assert.match(calls[0].payload.messages[0].content, /Не переходи на вежливое или множественное «вы»/);
});


test("AI forecast rejects copy that exceeds editorial word limits", async () => {
  const ai = {
    async run() {
      return { response: {
        forecast: "Десятого декабря разговоры о совместных планах и ожиданиях помогут прояснить позицию каждого участника и договориться о конкретных следующих шагах без лишних сомнений и недосказанности.",
        recommendation: "Сформулируй один конкретный вопрос перед разговором.",
        caution: "Не додумывай за собеседника скрытый смысл его слов."
      }};
    }
  };
  await assert.rejects(() => interpretForecastWithAI(forecast, ai), /Превышен лимит слов/);
});

test("AI forecast rejects English fragments instead of returning mixed-language copy", async () => {
  const ai = {
    async run() {
      return {
        response: {
          forecast: "Today Меркурий помогает наладить общение и найти общий язык.",
          recommendation: "Сформулируй один конкретный вопрос перед разговором.",
          caution: "Не делай поспешных выводов по одной неоднозначной фразе."
        }
      };
    }
  };

  await assert.rejects(
    () => interpretForecastWithAI(forecast, ai),
    /русского белого списка/
  );
});


test("AI forecast rejects Chinese ideographs outside the Russian allowlist", async () => {
  const ai = {
    async run() {
      return {
        response: {
          forecast: "Сегодня общение может стать яснее，关系也会得到改善。",
          recommendation: "Сформулируй один конкретный вопрос перед разговором.",
          caution: "Не делай поспешных выводов по одной неоднозначной фразе."
        }
      };
    }
  };

  await assert.rejects(
    () => interpretForecastWithAI(forecast, ai),
    /русского белого списка/
  );
});

test("AI forecast accepts Russian letters and standard editorial punctuation", async () => {
  const ai = {
    async run() {
      return {
        response: {
          forecast: "Разговоры — даже непростые — помогут прояснить важную тему.",
          recommendation: "Выдели время для спокойного разговора и задай главный вопрос.",
          caution: "Не торопись с выводами: сначала уточни, что имел в виду собеседник."
        }
      };
    }
  };

  const result = await interpretForecastWithAI(forecast, ai);
  assert.match(result.forecast, /Разговоры/);
});

test("deterministic why text uses grammatically correct Russian planet cases", () => {
  const result = buildWhyFromEvents({
    events: [{
      transitPlanet: "Меркурий",
      aspect: "соединение",
      natalPlanet: "Венера",
      natalHouse: 7,
      closestAt: "2026-12-10T12:00:00.000Z"
    }]
  });
  assert.match(result, /партнёрства, договорённостей и взаимных ожиданий/);
  assert.match(result, /Венера проявляется через симпатию, личные ценности и стремление к согласию/);
  assert.match(result, /Соединение сводит эти темы в одну точку/);
  assert.doesNotMatch(result, /расчётное окно|10 декабря/);
});


test("AI prompt passes a curated risk and allows no caution when no risk exists", async () => {
  let payload;
  const noRiskForecast = structuredClone(forecast);
  noRiskForecast.events[0].interpretation.risk = null;
  noRiskForecast.events[0].interpretation.opportunity = null;
  const ai = {
    async run(_model, value) {
      payload = value;
      return { response: {
        forecast: "Десятого декабря разговор о близких отношениях может пройти мягче и помочь найти общий язык.",
        recommendation: "Скажи прямо, чего ты ждёшь от этого разговора.",
        caution: null
      }};
    }
  };
  const result = await interpretForecastWithAI(noRiskForecast, ai);
  assert.equal(result.caution, null);
  assert.match(payload.messages[1].content, /"risk":null/);
  assert.match(payload.messages[0].content, /caution как null/);
});


test("AI caution is copied only from the reviewed event risk, never invented by the model", async () => {
  const ai = {
    async run() {
      return { response: {
        forecast: "Разговоры и договорённости могут стать заметной темой этого периода.",
        recommendation: "Сформулируй свою позицию до начала разговора.",
        caution: "Не доверяй никому и жди обмана."
      }};
    }
  };
  const result = await interpretForecastWithAI(forecast, ai);
  assert.equal(result.caution, "Желание сохранить приятную атмосферу может подтолкнуть к недосказанности.");
});


test("AI forecast always includes the exact calculated event date", async () => {
  const ai = {
    async run() {
      return { response: {
        forecast: "Разговор о совместных планах может пройти мягче обычного.",
        recommendation: "Обозначь свою позицию спокойно и ясно.",
        caution: null
      }};
    }
  };
  const result = await interpretForecastWithAI(forecast, ai);
  assert.match(result.forecast, /10 декабря 2026 г\./);
});


test("why rationale combines house theme, natal planet character and aspect tone", () => {
  const result = buildWhyFromEvents({
    events: [{
      transitPlanet: "Меркурий",
      aspect: "квадрат",
      natalPlanet: "Марс",
      natalHouse: 3,
      closestAt: "2026-12-10T12:00:00.000Z"
    }]
  });
  assert.match(result, /повседневного общения, обучения и обмена информацией/);
  assert.match(result, /Марс проявляется через инициативу, напор и умение обозначать границы/);
  assert.match(result, /Квадрат создаёт напряжение/);
});


test("Qwen OpenAI-compatible choices response is parsed without falling back", async () => {
  const ai = {
    async run(model) {
      assert.equal(model, "@cf/qwen/qwen3.8-27b");
      return {
        model,
        choices: [{
          message: {
            content: JSON.stringify({
              forecast: "Разговор о планах поможет яснее обсудить взаимные ожидания.",
              recommendation: "Назови главное условие до начала обсуждения.",
              caution: "Не соглашайся только ради спокойной атмосферы."
            })
          }
        }]
      };
    }
  };
  const result = await interpretForecastWithAI(forecast, ai);
  assert.equal(result.model, "@cf/qwen/qwen3.8-27b");
  assert.deepEqual(result.modelAttempts, [{
    model: "@cf/qwen/qwen3.8-27b",
    status: "accepted"
  }]);
});


test("AI forecast stops fallback immediately when Workers AI daily quota is exhausted", async () => {
  const calls = [];
  const ai = {
    async run(model) {
      calls.push(model);
      throw new Error("Cloudflare error 4006: you have used up your daily free allocation of 10,000 neurons");
    }
  };

  await assert.rejects(
    () => interpretForecastWithAI(forecast, ai),
    /4006/
  );
  assert.deepEqual(calls, ["@cf/qwen/qwen3.8-27b"]);
});
