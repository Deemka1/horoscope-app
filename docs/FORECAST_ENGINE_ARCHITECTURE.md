# Forecast Engine Architecture

Status: proposal for staged migration  
Date: 2026-12-06  
Scope: daily, weekly and monthly forecasts for all 12 zodiac signs

## Decision

Replace the current daily workflow that rebuilds and publishes all of `horoscope.json` with two independent data layers:

1. **Astronomical/transit data** — calculated by the existing ephemeris pipeline.
2. **Editorial interpretation** — reviewed interpretation material and forecast composition, stored separately from calculated data.

The calculation engine must never rewrite approved editorial text. The current workflow remains enabled until the replacement passes the acceptance checks in this document.

## What the current application actually uses

The current frontend loads `horoscope.json` for the short-period forecast screen. In `app.js`, the forecast renderer reads:

- `focus`, `do`, `avoid`, `date_ref` and `astro_fact`;
- `planet_positions`;
- `solar_houses`;
- `major_aspects`;
- `transit_interpretations`;
- `period_timeline.aspect_events` and `period_timeline.planet_sign_changes`.

The annual screen already uses the independent `monthly_forecasts.json` dataset. It must remain untouched by the short-period migration.

The daily workflow currently runs `generate.py` and commits only `horoscope.json`. It also performs validation before commit. This workflow must not be disabled until the new pipeline supplies all fields required by the frontend.

## Target user experience

The product continues to provide three forecast periods for each of the 12 signs:

- Daily: 12 forecasts, based on the important events of the selected day.
- Weekly: 12 forecasts, based on the sequence and relative importance of events across the selected week.
- Monthly: 12 forecasts, based on the month's major events and their development.

This is 36 composed forecasts per refresh, not 356 × 12 manually authored daily texts.

Each forecast must read as a coherent editorial text, not as a raw list of aspects. The calculation layer supplies facts; the interpretation layer explains their significance; the composer assembles a readable forecast.

## Proposed data flow

```text
Ephemeris / Kerykeion
        |
        v
Transit calculation
(positions, retrogrades, aspects, sign ingresses, dates)
        |
        v
Normalized transit dataset
        |
        +------> Sign/house relevance scoring
        |        (solar houses for general sign forecasts)
        |
        v
Editorial interpretation library
(event type + planet pair + aspect + house/topic)
        |
        v
Forecast composer
(day / week / month × 12 signs)
        |
        v
Validated forecast dataset
        |
        v
Frontend
```

No paid LLM/API key is assumed in this architecture. The first implementation should use deterministic composition from reviewed editorial interpretation blocks. If a language model is considered later, it must be an optional enhancement, never a runtime dependency or a source of unverified astronomical facts.

## Data contracts

### 1. Transit dataset

A normalized event record should contain, where applicable:

- stable event ID;
- event type: exact aspect, sign ingress, station/retrograde change, or sampled aspect window;
- UTC timestamp and local display date/time;
- involved planet(s);
- aspect name and orb for aspect events;
- from/to signs for ingresses;
- retrograde state where relevant;
- calculation source/version.

The dataset also contains the planetary positions and retrograde state needed by the current UI. All timestamps are stored unambiguously in UTC; timezone conversion is presentation-only.

### 2. Editorial interpretation library

Interpretation blocks are authored and reviewed independently of calculations. A block is selected using explicit keys, for example:

- event type;
- planet or planet pair;
- aspect;
- relevant solar house/topic;
- forecast period suitability.

Each block contains a short meaning, practical expression, constructive use, and caution. The library must include a documented fallback when no specific interpretation exists. The fallback must not fabricate an event or claim a precise prediction.

The library is not a set of 12 × 365 finished forecasts. It is a reusable, curated set of meanings for recurring astronomical patterns.

### 3. Composed forecast

Each sign/period output contains:

- sign and period identifiers;
- period start/end dates;
- a clear headline/theme;
- coherent overview text;
- practical focus/action and caution;
- references to the transit event IDs that support the interpretation;
- dataset and interpretation-library versions.

A forecast is rejected if its cited event IDs do not exist in the transit dataset, if its period dates are inconsistent, or if required text is missing.

## Composition rules

1. Rank events by astronomical significance, exactness/orb, duration, and relevance to the sign's solar houses.
2. Avoid letting one event dominate every period: daily forecasts prioritize the day; weekly forecasts describe development; monthly forecasts describe the broader arc.
3. Select a small number of high-value events rather than dumping every aspect into the copy.
4. Compose an overview with a beginning, development, and practical implication. Do not concatenate identical boilerplate for all signs.
5. Keep focus, action, and caution semantically distinct.
6. Never invent dates, aspects, planetary positions, or event meanings.
7. If there are insufficient meaningful events, say so through a restrained general interpretation rather than manufacturing drama.

## Migration plan

### Phase 1 — Architecture and contracts
- Document current consumers and target data contracts.
- Keep production unchanged.
- Agree the exact schema and validation requirements before implementing a new producer.

### Phase 2 — Extract calculation from copy generation
- Refactor the existing calculation routines into a calculation-only module.
- Preserve Kerykeion calculations and existing transit behavior.
- Add tests proving that calculation output does not depend on editorial text templates.
- Do not change the frontend or disable the scheduled workflow yet.

### Phase 3 — Build the interpretation library and composer
- Implement reusable interpretation blocks and deterministic composition.
- Generate daily, weekly and monthly samples for all 12 signs.
- Review samples for factual support, repetition, tone, readability, and useful advice.
- Do not publish automatically until editorial quality checks pass.

### Phase 4 — Parallel validation
- Run the new pipeline alongside the old one without publishing its output.
- Compare astronomical events against the existing calculations.
- Verify all 36 forecasts and their event references.
- Check date boundaries, timezone handling, empty-event cases, and reproducibility.

### Phase 5 — Frontend migration and cutover
- Move the short-period frontend from the mixed `horoscope.json` to the new validated dataset.
- Preserve all current UI features and cache/offline behavior.
- Run production browser tests for all three periods, all signs, and mobile widths.
- Only after successful checks, disable the old text-generation workflow.
- Retain the dated backup branch and a rollback path.

## Non-goals

- Do not rewrite or regenerate the approved annual forecasts in `monthly_forecasts.json`.
- Do not require 356 × 12 manually written forecasts.
- Do not delete `generate.py` before calculation extraction and migration are complete.
- Do not change production forecast content during the architecture phase.
- Do not introduce paid external services as a required dependency.

## Acceptance criteria before disabling the old workflow

- All 12 signs have daily, weekly, and monthly forecasts.
- Every interpreted claim is traceable to calculated event IDs or clearly labeled general guidance.
- No forecast has missing required text, duplicate focus/action/caution, invalid dates, or unsupported event references.
- Repeated runs for the same calculation and editorial-library versions produce reproducible output.
- Existing planet positions, houses, aspects, transit interpretations, and timeline UI remain available or have an explicitly tested replacement.
- The annual forecast screen is unchanged.
- CI and production browser tests pass, including mobile layout and offline/cache behavior.
- A rollback to the current production dataset is documented and tested.


## Implemented deterministic transit guidance — 2026-12-11

The offline preview path is implemented across forecast_preview.py, forecast_event_adapter.py,
astro_interpretations.py and forecast_composer.py. It does not call an AI provider and does not
write production JSON.

For exact and sampled aspects, the adapter now produces three connected copy elements:
- overview: planet pair, aspect, date/period position and solar-house topic;
- recommendation: a practical next step selected by the actual aspect type;
- caution: an aspect-specific risk guardrail.

The guidance distinguishes conjunction, sextile, square, trine and opposition. Exact ingresses
and station changes receive separate topic-aware guidance. The composer uses event guidance
when present and retains reviewed fallback copy when an event does not supply it or no event
falls inside the period. Every event remains traceable through source_id.

This is deterministic editorial guidance, not a claim that one aspect guarantees an outcome.
It still requires review against real calculated previews. The preview contract currently
covers 12 signs × day/week/month; yearly forecasts are not part of this composer.


## Review traceability and primary transit — 2026-12-11

The deterministic composer keeps the selected event list in chronological order for the
overview, but chooses the highest-priority selected event (stable date/source-ID tie-break)
as the source of recommendation and caution. The review report identifies this event
explicitly; it does not silently use the earliest event in a multi-event month.

Each source-event reference carries the available calculation trace: planet keys/names,
aspect or transition, solar-house numbers and their mapped topics. The editorial report
prints the house mapping beside each source event so a reviewer can check the interpretation
against the calculated timeline.

Aspect guidance names both planetary roles as well as the aspect and activated house topics.
Editorial copy overrides are fallback-only: they may supply a reviewed fallback when no
qualifying transit exists, but cannot overwrite text composed from calculated transit events.
