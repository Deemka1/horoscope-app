# ASTRO — передача контекста между чатами

Последнее обновление: 2026-12-11  
Назначение: короткая точка входа для следующего чата. Перед работой обязательно сверить данные с GitHub.

## Состояние на момент создания

- Репозиторий: `Deemka1/horoscope-app`.
- Default branch: `main`.
- На момент фиксации main HEAD: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- Feature branch AI: `feat/independent-natal-engine`, HEAD `5da2bd3316ab875c887d03b245c4e35c63f389de`.
- Эта документационная ветка: `docs/astro-project-continuity`.
- В PR добавлены 6 файлов, 360 строк; последний commit на момент создания PR: `bf643deaa828de163bcc3b5a1a84cd035a4f1eb8`.
- PR документации: https://github.com/Deemka1/horoscope-app/pull/255 (открыт, не слит).
- AI-квота Cloudflare ранее была исчерпана; актуальное восстановление не проверено.
- Live AI, deploy и production publish не запускать без отдельного разрешения.

## Главный технический факт

В feature branch реализован публичный Qwen-генератор, который создаёт review-only кандидата. Проверенный frontend `app.js` по-прежнему читает общие прогнозы из `horoscope.json`; использование AI-кандидата в интерфейсе не подтверждено. Это не готовая production-интеграция.

## Следующая точка продолжения

1. Сначала открыть этот handoff и все документы рядом.
2. Проверить текущие HEAD веток, открытые PR и состояние CI.
3. Сверить feature branch с main; не предполагать, что они синхронизированы.
4. Продолжить только после фиксации фактического состояния.
5. Ближайшие технические приоритеты: защита AI-квоты и отсутствие дублей; безопасный review/archive/publish flow; затем интеграция одобренного дизайна без потери функций.
6. Не запускать live AI. Сначала допустимы только явно offline проверки.

## Правила обновления handoff

В конце каждой существенной сессии обновить этот файл:
- дата;
- ветка и HEAD;
- что именно прочитано/изменено;
- PR и commit SHA;
- какие тесты реально запущены и их результат;
- какие действия НЕ выполнялись (особенно live AI/deploy/publish);
- точная следующая задача и незакрытые вопросы.

Не писать «готово», если работа только предложена. Не заменять неизвестное догадкой.

## Стартовый запрос для нового чата

```text
Продолжаем проект ASTRO. Сначала прочитай docs/project/CHAT_HANDOFF.md, затем ASTRO_PASSPORT.md, CURRENT_STATE.md, DECISIONS.md и ROADMAP.md в репозитории Deemka1/horoscope-app. Проверь актуальные ветки, HEAD, открытые PR и состояние файлов через GitHub. Сверь документацию с кодом, перечисли расхождения и только после этого продолжай работу. Не запускай Workers AI, не расходуй квоту, не делай deploy, production write или публикацию без моего отдельного разрешения. Не спрашивай повторно то, что уже зафиксировано; в конце обнови CHAT_HANDOFF.md.
```


## Повторная проверка — 2026-12-11, 18:30 +03:00

- PR #255 всё ещё открыт; ветка `docs/astro-project-continuity`, HEAD уточнять по актуальному PR #255: ветка обновлялась после фиксации аудита. Документы ещё не находятся в `main`.
- `main` HEAD: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`; `feat/independent-natal-engine` HEAD: `5da2bd3316ab875c887d03b245c4e35c63f389de`.
- Главная ветка уже содержит более поздний интерфейс: `app.js` version `2026.12.06.1`; feature branch содержит `2026.11.30.30`. Не переносить feature branch целиком.
- Публичный Qwen candidate generator и маршрут `/forecast/public-ai-preview` есть только в feature branch. В `main` этого маршрута нет; текущий `app.js` использует статические прогнозы из `horoscope.json`.
- Критический риск: `.github/workflows/astro-ai-editorial-batch.yml` в `main` имеет триггер `push` для `main` и feature branch при изменении workflow или `ai-forecast.js`; workflow выполняет десять POST к `/forecast/ai` и не требует отдельного boolean-подтверждения. В feature branch он уже ограничен `workflow_dispatch` + `confirm_live_ai=true` и проверкой staging safety revision.
- Feature commit `5da2bd3` имеет два успешных offline workflow: Public Forecast Offline Validation и Public Horoscope Batch Offline Checks. Live AI не запускался.
- PR #255: Daily Forecast Shadow Review прошёл успешно, promotion job пропущен; Cloudflare check `Workers Builds: horoscope-api` завершился failure. Причина failure по доступным данным не установлена; не считать это следствием документации без логов Cloudflare.
- В `main` есть открытые PR #238 и #239 (draft) и #121; PR #121 описывает устаревшую навигацию и не должен сливаться без сверки с текущим интерфейсом.

## Следующая незавершённая задача

Первым делом устранить риск автоматического расхода Workers AI в workflow `astro-ai-editorial-batch.yml` в `main`: убрать push-trigger и сделать ручное подтверждение обязательным. Перед этим сверить текущий staging safety revision; не запускать workflow и не обращаться к Workers AI. Изменение workflow требует отдельного согласования владельца проекта. После защиты — продолжить аудит и проектирование защиты от повторных POST/лимита вызовов для публичного Qwen preview.

UI-редизайн больше не считать полностью незавершённым: main уже содержит новый интерфейс и обновлённую навигацию. Осталась проверка актуальных открытых PR и browser regression на реальном production-сценарии.

В этой проверочной сессии код, workflows, секреты и production не изменялись; live AI, deploy и publish не запускались.

## Дополнительная находка — revision mismatch в feature workflow

В `feat/independent-natal-engine` workflow `.github/workflows/astro-ai-editorial-batch.yml` ожидает от staging `/health` значение `2026-12-10-qwen-parser-quota-guard-v1`, тогда как `workers/astro-calc/src/ai-forecast.js` экспортирует `AI_GENERATOR_SAFETY_REVISION = 2026-12-11-public-forecast-one-sign-v1`. Фактический staging `/health` в этой сессии не вызывался; нельзя утверждать, какая версия реально развёрнута. Не запускать этот workflow, пока expected revision не будет согласован с кодом и фактическим staging.


## Актуальный handoff — 2026-12-11, после PR #256/#257

### Состояние
- `main` HEAD остаётся `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`; production и `main` не менялись.
- PR #256 (`chore/astro-ai-editorial-workflow-safety`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`) открыт, draft, base `main`. Меняет live-AI workflow gates и quota fallback; CI успешен.
- PR #257 (`feat/public-qwen-forecast-main-port`, HEAD `31f0b08049aa08cc320cda8ecebb4346b08d2562`) открыт, draft, base — ветка PR #256. Это stacked PR с публичным Qwen generator; CI успешен.
- Старую `feat/independent-natal-engine` целиком не объединять: она на 291 коммит позади `main`.

### Проверки PR #257
- Python: 12 тестов passed.
- Node Worker suite: 55 тестов passed.
- Worker bundle без deploy: passed.
- Staging/production smoke и ASTRO Production Smoke: passed (read-only проверки).
- Никаких AI запросов не было; Qwen quota не расходовалась; deploy, publish и изменение секретов не выполнялись.

### Реализация публичного генератора
- Endpoint `/forecast/public-ai-preview` ограничен явным `confirmLiveAI=true`, preview token и единственным кейсом `aries` + `this_week` + один item.
- Qwen `@cf/qwen/qwen3.8-27b` вызывается один раз, без retry/fallback.
- Ответ — только `needs_editorial_review`; публикация выключена. Ни `horoscope.json`, ни frontend не менялись.
- `tools/public_forecast_batch.py` готовит компактные факты и candidate offline; overwrite запрещён по умолчанию. Валидация требует русский текст и упоминание планеты из расчётов.
- `/health` read-only и показывает safety revision/flags; фактический staging revision нужно проверить отдельно перед live запуском.

### Следующий шаг
1. Проверить и объединить PR #256 вручную после решения владельца.
2. После этого проверить PR #257, retarget его на `main` (если GitHub не обновит base автоматически) и убедиться, что все checks зелёные.
3. Сверить staging `/health` без AI вызова.
4. Не делать live Qwen запрос, пока пользователь отдельно не подтвердит именно один тест Овен/неделя.
5. После получения кандидата — только редакционная проверка; backup/archive/rollback и публикация остаются отдельными задачами.

Не просить пользователя повторять архитектуру и решения из этого файла. Не утверждать, что Qwen реально сгенерировал текст: пока проверена только офлайн-обвязка и тестовые mocks.
