"""Explicit one-shot fault injection for isolated Compose integration tests."""

from __future__ import annotations

from dataclasses import replace
from threading import Lock

from packages.workers.base import GraphicsWorker, WorkerRequest, WorkerResult

_GATE_BREACHES: dict[str, dict[str, int | float]] = {
    "surface": {"non_manifold_edges": 1},
    "contact": {"max_penetration_mm": 0.1},
    "shader": {"frame_time_ms": 100.0},
    "motion": {"joint_violations": 1},
    "twin": {"delta_e2000": 3.0},
}


class OneShotGateFaultWorker(GraphicsWorker):
    """Wrap a deterministic worker and breach one selected hard gate exactly once."""

    def __init__(self, delegate: GraphicsWorker, product: str) -> None:
        if product not in _GATE_BREACHES:
            raise ValueError(f"Unsupported test gate fault: {product!r}")
        if delegate.worker_mode != "mock":
            raise ValueError("Gate fault injection is restricted to the mock worker.")
        self._delegate = delegate
        self._product = product
        self._lock = Lock()
        self._injected = False
        self.worker_mode = "mock"

    def infer(self, request: WorkerRequest) -> WorkerResult:
        result = self._delegate.infer(request)
        if request.pool != self._product:
            return result
        with self._lock:
            if self._injected:
                return result
            self._injected = True
        return replace(result, output={**result.output, **_GATE_BREACHES[self._product]})
