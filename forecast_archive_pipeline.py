"""Safe, explicit staging writer for composed forecast previews.

Dry-run is the default. Writing requires the explicit --write flag and a
separate archive path. This module is not connected to any scheduled workflow.
"""
from __future__ import annotations

import argparse
import json
from datetime import date, datetime
from pathlib import Path
from typing import Any

from forecast_approval import preview_digest, validate_approval_manifest
from forecast_archive import (
    VALID_PERIODS,
    VALID_SIGNS,
    append_forecasts,
    forecast_key,
    validate_forecast,
)

VALID_EVENT_TYPES = {
    "exact_aspect",
    "exact_ingress",
    "exact_station",
    "sampled_aspect_window",
}
VALID_COMPOSITIONS = {"transit_driven", "reviewed_fallback"}
PROTECTED_FILENAMES = {"horoscope.json", "monthly_forecasts.json"}


def validate_preview(preview: dict[str, Any]) -> list[dict[str, Any]]:
    """Validate a complete 12-sign × 3-period preview before it can be archived."""
    if not isinstance(preview, dict) or preview.get("schema_version") != 1:
        raise ValueError("Unsupported or malformed forecast preview schema")
    raw_as_of = preview.get("as_of_date")
    try:
        as_of = date.fromisoformat(raw_as_of)
    except (TypeError, ValueError) as exc:
        raise ValueError("Preview as_of_date must use YYYY-MM-DD") from exc
    if as_of.isoformat() != raw_as_of:
        raise ValueError("Preview as_of_date must use canonical YYYY-MM-DD")
    from datetime import timedelta
    month_start = as_of.replace(day=1)
    if month_start.month == 12:
        next_month = month_start.replace(year=month_start.year + 1, month=1)
    else:
        next_month = month_start.replace(month=month_start.month + 1)
    expected_ranges = {
        "day": (as_of, as_of),
        "week": (
            as_of - timedelta(days=as_of.weekday()),
            as_of - timedelta(days=as_of.weekday()) + timedelta(days=6),
        ),
        "month": (month_start, next_month - timedelta(days=1)),
    }

    forecasts = preview.get("forecasts")
    if not isinstance(forecasts, list) or preview.get("forecast_count") != len(forecasts):
        raise ValueError("Preview forecast_count does not match its forecasts list")
    if len(forecasts) != len(VALID_SIGNS) * len(VALID_PERIODS):
        raise ValueError("Preview must contain exactly 36 forecasts")

    expected = {(sign, period) for sign in VALID_SIGNS for period in VALID_PERIODS}
    actual = set()
    keys = set()
    for item in forecasts:
        forecast = validate_forecast(item)
        for field in ("overview", "recommendation", "caution"):
            copy = forecast[field].strip()
            if copy.endswith(("…", "...")):
                raise ValueError(
                    f"{forecast_key(forecast)}: {field} ends with an ellipsis; "
                    "incomplete forecast copy is not publishable"
                )
            if not copy.endswith((".", "!", "?", "»", '"', "”", ")")):
                raise ValueError(
                    f"{forecast_key(forecast)}: {field} must end with completed sentence punctuation"
                )
        if len(forecast["overview"]) > 175:
            raise ValueError(
                f"{forecast_key(forecast)}: overview exceeds the 175-character production limit"
            )
        sign, period = forecast["sign"], forecast["period"]
        pair = (sign, period)
        if pair not in expected or pair in actual:
            raise ValueError(f"Unexpected or duplicate sign/period pair: {pair}")
        actual.add(pair)

        key = forecast_key(forecast)
        if key in keys:
            raise ValueError(f"Duplicate forecast identity: {key}")
        keys.add(key)

        if forecast.get("composition") not in VALID_COMPOSITIONS:
            raise ValueError(f"{key}: unsupported composition type")
        start = date.fromisoformat(forecast["period_start"])
        end = date.fromisoformat(forecast["period_end"])
        if start.isoformat() != forecast["period_start"] or end.isoformat() != forecast["period_end"]:
            raise ValueError(f"{key}: period dates must use canonical YYYY-MM-DD")
        if (start, end) != expected_ranges[period]:
            expected_start, expected_end = expected_ranges[period]
            raise ValueError(
                f"{key}: period dates must match {expected_start.isoformat()} through {expected_end.isoformat()}"
            )
        if forecast["composition"] == "transit_driven" and not forecast["source_events"]:
            raise ValueError(f"{key}: transit_driven forecast must contain source events")
        if forecast["composition"] == "reviewed_fallback" and forecast["source_events"]:
            raise ValueError(f"{key}: reviewed_fallback forecast must not contain source events")
        for event in forecast["source_events"]:
            if event.get("event_type") not in VALID_EVENT_TYPES:
                raise ValueError(f"{key}: unsupported source event type")
            event_date = event.get("date")
            if not isinstance(event_date, str):
                raise ValueError(f"{key}: source event date must be a string")
            try:
                if len(event_date) == 10:
                    event_day = date.fromisoformat(event_date)
                    if event_day.isoformat() != event_date:
                        raise ValueError
                else:
                    event_timestamp = datetime.fromisoformat(event_date.replace("Z", "+00:00"))
                    event_day = event_timestamp.date()
                    if event_timestamp.tzinfo is None or event_timestamp.utcoffset() is None:
                        raise ValueError
            except ValueError as exc:
                raise ValueError(
                    f"{key}: source event date must be YYYY-MM-DD or timezone-aware ISO 8601: {event_date!r}"
                ) from exc
            if not start <= event_day <= end:
                raise ValueError(f"{key}: source event date is outside forecast period")

    if actual != expected:
        missing = sorted(expected - actual)
        raise ValueError(f"Preview is missing sign/period pairs: {missing}")
    return forecasts


def _validate_metadata(generated_at: str, engine_version: str, editorial_version: str) -> None:
    for name, value in (
        ("generated_at", generated_at),
        ("engine_version", engine_version),
        ("editorial_version", editorial_version),
    ):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{name} must be a non-empty string")
    try:
        timestamp = datetime.fromisoformat(generated_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("generated_at must be an ISO 8601 timestamp") from exc
    if timestamp.tzinfo is None or timestamp.utcoffset() is None:
        raise ValueError("generated_at must include a timezone offset")


def inspect_archive_target(path: str | Path, forecasts: list[dict[str, Any]]) -> dict[str, Any]:
    """Check archive schema and identity conflicts without writing any files."""
    archive_path = Path(path)
    if archive_path.name in PROTECTED_FILENAMES:
        raise ValueError(f"Refusing to use protected production file: {archive_path.name}")

    if archive_path.exists():
        try:
            archive = json.loads(archive_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError("Existing archive cannot be read as valid JSON") from exc
        if (
            not isinstance(archive, dict)
            or archive.get("schema_version") != 1
            or not isinstance(archive.get("records"), dict)
        ):
            raise ValueError("Unsupported or malformed existing forecast archive")
        existing_keys = set(archive["records"])
    else:
        existing_keys = set()

    incoming_keys = [forecast_key(item) for item in forecasts]
    conflicts = sorted(existing_keys.intersection(incoming_keys))
    if conflicts:
        raise ValueError(
            "Immutable forecast identities already exist in archive: "
            + ", ".join(conflicts)
        )
    return {
        "archive_path": str(archive_path),
        "archive_exists": archive_path.exists(),
        "existing_records": len(existing_keys),
        "incoming_records": len(forecasts),
        "resulting_records": len(existing_keys) + len(forecasts),
    }


def archive_preview(
    preview: dict[str, Any],
    archive_path: str | Path,
    *,
    generated_at: str,
    engine_version: str,
    editorial_version: str,
    write: bool = False,
    approval: dict[str, Any] | None = None,
    preview_sha256: str | None = None,
) -> dict[str, Any]:
    """Validate and inspect a preview; append only when write=True is explicit."""
    _validate_metadata(generated_at, engine_version, editorial_version)
    forecasts = validate_preview(preview)
    plan = inspect_archive_target(archive_path, forecasts)

    if not write:
        return {"mode": "dry_run", **plan}

    if approval is None:
        raise ValueError("An explicit editorial approval manifest is required for --write")
    if not preview_sha256:
        raise ValueError("The original preview SHA-256 is required for --write")
    approval_result = validate_approval_manifest(
        approval, digest=preview_sha256, forecasts=forecasts
    )

    result = append_forecasts(
        archive_path,
        forecasts,
        generated_at=generated_at,
        engine_version=engine_version,
        editorial_version=editorial_version,
    )
    return {"mode": "write", **plan, **result, "approval": approval_result}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Non-publishing forecast preview JSON")
    parser.add_argument("--archive", required=True, help="Separate archive JSON path")
    parser.add_argument("--generated-at", required=True, help="ISO 8601 timestamp with timezone")
    parser.add_argument("--engine-version", required=True)
    parser.add_argument("--editorial-version", required=True)
    parser.add_argument(
        "--approval",
        help="Editorial approval JSON created from this exact preview",
    )
    parser.add_argument(
        "--write",
        action="store_true",
        help="Explicitly append to the archive. Without this flag, the command is dry-run only.",
    )
    args = parser.parse_args()

    raw_preview = Path(args.input).read_bytes()
    preview = json.loads(raw_preview.decode("utf-8"))
    approval = (
        json.loads(Path(args.approval).read_text(encoding="utf-8"))
        if args.approval else None
    )
    result = archive_preview(
        preview,
        args.archive,
        generated_at=args.generated_at,
        engine_version=args.engine_version,
        editorial_version=args.editorial_version,
        write=args.write,
        approval=approval,
        preview_sha256=preview_digest(raw_preview),
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
