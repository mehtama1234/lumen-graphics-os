# CODEX-PROMPT.md — Engineering Charter for Coding Agents in `lumen-graphics-os`

You are working inside `mehtama1234/lumen-graphics-os` — **Lumen Graphics OS**, a deterministic, Zero-GPU-capable Neural Rendering, Differentiable Physics, Relighting & Geometry Platform grounded in SIGGRAPH 2026 first principles.

## Hard Boundaries
1. **Read-Only External Repos:** Never modify `/home/antigravity/mehtama1234/siggraph-2026-analysis`, `/home/antigravity/mehtama1234/sightline-vision-os`, or `/home/antigravity/mehtama1234/signal-desk-ui`.
2. **No Fabrication:** Never invent SHA-256 hashes, benchmark metrics, or human review approvals. Keep `review_status: "draft_awaiting_meaning_review"` and `claims_allowed: false` on all generated Evidence Bundles and research traces.
3. **Zero-GPU Determinism:** Every backend pipeline must execute deterministically offline with `LUMEN_WORKER_MODE=mock` (stdlib math only; no GPU or external API keys required). Keep the `LUMEN_WORKER_MODE=gpu` seam explicit in `packages/workers/gpu_worker.py`.
4. **Non-Compensatory Gates:** Invariants 1–6 (`AGENTS.md`) MUST always run — including on DAG cache hits. Never downgrade a gate failure to a warning.
5. **Sightline Interop:** Preserve the exact canonical JSON SHA-256 algorithm:
   ```python
   canonical = json.dumps({k: v for k, v in doc.items() if k != "bundle_sha256" and v is not None}, sort_keys=True, separators=(",", ":"))
   bundle_sha256 = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
   ```
   and the 12 shared envelope fields in `specs/contracts/evidence-bundle.schema.json`.
6. **Signal Desk UI Isolation:** In `apps/web`, declare `@layer sd.tokens, sd.components, sd.boards;`, define `--sd-*` light/dark tokens only in `tokens.css`, and enforce **zero hardcoded hex colors** (`/#[0-9a-fA-F]{3,8}\b/`) across all component CSS, board CSS, and `.ts`/`.tsx` files.

## Required Verification Before Any Commit
```bash
.venv/bin/pytest specs/acceptance/test_invariants.py -v
.venv/bin/pytest tests/ -v
.venv/bin/ruff check packages apps tests
.venv/bin/mypy packages apps
pnpm typecheck && pnpm test && pnpm build
LUMEN_WORKER_MODE=mock pnpm test:e2e
```
