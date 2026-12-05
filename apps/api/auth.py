"""Verified OIDC identity and tenant claims for the Lumen API."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Any, Protocol
from urllib.parse import urlsplit

import jwt
from jwt import PyJWKClient

_TENANT_ID_RE = re.compile(r"[a-z][a-z0-9._:-]{0,127}\Z")
_ALGORITHMS = ("RS256", "ES256")


class SigningKeyLike(Protocol):
    @property
    def key(self) -> Any: ...


class JwksClient(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> SigningKeyLike: ...


class IdentityConfigurationError(RuntimeError):
    """Raised when OIDC deployment configuration is incomplete or unsafe."""


class IdentityAuthenticationError(ValueError):
    """Raised when an OIDC token is invalid or lacks a trusted tenant identity."""


@dataclass(frozen=True)
class VerifiedPrincipal:
    principal_id: str
    tenant_id: str
    scopes: frozenset[str]


class OidcTenantVerifier:
    """Verify signed bearer JWTs against one fixed OIDC issuer and JWKS URI."""

    def __init__(
        self,
        issuer: str,
        audience: str,
        jwks_uri: str,
        *,
        tenant_claim: str = "tenant_id",
        jwks_client: JwksClient | None = None,
    ) -> None:
        self.issuer = issuer.rstrip("/")
        self.audience = audience
        self.tenant_claim = tenant_claim
        issuer_url = urlsplit(self.issuer)
        jwks_url = urlsplit(jwks_uri)
        if (
            issuer_url.scheme != "https"
            or not issuer_url.hostname
            or issuer_url.username
            or issuer_url.password
            or issuer_url.query
            or issuer_url.fragment
            or jwks_url.scheme != "https"
            or not jwks_url.hostname
            or jwks_url.username
            or jwks_url.password
            or jwks_url.fragment
        ):
            raise IdentityConfigurationError("OIDC issuer and JWKS URI must use HTTPS.")
        if not audience.strip():
            raise IdentityConfigurationError("OIDC audience must be configured.")
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,63}", tenant_claim):
            raise IdentityConfigurationError("OIDC tenant claim must be a simple claim name.")
        self._jwks = jwks_client or PyJWKClient(
            jwks_uri,
            cache_keys=True,
            cache_jwk_set=True,
            lifespan=300,
            timeout=5,
        )

    def verify(self, token: str) -> VerifiedPrincipal:
        if len(token) > 16_384:
            raise IdentityAuthenticationError("Bearer token exceeds the accepted size.")
        try:
            signing_key = self._jwks.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                signing_key.key,
                algorithms=list(_ALGORITHMS),
                issuer=self.issuer,
                audience=self.audience,
                leeway=30,
                options={"require": ["exp", "iat", "iss", "aud", "sub"]},
            )
        except jwt.PyJWTError as exc:
            raise IdentityAuthenticationError("Bearer token is invalid.") from exc

        subject = claims.get("sub")
        tenant_id = claims.get(self.tenant_claim)
        if not isinstance(subject, str) or not subject.strip() or len(subject) > 255:
            raise IdentityAuthenticationError("Bearer token has no valid subject.")
        if (
            not isinstance(tenant_id, str)
            or not _TENANT_ID_RE.fullmatch(tenant_id)
            or tenant_id in {"unassigned", "local-demo"}
        ):
            raise IdentityAuthenticationError("Bearer token has no assigned tenant membership.")

        scopes: set[str] = set()
        scope_claim = claims.get("scope")
        if isinstance(scope_claim, str):
            scopes.update(scope for scope in scope_claim.split() if scope)
        permissions = claims.get("permissions")
        if isinstance(permissions, list):
            scopes.update(permission for permission in permissions if isinstance(permission, str))
        return VerifiedPrincipal(
            principal_id=f"oidc:{self.issuer}:{subject}",
            tenant_id=tenant_id,
            scopes=frozenset(scopes),
        )


def create_oidc_verifier_from_env() -> OidcTenantVerifier | None:
    """Create a fixed issuer verifier, rejecting partial configuration."""
    issuer = os.getenv("LUMEN_OIDC_ISSUER", "").strip()
    audience = os.getenv("LUMEN_OIDC_AUDIENCE", "").strip()
    jwks_uri = os.getenv("LUMEN_OIDC_JWKS_URI", "").strip()
    tenant_claim = os.getenv("LUMEN_OIDC_TENANT_CLAIM", "tenant_id").strip()
    configured = (issuer, audience, jwks_uri)
    if not any(configured):
        return None
    if not all(configured):
        raise IdentityConfigurationError(
            "Configure LUMEN_OIDC_ISSUER, LUMEN_OIDC_AUDIENCE, and LUMEN_OIDC_JWKS_URI together."
        )
    return OidcTenantVerifier(issuer, audience, jwks_uri, tenant_claim=tenant_claim)
