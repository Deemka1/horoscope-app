import json
from copy import deepcopy
import tempfile
import unittest
from pathlib import Path

from scripts.preserve_forecast_copy import backup_copy, restore_copy


class PreserveForecastCopyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.source = self.root / "source.json"
        self.generated = self.root / "generated.json"
        self.backup = self.root / "copy-backup.json"
        self.output = self.root / "restored.json"
        self.original = {
            "aries": {
                "today": {"focus": "Проверенный фокус", "do": "Полезное действие", "avoid": "Важное предостережение"},
                "this_week": {"focus": "Фокус недели", "do": "Действие недели", "avoid": "Риск недели"},
            },
            "meta": {"generated_at": "old"},
        }
        self.source.write_text(json.dumps(self.original, ensure_ascii=False), encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def test_restores_exact_copy_and_keeps_new_astronomy(self):
        backup_copy(self.source, self.backup)
        generated = {
            "aries": {
                "today": {"focus": "СТАРЫЙ ШАБЛОН", "do": "СТАРОЕ ДЕЙСТВИЕ", "avoid": "СТАРОЕ ПРЕДОСТЕРЕЖЕНИЕ", "astro_fact": "Новая астрономия"},
                "this_week": {"focus": "ШАБЛОН", "do": "ДЕЙСТВИЕ", "avoid": "РИСК", "astro_fact": "Новая неделя"},
            },
            "meta": {"generated_at": "new"},
        }
        self.generated.write_text(json.dumps(generated, ensure_ascii=False), encoding="utf-8")
        restore_copy(self.generated, self.backup, self.output)
        result = json.loads(self.output.read_text(encoding="utf-8"))
        self.assertEqual(result["aries"]["today"]["focus"], "Проверенный фокус")
        self.assertEqual(result["aries"]["today"]["do"], "Полезное действие")
        self.assertEqual(result["aries"]["today"]["avoid"], "Важное предостережение")
        self.assertEqual(result["aries"]["today"]["astro_fact"], "Новая астрономия")
        self.assertEqual(result["meta"]["generated_at"], "new")

    def test_restore_can_preserve_generated_periods_and_restore_other_periods(self):
        original = {
            "aries": {
                "today": {"focus": "Старый день", "do": "Старое действие дня", "avoid": "Старый риск дня"},
                "this_week": {"focus": "Старая неделя", "do": "Старое действие недели", "avoid": "Старый риск недели"},
                "tomorrow": {"focus": "Старый завтра", "do": "Старое действие завтра", "avoid": "Старый риск завтра"},
            },
            "meta": {"generated_at": "old"},
        }
        self.source.write_text(json.dumps(original, ensure_ascii=False), encoding="utf-8")
        backup_copy(self.source, self.backup)
        generated = deepcopy(original)
        for period in ("today", "this_week", "tomorrow"):
            generated["aries"][period] = {
                "focus": f"Новый фокус {period}",
                "do": f"Новое действие {period}",
                "avoid": f"Новый риск {period}",
                "astro_fact": f"Новая астрономия {period}",
            }
        self.generated.write_text(json.dumps(generated, ensure_ascii=False), encoding="utf-8")

        restore_copy(
            self.generated,
            self.backup,
            self.output,
            excluded_periods={"today", "this_week"},
        )
        result = json.loads(self.output.read_text(encoding="utf-8"))
        self.assertEqual(result["aries"]["today"]["focus"], "Новый фокус today")
        self.assertEqual(result["aries"]["this_week"]["focus"], "Новый фокус this_week")
        self.assertEqual(result["aries"]["tomorrow"]["focus"], "Старый завтра")
        self.assertEqual(result["aries"]["tomorrow"]["astro_fact"], "Новая астрономия tomorrow")

    def test_restore_refuses_missing_period_without_mutating_output(self):
        backup_copy(self.source, self.backup)
        generated = {"aries": {"today": {"astro_fact": "new"}}, "meta": {}}
        self.generated.write_text(json.dumps(generated), encoding="utf-8")
        self.output.write_text("KEEP", encoding="utf-8")
        with self.assertRaises(ValueError):
            restore_copy(self.generated, self.backup, self.output)
        self.assertEqual(self.output.read_text(encoding="utf-8"), "KEEP")

    def test_backup_refuses_missing_copy_field(self):
        broken = {"aries": {"today": {"focus": "Есть", "do": "", "avoid": "Есть"}}}
        self.source.write_text(json.dumps(broken, ensure_ascii=False), encoding="utf-8")
        with self.assertRaises(ValueError):
            backup_copy(self.source, self.backup)


    def test_real_horoscope_dataset_round_trip_preserves_all_copy_and_astronomy(self):
        repository_root = Path(__file__).resolve().parents[1]
        production_path = repository_root / "horoscope.json"
        original = json.loads(production_path.read_text(encoding="utf-8"))
        signs = {key for key in original if key != "meta"}
        self.assertEqual(len(signs), 12)

        expected_periods = {
            "today", "tomorrow", "this_week", "next_week",
            "this_month", "next_month", "this_year",
        }
        copy_count = 0
        for sign in signs:
            self.assertEqual(set(original[sign]), expected_periods)
            for forecast in original[sign].values():
                for field in ("focus", "do", "avoid"):
                    self.assertIsInstance(forecast.get(field), str)
                    self.assertTrue(forecast[field].strip())
                    copy_count += 1
        self.assertEqual(copy_count, 252)

        self.source.write_text(json.dumps(original, ensure_ascii=False), encoding="utf-8")
        backup_copy(self.source, self.backup)

        generated = deepcopy(original)
        for sign in signs:
            for period, forecast in generated[sign].items():
                forecast["focus"] = "Старый шаблон фокуса"
                forecast["do"] = "Старый шаблон действия"
                forecast["avoid"] = "Старый шаблон предостережения"
                forecast["astro_fact"] = f"Обновлённая астрономия: {sign}/{period}"
        generated["meta"] = {"generated_at": "new"}
        self.generated.write_text(json.dumps(generated, ensure_ascii=False), encoding="utf-8")

        restore_copy(self.generated, self.backup, self.output)
        restored = json.loads(self.output.read_text(encoding="utf-8"))

        for sign in signs:
            for period in expected_periods:
                self.assertEqual(
                    {field: restored[sign][period][field] for field in ("focus", "do", "avoid")},
                    {field: original[sign][period][field] for field in ("focus", "do", "avoid")},
                )
                self.assertEqual(
                    restored[sign][period]["astro_fact"],
                    f"Обновлённая астрономия: {sign}/{period}",
                )
        self.assertEqual(restored["meta"]["generated_at"], "new")


if __name__ == "__main__":
    unittest.main()
