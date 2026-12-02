"""Production GPU worker seam for LUMEN_WORKER_MODE=gpu."""

from __future__ import annotations

from typing import Literal

from packages.core.models import ProductName
from packages.workers.base import GraphicsWorker, WorkerRequest, WorkerResult

GPU_BACKEND_MAP: dict[ProductName, str] = {
    "surface": "CUDA / OpenUSD Hydra Geometry & Inverse Material Solver",
    "contact": "NVIDIA Warp / Newton Differentiable GPU IPC/MPM Solver",
    "shader": "RTX Neural Shaders / OptiX Path-Tracing Reservoir Engine",
    "motion": "CUDA Physics-Constrained RL Character & World-Model Engine",
    "twin": "OpenUSD Hydra / Omniverse RTX Perceptual Digital Twin Engine",
}


class GpuGraphicsWorker(GraphicsWorker):
    """Explicit production GPU seam that fails cleanly when GPU runtimes are absent."""

    worker_mode: Literal["mock", "gpu"] = "gpu"

    def infer(self, request: WorkerRequest) -> WorkerResult:
        backend = GPU_BACKEND_MAP.get(request.pool, "CUDA / NVIDIA Warp / RTX Neural Shaders / OpenUSD Hydra")
        raise NotImplementedError(
            f"GPU worker backend '{backend}' is not provisioned in this Zero-GPU environment "
            f"(pool={request.pool!r}, model_version={request.model_version!r}). "
            "Set LUMEN_WORKER_MODE=mock to run deterministic Zero-GPU SIGGRAPH 2026 kernels."
        )
