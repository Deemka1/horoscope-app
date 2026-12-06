"""Tests for dry-run staging and hash-bound editorial approval."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from forecast_approval import build_approval_template
from forecast_archive_backup import create_backup, restore_backup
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


def preview_bytes(data):
    return (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def approval_for(data):
    raw = preview_bytes(data)
    manifest = build_approval_template(data["forecasts"], hashlib.sha256(raw).hexdigest())
    manifest["status"] = "approved"
    manifest["reviewer"] = "Editorial QA"
    manifest["reviewed_at"] = "2026-12-06T19:30:00+03:00"
    for entry in manifest["forecasts"].values():
        entry["approved"] = True
    return manifest, hashlib.sha256(raw).hexdigest()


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
            result = archive_preview(preview(), target, **METADATA, write=False)
            self.assertEqual(result["mode"], "dry_run")
            self.assertEqual(result["incoming_records"], 36)
            self.assertFalse(target.exists())

    def test_explicit_write_requires_approval_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            with self.assertRaisesRegex(ValueError, "approval manifest is required"):
                archive_preview(preview(), target, **METADATA, write=True)

    def test_explicit_write_appends_all_36_with_approval_provenance(self):
        data = preview()
        approval, digest = approval_for(data)
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            result = archive_preview(
                data, target, **METADATA, write=True,
                approval=approval, preview_sha256=digest,
            )
            self.assertEqual(result["mode"], "write")
            self.assertEqual(result["added"], 36)
            self.assertEqual(result["approval"]["approved_forecasts"], 36)
            self.assertEqual(result["approval"]["reviewer"], "Editorial QA")
            archive = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(len(archive["records"]), 36)

    def test_approved_archive_can_be_backed_up_and_restored_byte_exactly(self):
        data = preview()
        approval, digest = approval_for(data)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive_path = root / "forecast_archive.json"
            backup_path = root / "backup" / "forecast_archive.zip"
            restored_path = root / "restore" / "forecast_archive.json"

            archive_preview(
                data, archive_path, **METADATA, write=True,
                approval=approval, preview_sha256=digest,
            )
            archived_bytes = archive_path.read_bytes()
            backup_result = create_backup(archive_path, backup_path)
            restore_result = restore_backup(backup_path, restored_path)

            self.assertEqual(backup_result["record_count"], 36)
            self.assertEqual(restore_result["record_count"], 36)
            self.assertEqual(restored_path.read_bytes(), archived_bytes)
            self.assertEqual(
                restore_result["archive_sha256"],
                backup_result["archive_sha256"],
            )

    def test_changed_preview_invalidates_approval(self):
        data = preview()
        approval, digest = approval_for(data)
        data["forecasts"][0]["overview"] += " Изменённый текст."
        changed_digest = hashlib.sha256(preview_bytes(data)).hexdigest()
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                archive_preview(
                    data, Path(directory) / "archive.json", **METADATA,
                    write=True, approval=approval,
                    preview_sha256=changed_digest,
                )

    def test_every_forecast_must_be_explicitly_approved(self):
        data = preview()
        approval, digest = approval_for(data)
        first_key = next(iter(approval["forecasts"]))
        approval["forecasts"][first_key]["approved"] = False
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "not been explicitly approved"):
                archive_preview(
                    data, Path(directory) / "archive.json", **METADATA,
                    write=True, approval=approval, preview_sha256=digest,
                )

    def test_approval_coverage_must_match_exact_forecast_set(self):
        data = preview()
        approval, digest = approval_for(data)
        approval["forecasts"].pop(next(iter(approval["forecasts"])))
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "coverage mismatch"):
                archive_preview(
                    data, Path(directory) / "archive.json", **METADATA,
                    write=True, approval=approval, preview_sha256=digest,
                )

    def test_approval_requires_reviewer_and_timezone_aware_timestamp(self):
        data = preview()
        approval, digest = approval_for(data)
        approval["reviewed_at"] = "2026-12-06T19:30:00"
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "timezone offset"):
                archive_preview(
                    data, Path(directory) / "archive.json", **METADATA,
                    write=True, approval=approval, preview_sha256=digest,
                )

    def test_duplicate_identity_is_rejected_without_changing_archive(self):
        data = preview()
        approval, digest = approval_for(data)
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            archive_preview(
                data, target, **METADATA, write=True,
                approval=approval, preview_sha256=digest,
            )
            before = target.read_bytes()
            with self.assertRaisesRegex(ValueError, "already exist"):
                archive_preview(
                    data, target, **METADATA, write=True,
                    approval=approval, preview_sha256=digest,
                )
            self.assertEqual(target.read_bytes(), before)

    def test_dry_run_detects_existing_identity_conflicts(self):
        data = preview()
        approval, digest = approval_for(data)
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "forecast_archive.json"
            archive_preview(
                data, target, **METADATA, write=True,
                approval=approval, preview_sha256=digest,
            )
            with self.assertRaisesRegex(ValueError, "already exist"):
                archive_preview(data, target, **METADATA, write=False)

    def test_production_json_filenames_are_protected(self):
        with tempfile.TemporaryDirectory() as directory:
            for filename in ("horoscope.json", "monthly_forecasts.json"):
                with self.assertRaisesRegex(ValueError, "protected production file"):
                    archive_preview(
                        preview(), Path(directory) / filename, **METADATA
                    )

    def test_source_event_must_belong_to_forecast_period(self):
        data = preview()
        data["forecasts"][0]["composition"] = "transit_driven"
        data["forecasts"][0]["source_events"] = [{
            "source_id": "outside-event",
            "event_type": "exact_aspect",
            "date": "2027-02-01T12:00:00+03:00",
        }]
        with self.assertRaisesRegex(ValueError, "outside forecast period"):
            validate_preview(data)

    def test_period_windows_must_match_preview_as_of_date(self):
        data = preview()
        data["forecasts"][0]["period_start"] = "2027-01-14"
        data["forecasts"][0]["period_end"] = "2027-01-14"
        with self.assertRaisesRegex(ValueError, "period dates must match"):
            validate_preview(data)

    def test_event_timestamp_must_be_valid_and_timezone_aware(self):
        data = preview()
        data["forecasts"][0]["composition"] = "transit_driven"
        data["forecasts"][0]["source_events"] = [{
            "source_id": "bad-timestamp",
            "event_type": "exact_aspect",
            "date": "2027-01-15garbage",
        }]
        with self.assertRaisesRegex(ValueError, "timezone-aware ISO 8601"):
            validate_preview(data)

    def test_transit_driven_forecast_requires_a_source_event(self):
        data = preview()
        data["forecasts"][0]["composition"] = "transit_driven"
        with self.assertRaisesRegex(ValueError, "must contain source events"):
            validate_preview(data)

    def test_reviewed_fallback_must_not_claim_source_events(self):
        data = preview()
        data["forecasts"][0]["source_events"] = [{
            "source_id": "unexpected-event",
            "event_type": "exact_aspect",
            "date": "2027-01-15",
        }]
        with self.assertRaisesRegex(ValueError, "must not contain source events"):
            validate_preview(data)

    def test_generated_at_requires_timezone(self):
        metadata = {**METADATA, "generated_at": "2026-12-06T19:00:00"}
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "timezone offset"):
                archive_preview(
                    preview(), Path(directory) / "forecast_archive.json",
                    **metadata,
                )


if __name__ == "__main__":
    unittest.main()
