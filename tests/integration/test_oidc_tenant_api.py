from __future__ import annotations

import hashlib
import struct
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from apps.api.auth import OidcTenantVerifier
from apps.api.main import create_app
from packages.core.crypto import compute_bundle_sha256
from packages.storage.cas import CasBlobStore
from packages.storage.interop_repository import InteropRepository


class FakeJwkClient:
    def __init__(self, key) -> None:
        self.key = key

    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        del token
        return SimpleNamespace(key=self.key)


def _token(private_key, subject: str, tenant_id: str, scope: str) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "iss": "https://identity.example.test/issuer",
            "aud": "lumen-api",
            "sub": subject,
            "tenant_id": tenant_id,
            "scope": scope,
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "tenant-test-key"},
    )


def _sightline_bundle() -> dict[str, object]:
    matrix = [
        1.0, 0.0, 0.0, 0.0,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.0,
        0.0, 0.0, 0.0, 1.0,
    ]
    bundle: dict[str, object] = {
        "schema_version": "1.0.0",
        "run_id": "oidc-tenant-isolation-run",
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
        "spatial_contract": {
            "contract_version": "fleet-spatial-v1",
            "source_asset_sha256": "a" * 64,
            "pixel_dimensions": [1920, 1080],
            "frame_id": "capture/camera-01",
            "task_frame_id": "robot/base",
            "up_axis": "Z",
            "handedness": "right",
            "meters_per_unit": 1.0,
            "transform_to_task_frame": {
                "encoding": "4x4-row-major-f64-le",
                "matrix": matrix,
                "sha256": hashlib.sha256(struct.pack("<16d", *matrix)).hexdigest(),
                "direction": "source_to_task",
            },
            "calibration_id": "cal-oidc-test",
            "calibration_uncertainty_m": 0.001,
            "calibration_valid_until_utc": "2099-01-01T00:00:00Z",
            "capture_timestamp_value": 0.0,
            "capture_timestamp_unit": "ms",
            "clock_domain": "device_monotonic",
            "clock_id": "camera-01-monotonic",
            "synchronization_uncertainty_ms": 0.25,
        },
    }
    bundle["bundle_sha256"] = compute_bundle_sha256(bundle)
    return bundle


def test_oidc_tenant_scope_protects_assets_and_product_routes(monkeypatch) -> None:
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_ASSET_TENANT_ID", "service-default")
    monkeypatch.setenv("LUMEN_ALLOWED_ORIGINS", "https://studio.example.test")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-token-" + "e" * 48)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-token-" + "a" * 48)
    monkeypatch.setenv("LUMEN_ASSET_WRITE_TOKEN", "asset-write-token-" + "w" * 48)
    interop_token = "interop-token-" + "i" * 48
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    verifier = OidcTenantVerifier(
        "https://identity.example.test/issuer",
        "lumen-api",
        "https://identity.example.test/jwks.json",
        jwks_client=FakeJwkClient(private_key.public_key()),
    )
    with TemporaryDirectory() as temp_dir:
        root = Path(temp_dir)
        repository = InteropRepository(f"sqlite:///{root / 'tenant-api.sqlite3'}")
        app = create_app(
            worker_mode="mock",
            interop_token=interop_token,
            interop_repository=repository,
            asset_blob_store=CasBlobStore(root / "cas"),
            asset_tenant_id="service-default",
            oidc_verifier=verifier,
        )
        client = TestClient(app)
        scope = "lumen:assets:read lumen:assets:write lumen:products:run"
        tenant_a_token = _token(private_key, "operator-a", "tenant-a", scope)
        tenant_b_token = _token(private_key, "operator-b", "tenant-b", scope)
        auth_a = {"Authorization": f"Bearer {tenant_a_token}"}
        auth_b = {"Authorization": f"Bearer {tenant_b_token}"}

        assert client.get("/v1/assets", headers={"Authorization": ""}).status_code == 401
        assert client.get("/v1/assets", headers=auth_a).json() == []
        created_a = client.post(
            "/v1/assets",
            headers=auth_a,
            json={
                "name": "Tenant A scene",
                "kind": "scene",
                "payload_text": "shared bytes",
                "openusd_uri": "usd://private/tenant-a.usda",
            },
        )
        assert created_a.status_code == 201
        asset_a = created_a.json()
        assert client.get("/v1/assets", headers=auth_b).json() == []
        assert client.get(
            f"/v1/assets/{asset_a['payload_sha256']}/content", headers=auth_b
        ).status_code == 404

        created_b = client.post(
            "/v1/assets",
            headers=auth_b,
            json={"name": "Tenant B same bytes", "kind": "scene", "payload_text": "shared bytes"},
        )
        assert created_b.status_code == 201
        assert created_b.json()["payload_sha256"] == asset_a["payload_sha256"]
        assert client.get(
            f"/v1/assets/{asset_a['payload_sha256']}/content", headers=auth_b
        ).content == b"shared bytes"

        missing_scope = _token(
            private_key, "read-only-operator", "tenant-a", "lumen:assets:read"
        )
        denied = client.post(
            "/v1/surface/reconstruct",
            headers={"Authorization": f"Bearer {missing_scope}"},
            json={"input_sha256": asset_a["payload_sha256"]},
        )
        assert denied.status_code == 403
        allowed = client.post(
            "/v1/surface/reconstruct",
            headers=auth_a,
            json={"input_sha256": asset_a["payload_sha256"]},
        )
        assert allowed.status_code == 200
        assert allowed.json()["evidence_bundle"]["openusd_uri"] == "usd://private/tenant-a.usda"
        csg_request = {
            "input_sha256": "a" * 64,
            "csg_script": "part = box(1, 1, 1)",
            "parts": ["part"],
            "mates": [],
            "non_manifold_edges": 0,
            "brdf_energy_max": 0.9,
        }
        assert client.post("/v1/surface/procedural-csg", json=csg_request).status_code == 401
        denied_csg = client.post(
            "/v1/surface/procedural-csg",
            headers={"Authorization": f"Bearer {missing_scope}"},
            json=csg_request,
        )
        assert denied_csg.status_code == 403
        allowed_csg = client.post(
            "/v1/surface/procedural-csg", headers=auth_a, json=csg_request
        )
        assert allowed_csg.status_code == 200
        assert allowed_csg.json()["gate_status"] == "PASS"
        tenant_b_result = client.post(
            "/v1/surface/reconstruct",
            headers=auth_b,
            json={"input_sha256": asset_a["payload_sha256"]},
        )
        assert tenant_b_result.status_code == 200
        assert tenant_b_result.json()["evidence_bundle"]["openusd_uri"] != "usd://private/tenant-a.usda"

        ticket_response = client.post(
            "/v1/contact/stream-ticket",
            headers={**auth_a, "Origin": "https://studio.example.test"},
        )
        assert ticket_response.status_code == 200
        stream_ticket = ticket_response.json()["ticket"]
        assert stream_ticket and ticket_response.json()["expires_in"] == 30
        with client.websocket_connect(
            f"/v1/contact/stream?ticket={stream_ticket}",
            headers={"Origin": "https://studio.example.test"},
        ) as websocket:
            first_frame = websocket.receive_json()
            assert first_frame["seq"] == 0
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(
                f"/v1/contact/stream?ticket={stream_ticket}",
                headers={"Origin": "https://studio.example.test"},
            ):
                pass

        rejected_origin = client.post(
            "/v1/contact/stream-ticket",
            headers={**auth_a, "Origin": "https://attacker.example.test"},
        )
        assert rejected_origin.status_code == 403


def test_oidc_interop_replay_and_evidence_lineage_are_tenant_scoped() -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    verifier = OidcTenantVerifier(
        "https://identity.example.test/issuer",
        "lumen-api",
        "https://identity.example.test/jwks.json",
        jwks_client=FakeJwkClient(private_key.public_key()),
    )
    with TemporaryDirectory() as temp_dir:
        root = Path(temp_dir)
        repository = InteropRepository(f"sqlite:///{root / 'oidc-interop.sqlite3'}")
        app = create_app(
            worker_mode="mock",
            interop_token="unused-service-token-" + "i" * 40,
            interop_repository=repository,
            asset_blob_store=CasBlobStore(root / "cas"),
            oidc_verifier=verifier,
        )
        client = TestClient(app)
        scope = "lumen:interop:run lumen:evidence:read"
        token_a = _token(private_key, "operator-a", "tenant-a", scope)
        token_b = _token(private_key, "operator-b", "tenant-b", scope)
        headers_a = {
            "Authorization": f"Bearer {token_a}",
            "Idempotency-Key": "same-cross-tenant-key-01",
            "X-Tenant-Id": "tenant-b",
        }
        headers_b = {
            "Authorization": f"Bearer {token_b}",
            "Idempotency-Key": "same-cross-tenant-key-01",
        }
        payload = {"sightline_bundle": _sightline_bundle()}

        result_a = client.post(
            "/v1/interop/sightline-graphics-chain", json=payload, headers=headers_a
        )
        assert result_a.status_code == 200, result_a.text
        bundle_digest = result_a.json()["steps"][0]["bundle_sha256"]
        bundle_path = f"/v1/interop/evidence-bundles/{bundle_digest}"
        assert client.get(bundle_path, headers=headers_b).status_code == 404
        assert client.get(bundle_path, headers=headers_a).status_code == 200

        result_b = client.post(
            "/v1/interop/sightline-graphics-chain", json=payload, headers=headers_b
        )
        assert result_b.status_code == 200, result_b.text
        assert client.get(bundle_path, headers=headers_b).status_code == 200
        replay_a = client.post(
            "/v1/interop/sightline-graphics-chain", json=payload, headers=headers_a
        )
        assert replay_a.status_code == 200
        assert replay_a.json() == result_a.json()

        with repository._connection() as connection:
            rows = connection.execute(
                "SELECT tenant_id, caller_principal_id "
                "FROM lumen_tenant_interop_idempotency "
                "WHERE idempotency_key = ? ORDER BY tenant_id",
                ("same-cross-tenant-key-01",),
            ).fetchall()
        assert rows == [
            ("tenant-a", "oidc:https://identity.example.test/issuer:operator-a"),
            ("tenant-b", "oidc:https://identity.example.test/issuer:operator-b"),
        ]


def test_production_runtime_cannot_disable_scoped_credentials(monkeypatch) -> None:
    monkeypatch.setenv("LUMEN_RUNTIME_ENVIRONMENT", "production")
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "false")

    with pytest.raises(RuntimeError, match="Production runtime cannot disable"):
        create_app()


def test_production_runtime_requires_scoped_credentials_by_default(monkeypatch) -> None:
    monkeypatch.setenv("LUMEN_RUNTIME_ENVIRONMENT", "production")
    monkeypatch.delenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", raising=False)
    monkeypatch.setenv("LUMEN_ASSET_TENANT_ID", "service-default")
    monkeypatch.setenv("LUMEN_ALLOWED_ORIGINS", "https://studio.example.test")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-token-" + "e" * 48)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-token-" + "a" * 48)
    monkeypatch.setenv("LUMEN_ASSET_WRITE_TOKEN", "asset-write-token-" + "w" * 48)
    interop_token = "interop-token-" + "i" * 48
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    verifier = OidcTenantVerifier(
        "https://identity.example.test/issuer",
        "lumen-api",
        "https://identity.example.test/jwks.json",
        jwks_client=FakeJwkClient(private_key.public_key()),
    )
    with TemporaryDirectory() as temp_dir:
        root = Path(temp_dir)
        app = create_app(
            worker_mode="mock",
            interop_token=interop_token,
            interop_repository=InteropRepository(f"sqlite:///{root / 'production.sqlite3'}"),
            asset_blob_store=CasBlobStore(root / "cas"),
            asset_tenant_id="service-default",
            oidc_verifier=verifier,
        )
        client = TestClient(app)
        assert client.get("/v1/health").status_code == 200
        assert client.post(
            "/v1/surface/procedural-csg",
            json={
                "input_sha256": "a" * 64,
                "csg_script": "part = box(1, 1, 1)",
                "parts": ["part"],
                "mates": [],
            },
        ).status_code == 401
