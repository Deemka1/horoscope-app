"""Build a non-publishing preview of 12 daily, weekly, and monthly forecasts.

This command reads the current horoscope.json only for reviewed fallback copy.
It never writes production JSON and never changes the scheduled workflow.
"""
import argparse
import json
import sys
from datetime import date
from pathlib import Path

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


PREVIEW_PERIODS = (
    ("today", "day"),
    ("this_week", "week"),
    ("this_month", "month"),
)


def _validate_copy_overrides(copy_overrides):
    """Validate optional editorial candidates without changing source fallback data."""
    if copy_overrides is None:
        return {}
    if not isinstance(copy_overrides, dict):
        raise ValueError("copy_overrides must be an object")

    allowed_signs = {sign.lower() for sign in SIGN_ORDER}
    allowed_periods = {source for source, _ in PREVIEW_PERIODS}
    allowed_fields = {"focus", "do", "avoid"}
    for sign_key, periods in copy_overrides.items():
        if sign_key not in allowed_signs or not isinstance(periods, dict):
            raise ValueError(f"Unsupported copy override sign: {sign_key}")
        for source_period, fields in periods.items():
            if source_period not in allowed_periods or not isinstance(fields, dict):
                raise ValueError(
                    f"Unsupported copy override period: {sign_key}.{source_period}"
                )
            for field, value in fields.items():
                if field not in allowed_fields:
                    raise ValueError(
                        f"Unsupported copy override field: {sign_key}.{source_period}.{field}"
                    )
                if not isinstance(value, str) or not value.strip():
                    raise ValueError(
                        f"Copy override must be non-empty text: {sign_key}.{source_period}.{field}"
                    )
    return copy_overrides


def _fallback_for(dataset, sign_key, source_period, copy_overrides=None):
    try:
        source = dataset[sign_key][source_period]
        candidate = copy_overrides.get(sign_key, {}).get(source_period, {})
        return {
            "overview": candidate.get("focus", source["focus"]),
            "recommendation": candidate.get("do", source["do"]),
            "caution": candidate.get("avoid", source["avoid"]),
        }
    except (KeyError, TypeError) as exc:
        raise ValueError(
            f"Missing reviewed fallback copy for {sign_key}.{source_period}"
        ) from exc


def build_forecast_preview(as_of_date, fallback_dataset, copy_overrides=None):
    """Build 36 forecasts in memory without publishing or writing repository data."""
    if not isinstance(as_of_date, date):
        raise TypeError("as_of_date must be a datetime.date value")
    if not isinstance(fallback_dataset, dict):
        raise ValueError("fallback_dataset must be an object")
    copy_overrides = _validate_copy_overrides(copy_overrides)

    forecasts = []
    for sign in SIGN_ORDER:
        sign_key = sign.lower()
        for source_period, composer_period in PREVIEW_PERIODS:
            period_start, period_end, _ = get_period_info(as_of_date, source_period)
            sample_dates = get_period_sample_dates(
                period_start, period_end, source_period, as_of_date
            )
            astro_samples = [
                get_cached_astro_data(sample_date) for sample_date in sample_dates
            ]
            timeline = build_period_timeline(sign, sample_dates, astro_samples)
            events = adapt_period_timeline(
                SIGN_RU[sign], period_start, period_end, timeline,
                period=composer_period,
            )
            forecast = compose_forecast(
                sign=SIGN_RU[sign],
                period=composer_period,
                period_start=period_start.isoformat(),
                period_end=period_end.isoformat(),
                events=events,
                fallback=_fallback_for(fallback_dataset, sign_key, source_period, copy_overrides),
                max_events={"day": 1, "week": 2, "month": 3}[composer_period],
            )
            # Apply editorial candidates to the final composed copy, not only to
            # fallback text. Transit-driven forecasts otherwise bypass overrides.
            candidate = copy_overrides.get(sign_key, {}).get(source_period, {})
            field_map = {"focus": "overview", "do": "recommendation", "avoid": "caution"}
            for source_field, output_field in field_map.items():
                if source_field in candidate:
                    forecast[output_field] = candidate[source_field].strip()
            forecasts.append(forecast)

    return {
        "schema_version": 1,
        "as_of_date": as_of_date.isoformat(),
        "forecast_count": len(forecasts),
        "forecasts": forecasts,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--as-of",
        type=date.fromisoformat,
        default=RUN_AT.date(),
        help="Reference date in YYYY-MM-DD format (default: current Moscow date)",
    )
    parser.add_argument(
        "--source",
        default="horoscope.json",
        help="JSON file containing reviewed fallback copy",
    )
    parser.add_argument(
        "--copy-overrides",
        help="Optional JSON file with non-production editorial copy candidates",
    )
    parser.add_argument(
        "--output",
        help="Optional output path. Without it, JSON is written to stdout only.",
    )
    args = parser.parse_args()

    fallback_dataset = json.loads(
        Path(args.source).read_text(encoding="utf-8")
    )
    copy_overrides = (
        json.loads(Path(args.copy_overrides).read_text(encoding="utf-8"))
        if args.copy_overrides else None
    )
    preview = build_forecast_preview(
        args.as_of, fallback_dataset, copy_overrides=copy_overrides
    )
    rendered = json.dumps(preview, ensure_ascii=False, indent=2)

    if args.output:
        Path(args.output).write_text(rendered + "\n", encoding="utf-8")
        print(
            f"Built {preview['forecast_count']} non-published forecasts "
            f"for {args.as_of.isoformat()} -> {args.output}",
            file=sys.stderr,
        )
    else:
        print(rendered)


if __name__ == "__main__":
    main()
