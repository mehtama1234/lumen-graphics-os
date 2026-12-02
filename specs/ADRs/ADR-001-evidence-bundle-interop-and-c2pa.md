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
2. **Preserve All 12 Shared Envelope Fields + Extensible Schema:**
   `specs/contracts/evidence-bundle.schema.json` requires the exact 12 shared envelope fields (`schema_version: "1.0.0"`, `run_id`, `product`, `input_sha256`, `bundle_sha256`, `fundamental_limit`, `model_id`, `params_hash`, `c2pa_verified`, `gate_status`, `review_status`, `claims_allowed`) plus `siggraph_trace` (`pillar`, `subtheme`, `lab_receipt`, `source_sha256`), and keeps `"additionalProperties": true` so Sightline and Lumen verifiers can validate each other's envelopes without schema rejection.
3. **Deterministic Offline HMAC-SHA256 C2PA Manifests:**
   Every content-addressed asset registered via `POST /v1/assets` receives a deterministic HMAC-SHA256 `C2PAManifest` (`manifest_id`, `asset_sha256`, `claim_generator`, `issuer`, `actions`, `payload_digest`, `signature_hmac_sha256`, `verified`) keyed by `LUMEN_C2PA_SECRET` (defaulting to a deterministic offline CI secret). Any payload mutation fails verification and trips Invariant 1.
4. **Human-Review Lock by Default:**
   All generated bundles and research traces default to `review_status: "draft_awaiting_meaning_review"` and `claims_allowed: false` until an explicit human Meaning Review approves them.

## Consequences

- **Positive:** Byte-for-byte hash parity with `sightline-vision-os`; zero external network dependencies in CI; instant tamper detection on fixtures and live API responses.
- **Trade-off:** Production deployments requiring hardware-backed X.509 C2PA certificates must swap the HMAC signer in `packages/core/c2pa.py` behind the same `C2PAManifest` interface.
