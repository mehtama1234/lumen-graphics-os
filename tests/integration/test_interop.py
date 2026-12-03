from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from apps.api.main import create_app
from packages.core.crypto import compute_bundle_sha256, verify_evidence_bundle

INTEROP_TOKEN = "interop-test-secret"


def _sightline_bundle() -> dict[str, Any]:
    bundle: dict[str, Any] = {
        "schema_version": "1.0.0",
        "run_id": "run-spatial-interop",
        "product": "spatial",
        "input_sha256": "a" * 64,
        "fundamental_limit": "information",
        "model_id": "sightline-mock-spatial-v1",
        "params_hash": "b" * 64,
        "c2pa_verified": True,
        "gate_status": "PASS",
        "review_status": "draft_awaiting_meaning_review",
        "claims_allowed": False,
        "cvpr_trace": {"pillar": "test", "subtheme": "test", "lab_receipt": "labs/test.py"},
    }
    bundle["bundle_sha256"] = compute_bundle_sha256(bundle)
    return bundle


def test_sightline_graphics_chain_verifies_and_links_every_bundle() -> None:
    client = TestClient(create_app(worker_mode="mock", interop_token=INTEROP_TOKEN))
    response = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle()},
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert response.status_code == 200, response.text
    result = response.json()
    assert [step["product"] for step in result["steps"]] == ["surface", "contact", "shader", "motion", "twin"]
    assert result["lineage"][0] == result["source_bundle_sha256"]
    for index, step in enumerate(result["steps"], start=1):
        bundle = step["evidence_bundle"]
        assert verify_evidence_bundle(bundle)[0]
        assert bundle["parent_bundle_sha256"] == result["lineage"][index - 1]
        assert bundle["bundle_sha256"] == result["lineage"][index]
    assert result["steps"][-1]["evidence_bundle"]["sightline_interop"]["peer_bundle_sha256"] == result["source_bundle_sha256"]


def test_sightline_graphics_chain_rejects_tampered_input() -> None:
    client = TestClient(create_app(worker_mode="mock", interop_token=INTEROP_TOKEN))
    bundle = _sightline_bundle()
    bundle["product"] = "verify"
    response = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": bundle},
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert response.status_code == 422


def test_sightline_graphics_chain_requires_service_authentication() -> None:
    client = TestClient(create_app(worker_mode="mock", interop_token=INTEROP_TOKEN))
    payload = {"sightline_bundle": _sightline_bundle()}
    assert client.post("/v1/interop/sightline-graphics-chain", json=payload).status_code == 401
    assert client.post(
        "/v1/interop/sightline-graphics-chain",
        json=payload,
        headers={"Authorization": "Bearer wrong"},
    ).status_code == 401


def test_sightline_graphics_chain_fails_closed_without_configured_secret() -> None:
    client = TestClient(create_app(worker_mode="mock", interop_token=""))
    response = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle()},
    )
    assert response.status_code == 503
