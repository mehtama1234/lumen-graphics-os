"""Canonical JSON serialization and SHA-256 Evidence Bundle cryptography (Sightline Interop v1.0.0)."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

import jsonschema

from packages.core.models import FUNDAMENTAL_LIMITS, SHA256_PATTERN, EvidenceBundle

_SHA256_RE = re.compile(SHA256_PATTERN)
CANONICAL_EVIDENCE_BUNDLE_SCHEMA = json.loads(
    (
        Path(__file__).resolve().parents[2]
        / "specs"
        / "contracts"
        / "canonical-evidence-bundle.schema.json"
    ).read_text(encoding="utf-8")
)
_CANONICAL_EVIDENCE_BUNDLE_VALIDATOR = jsonschema.Draft202012Validator(
    CANONICAL_EVIDENCE_BUNDLE_SCHEMA
)


def is_valid_sha256(value: Any) -> bool:
    """Return True iff value is a 64-character lowercase hexadecimal SHA-256 string."""
    return isinstance(value, str) and bool(_SHA256_RE.fullmatch(value))


def sha256_bytes(data: bytes) -> str:
    """Compute lowercase hexadecimal SHA-256 digest of raw bytes."""
    return hashlib.sha256(data).hexdigest()


def sha256_text(text: str) -> str:
    """Compute lowercase hexadecimal SHA-256 digest of UTF-8 text."""
    return sha256_bytes(text.encode("utf-8"))


def canonical_json(payload: Any) -> str:
    """Serialize payload into deterministic canonical JSON (sorted keys, compact separators)."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"))


def compute_params_hash(params: dict[str, Any]) -> str:
    """Compute canonical SHA-256 hash of a parameter dictionary."""
    return sha256_text(canonical_json(params))


def compute_bundle_sha256(doc: dict[str, Any]) -> str:
    """Compute canonical bundle_sha256 excluding 'bundle_sha256' and top-level None values."""
    payload = {k: v for k, v in doc.items() if k != "bundle_sha256" and v is not None}
    return sha256_text(canonical_json(payload))


def build_evidence_bundle(doc: dict[str, Any]) -> EvidenceBundle:
    """Build and validate a canonical EvidenceBundle with computed bundle_sha256."""
    payload: dict[str, Any] = {
        k: v for k, v in doc.items() if k != "bundle_sha256" and v is not None
    }
    payload.setdefault("schema_version", "1.0.0")
    payload.setdefault("review_status", "draft_awaiting_meaning_review")
    payload.setdefault("claims_allowed", False)
    payload["bundle_sha256"] = compute_bundle_sha256(payload)
    return EvidenceBundle.model_validate(payload)


def verify_evidence_bundle(bundle: EvidenceBundle | dict[str, Any]) -> tuple[bool, list[str]]:
    """Verify canonical SHA-256 digest and required cryptographic invariants of an EvidenceBundle."""
    if isinstance(bundle, EvidenceBundle):
        doc = bundle.model_dump(mode="json", exclude_none=True)
    else:
        doc = {k: v for k, v in bundle.items() if v is not None}

    errors: list[str] = []

    if doc.get("schema_version") != "1.0.0":
        errors.append(f"Unsupported schema_version: {doc.get('schema_version')!r}")

    for field_name in ("input_sha256", "params_hash", "bundle_sha256"):
        if not is_valid_sha256(doc.get(field_name)):
            errors.append(f"Invalid SHA-256 for {field_name}: {doc.get(field_name)!r}")

    fundamental_limit = doc.get("fundamental_limit")
    if fundamental_limit not in FUNDAMENTAL_LIMITS:
        errors.append(f"Invalid fundamental_limit: {fundamental_limit!r}")

    if not isinstance(doc.get("c2pa_verified"), bool):
        errors.append("c2pa_verified must be a boolean")

    siggraph_trace = doc.get("siggraph_trace")
    cvpr_trace = doc.get("cvpr_trace")
    if isinstance(siggraph_trace, dict):
        if not is_valid_sha256(siggraph_trace.get("source_sha256")):
            errors.append("Invalid siggraph_trace.source_sha256")
    elif isinstance(cvpr_trace, dict):
        if not all(isinstance(cvpr_trace.get(key), str) and cvpr_trace[key] for key in ("pillar", "subtheme", "lab_receipt")):
            errors.append("Invalid cvpr_trace provenance object")
    else:
        errors.append("Missing or invalid research trace object")

    expected = compute_bundle_sha256(doc)
    actual = doc.get("bundle_sha256")
    if actual != expected:
        errors.append(f"bundle_sha256 mismatch: expected {expected}, got {actual}")

    return len(errors) == 0, errors


def verify_canonical_evidence_bundle(
    bundle: EvidenceBundle | dict[str, Any],
) -> tuple[bool, list[str]]:
    """Validate the platform-neutral Evidence Bundle envelope and provenance shape."""
    if isinstance(bundle, EvidenceBundle):
        doc = bundle.model_dump(mode="json", exclude_none=True)
    else:
        doc = {key: value for key, value in bundle.items() if value is not None}
    errors = sorted(
        error.message for error in _CANONICAL_EVIDENCE_BUNDLE_VALIDATOR.iter_errors(doc)
    )
    return not errors, errors
