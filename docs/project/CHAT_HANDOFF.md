# ASTRO — передача контекста между чатами

Последнее обновление: 2026-12-11  
Назначение: короткая точка входа для следующего чата. Перед работой обязательно сверить данные с GitHub.

## Состояние на момент создания

- Репозиторий: `Deemka1/horoscope-app`.
- Default branch: `main`.
- На момент фиксации main HEAD: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- Feature branch AI: `feat/independent-natal-engine`, HEAD `5da2bd3316ab875c887d03b245c4e35c63f389de`.
- Эта документационная ветка: `docs/astro-project-continuity`.
- В PR добавлены 6 файлов; PR документации #255 открыт, не слит.
- AI-квота Cloudflare ранее была исчерпана; актуальное восстановление не проверено.
- Live AI, deploy и production publish не запускать без отдельного разрешения.

## Главный технический факт

В старой feature branch реализован публичный Qwen-генератор, который создаёт review-only кандидата. Проверенный frontend `app.js` по-прежнему читает общие прогнозы из `horoscope.json`; использование AI-кандидата в интерфейсе не подтверждено. Это не готовая production-интеграция.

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

- PR #255 всё ещё открыт; ветка `docs/astro-project-continuity`. Документы ещё не находятся в `main`.
- `main` HEAD: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`; `feat/independent-natal-engine` HEAD: `5da2bd3316ab875c887d03b245c4e35c63f389de`.
- Главная ветка уже содержит более поздний интерфейс; не переносить feature branch целиком.
- Публичный Qwen candidate generator и маршрут `/forecast/public-ai-preview` есть только в feature branch. В `main` этого маршрута нет; текущий `app.js` использует статические прогнозы из `horoscope.json`.
- Критический риск: `.github/workflows/astro-ai-editorial-batch.yml` в `main` имеет push-trigger и выполняет десять POST к `/forecast/ai` без отдельного boolean-подтверждения.
- PR #255: Daily Forecast Shadow Review прошёл успешно, promotion job пропущен; Cloudflare check завершился failure. Причина failure не установлена.
- В этой проверочной сессии код, workflows, секреты и production не изменялись; live AI, deploy и publish не запускались.

## Следующая незавершённая задача

Первым делом устранить риск автоматического расхода Workers AI в workflow `astro-ai-editorial-batch.yml` в `main`: убрать push-trigger и сделать ручное подтверждение обязательным. Перед этим сверить текущий staging safety revision; не запускать workflow и не обращаться к Workers AI. Изменение workflow требует отдельного согласования владельца проекта. После защиты — продолжить аудит и проектирование защиты от повторных POST/лимита вызовов для публичного Qwen preview.

UI-редизайн больше не считать полностью незавершённым: main уже содержит новый интерфейс и обновлённую навигацию. Осталась проверка актуальных открытых PR и browser regression на реальном production-сценарии.

## Дополнительная находка — revision mismatch в feature workflow

В `feat/independent-natal-engine` workflow `.github/workflows/astro-ai-editorial-batch.yml` ожидает от staging `2026-12-10-qwen-parser-quota-guard-v1`, тогда как код экспортирует `2026-12-11-public-forecast-one-sign-v1`. Фактический staging `/health` не вызывался; нельзя утверждать, какая версия реально развёрнута.

## Актуальный handoff — 2026-12-11, после PR #256/#257

### Состояние на момент предыдущей проверки
- `main` HEAD: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- PR #256 (`chore/astro-ai-editorial-workflow-safety`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`) открыт, draft, base `main`.
- PR #257 (`feat/public-qwen-forecast-main-port`, HEAD `edd457a42a299a9769c74b7f6401709d51072dcf`) открыт, draft, base — ветка PR #256.
- Старая `feat/independent-natal-engine` не должна объединяться целиком: сравнение показывает 153 коммита ahead и 291 behind относительно main.
- PR #255 с шестью continuity-документами открыт, base `main`; HEAD документационной ветки на момент проверки `eaab96edce91d0e1a297a618077a1e80c52cc018`. Следовательно, `docs/project/CHAT_HANDOFF.md` отсутствует в `main`; его нужно читать из `docs/astro-project-continuity` до merge PR #255.

### Повторная сверка кода и PR

- В `main` всё ещё находится небезопасный старый вариант `.github/workflows/astro-ai-editorial-batch.yml`: push на `main` запускает live batch без ручного подтверждения. Это подтверждено чтением файла в `main`.
- PR #256 меняет этот workflow: push/PR выполняют offline guard; live batch доступен только через `workflow_dispatch` с обязательным `confirm_live_ai=true` (default false). Добавлены общая concurrency-группа и quota-stop, прекращающий fallback при Cloudflare quota error 4006. PR остаётся draft и не слит.
- Сравнение PR #256 с main: 13 коммитов впереди, 0 позади; изменены три workflow, `ai-forecast.js` и его тесты.
- PR #257 основан на PR #256, не на main напрямую: 17 коммитов поверх ветки #256, 0 позади. Переносит только публичный batch generator/endpoint и тесты, не старый frontend.
- Публичный endpoint ограничен токеном, `confirmLiveAI=true`, одним item для `aries` и `this_week`; один вызов Qwen `@cf/qwen/qwen3.8-27b`, без retry/fallback. Результат только `needs_editorial_review`, публикация выключена.
- Python offline preparation и тесты добавлены. Валидация требует русские символы и упоминание планеты из входных фактов.
- Frontend и `horoscope.json` этим PR не меняются; AI-кандидаты не подключены к UI и не публикуются.

### Проверки, фактически найденные в GitHub

- Для HEAD PR #256: GitHub Actions `Astro AI Editorial Batch`, `Natal Worker Tests`, `Daily Forecast Auto Publish`, `Daily Forecast Shadow Review` завершились success. По описанию PR live AI batch был пропущен; Workers AI не вызывался.
- Для HEAD PR #257: `Public Forecast Offline Validation`, `Natal Worker Tests`, `ASTRO Production Smoke` завершились success. Ранее зафиксированные 13 Python и 57 Node tests относятся к CI описанию PR.
- Отдельно Cloudflare bot оставил комментарий на PR #257: Worker `horoscope-api` build **Failed**, deployment **Not deployed**, commit `edd457a`. Это отдельный статус от успешных GitHub Actions; причина Cloudflare failure по доступным данным не установлена и требует логов Cloudflare.
- У PR #256 и #257 нет GitHub review submissions и inline review threads.
- Combined commit status API вернул пустой список статусов для проверенных SHA; источником результатов GitHub Actions являются workflow runs выше.

### Ограничения этой проверки

- Не вызывался staging `/health`; фактическая staging safety revision и состояние AI binding/token не подтверждены.
- Не проверялась актуальная Cloudflare AI quota; считать её восстановленной нельзя.
- Не выполнялись Workers AI/Qwen запросы, deploy, publish, production writes, изменение secrets или слияние PR.
- Не установлена причина Cloudflare build failure для PR #257.

### Точная следующая задача

1. Не сливать PR #256/#257 без явного согласования, поскольку merge меняет main и может запустить Cloudflare production pipeline; это ограничено журналом решений.
2. Получить/проверить Cloudflare build log для failed build PR #257 и определить причину. GitHub Actions success не отменяет этот failed check.
3. После решения причины отдельно согласовать merge PR #256, затем проверить/rebase/retarget PR #257 на актуальный main и повторно пройти checks.
4. Только после merge и отдельного read-only проверки staging `/health` можно запрашивать у владельца явное подтверждение ровно одного live теста Овен/неделя. Сам тест не запускать без такого подтверждения.
5. После успешного live candidate — редакционная оценка. Затем отдельно проектировать review/archive/backup/rollback flow; не менять `horoscope.json` и не публиковать автоматически.

В этой повторной проверке код продукта, workflows, secrets и production не менялись. Изменение этой записи — только документация в ветке PR #255.


## Дополнительная пакетная проверка — Cloudflare build PR #257

- Повторно прочитан комментарий Cloudflare bot к PR #257. Build ID: `e41a6467-f90a-4eef-8c49-609456c23e76`; commit: `edd457a42a299a9769c74b7f6401709d51072dcf`; статус Failed; deployment Not deployed.
- Прямая ссылка на журнал Cloudflare build: https://dash.cloudflare.com/?to=/078a1637ff001b38fa04b857fc90d058/workers/services/view/horoscope-api/production/builds/e41a6467-f90a-4eef-8c49-609456c23e76 . Ссылка ведёт в приватную панель Cloudflare. Подключённые GitHub-инструменты не предоставляют содержимое Cloudflare build logs; web-доступ также не может открыть приватный журнал. Поэтому конкретную ошибку сборки нельзя достоверно назвать по одному статусу.
- Ветка PR #257 изменяет восемь файлов: добавляет публичный batch generator, Python preparer, offline tests/workflow; модифицирует `ai-forecast.js`, `index.js` и их тесты. `wrangler.toml` и `package.json` в diff PR #257 не меняются.
- Код endpoint просмотрен: требует секрет `AI_PREVIEW_TOKEN`, заголовок `X-Astro-AI-Preview`, `confirmLiveAI=true`, строго один знак `aries` и период `this_week`; результат review-only. Отдельно проверено, что `GET /health` только возвращает safety flags и не вызывает Workers AI.
- Это статический просмотр исходников, не локальная сборка и не smoke. Он не объясняет Cloudflare build failure.
- PR #257 по-прежнему открыт Draft, base PR #256; PR #256 открыт Draft, base main. Свежие GitHub Actions для PR #257 (run IDs `48819916982`, `48819914804`, `48819914715`) все completed/success. Успех этих проверок не снимает отдельный Failed статус Cloudflare.
- Никаких изменений runtime-кода, workflow, secrets или production не делалось; live AI, deploy и publish не запускались.
- Следующий блокер: открыть приватный Cloudflare build log по ссылке выше и получить текст ошибки. До этого не делать догадочных исправлений и не сливать PR. После появления лога продолжить исправление пакетом и повторной проверкой.


## Исправление Cloudflare preview build — 2026-12-11

- Владелец проекта передал полный лог сборки PR #257. Python-зависимости установились успешно; падение происходило на `npx wrangler preview` с точной ошибкой: Wrangler configuration missing a `previews` block.
- Причина локализована в `workers/astro-calc/wrangler.toml`: отсутствовала секция preview-конфигурации. Это не ошибка Qwen, AI quota, Python-зависимостей или астрологического расчётного кода.
- В ветку `feat/public-qwen-forecast-main-port` добавлена пустая TOML-секция `[previews]`, которую прямо требует сообщение Wrangler. Коммит: `5064bb2f46383ac477b70b5d5b52540796cf8b53`.
- Синтаксис TOML проверен локально стандартным Python `tomllib`; парсинг успешен, секция `previews` прочитана как пустой объект.
- Изменение находится только в PR #257 (ветка по-прежнему base PR #256, сам PR остаётся Draft). `main` не менялся, PR не сливался.
- После коммита повторные GitHub Actions ещё не появились в ответе API; новый Cloudflare build comment также пока не поступил. Поэтому исправление пока считается внесённым, но НЕ подтверждённым реальной Cloudflare сборкой.
- Никаких Workers AI/Qwen вызовов, квоту не расходовали; production deploy, публикацию, merge и изменение secrets не выполняли. Изменение предназначено для PR preview; фактическое состояние preview deployment ещё не подтверждено.
- Следующий шаг пакетный: дождаться Cloudflare build и GitHub Actions для SHA `5064bb2`; проверить, что прежняя ошибка исчезла и preview проходит. Если возникнет новая ошибка — читать её и устранять отдельно. После успешной проверки перейти к проверке целостности PR #256/#257 и только затем обсуждать merge/один live AI pilot.


### Статус повторной проверки после фикса — 2026-12-11 17:25 UTC

- PR #257 HEAD теперь `5064bb2f46383ac477b70b5d5b52540796cf8b53`.
- Cloudflare создал новый preview build `03fbdaac-f3aa-4248-87d0-61bd782fb0e4` для этого SHA; на момент последней проверки он всё ещё Building, deployment ещё не выполнен. Это именно PR preview, не production.
- GitHub Actions: `Public Forecast Offline Validation` — success; `ASTRO Production Smoke` — success; `Natal Worker Tests` — in progress. Итоговый зелёный статус пока не подтверждён.
- Следующая сессия должна сначала перепроверить результат Cloudflare build и незавершённого Node test run; не повторять правку `[previews]`, если конфигурация не изменилась.


## Уточнение по Kerykeion и Astronomy Engine — 2026-12-11

- Нельзя говорить, что Kerykeion удалён из ASTRO целиком. В `workers/astro-calc/src/index.js` натальный Worker использует `astronomy-engine` (`Astronomy.Body`, `Rotation_ECT_EQD`); `workers/astro-calc/package.json` фиксирует `astronomy-engine@2.1.19`, `tz-lookup` и Temporal polyfill. Это независимый натальный расчётный движок, запущенный отдельной линией `feat: launch independent natal chart engine` (commit `9e4776a`).
- При этом основной Python-конвейер общих прогнозов всё ещё использует Kerykeion: `generate.py` и `astro_engine.py` импортируют `AstrologicalSubjectFactory`; `requirements.txt` фиксирует `kerykeion==5.12.10`. Он задействован для расчёта транзитов/эфемеридных снимков в Python генераторе и не является зависимостью JS Worker.
- Следовательно, установка Kerykeion в Cloudflare build логе вызвана обнаружением корневого `requirements.txt`; сама по себе она не означает, что натальный Worker использует Kerykeion. Удалять эту зависимость без отдельной миграции Python forecast/transit pipeline нельзя.
- Документ `docs/FORECAST_ENGINE_ARCHITECTURE.md` описывает именно существующий forecast/transit pipeline и сохраняет Kerykeion; его не следует читать как спецификацию независимого натального Worker. В документации стоит явно описать разделение двух расчётных контуров при следующем согласованном обновлении.
- Никакие файлы runtime и зависимости в этом уточнении не менялись.


## Критическое уточнение по Cloudflare Worker names — 2026-12-11 18:15 UTC

- Для ASTRO правильный Production Worker — `astro-calc`, URL `https://astro-calc.fit-for.workers.dev`.
- Staging Worker — `astro-calc-staging`, URL `https://astro-calc-staging.fit-for.workers.dev`.
- В `workers/astro-calc/wrangler.toml` базовое имя — `astro-calc-staging`, а `[env.production]` задаёт имя Production Worker `astro-calc`.
- `horoscope-api` — старый/ошибочный Cloudflare service, который не является ASTRO Production или Staging. Cloudflare bot comment на PR #257 показывает именно `horoscope-api`; его Failed build нельзя считать доказательством отказа `astro-calc`. Не открывать и не менять настройки `horoscope-api` при работе над ASTRO.
- Для `astro-calc` и `astro-calc-staging` любые настройки, health checks и deployments проверять отдельно, используя точное имя Worker. Production deploy не выполнять без отдельного согласования.

## Исправление workflow checkout — 2026-12-11 18:14 UTC

- В PR #257 обнаружено, что ручной one-sign Qwen pilot workflow явно делал checkout старой ветки `feat/independent-natal-engine`, хотя сам workflow теперь находится в актуальной ветке `feat/public-qwen-forecast-main-port`.
- Исправлено: workflow использует branch, выбранную при запуске `workflow_dispatch`, без принудительного checkout старой feature branch.
- Коммит: `fb5e0643fd03866ecb5bf1af6b4ba11706fd377a` в `feat/public-qwen-forecast-main-port`; PR #257 остаётся Draft и основан на PR #256.
- После коммита запущен offline workflow `Public Forecast Offline Validation` run #34, ID `48845104702`; при последней проверке он ещё выполнялся. Результат нужно перепроверить.
- Это изменение workflow не запускает live AI: pilot требует ручного `workflow_dispatch` и явного `confirm_live_ai=true`; текущая проверка была только offline.
- Не выполнялись Qwen/Workers AI вызовы, deploy, publish, merge или изменения secrets.


## Проверка актуального staging safety revision и production smoke — 2026-12-11 18:16 UTC

- В PR #257 в `.github/workflows/public-forecast-offline-validation.yml` добавлен read-only GET к `https://astro-calc-staging.fit-for.workers.dev/health`. Проверка не отправляет POST, не использует token и не вызывает Workers AI.
- Staging вернул HTTP 200 и точные флаги: `safetyRevision=2026-12-11-public-forecast-one-sign-v1`, `quotaExhaustionStopsFallback=true`, `qwenOpenAiChoicesParser=true`, `publicForecastOneSignPreview=true`. Лог: GitHub Actions run `48845340874`, job `150196063028`, step `Verify deployed staging safety revision (read-only; no AI request)` — success.
- Для SHA `014d043120fd124903b8fa4f72255a6d10c6c480` завершились success: `Public Forecast Offline Validation` (включая Python snapshots/tests, Worker tests и staging health), `Natal Worker Tests` (включая Worker tests, bundle dry-run, staging natal smoke и production natal smoke), `ASTRO Production Smoke` (production geocode, calculate и compatibility). Это подтверждает доступность обоих правильных Worker URLs на проверенных сценариях.
- Production smoke выполняет расчётные GET/POST запросы к `astro-calc`, но не вызывает Workers AI и не меняет прогнозы/секреты.
- PR #257 остаётся Draft, base PR #256; PR #256 остаётся Draft, base main. Никаких merge/deploy/publish/secret changes не было.
- Live Qwen не запускался; дневная квота не расходовалась. Следующий безопасный шаг — только после отдельного явного разрешения на расход квоты запустить ручной workflow `Astro AI Public Weekly Pilot — Aries (one Qwen call)` с `confirm_live_ai=true`. В этом окружении доступно чтение GitHub Actions, но нет инструмента запуска workflow_dispatch; не обходить это автоматическим push-триггером.


## Аудит продолжения PR #257 — 2026-12-11 21:30 +03:00

### Актуальное состояние GitHub (повторно проверено)
- Default branch: `main`, HEAD подтверждён через Git refs: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`.
- PR #255: открыт, не слит, base `main`, head `docs/astro-project-continuity`, HEAD `9d7c004f6d479c0326bb4282253ae6ff6c7e4cac`.
- PR #256: открыт, Draft, base `main`, head `chore/astro-ai-editorial-workflow-safety`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`.
- PR #257: открыт, Draft, base — PR #256, head `feat/public-qwen-forecast-main-port`, HEAD `014d043120fd124903b8fa4f72255a6d10c6c480`.
- Последние Actions для HEAD PR #257: `Public Forecast Offline Validation`, `Natal Worker Tests`, `ASTRO Production Smoke` — completed/success. Для HEAD PR #256: `Astro AI Editorial Batch`, `Natal Worker Tests`, `Daily Forecast Auto Publish`, `Daily Forecast Shadow Review` — completed/success.
- Offline Validation run `48845351491`, job `150196093159`: 13 Python-тестов прошли; подготовка snapshots всех 4 периодов и одного weekly Aries прошла; Worker Node tests прошли; staging GET /health вернул HTTP 200 и точные флаги `2026-12-11-public-forecast-one-sign-v1`, `quotaExhaustionStopsFallback=true`, `qwenOpenAiChoicesParser=true`, `publicForecastOneSignPreview=true`.
- Натальный и production smoke относятся к расчётным endpoint-ам правильного Worker `astro-calc`; они не запускают Workers AI и не публикуют прогнозы.

### Фактический аудит пилотного workflow и endpoint
- `.github/workflows/astro-ai-public-weekly-pilot.yml` в PR #257 запускается только через `workflow_dispatch`; boolean `confirm_live_ai` обязателен и по умолчанию false. Checkout использует выбранную при запуске ветку, а не старую `feat/independent-natal-engine`.
- Workflow готовит один snapshot Овна/недели из `origin/main:horoscope.json`, проверяет staging /health и секрет до запроса, затем отправляет один POST. В workflow нет цикла повторов или второго AI вызова; response проверяется как Aries/this_week, `needs_editorial_review`, publication approved/published=false.
- Endpoint в `workers/astro-calc/src/index.js` требует `AI_PREVIEW_TOKEN`, заголовок `X-Astro-AI-Preview`, `confirmLiveAI=true`, ровно один Aries и `this_week`. Он возвращает candidate и не пишет в `horoscope.json`/архив/production.
- `generatePublicForecastCandidate()` использует только `@cf/qwen/qwen3.8-27b`, делает последовательный вызов без retry/fallback, проверяет русский текст, длину и связь с планетой из snapshot; при ошибке пакет не возвращается как кандидат.
- Важно: результат пилота сейчас выводится в GitHub Actions log, но отдельным файлом/artifact или записью в редакционный архив workflow его не сохраняет. Это не публикация, но постоянный удобный draft-артефакт пока не реализован.
- Важно: token + ручное подтверждение ограничивают доступ/намерение, но endpoint не имеет серверного idempotency key или долговременного лимита повторных POST. Concurrency в GitHub workflow сериализует запуски, но не запрещает повторный ручной запуск. Это остаётся safety gap из ROADMAP; не выполнять live-пилот, пока владелец не решит, достаточно ли текущего ограничения или нужен согласованный механизм защиты без новой инфраструктуры.
- `public-forecast-batch.js` внутри поддерживает пакет до 12 знаков, но публичный route дополнительно ограничивает его одним Aries/неделей. Это ожидаемое разделение, не дефект.

### Расхождения документов и текущего кода
- `CURRENT_STATE.md` и исторические блоки `ROADMAP.md` содержат устаревшие HEAD PR #257 (`edd457a...`) и старой feature branch как основную рабочую линию. Текущий источник — GitHub PR metadata и этот handoff: PR #257 HEAD `014d043...`; старую ветку целиком не использовать.
- В ранних блоках документов встречается формулировка, что staging /health ещё не проверялся. Поздняя запись handoff от 18:16 и Actions run `48845351491` подтверждают read-only проверку staging на точной safety revision. Внешняя квота и действительность секретов при этом не проверены.
- Main по-прежнему содержит старый `.github/workflows/astro-ai-editorial-batch.yml` с push-trigger на `main` и десятью POST к старому персональному endpoint `/forecast/ai`. Защита находится в PR #256, который не слит. Не инициировать push в main и не запускать этот workflow.
- Cloudflare bot comment на PR #257 по-прежнему относится к `horoscope-api`, не к ASTRO Worker `astro-calc`/ `astro-calc-staging`; это не считать блокирующей ошибкой ASTRO.
- PR #257 не меняет frontend и `horoscope.json`; публичный Qwen candidate не подключён к интерфейсу. Это соответствует текущей изолированной стадии, а не расхождение.

### Что не выполнялось в этой сессии
- Workers AI/Qwen не вызывались; квота не расходовалась.
- Не выполнялись merge, deploy, publish, production writes, изменение secrets или runtime-кода.
- Не проверялись Cloudflare quota и секреты аккаунта; успешный /health не подтверждает их наличие/остаток.

### Следующая безопасная задача
- До live-теста закрыть/согласовать server-side защиту от повторного POST и способ сохранения review-only кандидата как отдельного артефакта. Не добавлять новую БД/облачный сервис без отдельного решения.
- PR #256/#257 остаются Draft и не объединяются автоматически. Live Qwen pilot требует отдельного явного разрешения владельца; текущий запрос такого разрешения не содержит.


## Пакетное усиление пилотного workflow — 2026-12-11 22:05 +03:00

- В PR #257 обновлён только `.github/workflows/astro-ai-public-weekly-pilot.yml`; runtime Worker, `horoscope.json`, secrets и production не менялись.
- Новая последовательность перед единственным Qwen POST:
  1. Проверить наличие `ASTRO_AI_PREVIEW_TOKEN` (не менее 24 символов); если нет — остановиться до создания блокировки.
  2. Запросить GitHub Actions artifacts по точному имени `astro-aries-weekly-pilot-once-v1`; если API недоступен или артефакт уже существует и не истёк — fail closed, Qwen не вызывается.
  3. Сохранить блокировочный артефакт ДО POST на 90 дней. Даже если запрос завершится ошибкой/тайм-аутом, этот пилот считается использованным. Для нового расхода квоты потребуется осознанно удалить lock artifact и отдельно разрешить новый тест.
  4. После успешной проверки кандидата записать JSON в `/tmp/aries-weekly-review-candidate.json` и сохранить отдельным GitHub Actions artifact `astro-aries-weekly-review-<run_id>` на 90 дней. Артефакт содержит только review-only candidate, не публикуется и не меняет `horoscope.json`.
- Workflow permissions расширены до `actions: read` для проверки блокировочного артефакта. Upload artifact использует штатный runtime token Actions.
- Коммиты в PR #257: `9e8fd61f7f3562f01cedd52c63ec2cd9e785ddbb` (сохранение кандидата), `bde13951c042ae53df12060e01b87ea3eb46fa41` (one-shot lock), `5156dbcea7adecd19e907213a820507a07863278` (проверка токена до lock), `260ab85fa27955ef705d103d1cf86ac25b11f5d7` (исправление GitHub expressions).
- Повторным чтением GitHub подтверждено: GitHub expressions не экранированы; secret precheck находится до lock; lock и candidate artifacts имеют срок хранения 90 дней; candidate JSON пишется до upload; lock проверяется до POST.
- Важно: это защита на уровне конкретного GitHub pilot workflow, не глобальная серверная идемпотентность Worker. Прямой POST к защищённому endpoint с действующим `AI_PREVIEW_TOKEN` всё ещё можно повторить вне workflow. Для абсолютной server-side блокировки нужна доступная durable storage/atomic primitive (например, Cloudflare Durable Object или KV с корректной атомарной схемой); ни одной такой binding/namespace в текущем `wrangler.toml` нет. Не имитировать durable lock через память Worker или Cache API.
- GitHub Actions не запускает этот workflow при push, поскольку он намеренно `workflow_dispatch`-only. На HEAD `260ab85fa27955ef705d103d1cf86ac25b11f5d7` нет автоматического run этого pilot workflow; workflow_dispatch не запускался.
- Никаких Qwen/Workers AI запросов не было; квота не расходовалась. Live пилот не запускать без отдельного разрешения.


## Итог пакета one-shot lock + review artifact + CI — 2026-12-11 22:30 +03:00

- PR #257 HEAD: `ceca3dbada4876559fb9cab9b14e54ef07243b3a`, открыт Draft, base PR #256. Последний файл workflow проверен повторным чтением: GitHub expressions корректны; token check идёт до lock; lock check и upload идут до единственного POST; candidate artifact — после успешной валидации.
- Важно о видимости: GitHub API подтвердил `repository.private=false`. Поэтому Actions artifacts не считать приватными: доступ к артефактам может иметь любой читатель публичного репозитория. Содержимое — только общий текст прогноза/служебный lock, никаких секретов или персональных данных. Workflow-комментарий исправлен.
- В `tests/test_public_forecast_batch.py` добавлен static regression test на последовательность защитных шагов. Offline workflow теперь триггерится также при изменении `astro-ai-public-weekly-pilot.yml`.
- На SHA `ceca3db...` все три PR checks завершены success:
  - Public Forecast Offline Validation push run `48855464359`: 14 Python tests success, snapshot preparation всех четырёх периодов и Aries weekly success, Worker tests success, staging GET /health success.
  - Public Forecast Offline Validation PR run `48855473889`: success.
  - Natal Worker Tests run `48855473847`: success, включая unit tests, bundle dry-run, staging и production smoke.
  - ASTRO Production Smoke run `48855473815`: success.
- Production smoke и staging health не вызывают Qwen и не публикуют прогнозы.
- Документы `CURRENT_STATE.md` и `ROADMAP.md` дополнены текущим срезом; handoff обновлён этим блоком.
- PR #255 остаётся открытым, его head после документальных обновлений проверить по GitHub metadata. PR #256 и #257 не объединены.
- Никаких live AI вызовов, расхода квоты, merge, production deploy, publish или изменений Cloudflare secrets не было.


## Пакет усиления транзитной причинности — 2026-12-11 22:50 +03:00

- PR #257 HEAD: `00029bab4cc8fddbe415229f7f6742f01c45d650`, открыт Draft, base PR #256.
- Проблема: старый validator принимал текст, если в focus встречалось только название любой планеты из `sky_snapshot`. Это не гарантировало описание конкретного транзита и оставляло путь для generic advice.
- Изменено:
  - `workers/astro-calc/src/public-forecast-batch.js`: focus должен называть планету конкретного `key_aspects` и сам аспект; для `key_event` — планету и аспект либо планету и знак перехода. Добавлены русские stems для склонённых названий планет и нормализация английских названий аспектов.
  - Промпт требует объяснить практическое следствие через смысл `interpretation`.
  - `tools/public_forecast_batch.py`: тот же принцип в offline candidate validator.
  - JS и Python тесты: добавлены отрицательные кейсы «планета упомянута, но аспект/транзит не назван».
- На HEAD `00029bab...` все три PR checks завершились success:
  - Public Forecast Offline Validation run `48856060832`: success; 15 Python tests; 58 Worker Node tests; все snapshot checks и staging health success.
  - Natal Worker Tests run `48856060765`: success, включая bundle dry-run, staging и production smoke.
  - ASTRO Production Smoke run `48856060775`: success.
- Первоначальный прогон на SHA `5b0bb24...` выявил только устаревшее ожидаемое сообщение в одном тесте после смены валидатора; тест исправлен, следующий HEAD прошёл все проверки.
- Это формальная защита от очевидного generic copy, но не полноценная семантическая проверка смысла транзита. Редакторская оценка причинности остаётся обязательной.
- Live Qwen/Workers AI не запускались, квота не расходовалась, deploy/publish/merge не выполнялись.

### Cloudflare durable lock — исследование без изменений аккаунта
- Официальная документация Cloudflare: Workers KV free quotas — 100k reads/day, 1k writes/day, но KV не является strongly consistent atomic lock; same-key writes ограничены 1/sec. Не использовать KV для race-safe check-and-set.
- SQLite-backed Durable Objects — strongly consistent transactional storage; каждый объект single-threaded, что подходит для атомарного одноразового захвата lock. Cloudflare рекомендует SQLite для новых DO.
- Workers Free documented allowances: 100k DO requests/day, 13k GB-s/day, 5GB SQLite storage, 5m row reads/day, 100k row writes/day. Превышение free limits ведёт к ошибкам операций; текущий account plan/остаток лимитов ASTRO неизвестен.
- Создание DO требует новой class, Wrangler binding и exports/migration declaration, затем deploy для provision. Ничего из этого не добавлялось и не разворачивалось; требуется отдельное согласование владельца, потому что это новая Cloudflare инфраструктура.
- Документы `CURRENT_STATE.md` и `ROADMAP.md` обновлены; PR #255 остаётся отдельной docs-веткой.


## Обновление после подготовки Durable Object lock — 2026-12-11

### Проверка реального Cloudflare Worker
- GitHub Actions run `48860219510` для PR #258 прошёл: smoke script обращался к `https://astro-calc-staging.fit-for.workers.dev` и `https://astro-calc.fit-for.workers.dev`; оба smoke прошли.
- Production smoke проверил геокодирование, натальную карту и совместимость. Это подтверждает, что уже развёрнутые ASTRO Workers отвечали и выполняли запросы на момент запуска.
- Smoke не сообщает deployed commit и не доказывает, что последние изменения PR уже находятся в Cloudflare.
- Cloudflare Git integration bot в PR #257 сообщил `Failed / Not deployed` для Worker `horoscope-api`, commit `00029bab...`. Это НЕ `astro-calc` и НЕ `astro-calc-staging`; не менять этот старый сервис и не считать его статус доказательством отказа ASTRO.
- Доступа к Cloudflare Dashboard/API для просмотра deployment/build logs правильных Workers в этой сессии нет. Никаких Cloudflare настроек не менялось.

### PR #258 — Durable Object lock (изолированная подготовка)
- PR #258 открыт, Draft, ветка `feat/astro-public-forecast-lock-do`, base — `feat/public-qwen-forecast-main-port` (PR #257). Последний HEAD после документации: `eba56647e4927986b90df20b649dde669adb082a`.
- Добавлены `workers/astro-calc/src/public-forecast-lock.js`, тесты `workers/astro-calc/test/public-forecast-lock.test.js`, ADR `docs/FORECAST_PUBLIC_LOCK_ADR.md`.
- Семантика: детерминированный ключ; атомарный `storage.transaction()`; первый запрос получает 201; повтор — 409; ошибка хранилища — 503 и AI должен быть остановлен; нет TTL и публичного release.
- GitHub Actions run `48860219510` на коммите с кодом и тестами завершился success: `npm test` — 66/66, Wrangler bundle dry-run — success, staging smoke — success, production smoke — success.
- Класс пока изолирован: НЕ экспортирован из Worker entrypoint; Wrangler binding/SQLite migration не добавлены. Durable Object namespace не создавался. Реальный Cloudflare DO runtime не проверен; тесты используют mock storage.
- Не запускались Qwen/Workers AI, deploy, publish, merge или изменение secrets.
- Ветка содержит документационный ADR и unit tests, но новая Cloudflare инфраструктура не подключена. Binding/migration и staging deploy требуют отдельного согласования владельца.

### Следующий шаг
1. Разобрать конфигурацию Cloudflare Git integration, которая ошибочно запускает build для `horoscope-api`, не трогая этот Worker и не меняя Dashboard без доступа/согласования.
2. Завершить code review PR #258 и проверить текущие CI результаты.
3. Только после отдельного согласования добавить DO export + staging binding + SQLite migration, затем staging integration test.
4. После доказанной server-side защиты отдельно запросить подтверждение на один live Qwen тест Овна/недели. Production deploy/merge не выполнять автоматически.


### Итог последней CI-проверки PR #258
- Актуальный код lock прошёл GitHub Actions run `48860558829`: 68/68 Worker tests, Wrangler bundle dry-run, staging smoke и production smoke — success.
- Два дополнительных теста закрывают punctuation/Unicode в ключе и fail-closed для уже существующей повреждённой записи.
- PR #258 актуальный HEAD после последнего изменения ADR: `98702fecc49da833c151f121e0bb98faa42b2954`; Draft, base PR #257.
- Никакой DO binding/migration/deploy/live AI не добавлено и не запускалось.


## Пакетный аудит данных прогнозов — 2026-12-11

Проверено повторным чтением файлов из GitHub, без изменений данных и без запуска генераторов.

### Подтверждённое состояние main

- horoscope.json, blob SHA 46ff5a5c2b6e54ed2a3779598774f6b184a094a0, содержит 12 знаков и 7 периодов на знак: today, tomorrow, this_week, next_week, this_month, next_month, this_year. У всех 12 знаков обязательные focus/do/avoid заполнены.
- Качество текстов неоднородно: today и this_week в проверенном снимке содержат конкретные транзитные формулировки; tomorrow, next_week, this_month, next_month и this_year в основном используют общие редакционные шаблоны. Наличие рассчитанных major_aspects/transit_interpretations само по себе не означает, что текст прогноза на них основан.
- generate.py, blob SHA 868d02c177438d8e9b60b878cb776942f94794a8, содержит get_text_for_period(): daily copy выбирается из пяти заранее заданных вариантов на знак по номеру дня; weekly — из четырёх вариантов по номеру недели; monthly — из четырёх по номеру месяца; yearly — из одного шаблона на знак. Функция получает знак, период и дату, но не получает транзитные факты. После расчёта астрологических данных эти шаблоны записываются в focus/do/avoid.
- В конце generate.py файл horoscope.json открывается напрямую в режиме w; перед записью в самом скрипте не найдено резервного копирования или атомарной замены. Сам по себе generate.py перезаписывает JSON напрямую, но точный production workflow найден: daily_update.yml сначала сохраняет focus/do/avoid всех знаков и периодов во временный файл /tmp, запускает generate.py, затем восстанавливает эти редакционные поля атомарной заменой. Поэтому штатный daily_update сохраняет тексты, хотя резервная копия живёт только внутри текущего запуска и не коммитится как постоянный backup. Workflow коммитит только horoscope.json после валидации. Не запускать generate.py отдельно, минуя preserve_forecast_copy.py.
- monthly_forecasts.json, blob SHA 07b52b861b527110fdb2c7eae9f6d2e91062e4b1, содержит 144 записи: 12 знаков × 12 месяцев (ключи месяцев 10…09), с обзором, тремя фазами, сферами и 7–11 исходными событиями в просмотренных примерах. editorial_status равен pilot. Это библиотека помесячных материалов, а не один годовой текст на знак. Файл не изменялся.
- В docs/FORECAST_ARCHIVE.md описан существующий append-only архив и approval flow: preview digest, полный редакторский approval и запрет писать в horoscope.json/monthly_forecasts.json. Но примитив архива пока не подключён к расписанию или frontend. Валидатор архива ожидает 36 записей (12 знаков × day/week/month); yearly period пока не входит в контракт.
- Дополнительно проверены workflow: daily_forecast_auto_publish.yml публикует только при ручном workflow_dispatch и confirm_production_publish=true, требует hash-bound approval manifest, сохраняет постоянную датированную копию horoscope.json в backups/ и idempotency marker. Меняет только 36 текстовых записей day/week/month; monthly_forecasts.json защищён проверкой diff. forecast_shadow_review.yml строит read-only preview и review pack. forecast_archive_offsite_backup.yml относится только к forecast_archive.json в R2, а не к horoscope.json.

### Что нельзя делать до следующей проверки

1. Не запускать generate.py на данных и не перезаписывать horoscope.json.
2. Не менять monthly_forecasts.json; сначала зафиксировать и проверить отдельную резервную копию.
3. Не считать текущие общие шаблоны достаточным резервом транзитно-обоснованных прогнозов.
4. Не подключать архив к публикации до проверки workflow, восстановления из backup и полного теста cutover.
5. Не запускать Qwen и не менять Cloudflare/Production.

### Следующий пакет работ

1. Сверить уже найденный daily_update.yml: проверить тесты preserve_forecast_copy.py и факт восстановления всех 84 × 3 текстовых полей; отдельно проверить latest run этого workflow.
2. Проверить историю Git для horoscope.json и monthly_forecasts.json, чтобы понять происхождение текущих более конкретных текстов и доступность восстановления. Постоянные backup ежедневного refresh не создаются; постоянные backup появляются только при ручной promotion через daily_forecast_auto_publish.yml.
3. Подготовить отдельный backup/restore rehearsal для обоих JSON без записи в main.
4. Затем исправлять генератор так, чтобы текстовый слой зависел от выбранных транзитных событий, а не от календарной ротации шаблонов; начать с одного знака и периода в offline режиме.
5. Отдельно расширить архивный контракт на годовой формат, если годовой прогноз должен храниться в том же архиве. Не переносить 12-месячные материалы в новый формат автоматически.

Никаких файлов прогнозов, workflow, секретов, Workers или production-данных в этом пакете не меняли. Qwen не вызывался; merge/deploy/publish не выполнялись.


### Уточнение после чтения реальных workflow — 2026-12-11

- Точный ежедневный workflow найден: .github/workflows/daily_update.yml. Он запускается по расписанию и вручную; делает временный backup 252 текстовых полей focus/do/avoid (12 знаков × 7 периодов × 3 поля) в /tmp, запускает generate.py, затем восстанавливает copy через scripts/preserve_forecast_copy.py. После тестов коммитит только horoscope.json. Временная копия не сохраняется в Git; это страховка внутри одного запуска, а не постоянный backup.
- preserve_forecast_copy.py восстанавливает все три текстовых поля и оставляет новые астрономические данные; restore выполняется атомарно через temp file + os.replace. tests/test_preserve_forecast_copy.py содержит round-trip тест на реальном horoscope.json и проверяет 252 текстовых значения.
- .github/workflows/daily_forecast_auto_publish.yml — отдельный новый pipeline: preview 36 прогнозов, hash-bound approval manifest, явный workflow_dispatch + confirm_production_publish=true; перед promotion делает постоянный dated backup полного horoscope.json в backups/ и idempotency marker. Он меняет только 36 полей day/week/month, не меняет monthly_forecasts.json и проверяет diff. По schedule/push/PR production publish не выполняется.
- .github/workflows/forecast_shadow_review.yml строит read-only preview/review pack, проверяет 36 прогнозов и отсутствие изменений horoscope.json/monthly_forecasts.json. Это безопасный офлайн контур.
- forecast_preview.py уже связывает astro_engine → forecast_event_adapter.py → forecast_composer.py; composer умеет выбирать конкретные датированные события и использовать reviewed fallback, без AI. Qwen не требуется для гарантированного fallback.
- .github/workflows/forecast_archive_offsite_backup.yml относится только к forecast_archive.json в R2; это не offsite backup horoscope.json или monthly_forecasts.json.

Вывод: первоначальное предположение о риске штатного daily_update перезаписать editorial copy было неполным. generate.py сам по себе использует шаблоны и пишет напрямую, но штатный workflow сохраняет и восстанавливает copy. Главный следующий вопрос теперь — качество и фактический состав transit-driven vs reviewed_fallback в shadow preview, а не срочное изменение daily_update.


## Пакет deterministic forecast guidance — PR #259, 2026-12-11

- Draft PR #259: https://github.com/Deemka1/horoscope-app/pull/259, branch feat/transit-specific-forecast-guidance → main. Открыт, не объединён; merge/deploy/publish не выполнялись.
- В astro_interpretations.py добавлены отдельные recommendation/caution для соединения, секстиля, квадрата, трина и оппозиции; обе формулировки зависят от активированных house topics. Ингрессии и station events получают контекстные действия/риски. forecast_composer.py использует эти поля для выбранного события, иначе сохраняет reviewed fallback.
- Исправлена грамматика fallback для длинных аспектных интерпретаций: теперь «Квадрат Меркурия и Марса», а не «Аспект квадрат между Меркурий и Марс». Сокращены предостережения, чтобы соблюдать лимит 145 символов.
- Реальный shadow preview для 2026-12-11: 36/36 transit_driven, 0 reviewed_fallback, 72 выбранных source event references (12 day + 24 week + 36 month). У всех 12 знаков уникальны focus/recommendation/caution в каждом периоде. Все 36 прогнозов и approval manifest остались в review artifact; approval status pending.
- Cross-date regression прошёл на 7 контрольных датах (2026-12-01, 12-07, 12-10, 12-11, 12-12, 12-14, 2027-01-15): 252 прогнозных записи; уникальность текстовых полей по знакам и границы периодов проверены.
- CI на последнем head c1c9b84ca7bcef4f58ffee06715c448592f5bf5e: Daily Forecast Auto Publish validate success (145 Python tests), Daily Forecast Shadow Review success, Frontend Checks success. В Auto Publish jobs publish/deploy skipped; в Shadow Review promotion skipped. Никакого live AI/Qwen вызова.
- На раннем commit shadow regression поймал повторяющиеся cautions; они стали house-specific. Следующий commit исправил тестовое ожидание после сокращения формулировки. Последний head проходит все три основных workflow.
- Один отдельный legacy workflow One-time Approved Forecast Promotion завершился startup_failure при открытии PR, без созданных jobs. Это отдельный workflow, не затрагивает publish/deploy jobs текущего PR; не считать его успешным и не маскировать.

Следующий шаг: вручную просмотреть текущий review artifact (естественность русского, астрологическая причинность, рекомендации/риски) и при необходимости точечно исправить шаблоны. Никакого production promotion, пока нет полного редакторского одобрения.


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



## Повторная проверка и редакционный аудит — 2026-12-11 23:16 +03:00

### Состояние GitHub на момент проверки
- Репозиторий: `Deemka1/horoscope-app`, default branch `main`.
- `main` HEAD: `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`; новых коммитов main после предыдущего handoff не обнаружено.
- PR #255 открыт, base `main`, head `docs/astro-project-continuity`, HEAD `1f85f67cd65e374a57ef041bbd5cef7fa55627c9`. Шесть continuity-документов доступны только в этой ветке, не в main.
- PR #256 открыт Draft, base `main`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`.
- PR #257 открыт Draft, base — ветка PR #256, HEAD `00029bab4cc8fddbe415229f7f6742f01c45d650`.
- PR #258 открыт Draft, base — ветка PR #257, HEAD `98702fecc49da833c151f121e0bb98faa42b2954`.
- PR #259 открыт Draft, base `main`, HEAD `f448f6a9b12cb9a8e7054294d8906e56d000e21b`.
- Все перечисленные PR остаются unmerged. Не объединять автоматически и не считать stacked PR независимыми.
- Ветка `feat/independent-natal-engine` по-прежнему не является безопасной базой для полного merge.

### Сверка кода и внешних статусов
- В `main` workflow `.github/workflows/astro-ai-editorial-batch.yml` всё ещё содержит push-trigger для `main` и `feat/independent-natal-engine` при изменении workflow/AI-файла и выполняет 10 последовательных POST на staging `/forecast/ai`. Обязательного ручного boolean-подтверждения в main нет. Защита из PR #256 не активна до merge.
- PR #257 содержит публичный review-only Qwen endpoint, но публичный AI-кандидат не подключён к `app.js`; общий frontend по-прежнему читает `horoscope.json`.
- PR #258 содержит изолированный DO lock, но он не экспортирован/не подключён: Wrangler binding, SQLite migration и namespace отсутствуют.
- PR #259 меняет только offline deterministic forecast composer, адаптер событий, интерпретации, тесты и документацию; production JSON и frontend не изменяются.
- GitHub Actions на проверенных HEAD #256/#257/#258/#259 завершились success. Для PR #259 run `48865975704` (Shadow Review), `48865975687` (Frontend Checks), `48865975838` (Daily Forecast Auto Publish validation) — success; publish/deploy/promotion jobs skipped.
- Отдельные Cloudflare bot comments для `horoscope-api` показывают Failed / Not deployed на PR #255, #257, #258 и #259. Это не тот же Worker, что `astro-calc`; причина Cloudflare Git integration build failure по доступным данным не установлена. Успешные smoke tests `astro-calc` не доказывают исправность `horoscope-api`.
- Квота Workers AI, актуальные secrets и deployed safety revision не проверялись. Ни один Workers AI/Qwen запрос, deploy, publish или production write не выполнялся.

### Редакторский аудит последнего shadow artifact PR #259
- Последний run: `48865975704`, artifact `16563509248`, branch `feat/transit-specific-forecast-guidance`, HEAD `f448f6a9b12cb9a8e7054294d8906e56d000e21b`.
- Artifact содержит `forecast-preview.json`, `forecast-review.md`, `forecast-approval.json`, а также отдельные candidate preview/review/approval файлы.
- Базовый preview: 36 прогнозов (12 знаков × day/week/month), 36/36 `transit_driven`, 0 fallback, 72 source-event references. Полных повторов focus/recommendation/caution внутри каждого периода не обнаружено. Approval manifest — `pending`, все 36 записей `approved: false`.
- Candidate preview отличается от базового в 19 прогнозах: всего 21 field override — 12 monthly overview и 9 recommendation. Все candidate approvals также `pending`, `approved: false`.
- Редакторская проверка выявила, что эти 12 monthly overview overrides заменяют транзитные описания универсальными советами о решительности, стабильности, контактах, распределении сил, идеях и целях. 9 recommendation overrides содержат общие советы о продуктивности, расходах, оценке задач и планировании, не выведенные из конкретного транзита. Candidate пакет НЕ одобрять; не переносить его overrides в production.
- Базовый preview тоже пока не готов к approval: шаблоны рекомендаций/предостережений различаются по типу аспекта и house topics, но недостаточно используют семантику конкретных планет (например, смысл Меркурия и Марса в квадрате). Уникальность текста не равна астрологической причинности.
- В месячном периоде overview может перечислять несколько событий, но recommendation/caution берутся из первого по дате события после хронологической сортировки selected events, а не обязательно из события с наивысшим priority. Это создаёт потенциальный разрыв между несколькими темами обзора и одной рекомендацией; нужно явно выбирать/обозначать главный транзит.
- В review artifact source event references показывают дату, тип и названия планет/аспект, но не раскрывают house numbers/topics для каждого события. Проверяющему трудно независимо проверить house mapping и происхождение обеих тем в recommendation.
- Итог: ни базовый, ни candidate approval manifest не менять; никакой hash-bound approval не создавать. Это редакторский аудит, не одобрение выпуска.

### Следующая незавершённая задача
1. Доработать только offline composer в PR #259: усилить причинную связку «планеты → аспект → активированные солнечные дома → практическое следствие»; не ограничиваться общими аспектными шаблонами.
2. Добавить в review artifact достаточную трассировку house numbers/topics по каждому source event, чтобы редактор мог проверить соответствие текста расчётным данным.
3. Для месячного прогноза явно выбрать и обозначить ведущий транзит для recommendation/caution либо агрегировать несколько событий без потери причинности.
4. Исключить/заменить 19 generic candidate overrides (21 поля) только после отдельной проверки новых формулировок; не использовать текущий candidate preview как готовый контент.
5. Пересобрать offline shadow preview и повторить редакторскую проверку. Не запускать Qwen, не менять approval manifest, не публиковать, не менять production JSON и не выполнять deploy.
6. Параллельно помнить, что защита AI workflow из PR #256 не действует в main, а Cloudflare Git integration failure для отдельного `horoscope-api` остаётся нерасследованным.

В этой сессии обновлён только handoff-документ на ветке `docs/astro-project-continuity`; runtime-код, workflows, secrets, forecast JSON, Cloudflare и production не изменялись. Workers AI/Qwen, deploy, publish и production write не запускались.


## Продолжение после аудита и офлайн-доработка PR #259 — 2026-12-11 20:42 UTC

### Актуальное состояние GitHub
- `main` остаётся на HEAD `0efa5577e399e32c76db23a0f57c077a5d6ef1bd`; в ходе этой работы main не менялся.
- PR #226 (`feat/premium-visual-redesign`) уже merged; он не является незавершённой задачей.
- PR #255 открыт, base `main`, head `docs/astro-project-continuity`; в этой сессии обновлены `CHAT_HANDOFF.md` и `CURRENT_STATE.md`. Точный актуальный SHA смотри в PR metadata, не используй старые SHA из предыдущих handoff.
- PR #256 открыт Draft, base `main`, HEAD `72bb8fad4c32d0cae4b8b25912db80cf82f9e7ad`.
- PR #257 открыт Draft, base — PR #256, HEAD `00029bab4cc8fddbe415229f7f6742f01c45d650`.
- PR #258 открыт Draft, base — PR #257, HEAD `98702fecc49da833c151f121e0bb98faa42b2954`.
- PR #259 открыт Draft, base `main`, head `feat/transit-specific-forecast-guidance`, HEAD `c30bcf994bfb9d77b0816ddbe6faa13313bdfca5`; 41 commits, 11 changed files. PR не слит.

### Что офлайн-изменено в PR #259
1. Аспектные рекомендации/предостережения теперь учитывают обе планеты и их краткие предметные роли, тип аспекта и темы активированных солнечных домов.
2. Для day/week/month используются отдельные формулировки; проверено отсутствие повторяющихся recommendation/caution между периодами.
3. Обзор событий остаётся хронологическим, но recommendation/caution берутся от выбранного транзита с наивысшим priority; при равенстве применяется стабильная сортировка по дате и source ID. В preview явно записывается `guidance_source_id`.
4. Каждый source event сохраняет доступные данные планет/аспекта/перехода и номера домов с темами. Review report показывает эту трассировку и помечает ведущий транзит.
5. Editorial copy candidates теперь fallback-only: они не могут перезаписать текст, выведенный из реального транзита. 21 старое candidate-поле сохранено как неутверждённое и не применяется к transit-driven forecasts.
6. Добавлены тесты на планетные роли, длину copy, варианты по периодам, выбор ведущего транзита, house traceability и fallback-only overrides. Обновлён offline shadow-review workflow.

### Проверки последнего HEAD
- Daily Forecast Auto Publish run `48871243278`: success; regression suite — 150 tests; deploy и publish jobs skipped.
- Frontend Checks run `48871243197`: success.
- Daily Forecast Shadow Review run `48871243237`: success; cross-date regression success; promotion job skipped.
- Review artifact `16567937867`, HEAD `c30bcf994bfb9d77b0816ddbe6faa13313bdfca5`, доступен до 2026-12-25.
- Последний preview: 36 прогнозов (12 знаков × day/week/month), 36/36 transit-driven, 0 fallback, 72 source-event references. У каждого source event есть house number(s) и topic; у каждого прогноза ровно один отмеченный guidance source.
- В 36 текстах не обнаружено повторов overview/recommendation/caution. Candidate preview совпадает с базовым preview: все 21 generic override защищены от перезаписи транзитного текста. Базовый и candidate approval manifests остаются `pending`, 0 approved.

### Границы и следующий шаг
- Workers AI/Qwen не вызывался. Secrets, Cloudflare, production JSON, app frontend и main не менялись. Deploy, publish, promotion и production write не выполнялись.
- PR #259 остаётся Draft; не сливать автоматически.
- Следующий шаг — редакторская проверка 36 прогнозов по русскому языку, астрологической причинности и практической точности. Успешные CI/preview не являются редакторским одобрением. Не менять approval manifests и не публиковать до отдельного решения.
- После редакторской проверки продолжить только офлайн-правки в PR #259. Перед любым выпуском отдельно сверить архив, backup и rollback; Qwen/live AI остаётся запрещён без конкретного явного разрешения.
