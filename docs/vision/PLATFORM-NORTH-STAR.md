# Platform North Star — Lumen Graphics OS

> **Fleet direction:** See [Unified Visual & Graphics Intelligence Fleet](UNIFIED-FLEET-NORTH-STAR.md) for the cross-repository reality-engine mission, end-to-end evidence path, operator studio, deployment topology and release plan.

> **Repository:** `mehtama1234/lumen-graphics-os`
> **Research Foundation:** `mehtama1234/siggraph-2026-analysis` (`HEAD: da4445c86c0ed38207c59758b89bd2410ed05119`)
> **Sibling Interop:** `mehtama1234/sightline-vision-os` (`EvidenceBundle` schema v1.0.0)

---

## 1. Mission

Build a composable, deterministic, Zero-GPU-capable **Graphics Operating System** that turns SIGGRAPH 2026 research breakthroughs into verifiable engineering pipelines across five core graphics disciplines: **Geometry & Material Capture (`Lumen Surface`)**, **Differentiable Contact Physics (`Lumen Contact`)**, **Real-Time Neural Light Transport (`Lumen Shader`)**, **Physics-Constrained Character Motion & 3D World Models (`Lumen Motion`)**, and **OpenUSD/OpenPBR Digital Twins & Perceptual Display Verification (`Lumen Twin`)**.

## 2. First-Principles Design Philosophy

Graphics pipelines fail in production when visual plausibility masks physical or topological violations — a smoothed mesh that loses 27% of its volume, a stiff cloth simulation that explodes under explicit stepping, a path tracer that blows its 16.6 ms frame budget, a retargeted avatar whose feet skate across the floor, or a factory digital twin trained on one narrow nominal friction value.

Lumen Graphics OS prevents these silent failures through three structural principles:

1. **Fundamental-Limit Anchoring:** Every product names the concrete physical, geometric, timing, or information limit it removes (`information`, `boundary_constraint`, `waiting_or_movement`, `feedback_or_delay`, `sample_support`, or `incentive_or_proxy_gap`) and pairs every technical output with a 5-Rung Why-Ladder and plain-language MML brief.
2. **Non-Compensatory Invariant Gates (Invariants 1–6):** Every pipeline run is gated by hard mathematical thresholds (`non_manifold_edges == 0`, `brdf_energy_max <= 1.0`, `max_penetration_mm == 0.0`, `energy_drift_pct <= 1.0`, `frame_time_ms <= 16.6`, `flux_error_pct <= 2.0`, `foot_skate_mm_s <= 15.0`, `joint_violations == 0`, `delta_e2000 <= 2.0`). Passing one check never compensates for failing another, and gates always run even on DAG cache hits.
3. **Cryptographic Provenance & Offline Determinism:** Every asset is content-addressed by SHA-256 and signed with an offline HMAC-SHA256 C2PA manifest. Every run emits a canonical SHA-256 `EvidenceBundle` verifiable by both Lumen and Sightline Vision OS without requiring cloud GPUs or external API keys.

Asset operations persist registered metadata in PostgreSQL and content bytes in a local or S3/R2 CAS. The five built-in golden records currently carry provenance metadata but no shipped binary payloads; newly registered assets are stored and retrievable. See [Asset Index and CAS](ASSET-CAS.md) for the exact runtime boundary and production limitations.

## 3. Architectural Pillars

- **Deterministic Core (`packages/core`):** Pydantic v2 models, canonical JSON SHA-256 hashing, C2PA signer/verifier, and all 6 Invariant Gate evaluators.
- **Cached DAG Orchestrator (`packages/orchestrator`):** Memoizes deterministic worker nodes by `(input_sha256, model_version, params_hash)` while unconditionally executing non-compensatory gates.
- **Zero-GPU Worker & GPU Seam (`packages/workers`):** `MockGraphicsWorker` executes the exact deterministic math from SIGGRAPH 2026 `lab01`–`lab08` in pure Python (`LUMEN_WORKER_MODE=mock`), while `GpuGraphicsWorker` exposes the explicit production seam (`LUMEN_WORKER_MODE=gpu`).
- **Live Streaming API (`apps/api`):** FastAPI service exposing REST routes for all 5 products, `GET /v1/research/trace/{product}`, progressive SSE relighting (`POST /v1/shader/relight`), and 60 Hz contact telemetry WebSocket (`WS /v1/contact/stream`).
- **Lumen Studio (`apps/web`):** 3-pane React 19 + TypeScript 5.8 + Vite 6 workbench styled strictly via `@layer sd.tokens, sd.components, sd.boards` and `--sd-*` light/dark tokens (0 hardcoded hex colors).

## Current shared UI adoption

Lumen consumes Signal Desk's public `Button`, `Tabs`, `Checkbox`, `Switch`, `Select`, and `TextField` components plus the published core and vision styles. The provenance inspector uses keyboard-accessible shared tabs for its Provenance, Gates, and Research Receipt views. Twin's color profile and USD override use shared labelled fields; local range controls remain graphics-specific. Duplicate button, tab, checkbox, and basic field styling has been removed. Verification on 2026-12-04: typecheck passed, 15 unit tests passed, production build and size budgets passed (initial JS 133.63 kB gzip / 150 kB cap; CSS 41.25 kB / 48 kB cap), and Playwright passed 12/12 including inspector arrow-key navigation and Twin field interactions. Continue the semantic review of local cards and pills before migrating them.
