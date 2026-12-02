"""Lumen Twin pipeline — OpenUSD/OpenPBR perceptual ΔE2000 & sim-to-real verification (Invariant 6)."""

from __future__ import annotations

from typing import Any

from packages.core.c2pa import sign_c2pa_manifest
from packages.core.crypto import build_evidence_bundle, compute_params_hash
from packages.core.invariants import (
    evaluate_invariant_1,
    evaluate_invariant_6,
    merge_gate_status,
)
from packages.core.models import ProductResponse, SightlineInterop, TwinRequest
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.products.research_trace import PRODUCT_SIGGRAPH_TRACES
from packages.workers.base import WorkerResult

TWIN_MODEL_VERSION = "lumen-mock-twin-v1"


def run_twin_pipeline(
    request: TwinRequest,
    orchestrator: DeterministicDagOrchestrator,
    *,
    openusd_uri: str | None = None,
) -> ProductResponse:
    """Execute Lumen Twin DAG, evaluate Invariant 6 + Invariant 1, and return canonical EvidenceBundle."""
    params: dict[str, Any] = request.model_dump(exclude={"input_sha256"})
    params_hash = compute_params_hash(params)

    def _gate_check(results: dict[str, WorkerResult]) -> list[Any]:
        out = results["twin"].output
        return [
            evaluate_invariant_6(
                delta_e2000=float(out["delta_e2000"]),
                deterministic_offline=True,
                css_layer_isolated=True,
            )
        ]

    node_results, product_evals, product_status, cache_hit = orchestrator.run_dag(
        input_sha256=request.input_sha256,
        model_version=TWIN_MODEL_VERSION,
        params=params,
        nodes=[
            DagNode(
                node_id="twin",
                pool="twin",
                model_version=TWIN_MODEL_VERSION,
                params=params,
            )
        ],
        gate_check=_gate_check,
    )

    worker_res = node_results["twin"]
    metrics = worker_res.output
    bundle_metrics = {
        "delta_e2000": metrics["delta_e2000"],
        "shading_work_saved_pct": metrics["shading_work_saved_pct"],
        "transfer_rate": metrics["transfer_rate"],
        "usd_non_destructive_overrides": metrics["usd_non_destructive_overrides"],
        "sightline_interop_verified": metrics["sightline_interop_verified"],
    }
    c2pa_manifest = sign_c2pa_manifest(
        request.input_sha256,
        actions=["c2pa.created", "lumen.twin.verify"],
        metadata={"product": "twin", "model_id": worker_res.model_id},
    )

    bundle_doc: dict[str, Any] = {
        "schema_version": "1.0.0",
        "run_id": f"run-twin-{params_hash[:8]}",
        "product": "twin",
        "input_sha256": request.input_sha256,
        "fundamental_limit": "incentive_or_proxy_gap",
        "model_id": worker_res.model_id,
        "params_hash": params_hash,
        "c2pa_verified": c2pa_manifest.verified,
        "gate_status": product_status,
        "review_status": "draft_awaiting_meaning_review",
        "claims_allowed": False,
        "openusd_uri": openusd_uri or f"usd://lumen/runs/twin/{params_hash[:12]}.usda",
        "siggraph_trace": PRODUCT_SIGGRAPH_TRACES["twin"].model_dump(mode="json"),
        "metrics": bundle_metrics,
        "c2pa_manifest": c2pa_manifest.model_dump(mode="json"),
    }
    if request.sightline_bundle_sha256 is not None:
        interop = SightlineInterop(
            peer_platform="sightline-vision-os",
            peer_schema_version="1.0.0",
            peer_bundle_sha256=request.sightline_bundle_sha256,
            compatible_envelope=True,
        )
        bundle_doc["sightline_interop"] = interop.model_dump(mode="json")

    evidence_bundle = build_evidence_bundle(bundle_doc)

    inv1 = evaluate_invariant_1(evidence_bundle)
    all_evals = [inv1, *product_evals]
    overall_status = merge_gate_status(all_evals)

    return ProductResponse(
        product="twin",
        metrics=metrics,
        gate_status=overall_status,
        gate_evaluations=all_evals,
        cache_hit=cache_hit,
        evidence_bundle=evidence_bundle,
    )
