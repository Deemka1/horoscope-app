/**
 * AI editorial layer for already-calculated personal transits.
 * No birth data or natal chart is sent to the model.
 */
export const AI_FORECAST_MODELS = [
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "@cf/meta/llama-3.1-8b-instruct-fast"
];
export const AI_FORECAST_TIMEOUT_MS = 20000;

const PLANETS = [
  "Солнце", "Луна", "Меркурий", "Венера", "Марс",
  "Юпитер", "Сатурн", "Уран", "Нептун", "Плутон"
];

function cleanText(value, field, maxLength = 500) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`Некорректное поле прогноза: ${field}`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new RangeError(field + " exceeds " + maxLength + " characters");
  return normalized;
}

export function buildAiForecastInput(forecast) {
  if (!forecast || !forecast.calculation ||
      !["day", "week", "month"].includes(forecast.calculation.period) ||
      !Array.isArray(forecast.events) || forecast.events.length === 0) {
    throw new TypeError("Передайте рассчитанный прогноз с транзитными событиями");
  }

  const events = forecast.events
    .slice()
    .sort((a, b) => Number(b.priorityScore || 0) - Number(a.priorityScore || 0))
    .slice(0, 5)
    .map((event, index) => {
      if (!event || !PLANETS.includes(event.transitPlanet) ||
          !PLANETS.includes(event.natalPlanet) ||
          !["соединение", "секстиль", "квадрат", "трин", "оппозиция"].includes(event.aspect) ||
          !Number.isInteger(event.natalHouse) ||
          event.natalHouse < 1 || event.natalHouse > 12) {
        throw new TypeError("В прогнозе есть некорректное транзитное событие");
      }
      const date = cleanText(event.closestAt, `events[${index}].closestAt`, 40);
      if (Number.isNaN(Date.parse(date))) throw new TypeError("В событии указана некорректная дата");
      const meaning = cleanText(event.interpretation?.meaning, `events[${index}].meaning`, 240);
      const advice = cleanText(event.interpretation?.advice, `events[${index}].advice`, 180);
      return {
        transitPlanet: event.transitPlanet,
        aspect: event.aspect,
        natalPlanet: event.natalPlanet,
        natalHouse: event.natalHouse,
        closestAt: date,
        phase: ["applying", "сходящийся"].includes(event.phase) ? "сходящийся" :
          ["exact", "точный"].includes(event.phase) ? "точный" :
          ["almost_stationary", "почти неподвижный"].includes(event.phase) ? "почти неподвижный" :
          ["separating", "расходящийся"].includes(event.phase) ? "расходящийся" :
          (() => { throw new TypeError("В событии указана неизвестная фаза аспекта"); })(),
        transitRetrograde: event.transitRetrograde === true,
        meaning,
        existingAdvice: advice
      };
    });

  return {
    period: forecast.calculation.period,
    periodLabel: cleanText(forecast.calculation.label, "calculation.label", 30),
    events
  };
}

function parseModelResponse(result) {
  // Workers AI JSON Mode returns { response: { ...schema fields... } }.
  // Some model/binding versions return the same payload as a JSON string.
  const structured = result?.response && typeof result.response === "object"
    ? result.response
    : result?.result && typeof result.result === "object"
      ? result.result
      : null;
  if (structured && !Array.isArray(structured)) return structured;

  const raw = typeof result === "string" ? result :
    (typeof result?.response === "string" ? result.response :
      (typeof result?.result === "string" ? result.result : ""));
  if (!raw) throw new Error("Workers AI вернул пустой или неподдерживаемый формат ответа");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("ИИ вернул ответ не в формате JSON");
  return JSON.parse(raw.slice(start, end + 1));
}

function validateAiCopy(copy, allowedPlanets) {
  if (!copy || typeof copy !== "object") throw new Error("ИИ вернул некорректную структуру");
  const result = {};
  for (const [field, limit] of [["forecast", 420], ["recommendation", 220], ["caution", 220]]) {
    result[field] = cleanText(copy[field], field, limit);
    if (result[field].length < 12) throw new Error(`ИИ вернул слишком короткое поле: ${field}`);
    // The model may describe only planets present in the calculated input.
    for (const planet of PLANETS) {
      if (result[field].toLowerCase().includes(planet.toLowerCase()) &&
          !allowedPlanets.has(planet)) {
        throw new Error("ИИ добавил планету, которой нет в расчёте");
      }
    }
    if (/\b\d{1,2}[- ]?(?:го|й)?\s+дома\b/i.test(result[field])) {
      throw new Error("ИИ добавил неподтверждённое утверждение о доме");
    }
  }
  if (result.recommendation.toLocaleLowerCase("ru") === result.caution.toLocaleLowerCase("ru")) {
    throw new Error("ИИ повторил рекомендацию в поле осторожности");
  }
  return result;
}

export function buildWhyFromEvents(input) {
  return input.events.slice(0, 3).map((event) => {
    const date = new Date(event.closestAt);
    const dateLabel = Number.isNaN(date.getTime()) ? event.closestAt :
      new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }).format(date);
    return `${event.transitPlanet} образует аспект «${event.aspect}» к натальной ${event.natalPlanet}; задействована тема ${event.natalHouse}-го дома. Ближайшее расчётное окно — ${dateLabel}.`;
  }).join(" ");
}

export async function interpretForecastWithAI(forecast, ai) {
  if (!ai || typeof ai.run !== "function") {
    throw new Error("Workers AI не подключён к этому Worker");
  }
  const input = buildAiForecastInput(forecast);
  const allowedPlanets = new Set(input.events.flatMap((event) => [
    event.transitPlanet, event.natalPlanet
  ]));
  const system = [
    "Ты — редактор астрологического приложения Astro.",
    "Пиши естественно по-русски, обращайся на «ты». Тон современный, живой, без мистического пафоса и канцелярита.",
    "Интерпретируй только переданные расчётные события. Не добавляй планеты, аспекты, даты, дома, знаки, причины или события, которых нет во входных данных.",
    "Не делай вид, что знаешь биографию пользователя. Не предсказывай гарантированные события и не запугивай.",
    "Прогноз должен объяснять вероятную тему периода и содержать конструктивную возможность. Рекомендация — одно конкретное действие. Осторожность — отдельный риск, не повторяющий рекомендацию.",
    "Не называй номера домов и не придумывай точные даты в тексте. Для астрологического обоснования используй отдельное поле why, которое приложение сформирует само.",
    "Не повторяй одно и то же между тремя полями. Избегай общих фраз вроде «всё будет хорошо», «прислушайся к себе», «будь осторожен».",
    "Верни только JSON с полями forecast, recommendation, caution. Никакого Markdown и пояснений."
  ].join(" ");
  const user = "Период: " + input.periodLabel + ". Расчётные транзитные события (это факты; не расширяй их):\n" +
    JSON.stringify(input.events);
  const payload = {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ],
    temperature: 0.5,
    max_tokens: 500,
    response_format: {
      type: "json_schema",
      json_schema: {
        type: "object",
        properties: {
          forecast: { type: "string" },
          recommendation: { type: "string" },
          caution: { type: "string" }
        },
        required: ["forecast", "recommendation", "caution"]
      }
    }
  };

  let lastError;
  for (const model of AI_FORECAST_MODELS) {
    try {
      const response = await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Workers AI timeout after " + (AI_FORECAST_TIMEOUT_MS / 1000) + " seconds")),
          AI_FORECAST_TIMEOUT_MS
        );
        ai.run(model, payload).then(
          (value) => { clearTimeout(timeout); resolve(value); },
          (error) => { clearTimeout(timeout); reject(error); }
        );
      });
      const copy = validateAiCopy(parseModelResponse(response), allowedPlanets);
      return {
        ...copy,
        why: buildWhyFromEvents(input),
        model,
        sourceEventCount: input.events.length
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error("Все модели Workers AI недоступны: " + (lastError?.message || "unknown error"));
}
