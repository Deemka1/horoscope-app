# Astro AI generator — handoff / current state

Last reconciled: 2026-12-10  
Repository: `Deemka1/horoscope-app`

## Why this file exists
Use this as the starting point in future Astro AI sessions. Read it before asking the user to repeat setup, branch history, deployment status, or the editorial goal.

## Branch policy
- Active development and staging branch: `feat/independent-natal-engine`.
- `main` is the stable integration branch.
- Do not create more branches for this work.
- Do not switch branches or bulk-merge feature history into main.
- Move only reviewed, tested changes between branches.
- Staging Worker: `astro-calc-staging`, root `workers/astro-calc`.
- Staging AI endpoint: https://astro-calc-staging.fit-for.workers.dev/forecast/ai
- Production Worker: `astro-calc`. Do not deploy production without explicit user approval.

## Credentials / deployment — important correction
The user stated on 2026-12-10 that Cloudflare credentials had already been added and a deployment had already been run successfully the previous day. Do NOT ask the user to add Cloudflare secrets again unless fresh evidence proves they are missing.

There are two different authentication paths:
- The live staging smoke workflow uses GitHub Actions secret `ASTRO_AI_PREVIEW_TOKEN` to call the protected endpoint. Successful logs show it was present and masked.
- A later, newly-created workflow `.github/workflows/deploy-astro-ai-staging.yml` on `main` tried to deploy using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and failed because those secrets were empty in that workflow context. This is NOT proof that the already-working staging deployment or preview token is broken. Do not conflate this new workflow failure with the earlier successful staging deploy.

Failed extra deploy workflow run (not evidence of failed live AI endpoint):  
https://github.com/Deemka1/horoscope-app/actions/runs/48547720824

## Proven live AI result (verbatim from GitHub Actions)
Successful staging live smoke run on Dec 10:  
https://github.com/Deemka1/horoscope-app/actions/runs/48543820656

Model: `@cf/meta/llama-3.1-8b-instruct-fast`

Input scenario: transit Mercury conjunct natal Venus, 7th house; calculated date 10 Dec 2026.

Actual output:
- Forecast: "10 декабря 2026 г.: Разговоры и договоренности набирают темпы, и сейчас важно четко сформулировать свои мысли, чтобы избежать недопонимания."
- Recommendation: "Перед разговором подумай, о чём именно хочешь договориться, и спокойно обозначь свою позицию, оставив место для ответа другого человека."
- Caution: "Желание сохранить приятную атмосферу может подтолкнуть к недосказанности."
- Why: "Меркурий образует аспект «соединение» с натальной планетой — Венерой в 7-м доме."

This is real Workers AI output from the workflow log, not assistant-written sample copy. The user rejected the editorial quality: too generic, not sufficiently specific to Venus / 7th house, and the advice feels templated.

Earlier successful live test (Dec 9) used `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, but produced weak generic prose and malformed leading commas in recommendation/caution:
https://github.com/Deemka1/horoscope-app/actions/runs/48421230229

## Current technical state / failures
- The protected staging endpoint was reached successfully and returned HTTP 200 in live smoke tests. Therefore the model binding, preview token, and deployed staging endpoint have worked.
- Worker unit tests and multiple staging smoke checks passed on `feat/independent-natal-engine`.
- A ten-scenario editorial batch failed on the feature branch at run:
  https://github.com/Deemka1/horoscope-app/actions/runs/48543838965
- Later, AI generator code was integrated into `main` through PR #245:
  https://github.com/Deemka1/horoscope-app/pull/245
- A new editorial batch workflow was also enabled on main. Its latest run failed:
  https://github.com/Deemka1/horoscope-app/actions/runs/48547610667
  Inspect its current job logs before changing code; do not assume the failure is still the exact same validation error without checking.
- The latest extra deploy workflow on main failed because its own Cloudflare deploy secrets were empty. This is separate from the successful protected staging smoke workflow.
- PR #244 (bulk feature branch to main), #242 (alternate AI implementation), and #246 (huge main-to-feature sync) were closed without merge. Do not reopen or merge them blindly.
- PR #245 is merged. A temporary branch `integration/astro-ai-generator-main` was used for that integration; do not use it for ongoing development.

## Editorial target
The user wants actual AI-generated forecast texts that will appear in the app, produced by the real project generator. Never substitute assistant-authored examples or rewrite the output and present it as model output.

Editorial composition:
- House = theme.
- Natal planet = character/flavor.
- Aspect = tone / valence.
- Risk = generic aspect risk plus planet-specific risk; planet-specific risk overrides when applicable.
- Action = house-specific action hints.

Mercury × aspect matrix:
- conjunction / opportunity
- trine / opportunity
- sextile / opportunity
- square / caution
- opposition / mixed

Ten reference scenarios:
1. Mercury conjunct Venus, 7th house
2. Mercury square Saturn, 10th
3. Mercury trine Jupiter, 9th
4. Mercury sextile Mars, 3rd
5. Mercury opposition Neptune, 4th
6. Mercury conjunct Moon, 2nd
7. Mercury square Mars, 1st
8. Mercury trine Saturn, 6th
9. Mercury conjunct Pluto, 8th
10. Mercury sextile Venus, 5th

Long-term dictionary target: 12 houses × 9 natal planets × 5 aspects = 540 combinations.

Desired voice: premium, modern Russian astrology; concrete, grounded, natural. No generic horoscope filler.

Reject:
- "не позволяй эмоциям влиять на ясность мышления"
- generic "отношения с другими людьми"
- "важная тема/мысль/разговор" without concrete details
- "в ближайшее время" when a precise calculated date is available
- "будь собой", "доверься процессу", "энергия дня", "вселенная", "судьба"
- opportunity aspects written in fear-based tone
- square aspects falsely presented as carefree
- caution that contradicts the planet-specific reviewed risk

## Next actions
1. Continue on `feat/independent-natal-engine`; inspect the exact latest failed batch logs and current code before editing.
2. Fix editorial quality and validation without weakening meaningful quality checks just to make CI green.
3. Run the real ten-scenario batch against the already-working staging AI endpoint.
4. Retrieve and show the exact model outputs verbatim for the user to review.
5. Do not call the generator complete until all ten actual outputs are received and pass the agreed editorial checks.
6. Do not ask the user to repeat or re-add credentials. If a new deployment is truly needed, first determine which existing workflow and credentials were used for the successful staging deploy; prefer the already-working deployment path.


## Update — 2026-12-10, afternoon: Qwen integration and quota status

All work below remains on `feat/independent-natal-engine`. No production deployment was made.

### Changes committed
- `b44cb75f7dd2db44184f2878c10399814ce9f118` — Qwen 3.8 27B added as first model; stricter copy limits and stop phrases.
- `b56db25eeab2e37a5a7b4745d8d884a2fea952d3` — tests updated for model order and word limits.
- `9527f126c6d04044f47877d5f2ebc1b31cd1fd0f` — model fallback warning diagnostics.
- `abe53429bd1e147a21d73c5bde855cfb5e2ed38f`, `c8dfc6f6e31907178bbd4b95ca410ffa3dffe73f`, `423514b04592e23c76016858493db32396de9a5b`, `c84ecea2ed6e489d82df56e618bbaa5077071551`, `ede0031da3062fcee0ecfe90536a6047d0013a07`, `0d3ad36b61cdf85c694e8eac70fe432a66714124` — deterministic semantic rationale from house theme + natal planet quality + aspect tone; final forecast word count includes the injected exact date; rationale tests and grammar refinements.
- `06ca2b45ac4f499223d2cd5e0598ac37f390b2a8` — print model attempts in editorial batch logs.
- `70aec6e089a534480bffca98e24d28dab1ecf5e6` — target word-count ranges tightened to leave room under hard limits; all-model rejection reasons returned in protected preview errors.
- `afe7bce9e659c310f5bb29537f397101901f3dea` — smoke test now checks Qwen as an allowed model and checks semantic rationale.
- `4d80476f0e8a2ba29609e5e4c244953625551706` — initial support for OpenAI-compatible `choices[0].message.content` Qwen envelope; unit test added.
- `e46996e9d9a4f70d9a73486bf022bcaa1f50d7b4` — broadened Qwen choices parsing and added nested shape diagnostics.
- `9ff5d75aa100e1300b8d95e81bb637d442e54e6e` — staging smoke waits 60 seconds for the Cloudflare branch build before calling the endpoint.

### Verified checks and actual findings
- Worker tests passed on commit `e46996e9d9a4f70d9a73486bf022bcaa1f50d7b4` (run 48560954984).
- The Qwen response envelope observed from Workers AI is OpenAI-compatible at the top level: keys include `id`, `object`, `created`, `model`, `choices`, `usage`, etc. The original parser rejected it as unsupported and silently fell back to Llama.
- The parser now checks `choices[0].message.content`, `choices[0].delta.content`, `choices[0].content`, `choices[0].text`, and nested message content in array entries. A unit test verifies a standard `choices[0].message.content` JSON string is accepted as Qwen. The live deployed Worker has NOT yet been verified to contain this parser change; an earlier smoke request ran against a stale Worker version and still reported the old top-level shape error.
- Semantic `why` is no longer the same generic sentence for every event. It combines the house theme, natal planet quality, and aspect tone. Example for Mercury conjunct Venus in the 7th: partnership/agreements theme + Venus values/affection + conjunction intensification.
- The 10-sample run before the parser fix still used Llama 3.1 8B for all ten samples. Its copy remained inconsistent; some outputs were generic or awkward. The deterministic rationale was materially improved.
- A smoke test initially failed because recommendations exceeded 18 words (19/18). Prompt target ranges were tightened (forecast 14–18, recommendation 10–14, caution 7–11) while retaining hard maxima (22/18/14). A later staging smoke passed on Llama 8B with this change.
- The latest staging smoke attempt then failed with Cloudflare error 4006: the free daily allocation of 10,000 neurons had been exhausted. This occurred after repeated overlapping staging batches/smoke requests during debugging. Do NOT upgrade, enable paid usage, or spend money. Do NOT run further live AI requests until the free allocation resets or the user explicitly authorizes a paid alternative.
- Because of the quota exhaustion, Qwen parsing changes have not been confirmed against a fresh live staging response. Do not claim Qwen is working yet.
- Some concurrent old editorial batch jobs were still running at the last check; inspect their statuses/logs before starting any new runs.

### Next safe steps
1. Continue only on `feat/independent-natal-engine`.
2. Wait for Cloudflare's free daily Workers AI allocation to reset; no more live AI calls until then.
3. Before the next live call, verify the staging Worker is running the latest commit (not just that the endpoint returns HTTP 200). The 60-second wait alone did not guarantee freshness during the overlapping build queue.
4. Run exactly one protected staging smoke request first. Inspect `modelAttempts`. If Qwen still fails, use the new nested `choice0/message/contentType` diagnostics to implement the exact observed response shape.
5. Only after Qwen is accepted in the smoke test, run the ten-scenario batch once. Avoid overlapping batch workflows.
6. Keep production untouched and never weaken editorial limits to bypass failures.


## Update — 2026-12-10: quota protection and offline verification

### Changes committed after the previous handoff
- `b465b12091899e6b007c1ba977c5cd40a8b3554d` — stop model fallback immediately when Cloudflare reports daily Workers AI quota exhaustion (including error 4006 / daily allocation wording).
- `52fe67f6b99b8732a64d04a964d4defa7efdcce2` — unit test proves quota exhaustion stops after the first Qwen attempt; it does not call Llama fallbacks.
- `1149980b945263c381eab2eac98c169223c17bb4` — editorial batch is manual-only, requires explicit `confirm_live_ai=true`, shares a concurrency group with smoke, and makes one HTTP request per scenario (no five-attempt retry loop).
- `954ac48b19ec9ba693057c956976c75944f566eb` — live AI smoke is manual-only, requires explicit `confirm_live_ai=true`, and shares the same concurrency group as editorial batch.

### Verified offline / non-AI checks
GitHub Actions run `48563244992` completed successfully on commit `52fe67f6b99b8732a64d04a964d4defa7efdcce2`:
- npm install and production dependency audit passed.
- Full `npm test` passed, including the 540-combination Mercury editorial dictionary test and the new quota-stop test.
- Cloudflare Worker dry-run bundle passed; no deployment was performed.
- Staging and production non-AI smoke tests passed.

### Important one-time transition caveat
The source-code commit `b465b120...` was pushed before the live-AI workflow triggers had been removed. That push started one old editorial batch run (`48563222574`) and one old smoke run (`48563222608`). The smoke run subsequently failed on exhausted quota. Both old runs have now completed with failure. The old editorial batch made five repeated HTTP requests for scenario 1, each receiving HTTP 422 with Cloudflare error 4006. Its deployed Worker also tried all three models on each request, confirming that the staging Worker had not yet picked up the quota-stop code from the newer source commit. The old smoke run also failed on quota exhaustion. No usable editorial samples were produced. These were already-started runs and could not be cancelled through the available GitHub connection. Do not repeat this pattern.

### Current policy
- Do not call the live AI endpoint until the free allocation resets.
- No production deploys.
- No additional branches.
- Future AI smoke/batch runs require an explicit manual confirmation input and are serialized by the shared `astro-ai-staging-live` concurrency group.
- Editorial batch makes at most one HTTP request per scenario. The Worker stops model fallback immediately on quota exhaustion.


## Update — 2026-12-10: deployment preflight

Added a read-only `GET /health` endpoint. It never invokes Workers AI and reports:
- `aiGenerator.safetyRevision = 2026-12-10-qwen-parser-quota-guard-v1`
- `quotaExhaustionStopsFallback = true`
- `qwenOpenAiChoicesParser = true`

The endpoint is covered by `workers/astro-calc/test/health.test.js`. GitHub Actions run `48563827916` passed on commit `f4d36fb846b88cef7298a99f23664f8fdd7579e6`, including unit tests, Worker dry-run bundle, and non-AI staging/production smoke checks.

Both live-AI workflows now poll this health endpoint and refuse to make any AI request until the exact safety revision is present on staging. This replaces the earlier unreliable assumption that waiting 60 seconds alone proves the Worker has deployed the latest source.

Additional commits:
- `e75eadd2969c7cf9a934b07a01ef4a00066f0f10` — export safety revision constant.
- `7c0e9d2f7899041d6e3360f810990faf260a2ce2` — add read-only health endpoint.
- `f4d36fb846b88cef7298a99f23664f8fdd7579e6` — health endpoint test.
- `5d944f6d5ee482a18c2f51806d3c0976a8157c04` — require exact health revision before live smoke.
- `faf27c69f64dd1d6a8fa1ff8479a69ab0fb73406` — require exact health revision before editorial batch.

No live-AI call was made for these changes. The current staging deployment has not yet been verified through `GET /health`; that check is safe and should be the first deployment check after Cloudflare finishes building, before any token-consuming request.


## Update — 2026-12-10: public horoscope batch direction

The product requirement was clarified: the primary AI use case is NOT per-visitor personal generation. The primary generator must create ready-to-publish general forecasts in batches for all 12 zodiac signs across day/week/month/year periods. The app serves stored approved copy; opening the app must not call Workers AI. Personal AI interpretations based on natal charts are a possible separate future feature, not the current goal.

A separate specification was added at `docs/AI_PUBLIC_HOROSCOPE_BATCH.md` in commit `d8e4246948af03a7209ce2386033ac8a6975871e`.

Important boundaries:
- Do not modify existing approved forecast copy, `horoscope.json`, `monthly_forecasts.json`, `generate.py`, or backup branches while preparing the new generator.
- The current `workers/astro-calc/src/ai-forecast.js` is the personal transit interpretation path; it is not the public 12-sign batch generator.
- No live Workers AI requests while free daily quota is exhausted.
- Continue on `feat/independent-natal-engine`; do not create branches or deploy production.
- Python output schema has now been inspected and recorded in `docs/AI_PUBLIC_HOROSCOPE_BATCH.md`: seven period keys (`today`, `tomorrow`, `this_week`, `next_week`, `this_month`, `next_month`, `this_year`) and the current editorial fields (`focus`, `do`, `avoid`). Next implementation work: build a separate offline-tested adapter and candidate-output pipeline that preserves all calculated facts and cannot overwrite approved content. Only then connect the batch runner to Workers AI after quota recovery.


## Update — 2026-12-10: offline public forecast batch foundation

Implemented on `feat/independent-natal-engine`:

- `tools/public_forecast_batch.py` — offline `prepare` and `validate` commands for one public forecast period at a time.
- `tests/test_public_forecast_batch.py` — six unit tests for 12-sign completeness, one-period extraction, overwrite protection, date consistency, fact preservation, candidate status, missing signs, duplicates and stop phrases.
- `.github/workflows/test_public_forecast_batch.yml` — isolated Python 3.11 offline test workflow.
- `docs/PUBLIC_FORECAST_BATCH_IMPLEMENTATION.md` — cadence and operator notes.

The four base packages are independent:
- `today`: daily, 12 signs;
- `this_week`: weekly, 12 signs;
- `this_month`: monthly, 12 signs;
- `this_year`: yearly, 12 signs.

The tool reads the already-calculated `horoscope.json` as input only. It extracts the facts for one selected period, excluding the existing editorial `focus`, `do`, and `avoid` copy from the model input. The validator accepts a separately supplied model response and creates a review-only candidate with `approved=false` and `published=false`. Existing production forecast files are never written.

Offline GitHub Actions run `48633193629` completed successfully on commit `fbc2ba556b1e75ccc3195761e08f6d4fdaa11c82`.

Not yet implemented: public-horoscope Workers AI adapter, model prompt, measured quota test, editorial approval UI/process, and period-specific automated schedules. No Workers AI request was made; no deployment or production file change occurred.
