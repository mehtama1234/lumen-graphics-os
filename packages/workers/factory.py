"""Environment-driven GraphicsWorker factory reading LUMEN_WORKER_MODE."""

from __future__ import annotations

import os
from typing import Literal

from packages.workers.base import GraphicsWorker
from packages.workers.gpu_worker import GpuGraphicsWorker
from packages.workers.mock_worker import MockGraphicsWorker


def get_worker_mode(explicit_mode: str | None = None) -> Literal["mock", "gpu"]:
    """Resolve active worker mode from explicit argument or LUMEN_WORKER_MODE env var."""
    raw = (
        explicit_mode
        if explicit_mode is not None
        else os.environ.get("LUMEN_WORKER_MODE", "mock")
    ).strip().lower()
    if raw == "mock":
        return "mock"
    if raw == "gpu":
        return "gpu"
    raise ValueError(f"Unsupported LUMEN_WORKER_MODE={raw!r}; expected 'mock' or 'gpu'")


def create_worker(explicit_mode: str | None = None) -> GraphicsWorker:
    """Instantiate MockGraphicsWorker or GpuGraphicsWorker based on resolved mode."""
    mode = get_worker_mode(explicit_mode)
    if mode == "gpu":
        return GpuGraphicsWorker()
    return MockGraphicsWorker()
