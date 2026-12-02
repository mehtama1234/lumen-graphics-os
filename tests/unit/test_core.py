"""Unit tests for packages/core (models, crypto, C2PA, and invariant evaluators)."""

from __future__ import annotations

from pathlib import Path

import pytest
from pydantic import ValidationError

from packages.core.c2pa import sign_c2pa_manifest, verify_c2pa_manifest
from packages.core.crypto import (
    build_evidence_bundle,
    canonical_json,
    compute_bundle_sha256,
    compute_params_hash,
    is_valid_sha256,
    sha256_text,
    verify_evidence_bundle,
)
from packages.core.invariants import (
    audit_css_layers,
    evaluate_invariant_1,
    evaluate_invariant_2,
    evaluate_invariant_3,
    evaluate_invariant_4,
    evaluate_invariant_5,
    evaluate_invariant_6,
    merge_gate_status,
)
from packages.core.models import AssetCreateRequest


def test_canonical_json_and_sha256_determinism() -> None:
    a = {"b": 2, "a": 1, "nested": {"z": True, "m": 0}}
    b = {"nested": {"m": 0, "z": True}, "a": 1, "b": 2}
    assert canonical_json(a) == canonical_json(b)
    assert compute_params_hash(a) == compute_params_hash(b)
    assert is_valid_sha256(compute_params_hash(a))
    assert not is_valid_sha256("ABCDEF" * 10 + "abcd")
    assert not is_valid_sha256("short")


def test_evidence_bundle_build_and_verify() -> None:
    input_sha = sha256_text("unit-test-surface")
    params_hash = compute_params_hash({"views": 2})
    bundle = build_evidence_bundle(
        {
            "run_id": f"run-surface-{params_hash[:8]}",
            "product": "surface",
            "input_sha256": input_sha,
            "fundamental_limit": "information",
            "model_id": "lumen-mock-surface-v1",
            "params_hash": params_hash,
            "c2pa_verified": True,
            "gate_status": "PASS",
            "siggraph_trace": {
                "pillar": "geometry-and-surface-truth",
                "subtheme": "Area-Locked Laplacian",
                "lab_receipt": "lab01_geometry_and_surface_truth.py",
                "source_sha256": sha256_text("survey"),
            },
            "openusd_uri": "usd://lumen/test/surface.usda",
            "metrics": {"area_ratio": 1.0},
        }
    )
    ok, errors = verify_evidence_bundle(bundle)
    assert ok, errors
    assert bundle.bundle_sha256 == compute_bundle_sha256(bundle.model_dump(mode="json", exclude_none=True))


def test_c2pa_sign_verify_and_invalid_input() -> None:
    asset_sha = sha256_text("mesh-bytes")
    manifest = sign_c2pa_manifest(asset_sha, metadata={"kind": "mesh"})
    ok, errors = verify_c2pa_manifest(manifest, expected_asset_sha256=asset_sha)
    assert ok, errors

    wrong_secret_ok, _ = verify_c2pa_manifest(manifest, secret="different-secret")
    assert wrong_secret_ok is False

    with pytest.raises(ValueError, match="valid 64-hex"):
        sign_c2pa_manifest("bad-hash")


def test_invariant_evaluators_and_severity_merge() -> None:
    ev2_pass = evaluate_invariant_2(0, 0.8)
    ev2_fail = evaluate_invariant_2(3, 1.2)
    assert ev2_pass.passed is True
    assert ev2_fail.gate_status == "GATED_BLOCKED"

    ev3_fail = evaluate_invariant_3(0.5, 12.0)
    assert ev3_fail.gate_status == "SAFE_HOLD"

    ev4_cal = evaluate_invariant_4(10.0, 5.0)
    ev4_blk = evaluate_invariant_4(24.0, 0.5)
    assert ev4_cal.gate_status == "CALIBRATION_REQUIRED"
    assert ev4_blk.gate_status == "GATED_BLOCKED"

    ev5_fail = evaluate_invariant_5(22.0, 2)
    assert ev5_fail.gate_status == "SAFE_HOLD"

    ev6_fail = evaluate_invariant_6(3.1)
    assert ev6_fail.gate_status == "CALIBRATION_REQUIRED"

    assert merge_gate_status([ev2_pass, ev6_fail]) == "CALIBRATION_REQUIRED"
    assert merge_gate_status([ev6_fail, ev2_fail]) == "GATED_BLOCKED"
    assert merge_gate_status([ev2_fail, ev3_fail]) == "SAFE_HOLD"
    assert merge_gate_status([ev2_fail, ev5_fail]) == "SAFE_HOLD"


@pytest.mark.parametrize(
    "bad_uri",
    [
        "usd://",
        "usd://   ",
        "usd://\t",
        "usd://scene with spaces.usda",
    ],
)
def test_invariant_1_and_asset_request_reject_invalid_openusd_uri(bad_uri: str) -> None:
    input_sha = sha256_text(f"invalid-openusd-{bad_uri!r}")
    params_hash = compute_params_hash({"views": 2})
    raw_bundle: dict[str, object] = {
        "schema_version": "1.0.0",
        "run_id": f"run-surface-{params_hash[:8]}",
        "product": "surface",
        "input_sha256": input_sha,
        "fundamental_limit": "information",
        "model_id": "lumen-mock-surface-v1",
        "params_hash": params_hash,
        "c2pa_verified": True,
        "gate_status": "PASS",
        "review_status": "draft_awaiting_meaning_review",
        "claims_allowed": False,
        "siggraph_trace": {
            "pillar": "geometry-and-surface-truth",
            "subtheme": "Area-Locked Laplacian",
            "lab_receipt": "lab01_geometry_and_surface_truth.py",
            "source_sha256": sha256_text("survey"),
        },
        "openusd_uri": bad_uri,
        "metrics": {"area_ratio": 1.0},
    }
    raw_bundle["bundle_sha256"] = compute_bundle_sha256(raw_bundle)

    ev1 = evaluate_invariant_1(raw_bundle)
    assert ev1.passed is False
    assert ev1.gate_status == "GATED_BLOCKED"
    assert any("openusd_uri" in reason for reason in ev1.reasons)

    with pytest.raises(ValidationError):
        AssetCreateRequest(name="bad-uri-asset", kind="scene", openusd_uri=bad_uri)


def test_c2pa_verify_rejects_mutated_manifest_id() -> None:
    asset_sha = sha256_text("tamper-manifest-id-test")
    manifest = sign_c2pa_manifest(asset_sha, metadata={"kind": "mesh"})
    tampered = manifest.model_dump(mode="json")
    tampered["manifest_id"] = "c2pa-deadbeef0000"

    ok, errors = verify_c2pa_manifest(tampered, expected_asset_sha256=asset_sha)
    assert ok is False
    assert any("manifest_id" in err for err in errors)


def test_audit_css_layers_preserves_nested_paths_and_top_level_tokens_exemption(
    tmp_path: Path,
) -> None:
    sub_a = tmp_path / "base"
    sub_b = tmp_path / "boards"
    sub_a.mkdir()
    sub_b.mkdir()
    (tmp_path / "tokens.css").write_text(
        "@layer sd.tokens, sd.components, sd.boards;\n@layer sd.tokens { :root { --sd-bg: #f6f4ef; } }",
        encoding="utf-8",
    )
    (sub_a / "panel.css").write_text(
        "@layer sd.components { .panel { color: #ff0000; } }",
        encoding="utf-8",
    )
    (sub_b / "panel.css").write_text(
        "@layer sd.boards { .board { background: var(--sd-bg); } }",
        encoding="utf-8",
    )

    ok, reasons = audit_css_layers(styles_dir=tmp_path)
    assert ok is False
    assert any("base/panel.css" in reason for reason in reasons)
    assert not any("tokens.css" in reason for reason in reasons)


def test_audit_css_layers_rejects_nested_tokens_css_with_hex_colors(tmp_path: Path) -> None:
    sub = tmp_path / "sub"
    sub.mkdir()
    (tmp_path / "tokens.css").write_text(
        "@layer sd.tokens, sd.components, sd.boards;\n@layer sd.tokens { :root { --sd-bg: #f6f4ef; } }",
        encoding="utf-8",
    )
    (tmp_path / "components.css").write_text(
        "@layer sd.components { .panel { background: var(--sd-bg); } }",
        encoding="utf-8",
    )
    (sub / "tokens.css").write_text(
        "@layer sd.boards { .nested { color: #123456; } }",
        encoding="utf-8",
    )

    ok, reasons = audit_css_layers(styles_dir=tmp_path)
    assert ok is False
    assert any("sub/tokens.css" in reason for reason in reasons)

    ok_mem, reasons_mem = audit_css_layers(
        css_sources={
            "tokens.css": "@layer sd.tokens, sd.components, sd.boards;\n@layer sd.tokens { :root { --sd-bg: #f6f4ef; } }",
            "components.css": "@layer sd.components { .panel { background: var(--sd-bg); } }",
            "sub/tokens.css": "@layer sd.boards { .nested { color: #abcdef; } }",
        }
    )
    assert ok_mem is False
    assert any("sub/tokens.css" in reason for reason in reasons_mem)
