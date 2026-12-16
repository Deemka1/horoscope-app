"""Adapt the existing astro_engine period timeline to normalized composer events.

The adapter only translates already-calculated events. It does not calculate
positions, infer stations, or manufacture event dates. Aspect copy is kept as
complete sentences within the compact overview field.
"""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from astro_engine import SIGN_HOUSE_TOPICS, compact_forecast_copy
from astro_interpretations import (
    PLANET_GENITIVE,
    build_aspect_forecast_interpretation,
    build_aspect_forecast_guidance,
    format_forecast_house_topics,
)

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


def _aspect_interpretation(event, period="day"):
    first_topic = SIGN_HOUSE_TOPICS[event["house1"] - 1]
    second_topic = SIGN_HOUSE_TOPICS[event["house2"] - 1]
    interpretation = build_aspect_forecast_interpretation(
        event["planet1_key"],
        event["planet2_key"],
        event["aspect"],
        first_topic,
        second_topic,
        period=period,
    )
    try:
        # Keep enough room for the exact date or weekly/monthly position that
        # the composer adds later. Never turn a sentence into an ellipsis.
        return compact_forecast_copy(interpretation, 145, strict=True)
    except ValueError:
        # Long combinations of two house topics can exceed the compact field.
        # Fall back to a complete, factual sentence that retains the first
        # activated house; both houses remain available in the event timeline.
        concise = (
            f'{event["aspect"].capitalize()} {PLANET_GENITIVE[event["planet1_key"]]} и '
            f'{PLANET_GENITIVE[event["planet2_key"]]} выделяет тему '
            f'«{format_forecast_house_topics(first_topic, first_topic)}»; '
            "проверь детали перед решением."
        )
        return compact_forecast_copy(concise, 145, strict=True)


def adapt_period_timeline(sign, period_start, period_end, timeline, period="day"):
    """Return composer-ready events from build_period_timeline() output.

    Supported source collections are exact_aspect_events, exact_planet_ingresses,
    sampled aspect_events, and an optional exact_station_events collection. The
    current calculation engine does not yet produce station events; if that
    collection is absent, no station event is emitted.
    """
    if period not in ("day", "week", "month"):
        raise ValueError(f"Unsupported forecast period: {period}")
    if not isinstance(period_start, date) or not isinstance(period_end, date):
        raise TypeError("period_start and period_end must be datetime.date values")
    if period_start > period_end:
        raise ValueError("period_start must not be after period_end")
    if not isinstance(timeline, dict):
        raise ValueError("timeline must be an object")

    events = []
    for item in timeline.get("exact_aspect_events", []):
        date_value = _iso_event_datetime(item["exact_at"])
        first_topic = SIGN_HOUSE_TOPICS[item["house1"] - 1]
        second_topic = SIGN_HOUSE_TOPICS[item["house2"] - 1]
        events.append({
            "source_id": (
                f'exact-aspect:{item["planet1_key"]}:{item["planet2_key"]}:'
                f'{item["aspect"]}:{date_value}'
            ),
            "event_type": "exact_aspect",
            "date": date_value,
            "title": f'{item["planet1"]} — {item["planet2"]}: {item["aspect"]}',
            "summary_title": (
                f'{item["aspect"]} {PLANET_GENITIVE[item["planet1_key"]]} и '
                f'{PLANET_GENITIVE[item["planet2_key"]]}'
            ),
            "planet1": item["planet1"],
            "planet2": item["planet2"],
            "planet1_key": item["planet1_key"],
            "planet2_key": item["planet2_key"],
            "aspect": item["aspect"],
            "house1": item["house1"],
            "house2": item["house2"],
            "house1_topic": first_topic,
            "house2_topic": second_topic,
            "interpretation": _aspect_interpretation(item, period),
            **build_aspect_forecast_guidance(
                item["planet1_key"], item["planet2_key"],
                item["aspect"], first_topic, second_topic, period
            ),
            "priority": _priority(
                (item["planet1_key"], item["planet2_key"]), "exact_aspect"
            ),
        })

    for item in timeline.get("exact_planet_ingresses", []):
        date_value = _iso_event_datetime(item["exact_at"])
        house_topic = item.get("house_topic") or "новые обстоятельства и направления"
        interpretation = (
            f'{item["planet"]} меняет знак {item["from_sign"]} на {item["to_sign"]}, '
            f'выделяя для {sign} тему «{house_topic}»; оценивай перемены по фактам.'
        )
        events.append({
            "source_id": f'exact-ingress:{item["planet_key"]}:{date_value}',
            "event_type": "exact_ingress",
            "date": date_value,
            "title": (
                f'{item["planet"]}: {item["from_sign"]} → {item["to_sign"]}'
            ),
            "summary_title": (
                f'{item["planet"]}: {item["from_sign"]} → {item["to_sign"]}'
            ),
            "planet": item["planet"],
            "planet_key": item["planet_key"],
            "from_sign": item["from_sign"],
            "to_sign": item["to_sign"],
            **({"house": item["house"]} if item.get("house") is not None else {}),
            "house_topic": house_topic,
            "interpretation": compact_forecast_copy(interpretation, 190),
            "recommendation": (
                f'Проверь, какие новые обстоятельства затрагивают тему «{house_topic}», '
                "и выбери один следующий шаг."
            ),
            "caution": "Не меняй все планы сразу: сначала проверь сроки, ресурсы и последствия.",
            "priority": _priority((item["planet_key"],), "exact_ingress"),
        })

    for item in timeline.get("aspect_events", []):
        closest_date = _sample_date(item["closest_date"], period_start, period_end)
        first_topic = SIGN_HOUSE_TOPICS[item["house1"] - 1]
        second_topic = SIGN_HOUSE_TOPICS[item["house2"] - 1]
        events.append({
            "source_id": (
                f'sampled-aspect:{item["planet1_key"]}:{item["planet2_key"]}:'
                f'{item["aspect"]}:{closest_date}'
            ),
            "event_type": "sampled_aspect_window",
            "date": closest_date,
            "title": f'{item["planet1"]} — {item["planet2"]}: {item["aspect"]}',
            "summary_title": (
                f'{item["aspect"]} {PLANET_GENITIVE[item["planet1_key"]]} и '
                f'{PLANET_GENITIVE[item["planet2_key"]]}'
            ),
            "planet1": item["planet1"],
            "planet2": item["planet2"],
            "planet1_key": item["planet1_key"],
            "planet2_key": item["planet2_key"],
            "aspect": item["aspect"],
            "house1": item["house1"],
            "house2": item["house2"],
            "house1_topic": first_topic,
            "house2_topic": second_topic,
            "interpretation": _aspect_interpretation(item, period),
            **build_aspect_forecast_guidance(
                item["planet1_key"], item["planet2_key"],
                item["aspect"], first_topic, second_topic, period
            ),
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
            "summary_title": f'{item["planet"]}: {direction_ru}',
            "planet": item["planet"],
            "planet_key": planet_key,
            "station": direction,
            **({"house": item["house"]} if item.get("house") is not None else {}),
            "house_topic": house_topic,
            "interpretation": compact_forecast_copy(
                f'Изменение направления движения {item["planet"]} обращает внимание '
                f'на тему «{house_topic}». Это астрономический поворот цикла, '
                f'а практический эффект зависит от твоих решений и обстоятельств.',
                190,
            ),
            "recommendation": (
                f'{"Вернись к одному незавершённому вопросу" if direction == "retrograde" else "Возобнови отложенный шаг"} '
                f'в теме «{house_topic}» и проверь ближайший срок.'
            ),
            "caution": "Не пытайся решить все накопившиеся вопросы сразу: выбери один и проверь детали.",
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
