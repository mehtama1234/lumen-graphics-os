# ADR-001: Canonical Evidence Bundle Interoperability & Offline C2PA Provenance

- **Status:** Accepted
- **Date:** 2026-12-02
- **Applies To:** `specs/contracts/evidence-bundle.schema.json`, `packages/core/crypto.py`, `packages/core/c2pa.py`, `packages/products/*`

---

## Context

Lumen Graphics OS produces verifiable geometry, physics, relighting, motion, and digital-twin artifacts that must interoperate cleanly with our sibling platform **`mehtama1234/sightline-vision-os`** (especially for Lumen Twin ↔ Sightline Spatial/Reflex handoffs) while remaining 100% deterministic in air-gapped CI environments without external PKI or cloud HSMs.

## Decision

1. **Adopt the Exact Sightline Canonical JSON + SHA-256 Algorithm:**
   Every `EvidenceBundle` computes `bundle_sha256` by stripping `bundle_sha256` and any `None` values, serializing with `json.dumps(payload, sort_keys=True, separators=(",", ":"))`, and taking the lowercase hex SHA-256 digest.
2. **Preserve a Byte-Stable Shared Envelope and Local Product Extensions:**
   `specs/contracts/canonical-evidence-bundle.schema.json` is identical in Sightline and Lumen. It requires the 12 shared envelope fields (`schema_version: "1.0.0"`, `run_id`, `product`, `input_sha256`, `bundle_sha256`, `fundamental_limit`, `model_id`, `params_hash`, `c2pa_verified`, `gate_status`, `review_status`, `claims_allowed`) and a valid producer provenance trace: Sightline `cvpr_trace` or Lumen `siggraph_trace`. It keeps `"additionalProperties": true` for product-specific fields. Each repository's `evidence-bundle.schema.json` remains a stricter local product schema, not the cross-service envelope. Lumen validates inbound Sightline bundles and Sightline validates every bundle in the returned graphics chain against the shared schema as well as recomputing hashes.
3. **Deterministic Offline HMAC-SHA256 C2PA Manifests:**
   Every content-addressed asset registered via `POST /v1/assets` receives a deterministic HMAC-SHA256 `C2PAManifest` (`manifest_id`, `asset_sha256`, `claim_generator`, `issuer`, `actions`, `payload_digest`, `signature_hmac_sha256`, `verified`) keyed by `LUMEN_C2PA_SECRET` (defaulting to a deterministic offline CI secret). Any payload mutation fails verification and trips Invariant 1.
4. **Human-Review Lock by Default:**
   All generated bundles and research traces default to `review_status: "draft_awaiting_meaning_review"` and `claims_allowed: false` until an explicit human Meaning Review approves them.

## Consequences

- **Positive:** Byte-for-byte canonical-envelope and hash parity with `sightline-vision-os`; zero external network dependencies in CI; schema and tamper verification at the live service boundary.
- **Trade-off:** Production deployments requiring hardware-backed X.509 C2PA certificates must swap the HMAC signer in `packages/core/c2pa.py` behind the same `C2PAManifest` interface.
