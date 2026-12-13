# Lumen Graphics OS

**Composable, deterministic, Zero-GPU-capable Neural Rendering, Differentiable Physics, Relighting & Geometry Platform grounded in SIGGRAPH 2026 first principles.**

- **Upstream Research Corpus:** `mehtama1234/siggraph-2026-analysis` (pinned at `da4445c86c0ed38207c59758b89bd2410ed05119` — 8 deep surveys, 8 Zero-GPU labs, 8 validated MML briefs)
- **Sibling Platform Interop:** 100% canonical SHA-256 `EvidenceBundle` & C2PA schema compatibility with `mehtama1234/sightline-vision-os`
- **Design System Standard:** `@mehtama1234/signal-desk-ui` CSS cascade layers (`@layer sd.tokens, sd.components, sd.boards`) and `--sd-*` light/dark tokens (0 hardcoded hex colors)

---

## 5 North-Star Graphics Products

| Product | Route | SIGGRAPH 2026 Pillars | Plain-Language Job | Binding Limit | Non-Compensatory Gate |
|---|---|---|---|---|---|
| **Lumen Surface** | `/surface` | `geometry-and-surface-truth` (`lab01`) + `inverse-capture-and-materials` (`lab04`) | Watertight mesh / SDF / OpenPBR material capture from multi-view scans | `information` | **Invariant 2:** `non_manifold_edges == 0` & `brdf_energy_max <= 1.0` |
| **Lumen Contact** | `/contact` | `physical-simulation-and-contact` (`lab02`) | Differentiable IPC/MPM contact-safe cloth, soft-body & rigid-body solver | `boundary_constraint` | **Invariant 3:** `max_penetration_mm == 0.0` & `energy_drift_pct <= 1.0` |
| **Lumen Shader** | `/shader` | `light-transport-and-gpu-shading` (`lab03`) | Neural radiance / path-tracing & real-time relighting with importance sampling | `waiting_or_movement` | **Invariant 4:** `frame_time_ms <= 16.6` & `flux_error_pct <= 2.0` |
| **Lumen Motion** | `/motion` | `character-motion-and-avatars` (`lab06`) + `generative-3d-and-world-models` (`lab05`) | Physics-constrained character/avatar motion & 3D world-model animation | `feedback_or_delay` | **Invariant 5:** `foot_skate_mm_s <= 15.0` & `joint_violations == 0` |
| **Lumen Twin** | `/twin` | `digital-twins-and-sim-to-real` (`lab08`) + `displays-perception-and-standards` (`lab07`) | OpenUSD/OpenPBR digital twin & perceptual display-fidelity verification (Sightline interop) | `incentive_or_proxy_gap` | **Invariant 6:** `delta_e2000 <= 2.0`, offline Zero-GPU & `@layer sd.components` isolation |

**Global Invariant 1:** Zero unpinned geometry/material/render assets — SHA-256 content-addressed ingest + canonical Evidence Bundle + OpenUSD/C2PA provenance lock.

---

## Architecture & Data Flow

```text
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

## Repository Layout

```text
docs/vision/                Platform North Star, Product Portfolio, Backend/Frontend Design, Sightline Interop
knowledge/siggraph-2026/    SHA-256 pinned TRACEABILITY-MATRIX.md (all 33 upstream files)
specs/contracts/            openapi.yaml, ws-render-telemetry.schema.json, evidence-bundle.schema.json
specs/ADRs/                 ADR-001 (Interop & C2PA), ADR-002 (Zero-GPU DAG), ADR-003 (Signal Desk UI), ADR-004 (Procedural CSG)
specs/fixtures/             5 golden Zero-GPU Evidence Bundles with real canonical SHA-256 hashes
specs/acceptance/           test_invariants.py (all 6 Non-Negotiable Graphics OS Invariants)
packages/core/              Pydantic v2 models, canonical SHA-256 crypto, C2PA signer/verifier, Invariant Gates 1..6
packages/orchestrator/      DeterministicDagOrchestrator with non-compensatory gate enforcement
packages/workers/           MockGraphicsWorker (Zero-GPU) + GpuGraphicsWorker seam
packages/products/          5 product pipelines (surface, contact, shader, motion, twin) + offline research_trace
apps/api/                   FastAPI REST + SSE (/v1/shader/relight) + 60 Hz WS (/v1/contact/stream)
apps/web/                   Lumen Studio (React 19 + TS 5.8 + Vite 6, 3-pane shell, 5 interactive product views)
e2e/                        Playwright E2E across 5 products × 2 viewports × 2 themes
```

---

## Quickstart

### One-command local demo (zero GPU)

From the repository root, run:

```bash
./scripts/demo.sh
```

The script syncs the pinned Python and pnpm dependencies, starts the deterministic mock API and Lumen Studio, and binds both services to loopback. It reads the pnpm version from `packageManager`, uses Corepack to activate that version when available, and refuses to continue with a mismatched pnpm. Once the exact package manager and dependencies are cached, the demo runs without GPU access or external services. A cold cache may need network access for Corepack and dependency downloads. Press `Ctrl-C` to stop both processes. The default ports are API `8000` and web `5173`.

### 1. Python Environment & Backend

```bash
uv venv .venv
uv pip install --python .venv/bin/python -e ".[dev]"

# Verify acceptance invariants, unit/integration tests, lint, and types
.venv/bin/pytest specs/acceptance/test_invariants.py -v
.venv/bin/pytest tests/ -v
.venv/bin/ruff check packages apps tests
.venv/bin/mypy packages apps

# Run FastAPI backend (Zero-GPU mock worker mode)
LUMEN_WORKER_MODE=mock .venv/bin/uvicorn apps.api.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend (Lumen Studio)

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build

# Serve production preview
pnpm --filter @mehtama1234/lumen-web preview --host 127.0.0.1 --port 4173
```

### 3. Playwright End-to-End Verification

```bash
LUMEN_WORKER_MODE=mock pnpm test:e2e
```

---

## Definition of Done (`LONG-TERM-GOAL.md` Section 3)

- `pytest specs/acceptance/test_invariants.py -v` exits 0
- `pytest tests/ -v` exits 0, `ruff` & `mypy` 0 issues
- `apps/web` typecheck & production build clean (0 hardcoded hex colors, `@layer sd.components` strict)
- Playwright E2E passes across all 5 products (desktop `1280×800` + mobile `390×844`, light + dark, 0 console/page errors)
- All commits pushed cleanly to `origin/main`
