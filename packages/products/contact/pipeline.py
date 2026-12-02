"""Lumen Contact pipeline — differentiable IPC/MPM contact-safe solver (Invariant 3)."""

from __future__ import annotations

from typing import Any

from packages.core.c2pa import sign_c2pa_manifest
from packages.core.crypto import build_evidence_bundle, compute_params_hash
from packages.core.invariants import (
    evaluate_invariant_1,
    evaluate_invariant_3,
    merge_gate_status,
)
from packages.core.models import ContactRequest, ProductResponse
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.products.research_trace import PRODUCT_SIGGRAPH_TRACES
from packages.workers.base import WorkerResult

CONTACT_MODEL_VERSION = "lumen-mock-contact-v1"


def run_contact_pipeline(
    request: ContactRequest,
    orchestrator: DeterministicDagOrchestrator,
    *,
    openusd_uri: str | None = None,
) -> ProductResponse:
    """Execute Lumen Contact DAG, evaluate Invariant 3 + Invariant 1, and return canonical EvidenceBundle."""
    params: dict[str, Any] = request.model_dump(exclude={"input_sha256"})
    params_hash = compute_params_hash(params)

    def _gate_check(results: dict[str, WorkerResult]) -> list[Any]:
        out = results["contact"].output
        return [
            evaluate_invariant_3(
                max_penetration_mm=float(out["max_penetration_mm"]),
                energy_drift_pct=float(out["energy_drift_pct"]),
            )
        ]

    node_results, product_evals, product_status, cache_hit = orchestrator.run_dag(
        input_sha256=request.input_sha256,
        model_version=CONTACT_MODEL_VERSION,
        params=params,
        nodes=[
            DagNode(
                node_id="contact",
                pool="contact",
                model_version=CONTACT_MODEL_VERSION,
                params=params,
            )
        ],
        gate_check=_gate_check,
    )

    worker_res = node_results["contact"]
    metrics = worker_res.output
    bundle_metrics = {
        "max_penetration_mm": metrics["max_penetration_mm"],
        "energy_drift_pct": metrics["energy_drift_pct"],
        "min_contact_gap_mm": metrics["min_contact_gap_mm"],
        "max_displacement": metrics["max_displacement"],
        "step_dt": metrics["step_dt"],
    }
    c2pa_manifest = sign_c2pa_manifest(
        request.input_sha256,
        actions=["c2pa.created", "lumen.contact.simulate"],
        metadata={"product": "contact", "model_id": worker_res.model_id},
    )

    evidence_bundle = build_evidence_bundle(
        {
            "schema_version": "1.0.0",
            "run_id": f"run-contact-{params_hash[:8]}",
            "product": "contact",
            "input_sha256": request.input_sha256,
            "fundamental_limit": "boundary_constraint",
            "model_id": worker_res.model_id,
            "params_hash": params_hash,
            "c2pa_verified": c2pa_manifest.verified,
            "gate_status": product_status,
            "review_status": "draft_awaiting_meaning_review",
            "claims_allowed": False,
            "openusd_uri": openusd_uri or f"usd://lumen/runs/contact/{params_hash[:12]}.usda",
            "siggraph_trace": PRODUCT_SIGGRAPH_TRACES["contact"].model_dump(mode="json"),
            "metrics": bundle_metrics,
            "c2pa_manifest": c2pa_manifest.model_dump(mode="json"),
        }
    )

    inv1 = evaluate_invariant_1(evidence_bundle)
    all_evals = [inv1, *product_evals]
    overall_status = merge_gate_status(all_evals)

    return ProductResponse(
        product="contact",
        metrics=metrics,
        gate_status=overall_status,
        gate_evaluations=all_evals,
        cache_hit=cache_hit,
        evidence_bundle=evidence_bundle,
    )
