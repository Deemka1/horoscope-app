# Forecast aspect-copy diversity audit

## Scope

Reviewed the non-publishing candidate preview for 2026-12-07: 36 forecasts (12 signs × day/week/month). Production JSON, archive data, and scheduled publishing were not changed.

## Findings

- Forecast recommendations and cautions are not dominated by exact duplicates in this 36-item sample.
- The repeated structure is concentrated in transit-event interpretation. The same sky event naturally appears for multiple signs, but the previous composer offered only two sentence patterns per aspect.
- That made otherwise sign-specific house topics sit inside nearly identical sentence frames, especially for the Moon–Mercury conjunction, Venus–Mars sextile, and Moon–Mars square used in this preview.
- The problem is editorial variety, not astronomical data: event identities, dates, aspect names, and house topics remain the source of truth.

## Change

Expanded each aspect from two to four concise Russian sentence patterns. The deterministic selector remains stable: identical input still produces identical copy, while a larger set of patterns reduces the mechanical feel across signs. No event selection, ranking, timing, house mapping, fallback copy, or publishing behavior was changed.

## Guardrails

- No production forecast JSON was edited.
- No forecast archive was written or seeded.
- No approval manifest was completed.
- The scheduled workflow remains unchanged and disabled for the new engine.
- The four recommendation candidates from PR #195 remain separate and pending editorial approval.
