"""Lumen Surface pipeline — watertight mesh/SDF reconstruction & OpenPBR BRDF separation (Invariant 2)."""

from __future__ import annotations

from typing import Any

from packages.core.c2pa import sign_c2pa_manifest
from packages.core.crypto import build_evidence_bundle, compute_params_hash
from packages.core.invariants import (
    evaluate_invariant_1,
    evaluate_invariant_2,
    merge_gate_status,
)
from packages.core.models import ProductResponse, SurfaceRequest
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.products.research_trace import PRODUCT_SIGGRAPH_TRACES
from packages.workers.base import WorkerResult

SURFACE_MODEL_VERSION = "lumen-mock-surface-v1"


def run_surface_pipeline(
    request: SurfaceRequest,
    orchestrator: DeterministicDagOrchestrator,
    *,
    openusd_uri: str | None = None,
) -> ProductResponse:
    """Execute Lumen Surface DAG, evaluate Invariant 2 + Invariant 1, and return canonical EvidenceBundle."""
    params: dict[str, Any] = request.model_dump(exclude={"input_sha256"})
    params_hash = compute_params_hash(params)

    def _gate_check(results: dict[str, WorkerResult]) -> list[Any]:
        out = results["surface"].output
        return [
            evaluate_invariant_2(
                non_manifold_edges=int(out["non_manifold_edges"]),
                brdf_energy_max=float(out["brdf_energy_max"]),
            )
        ]

    node_results, product_evals, product_status, cache_hit = orchestrator.run_dag(
        input_sha256=request.input_sha256,
        model_version=SURFACE_MODEL_VERSION,
        params=params,
        nodes=[
            DagNode(
                node_id="surface",
                pool="surface",
                model_version=SURFACE_MODEL_VERSION,
                params=params,
            )
        ],
        gate_check=_gate_check,
    )

    worker_res = node_results["surface"]
    metrics = worker_res.output
    bundle_metrics = {
        "non_manifold_edges": metrics["non_manifold_edges"],
        "brdf_energy_max": metrics["brdf_energy_max"],
        "area_ratio": metrics["area_ratio"],
        "roughness": metrics["roughness"],
        "albedo": metrics["albedo"],
        "specular": metrics["specular"],
        "parameter_error": metrics["parameter_error"],
    }
    c2pa_manifest = sign_c2pa_manifest(
        request.input_sha256,
        actions=["c2pa.created", "lumen.surface.reconstruct"],
        metadata={"product": "surface", "model_id": worker_res.model_id},
    )

    evidence_bundle = build_evidence_bundle(
        {
            "schema_version": "1.0.0",
            "run_id": f"run-surface-{params_hash[:8]}",
            "product": "surface",
            "input_sha256": request.input_sha256,
            "fundamental_limit": "information",
            "model_id": worker_res.model_id,
            "params_hash": params_hash,
            "c2pa_verified": c2pa_manifest.verified,
            "gate_status": product_status,
            "review_status": "draft_awaiting_meaning_review",
            "claims_allowed": False,
            "openusd_uri": openusd_uri or f"usd://lumen/runs/surface/{params_hash[:12]}.usda",
            "siggraph_trace": PRODUCT_SIGGRAPH_TRACES["surface"].model_dump(mode="json"),
            "metrics": bundle_metrics,
            "c2pa_manifest": c2pa_manifest.model_dump(mode="json"),
        }
    )

    inv1 = evaluate_invariant_1(evidence_bundle)
    all_evals = [inv1, *product_evals]
    overall_status = merge_gate_status(all_evals)

    return ProductResponse(
        product="surface",
        metrics=metrics,
        gate_status=overall_status,
        gate_evaluations=all_evals,
        cache_hit=cache_hit,
        evidence_bundle=evidence_bundle,
    )
