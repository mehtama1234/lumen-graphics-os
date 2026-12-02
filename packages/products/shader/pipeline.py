"""Lumen Shader pipeline — importance-sampled path tracing & real-time relighting (Invariant 4)."""

from __future__ import annotations

from typing import Any

from packages.core.c2pa import sign_c2pa_manifest
from packages.core.crypto import build_evidence_bundle, compute_params_hash
from packages.core.invariants import (
    evaluate_invariant_1,
    evaluate_invariant_4,
    merge_gate_status,
)
from packages.core.models import ProductResponse, ShaderRequest
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.products.research_trace import PRODUCT_SIGGRAPH_TRACES
from packages.workers.base import WorkerResult

SHADER_MODEL_VERSION = "lumen-mock-shader-v1"


def run_shader_pipeline(
    request: ShaderRequest,
    orchestrator: DeterministicDagOrchestrator,
    *,
    openusd_uri: str | None = None,
) -> ProductResponse:
    """Execute Lumen Shader DAG, evaluate Invariant 4 + Invariant 1, and return canonical EvidenceBundle."""
    params: dict[str, Any] = request.model_dump(exclude={"input_sha256"})
    params_hash = compute_params_hash(params)

    def _gate_check(results: dict[str, WorkerResult]) -> list[Any]:
        out = results["shader"].output
        return [
            evaluate_invariant_4(
                frame_time_ms=float(out["frame_time_ms"]),
                flux_error_pct=float(out["flux_error_pct"]),
            )
        ]

    node_results, product_evals, product_status, cache_hit = orchestrator.run_dag(
        input_sha256=request.input_sha256,
        model_version=SHADER_MODEL_VERSION,
        params=params,
        nodes=[
            DagNode(
                node_id="shader",
                pool="shader",
                model_version=SHADER_MODEL_VERSION,
                params=params,
            )
        ],
        gate_check=_gate_check,
    )

    worker_res = node_results["shader"]
    metrics = worker_res.output
    bundle_metrics = {
        "frame_time_ms": metrics["frame_time_ms"],
        "flux_error_pct": metrics["flux_error_pct"],
        "exact_integral": metrics["exact_integral"],
        "guided_rmse": metrics["guided_rmse"],
        "equivalent_sample_speedup_x": metrics["equivalent_sample_speedup_x"],
        "spp": metrics["spp"],
    }
    c2pa_manifest = sign_c2pa_manifest(
        request.input_sha256,
        actions=["c2pa.created", "lumen.shader.relight"],
        metadata={"product": "shader", "model_id": worker_res.model_id},
    )

    evidence_bundle = build_evidence_bundle(
        {
            "schema_version": "1.0.0",
            "run_id": f"run-shader-{params_hash[:8]}",
            "product": "shader",
            "input_sha256": request.input_sha256,
            "fundamental_limit": "waiting_or_movement",
            "model_id": worker_res.model_id,
            "params_hash": params_hash,
            "c2pa_verified": c2pa_manifest.verified,
            "gate_status": product_status,
            "review_status": "draft_awaiting_meaning_review",
            "claims_allowed": False,
            "openusd_uri": openusd_uri or f"usd://lumen/runs/shader/{params_hash[:12]}.usda",
            "siggraph_trace": PRODUCT_SIGGRAPH_TRACES["shader"].model_dump(mode="json"),
            "metrics": bundle_metrics,
            "c2pa_manifest": c2pa_manifest.model_dump(mode="json"),
        }
    )

    inv1 = evaluate_invariant_1(evidence_bundle)
    all_evals = [inv1, *product_evals]
    overall_status = merge_gate_status(all_evals)

    return ProductResponse(
        product="shader",
        metrics=metrics,
        gate_status=overall_status,
        gate_evaluations=all_evals,
        cache_hit=cache_hit,
        evidence_bundle=evidence_bundle,
    )
