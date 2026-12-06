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
        "Соединение {planets} усиливает тему {topics}: события в этой сфере могут заметно влиять на решения.",
        "При соединении {planets} тема {topics} выходит на первый план; важно не действовать только на импульсе.",
    ),
    "секстиль": (
        "Секстиль {planets} открывает возможность продвинуть тему {topics} через диалог и своевременную инициативу.",
        "Влияние секстиля {planets} помогает найти общий интерес в теме {topics} — если самому сделать первый шаг.",
    ),
    "квадрат": (
        "Квадрат {planets} обостряет противоречия вокруг темы {topics}; проверь, где ожидания расходятся с возможностями.",
        "При квадрате {planets} спешка в вопросах {topics} может добавить трения: выбери реалистичный темп.",
    ),
    "трин": (
        "Трин {planets} облегчает продвижение в теме {topics}; используй подходящий момент, не полагаясь на случай.",
        "Гармоничный трин {planets} поддерживает тему {topics}, но результат всё равно зависит от твоего участия.",
    ),
    "оппозиция": (
        "Оппозиция {planets} подчёркивает разные интересы в теме {topics}; решение потребует учесть обе стороны.",
        "При оппозиции {planets} важно распределить внимание между темой {topics}, а не тянуть ситуацию в одну сторону.",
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
        topics = f'«{house1_topic}»'
    else:
        topics = f'«{house1_topic}» и «{house2_topic}»'

    # Stable variation: identical input always produces identical copy, while
    # different planetary pairs/houses do not all receive the same sentence.
    variant = (sum(ord(char) for char in planet1_key + planet2_key) + len(house1_topic)) % len(templates)
    return templates[variant].format(planets=planets, topics=topics)
