# Sightline Vision OS Interoperability Specification

> **Sibling Platform:** `mehtama1234/sightline-vision-os`
> **Shared Contract:** Canonical SHA-256 `EvidenceBundle` v1.0.0 + Offline HMAC-SHA256 C2PA Provenance + `@mehtama1234/signal-desk-ui` Cascade Layers

---

## 1. Why Cross-Platform Interop Matters

Real-world spatial AI and digital-twin workflows bridge **perception** (Sightline Vision OS: `spatial`, `reflex`, `verify`, `studio`, `edge`) and **physical graphics & simulation** (Lumen Graphics OS: `surface`, `contact`, `shader`, `motion`, `twin`). Specifically, **Lumen Twin** (`POST /v1/twin/verify`) verifies OpenUSD/OpenPBR digital twins consumed by Sightline Spatial and Reflex pipelines.

By sharing one cryptographic Evidence Bundle envelope and one canonical hashing algorithm, any bundle produced by Lumen can be cryptographically verified by Sightline's `verify_evidence_bundle()` — and vice versa — with zero translation glue.

## 2. Shared Canonical JSON & SHA-256 Algorithm

Both platforms compute `bundle_sha256` with the exact same byte-for-byte deterministic function:

```python
def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"))

def compute_bundle_sha256(doc: dict[str, Any]) -> str:
    payload = {k: v for k, v in doc.items() if k != "bundle_sha256" and v is not None}
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()
```

## 3. Shared 12-Field Envelope + Domain Trace Extension

| Field | Shared Type / Constraint | Sightline Vision OS | Lumen Graphics OS |
|---|---|---|---|
| `schema_version` | `const: "1.0.0"` | `"1.0.0"` | `"1.0.0"` |
| `run_id` | `string` (`minLength: 4`) | `run-<product>-<hash8>` | `run-<product>-<hash8>` |
| `product` | `string` enum | `spatial \| studio \| verify \| reflex \| edge` | `surface \| contact \| shader \| motion \| twin` |
| `input_sha256` | `^[a-f0-9]{64}$` | Content-addressed input | Content-addressed geometry/scene asset |
| `bundle_sha256` | `^[a-f0-9]{64}$` | Canonical SHA-256 | Canonical SHA-256 (identical algorithm) |
| `fundamental_limit` | 6-value enum | Same 6 fundamental limits | Same 6 fundamental limits |
| `model_id` | `string` (`minLength: 2`) | Worker model identifier | Worker model identifier |
| `params_hash` | `^[a-f0-9]{64}$` | Canonical params SHA-256 | Canonical params SHA-256 |
| `c2pa_verified` | `boolean` | Offline HMAC-SHA256 C2PA | Offline HMAC-SHA256 C2PA |
| `gate_status` | 4-value enum | `PASS \| GATED_BLOCKED \| CALIBRATION_REQUIRED \| SAFE_HOLD` | Identical 4-value enum |
| `review_status` | 3-value enum | `draft_awaiting_meaning_review \| approved \| rejected` | Identical 3-value enum |
| `claims_allowed` | `boolean` | `false` until human review | `false` until human review |
| Domain trace | `object` (`additionalProperties: true`) | `cvpr_trace` | `siggraph_trace` (`pillar`, `subtheme`, `lab_receipt`, `source_sha256`) |
| Optional extensions | `object` / `string` | `metrics`, `grounded_claims` | `metrics`, `openusd_uri`, `c2pa_manifest`, `sightline_interop` |

## 4. Sightline Handoff Verification in Lumen Twin

When `POST /v1/twin/verify` receives an optional `sightline_bundle_sha256` (64 lowercase hex chars), Lumen Twin records a structured `sightline_interop` object inside its `EvidenceBundle`:

```json
{
  "peer_platform": "sightline-vision-os",
  "peer_schema_version": "1.0.0",
  "peer_bundle_sha256": "<64-hex>",
  "compatible_envelope": true
}
```

Because both schemas declare `"additionalProperties": true`, Sightline verifiers validate Lumen's envelope fields and canonical `bundle_sha256` without rejecting `siggraph_trace`, `openusd_uri`, or `sightline_interop`.

## 5. Authenticated durable graphics-chain exchange

`POST /v1/interop/sightline-graphics-chain` requires a bearer service credential and an `Idempotency-Key`. The receiver verifies the source envelope before looking up a replay, runs Surface → Contact → Shader → Motion → Twin, then atomically stores all five child bundles and the response. A repeated key with the same source digest and parameters returns the stored response; reusing a key with different parameters returns `409`.

`GET /v1/interop/evidence-bundles/{bundle_sha256}` retrieves a stored child by its digest and requires the same service credential. The receiver re-verifies the stored canonical hash before returning the object. Compose points `LUMEN_DATABASE_URL` at PostgreSQL 16; local unit tests can inject a SQLite repository for deterministic storage checks. Production deployments must use a managed secret and TLS, define retention/compaction, and protect the database with service-specific role grants.

Before accepting the Spatial root, Lumen also validates `fleet-spatial-v1` against its pinned local JSON Schema, checks that the source asset digest matches the bundle input, verifies the row-major little-endian float64 transform digest and invertibility, and rejects expired calibration. The schema copy must remain byte-identical to Sightline's `specs/contracts/fleet-spatial-v1.schema.json`.
