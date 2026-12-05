"""Deterministic cross-repository Sightline → Lumen Evidence Bundle bridge."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException

from packages.core.crypto import compute_bundle_sha256, verify_evidence_bundle
from packages.core.models import (
    ContactRequest,
    MotionRequest,
    ShaderRequest,
    SightlineGraphicsChainRequest,
    SurfaceRequest,
    TwinRequest,
)
from packages.observability.tracing import pipeline_stage_span, set_pipeline_gate_outcome
from packages.orchestrator.dag import DeterministicDagOrchestrator
from packages.products.contact.pipeline import run_contact_pipeline
from packages.products.motion.pipeline import run_motion_pipeline
from packages.products.shader.pipeline import run_shader_pipeline
from packages.products.surface.pipeline import run_surface_pipeline
from packages.products.twin.pipeline import run_twin_pipeline


def _child_bundle(bundle: dict[str, Any], parent_sha256: str) -> dict[str, Any]:
    """Bind a downstream product bundle to its upstream bundle and re-sign it."""
    child = {key: value for key, value in bundle.items() if value is not None}
    child["parent_bundle_sha256"] = parent_sha256
    child["bundle_sha256"] = compute_bundle_sha256(child)
    return child


def run_sightline_graphics_chain(
    request: SightlineGraphicsChainRequest,
    orchestrator: DeterministicDagOrchestrator,
) -> dict[str, Any]:
    """Validate a Sightline Spatial envelope, then run four linked Lumen gates."""
    parent = request.sightline_bundle
    valid, errors = verify_evidence_bundle(parent)
    if not valid:
        raise HTTPException(status_code=422, detail={"invalid_sightline_bundle": errors})
    if parent.get("schema_version") != "1.0.0" or parent.get("product") != "spatial":
        raise HTTPException(status_code=422, detail="Expected a v1.0.0 Sightline Spatial bundle.")
    if parent.get("gate_status") != "PASS":
        raise HTTPException(status_code=409, detail="Sightline Spatial gate did not pass; Lumen handoff refused.")

    source_sha = str(parent["bundle_sha256"])
    asset_sha = str(parent["input_sha256"])
    with pipeline_stage_span("surface"):
        surface = run_surface_pipeline(
            SurfaceRequest(input_sha256=asset_sha, views=request.views), orchestrator
        )
        set_pipeline_gate_outcome(surface.evidence_bundle.gate_status)
    surface_bundle = _child_bundle(surface.evidence_bundle.model_dump(mode="json"), source_sha)

    with pipeline_stage_span("contact"):
        contact = run_contact_pipeline(ContactRequest(input_sha256=asset_sha), orchestrator)
        set_pipeline_gate_outcome(contact.evidence_bundle.gate_status)
    contact_bundle = _child_bundle(
        contact.evidence_bundle.model_dump(mode="json"), surface_bundle["bundle_sha256"]
    )

    with pipeline_stage_span("shader"):
        shader = run_shader_pipeline(
            ShaderRequest(input_sha256=asset_sha, spp=request.shader_spp), orchestrator
        )
        set_pipeline_gate_outcome(shader.evidence_bundle.gate_status)
    shader_bundle = _child_bundle(
        shader.evidence_bundle.model_dump(mode="json"), contact_bundle["bundle_sha256"]
    )

    with pipeline_stage_span("motion"):
        motion = run_motion_pipeline(MotionRequest(input_sha256=asset_sha), orchestrator)
        set_pipeline_gate_outcome(motion.evidence_bundle.gate_status)
    motion_bundle = _child_bundle(
        motion.evidence_bundle.model_dump(mode="json"), shader_bundle["bundle_sha256"]
    )

    with pipeline_stage_span("twin"):
        twin = run_twin_pipeline(
            TwinRequest(input_sha256=asset_sha, sightline_bundle_sha256=source_sha), orchestrator
        )
        set_pipeline_gate_outcome(twin.evidence_bundle.gate_status)
    twin_bundle = _child_bundle(
        twin.evidence_bundle.model_dump(mode="json"), motion_bundle["bundle_sha256"]
    )

    steps = [surface_bundle, contact_bundle, shader_bundle, motion_bundle, twin_bundle]
    lineage = [source_sha, *(str(bundle["bundle_sha256"]) for bundle in steps)]
    for index, bundle in enumerate(steps):
        ok, reasons = verify_evidence_bundle(bundle)
        expected_parent = lineage[index]
        if not ok or bundle.get("parent_bundle_sha256") != expected_parent:
            raise RuntimeError(f"Invalid Lumen lineage at step {index}: {reasons}")
    return {
        "schema_version": "1.0.0",
        "source_bundle_sha256": source_sha,
        "input_sha256": asset_sha,
        "lineage": lineage,
        "steps": [
            {"product": bundle["product"], "bundle_sha256": bundle["bundle_sha256"],
             "parent_bundle_sha256": bundle["parent_bundle_sha256"],
             "gate_status": bundle["gate_status"], "evidence_bundle": bundle}
            for bundle in steps
        ],
        "gate_status": "PASS" if all(bundle["gate_status"] == "PASS" for bundle in steps) else "GATED_BLOCKED",
    }
