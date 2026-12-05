"""Unit & API integration tests for ADR-004 Procedural CSG & Typed-Mate Gate."""

from __future__ import annotations

import hashlib

from fastapi.testclient import TestClient

from apps.api.main import create_app
from packages.products.surface.procedural_csg import (
    ProceduralCsgRequest,
    TypedMate,
    evaluate_procedural_csg,
)

SHA_CSG = hashlib.sha256(b"procedural_gearbox_housing_v1").hexdigest()


def test_procedural_csg_passes_connected_manifold_assembly() -> None:
    res = evaluate_procedural_csg(
        ProceduralCsgRequest(
            input_sha256=SHA_CSG,
            csg_script="base = cylinder(r=10, h=4)\nshaft = cylinder(r=2, h=12)",
            parts=["base", "shaft"],
            mates=[TypedMate(part_a="base", part_b="shaft", mate_type="peg_in_socket")],
            non_manifold_edges=0,
            brdf_energy_max=0.91,
        )
    )
    assert res["gate_status"] == "PASS"
    assert res["ast_safe"] is True
    assert res["assembly_connected"] is True


def test_procedural_csg_blocks_disconnected_or_non_manifold_or_unsafe_ast() -> None:
    disconnected = evaluate_procedural_csg(
        ProceduralCsgRequest(
            input_sha256=SHA_CSG,
            csg_script="a = box(1,1,1)\nb = box(1,1,1)",
            parts=["a", "b"],
            mates=[],
            non_manifold_edges=0,
            brdf_energy_max=0.85,
        )
    )
    assert disconnected["gate_status"] == "GATED_BLOCKED"
    assert disconnected["assembly_connected"] is False

    non_manifold = evaluate_procedural_csg(
        ProceduralCsgRequest(
            input_sha256=SHA_CSG,
            csg_script="a = box(1,1,1)",
            parts=["a"],
            mates=[],
            non_manifold_edges=3,
            brdf_energy_max=0.85,
        )
    )
    assert non_manifold["gate_status"] == "GATED_BLOCKED"

    client = TestClient(create_app())
    r = client.post(
        "/v1/surface/procedural-csg",
        json={
            "input_sha256": SHA_CSG,
            "csg_script": "import os\na = box(1,1,1)",
            "parts": ["a"],
            "mates": [],
            "non_manifold_edges": 0,
            "brdf_energy_max": 0.9,
        },
    )
    assert r.status_code == 200
    assert r.json()["gate_status"] == "GATED_BLOCKED"
    assert r.json()["ast_safe"] is False
