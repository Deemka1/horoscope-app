"""Regression tests for the extracted astronomical calculation layer."""
import unittest
from datetime import date

from astro_engine import (
    calculate_major_aspects,
    get_period_info,
    get_solar_house_context,
)


class AstroEngineTests(unittest.TestCase):
    def test_major_aspects_are_calculated_from_longitudes(self):
        planets = [
            {"key": "sun", "name": "Солнце", "longitude": 0.0},
            {"key": "moon", "name": "Луна", "longitude": 90.0},
            {"key": "mars", "name": "Марс", "longitude": 180.0},
        ]
        aspects = calculate_major_aspects(planets)
        self.assertEqual({item["aspect"] for item in aspects}, {"квадрат", "оппозиция"})
        self.assertTrue(all(item["orb"] == 0 for item in aspects))

    def test_solar_house_context_maps_planets_and_aspects(self):
        positions = [
            {"key": "sun", "name": "Солнце", "sign": "Aries", "retrograde": False},
            {"key": "venus", "name": "Венера", "sign": "Gemini", "retrograde": False},
        ]
        aspects = [{
            "planet1": "Солнце", "planet2": "Венера", "aspect": "секстиль",
            "angle": 60, "orb": 1.0,
        }]
        houses, contextual = get_solar_house_context("Aries", positions, aspects)
        self.assertEqual([item["house"] for item in houses], [1, 3])
        self.assertEqual((contextual[0]["house1"], contextual[0]["house2"]), (1, 3))

    def test_period_ranges_handle_year_boundary(self):
        today = date(2026, 12, 31)
        start, end, snapshot = get_period_info(today, "next_month")
        self.assertEqual((start, end, snapshot), (date(2027, 1, 1), date(2027, 1, 31), date(2027, 1, 1)))
        start, end, _ = get_period_info(today, "next_week")
        self.assertEqual((start, end), (date(2027, 1, 4), date(2027, 1, 10)))


if __name__ == "__main__":
    unittest.main()
