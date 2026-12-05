from __future__ import annotations

import hashlib
import sqlite3
import struct
from dataclasses import replace
from typing import Any, cast

from fastapi import FastAPI
from fastapi.testclient import TestClient

from apps.api.main import create_app
from packages.core.crypto import canonical_json, compute_bundle_sha256, verify_evidence_bundle
from packages.storage.cas import CasBlobStore
from packages.storage.interop_repository import InteropRepository

INTEROP_TOKEN = "interop-test-secret"


def _sightline_bundle() -> dict[str, Any]:
    matrix = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]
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
            "calibration_id": "cal-lumen-test-01",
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


def _client(
    tmp_path,
    *,
    token: str | None = INTEROP_TOKEN,
    principal_id: str = "sightline-graphics-service",
    tenant_id: str = "local-demo",
) -> TestClient:
    repository = InteropRepository(f"sqlite:///{tmp_path / 'interop.sqlite3'}")
    client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=token,
            interop_principal_id=principal_id,
            interop_repository=repository,
            asset_tenant_id=tenant_id,
        )
    )
    cast(FastAPI, client.app).state.interop_repository = repository
    return client


def test_interop_identity_is_server_resolved_rotation_stable_and_persisted(tmp_path) -> None:
    database = tmp_path / "principal.sqlite3"
    idempotency_key = "principal-bound-replay-01"
    payload = {"sightline_bundle": _sightline_bundle()}
    active_token = "active-interop-credential-for-principal-test"
    rotated_token = "rotated-interop-credential-for-principal-test"

    first_repository = InteropRepository(f"sqlite:///{database}")
    first_client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=active_token,
            interop_principal_id="sightline-prod",
            interop_repository=first_repository,
        )
    )
    headers = {
        "Authorization": f"Bearer {active_token}",
        "Idempotency-Key": idempotency_key,
        "X-Service-Principal": "attacker-selected-name",
    }
    first = first_client.post(
        "/v1/interop/sightline-graphics-chain", json=payload, headers=headers
    )
    assert first.status_code == 200
    with first_repository._connection() as connection:
        row = connection.execute(
            "SELECT caller_principal_id FROM lumen_tenant_interop_idempotency "
            "WHERE tenant_id = ? AND idempotency_key = ?",
            ("local-demo", idempotency_key),
        ).fetchone()
    assert row[0] == "sightline-prod"
    first_client.close()

    rotated_repository = InteropRepository(f"sqlite:///{database}")
    rotated_client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=rotated_token,
            interop_principal_id="sightline-prod",
            interop_repository=rotated_repository,
        )
    )
    rotated_replay = rotated_client.post(
        "/v1/interop/sightline-graphics-chain",
        json=payload,
        headers={
            "Authorization": f"Bearer {rotated_token}",
            "Idempotency-Key": idempotency_key,
            "X-Service-Principal": "different-client-value",
        },
    )
    assert rotated_replay.status_code == 200
    assert rotated_replay.json() == first.json()
    rotated_client.close()

    other_client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token="different-valid-credential-for-other-service",
            interop_principal_id="other-service",
            interop_repository=InteropRepository(f"sqlite:///{database}"),
        )
    )
    cross_principal_replay = other_client.post(
        "/v1/interop/sightline-graphics-chain",
        json=payload,
        headers={
            "Authorization": "Bearer different-valid-credential-for-other-service",
            "Idempotency-Key": idempotency_key,
        },
    )
    assert cross_principal_replay.status_code == 409
    other_client.close()


def test_interop_key_overlap_preserves_principal_then_rejects_retired_key(
    tmp_path, monkeypatch
) -> None:
    database = tmp_path / "overlap-principal.sqlite3"
    cas_dir = tmp_path / "overlap-cas"
    active_token = "interop-active-key-for-overlap-test"
    retiring_token = "interop-retiring-key-for-overlap-test"
    principal_id = "sightline-prod"
    idempotency_key = "overlap-principal-replay-01"
    payload = {"sightline_bundle": _sightline_bundle()}
    monkeypatch.setenv("LUMEN_INTEROP_PREVIOUS_TOKENS", retiring_token)

    with TestClient(
        create_app(
            worker_mode="mock",
            interop_token=active_token,
            interop_principal_id=principal_id,
            interop_repository=InteropRepository(f"sqlite:///{database}"),
            asset_blob_store=CasBlobStore(cas_dir),
        )
    ) as client:
        original = client.post(
            "/v1/interop/sightline-graphics-chain",
            json=payload,
            headers={
                "Authorization": f"Bearer {active_token}",
                "Idempotency-Key": idempotency_key,
            },
        )
        assert original.status_code == 200
        overlap_replay = client.post(
            "/v1/interop/sightline-graphics-chain",
            json=payload,
            headers={
                "Authorization": f"Bearer {retiring_token}",
                "Idempotency-Key": idempotency_key,
            },
        )
        assert overlap_replay.status_code == 200
        assert overlap_replay.json() == original.json()

    monkeypatch.setenv("LUMEN_INTEROP_PREVIOUS_TOKENS", "")
    with TestClient(
        create_app(
            worker_mode="mock",
            interop_token=active_token,
            interop_principal_id=principal_id,
            interop_repository=InteropRepository(f"sqlite:///{database}"),
            asset_blob_store=CasBlobStore(cas_dir),
        )
    ) as rotated_client:
        retired = rotated_client.post(
            "/v1/interop/sightline-graphics-chain",
            json=payload,
            headers={
                "Authorization": f"Bearer {retiring_token}",
                "Idempotency-Key": idempotency_key,
            },
        )
        assert retired.status_code == 401
        active_replay = rotated_client.post(
            "/v1/interop/sightline-graphics-chain",
            json=payload,
            headers={
                "Authorization": f"Bearer {active_token}",
                "Idempotency-Key": idempotency_key,
            },
        )
        assert active_replay.status_code == 200
        assert active_replay.json() == original.json()


def test_interop_repository_migrates_legacy_idempotency_rows(tmp_path) -> None:
    database = tmp_path / "legacy-interop.sqlite3"
    legacy_bundle = _sightline_bundle()
    with sqlite3.connect(database) as connection:
        connection.execute(
            """CREATE TABLE lumen_interop_idempotency (
                idempotency_key TEXT PRIMARY KEY,
                request_sha256 TEXT NOT NULL,
                response_json TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"""
        )
        connection.execute(
            "INSERT INTO lumen_interop_idempotency (idempotency_key, request_sha256, response_json) "
            "VALUES (?, ?, ?)",
            ("legacy-key-01", "a" * 64, '{"ok":true}'),
        )
        connection.execute(
            """CREATE TABLE lumen_evidence_bundles (
                bundle_sha256 TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                product TEXT NOT NULL,
                input_sha256 TEXT NOT NULL,
                parent_bundle_sha256 TEXT,
                bundle_json TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"""
        )
        connection.execute(
            """INSERT INTO lumen_evidence_bundles
               (bundle_sha256, run_id, product, input_sha256, bundle_json)
               VALUES (?, ?, ?, ?, ?)""",
            (
                legacy_bundle["bundle_sha256"],
                legacy_bundle["run_id"],
                legacy_bundle["product"],
                legacy_bundle["input_sha256"],
                canonical_json(legacy_bundle),
            ),
        )

    repository = InteropRepository(f"sqlite:///{database}")
    assert repository.get_response(
        "legacy-key-01", "a" * 64, tenant_id="tenant-a"
    ) is None
    assert repository.get_response(
        "legacy-key-01", "a" * 64, tenant_id="unassigned"
    ) is None
    legacy_digest = str(legacy_bundle["bundle_sha256"])
    assert repository.get_bundle(legacy_digest, tenant_id="tenant-a") is None
    assert repository.get_bundle(legacy_digest, tenant_id="unassigned") is None
    with repository._connection() as connection:
        row = connection.execute(
            "SELECT caller_principal_id FROM lumen_interop_idempotency WHERE idempotency_key = ?",
            ("legacy-key-01",),
        ).fetchone()
    assert row[0] == "sightline-graphics-service"
    with repository._connection() as connection:
        scoped_rows = connection.execute(
            "SELECT tenant_id FROM lumen_tenant_evidence_bundles WHERE bundle_sha256 = ?",
            (legacy_digest,),
        ).fetchall()
        idempotency_rows = connection.execute(
            "SELECT tenant_id FROM lumen_tenant_interop_idempotency WHERE idempotency_key = ?",
            ("legacy-key-01",),
        ).fetchall()
    assert scoped_rows == [("unassigned",)]
    assert idempotency_rows == [("unassigned",)]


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
    assert [step["product"] for step in result["steps"]] == [
        "surface",
        "contact",
        "shader",
        "motion",
        "twin",
    ]
    assert result["lineage"][0] == result["source_bundle_sha256"]
    for index, step in enumerate(result["steps"], start=1):
        bundle = step["evidence_bundle"]
        assert verify_evidence_bundle(bundle)[0]
        assert bundle["parent_bundle_sha256"] == result["lineage"][index - 1]
        assert bundle["bundle_sha256"] == result["lineage"][index]
    assert (
        result["steps"][-1]["evidence_bundle"]["sightline_interop"]["peer_bundle_sha256"]
        == result["source_bundle_sha256"]
    )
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
    stored_leaf = client.get(
        f"/v1/interop/evidence-bundles/{result['steps'][-1]['bundle_sha256']}",
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert stored_leaf.status_code == 200
    assert stored_leaf.json() == result["steps"][-1]["evidence_bundle"]
    repository: InteropRepository = cast(FastAPI, client.app).state.interop_repository
    source_digest = result["source_bundle_sha256"]
    source_bundle = repository.get_bundle(source_digest, tenant_id="local-demo")
    assert source_bundle is not None
    tampered_source = {**source_bundle, "tampered_after_storage": True}
    with repository._connection() as connection:
        connection.execute(
            "UPDATE lumen_tenant_evidence_bundles SET bundle_json = ? "
            "WHERE tenant_id = ? AND bundle_sha256 = ?",
            (canonical_json(tampered_source), "local-demo", source_digest),
        )
    invalid_parent = client.get(
        f"/v1/interop/evidence-bundles/{result['steps'][-1]['bundle_sha256']}",
        headers={"Authorization": f"Bearer {INTEROP_TOKEN}"},
    )
    assert invalid_parent.status_code == 500
    assert (
        client.get(
            f"/v1/interop/evidence-bundles/{result['steps'][0]['bundle_sha256']}"
        ).status_code
        == 401
    )


def test_interop_replay_and_lineage_are_scoped_to_deployment_tenant(tmp_path) -> None:
    dsn = f"sqlite:///{tmp_path / 'shared-tenants.sqlite3'}"
    repository_a = InteropRepository(dsn)
    repository_b = InteropRepository(dsn)
    client_a = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=repository_a,
            asset_tenant_id="tenant-a",
        )
    )
    client_b = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=repository_b,
            asset_tenant_id="tenant-b",
        )
    )
    payload = {"sightline_bundle": _sightline_bundle()}
    headers = {
        "Authorization": f"Bearer {INTEROP_TOKEN}",
        "Idempotency-Key": "shared-tenant-key-01",
    }
    result_a = client_a.post(
        "/v1/interop/sightline-graphics-chain", json=payload, headers=headers
    )
    assert result_a.status_code == 200
    first_bundle = result_a.json()["steps"][0]["bundle_sha256"]
    bundle_url = f"/v1/interop/evidence-bundles/{first_bundle}"
    assert client_b.get(
        bundle_url, headers={"Authorization": f"Bearer {INTEROP_TOKEN}"}
    ).status_code == 404

    result_b = client_b.post(
        "/v1/interop/sightline-graphics-chain", json=payload, headers=headers
    )
    assert result_b.status_code == 200
    assert client_b.get(
        bundle_url, headers={"Authorization": f"Bearer {INTEROP_TOKEN}"}
    ).status_code == 200
    with repository_a._connection() as connection:
        rows = connection.execute(
            "SELECT tenant_id FROM lumen_tenant_interop_idempotency "
            "WHERE idempotency_key = ? ORDER BY tenant_id",
            (headers["Idempotency-Key"],),
        ).fetchall()
    assert rows == [("tenant-a",), ("tenant-b",)]


def test_interop_evidence_and_asset_reads_accept_only_scoped_credentials(
    tmp_path, monkeypatch
) -> None:
    evidence_token = "evidence-read-token-for-test"
    asset_token = "asset-read-token-for-test"
    interop_previous = "interop-previous-token-for-test"
    evidence_previous = "evidence-previous-token-for-test"
    asset_previous = "asset-previous-token-for-test"
    monkeypatch.setenv("LUMEN_INTEROP_PREVIOUS_TOKENS", interop_previous)
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", evidence_token)
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_PREVIOUS_TOKENS", evidence_previous)
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", asset_token)
    monkeypatch.setenv("LUMEN_ASSET_READ_PREVIOUS_TOKENS", asset_previous)
    repository = InteropRepository(f"sqlite:///{tmp_path / 'scoped.sqlite3'}")
    client = TestClient(
        create_app(
            worker_mode="mock",
            interop_token=INTEROP_TOKEN,
            interop_repository=repository,
            asset_blob_store=CasBlobStore(tmp_path / "cas"),
        )
    )

    chain = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle()},
        headers={
            "Authorization": f"Bearer {INTEROP_TOKEN}",
            "Idempotency-Key": "scoped-read-credentials-01",
        },
    )
    assert chain.status_code == 200
    bundle_digest = chain.json()["steps"][0]["bundle_sha256"]
    evidence_url = f"/v1/interop/evidence-bundles/{bundle_digest}"
    assert client.get(
        evidence_url, headers={"Authorization": f"Bearer {INTEROP_TOKEN}"}
    ).status_code == 401
    assert client.get(
        evidence_url, headers={"Authorization": f"Bearer {asset_token}"}
    ).status_code == 401
    assert client.get(
        evidence_url, headers={"Authorization": f"Bearer {asset_previous}"}
    ).status_code == 401
    assert client.get(
        evidence_url, headers={"Authorization": f"Bearer {evidence_token}"}
    ).status_code == 200
    assert client.get(
        evidence_url, headers={"Authorization": f"Bearer {evidence_previous}"}
    ).status_code == 200

    retired_interop = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": _sightline_bundle()},
        headers={
            "Authorization": f"Bearer {interop_previous}",
            "Idempotency-Key": "scoped-read-credentials-01",
        },
    )
    assert retired_interop.status_code == 200

    raw = b"scoped asset bytes"
    created = client.post(
        "/v1/assets",
        headers={"Authorization": f"Bearer {asset_token}"},
        json={"name": "Scoped Fixture", "kind": "scene", "payload_text": raw.decode()},
    )
    assert created.status_code == 201
    asset_url = f"/v1/assets/{created.json()['payload_sha256']}/content"
    assert client.get(
        asset_url, headers={"Authorization": f"Bearer {INTEROP_TOKEN}"}
    ).status_code == 401
    assert client.get(
        asset_url, headers={"Authorization": f"Bearer {evidence_token}"}
    ).status_code == 401
    assert client.get(
        asset_url, headers={"Authorization": f"Bearer {evidence_previous}"}
    ).status_code == 401
    assert client.get(
        asset_url, headers={"Authorization": f"Bearer {interop_previous}"}
    ).status_code == 401
    asset_read = client.get(
        asset_url, headers={"Authorization": f"Bearer {asset_token}"}
    )
    assert asset_read.status_code == 200
    assert asset_read.content == raw
    previous_asset_read = client.get(
        asset_url, headers={"Authorization": f"Bearer {asset_previous}"}
    )
    assert previous_asset_read.status_code == 200
    assert previous_asset_read.content == raw


def test_each_graphics_hard_gate_blocks_the_chain(tmp_path, monkeypatch) -> None:
    """Inject one worker-level breach at a time and prove it cannot be averaged away."""
    fault_metrics = {
        "surface": {"non_manifold_edges": 1},
        "contact": {"max_penetration_mm": 0.1},
        "shader": {"frame_time_ms": 100.0},
        "motion": {"joint_violations": 1},
        "twin": {"delta_e2000": 3.0},
    }
    import apps.api.main as api_main

    original_create_worker = api_main.create_worker

    def _exercise_fault(fault_product, tmp_path, monkeypatch):
        def create_fault_worker(mode):
            worker = original_create_worker(mode)
            original_infer = worker.infer

            class FaultWorker:
                worker_mode = worker.worker_mode

                def infer(self, request):
                    result = original_infer(request)
                    if request.pool != fault_product:
                        return result
                    changed_output = {**result.output, **fault_metrics[fault_product]}
                    return replace(result, output=changed_output)

            return FaultWorker()

        with monkeypatch.context() as isolated_patch:
            isolated_patch.setattr(api_main, "create_worker", create_fault_worker)
            client = _client(tmp_path)
            response = client.post(
                "/v1/interop/sightline-graphics-chain",
                json={"sightline_bundle": _sightline_bundle()},
                headers={
                    "Authorization": f"Bearer {INTEROP_TOKEN}",
                    "Idempotency-Key": f"gate-fault-{fault_product}",
                },
            )
            assert response.status_code == 200, response.text
            result = response.json()
            assert result["gate_status"] == "GATED_BLOCKED"
            failed = [step for step in result["steps"] if step["product"] == fault_product]
            assert len(failed) == 1
            assert failed[0]["gate_status"] != "PASS"
            assert verify_evidence_bundle(failed[0]["evidence_bundle"])[0]
            assert all(
                step["gate_status"] == "PASS"
                for step in result["steps"]
                if step["product"] != fault_product
            )

    for product in fault_metrics:
        case_dir = tmp_path / product
        case_dir.mkdir()
        _exercise_fault(product, case_dir, monkeypatch)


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


def test_interop_rejects_missing_or_tampered_spatial_contract(tmp_path) -> None:
    client = _client(tmp_path)
    headers = {
        "Authorization": f"Bearer {INTEROP_TOKEN}",
        "Idempotency-Key": "spatial-contract-01",
    }
    bundle = _sightline_bundle()
    bundle.pop("spatial_contract")
    bundle["bundle_sha256"] = compute_bundle_sha256(bundle)
    missing = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": bundle},
        headers=headers,
    )
    assert missing.status_code == 422

    malformed = _sightline_bundle()
    malformed["spatial_contract"]["transform_to_task_frame"]["matrix"][0] = 2.0
    malformed["bundle_sha256"] = compute_bundle_sha256(malformed)
    invalid_transform = client.post(
        "/v1/interop/sightline-graphics-chain",
        json={"sightline_bundle": malformed},
        headers=headers,
    )
    assert invalid_transform.status_code == 422


def test_interop_accepts_v2_calibration_and_derived_pixel_grid_provenance() -> None:
    from packages.core.spatial_contract import SpatialContractError, verify_spatial_contract

    bundle = _sightline_bundle()
    pixel_matrix = [2.0, 0.0, 0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 1.0]
    bundle["spatial_contract"].update(
        {
            "contract_version": "fleet-spatial-v2",
            "source_asset_sha256": "c" * 64,
            "calibration_evidence_sha256": "d" * 64,
            "pixel_grid_provenance": {
                "grid_asset_sha256": bundle["input_sha256"],
                "grid_pixel_dimensions": [960, 540],
                "grid_to_capture_pixel": {
                    "encoding": "3x3-row-major-f64-le",
                    "matrix": pixel_matrix,
                    "sha256": hashlib.sha256(struct.pack("<9d", *pixel_matrix)).hexdigest(),
                    "direction": "grid_to_capture_pixel",
                },
            },
        }
    )
    bundle["bundle_sha256"] = compute_bundle_sha256(bundle)
    verify_spatial_contract(bundle)

    bundle["spatial_contract"]["pixel_grid_provenance"]["grid_asset_sha256"] = "e" * 64
    bundle["bundle_sha256"] = compute_bundle_sha256(bundle)
    try:
        verify_spatial_contract(bundle)
    except SpatialContractError as exc:
        assert "pixel grid asset digest" in str(exc)
    else:
        raise AssertionError("v2 grid digest detached from the bundle input must be rejected")


def test_fleet_spatial_contract_schema_digests_are_pinned() -> None:
    from pathlib import Path

    contracts = Path(__file__).resolve().parents[2] / "specs" / "contracts"
    expected = {
        "fleet-spatial-v1.schema.json": "73ffa4743e2bbbf6e534d56600ae3a1811357bc7828e8b7212796e3ac041c2ba",
        "fleet-spatial-v2.schema.json": "2a3ef6b7f9e5bf7f9959b0ec0a2a1fa9fa79f414228039cadb24bc4902aeff08",
    }
    for filename, digest in expected.items():
        assert hashlib.sha256((contracts / filename).read_bytes()).hexdigest() == digest


def test_sightline_graphics_chain_rejects_tampered_input() -> None:
    from pathlib import Path
    from tempfile import TemporaryDirectory

    with TemporaryDirectory() as temp_dir:
        client = TestClient(
            create_app(
                worker_mode="mock",
                interop_token=INTEROP_TOKEN,
                interop_repository=InteropRepository(
                    f"sqlite:///{Path(temp_dir) / 'interop.sqlite3'}"
                ),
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
                interop_repository=InteropRepository(
                    f"sqlite:///{Path(temp_dir) / 'interop.sqlite3'}"
                ),
            )
        )
        payload = {"sightline_bundle": _sightline_bundle()}
        assert client.post("/v1/interop/sightline-graphics-chain", json=payload).status_code == 401
        assert (
            client.post(
                "/v1/interop/sightline-graphics-chain",
                json=payload,
                headers={"Authorization": "Bearer wrong"},
            ).status_code
            == 401
        )


def test_sightline_graphics_chain_fails_closed_without_configured_secret() -> None:
    from pathlib import Path
    from tempfile import TemporaryDirectory

    with TemporaryDirectory() as temp_dir:
        client = TestClient(
            create_app(
                worker_mode="mock",
                interop_token="",
                interop_repository=InteropRepository(
                    f"sqlite:///{Path(temp_dir) / 'interop.sqlite3'}"
                ),
            )
        )
        response = client.post(
            "/v1/interop/sightline-graphics-chain",
            json={"sightline_bundle": _sightline_bundle()},
        )
        assert response.status_code == 503
