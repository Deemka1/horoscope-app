"""Safely promote approved new-engine copy into the existing horoscope.json schema.

The default mode is a dry run. Production writes require an explicit --write flag
and a hash-bound approval manifest covering every forecast in the exact preview.
Only focus/do/avoid for today/this_week/this_month are replaced; all astronomy
fields and other periods are preserved byte-for-byte at the JSON-value level.
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import tempfile
from pathlib import Path
from typing import Any

from astro_engine import SIGN_RU
from forecast_approval import preview_digest, validate_approval_manifest
from forecast_archive_pipeline import validate_preview


SIGN_KEY_BY_RU = {russian: english.lower() for english, russian in SIGN_RU.items()}
PERIOD_KEY = {"day": "today", "week": "this_week", "month": "this_month"}
COPY_FIELD_MAP = {
    "overview": "focus",
    "recommendation": "do",
    "caution": "avoid",
}


def build_promoted_dataset(
    production_data: dict[str, Any],
    preview: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, int]]:
    """Return a copy of production data with only the 36 reviewed copy fields replaced."""
    forecasts = validate_preview(preview)
    if len(forecasts) != 36:
        raise ValueError(f"Expected exactly 36 forecasts, got {len(forecasts)}")
    if not isinstance(production_data, dict):
        raise ValueError("Production horoscope data must be an object")

    expected_signs = set(SIGN_KEY_BY_RU.values())
    actual_signs = set(production_data) - {"meta"}
    if actual_signs != expected_signs:
        raise ValueError("Production horoscope sign coverage is incomplete or unexpected")

    updated = copy.deepcopy(production_data)
    counts = {"forecasts": 0, "fields": 0}
    seen = set()

    for item in forecasts:
        sign_key = SIGN_KEY_BY_RU.get(item["sign"])
        period_key = PERIOD_KEY.get(item["period"])
        if sign_key is None or period_key is None:
            raise ValueError(f"Unsupported forecast target: {item['sign']} / {item['period']}")
        identity = (sign_key, period_key)
        if identity in seen:
            raise ValueError(f"Duplicate forecast target: {sign_key}.{period_key}")
        seen.add(identity)

        sign_data = updated.get(sign_key)
        if not isinstance(sign_data, dict) or period_key not in sign_data:
            raise ValueError(f"Production data is missing {sign_key}.{period_key}")
        target = sign_data[period_key]
        if not isinstance(target, dict):
            raise ValueError(f"Production target {sign_key}.{period_key} must be an object")

        for source_field, target_field in COPY_FIELD_MAP.items():
            value = item.get(source_field)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(
                    f"Forecast {item['sign']}.{item['period']} has empty {source_field}"
                )
            limit = {"overview": 175, "recommendation": 175, "caution": 145}[source_field]
            if len(value.strip()) > limit:
                raise ValueError(
                    f"Forecast {item['sign']}.{item['period']}.{source_field} "
                    f"exceeds production limit of {limit} characters: {len(value.strip())}"
                )
            target[target_field] = value.strip()
            counts["fields"] += 1
        counts["forecasts"] += 1

    expected_targets = {
        (sign, period)
        for sign in expected_signs
        for period in PERIOD_KEY.values()
    }
    if seen != expected_targets:
        raise ValueError("Preview does not cover every sign and day/week/month target")
    return updated, counts


def promote_file(
    production_path: str | Path,
    preview_path: str | Path,
    approval_path: str | Path | None = None,
    *,
    write: bool = False,
) -> dict[str, int]:
    """Validate a preview and optionally atomically promote its approved copy."""
    production_path = Path(production_path)
    preview_path = Path(preview_path)
    raw_preview = preview_path.read_bytes()
    preview = json.loads(raw_preview.decode("utf-8"))
    production_data = json.loads(production_path.read_text(encoding="utf-8"))
    updated, counts = build_promoted_dataset(production_data, preview)

    if write:
        if production_path.name != "horoscope.json":
            raise ValueError("Production writes are restricted to horoscope.json")
        if approval_path is None:
            raise ValueError("--write requires an explicit --approval manifest")
        manifest = json.loads(Path(approval_path).read_text(encoding="utf-8"))
        validate_approval_manifest(
            manifest,
            digest=preview_digest(raw_preview),
            forecasts=validate_preview(preview),
        )
        production_path.parent.mkdir(parents=True, exist_ok=True)
        fd, temp_name = tempfile.mkstemp(
            prefix=production_path.name + ".",
            suffix=".tmp",
            dir=production_path.parent,
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                json.dump(updated, handle, ensure_ascii=False, indent=2)
                handle.write("\n")
            os.replace(temp_name, production_path)
        except Exception:
            try:
                os.unlink(temp_name)
            except FileNotFoundError:
                pass
            raise
    return counts


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--production", default="horoscope.json")
    parser.add_argument("--preview", required=True)
    parser.add_argument("--approval")
    parser.add_argument(
        "--write",
        action="store_true",
        help="Atomically write approved copy to horoscope.json; dry-run is the default",
    )
    args = parser.parse_args()
    counts = promote_file(
        args.production,
        args.preview,
        args.approval,
        write=args.write,
    )
    mode = "written" if args.write else "dry_run"
    print(json.dumps({"mode": mode, **counts}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
