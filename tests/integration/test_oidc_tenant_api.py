from __future__ import annotations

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
