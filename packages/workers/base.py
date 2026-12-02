"""Abstract worker interface and typed request/result envelopes."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Literal

from packages.core.models import ProductName


@dataclass(frozen=True)
class WorkerRequest:
    """Typed inference/simulation request dispatched by the DAG orchestrator."""

    pool: ProductName
    input_sha256: str
    model_version: str
    params: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class WorkerResult:
    """Typed result returned by a GraphicsWorker pool."""

    pool: ProductName
    worker_mode: Literal["mock", "gpu"]
    model_id: str
    latency_ms: float
    output: dict[str, Any]
    fixture_source: str


class GraphicsWorker(ABC):
    """Abstract worker interface implemented by MockGraphicsWorker and GpuGraphicsWorker."""

    worker_mode: Literal["mock", "gpu"]

    @abstractmethod
    def infer(self, request: WorkerRequest) -> WorkerResult:
        """Execute deterministic graphics inference or physics simulation for the requested pool."""
