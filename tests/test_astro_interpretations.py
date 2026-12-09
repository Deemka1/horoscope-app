"""Tests for the editorial vocabulary used by transit interpretation."""
import unittest

from astro_interpretations import (
    ASPECT_INTERPRETATIONS,
    HOUSE_TOPIC_GENITIVE,
    PLANET_THEMES,
    describe_planet_theme,
    format_house_topics,
    format_forecast_house_topics,
)


class AstroInterpretationsTests(unittest.TestCase):
    def test_all_supported_planets_have_editorial_themes(self):
        expected = {"sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"}
        self.assertEqual(set(PLANET_THEMES), expected)
        self.assertTrue(all(value.strip() for value in PLANET_THEMES.values()))

    def test_all_major_aspects_have_interpretations(self):
        expected = {"соединение", "секстиль", "квадрат", "трин", "оппозиция"}
        self.assertEqual(set(ASPECT_INTERPRETATIONS), expected)
        self.assertTrue(all(value.strip() for value in ASPECT_INTERPRETATIONS.values()))

    def test_planet_name_stays_attached_to_its_theme(self):
        self.assertEqual(describe_planet_theme("Венера", "venus"), "Венера (отношения и ценности)")

    def test_duplicate_house_topics_are_not_repeated(self):
        self.assertEqual(format_house_topics("работа", "работа"), "работа")
        self.assertEqual(format_house_topics("работа", "отношения"), "работа; отношения")

    def test_all_twelve_solar_house_topics_have_russian_genitive_forms(self):
        from astro_interpretations import HOUSE_TOPIC_GENITIVE
        self.assertEqual(len(HOUSE_TOPIC_GENITIVE), 12)
        self.assertEqual(
            format_forecast_house_topics("путешествия и мировоззрение", "дом и семья"),
            "путешествий и мировоззрения, дома и семьи",
        )
        self.assertEqual(
            format_forecast_house_topics("работа и повседневные привычки", "работа и повседневные привычки"),
            "работы и повседневных привычек",
        )

    def test_same_transit_uses_distinct_copy_for_each_forecast_horizon(self):
        from astro_interpretations import build_aspect_forecast_interpretation
        args = ("moon", "mercury", "соединение", "путешествия и мировоззрение", "путешествия и мировоззрение")
        copies = {period: build_aspect_forecast_interpretation(*args, period=period) for period in ("day", "week", "month")}
        self.assertEqual(len(set(copies.values())), 3)

    def test_aspect_interpretation_uses_natural_house_topic_grammar(self):
        from astro_interpretations import build_aspect_forecast_interpretation
        result = build_aspect_forecast_interpretation(
            "moon", "mercury", "соединение",
            "путешествия и мировоззрение", "дом и семья",
        )
        self.assertIn("путешествий и мировоззрения", result)
        self.assertIn("дома и семьи", result)
        self.assertNotIn("«", result)


    def test_aspect_copy_uses_a_broader_set_of_editorial_openings(self):
        from astro_interpretations import build_aspect_forecast_interpretation
        topics = [
            "личность и инициативы", "деньги и личные ресурсы",
            "общение и обучение", "дом и семья", "творчество и романтика",
            "работа и повседневные привычки", "партнёрства и договорённости",
            "общие ресурсы и глубокие перемены", "путешествия и мировоззрение",
            "карьера и общественная роль", "друзья и долгосрочные планы",
            "отдых и завершение дел",
        ]
        copies = [
            build_aspect_forecast_interpretation(
                "moon", "mercury", "соединение", topic, topic
            )
            for topic in topics
        ]
        openings = {
            copy.split(HOUSE_TOPIC_GENITIVE[topic])[0]
            for copy, topic in zip(copies, topics)
        }
        self.assertGreaterEqual(len(openings), 5)
        self.assertTrue(all(len(copy) <= 145 for copy in copies))
        self.assertFalse(any("не торопись с выводами" in copy for copy in copies))


    def test_conjunction_templates_avoid_empty_generic_promises(self):
        from astro_interpretations import ASPECT_FORECAST_TEMPLATES
        templates = ASPECT_FORECAST_TEMPLATES["соединение"]
        self.assertFalse(any("сводит несколько задач к общей цели" in item for item in templates))
        self.assertFalse(any("помогает увидеть связи" in item for item in templates))
        self.assertTrue(any("согласовать ожидания" in item for item in templates))
        self.assertFalse(any("соединение" in item.lower() for item in templates))

    def test_sign_salt_varies_wording_for_the_same_transit_and_house(self):
        from astro_interpretations import build_aspect_forecast_interpretation
        args = (
            "moon", "mercury", "соединение",
            "путешествия и мировоззрение", "путешествия и мировоззрение",
        )
        copies = {
            sign: build_aspect_forecast_interpretation(*args, variant_salt=sign)
            for sign in ("Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева")
        }
        self.assertGreaterEqual(len(set(copies.values())), 4)



if __name__ == "__main__":
    unittest.main()
