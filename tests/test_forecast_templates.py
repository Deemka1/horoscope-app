"""Structural and behavioral tests for transit-driven forecast copy."""
import ast
import re
import unittest
from pathlib import Path

SIGNS = {
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
}
PERIODS = {"this_week", "next_week", "this_month", "next_month", "this_year"}
ROOT = Path(__file__).resolve().parents[1]
GENERATOR_SOURCE = ROOT.joinpath("generate.py").read_text(encoding="utf-8")
GENERATOR_TREE = ast.parse(GENERATOR_SOURCE)


def load_generator_assignments():
    names = {"WEEKLY_TEXTS", "MONTHLY_TEXTS", "YEARLY_TEXTS", "PERIOD_AVOIDS"}
    found = {}
    for node in GENERATOR_TREE.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id in names:
                    found[target.id] = ast.literal_eval(node.value)
    return found


def load_transit_copy_helpers():
    wanted = {
        "_transit_house_topics",
        "_build_transit_action_copy",
        "_build_transit_focus_copy",
        "_fit_public_forecast_phrase",
        "_public_opportunity_sentence",
        "_build_public_library_copy",
        "build_transit_driven_text",
    }
    nodes = [
        node for node in GENERATOR_TREE.body
        if (
            isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
            and node.name in wanted
        ) or (
            isinstance(node, ast.Assign)
            and any(
                isinstance(target, ast.Name)
                and target.id in {"PUBLIC_SHORT_RISK_EXPLANATIONS", "PUBLIC_SHORT_MEANING_REWRITES"}
                for target in node.targets
            )
        )
    ]
    namespace = {
        "SIGN_HOUSE_TOPICS": [f"тема дома {number}" for number in range(1, 13)],
        "re": re,
        "compact_forecast_copy": lambda value, limit, **kwargs: value[:limit],
    }
    exec(compile(ast.Module(body=nodes, type_ignores=[]), "generate.py", "exec"), namespace)
    return namespace


TEMPLATES = load_generator_assignments()
TRANSIT_COPY = load_transit_copy_helpers()


class ForecastTemplateStructureTests(unittest.TestCase):
    def test_daily_copy_is_no_longer_selected_from_static_arrays(self):
        self.assertNotIn("DAILY_TEXTS", GENERATOR_SOURCE)
        self.assertNotRegex(GENERATOR_SOURCE, r"day_of_year\s*%\s*5")
        self.assertIn("def build_transit_driven_text", GENERATOR_SOURCE)
        self.assertIn('elif period == "this_week":', GENERATOR_SOURCE)

    def test_all_signs_have_four_weekly_and_monthly_variants(self):
        for name in ("WEEKLY_TEXTS", "MONTHLY_TEXTS"):
            values = TEMPLATES[name]
            self.assertEqual(set(values), SIGNS)
            for sign, variants in values.items():
                with self.subTest(section=name, sign=sign):
                    self.assertEqual(len(variants), 4)
                    self.assertTrue(all(text.strip() for text in variants))

    def test_every_period_template_splits_into_two_distinct_usable_blocks(self):
        banks = {
            "WEEKLY_TEXTS": TEMPLATES["WEEKLY_TEXTS"],
            "MONTHLY_TEXTS": TEMPLATES["MONTHLY_TEXTS"],
            "YEARLY_TEXTS": TEMPLATES["YEARLY_TEXTS"],
        }
        for bank_name, signs in banks.items():
            for sign, templates in signs.items():
                variants = templates if isinstance(templates, list) else [templates]
                for index, template in enumerate(variants):
                    with self.subTest(bank=bank_name, sign=sign, variant=index):
                        headline, separator, supporting = template.strip().partition(".")
                        headline = (headline + ".").strip()
                        supporting = supporting.strip()
                        self.assertTrue(separator, "Template needs a sentence boundary for focus/do split")
                        self.assertGreaterEqual(len(headline), 40, "Focus headline is too short")
                        self.assertLessEqual(len(headline), 90, "Focus headline exceeds renderer limit")
                        self.assertGreaterEqual(len(supporting), 40, "Supporting action is too short")
                        self.assertNotEqual(headline, supporting)

    def test_yearly_and_period_cautions_cover_every_sign(self):
        self.assertEqual(set(TEMPLATES["YEARLY_TEXTS"]), SIGNS)
        self.assertEqual(set(TEMPLATES["PERIOD_AVOIDS"]), SIGNS)
        for sign in SIGNS:
            with self.subTest(sign=sign):
                self.assertTrue(TEMPLATES["YEARLY_TEXTS"][sign].strip())
                self.assertEqual(set(TEMPLATES["PERIOD_AVOIDS"][sign]), PERIODS)

    def test_remaining_templates_do_not_contain_upsell_or_formal_address(self):
        all_text = []
        for sign in SIGNS:
            all_text.extend(TEMPLATES["WEEKLY_TEXTS"][sign])
            all_text.extend(TEMPLATES["MONTHLY_TEXTS"][sign])
            all_text.append(TEMPLATES["YEARLY_TEXTS"][sign])
            all_text.extend(TEMPLATES["PERIOD_AVOIDS"][sign].values())
        joined = "\n".join(all_text).lower()
        self.assertNotRegex(joined, r"полный разбор|в полном разборе")
        self.assertNotRegex(joined, r"\b(?:вы|вам|вас|ваш|ваша|ваши|вашей|вашего|вашему|вашим|вами)\b")


class PublicLibraryCopyTests(unittest.TestCase):
    def test_library_copy_preserves_editorial_text_without_appended_filler(self):
        entry = {
            "meaning": "Твои слова напрямую влияют на партнёрские отношения. Сейчас важно договариваться.",
            "advice": "Выдели время на прямой разговор с партнёром.",
            "risk": "Перетягивание одеяла на себя — говоришь только ты, а партнёр молчит.",
        }
        result = TRANSIT_COPY["_build_public_library_copy"](entry)
        self.assertEqual(result["focus"], entry["meaning"])
        self.assertEqual(result["do"], entry["advice"])
        self.assertEqual(result["avoid"], entry["risk"])

    def test_short_library_fields_are_not_rewritten_or_augmented(self):
        entry = {
            "meaning": "Легкость в общении с партнером.",
            "opportunity": "Возможность укрепить отношения.",
            "advice": "Предложи партнеру новый опыт.",
            "risk": "Избегание проблем.",
        }
        result = TRANSIT_COPY["_build_public_library_copy"](entry)
        self.assertEqual(result["focus"], entry["meaning"])
        self.assertEqual(result["do"], entry["advice"])
        self.assertEqual(result["avoid"], entry["risk"])

    def test_long_library_fields_are_trimmed_without_added_copy(self):
        entry = {
            "meaning": "Первая законченная фраза. " + "Вторая фраза содержит много дополнительных слов и деталей. " * 5,
            "advice": "Первая рекомендация. " + "Вторая рекомендация содержит дополнительные подробности. " * 5,
            "risk": "Первый риск. " + "Второй риск содержит дополнительные подробности. " * 5,
        }
        result = TRANSIT_COPY["_build_public_library_copy"](entry)
        self.assertLessEqual(len(result["focus"]), 175)
        self.assertLessEqual(len(result["do"]), 175)
        self.assertLessEqual(len(result["avoid"]), 145)
        self.assertTrue(result["focus"].endswith("."))
        self.assertTrue(result["do"].endswith("."))
        self.assertTrue(result["avoid"].endswith("."))
        self.assertNotIn("конкретным шагом", result["do"].lower())

    def test_long_copy_helper_cuts_only_at_sentence_boundary(self):
        source = "Первая законченная фраза. Вторая фраза содержит много дополнительных слов и деталей."
        self.assertEqual(
            TRANSIT_COPY["_fit_public_forecast_phrase"](source, 35),
            "Первая законченная фраза.",
        )
class TransitDrivenCopyTests(unittest.TestCase):
    def test_harmonious_aspect_uses_interpretation_and_house_topics(self):
        event = {
            "title": "Венера — Марс: секстиль",
            "aspect": "секстиль",
            "houses": [8, 6],
            "interpretation": "Венера и Марс образуют секстиль: сотрудничество в общих ресурсах и повседневной работе.",
        }
        result = TRANSIT_COPY["build_transit_driven_text"]([event])
        self.assertIn("Венера — Марс: секстиль", result["focus"])
        self.assertIn("сотрудничество", result["focus"])
        self.assertIn("Темы: тема дома 8, тема дома 6", result["focus"])
        self.assertIn("Используй эту энергию", result["do"])
        self.assertIn("тема дома 8", result["do"])
        self.assertIn("Не расслабляйся слишком сильно", result["avoid"])
        self.assertIn("тема дома 8", result["avoid"])

    def test_tense_aspect_uses_cautionary_action_and_named_house_topics(self):
        event = {
            "aspect": "квадрат",
            "house1_topic": "партнёрства и договорённости",
            "house2_topic": "дом и семья",
            "interpretation": "Марс в квадрате к Луне требует осторожности.",
        }
        result = TRANSIT_COPY["build_transit_driven_text"]([event])
        self.assertIn("Сдерживай импульсы", result["do"])
        self.assertIn("партнёрства и договорённости", result["do"])
        self.assertIn("Не принимай решений на эмоциях", result["avoid"])
        self.assertIn("партнёрства и договорённости", result["avoid"])

    def test_weekly_timeline_event_takes_precedence_over_daily_snapshot(self):
        daily = {"aspect": "секстиль", "houses": [1, 2], "interpretation": "Дневное событие."}
        weekly = {
            "aspect": "оппозиция",
            "house1_topic": "карьера",
            "house2_topic": "дом",
            "interpretation": "Главное событие недели.",
        }
        result = TRANSIT_COPY["build_transit_driven_text"](
            [daily], {"exact_aspect_events": [], "aspect_events": [weekly]}
        )
        self.assertIn(weekly["interpretation"], result["focus"])
        self.assertIn("Темы: карьера, дом", result["focus"])
        self.assertIn("Сдерживай импульсы", result["do"])

    def test_empty_transits_use_neutral_fallback(self):
        result = TRANSIT_COPY["build_transit_driven_text"]([])
        self.assertEqual(result["focus"], "Сейчас лучше спокойно заняться текущими делами и не торопить события.")
        self.assertTrue(result["do"])
        self.assertTrue(result["avoid"])


if __name__ == "__main__":
    unittest.main()
