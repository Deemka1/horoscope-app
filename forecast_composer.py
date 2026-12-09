"""Deterministic forecast composition from verified transit events.

This module never calculates astrology and never invents transit events. It only
turns validated, dated event records plus reviewed fallback copy into a stable
editorial structure.
"""
from datetime import date
from typing import Any

from astro_engine import compact_forecast_copy


ALLOWED_PERIODS = {"day", "week", "month"}
ALLOWED_EVENT_TYPES = {
    "exact_aspect",
    "exact_ingress",
    "exact_station",
    "sampled_aspect_window",
}


def _require_text(value: Any, field: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} must be a non-empty string")
    return value.strip()


def _validate_event(event: dict) -> dict:
    if not isinstance(event, dict):
        raise ValueError("Each transit event must be an object")
    event_type = _require_text(event.get("event_type"), "event_type")
    if event_type not in ALLOWED_EVENT_TYPES:
        raise ValueError(f"Unsupported transit event type: {event_type}")
    source_id = _require_text(event.get("source_id"), "source_id")
    title = _require_text(event.get("title"), "title")
    event_date = _require_text(event.get("date"), "date")
    try:
        date.fromisoformat(event_date[:10])
    except ValueError as exc:
        raise ValueError(f"{source_id}: date must begin with YYYY-MM-DD") from exc
    interpretation = _require_text(event.get("interpretation"), "interpretation")
    priority = event.get("priority", 0)
    if not isinstance(priority, (int, float)):
        raise ValueError(f"{source_id}: priority must be numeric")
    normalized = dict(event)
    normalized.update({
        "event_type": event_type,
        "source_id": source_id,
        "title": title,
        "date": event_date,
        "interpretation": interpretation,
        "priority": priority,
    })
    return normalized


def _period_position(event_day: date, period_start: str, period_end: str, period: str) -> str:
    """Describe where an event falls in a week/month without changing its date."""
    if period == "day":
        return ""
    start = date.fromisoformat(period_start)
    end = date.fromisoformat(period_end)
    total_days = (end - start).days + 1
    elapsed = (event_day - start).days
    position = elapsed / max(total_days, 1)
    if period == "week":
        labels = ("В начале недели", "В середине недели", "К концу недели")
    else:
        labels = ("В начале месяца", "В середине месяца", "К концу месяца")
    return labels[min(2, int(position * 3))]


def _event_copy(event: dict, period: str, period_start: str, period_end: str) -> str:
    event_type = event["event_type"]
    title = event["title"]
    interpretation = event["interpretation"]
    event_date = event["date"]
    # Keep exact dates and source IDs intact, while giving the same transit a
    # distinct temporal role in the weekly and monthly narrative.
    event_day = date.fromisoformat(event_date[:10])
    display_date = event_day.strftime("%d.%m")
    position = _period_position(event_day, period_start, period_end, period)
    temporal_prefix = f"{position}, " if position else ""
    if event_type == "exact_aspect":
        return f'{temporal_prefix}{display_date}: {interpretation}'
    if event_type == "exact_ingress":
        # The interpretation already names the planet and sign change; avoid
        # repeating the title so the compact focus can retain its house topic.
        return f'{temporal_prefix}{display_date}: {interpretation}'
    if event_type == "exact_station":
        # Preserve the full date for a rare cycle-direction change.
        return f'{title} {event_day.strftime("%d.%m.%Y")}.'
    # A sampled window gives an approximate closest date, not an exact event time.
    if position:
        return f'Около {display_date}, {position.lower()}: {interpretation}'
    return f'Около {display_date}: {interpretation}'

def _monthly_overview(events: list[dict], limit: int = 175, period: str = "month") -> str:
    """Turn selected dated transits into a short, readable progression."""
    from astro_interpretations import HOUSE_TOPIC_GENITIVE

    compact_topics = {
        "самовыражения и личных инициатив": "личных делах",
        "денег и личных ресурсов": "деньгах",
        "общения и обучения": "общении",
        "дома и семьи": "доме и семье",
        "творчества и романтики": "творчестве",
        "работы и повседневных привычек": "работе и быту",
        "партнёрства и договорённостей": "отношениях и договорённостях",
        "общих ресурсов и глубоких перемен": "общих деньгах и обязательствах",
        "путешествий и мировоззрения": "поездках и обучении",
        "карьеры и общественной роли": "карьере",
        "друзей и долгосрочных планов": "друзьях и планах",
        "отдыха и завершения дел": "отдыхе и завершении дел",
    }
    aspect_phrases = {
        "соединение": (
            "в {topic} важно согласовать ожидания",
            "планы в {topic} стоит свести к одной цели",
            "в {topic} сначала нужно договориться о главном",
        ),
        "секстиль": (
            "в {topic} легче договориться о следующем шаге",
            "в {topic} можно найти полезную поддержку",
            "в {topic} появится шанс сдвинуть дело с места",
        ),
        "квадрат": (
            "в {topic} планы потребуют пересмотра",
            "в {topic} могут обнаружиться ограничения",
            "в {topic} важно заранее учесть возможные задержки",
        ),
        "трин": (
            "в {topic} проще продвинуть уже начатое дело",
            "в {topic} поможет проверенный подход",
            "в {topic} можно спокойно закрепить результат",
        ),
        "оппозиция": (
            "в {topic} придётся учитывать разные интересы",
            "в {topic} важно сверить ожидания обеих сторон",
            "в {topic} разница взглядов потребует разговора",
        ),
    }
    known_topics = tuple(sorted(set(HOUSE_TOPIC_GENITIVE.values()), key=len, reverse=True))
    fragments = []
    for event in events:
        event_day = date.fromisoformat(event["date"][:10])
        date_label = event_day.strftime("%d.%m")
        interpretation = event["interpretation"].strip()
        topic_positions = [
            (interpretation.find(topic), topic)
            for topic in known_topics
            if interpretation.find(topic) >= 0
        ]
        topic_positions.sort()
        aspect = event["title"].rsplit(":", 1)[-1].strip().lower()
        topic = compact_topics.get(topic_positions[0][1]) if topic_positions else None
        variants = aspect_phrases.get(aspect)
        if topic and variants and event.get("event_type", "exact_aspect") in ("exact_aspect", "sampled_aspect_window"):
            variant_key = event.get("source_id", "") + interpretation
            variant_index = sum(ord(char) for char in variant_key) % len(variants)
            phrase = f"{date_label} {variants[variant_index].format(topic=topic)}"
            if event.get("event_type", "exact_aspect") == "sampled_aspect_window":
                phrase = f"примерно {phrase}"
        elif event.get("event_type") == "exact_ingress" and ":" in event["title"] and "→" in event["title"]:
            planet, signs = event["title"].split(":", 1)
            destination = signs.split("→", 1)[1].strip()
            phrase = f"{date_label} {planet.strip()} входит в {destination}"
        elif event.get("event_type") == "exact_station":
            planet = event["title"].split(":", 1)[0].strip()
            if ":" not in event["title"]:
                planet = planet.split()[0]
            direction = "прямое движение" if "прямому" in event["title"] else "ретроградное движение"
            phrase = f"{date_label} {planet}: {direction}"
        else:
            # Keep source planet/aspect labels when the interpretation does
            # not contain a recognized house topic; avoid verbose prose lists.
            phrase = f"{date_label} {event['title']}"
            if event.get("event_type", "exact_aspect") == "sampled_aspect_window":
                phrase = f"примерно {phrase}"
        position = event.get("_period_position", "") if period == "week" else ""
        if position:
            position = position[:1].lower() + position[1:]
            phrase = f"{position}, {phrase}"
            if not fragments:
                phrase = phrase[:1].upper() + phrase[1:]
        fragments.append(phrase)

    rendered = "; ".join(fragments)
    if len(rendered) + (0 if rendered.endswith((".", "!", "?", "…")) else 1) > limit:
        # A compact editorial fallback keeps every selected event visible when
        # several sampled transits cluster in one period. It shortens wording,
        # never truncates a sentence or changes an event's meaning.
        compact_labels = {
            "соединение": "согласуй планы",
            "секстиль": "договорись о следующем шаге",
            "квадрат": "пересмотри условия",
            "трин": "закрепи результат",
            "оппозиция": "сверь интересы сторон",
        }
        compact_topic_labels = {
            "личных делах": "личные дела",
            "деньгах": "деньги",
            "общении": "общение",
            "доме и семье": "дом и семья",
            "творчестве": "творчество",
            "работе и быту": "работа",
            "отношениях и договорённостях": "отношения",
            "общих деньгах и обязательствах": "общие деньги",
            "поездках и обучении": "поездки",
            "карьере": "карьера",
            "друзьях и планах": "друзья и планы",
            "отдыхе и завершении дел": "отдых",
        }
        compact_fragments = []
        for event, original in zip(events, fragments):
            aspect = event["title"].rsplit(":", 1)[-1].strip().lower()
            interpretation = event["interpretation"].strip()
            topic_positions = [
                (interpretation.find(topic), topic)
                for topic in known_topics
                if interpretation.find(topic) >= 0
            ]
            topic_positions.sort()
            topic = compact_topics.get(topic_positions[0][1]) if topic_positions else None
            if topic and aspect in compact_labels and event["event_type"] in ("exact_aspect", "sampled_aspect_window"):
                date_label = date.fromisoformat(event["date"][:10]).strftime("%d.%m")
                approximate = "примерно " if event["event_type"] == "sampled_aspect_window" else ""
                topic_label = compact_topic_labels.get(topic, "важные дела")
                compact_fragments.append(
                    f"{approximate}{date_label} {topic_label}: {compact_labels[aspect]}"
                )
            else:
                compact_fragments.append(original)
        rendered = "; ".join(compact_fragments)
    if rendered and rendered[-1] not in ".!?…":
        rendered += "."
    return compact_forecast_copy(rendered, limit, strict=True)


def _event_guidance(events: list[dict], sign: str, period: str) -> tuple[str | None, str | None]:
    """Create practical, topic-specific guidance from verified transit events."""
    from astro_interpretations import HOUSE_TOPIC_GENITIVE

    if not events:
        return None, None

    known_topics = sorted(set(HOUSE_TOPIC_GENITIVE.values()), key=len, reverse=True)
    actions = {
        "самовыражения и личных инициатив": ("покажи черновик", "не меняй цель ради чужого одобрения"),
        "денег и личных ресурсов": ("сверь суммы и сроки", "не соглашайся на расход без итоговой суммы"),
        "общения и обучения": ("задай точный вопрос", "проверь сообщение перед отправкой"),
        "дома и семьи": ("распредели домашние дела", "не бери чужие обязанности"),
        "творчества и романтики": ("выдели время на творчество", "не обещай лишнего времени"),
        "работы и повседневных привычек": ("выбери главную задачу", "не перегружай день второстепенным"),
        "партнёрства и договорённостей": ("уточни роли и сроки", "зафиксируй договорённость письменно"),
        "общих ресурсов и глубоких перемен": ("сверь общие платежи", "не бери обязательства без полной картины"),
        "путешествий и мировоззрения": ("проверь маршрут и документы", "не откладывай проверку брони"),
        "карьеры и общественной роли": ("подготовь результат для показа", "оцени нагрузку до новых сроков"),
        "друзей и долгосрочных планов": ("согласуй шаг с участником проекта", "не рассчитывай на неподтверждённую помощь"),
        "отдыха и завершения дел": ("закрой одно зависшее дело", "оставь время на восстановление"),
    }

    def details(event: dict) -> tuple[str | None, str]:
        interpretation = event.get("interpretation", "")
        positions = [(interpretation.find(topic), topic) for topic in known_topics if interpretation.find(topic) >= 0]
        positions.sort(key=lambda item: item[0])
        topic = positions[0][1] if positions else None
        aspect = event.get("title", "").rsplit(":", 1)[-1].strip().lower()
        return topic, aspect

    def day_label(event: dict) -> str:
        return date.fromisoformat(event["date"][:10]).strftime("%d.%m")

    first, last = events[0], events[-1]
    first_topic, first_aspect = details(first)
    last_topic, _ = details(last)
    if first_topic not in actions:
        return None, None

    first_action, first_caution = actions[first_topic]
    if last_topic not in actions:
        last_topic = first_topic
    last_action, last_caution = actions[last_topic]

    if period == "day":
        recommendation = f"{sign}, сегодня {first_action}."
        if first_aspect == "оппозиция":
            caution = f"{sign}, сначала уточни позицию другой стороны, прежде чем принимать решение."
        else:
            caution = f"{sign}, {first_caution}."
        return recommendation, caution

    if period == "week":
        if first_action == last_action:
            recommendation = f"На этой неделе сосредоточься на одном: {first_action}."
        else:
            recommendation = f"На этой неделе начни с простого: {first_action}; ближе к {day_label(last)} перейди к следующему шагу — {last_action}."
        caution = f"{sign}, на этой неделе {last_caution}."
        return recommendation, caution

    if period == "month":
        challenging = next((event for event in reversed(events) if details(event)[1] in ("квадрат", "оппозиция")), last)
        challenge_topic, challenge_aspect = details(challenging)
        if challenge_topic not in actions:
            challenge_topic = last_topic
        _, challenge_caution = actions[challenge_topic]
        if challenge_aspect == "оппозиция":
            caution = f"{sign}, {day_label(challenging)} сначала уточни позицию другой стороны, затем принимай решение."
        else:
            approximate = "примерно " if challenging.get("event_type") == "sampled_aspect_window" else ""
            caution = f"{sign}, {approximate}{day_label(challenging)} {challenge_caution}."
        recommendation = f"В течение месяца сначала {first_action}, а к {day_label(last)} — {last_action}."
        return recommendation, caution

    return None, None

def compose_forecast(
    sign: str,
    period: str,
    period_start: str,
    period_end: str,
    events: list[dict],
    fallback: dict,
    max_events: int = 3,
) -> dict:
    """Compose a forecast without adding events or overwriting reviewed fallback copy."""
    sign = _require_text(sign, "sign")
    if period not in ALLOWED_PERIODS:
        raise ValueError(f"Unsupported forecast period: {period}")
    for value, field in ((period_start, "period_start"), (period_end, "period_end")):
        try:
            date.fromisoformat(_require_text(value, field))
        except ValueError as exc:
            raise ValueError(f"{field} must use YYYY-MM-DD") from exc
    if period_start > period_end:
        raise ValueError("period_start must not be after period_end")
    if not isinstance(events, list):
        raise ValueError("events must be a list")
    if not isinstance(fallback, dict):
        raise ValueError("fallback must be an object")
    if not isinstance(max_events, int) or max_events < 1:
        raise ValueError("max_events must be a positive integer")

    required_fallback = {
        key: _require_text(fallback.get(key), f"fallback.{key}")
        for key in ("overview", "recommendation", "caution")
    }
    validated = [_validate_event(event) for event in events]
    ids = [event["source_id"] for event in validated]
    if len(ids) != len(set(ids)):
        raise ValueError("Transit event source_id values must be unique")

    in_range = [
        event for event in validated
        if period_start <= event["date"][:10] <= period_end
    ]
    ranked = sorted(
        in_range,
        key=lambda item: (-item["priority"], item["date"], item["source_id"]),
    )

    # Spread multi-event forecasts across the period instead of taking only
    # the earliest high-priority events. Each equal date bucket contributes
    # its strongest event; remaining slots are filled by overall priority.
    start_day = date.fromisoformat(period_start)
    end_day = date.fromisoformat(period_end)
    period_days = (end_day - start_day).days + 1
    bucket_winners = []
    used_ids = set()
    if max_events > 1 and period_days > 1:
        buckets = [[] for _ in range(max_events)]
        for item in ranked:
            event_day = date.fromisoformat(item["date"][:10])
            bucket_index = min(
                max_events - 1,
                ((event_day - start_day).days * max_events) // period_days,
            )
            buckets[bucket_index].append(item)
        for bucket in buckets:
            if bucket:
                winner = bucket[0]
                bucket_winners.append(winner)
                used_ids.add(winner["source_id"])

    selected = bucket_winners[:max_events]
    for item in ranked:
        if len(selected) >= max_events:
            break
        if item["source_id"] not in used_ids:
            selected.append(item)
            used_ids.add(item["source_id"])
    selected.sort(key=lambda item: (item["date"], item["source_id"]))

    if not selected:
        return {
            "sign": sign,
            "period": period,
            "period_start": period_start,
            "period_end": period_end,
            **required_fallback,
            "source_events": [],
            "composition": "reviewed_fallback",
        }

    event_summaries = [
        _event_copy(event, period, period_start, period_end) for event in selected
    ]
    # The production horoscope schema has a strict 175-character focus field.
    # Keep one primary event in the compact overview; retain every selected
    # event in source_events for traceability and the separate event timeline.
    if period == "month" and len(selected) > 1:
        overview = _monthly_overview(selected)
    elif period == "week" and len(selected) > 1:
        weekly_events = [
            {
                **event,
                "_period_position": _period_position(
                    date.fromisoformat(event["date"][:10]), period_start, period_end, period
                ),
            }
            for event in selected
        ]
        overview = _monthly_overview(weekly_events, period="week")
    else:
        overview = compact_forecast_copy(event_summaries[0], 175, strict=True)
    event_recommendation, event_caution = _event_guidance(selected, sign, period)
    recommendation = (
        selected[0].get("recommendation")
        or event_recommendation
        or required_fallback["recommendation"]
    )
    caution = (
        selected[0].get("caution")
        or event_caution
        or required_fallback["caution"]
    )

    return {
        "sign": sign,
        "period": period,
        "period_start": period_start,
        "period_end": period_end,
        "overview": overview,
        "recommendation": _require_text(recommendation, "recommendation"),
        "caution": caution,
        "source_events": [
            {
                "source_id": event["source_id"],
                "event_type": event["event_type"],
                "date": event["date"],
                "title": event["title"],
            }
            for event in selected
        ],
        "composition": "transit_driven",
    }
