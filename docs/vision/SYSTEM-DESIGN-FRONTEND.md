# System Design — Frontend (`apps/web` — Lumen Studio)

## 1. Stack & Workspace Constraints

- **Framework:** React 19, TypeScript 5.8, Vite 6, React Router 7, TanStack Query 5, Zustand 5.
- **Signal Desk UI:** `apps/web` pins an immutable Git commit of `@mehtama1234/signal-desk-ui`, loads its public `css/core.css` and `css/vision.css` entries, and uses the shared `Button` component for product actions and shell controls. The app does not copy the kit's token stylesheet. Its remaining `.sd-*` CSS helpers are under migration and must be removed when the matching public primitive is adopted and parity is checked.

The current branch pins Signal Desk commit `04e787c1383f41e1ade454ce5d35043139e50336`, which makes the Evidence Bundle JSON preview keyboard-focusable and exposes the Reset zoom control's visible `100%` text in its accessible name. Lumen's local consumer checks pass at this pin; see [the pin verification evidence](evidence/lumen-signal-desk-accessibility-pin-2026-12-05.json). Hosted install remains dependent on the read-only `SIGNAL_DESK_READ_TOKEN` secret.
- **Vision component boundary:** the current `./vision` React widgets model Sightline splats, coordinate claims, reflex telemetry, and CVPR provenance. Lumen currently has no graphics widget with matching semantics; its contact, relighting, and geometry views remain product-specific while a separate `./graphics` proposal awaits design-canvas review.
- **Strict Zero-Hex Isolation (Invariant 6):** the upstream Signal Desk token entry is the canonical color source. The Lumen app contains no local color literals; its `components.css` stays in `@layer sd.components`, its `app.css` stays in `@layer sd.boards`, and all `.ts` / `.tsx` files contain no hardcoded hex colors.
  - Signal Desk's `css/core.css` and `css/vision.css` provide shared tokens and component layers, including light (`research-light`) and dark (`research-dark`) themes.
  - `apps/web/src/styles/components.css` (`@layer sd.components`): reusable Signal Desk UI primitives — **0 hardcoded hex colors**.
  - `apps/web/src/styles/app.css` (`@layer sd.boards`): 3-pane Lumen Studio layout & product boards — **0 hardcoded hex colors**.
  - All `.ts` / `.tsx` files: **0 hardcoded hex colors**. Canvas and SVG visualizers read live computed theme colors via `getComputedStyle(document.documentElement).getPropertyValue('--sd-...')` and redraw on theme toggle.

## 2. 3-Pane Lumen Studio Shell

- **Sticky Top Bar:** Brand mark (`Lumen Studio`), worker mode indicator (`mock` / `gpu`), active asset SHA-256 badge (`data-testid="active-asset-sha"`), live Gate Status pill (`data-testid="gate-status-pill"`), mobile inspector toggle (`data-testid="mobile-inspector-toggle"`), and light/dark theme toggle (`data-testid="theme-toggle"`).
- **Left Rail (`236px` desktop):** 5-product navigation (`nav-surface`, `nav-contact`, `nav-shader`, `nav-motion`, `nav-twin`) + Content-Addressed Asset Queue with `+ Pin Asset` (`data-testid="pin-asset-btn"`, calls `POST /v1/assets`).
- **Center Stage (`minmax(0, 1fr)`):** Interactive product workbench with controls bar, KPI scorecard, and live Canvas/SVG visualizer for each route (`/surface`, `/contact`, `/shader`, `/motion`, `/twin`; `/` redirects to `/surface`).
- **Right Inspector (`360px` desktop; slide-over drawer at `<= 1023px` mobile):**
  - 3 tabs: `Provenance & MML`, `Gate Scorecard`, `Research Receipt`.
  - Displays C2PA badge (`data-testid="c2pa-badge"`), truthful `review_status` (`draft_awaiting_meaning_review`) & `claims_allowed: false`, binding fundamental limit badge, `input_sha256` & `bundle_sha256` (`data-testid="bundle-sha256"`), 5-Rung Why-Ladder `<ol>` (`data-testid="why-ladder-list"`), and copyable Evidence Bundle JSON.
- **Responsive Mobile (`390×844`):** Single-column layout with `overflow-x: clip`, wrapping nav pills, and fixed slide-over inspector drawer (`scrollWidth <= clientWidth` enforced by Playwright E2E).

## 3. Live API Integration

- `VITE_API_BASE_URL` defaults to `http://127.0.0.1:8000`; WebSocket URL derives automatically (`ws://` / `wss://`).
- `POST /v1/shader/relight` SSE stream parsed via `fetch()` + `ReadableStream` + `TextDecoder` (supporting live progress scrubbers and clean `AbortController` teardown on unmount).
- `WS /v1/contact/stream` drives a 60 Hz Canvas oscilloscope with real-time IPC barrier toggle and stiffness controls.

## 4. Shared Controls and Size Budgets

- Shell and product-action buttons use the public Signal Desk `Button` from the core entry. Local `.sd-btn` rules and the unconsumed copied token stylesheet were removed.
- `apps/web/size-budget.json` caps initial JavaScript at 150 kB gzip and initial CSS at 48 kB gzip. `pnpm size` measures built HTML entry assets and fails when either cap is exceeded; CI runs this budget check after the production build.
- At the 2026-12-03 UI migration checkpoint, the build measured 133.66 kB initial JavaScript gzip and 41.35 kB initial CSS gzip. The remaining local cards, badges, pills, form controls, and inspector stay app-specific until a semantically matching core component is wired and checked.
