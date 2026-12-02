# AGENTS.md — Lumen Graphics OS Governance, Invariants & First-Principles Standard

Every code change, specification, research trace, fixture, or user-facing explanation in `mehtama1234/lumen-graphics-os` must uphold the **6 Non-Negotiable Graphics OS Invariants** and the **First-Principles Research + Mental-Model-Lab (MML)** contract.

---

## 1. The 6 Non-Negotiable Graphics OS Invariants

All 6 invariants are **non-compensatory**: a high score on one metric never excuses a violation of another. Every product pipeline MUST evaluate its invariant gate even on DAG cache hits.

| # | Invariant | Scope / Product | Binding Fundamental Limit | Exact Threshold / Rule |
|---|---|---|---|---|
| **1** | **Pinned Provenance & Canonical Evidence Lock** | Global (all 5 products) | Evidence / Provenance | Zero unpinned geometry/material/render assets. Every input is content-addressed by 64-hex `input_sha256`, every run emits a canonical SHA-256 `EvidenceBundle` (100% compatible with `mehtama1234/sightline-vision-os`), and every asset carries an OpenUSD/C2PA HMAC-SHA256 provenance lock (`c2pa_verified: true`). |
| **2** | **Surface Manifoldness & BRDF Energy Conservation** | **Lumen Surface** (`lab01` + `lab04`) | `information` | `non_manifold_edges == 0` AND `brdf_energy_max <= 1.0`. Violations set `gate_status = "GATED_BLOCKED"` or `"CALIBRATION_REQUIRED"`. |
| **3** | **Contact-Safe Zero Interpenetration & Energy Bound** | **Lumen Contact** (`lab02`) | `boundary_constraint` | `max_penetration_mm == 0.0` AND `energy_drift_pct <= 1.0`. Violations set `gate_status = "SAFE_HOLD"`. |
| **4** | **Real-Time Frame Budget & Unbiased Flux Conservation** | **Lumen Shader** (`lab03`) | `waiting_or_movement` | `frame_time_ms <= 16.6` (60 FPS budget) AND `flux_error_pct <= 2.0`. Violations set `gate_status = "GATED_BLOCKED"` or `"CALIBRATION_REQUIRED"`. |
| **5** | **Physics-Constrained Character Motion** | **Lumen Motion** (`lab06` + `lab05`) | `feedback_or_delay` | `foot_skate_mm_s <= 15.0` AND `joint_violations == 0`. Violations set `gate_status = "SAFE_HOLD"`. |
| **6** | **Perceptual Display Fidelity & Deterministic Isolation** | **Lumen Twin** (`lab08` + `lab07`) & Studio UI | `incentive_or_proxy_gap` | `delta_e2000 <= 2.0` AND deterministic offline Zero-GPU execution (`LUMEN_WORKER_MODE=mock`) AND strict `@layer sd.tokens, sd.components, sd.boards` CSS cascade isolation with **0 hardcoded hex colors** outside `tokens.css`. |

---

## 2. Evidence Pinning & Human-Review Lock (Research-Signals Rule)

- Pin every SIGGRAPH 2026 upstream source in `knowledge/siggraph-2026/TRACEABILITY-MATRIX.md` with its exact relative path, upstream git commit (`da4445c86c0ed38207c59758b89bd2410ed05119`), exact `source_sha256` hash, and truthful `inspection_scope` (`complete_source_read` or `selected_sections_read`).
- Never invent numbers, titles, SHA-256 hashes, or benchmark claims.
- Keep `review_status: "draft_awaiting_meaning_review"` and `claims_allowed: false` on every generated Evidence Bundle and research trace until a human completes Meaning Review (`Accept / Revise / Reject`).
- Never modify read-only upstream repositories (`/home/antigravity/mehtama1234/siggraph-2026-analysis`, `/home/antigravity/mehtama1234/sightline-vision-os`, `/home/antigravity/mehtama1234/signal-desk-ui`).

---

## 3. The 5-Rung Why-Ladder (No Fake "Why" Answers)

Every core mechanism explanation in `TRACEABILITY-MATRIX.md`, `/v1/research/trace/{product}`, and the Lumen Studio right inspector must climb all five rungs until it hits a concrete fundamental limit:

1. **`what_changed`** — The exact method, solver, or design change.
2. **`why_it_helps`** — The immediate causal mechanism. Never use circular result-words (*"more robust"*, *"more efficient"*, *"works better"*, *"better performance"*, *"higher accuracy"*, *"more scalable"*).
3. **`why_that_matters` + `fundamental_limit`** — Name one of the 6 fundamental limits: `information`, `waiting_or_movement`, `feedback_or_delay`, `sample_support`, `boundary_constraint`, or `incentive_or_proxy_gap`.
4. **`simple_picture`** — A concrete everyday physical or human picture anyone can visualize.
5. **`disproof_test`** — The exact falsifiable test or condition that would prove the explanation wrong.

---

## 4. MML 3-Layer Plain-Language Contract (Everyday Words First)

- **Layer 1 (Plain Answer):** Open with an everyday puzzle and answer it using **4–6 declared ordinary words** (`everyday_words`). Zero technical jargon, zero marketing clichés (*revolutionary, paradigm shift, state-of-the-art, holistic, unlocks, seamless, game-changer, synergy*), and short sentences (`<= 26` words average). State the answer-changing condition.
- **Layer 2 (Analogy & Transfer):** Give a familiar analogy, explicitly state `what_analogy_does_not_preserve`, and provide an unfamiliar transfer puzzle with `strong / partial / misconception` rubric anchors.
- **Layer 3 (Precise Terms & Evidence):** Attach technical terms only *after* everyday meaning is clear, anchored to plain words, with explicit claim boundaries, pinned `source_sha256` hashes, and deterministic verification commands.

---

## 5. Engineering & Verification Hygiene

- Use the local `.venv` (`uv venv .venv && uv pip install --python .venv/bin/python -e ".[dev]"`) for all Python execution.
- Keep `ruff check packages apps tests`, `mypy packages apps`, `pytest specs/acceptance/test_invariants.py -v`, `pytest tests/ -v`, `pnpm typecheck`, `pnpm build`, and Playwright E2E green before pushing to `origin/main`.
- Do not hardcode hex color literals (`#[0-9a-fA-F]{3,8}`) anywhere outside `@layer sd.tokens` in `tokens.css`.
