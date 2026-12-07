"""Pydantic v2 domain models for Lumen Graphics OS."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field

SHA256_PATTERN = r"^[a-f0-9]{64}$"
SHA256Str = Annotated[str, Field(pattern=SHA256_PATTERN)]

ProductName = Literal["surface", "contact", "shader", "motion", "twin"]
AssetKind = Literal["mesh", "material", "scene", "motion", "twin", "raw"]
AssetSourceType = Literal["public", "company", "reading", "illustrative"]
FundamentalLimit = Literal[
    "information",
    "waiting_or_movement",
    "feedback_or_delay",
    "sample_support",
    "boundary_constraint",
    "incentive_or_proxy_gap",
]
FUNDAMENTAL_LIMITS: frozenset[str] = frozenset(
    {
        "information",
        "waiting_or_movement",
        "feedback_or_delay",
        "sample_support",
        "boundary_constraint",
        "incentive_or_proxy_gap",
    }
)
GateStatus = Literal["PASS", "GATED_BLOCKED", "CALIBRATION_REQUIRED", "SAFE_HOLD"]
ReviewStatus = Literal["draft_awaiting_meaning_review", "approved", "rejected"]
ColorProfile = Literal["sRGB", "DisplayP3", "ACEScg", "Rec2020"]
SolverMode = Literal["ipc_implicit", "explicit_euler"]


class SiggraphTrace(BaseModel):
    """Pinned SIGGRAPH 2026 provenance reference embedded inside an EvidenceBundle."""

    model_config = ConfigDict(extra="allow")

    pillar: str = Field(min_length=2)
    subtheme: str = Field(min_length=2)
    lab_receipt: str = Field(min_length=2)
    source_sha256: SHA256Str


class C2PAManifest(BaseModel):
    """Deterministic offline HMAC-SHA256 C2PA manifest for content-addressed graphics assets."""

    model_config = ConfigDict(extra="allow")

    manifest_id: str = Field(min_length=4)
    asset_sha256: SHA256Str
    claim_generator: str = Field(min_length=2)
    issuer: str = Field(min_length=2)
    actions: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
    payload_digest: SHA256Str
    signature_hmac_sha256: SHA256Str
    verified: bool


class SightlineInterop(BaseModel):
    """Cross-platform Evidence Bundle interoperability metadata with sightline-vision-os."""

    model_config = ConfigDict(extra="allow")

    peer_platform: str = "sightline-vision-os"
    peer_schema_version: str = "1.0.0"
    peer_bundle_sha256: SHA256Str
    compatible_envelope: bool = True


class EvidenceBundle(BaseModel):
    """Canonical Evidence Bundle (100% schema/hash compatible with sightline-vision-os v1.0.0)."""

    model_config = ConfigDict(extra="allow")

    schema_version: Literal["1.0.0"] = "1.0.0"
    run_id: str = Field(min_length=4)
    product: ProductName
    input_sha256: SHA256Str
    bundle_sha256: SHA256Str
    fundamental_limit: FundamentalLimit
    model_id: str = Field(min_length=2)
    params_hash: SHA256Str
    c2pa_verified: bool
    gate_status: GateStatus
    review_status: ReviewStatus = "draft_awaiting_meaning_review"
    claims_allowed: bool = False
    siggraph_trace: SiggraphTrace
    metrics: dict[str, Any] | None = None
    openusd_uri: str | None = Field(default=None, pattern=r"^usd://\S+$")
    c2pa_manifest: C2PAManifest | None = None
    sightline_interop: SightlineInterop | None = None


class GateEvaluation(BaseModel):
    """Result of evaluating a single Non-Negotiable Graphics OS Invariant."""

    invariant_id: int = Field(ge=1, le=6)
    name: str
    passed: bool
    gate_status: GateStatus
    reasons: list[str] = Field(default_factory=list)
    details: dict[str, Any] = Field(default_factory=dict)


class AssetCreateRequest(BaseModel):
    """Request payload for POST /v1/assets."""

    name: str = Field(min_length=1, max_length=240)
    kind: AssetKind
    content_base64: str | None = Field(default=None, max_length=26_666_668)
    payload_text: str | None = Field(default=None, max_length=20_000_000)
    openusd_uri: str | None = Field(default=None, pattern=r"^usd://\S+$")
    declared_source_type: AssetSourceType | None = None


class AssetRecord(BaseModel):
    """Content-addressed pinned graphics asset with offline C2PA manifest."""

    asset_id: str
    name: str
    kind: AssetKind
    payload_sha256: SHA256Str
    openusd_uri: str = Field(pattern=r"^usd://\S+$")
    storage_uri: str | None = None
    c2pa_manifest: C2PAManifest


class HealthResponse(BaseModel):
    """Response payload for GET /v1/health."""

    status: Literal["ok"] = "ok"
    worker_mode: Literal["mock", "gpu"]
    version: str


class WhyLadder(BaseModel):
    """5-Rung Why-Ladder grounded in SIGGRAPH 2026 first principles."""

    what_changed: str
    why_it_helps: str
    why_that_matters: str
    fundamental_limit: FundamentalLimit
    simple_picture: str
    disproof_test: str


class ResearchPillar(BaseModel):
    """Pinned SIGGRAPH 2026 upstream pillar receipt."""

    pillar: str
    lab_id: str
    fundamental_limit: FundamentalLimit
    survey_path: str
    survey_sha256: SHA256Str
    lab_path: str
    lab_sha256: SHA256Str
    mml_path: str
    mml_sha256: SHA256Str
    subtheme: str
    key_papers: list[str] = Field(default_factory=list)


class ResearchTraceResponse(BaseModel):
    """Response payload for GET /v1/research/trace/{product}."""

    product: ProductName
    binding_fundamental_limit: FundamentalLimit
    pillars: list[ResearchPillar]
    why_ladder: WhyLadder
    everyday_words: list[str]
    review_status: ReviewStatus = "draft_awaiting_meaning_review"
    claims_allowed: bool = False


class SurfaceRequest(BaseModel):
    """Request payload for POST /v1/surface/reconstruct."""

    input_sha256: SHA256Str
    views: int = Field(default=2, ge=1, le=64)
    smoothing_iterations: int = Field(default=24, ge=1, le=64)
    area_lock: bool = True
    albedo_gain: float = Field(default=1.0, ge=0.1, le=3.0)


class ContactRequest(BaseModel):
    """Request payload for POST /v1/contact/simulate."""

    input_sha256: SHA256Str
    stiffness: float = Field(default=60.0, ge=1.0, le=500.0)
    dt: float = Field(default=0.05, gt=0.0, le=0.5)
    steps: int = Field(default=30, ge=5, le=240)
    use_ipc_barrier: bool = True
    damping: float = Field(default=0.15, ge=0.0, le=2.0)


class ShaderRequest(BaseModel):
    """Request payload for POST /v1/shader/relight and POST /v1/shader/evaluate."""

    input_sha256: SHA256Str
    spp: int = Field(default=64, ge=4, le=512)
    importance_sampling: bool = True
    light_azimuth_deg: float = Field(default=45.0, ge=0.0, le=360.0)
    light_elevation_deg: float = Field(default=35.0, ge=0.0, le=90.0)
    exposure: float = Field(default=0.0, ge=-4.0, le=4.0)
    max_bounces: int = Field(default=4, ge=1, le=16)


class MotionRequest(BaseModel):
    """Request payload for POST /v1/motion/retarget."""

    input_sha256: SHA256Str
    target_scale: float = Field(default=1.32, ge=0.5, le=2.0)
    floor_lock: bool = True
    memory_weight: float = Field(default=0.92, ge=0.0, le=1.0)
    joint_limit_clamp: bool = True


class TwinRequest(BaseModel):
    """Request payload for POST /v1/twin/verify."""

    input_sha256: SHA256Str
    foveated_rendering: bool = True
    domain_randomization: bool = True
    color_profile: ColorProfile = "ACEScg"
    usd_layer_override: str = Field(default="OpenPBR_Ceramic", min_length=1)
    sightline_bundle_sha256: SHA256Str | None = None


class SightlineGraphicsChainRequest(BaseModel):
    """Signed Sightline Spatial envelope and deterministic Lumen parameters."""

    sightline_bundle: dict[str, Any]
    views: int = Field(default=24, ge=2, le=64)
    shader_spp: int = Field(default=64, ge=4, le=512)


class ProductResponse(BaseModel):
    """Unified product pipeline response carrying metrics, gate scorecard, cache status, and EvidenceBundle."""

    product: ProductName
    metrics: dict[str, Any]
    gate_status: GateStatus
    gate_evaluations: list[GateEvaluation]
    cache_hit: bool
    evidence_bundle: EvidenceBundle


class ContactTelemetryFrame(BaseModel):
    """60 Hz WebSocket telemetry frame conforming strictly to ws-render-telemetry.schema.json."""

    model_config = ConfigDict(extra="forbid")

    seq: int = Field(ge=0)
    timestamp_ms: float = Field(ge=0.0)
    tick_hz: float = Field(ge=1.0, le=240.0)
    max_penetration_mm: float = Field(ge=0.0)
    energy_drift_pct: float = Field(ge=0.0)
    contact_gap_mm: float
    displacement: float
    solver_mode: SolverMode
    gate_status: GateStatus


class ContactControlMessage(BaseModel):
    """Inbound WebSocket control message conforming strictly to ws-render-telemetry.schema.json#/$defs/ControlMessage."""

    model_config = ConfigDict(extra="forbid")

    use_ipc_barrier: bool | None = None
    stiffness: float | None = Field(default=None, ge=1.0, le=500.0)
    dt: float | None = Field(default=None, gt=0.0, le=0.5)
    reset: bool | None = None
