import library from "./library.json" with { type: "json" };

const FALLBACK = Object.freeze({
  meaning: "В этот период важно быть внимательным к своим реакциям.",
  advice: "Не торопись с выводами и оцени ситуацию до того, как действовать.",
  opportunity: "Наблюдение за своими реакциями поможет выбрать более точный способ действий.",
  risk: "Импульсивный ответ может усилить напряжение."
});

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

    const libraryKey = `${transitKey}_${aspectKey}_${natalKey}_${house}`;
    const entry = library?.events?.[libraryKey];
    if (!entry || typeof entry !== "object") continue;

    return {
      meaning: typeof entry.meaning === "string" ? entry.meaning : FALLBACK.meaning,
      advice: typeof entry.advice === "string" ? entry.advice : FALLBACK.advice,
      opportunity: typeof entry.opportunity === "string" ? entry.opportunity : FALLBACK.opportunity,
      risk: typeof entry.risk === "string" ? entry.risk : FALLBACK.risk
    };
  }

  return { ...FALLBACK };
}
