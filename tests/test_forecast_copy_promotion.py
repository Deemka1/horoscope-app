"""Tests for approval-gated promotion of new-engine copy into horoscope.json."""
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

from astro_engine import SIGN_RU
from forecast_approval import build_approval_template, preview_digest
from forecast_copy_promotion import SIGN_KEY_BY_RU, build_promoted_dataset, promote_file


AS_OF = date(2026, 12, 7)
PERIODS = {
    "day": ("2026-12-07", "2026-12-07"),
    "week": ("2026-12-07", "2026-12-13"),
    "month": ("2026-12-01", "2026-12-31"),
}


def make_preview():
    forecasts = []
    for sign in SIGN_RU.values():
        for period, (start, end) in PERIODS.items():
            forecasts.append({
                "sign": sign,
                "period": period,
                "period_start": start,
                "period_end": end,
                "overview": f"Новый прогноз для знака {sign}: оцени главное направление и выбери конкретный следующий шаг.",
                "recommendation": f"Рекомендация для знака {sign}: проверь один результат на практике и зафиксируй вывод.",
                "caution": f"Предостережение для знака {sign}: не торопись с выводами, пока не проверишь важные обстоятельства.",
                "source_events": [{
                    "source_id": f"test:{sign}:{period}",
                    "event_type": "exact_aspect",
                    "date": start + "T12:00+03:00",
                    "title": f"Тестовое событие {sign} {period}",
                }],
                "composition": "transit_driven",
            })
    return {
        "schema_version": 1,
        "as_of_date": AS_OF.isoformat(),
        "forecast_count": len(forecasts),
        "forecasts": forecasts,
    }


def make_production_data():
    data = {}
    for sign_key in SIGN_KEY_BY_RU.values():
        data[sign_key] = {}
        for period in ("today", "tomorrow", "this_week", "next_week", "this_month", "next_month", "this_year"):
            data[sign_key][period] = {
                "focus": f"Старый фокус {sign_key} {period}",
                "do": f"Старое действие {sign_key} {period}",
                "avoid": f"Старая осторожность {sign_key} {period}",
                "astro_fact": f"Старые астроданные {sign_key} {period}",
            }
    data["meta"] = {"generated_at": "2026-12-06 08:51:27 MSK"}
    return data


class ForecastCopyPromotionTests(unittest.TestCase):
    def setUp(self):
        self.preview = make_preview()
        self.production = make_production_data()

    def test_build_replaces_only_the_36_target_copy_fields(self):
        updated, counts = build_promoted_dataset(self.production, self.preview)
        self.assertEqual(counts, {"forecasts": 36, "fields": 108})
        for item in self.preview["forecasts"]:
            sign_key = next(
                key for key, russian in SIGN_RU.items() if russian == item["sign"]
            ).lower()
            period_key = {"day": "today", "week": "this_week", "month": "this_month"}[item["period"]]
            target = updated[sign_key][period_key]
            self.assertEqual(target["focus"], item["overview"])
            self.assertEqual(target["do"], item["recommendation"])
            self.assertEqual(target["avoid"], item["caution"])
            self.assertEqual(target["astro_fact"], self.production[sign_key][period_key]["astro_fact"])
        for sign_key in SIGN_KEY_BY_RU.values():
            for period in ("tomorrow", "next_week", "next_month", "this_year"):
                self.assertEqual(updated[sign_key][period], self.production[sign_key][period])
        self.assertEqual(updated["meta"], self.production["meta"])

    def test_dry_run_does_not_change_production_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            production_path = root / "horoscope.json"
            preview_path = root / "preview.json"
            production_path.write_text(json.dumps(self.production, ensure_ascii=False), encoding="utf-8")
            preview_path.write_text(json.dumps(self.preview, ensure_ascii=False), encoding="utf-8")
            before = production_path.read_bytes()
            counts = promote_file(production_path, preview_path)
            self.assertEqual(counts["forecasts"], 36)
            self.assertEqual(production_path.read_bytes(), before)

    def test_dry_run_rejects_copy_that_exceeds_production_field_limit(self):
        self.preview["forecasts"][0]["overview"] = "Слишком длинный фокус. " * 12
        with self.assertRaisesRegex(ValueError, "exceeds the 175-character production limit"):
            build_promoted_dataset(self.production, self.preview)

    def test_write_requires_approval_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            production_path = root / "horoscope.json"
            preview_path = root / "preview.json"
            production_path.write_text(json.dumps(self.production, ensure_ascii=False), encoding="utf-8")
            raw_preview = json.dumps(self.preview, ensure_ascii=False, indent=2).encode("utf-8") + b"\n"
            preview_path.write_bytes(raw_preview)
            before = production_path.read_bytes()
            with self.assertRaisesRegex(ValueError, "requires an explicit --approval"):
                promote_file(production_path, preview_path, write=True)
            self.assertEqual(production_path.read_bytes(), before)

    def test_write_rejects_stale_preview_hash(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            production_path = root / "horoscope.json"
            preview_path = root / "preview.json"
            approval_path = root / "approval.json"
            production_path.write_text(json.dumps(self.production, ensure_ascii=False), encoding="utf-8")
            raw_preview = json.dumps(self.preview, ensure_ascii=False, indent=2).encode("utf-8") + b"\n"
            preview_path.write_bytes(raw_preview)
            manifest = build_approval_template(self.preview["forecasts"], "0" * 64)
            manifest.update({
                "status": "approved",
                "reviewer": "test reviewer",
                "reviewed_at": "2026-12-07T10:00:00+03:00",
            })
            for item in manifest["forecasts"].values():
                item["approved"] = True
            approval_path.write_text(json.dumps(manifest), encoding="utf-8")
            before = production_path.read_bytes()
            with self.assertRaisesRegex(ValueError, "does not match"):
                promote_file(production_path, preview_path, approval_path, write=True)
            self.assertEqual(production_path.read_bytes(), before)

    def test_approved_write_atomically_updates_only_copy_fields(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            production_path = root / "horoscope.json"
            preview_path = root / "preview.json"
            approval_path = root / "approval.json"
            production_path.write_text(json.dumps(self.production, ensure_ascii=False), encoding="utf-8")
            raw_preview = json.dumps(self.preview, ensure_ascii=False, indent=2).encode("utf-8") + b"\n"
            preview_path.write_bytes(raw_preview)
            manifest = build_approval_template(
                self.preview["forecasts"], preview_digest(raw_preview)
            )
            manifest.update({
                "status": "approved",
                "reviewer": "test reviewer",
                "reviewed_at": "2026-12-07T10:00:00+03:00",
            })
            for item in manifest["forecasts"].values():
                item["approved"] = True
            approval_path.write_text(json.dumps(manifest), encoding="utf-8")
            counts = promote_file(production_path, preview_path, approval_path, write=True)
            updated = json.loads(production_path.read_text(encoding="utf-8"))
            self.assertEqual(counts["fields"], 108)
            first = self.preview["forecasts"][0]
            sign_key = next(key for key, russian in SIGN_RU.items() if russian == first["sign"]).lower()
            self.assertEqual(updated[sign_key]["today"]["focus"], first["overview"])
            self.assertEqual(updated[sign_key]["today"]["astro_fact"], self.production[sign_key]["today"]["astro_fact"])
            self.assertEqual(updated[sign_key]["tomorrow"], self.production[sign_key]["tomorrow"])

    def test_production_write_is_restricted_to_horoscope_json(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            production_path = root / "monthly_forecasts.json"
            preview_path = root / "preview.json"
            production_path.write_text(json.dumps(self.production), encoding="utf-8")
            preview_path.write_text(json.dumps(self.preview, ensure_ascii=False), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "restricted to horoscope.json"):
                promote_file(production_path, preview_path, write=True)


if __name__ == "__main__":
    unittest.main()
