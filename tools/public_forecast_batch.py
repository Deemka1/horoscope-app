#!/usr/bin/env python3
"""Offline preparation and validation for ASTRO public horoscope batches.

This tool never calls an AI provider and never writes horoscope.json or any
production forecast file. It prepares one sign/period input package and turns
a separately supplied model response into a review-only candidate.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SIGNS = (
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
)
PERIODS = {
    "today": {"cadence": "daily", "label": "день"},
    "this_week": {"cadence": "weekly", "label": "неделя"},
    "this_month": {"cadence": "monthly", "label": "месяц"},
    "this_year": {"cadence": "yearly", "label": "год"},
}
SIGN_RU = {
    "Aries": "Овен", "Taurus": "Телец", "Gemini": "Близнецы",
    "Cancer": "Рак", "Leo": "Лев", "Virgo": "Дева",
    "Libra": "Весы", "Scorpio": "Скорпион", "Sagittarius": "Стрелец",
    "Capricorn": "Козерог", "Aquarius": "Водолей", "Pisces": "Рыбы",
}
PLANET_STEMS = {
    "Солнце": "солнц", "Луна": "лун", "Меркурий": "меркур",
    "Венера": "венер", "Марс": "марс", "Юпитер": "юпитер",
    "Сатурн": "сатурн", "Уран": "уран", "Нептун": "нептун",
    "Плутон": "плутон",
}
ASPECT_RU = {
    "conjunction": "соединение", "conj": "соединение",
    "соединение": "соединение", "sextile": "секстиль",
    "секстиль": "секстиль", "square": "квадрат", "квадрат": "квадрат",
    "trine": "трин", "трин": "трин", "opposition": "оппозиция",
    "opp": "оппозиция", "оппозиция": "оппозиция",
}
FACT_FIELDS = (
    "date_ref", "astro_fact", "planet_positions", "solar_houses",
    "major_aspects", "transit_interpretations", "period_timeline",
)
COPY_FIELDS = ("focus", "do", "avoid")
FORBIDDEN = (
    "вселенная", "энергия дня", "звезды говорят", "звёзды говорят",
    "доверься процессу", "будь собой", "в ближайшее время",
    "магия", "магический", "судьба", "предназначение", "ритуал",
)
WORD_LIMITS = {
    "focus": (28, 65),
    "do": (6, 24),
    "avoid": (5, 20),
}


class BatchError(ValueError):
    pass


def _json_load(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise BatchError(f"Не удалось прочитать JSON {path}: {exc}") from exc


def _json_write(path: Path, payload: Any, *, force: bool = False) -> None:
    if path.exists() and not force:
        raise BatchError(f"Файл уже существует; перезапись запрещена: {path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def _normalize(value: str) -> str:
    value = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"[^\w]+", " ", value, flags=re.UNICODE).strip()


def _word_count(value: str) -> int:
    return len(re.findall(r"[А-Яа-яЁёA-Za-z0-9]+(?:[-'][А-Яа-яЁёA-Za-z0-9]+)*", value))


def _has_specific_transit_anchor(focus: str, facts: dict[str, Any]) -> bool:
    text = focus.casefold()

    for event in facts.get("key_aspects") or []:
        if not isinstance(event, dict):
            continue
        title = str(event.get("title") or "")
        planets = [planet for planet in PLANET_STEMS if planet in title]
        aspect_raw = str(event.get("aspect") or "").casefold()
        aspect = ASPECT_RU.get(aspect_raw, aspect_raw)
        if aspect and any(PLANET_STEMS[planet] in text for planet in planets) and aspect in text:
            return True

    event = facts.get("key_event")
    if not isinstance(event, dict):
        return False
    event_planets = [
        event.get(key) for key in ("planet1", "planet2", "planet")
        if isinstance(event.get(key), str) and event.get(key).strip()
    ]
    aspect_raw = str(event.get("aspect") or "").casefold()
    aspect = ASPECT_RU.get(aspect_raw, aspect_raw)
    if aspect and any(PLANET_STEMS.get(planet, planet.casefold()) in text for planet in event_planets) and aspect in text:
        return True

    planet = event.get("planet")
    to_sign = event.get("to_sign")
    if isinstance(planet, str) and isinstance(to_sign, str):
        translated_sign = SIGN_RU.get(to_sign, to_sign)
        return PLANET_STEMS.get(planet, planet.casefold()) in text and translated_sign.casefold() in text
    return False


def _validate_copy(sign: str, copy: dict[str, Any], facts: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    normalized_copy: dict[str, str] = {}
    for field, (minimum, maximum) in WORD_LIMITS.items():
        value = copy.get(field)
        if not isinstance(value, str) or not value.strip():
            errors.append(f"{sign}.{field}: пустое или не строка")
            continue
        normalized = unicodedata.normalize("NFC", value)
        normalized = re.sub(r"[\u200B-\u200D\uFEFF]", "", normalized)
        normalized = re.sub(r"\s+", " ", normalized).strip()
        normalized_copy[field] = normalized
        count = _word_count(normalized)
        if not minimum <= count <= maximum:
            errors.append(f"{sign}.{field}: {count} слов, допустимо {minimum}–{maximum}")
        # Allow only Russian Cyrillic, ASCII digits, whitespace and punctuation.
        # This rejects Latin fragments, emoji and other writing systems.
        if any(
            not (
                char in "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"
                "абвгдеёжзийклмнопрстуфхцчшщъыьэюя"
                or char in "0123456789"
                or char.isspace()
                or unicodedata.category(char).startswith("P")
            )
            for char in normalized
        ):
            errors.append(f"{sign}.{field}: символы вне русского белого списка")
        lowered = normalized.casefold()
        for phrase in FORBIDDEN:
            if phrase in lowered:
                errors.append(f"{sign}.{field}: стоп-фраза «{phrase}»")
    if not _has_specific_transit_anchor(normalized_copy.get("focus", ""), facts):
        errors.append(f"{sign}.focus: нет связи с конкретным транзитным событием (планета и аспект/переход)")
    return errors


def compact_facts(source_item: dict[str, Any]) -> dict[str, Any]:
    """Select one sky snapshot, up to two ranked aspects and one timeline event."""
    positions = source_item.get("planet_positions")
    if not isinstance(positions, list):
        raise BatchError("planet_positions должен быть массивом")

    # A single compact sky snapshot; never send raw longitudes or unrelated planets.
    wanted = ("sun", "moon", "mercury", "venus", "mars")
    by_key = {
        item.get("key"): item for item in positions
        if isinstance(item, dict) and item.get("key") in wanted
    }
    missing = [key for key in wanted if key not in by_key]
    if missing:
        raise BatchError("Нет расчётных положений планет: " + ", ".join(missing))
    sky = {
        key: {
            "planet": by_key[key].get("name"),
            "sign": SIGN_RU.get(by_key[key].get("sign"), by_key[key].get("sign")),
            "retrograde": bool(by_key[key].get("retrograde", False)),
        }
        for key in wanted
    }

    # The source builder already ranks interpretations by relevance and orb.
    interpretations = source_item.get("transit_interpretations")
    if not isinstance(interpretations, list):
        raise BatchError("transit_interpretations должен быть массивом")
    key_aspects = []
    for item in interpretations[:2]:
        if isinstance(item, dict):
            key_aspects.append({
                "title": item.get("title"),
                "aspect": item.get("aspect"),
                "orb": item.get("orb"),
                "houses": item.get("houses"),
                "interpretation": item.get("interpretation"),
            })

    # One strongest timeline event, if the period has a timeline.
    timeline = source_item.get("period_timeline")
    key_event = None
    if isinstance(timeline, dict):
        for field in ("exact_aspect_events", "aspect_events", "exact_planet_ingresses", "planet_changes"):
            events = timeline.get(field)
            if isinstance(events, list) and events:
                event = events[0]
                if isinstance(event, dict):
                    allowed = (
                        "planet1", "planet2", "aspect", "exact_at", "closest_date",
                        "closest_orb", "phase", "house1_topic", "house2_topic",
                        "planet", "from_sign", "to_sign", "observed_on", "house_topic",
                    )
                    key_event = {key: event[key] for key in allowed if key in event}
                    break

    if not key_aspects and key_event is None:
        raise BatchError("Нет транзитных аспектов или событий для содержательного прогноза")

    return {
        "date_ref": source_item["date_ref"],
        "sky_snapshot": sky,
        "key_aspects": key_aspects,
        "key_event": key_event,
    }


def prepare(source: Path, period: str, output: Path, force: bool = False, sign: str | None = None) -> Path:
    if period not in PERIODS:
        raise BatchError(f"Неподдерживаемый период: {period}")
    if not source.is_file():
        raise BatchError(f"Не найден исходный файл: {source}")

    raw_bytes = source.read_bytes()
    try:
        horoscope = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise BatchError(f"Некорректный исходный horoscope JSON: {exc}") from exc

    if sign is not None and sign not in SIGNS:
        raise BatchError(f"Неизвестный знак: {sign}")
    selected_signs = (sign,) if sign else SIGNS
    missing_signs = [item for item in selected_signs if item not in horoscope]
    if missing_signs:
        raise BatchError("В исходном файле отсутствуют знаки: " + ", ".join(missing_signs))

    items = []
    period_dates = set()
    for sign in selected_signs:
        sign_data = horoscope[sign]
        if not isinstance(sign_data, dict) or period not in sign_data:
            raise BatchError(f"Нет периода {period} для знака {sign}")
        source_item = sign_data[period]
        if not isinstance(source_item, dict):
            raise BatchError(f"{sign}.{period} должен быть объектом")
        absent = [field for field in FACT_FIELDS if field not in source_item]
        if absent:
            raise BatchError(f"{sign}.{period}: отсутствуют поля фактов: {', '.join(absent)}")
        if not isinstance(source_item["date_ref"], str) or not source_item["date_ref"].strip():
            raise BatchError(f"{sign}.{period}: пустой date_ref")
        period_dates.add(source_item["date_ref"])
        items.append({
            "sign": sign,
            "period": period,
            "facts": compact_facts(source_item),
        })

    if len(period_dates) != 1:
        raise BatchError(f"У знаков разные даты периода: {sorted(period_dates)}")

    payload = {
        "schemaVersion": 1,
        "status": "ready_for_generation",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "period": period,
        "cadence": PERIODS[period]["cadence"],
        "periodLabel": PERIODS[period]["label"],
        "periodRange": next(iter(period_dates)),
        "source": {
            "file": source.name,
            "sha256": hashlib.sha256(raw_bytes).hexdigest(),
        },
        "itemCount": len(items),
        "items": items,
    }
    _json_write(output, payload, force=force)
    return output


def validate_and_build(input_path: Path, response_path: Path, output: Path,
                       force: bool = False) -> Path:
    source = _json_load(input_path)
    response = _json_load(response_path)
    if source.get("schemaVersion") != 1 or source.get("status") != "ready_for_generation":
        raise BatchError("Неподдерживаемая или уже обработанная входная схема")
    period = source.get("period")
    if period not in PERIODS:
        raise BatchError(f"Неизвестный период во входном пакете: {period}")

    if isinstance(response, dict) and "items" in response:
        response_items = response["items"]
    else:
        response_items = response
    if not isinstance(response_items, list):
        raise BatchError("Ответ модели должен быть массивом items")

    by_sign: dict[str, dict[str, Any]] = {}
    for item in response_items:
        if not isinstance(item, dict):
            raise BatchError("Каждый элемент ответа должен быть объектом")
        sign = item.get("sign")
        if sign not in SIGNS:
            raise BatchError(f"Неизвестный знак в ответе: {sign!r}")
        if sign in by_sign:
            raise BatchError(f"Повтор знака в ответе: {sign}")
        by_sign[sign] = item

    expected_signs = [item.get("sign") for item in source.get("items", [])]
    if not expected_signs or len(expected_signs) != len(set(expected_signs)):
        raise BatchError("В исходном пакете должны быть уникальные знаки")
    missing = [sign for sign in expected_signs if sign not in by_sign]
    extra = [sign for sign in by_sign if sign not in expected_signs]
    if missing or extra:
        raise BatchError(f"Неполный пакет: отсутствуют {missing}; лишние {extra}")

    facts_by_sign = {item["sign"]: item["facts"] for item in source["items"]}
    all_errors: list[str] = []
    normalized_texts: dict[str, str] = {}
    validated = []
    for sign in expected_signs:
        item = by_sign[sign]
        copy = {field: item.get(field) for field in COPY_FIELDS}
        all_errors.extend(_validate_copy(sign, copy, facts_by_sign[sign]))
        for field, value in copy.items():
            if isinstance(value, str):
                key = _normalize(value)
                if key in normalized_texts:
                    all_errors.append(
                        f"Дубль {sign}.{field} совпадает с {normalized_texts[key]}"
                    )
                else:
                    normalized_texts[key] = f"{sign}.{field}"
        validated.append({"sign": sign, **copy})

    if all_errors:
        raise BatchError("Проверка пакета не пройдена:\n- " + "\n- ".join(all_errors))

    candidate = {
        "schemaVersion": 1,
        "status": "needs_editorial_review",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "period": period,
        "cadence": PERIODS[period]["cadence"],
        "periodRange": source["periodRange"],
        "source": source["source"],
        "itemCount": len(validated),
        "items": [
            {
                "sign": item["sign"],
                "period": period,
                "date_ref": facts_by_sign[item["sign"]]["date_ref"],
                "facts": facts_by_sign[item["sign"]],
                "copy": {field: item[field] for field in COPY_FIELDS},
                "editorialStatus": "pending",
            }
            for item in validated
        ],
        "publication": {
            "approved": False,
            "approvedAt": None,
            "published": False,
        },
    }
    _json_write(output, candidate, force=force)
    return output


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    prep = commands.add_parser("prepare", help="Подготовить факты для одного периода")
    prep.add_argument("--source", type=Path, required=True, help="Существующий horoscope.json")
    prep.add_argument("--period", choices=tuple(PERIODS), required=True)
    prep.add_argument("--sign", choices=SIGNS, help="Ограничить подготовку одним знаком для контролируемого теста")
    prep.add_argument("--output", type=Path, required=True)
    prep.add_argument("--force", action="store_true", help="Разрешить перезапись только выходного файла")

    validate = commands.add_parser("validate", help="Проверить ответ модели и собрать candidate")
    validate.add_argument("--input", type=Path, required=True, help="Пакет, созданный командой prepare")
    validate.add_argument("--response", type=Path, required=True, help="JSON-ответ модели")
    validate.add_argument("--output", type=Path, required=True)
    validate.add_argument("--force", action="store_true", help="Разрешить перезапись только выходного файла")

    args = parser.parse_args()
    try:
        if args.command == "prepare":
            result = prepare(args.source, args.period, args.output, args.force, args.sign)
        else:
            result = validate_and_build(args.input, args.response, args.output, args.force)
    except BatchError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
