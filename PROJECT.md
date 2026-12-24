# Project: Lumen Graphics OS (`mehtama1234/lumen-graphics-os`)

> **Master Charter:** `LONG-TERM-GOAL.md`
> **Original Request:** `.agents/teamwork/ORIGINAL_REQUEST.md`
> **Upstream SIGGRAPH 2026 Research (read-only):** `/home/antigravity/mehtama1234/siggraph-2026-analysis/` (`HEAD: da4445c86c0ed38207c59758b89bd2410ed05119`)
> **Sibling Architecture Reference (read-only):** `/home/antigravity/mehtama1234/sightline-vision-os/`

---

## Architecture

Lumen Graphics OS is a composable, deterministic, Zero-GPU-capable **Neural Rendering, Differentiable Physics, Relighting & Geometry Platform** grounded in SIGGRAPH 2026 first principles and unifying 5 North-Star Graphics Products:

1. **Lumen Surface** (`surface`): Watertight mesh / SDF / OpenPBR material capture (`lab01` + `lab04`; limit: `information`; Invariant 2: `non_manifold_edges == 0` & `brdf_energy_max <= 1.0`).
2. **Lumen Contact** (`contact`): Differentiable IPC/MPM contact-safe solver (`lab02`; limit: `boundary_constraint`; Invariant 3: `max_penetration_mm == 0.0` & `energy_drift_pct <= 1.0`).
3. **Lumen Shader** (`shader`): Neural radiance / path-tracing & real-time relighting with importance sampling (`lab03`; limit: `waiting_or_movement`; Invariant 4: `frame_time_ms <= 16.6` & `flux_error_pct <= 2.0`).
4. **Lumen Motion** (`motion`): Physics-constrained character/avatar motion & 3D world-model animation (`lab06` + `lab05`; limit: `feedback_or_delay`; Invariant 5: `foot_skate_mm_s <= 15.0` & `joint_violations == 0`).
5. **Lumen Twin** (`twin`): OpenUSD/OpenPBR digital twin & perceptual display-fidelity verification with Sightline interop (`lab08` + `lab07`; limit: `incentive_or_proxy_gap`; Invariant 6: `delta_e2000 <= 2.0` & deterministic offline zero-GPU + `@layer sd.components` UI isolation).

**Global Invariant 1:** Zero unpinned geometry/material/render assets — SHA-256 content-addressed ingest + canonical Evidence Bundle (100% schema/hash compatible with `sightline-vision-os`) + OpenUSD/C2PA provenance lock.

### Data Flow
```
Asset Upload (POST /v1/assets) → SHA-256 + Offline C2PA HMAC-SHA256 Manifest
        │
        ▼
DeterministicDagOrchestrator (cache by input_sha256, model_version, params_hash; gates ALWAYS run)
        │
        ▼
MockGraphicsWorker (default, LUMEN_WORKER_MODE=mock) / GpuGraphicsWorker seam (LUMEN_WORKER_MODE=gpu)
        │
        ▼
Product Pipelines (surface, contact, shader, motion, twin) → Non-Compensatory Invariant Gates (1..6)
        │
        ▼
Canonical EvidenceBundle (SHA-256 locked, Sightline-compatible) + FastAPI (REST + SSE + 60 Hz WS)
        │
        ▼
Lumen Studio (React 19 + TS 5.8 + Vite 6, 3-pane shell, @layer sd.tokens/components/boards, --sd-* tokens)
```

---

## Feature Inventory

Every Survey feature is assigned a Milestone (zero unassigned):

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Repo Governance & Hygiene | `.gitignore` (ignoring `.agents/`, `.venv/`, `node_modules/`, `dist/`), `AGENTS.md` (6 Invariants + MML contract), `README.md`, `CODEX-PROMPT.md` | M1 | survey (E3) |
| 2 | Vision Documentation | `docs/vision/` (`PLATFORM-NORTH-STAR.md`, `PRODUCT-PORTFOLIO.md`, `SYSTEM-DESIGN-BACKEND.md`, `SYSTEM-DESIGN-FRONTEND.md`, `SIGHTLINE-INTEROP.md`) | M1 | survey (E2, E3) |
| 3 | Pinned SIGGRAPH 2026 Traceability | `knowledge/siggraph-2026/TRACEABILITY-MATRIX.md` with all 33 real `sha256sum` hashes from `siggraph-2026-analysis` (`da4445c8...`), 5-Rung Why-Ladders, and fundamental-limit reconciliation | M1 | survey (E1) |
| 4 | Machine-Readable Contracts | `specs/contracts/` (`openapi.yaml`, `ws-render-telemetry.schema.json`, `evidence-bundle.schema.json` compatible with `sightline-vision-os`) | M1 | survey (E2, E3) |
| 5 | Architecture Decision Records | `specs/ADRs/` (`ADR-001` Evidence Bundle & C2PA interop, `ADR-002` Zero-GPU Worker & DAG, `ADR-003` Signal Desk UI Cascade Layers) | M1 | survey (E2, E3) |
| 6 | 5 Golden Zero-GPU Fixtures | `specs/fixtures/` (`surface.json`, `contact.json`, `shader.json`, `motion.json`, `twin.json`) with real canonical `bundle_sha256` hashes; the metric values are hand-set golden values; see the note below this table for where the mock worker's live values differ | M1 | survey (E1, E2) |
| 7 | Python Packaging & `.venv` | `pyproject.toml` (Python 3.12, ruff, mypy, pytest config) + local `.venv` via `uv` | M1 | survey (E2, E3) |
| 8 | Core Models, Crypto & C2PA | `packages/core/` (`models.py`, `crypto.py`, `c2pa.py`, `invariants.py`) — Pydantic v2, canonical JSON SHA-256, HMAC-SHA256 C2PA signer/verifier, all 6 Invariant evaluators | M2 | survey (E2, E3) |
| 9 | Cached DAG Orchestrator | `packages/orchestrator/dag.py` — cache by `(input_sha256, model_version, params_hash)` while always running non-compensatory gates | M2 | survey (E2) |
| 10 | Zero-GPU MockGraphicsWorker & GPU Seam | `packages/workers/` (`base.py`, `mock_worker.py`, `gpu_worker.py`, `factory.py`) grounded in SIGGRAPH 2026 labs 01–08 math + `LUMEN_WORKER_MODE=mock\|gpu` | M2 | survey (E1, E2) |
| 11 | 5 Product Pipelines & Research Trace | `packages/products/{surface,contact,shader,motion,twin}/` + offline `research_trace.py` with pinned SIGGRAPH 2026 Why-Ladders & SHA-256 receipts | M2 | survey (E1, E2) |
| 12 | FastAPI REST + SSE + 60 Hz WS | `apps/api/` (`main.py`, `store.py`) — `/v1/health`, `POST /v1/assets`, 5 product REST routes, `GET /v1/research/trace/{product}`, SSE `POST /v1/shader/relight`, 60 Hz WS `/v1/contact/stream` | M2 | survey (E2, E3) |
| 13 | Acceptance & Backend Test Suites | `specs/acceptance/test_invariants.py` (all 6 Invariants) + `tests/` (unit + integration), `ruff` & `mypy` 0 issues | M2 | survey (E2, E3) |
| 14 | Signal Desk UI Tokens & Cascade Layers | Vendored `@layer sd.tokens, sd.components, sd.boards` & `--sd-*` light/dark tokens (`research-light` / `research-dark`), 0 hardcoded hex colors outside `tokens.css` | M3 | survey (E2, E3) |
| 15 | 3-Pane Lumen Studio Shell | `apps/web/` React 19 + TS 5.8 + Vite 6 + React Router 7 + TanStack Query 5 + Zustand 5; sticky topbar, left nav + asset queue, center stage, responsive mobile slide-over inspector (`390×844` zero overflow) | M3 | survey (E2, E3) |
| 16 | Shared Provenance & 5-Rung Why-Ladder Inspector | Right 3-tab inspector (`Provenance & MML`, `Gate Scorecard`, `Research Receipt`) with C2PA badge, `review_status` / `claims_allowed`, fundamental limit badge, SHA-256 hashes, 5-Rung Why-Ladder `<ol>`, copyable JSON | M3 | survey (E1, E2) |
| 17 | 5 Interactive Product Views | `/surface` (mesh/SDF + BRDF visualizer), `/contact` (60 Hz WS oscilloscope + IPC/MPM controls), `/shader` (SSE progressive relighting scrubber), `/motion` (FK skeleton + world-model loop drift), `/twin` (OpenUSD/OpenPBR + ΔE2000 & Sightline interop) | M3 | survey (E1, E2, E3) |
| 18 | Frontend Typecheck, Vitest & Build | `tsc --noEmit`, `vite build`, Vitest zero-hex & `@layer sd.components` automated audit | M3 | survey (E2, E3) |
| 19 | Playwright E2E Suite & CI Workflow | `TEST_INFRA.md`, `playwright.config.ts` (dual FastAPI + Vite preview), `e2e/lumen.spec.ts` (5 products × 2 viewports × 2 themes, 0 console/page errors, interactive flows), `.github/workflows/ci.yml`, `TEST_READY.md` | M4 | survey (E2, E3) |
| 20 | End-to-End Integration, Tier 5 Hardening & Ship | Live E2E pass (Tiers 1–4), Tier 5 adversarial hardening, full Section 3 DoD verification, clean commits pushed to `origin/main` | M5 | survey (E3) |
| 21 | Fleet Convergence Wave (`signal-desk-ui@0a5b11ac` Vision Primitives) | Bump `@mehtama1234/signal-desk-ui` to `#0a5b11aca68c63ab1ab1cc3fec8bb0f7d8b47dcc`; adopt `<ProceduralCsgStage />`, `<ContactOscilloscope />`, and `<RelightScrubber />` in lazy-loaded `ProceduralCsgView`, `ContactView`, and `ShaderView` while preserving `Initial JS <= 150 kB`, `Initial CSS <= 48 kB`, quality laws, `/guide/*`, and `siggraph-sota-atlas` | M6 | survey (FC E1–E3) |

> **Golden fixture values vs the mock worker.** Re-running the API in mock mode with each fixture's `input_sha256` and default parameters (same `params_hash` as the fixture) gives different metrics for three products: contact `energy_drift_pct` 0.1957 (fixture 0.42) and `max_displacement` 0.8704 (fixture 0.2624); shader `frame_time_ms` 5.52 (fixture 8.4), `flux_error_pct` 0.0734 (fixture 0.68), `guided_rmse` 0.01387 (fixture 0.0125) and `equivalent_sample_speedup_x` 6.48 (fixture 6.46); motion `foot_skate_mm_s` 4.19 (fixture 4.2). Surface matches. Twin was not compared like for like (its live request used different parameters). The fixtures are kept unchanged as the golden set the acceptance tests hash-check; the live values pass the same gates.

---

## Milestones

| # | Name | Scope | Dependencies | Status | Sub-Orch Conv ID |
|---|------|-------|-------------|--------|------------------|
| M1 | Governance, Specs, Contracts & Golden Fixtures | Features #1–#7 | none | DONE | `810b84101e0a26a5305d0bbf9f0248aa` |
| M2 | Python Backend, FastAPI API & Acceptance Tests | Features #8–#13 | M1 | DONE | `850927a0833f7df0711fd9e1a0ff3a55` |
| M3 | Frontend: Signal Desk UI & 3-Pane Lumen Studio | Features #14–#18 | M1 | DONE | `f4d8d493f6b499bdde27a6b9dc57524d` |
| M4 | E2E Testing Track (Playwright Suite & CI) | Feature #19 | M1 | DONE | `b82fa6e8050d72caaf26d35314943980` |
| M5 | Final Milestone: E2E Pass, Tier 5 Hardening & Push | Feature #20 | M2, M3, M4 | DONE | `ba7c810a8994bcc56fdd8f9cfc7cf093` |
| M6 | Fleet Convergence Wave (`signal-desk-ui@0a5b11ac`) | Feature #21 | M5 | DONE | `f3d8529ce55af73174098c5991381e22` |

---

## Interface Contracts

### 1. Canonical Evidence Bundle (`specs/contracts/evidence-bundle.schema.json`) — Sightline Interop
- **Canonical JSON & Hash:**
  ```python
  canonical_json(payload) = json.dumps(payload, sort_keys=True, separators=(",", ":"))
  compute_bundle_sha256(doc) = sha256(canonical_json({k: v for k, v in doc.items() if k != "bundle_sha256" and v is not None}))
  ```
- **Required 13 top-level fields (100% compatible with `sightline-vision-os`, `additionalProperties: true`):**
  1. `schema_version`: `"1.0.0"`
  2. `run_id`: `str` (`minLength: 4`, e.g. `run-<product>-<params_hash[:8]>`)
  3. `product`: `"surface" | "contact" | "shader" | "motion" | "twin"`
  4. `input_sha256`: `^[a-f0-9]{64}$`
  5. `bundle_sha256`: `^[a-f0-9]{64}$`
  6. `fundamental_limit`: `"information" | "waiting_or_movement" | "feedback_or_delay" | "sample_support" | "boundary_constraint" | "incentive_or_proxy_gap"`
  7. `model_id`: `str` (`minLength: 2`)
  8. `params_hash`: `^[a-f0-9]{64}$`
  9. `c2pa_verified`: `bool`
  10. `gate_status`: `"PASS" | "GATED_BLOCKED" | "CALIBRATION_REQUIRED" | "SAFE_HOLD"`
  11. `review_status`: `"draft_awaiting_meaning_review" | "approved" | "rejected"`
  12. `claims_allowed`: `bool`
  13. `siggraph_trace`: `{ "pillar": str, "subtheme": str, "lab_receipt": str, "source_sha256": str }`
- **Optional standard fields:** `metrics` (`dict`), `openusd_uri` (`str`), `c2pa_manifest` (`C2PAManifest`), `sightline_interop` (`dict`).

### 2. FastAPI REST, SSE & WebSocket Endpoints (`specs/contracts/openapi.yaml` & `ws-render-telemetry.schema.json`)
- `GET /v1/health` → `{ "status": "ok", "worker_mode": "mock"|"gpu", "version": "0.1.0" }`
- `POST /v1/assets` (201 Created) → Content-addressed asset registration (`name`, `kind`, `content_base64` or `payload_text`, optional `openusd_uri`) → returns `{ asset_id, payload_sha256, c2pa_manifest, openusd_uri }`
- `GET /v1/assets` → list of pinned assets (pre-seeded with 5 golden fixture assets on boot so the Studio works immediately)
- `GET /v1/research/trace/{product}` → `{ product, binding_fundamental_limit, pillars: [...], why_ladder: { what_changed, why_it_helps, why_that_matters, fundamental_limit, simple_picture, disproof_test }, everyday_words: [...], review_status: "draft_awaiting_meaning_review", claims_allowed: false }`
- `POST /v1/surface/reconstruct` → Lumen Surface (`input_sha256`, `views`, `smoothing_iterations`, `area_lock`, `albedo_gain`) → returns mesh/SDF + OpenPBR BRDF metrics (`non_manifold_edges`, `brdf_energy_max`, `area_ratio`, `roughness`, `albedo`, `specular`), `gate_status`, `gate_evaluations`, `cache_hit`, `evidence_bundle`
- `POST /v1/contact/simulate` → Lumen Contact (`input_sha256`, `stiffness`, `dt`, `steps`, `use_ipc_barrier`, `damping`) → returns IPC/MPM metrics (`max_penetration_mm`, `energy_drift_pct`, `min_contact_gap_mm`, `trajectory`), `gate_status`, `gate_evaluations`, `cache_hit`, `evidence_bundle`
- `WS /v1/contact/stream` → 60 Hz (`tick = 1/60s`) physics/contact telemetry frames conforming to `ws-render-telemetry.schema.json` (`seq`, `timestamp_ms`, `tick_hz`, `max_penetration_mm`, `energy_drift_pct`, `contact_gap_mm`, `displacement`, `solver_mode`, `gate_status`); accepts inbound JSON control messages (`{ "use_ipc_barrier": bool, "stiffness": float, "dt": float, "reset": bool }`)
- `POST /v1/shader/relight` → **SSE (`text/event-stream`)** progressive render stream (`input_sha256`, `spp`, `importance_sampling`, `light_azimuth_deg`, `light_elevation_deg`, `exposure`, `max_bounces`) emitting `event: progress` frames (`pass_index`, `total_passes`, `spp_accumulated`, `frame_time_ms`, `flux_error_pct`, `rmse`, `preview_grid`) and final `event: complete` carrying the full response + canonical `evidence_bundle`
- `POST /v1/shader/evaluate` → Non-streaming JSON equivalent of relight evaluation for quick REST/unit verification
- `POST /v1/motion/retarget` → Lumen Motion (`input_sha256`, `target_scale`, `floor_lock`, `memory_weight`, `joint_limit_clamp`) → returns 5-bone FK skeleton & 3D world-model loop metrics (`foot_skate_mm_s`, `joint_violations`, `floor_penetration_mm`, `loop_drift`, `skeleton_joints`), `gate_status`, `gate_evaluations`, `cache_hit`, `evidence_bundle`
- `POST /v1/twin/verify` → Lumen Twin (`input_sha256`, `foveated_rendering`, `domain_randomization`, `color_profile`, `usd_layer_override`, `sightline_bundle_sha256`) → returns perceptual & sim-to-real metrics (`delta_e2000`, `shading_work_saved_pct`, `transfer_rate`, `usd_non_destructive_overrides`, `sightline_interop_verified`), `gate_status`, `gate_evaluations`, `cache_hit`, `evidence_bundle`

### 3. Frontend Contract & E2E Selectors (`apps/web`)
- **CSS Cascade Layers:** `@layer sd.tokens, sd.components, sd.boards;`
  - Tokens come from the design-system package (`apps/web/src/main.tsx` imports its `tokens.css`); there is no local `apps/web/src/styles/tokens.css`. The package's `@layer sd.tokens { ... }` defines light (`:root, [data-theme="research-light"], [data-theme="light"]`) and dark (`[data-theme="research-dark"], [data-theme="dark"]`) `--sd-*` tokens. Hex color literals are permitted ONLY in token files.
  - `apps/web/src/styles/components.css`: `@layer sd.components { ... }` — ZERO hardcoded hex colors (`/#[0-9a-fA-F]{3,8}\b/` forbidden).
  - `apps/web/src/styles/app.css`: `@layer sd.boards { ... }` — ZERO hardcoded hex colors.
  - All `.tsx` / `.ts` files: ZERO hardcoded hex colors (Canvas/SVG drawing reads computed CSS custom properties via `getComputedStyle(document.documentElement).getPropertyValue('--sd-...')`).
- **Routes:** `/` shows the platform home (`HomeView`); `/surface`, `/contact`, `/shader`, `/motion`, `/twin`.
- **Stable `data-testid` hooks (shared between M3 Frontend and M4 E2E):**
  - Top bar: `data-testid="theme-toggle"`, `data-testid="gate-status-pill"`, `data-testid="mobile-inspector-toggle"`, `data-testid="active-asset-sha"`
  - Nav links: `data-testid="nav-surface"`, `data-testid="nav-contact"`, `data-testid="nav-shader"`, `data-testid="nav-motion"`, `data-testid="nav-twin"`
  - Asset queue: `data-testid="pin-asset-btn"`
  - Inspector: `data-testid="inspector-drawer"`, `data-testid="inspector-close-btn"`, `data-testid="c2pa-badge"`, `data-testid="bundle-sha256"`, `data-testid="why-ladder-list"`
  - Product ready markers & primary action buttons:
    - `data-testid="surface-view"`, `data-testid="surface-run-btn"`, `data-testid="surface-area-lock-toggle"`
    - `data-testid="contact-view"`, `data-testid="contact-ws-status"`, `data-testid="contact-barrier-toggle"`
    - `data-testid="shader-view"`, `data-testid="shader-relight-btn"`, `data-testid="shader-importance-toggle"`, `data-testid="shader-progress"`
    - `data-testid="motion-view"`, `data-testid="motion-run-btn"`, `data-testid="motion-floor-lock-toggle"`
    - `data-testid="twin-view"`, `data-testid="twin-run-btn"`, `data-testid="twin-foveated-toggle"`

---

## Code Layout & Exclusive Write Ownership

| Owner | Paths |
|-------|-------|
| **M1** | `.gitignore`, `AGENTS.md`, `README.md`, `CODEX-PROMPT.md`, `pyproject.toml`, `docs/**`, `knowledge/**`, `specs/contracts/**`, `specs/ADRs/**`, `specs/fixtures/**` |
| **M2** | `packages/core/**`, `packages/orchestrator/**`, `packages/workers/**`, `packages/products/**`, `apps/api/**`, `specs/acceptance/**`, `tests/**` |
| **M3** | `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `apps/web/**` |
| **M4** | `playwright.config.ts`, `e2e/**`, `.github/workflows/ci.yml`, `TEST_INFRA.md`, `TEST_READY.md` |
| **M5** | Cross-repo final integration fixes, Tier 5 adversarial hardening, git commit & push to `origin/main` (runs strictly after M2, M3, M4 finish) |
| **Orchestrator** | `PROJECT.md`, `.agents/teamwork/orchestrator_r1/**` (metadata only; `.agents/` gitignored) |
