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


## Editorial review and approval gate

Before a forecast batch can be written, create a review pack from the exact preview bytes:

```bash
python forecast_review.py \
  --input /tmp/forecast-preview.json \
  --report /tmp/forecast-review.md \
  --approval-template /tmp/forecast-approval.json
```

The Markdown report contains all 36 forecasts, their period boundaries, composition type,
and source-event references. The JSON template starts with `status: pending` and every
forecast marked `approved: false`. Review each forecast, record any notes, and only after
the full editorial review set the manifest status to `approved`, fill in `reviewer` and
a timezone-aware `reviewed_at`, and mark all 36 exact forecast keys approved.

The manifest is bound to the SHA-256 digest of the original preview file bytes. Any edit,
reformatting, regeneration, or substitution of the preview invalidates the approval and
requires a new review. The writer also rejects missing approvals, partial coverage,
unknown/extra forecast keys, missing reviewer identity, and timestamps without a timezone.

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

A write requires both an explicit `--write` flag and an approval manifest passed with `--approval /path/to/approval.json`. The manifest must approve every forecast and match the exact preview SHA-256. The pipeline refuses archive paths
named `horoscope.json` or `monthly_forecasts.json`. Re-running a batch whose
identities already exist is an error; the existing archive remains unchanged.
The staging command is not called by `daily_update.yml` or any other scheduled
workflow. CI also uploads a review pack and a pending (not approved) manifest for
human inspection; CI-generated approval fixtures are used only in isolated temporary tests.

Example explicit staging write (use a temporary/staging path until separately
approved):

```bash
python forecast_archive_pipeline.py \
  --input /tmp/forecast-preview.json \
  --archive /tmp/forecast_archive.json \
  --generated-at 2026-12-06T19:00:00+03:00 \
  --engine-version astro-engine-<version> \
  --editorial-version editorial-library-<version> \
  --approval /tmp/forecast-approval-approved.json \
  --write
```

## Verified backup and restore

The archive has a separate backup helper. It is not called by the scheduled publisher and does not create a production archive.

Create a checksum-protected ZIP backup of an existing archive:

```bash
python - <<'PY'
from forecast_archive_backup import create_backup
print(create_backup("/path/to/forecast_archive.json", "/path/to/backups/forecast_archive-YYYY-MM-DD.zip"))
PY
```

Restore a backup to a separate archive file (never directly over the production frontend JSON files):

```bash
python - <<'PY'
from forecast_archive_backup import restore_backup
print(restore_backup("/path/to/backups/forecast_archive-YYYY-MM-DD.zip", "/path/to/restore/forecast_archive.json"))
PY
```

The bundle contains the exact archive bytes and a manifest with SHA-256 and record count. Restore verifies bundle structure, checksum, manifest and archive schema before writing. The destination is replaced atomically only after all checks pass; a damaged backup leaves an existing destination unchanged. Restoring to `horoscope.json` or `monthly_forecasts.json` is refused.

CI tests backup/restore round-trip byte equality, checksum tampering, malformed archives, missing/damaged backups and protected production targets. These tests use temporary directories only.

**Operational limitation:** this is a verified local backup/restore primitive, not an automated off-site backup policy. No real archive currently exists or is seeded by this change. Before production cutover, choose an independent storage destination/retention policy and perform a restore drill from that separate copy.
