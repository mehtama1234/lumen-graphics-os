"""Deterministic offline HMAC-SHA256 C2PA manifest signer and tamper-detecting verifier."""

from __future__ import annotations

import hashlib
import hmac
import os
from typing import Any

from packages.core.crypto import canonical_json, is_valid_sha256, sha256_text
from packages.core.models import C2PAManifest

DEFAULT_C2PA_SECRET = "lumen-graphics-os-offline-c2pa-v1"
DEFAULT_CLAIM_GENERATOR = "lumen-graphics-os/0.1.0"
DEFAULT_ISSUER = "Lumen Graphics OS Offline Provenance Authority"


def _resolve_secret(secret: str | None = None) -> bytes:
    raw = secret if secret is not None else os.environ.get("LUMEN_C2PA_SECRET", DEFAULT_C2PA_SECRET)
    return raw.encode("utf-8")


def _signing_envelope(
    asset_sha256: str,
    claim_generator: str,
    issuer: str,
    actions: list[str],
    metadata: dict[str, Any],
) -> dict[str, Any]:
    return {
        "asset_sha256": asset_sha256,
        "claim_generator": claim_generator,
        "issuer": issuer,
        "actions": list(actions),
        "metadata": dict(metadata),
    }


def sign_c2pa_manifest(
    asset_sha256: str,
    *,
    actions: list[str] | None = None,
    metadata: dict[str, Any] | None = None,
    claim_generator: str = DEFAULT_CLAIM_GENERATOR,
    issuer: str = DEFAULT_ISSUER,
    secret: str | None = None,
) -> C2PAManifest:
    """Create a deterministic offline HMAC-SHA256 signed C2PAManifest for an asset."""
    if not is_valid_sha256(asset_sha256):
        raise ValueError(f"asset_sha256 must be a valid 64-hex SHA-256 digest, got {asset_sha256!r}")

    action_list = list(actions) if actions is not None else ["c2pa.created", "lumen.pinned"]
    meta_dict = dict(metadata) if metadata is not None else {}

    envelope = _signing_envelope(
        asset_sha256=asset_sha256,
        claim_generator=claim_generator,
        issuer=issuer,
        actions=action_list,
        metadata=meta_dict,
    )
    canonical_payload = canonical_json(envelope)
    payload_digest = sha256_text(canonical_payload)
    signature = hmac.new(
        _resolve_secret(secret),
        canonical_payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    return C2PAManifest(
        manifest_id=f"c2pa-{payload_digest[:12]}",
        asset_sha256=asset_sha256,
        claim_generator=claim_generator,
        issuer=issuer,
        actions=action_list,
        metadata=meta_dict,
        payload_digest=payload_digest,
        signature_hmac_sha256=signature,
        verified=True,
    )


def verify_c2pa_manifest(
    manifest: C2PAManifest | dict[str, Any],
    *,
    expected_asset_sha256: str | None = None,
    secret: str | None = None,
) -> tuple[bool, list[str]]:
    """Verify an offline HMAC-SHA256 C2PAManifest and detect any tampering."""
    try:
        parsed = (
            manifest
            if isinstance(manifest, C2PAManifest)
            else C2PAManifest.model_validate(manifest)
        )
    except Exception as exc:  # pragma: no cover - defensive schema guard
        return False, [f"Invalid C2PAManifest structure: {exc}"]

    errors: list[str] = []

    if expected_asset_sha256 is not None and parsed.asset_sha256 != expected_asset_sha256:
        errors.append(
            f"asset_sha256 mismatch: expected {expected_asset_sha256}, got {parsed.asset_sha256}"
        )

    envelope = _signing_envelope(
        asset_sha256=parsed.asset_sha256,
        claim_generator=parsed.claim_generator,
        issuer=parsed.issuer,
        actions=parsed.actions,
        metadata=parsed.metadata,
    )
    canonical_payload = canonical_json(envelope)
    expected_digest = sha256_text(canonical_payload)
    if not hmac.compare_digest(parsed.payload_digest, expected_digest):
        errors.append("payload_digest mismatch (manifest content tampered)")

    expected_manifest_id = f"c2pa-{expected_digest[:12]}"
    if not hmac.compare_digest(parsed.manifest_id, expected_manifest_id):
        errors.append(
            f"manifest_id mismatch: expected {expected_manifest_id}, got {parsed.manifest_id}"
        )

    expected_sig = hmac.new(
        _resolve_secret(secret),
        canonical_payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(parsed.signature_hmac_sha256, expected_sig):
        errors.append("signature_hmac_sha256 verification failed")

    if not parsed.verified:
        errors.append("manifest verified flag is False")

    return len(errors) == 0, errors
