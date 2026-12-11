# ADR: одноразовая серверная блокировка публичной генерации ASTRO

Дата: 2026-12-11  
Статус: подготовлено локально в ветке; НЕ подключено к Worker и НЕ развёрнуто.

## Контекст

GitHub Actions artifact lock в пилотном workflow защищает только этот workflow. Он не останавливает повторный прямой POST к Worker с действующим preview token. Workers KV не подходит для атомарного check-and-set из-за eventual consistency.

Для защиты от повторного расхода Workers AI нужен один серверный атомарный захват до вызова Qwen.

## Предлагаемое решение

Использовать SQLite-backed Cloudflare Durable Object как единый lock coordinator.

1. Worker получает валидный preview request и проверяет preview token.
2. Worker строит детерминированный ключ из версии схемы, периода, точного диапазона дат и отсортированного списка знаков.
3. Worker вызывает один Durable Object по стабильному имени и передаёт ключ.
4. Durable Object в одной `storage.transaction()` проверяет наличие ключа и сохраняет запись `{ status: "consumed", consumedAt }`.
5. Первый запрос получает 201 и только после этого может вызвать Qwen.
6. Повторный запрос получает 409; AI не вызывается.
7. Ошибка чтения/записи DO даёт 503; Worker обязан остановиться и не вызывать AI.
8. Lock не имеет TTL и не освобождается при ошибке Qwen. Повтор возможен только после отдельной ручной административной процедуры, не реализованной в публичном endpoint.

## Реализация в этой ветке

- `workers/astro-calc/src/public-forecast-lock.js`: отдельный Durable Object class и детерминированный ключ.
- `workers/astro-calc/test/public-forecast-lock.test.js`: offline unit tests на сериализованной mock storage.
- Класс намеренно не экспортирован из Worker entrypoint и не подключён к Wrangler. Поэтому он не создаёт namespace, не меняет Production и не защищает живой endpoint до отдельного инфраструктурного этапа.

## Обязательные шаги до подключения

- Владелец отдельно подтверждает создание Durable Object binding/SQLite migration для staging и production.
- Проверить актуальную Wrangler-конфигурацию и официальную схему migration для выбранных environments.
- Добавить export класса, binding и migration только после такого согласования.
- Сначала развернуть staging, проверить конкурирующие POST, повтор, storage failure и отсутствие AI-вызова при 409/503.
- Сохранить GitHub Actions artifact lock как дополнительный слой защиты.
- Production deploy и live Qwen остаются отдельными согласованиями.

## Ограничения тестов

Тесты в этой ветке проверяют логику класса и обработку отказов на mock storage. Они не доказывают поведение реального Cloudflare SQLite transaction runtime. Для этого обязательны staging deployment и интеграционные проверки до production.

## Запреты

- Не использовать Workers KV для атомарной блокировки.
- Не добавлять TTL/автоматический reset.
- Не освобождать lock после ошибки Qwen.
- Не вызывать Qwen при ошибке lock, duplicate или неизвестном состоянии.
- Не запускать live AI, не менять secrets, не объединять PR и не делать deploy в рамках этого изменения.


## Проверки на первом PR-коммите

GitHub Actions run `48860219510` на исходном коммите с модулем и тестами завершился success:
- `npm test`: 66/66 Worker tests passed, включая тесты lock.
- Wrangler bundle dry-run: success; deploy не выполнялся.
- Staging smoke: success на `astro-calc-staging.fit-for.workers.dev`.
- Production smoke: success на `astro-calc.fit-for.workers.dev`, включая расчёт натальной карты и совместимость.

Эти smoke-тесты подтверждают доступность и работу существующих deployed Workers на момент проверки, но не подтверждают, что в них уже развёрнут код из текущей ветки. Durable Object binding ещё не подключён и его реальный Cloudflare runtime не тестировался.

## Повторная проверка после усиления валидации ключа

GitHub Actions run `48860558829` на актуальном коде завершился success:
- `npm test`: 68/68 Worker tests passed.
- Дополнительно проверены ключ с пунктуацией/Unicode диапазона и fail-closed при уже существующей повреждённой записи.
- Wrangler bundle dry-run, staging smoke и production smoke — success.
- Live Qwen, DO binding, SQLite migration и deploy не выполнялись.
