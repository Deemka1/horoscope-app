"""Verified backup and restore helpers for the append-only forecast archive.

Backups are ZIP bundles containing the exact archive bytes and a SHA-256 manifest.
Restore validates the bundle and archive schema before atomically replacing a
separate archive destination. Production frontend JSON files are never targets.
"""
from __future__ import annotations

import hashlib
import json
import os
import tempfile
import zipfile
from pathlib import Path
from typing import Any

BACKUP_SCHEMA_VERSION = 1
ARCHIVE_MEMBER = "forecast_archive.json"
MANIFEST_MEMBER = "manifest.json"
PROTECTED_FILENAMES = {"horoscope.json", "monthly_forecasts.json"}


def _validate_archive_bytes(raw: bytes) -> dict[str, Any]:
    try:
        archive = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Forecast archive is not valid UTF-8 JSON") from exc
    if (
        not isinstance(archive, dict)
        or archive.get("schema_version") != 1
        or not isinstance(archive.get("records"), dict)
    ):
        raise ValueError("Unsupported or malformed forecast archive")
    return archive


def _atomic_write(path: Path, payload: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(
        prefix=path.name + ".", suffix=".tmp", dir=path.parent
    )
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except FileNotFoundError:
            pass
        raise


def create_backup(archive_path: str | Path, backup_path: str | Path) -> dict[str, Any]:
    """Create an atomic, checksum-protected ZIP backup of an existing archive."""
    source = Path(archive_path)
    destination = Path(backup_path)
    if not source.is_file():
        raise ValueError("Forecast archive does not exist")
    if source.resolve() == destination.resolve():
        raise ValueError("Backup destination must differ from archive source")

    raw = source.read_bytes()
    archive = _validate_archive_bytes(raw)
    manifest = {
        "schema_version": BACKUP_SCHEMA_VERSION,
        "archive_member": ARCHIVE_MEMBER,
        "archive_sha256": hashlib.sha256(raw).hexdigest(),
        "record_count": len(archive["records"]),
    }
    import io

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        bundle.writestr(ARCHIVE_MEMBER, raw)
        bundle.writestr(
            MANIFEST_MEMBER,
            json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"),
        )
    payload = buffer.getvalue()
    _atomic_write(destination, payload)
    return {
        "backup_path": str(destination),
        "archive_sha256": manifest["archive_sha256"],
        "record_count": manifest["record_count"],
        "backup_bytes": len(payload),
    }


def restore_backup(backup_path: str | Path, destination_path: str | Path) -> dict[str, Any]:
    """Verify a backup and atomically restore it to a separate archive file."""
    backup = Path(backup_path)
    destination = Path(destination_path)
    if not backup.is_file():
        raise ValueError("Forecast archive backup does not exist")
    if destination.name in PROTECTED_FILENAMES:
        raise ValueError(f"Refusing to restore over protected production file: {destination.name}")
    if backup.resolve() == destination.resolve():
        raise ValueError("Restore destination must differ from backup file")

    try:
        with zipfile.ZipFile(backup, "r") as bundle:
            names = bundle.namelist()
            if sorted(names) != sorted([ARCHIVE_MEMBER, MANIFEST_MEMBER]):
                raise ValueError("Backup bundle contains unexpected or missing files")
            raw = bundle.read(ARCHIVE_MEMBER)
            manifest = json.loads(bundle.read(MANIFEST_MEMBER).decode("utf-8"))
    except (OSError, zipfile.BadZipFile, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Forecast archive backup is damaged or unreadable") from exc

    if not isinstance(manifest, dict) or manifest.get("schema_version") != BACKUP_SCHEMA_VERSION:
        raise ValueError("Unsupported or malformed forecast archive backup manifest")
    digest = hashlib.sha256(raw).hexdigest()
    if manifest.get("archive_member") != ARCHIVE_MEMBER or manifest.get("archive_sha256") != digest:
        raise ValueError("Forecast archive backup checksum mismatch")

    archive = _validate_archive_bytes(raw)
    record_count = len(archive["records"])
    if manifest.get("record_count") != record_count:
        raise ValueError("Forecast archive backup record count mismatch")

    _atomic_write(destination, raw)
    return {
        "restored_path": str(destination),
        "archive_sha256": digest,
        "record_count": record_count,
        "restored_bytes": len(raw),
    }
