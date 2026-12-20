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

const PLANET_DATIVE = Object.freeze({
  sun: "Солнцу",
  moon: "Луне",
  mercury: "Меркурию",
  venus: "Венере",
  mars: "Марсу",
  jupiter: "Юпитеру",
  saturn: "Сатурну",
  uranus: "Урану",
  neptune: "Нептуну",
  pluto: "Плутону"
});

const PLANET_INSTRUMENTAL = Object.freeze({
  sun: "Солнцем",
  moon: "Луной",
  mercury: "Меркурием",
  venus: "Венерой",
  mars: "Марсом",
  jupiter: "Юпитером",
  saturn: "Сатурном",
  uranus: "Ураном",
  neptune: "Нептуном",
  pluto: "Плутоном"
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
  1: "твоё самовыражение и личные инициативы",
  2: "личные деньги и доходы",
  3: "разговоры, переписка и поездки",
  4: "дом, семья и ощущение опоры",
  5: "творчество, романтика и досуг",
  6: "работа, рутина и привычки",
  7: "партнёрство, близкие отношения и договорённости",
  8: "общие деньги, доверие и личные границы",
  9: "обучение, поездки и убеждения",
  10: "карьера, репутация и долгосрочные цели",
  11: "дружба, сообщества и совместные проекты",
  12: "отдых, восстановление и незавершённые дела"
});

const ASPECT_FALLBACKS = Object.freeze({
  conjunction: {
    meaning: ({ transitGenitive, natalInstrumental, transitTheme, natalTheme, houseTopic }) =>
      `Соединение ${transitGenitive} с ${natalInstrumental}: темы ${transitTheme} и ${natalTheme} усиливают друг друга. В сфере «${houseTopic}» это заметно, когда ты действуешь одновременно в обоих направлениях.`,
    advice: ({ transitTheme, natalTheme, houseTopic }) =>
      `Выбери одно дело в сфере «${houseTopic}» и сделай его чуть смелее, чем обычно: учитывай и ${transitTheme}, и ${natalTheme}.`
  },
  sextile: {
    meaning: ({ transitGenitive, natalDative, transitTheme, natalTheme, houseTopic }) =>
      `Секстиль ${transitGenitive} к ${natalDative}: появляется возможность соединить ${transitTheme} и ${natalTheme}. В сфере «${houseTopic}» это заметно, когда ты делаешь небольшой практический шаг.`,
    advice: ({ transitTheme, natalTheme, houseTopic }) =>
      `Найди в сфере «${houseTopic}» одну возможность и попробуй её — при этом учти и ${transitTheme}, и ${natalTheme}.`
  },
  square: {
    meaning: ({ transitGenitive, natalDative, transitTheme, natalTheme, houseTopic }) =>
      `Квадрат ${transitGenitive} к ${natalDative}: в сфере «${houseTopic}» сталкиваются темы ${transitTheme} и ${natalTheme}. Привычный план может дать сбой.`,
    advice: ({ transitTheme, natalTheme, houseTopic }) =>
      `Заметь, где именно в сфере «${houseTopic}» ты реагируешь острее обычного, — назови, что для тебя важно в теме ${transitTheme} и что требует внимания в теме ${natalTheme}, прежде чем действовать.`
  },
  trine: {
    meaning: ({ transitGenitive, natalDative, transitTheme, natalTheme, houseTopic }) =>
      `Трин ${transitGenitive} к ${natalDative}: в сфере «${houseTopic}» легко опереться на ${transitTheme} и одновременно поддержать ${natalTheme}.`,
    advice: ({ transitTheme, natalTheme, houseTopic }) =>
      `Возьми одну задачу в сфере «${houseTopic}» и доведи её до понятного результата — опирайся на ${transitTheme} и не упускай из виду ${natalTheme}.`
  },
  opposition: {
    meaning: ({ transitGenitive, natalGenitive, transitTheme, natalTheme, houseTopic }) =>
      `Оппозиция ${transitGenitive} и ${natalGenitive}: в сфере «${houseTopic}» сталкиваются темы ${transitTheme} и ${natalTheme}. Важно увидеть обе стороны.`,
    advice: ({ transitTheme, natalTheme, houseTopic }) =>
      `Сравни две стороны ситуации в сфере «${houseTopic}» и найди решение, которое учитывает и ${transitTheme}, и ${natalTheme}.`
  }
});

function buildFallback(transitKey, natalPlanet, aspectKey, house) {
  const transitName = PLANET_NAMES[transitKey] || transitKey;
  const transitGenitive = PLANET_GENITIVE[transitKey] || transitName;
  const transitTheme = PLANET_THEMES[transitKey] || "текущая задача";
  const natalKey = normalizeKeyPart(natalPlanet?.key);
  const natalName = natalPlanet?.name || PLANET_NAMES[natalKey] || "натальная планета";
  const natalGenitive = PLANET_GENITIVE[natalKey] || natalName;
  const natalDative = PLANET_DATIVE[natalKey] || natalName;
  const natalInstrumental = PLANET_INSTRUMENTAL[natalKey] || natalName;
  const natalTheme = PLANET_THEMES[natalKey] || "личные потребности";
  const aspectCopy = ASPECT_FALLBACKS[aspectKey] || ASPECT_FALLBACKS.conjunction;
  const houseTopic = HOUSE_TOPICS[house] || "важная сфера жизни";
  const context = {
    transitName,
    transitGenitive,
    transitTheme,
    natalName,
    natalGenitive,
    natalDative,
    natalInstrumental,
    natalTheme,
    houseTopic
  };

  return {
    meaning: aspectCopy.meaning(context),
    advice: aspectCopy.advice(context),
    opportunity: `В сфере «${houseTopic}» выбери один конкретный шаг, который учитывает тему ${transitTheme} и оставляет место для ${natalTheme}.`,
    risk: `В сфере «${houseTopic}» не принимай решение только ради быстрого завершения разговора: сначала проверь, не игнорируешь ли ты тему ${natalTheme} и не берёшь ли на себя лишние действия.`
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
