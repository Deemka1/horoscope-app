"""Append-only storage for reviewed/composed horoscope forecasts.

This module is deliberately not wired into the publishing workflow yet. A caller
must explicitly opt in after the preview has passed editorial and schema checks.
Existing forecast records are immutable: a duplicate identity is rejected.
"""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from typing import Any

VALID_SIGNS = {
    "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
    "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы",
}
VALID_PERIODS = {"day", "week", "month"}


def forecast_key(forecast: dict[str, Any]) -> str:
    """Stable identity for one sign and exact calendar period."""
    sign = forecast.get("sign")
    period = forecast.get("period")
    start = forecast.get("period_start")
    end = forecast.get("period_end")
    if sign not in VALID_SIGNS:
        raise ValueError(f"Unknown forecast sign: {sign!r}")
    if period not in VALID_PERIODS:
        raise ValueError(f"Unknown forecast period: {period!r}")
    if not isinstance(start, str) or not isinstance(end, str):
        raise ValueError("Forecast period dates must be ISO date strings")
    from datetime import date
    try:
        date.fromisoformat(start)
        date.fromisoformat(end)
    except ValueError as exc:
        raise ValueError("Forecast period dates must use YYYY-MM-DD") from exc
    if start > end:
        raise ValueError("Forecast period_start must not be after period_end")
    return "|".join((sign, period, start, end))


def validate_forecast(forecast: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(forecast, dict):
        raise ValueError("Forecast must be an object")
    required = ("overview", "recommendation", "caution", "composition")
    for field in required:
        if not isinstance(forecast.get(field), str) or not forecast[field].strip():
            raise ValueError(f"Forecast {field} must be a non-empty string")
    events = forecast.get("source_events")
    if not isinstance(events, list):
        raise ValueError("Forecast source_events must be a list")
    ids = []
    for event in events:
        if not isinstance(event, dict) or not isinstance(event.get("source_id"), str) or not event["source_id"].strip():
            raise ValueError("Every source event must have a non-empty source_id")
        ids.append(event["source_id"])
    if len(ids) != len(set(ids)):
        raise ValueError("Forecast source event IDs must be unique")
    forecast_key(forecast)
    return dict(forecast)


def append_forecasts(
    path: str | Path,
    forecasts: list[dict[str, Any]],
    *,
    generated_at: str,
    engine_version: str,
    editorial_version: str,
) -> dict[str, Any]:
    """Append a batch atomically; refuse any key already present in the archive."""
    if not isinstance(forecasts, list) or not forecasts:
        raise ValueError("forecasts must be a non-empty list")
    for name, value in (
        ("generated_at", generated_at),
        ("engine_version", engine_version),
        ("editorial_version", editorial_version),
    ):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{name} must be a non-empty string")

    records = [validate_forecast(item) for item in forecasts]
    keys = [forecast_key(item) for item in records]
    if len(keys) != len(set(keys)):
        raise ValueError("Batch contains duplicate forecast identities")

    archive_path = Path(path)
    archive_path.parent.mkdir(parents=True, exist_ok=True)
    if archive_path.exists():
        archive = json.loads(archive_path.read_text(encoding="utf-8"))
    else:
        archive = {"schema_version": 1, "records": {}}
    if not isinstance(archive, dict) or archive.get("schema_version") != 1 or not isinstance(archive.get("records"), dict):
        raise ValueError("Unsupported or malformed forecast archive")
    existing = set(archive["records"])
    conflicts = sorted(existing.intersection(keys))
    if conflicts:
        raise ValueError("Immutable forecast already archived: " + ", ".join(conflicts))

    for key, forecast in zip(keys, records):
        archive["records"][key] = {
            "generated_at": generated_at,
            "engine_version": engine_version,
            "editorial_version": editorial_version,
            "forecast": forecast,
        }

    # Write to a sibling temporary file and atomically replace the destination.
    fd, temp_name = tempfile.mkstemp(prefix=archive_path.name + ".", suffix=".tmp", dir=archive_path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(archive, handle, ensure_ascii=False, indent=2, sort_keys=True)
            handle.write("\n")
        os.replace(temp_name, archive_path)
    except Exception:
        try:
            os.unlink(temp_name)
        except FileNotFoundError:
            pass
        raise
    return {"added": len(records), "total": len(archive["records"]), "keys": keys}
