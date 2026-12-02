"""Unit tests for MockGraphicsWorker, GpuGraphicsWorker seam, factory, and DeterministicDagOrchestrator."""

from __future__ import annotations

import pytest

from packages.core.crypto import sha256_text
from packages.core.invariants import evaluate_invariant_2
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.workers.base import WorkerRequest
from packages.workers.factory import create_worker, get_worker_mode
from packages.workers.gpu_worker import GpuGraphicsWorker
from packages.workers.mock_worker import MockGraphicsWorker


def test_worker_factory_and_gpu_seam(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("LUMEN_WORKER_MODE", raising=False)
    assert get_worker_mode() == "mock"
    assert isinstance(create_worker(), MockGraphicsWorker)

    monkeypatch.setenv("LUMEN_WORKER_MODE", "gpu")
    assert get_worker_mode() == "gpu"
    gpu_worker = create_worker()
    assert isinstance(gpu_worker, GpuGraphicsWorker)

    with pytest.raises(NotImplementedError, match="NVIDIA Warp"):
        gpu_worker.infer(
            WorkerRequest(
                pool="contact",
                input_sha256=sha256_text("contact"),
                model_version="lumen-gpu-contact-v1",
                params={},
            )
        )

    with pytest.raises(ValueError, match="Unsupported LUMEN_WORKER_MODE"):
        get_worker_mode("invalid")


def test_dag_caching_still_executes_gates_every_time() -> None:
    worker = MockGraphicsWorker()
    dag = DeterministicDagOrchestrator(worker)
    input_sha = sha256_text("cached-surface")
    gate_calls = 0

    def _gate_check(results: dict[str, object]) -> list[object]:
        nonlocal gate_calls
        gate_calls += 1
        return [evaluate_invariant_2(0, 0.8)]

    node = DagNode(
        node_id="surface",
        pool="surface",
        model_version="lumen-mock-surface-v1",
        params={"views": 2, "area_lock": True},
    )

    _, _, status1, hit1 = dag.run_dag(
        input_sha256=input_sha,
        model_version="lumen-mock-surface-v1",
        params={"views": 2, "area_lock": True},
        nodes=[node],
        gate_check=_gate_check,  # type: ignore[arg-type]
    )
    _, _, status2, hit2 = dag.run_dag(
        input_sha256=input_sha,
        model_version="lumen-mock-surface-v1",
        params={"views": 2, "area_lock": True},
        nodes=[node],
        gate_check=_gate_check,  # type: ignore[arg-type]
    )

    assert status1 == "PASS"
    assert status2 == "PASS"
    assert hit1 is False
    assert hit2 is True
    assert gate_calls == 2


def test_mock_worker_deterministic_kernels() -> None:
    worker = MockGraphicsWorker()
    sha = sha256_text("determinism-check")

    surf = worker.infer(
        WorkerRequest(
            pool="surface",
            input_sha256=sha,
            model_version="lumen-mock-surface-v1",
            params={"views": 1, "area_lock": True},
        )
    )
    assert surf.output["parameter_error"] == 0.525
    assert surf.output["area_ratio"] == 1.0
    assert len(surf.output["original_points"]) == 36

    twin = worker.infer(
        WorkerRequest(
            pool="twin",
            input_sha256=sha,
            model_version="lumen-mock-twin-v1",
            params={"foveated_rendering": True, "domain_randomization": True},
        )
    )
    assert twin.output["shading_work_saved_pct"] == 76.8
    assert twin.output["transfer_rate"] == 1.0
    assert twin.output["usd_non_destructive_overrides"] == 2
