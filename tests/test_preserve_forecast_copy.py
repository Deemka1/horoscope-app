import json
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


if __name__ == "__main__":
    unittest.main()
