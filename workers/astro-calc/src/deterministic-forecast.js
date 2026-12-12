import library from "./library.json" with { type: "json" };

const DEFAULT_FORECAST = Object.freeze({
  meaning: "Для этого астрологического события пока нет отдельной интерпретации в библиотеке ASTRO.",
  advice: "Уточни фактические обстоятельства и выбери один практический следующий шаг.",
  opportunity: "Используй описание события как повод внимательнее рассмотреть затронутую тему.",
  risk: "Не принимай важных решений только на основании астрологической интерпретации."
});

function resolveEventKey(event) {
  if (typeof event === "string") return event.trim();
  if (!event || typeof event !== "object") return "";
  const explicit = event.libraryKey || event.eventKey || event.key;
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim();
  const planet = event.transitKey || event.planetKey || event.planet;
  const house = event.natalHouse ?? event.house;
  if (typeof planet === "string" && Number.isInteger(Number(house)) &&
      Number(house) >= 1 && Number(house) <= 12) {
    return planet.toLowerCase() + "_house_" + Number(house);
  }
  return "";
}

export function getDeterministicForecast(event) {
  const key = resolveEventKey(event);
  const entry = Array.isArray(library.events)
    ? library.events.find((item) => item && item.key === key)
    : library.events && typeof library.events === "object"
      ? library.events[key]
      : undefined;
  if (!entry) return { ...DEFAULT_FORECAST };
  return {
    meaning: typeof entry.meaning === "string" && entry.meaning.trim()
      ? entry.meaning.trim() : DEFAULT_FORECAST.meaning,
    advice: typeof entry.advice === "string" && entry.advice.trim()
      ? entry.advice.trim() : DEFAULT_FORECAST.advice,
    opportunity: typeof entry.opportunity === "string" && entry.opportunity.trim()
      ? entry.opportunity.trim() : DEFAULT_FORECAST.opportunity,
    risk: typeof entry.risk === "string" && entry.risk.trim()
      ? entry.risk.trim() : DEFAULT_FORECAST.risk
  };
}
