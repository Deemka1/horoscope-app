import json
import tempfile
import unittest
from pathlib import Path

from public_forecast_batch import BatchError, COPY_FIELDS, FACT_FIELDS, PERIODS, SIGNS, prepare, validate_and_build


def sample_source():
    result = {}
    for sign in SIGNS:
        result[sign] = {}
        for period in PERIODS:
            result[sign][period] = {
                "date_ref": "10.12.2026",
                "astro_fact": "Солнце в Стрельце",
                "planet_positions": [{"planet": "Sun", "sign": "Sagittarius"}],
                "solar_houses": [{"house": 1, "topic": "личные решения"}],
                "major_aspects": [{"aspect": "trine"}],
                "transit_interpretations": [{"event": "Mercury trine Venus"}],
                "period_timeline": None,
                "focus": "Старый текст",
                "do": "Старое действие",
                "avoid": "Старое ограничение",
            }
    return result


def sample_response():
    items = []
    for index, sign in enumerate(SIGNS):
        items.append({
            "sign": sign,
            "focus": (
                f"В рабочих и личных вопросах стоит выделить главный приоритет номер {index + 1}. "
                "Обсудите условия заранее, сопоставьте сроки и реальные возможности. "
                "Так вы сможете распределить внимание без лишней спешки и увидеть, "
                "какие договорённости действительно требуют вашего участия."
            ),
            "do": f"Составьте короткий план действий номер {index + 1} и согласуйте его с участниками.",
            "avoid": f"Не принимайте решение номер {index + 1} без проверки деталей и сроков.",
        })
    return {"items": items}


class PublicForecastBatchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source = self.root / "horoscope.json"
        self.source.write_text(json.dumps(sample_source(), ensure_ascii=False), encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def test_prepare_extracts_exactly_one_period_and_all_signs(self):
        output = self.root / "today.input.json"
        prepare(self.source, "today", output)
        package = json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(package["itemCount"], 12)
        self.assertEqual(package["cadence"], "daily")
        self.assertEqual([item["sign"] for item in package["items"]], list(SIGNS))
        self.assertEqual(set(package["items"][0]["facts"]), set(FACT_FIELDS))
        self.assertNotIn("focus", package["items"][0]["facts"])

    def test_prepare_refuses_overwrite_by_default(self):
        output = self.root / "today.input.json"
        prepare(self.source, "today", output)
        with self.assertRaises(BatchError):
            prepare(self.source, "today", output)

    def test_prepare_rejects_mixed_period_ranges(self):
        data = sample_source()
        data["aries"]["today"]["date_ref"] = "11.12.2026"
        self.source.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        with self.assertRaises(BatchError):
            prepare(self.source, "today", self.root / "input.json")

    def test_validate_creates_review_only_candidate_and_preserves_facts(self):
        input_path = self.root / "input.json"
        response_path = self.root / "response.json"
        output = self.root / "candidate.json"
        prepare(self.source, "today", input_path)
        response_path.write_text(json.dumps(sample_response(), ensure_ascii=False), encoding="utf-8")
        validate_and_build(input_path, response_path, output)
        candidate = json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(candidate["status"], "needs_editorial_review")
        self.assertFalse(candidate["publication"]["approved"])
        self.assertFalse(candidate["publication"]["published"])
        self.assertEqual(candidate["itemCount"], 12)
        self.assertEqual(candidate["items"][0]["facts"]["astro_fact"], "Солнце в Стрельце")
        self.assertEqual(set(candidate["items"][0]["copy"]), set(COPY_FIELDS))

    def test_validate_rejects_missing_sign(self):
        input_path = self.root / "input.json"
        response_path = self.root / "response.json"
        prepare(self.source, "today", input_path)
        response = sample_response()
        response["items"].pop()
        response_path.write_text(json.dumps(response, ensure_ascii=False), encoding="utf-8")
        with self.assertRaises(BatchError):
            validate_and_build(input_path, response_path, self.root / "candidate.json")

    def test_validate_rejects_duplicates_and_stop_phrases(self):
        input_path = self.root / "input.json"
        response_path = self.root / "response.json"
        prepare(self.source, "today", input_path)
        response = sample_response()
        response["items"][0]["focus"] = "Доверься процессу и не задавай вопросов."
        response["items"][1]["focus"] = response["items"][2]["focus"]
        response_path.write_text(json.dumps(response, ensure_ascii=False), encoding="utf-8")
        with self.assertRaises(BatchError):
            validate_and_build(input_path, response_path, self.root / "candidate.json")


if __name__ == "__main__":
    unittest.main()
