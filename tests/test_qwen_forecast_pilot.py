import json

import pytest

from qwen_forecast_pilot import build_messages, validate_qwen_result


def sample_payload():
    return {
        "schema_version": 1,
        "sign": "Овен",
        "period": "week",
        "period_start": "2026-12-14",
        "period_end": "2026-12-20",
        "timezone": "Europe/Moscow",
        "events": [
            {
                "id": "event-1",
                "date": "2026-12-15",
                "type": "exact_aspect",
                "title": "Меркурий — Сатурн: квадрат",
                "fact_interpretation": "Проверенная интерпретация события.",
            }
        ],
        "event_count": 1,
    }


def test_prompt_contains_only_compact_selected_events():
    messages = build_messages(sample_payload())
    assert len(messages) == 2
    user_content = messages[1]["content"]
    assert "event-1" in user_content
    assert "Овен" in user_content
    assert "forecast" in messages[0]["content"]
    assert "не придумывай" in messages[0]["content"]


def test_qwen_result_accepts_only_supplied_event_ids():
    result = {
        "forecast": "Текст прогноза достаточно длинный для теста.",
        "recommendation": "Сформулируй следующий шаг заранее.",
        "caution": "Не делай выводов без уточнения деталей.",
        "why": "Основа — аспект Меркурия и Сатурна.",
        "source_event_ids": ["event-1"],
    }
    checked = validate_qwen_result(result, {"event-1"})
    assert checked["source_event_ids"] == ["event-1"]


def test_qwen_result_rejects_invented_event_ids():
    result = {
        "forecast": "Текст прогноза достаточно длинный для теста.",
        "recommendation": "Сформулируй следующий шаг заранее.",
        "caution": "Не делай выводов без уточнения деталей.",
        "why": "Основа — аспект Меркурия и Сатурна.",
        "source_event_ids": ["event-that-was-not-sent"],
    }
    with pytest.raises(ValueError, match="not supplied"):
        validate_qwen_result(result, {"event-1"})


def test_qwen_result_rejects_missing_fields():
    with pytest.raises(ValueError, match="recommendation"):
        validate_qwen_result(
            {"forecast": "Текст", "source_event_ids": ["event-1"]},
            {"event-1"},
        )


def test_qwen_result_rejects_overlong_forecast():
    result = {
        "forecast": "x" * 901,
        "recommendation": "Совет.",
        "caution": "Осторожность.",
        "why": "Обоснование.",
        "source_event_ids": ["event-1"],
    }
    with pytest.raises(ValueError, match="length limit"):
        validate_qwen_result(result, {"event-1"})
