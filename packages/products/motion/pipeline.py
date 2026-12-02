"""Lumen Motion pipeline — floor-locked FK retargeting & 3D world-model anchoring (Invariant 5)."""

from __future__ import annotations

from typing import Any

from packages.core.c2pa import sign_c2pa_manifest
from packages.core.crypto import build_evidence_bundle, compute_params_hash
from packages.core.invariants import (
    evaluate_invariant_1,
    evaluate_invariant_5,
    merge_gate_status,
)
from packages.core.models import MotionRequest, ProductResponse
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.products.research_trace import PRODUCT_SIGGRAPH_TRACES
from packages.workers.base import WorkerResult

MOTION_MODEL_VERSION = "lumen-mock-motion-v1"


def run_motion_pipeline(
    request: MotionRequest,
    orchestrator: DeterministicDagOrchestrator,
    *,
    openusd_uri: str | None = None,
) -> ProductResponse:
    """Execute Lumen Motion DAG, evaluate Invariant 5 + Invariant 1, and return canonical EvidenceBundle."""
    params: dict[str, Any] = request.model_dump(exclude={"input_sha256"})
    params_hash = compute_params_hash(params)

    def _gate_check(results: dict[str, WorkerResult]) -> list[Any]:
        out = results["motion"].output
        return [
            evaluate_invariant_5(
                foot_skate_mm_s=float(out["foot_skate_mm_s"]),
                joint_violations=int(out["joint_violations"]),
            )
        ]

    node_results, product_evals, product_status, cache_hit = orchestrator.run_dag(
        input_sha256=request.input_sha256,
        model_version=MOTION_MODEL_VERSION,
        params=params,
        nodes=[
            DagNode(
                node_id="motion",
                pool="motion",
                model_version=MOTION_MODEL_VERSION,
                params=params,
            )
        ],
        gate_check=_gate_check,
    )

    worker_res = node_results["motion"]
    metrics = worker_res.output
    bundle_metrics = {
        "foot_skate_mm_s": metrics["foot_skate_mm_s"],
        "joint_violations": metrics["joint_violations"],
        "floor_penetration_mm": metrics["floor_penetration_mm"],
        "loop_drift": metrics["loop_drift"],
        "drift_reduction_pct": metrics["drift_reduction_pct"],
        "target_scale": metrics["target_scale"],
    }
    c2pa_manifest = sign_c2pa_manifest(
        request.input_sha256,
        actions=["c2pa.created", "lumen.motion.retarget"],
        metadata={"product": "motion", "model_id": worker_res.model_id},
    )

    evidence_bundle = build_evidence_bundle(
        {
            "schema_version": "1.0.0",
            "run_id": f"run-motion-{params_hash[:8]}",
            "product": "motion",
            "input_sha256": request.input_sha256,
            "fundamental_limit": "feedback_or_delay",
            "model_id": worker_res.model_id,
            "params_hash": params_hash,
            "c2pa_verified": c2pa_manifest.verified,
            "gate_status": product_status,
            "review_status": "draft_awaiting_meaning_review",
            "claims_allowed": False,
            "openusd_uri": openusd_uri or f"usd://lumen/runs/motion/{params_hash[:12]}.usda",
            "siggraph_trace": PRODUCT_SIGGRAPH_TRACES["motion"].model_dump(mode="json"),
            "metrics": bundle_metrics,
            "c2pa_manifest": c2pa_manifest.model_dump(mode="json"),
        }
    )

    inv1 = evaluate_invariant_1(evidence_bundle)
    all_evals = [inv1, *product_evals]
    overall_status = merge_gate_status(all_evals)

    return ProductResponse(
        product="motion",
        metrics=metrics,
        gate_status=overall_status,
        gate_evaluations=all_evals,
        cache_hit=cache_hit,
        evidence_bundle=evidence_bundle,
    )
