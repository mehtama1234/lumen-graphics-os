"""Integration tests for FastAPI REST, SSE, WebSocket, pre-seeded assets, and research traces."""

from __future__ import annotations

import base64
import json
import math
from typing import Any

import pytest
from fastapi.testclient import TestClient

from apps.api.main import create_app


@pytest.fixture()
def client() -> TestClient:
    return TestClient(create_app(worker_mode="mock"))


def test_health_and_preseeded_assets(client: TestClient) -> None:
    health = client.get("/v1/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "worker_mode": "mock", "version": "0.1.0"}

    assets_resp = client.get("/v1/assets")
    assert assets_resp.status_code == 200
    assets = assets_resp.json()
    assert len(assets) == 5
    for asset in assets:
        assert asset["c2pa_manifest"]["verified"] is True
        assert asset["openusd_uri"].startswith("usd://")


def test_register_asset_base64_and_text(client: TestClient) -> None:
    raw = b"solid ceramic-mesh"
    b64 = base64.b64encode(raw).decode("ascii")
    resp = client.post(
        "/v1/assets",
        json={"name": "Custom Ceramic", "kind": "mesh", "content_base64": b64},
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["c2pa_manifest"]["verified"] is True
    assert len(created["payload_sha256"]) == 64

    bad_b64 = client.post(
        "/v1/assets",
        json={"name": "Bad Base64", "kind": "raw", "content_base64": "!!!not-base64!!!"},
    )
    assert bad_b64.status_code == 422


@pytest.mark.parametrize("product", ["surface", "contact", "shader", "motion", "twin"])
def test_research_trace_endpoints(client: TestClient, product: str) -> None:
    resp = client.get(f"/v1/research/trace/{product}")
    assert resp.status_code == 200
    body = resp.json()
    assert body["product"] == product
    assert body["review_status"] == "draft_awaiting_meaning_review"
    assert body["claims_allowed"] is False
    assert len(body["pillars"]) >= 1
    assert len(body["everyday_words"]) == 5

    missing = client.get("/v1/research/trace/unknown-product")
    assert missing.status_code == 404


def test_product_cache_hit_behavior(client: TestClient) -> None:
    assets = client.get("/v1/assets").json()
    surface_sha = assets[0]["payload_sha256"]

    r1 = client.post("/v1/surface/reconstruct", json={"input_sha256": surface_sha})
    r2 = client.post("/v1/surface/reconstruct", json={"input_sha256": surface_sha})
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json()["cache_hit"] is False
    assert r2.json()["cache_hit"] is True
    assert (
        r1.json()["evidence_bundle"]["bundle_sha256"]
        == r2.json()["evidence_bundle"]["bundle_sha256"]
    )


def test_contact_extreme_explicit_euler_returns_safe_hold_without_overflow(
    client: TestClient,
) -> None:
    assets = client.get("/v1/assets").json()
    contact_sha = assets[1]["payload_sha256"]

    resp = client.post(
        "/v1/contact/simulate",
        json={
            "input_sha256": contact_sha,
            "stiffness": 500.0,
            "dt": 0.5,
            "steps": 240,
            "use_ipc_barrier": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["gate_status"] == "SAFE_HOLD"
    metrics = body["metrics"]
    assert math.isfinite(metrics["energy_drift_pct"])
    assert math.isfinite(metrics["max_penetration_mm"])
    assert math.isfinite(metrics["max_displacement"])
    assert metrics["energy_drift_pct"] <= 999999.0


def test_shader_relight_sse_min_spp_strictly_increases(client: TestClient) -> None:
    assets = client.get("/v1/assets").json()
    shader_sha = assets[2]["payload_sha256"]

    with client.stream(
        "POST",
        "/v1/shader/relight",
        json={"input_sha256": shader_sha, "spp": 4, "importance_sampling": True},
    ) as stream_resp:
        assert stream_resp.status_code == 200
        raw = "".join(stream_resp.iter_text())

    progress_spps: list[int] = []
    for block in raw.strip().split("\n\n"):
        event_name = ""
        data_line = ""
        for line in block.splitlines():
            if line.startswith("event: "):
                event_name = line.removeprefix("event: ").strip()
            elif line.startswith("data: "):
                data_line = line.removeprefix("data: ").strip()
        if event_name == "progress" and data_line:
            payload: dict[str, Any] = json.loads(data_line)
            progress_spps.append(int(payload["spp_accumulated"]))

    assert progress_spps == [1, 2, 3, 4]
