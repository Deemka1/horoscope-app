"""Tests for adapting real astro_engine timeline records to composer events."""
import unittest
from datetime import date

from forecast_event_adapter import adapt_period_timeline
from forecast_composer import compose_forecast
from astro_interpretations import build_aspect_forecast_guidance


class ForecastEventAdapterTests(unittest.TestCase):
    def setUp(self):
        self.start = date(2027, 1, 1)
        self.end = date(2027, 1, 31)

    def test_exact_aspect_keeps_source_identity_and_house_interpretation(self):
        timeline = {
            "exact_aspect_events": [{
                "planet1_key": "venus", "planet2_key": "mars",
                "planet1": "Венера", "planet2": "Марс", "aspect": "секстиль",
                "exact_at": "12.01.2027 14:30", "house1": 2, "house2": 7,
            }]
        }
        result = adapt_period_timeline("Телец", self.start, self.end, timeline)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["event_type"], "exact_aspect")
        self.assertEqual(result[0]["date"], "2027-01-12T14:30+03:00")
        self.assertIn("денег и личных ресурсов", result[0]["interpretation"])
        self.assertEqual(result[0]["summary_title"], "секстиль Венеры и Марса")
        self.assertLessEqual(len(result[0]["interpretation"]), 190)
        self.assertTrue(result[0]["source_id"].startswith("exact-aspect:"))
        self.assertEqual(result[0]["house1"], 2)
        self.assertEqual(result[0]["house2"], 7)
        self.assertEqual(result[0]["house1_topic"], "деньги и личные ресурсы")
        self.assertEqual(result[0]["house2_topic"], "партнёрства и договорённости")
        self.assertIn("Венеры (отношения)", result[0]["recommendation"])
        self.assertIn("Марса (действия)", result[0]["recommendation"])

    def test_same_aspect_gets_distinct_interpretation_for_each_period(self):
        timeline = {"exact_aspect_events": [{"planet1_key": "moon", "planet2_key": "mercury", "planet1": "Луна", "planet2": "Меркурий", "aspect": "соединение", "exact_at": "07.12.2026 22:28", "house1": 9, "house2": 9}]}
        copies = {period: adapt_period_timeline("Овен", date(2026, 12, 1), date(2026, 12, 31), timeline, period=period)[0]["interpretation"] for period in ("day", "week", "month")}
        self.assertEqual(len(set(copies.values())), 3)

    def test_same_house_aspect_uses_grammatically_correct_wording(self):
        timeline = {
            "exact_aspect_events": [{
                "planet1_key": "moon", "planet2_key": "mercury",
                "planet1": "Луна", "planet2": "Меркурий", "aspect": "соединение",
                "exact_at": "07.12.2026 22:28", "house1": 9, "house2": 9,
            }]
        }
        result = adapt_period_timeline(
            "Овен", date(2026, 12, 1), date(2026, 12, 31), timeline
        )
        copy = result[0]["interpretation"]
        self.assertIn("теме", copy)
        self.assertIn("путешествий и мировоззрения", copy)
        self.assertNotIn("обе сферы", copy)
        self.assertIn("соединен", copy.lower())
        self.assertNotIn("Темы усиливают друг друга", copy)
        self.assertLessEqual(len(copy), 190)

    def test_each_aspect_has_a_distinct_astrological_meaning(self):
        base = {
            "planet1_key": "venus", "planet2_key": "mars",
            "planet1": "Венера", "planet2": "Марс",
            "exact_at": "12.01.2027 14:30", "house1": 2, "house2": 7,
        }
        copies = {}
        for aspect in ("соединение", "секстиль", "квадрат", "трин", "оппозиция"):
            item = dict(base, aspect=aspect)
            copies[aspect] = adapt_period_timeline(
                "Телец", self.start, self.end,
                {"exact_aspect_events": [item]},
            )[0]["interpretation"]
        self.assertEqual(len(set(copies.values())), 5)
        self.assertIn("соединени", copies["соединение"].lower())
        self.assertIn("секстил", copies["секстиль"].lower())
        self.assertIn("квадрат", copies["квадрат"].lower())
        self.assertIn("трин", copies["трин"].lower())
        self.assertIn("оппозиц", copies["оппозиция"].lower())

    def test_aspect_copy_is_deterministic_and_house_specific(self):
        base = {
            "planet1_key": "venus", "planet2_key": "mars",
            "planet1": "Венера", "planet2": "Марс", "aspect": "секстиль",
            "exact_at": "12.01.2027 14:30", "house1": 2, "house2": 7,
        }
        first = adapt_period_timeline(
            "Телец", self.start, self.end, {"exact_aspect_events": [base]}
        )[0]["interpretation"]
        second = adapt_period_timeline(
            "Телец", self.start, self.end, {"exact_aspect_events": [base]}
        )[0]["interpretation"]
        other_houses = dict(base, house1=3, house2=9)
        third = adapt_period_timeline(
            "Телец", self.start, self.end,
            {"exact_aspect_events": [other_houses]},
        )[0]["interpretation"]
        self.assertEqual(first, second)
        self.assertIn("общения и обучения", third)
        self.assertIn("путешествий и мировоззрения", third)

    def test_same_aspect_varies_with_different_house_topics(self):
        base = {
            "planet1_key": "venus", "planet2_key": "mars",
            "planet1": "Венера", "planet2": "Марс", "aspect": "секстиль",
            "exact_at": "12.01.2027 14:30", "house1": 2, "house2": 2,
        }
        first = adapt_period_timeline(
            "Телец", self.start, self.end,
            {"exact_aspect_events": [base]},
        )[0]["interpretation"]
        other_topic = dict(base, house1=5, house2=5)
        second = adapt_period_timeline(
            "Телец", self.start, self.end,
            {"exact_aspect_events": [other_topic]},
        )[0]["interpretation"]
        self.assertNotEqual(first, second)

    def test_long_aspect_copy_never_ends_with_truncation_ellipsis(self):
        for house1 in range(1, 13):
            for house2 in range(1, 13):
                for aspect in ("соединение", "секстиль", "квадрат", "трин", "оппозиция"):
                    with self.subTest(house1=house1, house2=house2, aspect=aspect):
                        timeline = {
                            "exact_aspect_events": [{
                                "planet1_key": "jupiter", "planet2_key": "neptune",
                                "planet1": "Юпитер", "planet2": "Нептун",
                                "aspect": aspect, "exact_at": "10.12.2026 12:00",
                                "house1": house1, "house2": house2,
                            }]
                        }
                        copy = adapt_period_timeline(
                            "Близнецы", date(2026, 12, 1), date(2026, 12, 31),
                            timeline,
                        )[0]["interpretation"]
                        self.assertLessEqual(len(copy), 145)
                        self.assertFalse(copy.endswith(("…", "...")))
                        self.assertTrue(copy.endswith((".", "!", "?")))

    def test_planet_pair_guidance_is_distinct_and_fits_production_limits(self):
        planet_keys = (
            "sun", "moon", "mercury", "venus", "mars",
            "jupiter", "saturn", "uranus", "neptune", "pluto",
        )
        for planet1 in planet_keys:
            for planet2 in planet_keys:
                for aspect in ("соединение", "секстиль", "квадрат", "трин", "оппозиция"):
                    with self.subTest(planet1=planet1, planet2=planet2, aspect=aspect):
                        guidance = build_aspect_forecast_guidance(
                            planet1, planet2, aspect,
                            "общие ресурсы и глубокие перемены",
                            "путешествия и мировоззрение",
                        )
                        self.assertLessEqual(len(guidance["recommendation"]), 175)
                        self.assertLessEqual(len(guidance["caution"]), 145)
                        self.assertTrue(guidance["recommendation"].endswith("."))
                        self.assertTrue(guidance["caution"].endswith("."))

        mercury_mars = build_aspect_forecast_guidance(
            "mercury", "mars", "квадрат",
            "общение и обучение", "работа и повседневные привычки",
        )
        venus_jupiter = build_aspect_forecast_guidance(
            "venus", "jupiter", "квадрат",
            "общение и обучение", "работа и повседневные привычки",
        )
        self.assertIn("Меркурия (общение)", mercury_mars["recommendation"])
        self.assertIn("Марса (действия)", mercury_mars["recommendation"])
        self.assertNotEqual(
            mercury_mars["recommendation"], venus_jupiter["recommendation"]
        )
        self.assertIn("общение", mercury_mars["caution"])
        self.assertIn("действия", mercury_mars["caution"])

        period_guidance = {
            period: build_aspect_forecast_guidance(
                "mercury", "mars", "квадрат",
                "общение и обучение", "работа и повседневные привычки",
                period=period,
            )
            for period in ("day", "week", "month")
        }
        self.assertEqual(
            len({item["recommendation"] for item in period_guidance.values()}), 3
        )
        self.assertEqual(
            len({item["caution"] for item in period_guidance.values()}), 3
        )
        venus_mars_month = build_aspect_forecast_guidance(
            "venus", "mars", "секстиль",
            "общие ресурсы и глубокие перемены",
            "работа и повседневные привычки",
            period="month",
        )
        self.assertIn("отношений", venus_mars_month["caution"])
        self.assertIn("действий", venus_mars_month["caution"])

    def test_exact_ingress_maps_house_topic(self):
        timeline = {
            "exact_planet_ingresses": [{
                "planet_key": "jupiter", "planet": "Юпитер",
                "from_sign": "Близнецы", "to_sign": "Рак",
                "exact_at": "08.01.2027 09:00", "house": 3,
                "house_topic": "общение и обучение",
            }]
        }
        result = adapt_period_timeline("Телец", self.start, self.end, timeline)
        self.assertEqual(result[0]["event_type"], "exact_ingress")
        self.assertEqual(result[0]["house"], 3)
        self.assertEqual(result[0]["house_topic"], "общение и обучение")
        self.assertIn("общение и обучение", result[0]["interpretation"])

    def test_sampled_aspect_uses_closest_sample_date(self):
        timeline = {
            "aspect_events": [{
                "planet1_key": "sun", "planet2_key": "saturn",
                "planet1": "Солнце", "planet2": "Сатурн", "aspect": "квадрат",
                "closest_date": "18.01",
                "house1": 2, "house2": 7,
                "interpretation": "Аспект заметен в дневных срезах.",
            }]
        }
        result = adapt_period_timeline("Телец", self.start, self.end, timeline)
        self.assertEqual(result[0]["event_type"], "sampled_aspect_window")
        self.assertEqual(result[0]["date"], "2027-01-18")
        self.assertEqual(result[0]["summary_title"], "квадрат Солнца и Сатурна")
        self.assertIn("денег и личных ресурсов", result[0]["interpretation"])
        self.assertLessEqual(len(result[0]["interpretation"]), 190)

    def test_sampled_date_resolves_across_new_year(self):
        timeline = {
            "aspect_events": [{
                "planet1_key": "sun", "planet2_key": "saturn",
                "planet1": "Солнце", "planet2": "Сатурн", "aspect": "трин",
                "closest_date": "02.01",
                "house1": 2, "house2": 7,
                "interpretation": "Постепенное сближение.",
            }]
        }
        result = adapt_period_timeline(
            "Козерог", date(2026, 12, 28), date(2027, 1, 3), timeline
        )
        self.assertEqual(result[0]["date"], "2027-01-02")


    def test_sampled_date_resolves_on_leap_day(self):
        timeline = {
            "aspect_events": [{
                "planet1_key": "sun", "planet2_key": "saturn",
                "planet1": "Солнце", "planet2": "Сатурн", "aspect": "соединение",
                "closest_date": "29.02",
                "house1": 2, "house2": 7,
                "interpretation": "Аспект заметен в дневных срезах.",
            }]
        }
        result = adapt_period_timeline(
            "Рыбы", date(2028, 2, 1), date(2028, 2, 29), timeline
        )
        self.assertEqual(result[0]["date"], "2028-02-29")

    def test_station_event_schema_is_supported_without_inventing_missing_events(self):
        empty = adapt_period_timeline("Телец", self.start, self.end, {})
        self.assertEqual(empty, [])
        timeline = {
            "exact_station_events": [{
                "planet_key": "mercury", "planet": "Меркурий",
                "station": "direct", "exact_at": "20.01.2027 12:00",
                "house_topic": "общение и обучение",
            }]
        }
        result = adapt_period_timeline("Телец", self.start, self.end, timeline)
        self.assertEqual(result[0]["event_type"], "exact_station")
        self.assertEqual(result[0]["house_topic"], "общение и обучение")
        self.assertIn("прямому движению", result[0]["title"])

    def test_invalid_station_direction_is_rejected(self):
        timeline = {
            "exact_station_events": [{
                "planet_key": "mercury", "planet": "Меркурий",
                "station": "maybe", "exact_at": "20.01.2027 12:00",
            }]
        }
        with self.assertRaisesRegex(ValueError, "Unsupported station direction"):
            adapt_period_timeline("Телец", self.start, self.end, timeline)


    def test_adapter_output_is_accepted_by_composer(self):
        timeline = {
            "exact_planet_ingresses": [{
                "planet_key": "jupiter", "planet": "Юпитер",
                "from_sign": "Близнецы", "to_sign": "Рак",
                "exact_at": "08.01.2027 09:00", "house": 3,
                "house_topic": "общение и обучение",
            }]
        }
        events = adapt_period_timeline("Телец", self.start, self.end, timeline)
        result = compose_forecast(
            "Телец", "month", "2027-01-01", "2027-01-31", events,
            {
                "overview": "Месяц подходит для спокойной оценки обстоятельств.",
                "recommendation": "Сверяй планы с реальными сроками.",
                "caution": "Не принимай решения под давлением спешки.",
            },
        )
        self.assertEqual(result["composition"], "transit_driven")
        self.assertEqual(result["source_events"][0]["event_type"], "exact_ingress")
        self.assertIn("общение и обучение", result["overview"])
        self.assertIn("Юпитер меняет знак", result["overview"])


    def test_exact_aspect_suppresses_same_day_sampled_duplicate(self):
        exact = {
            "planet1_key": "sun", "planet2_key": "moon",
            "planet1": "Солнце", "planet2": "Луна", "aspect": "квадрат",
            "exact_at": "15.01.2027 23:35", "house1": 10, "house2": 1,
        }
        sampled = {
            "planet1_key": "sun", "planet2_key": "moon",
            "planet1": "Солнце", "planet2": "Луна", "aspect": "квадрат",
            "closest_date": "15.01",
                "house1": 2, "house2": 7,
            "interpretation": "Аспект заметен в расчётных срезах.",
        }
        result = adapt_period_timeline("Овен", self.start, self.end, {
            "exact_aspect_events": [exact],
            "aspect_events": [sampled],
        })
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["event_type"], "exact_aspect")

    def test_duplicate_source_events_are_rejected(self):
        event = {
            "planet1_key": "venus", "planet2_key": "mars",
            "planet1": "Венера", "planet2": "Марс", "aspect": "секстиль",
            "exact_at": "12.01.2027 14:30", "house1": 2, "house2": 7,
        }
        with self.assertRaisesRegex(ValueError, "duplicate normalized"):
            adapt_period_timeline("Телец", self.start, self.end, {
                "exact_aspect_events": [event, event]
            })


    def test_aspect_guidance_is_specific_to_the_transit_aspect(self):
        base = {
            "planet1_key": "venus", "planet2_key": "mars",
            "planet1": "Венера", "planet2": "Марс",
            "exact_at": "12.01.2027 14:30", "house1": 2, "house2": 7,
        }
        guidance = {}
        for aspect in ("соединение", "секстиль", "квадрат", "трин", "оппозиция"):
            event = dict(base, aspect=aspect)
            result = adapt_period_timeline(
                "Телец", self.start, self.end, {"exact_aspect_events": [event]}
            )[0]
            guidance[aspect] = (result["recommendation"], result["caution"])
        self.assertEqual(len(set(guidance.values())), 5)
        self.assertIn("сотрудничество", guidance["секстиль"][0])
        self.assertIn("противоречие", guidance["квадрат"][0])
        self.assertIn("обеих сторон", guidance["оппозиция"][0])
        for recommendation, caution in guidance.values():
            self.assertTrue(recommendation.strip())
            self.assertTrue(caution.strip())
            self.assertLessEqual(len(recommendation), 175)
            self.assertLessEqual(len(caution), 145)

    def test_ingress_guidance_uses_the_activated_house_topic(self):
        result = adapt_period_timeline("Телец", self.start, self.end, {
            "exact_planet_ingresses": [{
                "planet_key": "jupiter", "planet": "Юпитер",
                "from_sign": "Близнецы", "to_sign": "Рак",
                "exact_at": "08.01.2027 09:00", "house": 3,
                "house_topic": "общение и обучение",
            }]
        })[0]
        self.assertIn("общение и обучение", result["recommendation"])
        self.assertTrue(result["caution"])

    def test_station_guidance_distinguishes_retrograde_and_direct_turns(self):
        base = {
            "planet_key": "mercury", "planet": "Меркурий",
            "exact_at": "20.01.2027 12:00",
            "house_topic": "общение и обучение",
        }
        retrograde = adapt_period_timeline("Телец", self.start, self.end, {
            "exact_station_events": [dict(base, station="retrograde")]
        })[0]
        direct = adapt_period_timeline("Телец", self.start, self.end, {
            "exact_station_events": [dict(base, station="direct")]
        })[0]
        self.assertIn("Вернись", retrograde["recommendation"])
        self.assertIn("Возобнови", direct["recommendation"])
        self.assertEqual(retrograde["caution"], direct["caution"])


    def test_long_aspect_fallback_uses_grammatical_planet_cases(self):
        result = adapt_period_timeline("Овен", self.start, self.end, {
            "exact_aspect_events": [{
                "planet1_key": "jupiter", "planet2_key": "neptune",
                "planet1": "Юпитер", "planet2": "Нептун", "aspect": "квадрат",
                "exact_at": "10.01.2027 12:00", "house1": 9, "house2": 6,
            }]
        })[0]
        self.assertIn("Квадрат Юпитера и Нептуна", result["interpretation"])
        self.assertNotIn("между Юпитер и Нептун", result["interpretation"])


if __name__ == "__main__":
    unittest.main()
