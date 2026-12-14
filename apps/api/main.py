"""FastAPI application entrypoint for Lumen Graphics OS (REST + SSE + 60 Hz WebSocket)."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import urlsplit

from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import ValidationError

from apps.api.auth import (
    IdentityAuthenticationError,
    OidcTenantVerifier,
    VerifiedPrincipal,
    create_oidc_verifier_from_env,
)
from apps.api.store import ContentAddressedAssetStore
from packages.core.crypto import (
    compute_params_hash,
    verify_canonical_evidence_bundle,
    verify_evidence_bundle,
)
from packages.core.invariants import evaluate_invariant_3
from packages.core.models import (
    AssetCreateRequest,
    AssetRecord,
    ContactControlMessage,
    ContactRequest,
    ContactTelemetryFrame,
    HealthResponse,
    MotionRequest,
    ProductResponse,
    ResearchTraceResponse,
    ShaderRequest,
    SightlineGraphicsChainRequest,
    SurfaceRequest,
    TwinRequest,
)
from packages.core.spatial_contract import SpatialContractError, verify_spatial_contract
from packages.observability.tracing import configure_request_tracing
from packages.orchestrator.dag import DeterministicDagOrchestrator
from packages.products.contact.pipeline import run_contact_pipeline
from packages.products.interop import run_sightline_graphics_chain
from packages.products.motion.pipeline import run_motion_pipeline
from packages.products.research_trace import get_research_trace
from packages.products.shader.pipeline import run_shader_pipeline
from packages.products.surface.pipeline import run_surface_pipeline
from packages.products.surface.procedural_csg import (
    ProceduralCsgRequest,
    evaluate_procedural_csg,
)
from packages.products.twin.pipeline import run_twin_pipeline
from packages.storage.cas import BlobStore
from packages.storage.interop_repository import IdempotencyConflict, InteropRepository
from packages.workers.base import WorkerRequest
from packages.workers.factory import create_worker

API_VERSION = "0.1.0"
CONTACT_TICK_HZ = 60.0
CONTACT_TICK_SECONDS = 1.0 / CONTACT_TICK_HZ
LOCAL_DEMO_INTEROP_TOKEN = "local-fleet-demo-token-change-before-deploy"


def _format_sse(event_name: str, payload: dict[str, Any]) -> str:
    data = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return f"event: {event_name}\ndata: {data}\n\n"


def create_app(
    worker_mode: str | None = None,
    interop_token: str | None = None,
    interop_principal_id: str | None = None,
    interop_repository: InteropRepository | None = None,
    asset_blob_store: BlobStore | None = None,
    asset_tenant_id: str | None = None,
    oidc_verifier: OidcTenantVerifier | None = None,
) -> FastAPI:
    """Create and configure a Lumen Graphics OS FastAPI instance."""
    resolved_interop_token = (
        interop_token if interop_token is not None else os.getenv("LUMEN_INTEROP_TOKEN")
    )
    resolved_interop_principal_id = (
        interop_principal_id
        if interop_principal_id is not None
        else os.getenv("LUMEN_INTEROP_PRINCIPAL_ID", "sightline-graphics-service")
    ).strip()
    if not re.fullmatch(r"[a-z][a-z0-9._:-]{0,127}", resolved_interop_principal_id):
        raise RuntimeError(
            "LUMEN_INTEROP_PRINCIPAL_ID must be a stable lowercase principal identifier."
        )
    resolved_asset_tenant_id = (
        asset_tenant_id
        if asset_tenant_id is not None
        else os.getenv("LUMEN_ASSET_TENANT_ID", "local-demo")
    ).strip()
    if not re.fullmatch(r"[a-z][a-z0-9._:-]{0,127}", resolved_asset_tenant_id):
        raise RuntimeError("LUMEN_ASSET_TENANT_ID must be an assigned stable lowercase tenant ID.")
    previous_interop_tokens = tuple(
        token.strip()
        for token in os.getenv("LUMEN_INTEROP_PREVIOUS_TOKENS", "").split(",")
        if token.strip()
    )
    evidence_read_token = os.getenv("LUMEN_EVIDENCE_READ_TOKEN", "").strip()
    evidence_read_previous_tokens = tuple(
        token.strip()
        for token in os.getenv("LUMEN_EVIDENCE_READ_PREVIOUS_TOKENS", "").split(",")
        if token.strip()
    )
    asset_read_token = os.getenv("LUMEN_ASSET_READ_TOKEN", "").strip()
    asset_read_previous_tokens = tuple(
        token.strip()
        for token in os.getenv("LUMEN_ASSET_READ_PREVIOUS_TOKENS", "").split(",")
        if token.strip()
    )
    asset_write_token = os.getenv("LUMEN_ASSET_WRITE_TOKEN", "").strip()
    asset_write_previous_tokens = tuple(
        token.strip()
        for token in os.getenv("LUMEN_ASSET_WRITE_PREVIOUS_TOKENS", "").split(",")
        if token.strip()
    )
    runtime_environment = os.getenv("LUMEN_RUNTIME_ENVIRONMENT", "development").strip().lower()
    if runtime_environment not in {"development", "test", "production"}:
        raise RuntimeError(
            "LUMEN_RUNTIME_ENVIRONMENT must be development, test, or production."
        )
    enforce_scoped_credentials = os.getenv("LUMEN_ENFORCE_SCOPED_CREDENTIALS", "").strip().lower()
    if enforce_scoped_credentials and enforce_scoped_credentials not in {
        "1", "true", "yes", "0", "false", "no"
    }:
        raise RuntimeError("LUMEN_ENFORCE_SCOPED_CREDENTIALS must be a boolean value when set.")
    if runtime_environment == "production" and enforce_scoped_credentials in {"0", "false", "no"}:
        raise RuntimeError(
            "Production runtime cannot disable LUMEN_ENFORCE_SCOPED_CREDENTIALS."
        )
    strict_mode = runtime_environment == "production" or enforce_scoped_credentials in {
        "1", "true", "yes"
    }
    allowed_origins = tuple(
        origin.strip()
        for origin in os.getenv("LUMEN_ALLOWED_ORIGINS", "").split(",")
        if origin.strip()
    )
    for origin in allowed_origins:
        parsed_origin = urlsplit(origin)
        if (
            parsed_origin.scheme != "https"
            or not parsed_origin.netloc
            or parsed_origin.path
            or parsed_origin.query
            or parsed_origin.fragment
            or parsed_origin.username
            or parsed_origin.password
        ):
            raise RuntimeError("LUMEN_ALLOWED_ORIGINS must contain exact HTTPS origins only.")
    if strict_mode and not allowed_origins:
        raise RuntimeError("Strict scoped credential mode requires explicit LUMEN_ALLOWED_ORIGINS.")
    if strict_mode:
        if asset_tenant_id is None and not os.getenv("LUMEN_ASSET_TENANT_ID", "").strip():
            raise RuntimeError(
                "Strict scoped credential mode requires an explicit LUMEN_ASSET_TENANT_ID."
            )
        if resolved_asset_tenant_id == "local-demo":
            raise RuntimeError(
                "Strict scoped credential mode cannot use the local-demo asset tenant."
            )
        accepted_credentials = {
            "interop": (resolved_interop_token, *previous_interop_tokens),
            "evidence_read": (evidence_read_token, *evidence_read_previous_tokens),
            "asset_read": (asset_read_token, *asset_read_previous_tokens),
            "asset_write": (asset_write_token, *asset_write_previous_tokens),
        }
        used_credentials: set[str] = set()
        for credentials in accepted_credentials.values():
            if any(not isinstance(credential, str) or not credential for credential in credentials):
                raise RuntimeError(
                    "Strict scoped credential mode requires an active Lumen credential for every capability."
                )
            valid_credentials = tuple(
                credential for credential in credentials if isinstance(credential, str)
            )
            if any(
                len(credential) < 32 or credential.strip() != credential
                for credential in valid_credentials
            ):
                raise RuntimeError(
                    "Strict scoped credentials must be at least 32 characters and contain no surrounding whitespace."
                )
            if LOCAL_DEMO_INTEROP_TOKEN in valid_credentials:
                raise RuntimeError(
                    "Strict scoped credential mode cannot use the local demo credential."
                )
            if len(set(valid_credentials)) != len(valid_credentials) or used_credentials.intersection(
                valid_credentials
            ):
                raise RuntimeError(
                    "Strict scoped credential mode requires unique credentials across capabilities and rotations."
                )
            used_credentials.update(valid_credentials)
    resolved_oidc_verifier = oidc_verifier or create_oidc_verifier_from_env()
    if strict_mode and resolved_oidc_verifier is None:
        raise RuntimeError(
            "Strict scoped credential mode requires a configured OIDC tenant identity provider."
        )
    worker = create_worker(worker_mode)
    test_gate_fault = os.getenv("LUMEN_TEST_GATE_FAULT", "").strip().lower()
    if test_gate_fault:
        from packages.workers.fault_injection import OneShotGateFaultWorker

        try:
            worker = OneShotGateFaultWorker(worker, test_gate_fault)
        except ValueError as exc:
            raise RuntimeError(f"Invalid LUMEN_TEST_GATE_FAULT configuration: {exc}") from exc
    durable_interop = interop_repository or InteropRepository(os.getenv("LUMEN_DATABASE_URL"))
    orchestrator = DeterministicDagOrchestrator(worker)
    asset_store = ContentAddressedAssetStore(
        durable_interop,
        asset_blob_store,
        tenant_id=resolved_asset_tenant_id,
        seed_tenant_id=(
            None
            if enforce_scoped_credentials in {"1", "true", "yes"}
            else resolved_asset_tenant_id
        ),
    )

    api = FastAPI(
        title="Lumen Graphics OS API",
        version=API_VERSION,
        description=(
            "Composable, deterministic, Zero-GPU-capable Neural Rendering, Differentiable Physics, "
            "Relighting & Geometry Platform grounded in SIGGRAPH 2026 first principles."
        ),
    )

    api.add_middleware(
        CORSMiddleware,
        allow_origins=list(allowed_origins),
        allow_origin_regex=None if strict_mode else r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _lookup_openusd_uri(input_sha256: str, tenant_id: str) -> str | None:
        record = asset_store.get_asset(input_sha256, tenant_id=tenant_id)
        return record.openusd_uri if record is not None else None

    def _require_service_auth(
        authorization: str | None,
        *,
        capability: str = "interop",
        oidc_scope: str | None = None,
        service_allowed: bool = True,
    ) -> VerifiedPrincipal:
        scoped_tokens = {
            "interop": (resolved_interop_token, previous_interop_tokens),
            "assets": (
                asset_read_token or evidence_read_token or resolved_interop_token,
                asset_read_previous_tokens
                if asset_read_token
                else evidence_read_previous_tokens
                if evidence_read_token
                else previous_interop_tokens,
            ),
            "evidence_read": (
                evidence_read_token or resolved_interop_token,
                evidence_read_previous_tokens
                if evidence_read_token
                else previous_interop_tokens,
            ),
            "asset_read": (
                asset_read_token or evidence_read_token or resolved_interop_token,
                asset_read_previous_tokens
                if asset_read_token
                else evidence_read_previous_tokens
                if evidence_read_token
                else previous_interop_tokens,
            ),
            "asset_write": (
                asset_write_token
                or asset_read_token
                or evidence_read_token
                or resolved_interop_token,
                asset_write_previous_tokens
                if asset_write_token
                else asset_read_previous_tokens
                if asset_read_token
                else evidence_read_previous_tokens
                if evidence_read_token
                else previous_interop_tokens,
            ),
        }
        active_token, previous_tokens = scoped_tokens[capability]
        scheme, _, supplied_token = (authorization or "").partition(" ")
        if scheme.lower() != "bearer" or not supplied_token:
            if not active_token and resolved_oidc_verifier is None:
                raise HTTPException(
                    status_code=503,
                    detail="Service access is disabled until the required Lumen credential is configured.",
                )
            raise HTTPException(
                status_code=401,
                detail="Invalid service authorization.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if supplied_token.count(".") == 2:
            if resolved_oidc_verifier is None:
                raise HTTPException(status_code=503, detail="OIDC identity verification is disabled.")
            try:
                principal = resolved_oidc_verifier.verify(supplied_token)
            except IdentityAuthenticationError as exc:
                raise HTTPException(
                    status_code=401,
                    detail=str(exc),
                    headers={"WWW-Authenticate": "Bearer"},
                ) from exc
            if oidc_scope is not None and oidc_scope not in principal.scopes:
                raise HTTPException(status_code=403, detail="Identity lacks the required capability.")
            return principal
        if not service_allowed:
            raise HTTPException(status_code=401, detail="A verified OIDC identity is required.")
        if not active_token:
            raise HTTPException(
                status_code=503,
                detail="Service access is disabled until the required Lumen credential is configured.",
            )
        matched = False
        for accepted_token in (active_token, *previous_tokens):
            matched = hmac.compare_digest(supplied_token, accepted_token) or matched
        if scheme.lower() != "bearer" or not matched:
            raise HTTPException(
                status_code=401,
                detail="Invalid service authorization.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return VerifiedPrincipal(
            principal_id=resolved_interop_principal_id,
            tenant_id=resolved_asset_tenant_id,
            scopes=frozenset({f"service:{capability}"}),
        )

    def _product_principal(authorization: str | None) -> VerifiedPrincipal:
        is_oidc_token = (authorization or "").partition(" ")[2].count(".") == 2
        if not is_oidc_token and not strict_mode:
            return VerifiedPrincipal(
                principal_id="local-demo",
                tenant_id=resolved_asset_tenant_id,
                scopes=frozenset({"lumen:products:run"}),
            )
        return _require_service_auth(
            authorization,
            oidc_scope="lumen:products:run",
            service_allowed=False,
        )

    def _asset_principal(
        authorization: str | None, *, capability: str, oidc_scope: str
    ) -> VerifiedPrincipal:
        # Anonymous browser access exists only inside the isolated local-demo tenant.
        # Explicit credentials and every assigned/strict tenant still go through auth.
        if (
            authorization is None
            and not strict_mode
            and resolved_asset_tenant_id == "local-demo"
        ):
            return VerifiedPrincipal(
                principal_id="local-demo",
                tenant_id="local-demo",
                scopes=frozenset({oidc_scope}),
            )
        return _require_service_auth(
            authorization, capability=capability, oidc_scope=oidc_scope
        )

    @api.get("/v1/health", response_model=HealthResponse)
    def get_health() -> HealthResponse:
        return HealthResponse(
            status="ok",
            worker_mode=worker.worker_mode,
            version=API_VERSION,
        )

    @api.post("/v1/contact/stream-ticket")
    def issue_contact_stream_ticket(
        response: Response,
        authorization: str | None = Header(default=None),
        origin: str | None = Header(default=None),
    ) -> dict[str, Any]:
        if strict_mode and origin not in allowed_origins:
            raise HTTPException(status_code=403, detail="Contact stream origin is not allowed.")
        principal = _product_principal(authorization)
        ticket = secrets.token_urlsafe(32)
        expires_at = time.time() + 30.0
        durable_interop.issue_contact_stream_ticket(
            hashlib.sha256(ticket.encode("ascii")).hexdigest(),
            principal.tenant_id,
            principal.principal_id,
            expires_at,
        )
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
        return {"ticket": ticket, "expires_in": 30}

    @api.get("/v1/assets", response_model=list[AssetRecord])
    def list_assets(authorization: str | None = Header(default=None)) -> list[AssetRecord]:
        principal = _asset_principal(
            authorization, capability="asset_read", oidc_scope="lumen:assets:read"
        )
        return asset_store.list_assets(tenant_id=principal.tenant_id)

    @api.post("/v1/assets", response_model=AssetRecord, status_code=201)
    def create_asset(
        request: AssetCreateRequest,
        authorization: str | None = Header(default=None),
    ) -> AssetRecord:
        principal = _asset_principal(
            authorization,
            capability="asset_write",
            oidc_scope="lumen:assets:write",
        )
        try:
            return asset_store.register_asset(request, tenant_id=principal.tenant_id)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @api.get("/v1/assets/{payload_sha256}/content")
    def get_asset_content(
        payload_sha256: str,
        authorization: str | None = Header(default=None),
    ) -> Response:
        principal = _asset_principal(
            authorization, capability="asset_read", oidc_scope="lumen:assets:read"
        )
        try:
            raw_bytes = asset_store.get_bytes(payload_sha256, tenant_id=principal.tenant_id)
        except ValueError as exc:
            raise HTTPException(status_code=502, detail=f"Asset CAS integrity failure: {exc}") from exc
        if raw_bytes is None:
            raise HTTPException(status_code=404, detail="Asset content was not found.")
        return Response(
            content=raw_bytes,
            media_type="application/octet-stream",
            headers={
                "ETag": f'"sha256-{payload_sha256}"',
                "Cache-Control": "private, immutable",
            },
        )

    @api.get("/v1/research/trace/{product}", response_model=ResearchTraceResponse)
    def research_trace(product: str) -> ResearchTraceResponse:
        trace = get_research_trace(product)
        if trace is None:
            raise HTTPException(status_code=404, detail=f"Unknown product: {product!r}")
        return trace

    @api.post(
        "/v1/surface/reconstruct",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def reconstruct_surface(
        request: SurfaceRequest,
        authorization: str | None = Header(default=None),
    ) -> ProductResponse:
        principal = _product_principal(authorization)
        return run_surface_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256, principal.tenant_id),
        )

    @api.post(
        "/v1/contact/simulate",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def simulate_contact(
        request: ContactRequest,
        authorization: str | None = Header(default=None),
    ) -> ProductResponse:
        principal = _product_principal(authorization)
        return run_contact_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256, principal.tenant_id),
        )

    @api.post(
        "/v1/shader/evaluate",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def evaluate_shader(
        request: ShaderRequest,
        authorization: str | None = Header(default=None),
    ) -> ProductResponse:
        principal = _product_principal(authorization)
        return run_shader_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256, principal.tenant_id),
        )

    @api.post("/v1/shader/relight")
    async def relight_shader_stream(
        request: ShaderRequest,
        authorization: str | None = Header(default=None),
    ) -> StreamingResponse:
        principal = _product_principal(authorization)
        total_passes = 4
        openusd_uri = _lookup_openusd_uri(request.input_sha256, principal.tenant_id)

        async def _event_generator() -> AsyncIterator[str]:
            for pass_index in range(1, total_passes + 1):
                pass_spp = max(1, round(request.spp * (pass_index / total_passes)))
                pass_params = request.model_dump(exclude={"input_sha256"})
                pass_params["spp"] = pass_spp
                pass_res = worker.infer(
                    WorkerRequest(
                        pool="shader",
                        input_sha256=request.input_sha256,
                        model_version="lumen-mock-shader-v1",
                        params=pass_params,
                    )
                )
                out = pass_res.output
                progress_payload = {
                    "pass_index": pass_index,
                    "total_passes": total_passes,
                    "spp_accumulated": pass_spp,
                    "frame_time_ms": out["frame_time_ms"],
                    "flux_error_pct": out["flux_error_pct"],
                    "rmse": out["rmse"],
                    "preview_grid": out["preview_grid"],
                }
                yield _format_sse("progress", progress_payload)
                await asyncio.sleep(0.01)

            final_response = run_shader_pipeline(
                request,
                orchestrator,
                openusd_uri=openusd_uri,
            )
            yield _format_sse("complete", final_response.model_dump(mode="json", exclude_none=True))

        return StreamingResponse(
            _event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    @api.post(
        "/v1/motion/retarget",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def retarget_motion(
        request: MotionRequest,
        authorization: str | None = Header(default=None),
    ) -> ProductResponse:
        principal = _product_principal(authorization)
        return run_motion_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256, principal.tenant_id),
        )

    @api.post(
        "/v1/twin/verify",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def verify_twin(
        request: TwinRequest,
        authorization: str | None = Header(default=None),
    ) -> ProductResponse:
        principal = _product_principal(authorization)
        return run_twin_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256, principal.tenant_id),
        )

    @api.post("/v1/interop/sightline-graphics-chain")
    def sightline_graphics_chain(
        request: SightlineGraphicsChainRequest,
        authorization: str | None = Header(default=None),
        idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ) -> dict[str, Any]:
        """Accept a canonical Sightline Spatial bundle and return a linked Lumen chain."""
        principal = _require_service_auth(
            authorization,
            capability="interop",
            oidc_scope="lumen:interop:run",
        )
        if idempotency_key is None or not 8 <= len(idempotency_key) <= 128:
            raise HTTPException(
                status_code=400, detail="A valid Idempotency-Key header is required."
            )
        source_valid, source_errors = verify_evidence_bundle(request.sightline_bundle)
        if not source_valid:
            raise HTTPException(status_code=422, detail={"invalid_sightline_bundle": source_errors})
        canonical_valid, canonical_errors = verify_canonical_evidence_bundle(
            request.sightline_bundle
        )
        if not canonical_valid:
            raise HTTPException(
                status_code=422,
                detail={"invalid_canonical_sightline_bundle": canonical_errors},
            )
        try:
            verify_spatial_contract(request.sightline_bundle)
        except SpatialContractError as exc:
            raise HTTPException(
                status_code=422, detail={"invalid_spatial_contract": str(exc)}
            ) from exc
        request_sha256 = compute_params_hash(
            {
                "source_bundle_sha256": request.sightline_bundle.get("bundle_sha256"),
                "views": request.views,
                "shader_spp": request.shader_spp,
            }
        )
        try:
            replay = durable_interop.get_response(
                idempotency_key,
                request_sha256,
                tenant_id=principal.tenant_id,
                caller_principal_id=principal.principal_id,
            )
        except IdempotencyConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        if replay is not None:
            return replay
        result = run_sightline_graphics_chain(request, orchestrator)
        bundles = [step["evidence_bundle"] for step in result["steps"]]
        try:
            return durable_interop.save_chain(
                idempotency_key,
                request_sha256,
                result,
                [request.sightline_bundle, *bundles],
                tenant_id=principal.tenant_id,
                caller_principal_id=principal.principal_id,
            )
        except IdempotencyConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    @api.get("/v1/interop/evidence-bundles/{bundle_sha256}")
    def get_interop_evidence_bundle(
        bundle_sha256: str,
        authorization: str | None = Header(default=None),
    ) -> dict[str, Any]:
        """Retrieve an immutable Evidence Bundle by its content digest."""
        principal = _require_service_auth(
            authorization,
            capability="evidence_read",
            oidc_scope="lumen:evidence:read",
        )
        lineage = durable_interop.get_verified_bundle_lineage(
            bundle_sha256, tenant_id=principal.tenant_id
        )
        if lineage is None:
            if durable_interop.get_bundle(
                bundle_sha256, tenant_id=principal.tenant_id
            ) is None:
                raise HTTPException(status_code=404, detail="Evidence Bundle not found.")
            raise HTTPException(
                status_code=500,
                detail="Stored Evidence Bundle or its parent lineage failed verification.",
            )
        if not lineage:
            raise HTTPException(status_code=404, detail="Evidence Bundle not found.")
        return lineage[-1]
    @api.post("/v1/surface/procedural-csg")
    def surface_procedural_csg(
        request: ProceduralCsgRequest,
        authorization: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _product_principal(authorization)
        return evaluate_procedural_csg(request)

    from apps.api.adaptive_csg_routes import register_adaptive_csg_routes

    register_adaptive_csg_routes(
        api,
        product_principal=_product_principal,
        lookup_openusd_uri=_lookup_openusd_uri,
    )

    @api.websocket("/v1/contact/stream")
    async def contact_stream(websocket: WebSocket) -> None:
        origin = websocket.headers.get("origin")
        if strict_mode and origin not in allowed_origins:
            await websocket.close(code=4403)
            return
        ticket = websocket.query_params.get("ticket", "")
        principal = durable_interop.consume_contact_stream_ticket(
            hashlib.sha256(ticket.encode("utf-8")).hexdigest(),
            now=time.time(),
        ) if ticket else None
        if principal is None:
            await websocket.close(code=4401)
            return
        await websocket.accept()

        use_ipc_barrier = True
        stiffness = 60.0
        dt = 0.05
        damping = 0.15
        x_min = 0.05

        x = 1.0
        v = 0.0
        e0 = 0.5 * stiffness * (x**2) + 0.5 * (v**2)
        max_penetration_mm = 0.0
        max_energy_gain_pct = 0.0
        seq = 0
        start_time = time.monotonic()

        def _reset_state() -> None:
            nonlocal x, v, e0, max_penetration_mm, max_energy_gain_pct
            x = 1.0
            v = 0.0
            e0 = 0.5 * stiffness * (x**2) + 0.5 * (v**2)
            max_penetration_mm = 0.0
            max_energy_gain_pct = 0.0

        def _apply_control(raw_text: str) -> None:
            nonlocal use_ipc_barrier, stiffness, dt
            try:
                data = json.loads(raw_text)
                ctrl = ContactControlMessage.model_validate(data)
            except (json.JSONDecodeError, ValidationError):
                return
            changed = False
            if ctrl.use_ipc_barrier is not None and ctrl.use_ipc_barrier != use_ipc_barrier:
                use_ipc_barrier = ctrl.use_ipc_barrier
                changed = True
            if ctrl.stiffness is not None and ctrl.stiffness != stiffness:
                stiffness = ctrl.stiffness
                changed = True
            if ctrl.dt is not None and ctrl.dt != dt:
                dt = ctrl.dt
                changed = True
            if ctrl.reset or changed:
                _reset_state()

        try:
            while True:
                # Drain any queued inbound control commands without blocking
                for _ in range(32):
                    try:
                        inbound = await asyncio.wait_for(websocket.receive_text(), timeout=0.0)
                        _apply_control(inbound)
                    except TimeoutError:
                        break

                if use_ipc_barrier:
                    v_next = (v - stiffness * x * dt) / (1.0 + stiffness * (dt**2) + damping * dt)
                    x_next = x + v_next * dt
                    if x_next < x_min:
                        x_next = x_min
                        v_next = 0.5 * abs(v_next)
                    penetration = 0.0
                    e_next = 0.5 * stiffness * (x_next**2) + 0.5 * (v_next**2)
                    if e_next > e0:
                        max_energy_gain_pct = max(
                            max_energy_gain_pct,
                            (e_next - e0) / max(e0, 1e-9) * 100.0,
                        )
                    phase_drift_pct = min(
                        0.85, (stiffness * (dt**2)) / (1.0 + stiffness * (dt**2)) * 1.5
                    )
                    energy_drift_pct = round(max(max_energy_gain_pct, phase_drift_pct), 4)
                    # Gently re-excite oscillator when damped near rest so live telemetry stays active
                    if abs(x_next - x_min) < 0.02 and abs(v_next) < 0.05:
                        x_next = 0.85
                        v_next = 0.0
                else:
                    a = -stiffness * x
                    x_next = x + v * dt
                    v_next = v + a * dt
                    penetration = max(0.0, x_min - x_next)
                    max_penetration_mm = max(max_penetration_mm, penetration)
                    e_next = 0.5 * stiffness * (x_next**2) + 0.5 * (v_next**2)
                    if e_next > e0:
                        max_energy_gain_pct = max(
                            max_energy_gain_pct,
                            (e_next - e0) / max(e0, 1e-9) * 100.0,
                        )
                    energy_drift_pct = round(min(max_energy_gain_pct, 999999.0), 4)
                    # Clamp runaway float overflow for JSON serialization safety while keeping SAFE_HOLD
                    if abs(x_next) > 1e6 or abs(v_next) > 1e6:
                        x_next = max(-1e6, min(1e6, x_next))
                        v_next = max(-1e6, min(1e6, v_next))

                x, v = x_next, v_next
                inv3 = evaluate_invariant_3(
                    max_penetration_mm=round(max_penetration_mm, 4),
                    energy_drift_pct=energy_drift_pct,
                )
                frame = ContactTelemetryFrame(
                    seq=seq,
                    timestamp_ms=round((time.monotonic() - start_time) * 1000.0, 2),
                    tick_hz=CONTACT_TICK_HZ,
                    max_penetration_mm=round(max_penetration_mm, 4),
                    energy_drift_pct=energy_drift_pct,
                    contact_gap_mm=round(x, 4),
                    displacement=round(x, 4),
                    solver_mode="ipc_implicit" if use_ipc_barrier else "explicit_euler",
                    gate_status=inv3.gate_status,
                )
                await websocket.send_json(frame.model_dump(mode="json"))
                seq += 1

                try:
                    inbound = await asyncio.wait_for(
                        websocket.receive_text(),
                        timeout=CONTACT_TICK_SECONDS,
                    )
                    _apply_control(inbound)
                except TimeoutError:
                    pass
        except WebSocketDisconnect:
            return

    shutdown_tracing = configure_request_tracing(api, "lumen-graphics-os")
    if shutdown_tracing is not None:
        api.router.on_shutdown.append(shutdown_tracing)
    return api


app = create_app()
