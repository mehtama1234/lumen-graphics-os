"""ADR-005 tests: 3-Tier Adaptive CSG Surgeon, Skill Bank, AST Sandbox, Anti-Degradation Guard & OIDC."""

from __future__ import annotations

import ast
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from pydantic import ValidationError

from apps.api.auth import OidcTenantVerifier
from apps.api.main import create_app
from packages.core.crypto import (
    verify_canonical_evidence_bundle,
    verify_evidence_bundle,
)
from packages.core.invariants import evaluate_invariant_1
from packages.products.surface.adaptive_csg_surgeon import (
    AdaptiveCsgRequest,
    AdaptiveCsgSkillBank,
    AdaptiveCsgSurgeon,
    _synthesize_safe_repair_script,
    audit_repair_script_ast,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
SAMPLE_SHA = "a" * 64

BANNED_COPY_RE = re.compile(
    r"\b(?:revolutionary|paradigm[- ]shift|state[- ]of[- ]the[- ]art|holistic|"
    r"unlocks?|seamless(?:ly)?|game[- ]changer|synerg(?:y|ies)|cutting[- ]edge|"
    r"next[- ]gen|more robust|more efficient|works better|better performance|"
    r"higher accuracy|more scalable)\b",
    re.IGNORECASE,
)


class _FakeJwkClient:
    def __init__(self, key: Any) -> None:
        self.key = key

    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        del token
        return SimpleNamespace(key=self.key)


def _mint_oidc_token(private_key: Any, *, subject: str, tenant_id: str, scope: str) -> str:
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
        headers={"kid": "adr005-test-key"},
    )


def _assert_canonical_bundle(bundle: dict[str, Any]) -> None:
    ok, reasons = verify_evidence_bundle(bundle)
    assert ok, f"verify_evidence_bundle failed: {reasons}"
    canon_ok, canon_reasons = verify_canonical_evidence_bundle(bundle)
    assert canon_ok, f"verify_canonical_evidence_bundle failed: {canon_reasons}"
    inv1 = evaluate_invariant_1(bundle)
    assert inv1.passed, f"Invariant 1 failed: {inv1.reasons}"
    assert bundle["review_status"] == "draft_awaiting_meaning_review"
    assert bundle["claims_allowed"] is False


def test_tier1_fast_compiled_surface_zero_agent_compute() -> None:
    surgeon = AdaptiveCsgSurgeon(AdaptiveCsgSkillBank())
    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature=None,
            non_manifold_edges=0,
            brdf_energy_max=0.88,
            baseline_error_mm=0.22,
        )
    )
    assert resp.routing_tier == "FAST_COMPILED_SURFACE"
    assert resp.latency_ms == pytest.approx(12.0)
    assert resp.agent_compute_ms == pytest.approx(0.0)
    assert resp.gate_status == "PASS"
    assert resp.anti_degradation_triggered is False
    assert resp.baseline_preserved is False
    assert resp.promoted_to_skill_bank is False
    _assert_canonical_bundle(resp.evidence_bundle.model_dump(mode="json", exclude_none=True))


@pytest.mark.parametrize(
    ("signature", "expected_operator"),
    [
        ("non_manifold_seam", "DiscreteLaplacian + SeamWeld"),
        ("reflective_albedo_blowup", "OpenPBRClamp + BRDFProject"),
        ("disconnected_hinge_mate", "ProceduraTypedMateSolver"),
        ("recosplat_pose_drift_handoff", "RetroSplatVoxelRefit"),
    ],
)
def test_tier2_distilled_skill_hits_all_four_seeded_skills(
    signature: str, expected_operator: str
) -> None:
    bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(bank)

    listed = bank.list_skills(tenant_id="local-demo")
    assert listed.seeded_count == 4
    by_sig = {skill.failure_signature: skill for skill in listed.skills}
    assert by_sig[signature].operator_chain == expected_operator
    assert AdaptiveCsgSkillBank.verify_skill_integrity(by_sig[signature]) is True

    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature=signature,
            non_manifold_edges=6,
            brdf_energy_max=1.18 if signature == "reflective_albedo_blowup" else 0.91,
            baseline_error_mm=1.40,
        )
    )
    assert resp.routing_tier == "DISTILLED_CSG_SKILL_HIT"
    assert resp.latency_ms == pytest.approx(35.0)
    assert resp.agent_compute_ms == pytest.approx(0.0)
    assert resp.gate_status == "PASS"
    assert resp.matched_skill_id == by_sig[signature].skill_id
    assert resp.matched_skill_sha256 == by_sig[signature].skill_sha256
    assert resp.metrics["final_non_manifold_edges"] == 0
    assert resp.metrics["final_brdf_energy_max"] <= 1.0
    assert resp.metrics["final_error_mm"] <= 1.40
    _assert_canonical_bundle(resp.evidence_bundle.model_dump(mode="json", exclude_none=True))


def test_tampered_skill_digest_refuses_tier2_execution() -> None:
    bank = AdaptiveCsgSkillBank()
    # Tamper with seeded skill digest directly
    bank._seeded["non_manifold_seam"] = bank._seeded["non_manifold_seam"].model_copy(
        update={"skill_sha256": "0" * 64}
    )
    assert bank.lookup("non_manifold_seam", tenant_id="local-demo") is None

    surgeon = AdaptiveCsgSurgeon(bank)
    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature="non_manifold_seam",
            non_manifold_edges=4,
            brdf_energy_max=0.90,
            baseline_error_mm=1.10,
            promote_on_pass=False,
        )
    )
    assert resp.routing_tier == "AGENTIC_CSG_SURGEON"
    assert resp.matched_skill_id is None


def test_tier3_novel_failure_verifies_promotes_then_hits_tier2() -> None:
    bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(bank)
    novel_sig = "recosplat_drift_novel_hinge_seam"

    first = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature=novel_sig,
            non_manifold_edges=5,
            brdf_energy_max=0.93,
            baseline_error_mm=1.60,
            candidate_non_manifold_edges=0,
            candidate_brdf_energy_max=0.91,
            candidate_error_mm=0.72,
            promote_on_pass=True,
        ),
        tenant_id="tenant-alpha",
    )
    assert first.routing_tier == "AGENTIC_CSG_SURGEON"
    assert first.agent_compute_ms > 0.0
    assert first.gate_status == "PASS"
    assert first.promoted_to_skill_bank is True
    assert first.promoted_skill_id is not None
    _assert_canonical_bundle(first.evidence_bundle.model_dump(mode="json", exclude_none=True))

    # Second identical failure for the same tenant hits Tier 2 distilled skill bank
    second = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature=novel_sig,
            non_manifold_edges=5,
            brdf_energy_max=0.93,
            baseline_error_mm=1.60,
        ),
        tenant_id="tenant-alpha",
    )
    assert second.routing_tier == "DISTILLED_CSG_SKILL_HIT"
    assert second.latency_ms == pytest.approx(35.0)
    assert second.agent_compute_ms == pytest.approx(0.0)
    assert second.matched_skill_id == first.promoted_skill_id
    assert second.gate_status == "PASS"


@pytest.mark.parametrize(
    ("cand_nm", "cand_brdf", "cand_err", "expected_reason_prefix"),
    [
        (0, 1.38, 0.45, "anti_degradation_invariant2_breach"),
        (3, 0.90, 0.45, "anti_degradation_invariant2_breach"),
        (0, 0.90, 1.95, "anti_degradation_error_regression"),
    ],
)
def test_anti_degradation_guard_blocks_and_preserves_baseline(
    cand_nm: int, cand_brdf: float, cand_err: float, expected_reason_prefix: str
) -> None:
    bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(bank)

    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature="novel_brdf_blowup_case",
            non_manifold_edges=0,
            brdf_energy_max=0.91,
            baseline_error_mm=0.80,
            candidate_non_manifold_edges=cand_nm,
            candidate_brdf_energy_max=cand_brdf,
            candidate_error_mm=cand_err,
            force_tier3_surgeon=True,
            promote_on_pass=True,
        )
    )
    assert resp.routing_tier == "AGENTIC_CSG_SURGEON"
    assert resp.gate_status == "GATED_BLOCKED"
    assert resp.anti_degradation_triggered is True
    assert resp.baseline_preserved is True
    assert resp.promoted_to_skill_bank is False
    assert resp.gate_reason.startswith(expected_reason_prefix)
    assert resp.metrics["final_non_manifold_edges"] == 0
    assert resp.metrics["final_brdf_energy_max"] == pytest.approx(0.91)
    assert resp.metrics["final_error_mm"] == pytest.approx(0.80)
    assert bank.lookup("novel_brdf_blowup_case", tenant_id="local-demo") is None
    _assert_canonical_bundle(resp.evidence_bundle.model_dump(mode="json", exclude_none=True))


@pytest.mark.parametrize(
    "malicious_script",
    [
        "import os\nos.system('id')\n",
        "from subprocess import run\nrun(['ls'])\n",
        "result = eval('1 + 1')\n",
        "exec('x = 1')\n",
        "fn = eval\nfn('1 + 1')\n",
        "x = mesh.__class__.__subclasses__()\n",
        "leak = __builtins__['open']\n",
    ],
)
def test_hardened_ast_sandbox_blocks_injection_and_name_aliasing(malicious_script: str) -> None:
    ast_ok, violations = audit_repair_script_ast(malicious_script)
    assert ast_ok is False
    assert len(violations) >= 1

    surgeon = AdaptiveCsgSurgeon(AdaptiveCsgSkillBank())
    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature="novel_ast_attack",
            non_manifold_edges=0,
            brdf_energy_max=0.90,
            baseline_error_mm=0.60,
            candidate_script=malicious_script,
            candidate_non_manifold_edges=0,
            candidate_brdf_energy_max=0.88,
            candidate_error_mm=0.30,
        )
    )
    assert resp.gate_status == "GATED_BLOCKED"
    assert resp.ast_safe is False
    assert resp.anti_degradation_triggered is True
    assert resp.baseline_preserved is True
    assert resp.promoted_to_skill_bank is False


@pytest.mark.parametrize(
    ("case_id", "script", "expected_violation_prefix"),
    [
        (
            "generator_gi_frame_escape",
            "g = (x for x in [1])\ng.gi_frame.f_builtins['eval']('1+1')",
            "forbidden_frame_attr:",
        ),
        (
            "async_cr_frame_escape",
            "async def f(): pass\nc = f()\nc.cr_frame.f_builtins['eval']('1+1')",
            "forbidden_frame_attr:",
        ),
        ("attr_chain_eval", "x.eval('1')", "forbidden_attr:eval"),
        ("attr_chain_exec", "x.exec('1')", "forbidden_attr:exec"),
        ("attr_chain_open", "x.open('/etc/passwd')", "forbidden_attr:open"),
        ("attr_chain_getattr", "x.getattr(x, 'eval')", "forbidden_attr:getattr"),
        ("attr_chain_compile", "x.compile('1', '', 'eval')", "forbidden_attr:compile"),
        ("bare_importlib", "importlib.import_module('os')", "forbidden_name:importlib"),
        (
            "unicode_nfkc_importlib",
            "\uff49\uff4d\uff50\uff4f\uff52\uff54\uff4c\uff49\uff42.import_module('os')",
            "forbidden_name:importlib",
        ),
        ("bare_os_system", "os.system('id')", "forbidden_name:os"),
        ("bare_sys_modules", "sys.modules['os'].system('id')", "forbidden_name:sys"),
        ("empty_script", "", "empty_script"),
        ("whitespace_only_script", "    \n\t  ", "empty_script"),
        ("comment_only_script", "# harmless comment only\n", "empty_script"),
        ("def_dunder_import", "def __import__(x):\n    return x", "forbidden_node:FunctionDef"),
        ("def_eval", "def eval(x):\n    return x", "forbidden_node:FunctionDef"),
    ],
)
def test_hardened_ast_sandbox_blocks_frame_attr_nfkc_empty_and_def_escapes(
    case_id: str, script: str, expected_violation_prefix: str
) -> None:
    ast_ok, violations = audit_repair_script_ast(script)
    assert ast_ok is False, f"{case_id} unexpectedly passed AST audit"
    assert any(v.startswith(expected_violation_prefix) for v in violations), (
        f"{case_id}: expected violation starting with {expected_violation_prefix!r}, got {violations}"
    )

    if len(script) >= 4:
        bank = AdaptiveCsgSkillBank()
        surgeon = AdaptiveCsgSurgeon(bank)
        resp = surgeon.evaluate(
            AdaptiveCsgRequest(
                input_sha256=SAMPLE_SHA,
                failure_signature=f"probe_{case_id}",
                non_manifold_edges=0,
                brdf_energy_max=0.90,
                baseline_error_mm=0.60,
                candidate_script=script,
                candidate_non_manifold_edges=0,
                candidate_brdf_energy_max=0.88,
                candidate_error_mm=0.30,
                promote_on_pass=True,
            )
        )
        assert resp.gate_status == "GATED_BLOCKED"
        assert resp.ast_safe is False
        assert resp.anti_degradation_triggered is True
        assert resp.baseline_preserved is True
        assert resp.promoted_to_skill_bank is False
        assert bank.lookup(f"probe_{case_id}", tenant_id="local-demo") is None


def test_failure_signature_injection_produces_safely_quoted_string_literal() -> None:
    payload = "foo')\ng = (x for x in [1]); g.gi_frame.f_builtins['eval']('1+1') #"
    synthesized = _synthesize_safe_repair_script(payload)

    tree = ast.parse(synthesized, mode="exec")
    assert len(tree.body) == 3
    assert all(isinstance(stmt, ast.Assign) for stmt in tree.body)
    assert not any(isinstance(node, (ast.GeneratorExp, ast.Attribute)) for node in ast.walk(tree))

    first_stmt = tree.body[0]
    assert isinstance(first_stmt, ast.Assign)
    first_call = first_stmt.value
    assert isinstance(first_call, ast.Call)
    sig_keywords = [kw for kw in first_call.keywords if kw.arg == "signature"]
    assert len(sig_keywords) == 1
    assert isinstance(sig_keywords[0].value, ast.Constant)
    assert sig_keywords[0].value.value == payload

    ast_ok, violations = audit_repair_script_ast(synthesized)
    assert ast_ok is True
    assert violations == []

    bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(bank)
    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature=payload,
            non_manifold_edges=2,
            brdf_energy_max=0.90,
            baseline_error_mm=1.00,
            candidate_script=None,
            candidate_non_manifold_edges=0,
            candidate_brdf_energy_max=0.88,
            candidate_error_mm=0.50,
            promote_on_pass=True,
        )
    )
    assert resp.gate_status == "PASS"
    assert resp.ast_safe is True
    stored = bank.lookup(payload, tenant_id="local-demo")
    assert stored is not None
    stored_tree = ast.parse(stored.repair_script, mode="exec")
    assert len(stored_tree.body) == 3
    assert not any(
        isinstance(node, (ast.GeneratorExp, ast.Attribute)) for node in ast.walk(stored_tree)
    )


def test_failure_signature_with_apostrophe_passes_with_safe_quoting() -> None:
    bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(bank)
    resp = surgeon.evaluate(
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            failure_signature="hinge's_seam",
            non_manifold_edges=2,
            brdf_energy_max=0.90,
            baseline_error_mm=1.10,
            candidate_script=None,
            candidate_non_manifold_edges=0,
            candidate_brdf_energy_max=0.88,
            candidate_error_mm=0.50,
            promote_on_pass=True,
        )
    )
    assert resp.routing_tier == "AGENTIC_CSG_SURGEON"
    assert resp.gate_status == "PASS"
    assert resp.ast_safe is True
    assert resp.ast_violations == []
    assert resp.promoted_to_skill_bank is True
    assert bank.lookup("hinge's_seam", tenant_id="local-demo") is not None


def test_skill_bank_thread_safety_under_concurrent_promotions_and_lookups() -> None:
    bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(bank)

    def _worker(idx: int) -> bool:
        tenant = f"tenant-{idx % 4}"
        sig = f"concurrent_seam_{idx}"
        resp = surgeon.evaluate(
            AdaptiveCsgRequest(
                input_sha256=SAMPLE_SHA,
                failure_signature=sig,
                non_manifold_edges=2,
                brdf_energy_max=0.90,
                baseline_error_mm=1.00,
                candidate_non_manifold_edges=0,
                candidate_brdf_energy_max=0.88,
                candidate_error_mm=0.50,
                promote_on_pass=True,
            ),
            tenant_id=tenant,
        )
        listed = bank.list_skills(tenant_id=tenant)
        found = bank.lookup(sig, tenant_id=tenant)
        return resp.gate_status == "PASS" and found is not None and listed.seeded_count == 4

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(_worker, range(32)))

    assert all(results)
    for bucket in range(4):
        listed = bank.list_skills(tenant_id=f"tenant-{bucket}")
        assert listed.promoted_count == 8
        assert listed.total_skills == 12


@pytest.mark.parametrize("bad_value", [float("nan"), float("inf"), float("-inf")])
def test_strict_allow_inf_nan_false_rejects_non_finite_floats(bad_value: float) -> None:
    with pytest.raises(ValidationError):
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            brdf_energy_max=bad_value,
        )
    with pytest.raises(ValidationError):
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            baseline_error_mm=bad_value,
        )
    with pytest.raises(ValidationError):
        AdaptiveCsgRequest(
            input_sha256=SAMPLE_SHA,
            candidate_error_mm=bad_value,
        )


def test_api_routes_local_demo_and_raw_nan_422() -> None:
    client = TestClient(create_app(worker_mode="mock"))

    bank_res = client.get("/v1/surface/skill-bank")
    assert bank_res.status_code == 200
    bank_body = bank_res.json()
    assert bank_body["seeded_count"] == 4
    assert bank_body["promoted_count"] == 0
    assert bank_body["total_skills"] == 4

    # GATED_BLOCKED still returns HTTP 200 so browser runtime guards remain clean
    blocked_res = client.post(
        "/v1/surface/adaptive-csg",
        json={
            "input_sha256": SAMPLE_SHA,
            "failure_signature": "brdf_energy_blowup_guard_test",
            "non_manifold_edges": 0,
            "brdf_energy_max": 0.90,
            "baseline_error_mm": 0.75,
            "candidate_non_manifold_edges": 0,
            "candidate_brdf_energy_max": 1.42,
            "candidate_error_mm": 0.70,
            "force_tier3_surgeon": True,
        },
    )
    assert blocked_res.status_code == 200
    blocked = blocked_res.json()
    assert blocked["gate_status"] == "GATED_BLOCKED"
    assert blocked["baseline_preserved"] is True
    assert blocked["anti_degradation_triggered"] is True
    _assert_canonical_bundle(blocked["evidence_bundle"])

    # Raw JSON NaN / Infinity rejected with 422
    nan_res = client.post(
        "/v1/surface/adaptive-csg",
        content='{"input_sha256":"' + SAMPLE_SHA + '","brdf_energy_max":NaN}',
        headers={"Content-Type": "application/json"},
    )
    assert nan_res.status_code == 422


def test_oidc_auth_and_tenant_skill_bank_isolation(monkeypatch: pytest.MonkeyPatch) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    verifier = OidcTenantVerifier(
        issuer="https://identity.example.test/issuer",
        audience="lumen-api",
        jwks_uri="https://identity.example.test/.well-known/jwks.json",
        jwks_client=_FakeJwkClient(private_key.public_key()),
    )
    monkeypatch.setenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "true")
    monkeypatch.setenv("LUMEN_ALLOWED_ORIGINS", "https://studio.example.test")
    monkeypatch.setenv("LUMEN_ASSET_TENANT_ID", "tenant-system")
    monkeypatch.setenv("LUMEN_INTEROP_TOKEN", "interop-secret-token-1234567890-abcdef1234")
    monkeypatch.setenv("LUMEN_EVIDENCE_READ_TOKEN", "evidence-secret-token-1234567890-abcdef1234")
    monkeypatch.setenv("LUMEN_ASSET_READ_TOKEN", "asset-read-secret-token-1234567890-abcdef1234")
    monkeypatch.setenv("LUMEN_ASSET_WRITE_TOKEN", "asset-write-secret-token-1234567890-abcdef1234")

    client = TestClient(create_app(worker_mode="mock", oidc_verifier=verifier))

    # 401 when unauthenticated in strict mode
    assert client.get("/v1/surface/skill-bank").status_code == 401
    assert (
        client.post(
            "/v1/surface/adaptive-csg",
            json={"input_sha256": SAMPLE_SHA},
        ).status_code
        == 401
    )

    # 403 when OIDC token lacks lumen:products:run
    wrong_scope_token = _mint_oidc_token(
        private_key,
        subject="user-a",
        tenant_id="tenant-a",
        scope="lumen:evidence:read",
    )
    assert (
        client.get(
            "/v1/surface/skill-bank",
            headers={"Authorization": f"Bearer {wrong_scope_token}"},
        ).status_code
        == 403
    )

    # Tenant A promotes a novel skill
    token_a = _mint_oidc_token(
        private_key,
        subject="user-a",
        tenant_id="tenant-a",
        scope="lumen:products:run",
    )
    token_b = _mint_oidc_token(
        private_key,
        subject="user-b",
        tenant_id="tenant-b",
        scope="lumen:products:run",
    )
    promote_res = client.post(
        "/v1/surface/adaptive-csg",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "input_sha256": SAMPLE_SHA,
            "failure_signature": "tenant_a_exclusive_seam",
            "non_manifold_edges": 3,
            "brdf_energy_max": 0.90,
            "baseline_error_mm": 1.20,
            "candidate_non_manifold_edges": 0,
            "candidate_brdf_energy_max": 0.89,
            "candidate_error_mm": 0.50,
            "promote_on_pass": True,
        },
    )
    assert promote_res.status_code == 200
    assert promote_res.json()["promoted_to_skill_bank"] is True

    bank_a = client.get(
        "/v1/surface/skill-bank",
        headers={"Authorization": f"Bearer {token_a}"},
    ).json()
    bank_b = client.get(
        "/v1/surface/skill-bank",
        headers={"Authorization": f"Bearer {token_b}"},
    ).json()
    assert bank_a["tenant_id"] == "tenant-a"
    assert bank_a["promoted_count"] == 1
    assert any(s["failure_signature"] == "tenant_a_exclusive_seam" for s in bank_a["skills"])

    assert bank_b["tenant_id"] == "tenant-b"
    assert bank_b["promoted_count"] == 0
    assert not any(s["failure_signature"] == "tenant_a_exclusive_seam" for s in bank_b["skills"])


def test_adr005_document_has_why_ladder_citations_and_zero_cliches() -> None:
    adr_path = REPO_ROOT / "specs" / "ADRs" / "ADR-005-adaptive-graphics-surgeon-and-csg-skill-bank.md"
    assert adr_path.is_file(), f"Missing {adr_path}"
    text = adr_path.read_text(encoding="utf-8")

    for rung in (
        "what_changed",
        "why_it_helps",
        "why_that_matters",
        "fundamental_limit",
        "simple_picture",
        "disproof_test",
    ):
        assert rung in text, f"ADR-005 missing Why-Ladder rung: {rung}"

    for arxiv_id in (
        "arXiv:2608.26238",
        "arXiv:2612.06105",
        "arXiv:2612.06322",
        "arXiv:2603.09968",
    ):
        assert arxiv_id in text, f"ADR-005 missing citation: {arxiv_id}"

    matches = BANNED_COPY_RE.findall(text)
    assert matches == [], f"ADR-005 contains banned clichés/circular words: {matches}"
