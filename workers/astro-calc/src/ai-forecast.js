/**
 * AI editorial layer for already-calculated personal transits.
 * No birth data or natal chart is sent to the model.
 */
export const AI_FORECAST_MODELS = [
  "@cf/qwen/qwen3.8-27b",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "@cf/meta/llama-3.1-8b-instruct-fast"
];
export const AI_FORECAST_TIMEOUT_MS = 45000;
export const AI_GENERATOR_SAFETY_REVISION = "2026-12-11-public-forecast-one-sign-v1";

const PLANETS = [
  "Солнце", "Луна", "Меркурий", "Венера", "Марс",
  "Юпитер", "Сатурн", "Уран", "Нептун", "Плутон"
];

function cleanText(value, field, maxLength = 500) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`Некорректное поле прогноза: ${field}`);
  }
  const normalized = value.normalize("NFC").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/[’‘]/g, "'").replace(/\s+/gu, " ").trim();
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
    result?.choices,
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
          const nested = item.generated_text ?? item.text ?? item.content ??
            item.response ?? item.message?.content ?? item.delta?.content;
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

  const firstChoice = result?.choices?.[0];
  const shape = result && typeof result === "object"
    ? Object.entries(result).map(([key, value]) => key + ":" + (Array.isArray(value) ? "array" : typeof value)).join(",") +
      (firstChoice && typeof firstChoice === "object"
        ? ";choice0=" + Object.keys(firstChoice).join(",") +
          ";message=" + (firstChoice.message && typeof firstChoice.message === "object"
            ? Object.keys(firstChoice.message).join(",") : typeof firstChoice.message) +
          ";contentType=" + typeof firstChoice.message?.content
        : "")
    : typeof result;
  throw new Error("Workers AI вернул неподдерживаемую структуру ответа (" + shape.slice(0, 240) + ")");
}

function validateAiCopy(copy, allowedPlanets, dateLabel = null) {
  const wordCount = (value) => value.trim().split(/\s+/u).filter(Boolean).length;
  const limits = { forecast: 22, recommendation: 18, caution: 14 };
  const bannedPhrases = [
    "ключевым фактором", "в понимании", "без лишнего напряжения",
    "более прямым и решительным", "отличным шансом для",
    "в понимании чувства", "может стать", "может оказаться",
    "может принести", "сегодняшний день"
  ];
  const passivePatterns = [/\bможет стать\b/giu, /\bможет оказаться\b/giu, /\bможет принести\b/giu];
  if (!copy || typeof copy !== "object") throw new Error("ИИ вернул некорректную структуру");
  const result = {};
  for (const [field, limit] of [["forecast", 420], ["recommendation", 220]]) {
    result[field] = cleanText(copy[field], field, limit);
    if (dateLabel) {
      result[field] = result[field].replace(/в ближайшее время/giu, dateLabel);
    }
    if (result[field].length < 12) throw new Error(`ИИ вернул слишком короткое поле: ${field}`);
    if (wordCount(result[field]) > limits[field]) throw new Error(`Превышен лимит слов в поле ${field}: ${wordCount(result[field])}/${limits[field]}`);
  }
  if (copy.caution == null || copy.caution === "") {
    result.caution = null;
  } else {
    result.caution = cleanText(copy.caution, "caution", 220);
    if (result.caution.length < 12) throw new Error("ИИ вернул слишком короткое поле: caution");
    if (wordCount(result.caution) > limits.caution) throw new Error(`Превышен лимит слов в поле caution: ${wordCount(result.caution)}/${limits.caution}`);
  }
  for (const field of ["forecast", "recommendation", "caution"]) {
    if (result[field] == null) continue;
    // Strict allowlist: Russian Cyrillic letters, whitespace and editorial punctuation only.
    // This blocks Latin fragments, CJK ideographs, other scripts, emoji and invisible controls.
    const russianCopyAllowlist = /^[А-Яа-яЁё0-9\p{White_Space}\p{Punctuation}]+$/u;
    if (!russianCopyAllowlist.test(result[field])) {
      const unexpected = [...result[field]].filter((char) => !russianCopyAllowlist.test(char)).map((char) => "U+" + char.codePointAt(0).toString(16).toUpperCase());
      throw new Error(`ИИ использовал символы вне русского белого списка в поле: ${field} (${[...new Set(unexpected)].join(",")})`);
    }
    const genericPhrases = [
      "всё будет хорошо", "прислушайся к себе", "будь осторожен",
      "будь осторожна", "энергии дня", "звёзды советуют",
      "отношения с другими людьми", "важная тема", "важная мысль",
      "важный разговор", "будь собой", "доверься процессу",
      "всё придёт вовремя", "энергия дня", "вселенная", "судьба"
    ];
    const lowerCopy = result[field].toLocaleLowerCase("ru");
    if (bannedPhrases.some((phrase) => lowerCopy.includes(phrase))) throw new Error(`ИИ использовал редакционный стоп-лист в поле: ${field}`);
    const passiveCount = passivePatterns.reduce((count, pattern) => count + [...result[field].matchAll(pattern)].length, 0);
    if (passiveCount > 1) throw new Error(`Слишком много пассивных конструкций в поле: ${field}`);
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

const HOUSE_THEMES = {
  1: "самопрезентации, личной инициативы и того, как ты заявляешь о себе",
  2: "личных денег, ресурсов и ощущения устойчивости",
  3: "повседневного общения, обучения и обмена информацией",
  4: "дома, семьи и личного пространства",
  5: "романтики, творчества и удовольствия",
  6: "рабочих задач, привычек и повседневного порядка",
  7: "партнёрства, договорённостей и взаимных ожиданий",
  8: "общих финансов, обязательств и вопросов доверия",
  9: "обучения, дальних поездок и расширения кругозора",
  10: "карьеры, профессиональных целей и репутации",
  11: "дружбы, командных проектов и планов на будущее",
  12: "уединения, внутренней работы и процессов за кулисами"
};

const PLANET_QUALITIES = {
  "Солнце": "потребность проявить себя и отстоять собственные ориентиры",
  "Луна": "эмоциональную реакцию и потребность в безопасности",
  "Меркурий": "способ думать, задавать вопросы и обмениваться информацией",
  "Венера": "симпатию, личные ценности и стремление к согласию",
  "Марс": "инициативу, напор и умение обозначать границы",
  "Юпитер": "стремление к росту, новым возможностям и широкому взгляду",
  "Сатурн": "ответственность, ограничения и проверку договорённостей на прочность",
  "Уран": "потребность в свободе, независимости и переменах",
  "Нептун": "воображение, идеалы и чувствительность к подтексту",
  "Плутон": "стремление докопаться до сути, влияние и контроль"
};

const ASPECT_TONES = {
  "соединение": "Соединение сводит эти темы в одну точку и усиливает их влияние.",
  "секстиль": "Секстиль открывает возможность сдвинуть ситуацию через инициативу.",
  "квадрат": "Квадрат создаёт напряжение: противоречие потребует конкретного решения.",
  "трин": "Трин облегчает взаимодействие и помогает использовать уже доступные ресурсы.",
  "оппозиция": "Оппозиция сталкивает разные потребности — важно увидеть обе стороны ситуации."
};

export function buildWhyFromEvents(input) {
  return input.events.slice(0, 3).map((event) => {
    const houseTheme = HOUSE_THEMES[event.natalHouse];
    const planetQuality = PLANET_QUALITIES[event.natalPlanet];
    const aspectTone = ASPECT_TONES[event.aspect];
    if (!houseTheme || !planetQuality || !aspectTone) {
      throw new TypeError("Неизвестная комбинация дома, планеты или аспекта в обосновании");
    }
    return "Событие затрагивает сферу " + houseTheme + ". Натальная планета " +
      event.natalPlanet + " проявляется через " + planetQuality + ". " + aspectTone;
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
    "ЖЁСТКИЕ ЛИМИТЫ: forecast — не более 22 слов; recommendation — не более 18 слов; caution — не более 14 слов. ЦЕЛЕВАЯ ДЛИНА ДЛЯ ЗАПАСА: forecast 14–18 слов, recommendation 10–14 слов, caution 7–11 слов. Перед ответом пересчитай слова в каждом поле и сократи текст, если он длиннее целевого диапазона. Считай слова, а не символы. Запрещены фразы: «ключевым фактором», «в понимании», «без лишнего напряжения», «более прямым и решительным», «отличным шансом для», «может стать», «может оказаться», «может принести». Не пиши «сегодняшний день» после даты. Предпочитай конкретный субъект и активный глагол. Не растягивай короткую мысль ради заполнения объёма.",
    "Верни только JSON с полями forecast, recommendation и caution (строка или null). Никакого Markdown и пояснений."
  ].join(" ");
  const user = "Период: " + input.periodLabel + ". Расчётные транзитные события (это факты; не расширяй их):\n" +
    JSON.stringify(input.events);
  const payload = {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ],
    temperature: 0.35,
    max_tokens: 260,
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
      const finalForecastWords = datedForecast.trim().split(/\\s+/u).filter(Boolean).length;
      if (finalForecastWords > 22) {
        throw new Error("Превышен лимит слов в итоговом прогнозе с датой: " + finalForecastWords + "/22");
      }
      // Caution is editorial data, not a model invention: use only the reviewed risk from the event dictionary.
      const derivedCaution = input.events.find((event) => event.risk)?.risk ?? null;
      return {
        ...copy,
        forecast: datedForecast,
        caution: derivedCaution,
        why: buildWhyFromEvents(input),
        model,
        modelAttempts: [...modelAttempts, { model, status: "accepted" }],
        sourceEventCount: input.events.length
      };
    } catch (error) {
      lastError = error;
      const reason = error?.message || String(error);
      modelAttempts.push({ model, status: "rejected", reason });
      // Cloudflare daily quota is shared across models. Trying fallback models
      // after a quota response only burns more requests and cannot recover today.
      const quotaExhausted = /(?:4006|daily free allocation|used up your daily|quota (?:is )?exhausted|neurons? allocation)/iu
        .test(reason);
      if (quotaExhausted) {
        console.warn("[Astro AI] Daily Workers AI quota exhausted; stopping model fallback.");
        break;
      }
      // Keep model fallback observable without logging prompts or generated user copy.
      console.warn("[Astro AI] Model fallback:", model, reason);
    }
  }
  throw new Error("Все модели Workers AI отклонили ответ: " + JSON.stringify(modelAttempts) +
    " Последняя ошибка: " + (lastError?.message || "unknown error"));
}
