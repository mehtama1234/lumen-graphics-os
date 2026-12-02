"""Deterministic content-addressed DAG orchestrator.

Caches worker outputs by (input_sha256, model_version, params_hash), while ALWAYS
executing non-compensatory invariant gate checks even on cache hits.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from packages.core.crypto import compute_params_hash, is_valid_sha256
from packages.core.invariants import merge_gate_status
from packages.core.models import GateEvaluation, GateStatus, ProductName
from packages.workers.base import GraphicsWorker, WorkerRequest, WorkerResult

CacheKey = tuple[str, str, str]
GateCheckFn = Callable[[dict[str, WorkerResult]], list[GateEvaluation]]


@dataclass(frozen=True)
class DagNode:
    """Single execution node in a product DAG."""

    node_id: str
    pool: ProductName
    model_version: str
    params: dict[str, Any]


class DeterministicDagOrchestrator:
    """Content-addressed DAG executor with mandatory non-compensatory gate enforcement."""

    def __init__(self, worker: GraphicsWorker) -> None:
        self._worker = worker
        self._cache: dict[CacheKey, dict[str, WorkerResult]] = {}

    @property
    def worker(self) -> GraphicsWorker:
        return self._worker

    def clear_cache(self) -> None:
        self._cache.clear()

    def run_dag(
        self,
        *,
        input_sha256: str,
        model_version: str,
        params: dict[str, Any],
        nodes: list[DagNode],
        gate_check: GateCheckFn,
    ) -> tuple[dict[str, WorkerResult], list[GateEvaluation], GateStatus, bool]:
        """Run a product DAG with caching; always evaluate non-compensatory gates."""
        if not is_valid_sha256(input_sha256):
            raise ValueError(
                f"Invariant 1 violation: unpinned or invalid input_sha256={input_sha256!r}"
            )

        params_hash = compute_params_hash(params)
        cache_key: CacheKey = (input_sha256, model_version, params_hash)

        if cache_key in self._cache:
            node_results = dict(self._cache[cache_key])
            cache_hit = True
        else:
            node_results = {}
            for node in nodes:
                req = WorkerRequest(
                    pool=node.pool,
                    input_sha256=input_sha256,
                    model_version=node.model_version,
                    params=node.params,
                )
                node_results[node.node_id] = self._worker.infer(req)
            self._cache[cache_key] = dict(node_results)
            cache_hit = False

        # Non-compensatory gates ALWAYS execute, even on cache hits.
        gate_evaluations = gate_check(node_results)
        overall_status = merge_gate_status(gate_evaluations)
        return node_results, gate_evaluations, overall_status, cache_hit
