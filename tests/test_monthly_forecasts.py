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
        self.assertTrue(set(DATA["signs"]).issubset(EXPECTED_SIGNS))
        self.assertIn("capricorn", DATA["signs"])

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

    def test_aries_full_year_pilot_months_are_complete_and_distinct(self):
        months = DATA["signs"]["aries"]
        self.assertTrue({f"{month:02d}" for month in range(1, 13)}.issubset(months))
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })
                    self.assertTrue(event["event"].strip())

    def test_taurus_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["taurus"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_gemini_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["gemini"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_cancer_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["cancer"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_leo_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["leo"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_virgo_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["virgo"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_libra_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["libra"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_scorpio_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["scorpio"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_sagittarius_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["sagittarius"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_sagittarius_solar_house_labels_match_house_indices(self):
        for month, record in DATA["signs"]["sagittarius"].items():
            for event in record["source_events"]:
                houses = event["houses"]
                if len(houses) == 1 or houses[0] == houses[1]:
                    expected = f"{houses[0]}-й солнечный дом"
                else:
                    expected = f"{houses[0]}-й и {houses[1]}-й солнечные дома"
                with self.subTest(month=month, event=event["event"]):
                    self.assertTrue(event["event"].endswith(expected))
                    self.assertTrue(all(1 <= house <= 12 for house in houses))


    def test_capricorn_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["capricorn"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_capricorn_solar_house_labels_match_house_indices(self):
        for month, record in DATA["signs"]["capricorn"].items():
            for event in record["source_events"]:
                houses = event["houses"]
                if len(houses) == 1 or houses[0] == houses[1]:
                    expected = f"{houses[0]}-й солнечный дом"
                else:
                    expected = f"{houses[0]}-й и {houses[1]}-й солнечные дома"
                with self.subTest(month=month, event=event["event"]):
                    self.assertTrue(event["event"].endswith(expected))
                    self.assertTrue(all(1 <= house <= 12 for house in houses))


    def test_aquarius_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["aquarius"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_aquarius_solar_house_labels_match_house_indices(self):
        for month, record in DATA["signs"]["aquarius"].items():
            for event in record["source_events"]:
                houses = event["houses"]
                if len(houses) == 1 or houses[0] == houses[1]:
                    expected = f"{houses[0]}-й солнечный дом"
                else:
                    expected = f"{houses[0]}-й и {houses[1]}-й солнечные дома"
                with self.subTest(month=month, event=event["event"]):
                    self.assertTrue(event["event"].endswith(expected))
                    self.assertTrue(all(1 <= house <= 12 for house in houses))


    def test_pisces_full_year_is_complete_and_distinct(self):
        months = DATA["signs"]["pisces"]
        self.assertEqual(set(months), MONTH_KEYS)
        records = [months[f"{month:02d}"] for month in range(1, 13)]
        self.assertEqual(len({record["theme"] for record in records}), 12)
        self.assertEqual(len({record["overview"] for record in records}), 12)
        for month, record in zip((f"{month:02d}" for month in range(1, 13)), records):
            with self.subTest(month=month):
                self.assertGreaterEqual(len(record["overview"]), 300)
                self.assertTrue(all(len(text) >= 180 for text in record["phases"].values()))
                self.assertTrue(all(len(text) >= 100 for text in record["spheres"].values()))
                self.assertGreaterEqual(len(record["source_events"]), 5)
                for event in record["source_events"]:
                    self.assertEqual(event["date"][:7], f"2027-{month}")
                    self.assertIn(event["kind"], {
                        "exact_aspect", "exact_ingress", "exact_station",
                        "sampled_aspect_window"
                    })

    def test_pisces_solar_house_labels_match_house_indices(self):
        for month, record in DATA["signs"]["pisces"].items():
            for event in record["source_events"]:
                houses = event["houses"]
                if len(houses) == 1 or houses[0] == houses[1]:
                    expected = f"{houses[0]}-й солнечный дом"
                else:
                    expected = f"{houses[0]}-й и {houses[1]}-й солнечные дома"
                with self.subTest(month=month, event=event["event"]):
                    self.assertTrue(event["event"].endswith(expected))
                    self.assertTrue(all(1 <= house <= 12 for house in houses))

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
