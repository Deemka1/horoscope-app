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
        "Соединение {planets} связывает темы {topics}.",
        "В вопросах {topics} соединение {planets} делает детали заметнее.",
        "На первый план выходит тема {topics}: соединение {planets}.",
        "Соединение {planets} усиливает тему {topics}; уточни детали.",
        "Соединение {planets} теснее связывает вопросы {topics}.",
        "Связка {planets} объединяет вопросы {topics}.",
        "Вопросы {topics} требуют общего решения: так проявляется соединение {planets}.",
        "Соединение {planets} поднимает вопрос о том, как согласовать дела по теме {topics}.",
        "Сейчас заметнее связь между вопросами {topics} — её подчёркивает соединение {planets}.",
        "Соединение {planets} делает особенно важным согласование планов по теме {topics}.",
        "Соединение {planets} помогает согласовать ближайший шаг по теме {topics}.",
        "В вопросах {topics} важно сверить ожидания и общий план — соединение {planets} объединяет интересы.",
    ),
    "секстиль": (
        "Секстиль {planets} помогает договориться в теме {topics}.",
        "В теме {topics} секстиль {planets} упрощает взаимодействие.",
        "Секстиль {planets} открывает возможности в теме {topics}.",
        "В теме {topics} секстиль {planets} поддерживает сотрудничество.",
        "Секстиль {planets} помогает сдвинуть вопросы {topics}.",
        "Секстиль {planets} помогает найти общий язык в вопросах {topics}.",
        "Вопросы {topics} можно сдвинуть с места через диалог: так проявляется секстиль {planets}.",
        "Секстиль {planets} создаёт удобный момент, чтобы согласовать планы по теме {topics}.",
        "В делах по теме {topics} сейчас проще договориться о следующем шаге.",
        "Сотрудничество в вопросах {topics} может принести результат — акцент задаёт секстиль {planets}.",
        "Секстиль {planets} поддерживает конкретные договорённости по теме {topics}.",
        "В теме {topics} секстиль {planets} облегчает поиск решения.",
    ),
    "квадрат": (
        "Квадрат {planets} обостряет вопросы темы {topics}.",
        "В теме {topics} квадрат {planets} выявляет слабые места.",
        "Квадрат {planets} требует гибкости в теме {topics}.",
        "В теме {topics} квадрат {planets} создаёт напряжение.",
        "Квадрат {planets} осложняет вопросы темы {topics}.",
        "В теме {topics} квадрат {planets} требует пересмотра планов.",
        "Квадрат {planets} проверяет на прочность планы по теме {topics}.",
        "В вопросах {topics} может обнаружиться слабое место — на него указывает квадрат {planets}.",
        "Сроки и ожидания по теме {topics} могут разойтись под влиянием квадрата {planets}.",
        "Квадрат {planets} делает заметным противоречие в делах по теме {topics}.",
        "В теме {topics} придётся выбрать приоритет: квадрат {planets} усиливает напряжение.",
        "Планы по теме {topics} потребуют корректировки из-за квадрата {planets}.",
    ),
    "трин": (
        "Трин {planets} поддерживает развитие темы {topics}.",
        "В теме {topics} трин {planets} помогает действовать согласованно.",
        "Трин {planets} облегчает продвижение в теме {topics}.",
        "В теме {topics} трин {planets} помогает найти общий ритм.",
        "Трин {planets} создаёт благоприятный фон для темы {topics}.",
        "В теме {topics} трин {planets} упрощает следующий шаг.",
        "Трин {planets} помогает продвинуться в вопросах {topics} без лишней суеты.",
        "По теме {topics} проще договориться о действиях — это поддержка трина {planets}.",
        "Трин {planets} облегчает согласование планов и распределение задач по теме {topics}.",
        "Вопросы {topics} могут решаться спокойнее: трин {planets} снижает трение.",
        "Трин {planets} помогает использовать уже доступные ресурсы в делах по теме {topics}.",
        "В теме {topics} легче увидеть рабочий вариант благодаря трину {planets}.",
    ),
    "оппозиция": (
        "Оппозиция {planets} подчёркивает разницу интересов в теме {topics}.",
        "В теме {topics} оппозиция {planets} требует искать баланс.",
        "Оппозиция {planets} обостряет противоречия в теме {topics}.",
        "В теме {topics} оппозиция {planets} показывает разные позиции.",
        "Оппозиция {planets} требует компромисса в вопросах {topics}.",
        "В теме {topics} оппозиция {planets} выявляет расхождения.",
        "Оппозиция {planets} выводит на первый план разные интересы в вопросах {topics}.",
        "В теме {topics} придётся сопоставить две позиции — так проявляется оппозиция {planets}.",
        "Оппозиция {planets} может обострить расхождения в ожиданиях по теме {topics}.",
        "По теме {topics} важно согласовать интересы сторон: оппозиция {planets} показывает разницу взглядов.",
        "Оппозиция {planets} потребует компромисса: позиции по теме {topics} могут разойтись.",
        "Оппозиция {planets} заставляет проверить, где в делах по теме {topics} не совпадают ожидания.",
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
    planet1_key, planet2_key, aspect, house1_topic, house2_topic, period="day", variant_salt=""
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
    rendered = [
        template.format(planets=planets, topics=topics)
        for template in templates
    ]
    fitting = [copy for copy in rendered if len(copy) <= 145]
    if not fitting:
        concise = {
            "соединение": "Соединение {planets} связывает темы {topics}.",
            "секстиль": "Секстиль {planets} помогает в вопросах {topics}.",
            "квадрат": "Квадрат {planets} осложняет вопросы {topics}.",
            "трин": "Трин {planets} поддерживает дела по теме {topics}.",
            "оппозиция": "Оппозиция {planets} выявляет расхождения по теме {topics}.",
        }
        fitting = [concise[aspect].format(planets=planets, topics=topics)]
    variant_key = variant_salt + planet1_key + planet2_key + aspect + house1_topic + house2_topic
    base_variant = sum((index + 1) * ord(char) for index, char in enumerate(variant_key)) % len(fitting)
    variant = (base_variant + period_offsets[period]) % len(fitting)
    return fitting[variant]
