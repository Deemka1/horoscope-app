import library from "./library.json" with { type: "json" };

const FALLBACK = Object.freeze({
  meaning: "Для этой темы пока нет отдельной интерпретации.",
  advice: "Сопоставь обстоятельства с фактами и не торопись с выводами.",
  opportunity: "Ты можешь выбрать более осознанный способ действий.",
  risk: "Не принимай важное решение только под влиянием первого впечатления."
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

const HOUSE_TOPICS = Object.freeze({
  1: "личности и инициативы", 2: "личных ресурсов и денег",
  3: "общения и обучения", 4: "дома и семьи",
  5: "творчества и романтики", 6: "работы и повседневных привычек",
  7: "партнёрства и договорённостей", 8: "общих ресурсов и доверия",
  9: "мировоззрения и путешествий", 10: "карьеры и долгосрочных целей",
  11: "друзей и совместных планов", 12: "отдыха и восстановления"
});

const ASPECT_FALLBACKS = Object.freeze({
  conjunction: {
    meaning: (transit, natal) => `усиливает взаимодействие с темами натальной планеты ${natal}`,
    advice: (transit, natal) => `Проверь, как тема ${transit} проявляется в твоих решениях, и выбери, что стоит усилить.`
  },
  sextile: {
    meaning: (transit, natal) => `открывает возможность по-новому проявить темы натальной планеты ${natal}`,
    advice: (transit) => `Заметь возможность, связанную с темой ${transit}, и сделай небольшой практический шаг.`
  },
  square: {
    meaning: (transit, natal) => `создаёт напряжение вокруг тем натальной планеты ${natal}`,
    advice: (transit, natal, transitGenitive) => `Не отвечай на напряжение автоматически: отдели факты от ожиданий и проверь, что именно требует внимания в теме транзита ${transitGenitive}.`
  },
  trine: {
    meaning: (transit, natal) => `поддерживает проявление тем натальной планеты ${natal}`,
    advice: (transit) => `Используй поддержку в теме ${transit}, но не откладывай действие только потому, что всё даётся легче.`
  },
  opposition: {
    meaning: (transit, natal) => `показывает различие между темами транзита и натальной планеты ${natal}`,
    advice: (transit, natal) => `Сравни две стороны ситуации и найди решение, которое учитывает и тему ${transit}, и потребности, связанные с ${natal}.`
  }
});

function buildFallback(transitKey, natalPlanet, aspectKey, house) {
  const transitName = PLANET_NAMES[transitKey] || transitKey;
  const natalName = natalPlanet?.name || PLANET_NAMES[normalizeKeyPart(natalPlanet?.key)] || "натальной планеты";
  const aspectCopy = ASPECT_FALLBACKS[aspectKey] || ASPECT_FALLBACKS.conjunction;
  const houseTopic = HOUSE_TOPICS[house] || "важной сферы жизни";
  return {
    meaning: `Транзит ${PLANET_GENITIVE[transitKey] || transitName} ${aspectCopy.meaning(transitName, natalName)}. В центре внимания — вопросы ${houseTopic}.`,
    advice: aspectCopy.advice(transitName, natalName, PLANET_GENITIVE[transitKey] || transitName),
    opportunity: `Влияние транзита ${PLANET_GENITIVE[transitKey] || transitName} поможет тебе заметить новый подход к вопросам ${houseTopic}.`,
    risk: `Не упускай из виду вопросы ${houseTopic}, пока разбираешься с влиянием транзита ${PLANET_GENITIVE[transitKey] || transitName}.`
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
