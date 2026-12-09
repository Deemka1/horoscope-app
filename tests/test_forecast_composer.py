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
    }


class ForecastComposerTests(unittest.TestCase):
    def compose(self, events):
        return compose_forecast(
            "Телец", "month", "2027-01-01", "2027-01-31", events, FALLBACK
        )

    def test_overlong_source_sentence_is_rejected_instead_of_truncated(self):
        long_event = event("long-copy")
        long_event["interpretation"] = (
            "Аспект связывает темы отношений и инициативы, помогает увидеть важные "
            "обстоятельства и проверить первые выводы на практике, сопоставить "
            "несколько вариантов, учесть интересы участников и заранее оценить "
            "последствия каждого решения без поспешных выводов."
        )
        with self.assertRaisesRegex(ValueError, "exceeds the 175-character limit"):
            self.compose([long_event])

    def test_exact_events_are_composed_with_traceable_sources(self):
        result = self.compose([event("venus-mars-2027-01-12")])
        self.assertEqual(result["composition"], "transit_driven")
        self.assertIn("12.01", result["overview"])
        self.assertEqual(result["source_events"][0]["source_id"], "venus-mars-2027-01-12")
        self.assertEqual(result["recommendation"], event("x")["recommendation"])

    def test_recommendation_and_caution_follow_primary_transit(self):
        item = event("square", date="2027-01-12")
        item["title"] = "Луна — Марс: квадрат"
        item["interpretation"] = (
            "Квадрат Луны и Марса обостряет вопросы денег и личных ресурсов; "
            "проверь ожидания и возможности."
        )
        item.pop("recommendation", None)
        result = self.compose([item])
        self.assertIn("сверь суммы и сроки", result["recommendation"])
        self.assertIn("В течение месяца сначала", result["recommendation"])
        self.assertIn("не соглашайся на расход без итоговой суммы", result["caution"])
        self.assertNotEqual(result["recommendation"], FALLBACK["recommendation"])
        self.assertNotEqual(result["caution"], FALLBACK["caution"])

    def test_generated_guidance_is_distinct_for_day_week_and_month(self):
        item = event("period-guidance", date="2027-01-12")
        item["title"] = "Солнце — Луна: соединение"
        item["interpretation"] = (
            "Соединение Солнца и Луны затрагивает темы путешествий и мировоззрения."
        )
        item.pop("recommendation", None)
        periods = [
            ("day", "2027-01-12", "2027-01-12"),
            ("week", "2027-01-11", "2027-01-17"),
            ("month", "2027-01-01", "2027-01-31"),
        ]
        results = [
            compose_forecast("Овен", period, start, end, [item], FALLBACK)
            for period, start, end in periods
        ]
        recommendations = [result["recommendation"] for result in results]
        cautions = [result["caution"] for result in results]
        self.assertEqual(len(set(recommendations)), 3)
        self.assertEqual(len(set(cautions)), 3)
        self.assertTrue(all("не смешивай вопросы" not in value for value in cautions))
        self.assertIn("проверь маршрут и документы", recommendations[0])
        self.assertIn("сегодня", recommendations[0])
        self.assertTrue(recommendations[1].startswith("На этой неделе"))
        self.assertIn("В течение месяца сначала", recommendations[2])
        self.assertTrue(all(len(value) <= 145 for value in cautions))

    def test_week_and_month_guidance_use_the_transit_sequence(self):
        first = event("first", date="2027-01-03")
        first["title"] = "Солнце — Луна: соединение"
        first["interpretation"] = "Соединение затрагивает темы путешествий и мировоззрения."
        first.pop("recommendation", None)
        second = event("second", date="2027-01-24")
        second["title"] = "Марс — Юпитер: квадрат"
        second["interpretation"] = "Квадрат затрагивает темы денег и личных ресурсов."
        second.pop("recommendation", None)

        weekly = compose_forecast(
            "Овен", "week", "2027-01-01", "2027-01-31", [first, second], FALLBACK
        )
        monthly = compose_forecast(
            "Овен", "month", "2027-01-01", "2027-01-31", [first, second], FALLBACK
        )
        self.assertIn("проверь маршрут и документы", weekly["recommendation"])
        self.assertIn("сверь суммы и сроки", weekly["recommendation"])
        self.assertIn("В течение месяца сначала", monthly["recommendation"])
        self.assertIn("итоговой суммы", monthly["caution"])
        self.assertLessEqual(len(weekly["caution"]), 145)
        self.assertLessEqual(len(monthly["caution"]), 145)

    def test_custom_event_guidance_overrides_generated_guidance(self):
        item = event("custom", date="2027-01-12")
        item["title"] = "Луна — Марс: квадрат"
        item["interpretation"] = "Квадрат Луны и Марса затрагивает тему общения и обучения."
        item["recommendation"] = "Сначала согласуй время разговора."
        item["caution"] = "Не отправляй сообщение в раздражении."
        result = self.compose([item])
        self.assertEqual(result["recommendation"], item["recommendation"])
        self.assertEqual(result["caution"], item["caution"])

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
        self.assertIn("03.01 Венера — Марс: секстиль", result["overview"])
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
        self.assertIn("03.01 Венера — Марс: секстиль", result["overview"])
        self.assertIn("16.01 Венера — Марс: секстиль", result["overview"])
        self.assertIn("28.01 Венера — Марс: секстиль", result["overview"])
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
        events[0]["title"] = "Луна — Меркурий: соединение"
        events[0]["interpretation"] = (
            "При соединении Луны и Меркурия вопросы путешествий и мировоззрения "
            "выходят на первый план; не действуй только на импульсе."
        )
        events[1]["title"] = "Венера — Марс: секстиль"
        events[1]["interpretation"] = (
            "Секстиль Венеры и Марса помогает продвинуться в вопросах партнёрства "
            "и договорённостей, если проявить инициативу."
        )
        events[2]["title"] = "Луна — Марс: квадрат"
        events[2]["interpretation"] = (
            "Квадрат Луны и Марса обостряет противоречия в вопросах дома и "
            "семьи; проверь ожидания и возможности."
        )
        result = self.compose(events)
        self.assertIn("03.01", result["overview"])
        self.assertIn("поездках", result["overview"])
        self.assertNotIn("усилит тему", result["overview"])
        self.assertIn("16.01", result["overview"])
        self.assertIn("отношениях и договорённостях", result["overview"])
        self.assertNotIn("поддержит сферу", result["overview"])
        self.assertIn("28.01", result["overview"])
        self.assertIn("доме и семье", result["overview"])
        self.assertNotIn("обострит вопросы", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)
        self.assertTrue(result["overview"].endswith("."))

    def test_station_overview_ends_with_sentence_punctuation(self):
        station = event("mercury-station", "exact_station")
        station["title"] = "Меркурий переходит к прямому движению"
        result = self.compose([station])
        self.assertTrue(result["overview"].endswith("."))

    def test_invalid_period_range_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "must not be after"):
            compose_forecast("Телец", "month", "2027-02-01", "2027-01-01", [], FALLBACK)


    def test_monthly_overview_extracts_known_house_topics_without_trailing_prose(self):
        from forecast_composer import _monthly_overview

        examples = [
            ("Соединение Луны и Меркурия связывает темы путешествий и мировоззрения: проверь детали.", "поездках"),
            ("В вопросах денег и личных ресурсов соединение Луны и Меркурия делает детали заметнее.", "деньгах"),
            ("Луна и Меркурий акцентируют тему общения и обучения. Уточни обстоятельства.", "общении"),
            ("На первый план выходят дома и семьи: обсуди планы.", "доме и семье"),
            ("Связка Луны и Меркурия усиливает тему творчества и романтики; проясни ожидания.", "творчестве"),
            ("В делах по теме работы и повседневных привычек соединение Луны и Меркурия подчёркивает взаимосвязи.", "работе и быту"),
        ]
        for index, (interpretation, topic) in enumerate(examples):
            with self.subTest(topic=topic):
                summary = _monthly_overview([{
                    "date": f"2027-01-{index + 1:02d}",
                    "interpretation": interpretation,
                    "title": "Луна — Меркурий: соединение",
                }])
                self.assertIn(topic, summary)
                self.assertNotRegex(summary, r"соединение|секстиль|квадрат|трин|оппозиция")
                self.assertNotIn("усилит тему", summary)
                self.assertNotIn("проверь", summary)



    def test_multi_event_copy_stays_compact_for_ingresses_and_stations(self):
        events = [
            event("ingress", date="2027-01-03", priority=20),
            event("station", "exact_station", date="2027-01-16", priority=10),
            event("aspect", date="2027-01-28", priority=8),
        ]
        events[0].update({
            "event_type": "exact_ingress",
            "title": "Юпитер: Близнецы → Рак",
            "interpretation": "Юпитер меняет знак, выделяя новые обстоятельства и направления; оценивай перемены по фактам.",
        })
        events[1].update({
            "title": "Меркурий переходит к прямому движению",
            "interpretation": "Смена направления Меркурия обращает внимание на тему общения и обучения; оценивай перемены без спешки.",
        })
        events[2].update({
            "title": "Солнце — Луна: соединение",
            "interpretation": "Соединение Солнца и Луны усиливает новые обстоятельства и направления, поэтому стоит пересмотреть планы и ожидания.",
        })
        result = self.compose(events)
        self.assertIn("03.01 Юпитер входит в Рак", result["overview"])
        self.assertIn("16.01 Меркурий: прямое движение", result["overview"])
        self.assertIn("28.01 Солнце — Луна: соединение", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)
        self.assertNotIn("оценивай перемены", result["overview"])


    def test_dense_sampled_transits_keep_approximate_dates_and_fit(self):
        events = [
            event("sample-1", "sampled_aspect_window", "2027-01-03", 20),
            event("sample-2", "sampled_aspect_window", "2027-01-16", 10),
            event("sample-3", "sampled_aspect_window", "2027-01-28", 8),
        ]
        for item, topic in zip(events, (
            "друзей и долгосрочных планов",
            "друзей и долгосрочных планов",
            "друзей и долгосрочных планов",
        )):
            item["title"] = "Луна — Марс: оппозиция"
            item["interpretation"] = (
                f"Оппозиция Луны и Марса требует баланса в вопросах {topic}; "
                "не принимай решения на эмоциях."
            )
        result = self.compose(events)
        self.assertIn("примерно 03.01: разные интересы сторон", result["overview"])
        self.assertIn("примерно 16.01", result["overview"])
        self.assertIn("примерно 28.01", result["overview"])
        self.assertLessEqual(len(result["overview"]), 175)
        self.assertTrue(result["overview"].endswith("."))


    def test_weekly_overview_synthesizes_two_transits_in_date_order(self):
        first = event("early-week", date="2027-01-11", priority=20)
        first["title"] = "Луна — Меркурий: соединение"
        first["interpretation"] = (
            "Соединение Луны и Меркурия связывает темы путешествий и мировоззрения."
        )
        second = event("late-week", date="2027-01-16", priority=10)
        second["title"] = "Венера — Марс: секстиль"
        second["interpretation"] = (
            "Секстиль Венеры и Марса помогает продвинуться в вопросах партнёрства "
            "и договорённостей."
        )
        result = compose_forecast(
            "Телец", "week", "2027-01-11", "2027-01-17",
            [second, first], FALLBACK,
        )
        overview = result["overview"]
        self.assertIn("В начале недели, 11.01", overview)
        self.assertIn("поездках", overview)
        self.assertNotIn("усилит тему", overview)
        self.assertIn("к концу недели, 16.01", overview)
        self.assertIn("отношениях и договорённостях", overview)
        self.assertNotIn("поддержит сферу", overview)
        self.assertNotIn("; К концу", overview)
        self.assertLess(overview.index("11.01"), overview.index("16.01"))
        self.assertLessEqual(len(overview), 175)
        self.assertTrue(overview.endswith("."))

    def test_guidance_uses_the_first_topic_in_the_transit_interpretation(self):
        first = event("first-topic", date="2027-01-03")
        first["title"] = "Солнце — Луна: соединение"
        first["interpretation"] = (
            "Соединение затрагивает темы дома и семьи, а также "
            "самовыражения и личных инициатив."
        )
        first.pop("recommendation", None)

        second = event("second-topic", date="2027-01-24")
        second["title"] = "Марс — Юпитер: квадрат"
        second["interpretation"] = (
            "Квадрат затрагивает темы общения и обучения, а также "
            "карьеры и общественной роли."
        )
        second.pop("recommendation", None)

        weekly = compose_forecast(
            "Дева", "week", "2027-01-01", "2027-01-31",
            [first, second], FALLBACK,
        )
        self.assertIn("распредели домашние дела", weekly["recommendation"])
        self.assertIn("задай точный вопрос", weekly["recommendation"])
        self.assertIn("проверь сообщение перед отправкой", weekly["caution"])
        self.assertNotIn("самовыражения и личных инициатив", weekly["recommendation"])
        self.assertNotIn("карьеры и общественной роли", weekly["caution"])

        monthly = compose_forecast(
            "Дева", "month", "2027-01-01", "2027-01-31",
            [first, second], FALLBACK,
        )
        self.assertIn("распредели домашние дела", monthly["recommendation"])
        self.assertIn("проверь сообщение перед отправкой", monthly["caution"])
        self.assertNotIn("карьеры и общественной роли", monthly["caution"])


    def test_guidance_gives_concrete_actions_for_distinct_house_topics(self):
        money = event("money-guidance")
        money["title"] = "Венера — Марс: квадрат"
        money["interpretation"] = "Квадрат Венеры и Марса обостряет вопросы денег и личных ресурсов."
        money.pop("recommendation", None)
        communication = event("communication-guidance")
        communication["title"] = "Меркурий — Марс: секстиль"
        communication["interpretation"] = "Секстиль Меркурия и Марса помогает в вопросах общения и обучения."
        communication.pop("recommendation", None)

        money_copy = self.compose([money])
        communication_copy = self.compose([communication])

        self.assertIn("сверь суммы и сроки", money_copy["recommendation"])
        self.assertIn("задай точный вопрос", communication_copy["recommendation"])
        self.assertNotEqual(money_copy["recommendation"], communication_copy["recommendation"])
        self.assertIn("итоговой суммы", money_copy["caution"])
        self.assertIn("проверь сообщение", communication_copy["caution"])


if __name__ == "__main__":
    unittest.main()
