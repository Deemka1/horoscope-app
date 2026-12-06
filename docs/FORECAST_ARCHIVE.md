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


## Off-site backup to Cloudflare R2

A separate GitHub Actions workflow can copy a reviewed archive to Cloudflare R2
using the S3-compatible API. It runs weekly (Sunday 03:17 UTC) and can also be
started manually from **Actions → Forecast Archive Off-site Backup → Run workflow**.
Every run writes to a new UTC timestamped object prefix; it never overwrites an
older backup. The archive, SHA-256 file and JSON manifest are uploaded together.

### One-time setup

1. In Cloudflare, open **R2 Object Storage** and create a bucket (for example
   `astro-forecast-backups`). Keep the bucket private.
2. Create an R2 API token with **Object Read & Write** permission limited to
   this bucket. Do not use account-wide admin credentials.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions**
   and add these repository secrets:

   - `R2_ACCOUNT_ID` — Cloudflare account ID.
   - `R2_ACCESS_KEY_ID` — access key from the R2 token.
   - `R2_SECRET_ACCESS_KEY` — secret key from the R2 token.
   - `R2_BUCKET` — bucket name.

4. After the approved archive `forecast_archive.json` exists in the repository,
   run the workflow manually once and confirm that all three objects appear in
   the private bucket under `astro-forecast-archive/<UTC timestamp>/`.

If secrets are not configured, scheduled runs safely skip with a warning;
manual runs fail with a clear setup error. If the archive file does not exist,
the workflow skips without uploading anything. No archive is generated,
approved, or published by this backup workflow.

### Restore drill

Download the three objects from one timestamped folder, then verify the
checksum before using the existing restore helper:

```bash
sha256sum --check forecast_archive.json.sha256
python - <<'PY'
from forecast_archive_backup import create_backup, restore_backup
create_backup("forecast_archive.json", "offsite-download.zip")
restore_backup("offsite-download.zip", "restore/forecast_archive.json")
PY
```

Compare the manifest SHA-256 with the checksum output. Restore only to a separate
path; the helper refuses the production frontend JSON filenames.

**Cost and retention:** Cloudflare R2 has a free usage allowance, but usage can
exceed it. Check the current Cloudflare pricing and usage dashboard before
relying on it. Keep the bucket private and set a lifecycle/retention rule only
after deciding how long historical forecast records must be retained. The
workflow itself does not delete old backups. This workflow is not operational
until the four GitHub secrets are configured and a first manual upload succeeds.
