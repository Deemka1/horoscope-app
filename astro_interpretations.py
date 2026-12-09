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
ASPECT_INTERPRETATIONS = {
    "соединение": "Темы усиливают друг друга.",
    "секстиль": "Появляется пространство для сотрудничества — многое зависит от твоих действий.",
    "квадрат": "Может возникнуть противоречие: ищи рабочий баланс вместо резкой реакции.",
    "трин": "Взаимодействие может даваться легче, но это не гарантирует результат.",
    "оппозиция": "Важно учесть две разные потребности и найти компромисс.",
}

# Short complete sentences: the date prefix is added later, so each template
# must leave enough room for it inside the 175-character production field.
ASPECT_FORECAST_TEMPLATES = {
    "соединение": (
        "Соединение {planets} связывает темы {topics}; уточни детали.",
        "В теме {topics} соединение {planets} помогает увидеть взаимосвязи.",
        "Связка {planets} усиливает тему {topics}; сверяй выводы с фактами.",
        "Соединение {planets} выделяет тему {topics}; обсуди разные взгляды.",
        "Вопросы {topics} теснее связаны под влиянием {planets}.",
        "Соединение {planets} делает заметнее детали в сфере {topics}.",
    ),
    "секстиль": (
        "Секстиль {planets} помогает продвинуться в теме {topics}; начни с шага.",
        "Вопросы {topics} легче согласовать благодаря секстилю {planets}.",
        "Секстиль {planets} открывает возможности в сфере {topics}; прояви инициативу.",
        "В теме {topics} секстиль {planets} поддерживает сотрудничество.",
        "Секстиль {planets} помогает договориться о вопросах {topics}.",
        "Используй секстиль {planets}, чтобы сдвинуть с места тему {topics}.",
    ),
    "квадрат": (
        "Квадрат {planets} обостряет вопросы {topics}; уточни условия.",
        "В теме {topics} квадрат {planets} выявляет слабые места плана.",
        "Квадрат {planets} требует гибкости в вопросах {topics}; не спеши.",
        "Разногласия вокруг {topics} проще решить, если учесть влияние {planets}.",
        "Квадрат {planets} осложняет тему {topics}; выбери, что можно изменить.",
        "Вопросы {topics} потребуют пересмотра привычного подхода из-за {planets}.",
    ),
    "трин": (
        "Трин {planets} облегчает продвижение в теме {topics}; закрепи результат.",
        "Вопросы {topics} могут решаться легче благодаря тригону {planets}.",
        "Трин {planets} помогает согласовать действия в сфере {topics}.",
        "Используй поддержку трина {planets}, чтобы продвинуть тему {topics}.",
        "В теме {topics} трин {planets} помогает действовать согласованно.",
        "Трин {planets} создаёт благоприятный фон для вопросов {topics}.",
    ),
    "оппозиция": (
        "Оппозиция {planets} обостряет вопрос {topics}; выслушай обе стороны.",
        "В теме {topics} оппозиция {planets} требует искать баланс интересов.",
        "Оппозиция {planets} показывает разные позиции по вопросу {topics}.",
        "Сравни потребности сторон: оппозиция {planets} подчёркивает различия в теме {topics}.",
        "Вопросы {topics} потребуют компромисса под влиянием {planets}.",
        "Оппозиция {planets} делает заметнее противоречия вокруг {topics}.",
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
    """Build concise, period-specific Russian copy that fits the dated focus field."""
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
    return templates[variant].format(planets=planets, topics=topics)
