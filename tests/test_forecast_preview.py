"""Tests for the isolated, non-publishing 36-forecast preview builder."""
import json
import unittest
from pathlib import Path
from datetime import date
from unittest.mock import patch

from forecast_preview import build_forecast_preview


FALLBACK = {
    sign: {
        period: {
            "focus": f"{sign} {period}: период подходит для спокойной оценки обстоятельств.",
            "do": "Сверяй планы с реальными сроками и доступными ресурсами.",
            "avoid": "Не принимай важные решения под давлением спешки.",
        }
        for period in ("today", "this_week", "this_month")
    }
    for sign in (
        "aries", "taurus", "gemini", "cancer", "leo", "virgo",
        "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
    )
}

TIMELINE = {
    "exact_aspect_events": [{
        "planet1_key": "venus", "planet2_key": "mars",
        "planet1": "Венера", "planet2": "Марс", "aspect": "секстиль",
        "exact_at": "13.01.2027 14:30", "house1": 2, "house2": 7,
    }]
}


class ForecastPreviewTests(unittest.TestCase):
    @patch("forecast_preview.build_period_timeline", return_value=TIMELINE)
    @patch("forecast_preview.get_cached_astro_data", return_value={"fixture": True})
    def test_builds_exactly_36_forecasts_for_all_signs_and_periods(
        self, _astro, _timeline
    ):
        result = build_forecast_preview(date(2027, 1, 13), FALLBACK)
        self.assertEqual(result["forecast_count"], 36)
        self.assertEqual(len(result["forecasts"]), 36)
        self.assertEqual(
            {item["sign"] for item in result["forecasts"]},
            {
                "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
                "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы",
            },
        )
        self.assertEqual(
            {item["period"] for item in result["forecasts"]},
            {"day", "week", "month"},
        )

    @patch("forecast_preview.build_period_timeline", return_value=TIMELINE)
    @patch("forecast_preview.get_cached_astro_data", return_value={"fixture": True})
    def test_all_composed_copy_fields_fit_production_schema_limits(self, _astro, _timeline):
        result = build_forecast_preview(date(2027, 1, 13), FALLBACK)
        for item in result["forecasts"]:
            self.assertLessEqual(len(item["overview"]), 175)
            self.assertLessEqual(len(item["recommendation"]), 175)
            self.assertLessEqual(len(item["caution"]), 145)

    @patch("forecast_preview.build_period_timeline", return_value=TIMELINE)
    @patch("forecast_preview.get_cached_astro_data", return_value={"fixture": True})
    def test_composed_forecasts_keep_traceable_exact_transit_sources(
        self, _astro, _timeline
    ):
        result = build_forecast_preview(date(2027, 1, 13), FALLBACK)
        daily = next(
            item for item in result["forecasts"]
            if item["sign"] == "Телец" and item["period"] == "day"
        )
        self.assertEqual(daily["composition"], "transit_driven")
        self.assertEqual(daily["source_events"][0]["event_type"], "exact_aspect")
        self.assertIn("exact-aspect:venus:mars", daily["source_events"][0]["source_id"])


    @patch("forecast_preview.build_period_timeline", return_value=TIMELINE)
    @patch("forecast_preview.get_cached_astro_data", return_value={"fixture": True})
    def test_same_transit_gets_distinct_day_week_month_context(
        self, _astro, _timeline
    ):
        result = build_forecast_preview(date(2027, 1, 13), FALLBACK)
        forecasts = {
            item["period"]: item for item in result["forecasts"]
            if item["sign"] == "Телец"
        }
        daily = forecasts["day"]["overview"]
        weekly = forecasts["week"]["overview"]
        monthly = forecasts["month"]["overview"]
        self.assertIn("13.01:", daily)
        self.assertNotIn("недели", daily)
        self.assertIn("недели", weekly)
        self.assertIn("месяца", monthly)
        self.assertEqual(
            forecasts["day"]["source_events"][0]["source_id"],
            forecasts["week"]["source_events"][0]["source_id"],
        )
        self.assertEqual(
            forecasts["week"]["source_events"][0]["source_id"],
            forecasts["month"]["source_events"][0]["source_id"],
        )

    def test_editorial_copy_overrides_change_only_named_fields(self):
        overrides = {
            "sagittarius": {
                "today": {
                    "do": "Сегодня выпиши три критерия и задай один вопрос практику."
                }
            }
        }
        original = FALLBACK["sagittarius"]["today"]["do"]
        with patch("forecast_preview.build_period_timeline", return_value={}):
            with patch("forecast_preview.get_cached_astro_data", return_value={}):
                result = build_forecast_preview(
                    date(2027, 1, 13), FALLBACK, copy_overrides=overrides
                )
        daily = next(
            item for item in result["forecasts"]
            if item["sign"] == "Стрелец" and item["period"] == "day"
        )
        weekly = next(
            item for item in result["forecasts"]
            if item["sign"] == "Стрелец" and item["period"] == "week"
        )
        self.assertEqual(daily["recommendation"], overrides["sagittarius"]["today"]["do"])
        self.assertEqual(
            weekly["recommendation"], FALLBACK["sagittarius"]["this_week"]["do"]
        )
        self.assertEqual(FALLBACK["sagittarius"]["today"]["do"], original)

    @patch("forecast_preview.build_period_timeline", return_value=TIMELINE)
    @patch("forecast_preview.get_cached_astro_data", return_value={"fixture": True})
    def test_copy_overrides_replace_transit_driven_fields_too(self, _astro, _timeline):
        replacement = "Сделай один конкретный шаг и проверь результат."
        result = build_forecast_preview(
            date(2027, 1, 13), FALLBACK,
            copy_overrides={"sagittarius": {"today": {"do": replacement}}},
        )
        daily = next(
            item for item in result["forecasts"]
            if item["sign"] == "Стрелец" and item["period"] == "day"
        )
        self.assertEqual(daily["composition"], "transit_driven")
        self.assertEqual(daily["recommendation"], replacement)

    def test_copy_overrides_reject_unknown_fields_and_empty_copy(self):
        with self.assertRaisesRegex(ValueError, "Unsupported copy override field"):
            build_forecast_preview(
                date(2027, 1, 13), FALLBACK,
                copy_overrides={"aries": {"today": {"cta": "Купи сейчас"}}},
            )
        with self.assertRaisesRegex(ValueError, "must be non-empty text"):
            build_forecast_preview(
                date(2027, 1, 13), FALLBACK,
                copy_overrides={"aries": {"today": {"do": " "}}},
            )

    def test_checked_in_candidates_apply_only_to_their_nine_targets(self):
        candidate_path = Path(__file__).resolve().parents[1] / "forecast_copy_candidates.json"
        candidates = json.loads(candidate_path.read_text(encoding="utf-8"))
        self.assertEqual(sum(len(periods) for periods in candidates.values()), 9)
        expected_theme_terms = {
            ("sagittarius", "today"): ("личного проекта",),
            ("sagittarius", "this_week"): ("личного проекта", "отдых"),
            ("aquarius", "today"): ("своего круга", "долгосрочный план"),
            ("aries", "this_week"): ("поездки", "бюджетом"),
            ("leo", "this_week"): ("творческую идею", "близким"),
            ("taurus", "today"): ("общие расходы", "обязательства"),
            ("libra", "this_month"): ("поездке", "обучению", "бюджетом"),
            ("pisces", "this_week"): ("карьерной цели",),
            ("pisces", "this_month"): ("домашние обязанности", "карьерному плану"),
        }
        for (sign, period), terms in expected_theme_terms.items():
            copy = candidates[sign][period]["do"].lower()
            self.assertTrue(
                all(term in copy for term in terms),
                f"{sign}/{period} recommendation must reflect its forecast themes: {copy}",
            )

        with patch("forecast_preview.build_period_timeline", return_value={}):
            with patch("forecast_preview.get_cached_astro_data", return_value={}):
                result = build_forecast_preview(
                    date(2027, 1, 13), FALLBACK, copy_overrides=candidates
                )

        sign_names = {
            "aries": "Овен", "leo": "Лев",
            "sagittarius": "Стрелец", "aquarius": "Водолей",
            "taurus": "Телец", "gemini": "Близнецы", "pisces": "Рыбы",
            "libra": "Весы", "capricorn": "Козерог",
            "cancer": "Рак", "virgo": "Дева", "scorpio": "Скорпион",
        }
        period_names = {
            "today": "day", "this_week": "week", "this_month": "month",
        }
        self.assertEqual(result["forecast_count"], 36)
        for sign_key, periods in candidates.items():
            for source_period, fields in periods.items():
                item = next(
                    forecast for forecast in result["forecasts"]
                    if forecast["sign"] == sign_names[sign_key]
                    and forecast["period"] == period_names[source_period]
                )
                for field, value in fields.items():
                    output_field = {"focus": "overview", "do": "recommendation", "avoid": "caution"}[field]
                    self.assertEqual(item[output_field], value)

    def test_missing_fallback_copy_fails_closed(self):
        with patch("forecast_preview.build_period_timeline", return_value={}):
            with patch("forecast_preview.get_cached_astro_data", return_value={}):
                with self.assertRaisesRegex(ValueError, "Missing reviewed fallback"):
                    build_forecast_preview(date(2027, 1, 13), {})


if __name__ == "__main__":
    unittest.main()
