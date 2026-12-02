# ADR-002: Deterministic Zero-GPU Worker & Non-Compensatory Cached DAG Orchestrator

- **Status:** Accepted
- **Date:** 2026-12-02
- **Applies To:** `packages/orchestrator/dag.py`, `packages/workers/*`, `packages/core/invariants.py`

---

## Context

Graphics workloads (neural radiance relighting, IPC/MPM contact solvers, differentiable mesh/BRDF capture, FK retargeting, and digital-twin verification) typically require high-end GPUs, making continuous integration slow, flaky, or impossible on CPU-only runners. At the same time, caching deterministic compute nodes must never allow a stale cache entry to bypass safety or physical invariant checks.

## Decision

1. **Zero-GPU `MockGraphicsWorker` Grounded in SIGGRAPH 2026 Labs 01–08:**
   The default worker mode (`LUMEN_WORKER_MODE=mock`) executes pure-Python stdlib mathematical kernels directly derived from `siggraph-2026-analysis/labs/lab01`–`lab08`:
   - `surface`: area-locked Laplacian smoothing (`lab01`) + two-angle diffuse/specular separation (`lab04`).
   - `contact`: implicit-damped symplectic stepping with IPC repulsive barrier vs. explicit Euler (`lab02`).
   - `shader`: defensive 80/20 mixture importance sampling of a narrow Gaussian lamp (`lab03`).
   - `motion`: 5-bone 2D FK retargeting with floor-contact & joint-limit clamps (`lab06`) + 360° landmark loop anchoring (`lab05`).
   - `twin`: gaze-contingent foveated shading + OpenUSD non-destructive overrides (`lab07`) + domain-randomized sim-to-real transfer envelope (`lab08`).
2. **Explicit Production GPU Seam (`LUMEN_WORKER_MODE=gpu`):**
   `packages/workers/gpu_worker.py` defines `GpuGraphicsWorker` mapping each pool to its production CUDA/Warp/OptiX/OpenUSD backend and raises an actionable `NotImplementedError` when invoked without GPU bindings.
3. **Cache Compute, Never Cache Gate Decisions:**
   `DeterministicDagOrchestrator` validates `is_valid_sha256(input_sha256)` on entry and memoizes worker outputs by `(input_sha256, model_version, params_hash)`. On every invocation — including cache hits — the non-compensatory `gate_check` function executes unconditionally.

## Consequences

- **Positive:** 100% deterministic, sub-second CI execution with zero GPU or native C/CUDA dependencies; mathematically faithful failure modes when users disable safety locks (e.g., disabling IPC barrier or area lock immediately flips `gate_status` from `PASS` to `SAFE_HOLD` / `GATED_BLOCKED`).
- **Trade-off:** Production photorealistic rendering requires plugging real CUDA/Warp/OptiX kernels into `GpuGraphicsWorker`.
