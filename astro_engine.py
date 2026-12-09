"""Astronomical transit calculations, isolated from editorial forecast copy."""

import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from kerykeion import AstrologicalSubjectFactory

from astro_interpretations import ASPECT_INTERPRETATIONS, PLANET_THEMES, describe_planet_theme, format_house_topics

SIGN_MAP = {
    'Ari': 'Aries', 'Tau': 'Taurus', 'Gem': 'Gemini', 'Can': 'Cancer',
    'Leo': 'Leo', 'Vir': 'Virgo', 'Lib': 'Libra', 'Sco': 'Scorpio',
    'Sag': 'Sagittarius', 'Cap': 'Capricorn', 'Aqu': 'Aquarius', 'Pis': 'Pisces'
}

SIGN_RU = {
    'Aries': 'Овен', 'Taurus': 'Телец', 'Gemini': 'Близнецы', 'Cancer': 'Рак',
    'Leo': 'Лев', 'Virgo': 'Дева', 'Libra': 'Весы', 'Scorpio': 'Скорпион',
    'Sagittarius': 'Стрелец', 'Capricorn': 'Козерог', 'Aquarius': 'Водолей', 'Pisces': 'Рыбы'
}


def normalize_sign(short_sign):
    return SIGN_MAP.get(short_sign, short_sign)

MOSCOW_TZ = ZoneInfo("Europe/Moscow")
MOSCOW_LOCATION = {"lng": 37.6173, "lat": 55.7558, "tz_str": "Europe/Moscow"}
RUN_AT = datetime.now(MOSCOW_TZ)


PLANET_CONFIG = (
    ("sun", "Солнце"),
    ("moon", "Луна"),
    ("mercury", "Меркурий"),
    ("venus", "Венера"),
    ("mars", "Марс"),
    ("jupiter", "Юпитер"),
    ("saturn", "Сатурн"),
    ("uranus", "Уран"),
    ("neptune", "Нептун"),
    ("pluto", "Плутон"),
)

SIGN_ORDER = (
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"
)

SIGN_HOUSE_TOPICS = (
    "личность и инициативы",
    "деньги и личные ресурсы",
    "общение и обучение",
    "дом и семья",
    "творчество и романтика",
    "работа и повседневные привычки",
    "партнёрства и договорённости",
    "общие ресурсы и глубокие перемены",
    "путешествия и мировоззрение",
    "карьера и общественная роль",
    "друзья и долгосрочные планы",
    "отдых и завершение дел",
)

MAJOR_ASPECTS = (
    ("соединение", 0, 8.0),
    ("секстиль", 60, 4.0),
    ("квадрат", 90, 6.0),
    ("трин", 120, 6.0),
    ("оппозиция", 180, 8.0),
)


def calculate_major_aspects(planet_positions):
    """Find major geocentric aspects using absolute ecliptic longitudes."""
    aspects = []
    for index, first in enumerate(planet_positions):
        for second in planet_positions[index + 1:]:
            raw_difference = abs(first["longitude"] - second["longitude"]) % 360
            difference = min(raw_difference, 360 - raw_difference)
            for aspect_name, exact_angle, max_orb in MAJOR_ASPECTS:
                orb = abs(difference - exact_angle)
                # The luminaries receive a wider orb; keep the rule explicit and consistent.
                allowed_orb = max_orb + (
                    2.0 if first["key"] in ("sun", "moon") or second["key"] in ("sun", "moon") else 0.0
                )
                if orb <= allowed_orb:
                    aspects.append({
                        "planet1": first["name"],
                        "planet2": second["name"],
                        "aspect": aspect_name,
                        "angle": exact_angle,
                        "orb": round(orb, 2),
                    })
                    break
    return sorted(aspects, key=lambda item: (item["orb"], item["planet1"], item["planet2"]))


def get_astro_data(target_date):
    """Calculate tropical geocentric planetary positions for noon in Moscow."""
    subject = AstrologicalSubjectFactory.from_birth_data(
        name="ASTRO transits",
        year=target_date.year, month=target_date.month, day=target_date.day,
        hour=12, minute=0,
        **MOSCOW_LOCATION, online=False
    )

    planet_positions = []
    for attribute, display_name in PLANET_CONFIG:
        point = getattr(subject, attribute)
        planet_positions.append({
            "key": attribute,
            "name": display_name,
            "sign": normalize_sign(point.sign),
            "degree": round(point.position, 2),
            "longitude": float(point.abs_pos),
            "retrograde": bool(point.retrograde) if point.retrograde is not None else False,
        })

    sun_sign = normalize_sign(subject.sun.sign)
    return {
        "sun_sign": sun_sign,
        "moon_sign": normalize_sign(subject.moon.sign),
        "moon_position": subject.moon.position,
        "mercury_sign": normalize_sign(subject.mercury.sign),
        "mercury_retrograde": subject.mercury.retrograde,
        "venus_sign": normalize_sign(subject.venus.sign),
        "mars_sign": normalize_sign(subject.mars.sign),
        "planet_positions": planet_positions,
        "major_aspects": calculate_major_aspects(planet_positions),
        "date_str": target_date.strftime('%d.%m.%Y')
    }



ASTRO_CACHE = {}


def get_cached_astro_data(target_date):
    """Calculate each Moscow-noon ephemeris snapshot only once per generation."""
    if target_date not in ASTRO_CACHE:
        ASTRO_CACHE[target_date] = get_astro_data(target_date)
    return ASTRO_CACHE[target_date]


def get_period_sample_dates(period_start, period_end, period_name, today):
    """Daily samples for week/month forecasts; only future/current dates for active periods."""
    if period_name in ("this_week", "this_month"):
        sample_start = max(period_start, today)
        return [
            sample_start + timedelta(days=offset)
            for offset in range((period_end - sample_start).days + 1)
        ]
    if period_name in ("next_week", "next_month"):
        return [
            period_start + timedelta(days=offset)
            for offset in range((period_end - period_start).days + 1)
        ]
    return [period_start]



ASTRO_MOMENT_CACHE = {}


def get_astro_data_at(moment):
    """Return planetary longitudes for a Moscow-local moment, cached to the minute."""
    local_moment = moment.astimezone(MOSCOW_TZ).replace(second=0, microsecond=0)
    cache_key = local_moment.isoformat()
    if cache_key not in ASTRO_MOMENT_CACHE:
        subject = AstrologicalSubjectFactory.from_birth_data(
            name="ASTRO exact transit",
            year=local_moment.year, month=local_moment.month, day=local_moment.day,
            hour=local_moment.hour, minute=local_moment.minute, seconds=0,
            **MOSCOW_LOCATION, online=False
        )
        ASTRO_MOMENT_CACHE[cache_key] = {
            key: {
                "key": key, "name": display_name,
                "sign": normalize_sign(getattr(subject, key).sign),
                "longitude": float(getattr(subject, key).abs_pos) % 360.0,
                "retrograde": bool(getattr(subject, key).retrograde)
                    if getattr(subject, key).retrograde is not None else False,
            }
            for key, display_name in PLANET_CONFIG
        }
    return ASTRO_MOMENT_CACHE[cache_key]


def _find_station_events(moments, samples, positions_at):
    """Refine retrograde/direct state changes between ephemeris samples to minute precision."""
    if len(moments) != len(samples) or len(moments) < 2:
        raise ValueError("Station detection requires matching samples across at least two moments")

    events = []
    for index in range(len(moments) - 1):
        left, right = moments[index], moments[index + 1]
        first_sample, second_sample = samples[index], samples[index + 1]
        for planet_key, current in first_sample.items():
            following = second_sample[planet_key]
            if current["retrograde"] == following["retrograde"]:
                continue

            low, high = left, right
            initial_state = current["retrograde"]
            while (high - low).total_seconds() > 60:
                middle = low + (high - low) / 2
                middle_state = positions_at(middle)[planet_key]["retrograde"]
                if middle_state == initial_state:
                    low = middle
                else:
                    high = middle

            midpoint = low + (high - low) / 2
            exact_at = midpoint.replace(second=0, microsecond=0)
            if midpoint.second >= 30:
                exact_at += timedelta(minutes=1)
            events.append({
                "planet_key": planet_key,
                "planet": current["name"],
                "station": "retrograde" if following["retrograde"] else "direct",
                "exact_at": exact_at.strftime("%d.%m.%Y %H:%M"),
                "_sort_at": exact_at,
            })

    events.sort(key=lambda item: (item["_sort_at"], item["planet_key"]))
    for event in events:
        event.pop("_sort_at", None)
    return events


EXACT_ASPECT_TARGETS = (
    ("соединение", (0.0,)),
    ("секстиль", (60.0, 300.0)),
    ("квадрат", (90.0, 270.0)),
    ("трин", (120.0, 240.0)),
    ("оппозиция", (180.0,)),
)
EXACT_EVENT_CACHE = {}


def signed_angle_error(longitude, target):
    return (longitude - target + 180.0) % 360.0 - 180.0


def find_exact_transit_events(period_start, period_end):
    """Scan six-hour brackets and refine exact aspects/ingresses to minute precision."""
    cache_key = (period_start.isoformat(), period_end.isoformat())
    if cache_key in EXACT_EVENT_CACHE:
        return EXACT_EVENT_CACHE[cache_key]

    start = datetime.combine(period_start, datetime.min.time(), tzinfo=MOSCOW_TZ)
    end = datetime.combine(period_end + timedelta(days=1), datetime.min.time(), tzinfo=MOSCOW_TZ)
    moments = []
    cursor = start
    while cursor < end:
        moments.append(cursor)
        cursor += timedelta(hours=6)
    moments.append(end)
    samples = [get_astro_data_at(moment) for moment in moments]
    station_events = _find_station_events(moments, samples, get_astro_data_at)

    aspect_events, ingress_events = [], []
    last_aspect_at = {}

    def relative_error(moment, first_key, second_key, target):
        positions = get_astro_data_at(moment)
        relative = (positions[second_key]["longitude"] - positions[first_key]["longitude"]) % 360.0
        return signed_angle_error(relative, target)

    def refine_aspect(left, right, first_key, second_key, target, left_error):
        low, high, low_error = left, right, left_error
        while (high - low).total_seconds() > 60:
            middle = low + (high - low) / 2
            middle_error = relative_error(middle, first_key, second_key, target)
            if low_error == 0 or low_error * middle_error <= 0:
                high = middle
            else:
                low, low_error = middle, middle_error
        return (low + (high - low) / 2).replace(second=0, microsecond=0)

    for index in range(len(moments) - 1):
        left, right = moments[index], moments[index + 1]
        first_sample, second_sample = samples[index], samples[index + 1]
        for planet_index, (first_key, first_planet) in enumerate(first_sample.items()):
            remaining = list(first_sample.items())[planet_index + 1:]
            for second_key, second_planet in remaining:
                next_first, next_second = second_sample[first_key], second_sample[second_key]
                rel_left = (second_planet["longitude"] - first_planet["longitude"]) % 360.0
                rel_right = (next_second["longitude"] - next_first["longitude"]) % 360.0
                rel_step = (rel_right - rel_left + 180.0) % 360.0 - 180.0
                if abs(rel_step) > 30.0:
                    continue
                for aspect_name, targets in EXACT_ASPECT_TARGETS:
                    for target in targets:
                        error_left = signed_angle_error(rel_left, target)
                        error_right = signed_angle_error(rel_right, target)
                        if (abs(error_left) <= 15.0 or abs(error_right) <= 15.0) and (error_left == 0 or error_right == 0 or error_left * error_right < 0):
                            exact_at = refine_aspect(
                                left, right, first_key, second_key, target, error_left
                            )
                            key = (first_key, second_key, aspect_name)
                            previous = last_aspect_at.get(key)
                            if previous and abs((exact_at - previous).total_seconds()) < 10800:
                                continue
                            last_aspect_at[key] = exact_at
                            aspect_events.append({
                                "planet1_key": first_key, "planet2_key": second_key,
                                "planet1": first_planet["name"], "planet2": second_planet["name"],
                                "aspect": aspect_name,
                                "exact_at": exact_at.strftime("%d.%m.%Y %H:%M"),
                                "_sort_at": exact_at,
                            })

        for planet_key, current in first_sample.items():
            following = second_sample[planet_key]
            if current["sign"] == following["sign"]:
                continue
            low, high = left, right
            while (high - low).total_seconds() > 60:
                middle = low + (high - low) / 2
                if get_astro_data_at(middle)[planet_key]["sign"] == current["sign"]:
                    low = middle
                else:
                    high = middle
            exact_at = (low + (high - low) / 2).replace(second=0, microsecond=0)
            ingress_events.append({
                "planet_key": planet_key, "planet": current["name"],
                "from_sign": SIGN_RU.get(current["sign"], current["sign"]),
                "to_sign": SIGN_RU.get(following["sign"], following["sign"]),
                "exact_at": exact_at.strftime("%d.%m.%Y %H:%M"),
                "_sort_at": exact_at,
            })

    aspect_events.sort(key=lambda item: item["_sort_at"])
    ingress_events.sort(key=lambda item: item["_sort_at"])
    for event in aspect_events + ingress_events:
        event.pop("_sort_at", None)
    result = {
        "aspect_exact_events": aspect_events,
        "planet_ingresses": ingress_events,
        "station_events": station_events,
        "event_time_zone": "Europe/Moscow",
        "event_time_precision": "до минуты",
        "event_sampling_hours": 6,
    }
    EXACT_EVENT_CACHE[cache_key] = result
    return result



def get_solar_house_context(horoscope_sign, planet_positions, major_aspects):
    """Map transiting signs to whole-sign houses from the horoscope Sun sign."""
    sign_index = SIGN_ORDER.index(horoscope_sign)
    houses = []
    house_by_planet = {}

    for planet in planet_positions:
        planet_sign_index = SIGN_ORDER.index(planet["sign"])
        house_number = (planet_sign_index - sign_index) % 12 + 1
        house_by_planet[planet["key"]] = house_number
        houses.append({
            "planet": planet["name"],
            "house": house_number,
            "topic": SIGN_HOUSE_TOPICS[house_number - 1],
            "retrograde": planet["retrograde"],
        })

    contextual_aspects = []
    for aspect in major_aspects:
        first_key = next(item["key"] for item in planet_positions if item["name"] == aspect["planet1"])
        second_key = next(item["key"] for item in planet_positions if item["name"] == aspect["planet2"])
        contextual_aspects.append({
            **aspect,
            "planet1_key": first_key,
            "planet2_key": second_key,
            "house1": house_by_planet[first_key],
            "house2": house_by_planet[second_key],
        })

    return houses, contextual_aspects


def build_transit_interpretations(planet_positions, contextual_aspects, limit=3):
    """Prioritize personally relevant transit aspects and explain their solar-house context."""
    planet_priority = {
        "sun": 5, "moon": 5, "mercury": 5, "venus": 5, "mars": 5,
        "jupiter": 3, "saturn": 3, "uranus": 1, "neptune": 1, "pluto": 1,
    }

    def relevance_score(aspect):
        personal_weight = (
            planet_priority.get(aspect["planet1_key"], 0)
            + planet_priority.get(aspect["planet2_key"], 0)
        )
        return (-personal_weight, aspect["orb"], aspect["planet1"], aspect["planet2"])

    selected_aspects = sorted(contextual_aspects, key=relevance_score)[:limit]
    interpretations = []

    for aspect in selected_aspects:
        first_key = aspect["planet1_key"]
        second_key = aspect["planet2_key"]
        first_topic = SIGN_HOUSE_TOPICS[aspect["house1"] - 1]
        second_topic = SIGN_HOUSE_TOPICS[aspect["house2"] - 1]
        orb = aspect["orb"]

        if orb < 1:
            strength = "очень точный"
        elif orb < 3:
            strength = "точный"
        else:
            strength = "заметный"

        interpretations.append({
            "title": f'{aspect["planet1"]} — {aspect["planet2"]}: {aspect["aspect"]}',
            "aspect": aspect["aspect"],
            "orb": orb,
            "strength": strength,
            "houses": [aspect["house1"], aspect["house2"]],
            "interpretation": compact_forecast_copy(
                f'Взаимодействие {describe_planet_theme(aspect["planet1"], first_key)} и '
                f'{describe_planet_theme(aspect["planet2"], second_key)}. '
                f'{ASPECT_INTERPRETATIONS[aspect["aspect"]]} '
                f'В общем прогнозе акцент на сферах: {format_house_topics(first_topic, second_topic)}.',
                260,
            ),
        })

    return interpretations



def build_period_timeline(horoscope_sign, sample_dates, astro_samples):
    """Summarize daily planetary sign changes and aspect-orb trends for a forecast period."""
    if not sample_dates or len(sample_dates) != len(astro_samples):
        raise ValueError("Transit timeline requires matching, non-empty dates and ephemeris samples")
    if any(sample_dates[index] >= sample_dates[index + 1] for index in range(len(sample_dates) - 1)):
        raise ValueError("Transit timeline sample dates must be strictly increasing")

    sign_index = SIGN_ORDER.index(horoscope_sign)
    aspect_tracks = {}
    planet_changes = []
    previous_positions = None

    for sample_date, astro in zip(sample_dates, astro_samples):
        positions = {planet["key"]: planet for planet in astro["planet_positions"]}

        if previous_positions is not None:
            for planet_key, current in positions.items():
                previous = previous_positions[planet_key]
                if previous["sign"] != current["sign"]:
                    house_number = (
                        SIGN_ORDER.index(current["sign"]) - sign_index
                    ) % 12 + 1
                    planet_changes.append({
                        "planet": current["name"],
                        "planet_key": planet_key,
                        "from_sign": SIGN_RU.get(previous["sign"], previous["sign"]),
                        "to_sign": SIGN_RU.get(current["sign"], current["sign"]),
                        "from_date": previous["sample_date"].strftime("%d.%m"),
                        "observed_on": sample_date.strftime("%d.%m"),
                        "_sort_date": sample_date,
                        "house": house_number,
                        "house_topic": SIGN_HOUSE_TOPICS[house_number - 1],
                    })

        _, contextual_aspects = get_solar_house_context(
            horoscope_sign, astro["planet_positions"], astro["major_aspects"]
        )
        for aspect in contextual_aspects:
            key = (
                aspect["planet1_key"],
                aspect["planet2_key"],
                aspect["aspect"],
            )
            aspect_tracks.setdefault(key, []).append({
                "date": sample_date,
                "orb": aspect["orb"],
                "house1": aspect["house1"],
                "house2": aspect["house2"],
            })

        previous_positions = {
            key: {**planet, "sample_date": sample_date}
            for key, planet in positions.items()
        }

    aspect_events = []
    for (planet1_key, planet2_key, aspect_name), observations in aspect_tracks.items():
        observations.sort(key=lambda item: item["date"])
        closest = min(observations, key=lambda item: item["orb"])
        first = observations[0]
        last = observations[-1]

        if len(observations) == 1:
            phase = "зафиксирован в одном дневном срезе"
        elif closest["date"] == observations[-1]["date"]:
            phase = "становится точнее к концу периода"
        elif closest["date"] == observations[0]["date"]:
            phase = "после начала периода постепенно расходится"
        else:
            phase = f'наиболее точен около {closest["date"].strftime("%d.%m")}'

        first_planet = next(
            item for item in astro_samples[0]["planet_positions"]
            if item["key"] == planet1_key
        )
        second_planet = next(
            item for item in astro_samples[0]["planet_positions"]
            if item["key"] == planet2_key
        )

        first_topic = SIGN_HOUSE_TOPICS[closest["house1"] - 1]
        second_topic = SIGN_HOUSE_TOPICS[closest["house2"] - 1]
        aspect_events.append({
            "planet1": first_planet["name"],
            "planet2": second_planet["name"],
            "planet1_key": planet1_key,
            "planet2_key": planet2_key,
            "aspect": aspect_name,
            "first_seen": first["date"].strftime("%d.%m"),
            "last_seen": last["date"].strftime("%d.%m"),
            "closest_date": closest["date"].strftime("%d.%m"),
            "closest_orb": closest["orb"],
            "orb_at_first_seen": first["orb"],
            "orb_at_last_seen": last["orb"],
            "phase": phase,
            "house1": closest["house1"],
            "house2": closest["house2"],
            "house1_topic": first_topic,
            "house2_topic": second_topic,
            "interpretation": compact_forecast_copy(
                f'Аспект {aspect_name} связывает '
                f'{describe_planet_theme(first_planet["name"], planet1_key)} и '
                f'{describe_planet_theme(second_planet["name"], planet2_key)}. '
                f'{ASPECT_INTERPRETATIONS[aspect_name]} '
                f'В общем прогнозе акцент на сферах: {format_house_topics(first_topic, second_topic)}.',
                260,
            ),
        })

    planet_priority = {
        "sun": 5, "moon": 5, "mercury": 5, "venus": 5, "mars": 5,
        "jupiter": 3, "saturn": 3, "uranus": 1, "neptune": 1, "pluto": 1,
    }
    aspect_events.sort(key=lambda item: (
        -(planet_priority.get(item["planet1_key"], 0) + planet_priority.get(item["planet2_key"], 0)),
        item["closest_orb"],
    ))
    planet_changes.sort(
        key=lambda item: (planet_priority.get(item["planet_key"], 99), item["_sort_date"])
    )
    for change in planet_changes:
        change.pop("_sort_date", None)

    exact_events = find_exact_transit_events(sample_dates[0], sample_dates[-1])
    exact_aspects = []
    for event in exact_events["aspect_exact_events"]:
        event_moment = datetime.strptime(event["exact_at"], "%d.%m.%Y %H:%M").replace(tzinfo=MOSCOW_TZ)
        event_positions = get_astro_data_at(event_moment)
        house1 = (SIGN_ORDER.index(event_positions[event["planet1_key"]]["sign"]) - sign_index) % 12 + 1
        house2 = (SIGN_ORDER.index(event_positions[event["planet2_key"]]["sign"]) - sign_index) % 12 + 1
        exact_aspects.append({
            **event, "house1": house1, "house2": house2,
            "house1_topic": SIGN_HOUSE_TOPICS[house1 - 1],
            "house2_topic": SIGN_HOUSE_TOPICS[house2 - 1],
        })

    exact_ingresses = []
    for event in exact_events["planet_ingresses"]:
        event_moment = datetime.strptime(event["exact_at"], "%d.%m.%Y %H:%M").replace(tzinfo=MOSCOW_TZ)
        event_positions = get_astro_data_at(event_moment)
        ingress_sign = next(sign for sign, sign_ru in SIGN_RU.items() if sign_ru == event["to_sign"])
        house_number = (SIGN_ORDER.index(ingress_sign) - sign_index) % 12 + 1
        exact_ingresses.append({
            **event, "house": house_number,
            "house_topic": SIGN_HOUSE_TOPICS[house_number - 1],
        })

    exact_station_events = []
    for event in exact_events["station_events"]:
        event_moment = datetime.strptime(event["exact_at"], "%d.%m.%Y %H:%M").replace(tzinfo=MOSCOW_TZ)
        event_positions = get_astro_data_at(event_moment)
        station_sign = event_positions[event["planet_key"]]["sign"]
        house_number = (SIGN_ORDER.index(station_sign) - sign_index) % 12 + 1
        exact_station_events.append({
            **event,
            "house": house_number,
            "house_topic": SIGN_HOUSE_TOPICS[house_number - 1],
        })

    return {
        "exact_aspect_events": exact_aspects[:20],
        "exact_planet_ingresses": exact_ingresses[:20],
        "exact_station_events": exact_station_events[:20],
        "event_time_zone": exact_events["event_time_zone"],
        "event_time_precision": exact_events["event_time_precision"],
        "sample_count": len(sample_dates),
        "sample_start": sample_dates[0].strftime("%d.%m.%Y"),
        "sample_end": sample_dates[-1].strftime("%d.%m.%Y"),
        "sampling_note": (
            "Период рассчитан по ежедневным срезам. Точные аспекты и переходы уточняются отдельно; короткие события между срезами могут не попасть в сводку."
        ),
        "aspect_events": aspect_events[:12],
        "planet_sign_changes": planet_changes[:12],
    }



def get_period_info(today, period):
    """Return the calendar range and the date used for the transit snapshot."""
    tomorrow = today + timedelta(days=1)
    week_start = today - timedelta(days=today.weekday())
    next_week_start = week_start + timedelta(days=7)

    next_month_start = date(
        today.year + (1 if today.month == 12 else 0),
        1 if today.month == 12 else today.month + 1,
        1
    )
    month_after_next = date(
        next_month_start.year + (1 if next_month_start.month == 12 else 0),
        1 if next_month_start.month == 12 else next_month_start.month + 1,
        1
    )

    if period == "today":
        return today, today, today
    if period == "tomorrow":
        return tomorrow, tomorrow, tomorrow
    if period == "this_week":
        return week_start, week_start + timedelta(days=6), today
    if period == "next_week":
        return next_week_start, next_week_start + timedelta(days=6), next_week_start
    if period == "this_month":
        return date(today.year, today.month, 1), next_month_start - timedelta(days=1), today
    if period == "next_month":
        return next_month_start, month_after_next - timedelta(days=1), next_month_start
    if period == "this_year":
        return date(today.year, 1, 1), date(today.year, 12, 31), today
    raise ValueError(f"Unknown forecast period: {period}")


def format_period_range(start_date, end_date):
    if start_date == end_date:
        return start_date.strftime("%d.%m.%Y")
    if start_date.year == end_date.year and start_date.month == end_date.month:
        return f"{start_date.day:02d}–{end_date.strftime('%d.%m.%Y')}"
    if start_date.year == end_date.year:
        return f"{start_date.strftime('%d.%m')}–{end_date.strftime('%d.%m.%Y')}"
    return f"{start_date.strftime('%d.%m.%Y')}–{end_date.strftime('%d.%m.%Y')}"


def normalize_forecast_voice(text):
    """Use the informal second-person voice already established by the interface."""
    future_forms = [
        ("вы отпустите", "ты отпустишь"), ("вы построите", "ты построишь"),
        ("вы запустите", "ты запустишь"), ("вы проявите", "ты проявишь"),
        ("вы организуете", "ты организуешь"), ("вы определите", "ты определишь"),
        ("вы покажете", "ты покажешь"), ("вы найдёте", "ты найдёшь"),
        ("вы поделитесь", "ты поделишься"), ("ты поделитесь", "ты поделишься"),
        ("вы себя проявите", "ты себя проявишь"), ("ты себя проявите", "ты себя проявишь"),
        ("вы преодолеете", "ты преодолеешь"), ("вы достигнете", "ты достигнешь"),
        ("вы пообещаете", "ты пообещаешь"), ("вы сможете", "ты сможешь"),
        ("вы отложите", "ты отложишь"), ("вы оптимизируете", "ты оптимизируешь"),
        ("вы изучите", "ты изучишь"), ("вы распространяете", "ты распространяешь"),
    ]
    for source, target in future_forms:
        def preserve_future_case(match):
            replacement = target
            if match.group(0)[:1].isupper():
                replacement = replacement[:1].upper() + replacement[1:]
            return replacement
        text = re.sub(
            r"\b" + re.escape(source) + r"\b",
            preserve_future_case,
            text,
            flags=re.IGNORECASE,
        )

    replacements = [
        ("за вами", "за тобой"),
        ("который вы откладывали", "который давно оставался нерешённым"),
        ("что вы откладывали", "что давно оставалось нерешённым"),
        ("вы будете", "ты будешь"), ("вы начнёте", "ты начнёшь"),
        ("вы сделаете", "ты сделаешь"), ("вы заложите", "ты заложишь"),
        ("вы узнаете", "ты узнаешь"), ("вы структурируете", "ты структурируешь"),
        ("вы скажете", "ты скажешь"), ("вы возьмёте", "ты возьмёшь"),
        ("вашей", "твоей"), ("вашего", "твоего"), ("вашему", "твоему"),
        ("вашим", "твоим"), ("ваша", "твоя"), ("ваше", "твоё"),
        ("ваши", "твои"), ("ваш", "твой"), ("вас", "тебя"), ("вам", "тебе"),
        ("не бойтесь", "не бойся"), ("не цепляйтесь", "не цепляйся"), ("не откладывайте", "не откладывай"),
        ("не торопитесь", "не торопись"), ("не начинайте", "не начинай"),
        ("не забывайте", "не забывай"), ("не делайте", "не делай"),
        ("не стойте", "не стой"), ("не ждите", "не жди"), ("не можете", "не можешь"),
        ("не скромничайте", "не скромничай"), ("создавайте её сами", "создавай её сам"),
        ("создайте", "создай"), ("будь внимательны", "обращай внимание"),
        ("не прячьте", "не прячь"), ("не останавливайтесь", "не останавливайся"),
        ("погружайтесь", "погружайся"), ("не отвлекайтесь", "не отвлекайся"),
        ("создавайте", "создавай"), ("действуйте", "действуй"),
        ("доверяйте", "доверяй"), ("помните", "помни"), ("используйте", "используй"),
        ("уделите", "удели"), ("составьте", "составь"), ("заявите", "заяви"),
        ("берегите", "береги"), ("ищите", "ищи"), ("будьте", "будь"),
        ("работайте", "работай"), ("планируйте", "планируй"),
        ("предлагайте", "предлагай"), ("пересмотрите", "пересмотри"),
        ("заботьтесь", "заботься"), ("проверяйте", "проверяй"),
        ("расширяйте", "расширяй"), ("делитесь", "делись"),
        ("слушайте", "слушай"), ("вдохновляйте", "вдохновляй"),
        ("откладывайте", "откладывай"), ("обращайте", "обращай"),
        ("позволяйте", "позволяй"), ("запустите", "запусти"),
        ("наводите", "наводи"), ("укрепляйте", "укрепляй"),
        ("превращайте", "превращай"), ("наведите", "наведи"),
        ("инвестируйте", "инвестируй"), ("получайте", "получай"),
        ("учите", "учи"), ("учитесь", "учись"), ("изучайте", "изучай"), ("выходите", "выходи"), ("игнорируйте", "игнорируй"),
        ("проявите", "прояви"), ("избегайте", "избегай"),
        ("проявляйте", "проявляй"), ("берите", "бери"), ("ведите", "веди"),
        ("найдите", "найди"), ("накручивайте", "накручивай"),
        ("упускайте", "упускай"), ("теряйте", "теряй"),
        ("систематизируйте", "систематизируй"), ("поймите", "пойми"),
        ("решайте", "решай"), ("жертвуйте", "жертвуй"), ("идите", "иди"),
        ("отпустите", "отпусти"), ("отпускайте", "отпускай"),
        ("освобождайте", "освобождай"), ("исследуйте", "исследуй"),
        ("задавайте", "задавай"), ("определите", "определи"),
        ("выполняйте", "выполняй"), ("выгорайте", "выгорай"),
        ("пробуйте", "пробуй"), ("давите", "дави"), ("думайте", "думай"),
        ("подведите", "подведи"), ("закройте", "закрой"),
        ("восстановите", "восстанови"), ("убегайте", "убегай"),
        ("откройте", "открой"),
        ("обращай внимание к словам", "обращай внимание на слова"),
        ("будь гибки", "сохраняй гибкость"),
        ("будь честны с собой и другими", "сохраняй честность с собой и другими"),
        ("отдых это инвестиция", "отдых — это инвестиция"),
        ("карьера марафон, не спринт", "карьера — марафон, а не спринт"),
    ]
    for source, target in replacements:
        def preserve_case(match):
            replacement = target
            if match.group(0)[:1].isupper():
                replacement = replacement[:1].upper() + replacement[1:]
            return replacement
        text = re.sub(r"\b" + re.escape(source) + r"\b", preserve_case, text, flags=re.IGNORECASE)

    # Convert the pronoun before correcting future-tense verb agreement.
    text = re.sub(r"\bвы\b", "ты", text, flags=re.IGNORECASE)
    future_forms = [
        ("ты отпустите", "ты отпустишь"), ("ты создадите", "ты создашь"), ("ты построите", "ты построишь"),
        ("ты запустите", "ты запустишь"), ("ты проявите", "ты проявишь"),
        ("ты организуете", "ты организуешь"), ("ты определите", "ты определишь"),
        ("ты покажете", "ты покажешь"), ("ты найдёте", "ты найдёшь"),
    ]
    for source, target in future_forms:
        text = re.sub(r"\b" + re.escape(source) + r"\b", target, text, flags=re.IGNORECASE)
    return text

def compact_forecast_copy(value, limit, *, strict=False):
    """Keep forecast copy concise; strict mode rejects sentence-breaking truncation."""
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    text = normalize_forecast_voice(text)
    text = text.replace("sooner than you think", "в непредвиденной ситуации")
    text = re.sub(r"\s*(?:В полном разборе|Полный разбор).*?$", "", text, flags=re.IGNORECASE).strip()
    if len(text) <= limit:
        return text

    kept = ""
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        candidate = (kept + " " + sentence).strip()
        if len(candidate) <= limit:
            kept = candidate
        elif kept:
            break
        else:
            break

    if kept:
        return kept
    if strict:
        raise ValueError(
            f"Forecast sentence exceeds the {limit}-character limit; "
            "rewrite the source copy instead of truncating it"
        )
    shortened = text[:limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:")
    return (shortened or text[:limit - 1]) + "…"

