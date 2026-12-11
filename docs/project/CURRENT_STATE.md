# ASTRO — текущее техническое состояние

Дата фиксации: 2026-12-11  
Это срез GitHub, а не гарантия состояния Cloudflare или внешних аккаунтов.

## 1. Репозиторий и ветки

Репозиторий: `Deemka1/horoscope-app`.

На момент подготовки документа:
- default branch: `main`
- HEAD `main`: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd` (автоматическое обновление horoscope от 2026-12-11 13:43 UTC)
- рабочая ветка AI-эксперимента: `feat/independent-natal-engine`
- HEAD feature branch: `5da2bd3316ab875c887d03b245c4e35c63f389de` (проверка кандидата прогноза одного знака)
- документационная ветка: `docs/astro-project-continuity` (создана для этого набора документов).

Ветки не считать синхронизированными. Перед любой работой повторно проверить HEAD, PR и различия.

## 2. Основные компоненты

Подтверждено чтением файлов feature branch:
- `workers/astro-calc/src/index.js` — Worker API и маршруты.
- `workers/astro-calc/src/ai-forecast.js` — персональный AI-слой интерпретации транзитов.
- `workers/astro-calc/src/public-forecast-batch.js` — генерация общих прогнозов по знакам в виде кандидатов на редактуру.
- `workers/astro-calc/wrangler.toml` — конфигурация binding Workers AI.
- `tools/public_forecast_batch.py` — подготовка компактных фактов из `horoscope.json`.
- `tests/test_public_forecast_batch.py` и тесты Worker — проверки.
- `.github/workflows/astro-ai-public-weekly-pilot.yml` — ручной пилот Овен/неделя.
- `app.js`, `horoscope.json`, `monthly_forecasts.json` — фронтенд и данные прогнозов.

## 3. AI: что есть в feature branch

### Общие прогнозы
- Модель: `@cf/qwen/qwen3.8-27b`.
- Один последовательный вызов на каждый знак в переданном snapshot; без автоматических повторов и fallback.
- Пилот допускает один знак; workflow ограничен Овном и недельным периодом.
- Возвращается кандидат со статусом `needs_editorial_review`; публикация явно выключена.
- Проверяются обязательные поля, длина, русский текст, латинские символы и стоп-фразы.
- Вызов требует явного `confirmLiveAI=true`.

### Персональная AI-интерпретация
- Отдельный модуль `ai-forecast.js`.
- Выбирает до пяти событий с наивысшим `priorityScore`.
- В feature branch список моделей включает Qwen и две модели Llama; при обычных ошибках предусмотрен fallback. Ошибка исчерпания квоты прекращает fallback.
- Это отдельный от публичных прогнозов механизм.

### Binding и защита
- Worker использует Cloudflare Workers AI binding `env.AI`; в `wrangler.toml` указана секция `[ai]`.
- Preview endpoint защищён заголовком `X-Astro-AI-Preview` и секретом `AI_PREVIEW_TOKEN` на стороне Worker; workflow ожидает GitHub secret `ASTRO_AI_PREVIEW_TOKEN`.
- Наличие и актуальность секретов в аккаунтах не подтверждались этим аудитом.
- Токен защищает доступ к preview endpoint, но сам по себе не является лимитом расхода нейронов.
- В проверенном коде не найден глобальный серверный кэш ответов, persistent-счётчик вызовов, idempotency key или общая защита от повторных POST.

## 4. Существенный интеграционный разрыв

Проверенный `app.js` загружает общие прогнозы из `horoscope.json`. В нём не обнаружен вызов `/forecast/public-ai-preview` или использование кандидатов публичного AI-генератора.

Персональный фронтенд вызывает Worker для расчёта прогноза, но проверенный сценарий использует обычный расчётный маршрут, а не публичный Qwen-кандидат.

Следовательно, AI-кандидатный генератор в feature branch не означает, что приложение уже показывает эти тексты. Перед интеграцией нужен отдельный дизайн безопасного хранения, редакторского одобрения, архива и переключения источника данных.

## 5. Frontend / данные

В `app.js` feature branch:
- версия: `2026.11.30.30`;
- API: `https://astro-calc.fit-for.workers.dev`;
- сохранённые натальные карты хранятся локально через localStorage;
- предусмотрены экспорт и импорт JSON-резервной копии;
- история прогнозов связана с сохранёнными картами.

Это чтение исходника, не полный browser E2E аудит. Актуальность каждого пользовательского сценария в production нужно проверять отдельно.

В репозитории main уже есть обширные документы в `docs/`, включая:
- `PRODUCT_AUDIT_AND_ROADMAP.md`
- `FORECAST_ENGINE_ARCHITECTURE.md`
- `FORECAST_ARCHIVE.md`
- `INTERFACE_INTEGRATION_MAP.md`
- `FORECAST_EDITORIAL_REVIEW_GUIDE.md`
- редакционные аудиты и архивы прогнозов.

Их не заменять и не удалять. Документы `docs/project/` служат коротким навигационным слоем, а исходные документы сохраняют подробные спецификации.

## 6. CI / квоты — подтверждённая информация

- Workflow `astro-ai-public-weekly-pilot.yml` в feature branch запускается вручную (`workflow_dispatch`), требует подтверждения `confirm_live_ai`.
- В его скрипте предусмотрен ровно один POST, без повторов и fallback.
- В истории запусков ранее наблюдались ответы Cloudflare с ошибкой `4006`: дневная бесплатная квота 10 000 neurons исчерпана. Логи тех конкретных запусков сообщали об отказе запроса, а не об успешной генерации.
- Отдельный снимок Cloudflare dashboard показывал 12.94k neurons для Qwen 3.8 27B за последние 24 часа. Точная атрибуция этого суммарного расхода отдельным запускам не установлена.
- В workflow `astro-ai-editorial-batch.yml` ранее обнаруживались 10 сценариев; он использует персональный AI endpoint и потенциально мог создавать несколько запросов. Это возможный источник расхода, но не доказанная атрибуция.
- Офлайн-валидации и health checks запускались отдельно; health check `/health` сам по себе не является AI-вызовом.

## 7. Важные внешние статусы — не подтверждены

Не считать проверенными без отдельного входа/аудита:
- состояние Cloudflare Worker deployments и bindings на данный момент;
- остаток и время восстановления бесплатной квоты Workers AI;
- актуальность GitHub/Cloudflare secrets;
- активность или возможность восстановления Supabase-проекта;
- фактический production UI на устройствах;
- реальное состояние и доступность Figma-файла.

## 8. Последнее безопасное правило

До отдельного разрешения не запускать workflow, endpoint или тест, который может вызвать Workers AI. Не выполнять deploy, production write, публикацию прогнозов или изменение секретов.


## Повторная сверка с main — 2026-12-11 18:30 +03:00

### Актуальные HEAD
- `main`: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- `feat/independent-natal-engine`: `5da2bd3316ab875c887d03b245c4e35c63f389de`.
- `docs/astro-project-continuity`: PR #255 HEAD: сверять по актуальному состоянию PR (документы обновлялись в ходе аудита).

### Фактические расхождения main vs feature
- Frontend main `app.js` — `2026.12.06.1`; feature — `2026.11.30.30`. Main содержит более позднюю реализацию UI; feature не является безопасной базой для полного merge.
- Main `workers/astro-calc/src/index.js` импортирует только `interpretForecastWithAI` и имеет защищённый маршрут `/forecast/ai`; публичного маршрута `/forecast/public-ai-preview` нет.
- Feature branch добавляет `generatePublicForecastCandidate`, Qwen-модель `@cf/qwen/qwen3.8-27b` и маршрут `/forecast/public-ai-preview`, ограниченный подтверждённым пилотом Овна/недели.
- В обеих ветках `app.js` не интегрирует публичный AI candidate generator; общие прогнозы продолжают загружаться из `horoscope.json`.

### Риск workflow в main
- Main `.github/workflows/astro-ai-editorial-batch.yml` запускается по `push` в `main` и `feat/independent-natal-engine`, если меняется workflow или `workers/astro-calc/src/ai-forecast.js`.
- Job делает десять последовательных POST на staging `/forecast/ai`; отсутствует обязательный флаг подтверждения запуска. Это может расходовать Workers AI neurons автоматически при подходящем push.
- Feature branch уже содержит более безопасный вариант: только `workflow_dispatch`, обязательный `confirm_live_ai` (default false), проверка staging safety revision и общий concurrency lock. Однако это всё ещё тест персонального AI, а не публичного Qwen-конвейера.
- На feature HEAD подтверждены два успешных offline workflow. Никаких live AI запусков этой проверкой не выполнялось.

### PR/CI
- PR #255 открыт, шесть docs-файлов; документация не в main.
- На PR #255 Daily Forecast Shadow Review завершился success, promotion job skipped; Cloudflare Workers Builds check для `horoscope-api` завершился failure. Причина по доступным GitHub данным не установлена.
- Открытые PR: #238 (draft, forecast copy), #239 (draft, Telegram Mini App), #121 (устаревшее предложение навигации), #255 (документация). PR #121 описывает другую навигационную модель, чем актуальный main, и требует отдельной сверки.

### UI
Main уже содержит реализованный новый интерфейс: commit `7be79125` описан как launch-ready UI; commit `7d3b1832` опубликовал четырёхвкладочную навигацию. Поэтому прежний пункт roadmap «интегрировать одобренный дизайн» частично устарел: следующий UI-шаг — сверить открытые PR и провести актуальную регрессию, а не переносить preview-макет.

### Внешние статусы
Cloudflare account quota, secrets, deployments и точная причина failed Cloudflare build остаются непроверенными. Не запускать live AI, deploy или production publish без отдельного согласования.

### Дополнительная проверка safety revision — 2026-12-11

В feature branch workflow `astro-ai-editorial-batch.yml` ожидает `2026-12-10-qwen-parser-quota-guard-v1`, но модуль `ai-forecast.js` экспортирует `AI_GENERATOR_SAFETY_REVISION = 2026-12-11-public-forecast-one-sign-v1`. Реальный staging `/health` не проверялся, поэтому deployment revision неизвестна. Это может блокировать запуск editorial workflow до AI-запросов; не запускать workflow, пока ожидаемая revision не будет сверена с фактическим staging. У public weekly pilot workflow ожидаемая revision совпадает с константой в коде, но это само по себе не доказывает актуальность staging deployment.


## Сверка после PR #256 и переноса публичного Qwen — 2026-12-11

### Ветки и PR
- `main` остаётся без изменений: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- PR #256: `chore/astro-ai-editorial-workflow-safety` → `main`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`, открыт, draft. Убирает автоматические live-AI вызовы из push workflow, оставляет ручное подтверждение и добавляет остановку fallback при quota error `4006`.
- PR #257: `feat/public-qwen-forecast-main-port` → ветка PR #256, HEAD `edd457a42a299a9769c74b7f6401709d51072dcf`, открыт, draft. Это stacked PR, зависит от #256; переносит публичный Qwen candidate generator в актуальную линию без старого frontend.
- Ветка `feat/independent-natal-engine` отстаёт от `main` на 291 коммит и не должна сливаться целиком.

### Что теперь находится в PR #257
- Защищённый `/forecast/public-ai-preview`: только недельный Овен, один знак, preview token + `confirmLiveAI=true`.
- Ровно один вызов `@cf/qwen/qwen3.8-27b`, без retry/fallback; результат только `needs_editorial_review`.
- `/health` — read-only, не вызывает AI; отдаёт safety revision, quota-stop, Qwen parser и one-sign preview flags.
- Python-инструмент готовит компактный snapshot из существующего `horoscope.json`; не изменяет исходник и не перезаписывает старые `focus/do/avoid`.
- Валидация блокирует латиницу/чужие письменности и требует упоминания планеты из расчётных фактов.
- Публичные кандидаты пока не интегрированы в frontend и не публикуются.

### Проверки
- На текущем `horoscope.json` проверены все 12 знаков и периоды `today`, `this_week`, `this_month`, `this_year`: обязательные поля расчётных фактов присутствуют, даты каждого периода одинаковы у всех знаков.
- PR #257: Python suite — 13 тестов успешно; Worker Node suite — 57 тестов успешно; сборка Worker без deploy — success; staging и production smoke — success; ASTRO Production Smoke — success.
- Ни один live Qwen/Workers AI запрос не выполнялся. Квота не расходовалась. Smoke tests и health endpoint read-only; deploy/publish не запускались.
- Фактический staging safety revision всё ещё нужно отдельно подтвердить до любого live AI теста.

### Следующие шаги
1. Сначала рассмотреть и объединить PR #256 после проверки владельцем; PR #257 оставить stacked и не объединять раньше #256.
2. После merge проверить реальный staging `/health` без AI вызова и убедиться, что он сообщает точную revision и все защитные флаги.
3. Только после отдельного согласия пользователя выполнить один Qwen-запрос для Овна/недели.
4. Проверить текст редакционно; только затем проектировать архив/backup/rollback и интеграцию одобренных кандидатов в данные. До этого `horoscope.json` и production не менять.


## Актуализация после продолжения PR #257 — 2026-12-11 22:20 +03:00

Этот блок имеет приоритет над более ранними историческими snapshot-ами выше.

### Текущие ветки и PR
- `main` HEAD по последней проверке остаётся `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- PR #256: открыт, Draft, `chore/astro-ai-editorial-workflow-safety` → `main`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`.
- PR #257: открыт, Draft, `feat/public-qwen-forecast-main-port` → PR #256, актуальный HEAD `ceca3dbada4876559fb9cab9b14e54ef07243b3a`.
- PR #255: документация, открыт; ветка `docs/astro-project-continuity`, HEAD обновляется отдельными коммитами.

### Последние изменения PR #257
- Пилотный workflow теперь проверяет наличие `ASTRO_AI_PREVIEW_TOKEN` до создания lock.
- Перед Qwen POST workflow проверяет GitHub Actions artifacts по имени `astro-aries-weekly-pilot-once-v1`; если lock уже есть или GitHub API недоступен, workflow прекращается без AI вызова.
- Lock artifact сохраняется до POST на 90 дней; неуспешный/оборванный вызов также считается использованным. Для нового вызова требуется осознанное удаление lock artifact.
- После успешной проверки review-only candidate сохраняется отдельным Actions artifact на 90 дней. Репозиторий публичный, поэтому эти артефакты следует считать доступными читателям публичного репозитория; в них нельзя помещать секреты или пользовательские данные. Это черновик, не публикация прогноза.
- Добавлен Python static regression test, проверяющий порядок token precheck → lock check → lock upload → единственный POST → candidate artifact upload. Offline workflow теперь запускается при изменении pilot workflow.

### Подтверждённые проверки на HEAD ceca3db
- `Public Forecast Offline Validation` push run `48855464359`: success. 14 Python-тестов, включая новый тест one-shot guard/artifact, прошли; все 4 периода и Aries weekly snapshot подготовлены; Worker tests прошли; staging /health read-only подтвердил safety revision и флаги.
- PR validation run `48855473889`: success.
- `ASTRO Production Smoke` run `48855473815`: success.
- `Natal Worker Tests` run `48855473847`: все шаги тестов, bundle dry-run, staging и production smoke завершились success; итоговый job conclusion — completed/success.
- Live Qwen/Workers AI не вызывались; квота не расходовалась. Smoke tests не являются deploy.
 
### Границы защиты
- Lock защищает конкретный GitHub pilot workflow от повторного запуска в течение 90 дней при доступности GitHub artifacts API.
- Это не server-side idempotency Worker. Прямой POST к endpoint с действующим `AI_PREVIEW_TOKEN` всё ещё можно повторить вне workflow.
- В текущем `wrangler.toml` нет KV/Durable Objects binding. Не имитировать постоянную защиту через память Worker/Cache API. Полная серверная защита требует отдельно настроенного durable storage и атомарного захвата ключа.
- Live пилот, merge, production deploy и publish остаются запрещены без отдельного согласования владельца.


## Усиление астрологической привязки текста — 2026-12-11 22:45 +03:00

- Актуальный PR #257 HEAD после этого пакета: `00029bab4cc8fddbe415229f7f6742f01c45d650`.
- Ранее валидатор требовал только упоминание планеты из `sky_snapshot`. Это позволяло пройти формально, но не гарантировало, что текст описывает конкретный транзит. Исправлено.
- В `public-forecast-batch.js` и `tools/public_forecast_batch.py` теперь требуется привязка focus к конкретному событию: планета из названия аспекта + сам аспект, либо планета и знак перехода для ингрессии. Английские названия основных аспектов нормализуются к русским; склонённые формы русских названий планет поддерживаются.
- Промпт требует объяснить практическое следствие через смысл `interpretation`, а не просто упомянуть планету. Это формальная защита от самого очевидного generic copy, но она не доказывает полноценную семантическую точность: редакторская проверка остаётся обязательной.
- Добавлены отрицательные тесты на текст, где есть планета, но нет аспекта/транзитного события. Текущий CI на HEAD `00029bab...`: 15 Python tests success, 58 Worker Node tests success, Worker bundle dry-run success, staging smoke success, production smoke success, Public Forecast Offline Validation success, Natal Worker Tests success, ASTRO Production Smoke success.
- Live Qwen/Workers AI не запускались; квота не расходовалась.

### Исследование server-side lock без платной инфраструктуры
- Cloudflare Workers KV имеет free quotas, но его чтение/запись не является strongly consistent coordination primitive; для одновременного atomic check-and-set это не лучший вариант.
- SQLite-backed Durable Objects обеспечивают persistent, strongly consistent, transactional storage и single-threaded coordination. Cloudflare рекомендует SQLite для новых DO; создание нового namespace требует добавить class, binding и lifecycle declaration в Wrangler, а затем deploy для provision.
- По официальной документации Cloudflare Workers Free включает DO до 100,000 requests/day, 13,000 GB-s/day, SQLite storage 5 GB, 5 млн rows read/day и 100,000 rows written/day. При превышении free limits операции начинают возвращать ошибки; на Paid plan действуют отдельные ставки и минимальные платежи. Текущий тариф аккаунта ASTRO и фактический запас лимитов не проверены.
- Поэтому Durable Object — потенциально бесплатный и технически правильный путь для атомарного lock при Workers Free, но это новая Cloudflare инфраструктура и deployment migration. Код/конфигурацию не меняли и не разворачивали без отдельного согласования. KV не подменять под видом полноценного lock.


## Повторная проверка ASTRO Cloudflare и Durable Object lock — 2026-12-11

### Cloudflare runtime
- Workflow `Natal Worker Tests` run `48860219510` завершился success. Он выполнил unit tests, Wrangler deploy dry-run, staging smoke и production smoke.
- Staging smoke обращается к `astro-calc-staging.fit-for.workers.dev`; production smoke — к `astro-calc.fit-for.workers.dev`. Оба прошли.
- Production smoke подтвердил geocode, /calculate и /compatibility; это read-only проверка работающего сервиса. Она не устанавливает deployed commit и не доказывает, что head PR уже развёрнут.
- Отдельный Cloudflare Git integration bot status в PR #257: Worker `horoscope-api`, Failed / Not deployed. Это другой сервис; не использовать его для диагноза ASTRO `astro-calc`.
- Cloudflare Dashboard/API доступ в ходе этой проверки отсутствовал; настройки аккаунта/Workers не менялись.

### PR #258 — подготовка DO lock
- PR #258 Draft, base PR #257; head `eba56647e4927986b90df20b649dde669adb082a`.
- Изолированный класс `PublicForecastLock` в `workers/astro-calc/src/public-forecast-lock.js`; deterministic key builder; transaction-based consume; 201 first / 409 duplicate / 503 storage failure; нет TTL и release endpoint.
- Тесты: first acquire, duplicate, 20 concurrent requests, storage failure, invalid key, no release endpoint.
- CI run `48860219510` на коммите с кодом: 66/66 Worker tests passed, Wrangler bundle dry-run success, staging and production smoke success.
- Класс не экспортирован из `index.js`, binding и migration отсутствуют; никакой DO namespace не создан. Тесты mock storage не заменяют реальный Cloudflare runtime.
- Qwen/Workers AI не запускались, secrets/deploy/publish/merge не менялись.


### Последний CI на PR #258
- Run `48860558829` на коде с усиленной валидацией lock: 68/68 Worker tests passed; bundle dry-run, staging smoke и production smoke — success.
- Добавлены тесты для пунктуации/Unicode в periodRange и блокировки при существующей повреждённой записи.
- PR #258 HEAD после обновления ADR: `98702fecc49da833c151f121e0bb98faa42b2954`. Класс всё ещё изолирован, без Worker export/binding/migration.


## Проверенный аудит прогнозных данных — 2026-12-11

### Файлы и фактическое содержимое main

- horoscope.json (SHA 46ff5a5c2b6e54ed2a3779598774f6b184a094a0): 12 знаков × 7 периодов; обязательные поля focus/do/avoid заполнены для всех 84 записей. В проверенном снимке тексты today и this_week содержат конкретные транзитные связки, а тексты tomorrow, next_week, this_month, next_month, this_year в основном общие.
- generate.py (SHA 868d02c177438d8e9b60b878cb776942f94794a8): get_text_for_period() выбирает готовые тексты по календарной ротации (5 daily, 4 weekly, 4 monthly, 1 yearly template per sign). Функция не принимает транзитный snapshot. В конце скрипт напрямую открывает horoscope.json с режимом w; backup/atomic replacement в этой точке отсутствуют.
- Несоответствие объясняется двумя разными путями: ежедневный daily_update.yml запускает generate.py, но перед запуском сохраняет все focus/do/avoid в /tmp, а после генерации восстанавливает их через preserve_forecast_copy.py. Поэтому расчётные поля обновляются ежедневно, а редакционный текст не заменяется календарными шаблонами. Отдельно daily_forecast_auto_publish.yml создаёт транзитный preview и может вручную заменить 36 текстов только после подтверждения и редакторского approval.
- monthly_forecasts.json (SHA 07b52b861b527110fdb2c7eae9f6d2e91062e4b1): 144 помесячные записи (12 знаков × 12 месяцев, ключи 10…09), editorial_status: pilot; материалы содержат overview, beginning/middle/end, сферы и source_events. Сохранить без изменений.
- docs/FORECAST_ARCHIVE.md: есть append-only storage primitive и редакторский approval по SHA-256, но он не подключён к расписанию/frontend. Текущий archive schema покрывает day/week/month (36 записей), но не yearly.

### Технический риск и границы

- Прямой режим w в generate.py неатомарен сам по себе. Штатный daily_update.yml снижает риск для опубликованной версии: workflow выполняет генерацию в GitHub Actions checkout, восстанавливает текст и коммитит только после проверок. Временный backup editorial copy хранится в /tmp только на время workflow; постоянная датированная копия полного horoscope.json создаётся отдельным ручным promotion workflow.
- Календарная ротация не обеспечивает астрологическую причинность, даже если рядом сохранены рассчитанные транзиты.
- Автоматический запуск или ручной запуск генератора до выяснения workflow и backup/restore rehearsal запрещён.
- Никаких forecast JSON, workflow, secrets, Cloudflare Workers или Production данных в этой проверке не меняли; Qwen/live AI не запускался.


## Уточнение по реальным forecast workflows — 2026-12-11

- daily_update.yml запускает generate.py, но перед этим сохраняет все 252 focus/do/avoid поля в /tmp, а после генерации восстанавливает их через preserve_forecast_copy.py. Скрипт восстановления использует временный файл и os.replace. Затем выполняются тесты и только после них коммитится horoscope.json. Это штатная защита редакционного текста; постоянный backup полного JSON этим workflow не создаётся.
- tests/test_preserve_forecast_copy.py проверяет round-trip реального horoscope.json: все 252 текстовых поля сохраняются, а новые astro fields/meta остаются обновлёнными.
- daily_forecast_auto_publish.yml — отдельный ручной production promotion gate: обязательны workflow_dispatch и confirm_production_publish=true; требуется approval manifest, привязанный к SHA-256 preview; перед изменением сохраняется датированная полная копия horoscope.json в backups/ и создаётся idempotency marker. Промоутятся только 36 текстовых записей day/week/month; monthly_forecasts.json не изменяется.
- forecast_shadow_review.yml — read-only shadow pipeline, создаёт 36 прогнозов и редакторский пакет, approval остаётся pending, проверяет отсутствие diff в horoscope.json и monthly_forecasts.json.
- forecast_preview.py → forecast_event_adapter.py → forecast_composer.py — существующий deterministic pipeline, который связывает рассчитанные транзиты с интерпретациями домов и собирает прогнозы без AI; при отсутствии событий применяет reviewed fallback.
- forecast_archive_offsite_backup.yml отправляет только forecast_archive.json в Cloudflare R2, если настроены R2 secrets и файл архива существует. Он не подтверждает наличие offsite backup для двух production JSON.

Следующий технический приоритет — изучить реальные shadow review outputs/тесты composer и измерить долю transit_driven vs reviewed_fallback, повторы и качество copy. Не менять текущие workflow и данные без необходимости.


## Статус PR #259 — deterministic transit guidance (2026-12-11)

- Draft PR #259 (feat/transit-specific-forecast-guidance → main), не merged. Изменяет только composer/adapter/interpretations/tests/docs; не трогает JSON, workflows, frontend, Cloudflare или secrets.
- Preview на 2026-12-11: 36 transit_driven, 0 reviewed_fallback; 72 source event references (12 daily, 24 weekly, 36 monthly). По каждому периоду все 12 знаков имеют уникальные overview/recommendation/caution.
- Shadow cross-date regression: 7 дат × 36 forecasts = 252 записи; success. Review artifact имеет approval pending и не публикуется автоматически.
- Последний head c1c9b84ca7bcef4f58ffee06715c448592f5bf5e: Daily Forecast Auto Publish validation success (145 tests), Daily Forecast Shadow Review success, Frontend Checks success. Publish/deploy/promotion jobs skipped.
- При просмотре реального output выявлена и исправлена падежная ошибка fallback («Аспект квадрат между Меркурий и Марс»); теперь форма «Квадрат Меркурия и Марса». Recommendation/caution теперь aspect- и house-topic-specific, ограничения длины соблюдаются.
- Отдельный legacy One-time Approved Forecast Promotion run завершился startup_failure без jobs при PR opened; это не подтверждает сбой текущего promotion workflow, где publish/deploy были skipped. Требует отдельного анализа, если станет обязательным check.

Никакой публикации не было. Следующий шаг — редакторская оценка artifact, а не Qwen.


### Финальный статус текущего пакета PR #259 — 2026-12-11

- Актуальный head: a56302711712ddbf54ea2f26dde28b1c51200fbf; PR #259 открыт Draft, base main, не merged.
- В месячном focus теперь явно перечисляются дата + аспект/пара планет + основная тема дома (например: «11.12: трин Меркурия и Сатурна — темы путешествий и мировоззрения»). Это устраняет прежнюю проблему, когда monthly overview показывал только даты и сферы без планет/аспектов. Максимальная длина monthly focus в реальном preview — 173 символа при лимите 175.
- Последний реальный preview: 36/36 transit_driven, 0 fallback, 72 selected source event references. У всех 12 знаков уникальные focus/recommendation/caution отдельно для day/week/month; полных повторов нет.
- В preview artifact месячные summaries включают названия транзитов; все 36 прогнозов остаются review-only. Approval manifest pending; автоматическая публикация не выполняется.
- CI на head a563027: Daily Forecast Auto Publish validation success, 147 Python tests; publish/deploy skipped. Daily Forecast Shadow Review success, 7 cross-date checkpoints × 36 = 252 forecasts; approval pending. Frontend Checks success; promotion skipped.
- Artifact run 48865237779 / artifact 16564593024 доступен до 2026-12-25; он содержит forecast-preview.json, review markdown, candidate preview и два approval manifests со статусом pending.
- Никаких JSON, workflow, Cloudflare Workers, Production или secrets не меняли; Qwen не запускался. PR #259 остаётся Draft до редакторского разбора.


### Последняя CI-проверка и границы текущего текста — 2026-12-11

- После попытки добавить в короткий focus скобочные теги ролей планет часть интерпретаций превысила лимит 145 символов. Эти теги были полностью отменены; текущая версия оставляет названия планет + аспект + домовую тему, а recommendation/caution зависят от аспекта и house topics. Не считать, что краткие planet-role labels уже внедрены.
- Финальный текущий head PR #259: f448f6a9b12cb9a8e7054294d8906e56d000e21b. На нём Daily Forecast Auto Publish validation success (147 Python tests), Daily Forecast Shadow Review success (7 дат × 36 = 252), Frontend Checks success. Publish/deploy/promotion jobs skipped.
- PR #259 остаётся Draft, open, mergeable, не merged. Qwen не запускался; production promotion не выполнялась.
- Предыдущий preview artifact на a563 остаётся содержательно тем же, так как последние коммиты восстановили три файла к проверенному варианту a563. Для точного последнего head есть новый shadow run 48865975704; его review pack создан, approval остаётся pending.
- Первичный просмотр всех 36 текстов: focus указывает конкретные даты/аспекты/планеты и дома; actions/risks различаются по аспекту и темам домов; повторы отсутствуют; длина соблюдена. Это не заменяет окончательную editorial approval.


## Current verified status after offline composer work — 2026-12-11 20:42 UTC

This section supersedes earlier PR #259 head/status notes above.

- `main` HEAD remains `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- PR #259 remains Draft/open/unmerged, base `main`, latest HEAD `c30bcf994bfb9d77b0816ddbe6faa13313bdfca5`. It now also changes the offline `.github/workflows/forecast_shadow_review.yml` validation so generic copy candidates cannot overwrite transit-derived forecasts.
- The composer keeps source events chronological for the overview, but selects the highest-priority selected transit as the source for recommendation/caution and records its source ID. Stable tie-break: date, then source ID.
- Aspect guidance names both planetary roles, aspect and activated solar-house topics; day/week/month have separate text variants to avoid cross-period repetition.
- Source-event metadata includes available planet/aspect/transition fields and house number/topic mapping. The review report displays this trace and identifies the guidance source.
- Copy overrides are fallback-only. The 21 generic candidate fields remain unapproved and are not applied to transit-driven forecasts.
- Latest preview: 36/36 transit-driven, 0 fallback, 72 source events; every event has house traceability and every forecast has exactly one guidance source. No duplicate overview/recommendation/caution strings across the 36 records. Candidate preview equals base preview because all 21 generic override fields were blocked from replacing transit-driven text.
- Both approval manifests remain pending with zero approved entries.
- Latest CI: Daily Forecast Auto Publish run `48871243278` success (150 tests); Frontend Checks run `48871243197` success; Daily Forecast Shadow Review run `48871243237` success, including cross-date regression. Deploy/publish/promotion jobs skipped.
- Artifact `16567937867` from run `48871243237` is available until 2026-12-25.
- No Qwen/Workers AI request, production JSON write, publish, deploy, Cloudflare change or secret change was performed. Main and production data remain untouched.
- Next: manual editorial review of all 36 forecasts. CI and shadow validation do not equal editorial approval; do not mark manifests approved or publish.
