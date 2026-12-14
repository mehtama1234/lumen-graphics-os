# ADR-005: Lumen Adaptive Graphics Surgeon & Cross-Task CSG Skill Bank

- **Status:** Accepted
- **Date:** 2026-12-14
- **Applies To:** `packages/products/surface/adaptive_csg_surgeon.py`, `apps/api/main.py`, `specs/contracts/openapi.yaml`, `apps/web/src/components/AdaptiveCsgSurgeonPanel.tsx`, `apps/web/src/views/ProceduralCsgView.tsx`
- **Research Grounding:** `arXiv:2608.26238` (*Procedura*), `arXiv:2612.06105` (*DuetCrafter*), `arXiv:2612.06322` (*Agentic Geometric Perception*), `arXiv:2603.09968` (*ReCoSplat* → Lumen Surface handoff), and Sightline `ADR-007` (3-Tier Adaptive Compute Router + Anti-Degradation Guard parity).

## Context

In Lumen Surface, every incoming scan or parametric assembly must satisfy **Invariant 2** (zero non-manifold edges, `non_manifold_edges == 0`, and OpenPBR energy conservation, `brdf_energy_max <= 1.0`) before entering real-time Lumen Contact or Lumen Shader stages. Running an iterative coding agent on every routine watertight scan wastes compute budget and stalls interactive authoring. Conversely, fixed reconstruction kernels fail on recurring cross-task defects — open seams, specular albedo energy blowups, disconnected hinge mates, and ReCoSplat pose-drift voxel handoffs — or risk overwriting a valid baseline mesh with a degraded candidate repair.

## 5-Rung Why-Ladder

1. **`what_changed`:** Insert a deterministic 3-Tier Adaptive Compute Router, a SHA-256-verified Cross-Task Graphics Skill Bank, a hardened Python AST sandbox, and a non-compensatory Anti-Degradation Guard in front of Lumen Surface repair execution.
2. **`why_it_helps`:** Routine watertight inputs exit through compiled geometry checks at ~12 ms with zero agent calls, recurring failure signatures execute a pre-verified operator chain from the Skill Bank at ~35 ms after digest and AST checks, and novel failures run bounded agentic synthesis whose candidate cannot overwrite the baseline unless AST, Invariant 2, and millimeter error checks all pass.
3. **`why_that_matters` (`fundamental_limit: waiting_or_movement`):** Eliminates unnecessary agent search wait time on already-clean or previously solved failure classes while preventing unverified candidate patches from corrupting pinned geometry baselines.
4. **`simple_picture`:** A surgical workshop with three lanes: clean parts pass straight through a go/no-go gauge, familiar defects go to a labeled jig drawer with stamped checksums, and an unfamiliar crack goes to a master machinist whose patch is measured against the original part before replacing it.
5. **`disproof_test`:** Send a watertight scan (`non_manifold_edges == 0`, `brdf_energy_max <= 1.0`) and observe Tier 1 (`agent_compute_ms == 0`); send a known `non_manifold_seam` and observe Tier 2 Skill Bank match; send a candidate patch with `brdf_energy_max == 1.38` or `candidate_error_mm > baseline_error_mm` or an aliased `eval` AST bypass and observe `GATED_BLOCKED` with `baseline_preserved: true`. If any degraded or unsafe candidate overwrites the baseline or promotes to the Skill Bank, the design fails.

## Decision

1. **3-Tier Adaptive Compute Router (`packages/products/surface/adaptive_csg_surgeon.py`):**
   - **Tier 1 (`FAST_COMPILED_SURFACE`, ~12 ms, `agent_compute_ms == 0.0`):** Watertight scans without a failure signature that pass Invariant 2 (`non_manifold_edges == 0` and `brdf_energy_max <= 1.0`) exit immediately with zero agent compute.
   - **Tier 2 (`DISTILLED_CSG_SKILL_HIT`, ~35 ms, `agent_compute_ms == 0.0`):** Recurring failure signatures look up a SHA-256-verified entry in the **Cross-Task Graphics Skill Bank**, re-verify its canonical `skill_sha256` digest and AST safety, apply the deterministic repair operator chain, and confirm Invariant 2:
     - `non_manifold_seam` → `DiscreteLaplacian + SeamWeld`
     - `reflective_albedo_blowup` → `OpenPBRClamp + BRDFProject`
     - `disconnected_hinge_mate` → `ProceduraTypedMateSolver` (*Procedura* `arXiv:2608.26238` + *DuetCrafter* `arXiv:2612.06105`)
     - `recosplat_pose_drift_handoff` → `RetroSplatVoxelRefit` (*ReCoSplat* `arXiv:2603.09968` + *Agentic Geometric Perception* `arXiv:2612.06322`)
   - **Tier 3 (`AGENTIC_CSG_SURGEON` + Anti-Degradation Guard):** Unseen failure signatures, explicit Tier 3 requests, or custom repair scripts execute inside a hardened AST sandbox and must pass the Anti-Degradation Guard before replacing the baseline or promoting to the tenant-scoped Skill Bank.
2. **Hardened AST Sandbox:**
   - Rejects `ast.Import`, `ast.ImportFrom`, forbidden call names (`eval`, `exec`, `compile`, `open`, `__import__`, `getattr`, `setattr`, `delattr`, `globals`, `locals`, `vars`, `input`, `breakpoint`, `type`, `object`, `builtins`), dunder attributes (`__*`), and `ast.Name` references to forbidden or dunder identifiers (blocking aliasing such as `fn = eval; fn(...)` and `__builtins__` access).
3. **Anti-Degradation Guard:**
   - If AST validation fails, Invariant 2 fails (`candidate_non_manifold_edges != 0` or `candidate_brdf_energy_max > 1.0`), or millimeter reconstruction error regresses (`candidate_error_mm > baseline_error_mm`), the guard returns HTTP `200` with `gate_status: "GATED_BLOCKED"`, `anti_degradation_triggered: true`, `baseline_preserved: true`, retains baseline metrics, and refuses Skill Bank promotion.
4. **Canonical Provenance & Strict Numeric/Tenant Boundaries:**
   - Every response emits a canonical SHA-256 **Evidence Bundle** via `build_evidence_bundle` with `PRODUCT_SIGGRAPH_TRACES["surface"]`, signed C2PA manifest, `review_status: "draft_awaiting_meaning_review"`, and `claims_allowed: false` (passing `verify_evidence_bundle`, `verify_canonical_evidence_bundle`, and `evaluate_invariant_1`).
   - All request and response models set `ConfigDict(allow_inf_nan=False)` so `NaN`/`Inf` values fail with HTTP `422`.
   - `POST /v1/surface/adaptive-csg` and `GET /v1/surface/skill-bank` enforce `_product_principal(authorization)` OIDC/tenant scoping, isolating tenant-promoted skills per `tenant_id` while sharing the 4 immutable seeded skills read-only.
5. **Lazy-Loaded UI & Cascade Isolation (`apps/web/src/components/AdaptiveCsgSurgeonPanel.tsx`):**
   - Mounted inside the lazy-loaded `ProceduralCsgView` chunk with co-located `@layer sd.boards` CSS (`adaptive-csg-surgeon.css`), `var(--sd-*)` tokens exclusively (zero hardcoded hex/rgb/hsl colors), keeping Initial JS `<= 150 kB` and Initial CSS `<= 48 kB` gzip.

## Consequences

- Routine watertight scans incur zero agent compute (`~12 ms`) and recurring cross-task geometry/material failures resolve deterministically from SHA-256-verified skills (`~35 ms`).
- Newly verified Tier 3 repairs promote into the calling tenant's Skill Bank, turning future occurrences into Tier 2 hits without cross-tenant leakage.
- Degraded or unsafe repair candidates cannot overwrite baseline meshes, and every decision carries a tamper-evident canonical Evidence Bundle ready for human Meaning Review and Sightline Vision OS interop.
