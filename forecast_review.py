"""Create a readable editorial review pack and a pending approval manifest."""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path
from typing import Any

from forecast_approval import build_approval_template, preview_digest
from forecast_archive import forecast_key
from forecast_archive_pipeline import validate_preview


PERIOD_LABELS = {"day": "День", "week": "Неделя", "month": "Месяц"}


def render_review_markdown(preview: dict[str, Any], digest: str) -> str:
    forecasts = validate_preview(preview)
    lines = [
        "# Редакторская проверка прогнозов Astro",
        "",
        f"**Дата расчёта:** {preview['as_of_date']}  ",
        f"**Количество:** {len(forecasts)} прогнозов (12 знаков × 3 периода)  ",
        f"**SHA-256 исходного JSON:** `{digest}`",
        "",
        "## Как проверять",
        "",
        "Проверь каждый прогноз на естественность русского языка, полезность рекомендации,",
        "отсутствие повторов и клише, соответствие периода и знака, а также на то, что",
        "астрологическое утверждение подтверждается указанным событием. Если есть замечание,",
        "запиши его в поле `notes` соответствующей записи в approval JSON и оставь",
        "`approved: false`. После исправлений нужно заново собрать preview и review pack.",
        "",
        "**Ничего из этого пакета не публикуется автоматически.**",
        "",
    ]
    composition_counts = Counter(item["composition"] for item in forecasts)
    lines.extend([
        "## Автоматические сигналы для проверки",
        "",
        f"- Прогнозов с транзитными событиями: {composition_counts.get('transit_driven', 0)}",
        f"- Прогнозов на редакционном fallback: {composition_counts.get('reviewed_fallback', 0)}",
        f"- Прогнозов без исходных событий: {sum(not item['source_events'] for item in forecasts)}",
    ])
    duplicate_groups = []
    for field in ("recommendation", "caution"):
        grouped = {}
        for item in forecasts:
            grouped.setdefault(item[field], []).append(f"{item['sign']} / {item['period']}")
        for copy, keys in grouped.items():
            if len(keys) > 1:
                duplicate_groups.append((field, copy, keys))
    if duplicate_groups:
        lines.append("- Полные повторы рекомендаций/предостережений:")
        for field, copy, keys in duplicate_groups:
            lines.append(f"  - {field}, {len(keys)} прогнозов ({', '.join(keys)}): {copy}")
    else:
        lines.append("- Полных повторов рекомендаций и предостережений не найдено.")
    repeated_phrases = (
        "Напряжение лучше снять гибким решением.",
        "Ищи баланс между двумя разными потребностями.",
        "Есть шанс договориться и действовать сообща.",
        "Действовать будет легче, но результат требует участия.",
    )
    for phrase in repeated_phrases:
        count = sum(phrase in item["overview"] for item in forecasts)
        if count > 1:
            lines.append(f"- Повторяющаяся формула в прогнозах ({count}): «{phrase}»")
    lines.append("")
    for sign in (
        "Овен", "Телец", "Близнецы", "Рак", "Лев", "Дева",
        "Весы", "Скорпион", "Стрелец", "Козерог", "Водолей", "Рыбы",
    ):
        lines.extend([f"## {sign}", ""])
        for period in ("day", "week", "month"):
            item = next(x for x in forecasts if x["sign"] == sign and x["period"] == period)
            key = forecast_key(item)
            lines.extend([
                f"### {PERIOD_LABELS[period]} ({item['period_start']} — {item['period_end']})",
                "",
                f"**Статус:** [ ] одобрено  [ ] нужны правки  ",
                f"**Ключ:** `{key}`  ",
                f"**Тип:** `{item['composition']}`",
                "",
                f"**Прогноз**  ",
                item["overview"],
                "",
                f"**Рекомендация**  ",
                item["recommendation"],
                "",
                f"**Осторожность**  ",
                item["caution"],
                "",
                "**Источники расчёта**",
            ])
            if item["source_events"]:
                guidance_source_id = item.get("guidance_source_id")
                for event in item["source_events"]:
                    role = (
                        " — ведущий транзит для рекомендации и осторожности"
                        if event["source_id"] == guidance_source_id
                        else ""
                    )
                    lines.append(
                        f"- {event['date']} — {event['title']} "
                        f"(`{event['event_type']}`, `{event['source_id']}`){role}"
                    )
                    if "house1" in event and "house2" in event:
                        lines.append(
                            f"  Дома: {event['house1']} — {event.get('house1_topic', 'тема не указана')}; "
                            f"{event['house2']} — {event.get('house2_topic', 'тема не указана')}."
                        )
                    elif event.get("house") is not None:
                        lines.append(
                            f"  Дом: {event['house']} — {event.get('house_topic', 'тема не указана')}."
                        )
            else:
                lines.append("- Нет значимых событий; использован проверенный редакционный fallback.")
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def build_review_pack(preview_path: str | Path, report_path: str | Path, approval_path: str | Path) -> dict[str, Any]:
    raw = Path(preview_path).read_bytes()
    preview = json.loads(raw.decode("utf-8"))
    forecasts = validate_preview(preview)
    digest = preview_digest(raw)
    report = render_review_markdown(preview, digest)
    approval = build_approval_template(forecasts, digest)
    Path(report_path).write_text(report, encoding="utf-8")
    Path(approval_path).write_text(
        json.dumps(approval, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return {"forecast_count": len(forecasts), "preview_sha256": digest}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Validated preview JSON")
    parser.add_argument("--report", required=True, help="Output Markdown review report")
    parser.add_argument("--approval-template", required=True, help="Output pending approval JSON")
    args = parser.parse_args()
    result = build_review_pack(args.input, args.report, args.approval_template)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
