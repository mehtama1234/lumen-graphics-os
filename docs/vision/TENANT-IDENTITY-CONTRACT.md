# Tenant Identity and Asset Access Contract

**Status:** Partial implementation: tenant-keyed asset, interop idempotency, evidence-bundle indexes, inaccessible legacy migration, configurable OIDC JWT verification, a browser API-client access-token provider seam, and durable one-use WebSocket tickets are in place. Production issuer policy, host-owned browser token acquisition, and live identity-provider verification remain pending.
**Scope:** Lumen asset metadata and bytes, Sightline↔Lumen interop, and tenant isolation across the graphics fleet.

This contract closes the design gap recorded in [the Lumen asset route review](evidence/release-blocker-lumen-asset-route-tenant-boundary-2026-12-05.json). It defines the authorization boundary without selecting a specific identity vendor.

## Security boundary

A tenant is selected only from a verified identity or service credential. A request field, URL parameter, object key, `X-Tenant-Id` header, asset digest, or C2PA metadata cannot establish tenant membership.

The API maps a verified principal to a tenant membership server-side. Every read and write uses that membership. Missing, expired, unknown, or ambiguous identity fails closed. CORS rules, hidden UI controls, and unguessable hashes are not authorization.

Human sessions and service-to-service identities are separate credential classes. Browser code never receives a durable service secret. The OIDC adapter validates issuer, audience, RS256/ES256 signature via the configured JWKS endpoint, expiry, issue time, subject, signed tenant membership claim, and per-route scopes. The identity provider must ensure the tenant claim comes from authoritative membership and cannot be chosen by the user. The deployment supplies issuer, audience, JWKS URI, claim name, allowed web origins, and service credentials.

## Asset access rules

- `GET /v1/assets`, `POST /v1/assets`, and `GET /v1/assets/{sha256}/content` require an authenticated principal and an explicit capability.
- The asset index is keyed by `(tenant_id, payload_sha256)`. Repository methods require a tenant scope; there is no unscoped production list or lookup. OIDC callers use the tenant claim from a verified token. Machine service credentials bind to one deployment-configured `LUMEN_ASSET_TENANT_ID`.
- A registered asset belongs to the caller's verified tenant. Clients cannot choose or overwrite its tenant.
- Golden fixtures are classified as shared demo assets and are exposed only in an explicitly selected demo context. They are not implicit defaults for customer tenants.
- The CAS may deduplicate bytes by SHA-256 inside a private storage boundary, but object existence, metadata, timing, and errors must not reveal whether another tenant has the same digest. The authorized index row is checked before bytes are read.
- S3/R2 remains private. A `storage_uri` is an internal locator, not a bearer URL. Tenant-aware IAM/prefix policies supplement database authorization and do not replace it.
- ETags and digests prove byte identity, not ownership or permission.

## Interop rules

Sightline and Lumen preserve independently authenticated service identities. Interop resolves tenant from a verified OIDC tenant claim or the configured service-principal scope; it does not trust a tenant identifier inside the bundle or idempotency payload. Lumen scopes idempotency records and bundle lineage storage by tenant; retry and lookup paths do not read another tenant's rows.

Canonical Evidence Bundle bytes and SHA-256 lineage remain portable. Tenant authorization is enforced in the service index and access decision, not by silently changing a signed bundle after receipt. Any tenant-bound claims added to a signed contract require a versioned shared-schema change and explicit review by both services.

## Data migration and fail-closed behavior

Existing global asset rows have no trustworthy owner. Startup migration copies them into an `unassigned` scope that ordinary tenant queries cannot read. Operators may map a row to a tenant only from a documented source of truth; migration must not infer ownership from hashes, names, or request history. Golden fixture rows are re-created into the configured local/demo scope.

Set `LUMEN_RUNTIME_ENVIRONMENT=production` in production deployments. Production runtime always enables strict scoped credential checks and startup fails if `LUMEN_ENFORCE_SCOPED_CREDENTIALS` is explicitly disabled. Strict mode requires an explicit non-demo `LUMEN_ASSET_TENANT_ID`, a configured OIDC issuer/audience/JWKS URI, and explicit HTTPS `LUMEN_ALLOWED_ORIGINS`; it rejects the `local-demo` scope. Local deterministic demos may use that isolated scope. Production browser integration must acquire a provider token and send it in the Authorization header; it must not embed service secrets in the static app.

Every product execution route, including procedural CSG evaluation, requires the verified `lumen:products:run` capability in strict mode. Health and research-trace endpoints remain public by design; they expose service health and published research metadata, not tenant assets or customer evidence.

## Required release evidence

The current published clean-clone backend verification and hosted Postgres CI result are recorded in [Gate 7 backend evidence](evidence/lumen-published-clean-clone-backend-2026-12-05.json). A fresh local clean-clone run also passed frontend typecheck, unit tests, production build, size budgets, and 12 Chromium end-to-end tests using the exact pinned Signal Desk source commit; see [frontend evidence](evidence/lumen-published-clean-clone-frontend-local-2026-12-05.json). Hosted frontend CI remains open because `SIGNAL_DESK_READ_TOKEN` is unavailable. Production identity configuration, cloud deployment, and storage IAM remain open external release prerequisites.

1. Anonymous asset list, registration, and content reads are rejected.
2. Tenant A can list, create, and retrieve its own assets; Tenant B cannot list or read Tenant A metadata or content, even when it knows the digest.
3. Tenant spoofing through request fields, headers, URL parameters, and bundle payloads has no effect.
4. Duplicate bytes across tenants do not expose cross-tenant existence or metadata.
5. Interop idempotency replay and bundle lineage are scoped by verified OIDC or service tenant; [OIDC cross-tenant API evidence](evidence/lumen-oidc-interop-tenant-isolation-local-2026-12-05.json) covers same-key replay isolation, evidence read denial, and tenant-claim precedence over a spoofed header.
6. Migration tests prove legacy rows are invisible until explicitly assigned and that rollback/recovery preserves this behavior.
7. CI runs the cross-tenant OIDC API matrix against PostgreSQL; [local PostgreSQL evidence](evidence/lumen-oidc-interop-postgres-local-2026-12-05.json) records real-adapter verification of tenant-owned bundle writes/reads and replay isolation. Live object-store IAM policy and cloud deployment evidence remain required.
8. Runtime HTTP path/method inventory matches OpenAPI, every route with an Authorization parameter documents a security requirement, and the public-operation allowlist stays explicit; see [route perimeter evidence](evidence/lumen-openapi-route-perimeter-local-2026-12-05.json).

## Decisions still requiring deployment input

The Lumen web client accepts an access-token provider from its embedding host and requests a token at call time for REST, SSE, and a Contact stream-ticket request. It does not store the token or accept a service secret. The API binds each random 30-second ticket to the verified tenant and principal, stores only its SHA-256 digest, and atomically consumes it once across workers. The browser WebSocket uses that opaque ticket because the browser API cannot set an Authorization header; the bearer access token itself is never put in the WebSocket URL. Reverse proxies must redact ticket query parameters from access logs. Production readiness also depends on configuring and independently verifying the trusted OIDC issuer/audience, authoritative tenant-claim policy, service workload identity, secret rotation/revocation procedures, host-owned browser login/refresh, and private-bucket IAM policy. No provider, tenant mapping, or credential is inferred here.
