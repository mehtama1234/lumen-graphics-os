# Test Infrastructure — Lumen Graphics OS

> **Charter:** `LONG-TERM-GOAL.md`
> **Interface Contracts:** `PROJECT.md § Interface Contracts § 1–3`, `specs/contracts/openapi.yaml`, `specs/contracts/ws-render-telemetry.schema.json`, `specs/contracts/evidence-bundle.schema.json`
> **Playwright Config:** `playwright.config.ts`
> **E2E Suite:** `e2e/lumen.spec.ts`
> **CI Workflow:** `.github/workflows/ci.yml`

---

## 1. Test Philosophy

Lumen Graphics OS uses **opaque-box, requirement-driven end-to-end verification** anchored directly to the 6 Non-Negotiable Graphics OS Invariants in `LONG-TERM-GOAL.md` and the machine-readable contracts in `PROJECT.md § Interface Contracts`:

- **Zero implementation-internal coupling:** `e2e/lumen.spec.ts` imports exclusively from `@playwright/test` and never imports from `apps/web` or `packages/`.
- **Contract-bound selectors only:** Every UI interaction uses exclusively the stable `data-testid` hooks declared in `PROJECT.md § Interface Contracts § 3` and standard browser/DOM APIs (`document.documentElement.dataset.theme`, `scrollWidth <= clientWidth`, live URL routing).
- **Live full-stack execution:** Tests run against the real FastAPI backend (`uvicorn apps.api.main:app` in deterministic Zero-GPU `LUMEN_WORKER_MODE=mock`) and the production Vite preview bundle (`pnpm --filter web preview`), exercising live REST, SSE (`/v1/shader/relight`), and 60 Hz WebSocket (`/v1/contact/stream`) transport.
- **Zero-tolerance runtime hygiene:** Every test attaches strict runtime guards (`console.error`, `pageerror`, HTTP `>= 400`, and `requestfailed`) and asserts zero errors at the end of every step and test.

---

## 2. Feature Inventory & E2E Coverage Map

| Product | Route | SIGGRAPH 2026 Pillar(s) & Lab(s) | Fundamental Limit | Non-Compensatory Gate | E2E Coverage (`e2e/lumen.spec.ts`) |
|---|---|---|---|---|---|
| **Lumen Surface** | `/surface` | `geometry-and-surface-truth` (`lab01`) + `inverse-capture-and-materials` (`lab04`) | `information` | **Invariant 2:** `non_manifold_edges == 0` & `brdf_energy_max <= 1.0` | Tier 1 redirect/smoke, Tier 2 2×2 viewport/theme matrix + mobile inspector drawer, Tier 3 `surface-area-lock-toggle` + `surface-run-btn` gate & bundle SHA-256 verification, Tier 4 asset pinning |
| **Lumen Contact** | `/contact` | `physical-simulation-and-contact` (`lab02`) | `boundary_constraint` | **Invariant 3:** `max_penetration_mm == 0.0` & `energy_drift_pct <= 1.0` | Tier 2 2×2 viewport/theme matrix + live `contact-ws-status`, Tier 3 60 Hz WS `/v1/contact/stream` + `contact-barrier-toggle` non-compensatory gate transition & recovery, Tier 4 asset propagation |
| **Lumen Shader** | `/shader` | `light-transport-and-gpu-shading` (`lab03`) | `waiting_or_movement` | **Invariant 4:** `frame_time_ms <= 16.6` & `flux_error_pct <= 2.0` | Tier 2 2×2 viewport/theme matrix, Tier 3 SSE `/v1/shader/relight` progressive render via `shader-relight-btn` + `shader-progress` + `shader-importance-toggle` bundle/gate verification, Tier 4 asset propagation |
| **Lumen Motion** | `/motion` | `character-motion-and-avatars` (`lab06`) + `generative-3d-and-world-models` (`lab05`) | `feedback_or_delay` | **Invariant 5:** `foot_skate_mm_s <= 15.0` & `joint_violations == 0` | Tier 2 2×2 viewport/theme matrix, Tier 3 `motion-floor-lock-toggle` + `motion-run-btn` non-compensatory gate violation & PASS recovery, Tier 4 asset propagation |
| **Lumen Twin** | `/twin` | `digital-twins-and-sim-to-real` (`lab08`) + `displays-perception-and-standards` (`lab07`) | `incentive_or_proxy_gap` | **Invariant 6:** `delta_e2000 <= 2.0` + zero-GPU determinism & `@layer sd.components` isolation | Tier 2 2×2 viewport/theme matrix, Tier 3 `twin-run-btn` ΔE2000 & Sightline interop readout + `twin-foveated-toggle` bundle update, Tier 4 asset propagation |
| **Global Provenance** | All routes | All 8 SIGGRAPH 2026 pillars | Evidence & Provenance | **Invariant 1:** SHA-256 content-addressed ingest + canonical Evidence Bundle + C2PA lock | Tier 1 & Tier 2 `c2pa-badge`, 64-hex `bundle-sha256`, 5-rung `why-ladder-list`, Tier 4 `pin-asset-btn` + `active-asset-sha` cross-route persistence |

---

## 3. Test Architecture

### 3.1 Dual `webServer` Topology (`playwright.config.ts`)
Playwright manages two live processes sequentially/concurrently before executing any spec:
1. **FastAPI Backend (`http://127.0.0.1:8000`)**:
   - Command: `.venv/bin/uvicorn apps.api.main:app --host 127.0.0.1 --port 8000` (falls back to `uvicorn` on `PATH` in CI).
   - Readiness probe: `GET http://127.0.0.1:8000/v1/health`.
   - Environment: `LUMEN_WORKER_MODE=mock` (deterministic Zero-GPU worker).
2. **Vite Production Preview (`http://127.0.0.1:4173`)**:
   - Command: `pnpm --filter web preview --host 127.0.0.1 --port 4173`.
   - Readiness probe: `GET http://127.0.0.1:4173`.
   - `reuseExistingServer: !process.env.CI`, `timeout: 60_000`.

### 3.2 Chromium Browser Resolution
- If `PLAYWRIGHT_BROWSERS_PATH` is unset and `/opt/ms-playwright` exists on disk, `playwright.config.ts` automatically sets `PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright` before loading `@playwright/test` via `createRequire(resolve(process.cwd(), 'package.json'))` so pre-cached Chromium binaries are used offline without downloads.
- If Playwright's managed Chromium binary (`chromium.executablePath()`) is absent on disk, `playwright.config.ts` falls back cleanly to `/usr/bin/google-chrome`.
- Execution runs headless with `workers: 1`, `fullyParallel: false`, `retries: 1`, `timeout: 45_000`, `trace: 'retain-on-failure'`, and `screenshot: 'only-on-failure'`.

### 3.3 Runtime Guards (`attachRuntimeGuards`)
Every Playwright test attaches four listeners to `page`:
- `console` (`msg.type() === 'error'`)
- `pageerror`
- `response` (`status >= 400`)
- `requestfailed` — explicitly ignores benign `ERR_ABORTED` on `/v1/contact/stream` (60 Hz WebSocket) and `/v1/shader/relight` (SSE stream) caused by normal client teardown during route navigation/unmount.

All recorded error arrays must be empty (`[]`) for any test to pass.

### 3.4 GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)
Triggered on `push` to `main` and `pull_request` targeting `main` with two independent jobs:
1. **`backend-and-invariants`**: Python 3.12 with `LUMEN_WORKER_MODE=mock`, `uv sync --locked --all-extras`, then via `uv run --locked`: `pytest specs/acceptance/test_invariants.py -v`, `pytest tests/ -v`, `ruff check packages apps specs/acceptance tests`, `mypy --explicit-package-bases packages apps specs/acceptance tests`.
2. **`frontend-and-e2e`**: `pnpm/action-setup@v4` (reading `packageManager: pnpm@12.21.0` from root `package.json`) + Node 22 + Python 3.12, installs Python backend + pnpm workspace, runs `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm size` (initial bundle budgets), `pnpm exec playwright install --with-deps chromium`, and `pnpm test:e2e`.

---

## 4. Test Tiers Summary

| Tier | Scope | What It Verifies |
|---|---|---|
| **Tier 1** | Smoke & Runtime Health | `/surface` renders (the e2e check still expects `/` to redirect to `/surface`, but `/` now shows the platform home, so that assertion needs updating); `surface-view`, `gate-status-pill`, `active-asset-sha`, `c2pa-badge`, 64-hex `bundle-sha256`, and 5-rung `why-ladder-list` render with 0 console/page/HTTP errors. |
| **Tier 2** | Viewport × Theme Matrix & Mobile Accessibility | All 5 routes × 2 viewports (`1280×800` desktop, `390×844` mobile) × 2 themes (`research-light`, `research-dark`); verifies `document.documentElement.dataset.theme`, `/contact` WebSocket connection, zero horizontal overflow (`scrollWidth <= clientWidth`), and mobile slide-over inspector drawer open/content/close behavior. |
| **Tier 3** | Per-Product Interactive Flows & Non-Compensatory Gates | Live REST (`/surface`, `/motion`, `/twin`), 60 Hz WebSocket (`/contact`), and SSE (`/shader`) controls; verifies non-compensatory gate transitions (`PASS` ↔ `GATED_BLOCKED`/`SAFE_HOLD`/`CALIBRATION_REQUIRED`) and deterministic canonical `bundle-sha256` updates. |
| **Tier 4** | Cross-Product Stateful Workflow | Pins a new content-addressed asset via `pin-asset-btn` (`POST /v1/assets`), verifies `active-asset-sha` updates, and confirms the pinned SHA-256 persists across all 5 product routes with valid 64-hex `bundle-sha256` and `c2pa-badge`. |
| **Tier 5** | Adversarial Hardening *(Deferred to M5)* | Edge-case fault injection, boundary stress testing, and cross-repo integration verification executed in M5 after M2 (backend), M3 (frontend), and M4 (E2E infrastructure) converge. |

---

## 5. Running Locally

```bash
# Ensure backend virtualenv and frontend production bundle are built first:
pnpm build

# Run full Playwright E2E suite against live FastAPI (mock worker) + Vite preview:
LUMEN_WORKER_MODE=mock npx playwright test
```
