from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from apps.api.auth import (
    IdentityAuthenticationError,
    IdentityConfigurationError,
    OidcTenantVerifier,
    create_oidc_verifier_from_env,
)


class FakeJwkClient:
    def __init__(self, key) -> None:
        self.key = key

    def get_signing_key_from_jwt(self, token: str) -> SimpleNamespace:
        del token
        return SimpleNamespace(key=self.key)


@pytest.fixture()
def oidc_keys():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private_key, private_key.public_key()


def _verifier(public_key) -> OidcTenantVerifier:
    return OidcTenantVerifier(
        "https://identity.example.test/issuer",
        "lumen-api",
        "https://identity.example.test/jwks.json",
        jwks_client=FakeJwkClient(public_key),
    )


def _token(private_key, **updates: object) -> str:
    now = datetime.now(UTC)
    claims: dict[str, object] = {
        "iss": "https://identity.example.test/issuer",
        "aud": "lumen-api",
        "sub": "operator-17",
        "tenant_id": "tenant-a",
        "scope": "lumen:assets:read lumen:products:run",
        "iat": now,
        "exp": now + timedelta(minutes=5),
    }
    claims.update(updates)
    return jwt.encode(claims, private_key, algorithm="RS256", headers={"kid": "test-key"})


def test_oidc_verifier_returns_verified_tenant_and_scopes(oidc_keys) -> None:
    private_key, public_key = oidc_keys
    identity = _verifier(public_key).verify(_token(private_key))
    assert identity.principal_id == "oidc:https://identity.example.test/issuer:operator-17"
    assert identity.tenant_id == "tenant-a"
    assert identity.scopes == frozenset({"lumen:assets:read", "lumen:products:run"})


@pytest.mark.parametrize(
    "claims",
    [
        {"iss": "https://attacker.example/issuer"},
        {"aud": "another-api"},
        {"exp": datetime.now(UTC) - timedelta(minutes=1)},
        {"tenant_id": "unassigned"},
        {"tenant_id": "local-demo"},
        {"tenant_id": "tenant A"},
        {"sub": ""},
    ],
)
def test_oidc_verifier_rejects_untrusted_or_unassigned_claims(oidc_keys, claims) -> None:
    private_key, public_key = oidc_keys
    with pytest.raises(IdentityAuthenticationError):
        _verifier(public_key).verify(_token(private_key, **claims))


def test_oidc_verifier_requires_https_and_fixed_claim_name() -> None:
    with pytest.raises(IdentityConfigurationError, match="HTTPS"):
        OidcTenantVerifier("http://identity.test", "lumen", "http://identity.test/jwks")
    with pytest.raises(IdentityConfigurationError, match="claim name"):
        OidcTenantVerifier(
            "https://identity.test", "lumen", "https://identity.test/jwks", tenant_claim="x-tenant"
        )


def test_oidc_environment_requires_complete_provider_configuration(monkeypatch) -> None:
    monkeypatch.setenv("LUMEN_OIDC_ISSUER", "https://identity.test")
    monkeypatch.delenv("LUMEN_OIDC_AUDIENCE", raising=False)
    monkeypatch.delenv("LUMEN_OIDC_JWKS_URI", raising=False)
    with pytest.raises(IdentityConfigurationError, match="together"):
        create_oidc_verifier_from_env()
