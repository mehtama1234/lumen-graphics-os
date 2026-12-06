# Unified Visual & Graphics Intelligence Fleet

**Status:** Draft for Meaning Review; `claims_allowed: false` until an owner accepts or revises it.
**Scope:** Sightline Vision OS, Lumen Graphics OS, and the shared Signal Desk UI.
**Purpose:** Define the platform destination and a release path that can be pursued one independently verifiable end-to-end slice at a time.

## North Star

Build one reality engine that lets people and machines move from a real observation to a useful, editable digital scene, challenge that scene against physical and visual constraints, and make only the actions supported by evidence.

The engine is a closed loop:

```text
Observe → Ground → Construct → Challenge → Decide → Review → Learn
   │        │         │          │         │        │        └─ update models and fixtures only from reviewed evidence
   │        │         │          │         │        └─ explain what passed, failed, and remains unknown
   │        │         │          │         └─ SAFE_HOLD or bounded action
   │        │         │          └─ geometry, contact, material, motion, and render gates
   │        │         └─ editable, versioned OpenUSD/OpenPBR scene
   │        └─ calibration, coordinates, identity, and provenance
   └─ capture, source hashes, and uncertainty
```

Sightline owns capture, spatial grounding, claims, policy timing, local safety, and adversarial review. Lumen owns editable scene construction and independent geometry, contact, motion, material, and rendering checks. Signal Desk presents the same evidence and controls in a coherent operator workspace. No product can turn another product's failed hard gate into a pass by averaging scores or hiding the failure in a UI.

## The evidence path

The vertical slice is a real, testable handoff—not a diagram or a shared vocabulary:

1. **Sightline Spatial** captures or imports a source, hashes its bytes, records calibration and coordinate transforms, and emits a canonical evidence bundle. A missing bounding box, failed swap test, stale calibration, or out-of-limit reprojection blocks downstream claims.
2. **Lumen Surface** constructs editable geometry and material references from the pinned source. The input digest, source bundle digest, transform and all generated assets remain linked. Non-manifold geometry blocks the chain.
3. **Lumen Contact, Shader, Motion and Twin** challenge the scene using independent gates: zero penetration, bounded energy drift, conserved flux, a 16.6 ms frame budget, bounded foot skate, valid joints, and perceptual color error within the documented limits. A failed gate remains visible and machine-readable.
4. **Sightline Reflex** evaluates the proposed action using grounded state and hard latency/kinematic limits. A missed budget or kinematic violation yields `SAFE_HOLD`; a graphics pass is not itself authorization to act.
5. **Sightline Shield and Verify** inspect the evidence and claims for tampering, prompt injection, unsupported statements and lineage gaps. `claims_allowed` remains false until the required human Meaning Review is complete.
6. **Signal Desk** lets an operator inspect source, transform, scene, gate results, lineage, uncertainty, safety decision and review status without reconstructing the story from separate tools.

Every hop carries the original source digest and canonical bundle digest. Each child binds its parent digest; verifiers independently recompute hashes and validate schema and gate fields. Authorization is enforced by service identity and tenant-scoped indexes; a content digest proves byte identity, never access rights.

## Fleet boundaries and interfaces

| Boundary | Owner | Contract |
|---|---|---|
| Capture and calibration | Sightline Spatial | Pinned source bytes, calibration evidence, transform digest, coordinate frame, expiry, uncertainty, and hard calibration outcome |
| Scene construction | Lumen Surface | Editable scene/asset references, source lineage, OpenUSD/OpenPBR representation, geometry and material evidence |
| Independent challenge | Lumen Contact/Shader/Motion/Twin | Product-specific measurements and non-compensatory gate outcomes; no inferred pass when evidence is absent |
| Action authorization | Sightline Reflex | Grounded policy input, System-1/System-2 timing, kinematic limits, and `SAFE_HOLD` on any hard breach |
| Provenance and threat review | Sightline Verify/Shield | Canonical digest verification, lineage, C2PA state, claim support, prompt-injection and tamper findings |
| Operator experience | Signal Desk | Shared `@mehtama1234/signal-desk-ui` tokens and `./vision` primitives, keyboard access, responsive layouts, and visible gate/review states |
| Durable evidence | Each service, with shared semantics | Portable canonical SHA-256 envelope; server-side identity/tenant authorization; immutable private content storage; explicit retention and audit policy |

The Evidence Bundle is the cross-repository envelope. Service APIs may add typed, versioned domain contracts, but must not silently rewrite signed source evidence. Any shared schema change is reviewed in both producers and consumers, pinned by source commit and hash, and covered by compatibility tests. Idempotency keys, asset indexes, replay records and lineage lookups are scoped to verified identity; tenant identity is never accepted from a request field or header.

## Operator studio

The studio should feel like one workbench with product-specific tools, not three independently styled dashboards. Signal Desk owns tokens, cascade layers, accessible controls, shared evidence/provenance views and reusable spatial/graphics primitives. Sightline and Lumen own domain workflows and data fetching. Product-local controls are justified only when they encode a real domain interaction that cannot be expressed by an existing primitive.

Target shared graphics primitives include an OpenUSD scene/asset inspector, a contact and motion trace view, and a relighting scrubber. Add them only with a documented interaction model, keyboard and screen-reader behavior, deterministic fixtures, and consuming applications. Migrate duplicated UI only after the published package is pinned by immutable commit and both apps pass type, build, size, accessibility and desktop/mobile end-to-end gates.

### Provenance inspector migration contract

The current shared `ProvenanceDrawer` is a useful visual primitive, but it is not yet a drop-in replacement for either product's full evidence inspector. Its current interface names a CVPR subtheme and assembles a reduced JSON view from display props. Lumen's inspector must retain its SIGGRAPH trace, gate scorecard and research receipt, and its JSON preview must show the exact canonical backend `EvidenceBundle` (including domain extensions) rather than a reconstructed summary. Sightline must likewise retain its own domain trace and policy findings. A shared presentation component must not imply that a display summary is the signed or hashed source document.

The next safe shared-package slice is an additive, backwards-compatible contract that accepts an explicit trace label/value and an opaque canonical bundle payload while continuing to render the common hash chain, review lock, C2PA state and Why-Ladder. Product consumers own the tabs and domain-specific gate/receipt sections; the shared component owns common provenance presentation and copy/download behavior. Acceptance requires tests proving the JSON bytes/fields presented are from the supplied canonical payload, source-specific labels remain truthful, `claims_allowed` and review state are not inferred, and existing Sightline/Lumen gate content remains visible. The change must be designed on the Signal Desk canvas, published from a clean package worktree, pinned by immutable commit in both consumers, then verified with each consumer's frontend, accessibility and end-to-end gates. Until that full slice is ready, keep the current Lumen and Sightline inspectors; do not swap in the drawer by adapting away domain evidence.

## Runtime topology

The portable default is a one-command local stack: PostgreSQL 16 with pgvector, Sightline API, Lumen API, and the unified web studio, with health checks, migrations, isolated named volumes and mock/local CPU workers. `docker compose up` must not require a paid model API or GPU. Tests and demos use synthetic or published fixtures, never production data.

Production builds on the same contracts with separately deployable services, private object storage (S3/R2), PostgreSQL, workload identity, secret rotation, TLS, OpenTelemetry, structured audit events, bounded queues, retention, backup/restore and a cost governor for GPU seconds. GPU workers are swappable adapters selected by configuration; canonical hashing, authorization and hard safety gates stay in the deterministic control plane. Modal, Ray or another GPU scheduler is an adapter decision after a measured workload and cost profile, not a prerequisite to local correctness.

Tenant readiness requires a trusted issuer and audience, server-side principal-to-tenant membership source, separate service identities, scoped SQL access, private bucket policy and tested rotation/revocation. Legacy unowned rows remain inaccessible in an `unassigned` scope until an authoritative mapping exists. A shared-secret capability can restrict a route but is not a tenant system.

## Build, adopt, and moat

- **Adopt:** OpenUSD/OpenPBR, PostgreSQL/pgvector, standard OIDC/workload identity, object-store APIs, OpenTelemetry and established GPU schedulers. Avoid rebuilding commodity formats and infrastructure.
- **Build:** Canonical evidence and lineage, cross-product contracts, deterministic Zero-GPU fixtures, independent geometric/physical/safety gates, replayable interop, tenant authorization, and the operator review workflow.
- **Moat:** A growing corpus of reviewed, source-pinned reality-to-simulation evidence; calibrated failure cases; policy outcomes linked to physical challenge results; reproducible test fixtures; and operator decisions that improve coverage without weakening gates. Research concentration guides which adapters and experiments to test; it does not stand in for product evidence.

## Execution plan

Deliver one vertical slice per wave. Each wave ends with a clean-clone command, a published immutable commit, machine-readable evidence and a short operator-visible outcome.

1. **Contract and boundary foundation:** Freeze the shared bundle/lineage contract; require auth on all asset routes; implement verified identity-to-tenant resolution and tenant-scoped asset, lineage and idempotency indexes; migrate unowned rows safely; prove anonymous and cross-tenant denial. Configure issuer, service identity and private bucket policies for deployment.
2. **Reality handoff:** Finish Sightline Spatial → Lumen Surface/Contact/Shader/Motion/Twin → Sightline Reflex/Verify/Shield through the live APIs. Test canonical bytes, Merkle ancestry, retries, tampered digest, stale calibration, each hard-gate failure and `SAFE_HOLD` across both services.
3. **Operator workflow:** Pin the shared Signal Desk package in both apps, replace duplicate components, add the highest-value graphics primitives, and pass typecheck, production build, bundle budget, axe, keyboard review, desktop `1280x800` and mobile `390x844` E2E in light and dark themes.
4. **One-command demo:** Ship Compose with PostgreSQL/pgvector, both APIs and the studio. Prove clean start, migrations, seeded demo fixture, offline mock/local worker operation, health, cross-service handoff and teardown without GPU or paid keys.
5. **Release operations:** Run clean-clone and hosted CI on the published commits; validate security boundaries, backups/restores, observability, latency/error budgets, failure recovery, retention and cost limits. Close each risk or record an explicit owner acceptance and limit.

## Release completion evidence

The fleet is release-ready only when every gate has reproducible evidence from a clean published commit and hosted CI:

- cross-repo canonical SHA-256 and Merkle verification, plus tamper and replay tests;
- all physics, rendering, calibration, grounding, policy timing, security and provenance hard gates;
- anonymous rejection and a PostgreSQL/object-store cross-tenant matrix, including migration and restore behavior;
- all Python and UI tests, type checks, lint, builds, budget checks, offline run and supported accessibility checks;
- Compose clean start and end-to-end demo, desktop/mobile behavior, and no console/page errors;
- hosted CI green, with no secret/credential guard silently skipped;
- documented operational/security limits closed or explicitly accepted by a named owner.

## Five-rung explanation

- **What changes:** Evidence from capture, scene construction, physics/render challenge, policy and review becomes one linked workflow.
- **Why it helps:** Every handoff carries the exact bytes and parent decision, so a downstream service can verify what it received and which check produced the result.
- **Why that matters:** The fundamental limit is a **boundary constraint**: an unverified transform, shared digest or plausible frame cannot establish what belongs to whom or whether an action is safe.
- **Simple picture:** Treat each operation like a sealed parcel with a numbered receipt; the receiver checks the seal, the sender and the contents before using it.
- **Disproof test:** Change one input byte, calibration transform, parent digest, tenant identity or hard-gate metric. If any service still reports a valid lineage or actionable pass, this design claim is false.

## Source and claim boundary

This document states the intended architecture; it does not claim that the fleet already meets it. Source context is the repository-owned Lumen/Sightline specifications plus the pinned SIGGRAPH and CVPR research repositories. Individual product claims remain drafts until their exact source hashes, review status and Meaning Review are recorded in their own evidence bundles. The current Lumen tenant contract still awaits identity-provider and membership-source implementation; see [Tenant Identity and Asset Access Contract](TENANT-IDENTITY-CONTRACT.md).
