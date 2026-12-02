"""Non-compensatory evaluators for the 6 Non-Negotiable Graphics OS Invariants."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from packages.core.c2pa import verify_c2pa_manifest
from packages.core.crypto import verify_evidence_bundle
from packages.core.models import EvidenceBundle, GateEvaluation, GateStatus

# Explicit Non-Negotiable Invariant Thresholds
BRDF_ENERGY_MAX_LIMIT = 1.0
ENERGY_DRIFT_MAX_PCT = 1.0
FRAME_TIME_BUDGET_MS = 16.6
FLUX_ERROR_MAX_PCT = 2.0
FOOT_SKATE_MAX_MM_S = 15.0
DELTA_E2000_MAX = 2.0

_HEX_COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b")

_STATUS_SEVERITY: dict[GateStatus, int] = {
    "PASS": 0,
    "CALIBRATION_REQUIRED": 1,
    "GATED_BLOCKED": 2,
    "SAFE_HOLD": 3,
}


def merge_gate_status(evaluations: list[GateEvaluation]) -> GateStatus:
    """Return the most severe non-compensatory gate status across evaluations."""
    worst: GateStatus = "PASS"
    for ev in evaluations:
        if _STATUS_SEVERITY[ev.gate_status] > _STATUS_SEVERITY[worst]:
            worst = ev.gate_status
    return worst


def evaluate_invariant_1(bundle: EvidenceBundle | dict[str, Any]) -> GateEvaluation:
    """Invariant 1: Zero Unpinned Assets — canonical SHA-256 bundle, C2PA verification, and OpenUSD URI."""
    valid, reasons = verify_evidence_bundle(bundle)
    doc = (
        bundle.model_dump(mode="json", exclude_none=True)
        if isinstance(bundle, EvidenceBundle)
        else {k: v for k, v in bundle.items() if v is not None}
    )

    if doc.get("c2pa_verified") is not True:
        reasons.append("c2pa_verified must be True")

    c2pa_manifest = doc.get("c2pa_manifest")
    if c2pa_manifest is not None:
        c2pa_ok, c2pa_errors = verify_c2pa_manifest(
            c2pa_manifest,
            expected_asset_sha256=doc.get("input_sha256"),
        )
        if not c2pa_ok:
            reasons.extend(c2pa_errors)

    openusd_uri = doc.get("openusd_uri")
    if openusd_uri is not None and (
        not isinstance(openusd_uri, str)
        or re.fullmatch(r"usd://\S+", openusd_uri) is None
    ):
        reasons.append(f"Invalid openusd_uri: {openusd_uri!r} (must match ^usd://\\S+$)")

    passed = valid and len(reasons) == 0
    return GateEvaluation(
        invariant_id=1,
        name="Zero Unpinned Assets & Canonical Provenance Lock",
        passed=passed,
        gate_status="PASS" if passed else "GATED_BLOCKED",
        reasons=reasons,
        details={
            "input_sha256": doc.get("input_sha256"),
            "bundle_sha256": doc.get("bundle_sha256"),
            "c2pa_verified": doc.get("c2pa_verified"),
            "openusd_uri": openusd_uri,
        },
    )


def evaluate_invariant_2(non_manifold_edges: int, brdf_energy_max: float) -> GateEvaluation:
    """Invariant 2 (Lumen Surface): Zero non-manifold edges & BRDF energy conservation <= 1.0."""
    reasons: list[str] = []
    if non_manifold_edges != 0:
        reasons.append(f"non_manifold_edges={non_manifold_edges} violates watertight == 0 gate")
    if brdf_energy_max > BRDF_ENERGY_MAX_LIMIT:
        reasons.append(
            f"brdf_energy_max={brdf_energy_max:.4f} exceeds energy conservation limit {BRDF_ENERGY_MAX_LIMIT}"
        )

    passed = len(reasons) == 0
    return GateEvaluation(
        invariant_id=2,
        name="Watertight Surface & BRDF Energy Conservation",
        passed=passed,
        gate_status="PASS" if passed else "GATED_BLOCKED",
        reasons=reasons,
        details={
            "non_manifold_edges": non_manifold_edges,
            "brdf_energy_max": brdf_energy_max,
            "brdf_energy_max_limit": BRDF_ENERGY_MAX_LIMIT,
        },
    )


def evaluate_invariant_3(max_penetration_mm: float, energy_drift_pct: float) -> GateEvaluation:
    """Invariant 3 (Lumen Contact): Zero interpenetration & bounded energy drift <= 1.0%."""
    reasons: list[str] = []
    if max_penetration_mm > 0.0:
        reasons.append(
            f"max_penetration_mm={max_penetration_mm:.4f} violates zero interpenetration gate (== 0.0)"
        )
    if energy_drift_pct > ENERGY_DRIFT_MAX_PCT:
        reasons.append(
            f"energy_drift_pct={energy_drift_pct:.4f}% exceeds stability limit {ENERGY_DRIFT_MAX_PCT}%"
        )

    passed = len(reasons) == 0
    return GateEvaluation(
        invariant_id=3,
        name="Zero Interpenetration & Bounded Contact Energy Drift",
        passed=passed,
        gate_status="PASS" if passed else "SAFE_HOLD",
        reasons=reasons,
        details={
            "max_penetration_mm": max_penetration_mm,
            "energy_drift_pct": energy_drift_pct,
            "energy_drift_max_pct": ENERGY_DRIFT_MAX_PCT,
        },
    )


def evaluate_invariant_4(frame_time_ms: float, flux_error_pct: float) -> GateEvaluation:
    """Invariant 4 (Lumen Shader): Frame time <= 16.6 ms (60 FPS) & flux error <= 2.0%."""
    reasons: list[str] = []
    budget_exceeded = frame_time_ms > FRAME_TIME_BUDGET_MS
    flux_exceeded = flux_error_pct > FLUX_ERROR_MAX_PCT

    if budget_exceeded:
        reasons.append(
            f"frame_time_ms={frame_time_ms:.2f} exceeds 60 FPS budget {FRAME_TIME_BUDGET_MS} ms"
        )
    if flux_exceeded:
        reasons.append(
            f"flux_error_pct={flux_error_pct:.2f}% exceeds unbiased flux error limit {FLUX_ERROR_MAX_PCT}%"
        )

    passed = len(reasons) == 0
    if passed:
        status: GateStatus = "PASS"
    elif budget_exceeded:
        status = "GATED_BLOCKED"
    else:
        status = "CALIBRATION_REQUIRED"

    return GateEvaluation(
        invariant_id=4,
        name="60 FPS Frame Budget & Unbiased Energy Conservation",
        passed=passed,
        gate_status=status,
        reasons=reasons,
        details={
            "frame_time_ms": frame_time_ms,
            "frame_time_budget_ms": FRAME_TIME_BUDGET_MS,
            "flux_error_pct": flux_error_pct,
            "flux_error_max_pct": FLUX_ERROR_MAX_PCT,
        },
    )


def evaluate_invariant_5(foot_skate_mm_s: float, joint_violations: int) -> GateEvaluation:
    """Invariant 5 (Lumen Motion): Foot-skate <= 15.0 mm/s & zero joint-limit violations."""
    reasons: list[str] = []
    if foot_skate_mm_s > FOOT_SKATE_MAX_MM_S:
        reasons.append(
            f"foot_skate_mm_s={foot_skate_mm_s:.2f} exceeds floor-lock limit {FOOT_SKATE_MAX_MM_S} mm/s"
        )
    if joint_violations != 0:
        reasons.append(f"joint_violations={joint_violations} violates zero joint-limit violations gate")

    passed = len(reasons) == 0
    return GateEvaluation(
        invariant_id=5,
        name="Floor-Locked Foot-Skate & Zero Joint-Limit Violations",
        passed=passed,
        gate_status="PASS" if passed else "SAFE_HOLD",
        reasons=reasons,
        details={
            "foot_skate_mm_s": foot_skate_mm_s,
            "foot_skate_max_mm_s": FOOT_SKATE_MAX_MM_S,
            "joint_violations": joint_violations,
        },
    )


def audit_css_layers(
    styles_dir: Path | None = None,
    css_sources: dict[str, str] | None = None,
) -> tuple[bool, list[str]]:
    """Audit CSS cascade layer isolation (@layer sd.tokens, sd.components, sd.boards) and zero hardcoded hex colors outside tokens.css."""
    sources: dict[str, str] = {}
    if css_sources is not None:
        sources = dict(css_sources)
    elif styles_dir is not None and styles_dir.exists():
        for css_file in sorted(styles_dir.rglob("*.css")):
            sources[str(css_file.relative_to(styles_dir))] = css_file.read_text(encoding="utf-8")

    if not sources:
        return False, ["No CSS sources provided for cascade layer audit"]

    reasons: list[str] = []
    all_text = "\n".join(sources.values())

    if "@layer sd.tokens, sd.components, sd.boards;" not in all_text:
        reasons.append("Missing canonical layer order declaration '@layer sd.tokens, sd.components, sd.boards;'")

    if "@layer sd.components" not in all_text:
        reasons.append("Missing '@layer sd.components' cascade layer wrapper")

    for filename, content in sources.items():
        if Path(filename).as_posix() == "tokens.css":
            continue
        hex_matches = _HEX_COLOR_RE.findall(content)
        if hex_matches:
            reasons.append(
                f"Hardcoded hex color(s) found in {filename}: {', '.join(sorted(set(hex_matches)))}"
            )

    return len(reasons) == 0, reasons


def evaluate_invariant_6(
    delta_e2000: float,
    *,
    deterministic_offline: bool = True,
    css_layer_isolated: bool = True,
) -> GateEvaluation:
    """Invariant 6 (Lumen Twin & UI): Perceptual ΔE2000 <= 2.0, deterministic offline zero-GPU, and @layer sd.components isolation."""
    reasons: list[str] = []
    if delta_e2000 > DELTA_E2000_MAX:
        reasons.append(
            f"delta_e2000={delta_e2000:.3f} exceeds perceptual fidelity limit {DELTA_E2000_MAX}"
        )
    if not deterministic_offline:
        reasons.append("Deterministic offline Zero-GPU execution check failed")
    if not css_layer_isolated:
        reasons.append("Signal Desk UI @layer sd.components / zero-hex isolation check failed")

    passed = len(reasons) == 0
    return GateEvaluation(
        invariant_id=6,
        name="Perceptual Fidelity (ΔE2000 <= 2.0), Offline Determinism & UI Layer Isolation",
        passed=passed,
        gate_status="PASS" if passed else "CALIBRATION_REQUIRED",
        reasons=reasons,
        details={
            "delta_e2000": delta_e2000,
            "delta_e2000_max": DELTA_E2000_MAX,
            "deterministic_offline": deterministic_offline,
            "css_layer_isolated": css_layer_isolated,
        },
    )
