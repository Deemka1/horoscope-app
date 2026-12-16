"""Tests for the human-readable forecast review pack."""
import json
import tempfile
import unittest
from pathlib import Path

from forecast_review import build_review_pack


SIGNS = [
    "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
    "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы",
]


def preview():
    forecasts = []
    for sign in SIGNS:
        for period, start, end in (
            ("day", "2027-01-15", "2027-01-15"),
            ("week", "2027-01-11", "2027-01-17"),
            ("month", "2027-01-01", "2027-01-31"),
        ):
            forecasts.append({
                "sign": sign, "period": period,
                "period_start": start, "period_end": end,
                "overview": f"{sign}: обзор периода с конкретным содержанием.",
                "recommendation": "Проверь факты и выбери один следующий шаг.",
                "caution": "Не торопись, если важных данных пока недостаточно.",
                "source_events": [], "composition": "reviewed_fallback",
            })
    return {"schema_version": 1, "as_of_date": "2027-01-15",
            "forecast_count": 36, "forecasts": forecasts}


class ForecastReviewTests(unittest.TestCase):
    def test_builds_report_and_pending_manifest_for_all_36(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "preview.json"
            report = root / "review.md"
            approval = root / "approval.json"
            source.write_text(json.dumps(preview(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            result = build_review_pack(source, report, approval)
            manifest = json.loads(approval.read_text(encoding="utf-8"))
            rendered = report.read_text(encoding="utf-8")
            self.assertEqual(result["forecast_count"], 36)
            self.assertEqual(len(manifest["forecasts"]), 36)
            self.assertEqual(manifest["status"], "pending")
            self.assertTrue(all(not item["approved"] for item in manifest["forecasts"].values()))
            self.assertIn(result["preview_sha256"], rendered)
            self.assertIn("## Овен", rendered)
            self.assertIn("## Рыбы", rendered)
            self.assertIn("### День", rendered)
            self.assertIn("Источники расчёта", rendered)
            self.assertIn("Автоматические сигналы для проверки", rendered)

    def test_report_shows_guidance_source_and_house_mapping(self):
        data = preview()
        forecast = data["forecasts"][0]
        forecast["composition"] = "transit_driven"
        forecast["guidance_source_id"] = "exact-aspect:mercury:mars"
        forecast["source_events"] = [{
            "source_id": "exact-aspect:mercury:mars",
            "event_type": "exact_aspect",
            "date": "2027-01-15T12:00+03:00",
            "title": "Меркурий — Марс: квадрат",
            "priority": 54,
            "planet1_key": "mercury",
            "planet2_key": "mars",
            "aspect": "квадрат",
            "house1": 3,
            "house2": 6,
            "house1_topic": "общение и обучение",
            "house2_topic": "работа и повседневные привычки",
        }]
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "preview.json"
            report = root / "review.md"
            approval = root / "approval.json"
            source.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
            build_review_pack(source, report, approval)
            rendered = report.read_text(encoding="utf-8")
        self.assertIn("ведущий транзит для рекомендации и осторожности", rendered)
        self.assertIn("Дома: 3 — общение и обучение", rendered)
        self.assertIn("6 — работа и повседневные привычки", rendered)

    def test_manifest_digest_tracks_exact_input_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "preview.json"
            report = root / "review.md"
            approval = root / "approval.json"
            source.write_text(json.dumps(preview(), ensure_ascii=False) + "\n", encoding="utf-8")
            first = build_review_pack(source, report, approval)["preview_sha256"]
            source.write_text(json.dumps(preview(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            second = build_review_pack(source, report, approval)["preview_sha256"]
            self.assertNotEqual(first, second)


if __name__ == "__main__":
    unittest.main()
