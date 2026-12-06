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
        "Соединение {planets} усиливает влияние в вопросах, связанных с {topics}: события здесь могут заметно влиять на решения.",
        "При соединении {planets} на первый план выходят вопросы, связанные с {topics}; не действуй только на импульсе.",
    ),
    "секстиль": (
        "Секстиль {planets} помогает продвинуться в вопросах, связанных с {topics}, если проявить инициативу.",
        "Влияние секстиля {planets} облегчает диалог по вопросам, связанным с {topics}; сделай первый шаг.",
    ),
    "квадрат": (
        "Квадрат {planets} обостряет противоречия в вопросах, связанных с {topics}; проверь ожидания и возможности.",
        "При квадрате {planets} спешка в вопросах, связанных с {topics}, может добавить трения — выбери реалистичный темп.",
    ),
    "трин": (
        "Трин {planets} облегчает продвижение в вопросах, связанных с {topics}; используй момент, но не полагайся на случай.",
        "Гармоничный трин {planets} поддерживает решения по вопросам, связанным с {topics}; результат зависит и от твоего участия.",
    ),
    "оппозиция": (
        "Оппозиция {planets} подчёркивает разные интересы в вопросах, связанных с {topics}; учти обе стороны.",
        "При оппозиции {planets} не тяни ситуацию в одну сторону: найди баланс в вопросах, связанных с {topics}.",
    ),
}


def describe_planet_theme(planet_name, planet_key):
    """Pair a planet name with its theme without flattening two compound themes together."""
    return f"{planet_name} ({PLANET_THEMES[planet_key]})"


def format_house_topics(first_topic, second_topic):
    """Avoid repeating a house topic when both planets activate the same house."""
    if first_topic == second_topic:
        return first_topic
    return f"{first_topic}; {second_topic}"


def build_aspect_forecast_interpretation(
    planet1_key, planet2_key, aspect, house1_topic, house2_topic
):
    """Build concise, aspect-specific Russian copy with deterministic variation."""
    try:
        templates = ASPECT_FORECAST_TEMPLATES[aspect]
        planets = (
            f'{PLANET_GENITIVE[planet1_key]} и {PLANET_GENITIVE[planet2_key]}'
        )
    except KeyError as exc:
        raise ValueError(f"Unsupported aspect interpretation input: {exc}") from exc

    if house1_topic == house2_topic:
        topics = f'темой «{house1_topic}»'
    else:
        topics = f'темами «{house1_topic}» и «{house2_topic}»'

    # Stable variation: identical input always produces identical copy, while
    # different planetary pairs/houses do not all receive the same sentence.
    variant_key = planet1_key + planet2_key + aspect + house1_topic + house2_topic
    variant = sum(ord(char) for char in variant_key) % len(templates)
    return templates[variant].format(planets=planets, topics=topics)
