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


## Staging pipeline (dry-run by default)

```bash
python forecast_archive_pipeline.py \
  --input /tmp/forecast-preview.json \
  --archive /tmp/forecast_archive.json \
  --generated-at 2026-12-06T19:00:00+03:00 \
  --engine-version astro-engine-<version> \
  --editorial-version editorial-library-<version>
```

The command validates the full 36-record matrix (12 signs × day/week/month),
source-event types and dates, duplicate identities, provenance metadata, and
existing archive schema. Without `--write`, it reports the append plan and
does not create or modify any file.

A write requires an explicit `--write` flag. The pipeline refuses archive paths
named `horoscope.json` or `monthly_forecasts.json`. Re-running a batch whose
identities already exist is an error; the existing archive remains unchanged.
The staging command is not called by `daily_update.yml` or any other scheduled
workflow.

Example explicit staging write (use a temporary/staging path until separately
approved):

```bash
python forecast_archive_pipeline.py \
  --input /tmp/forecast-preview.json \
  --archive /tmp/forecast_archive.json \
  --generated-at 2026-12-06T19:00:00+03:00 \
  --engine-version astro-engine-<version> \
  --editorial-version editorial-library-<version> \
  --write
```