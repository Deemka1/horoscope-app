import * as Astronomy from "astronomy-engine";
import tzLookup from "tz-lookup";
import { Temporal } from "@js-temporal/polyfill";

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
    throw new RangeError("Асцендент не определяется для выбранной широты и даты: эклиптика не пересекает горизонт. Для полярных широт попробуйте другое время или место рождения.");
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
    throw new RangeError("Проверьте дату и время рождения");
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

function calculateAspects(planets) {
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
    throw new RangeError("Выберите корректное место рождения");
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
    "Access-Control-Allow-Headers": "Content-Type",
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
      if (request.method === "GET" && url.pathname.endsWith("/geocode")) {
        const query = (url.searchParams.get("q") ?? "").trim();
        if (query.length < 2 || query.length > 120) {
          return json({ error: "Введите название города" }, 400, headers);
        }
        const places = await geocode(query);
        return json({ places }, 200, headers);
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
