import library from "./library.json" with { type: "json" };

const FALLBACK = Object.freeze({
  meaning: "В выбранном периоде расчёт не обнаружил значимых аспектов к планетам твоей карты. Это описывает результат расчёта, а не все события твоей жизни.",
  advice: "Ориентируйся на то, что действительно происходит: уточняй договорённости, проверяй сроки и учитывай свои реальные силы.",
  opportunity: "Выбери одно дело, которое давно откладывал, и определи следующий конкретный шаг, который можно проверить по результату.",
  risk: "Не пытайся любой ценой связать обычные события с отсутствующим аспектом: так предположение легко принять за факт."
});

const PLANET_NAMES = Object.freeze({
  sun: "Солнце", moon: "Луна", mercury: "Меркурий", venus: "Венера",
  mars: "Марс", jupiter: "Юпитер", saturn: "Сатурн", uranus: "Уран",
  neptune: "Нептун", pluto: "Плутон"
});

const PLANET_GENITIVE = Object.freeze({
  sun: "Солнца", moon: "Луны", mercury: "Меркурия", venus: "Венеры",
  mars: "Марса", jupiter: "Юпитера", saturn: "Сатурна", uranus: "Урана",
  neptune: "Нептуна", pluto: "Плутона"
});

const PLANET_THEMES = Object.freeze({
  sun: "самовыражение и воля",
  moon: "эмоции и потребность в безопасности",
  mercury: "мышление и общение",
  venus: "симпатия, близость и ценности",
  mars: "инициатива, действия и желания",
  jupiter: "рост и возможности",
  saturn: "ответственность и границы",
  uranus: "перемены и свобода",
  neptune: "мечты и чувствительность",
  pluto: "глубокие перемены и контроль"
});

const HOUSE_TOPICS = Object.freeze({
  1: "твоём самовыражении, внешнем образе и личных инициативах",
  2: "личных деньгах, доходах и покупках",
  3: "разговорах, переписке и повседневных поездках",
  4: "доме, семье и ощущении опоры",
  5: "творческих занятиях, романтических отношениях и досуге",
  6: "рабочих задачах, рутине и повседневных привычках",
  7: "партнёрстве, близких отношениях и договорённостях",
  8: "общих деньгах, доверии и личных границах",
  9: "обучении, поездках и убеждениях",
  10: "карьере, репутации и долгосрочных целях",
  11: "дружбе, сообществах и совместных проектах",
  12: "отдыхе, восстановлении и незавершённых делах"
});

const ASPECT_FALLBACKS = Object.freeze({
  conjunction: {
    meaning: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Соединение ${transitGenitive} с ${natalGenitive} заметно, когда разговор о ${houseTopic} быстро переходит к теме ${transitTheme} и затрагивает ${natalTheme}.`,
    advice: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Прежде чем принять решение о ${houseTopic}, проговори, чего ты хочешь добиться через ${transitTheme} и что важно сохранить в теме ${natalTheme}.`
  },
  sextile: {
    meaning: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Секстиль ${transitGenitive} к ${natalGenitive} проявляется, когда небольшой разговор или предложение по поводу ${houseTopic} помогает попробовать новый способ совместить ${transitTheme} с ${natalTheme}.`,
    advice: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Не ограничивайся обсуждением ${houseTopic}: предложи один посильный шаг, в котором проявится ${transitTheme}, и заранее проверь, что он не противоречит твоим ценностям и потребности в ${natalTheme}.`
  },
  square: {
    meaning: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Квадрат ${transitGenitive} к ${natalGenitive} заметен, когда в вопросах ${houseTopic} ты пытаешься одновременно настаивать на ${transitTheme} и учитывать ${natalTheme}, а привычный план перестаёт работать.`,
    advice: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Если разговор о ${houseTopic} переходит в спор, не отвечай резким действием: назови, чего именно тебе нужно в теме ${transitTheme}, и спроси, что важно другой стороне в теме ${natalTheme}.`
  },
  trine: {
    meaning: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Трин ${transitGenitive} к ${natalGenitive} проявляется, когда конкретная договорённость о ${houseTopic} позволяет опереться на ${transitTheme} и одновременно поддержать ${natalTheme}.`,
    advice: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Возьми одну задачу, связанную с ${houseTopic}, и доведи её до понятного результата: используй свой навык в теме ${transitTheme}, не забывая о том, что для тебя важно в теме ${natalTheme}.`
  },
  opposition: {
    meaning: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Оппозиция ${transitGenitive} к ${natalGenitive} становится заметной, когда в разговоре о ${houseTopic} одна сторона настаивает на ${transitTheme}, а другая — на ${natalTheme}; уступка только одной стороне оставляет вторую без ответа.`,
    advice: (transitName, transitGenitive, transitTheme, natalName, natalGenitive, natalTheme, houseTopic) =>
      `Не заставляй себя немедленно выбирать одну сторону в вопросе ${houseTopic}: отдельно сформулируй, что тебе нужно для ${transitTheme} и что нельзя потерять в теме ${natalTheme}, а затем обсуждай конкретные условия.`
  }
});

function buildFallback(transitKey, natalPlanet, aspectKey, house) {
  const transitName = PLANET_NAMES[transitKey] || transitKey;
  const transitGenitive = PLANET_GENITIVE[transitKey] || transitName;
  const transitTheme = PLANET_THEMES[transitKey] || "текущая задача";
  const natalKey = normalizeKeyPart(natalPlanet?.key);
  const natalName = natalPlanet?.name || PLANET_NAMES[natalKey] || "натальная планета";
  const natalGenitive = PLANET_GENITIVE[natalKey] || natalName;
  const natalTheme = PLANET_THEMES[natalKey] || "личные потребности";
  const aspectCopy = ASPECT_FALLBACKS[aspectKey] || ASPECT_FALLBACKS.conjunction;
  const houseTopic = HOUSE_TOPICS[house] || "важной сфере жизни";

  return {
    meaning: aspectCopy.meaning(
      transitName, transitGenitive, transitTheme,
      natalName, natalGenitive, natalTheme, houseTopic
    ),
    advice: aspectCopy.advice(
      transitName, transitGenitive, transitTheme,
      natalName, natalGenitive, natalTheme, houseTopic
    ),
    opportunity: `Если по теме ${houseTopic} остался нерешённый вопрос, начни с одного конкретного действия: так ${transitTheme} получит практическое выражение, а ${natalTheme} не останется без внимания.`,
    risk: `Не соглашайся на решение по теме ${houseTopic} только ради быстрого завершения разговора: так ты можешь проигнорировать ${natalTheme} и перегрузить себя действиями, которых требует ${transitTheme}.`
  };
}

const ASPECT_KEYS = Object.freeze({
  "соединение": "conjunction",
  "секстиль": "sextile",
  "квадрат": "square",
  "трин": "trine",
  "оппозиция": "opposition",
  conjunction: "conjunction",
  sextile: "sextile",
  square: "square",
  trine: "trine",
  opposition: "opposition"
});

function normalizeKeyPart(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Resolves the best available personal transit interpretation from library.json.
 * The house is always taken from the natal planet in natalChart, not from the
 * transit planet's current house or from a potentially ambiguous aspect field.
 *
 * @param {object} natalChart Calculated natal chart with planets[].key and house.
 * @param {object|Array} currentTransits Result of calculateTransits(), or its aspects.
 * @returns {{meaning:string, advice:string, opportunity:string, risk:string}}
 */
export function getPersonalForecast(natalChart, currentTransits) {
  const natalPlanets = Array.isArray(natalChart?.planets) ? natalChart.planets : [];
  const aspects = Array.isArray(currentTransits)
    ? currentTransits
    : Array.isArray(currentTransits?.aspects)
      ? currentTransits.aspects
      : Array.isArray(currentTransits?.events)
        ? currentTransits.events
        : [];

  let fallbackForFirstValidAspect = null;
  for (const aspect of aspects) {
    if (!aspect || typeof aspect !== "object") continue;

    const transitKey = normalizeKeyPart(aspect.transitKey ?? aspect.transitPlanetKey);
    const natalKey = normalizeKeyPart(aspect.natalKey ?? aspect.natalPlanetKey);
    const aspectKey = ASPECT_KEYS[normalizeKeyPart(aspect.aspect)];
    const natalPlanet = natalPlanets.find((planet) =>
      normalizeKeyPart(planet?.key) === natalKey
    );
    const house = Number(natalPlanet?.house);

    if (!transitKey || !natalKey || !aspectKey ||
        !Number.isInteger(house) || house < 1 || house > 12) {
      continue;
    }

    const fallback = buildFallback(transitKey, natalPlanet, aspectKey, house);
    if (!fallbackForFirstValidAspect) fallbackForFirstValidAspect = fallback;

    const libraryKey = `${transitKey}_${aspectKey}_${natalKey}_${house}`;
    const entry = library?.events?.[libraryKey];
    if (!entry || typeof entry !== "object") continue;

    return {
      meaning: typeof entry.meaning === "string" && entry.meaning.trim() ? entry.meaning : fallback.meaning,
      advice: typeof entry.advice === "string" && entry.advice.trim() ? entry.advice : fallback.advice,
      opportunity: typeof entry.opportunity === "string" && entry.opportunity.trim() ? entry.opportunity : fallback.opportunity,
      risk: typeof entry.risk === "string" && entry.risk.trim() ? entry.risk : fallback.risk
    };
  }

  return fallbackForFirstValidAspect || { ...FALLBACK };
}
