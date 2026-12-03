"""FastAPI application entrypoint for Lumen Graphics OS (REST + SSE + 60 Hz WebSocket)."""

from __future__ import annotations

import asyncio
import hmac
import json
import os
import time
from collections.abc import AsyncIterator
from typing import Any

from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import ValidationError

from apps.api.store import ContentAddressedAssetStore
from packages.core.crypto import compute_params_hash, verify_evidence_bundle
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
from packages.orchestrator.dag import DeterministicDagOrchestrator
from packages.products.contact.pipeline import run_contact_pipeline
from packages.products.interop import run_sightline_graphics_chain
from packages.products.motion.pipeline import run_motion_pipeline
from packages.products.research_trace import get_research_trace
from packages.products.shader.pipeline import run_shader_pipeline
from packages.products.surface.pipeline import run_surface_pipeline
from packages.products.twin.pipeline import run_twin_pipeline
from packages.storage.interop_repository import IdempotencyConflict, InteropRepository
from packages.workers.base import WorkerRequest
from packages.workers.factory import create_worker

API_VERSION = "0.1.0"
CONTACT_TICK_HZ = 60.0
CONTACT_TICK_SECONDS = 1.0 / CONTACT_TICK_HZ


def _format_sse(event_name: str, payload: dict[str, Any]) -> str:
    data = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return f"event: {event_name}\ndata: {data}\n\n"


def create_app(
    worker_mode: str | None = None,
    interop_token: str | None = None,
    interop_repository: InteropRepository | None = None,
) -> FastAPI:
    """Create and configure a Lumen Graphics OS FastAPI instance."""
    worker = create_worker(worker_mode)
    resolved_interop_token = (
        interop_token if interop_token is not None else os.getenv("LUMEN_INTEROP_TOKEN")
    )
    durable_interop = interop_repository or InteropRepository(os.getenv("LUMEN_DATABASE_URL"))
    orchestrator = DeterministicDagOrchestrator(worker)
    asset_store = ContentAddressedAssetStore()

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
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _lookup_openusd_uri(input_sha256: str) -> str | None:
        record = asset_store.get_asset(input_sha256)
        return record.openusd_uri if record is not None else None

    @api.get("/v1/health", response_model=HealthResponse)
    def get_health() -> HealthResponse:
        return HealthResponse(
            status="ok",
            worker_mode=worker.worker_mode,
            version=API_VERSION,
        )

    @api.get("/v1/assets", response_model=list[AssetRecord])
    def list_assets() -> list[AssetRecord]:
        return asset_store.list_assets()

    @api.post("/v1/assets", response_model=AssetRecord, status_code=201)
    def create_asset(request: AssetCreateRequest) -> AssetRecord:
        try:
            return asset_store.register_asset(request)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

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
    def reconstruct_surface(request: SurfaceRequest) -> ProductResponse:
        return run_surface_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256),
        )

    @api.post(
        "/v1/contact/simulate",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def simulate_contact(request: ContactRequest) -> ProductResponse:
        return run_contact_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256),
        )

    @api.post(
        "/v1/shader/evaluate",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def evaluate_shader(request: ShaderRequest) -> ProductResponse:
        return run_shader_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256),
        )

    @api.post("/v1/shader/relight")
    async def relight_shader_stream(request: ShaderRequest) -> StreamingResponse:
        total_passes = 4
        openusd_uri = _lookup_openusd_uri(request.input_sha256)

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
    def retarget_motion(request: MotionRequest) -> ProductResponse:
        return run_motion_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256),
        )

    @api.post(
        "/v1/twin/verify",
        response_model=ProductResponse,
        response_model_exclude_none=True,
    )
    def verify_twin(request: TwinRequest) -> ProductResponse:
        return run_twin_pipeline(
            request,
            orchestrator,
            openusd_uri=_lookup_openusd_uri(request.input_sha256),
        )

    @api.post("/v1/interop/sightline-graphics-chain")
    def sightline_graphics_chain(
        request: SightlineGraphicsChainRequest,
        authorization: str | None = Header(default=None),
        idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    ) -> dict[str, Any]:
        """Accept a canonical Sightline Spatial bundle and return a linked Lumen chain."""
        if not resolved_interop_token:
            raise HTTPException(
                status_code=503,
                detail="Sightline interop is disabled until LUMEN_INTEROP_TOKEN is configured.",
            )
        expected = f"Bearer {resolved_interop_token}"
        if authorization is None or not hmac.compare_digest(authorization, expected):
            raise HTTPException(status_code=401, detail="Invalid service authorization.")
        if idempotency_key is None or not 8 <= len(idempotency_key) <= 128:
            raise HTTPException(
                status_code=400, detail="A valid Idempotency-Key header is required."
            )
        source_valid, source_errors = verify_evidence_bundle(request.sightline_bundle)
        if not source_valid:
            raise HTTPException(status_code=422, detail={"invalid_sightline_bundle": source_errors})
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
            replay = durable_interop.get_response(idempotency_key, request_sha256)
        except IdempotencyConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        if replay is not None:
            return replay
        result = run_sightline_graphics_chain(request, orchestrator)
        bundles = [step["evidence_bundle"] for step in result["steps"]]
        try:
            return durable_interop.save_chain(idempotency_key, request_sha256, result, bundles)
        except IdempotencyConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    @api.get("/v1/interop/evidence-bundles/{bundle_sha256}")
    def get_interop_evidence_bundle(
        bundle_sha256: str,
        authorization: str | None = Header(default=None),
    ) -> dict[str, Any]:
        """Retrieve an immutable Evidence Bundle by its content digest."""
        if not resolved_interop_token:
            raise HTTPException(
                status_code=503,
                detail="Sightline interop is disabled until LUMEN_INTEROP_TOKEN is configured.",
            )
        expected = f"Bearer {resolved_interop_token}"
        if authorization is None or not hmac.compare_digest(authorization, expected):
            raise HTTPException(status_code=401, detail="Invalid service authorization.")
        bundle = durable_interop.get_bundle(bundle_sha256)
        if bundle is None:
            raise HTTPException(status_code=404, detail="Evidence Bundle not found.")
        valid, errors = verify_evidence_bundle(bundle)
        if not valid:
            raise HTTPException(status_code=500, detail={"stored_bundle_integrity_error": errors})
        return bundle

    @api.websocket("/v1/contact/stream")
    async def contact_stream(websocket: WebSocket) -> None:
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

    return api


app = create_app()
