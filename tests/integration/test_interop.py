from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from apps.api.main import create_app
from packages.core.crypto import compute_bundle_sha256, verify_evidence_bundle
from packages.storage.interop_repository import InteropRepository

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


def _client(tmp_path, *, token: str | None = INTEROP_TOKEN) -> TestClient:
    repository = InteropRepository(f"sqlite:///{tmp_path / 'interop.sqlite3'}")
    return TestClient(
        create_app(worker_mode="mock", interop_token=token, interop_repository=repository)
    )


def test_sightline_graphics_chain_verifies_persists_and_replays(tmp_path) -> None:
    client = _client(tmp_path)
    headers = {
        "Authorization": f"Bearer {INTEROP_TOKEN}",
        "Idempotency-Key": "spatial-bundle-replay-01",
    }
    response = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle()},
        headers=headers,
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
    replay = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle()},
        headers=headers,
    )
    assert replay.status_code == 200
    assert replay.json() == result
    stored = client.get(
        f"/v1/interop/evidence-bundles/{result['steps'][0]['bundle_sha256']}",
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert stored.status_code == 200
    assert stored.json() == result["steps"][0]["evidence_bundle"]
    assert client.get(f"/v1/interop/evidence-bundles/{result['steps'][0]['bundle_sha256']}").status_code == 401


def test_idempotency_key_cannot_be_reused_for_different_parameters(tmp_path) -> None:
    client = _client(tmp_path)
    headers = {
        "Authorization": f"Bearer {INTEROP_TOKEN}",
        "Idempotency-Key": "spatial-bundle-replay-02",
    }
    first = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle(), "views": 24},
        headers=headers,
    )
    assert first.status_code == 200
    conflict = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle(), "views": 25},
        headers=headers,
    )
    assert conflict.status_code == 409
    tampered = _sightline_bundle()
    tampered["unhashed_extra_claim"] = "must not bypass integrity checking on replay"
    tampered_replay = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": tampered, "views": 24},
        headers=headers,
    )
    assert tampered_replay.status_code == 422


def test_sightline_graphics_chain_rejects_tampered_input() -> None:
    from pathlib import Path
    from tempfile import TemporaryDirectory

    with TemporaryDirectory() as temp_dir:
        client = TestClient(
            create_app(
                worker_mode="mock",
                interop_token=INTEROP_TOKEN,
                interop_repository=InteropRepository(f"sqlite:///{Path(temp_dir) / 'interop.sqlite3'}"),
            )
        )
        bundle = _sightline_bundle()
        bundle["product"] = "verify"
        response = client.post(
            "/v1/interop/sightline-graphics-chain",
            json={"sightline_bundle": bundle},
            headers={
                "Authorization": f"Bearer {INTEROP_TOKEN}",
                "Idempotency-Key": "tampered-input-01",
            },
        )
        assert response.status_code == 422


def test_sightline_graphics_chain_requires_service_authentication() -> None:
    from pathlib import Path
    from tempfile import TemporaryDirectory

    with TemporaryDirectory() as temp_dir:
        client = TestClient(
            create_app(
                worker_mode="mock",
                interop_token=INTEROP_TOKEN,
                interop_repository=InteropRepository(f"sqlite:///{Path(temp_dir) / 'interop.sqlite3'}"),
            )
        )
        payload = {"sightline_bundle": _sightline_bundle()}
        assert client.post("/v1/interop/sightline-graphics-chain", json=payload).status_code == 401
        assert client.post(
            "/v1/interop/sightline-graphics-chain",
            json=payload,
            headers={"Authorization": "Bearer wrong"},
        ).status_code == 401


def test_sightline_graphics_chain_fails_closed_without_configured_secret() -> None:
    from pathlib import Path
    from tempfile import TemporaryDirectory

    with TemporaryDirectory() as temp_dir:
        client = TestClient(
            create_app(
                worker_mode="mock",
                interop_token="",
                interop_repository=InteropRepository(f"sqlite:///{Path(temp_dir) / 'interop.sqlite3'}"),
            )
        )
        response = client.post(
            "/v1/interop/sightline-graphics-chain",
            json={"sightline_bundle": _sightline_bundle()},
        )
        assert response.status_code == 503
