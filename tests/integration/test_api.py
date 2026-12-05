"""Integration tests for FastAPI REST, SSE, WebSocket, pre-seeded assets, and research traces."""

from __future__ import annotations

import base64
import inspect
import json
import math
import shutil
import sqlite3
from pathlib import Path
from typing import Any

import pytest
import yaml
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from apps.api.main import create_app
from packages.storage.cas import CasBlobStore
from packages.storage.interop_repository import InteropRepository

INTEROP_TOKEN = "asset-service-test-secret"


def _clear_previous_scoped_tokens(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LUMEN_ASSET_TENANT_ID", "test-tenant")
    monkeypatch.setenv("LUMEN_OIDC_ISSUER", "https://identity.example.test/issuer")
    monkeypatch.setenv("LUMEN_OIDC_AUDIENCE", "lumen-api")
    monkeypatch.setenv("LUMEN_OIDC_JWKS_URI", "https://identity.example.test/jwks.json")
    monkeypatch.setenv("LUMEN_ALLOWED_ORIGINS", "https://studio.example.test")
    monkeypatch.setenv("LUMEN_ASSET_WRITE_TOKEN", "asset-write-credential-" + "w" * 40)
    for name in (
        "LUMEN_INTEROP_PREVIOUS_TOKENS",
        "LUMEN_EVIDENCE_READ_PREVIOUS_TOKENS",
        "LUMEN_ASSET_READ_PREVIOUS_TOKENS",
        "LUMEN_ASSET_WRITE_PREVIOUS_TOKENS",
    ):
        monkeypatch.setenv(name, "")


def test_openapi_declares_scoped_lumen_credentials() -> None:
    contract_path = Path(__file__).parents[2] / "specs/contracts/openapi.yaml"
    contract = yaml.safe_load(contract_path.read_text())
    paths = contract["paths"]
    assert paths["/v1/interop/sightline-graphics-chain"]["post"]["security"] == [
        {"LumenInteropBearerAuth": []},
        {"LumenOidcBearerAuth": []},
    ]
    assert paths["/v1/interop/evidence-bundles/{bundle_sha256}"]["get"]["security"] == [
        {"LumenEvidenceReadBearerAuth": []},
        {"LumenOidcBearerAuth": []},
    ]
    assert paths["/v1/assets/{payload_sha256}/content"]["get"]["security"] == [
        {"LumenAssetReadBearerAuth": []},
        {"LumenOidcBearerAuth": []},
    ]
    assert paths["/v1/assets"]["get"]["security"] == [
        {"LumenAssetReadBearerAuth": []},
        {"LumenOidcBearerAuth": []},
    ]
    assert paths["/v1/assets"]["post"]["security"] == [
        {"LumenAssetWriteBearerAuth": []},
        {"LumenOidcBearerAuth": []},
    ]
    assert paths["/v1/surface/reconstruct"]["post"]["security"] == [
        {"LumenOidcBearerAuth": []}
    ]
    procedural_csg = paths["/v1/surface/procedural-csg"]["post"]
    assert procedural_csg["operationId"] == "evaluateProceduralCsg"
    assert procedural_csg["security"] == [{"LumenOidcBearerAuth": []}]
    assert procedural_csg["requestBody"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/ProceduralCsgRequest"
    }
    assert procedural_csg["responses"]["200"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/ProceduralCsgResponse"
    }
    schemas = contract["components"]["schemas"]
    assert schemas["ProceduralCsgRequest"]["required"] == [
        "input_sha256", "csg_script", "parts"
    ]
    assert schemas["TypedMate"]["properties"]["mate_type"]["enum"] == [
        "peg_in_socket", "hinge_axis", "planar_flush", "coaxial"
    ]
    schemes = contract["components"]["securitySchemes"]
    assert "LUMEN_INTEROP_PREVIOUS_TOKENS" in schemes["LumenInteropBearerAuth"]["description"]
    assert "LUMEN_EVIDENCE_READ_PREVIOUS_TOKENS" in schemes["LumenEvidenceReadBearerAuth"]["description"]
    assert "LUMEN_ASSET_READ_PREVIOUS_TOKENS" in schemes["LumenAssetReadBearerAuth"]["description"]
    assert "LUMEN_ASSET_WRITE_PREVIOUS_TOKENS" in schemes["LumenAssetWriteBearerAuth"]["description"]


def test_openapi_covers_every_runtime_http_route_and_auth_boundary(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("LUMEN_RUNTIME_ENVIRONMENT", raising=False)
    monkeypatch.delenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", raising=False)
    app = create_app(
        worker_mode="mock",
        interop_token=INTEROP_TOKEN,
        interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'openapi-inventory.sqlite3'}"),
        asset_blob_store=CasBlobStore(tmp_path / "openapi-inventory-cas"),
        asset_tenant_id="local-demo",
    )
    contract_path = Path(__file__).parents[2] / "specs/contracts/openapi.yaml"
    contract = yaml.safe_load(contract_path.read_text())
    documented_operations = {
        (path, method)
        for path, operations in contract["paths"].items()
        for method in operations
        if method in {"get", "post", "put", "patch", "delete"}
    }
    public_operations = {
        ("/v1/health", "get"),
        ("/v1/research/trace/{product}", "get"),
    }
    runtime_operations: set[tuple[str, str]] = set()
    for route in app.routes:
        if not isinstance(route, APIRoute):
            continue
        for method in route.methods or set():
            operation = (route.path, method.lower())
            if not route.path.startswith("/v1/"):
                continue
            runtime_operations.add(operation)
            assert operation in documented_operations, f"Undocumented API operation: {operation}"
            has_authorization = "authorization" in inspect.signature(route.endpoint).parameters
            contract_operation = contract["paths"][route.path][method.lower()]
            if has_authorization:
                assert contract_operation.get("security"), f"Auth missing from OpenAPI: {operation}"
            else:
                assert operation in public_operations, f"Unexpected public API operation: {operation}"
    assert runtime_operations == documented_operations


def test_strict_scoped_credentials_reject_missing_capability_tokens(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "")
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "")
    with pytest.raises(RuntimeError, match="active Lumen credential for every capability"):
        create_app(
            worker_mode="mock",
            interop_token="interop-credential-" + "i" * 40,
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'missing-scope.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "missing-scope-cas"),
        )


def test_strict_scoped_credentials_require_explicit_asset_tenant(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    monkeypatch.delenv("LUMEN_ASSET_TENANT_ID", raising=False)
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-credential-" + "e" * 40)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-credential-" + "a" * 40)
    with pytest.raises(RuntimeError, match="requires an explicit LUMEN_ASSET_TENANT_ID"):
        create_app(
            worker_mode="mock",
            interop_token="interop-credential-" + "i" * 40,
            interop_repository=InteropRepository(
                f"sqlite:///{tmp_path / 'missing-tenant.sqlite3'}"
            ),
            asset_blob_store=CasBlobStore(tmp_path / "missing-tenant-cas"),
        )


def test_strict_scoped_credentials_require_oidc_and_allowed_origins(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-credential-" + "e" * 40)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-credential-" + "a" * 40)
    monkeypatch.delenv("LUMEN_OIDC_ISSUER", raising=False)
    monkeypatch.delenv("LUMEN_OIDC_AUDIENCE", raising=False)
    monkeypatch.delenv("LUMEN_OIDC_JWKS_URI", raising=False)
    with pytest.raises(RuntimeError, match="requires a configured OIDC tenant identity provider"):
        create_app(
            worker_mode="mock",
            interop_token="interop-credential-" + "i" * 40,
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'missing-oidc.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "missing-oidc-cas"),
        )

    monkeypatch.setenv("LUMEN_OIDC_ISSUER", "https://identity.example.test/issuer")
    monkeypatch.setenv("LUMEN_OIDC_AUDIENCE", "lumen-api")
    monkeypatch.setenv("LUMEN_OIDC_JWKS_URI", "https://identity.example.test/jwks.json")
    monkeypatch.delenv("LUMEN_ALLOWED_ORIGINS", raising=False)
    with pytest.raises(RuntimeError, match="requires explicit LUMEN_ALLOWED_ORIGINS"):
        create_app(
            worker_mode="mock",
            interop_token="interop-credential-" + "i" * 40,
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'missing-origin.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "missing-origin-cas"),
        )


def test_strict_scoped_credentials_reject_local_demo_tenant(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    monkeypatch.setenv("LUMEN_ASSET_TENANT_ID", "local-demo")
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-credential-" + "e" * 40)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-credential-" + "a" * 40)
    with pytest.raises(RuntimeError, match="cannot use the local-demo asset tenant"):
        create_app(
            worker_mode="mock",
            interop_token="interop-credential-" + "i" * 40,
            interop_repository=InteropRepository(
                f"sqlite:///{tmp_path / 'demo-tenant.sqlite3'}"
            ),
            asset_blob_store=CasBlobStore(tmp_path / "demo-tenant-cas"),
        )


def test_strict_scoped_credentials_reject_reused_identity(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    reused = "shared-credential-" + "x" * 40
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "1")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", reused)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", reused)
    with pytest.raises(RuntimeError, match="unique credentials across capabilities"):
        create_app(
            worker_mode="mock",
            interop_token=reused,
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'reused-scope.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "reused-scope-cas"),
        )


def test_strict_scoped_credentials_reject_duplicate_rotation_key(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    reused = "asset-read-credential-" + "r" * 40
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-credential-" + "e" * 40)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", reused)
    monkeypatch.setenv("LUMEN_ASSET_READ_PREVIOUS_TOKENS", reused)
    with pytest.raises(RuntimeError, match="unique credentials across capabilities"):
        create_app(
            worker_mode="mock",
            interop_token="interop-credential-" + "i" * 40,
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'duplicate-rotation.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "duplicate-rotation-cas"),
        )


def test_strict_scoped_credentials_reject_local_demo_secret(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-credential-" + "e" * 40)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-credential-" + "a" * 40)
    with pytest.raises(RuntimeError, match="cannot use the local demo credential"):
        create_app(
            worker_mode="mock",
            interop_token="local-fleet-demo-token-change-before-deploy",
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'demo-secret.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "demo-secret-cas"),
        )


def test_strict_scoped_credentials_enforce_independent_read_identities(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    credentials = {
        "LUMEN_ENFORCE_SCOPED_CREDENTIALS": "yes",
        "LUMEN_INTEROP_TOKEN": "interop-credential-" + "i" * 40,
        "LUMEN_EVIDENCE_READ_TOKEN": "evidence-credential-" + "e" * 40,
        "LUMEN_ASSET_READ_TOKEN": "asset-credential-" + "a" * 40,
        "LUMEN_ASSET_WRITE_TOKEN": "asset-write-credential-" + "w" * 40,
    }
    for name, value in credentials.items():
        monkeypatch.setenv(name, value)
    retiring_asset_token = "retiring-asset-read-credential-" + "r" * 40
    monkeypatch.setenv("LUMEN_ASSET_READ_PREVIOUS_TOKENS", retiring_asset_token)
    client = TestClient(
        create_app(
            worker_mode="mock",
            interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'strict-scope.sqlite3'}"),
            asset_blob_store=CasBlobStore(tmp_path / "strict-scope-cas"),
        ),
        headers={"Authorization": f"Bearer {credentials['LUMEN_ASSET_WRITE_TOKEN']}"},
    )
    raw = b"tenant-boundary precursor fixture"
    created = client.post(
        "/v1/assets",
        json={"name": "Strict scope fixture", "kind": "scene", "payload_text": raw.decode()},
    )
    assert created.status_code == 201
    digest = created.json()["payload_sha256"]
    asset_read = client.get(
        f"/v1/assets/{digest}/content",
        headers={"Authorization": f"Bearer {credentials['LUMEN_ASSET_READ_TOKEN']}"},
    )
    assert asset_read.status_code == 200
    assert asset_read.content == raw
    assert client.get(
        "/v1/assets",
        headers={"Authorization": f"Bearer {credentials['LUMEN_EVIDENCE_READ_TOKEN']}"},
    ).status_code == 401
    assert client.post(
        "/v1/assets",
        headers={"Authorization": f"Bearer {credentials['LUMEN_EVIDENCE_READ_TOKEN']}"},
        json={"name": "Wrong capability", "kind": "scene", "payload_text": "denied"},
    ).status_code == 401
    assert client.get(
        f"/v1/assets/{digest}/content",
        headers={"Authorization": f"Bearer {retiring_asset_token}"},
    ).content == raw
    assert client.get(
        f"/v1/assets/{digest}/content",
        headers={"Authorization": f"Bearer {credentials['LUMEN_EVIDENCE_READ_TOKEN']}"},
    ).status_code == 401
    missing_bundle = "0" * 64
    assert client.get(
        f"/v1/interop/evidence-bundles/{missing_bundle}",
        headers={"Authorization": f"Bearer {credentials['LUMEN_EVIDENCE_READ_TOKEN']}"},
    ).status_code == 404
    assert client.get(
        f"/v1/interop/evidence-bundles/{missing_bundle}",
        headers={"Authorization": f"Bearer {credentials['LUMEN_ASSET_READ_TOKEN']}"},
    ).status_code == 401


@pytest.fixture()
def client(tmp_path) -> TestClient:
    repository = InteropRepository(f"sqlite:///{tmp_path / 'lumen.sqlite3'}")
    return TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=repository,
            asset_blob_store=CasBlobStore(tmp_path / "cas"),
        ),
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )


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


def test_asset_index_and_registration_reject_anonymous_requests(client: TestClient) -> None:
    assert client.get("/v1/assets", headers={"Authorization": ""}).status_code == 401
    response = client.post(
        "/v1/assets",
        headers={"Authorization": ""},
        json={"name": "Anonymous", "kind": "scene", "payload_text": "must not persist"},
    )
    assert response.status_code == 401
    assert len(client.get("/v1/assets").json()) == 5


def test_local_demo_asset_queue_uses_only_local_demo_tenant_without_credentials(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    for name in (
        "LUMEN_ENFORCE_SCOPED_CREDENTIALS",
        "LUMEN_ASSET_TENANT_ID",
        "LUMEN_OIDC_ISSUER",
        "LUMEN_OIDC_AUDIENCE",
        "LUMEN_OIDC_JWKS_URI",
        "LUMEN_ASSET_READ_TOKEN",
        "LUMEN_ASSET_WRITE_TOKEN",
        "LUMEN_EVIDENCE_READ_TOKEN",
        "LUMEN_INTEROP_TOKEN",
    ):
        monkeypatch.delenv(name, raising=False)
    app = create_app(
        worker_mode="mock",
        interop_token=None,
        interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'local-demo.sqlite3'}"),
        asset_blob_store=CasBlobStore(tmp_path / "local-demo-cas"),
    )
    with TestClient(app) as demo_client:
        assert demo_client.get("/v1/assets").status_code == 200
        created = demo_client.post(
            "/v1/assets",
            json={"name": "Local-only scene", "kind": "scene", "payload_text": "demo"},
        )
        assert created.status_code == 201
        digest = created.json()["payload_sha256"]
        assert demo_client.get(f"/v1/assets/{digest}/content").content == b"demo"

    assigned_app = create_app(
        worker_mode="mock",
        interop_token=None,
        interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'assigned.sqlite3'}"),
        asset_blob_store=CasBlobStore(tmp_path / "assigned-cas"),
        asset_tenant_id="customer-tenant",
    )
    with TestClient(assigned_app) as assigned_client:
        assert assigned_client.get("/v1/assets").status_code != 200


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
    assert created["storage_uri"].startswith("cas://")
    unauthorized = client.get(
        f"/v1/assets/{created['payload_sha256']}/content", headers={"Authorization": ""}
    )
    assert unauthorized.status_code == 401
    content = client.get(
        f"/v1/assets/{created['payload_sha256']}/content",
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert content.content == raw
    assert content.headers["etag"] == f'"sha256-{created["payload_sha256"]}"'

    bad_b64 = client.post(
        "/v1/assets",
        json={"name": "Bad Base64", "kind": "raw", "content_base64": "!!!not-base64!!!"},
    )
    assert bad_b64.status_code == 422


def test_asset_retrieval_accepts_previous_service_token_during_rotation(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    retiring_token = "retiring-service-token-for-rotation-test"
    monkeypatch.setenv("LUMEN_INTEROP_PREVIOUS_TOKENS", retiring_token)
    app = create_app(
        worker_mode="mock",
        interop_token=INTEROP_TOKEN,
        interop_repository=InteropRepository(f"sqlite:///{tmp_path / 'rotation.sqlite3'}"),
        asset_blob_store=CasBlobStore(tmp_path / "rotation-cas"),
    )
    client = TestClient(app, headers={"Authorization": f"Bearer {INTEROP_TOKEN}"})
    raw = b"rotation-safe blob"
    created = client.post(
        "/v1/assets",
        json={"name": "Rotation Fixture", "kind": "scene", "payload_text": raw.decode()},
    )
    digest = created.json()["payload_sha256"]
    previous = client.get(
        f"/v1/assets/{digest}/content",
        headers={"Authorization": f"Bearer {retiring_token}"},
    )
    assert previous.status_code == 200
    assert previous.content == raw
    active = client.get(
        f"/v1/assets/{digest}/content",
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert active.status_code == 200
    assert client.get(
        f"/v1/assets/{digest}/content",
        headers={"Authorization": "Bearer expired-token"},
    ).status_code == 401


def test_asset_read_rotation_rejects_retired_token_after_restart(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _clear_previous_scoped_tokens(monkeypatch)
    interop_token = "interop-rotation-active-credential-" + "i" * 40
    evidence_token = "evidence-rotation-active-credential-" + "e" * 40
    active_asset_token = "asset-read-active-credential-" + "a" * 40
    retiring_asset_token = "asset-read-retiring-credential-" + "r" * 40
    asset_write_token = "asset-write-active-credential-" + "w" * 40
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", evidence_token)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", active_asset_token)
    monkeypatch.setenv("LUMEN_ASSET_READ_PREVIOUS_TOKENS", retiring_asset_token)
    monkeypatch.setenv("LUMEN_ASSET_WRITE_TOKEN", asset_write_token)
    database = tmp_path / "asset-read-rotation.sqlite3"
    cas_dir = tmp_path / "asset-read-rotation-cas"

    def repository() -> InteropRepository:
        return InteropRepository(f"sqlite:///{database}")

    def blob_store() -> CasBlobStore:
        return CasBlobStore(cas_dir)

    with TestClient(
        create_app(
            worker_mode="mock",
            interop_token=interop_token,
            interop_repository=repository(),
            asset_blob_store=blob_store(),
        ),
        headers={"Authorization": f"Bearer {asset_write_token}"},
    ) as client:
        payload = b"asset survives credential retirement"
        created = client.post(
            "/v1/assets",
            json={"name": "Rotation Fixture", "kind": "scene", "payload_text": payload.decode()},
        )
        assert created.status_code == 201
        digest = created.json()["payload_sha256"]
        for token in (active_asset_token, retiring_asset_token):
            response = client.get(
                f"/v1/assets/{digest}/content",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert response.status_code == 200
            assert response.content == payload

    monkeypatch.setenv("LUMEN_ASSET_READ_PREVIOUS_TOKENS", "")
    with TestClient(
        create_app(
            worker_mode="mock",
            interop_token=interop_token,
            interop_repository=repository(),
            asset_blob_store=blob_store(),
        ),
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    ) as rotated_client:
        retired = rotated_client.get(
            f"/v1/assets/{digest}/content",
            headers={"Authorization": f"Bearer {retiring_asset_token}"},
        )
        assert retired.status_code == 401
        active = rotated_client.get(
            f"/v1/assets/{digest}/content",
            headers={"Authorization": f"Bearer {active_asset_token}"},
        )
        assert active.status_code == 200
        assert active.content == payload


def test_assets_and_blobs_survive_api_recreation(tmp_path) -> None:
    database = tmp_path / "durable.sqlite3"
    cas_dir = tmp_path / "durable-cas"
    first_app = create_app(
        worker_mode="mock",
        interop_token=INTEROP_TOKEN,
        interop_repository=InteropRepository(f"sqlite:///{database}"),
        asset_blob_store=CasBlobStore(cas_dir),
    )
    first_client = TestClient(first_app, headers={"Authorization": f"Bearer {INTEROP_TOKEN}"})
    payload = b"durable openusd source bytes"
    created = first_client.post(
        "/v1/assets",
        json={"name": "Durable Scene", "kind": "scene", "payload_text": payload.decode()},
    )
    assert created.status_code == 201
    asset = created.json()
    first_client.close()

    restarted = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=InteropRepository(f"sqlite:///{database}"),
            asset_blob_store=CasBlobStore(cas_dir),
        ),
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    indexed = restarted.get("/v1/assets").json()
    assert any(record["payload_sha256"] == asset["payload_sha256"] for record in indexed)
    fetched = restarted.get(
        f"/v1/assets/{asset['payload_sha256']}/content",
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert fetched.content == payload
    restarted.close()


def test_sqlite_and_cas_backup_restore_recovers_asset_after_corruption(tmp_path) -> None:
    source_root = tmp_path / "source"
    source_root.mkdir()
    source_database = source_root / "lumen.sqlite3"
    source_cas = source_root / "cas"
    original = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=InteropRepository(f"sqlite:///{source_database}"),
            asset_blob_store=CasBlobStore(source_cas),
        ),
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    payload = b"offline backup restore preserves evidence bytes"
    created = original.post(
        "/v1/assets",
        json={"name": "Restore Fixture", "kind": "scene", "payload_text": payload.decode()},
    )
    assert created.status_code == 201
    digest = created.json()["payload_sha256"]
    original.close()

    backup_root = tmp_path / "backup"
    backup_root.mkdir()
    backup_database = backup_root / "lumen.sqlite3"
    with sqlite3.connect(source_database) as source, sqlite3.connect(backup_database) as backup:
        source.backup(backup)
    backup_cas = backup_root / "cas"
    shutil.copytree(source_cas, backup_cas)

    restored_root = tmp_path / "restored"
    restored_root.mkdir()
    restored_database = restored_root / "lumen.sqlite3"
    shutil.copy2(backup_database, restored_database)
    restored_cas = restored_root / "cas"
    shutil.copytree(backup_cas, restored_cas)

    damaged_root = tmp_path / "damaged"
    damaged_root.mkdir()
    damaged_database = damaged_root / "lumen.sqlite3"
    shutil.copy2(backup_database, damaged_database)
    damaged_cas = damaged_root / "cas"
    shutil.copytree(backup_cas, damaged_cas)
    (damaged_cas / digest[:2] / digest).write_bytes(b"corrupt evidence bytes")

    headers = {"Authorization": f"Bearer {INTEROP_TOKEN}"}
    damaged_client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=InteropRepository(f"sqlite:///{damaged_database}"),
            asset_blob_store=CasBlobStore(damaged_cas),
        ),
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    corrupt_response = damaged_client.get(f"/v1/assets/{digest}/content", headers=headers)
    assert corrupt_response.status_code == 502
    assert corrupt_response.content != payload
    damaged_client.close()

    restored_client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=InteropRepository(f"sqlite:///{restored_database}"),
            asset_blob_store=CasBlobStore(restored_cas),
        ),
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    restored_response = restored_client.get(f"/v1/assets/{digest}/content", headers=headers)
    assert restored_response.status_code == 200
    assert restored_response.content == payload
    assert restored_response.headers["etag"] == f'"sha256-{digest}"'
    restored_client.close()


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
