"""Acceptance tests verifying all 6 Non-Negotiable Graphics OS Invariants.

Grounded in specs/contracts/evidence-bundle.schema.json, ws-render-telemetry.schema.json,
and specs/fixtures/{surface,contact,shader,motion,twin}.json.
"""

from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
from typing import Any

import jsonschema
import pytest
from fastapi.testclient import TestClient

from apps.api.main import create_app
from packages.core.c2pa import sign_c2pa_manifest, verify_c2pa_manifest
from packages.core.crypto import compute_bundle_sha256, verify_evidence_bundle
from packages.core.invariants import (
    DELTA_E2000_MAX,
    ENERGY_DRIFT_MAX_PCT,
    FLUX_ERROR_MAX_PCT,
    FOOT_SKATE_MAX_MM_S,
    FRAME_TIME_BUDGET_MS,
    audit_css_layers,
    evaluate_invariant_1,
)
from packages.orchestrator.dag import DagNode, DeterministicDagOrchestrator
from packages.workers.mock_worker import MockGraphicsWorker

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURES_DIR = REPO_ROOT / "specs" / "fixtures"
CONTRACTS_DIR = REPO_ROOT / "specs" / "contracts"
GOLDEN_PRODUCTS = ("surface", "contact", "shader", "motion", "twin")


def _load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))  # type: ignore[no-any-return]


@pytest.fixture(scope="module")
def bundle_schema() -> dict[str, Any]:
    return _load_json(CONTRACTS_DIR / "evidence-bundle.schema.json")


@pytest.fixture(scope="module")
def canonical_bundle_schema() -> dict[str, Any]:
    return _load_json(CONTRACTS_DIR / "canonical-evidence-bundle.schema.json")


@pytest.fixture(scope="module")
def ws_schema() -> dict[str, Any]:
    return _load_json(CONTRACTS_DIR / "ws-render-telemetry.schema.json")


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(create_app(worker_mode="mock"))


# ---------------------------------------------------------------------------
# Invariant 1: Zero Unpinned Assets & Canonical Provenance Lock
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("product", GOLDEN_PRODUCTS)
def test_invariant_1_golden_fixtures_valid_schema_and_hash(
    product: str,
    bundle_schema: dict[str, Any],
    canonical_bundle_schema: dict[str, Any],
) -> None:
    fixture = _load_json(FIXTURES_DIR / f"{product}.json")
    jsonschema.validate(instance=fixture, schema=bundle_schema)
    jsonschema.validate(instance=fixture, schema=canonical_bundle_schema)

    expected_hash = compute_bundle_sha256(fixture)
    assert fixture["bundle_sha256"] == expected_hash

    ok, errors = verify_evidence_bundle(fixture)
    assert ok, errors

    ev1 = evaluate_invariant_1(fixture)
    assert ev1.passed is True
    assert ev1.gate_status == "PASS"


def test_shared_canonical_bundle_schema_is_pinned() -> None:
    schema_path = CONTRACTS_DIR / "canonical-evidence-bundle.schema.json"
    assert hashlib.sha256(schema_path.read_bytes()).hexdigest() == (
        "0b2410afb3c4acf0bb7ca78d7a93837c1f089d9d13bec1dc5e2128511ee0ff62"
    )


def test_invariant_1_tampered_bundle_and_c2pa_rejected() -> None:
    fixture = _load_json(FIXTURES_DIR / "surface.json")
    tampered = copy.deepcopy(fixture)
    tampered["metrics"]["roughness"] = 0.9999

    ev1 = evaluate_invariant_1(tampered)
    assert ev1.passed is False
    assert ev1.gate_status == "GATED_BLOCKED"

    manifest = sign_c2pa_manifest(fixture["input_sha256"])
    ok, errors = verify_c2pa_manifest(manifest, expected_asset_sha256=fixture["input_sha256"])
    assert ok, errors

    tampered_manifest = manifest.model_dump(mode="json")
    tampered_manifest["actions"].append("unauthorized.edit")
    ok_tampered, tampered_errors = verify_c2pa_manifest(tampered_manifest)
    assert ok_tampered is False
    assert len(tampered_errors) > 0


def test_invariant_1_unpinned_hash_rejected_by_dag_and_api(client: TestClient) -> None:
    orchestrator = DeterministicDagOrchestrator(MockGraphicsWorker())
    with pytest.raises(ValueError, match="unpinned or invalid input_sha256"):
        orchestrator.run_dag(
            input_sha256="not-a-valid-sha256",
            model_version="lumen-mock-surface-v1",
            params={},
            nodes=[
                DagNode(
                    node_id="surface",
                    pool="surface",
                    model_version="lumen-mock-surface-v1",
                    params={},
                )
            ],
            gate_check=lambda _: [],
        )

    resp = client.post("/v1/surface/reconstruct", json={"input_sha256": "invalid-hash"})
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# Invariant 2: Lumen Surface — Watertight Mesh & BRDF Energy Conservation
# ---------------------------------------------------------------------------
def test_invariant_2_surface_pass_and_fail_gates(
    client: TestClient,
    bundle_schema: dict[str, Any],
) -> None:
    golden_sha = _load_json(FIXTURES_DIR / "surface.json")["input_sha256"]

    # Pass case: area_lock=True, views=2, albedo_gain=1.0
    pass_resp = client.post(
        "/v1/surface/reconstruct",
        json={
            "input_sha256": golden_sha,
            "views": 2,
            "smoothing_iterations": 24,
            "area_lock": True,
            "albedo_gain": 1.0,
        },
    )
    assert pass_resp.status_code == 200
    body = pass_resp.json()
    assert body["gate_status"] == "PASS"
    assert body["metrics"]["non_manifold_edges"] == 0
    assert body["metrics"]["brdf_energy_max"] <= 1.0
    assert body["metrics"]["area_ratio"] == 1.0
    jsonschema.validate(instance=body["evidence_bundle"], schema=bundle_schema)

    # Fail case 1: area_lock=False -> degenerate collapsed edges -> GATED_BLOCKED
    fail_area = client.post(
        "/v1/surface/reconstruct",
        json={
            "input_sha256": golden_sha,
            "views": 2,
            "smoothing_iterations": 24,
            "area_lock": False,
            "albedo_gain": 1.0,
        },
    )
    assert fail_area.status_code == 200
    fail_area_body = fail_area.json()
    assert fail_area_body["gate_status"] == "GATED_BLOCKED"
    assert fail_area_body["metrics"]["non_manifold_edges"] > 0

    # Fail case 2: albedo_gain=1.5 -> brdf_energy_max > 1.0 -> GATED_BLOCKED
    fail_brdf = client.post(
        "/v1/surface/reconstruct",
        json={
            "input_sha256": golden_sha,
            "views": 2,
            "smoothing_iterations": 24,
            "area_lock": True,
            "albedo_gain": 1.5,
        },
    )
    assert fail_brdf.status_code == 200
    fail_brdf_body = fail_brdf.json()
    assert fail_brdf_body["gate_status"] == "GATED_BLOCKED"
    assert fail_brdf_body["metrics"]["brdf_energy_max"] > 1.0


# ---------------------------------------------------------------------------
# Invariant 3: Lumen Contact — Zero Interpenetration & Bounded Energy Drift
# ---------------------------------------------------------------------------
def test_invariant_3_contact_pass_fail_and_ws_schema(
    client: TestClient,
    ws_schema: dict[str, Any],
) -> None:
    golden_sha = _load_json(FIXTURES_DIR / "contact.json")["input_sha256"]

    # Pass case: IPC barrier enabled
    pass_resp = client.post(
        "/v1/contact/simulate",
        json={
            "input_sha256": golden_sha,
            "stiffness": 60.0,
            "dt": 0.05,
            "steps": 30,
            "use_ipc_barrier": True,
            "damping": 0.15,
        },
    )
    assert pass_resp.status_code == 200
    body = pass_resp.json()
    assert body["gate_status"] == "PASS"
    assert body["metrics"]["max_penetration_mm"] == 0.0
    assert body["metrics"]["energy_drift_pct"] <= ENERGY_DRIFT_MAX_PCT

    # Fail case: Explicit Euler without IPC barrier -> SAFE_HOLD
    fail_resp = client.post(
        "/v1/contact/simulate",
        json={
            "input_sha256": golden_sha,
            "stiffness": 60.0,
            "dt": 0.05,
            "steps": 30,
            "use_ipc_barrier": False,
            "damping": 0.15,
        },
    )
    assert fail_resp.status_code == 200
    fail_body = fail_resp.json()
    assert fail_body["gate_status"] == "SAFE_HOLD"
    assert (
        fail_body["metrics"]["max_penetration_mm"] > 0.0
        or fail_body["metrics"]["energy_drift_pct"] > ENERGY_DRIFT_MAX_PCT
    )

    # WebSocket 60 Hz stream strictly conforms to ws-render-telemetry.schema.json
    stream_ticket = client.post("/v1/contact/stream-ticket").json()["ticket"]
    with client.websocket_connect(f"/v1/contact/stream?ticket={stream_ticket}") as ws:
        frame_pass = ws.receive_json()
        jsonschema.validate(instance=frame_pass, schema=ws_schema)
        assert frame_pass["solver_mode"] == "ipc_implicit"
        assert frame_pass["gate_status"] == "PASS"
        assert frame_pass["max_penetration_mm"] == 0.0

        ws.send_text(json.dumps({"use_ipc_barrier": False, "stiffness": 120.0, "dt": 0.12}))
        saw_safe_hold = False
        for _ in range(12):
            frame = ws.receive_json()
            jsonschema.validate(instance=frame, schema=ws_schema)
            if frame["solver_mode"] == "explicit_euler" and frame["gate_status"] == "SAFE_HOLD":
                saw_safe_hold = True
                break
        assert saw_safe_hold is True


# ---------------------------------------------------------------------------
# Invariant 4: Lumen Shader — 60 FPS Frame Budget & Unbiased Flux Conservation
# ---------------------------------------------------------------------------
def test_invariant_4_shader_pass_fail_and_sse_stream(
    client: TestClient,
    bundle_schema: dict[str, Any],
) -> None:
    golden_sha = _load_json(FIXTURES_DIR / "shader.json")["input_sha256"]

    # Pass case: importance sampling at 64 spp
    pass_resp = client.post(
        "/v1/shader/evaluate",
        json={
            "input_sha256": golden_sha,
            "spp": 64,
            "importance_sampling": True,
            "light_azimuth_deg": 45.0,
            "light_elevation_deg": 35.0,
            "exposure": 0.0,
            "max_bounces": 4,
        },
    )
    assert pass_resp.status_code == 200
    body = pass_resp.json()
    assert body["gate_status"] == "PASS"
    assert body["metrics"]["frame_time_ms"] <= FRAME_TIME_BUDGET_MS
    assert body["metrics"]["flux_error_pct"] <= FLUX_ERROR_MAX_PCT

    # Fail case 1: importance_sampling=False -> high flux error -> non-PASS
    fail_uniform = client.post(
        "/v1/shader/evaluate",
        json={
            "input_sha256": golden_sha,
            "spp": 64,
            "importance_sampling": False,
        },
    )
    assert fail_uniform.status_code == 200
    assert fail_uniform.json()["gate_status"] in {"CALIBRATION_REQUIRED", "GATED_BLOCKED"}

    # Fail case 2: excessive spp + max_bounces -> exceeds 16.6 ms budget -> GATED_BLOCKED
    fail_budget = client.post(
        "/v1/shader/evaluate",
        json={
            "input_sha256": golden_sha,
            "spp": 512,
            "importance_sampling": True,
            "max_bounces": 16,
        },
    )
    assert fail_budget.status_code == 200
    assert fail_budget.json()["gate_status"] == "GATED_BLOCKED"
    assert fail_budget.json()["metrics"]["frame_time_ms"] > FRAME_TIME_BUDGET_MS

    # SSE /v1/shader/relight emits progress passes + final complete bundle
    with client.stream(
        "POST",
        "/v1/shader/relight",
        json={"input_sha256": golden_sha, "spp": 64, "importance_sampling": True},
    ) as stream_resp:
        assert stream_resp.status_code == 200
        assert "text/event-stream" in stream_resp.headers["content-type"]
        raw = "".join(stream_resp.iter_text())

    events: list[tuple[str, dict[str, Any]]] = []
    for block in raw.strip().split("\n\n"):
        event_name = ""
        data_line = ""
        for line in block.splitlines():
            if line.startswith("event: "):
                event_name = line.removeprefix("event: ").strip()
            elif line.startswith("data: "):
                data_line = line.removeprefix("data: ").strip()
        if event_name and data_line:
            events.append((event_name, json.loads(data_line)))

    progress_events = [payload for name, payload in events if name == "progress"]
    complete_events = [payload for name, payload in events if name == "complete"]
    assert len(progress_events) == 4
    assert len(complete_events) == 1
    complete = complete_events[0]
    assert complete["gate_status"] == "PASS"
    jsonschema.validate(instance=complete["evidence_bundle"], schema=bundle_schema)


# ---------------------------------------------------------------------------
# Invariant 5: Lumen Motion — Foot-Skate <= 15 mm/s & Zero Joint Violations
# ---------------------------------------------------------------------------
def test_invariant_5_motion_pass_and_fail_gates(client: TestClient) -> None:
    golden_sha = _load_json(FIXTURES_DIR / "motion.json")["input_sha256"]

    pass_resp = client.post(
        "/v1/motion/retarget",
        json={
            "input_sha256": golden_sha,
            "target_scale": 1.32,
            "floor_lock": True,
            "memory_weight": 0.92,
            "joint_limit_clamp": True,
        },
    )
    assert pass_resp.status_code == 200
    body = pass_resp.json()
    assert body["gate_status"] == "PASS"
    assert body["metrics"]["foot_skate_mm_s"] <= FOOT_SKATE_MAX_MM_S
    assert body["metrics"]["joint_violations"] == 0
    assert body["metrics"]["floor_penetration_mm"] == 0.0

    # Fail case 1: floor_lock=False -> foot penetrates floor & skates > 15 mm/s
    fail_floor = client.post(
        "/v1/motion/retarget",
        json={
            "input_sha256": golden_sha,
            "target_scale": 1.32,
            "floor_lock": False,
            "joint_limit_clamp": True,
        },
    )
    assert fail_floor.status_code == 200
    assert fail_floor.json()["gate_status"] == "SAFE_HOLD"
    assert fail_floor.json()["metrics"]["foot_skate_mm_s"] > FOOT_SKATE_MAX_MM_S

    # Fail case 2: joint_limit_clamp=False -> joint violations > 0
    fail_joints = client.post(
        "/v1/motion/retarget",
        json={
            "input_sha256": golden_sha,
            "target_scale": 1.32,
            "floor_lock": True,
            "joint_limit_clamp": False,
        },
    )
    assert fail_joints.status_code == 200
    assert fail_joints.json()["gate_status"] == "SAFE_HOLD"
    assert fail_joints.json()["metrics"]["joint_violations"] > 0


# ---------------------------------------------------------------------------
# Invariant 6: Lumen Twin & UI — ΔE2000 <= 2.0, Offline Determinism & CSS Layers
# ---------------------------------------------------------------------------
def test_invariant_6_twin_perceptual_determinism_and_css_layers(
    client: TestClient,
    bundle_schema: dict[str, Any],
) -> None:
    golden_sha = _load_json(FIXTURES_DIR / "twin.json")["input_sha256"]
    peer_sha = _load_json(FIXTURES_DIR / "twin.json")["sightline_interop"]["peer_bundle_sha256"]

    payload = {
        "input_sha256": golden_sha,
        "foveated_rendering": True,
        "domain_randomization": True,
        "color_profile": "ACEScg",
        "usd_layer_override": "OpenPBR_Ceramic",
        "sightline_bundle_sha256": peer_sha,
    }
    first = client.post("/v1/twin/verify", json=payload)
    second = client.post("/v1/twin/verify", json=payload)
    assert first.status_code == 200
    assert second.status_code == 200

    body1 = first.json()
    body2 = second.json()
    assert body1["gate_status"] == "PASS"
    assert body1["metrics"]["delta_e2000"] <= DELTA_E2000_MAX
    assert body1["metrics"]["sightline_interop_verified"] is True
    assert body1["evidence_bundle"]["bundle_sha256"] == body2["evidence_bundle"]["bundle_sha256"]
    jsonschema.validate(instance=body1["evidence_bundle"], schema=bundle_schema)

    # Fail case: uncalibrated sRGB without domain randomization -> ΔE2000 > 2.0 -> CALIBRATION_REQUIRED
    fail_resp = client.post(
        "/v1/twin/verify",
        json={
            "input_sha256": golden_sha,
            "foveated_rendering": False,
            "domain_randomization": False,
            "color_profile": "sRGB",
        },
    )
    assert fail_resp.status_code == 200
    assert fail_resp.json()["gate_status"] == "CALIBRATION_REQUIRED"
    assert fail_resp.json()["metrics"]["delta_e2000"] > DELTA_E2000_MAX

    # Synthetic valid & invalid CSS cascade layer isolation audit
    valid_ok, valid_reasons = audit_css_layers(
        css_sources={
            "tokens.css": "@layer sd.tokens, sd.components, sd.boards;\n@layer sd.tokens { :root { --sd-bg: #f6f4ef; } }",
            "components.css": "@layer sd.components { .sd-card { background: var(--sd-bg); } }",
            "app.css": "@layer sd.boards { .studio { color: var(--sd-ink); } }",
        }
    )
    assert valid_ok is True, valid_reasons

    bad_ok, bad_reasons = audit_css_layers(
        css_sources={
            "tokens.css": "@layer sd.tokens, sd.components, sd.boards;\n@layer sd.tokens { :root { --sd-bg: #f6f4ef; } }",
            "components.css": "@layer sd.components { .sd-card { background: #ffffff; } }",
        }
    )
    assert bad_ok is False
    assert any("Hardcoded hex color" in r for r in bad_reasons)

    # Unconditionally audit real apps/web/src/styles
    web_styles_dir = REPO_ROOT / "apps" / "web" / "src" / "styles"
    assert web_styles_dir.exists(), f"Expected frontend styles directory at {web_styles_dir}"
    assert list(web_styles_dir.rglob("*.css")), f"Expected CSS files in {web_styles_dir}"
    real_ok, real_reasons = audit_css_layers(styles_dir=web_styles_dir)
    assert real_ok is True, real_reasons
