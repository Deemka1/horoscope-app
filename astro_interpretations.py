"""Editorial vocabulary and reusable language for astrological transit interpretation."""

PLANET_THEMES = {
    "sun": "самовыражение и жизненная энергия",
    "moon": "эмоции и чувство безопасности",
    "mercury": "мышление и общение",
    "venus": "отношения и ценности",
    "mars": "инициатива и действия",
    "jupiter": "рост и новые возможности",
    "saturn": "ответственность и личные границы",
    "uranus": "свобода и перемены",
    "neptune": "воображение и идеалы",
    "pluto": "глубокие перемены",
}
PLANET_GENITIVE = {
    "sun": "Солнца", "moon": "Луны", "mercury": "Меркурия",
    "venus": "Венеры", "mars": "Марса", "jupiter": "Юпитера",
    "saturn": "Сатурна", "uranus": "Урана", "neptune": "Нептуна",
    "pluto": "Плутона",
}
# Compact labels expose the concrete function of each planet in short guidance.
PLANET_GUIDANCE_LABELS = {
    "sun": "самовыражение", "moon": "эмоции", "mercury": "общение",
    "venus": "отношения", "mars": "действия", "jupiter": "рост",
    "saturn": "обязательства", "uranus": "перемены", "neptune": "ожидания",
    "pluto": "контроль",
}
PLANET_GUIDANCE_GENITIVE = {
    "sun": "самовыражения", "moon": "эмоций", "mercury": "общения",
    "venus": "отношений", "mars": "действий", "jupiter": "роста",
    "saturn": "обязательств", "uranus": "перемен", "neptune": "ожиданий",
    "pluto": "контроля",
}
ASPECT_INTERPRETATIONS = {
    "соединение": "Темы усиливают друг друга.",
    "секстиль": "Появляется пространство для сотрудничества — многое зависит от твоих действий.",
    "квадрат": "Может возникнуть противоречие: ищи рабочий баланс вместо резкой реакции.",
    "трин": "Взаимодействие может даваться легче, но это не гарантирует результат.",
    "оппозиция": "Важно учесть две разные потребности и найти компромисс.",
}

# Six concise editorial angles per aspect reduce repetitive sentence rhythms.
ASPECT_FORECAST_TEMPLATES = {
    "соединение": (
        "Соединение {planets} связывает темы {topics}: сопоставь факты, прежде чем выбирать направление.",
        "В вопросах {topics} соединение {planets} делает детали заметнее — проверь, что осталось за рамками.",
        "В вопросах {topics} аспект соединения {planets} делает детали заметнее; сверь их с фактами.",
        "На первый план выходят темы {topics}: соединение {planets} помогает увидеть, где они пересекаются.",
        "Связка {planets} усиливает тему {topics}; используй время, чтобы прояснить спорные моменты.",
        "В делах по теме {topics} соединение {planets} подчёркивает взаимосвязи. Проверь их на практике.",
    ),
    "секстиль": (
        "Секстиль {planets} открывает возможности в темах {topics}; начни с конкретного шага.",
        "В вопросах {topics} секстиль {planets} облегчает взаимодействие — предложи сотрудничество.",
        "Секстиль {planets} создаёт удобные условия для темы {topics}. Проверь, кто готов подключиться.",
        "Тема {topics} может продвинуться благодаря секстилю {planets}; не откладывай разговор.",
        "Секстиль {planets} помогает согласовать интересы вокруг {topics}. Зафиксируй договорённость.",
        "Секстиль {planets} даёт пространство для манёвра по вопросам {topics}.",
    ),
    "квадрат": (
        "Квадрат {planets} выявляет напряжение вокруг {topics}; отдели препятствия от поспешных оценок.",
        "В теме {topics} квадрат {planets} может обострить разногласия. Уточни условия.",
        "Квадрат {planets} ставит вопрос {topics} ребром: проверь, где ожидания расходятся с возможностями.",
        "Вопросы {topics} требуют корректировки планов, а не отказа от цели: квадрат {planets} помогает увидеть слабое место.",
        "Квадрат {planets} осложняет вопросы {topics}; выбери участок, который можно исправить.",
        "Тема {topics} потребует гибкости: квадрат {planets} показывает слабое место привычного подхода.",
    ),
    "трин": (
        "Трин {planets} облегчает продвижение в вопросах {topics}; закрепи возможность конкретным делом.",
        "В теме {topics} трин {planets} помогает действовать согласованно — используй момент.",
        "Трин {planets} поддерживает естественный ход дел в сфере {topics}; проверь, что можно улучшить.",
        "Вопросы {topics} могут решаться легче под влиянием трина {planets}, если не бездействовать.",
        "Трин {planets} помогает соединить ресурсы вокруг {topics}; договорись о следующем шаге.",
        "Для темы {topics} трин {planets} создаёт благоприятный фон. Направь его на результат.",
    ),
    "оппозиция": (
        "Оппозиция {planets} показывает разные интересы в вопросах {topics}; выслушай обе стороны.",
        "В теме {topics} оппозиция {planets} требует баланса: не принимай решение за остальных.",
        "Оппозиция {planets} высвечивает противоречие вокруг {topics}. Сравни потребности и ищи общий вариант.",
        "Оппозиция {planets} делает различия заметнее по вопросам {topics} — говори без ультиматумов.",
        "Тема {topics} потребует учесть две позиции: оппозиция {planets} не делает одну из них неверной.",
        "Оппозиция {planets} обостряет вопрос {topics}; договорись о приемлемых для всех правилах.",
    ),
}
HOUSE_TOPIC_GENITIVE = {
    "личность и инициативы": "самовыражения и личных инициатив",
    "деньги и личные ресурсы": "денег и личных ресурсов",
    "общение и обучение": "общения и обучения",
    "дом и семья": "дома и семьи",
    "творчество и романтика": "творчества и романтики",
    "работа и повседневные привычки": "работы и повседневных привычек",
    "партнёрства и договорённости": "партнёрства и договорённостей",
    "общие ресурсы и глубокие перемены": "общих ресурсов и глубоких перемен",
    "путешествия и мировоззрение": "путешествий и мировоззрения",
    "карьера и общественная роль": "карьеры и общественной роли",
    "друзья и долгосрочные планы": "друзей и долгосрочных планов",
    "отдых и завершение дел": "отдыха и завершения дел",
}

def describe_planet_theme(planet_name, planet_key):
    """Pair a planet name with its theme without flattening two compound themes together."""
    return f"{planet_name} ({PLANET_THEMES[planet_key]})"

def format_house_topics(first_topic, second_topic):
    """Avoid repeating a house topic when both planets activate the same house."""
    if first_topic == second_topic:
        return first_topic
    return f"{first_topic}; {second_topic}"

def format_forecast_house_topics(first_topic, second_topic):
    """Return solar-house topics in grammatical genitive case for Russian prose."""
    try:
        first = HOUSE_TOPIC_GENITIVE[first_topic]
        second = HOUSE_TOPIC_GENITIVE[second_topic]
    except KeyError as exc:
        raise ValueError(f"Unsupported solar-house topic: {exc}") from exc
    return first if first == second else f"{first}, {second}"

def build_aspect_forecast_interpretation(
    planet1_key, planet2_key, aspect, house1_topic, house2_topic, period="day"
):
    """Build concise, aspect- and period-specific Russian copy deterministically."""
    period_offsets = {"day": 0, "week": 2, "month": 4}
    if period not in period_offsets:
        raise ValueError(f"Unsupported forecast period: {period}")
    try:
        templates = ASPECT_FORECAST_TEMPLATES[aspect]
        planets = f"{PLANET_GENITIVE[planet1_key]} и {PLANET_GENITIVE[planet2_key]}"
    except KeyError as exc:
        raise ValueError(f"Unsupported aspect interpretation input: {exc}") from exc
    topics = format_forecast_house_topics(house1_topic, house2_topic)
    variant_key = planet1_key + planet2_key + aspect + house1_topic + house2_topic
    base_variant = sum((index + 1) * ord(char) for index, char in enumerate(variant_key)) % len(templates)
    variant = (base_variant + period_offsets[period]) % len(templates)
    template = templates[variant]
    return template.format(
        planets=planets,
        topics=topics,
    )


# Action and risk guidance is tied to the actual transit aspect. These blocks
# complement the event interpretation; they do not claim a guaranteed outcome.
ASPECT_FORECAST_GUIDANCE = {
    "соединение": {
        "day": (
            "Соединение {roles}: согласуй темы {topics} и выбери приоритет.",
            "Усиление по теме {topics} не гарантирует итог: учти {label1} и {label2}.",
        ),
        "week": (
            "Соединение {roles}: сверь темы {topics} и распредели шаги.",
            "По теме {topics} проверь, что {label1} и {label2} учтены.",
        ),
        "month": (
            "Соединение {roles}: определи общий курс по вопросам {topics}.",
            "По теме {topics} учти {label1} и {label2}: проверь ограничения.",
        ),
    },
    "секстиль": {
        "day": (
            "Секстиль {roles}: предложи сотрудничество по вопросам {topics}.",
            "По теме {topics} возможность требует шага: учти {label1} и {label2}.",
        ),
        "week": (
            "Секстиль {roles}: согласуй совместный шаг по вопросам {topics}.",
            "Не откладывай вопросы {topics}: учти {label1} и {label2}.",
        ),
        "month": (
            "Секстиль {roles}: закрепи договорённость по вопросам {topics}.",
            "Сочетание {theme1} и {theme2} не решит вопросы {topics} без плана.",
        ),
    },
    "квадрат": {
        "day": (
            "Квадрат {roles}: выяви противоречие по вопросам {topics} до реакции.",
            "В вопросах {topics} не смешивай {label1} и {label2}: сначала проверь факты.",
        ),
        "week": (
            "Квадрат {roles}: пересмотри спорный пункт в вопросах {topics}.",
            "По теме {topics} не отвечай сгоряча: раздели {label1} и {label2}.",
        ),
        "month": (
            "Квадрат {roles}: скорректируй подход к вопросам {topics}.",
            "Не накапливай разногласия по теме {topics}: согласуй {label1} и {label2}.",
        ),
    },
    "трин": {
        "day": (
            "Трин {roles}: закрепи результат по вопросам {topics} конкретным делом.",
            "По теме {topics} лёгкость не гарантирует итог: проверь {label1} и {label2}.",
        ),
        "week": (
            "Трин {roles}: используй поддержку по вопросам {topics} и согласуй шаг.",
            "По теме {topics} проверь согласованность {label1} и {label2}.",
        ),
        "month": (
            "Трин {roles}: развивай тему {topics} последовательно.",
            "По теме {topics} закрепи {label1} и {label2} конкретным планом.",
        ),
    },
    "оппозиция": {
        "day": (
            "Оппозиция {roles}: учти позиции обеих сторон по вопросам {topics}.",
            "По теме {topics} не выбирай одну сторону: учти {label1} и {label2}.",
        ),
        "week": (
            "Оппозиция {roles}: согласуй ожидания сторон по вопросам {topics}.",
            "Не решай за другую сторону вопросы {topics}: уточни {label1} и {label2}.",
        ),
        "month": (
            "Оппозиция {roles}: найди компромисс по теме {topics} и зафиксируй условия.",
            "Не откладывай обсуждение вопросов {topics}: проверь интересы обеих сторон.",
        ),
    },
}


def build_aspect_forecast_guidance(
    planet1_key, planet2_key, aspect, house1_topic, house2_topic, period="day"
):
    """Tie practical action and caution to both planet roles, aspect, houses and period."""
    if period not in ("day", "week", "month"):
        raise ValueError(f"Unsupported forecast period: {period}")
    try:
        recommendation_template, caution_template = ASPECT_FORECAST_GUIDANCE[aspect][period]
        planet1 = PLANET_GENITIVE[planet1_key]
        planet2 = PLANET_GENITIVE[planet2_key]
        label1 = PLANET_GUIDANCE_LABELS[planet1_key]
        label2 = PLANET_GUIDANCE_LABELS[planet2_key]
        theme1 = PLANET_GUIDANCE_GENITIVE[planet1_key]
        theme2 = PLANET_GUIDANCE_GENITIVE[planet2_key]
    except KeyError as exc:
        raise ValueError(f"Unsupported aspect guidance input: {exc}") from exc
    topics = format_forecast_house_topics(house1_topic, house2_topic)
    roles = f"{planet1} ({label1}) и {planet2} ({label2})"
    return {
        "recommendation": recommendation_template.format(roles=roles, topics=topics),
        "caution": caution_template.format(
            label1=label1, label2=label2, theme1=theme1, theme2=theme2,
            topics=topics
        ),
    }
