import json
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(TOOLS_DIR))

from public_forecast_batch import BatchError, COPY_FIELDS, PERIODS, SIGNS, compact_facts, prepare, validate_and_build


def sample_source():
    result = {}
    for sign in SIGNS:
        result[sign] = {}
        for period in PERIODS:
            result[sign][period] = {
                "date_ref": "10.12.2026",
                "astro_fact": "Солнце в Стрельце",
                "planet_positions": [
                    {"key": key, "name": name, "sign": "Стрелец", "retrograde": key == "mercury", "longitude": 250.0}
                    for key, name in [
                        ("sun", "Солнце"), ("moon", "Луна"), ("mercury", "Меркурий"),
                        ("venus", "Венера"), ("mars", "Марс"), ("jupiter", "Юпитер"),
                    ]
                ],
                "solar_houses": [{"house": 1, "topic": "личные решения"}],
                "major_aspects": [{"aspect": "trine"}],
                "transit_interpretations": [
                    {"title": "Меркурий — Марс: трин", "aspect": "трин", "orb": 0.4,
                     "houses": [3, 5], "interpretation": "Проверенная интерпретация"},
                    {"title": "Венера — Сатурн: секстиль", "aspect": "секстиль", "orb": 1.2,
                     "houses": [2, 6], "interpretation": "Вторая интерпретация"},
                    {"title": "Луна — Юпитер: квадрат", "aspect": "квадрат", "orb": 1.8,
                     "houses": [4, 9], "interpretation": "Не должна попасть в компактный набор"},
                ],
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
                f"Меркурий и Марс образуют трин, поэтому рабочие и личные вопросы легче согласовать: выдели главный приоритет номер {index + 1}. "
                "Обсуди условия заранее, сопоставь сроки и реальные возможности. "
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
        self.assertEqual(set(package["items"][0]["facts"]), {"date_ref", "sky_snapshot", "key_aspects", "key_event"})
        self.assertEqual(len(package["items"][0]["facts"]["sky_snapshot"]), 5)
        self.assertEqual(len(package["items"][0]["facts"]["key_aspects"]), 2)
        self.assertNotIn("longitude", json.dumps(package["items"][0]["facts"]))
        self.assertNotIn("focus", package["items"][0]["facts"])

    def test_compact_facts_rejects_missing_planet(self):
        facts = dict(sample_source()["aries"]["today"])
        facts["planet_positions"] = [item for item in facts["planet_positions"] if item["key"] != "venus"]
        with self.assertRaises(BatchError):
            compact_facts(facts)

    def test_compact_facts_rejects_snapshot_without_transit_events(self):
        facts = dict(sample_source()["aries"]["today"])
        facts["transit_interpretations"] = []
        facts["period_timeline"] = None
        with self.assertRaisesRegex(BatchError, "Нет транзитных аспектов"):
            compact_facts(facts)

    def test_prepare_refuses_overwrite_by_default(self):
        output = self.root / "today.input.json"
        prepare(self.source, "today", output)
        with self.assertRaises(BatchError):
            prepare(self.source, "today", output)

    def test_prepare_can_select_one_sign_for_a_controlled_pilot(self):
        output = self.root / "aries.weekly.input.json"
        prepare(self.source, "this_week", output, sign="aries")
        package = json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(package["itemCount"], 1)
        self.assertEqual([item["sign"] for item in package["items"]], ["aries"])
        self.assertEqual(package["period"], "this_week")
        self.assertLessEqual(len(package["items"][0]["facts"]["key_aspects"]), 2)

    def test_compact_facts_localizes_english_zodiac_names(self):
        data = sample_source()
        data["aries"]["this_week"]["planet_positions"][0]["sign"] = "Sagittarius"
        self.source.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        output = self.root / "localized.input.json"
        prepare(self.source, "this_week", output, sign="aries")
        package = json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(package["items"][0]["facts"]["sky_snapshot"]["sun"]["sign"], "Стрелец")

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
        self.assertEqual(candidate["items"][0]["facts"]["sky_snapshot"]["sun"]["sign"], "Стрелец")
        self.assertEqual(set(candidate["items"][0]["copy"]), set(COPY_FIELDS))

    def test_validate_builds_review_only_candidate_for_one_sign(self):
        input_path = self.root / "aries.input.json"
        response_path = self.root / "aries.response.json"
        output = self.root / "aries.candidate.json"
        prepare(self.source, "this_week", input_path, sign="aries")
        response = {"items": [sample_response()["items"][0]]}
        response_path.write_text(json.dumps(response, ensure_ascii=False), encoding="utf-8")
        validate_and_build(input_path, response_path, output)
        candidate = json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(candidate["itemCount"], 1)
        self.assertEqual(candidate["items"][0]["sign"], "aries")
        self.assertEqual(candidate["status"], "needs_editorial_review")
        self.assertFalse(candidate["publication"]["approved"])
        self.assertFalse(candidate["publication"]["published"])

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


    def test_validate_rejects_latin_fragments_even_when_russian_text_is_present(self):
        input_path = self.root / "input.json"
        response_path = self.root / "response.json"
        prepare(self.source, "today", input_path)
        response = sample_response()
        response["items"][0]["focus"] = (
            "With Меркурий связывает рабочие и личные вопросы: выдели главный приоритет номер один. "
            "Обсуди условия заранее, сопоставь сроки и реальные возможности. "
            "Распредели внимание без лишней спешки и проверь договорённости."
        )
        response_path.write_text(json.dumps(response, ensure_ascii=False), encoding="utf-8")
        with self.assertRaisesRegex(BatchError, "русского белого списка"):
            validate_and_build(input_path, response_path, self.root / "candidate.json")

    def test_validate_rejects_focus_without_a_calculated_planet_anchor(self):
        input_path = self.root / "aries.input.json"
        response_path = self.root / "aries.response.json"
        prepare(self.source, "this_week", input_path, sign="aries")
        response = {"items": [sample_response()["items"][0]]}
        response["items"][0]["focus"] = (
            "В рабочих и личных вопросах стоит выделить главный приоритет номер один. "
            "Обсуди условия заранее, сопоставь сроки и реальные возможности. "
            "Так ты распределишь внимание без лишней спешки и проверишь договорённости."
        )
        response_path.write_text(json.dumps(response, ensure_ascii=False), encoding="utf-8")
        with self.assertRaisesRegex(BatchError, "конкретным транзитным событием"):
            validate_and_build(input_path, response_path, self.root / "candidate.json")


    def test_one_sign_pilot_is_locked_and_candidate_is_saved_before_and_after_ai(self):
        workflow_path = Path(__file__).resolve().parents[1] / ".github" / "workflows" / "astro-ai-public-weekly-pilot.yml"
        workflow = workflow_path.read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", workflow)
        self.assertIn("default: false", workflow)
        self.assertIn("actions: read", workflow)
        self.assertIn("PILOT_LOCK_NAME: astro-aries-weekly-pilot-once-v1", workflow)
        self.assertIn('url.searchParams.set("name", process.env.PILOT_LOCK_NAME)', workflow)
        self.assertIn("if (!response.ok)", workflow)
        self.assertIn("artifact.expired !== true", workflow)
        self.assertEqual(workflow.count('method: "POST"'), 1)

        token_check = workflow.index("Verify preview token is configured before locking the pilot")
        lock_check = workflow.index("Refuse a repeated pilot before spending AI quota")
        lock_upload = workflow.index("Store one-shot lock before spending AI quota")
        qwen_post = workflow.index("Make exactly one Qwen request for Aries weekly forecast")
        candidate_upload = workflow.index("Save validated candidate as a review-only artifact")
        self.assertLess(token_check, lock_check)
        self.assertLess(lock_check, lock_upload)
        self.assertLess(lock_upload, qwen_post)
        self.assertLess(qwen_post, candidate_upload)
        self.assertEqual(workflow.count("retention-days: 90"), 2)
        self.assertIn("path: /tmp/astro-ai-pilot-lock.json", workflow)
        self.assertIn("path: /tmp/aries-weekly-review-candidate.json", workflow)
        self.assertIn("publication?.published !== false", workflow)


    def test_validate_rejects_focus_that_mentions_planet_but_not_transit_aspect(self):
        input_path = self.root / "aries.input.json"
        response_path = self.root / "aries.response.json"
        prepare(self.source, "this_week", input_path, sign="aries")
        response = {"items": [sample_response()["items"][0]]}
        response["items"][0]["focus"] = (
            "Меркурий связывает рабочие и личные вопросы: выдели главный приоритет номер один. "
            "Обсуди условия заранее, сопоставь сроки и реальные возможности. "
            "Так ты распределишь внимание без лишней спешки и проверишь договорённости."
        )
        response_path.write_text(json.dumps(response, ensure_ascii=False), encoding="utf-8")
        with self.assertRaisesRegex(BatchError, "конкретным транзитным событием"):
            validate_and_build(input_path, response_path, self.root / "candidate.json")



if __name__ == "__main__":
    unittest.main()
