"""Regression tests for deterministic, source-backed forecast composition."""
import unittest

from forecast_composer import compose_forecast


FALLBACK = {
    "overview": "Период подходит для спокойной оценки текущих обстоятельств.",
    "recommendation": "Сверяй планы с реальными сроками и доступными ресурсами.",
    "caution": "Не принимай важные решения под давлением спешки.",
}


def event(source_id, event_type="exact_aspect", date="2027-01-12", priority=5):
    return {
        "source_id": source_id,
        "event_type": event_type,
        "date": date,
        "title": "Венера — Марс: секстиль",
        "interpretation": "Аспект связывает темы отношений и инициативы.",
        "priority": priority,
        "recommendation": "Обсуди ожидания до того, как брать новые обязательства.",
        "caution": "Не игнорируй различие интересов и не торопи решение.",
    }


class ForecastComposerTests(unittest.TestCase):
    def compose(self, events):
        return compose_forecast(
            "Телец", "month", "2027-01-01", "2027-01-31", events, FALLBACK
        )

    def test_composed_overview_fits_production_focus_limit(self):
        long_event = event("long-copy")
        long_event["interpretation"] = (
            "Аспект связывает темы отношений и инициативы, помогает увидеть "
            "важные обстоятельства и проверить первые выводы на практике. "
        ) * 3
        result = self.compose([long_event])
        self.assertLessEqual(len(result["overview"]), 175)

    def test_exact_events_are_composed_with_traceable_sources(self):
        result = self.compose([event("venus-mars-2027-01-12")])
        self.assertEqual(result["composition"], "transit_driven")
        self.assertIn("12.01", result["overview"])
        self.assertEqual(result["source_events"][0]["source_id"], "venus-mars-2027-01-12")
        self.assertEqual(result["recommendation"], event("x")["recommendation"])

    def test_events_outside_period_are_not_used(self):
        result = self.compose([event("outside", date="2027-02-01")])
        self.assertEqual(result["composition"], "reviewed_fallback")
        self.assertEqual(result["source_events"], [])
        self.assertEqual(result["overview"], FALLBACK["overview"])

    def test_empty_event_set_uses_reviewed_fallback(self):
        result = self.compose([])
        self.assertEqual(result["composition"], "reviewed_fallback")
        self.assertEqual(result["caution"], FALLBACK["caution"])

    def test_order_is_deterministic_and_priority_based(self):
        events = [event("lower", priority=1), event("higher", priority=9)]
        first = self.compose(events)
        second = self.compose(list(reversed(events)))
        self.assertEqual(first, second)
        self.assertEqual(first["source_events"][0]["source_id"], "higher")

    def test_sampled_event_is_not_mislabelled_as_exact(self):
        result = self.compose([event("sampled", "sampled_aspect_window")])
        self.assertIn("Около 12.01, в середине месяца:", result["overview"])
        self.assertNotIn("отмечен аспект", result["overview"])
        self.assertNotIn("заметен в расчётных срезах", result["overview"])
        self.assertNotIn("точное событие", result["overview"])

    def test_duplicate_source_ids_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "must be unique"):
            self.compose([event("same"), event("same")])

    def test_unknown_event_types_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "Unsupported transit event type"):
            self.compose([event("bad", "invented_event")])

    def test_missing_interpretation_is_rejected(self):
        item = event("missing")
        item["interpretation"] = ""
        with self.assertRaisesRegex(ValueError, "interpretation"):
            self.compose([item])


    def test_month_events_are_distributed_across_the_period(self):
        events = [
            event("early-strong", date="2027-01-02", priority=20),
            event("early-next", date="2027-01-08", priority=19),
            event("middle", date="2027-01-16", priority=10),
            event("late", date="2027-01-28", priority=8),
        ]
        result = self.compose(events)
        self.assertEqual(
            [item["source_id"] for item in result["source_events"]],
            ["early-strong", "middle", "late"],
        )

    def test_monthly_guidance_uses_highest_priority_selected_event(self):
        early = event("early", date="2027-01-03", priority=8)
        middle = event("middle", date="2027-01-16", priority=15)
        late = event("late-strong", date="2027-01-28", priority=30)
        early["recommendation"] = "Проверь ранний вопрос и уточни исходные условия."
        middle["recommendation"] = "Сверь промежуточные договорённости с фактами."
        late["recommendation"] = "Закрепи главный результат и согласуй следующий шаг."
        late["caution"] = "Не принимай лёгкость процесса за гарантию результата."

        result = self.compose([early, middle, late])

        self.assertEqual(result["guidance_source_id"], "late-strong")
        self.assertEqual(
            result["recommendation"],
            "Закрепи главный результат и согласуй следующий шаг.",
        )
        self.assertEqual(
            result["caution"],
            "Не принимай лёгкость процесса за гарантию результата.",
        )
        guidance_events = [
            item for item in result["source_events"] if item["is_guidance_source"]
        ]
        self.assertEqual([item["source_id"] for item in guidance_events], ["late-strong"])

    def test_source_house_and_planet_metadata_is_preserved(self):
        item = event("traceable")
        item.update({
            "planet1": "Меркурий", "planet2": "Марс",
            "planet1_key": "mercury", "planet2_key": "mars",
            "aspect": "квадрат", "house1": 3, "house2": 6,
            "house1_topic": "общение и обучение",
            "house2_topic": "работа и повседневные привычки",
        })
        result = self.compose([item])
        source = result["source_events"][0]
        self.assertEqual(source["house1"], 3)
        self.assertEqual(source["house2"], 6)
        self.assertEqual(source["house1_topic"], "общение и обучение")
        self.assertEqual(source["house2_topic"], "работа и повседневные привычки")
        self.assertEqual(source["planet1_key"], "mercury")
        self.assertTrue(source["is_guidance_source"])

    def test_event_distribution_fills_empty_buckets_by_priority(self):
        events = [
            event("first", date="2027-01-02", priority=20),
            event("second", date="2027-01-03", priority=10),
        ]
        result = self.compose(events)
        self.assertEqual(
            [item["source_id"] for item in result["source_events"]],
            ["first", "second"],
        )

    def test_exact_station_is_not_labelled_as_an_aspect_or_ingress(self):
        station = event("mercury-station", "exact_station")
        station["title"] = "Меркурий переходит к прямому движению"
        result = self.compose([station])
        self.assertIn("Меркурий переходит к прямому движению 12.01.2027", result["overview"])
        self.assertEqual(result["source_events"][0]["event_type"], "exact_station")


    def test_weekly_events_receive_a_week_position(self):
        result = compose_forecast(
            "Телец", "week", "2027-01-11", "2027-01-17",
            [event("weekly", date="2027-01-12")], FALLBACK,
        )
        self.assertIn("В начале недели, 12.01:", result["overview"])

    def test_monthly_events_receive_a_month_position(self):
        result = compose_forecast(
            "Телец", "month", "2027-01-01", "2027-01-31",
            [event("monthly", date="2027-01-28")], FALLBACK,
        )
        self.assertIn("К концу месяца, 28.01:", result["overview"])

    def test_same_event_has_period_specific_editorial_role(self):
        shared = event("shared-transit", date="2027-01-12")
        day = compose_forecast(
            "Телец", "day", "2027-01-12", "2027-01-12",
            [shared], FALLBACK,
        )["overview"]
        week = compose_forecast(
            "Телец", "week", "2027-01-11", "2027-01-17",
            [shared], FALLBACK,
        )["overview"]
        month = compose_forecast(
            "Телец", "month", "2027-01-01", "2027-01-31",
            [shared], FALLBACK,
        )["overview"]
        self.assertIn("В начале недели, 12.01:", week)
        self.assertIn("В середине месяца, 12.01:", month)
        self.assertNotIn("недели", day)
        self.assertNotIn("месяца", day)
        self.assertEqual(len({day, week, month}), 3)
        self.assertTrue(all("Аспект связывает темы отношений" in item
                            for item in (day, week, month)))

    def test_daily_copy_stays_concise_without_period_filler(self):
        result = compose_forecast(
            "Телец", "day", "2027-01-12", "2027-01-12",
            [event("daily", date="2027-01-12")], FALLBACK,
        )
        self.assertIn("12.01:", result["overview"])
        self.assertNotIn("недели", result["overview"])
        self.assertNotIn("месяца", result["overview"])

    def test_multiple_events_do_not_use_generic_additional_accent_label(self):
        result = compose_forecast(
            "Телец", "month", "2027-01-01", "2027-01-31",
            [
                event("early", date="2027-01-03", priority=10),
                event("late", date="2027-01-28", priority=9),
            ], FALLBACK,
        )
        self.assertIn("03.01:", result["overview"])
        self.assertIn("28.01", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)
        self.assertEqual(len(result["source_events"]), 2)
        self.assertEqual(
            [item["source_id"] for item in result["source_events"]],
            ["early", "late"],
        )

    def test_monthly_overview_summarizes_events_across_the_month(self):
        events = [
            event("early", date="2027-01-03", priority=20),
            event("middle", date="2027-01-16", priority=10),
            event("late", date="2027-01-28", priority=8),
        ]
        events[0]["interpretation"] = "Венера помогает договориться и согласовать ожидания."
        events[1]["interpretation"] = "Марс добавляет решительности для практического шага."
        events[2]["interpretation"] = "Меркурий помогает пересмотреть планы и сроки."
        result = self.compose(events)
        self.assertIn("03.01:", result["overview"])
        self.assertIn("16.01:", result["overview"])
        self.assertIn("28.01:", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)
        self.assertNotIn("…", result["overview"])
        self.assertTrue(result["overview"].endswith("."))
        self.assertEqual(len(result["source_events"]), 3)

    def test_monthly_overview_keeps_three_real_event_topics_inside_field_limit(self):
        events = [
            event("early", date="2027-01-03", priority=20),
            event("middle", date="2027-01-16", priority=10),
            event("late", date="2027-01-28", priority=8),
        ]
        events[0]["interpretation"] = (
            "При соединении Луны и Меркурия вопросы путешествий и мировоззрения "
            "выходят на первый план; не действуй только на импульсе."
        )
        events[1]["interpretation"] = (
            "Секстиль Венеры и Марса помогает продвинуться в вопросах партнёрства "
            "и договорённостей, если проявить инициативу."
        )
        events[2]["interpretation"] = (
            "Квадрат Луны и Марса обостряет противоречия в вопросах дома и "
            "семьи; проверь ожидания и возможности."
        )
        result = self.compose(events)
        self.assertIn("03.01: темы путешествий и мировоззрения", result["overview"])
        self.assertIn("16.01: темы партнёрства и договорённостей", result["overview"])
        self.assertIn("28.01: темы дома и семьи", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)
        self.assertTrue(result["overview"].endswith("."))

    def test_invalid_period_range_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "must not be after"):
            compose_forecast("Телец", "month", "2027-02-01", "2027-01-01", [], FALLBACK)


    def test_monthly_overview_extracts_known_house_topics_without_trailing_prose(self):
        from forecast_composer import _monthly_overview

        examples = [
            ("Соединение Луны и Меркурия связывает темы путешествий и мировоззрения: проверь детали.",
             "путешествий и мировоззрения"),
            ("В вопросах денег и личных ресурсов соединение Луны и Меркурия делает детали заметнее.",
             "денег и личных ресурсов"),
            ("Луна и Меркурий акцентируют тему общения и обучения. Уточни обстоятельства.",
             "общения и обучения"),
            ("На первый план выходят дома и семьи: обсуди планы.",
             "дома и семьи"),
            ("Связка Луны и Меркурия усиливает тему творчества и романтики; проясни ожидания.",
             "творчества и романтики"),
            ("В делах по теме работы и повседневных привычек соединение Луны и Меркурия подчёркивает взаимосвязи.",
             "работы и повседневных привычек"),
        ]
        for index, (interpretation, topic) in enumerate(examples):
            with self.subTest(topic=topic):
                summary = _monthly_overview([{
                    "date": f"2027-01-{index + 1:02d}",
                    "interpretation": interpretation,
                    "title": "Луна — Меркурий: соединение",
                }])
                self.assertIn(f"темы {topic}", summary)
                self.assertNotIn("соединение", summary)
                self.assertNotIn("проверь", summary)


    def test_uses_event_specific_recommendation_and_caution(self):
        item = event("guided")
        item["recommendation"] = "Согласуй конкретные условия сотрудничества."
        item["caution"] = "Не считай предварительное согласие окончательной договорённостью."
        result = self.compose([item])
        self.assertEqual(result["recommendation"], item["recommendation"])
        self.assertEqual(result["caution"], item["caution"])

    def test_missing_event_guidance_uses_reviewed_fallback(self):
        item = event("fallback-guidance")
        item.pop("recommendation")
        item.pop("caution")
        result = self.compose([item])
        self.assertEqual(result["recommendation"], FALLBACK["recommendation"])
        self.assertEqual(result["caution"], FALLBACK["caution"])

    def test_empty_event_guidance_is_rejected(self):
        item = event("empty-guidance")
        item["caution"] = " "
        with self.assertRaisesRegex(ValueError, "caution"):
            self.compose([item])


    def test_monthly_overview_names_planets_aspect_and_house_topic(self):
        first = event("first-month-event", date="2027-01-03", priority=20)
        first["summary_title"] = "трин Меркурия и Сатурна"
        first["interpretation"] = (
            "Трин выделяет тему путешествий и мировоззрения; проверь маршрут."
        )
        second = event("second-month-event", date="2027-01-16", priority=10)
        second["summary_title"] = "секстиль Венеры и Марса"
        second["interpretation"] = (
            "Секстиль помогает в вопросах денег и личных ресурсов; уточни условия."
        )
        result = self.compose([first, second])
        self.assertIn("трин Меркурия и Сатурна", result["overview"])
        self.assertIn("секстиль Венеры и Марса", result["overview"])
        self.assertIn("— темы путешествий и мировоззрения", result["overview"])
        self.assertIn("денег и личных ресурсов", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)


if __name__ == "__main__":
    unittest.main()
