"""Adapt the existing astro_engine period timeline to normalized composer events.

The adapter only translates already-calculated events. It does not calculate
positions, infer stations, or manufacture event dates.
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from astro_interpretations import format_house_topics
from astro_engine import SIGN_HOUSE_TOPICS, compact_forecast_copy

MOSCOW_TZ = ZoneInfo("Europe/Moscow")
PLANET_PRIORITY = {
    "sun": 5, "moon": 5, "mercury": 5, "venus": 5, "mars": 5,
    "jupiter": 3, "saturn": 3, "uranus": 1, "neptune": 1, "pluto": 1,
}


def _iso_event_datetime(value):
    """Convert the engine's DD.MM.YYYY HH:MM local timestamp to ISO with offset."""
    moment = datetime.strptime(value, "%d.%m.%Y %H:%M").replace(tzinfo=MOSCOW_TZ)
    return moment.isoformat(timespec="minutes")


def _sample_date(value, period_start, period_end):
    """Resolve the engine's DD.MM sample date unambiguously inside the period."""
    try:
        day_text, month_text = value.split(".", 1)
        day, month = int(day_text), int(month_text)
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError(f"Invalid sampled event date: {value!r}") from exc
    candidates = []
    for year in range(period_start.year, period_end.year + 1):
        try:
            candidate = date(year, month, day)
        except ValueError:
            continue
        if period_start <= candidate <= period_end:
            candidates.append(candidate)
    matches = candidates
    if len(matches) != 1:
        raise ValueError(
            f"Cannot resolve sampled event date {value!r} uniquely inside "
            f"{period_start.isoformat()}..{period_end.isoformat()}"
        )
    return matches[0].isoformat()


def _priority(planet_keys, event_type):
    weight = sum(PLANET_PRIORITY.get(key, 0) for key in planet_keys)
    exact_bonus = {"exact_aspect": 4, "exact_ingress": 3, "exact_station": 3}.get(event_type, 0)
    return weight * 10 + exact_bonus


def _aspect_interpretation(event):
    first_topic = SIGN_HOUSE_TOPICS[event["house1"] - 1]
    second_topic = SIGN_HOUSE_TOPICS[event["house2"] - 1]
    planet_pair = f'{event["planet1"]} и {event["planet2"]}'
    aspect_copy = {
        "соединение": "Темы усиливают друг друга.",
        "секстиль": "Есть шанс договориться и действовать сообща.",
        "квадрат": "Напряжение лучше снять гибким решением.",
        "трин": "Действовать будет легче, но результат требует участия.",
        "оппозиция": "Ищи баланс между двумя разными потребностями.",
    }[event["aspect"]]
    if first_topic == second_topic:
        house_copy = f'теме «{first_topic}»'
    else:
        house_copy = f'темам «{first_topic}» и «{second_topic}»'
    # A single sign-specific sentence keeps the solar-house context while
    # avoiding the generic, repeated planet-theme paragraphs in every forecast.
    interpretation = (
        f'{planet_pair}: {event["aspect"]} между {house_copy}. {aspect_copy}'
    )
    return compact_forecast_copy(interpretation, 190)


def adapt_period_timeline(sign, period_start, period_end, timeline):
    """Return composer-ready events from build_period_timeline() output.

    Supported source collections are exact_aspect_events, exact_planet_ingresses,
    sampled aspect_events, and an optional exact_station_events collection. The
    current calculation engine does not yet produce station events; if that
    collection is absent, no station event is emitted.
    """
    if not isinstance(period_start, date) or not isinstance(period_end, date):
        raise TypeError("period_start and period_end must be datetime.date values")
    if period_start > period_end:
        raise ValueError("period_start must not be after period_end")
    if not isinstance(timeline, dict):
        raise ValueError("timeline must be an object")

    events = []
    for item in timeline.get("exact_aspect_events", []):
        date_value = _iso_event_datetime(item["exact_at"])
        events.append({
            "source_id": (
                f'exact-aspect:{item["planet1_key"]}:{item["planet2_key"]}:'
                f'{item["aspect"]}:{date_value}'
            ),
            "event_type": "exact_aspect",
            "date": date_value,
            "title": f'{item["planet1"]} — {item["planet2"]}: {item["aspect"]}',
            "interpretation": _aspect_interpretation(item),
            "priority": _priority(
                (item["planet1_key"], item["planet2_key"]), "exact_aspect"
            ),
        })

    for item in timeline.get("exact_planet_ingresses", []):
        date_value = _iso_event_datetime(item["exact_at"])
        house_topic = item.get("house_topic") or "новые обстоятельства и направления"
        interpretation = (
            f'{item["planet"]} переходит из знака {item["from_sign"]} в {item["to_sign"]}. '
            f'Для {sign} это затрагивает тему «{house_topic}»; оценивай перемены '
            f'по конкретным обстоятельствам, а не только по ожиданиям.'
        )
        events.append({
            "source_id": f'exact-ingress:{item["planet_key"]}:{date_value}',
            "event_type": "exact_ingress",
            "date": date_value,
            "title": (
                f'{item["planet"]}: {item["from_sign"]} → {item["to_sign"]}'
            ),
            "interpretation": compact_forecast_copy(interpretation, 190),
            "priority": _priority((item["planet_key"],), "exact_ingress"),
        })

    for item in timeline.get("aspect_events", []):
        closest_date = _sample_date(item["closest_date"], period_start, period_end)
        events.append({
            "source_id": (
                f'sampled-aspect:{item["planet1_key"]}:{item["planet2_key"]}:'
                f'{item["aspect"]}:{closest_date}'
            ),
            "event_type": "sampled_aspect_window",
            "date": closest_date,
            "title": f'{item["planet1"]} — {item["planet2"]}: {item["aspect"]}',
            "interpretation": compact_forecast_copy(item["interpretation"], 190),
            "priority": _priority(
                (item["planet1_key"], item["planet2_key"]),
                "sampled_aspect_window",
            ),
        })

    for item in timeline.get("exact_station_events", []):
        date_value = _iso_event_datetime(item["exact_at"])
        planet_key = item["planet_key"]
        direction = item["station"]
        if direction not in ("retrograde", "direct"):
            raise ValueError(f"Unsupported station direction: {direction}")
        direction_ru = "начинает ретроградное движение" if direction == "retrograde" else "переходит к прямому движению"
        house_topic = item.get("house_topic") or "пересмотр привычных способов действовать"
        events.append({
            "source_id": f'exact-station:{planet_key}:{direction}:{date_value}',
            "event_type": "exact_station",
            "date": date_value,
            "title": f'{item["planet"]}: {direction_ru}',
            "interpretation": compact_forecast_copy(
                f'Изменение направления движения {item["planet"]} обращает внимание '
                f'на тему «{house_topic}». Это астрономический поворот цикла, '
                f'а практический эффект зависит от твоих решений и обстоятельств.',
                190,
            ),
            "priority": _priority((planet_key,), "exact_station"),
        })

    # A sampled aspect window and a refined exact aspect can describe the same
    # conjunction on the same local date. Keep the exact event as the canonical
    # source; do not narrate the same sky event twice.
    exact_aspects = {
        (
            item["title"],
            item["date"][:10],
        )
        for item in events
        if item["event_type"] == "exact_aspect"
    }
    events = [
        item for item in events
        if not (
            item["event_type"] == "sampled_aspect_window"
            and (item["title"], item["date"][:10]) in exact_aspects
        )
    ]

    source_ids = [item["source_id"] for item in events]
    if len(source_ids) != len(set(source_ids)):
        raise ValueError("Timeline contains duplicate normalized source event IDs")
    return sorted(events, key=lambda item: (item["date"], item["source_id"]))
