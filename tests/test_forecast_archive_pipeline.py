"""Tests for the explicit, dry-run-first forecast archive pipeline."""
import json
import tempfile
import unittest
from pathlib import Path

from forecast_archive_pipeline import archive_preview, validate_preview


SIGNS = [
    "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
    "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы",
]
PERIODS = {
    "day": ("2027-01-15", "2027-01-15"),
    "week": ("2027-01-11", "2027-01-17"),
    "month": ("2027-01-01", "2027-01-31"),
}
METADATA = {
    "generated_at": "2026-12-06T19:00:00+03:00",
    "engine_version": "test-engine-1",
    "editorial_version": "test-copy-1",
}


def preview():
    forecasts = []
    for sign in SIGNS:
        for period, (start, end) in PERIODS.items():
            forecasts.append({
                "sign": sign,
                "period": period,
                "period_start": start,
                "period_end": end,
                "overview": f"{sign}: общий обзор периода.",
                "recommendation": "Сверь планы с реальными обстоятельствами.",
                "caution": "Не принимай решение под давлением спешки.",
                "source_events": [],
                "composition": "reviewed_fallback",
            })
    return {
        "schema_version": 1,
        "as_of_date": "2027-01-15",
        "forecast_count": len(forecasts),
        "forecasts": forecasts,
    }


class ForecastArchivePipelineTests(unittest.TestCase):
    def test_preview_requires_all_36_sign_period_combinations(self):
        data = preview()
        data["forecasts"].pop()
        data["forecast_count"] -= 1
        with self.assertRaisesRegex(ValueError, "exactly 36"):
            validate_preview(data)

    def test_dry_run_does_not_create_archive(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            result = archive_preview(
                preview(), target, **METADATA, write=False
            )
            self.assertEqual(result["mode"], "dry_run")
            self.assertEqual(result["incoming_records"], 36)
            self.assertFalse(target.exists())

    def test_explicit_write_appends_all_36_forecasts(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            result = archive_preview(
                preview(), target, **METADATA, write=True
            )
            self.assertEqual(result["mode"], "write")
            self.assertEqual(result["added"], 36)
            archive = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(len(archive["records"]), 36)

    def test_duplicate_identity_is_rejected_without_changing_archive(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            archive_preview(preview(), target, **METADATA, write=True)
            before = target.read_bytes()
            with self.assertRaisesRegex(ValueError, "already exist"):
                archive_preview(preview(), target, **METADATA, write=True)
            self.assertEqual(target.read_bytes(), before)

    def test_dry_run_detects_existing_identity_conflicts(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            archive_preview(preview(), target, **METADATA, write=True)
            with self.assertRaisesRegex(ValueError, "already exist"):
                archive_preview(preview(), target, **METADATA, write=False)

    def test_production_json_filenames_are_protected(self):
        with tempfile.TemporaryDirectory() as directory:
            for filename in ("horoscope.json", "monthly_forecasts.json"):
                with self.assertRaisesRegex(ValueError, "protected production file"):
                    archive_preview(
                        preview(), Path(directory) / filename, **METADATA
                    )

    def test_source_event_must_belong_to_forecast_period(self):
        data = preview()
        data["forecasts"][0]["source_events"] = [{
            "source_id": "outside-event",
            "event_type": "exact_aspect",
            "date": "2027-02-01T12:00:00+03:00",
        }]
        with self.assertRaisesRegex(ValueError, "outside forecast period"):
            validate_preview(data)

    def test_generated_at_requires_timezone(self):
        metadata = {**METADATA, "generated_at": "2026-12-06T19:00:00"}
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "timezone offset"):
                archive_preview(
                    preview(),
                    Path(directory) / "forecast_archive.json",
                    **metadata,
                )


if __name__ == "__main__":
    unittest.main()
