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
    "sun": "Солнца",
    "moon": "Луны",
    "mercury": "Меркурия",
    "venus": "Венеры",
    "mars": "Марса",
    "jupiter": "Юпитера",
    "saturn": "Сатурна",
    "uranus": "Урана",
    "neptune": "Нептуна",
    "pluto": "Плутона",
}

ASPECT_INTERPRETATIONS = {
    "соединение": "Темы усиливают друг друга.",
    "секстиль": "Появляется пространство для сотрудничества — многое зависит от твоих действий.",
    "квадрат": "Может возникнуть противоречие: ищи рабочий баланс вместо резкой реакции.",
    "трин": "Взаимодействие может даваться легче, но это не гарантирует результат.",
    "оппозиция": "Важно учесть две разные потребности и найти компромисс.",
}

# These templates explain what each aspect changes in the forecast rather than
# attaching the same generic sentence to every event of a given aspect.
ASPECT_FORECAST_TEMPLATES = {
    "соединение": (
        "Соединение {planets} усиливает взаимное влияние в вопросах {topics}; не торопись с выводами.",
        "При соединении {planets} вопросы {topics} выходят на первый план; не действуй только на импульсе.",
        "Соединение {planets} собирает внимание вокруг тем {topics}; отдели главное от второстепенного.",
        "В период соединения {planets} проще заметить связь между вопросами {topics}; проверь, к чему ведут первые выводы.",
    ),
    "секстиль": (
        "Секстиль {planets} помогает продвинуться в вопросах {topics}, если проявить инициативу.",
        "Секстиль {planets} облегчает диалог в вопросах {topics}; сделай первый шаг.",
        "В вопросах {topics} секстиль {planets} создаёт условия для полезного контакта — воспользуйся возможностью.",
        "Секстиль {planets} помогает согласовать интересы в темах {topics}; предложи конкретный следующий шаг.",
    ),
    "квадрат": (
        "Квадрат {planets} обостряет противоречия в вопросах {topics}; проверь ожидания и возможности.",
        "При квадрате {planets} спешка в вопросах {topics} может добавить трения — выбери реалистичный темп.",
        "В темах {topics} квадрат {planets} показывает, где планы расходятся с обстоятельствами; скорректируй подход.",
        "Квадрат {planets} делает вопросы {topics} чувствительнее к разногласиям; сначала уточни условия.",
    ),
    "трин": (
        "Трин {planets} облегчает продвижение в вопросах {topics}; используй момент, но не полагайся на случай.",
        "Трин {planets} поддерживает решения в вопросах {topics}; результат зависит и от твоего участия.",
        "В темах {topics} трин {planets} помогает увидеть естественный ход действий; закрепи удачную возможность делом.",
        "Трин {planets} снижает напряжение вокруг вопросов {topics}; направь освободившиеся силы на конкретный результат.",
    ),
    "оппозиция": (
        "Оппозиция {planets} подчёркивает разные интересы в вопросах {topics}; учти обе стороны.",
        "При оппозиции {planets} найди баланс в вопросах {topics}, не тяни ситуацию в одну сторону.",
        "В темах {topics} оппозиция {planets} требует сопоставить две позиции; не принимай решение за другого.",
        "Оппозиция {planets} делает заметным расхождение в вопросах {topics}; ищи решение, в котором учтены обе потребности.",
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
    period_offsets = {"day": 0, "week": 1, "month": 2}
    if period not in period_offsets:
        raise ValueError(f"Unsupported forecast period: {period}")
    try:
        templates = ASPECT_FORECAST_TEMPLATES[aspect]
        planets = (
            f'{PLANET_GENITIVE[planet1_key]} и {PLANET_GENITIVE[planet2_key]}'
        )
    except KeyError as exc:
        raise ValueError(f"Unsupported aspect interpretation input: {exc}") from exc

    topics = format_forecast_house_topics(house1_topic, house2_topic)

    # Stable variation: identical input always produces identical copy, while
    # different planetary pairs/houses do not all receive the same sentence.
    variant_key = planet1_key + planet2_key + aspect + house1_topic
    if house2_topic != house1_topic:
        variant_key += house2_topic
    base_variant = sum(ord(char) for char in variant_key) % len(templates)
    # Adjacent horizons use different reviewed phrasings for the same transit.
    variant = (base_variant + period_offsets[period]) % len(templates)
    return templates[variant].format(planets=planets, topics=topics)
