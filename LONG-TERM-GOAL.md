# Lumen Graphics OS — Long-Term Goal & End-to-End Execution Charter

> **Repository:** `mehtama1234/lumen-graphics-os` (`/home/antigravity/mehtama1234/lumen-graphics-os`)
> **Research Upstream:** `mehtama1234/siggraph-2026-analysis` (`/home/antigravity/mehtama1234/siggraph-2026-analysis` — 8 deep surveys, 8 validated MML briefs, 8 passing Zero-GPU labs)
> **Design System Standard:** `@mehtama1234/signal-desk-ui` CSS cascade layers (`@layer sd.tokens, sd.components, sd.boards`) and `--sd-*` tokens
> **Sibling Platform Interop:** Compatible Evidence Bundle SHA-256 schema with `mehtama1234/sightline-vision-os`

---

## 1. The Long-Term Goal (North Star)

Build, verify, and ship **Lumen Graphics OS** end-to-end as a composable, production-grade **Neural Rendering, Differentiable Physics, Relighting & Geometry Platform** grounded in **SIGGRAPH 2026** first principles—unifying **5 North-Star Graphics Products**:

| Product | SIGGRAPH 2026 Pillar(s) | Plain-Language Job | Fundamental Limit | Non-Compensatory Gate |
|---|---|---|---|---|
| **Lumen Surface** | `geometry-and-surface-truth` (`lab01`) + `inverse-capture-and-materials` (`lab04`) | Watertight mesh / SDF / OpenPBR material capture from multi-view scans | `information` | **Invariant 2:** Zero non-manifold edges (`non_manifold_edges == 0`) & albedo/BRDF energy conservation (`brdf_energy_max <= 1.0`) |
| **Lumen Contact** | `physical-simulation-and-contact` (`lab02`) | Differentiable IPC/MPM contact-safe cloth, soft-body & rigid-body solver | `boundary_constraint` | **Invariant 3:** Zero interpenetration (`max_penetration_mm == 0.0`) & bounded energy drift (`<= 1.0%`) |
| **Lumen Shader** | `light-transport-and-gpu-shading` (`lab03`) | Neural radiance / path-tracing & real-time relighting with importance sampling | `waiting_or_movement` | **Invariant 4:** Frame time `<= 16.6 ms` (60 FPS budget) & unbiased energy conservation (`flux_error_pct <= 2.0%`) |
| **Lumen Motion** | `character-motion-and-avatars` (`lab06`) + `generative-3d-and-world-models` (`lab05`) | Physics-constrained character/avatar motion & 3D world-model animation | `feedback_or_delay` | **Invariant 5:** Foot-skate velocity `<= 15.0 mm/s` & zero joint-limit violations (`joint_violations == 0`) |
| **Lumen Twin** | `digital-twins-and-sim-to-real` (`lab08`) + `displays-perception-and-standards` (`lab07`) | OpenUSD/OpenPBR digital twin & perceptual display-fidelity verification (interop with Sightline Spatial/Reflex) | `incentive_or_proxy_gap` | **Invariant 6:** Perceptual ΔE2000 `<= 2.0` & deterministic offline zero-GPU + `@layer sd.components` UI isolation |

*(Plus **Invariant 1:** Zero unpinned geometry/material/render assets — SHA-256 ingest + canonical Evidence Bundle + OpenUSD/C2PA provenance lock.)*

---

## 2. End-to-End Build Scope (Specs → Backend → Frontend → E2E → Ship)

1. **Governance, Vision & Pinned SIGGRAPH Traceability:**
   - `AGENTS.md` (6 Non-Negotiable Graphics OS Invariants + First-Principles MML contract)
   - `README.md`, `CODEX-PROMPT.md`, `.gitignore`
   - `docs/vision/` (`PLATFORM-NORTH-STAR.md`, `PRODUCT-PORTFOLIO.md`, `SYSTEM-DESIGN-BACKEND.md`, `SYSTEM-DESIGN-FRONTEND.md`, `SIGHTLINE-INTEROP.md`)
   - `knowledge/siggraph-2026/TRACEABILITY-MATRIX.md` pinned with real `source_sha256` hashes from `/home/antigravity/mehtama1234/siggraph-2026-analysis/`
2. **Contracts, ADRs, Golden Fixtures & Acceptance Suite:**
   - `specs/contracts/` (`openapi.yaml`, `ws-render-telemetry.schema.json`, `evidence-bundle.schema.json`)
   - `specs/ADRs/` (`ADR-001` through `ADR-003`)
   - `specs/fixtures/` (5 golden zero-GPU fixtures with real canonical SHA-256 hashes, one per product)
   - `specs/acceptance/test_invariants.py` verifying all 6 Graphics OS Invariants
3. **Full Backend (`packages/core`, `packages/orchestrator`, `packages/workers`, `packages/products/*`, `apps/api`):**
   - Pydantic v2 models, canonical SHA-256 Evidence Bundles, all 6 non-compensatory Invariant Gate evaluators
   - Cached DAG orchestrator + deterministic Zero-GPU `MockGraphicsWorker` (with `LUMEN_WORKER_MODE=gpu` seam)
   - FastAPI REST endpoints for all 5 products + `/v1/research/trace/{product}` + SSE `/v1/shader/relight` progressive render stream + WebSocket `/v1/contact/stream` 60 Hz physics/contact telemetry
   - Comprehensive `pytest` unit + integration tests, `ruff`, and `mypy` clean
4. **Full Frontend (`apps/web`):**
   - React + TypeScript + Vite 3-pane **Lumen Studio Shell** using `@layer sd.tokens, sd.components, sd.boards` and `--sd-*` light/dark tokens (0 hardcoded hex colors)
   - Interactive views for all 5 products (`/surface`, `/contact`, `/shader`, `/motion`, `/twin`) with live interactive controls, Canvas/SVG visualizers, 60 Hz contact oscilloscope, progressive relighting scrubber, and shared Provenance + SIGGRAPH 2026 5-Rung Why-Ladder right inspector
5. **Playwright E2E, CI & Ship:**
   - Playwright E2E across all 5 products on desktop (`1280×800`) and mobile (`390×844`) in light & dark themes against live FastAPI + Vite preview (**0 console/page errors**)
   - `.github/workflows/ci.yml` running all Python, frontend, and Playwright checks
   - All commits cleanly pushed to `https://github.com/mehtama1234/lumen-graphics-os` (`origin/main`)

---

## 3. Non-Negotiable Definition of Done
- [ ] `pytest specs/acceptance/test_invariants.py -v` exits 0
- [ ] `pytest tests/ -v` exits 0, `ruff` & `mypy` 0 issues
- [ ] `apps/web` typecheck & production build clean (0 hardcoded hex colors, `@layer sd.components` strict)
- [ ] Playwright E2E passes across all 5 products (desktop + mobile, light + dark, 0 console/page errors)
- [ ] All commits pushed cleanly to `origin/main`
