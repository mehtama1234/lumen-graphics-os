# ADR-003: Signal Desk UI CSS Cascade Layers & Strict Zero-Hex Token Isolation

- **Status:** Accepted
- **Date:** 2026-12-02
- **Applies To:** `apps/web/src/styles/*`, `apps/web/src/**`, Invariant 6

---

## Context

`LONG-TERM-GOAL.md` mandates that **Lumen Studio** (`apps/web`) adhere to the `@mehtama1234/signal-desk-ui` design system (`@layer sd.tokens, sd.components, sd.boards` and `--sd-*` light/dark tokens) with **0 hardcoded hex colors** in components or views. However, `@mehtama1234/signal-desk-ui` is published to private GitHub Packages (returning `404` on public npm) and `/home/antigravity/mehtama1234/signal-desk-ui` is read-only and unbuilt.

## Decision

1. **Vendor Signal Desk UI Tokens & Cascade Layers Locally:**
   Mirroring `sightline-vision-os`, `apps/web` declares the exact Signal Desk cascade order:
   ```css
   @layer sd.tokens, sd.components, sd.boards;
   ```
   - `apps/web/src/styles/tokens.css` (`@layer sd.tokens`): defines both light (`:root, [data-theme="research-light"], [data-theme="light"]`) and dark (`[data-theme="research-dark"], [data-theme="dark"]`) `--sd-*` custom properties. Hex color literals are permitted **only** in `tokens.css`.
   - `apps/web/src/styles/components.css` (`@layer sd.components`): reusable UI primitives referencing `var(--sd-*)` exclusively.
   - `apps/web/src/styles/app.css` (`@layer sd.boards`): 3-pane Lumen Studio layout and responsive mobile drawer referencing `var(--sd-*)` exclusively.
2. **Dynamic Canvas/SVG Theme Resolution:**
   All interactive Canvas and SVG visualizers (mesh contour, 60 Hz contact oscilloscope, progressive shader preview, FK skeleton, ΔE2000 / foveated gaze map) read live computed token values via `getComputedStyle(document.documentElement).getPropertyValue('--sd-...')` and never embed hex literals in `.ts`/`.tsx`.
3. **Automated Zero-Hex & Layer Audit (Invariant 6):**
   Both Vitest (`apps/web`) and `specs/acceptance/test_invariants.py` scan component CSS, board CSS, and `.ts`/`.tsx` files to assert `@layer sd.components` presence and zero matches for `/#[0-9a-fA-F]{3,8}\b/`.

## Consequences

- **Positive:** 100% offline/CI installable via public npm without private registry tokens; instant light/dark theme parity across DOM, SVG, and Canvas; deterministic cascade specificity preventing style bleed.
- **Trade-off:** If `@mehtama1234/signal-desk-ui` introduces new `--sd-*` tokens upstream, `tokens.css` must be synced manually.
