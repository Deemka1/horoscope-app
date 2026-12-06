"""Regression checks for the mobile forecast card layout."""
import unittest
from pathlib import Path


CSS = Path(__file__).resolve().parents[1].joinpath("styles.css").read_text(encoding="utf-8")


class ForecastMobileLayoutTests(unittest.TestCase):
    def test_mobile_practical_cards_stack_and_remain_readable(self):
        marker = "@media (max-width: 600px)"
        self.assertIn(marker, CSS)
        mobile_rules = CSS.split(marker, 1)[1]
        self.assertIn(".forecast-practical-grid { grid-template-columns: 1fr; gap: 9px; }", mobile_rules)
        self.assertIn(".forecast-practical p { font-size: .84rem; line-height: 1.5; }", mobile_rules)
        self.assertIn(".forecast-label { font-size: .67rem; letter-spacing: 1px; line-height: 1.4; }", mobile_rules)


if __name__ == "__main__":
    unittest.main()
