"""Structural checks for the staged monthly editorial source."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "monthly_forecasts.json").read_text(encoding="utf-8"))
EXPECTED_SIGNS = {
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
}
MONTH_KEYS = {f"{month:02d}" for month in range(1, 13)}
REQUIRED_FIELDS = {"theme", "overview", "phases", "spheres", "recommendation", "source_events"}


class MonthlyEditorialPilotTests(unittest.TestCase):
    def test_source_has_version_and_known_signs(self):
        self.assertEqual(DATA["schema_version"], 1)
        self.assertEqual(set(DATA["signs"]), {"aries"})

    def test_pilot_contains_complete_aries_january_record(self):
        record = DATA["signs"]["aries"]["01"]
        self.assertEqual(set(record), REQUIRED_FIELDS)
        for key in ("theme", "overview", "recommendation"):
            self.assertTrue(record[key].strip(), key)
        self.assertEqual(set(record["phases"]), {"beginning", "middle", "end"})
        self.assertTrue(all(value.strip() for value in record["phases"].values()))
        self.assertEqual(set(record["spheres"]), {"work_money", "relationships", "energy"})
        self.assertTrue(all(value.strip() for value in record["spheres"].values()))
        self.assertGreaterEqual(len(record["source_events"]), 5)

    def test_pilot_covers_monthly_phases_and_event_provenance(self):
        record = DATA["signs"]["aries"]["01"]
        event_kinds = {event["kind"] for event in record["source_events"]}
        self.assertIn("exact_aspect", event_kinds)
        self.assertIn("exact_ingress", event_kinds)
        self.assertIn("sampled_aspect_window", event_kinds)
        self.assertTrue(all(event.get("date") and event.get("event") for event in record["source_events"]))

    def test_all_existing_records_follow_the_schema(self):
        for sign, months in DATA["signs"].items():
            self.assertIn(sign, EXPECTED_SIGNS)
            self.assertTrue(set(months).issubset(MONTH_KEYS))
            for month, record in months.items():
                with self.subTest(sign=sign, month=month):
                    self.assertEqual(set(record), REQUIRED_FIELDS)
                    self.assertTrue(all(isinstance(record[key], str) and record[key].strip()
                                        for key in ("theme", "overview", "recommendation")))
                    self.assertEqual(set(record["phases"]), {"beginning", "middle", "end"})
                    self.assertEqual(set(record["spheres"]), {"work_money", "relationships", "energy"})


if __name__ == "__main__":
    unittest.main()
