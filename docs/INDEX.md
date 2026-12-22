# Documentation Index — Lumen Graphics OS (`lumen-graphics-os`)

Single entry point for engineers, studio leads, and AI agents building or deploying **Lumen Graphics OS** (5 physical graphics tools, 246 automated tests, 72 web Vitest checks).

## Enterprise & Architecture Documents (`docs/`)
| File | Audience | Scope |
| :--- | :--- | :--- |
| [`ENTERPRISE_PRODUCTION_BLUEPRINT.md`](ENTERPRISE_PRODUCTION_BLUEPRINT.md) | Platform engineers & security reviewers | Hosted FastAPI gateway, 5 ms saved-recipe path vs async mesh/cloth workers, PostgreSQL state, SSO/RBAC, and chained tamper-proof receipts |

## Web Application & Verification Commands (`apps/web/`)
- **Conference Suite Route:** `/conference` ([`apps/web/src/views/ConferenceView.tsx`](../apps/web/src/views/ConferenceView.tsx)) — 10-Slide Keynote, 6-Chapter Plain-Language Whitepaper, and 8-Unit Course.
- **Verify Types, Build & 72 Tests:** `cd apps/web && npx tsc --noEmit && npm run build && npx vitest run` (strict 0-hex-color, 0-cliché, `<150 kB` initial JS, `<48 kB` initial CSS gates).
