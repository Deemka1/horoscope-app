"""Tests for append-only forecast archive semantics."""
import json
import tempfile
import unittest
from pathlib import Path

from forecast_archive import append_forecasts, forecast_key


def forecast(sign="Телец", period="day", start="2027-01-15", end="2027-01-15"):
    return {
        "sign": sign, "period": period, "period_start": start, "period_end": end,
        "overview": "Период помогает спокойно оценить обстоятельства и выбрать направление.",
        "recommendation": "Сверь планы с фактами и оставь время на уточнение деталей.",
        "caution": "Не торопи решение, если важных данных пока недостаточно.",
        "source_events": [{"source_id": "event-1", "event_type": "exact_aspect"}],
        "composition": "transit_driven",
    }


class ForecastArchiveTests(unittest.TestCase):
    def metadata(self):
        return dict(generated_at="2026-12-06T18:00:00+03:00",
                    engine_version="test-engine", editorial_version="test-copy")

    def test_append_creates_archive_and_records_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "archive" / "forecasts.json"
            result = append_forecasts(path, [forecast()], **self.metadata())
            stored = json.loads(path.read_text(encoding="utf-8"))
            key = forecast_key(forecast())
            self.assertEqual(result["added"], 1)
            self.assertEqual(stored["records"][key]["engine_version"], "test-engine")
            self.assertEqual(stored["records"][key]["forecast"]["sign"], "Телец")

    def test_duplicate_identity_is_rejected_without_modifying_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "forecasts.json"
            append_forecasts(path, [forecast()], **self.metadata())
            before = path.read_bytes()
            with self.assertRaisesRegex(ValueError, "already archived"):
                append_forecasts(path, [forecast()], **self.metadata())
            self.assertEqual(path.read_bytes(), before)

    def test_batch_duplicate_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "duplicate forecast identities"):
                append_forecasts(Path(tmp) / "f.json", [forecast(), forecast()], **self.metadata())

    def test_invalid_or_empty_copy_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = forecast()
            item["overview"] = " "
            with self.assertRaisesRegex(ValueError, "overview"):
                append_forecasts(Path(tmp) / "f.json", [item], **self.metadata())

    def test_duplicate_event_ids_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            item = forecast()
            item["source_events"].append({"source_id": "event-1"})
            with self.assertRaisesRegex(ValueError, "source event IDs"):
                append_forecasts(Path(tmp) / "f.json", [item], **self.metadata())

    def test_different_period_can_be_appended(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "f.json"
            append_forecasts(path, [forecast()], **self.metadata())
            weekly = forecast(period="week", end="2027-01-21")
            result = append_forecasts(path, [weekly], **self.metadata())
            self.assertEqual(result["total"], 2)


if __name__ == "__main__":
    unittest.main()
