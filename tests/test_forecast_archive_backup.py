"""Tests for checksum-verified forecast archive backup and restore."""
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from forecast_archive_backup import create_backup, restore_backup


class ForecastArchiveBackupTests(unittest.TestCase):
    def make_archive(self, path: Path) -> bytes:
        raw = (
            json.dumps(
                {
                    "schema_version": 1,
                    "records": {
                        "Телец|day|2027-01-15|2027-01-15": {
                            "generated_at": "2026-12-06T19:00:00+03:00",
                            "engine_version": "test-engine",
                            "editorial_version": "test-copy",
                            "forecast": {"sign": "Телец", "overview": "Тестовый прогноз"},
                        }
                    },
                },
                ensure_ascii=False,
                indent=2,
            )
            + "\n"
        ).encode("utf-8")
        path.write_bytes(raw)
        return raw

    def test_backup_restore_preserves_exact_archive_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "forecast_archive.json"
            backup = root / "backups" / "forecast_archive.zip"
            restored = root / "restore" / "forecast_archive.json"
            original = self.make_archive(source)

            result = create_backup(source, backup)
            self.assertEqual(result["record_count"], 1)
            restore_result = restore_backup(backup, restored)

            self.assertEqual(restore_result["record_count"], 1)
            self.assertEqual(restored.read_bytes(), original)
            self.assertEqual(restore_result["archive_sha256"], result["archive_sha256"])

    def test_corrupted_archive_member_is_rejected_without_changing_destination(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "forecast_archive.json"
            backup = root / "backup.zip"
            destination = root / "restored.json"
            self.make_archive(source)
            create_backup(source, backup)
            destination.write_text("KEEP THIS FILE", encoding="utf-8")

            with zipfile.ZipFile(backup, "r") as bundle:
                raw = bundle.read("forecast_archive.json") + b" "
                manifest = bundle.read("manifest.json")
            with zipfile.ZipFile(backup, "w") as bundle:
                bundle.writestr("forecast_archive.json", raw)
                bundle.writestr("manifest.json", manifest)

            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                restore_backup(backup, destination)
            self.assertEqual(destination.read_text(encoding="utf-8"), "KEEP THIS FILE")

    def test_invalid_archive_cannot_be_backed_up(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "forecast_archive.json"
            source.write_text('{"schema_version": 9, "records": {}}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "malformed forecast archive"):
                create_backup(source, root / "backup.zip")

    def test_restore_refuses_production_json_targets(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "forecast_archive.json"
            backup = root / "backup.zip"
            self.make_archive(source)
            create_backup(source, backup)
            for filename in ("horoscope.json", "monthly_forecasts.json"):
                with self.assertRaisesRegex(ValueError, "protected production file"):
                    restore_backup(backup, root / filename)

    def test_restore_refuses_damaged_or_missing_backup(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            damaged = root / "damaged.zip"
            damaged.write_bytes(b"not a zip")
            with self.assertRaisesRegex(ValueError, "damaged or unreadable"):
                restore_backup(damaged, root / "restored.json")
            with self.assertRaisesRegex(ValueError, "backup does not exist"):
                restore_backup(root / "missing.zip", root / "restored.json")

    def test_backup_destination_must_not_be_archive_source(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "forecast_archive.json"
            self.make_archive(source)
            with self.assertRaisesRegex(ValueError, "must differ"):
                create_backup(source, source)


if __name__ == "__main__":
    unittest.main()
