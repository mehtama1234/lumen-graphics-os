# System Design — Frontend (`apps/web` — Lumen Studio)

## 1. Stack & Workspace Constraints

- **Framework:** React 19, TypeScript 5.8, Vite 6, React Router 7, TanStack Query 5, Zustand 5.
- **Offline CI Design-System Parity:** Because `@mehtama1234/signal-desk-ui` is published to private GitHub Packages and unavailable on public npm, `apps/web` vendors the exact Signal Desk UI token palette and cascade layer architecture locally, matching `sightline-vision-os`:
  ```css
  @layer sd.tokens, sd.components, sd.boards;
  ```
- **Strict Zero-Hex Isolation (Invariant 6):**
  - `apps/web/src/styles/tokens.css` (`@layer sd.tokens`): the **sole** file permitted to declare hex color literals, defining light (`:root, [data-theme="research-light"], [data-theme="light"]`) and dark (`[data-theme="research-dark"], [data-theme="dark"]`) `--sd-*` semantic tokens.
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
