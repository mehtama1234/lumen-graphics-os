"""ADR-005 FastAPI route registration & non-finite JSON validation handler."""

from __future__ import annotations

import math
from collections.abc import Callable
from typing import Any

from fastapi import FastAPI, Header, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from apps.api.auth import VerifiedPrincipal
from packages.products.surface.adaptive_csg_surgeon import (
    AdaptiveCsgRequest,
    AdaptiveCsgResponse,
    AdaptiveCsgSkillBank,
    AdaptiveCsgSurgeon,
    SkillBankResponse,
)


def _sanitize_json_value(value: Any) -> Any:
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    if isinstance(value, dict):
        return {k: _sanitize_json_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_sanitize_json_value(item) for item in value]
    if isinstance(value, tuple):
        return [_sanitize_json_value(item) for item in value]
    return value


def register_adaptive_csg_routes(
    api: FastAPI,
    *,
    product_principal: Callable[[str | None], VerifiedPrincipal],
    lookup_openusd_uri: Callable[[str, str], str | None],
) -> AdaptiveCsgSkillBank:
    """Register ADR-005 routes and finite-number 422 sanitization on a FastAPI app."""
    skill_bank = AdaptiveCsgSkillBank()
    surgeon = AdaptiveCsgSurgeon(skill_bank)

    @api.exception_handler(RequestValidationError)
    async def _handle_request_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        safe_errors = _sanitize_json_value(jsonable_encoder(exc.errors()))
        return JSONResponse(status_code=422, content={"detail": safe_errors})

    @api.post(
        "/v1/surface/adaptive-csg",
        response_model=AdaptiveCsgResponse,
    )
    def surface_adaptive_csg(
        request: AdaptiveCsgRequest,
        authorization: str | None = Header(default=None),
    ) -> AdaptiveCsgResponse:
        principal = product_principal(authorization)
        return surgeon.evaluate(
            request,
            tenant_id=principal.tenant_id,
            openusd_uri=lookup_openusd_uri(request.input_sha256, principal.tenant_id),
        )

    @api.get(
        "/v1/surface/skill-bank",
        response_model=SkillBankResponse,
    )
    def surface_skill_bank(
        authorization: str | None = Header(default=None),
    ) -> SkillBankResponse:
        principal = product_principal(authorization)
        return skill_bank.list_skills(tenant_id=principal.tenant_id)

    return skill_bank
