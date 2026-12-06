"""Verify the Aries 2027 editorial event provenance against the pinned ephemeris."""
import importlib.metadata
import json
import re
import unittest
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from kerykeion import AstrologicalSubjectFactory

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "monthly_forecasts.json").read_text(encoding="utf-8"))
TZ = ZoneInfo("Europe/Moscow")
LOCATION = {"lng": 37.6173, "lat": 55.7558, "tz_str": "Europe/Moscow", "online": False}
PLANETS = {
    "Солнце": "sun", "Луна": "moon", "Меркурий": "mercury", "Венера": "venus",
    "Марс": "mars", "Юпитер": "jupiter", "Сатурн": "saturn", "Уран": "uranus",
    "Нептун": "neptune", "Плутон": "pluto",
}
SIGNS_RU = {
    "Овен": "Ari", "Телец": "Tau", "Близнецы": "Gem", "Рак": "Can",
    "Лев": "Leo", "Дева": "Vir", "Весы": "Lib", "Скорпион": "Sco",
    "Стрелец": "Sag", "Козерог": "Cap", "Водолей": "Aqu", "Рыбы": "Pis",
    "Овна": "Ari", "Тельца": "Tau", "Близнецов": "Gem", "Рака": "Can",
    "Льва": "Leo", "Девы": "Vir", "Весов": "Lib", "Скорпиона": "Sco",
    "Стрельца": "Sag", "Козерога": "Cap", "Водолея": "Aqu", "Рыб": "Pis",
}
SIGN_ORDER = ("Ari", "Tau", "Gem", "Can", "Leo", "Vir", "Lib", "Sco", "Sag", "Cap", "Aqu", "Pis")
SIGN_SLUGS = {
    "aries": "Ari", "taurus": "Tau", "gemini": "Gem", "cancer": "Can",
    "leo": "Leo", "virgo": "Vir", "libra": "Lib", "scorpio": "Sco",
    "sagittarius": "Sag", "capricorn": "Cap", "aquarius": "Aqu", "pisces": "Pis",
}
ASPECT_ANGLES = {
    "соединение": 0.0, "секстиль": 60.0, "квадрат": 90.0,
    "трин": 120.0, "оппозиция": 180.0,
}


def solar_house(sign_short, horoscope_sign):
    return (SIGN_ORDER.index(sign_short) - SIGN_ORDER.index(SIGN_SLUGS[horoscope_sign])) % 12 + 1


@lru_cache(maxsize=None)
def subject_at(iso_moscow):
    moment = datetime.fromisoformat(iso_moscow).astimezone(TZ)
    return AstrologicalSubjectFactory.from_birth_data(
        name="ASTRO monthly editorial verification",
        year=moment.year, month=moment.month, day=moment.day,
        hour=moment.hour, minute=moment.minute, seconds=0,
        **LOCATION,
    )


def parse_moscow_time(value):
    return datetime.strptime(value, "%d.%m.%Y %H:%M").replace(tzinfo=TZ)


class MonthlyForecastEphemerisTests(unittest.TestCase):
    def test_pinned_kerykeion_version(self):
        self.assertEqual(importlib.metadata.version("kerykeion"), "5.12.10")

    def test_all_exact_editorial_events_match_ephemeris(self):
        exact_events = [
            (sign, month, event)
            for sign, months in DATA["signs"].items()
            for month, record in months.items()
            for event in record["source_events"]
            if event["kind"] in {"exact_aspect", "exact_ingress", "exact_station"}
        ]
        self.assertEqual(len(exact_events), 111 * len(DATA["signs"]))

        for sign, month, event in exact_events:
            with self.subTest(sign=sign, month=month, event=event["event"]):
                self.assertIn("at", event, "Exact event must include Moscow local time")
                moment = parse_moscow_time(event["at"])
                self.assertEqual(moment.strftime("%Y-%m-%d"), event["date"])

                description = event["event"]
                expected_houses = event.get("houses")
                if expected_houses is None and "house" in event:
                    expected_houses = [event["house"]]

                if event["kind"] == "exact_aspect":
                    pair_text, detail = description.split(": ", 1)
                    first_name, second_name = [part.strip() for part in pair_text.split(" — ", 1)]
                    aspect_name = detail.split(",", 1)[0].strip()
                    first_key, second_key = PLANETS[first_name], PLANETS[second_name]
                    subject = subject_at(moment.isoformat())
                    first = getattr(subject, first_key)
                    second = getattr(subject, second_key)
                    delta = (float(second.abs_pos) - float(first.abs_pos)) % 360.0
                    separation = min(delta, 360.0 - delta)
                    error = abs(separation - ASPECT_ANGLES[aspect_name])
                    self.assertLessEqual(error, 0.05, f"Aspect differs by {error:.4f} degrees")
                    actual_houses = [solar_house(first.sign, sign), solar_house(second.sign, sign)]
                    self.assertEqual(actual_houses, expected_houses)

                elif event["kind"] == "exact_ingress":
                    if "возвращается из" in description:
                        match = re.search(
                            r"(Меркурий) возвращается из (.+?) в (.+?)(?:,|$)", description
                        )
                        planet_name, from_ru, to_ru = match.groups()
                    else:
                        match = re.match(r"([^:]+): (.+?) → (.+?)(?:,|$)", description)
                        planet_name, from_ru, to_ru = match.groups()
                    planet_key = PLANETS[planet_name.strip()]
                    before = subject_at((moment - timedelta(minutes=5)).isoformat())
                    after = subject_at((moment + timedelta(minutes=5)).isoformat())
                    before_sign = getattr(before, planet_key).sign
                    after_sign = getattr(after, planet_key).sign
                    self.assertEqual(before_sign, SIGNS_RU[from_ru.strip()])
                    self.assertEqual(after_sign, SIGNS_RU[to_ru.strip()])
                    self.assertEqual([solar_house(after_sign, sign)], expected_houses)

                elif event["kind"] == "exact_station":
                    planet_name = description.split()[0]
                    planet_key = PLANETS[planet_name]
                    expected_retrograde = "становится ретроградным" in description
                    after = subject_at((moment + timedelta(hours=2)).isoformat())
                    point = getattr(after, planet_key)
                    self.assertEqual(bool(point.retrograde), expected_retrograde)
                    self.assertEqual([solar_house(point.sign, sign)], expected_houses)


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(MonthlyForecastEphemerisTests)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful():
        raise SystemExit(1)
    print(f"Verified {111 * len(DATA['signs'])} exact 2027 events across {len(DATA['signs'])} signs against Kerykeion {importlib.metadata.version('kerykeion')}")
