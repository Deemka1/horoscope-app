"""One-sign Qwen forecast pilot. Never publishes or modifies production forecasts.

Default mode prints a compact factual payload. Pass --call-qwen to make one
explicit Qwen API request. API credentials are read only from environment vars.
"""
from __future__ import annotations

import argparse
import json
import os
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any

from astro_engine import (
    RUN_AT,
    SIGN_ORDER,
    SIGN_RU,
    build_period_timeline,
    get_cached_astro_data,
    get_period_info,
    get_period_sample_dates,
)
from forecast_composer import compose_forecast
from forecast_event_adapter import adapt_period_timeline

MAX_EVENT_TEXT = 520
MAX_OUTPUT_TOKENS = 450
PILOT_PERIOD = "next_week"


def _normalize_sign(value: str) -> str:
    value = value.strip()
    for sign in SIGN_ORDER:
        if value.lower() in (sign.lower(), SIGN_RU[sign].lower()):
            return sign
    raise ValueError(f"Unsupported zodiac sign: {value}")


def build_pilot_payload(
    as_of: date,
    sign_value: str = "Aries",
    max_events: int = 3,
) -> dict[str, Any]:
    """Calculate one sign's upcoming week and retain only its strongest events."""
    if not isinstance(as_of, date):
        raise TypeError("as_of must be a datetime.date")
    if not 1 <= max_events <= 3:
        raise ValueError("max_events must be between 1 and 3")

    sign = _normalize_sign(sign_value)
    period_start, period_end, sample_anchor = get_period_info(as_of, PILOT_PERIOD)
    sample_dates = get_period_sample_dates(
        period_start, period_end, PILOT_PERIOD, sample_anchor
    )
    astro_samples = [get_cached_astro_data(day) for day in sample_dates]
    timeline = build_period_timeline(sign, sample_dates, astro_samples)
    events = adapt_period_timeline(
        SIGN_RU[sign], period_start, period_end, timeline, period="week"
    )

    # Reuse the production event-ranking/selection logic; the fallback is only
    # a guard for the selector and is never sent to Qwen.
    selected_preview = compose_forecast(
        sign=SIGN_RU[sign],
        period="week",
        period_start=period_start.isoformat(),
        period_end=period_end.isoformat(),
        events=events,
        fallback={
            "overview": "Неделя без выделенных транзитных событий.",
            "recommendation": "Сохраняй гибкость в планах.",
            "caution": "Не делай поспешных выводов.",
        },
        max_events=max_events,
    )
    selected_ids = {item["source_id"] for item in selected_preview["source_events"]}
    selected_events = []
    for event in events:
        if event["source_id"] not in selected_ids:
            continue
        selected_events.append({
            "id": event["source_id"],
            "date": event["date"],
            "type": event["event_type"],
            "title": event["title"],
            "fact_interpretation": event["interpretation"][:MAX_EVENT_TEXT],
        })

    if not selected_events:
        raise ValueError(
            "No significant calculated events were found for this sign and week; "
            "Qwen was not called."
        )

    return {
        "schema_version": 1,
        "sign": SIGN_RU[sign],
        "period": "week",
        "period_start": period_start.isoformat(),
        "period_end": period_end.isoformat(),
        "timezone": "Europe/Moscow",
        "events": selected_events,
        "event_count": len(selected_events),
    }


def build_messages(payload: dict[str, Any]) -> list[dict[str, str]]:
    """Build a short prompt; only selected, engine-derived facts go to the model."""
    system = (
        "Ты автор астрологических прогнозов Astro. Пиши на естественном русском, "
        "обращайся к читателю на «ты». Используй ТОЛЬКО переданные события и их "
        "интерпретации. Не рассчитывай и не придумывай планеты, аспекты, даты, "
        "дома или обстоятельства жизни. Не обещай неизбежных событий. Не "
        "перечисляй события сухим списком: создай цельный прогноз на неделю. "
        "Не добавляй общие фразы ради объёма. Верни только JSON с полями "
        "forecast, recommendation, caution, why, source_event_ids. "
        "forecast — 500–750 знаков; recommendation — 120–220 знаков; "
        "caution — 100–180 знаков; why — одно короткое предложение, связывающее "
        "текст с фактами. source_event_ids — точные id использованных событий."
    )
    user = (
        "Подготовь тестовый недельный прогноз по этим данным. "
        "Не используй сведения вне JSON.\n"
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    )
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def validate_qwen_result(result: Any, allowed_event_ids: set[str]) -> dict[str, Any]:
    if not isinstance(result, dict):
        raise ValueError("Qwen response must be a JSON object")
    required = ("forecast", "recommendation", "caution", "why")
    for field in required:
        value = result.get(field)
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"Qwen response has a missing or empty {field}")
    ids = result.get("source_event_ids")
    if not isinstance(ids, list) or not ids:
        raise ValueError("Qwen response must cite at least one source_event_id")
    if any(not isinstance(item, str) or item not in allowed_event_ids for item in ids):
        raise ValueError("Qwen cited an event ID that was not supplied")
    if len(result["forecast"]) > 900:
        raise ValueError("Qwen forecast exceeds the pilot length limit")
    if len(result["recommendation"]) > 300 or len(result["caution"]) > 240:
        raise ValueError("Qwen advice fields exceed the pilot length limit")
    return {**result, "source_event_ids": list(dict.fromkeys(ids))}


def call_qwen(messages: list[dict[str, str]]) -> tuple[dict[str, Any], dict[str, Any]]:
    api_key = os.environ.get("QWEN_API_KEY", "").strip()
    base_url = os.environ.get("QWEN_BASE_URL", "").strip().rstrip("/")
    model = os.environ.get("QWEN_MODEL", "").strip()
    free_quota_confirmed = os.environ.get("QWEN_FREE_QUOTA_CONFIRMED") == "1"
    if not free_quota_confirmed:
        raise RuntimeError(
            "Set QWEN_FREE_QUOTA_CONFIRMED=1 only after confirming that the selected "
            "model has remaining free quota and pay-as-you-go billing cannot start. "
            "No request was sent."
        )
    if not api_key or not base_url or not model:
        raise RuntimeError(
            "Set QWEN_API_KEY, QWEN_BASE_URL and QWEN_MODEL. "
            "No request was sent."
        )

    body = {
        "model": model,
        "messages": messages,
        "temperature": 0.65,
        "max_tokens": MAX_OUTPUT_TOKENS,
        "response_format": {"type": "json_object"},
    }
    request = urllib.request.Request(
        base_url + "/chat/completions",
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={
            "Authorization": "Bearer " + api_key,
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            raw = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        # Never print request headers or credentials.
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Qwen API returned HTTP {exc.code}: {detail}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Qwen API connection failed: {exc.reason}") from exc

    envelope = json.loads(raw)
    content = envelope["choices"][0]["message"]["content"]
    if not isinstance(content, str):
        raise ValueError("Qwen returned an unsupported message content format")
    try:
        parsed = json.loads(content)
    except json.JSONDecodeError as exc:
        raise ValueError("Qwen did not return valid JSON") from exc
    usage = envelope.get("usage") or {}
    metadata = {
        "model": envelope.get("model", model),
        "prompt_tokens": usage.get("prompt_tokens"),
        "completion_tokens": usage.get("completion_tokens"),
        "total_tokens": usage.get("total_tokens"),
    }
    return parsed, metadata


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--as-of", type=date.fromisoformat, default=RUN_AT.date())
    parser.add_argument("--sign", default="Aries")
    parser.add_argument("--max-events", type=int, default=3)
    parser.add_argument("--call-qwen", action="store_true",
                        help="Make one explicit Qwen API call; otherwise dry-run only.")
    parser.add_argument("--output", help="Optional local JSON output path; never production.")
    args = parser.parse_args()

    payload = build_pilot_payload(args.as_of, args.sign, args.max_events)
    result: dict[str, Any] = {"input": payload, "mode": "dry_run"}
    if args.call_qwen:
        raw_result, usage = call_qwen(build_messages(payload))
        checked = validate_qwen_result(
            raw_result, {event["id"] for event in payload["events"]}
        )
        result = {
            "input": payload,
            "mode": "qwen_pilot",
            "model_usage": usage,
            "candidate": checked,
            "published": False,
        }

    rendered = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        Path(args.output).write_text(rendered, encoding="utf-8")
    print(rendered, end="")


if __name__ == "__main__":
    main()
