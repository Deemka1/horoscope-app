// Cloudflare production rebuild trigger: deploy current main runtime, including /compatibility.
import * as Astronomy from "astronomy-engine";
import tzLookup from "tz-lookup";
import { Temporal } from "@js-temporal/polyfill";
import { getDeterministicForecast } from "./deterministic-forecast.js";
import { getPersonalForecast } from "./personal-forecast.js";
import synastryLibrary from "./synastry_library.json" with { type: "json" };

const SIGNS = [
  "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
  "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы"
];

const PLANETS = [
  ["sun", "Солнце", Astronomy.Body.Sun],
  ["moon", "Луна", Astronomy.Body.Moon],
  ["mercury", "Меркурий", Astronomy.Body.Mercury],
  ["venus", "Венера", Astronomy.Body.Venus],
  ["mars", "Марс", Astronomy.Body.Mars],
  ["jupiter", "Юпитер", Astronomy.Body.Jupiter],
  ["saturn", "Сатурн", Astronomy.Body.Saturn],
  ["uranus", "Уран", Astronomy.Body.Uranus],
  ["neptune", "Нептун", Astronomy.Body.Neptune],
  ["pluto", "Плутон", Astronomy.Body.Pluto]
];

const ASPECTS = [
  ["соединение", 0, 8],
  ["секстиль", 60, 4],
  ["квадрат", 90, 6],
  ["трин", 120, 6],
  ["оппозиция", 180, 8]
];

const radians = (degrees) => degrees * Math.PI / 180;
const degrees = (radiansValue) => radiansValue * 180 / Math.PI;
const normalize360 = (value) => ((value % 360) + 360) % 360;
const signedAngle = (value) => ((value + 180) % 360 + 360) % 360 - 180;

function eclipticEquatorial(longitude, date) {
  // Use Astronomy Engine's true-ecliptic-of-date -> true-equator-of-date
  // rotation so the coordinates are consistent with its GAST sidereal time.
  const lambda = radians(longitude);
  const eclipticVector = [Math.cos(lambda), Math.sin(lambda), 0];
  const rotation = Astronomy.Rotation_ECT_EQD(date).rot;
  // Astronomy Engine stores rotation matrices in a convention where
  // RotateVector multiplies by matrix columns (not rows).
  const x = rotation[0][0] * eclipticVector[0] +
    rotation[1][0] * eclipticVector[1];
  const y = rotation[0][1] * eclipticVector[0] +
    rotation[1][1] * eclipticVector[1];
  const z = rotation[0][2] * eclipticVector[0] +
    rotation[1][2] * eclipticVector[1];
  return {
    rightAscension: normalize360(degrees(Math.atan2(y, x))),
    declination: degrees(Math.asin(Math.max(-1, Math.min(1, z))))
  };
}

function altitudeSine(longitude, latitude, localSiderealDegrees, date) {
  const { rightAscension, declination } = eclipticEquatorial(longitude, date);
  const hourAngle = radians(signedAngle(localSiderealDegrees - rightAscension));
  const phi = radians(latitude);
  const delta = radians(declination);
  return Math.sin(phi) * Math.sin(delta) +
    Math.cos(phi) * Math.cos(delta) * Math.cos(hourAngle);
}

/**
 * Finds the eastern intersection of the ecliptic and the local horizon.
 * Latitude is deliberately part of the geometry; longitude enters through
 * local sidereal time. The returned longitude is tropical ecliptic longitude.
 */
export function calculateAscendant(date, latitude, longitude) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError("Некорректный момент времени");
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError("Широта должна быть от -90 до 90");
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError("Долгота должна быть от -180 до 180");
  }

  const gastHours = Astronomy.SiderealTime(date);
  const localSiderealDegrees = normalize360(gastHours * 15 + longitude);
  const step = 0.5;
  const roots = [];

  let left = 0;
  let leftValue = altitudeSine(left, latitude, localSiderealDegrees, date);
  for (let right = step; right <= 360; right += step) {
    const rightValue = altitudeSine(right, latitude, localSiderealDegrees, date);
    if (leftValue === 0 || leftValue * rightValue < 0) {
      let lo = left;
      let hi = right;
      let loValue = leftValue;
      for (let iteration = 0; iteration < 45; iteration += 1) {
        const mid = (lo + hi) / 2;
        const midValue = altitudeSine(mid, latitude, localSiderealDegrees, date);
        if (loValue * midValue <= 0) {
          hi = mid;
        } else {
          lo = mid;
          loValue = midValue;
        }
      }
      const root = normalize360((lo + hi) / 2);
      const { rightAscension } = eclipticEquatorial(root, date);
      const hourAngle = signedAngle(localSiderealDegrees - rightAscension);
      if (hourAngle < 0 && !roots.some((value) => Math.abs(signedAngle(value - root)) < 0.01)) {
        roots.push(root);
      }
    }
    left = right;
    leftValue = rightValue;
  }

  if (roots.length === 0) {
    throw new RangeError("Не удалось определить Асцендент для этих координат и времени. Проверь широту, долготу и время рождения.");
  }
  return roots[0];
}

function localBirthInstant(birth, timeZone) {
  const fields = {
    year: Number(birth.year),
    month: Number(birth.month),
    day: Number(birth.day),
    hour: Number(birth.hour),
    minute: Number(birth.minute)
  };

  if (!Number.isInteger(fields.year) || fields.year < 1900 || fields.year > 2030 ||
      !Number.isInteger(fields.month) || fields.month < 1 || fields.month > 12 ||
      !Number.isInteger(fields.day) || fields.day < 1 || fields.day > 31 ||
      !Number.isInteger(fields.hour) || fields.hour < 0 || fields.hour > 23 ||
      !Number.isInteger(fields.minute) || fields.minute < 0 || fields.minute > 59) {
    throw new RangeError("Проверь дату и время рождения");
  }

  const plain = Temporal.PlainDateTime.from(fields, { overflow: "reject" });
  // Rejects dates that do not exist and wall times repeated/skipped by DST.
  const zoned = plain.toZonedDateTime(timeZone, { disambiguation: "reject" });
  return {
    instant: new Date(Number(zoned.epochMilliseconds)),
    local: plain.toString({ smallestUnit: "minute" }),
    offset: zoned.offset
  };
}

function planetLongitude(body, date) {
  if (body === Astronomy.Body.Moon) {
    return normalize360(Astronomy.EclipticGeoMoon(date).lon);
  }
  return normalize360(Astronomy.Ecliptic(Astronomy.GeoVector(body, date, true)).elon);
}

export function calculateRetrograde(body, date) {
  if (body === Astronomy.Body.Sun || body === Astronomy.Body.Moon) return false;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError("Некорректный момент времени");
  }

  // Estimate the instantaneous geocentric longitude direction locally.
  // A 1-hour central difference is less affected by curvature across a long
  // interval and is more representative near a station (direction reversal).
  const halfWindowMs = 30 * 60 * 1000;
  const before = new Date(date.getTime() - halfWindowMs);
  const after = new Date(date.getTime() + halfWindowMs);
  const movement = signedAngle(planetLongitude(body, after) - planetLongitude(body, before));
  return movement < 0;
}

function signPosition(longitude) {
  const normalized = normalize360(longitude);
  const signIndex = Math.floor(normalized / 30);
  return {
    sign: SIGNS[signIndex],
    signIndex,
    degree: Number((normalized - signIndex * 30).toFixed(4)),
    longitude: Number(normalized.toFixed(4))
  };
}

export function calculateAspects(planets) {
  const aspects = [];
  for (let i = 0; i < planets.length; i += 1) {
    for (let j = i + 1; j < planets.length; j += 1) {
      const first = planets[i];
      const second = planets[j];
      const difference = Math.abs(signedAngle(first.longitude - second.longitude));
      for (const [name, exact, baseOrb] of ASPECTS) {
        const orb = Math.abs(difference - exact);
        const luminaryBonus = first.key === "sun" || first.key === "moon" ||
          second.key === "sun" || second.key === "moon" ? 2 : 0;
        if (orb <= baseOrb + luminaryBonus) {
          aspects.push({
            planet1: first.name,
            planet2: second.name,
            aspect: name,
            exactAngle: exact,
            orb: Number(orb.toFixed(2))
          });
          break;
        }
      }
    }
  }
  return aspects.sort((a, b) => a.orb - b.orb);
}

export function calculateNatalChart(input) {
  const { place, birth } = input ?? {};
  if (!place || !birth) throw new TypeError("Не хватает места или даты рождения");
  const latitude = Number(place.lat);
  const longitude = Number(place.lon);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError("Выбери корректное место рождения");
  }

  const timeZone = tzLookup(latitude, longitude);
  const resolved = localBirthInstant(birth, timeZone);
  const date = resolved.instant;
  const ascLongitude = calculateAscendant(date, latitude, longitude);
  const asc = signPosition(ascLongitude);

  const planets = PLANETS.map(([key, name, body]) => {
    const position = signPosition(planetLongitude(body, date));
    return {
      key,
      name,
      sign: position.sign,
      degree: position.degree,
      longitude: position.longitude,
      retrograde: calculateRetrograde(body, date),
      house: ((position.signIndex - asc.signIndex + 12) % 12) + 1
    };
  });

  const houses = Array.from({ length: 12 }, (_, index) => {
    const signIndex = (asc.signIndex + index) % 12;
    return {
      number: index + 1,
      sign: SIGNS[signIndex],
      cuspLongitude: signIndex * 30
    };
  });

  return {
    calculation: {
      zodiac: "tropical",
      coordinates: "geocentric",
      houseSystem: "Whole Sign",
      ephemeris: "Astronomy Engine 2.1.19",
      timezone: timeZone,
      utc: date.toISOString(),
      localTime: resolved.local,
      utcOffset: resolved.offset,
      timeAccuracy: birth.approximate === true ? "approximate" : "exact"
    },
    place: {
      name: String(place.name ?? "Место рождения").slice(0, 160),
      latitude,
      longitude
    },
    ascendant: {
      sign: asc.sign,
      degree: asc.degree,
      longitude: asc.longitude
    },
    planets,
    houses,
    aspects: calculateAspects(planets)
  };
}



const SYNASTRY_ASPECTS = [
  ["соединение", "conjunction", 0, 8],
  ["секстиль", "sextile", 60, 4],
  ["квадрат", "square", 90, 6],
  ["трин", "trine", 120, 6],
  ["оппозиция", "opposition", 180, 8]
];

const SYNASTRY_THEMES = {
  sun: "самовыражение и жизненные ориентиры",
  moon: "эмоциональные потребности и чувство безопасности",
  mercury: "общение, мышление и взаимопонимание",
  venus: "симпатия, близость, ценности и удовольствие",
  mars: "инициатива, энергия, желания и границы",
  jupiter: "рост, оптимизм и общие горизонты",
  saturn: "ответственность, обязательства и устойчивость",
  uranus: "свобода, перемены и независимость",
  neptune: "мечты, идеалы и чувствительность",
  pluto: "интенсивность, контроль и глубокие перемены"
};

const SYNASTRY_ASPECT_MEANINGS = {
  "соединение": "Темы двух людей тесно переплетаются и заметно усиливают друг друга.",
  "секстиль": "Между темами может возникать естественная возможность для сотрудничества и поддержки.",
  "квадрат": "Различия могут создавать трение; ясные договорённости помогают превратить его в точку роста.",
  "трин": "В этой теме обычно легче найти общий язык и почувствовать взаимную поддержку.",
  "оппозиция": "Люди могут дополнять друг друга, но важно учитывать разные потребности и точки зрения."
};

function validateSynastryChart(chart, label) {
  if (!chart || !Array.isArray(chart.planets) || !chart.ascendant) {
    throw new TypeError("Передайте две натальные карты с планетами и Асцендентом");
  }
  const ascendant = Number(chart.ascendant.longitude);
  if (!Number.isFinite(ascendant) || ascendant < 0 || ascendant >= 360) {
    throw new RangeError("Некорректный Асцендент: " + label);
  }
  const expected = new Set(PLANETS.map(([key]) => key));
  const byKey = new Map();
  for (const planet of chart.planets) {
    if (!planet || !expected.has(planet.key) || byKey.has(planet.key) ||
        typeof planet.longitude !== "number" || !Number.isFinite(planet.longitude) ||
        planet.longitude < 0 || planet.longitude >= 360) {
      throw new RangeError("Проверь положения планет в карте: " + label);
    }
    byKey.set(planet.key, planet);
  }
  if (byKey.size !== PLANETS.length) {
    throw new RangeError("В каждой карте должны быть указаны все 10 планет");
  }
  return { ascendant, byKey, timeAccuracy: chart.calculation?.timeAccuracy === "approximate" ? "approximate" : "exact" };
}

/**
 * Compares two already calculated tropical Whole Sign natal charts.
 * No birth date, place, or coordinates are needed by this endpoint.
 */
export function calculateSynastry(input) {
  const first = validateSynastryChart(input?.first, "первого человека");
  const second = validateSynastryChart(input?.second, "второго человека");
  const aspects = [];

  for (const [firstKey, firstPlanet] of first.byKey) {
    for (const [secondKey, secondPlanet] of second.byKey) {
      const difference = Math.abs(signedAngle(firstPlanet.longitude - secondPlanet.longitude));
      for (const [aspect, aspectKey, exactAngle, baseOrb] of SYNASTRY_ASPECTS) {
        const orb = Math.abs(difference - exactAngle);
        const luminaryBonus = firstKey === "sun" || firstKey === "moon" ||
          secondKey === "sun" || secondKey === "moon" ? 2 : 0;
        if (orb > baseOrb + luminaryBonus) continue;
        const themes = [SYNASTRY_THEMES[firstKey], SYNASTRY_THEMES[secondKey]];
        const pair = [firstKey, secondKey];
        const category = pair.some((key) => key === "venus" || key === "mars") ? "притяжение" :
          pair.some((key) => key === "moon" || key === "sun") ? "эмоции и близость" :
          pair.includes("mercury") ? "общение" : "долгосрочная динамика";
        const libraryKey = firstKey + "_" + aspectKey + "_" + secondKey;
        const entry = synastryLibrary.events[libraryKey];
        aspects.push({
          firstPlanet: firstPlanet.name,
          firstKey,
          secondPlanet: secondPlanet.name,
          secondKey,
          aspect,
          aspectKey,
          exactAngle,
          orb: Number(orb.toFixed(2)),
          category,
          themes,
          meaning: entry?.meaning || SYNASTRY_ASPECT_MEANINGS[aspect],
          advice: entry?.advice || "",
          opportunity: entry?.opportunity || "",
          risk: entry?.risk || ""
        });
        break;
      }
    }
  }

  aspects.sort((a, b) => a.orb - b.orb ||
    PLANETS.findIndex(([key]) => key === a.firstKey) - PLANETS.findIndex(([key]) => key === b.firstKey) ||
    PLANETS.findIndex(([key]) => key === a.secondKey) - PLANETS.findIndex(([key]) => key === b.secondKey));

  const houseOverlays = [...second.byKey.values()].map((planet) => ({
    planet: planet.name,
    key: planet.key,
    inFirstHouse: ((Math.floor(planet.longitude / 30) - Math.floor(first.ascendant / 30) + 12) % 12) + 1
  })).concat([...first.byKey.values()].map((planet) => ({
    planet: planet.name,
    key: planet.key,
    inFirstHouse: ((Math.floor(planet.longitude / 30) - Math.floor(second.ascendant / 30) + 12) % 12) + 1
  })).map((item) => ({ ...item, direction: "first-in-second" })));

  return {
    calculation: {
      zodiac: "tropical",
      houseSystem: "Whole Sign",
      method: "cross-chart major aspects",
      firstTimeAccuracy: first.timeAccuracy,
      secondTimeAccuracy: second.timeAccuracy,
      houseOverlaysAvailable: first.timeAccuracy === "exact" && second.timeAccuracy === "exact"
    },
    summary: {
      aspectCount: aspects.length,
      supportive: aspects.filter((item) => item.aspect === "секстиль" || item.aspect === "трин").length,
      challenging: aspects.filter((item) => item.aspect === "квадрат" || item.aspect === "оппозиция").length,
      closeConnections: aspects.filter((item) => item.aspect === "соединение").length
    },
    aspects,
    houseOverlays: first.timeAccuracy === "exact" && second.timeAccuracy === "exact" ? houseOverlays : []
  };
}


const TRANSIT_ASPECTS = [
  ["соединение", 0, 3],
  ["секстиль", 60, 2],
  ["квадрат", 90, 3],
  ["трин", 120, 3],
  ["оппозиция", 180, 3]
];

/**
 * Compares the current sky with a previously calculated natal chart.
 * The caller sends only planetary longitudes and the natal Ascendant;
 * birth details and place are not needed for transit calculations.
 */
export function calculateTransits(input) {
  const natal = input?.natal;
  if (!natal || !Array.isArray(natal.planets) || !natal.ascendant) {
    throw new TypeError("Передайте натальную карту с планетами и Асцендентом");
  }

  const ascLongitude = Number(natal.ascendant.longitude);
  if (!Number.isFinite(ascLongitude) || ascLongitude < 0 || ascLongitude >= 360) {
    throw new RangeError("Некорректная долгота натального Асцендента");
  }

  const expectedKeys = new Set(PLANETS.map(([key]) => key));
  const natalByKey = new Map();
  for (const planet of natal.planets) {
    if (!planet || !expectedKeys.has(planet.key) || natalByKey.has(planet.key) ||
        typeof planet.longitude !== "number" || !Number.isFinite(planet.longitude) ||
        planet.longitude < 0 || planet.longitude >= 360) {
      throw new RangeError("Проверь положения планет в натальной карте");
    }
    natalByKey.set(planet.key, planet.longitude);
  }
  if (natalByKey.size !== PLANETS.length) {
    throw new RangeError("В натальной карте должны быть указаны все 10 планет");
  }

  const date = input.moment === undefined ? new Date() : new Date(input.moment);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("Некорректная дата расчёта транзитов");
  }

  const beforeDate = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  const afterDate = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const ascSignIndex = Math.floor(ascLongitude / 30);

  const transitPlanets = PLANETS.map(([key, name, body]) => {
    const position = signPosition(planetLongitude(body, date));
    return {
      key,
      name,
      sign: position.sign,
      degree: position.degree,
      longitude: position.longitude,
      retrograde: calculateRetrograde(body, date),
      house: ((position.signIndex - ascSignIndex + 12) % 12) + 1
    };
  });

  const beforeLongitudes = new Map(PLANETS.map(([key, , body]) =>
    [key, planetLongitude(body, beforeDate)]
  ));
  const afterLongitudes = new Map(PLANETS.map(([key, , body]) =>
    [key, planetLongitude(body, afterDate)]
  ));

  const aspects = [];
  for (const transit of transitPlanets) {
    const natalLongitude = natalByKey.get(transit.key);
    for (const [natalKey, natalValue] of natalByKey) {
      const natalName = PLANETS.find(([key]) => key === natalKey)[1];
      const currentDifference = Math.abs(signedAngle(transit.longitude - natalValue));
      for (const [aspect, exactAngle, maxOrb] of TRANSIT_ASPECTS) {
        const orb = Math.abs(currentDifference - exactAngle);
        if (orb > maxOrb) continue;

        const beforeDifference = Math.abs(signedAngle(beforeLongitudes.get(transit.key) - natalValue));
        const afterDifference = Math.abs(signedAngle(afterLongitudes.get(transit.key) - natalValue));
        const beforeOrb = Math.abs(beforeDifference - exactAngle);
        const afterOrb = Math.abs(afterDifference - exactAngle);
        const phase = orb <= 0.05 ? "точный" :
          afterOrb < beforeOrb ? "сходящийся" :
          afterOrb > beforeOrb ? "расходящийся" : "почти неподвижный";

        aspects.push({
          transitPlanet: transit.name,
          transitKey: transit.key,
          natalPlanet: natalName,
          natalKey,
          aspect,
          exactAngle,
          orb: Number(orb.toFixed(3)),
          phase,
          transitRetrograde: transit.retrograde,
          natalHouse: transit.house
        });
        break;
      }
    }
  }

  aspects.sort((a, b) => a.orb - b.orb ||
    PLANETS.findIndex(([key]) => key === a.transitKey) -
    PLANETS.findIndex(([key]) => key === b.transitKey));

  return {
    calculation: {
      moment: date.toISOString(),
      zodiac: "tropical",
      coordinates: "geocentric",
      houseSystem: "natal Whole Sign"
    },
    transitPlanets,
    aspects
  };
}



const PLANET_THEMES = {
  sun: "самоопределение, жизненная энергия и личные цели",
  moon: "эмоциональные потребности, привычки и чувство безопасности",
  mercury: "мышление, разговоры, обучение и решения",
  venus: "отношения, симпатии, ценности и удовольствие",
  mars: "инициатива, смелость, желания и личные границы",
  jupiter: "рост, возможности, вера в себя и расширение горизонтов",
  saturn: "ответственность, дисциплина, сроки и долгосрочные решения",
  uranus: "свобода, обновление, неожиданные повороты и независимость",
  neptune: "воображение, идеалы, вдохновение и тонкая чувствительность",
  pluto: "глубокие перемены, контроль, интенсивность и освобождение от старого"
};

const HOUSE_THEMES = {
  1: "самопрезентация, личные решения и то, как ты начинаешь новое",
  2: "деньги, личные ресурсы, устойчивость и самоценность",
  3: "общение, документы, обучение, поездки и ближайшее окружение",
  4: "дом, семья, личное пространство и внутренние опоры",
  5: "творчество, романтика, дети, увлечения и удовольствие",
  6: "работа, повседневные обязанности, здоровье привычек и режим",
  7: "партнёрства, договорённости, клиенты и открытые отношения",
  8: "общие финансы, обязательства, доверие и глубокая близость",
  9: "образование, путешествия, мировоззрение и поиск смысла",
  10: "карьера, репутация, статус и долгосрочные цели",
  11: "друзья, сообщества, аудитория и планы на будущее",
  12: "отдых, уединение, завершение циклов и внутренние процессы"
};

const ASPECT_TONES = {
  "соединение": "две темы тесно переплетаются и усиливают друг друга; результат зависит от того, как ты ими распорядёшься",
  "секстиль": "возникает шанс договориться или сделать полезный шаг, но возможность важно поддержать собственным действием",
  "квадрат": "две потребности могут вступать в противоречие; напряжение лучше превратить в конкретную задачу, а не в импульсивную реакцию",
  "трин": "между темами легче найти естественный контакт; важно не принять удобное течение за повод ничего не предпринимать",
  "оппозиция": "ситуация просит увидеть вторую сторону вопроса и найти баланс между собственными желаниями и внешними обстоятельствами"
};

// Curated, explicit editorial rules. No generic caution is invented when a combination has no reviewed rule.
const MERCURY_EDITORIAL_LAYERS = {
  mercury: {
    keywords: ["речь", "разговоры", "переговоры", "документы", "сообщения", "вопросы", "поездки", "обучение", "договорённости", "ясность"],
    verbs: ["сказать", "уточнить", "спросить", "обсудить", "сформулировать", "проверить", "перечитать", "назвать"],
    toneByElement: {
      fire: "говори прямо и быстро, не размазывай",
      earth: "проверь формулировку, назови конкретику",
      air: "задай вопрос, уточни смысл",
      water: "сформулируй то, что чувствуешь, словами"
    }
  },
  houses: {
    1: { theme: "самопредъявление и первое впечатление", actions: ["сформулируй, что хочешь сказать о себе", "проверь, как звучит твоя позиция со стороны"] },
    2: { theme: "личные деньги и ресурсы", actions: ["сверь суммы и сроки", "назови цену, которую считаешь справедливой"] },
    3: { theme: "близкое окружение, переписка и короткие поездки", actions: ["уточни детали в переписке", "задай прямой вопрос тому, кто рядом"] },
    4: { theme: "дом и семья", actions: ["обсуди домашние обязанности", "назови вслух, что тебе нужно от близких"] },
    5: { theme: "творчество, романтика и самовыражение", actions: ["покажи черновик", "скажи о симпатии прямо"] },
    6: { theme: "работа, рутина и здоровье", actions: ["уточни задачу до того, как начнёшь", "пересмотри список дел"] },
    7: { theme: "партнёрство и отношения один на один", actions: ["определи, о чём именно хочешь договориться", "обозначь позицию, оставив место для ответа"] },
    8: { theme: "общие деньги и глубокие обязательства", actions: ["сверь общие платежи", "назови условия, которые важны именно тебе"] },
    9: { theme: "поездки, обучение и мировоззрение", actions: ["проверь маршрут и документы", "перечитай условия до подтверждения"] },
    10: { theme: "карьера и общественная роль", actions: ["подготовь результат для показа", "сформулируй, чего хочешь от работы"] },
    11: { theme: "друзья, планы и единомышленники", actions: ["предложи конкретный следующий шаг", "уточни, кто на что рассчитывает"] },
    12: { theme: "отдых, завершение и скрытые темы", actions: ["разбери то, что давно висит", "оставь время на восстановление"] }
  },
  aspects: {
    "соединение": { valence: "opportunity", dynamic: "слияние двух функций", risk: "потерять дистанцию и не заметить, где заканчиваешься ты" },
    "трин": { valence: "opportunity", dynamic: "лёгкий поток, всё идёт само", risk: "расслабиться и не использовать момент" },
    "секстиль": { valence: "opportunity", dynamic: "открытая возможность, шанс", risk: "не заметить шанс, потому что он не громкий" },
    "квадрат": { valence: "caution", dynamic: "трение, требующее действия", risk: "поспешность или лишний конфликт" },
    "оппозиция": { valence: "mixed", dynamic: "два полюса тянут в разные стороны", risk: "перекос в одну сторону вместо баланса" }
  },
  planets: {
    sun: { flavor: "проявиться и быть замеченным", risk: "свести разговор к своей точке зрения" },
    moon: { flavor: "эмоции и потребность в безопасности", risk: "принять эмоцию за факт" },
    venus: { flavor: "контакт, приятные слова и гармония", risk: "желание сохранить приятную атмосферу подтолкнёт к недосказанности" },
    mars: { flavor: "напор, инициатива и прямота", risk: "сказать резче, чем хотел" },
    jupiter: { flavor: "расширение, оптимизм и масштаб", risk: "пообещать больше, чем реально успеешь" },
    saturn: { flavor: "структура, границы и ответственность", risk: "уйти в формальность и потерять живой смысл" },
    uranus: { flavor: "неожиданность, свобода и новизна", risk: "сказать неожиданное, что не успел обдумать" },
    neptune: { flavor: "воображение, размытость и вдохновение", risk: "туман в деталях — кажется яснее, чем есть" },
    pluto: { flavor: "глубина, власть и трансформация", risk: "давить на собеседника сильнее, чем осознаёшь" }
  }
};

// Mercury editorial copy is composed from three reviewed layers: house (where), natal planet (how), aspect (tone).
function getPairEditorial(event) {
  if (event.transitKey !== "mercury") return { opportunity: null, risk: null, advice: null };
  const house = MERCURY_EDITORIAL_LAYERS.houses[event.natalHouse];
  const aspect = MERCURY_EDITORIAL_LAYERS.aspects[event.aspect];
  const planet = MERCURY_EDITORIAL_LAYERS.planets[event.natalKey];
  if (!house || !aspect || !planet) return { opportunity: null, risk: null, advice: null, valence: null };
  const risk = planet.risk || aspect.risk;
  const opportunity = aspect.valence === "caution"
    ? "В сфере «" + house.theme + "» разговор о том, что для тебя важно, потребует точности: трение можно превратить в конкретную задачу."
    : aspect.valence === "mixed"
      ? "В сфере «" + house.theme + "» придётся учитывать две стороны вопроса: ясный разговор поможет найти более устойчивый баланс."
      : "В сфере «" + house.theme + "» разговоры о том, что связано с темой «" + planet.flavor + "», могут пройти легче и помочь сдвинуть дело.";
  return {
    opportunity,
    risk,
    advice: house.actions[0] + "; " + house.actions[1] + ".",
    valence: aspect.valence,
    dynamic: aspect.dynamic,
    houseTheme: house.theme,
    planetFlavor: planet.flavor
  };
}

export function interpretForecastEvent(event) {
  const transitTheme = PLANET_THEMES[event.transitKey] || "текущие обстоятельства";
  const natalTheme = PLANET_THEMES[event.natalKey] || "твои личные установки";
  const houseTheme = HOUSE_THEMES[event.natalHouse] || "важная сфера жизни";
  const tone = ASPECT_TONES[event.aspect] || "две темы взаимодействуют и требуют внимания";
  const phaseText = event.phase === "сходящийся"
    ? "Аспект усиливается: тема может постепенно становиться заметнее."
    : event.phase === "расходящийся"
      ? "Аспект уже ослабевает: полезно осмыслить происходящее и закрепить выводы."
      : event.phase === "точный"
        ? "Аспект близок к точному: его символическая тема сейчас выражена ярче."
        : "Изменения идут медленно; лучше оценивать ситуацию в более широком контексте.";
  const retrogradeText = event.transitRetrograde
    ? " Ретроградное движение добавляет мотив пересмотра, возврата к незавершённому или корректировки прежнего подхода."
    : "";
  const editorial = getPairEditorial(event);
  const advice = editorial.advice || (event.aspect === "квадрат" || event.aspect === "оппозиция"
    ? "Практический ориентир: отдели факты от ожиданий, обозначь границы и выбери один посильный следующий шаг."
    : event.aspect === "секстиль" || event.aspect === "трин"
      ? "Практический ориентир: используй благоприятный момент осознанно — инициатива поможет превратить потенциал в результат."
      : "Практический ориентир: не торопись с выводами; соедини обе темы и проверь, какое решение поддерживает твои долгосрочные цели.");
  return {
    title: event.transitPlanet + " затрагивает тему «" + event.natalPlanet + "»",
    meaning: editorial.houseTheme
      ? "В центре внимания — " + editorial.houseTheme + ". Меркурий затрагивает тему «" +
        editorial.planetFlavor + "»; аспект описывает " + editorial.dynamic + "."
      : event.transitPlanet + " символически активирует " + natalTheme + ". Связь с темой " +
        transitTheme + " проявляется через " + tone + ". В твоей карте это относится к сфере: " + houseTheme + ".",
    phase: phaseText + retrogradeText,
    advice,
    opportunity: editorial.opportunity,
    risk: editorial.risk,
    editorialValence: editorial.valence ?? null
  };
}

export function buildForecastNarrative(events, periodLabel) {
  if (!events.length) {
    return {
      headline: "Период для спокойной настройки",
      overview: "В контрольных точках не обнаружено значимых аспектов к планетам твоей карты. Это не означает, что ничего не происходит: расчёт отражает только выбранные астрологические показатели.",
      focus: "Полезно опираться на реальные обстоятельства, привычный ритм и собственные приоритеты.",
      advice: "Не ищи обязательный знак или событие — используй период, чтобы привести планы в соответствие с текущими задачами."
    };
  }
  const top = events.slice(0, 3);
  const lead = top[0];
  const uniqueMeanings = [...new Map(top
    .map((event) => String(event?.interpretation?.meaning || "").trim())
    .filter(Boolean)
    .map((meaning) => [meaning.toLocaleLowerCase("ru-RU"), meaning])).values()];
  const overview = uniqueMeanings[0] ||
    `Главная тема периода связана с ${lead.transitPlanet} и ${lead.natalPlanet}.`;
  const focus = uniqueMeanings.slice(1).join(" ");
  const advice = lead.interpretation?.advice || "Не торопись с выводами и оцени ситуацию до того, как действовать.";
  return {
    headline: lead.transitPlanet + " задаёт главный акцент периода",
    overview,
    focus,
    advice
  };
}

const FORECAST_PERIODS = {
  day: { days: 1, stepHours: 6, label: "день" },
  week: { days: 7, stepHours: 12, label: "неделю" },
  month: { days: 30, stepHours: 24, label: "месяц" }
};

/**
 * Samples personal transits across a bounded forecast window.
 * Events are observational windows between samples, not claimed exact aspect times.
 */
export function calculatePersonalForecast(input) {
  const period = FORECAST_PERIODS[input?.period];
  if (!period) throw new RangeError("Выбери период: day, week или month");
  if (!input?.natal) throw new TypeError("Не передана натальная карта");

  const start = input.moment === undefined ? new Date() : new Date(input.moment);
  if (Number.isNaN(start.getTime())) throw new RangeError("Некорректная дата прогноза");

  const stepMs = period.stepHours * 60 * 60 * 1000;
  const sampleCount = Math.ceil(period.days * 24 / period.stepHours);
  const eventMap = new Map();
  const snapshots = [];

  for (let index = 0; index < sampleCount; index += 1) {
    const moment = new Date(start.getTime() + index * stepMs);
    const transit = calculateTransits({ natal: input.natal, moment });
    snapshots.push({
      moment: moment.toISOString(),
      activeAspects: transit.aspects.length,
      moonSign: transit.transitPlanets.find((planet) => planet.key === "moon")?.sign ?? null
    });

    for (const aspect of transit.aspects) {
      const key = [aspect.transitKey, aspect.natalKey, aspect.aspect].join(":");
      const existing = eventMap.get(key);
      if (!existing) {
        eventMap.set(key, {
          transitPlanet: aspect.transitPlanet,
          transitKey: aspect.transitKey,
          natalPlanet: aspect.natalPlanet,
          natalKey: aspect.natalKey,
          aspect: aspect.aspect,
          natalHouse: input.natal.planets.find((planet) => planet.key === aspect.natalKey)?.house ?? null,
          firstSeen: moment.toISOString(),
          lastSeen: moment.toISOString(),
          closestAt: moment.toISOString(),
          closestOrb: aspect.orb,
          sampleCount: 1,
          phase: aspect.phase,
          transitRetrograde: aspect.transitRetrograde
        });
      } else {
        existing.lastSeen = moment.toISOString();
        existing.sampleCount += 1;
        if (aspect.orb < existing.closestOrb) {
          existing.closestOrb = aspect.orb;
          existing.closestAt = moment.toISOString();
          existing.phase = aspect.phase;
        }
        existing.transitRetrograde = aspect.transitRetrograde;
      }
    }
  }

  const events = [...eventMap.values()].map((event) => {
    event.interpretation = getPersonalForecast(input.natal, {
      aspects: [{
        transitKey: event.transitKey,
        natalKey: event.natalKey,
        aspect: event.aspect
      }]
    });
    const transitWeight = ["sun", "moon", "mercury", "venus", "mars"].includes(event.transitKey) ? 1.45 :
      ["jupiter", "saturn"].includes(event.transitKey) ? 1.15 : 0.9;
    const natalWeight = ["sun", "moon", "mercury", "venus", "mars"].includes(event.natalKey) ? 1.2 : 1;
    const orbWeight = Math.max(0.35, 1 - event.closestOrb / 3);
    const durationWeight = 1 + Math.min(event.sampleCount, 8) * 0.06;
    event.priorityScore = Number((transitWeight * natalWeight * orbWeight * durationWeight).toFixed(3));
    event.priority = event.priorityScore >= 1.35 ? "главная тема" :
      event.priorityScore >= 0.8 ? "заметная тема" : "дополнительный фон";
    return event;
  }).sort((a, b) =>
    b.priorityScore - a.priorityScore || a.closestOrb - b.closestOrb
  );
  const narrative = buildForecastNarrative(events, period.label);

  return {
    calculation: {
      start: start.toISOString(),
      end: new Date(start.getTime() + (period.days * 24 - period.stepHours) * 60 * 60 * 1000).toISOString(),
      period: input.period,
      label: period.label,
      sampleStepHours: period.stepHours,
      sampleCount,
      method: "Транзиты рассчитаны в равномерных временных срезах; даты событий показывают окно наблюдения, а не точное время аспекта."
    },
    snapshots,
    narrative,
    events
  };
}


const ANALYTICS_EVENT_NAMES = new Set([
  "page_view", "tab_opened", "horoscope_sign_selected", "horoscope_period_selected",
  "natal_entry_cta_clicked", "natal_city_search_started", "natal_city_search_succeeded",
  "natal_city_search_failed", "natal_city_selected",
  "natal_calculation_started", "natal_calculation_succeeded", "natal_calculation_failed",
  "personal_forecast_succeeded", "personal_forecast_failed",
  "personal_transits_succeeded", "personal_transits_failed",
  "natal_chart_saved", "share_link_created", "shared_chart_viewed", "shared_chart_cta_clicked"
]);
const ANALYTICS_PAGE_NAMES = new Set(["horoscope", "natal", "shared", "about", "spheres", "transits", "history", "compatibility", "dictionary", "profile"]);
const ANALYTICS_SOURCE_NAMES = new Set([
  "direct", "youtube", "tiktok", "instagram", "pinterest", "telegram", "vk", "dzen", "search", "other"
]);

export function recordAnalyticsEvent(input, env) {
  const source = input?.source ?? "direct";
  if (!input || !ANALYTICS_EVENT_NAMES.has(input.event) ||
      !ANALYTICS_PAGE_NAMES.has(input.page) ||
      !ANALYTICS_SOURCE_NAMES.has(source) ||
      typeof input.sessionId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.sessionId)) {
    throw new TypeError("Некорректное событие аналитики");
  }
  if (!env.ASTRO_EVENTS || typeof env.ASTRO_EVENTS.writeDataPoint !== "function") {
    throw new Error("Аналитика не настроена");
  }
  // Store only allowlisted event/page labels and an ephemeral random session key.
  // Never accept or persist arbitrary client properties or birth/chart data.
  env.ASTRO_EVENTS.writeDataPoint({
    blobs: [input.event, input.page, source],
    doubles: [1],
    indexes: [input.sessionId]
  });
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = String(env.ALLOWED_ORIGINS ?? "https://deemka1.github.io")
    .split(",").map((item) => item.trim()).filter(Boolean);
  if (origin && !allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin || allowed[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Astro-AI-Preview",
    "Vary": "Origin"
  };
}

async function geocode(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "5");
  url.searchParams.set("accept-language", "ru,en");

  const response = await fetch(url, {
    headers: { "User-Agent": "ASTRO-Horoscope/1.0 (https://deemka1.github.io/horoscope-app/)" }
  });
  if (!response.ok) throw new Error("Сервис поиска города временно недоступен");
  const results = await response.json();
  return results.map((item) => ({
    name: item.display_name,
    lat: Number(item.lat),
    lon: Number(item.lon),
    type: item.type,
    category: item.category
  }));
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env);
    if (!headers) return json({ error: "Origin is not allowed" }, 403, {});
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    try {
      // Read-only deployment preflight. Forecast interpretation is library-backed; no AI binding is used.
      if (request.method === "GET" && url.pathname.endsWith("/health")) {
        return json({
          status: "ok",
          aiGenerator: {
            enabled: false,
            mode: "deterministic-library",
            safetyRevision: "deterministic-library-v1",
            quotaExhaustionStopsFallback: true
          }
        }, 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/analytics")) {
        const contentLength = Number(request.headers.get("Content-Length") || 0);
        if (contentLength > 1024) return json({ error: "Событие слишком большое" }, 413, headers);
        const input = await request.json();
        recordAnalyticsEvent(input, env);
        return new Response(null, { status: 204, headers });
      }

      if (request.method === "GET" && url.pathname.endsWith("/geocode")) {
        const query = (url.searchParams.get("q") ?? "").trim();
        if (query.length < 2 || query.length > 120) {
          return json({ error: "Введи название города" }, 400, headers);
        }
        const places = await geocode(query);
        return json({ places }, 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/forecast/public-ai-preview")) {
        const contentLength = Number(request.headers.get("Content-Length") || 0);
        if (contentLength > 20000) return json({ error: "Пакет фактов слишком большой" }, 413, headers);
        const configuredToken = env.AI_PREVIEW_TOKEN;
        const suppliedToken = request.headers.get("X-Astro-AI-Preview");
        if (typeof configuredToken !== "string" || configuredToken.length < 24) {
          return json({ error: "AI preview не настроен: добавьте секрет AI_PREVIEW_TOKEN" }, 503, headers);
        }
        if (suppliedToken !== configuredToken) {
          return json({ error: "Доступ к AI preview запрещён" }, 401, headers);
        }
        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).length > 20000) {
          return json({ error: "Пакет фактов слишком большой" }, 413, headers);
        }
        const input = JSON.parse(rawBody);
        const snapshot = input?.snapshot;
        if (input?.confirmLiveAI !== true || snapshot?.period !== "this_week" ||
            !Array.isArray(snapshot?.items) || snapshot.items.length !== 1 ||
            snapshot.items[0]?.sign !== "aries") {
          return json({ error: "Разрешён только явно подтверждённый пилот: недельный прогноз Овна, один знак." }, 400, headers);
        }
        if (snapshot.schemaVersion !== 1 || snapshot.status !== "ready_for_generation" ||
            snapshot.cadence !== "weekly" || typeof snapshot.periodRange !== "string" ||
            !snapshot.periodRange.trim() || !snapshot.items[0]?.facts ||
            typeof snapshot.items[0].facts !== "object" ||
            !Array.isArray(snapshot.items[0].facts.key_aspects) ||
            !Object.hasOwn(snapshot.items[0].facts, "key_event") ||
            typeof snapshot.items[0].facts.date_ref !== "string" ||
            !snapshot.items[0].facts.date_ref.trim()) {
          return json({ error: "Некорректный snapshot: нужны расчётные факты недельного прогноза" }, 400, headers);
        }
        const item = snapshot.items[0];
        const event = item.facts.key_event || item.facts.key_aspects[0] || {};
        const interpretation = getDeterministicForecast(event);
        const candidate = {
          schemaVersion: 1,
          status: "needs_editorial_review",
          generatedAt: new Date().toISOString(),
          period: snapshot.period,
          cadence: snapshot.cadence,
          periodRange: snapshot.periodRange,
          source: snapshot.source,
          model: "deterministic-library",
          itemCount: 1,
          items: [{
            sign: item.sign,
            period: snapshot.period,
            date_ref: item.facts.date_ref,
            facts: item.facts,
            copy: {
              focus: interpretation.meaning,
              do: interpretation.advice,
              avoid: interpretation.risk
            },
            editorialStatus: "pending"
          }],
          publication: { approved: false, approvedAt: null, published: false }
        };
        return json({ candidate }, 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/forecast/ai")) {
        const contentLength = Number(request.headers.get("Content-Length") || 0);
        if (contentLength > 16000) return json({ error: "Пакет расчётов слишком большой" }, 413, headers);
        const configuredToken = env.AI_PREVIEW_TOKEN;
        const suppliedToken = request.headers.get("X-Astro-AI-Preview");
        if (typeof configuredToken !== "string" || configuredToken.length < 24) {
          return json({ error: "AI preview не настроен: добавьте секрет AI_PREVIEW_TOKEN" }, 503, headers);
        }
        if (suppliedToken !== configuredToken) {
          return json({ error: "Доступ к AI preview запрещён" }, 401, headers);
        }
        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).length > 16000) {
          return json({ error: "Пакет расчётов слишком большой" }, 413, headers);
        }
        const forecast = JSON.parse(rawBody);
        const events = Array.isArray(forecast?.events) ? forecast.events : [];
        const leadEvent = events.slice().sort((a, b) =>
          Number(b?.priorityScore || 0) - Number(a?.priorityScore || 0)
        )[0] || forecast;
        const interpretation = getDeterministicForecast(leadEvent);
        const aiInterpretation = {
          forecast: interpretation.meaning,
          recommendation: interpretation.advice,
          caution: interpretation.risk,
          why: interpretation.opportunity,
          source: "deterministic-library",
          sourceEventCount: events.length
        };
        return json({ aiInterpretation }, 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/forecast")) {
        const input = await request.json();
        return json(calculatePersonalForecast(input), 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/compatibility")) {
        const input = await request.json();
        return json(calculateSynastry(input), 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/transits")) {
        const input = await request.json();
        return json(calculateTransits(input), 200, headers);
      }

      if (request.method === "POST" && url.pathname.endsWith("/calculate")) {
        const input = await request.json();
        return json(calculateNatalChart(input), 200, headers);
      }

      return json({ error: "Not found" }, 404, headers);
    } catch (error) {
      const status = error instanceof RangeError || error instanceof TypeError ? 400 : 422;
      return json({ error: error.message || "Не удалось выполнить расчёт" }, status, headers);
    }
  }
};
