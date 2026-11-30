# ASTRO analytics: проверка источников и воронки

Production dataset: `astro_events`. Staging dataset: `astro_events_staging`.

## Схема событий

Worker записывает только разрешённые поля:

| Поле Analytics Engine | Значение |
|---|---|
| `blob1` | имя события |
| `blob2` | категория страницы: `horoscope`, `natal`, `shared`, `about` |
| `blob3` | источник: `direct`, `youtube`, `tiktok`, `instagram`, `pinterest`, `telegram`, `vk`, `dzen`, `search`, `other` |
| `index1` | случайный ID вкладочной сессии |
| `double1` | значение `1` для события |

События пишутся только после согласия пользователя на аналитику. Поэтому показатели описывают согласившиеся с аналитикой сессии, а не весь трафик сайта.

## SQL-запросы для Production

Выполнять в Workers Analytics Engine SQL API для набора `astro_events`. Для проверки сначала используйте период 7 дней.

### 1. Есть ли реальные события и какие источники приводят пользователей

```sql
SELECT
  blob3 AS source,
  blob1 AS event,
  blob2 AS page,
  SUM(_sample_interval) AS events
FROM astro_events
WHERE timestamp >= NOW() - INTERVAL '7' DAY
GROUP BY source, event, page
ORDER BY events DESC
LIMIT 100
```

### 2. Сколько разных сессий совершили каждое действие из каждого источника

```sql
SELECT
  blob3 AS source,
  blob1 AS event,
  COUNT(DISTINCT index1) AS sessions
FROM astro_events
WHERE timestamp >= NOW() - INTERVAL '7' DAY
GROUP BY source, event
ORDER BY sessions DESC
LIMIT 100
```

### 3. Воронка натального расчёта по источникам

```sql
SELECT
  blob3 AS source,
  blob1 AS event,
  COUNT(DISTINCT index1) AS sessions
FROM astro_events
WHERE timestamp >= NOW() - INTERVAL '7' DAY
  AND blob1 IN (
    'page_view',
    'natal_calculation_started',
    'natal_calculation_succeeded',
    'natal_calculation_failed',
    'natal_chart_saved',
    'share_link_created'
  )
GROUP BY source, event
ORDER BY source, sessions DESC
LIMIT 100
```

### 4. Воронка просмотра прогноза и транзитов

```sql
SELECT
  blob3 AS source,
  blob1 AS event,
  COUNT(DISTINCT index1) AS sessions
FROM astro_events
WHERE timestamp >= NOW() - INTERVAL '7' DAY
  AND blob1 IN (
    'page_view',
    'personal_forecast_succeeded',
    'personal_forecast_failed',
    'personal_transits_succeeded',
    'personal_transits_failed'
  )
GROUP BY source, event
ORDER BY source, sessions DESC
LIMIT 100
```

### 5. Проверка свежих записей (без раскрытия ID сессий)

```sql
SELECT
  timestamp,
  blob1 AS event,
  blob2 AS page,
  blob3 AS source,
  _sample_interval
FROM astro_events
WHERE timestamp >= NOW() - INTERVAL '1' DAY
ORDER BY timestamp DESC
LIMIT 50
```


## Готовые ссылки для публикаций

Используйте отдельную ссылку для каждой площадки. Это позволяет отличить переходы даже если приложение соцсети не передаёт referrer:

| Площадка | Ссылка |
|---|---|
| YouTube Shorts | https://deemka1.github.io/horoscope-app/?utm_source=youtube |
| TikTok | https://deemka1.github.io/horoscope-app/?utm_source=tiktok |
| Instagram | https://deemka1.github.io/horoscope-app/?utm_source=instagram |
| Pinterest | https://deemka1.github.io/horoscope-app/?utm_source=pinterest |
| Telegram | https://deemka1.github.io/horoscope-app/?utm_source=telegram |

Ссылки ведут на главную страницу ASTRO; параметр источника читается приложением и сохраняется в пределах вкладочной сессии. Не удаляйте часть после знака `?` при копировании. Для разных роликов одной площадки позже можно добавить отдельный параметр кампании, но текущая версия аналитики намеренно сохраняет только категорию источника.

## Как читать результаты

- `page_view` — визит только после явного согласия на аналитику.
- `natal_calculation_started` → `natal_calculation_succeeded` — начало и успешное завершение расчёта.
- `personal_forecast_succeeded` — успешная загрузка персонального прогноза.
- `natal_chart_saved` и `share_link_created` — действия после получения карты.
- Источник определяется по `utm_source`/ `src` или доступному referrer. Для роликов и постов лучше ставить короткие ссылки с UTM, например `?utm_source=youtube`, `?utm_source=tiktok`, `?utm_source=instagram`, `?utm_source=pinterest`.
- Сравнивать количество событий и уникальных сессий нужно раздельно: один человек может выполнить несколько действий в одной вкладке.
- При семплировании `SUM(_sample_interval)` корректирует число событий. `COUNT(DISTINCT index1)` показывает уникальные ID среди сохранённых строк; при заметном семплировании его нельзя трактовать как точное число всех сессий.
- Из-за согласия на аналитику цифры не равны полному числу посетителей. Отказы и пользователи, не сделавшие выбор, в этом наборе не учитываются.

## Доступ к SQL API

Cloudflare Workers Analytics Engine SQL API: `https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/analytics_engine/sql`.

Нужен Cloudflare API Token только с разрешением **Account → Account Analytics → Read**. Не передавайте токен в чат, GitHub, код сайта или публичные файлы. Если используете API напрямую, храните токен только у себя и отправляйте SQL POST-запросом с заголовком `Authorization: Bearer ...`.

Перед публикацией отчёта удаляйте/не копируйте `index1`: это технический идентификатор сессии, для анализа достаточно агрегированных результатов.
