import importlib.util
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).with_name("public_forecast_batch.py")
spec = importlib.util.spec_from_file_location("public_forecast_batch", MODULE_PATH)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CompactFactsTests(unittest.TestCase):
    def setUp(self):
        self.source = {
            "date_ref": "11.12.2026",
            "planet_positions": [
                {"key": key, "name": name, "sign": "Стрелец", "retrograde": key == "mercury", "longitude": 250.0}
                for key, name in [
                    ("sun", "Солнце"), ("moon", "Луна"), ("mercury", "Меркурий"),
                    ("venus", "Венера"), ("mars", "Марс"), ("jupiter", "Юпитер"),
                ]
            ],
            "transit_interpretations": [
                {"title": "Меркурий — Марс: трин", "aspect": "трин", "orb": 0.4,
                 "houses": [3, 5], "interpretation": "Проверенная интерпретация 1", "extra": "не передавать"},
                {"title": "Венера — Сатурн: секстиль", "aspect": "секстиль", "orb": 1.2,
                 "houses": [2, 6], "interpretation": "Проверенная интерпретация 2"},
                {"title": "Луна — Юпитер: квадрат", "aspect": "квадрат", "orb": 1.8,
                 "houses": [4, 9], "interpretation": "Третий аспект"},
            ],
            "period_timeline": {
                "exact_aspect_events": [
                    {"planet1": "Меркурий", "planet2": "Марс", "aspect": "трин",
                     "exact_at": "12.12.2026 10:00", "closest_orb": 0.1, "secret": "drop"}
                ],
                "exact_planet_ingresses": []
            },
        }

    def test_selects_bounded_facts_without_raw_ephemeris(self):
        result = module.compact_facts(self.source)
        self.assertEqual(result["date_ref"], "11.12.2026")
        self.assertEqual(set(result["sky_snapshot"]), {"sun", "moon", "mercury", "venus", "mars"})
        self.assertEqual(len(result["key_aspects"]), 2)
        self.assertEqual(result["key_aspects"][0]["interpretation"], "Проверенная интерпретация 1")
        self.assertEqual(result["key_event"]["exact_at"], "12.12.2026 10:00")
        serialized = str(result)
        self.assertNotIn("longitude", serialized)
        self.assertNotIn("secret", serialized)
        self.assertNotIn("Третий аспект", serialized)

    def test_rejects_missing_required_planet_fact(self):
        broken = dict(self.source)
        broken["planet_positions"] = [p for p in self.source["planet_positions"] if p["key"] != "venus"]
        with self.assertRaises(module.BatchError):
            module.compact_facts(broken)


if __name__ == "__main__":
    unittest.main()
