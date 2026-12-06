# Forecast archive and publication safety

Status: append-only archive primitive implemented; not yet connected to production.

## Identity and immutability

A forecast record is identified by the tuple:

- zodiac sign;
- period type (day, week, month);
- period start date;
- period end date.

The archive stores the composed forecast plus generation timestamp, calculation-engine version, and editorial-library version. A second write with the same identity is rejected, even if its text differs. A correction therefore requires an explicit, separately reviewed versioning policy; the normal scheduled job cannot silently replace a published record.

## Atomicity and validation

The archive writer validates required copy, sign/period/date identity, and unique source event IDs. It writes a complete new JSON document to a temporary sibling file and atomically replaces the archive. A failed validation or duplicate key leaves the previous archive byte-for-byte unchanged.

## Current safety boundary

This change adds only a storage primitive and tests. It does not:
- run on a schedule;
- write any forecast data;
- alter `horoscope.json` or `monthly_forecasts.json`;
- change the frontend or service-worker cache;
- disable the existing daily workflow.

Before enabling it, the preview pipeline must pass editorial review and the archive needs a migration/cutover plan, retention strategy, and rollback test. The first production write should be a deliberate one-time seed of approved forecasts, not an automatic overwrite of existing content.
