"""Structural regression tests for all zodiac forecast templates."""
import ast
import re
import unittest
from pathlib import Path

SIGNS = {
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
}
PERIODS = {"this_week", "next_week", "this_month", "next_month", "this_year"}


def load_generator_assignments():
    source = Path(__file__).resolve().parents[1].joinpath("generate.py").read_text(encoding="utf-8")
    tree = ast.parse(source)
    names = {"DAILY_TEXTS", "WEEKLY_TEXTS", "MONTHLY_TEXTS", "YEARLY_TEXTS", "PERIOD_AVOIDS"}
    found = {}
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id in names:
                    found[target.id] = ast.literal_eval(node.value)
    return found


TEMPLATES = load_generator_assignments()


class ForecastTemplateStructureTests(unittest.TestCase):
    def test_all_twelve_signs_have_five_daily_variants_per_field(self):
        daily = TEMPLATES["DAILY_TEXTS"]
        self.assertEqual(set(daily), SIGNS)
        limits = {"focus": 175, "do": 175, "avoid": 125}
        for sign, fields in daily.items():
            with self.subTest(sign=sign):
                self.assertEqual(set(fields), set(limits))
                for field, variants in fields.items():
                    self.assertEqual(len(variants), 5, f"{sign}.{field} must have five daily variants")
                    for index, text in enumerate(variants):
                        self.assertTrue(text.strip(), f"{sign}.{field}[{index}] is empty")
                        self.assertGreaterEqual(len(text.strip()), 40, f"{sign}.{field}[{index}] is too short")
                        self.assertLessEqual(len(text.strip()), limits[field], f"{sign}.{field}[{index}] exceeds its copy limit")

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

    def test_templates_do_not_contain_upsell_or_formal_address(self):
        all_text = []
        for sign in SIGNS:
            for field in TEMPLATES["DAILY_TEXTS"][sign].values():
                all_text.extend(field)
            all_text.extend(TEMPLATES["WEEKLY_TEXTS"][sign])
            all_text.extend(TEMPLATES["MONTHLY_TEXTS"][sign])
            all_text.append(TEMPLATES["YEARLY_TEXTS"][sign])
            all_text.extend(TEMPLATES["PERIOD_AVOIDS"][sign].values())
        joined = "\n".join(all_text).lower()
        self.assertNotRegex(joined, r"полный разбор|в полном разборе")
        self.assertNotRegex(joined, r"\b(?:вы|вам|вас|ваш|ваша|ваши|вашей|вашего|вашему|вашим|вами)\b")


if __name__ == "__main__":
    unittest.main()
