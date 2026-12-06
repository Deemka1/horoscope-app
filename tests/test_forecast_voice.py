"""Regression tests for the forecast voice normalizer.

Load only the normalizer AST node so importing generate.py does not run the
scheduled horoscope generation and its ephemeris/network work.
"""
import ast
import re
import unittest
from pathlib import Path


def load_normalizer():
    source = Path(__file__).resolve().parents[1].joinpath("astro_engine.py").read_text(encoding="utf-8")
    module = ast.parse(source)
    function = next(
        node for node in module.body
        if isinstance(node, ast.FunctionDef) and node.name == "normalize_forecast_voice"
    )
    isolated = ast.Module(body=[ast.Import(names=[ast.alias(name="re")]), function], type_ignores=[])
    isolated = ast.fix_missing_locations(isolated)
    namespace = {}
    exec(compile(isolated, "generate.py", "exec"), namespace)
    return namespace["normalize_forecast_voice"]


normalize_forecast_voice = load_normalizer()


class ForecastVoiceTests(unittest.TestCase):
    def test_future_tense_verbs_use_singular_second_person(self):
        cases = {
            "Вы преодолеете препятствия": "Ты преодолеешь препятствия",
            "Если вы достигнете цели": "Если ты достигнешь цели",
            "То, что вы пообещаете, будет важно выполнить": "То, что ты пообещаешь, будет важно выполнить",
            "Если вы сможете ясно объяснить": "Если ты сможешь ясно объяснить",
            "То, что вы отложите сегодня": "То, что ты отложишь сегодня",
            "То, что вы оптимизируете": "То, что ты оптимизируешь",
            "То, что вы изучите": "То, что ты изучишь",
            "То, что вы распространяете": "То, что ты распространяешь",
            "То, как вы себя проявите": "То, как ты себя проявишь",
        }
        for source, expected in cases.items():
            with self.subTest(source=source):
                self.assertEqual(normalize_forecast_voice(source), expected)

    def test_instrumental_pronoun_after_preposition_is_preserved(self):
        self.assertEqual(
            normalize_forecast_voice("Окружающие готовы следовать за вами."),
            "Окружающие готовы следовать за тобой.",
        )

    def test_gender_neutral_rewrite_for_past_plural_form(self):
        self.assertEqual(
            normalize_forecast_voice("Выбирай то, что вы откладывали."),
            "Выбирай то, что давно оставалось нерешённым.",
        )

    def test_existing_informal_voice_is_not_damaged(self):
        text = "Действуй смело и доверяй себе."
        self.assertEqual(normalize_forecast_voice(text), text)


if __name__ == "__main__":
    unittest.main()
