/**
 * AI editorial layer for already-calculated personal transits.
 * No birth data or natal chart is sent to the model.
 */
export const AI_FORECAST_MODELS = [
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "@cf/meta/llama-3.1-8b-instruct-fast"
];
export const AI_FORECAST_TIMEOUT_MS = 20000;
export const AI_GENERATOR_SAFETY_REVISION = "2026-12-11-public-forecast-one-sign-v1";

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
      const opportunity = event.interpretation?.opportunity == null ? null :
        cleanText(event.interpretation.opportunity, `events[${index}].opportunity`, 240);
      const risk = event.interpretation?.risk == null ? null :
        cleanText(event.interpretation.risk, `events[${index}].risk`, 240);
      const closestDate = new Intl.DateTimeFormat("ru-RU", {
        day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
      }).format(new Date(date));
      return {
        transitPlanet: event.transitPlanet,
        aspect: event.aspect,
        natalPlanet: event.natalPlanet,
        natalHouse: event.natalHouse,
        closestAt: date,
        dateLabel: closestDate,
        phase: ["applying", "сходящийся"].includes(event.phase) ? "сходящийся" :
          ["exact", "точный"].includes(event.phase) ? "точный" :
          ["almost_stationary", "почти неподвижный"].includes(event.phase) ? "почти неподвижный" :
          ["separating", "расходящийся"].includes(event.phase) ? "расходящийся" :
          (() => { throw new TypeError("В событии указана неизвестная фаза аспекта"); })(),
        transitRetrograde: event.transitRetrograde === true,
        meaning,
        existingAdvice: advice,
        opportunity,
        risk
      };
    });

  return {
    period: forecast.calculation.period,
    periodLabel: cleanText(forecast.calculation.label, "calculation.label", 30),
    events
  };
}

function parseModelResponse(result) {
  // Workers AI bindings have returned several envelope shapes across models.
  // Accept structured JSON and common text-generation wrappers without
  // logging or exposing generated user-facing content.
  const candidates = [
    result,
    result?.response,
    result?.result,
    result?.output,
    result?.generated_text,
    result?.output_text,
    result?.text,
    result?.content,
    // Qwen may return an OpenAI-compatible chat-completions envelope.
    result?.choices?.[0]?.message?.content,
    result?.choices?.[0]?.message,
    result?.choices?.[0]?.delta?.content,
    result?.choices?.[0]?.content,
    result?.choices?.[0]?.text
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate) &&
        ["forecast", "recommendation", "caution"].some((key) => key in candidate)) {
      return candidate;
    }
    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        if (item && typeof item === "object") {
          const nested = item.generated_text ?? item.text ?? item.content ?? item.response ??
            item.message?.content ?? item.delta?.content;
          if (typeof nested === "string") {
            const start = nested.indexOf("{");
            const end = nested.lastIndexOf("}");
            if (start >= 0 && end > start) return JSON.parse(nested.slice(start, end + 1));
          }
        }
      }
    }
    if (typeof candidate === "string") {
      const start = candidate.indexOf("{");
      const end = candidate.lastIndexOf("}");
      if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1));
    }
  }

  const shape = result && typeof result === "object"
    ? Object.entries(result).map(([key, value]) => key + ":" + (Array.isArray(value) ? "array" : typeof value)).join(",")
    : typeof result;
  throw new Error("Workers AI вернул неподдерживаемую структуру ответа (" + shape.slice(0, 240) + ")");
}

function validateAiCopy(copy, allowedPlanets, dateLabel = null) {
  if (!copy || typeof copy !== "object") throw new Error("ИИ вернул некорректную структуру");
  const result = {};
  for (const [field, limit] of [["forecast", 420], ["recommendation", 220]]) {
    result[field] = cleanText(copy[field], field, limit);
    if (dateLabel) {
      result[field] = result[field].replace(/в ближайшее время/giu, dateLabel);
    }
    if (result[field].length < 12) throw new Error(`ИИ вернул слишком короткое поле: ${field}`);
  }
  if (copy.caution == null || copy.caution === "") {
    result.caution = null;
  } else {
    result.caution = cleanText(copy.caution, "caution", 220);
    if (result.caution.length < 12) throw new Error("ИИ вернул слишком короткое поле: caution");
  }
  for (const field of ["forecast", "recommendation", "caution"]) {
    if (result[field] == null) continue;
    // Strict allowlist: Russian Cyrillic letters, whitespace and editorial punctuation only.
    // This blocks Latin fragments, CJK ideographs, other scripts, emoji and invisible controls.
    const russianCopyAllowlist = /^[А-Яа-яЁё0-9\s.,!?;:—–\-…«»„“”"'()]+$/u;
    if (!russianCopyAllowlist.test(result[field])) {
      throw new Error(`ИИ использовал символы вне русского белого списка в поле: ${field}`);
    }
    const genericPhrases = [
      "всё будет хорошо", "прислушайся к себе", "будь осторожен",
      "будь осторожна", "энергии дня", "звёзды советуют",
      "отношения с другими людьми", "важная тема", "важная мысль",
      "важный разговор", "будь собой", "доверься процессу",
      "всё придёт вовремя", "энергия дня", "вселенная", "судьба"
    ];
    const lowerCopy = result[field].toLocaleLowerCase("ru");
    if (genericPhrases.some((phrase) => lowerCopy.includes(phrase))) {
      throw new Error(`ИИ использовал шаблонную или запрещённую фразу в поле: ${field}`);
    }
    if (lowerCopy.includes("в ближайшее время")) {
      throw new Error(`ИИ заменил точную дату расплывчатым сроком в поле: ${field}`);
    }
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
  if (result.caution && result.recommendation.toLocaleLowerCase("ru") === result.caution.toLocaleLowerCase("ru")) {
    throw new Error("ИИ повторил рекомендацию в поле осторожности");
  }
  return result;
}

const PLANET_INSTRUMENTAL = {
  "Солнце": "Солнцем", "Луна": "Луной", "Меркурий": "Меркурием",
  "Венера": "Венерой", "Марс": "Марсом", "Юпитер": "Юпитером",
  "Сатурн": "Сатурном", "Уран": "Ураном", "Нептун": "Нептуном",
  "Плутон": "Плутоном"
};

export function buildWhyFromEvents(input) {
  return input.events.slice(0, 3).map((event) => {
    const date = new Date(event.closestAt);
    const dateLabel = Number.isNaN(date.getTime()) ? event.closestAt :
      new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }).format(date);
    const natalPlanet = PLANET_INSTRUMENTAL[event.natalPlanet];
    if (!natalPlanet) throw new TypeError("Неизвестная натальная планета в обосновании");
    return event.transitPlanet + " образует аспект «" + event.aspect +
      "» с натальной планетой — " + natalPlanet + " в " +
      event.natalHouse + "-м доме.";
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
    "Пиши исключительно на грамотном естественном русском языке. Запрещены английские слова, вступления вроде With/Today/This period, кальки с английского и машинный перевод. Всегда обращайся к одному человеку на «ты»: используй естественные формы единственного числа («сформулируй», «обрати внимание», «не торопись»). Не переходи на вежливое или множественное «вы», «вам», «ваш». Тон современный, уверенный и человечный — как у внимательного редактора качественного астрологического медиа.",
    "Интерпретируй только переданные расчётные события. Поля opportunity и risk — проверенные редакционные трактовки: строй прогноз вокруг opportunity, а caution допускается только из risk. Не добавляй собственные трактовки, риски, планеты, аспекты, даты, дома, знаки, причины или события, которых нет во входных данных.",
    "Не делай вид, что знаешь биографию пользователя. Не предсказывай гарантированные события и не запугивай.",
    "Прогноз должен звучать как цельный короткий редакционный текст: назвать главную тему, объяснить её через переданное значение транзита и показать практический потенциал. Используй конкретную ситуацию из opportunity, а не общие слова вроде «важная тема». Не начинай с названия планеты или шаблонного «сегодня». Если событие имеет точную дату, обязательно назови её в первом предложении прогноза; не заменяй дату словами «в ближайшее время». Рекомендация — одно выполнимое действие с конкретным глаголом. Осторожность допустима ТОЛЬКО если в событии передано поле risk: передай именно этот риск, не придумывай другой. Если во всех событиях risk равен null, верни caution как null.",
    "Не называй номера домов. Используй даты только из dateLabel переданных событий. Для астрологического обоснования используй отдельное поле why, которое приложение сформирует само.",
    "Каждое поле выполняет свою задачу: forecast — смысл и контекст периода; recommendation — конкретный следующий шаг; caution — чего не стоит делать и почему. Не повторяй идеи и формулировки между полями. Запрещены общие фразы, мотивационные клише, пустые обещания, драматизация и искусственная загадочность. Не используй вводные фразы и англицизмы.",
    "Верни только JSON с полями forecast, recommendation и caution (строка или null). Никакого Markdown и пояснений."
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
          caution: { type: ["string", "null"] }
        },
        required: ["forecast", "recommendation", "caution"]
      }
    }
  };

  let lastError;
  const modelAttempts = [];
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
      const copy = validateAiCopy(parseModelResponse(response), allowedPlanets, input.events[0]?.dateLabel);
      // Keep the exact calculated date visible even if the language model omits it.
      const closestAt = input.events[0]?.closestAt;
      const closestDate = closestAt ? new Date(closestAt) : null;
      const eventDate = closestDate && !Number.isNaN(closestDate.getTime())
        ? new Intl.DateTimeFormat("ru-RU", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC"
          }).format(closestDate)
        : null;
      const datedForecast = eventDate && !copy.forecast.toLocaleLowerCase("ru").includes(eventDate.toLocaleLowerCase("ru"))
        ? eventDate + ": " + copy.forecast
        : copy.forecast;
      // Caution is editorial data, not a model invention: use only the reviewed risk from the event dictionary.
      const derivedCaution = input.events.find((event) => event.risk)?.risk ?? null;
      return {
        ...copy,
        forecast: datedForecast,
        caution: derivedCaution,
        why: buildWhyFromEvents(input),
        model,
        sourceEventCount: input.events.length
      };
    } catch (error) {
      lastError = error;
      const reason = [
        error?.message,
        error?.code,
        error?.cause?.message,
        error?.cause?.code
      ].filter((value) => value !== undefined && value !== null).join(" ") || String(error);
      modelAttempts.push({ model, status: "rejected", reason });
      // Cloudflare daily quota is shared across models. A quota error is not
      // model-specific: trying fallbacks only creates more failed AI requests.
      const quotaExhausted = error?.code === 4006 || error?.code === "4006" ||
        /(?:4006|daily free allocation|used up your daily|quota (?:is )?exhausted|neurons? allocation)/iu
          .test(reason);
      if (quotaExhausted) {
        console.warn("[Astro AI] Daily Workers AI quota exhausted; stopping model fallback.");
        break;
      }
      console.warn("[Astro AI] Model fallback:", model, reason);
    }
  }
  throw new Error("Все модели Workers AI отклонили ответ: " + JSON.stringify(modelAttempts) +
    " Последняя ошибка: " + (lastError?.message || "unknown error"));
}
