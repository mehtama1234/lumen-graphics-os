from __future__ import annotations

import hashlib
import os
from collections.abc import Iterator
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit
from uuid import uuid4

import psycopg
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from psycopg import sql

from apps.api.auth import OidcTenantVerifier
from apps.api.main import create_app
from packages.core.crypto import build_evidence_bundle
from packages.storage.cas import CasBlobStore
from packages.storage.interop_repository import IdempotencyConflict, InteropRepository
from tests.integration.test_oidc_tenant_api import FakeJwkClient, _sightline_bundle, _token

POSTGRES_URL = os.environ.get("LUMEN_TEST_POSTGRES_URL", "").strip()
pytestmark = pytest.mark.skipif(
    not POSTGRES_URL,
    reason="Set LUMEN_TEST_POSTGRES_URL for Postgres interop integration.",
)


def _schema_dsn(schema: str) -> str:
    parsed = urlsplit(POSTGRES_URL)
    query = [(key, value) for key, value in parse_qsl(parsed.query) if key != "options"]
    query.append(("options", f"-c search_path={schema}"))
    return urlunsplit(parsed._replace(query=urlencode(query, quote_via=quote)))


@pytest.fixture
def postgres_schema_dsn() -> Iterator[str]:
    schema = f"lumen_ci_{uuid4().hex}"
    with psycopg.connect(POSTGRES_URL, autocommit=True) as connection:
        connection.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
    try:
        yield _schema_dsn(schema)
    finally:
        with psycopg.connect(POSTGRES_URL, autocommit=True) as connection:
            connection.execute(
                sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE").format(sql.Identifier(schema))
            )


def _bundle(
    product: str,
    run_id: str,
    parent_bundle_sha256: str | None = None,
) -> dict[str, object]:
    payload: dict[str, object] = {
        "run_id": run_id,
        "product": product,
        "input_sha256": "a" * 64,
        "fundamental_limit": "information",
        "model_id": "lumen-postgres-integration-v1",
        "params_hash": hashlib.sha256(run_id.encode()).hexdigest(),
        "c2pa_verified": True,
        "gate_status": "PASS",
        "siggraph_trace": {
            "pillar": "postgres-integration",
            "subtheme": "durable-lineage",
            "lab_receipt": "tests/postgres.py",
            "source_sha256": "b" * 64,
        },
    }
    if parent_bundle_sha256 is not None:
        payload["parent_bundle_sha256"] = parent_bundle_sha256
    return build_evidence_bundle(payload).model_dump(mode="json", exclude_none=True)


def test_postgres_interop_transaction_replay_lineage_and_asset_index(
    postgres_schema_dsn: str,
) -> None:
    repository = InteropRepository(postgres_schema_dsn)
    root = _bundle("surface", "run-postgres-root")
    leaf = _bundle("contact", "run-postgres-leaf", str(root["bundle_sha256"]))
    response = {"chain_id": "chain-postgres-test", "bundle_count": 2}
    request_sha256 = hashlib.sha256(b"request").hexdigest()

    stored = repository.save_chain(
        "postgres-idempotency-test",
        request_sha256,
        response,
        [root, leaf],
        tenant_id="postgres-test",
        caller_principal_id="sightline-graphics-service",
    )

    assert stored == response
    assert repository.get_response(
        "postgres-idempotency-test",
        request_sha256,
        tenant_id="postgres-test",
        caller_principal_id="sightline-graphics-service",
    ) == response
    assert repository.get_verified_bundle_lineage(
        str(leaf["bundle_sha256"]), tenant_id="postgres-test"
    ) == [root, leaf]
    with pytest.raises(IdempotencyConflict):
        repository.get_response(
            "postgres-idempotency-test",
            request_sha256,
            tenant_id="postgres-test",
            caller_principal_id="different-service-principal",
        )

    asset = {"payload_sha256": "c" * 64, "asset_kind": "scene", "uri": "usd://test/scene"}
    assert repository.save_asset(asset, tenant_id="postgres-test") == asset
    assert repository.get_asset(
        str(asset["payload_sha256"]), tenant_id="postgres-test"
    ) == asset
    assert repository.get_asset(
        str(asset["payload_sha256"]), tenant_id="another-tenant"
    ) is None
    assert repository.list_assets(tenant_id="postgres-test") == [asset]


def test_postgres_oidc_interop_evidence_and_replay_are_tenant_scoped(
    postgres_schema_dsn: str,
    tmp_path,
) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    verifier = OidcTenantVerifier(
        "https://identity.example.test/issuer",
        "lumen-api",
        "https://identity.example.test/jwks.json",
        jwks_client=FakeJwkClient(private_key.public_key()),
    )
    repository = InteropRepository(postgres_schema_dsn)
    client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token="unused-service-token-for-oidc-postgres-test",
            interop_repository=repository,
            asset_blob_store=CasBlobStore(tmp_path / "oidc-postgres-cas"),
            oidc_verifier=verifier,
        )
    )
    scope = "lumen:interop:run lumen:evidence:read"
    token_a = _token(private_key, "operator-a", "tenant-a", scope)
    token_b = _token(private_key, "operator-b", "tenant-b", scope)
    idempotency_key = "postgres-oidc-same-key-01"
    headers_a = {
        "Authorization": f"Bearer {token_a}",
        "Idempotency-Key": idempotency_key,
        "X-Tenant-Id": "tenant-b",
    }
    headers_b = {
        "Authorization": f"Bearer {token_b}",
        "Idempotency-Key": idempotency_key,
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
            "WHERE idempotency_key = %s ORDER BY tenant_id",
            (idempotency_key,),
        ).fetchall()
    assert rows == [
        ("tenant-a", "oidc:https://identity.example.test/issuer:operator-a"),
        ("tenant-b", "oidc:https://identity.example.test/issuer:operator-b"),
    ]
