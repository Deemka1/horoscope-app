/**
 * Batch AI adapter for public, sign-based forecasts.
 * One model call per sign, sequentially; no fallbacks or automatic retries.
 * Returns a review-only candidate and never publishes or writes production files.
 */
const MODEL = "@cf/qwen/qwen3.8-27b";
const SIGNS = ["aries","taurus","gemini","cancer","leo","virgo","libra","scorpio","sagittarius","capricorn","aquarius","pisces"];
const PERIOD_LABELS = { today:"день", this_week:"неделю", this_month:"месяц", this_year:"год" };
const LIMITS = { focus:[28,65], do:[6,24], avoid:[5,20] };
const BANNED = ["вселенная","энергия дня","звезды говорят","звёзды говорят","доверься процессу","будь собой","в ближайшее время","магия","магический","судьба","предназначение","ритуал"];
const PLANET_NAMES = ["Солнце","Луна","Меркурий","Венера","Марс","Юпитер","Сатурн","Уран","Нептун","Плутон"];
const PLANET_STEMS = {
  "Солнце":"солнц", "Луна":"лун", "Меркурий":"меркур", "Венера":"венер",
  "Марс":"марс", "Юпитер":"юпитер", "Сатурн":"сатурн", "Уран":"уран",
  "Нептун":"нептун", "Плутон":"плутон"
};
const ASPECT_LABELS = {
  conjunction:"соединение", conj:"соединение", "соединение":"соединение",
  sextile:"секстиль", "секстиль":"секстиль",
  square:"квадрат", "квадрат":"квадрат",
  trine:"трин", "трин":"трин",
  opposition:"оппозиция", opp:"оппозиция", "оппозиция":"оппозиция"
};
const SIGN_LABELS = {
  Aries:"Овен", Taurus:"Телец", Gemini:"Близнецы", Cancer:"Рак",
  Leo:"Лев", Virgo:"Дева", Libra:"Весы", Scorpio:"Скорпион",
  Sagittarius:"Стрелец", Capricorn:"Козерог", Aquarius:"Водолей", Pisces:"Рыбы"
};
const countWords = (s) => (s.match(/[А-Яа-яЁёA-Za-z0-9]+(?:[-'][А-Яа-яЁёA-Za-z0-9]+)*/gu) || []).length;

function hasSpecificTransitAnchor(focus, facts) {
  const text = String(focus || "").toLocaleLowerCase("ru");
  for (const event of facts?.key_aspects || []) {
    const title = String(event?.title || "");
    const planets = PLANET_NAMES.filter((planet) => title.includes(planet));
    const aspect = ASPECT_LABELS[String(event?.aspect || "").toLocaleLowerCase("ru")] ||
      String(event?.aspect || "").toLocaleLowerCase("ru");
    if (aspect && planets.some((planet) => text.includes(PLANET_STEMS[planet] || planet.toLocaleLowerCase("ru"))) &&
        text.includes(aspect)) return true;
  }
  const event = facts?.key_event;
  if (!event || typeof event !== "object") return false;
  const eventPlanets = [event.planet1, event.planet2, event.planet]
    .filter((planet) => typeof planet === "string" && planet.trim());
  const aspect = ASPECT_LABELS[String(event.aspect || "").toLocaleLowerCase("ru")] ||
    String(event.aspect || "").toLocaleLowerCase("ru");
  if (aspect && eventPlanets.some((planet) => text.includes(PLANET_STEMS[planet] || planet.toLocaleLowerCase("ru"))) &&
      text.includes(aspect)) return true;
  if (event.planet && event.to_sign) {
    const sign = SIGN_LABELS[event.to_sign] || event.to_sign;
    return text.includes(PLANET_STEMS[event.planet] || String(event.planet).toLocaleLowerCase("ru")) &&
      text.includes(String(sign).toLocaleLowerCase("ru"));
  }
  return false;
}

function parseResponse(result) {
  const values = [result, result?.response, result?.result, result?.output, result?.choices?.[0]?.message?.content, result?.choices?.[0]?.text];
  for (const value of values) {
    if (value && typeof value === "object" && !Array.isArray(value) && ("focus" in value || "do" in value || "avoid" in value)) return value;
    if (typeof value === "string") {
      const start = value.indexOf("{"), end = value.lastIndexOf("}");
      if (start >= 0 && end > start) return JSON.parse(value.slice(start, end + 1));
    }
  }
  throw new Error("Workers AI вернул ответ без JSON полей focus/do/avoid");
}

function validateCopy(sign, copy, facts) {
  const errors = [];
  const normalizedCopy = {};
  const russianCopyAllowlist = /^[А-Яа-яЁё0-9\p{White_Space}\p{Punctuation}]+$/u;
  for (const [field, [min,max]] of Object.entries(LIMITS)) {
    const value = copy?.[field];
    if (typeof value !== "string" || !value.trim()) { errors.push(sign+"."+field+": пустое поле"); continue; }
    const normalized = value.normalize("NFC").replace(/[\u200B-\u200D\uFEFF]/gu, "").replace(/\s+/gu," ").trim();
    normalizedCopy[field] = normalized;
    const words = countWords(normalized);
    if (words < min || words > max) errors.push(sign+"."+field+": "+words+" слов, нужно "+min+"–"+max);
    if (!russianCopyAllowlist.test(normalized)) errors.push(sign+"."+field+": символы вне русского белого списка");
    for (const phrase of BANNED) if (normalized.toLocaleLowerCase("ru").includes(phrase)) errors.push(sign+"."+field+": стоп-фраза «"+phrase+"»");
  }
  if (!hasSpecificTransitAnchor(normalizedCopy.focus, facts)) {
    errors.push(sign+".focus: нет связи с конкретным транзитным событием (планета и аспект/переход)");
  }
  return { errors, copy: normalizedCopy };
}

function buildPrompt(period, item) {
  return {
    messages: [
      { role:"system", content:[
        "Ты — редактор русскоязычного астрологического приложения ASTRO.",
        "Напиши общий солнечный прогноз для одного знака, не персональный разбор натальной карты.",
        "Используй только факты из JSON. Не вычисляй аспекты и положения планет, не добавляй событий и дат, которых нет во входных фактах. В focus назови планету из конкретного key_aspects или key_event и сам аспект/переход; объясни практическое следствие через смысл поля interpretation. Не ограничивайся общим упоминанием планеты из sky_snapshot.",
        "Пиши естественно, конкретно и без клише. Обращайся на «ты». Не обещай гарантированных событий и не запугивай.",
        "Верни только JSON с тремя строковыми полями: focus, do, avoid.",
        "focus: 28–65 слов, do: 6–24 слова, avoid: 5–20 слов.",
        "Не используй слова и обороты: магия, магический, вселенная, энергия дня, судьба, предназначение, ритуал, «звёзды говорят», «доверься процессу», «будь собой», «в ближайшее время».",
        "Каждое поле должно быть самостоятельным и не повторять другие поля."
      ].join(" ") },
      { role:"user", content:"Знак: "+item.sign+". Период: "+PERIOD_LABELS[period]+". Компактные расчётные факты:\n"+JSON.stringify(item.facts) }
    ],
    temperature:0.35,
    max_tokens:420,
    response_format:{ type:"json_schema", json_schema:{ type:"object", properties:{ focus:{type:"string"}, do:{type:"string"}, avoid:{type:"string"} }, required:["focus","do","avoid"] } }
  };
}

export async function generatePublicForecastCandidate(snapshot, ai, options = {}) {
  if (options.confirmLiveAI !== true) throw new Error("Для live-генерации требуется явное confirmLiveAI=true");
  if (!ai || typeof ai.run !== "function") throw new Error("Workers AI binding не подключён");
  if (!snapshot || snapshot.schemaVersion !== 1 || snapshot.status !== "ready_for_generation" ||
      !Object.hasOwn(PERIOD_LABELS, snapshot.period) || !Array.isArray(snapshot.items) || snapshot.items.length < 1 || snapshot.items.length > 12 ||
      snapshot.cadence !== ({today:"daily",this_week:"weekly",this_month:"monthly",this_year:"yearly"})[snapshot.period] ||
      typeof snapshot.periodRange !== "string" || !snapshot.periodRange.trim()) {
    throw new TypeError("Некорректный snapshot: нужен один период и от 1 до 12 уникальных знаков");
  }
  const bySign = new Map();
  for (const item of snapshot.items) {
    if (!item || !SIGNS.includes(item.sign) || bySign.has(item.sign) || !item.facts ||
        typeof item.facts !== "object" || !item.facts.sky_snapshot ||
        !Array.isArray(item.facts.key_aspects) || !Object.hasOwn(item.facts, "key_event") ||
        typeof item.facts.date_ref !== "string" ||
        !["sun","moon","mercury","venus","mars"].every((key) => item.facts.sky_snapshot[key]?.planet) ||
        item.facts.date_ref.trim().length === 0 || item.facts.key_aspects.length > 2 ||
        (item.facts.key_aspects.length === 0 && !item.facts.key_event)) {
      throw new TypeError("Snapshot содержит неизвестный/повторный знак или пустые факты");
    }
    bySign.set(item.sign,item);
  }
  const results = [];
  const allErrors = [];
  for (const item of snapshot.items) {
    const sign = item.sign;
    // Deliberately sequential. A failed call aborts the batch; no retry/fallback.
    const raw = await ai.run(MODEL, buildPrompt(snapshot.period,item));
    const copy = parseResponse(raw);
    const validated = validateCopy(sign,copy,item.facts);
    if (validated.errors.length) allErrors.push(...validated.errors);
    results.push({ sign, period:snapshot.period, date_ref:item.facts.date_ref, facts:item.facts, copy:validated.copy, editorialStatus:"pending" });
  }
  if (allErrors.length) throw new Error("Пакет отклонён; кандидат не создан:\n- "+allErrors.join("\n- "));
  return {
    schemaVersion:1, status:"needs_editorial_review", generatedAt:new Date().toISOString(),
    period:snapshot.period, cadence:snapshot.cadence, periodRange:snapshot.periodRange,
    source:snapshot.source, model:MODEL, itemCount:results.length, items:results,
    publication:{approved:false,approvedAt:null,published:false}
  };
}

export const PUBLIC_FORECAST_AI_MODEL = MODEL;
