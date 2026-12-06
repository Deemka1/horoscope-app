"""Tests for the isolated, non-publishing 36-forecast preview builder."""
import unittest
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

    def test_missing_fallback_copy_fails_closed(self):
        with patch("forecast_preview.build_period_timeline", return_value={}):
            with patch("forecast_preview.get_cached_astro_data", return_value={}):
                with self.assertRaisesRegex(ValueError, "Missing reviewed fallback"):
                    build_forecast_preview(date(2027, 1, 13), {})


if __name__ == "__main__":
    unittest.main()
