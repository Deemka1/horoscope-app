import ast
import unittest
from datetime import date, timedelta
from pathlib import Path


SOURCE_PATH = Path(__file__).resolve().parents[1] / "generate.py"
SOURCE = SOURCE_PATH.read_text(encoding="utf-8")
TREE = ast.parse(SOURCE)
ENGINE_PATH = Path(__file__).resolve().parents[1] / "astro_engine.py"
ENGINE_SOURCE = ENGINE_PATH.read_text(encoding="utf-8")
ENGINE_TREE = ast.parse(ENGINE_SOURCE)


def load_generator_functions():
    namespace = {
        "date": date,
        "timedelta": timedelta,
        "WEEKLY_TEXTS": {"aries": ["week0. Action", "week1. Action", "week2. Action", "week3. Action"]},
        "MONTHLY_TEXTS": {
            "aries": [
                "slot0. First monthly template",
                "slot1. Second monthly template",
                "slot2. Third monthly template",
                "slot3. Fourth monthly template",
            ]
        },
        "PERIOD_AVOIDS": {
            "aries": {
                "this_month": "Avoid current month",
                "next_month": "Avoid next month",
                "next_week": "Avoid next week",
            }
        },
        "_build_public_period_library_copy": lambda timeline, limit, period_name="this_week": {
            "focus": f"library-limit-{limit}",
            "do": "library advice",
            "avoid": "library risk",
        },
        "compact_forecast_copy": lambda value, limit: value[:limit],
        "split_period_copy": lambda value: (
            value.partition(".")[0] + ".",
            value.partition(".")[2].strip(),
        ),
    }
    wanted = {"get_period_info", "get_text_for_period"}
    nodes = [
        node for node in TREE.body + ENGINE_TREE.body
        if isinstance(node, ast.FunctionDef) and node.name in wanted
    ]
    if {node.name for node in nodes} != wanted:
        raise AssertionError("Forecast period functions are missing from generate.py")
    module = ast.Module(body=nodes, type_ignores=[])
    exec(compile(ast.fix_missing_locations(module), str(SOURCE_PATH), "exec"), namespace)
    return namespace


class ForecastMonthlyIndexTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        functions = load_generator_functions()
        cls.get_period_info = staticmethod(functions["get_period_info"])
        cls.get_text_for_period = staticmethod(functions["get_text_for_period"])

    def test_december_to_january_uses_next_calendar_month(self):
        today = date(2026, 12, 15)
        current_start, current_end, current_snapshot = self.get_period_info(today, "this_month")
        next_start, next_end, next_snapshot = self.get_period_info(today, "next_month")

        self.assertEqual((current_start, current_end, current_snapshot), (
            date(2026, 12, 1), date(2026, 12, 31), today
        ))
        self.assertEqual((next_start, next_end, next_snapshot), (
            date(2027, 1, 1), date(2027, 1, 31), date(2027, 1, 1)
        ))

        current_copy = self.get_text_for_period("aries", "this_month", current_snapshot)
        next_copy = self.get_text_for_period("aries", "next_month", next_snapshot)
        self.assertEqual(current_copy["focus"], "library-limit-3")
        self.assertEqual(next_copy["focus"], "library-limit-3")

    def test_next_week_uses_transit_library_copy(self):
        today = date(2026, 12, 15)
        _, _, next_snapshot = self.get_period_info(today, "next_week")
        next_copy = self.get_text_for_period("aries", "next_week", next_snapshot)
        self.assertEqual(next_copy["focus"], "library-limit-2")

    def test_regular_month_transition_advances_month_index(self):
        today = date(2027, 3, 12)
        _, _, current_snapshot = self.get_period_info(today, "this_month")
        _, _, next_snapshot = self.get_period_info(today, "next_month")

        current_copy = self.get_text_for_period("aries", "this_month", current_snapshot)
        next_copy = self.get_text_for_period("aries", "next_month", next_snapshot)
        self.assertEqual(current_copy["focus"], "library-limit-3")
        self.assertEqual(next_copy["focus"], "library-limit-3")

    def test_generation_clock_is_moscow_timezone_aware(self):
        assignment = next(
            node for node in ENGINE_TREE.body
            if isinstance(node, ast.Assign)
            and any(isinstance(target, ast.Name) and target.id == "RUN_AT" for target in node.targets)
        )
        self.assertEqual(ast.unparse(assignment.value), "datetime.now(MOSCOW_TZ)")


if __name__ == "__main__":
    unittest.main()
