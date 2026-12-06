"""Hash-bound editorial approval manifests for forecast archive writes."""
from __future__ import annotations

import hashlib
from datetime import datetime
from typing import Any

from forecast_archive import forecast_key

APPROVAL_SCHEMA_VERSION = 1


def preview_digest(raw_preview: bytes) -> str:
    return hashlib.sha256(raw_preview).hexdigest()


def build_approval_template(forecasts: list[dict[str, Any]], digest: str) -> dict[str, Any]:
    """Create a pending manifest; no forecast is approved by default."""
    return {
        "schema_version": APPROVAL_SCHEMA_VERSION,
        "status": "pending",
        "preview_sha256": digest,
        "reviewer": "",
        "reviewed_at": "",
        "forecasts": {
            forecast_key(item): {"approved": False, "notes": ""}
            for item in forecasts
        },
    }


def validate_approval_manifest(
    manifest: dict[str, Any],
    *,
    digest: str,
    forecasts: list[dict[str, Any]],
) -> dict[str, Any]:
    """Require explicit approval of every exact forecast in the hashed preview."""
    if not isinstance(manifest, dict) or manifest.get("schema_version") != APPROVAL_SCHEMA_VERSION:
        raise ValueError("Unsupported or malformed approval manifest")
    if manifest.get("status") != "approved":
        raise ValueError("Editorial approval status must be 'approved'")
    if manifest.get("preview_sha256") != digest:
        raise ValueError("Approval manifest does not match this preview SHA-256")
    reviewer = manifest.get("reviewer")
    if not isinstance(reviewer, str) or not reviewer.strip():
        raise ValueError("Approval reviewer must be a non-empty name or identifier")
    reviewed_at = manifest.get("reviewed_at")
    if not isinstance(reviewed_at, str) or not reviewed_at.strip():
        raise ValueError("Approval reviewed_at must be an ISO 8601 timestamp")
    try:
        timestamp = datetime.fromisoformat(reviewed_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("Approval reviewed_at must be an ISO 8601 timestamp") from exc
    if timestamp.tzinfo is None or timestamp.utcoffset() is None:
        raise ValueError("Approval reviewed_at must include a timezone offset")

    approvals = manifest.get("forecasts")
    if not isinstance(approvals, dict):
        raise ValueError("Approval manifest forecasts must be an object")
    expected = {forecast_key(item) for item in forecasts}
    actual = set(approvals)
    if actual != expected:
        missing = sorted(expected - actual)
        extra = sorted(actual - expected)
        raise ValueError(f"Approval coverage mismatch; missing={missing}, extra={extra}")
    for key in sorted(expected):
        entry = approvals[key]
        if not isinstance(entry, dict) or entry.get("approved") is not True:
            raise ValueError(f"Forecast has not been explicitly approved: {key}")
        notes = entry.get("notes", "")
        if not isinstance(notes, str):
            raise ValueError(f"Approval notes must be text: {key}")
    return {
        "reviewer": reviewer.strip(),
        "reviewed_at": reviewed_at,
        "approved_forecasts": len(expected),
        "preview_sha256": digest,
    }
