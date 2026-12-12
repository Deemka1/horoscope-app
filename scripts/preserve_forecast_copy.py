#!/usr/bin/env python3
"""Preserve reviewed editorial copy while refreshing astronomical data."""
from __future__ import annotations

import argparse
import json
import os
import tempfile
from pathlib import Path
from typing import Any

COPY_FIELDS = ("focus", "do", "avoid")
PROTECTED_ROOT_KEYS = {"meta"}


def read_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as handle:
        value = json.load(handle)
    if not isinstance(value, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return value


def backup_copy(source: Path, backup: Path) -> None:
    data = read_json(source)
    snapshot: dict[str, dict[str, dict[str, str]]] = {}
    for sign, periods in data.items():
        if sign in PROTECTED_ROOT_KEYS:
            continue
        if not isinstance(periods, dict):
            raise ValueError(f"{sign}: expected period object")
        snapshot[sign] = {}
        for period, forecast in periods.items():
            if not isinstance(forecast, dict):
                raise ValueError(f"{sign}.{period}: expected forecast object")
            values = {}
            for field in COPY_FIELDS:
                value = forecast.get(field)
                if not isinstance(value, str) or not value.strip():
                    raise ValueError(f"{sign}.{period}.{field}: missing editorial copy")
                values[field] = value
            snapshot[sign][period] = values
    if not snapshot:
        raise ValueError("No forecast copy found")
    backup.parent.mkdir(parents=True, exist_ok=True)
    backup.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def restore_copy(
    generated: Path,
    backup: Path,
    output: Path,
    excluded_periods: set[str] | None = None,
) -> None:
    excluded_periods = excluded_periods or set()
    data = read_json(generated)
    snapshot = read_json(backup)
    for sign, periods in snapshot.items():
        if sign not in data or not isinstance(data[sign], dict):
            raise ValueError(f"Generated data is missing sign {sign}")
        if set(data[sign]) != set(periods):
            raise ValueError(f"{sign}: generated period keys differ from copy backup")
        for period, fields in periods.items():
            if period in excluded_periods:
                continue
            forecast = data[sign].get(period)
            if not isinstance(forecast, dict):
                raise ValueError(f"Generated data is missing {sign}.{period}")
            for field in COPY_FIELDS:
                if field not in fields or not isinstance(fields[field], str) or not fields[field].strip():
                    raise ValueError(f"Backup is missing {sign}.{period}.{field}")
            forecast.update(fields)
    if set(data) - PROTECTED_ROOT_KEYS != set(snapshot):
        raise ValueError("Generated sign coverage differs from copy backup")
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=output.name + ".", suffix=".tmp", dir=output.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        os.replace(temp_name, output)
    except Exception:
        try:
            os.unlink(temp_name)
        except FileNotFoundError:
            pass
        raise


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    backup_parser = sub.add_parser("backup")
    backup_parser.add_argument("--source", type=Path, required=True)
    backup_parser.add_argument("--backup", type=Path, required=True)
    restore_parser = sub.add_parser("restore")
    restore_parser.add_argument("--generated", type=Path, required=True)
    restore_parser.add_argument("--backup", type=Path, required=True)
    restore_parser.add_argument("--output", type=Path, required=True)
    restore_parser.add_argument(
        "--exclude-period",
        action="append",
        default=[],
        help="Keep generated copy for this period instead of restoring the backup.",
    )
    args = parser.parse_args()
    if args.command == "backup":
        backup_copy(args.source, args.backup)
    else:
        restore_copy(
            args.generated,
            args.backup,
            args.output,
            excluded_periods=set(args.exclude_period),
        )


if __name__ == "__main__":
    main()
