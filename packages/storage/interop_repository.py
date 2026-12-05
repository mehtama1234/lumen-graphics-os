"""Durable Evidence Bundle and idempotent interop response repository."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from packages.core.crypto import canonical_json, is_valid_sha256, verify_evidence_bundle


class IdempotencyConflict(ValueError):
    """Raised when an idempotency key is reused for a different request."""


class InteropRepository:
    """Persist Lumen chain results using Postgres in deployment or SQLite in local tests."""

    def __init__(self, dsn: str | None = None) -> None:
        self._dsn = dsn or "sqlite:///./data/lumen-interop.sqlite3"
        self._postgres = self._dsn.startswith(("postgresql://", "postgres://"))
        if not self._postgres:
            if not self._dsn.startswith("sqlite:///"):
                raise ValueError("Lumen interop storage DSN must use postgresql:// or sqlite:///")
            self._sqlite_path = self._dsn.removeprefix("sqlite:///")
            if self._sqlite_path != ":memory:":
                Path(self._sqlite_path).parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    @contextmanager
    def _connection(self) -> Iterator[Any]:
        connection: Any
        if self._postgres:
            import psycopg

            connection = psycopg.connect(self._dsn)
        else:
            connection = sqlite3.connect(self._sqlite_path, timeout=30)
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def _initialize(self) -> None:
        statements: tuple[str, ...]
        if self._postgres:
            statements = (
                """CREATE TABLE IF NOT EXISTS lumen_evidence_bundles (
                    bundle_sha256 CHAR(64) PRIMARY KEY,
                    run_id TEXT NOT NULL,
                    product TEXT NOT NULL,
                    input_sha256 CHAR(64) NOT NULL,
                    parent_bundle_sha256 CHAR(64),
                    bundle_json JSONB NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )""",
                """CREATE TABLE IF NOT EXISTS lumen_interop_idempotency (
                    idempotency_key TEXT PRIMARY KEY,
                    request_sha256 CHAR(64) NOT NULL,
                    response_json JSONB NOT NULL,
                    caller_principal_id TEXT NOT NULL DEFAULT 'sightline-graphics-service',
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )""",
                "ALTER TABLE lumen_interop_idempotency ADD COLUMN IF NOT EXISTS caller_principal_id TEXT NOT NULL DEFAULT 'sightline-graphics-service'",
                """CREATE TABLE IF NOT EXISTS lumen_tenant_evidence_bundles (
                    tenant_id TEXT NOT NULL,
                    bundle_sha256 CHAR(64) NOT NULL,
                    run_id TEXT NOT NULL,
                    product TEXT NOT NULL,
                    input_sha256 CHAR(64) NOT NULL,
                    parent_bundle_sha256 CHAR(64),
                    bundle_json JSONB NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    PRIMARY KEY (tenant_id, bundle_sha256)
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_tenant_evidence_parent_idx ON lumen_tenant_evidence_bundles(tenant_id, parent_bundle_sha256)",
                "CREATE INDEX IF NOT EXISTS lumen_tenant_evidence_input_idx ON lumen_tenant_evidence_bundles(tenant_id, input_sha256)",
                """CREATE TABLE IF NOT EXISTS lumen_tenant_interop_idempotency (
                    tenant_id TEXT NOT NULL,
                    idempotency_key TEXT NOT NULL,
                    request_sha256 CHAR(64) NOT NULL,
                    response_json JSONB NOT NULL,
                    caller_principal_id TEXT NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    PRIMARY KEY (tenant_id, idempotency_key)
                )""",
                """INSERT INTO lumen_tenant_evidence_bundles
                   (tenant_id, bundle_sha256, run_id, product, input_sha256,
                    parent_bundle_sha256, bundle_json, created_at)
                   SELECT 'unassigned', bundle_sha256, run_id, product, input_sha256,
                    parent_bundle_sha256, bundle_json, created_at FROM lumen_evidence_bundles
                   ON CONFLICT (tenant_id, bundle_sha256) DO NOTHING""",
                """CREATE TABLE IF NOT EXISTS lumen_assets (
                    asset_order BIGSERIAL UNIQUE,
                    payload_sha256 CHAR(64) PRIMARY KEY,
                    asset_json JSONB NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )""",
                """CREATE TABLE IF NOT EXISTS lumen_tenant_assets (
                    asset_order BIGSERIAL UNIQUE,
                    tenant_id TEXT NOT NULL,
                    payload_sha256 CHAR(64) NOT NULL,
                    asset_json JSONB NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    PRIMARY KEY (tenant_id, payload_sha256)
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_tenant_assets_order_idx ON lumen_tenant_assets(tenant_id, asset_order)",
                """CREATE TABLE IF NOT EXISTS lumen_contact_stream_tickets (
                    ticket_sha256 CHAR(64) PRIMARY KEY,
                    tenant_id TEXT NOT NULL,
                    principal_id TEXT NOT NULL,
                    expires_at DOUBLE PRECISION NOT NULL
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_contact_ticket_expiry_idx ON lumen_contact_stream_tickets(expires_at)",
                """INSERT INTO lumen_tenant_assets (tenant_id, payload_sha256, asset_json)
                   SELECT 'unassigned', payload_sha256, asset_json FROM lumen_assets
                   ON CONFLICT (tenant_id, payload_sha256) DO NOTHING""",
                "CREATE INDEX IF NOT EXISTS lumen_evidence_parent_idx ON lumen_evidence_bundles(parent_bundle_sha256)",
                "CREATE INDEX IF NOT EXISTS lumen_evidence_input_idx ON lumen_evidence_bundles(input_sha256)",
            )
        else:
            statements = (
                """CREATE TABLE IF NOT EXISTS lumen_evidence_bundles (
                    bundle_sha256 TEXT PRIMARY KEY,
                    run_id TEXT NOT NULL,
                    product TEXT NOT NULL,
                    input_sha256 TEXT NOT NULL,
                    parent_bundle_sha256 TEXT,
                    bundle_json TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )""",
                """CREATE TABLE IF NOT EXISTS lumen_interop_idempotency (
                    idempotency_key TEXT PRIMARY KEY,
                    request_sha256 TEXT NOT NULL,
                    response_json TEXT NOT NULL,
                    caller_principal_id TEXT NOT NULL DEFAULT 'sightline-graphics-service',
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )""",
                """CREATE TABLE IF NOT EXISTS lumen_tenant_evidence_bundles (
                    tenant_id TEXT NOT NULL,
                    bundle_sha256 TEXT NOT NULL,
                    run_id TEXT NOT NULL,
                    product TEXT NOT NULL,
                    input_sha256 TEXT NOT NULL,
                    parent_bundle_sha256 TEXT,
                    bundle_json TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (tenant_id, bundle_sha256)
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_tenant_evidence_parent_idx ON lumen_tenant_evidence_bundles(tenant_id, parent_bundle_sha256)",
                "CREATE INDEX IF NOT EXISTS lumen_tenant_evidence_input_idx ON lumen_tenant_evidence_bundles(tenant_id, input_sha256)",
                """CREATE TABLE IF NOT EXISTS lumen_tenant_interop_idempotency (
                    tenant_id TEXT NOT NULL,
                    idempotency_key TEXT NOT NULL,
                    request_sha256 TEXT NOT NULL,
                    response_json TEXT NOT NULL,
                    caller_principal_id TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (tenant_id, idempotency_key)
                )""",
                """INSERT OR IGNORE INTO lumen_tenant_evidence_bundles
                   (tenant_id, bundle_sha256, run_id, product, input_sha256,
                    parent_bundle_sha256, bundle_json, created_at)
                   SELECT 'unassigned', bundle_sha256, run_id, product, input_sha256,
                    parent_bundle_sha256, bundle_json, created_at FROM lumen_evidence_bundles""",
                """CREATE TABLE IF NOT EXISTS lumen_assets (
                    asset_order INTEGER PRIMARY KEY AUTOINCREMENT,
                    payload_sha256 TEXT NOT NULL UNIQUE,
                    asset_json TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )""",
                """CREATE TABLE IF NOT EXISTS lumen_tenant_assets (
                    asset_order INTEGER PRIMARY KEY AUTOINCREMENT,
                    tenant_id TEXT NOT NULL,
                    payload_sha256 TEXT NOT NULL,
                    asset_json TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE (tenant_id, payload_sha256)
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_tenant_assets_order_idx ON lumen_tenant_assets(tenant_id, asset_order)",
                """CREATE TABLE IF NOT EXISTS lumen_contact_stream_tickets (
                    ticket_sha256 TEXT PRIMARY KEY,
                    tenant_id TEXT NOT NULL,
                    principal_id TEXT NOT NULL,
                    expires_at REAL NOT NULL
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_contact_ticket_expiry_idx ON lumen_contact_stream_tickets(expires_at)",
                """INSERT OR IGNORE INTO lumen_tenant_assets (tenant_id, payload_sha256, asset_json)
                   SELECT 'unassigned', payload_sha256, asset_json FROM lumen_assets""",
                "CREATE INDEX IF NOT EXISTS lumen_evidence_parent_idx ON lumen_evidence_bundles(parent_bundle_sha256)",
                "CREATE INDEX IF NOT EXISTS lumen_evidence_input_idx ON lumen_evidence_bundles(input_sha256)",
            )
        with self._connection() as connection:
            for statement in statements:
                connection.execute(statement)
            if not self._postgres:
                columns = {
                    str(row[1])
                    for row in connection.execute(
                        "PRAGMA table_info(lumen_interop_idempotency)"
                    ).fetchall()
                }
                if "caller_principal_id" not in columns:
                    connection.execute(
                        "ALTER TABLE lumen_interop_idempotency ADD COLUMN "
                        "caller_principal_id TEXT NOT NULL "
                        "DEFAULT 'sightline-graphics-service'"
                    )
            connection.execute(
                """INSERT INTO lumen_tenant_interop_idempotency
                   (tenant_id, idempotency_key, request_sha256, response_json,
                    caller_principal_id, created_at)
                   SELECT 'unassigned', idempotency_key, request_sha256, response_json,
                    caller_principal_id, created_at FROM lumen_interop_idempotency
                   ON CONFLICT (tenant_id, idempotency_key) DO NOTHING"""
                if self._postgres
                else """INSERT OR IGNORE INTO lumen_tenant_interop_idempotency
                   (tenant_id, idempotency_key, request_sha256, response_json,
                    caller_principal_id, created_at)
                   SELECT 'unassigned', idempotency_key, request_sha256, response_json,
                    caller_principal_id, created_at FROM lumen_interop_idempotency"""
            )

    @staticmethod
    def _decode_json(value: Any) -> dict[str, Any]:
        return value if isinstance(value, dict) else json.loads(str(value))

    def issue_contact_stream_ticket(
        self, ticket_sha256: str, tenant_id: str, principal_id: str, expires_at: float
    ) -> None:
        if not is_valid_sha256(ticket_sha256) or not tenant_id or tenant_id == "unassigned":
            raise ValueError("Contact stream tickets require a digest and assigned tenant.")
        with self._connection() as connection:
            connection.execute(
                "DELETE FROM lumen_contact_stream_tickets WHERE expires_at <= %s"
                if self._postgres
                else "DELETE FROM lumen_contact_stream_tickets WHERE expires_at <= ?",
                (expires_at - 60,),
            )
            connection.execute(
                """INSERT INTO lumen_contact_stream_tickets
                   (ticket_sha256, tenant_id, principal_id, expires_at) VALUES (%s, %s, %s, %s)"""
                if self._postgres
                else """INSERT INTO lumen_contact_stream_tickets
                   (ticket_sha256, tenant_id, principal_id, expires_at) VALUES (?, ?, ?, ?)""",
                (ticket_sha256, tenant_id, principal_id, expires_at),
            )

    def consume_contact_stream_ticket(
        self, ticket_sha256: str, *, now: float
    ) -> tuple[str, str] | None:
        """Atomically consume a ticket once, including when API workers race."""
        if not is_valid_sha256(ticket_sha256):
            return None
        with self._connection() as connection:
            row = connection.execute(
                """DELETE FROM lumen_contact_stream_tickets
                   WHERE ticket_sha256 = %s AND expires_at > %s
                   RETURNING tenant_id, principal_id"""
                if self._postgres
                else """DELETE FROM lumen_contact_stream_tickets
                   WHERE ticket_sha256 = ? AND expires_at > ?
                   RETURNING tenant_id, principal_id""",
                (ticket_sha256, now),
            ).fetchone()
        return (str(row[0]), str(row[1])) if row else None

    def get_response(
        self,
        idempotency_key: str,
        request_sha256: str,
        *,
        tenant_id: str,
        caller_principal_id: str = "sightline-graphics-service",
    ) -> dict[str, Any] | None:
        if not tenant_id or tenant_id == "unassigned":
            return None
        with self._connection() as connection:
            row = connection.execute(
                "SELECT request_sha256, response_json, caller_principal_id "
                "FROM lumen_tenant_interop_idempotency WHERE tenant_id = %s AND idempotency_key = %s"
                if self._postgres
                else "SELECT request_sha256, response_json, caller_principal_id "
                "FROM lumen_tenant_interop_idempotency WHERE tenant_id = ? AND idempotency_key = ?",
                (tenant_id, idempotency_key),
            ).fetchone()
        if row is None:
            return None
        if str(row[0]).strip() != request_sha256 or str(row[2]) != caller_principal_id:
            raise IdempotencyConflict(
                "Idempotency-Key was already used with a different request or service principal."
            )
        return self._decode_json(row[1])

    def save_chain(
        self,
        idempotency_key: str,
        request_sha256: str,
        response: dict[str, Any],
        bundles: list[dict[str, Any]],
        *,
        tenant_id: str,
        caller_principal_id: str = "sightline-graphics-service",
    ) -> dict[str, Any]:
        """Atomically save output bundles and replayable response; return canonical stored response."""
        if not tenant_id or tenant_id == "unassigned":
            raise ValueError("Interop writes require an assigned tenant scope.")
        for bundle in bundles:
            if not is_valid_sha256(bundle.get("bundle_sha256")):
                raise ValueError("Cannot persist a bundle without a valid digest.")
        response_text = canonical_json(response)
        with self._connection() as connection:
            if self._postgres:
                from psycopg.types.json import Jsonb

                connection.execute(
                    """INSERT INTO lumen_tenant_interop_idempotency
                       (tenant_id, idempotency_key, request_sha256, response_json, caller_principal_id)
                       VALUES (%s, %s, %s, %s, %s)
                       ON CONFLICT (tenant_id, idempotency_key) DO NOTHING""",
                    (tenant_id, idempotency_key, request_sha256, Jsonb(response), caller_principal_id),
                )
                stored = connection.execute(
                    "SELECT request_sha256, response_json, caller_principal_id "
                    "FROM lumen_tenant_interop_idempotency WHERE tenant_id = %s AND idempotency_key = %s",
                    (tenant_id, idempotency_key),
                ).fetchone()
                if (
                    str(stored[0]).strip() != request_sha256
                    or str(stored[2]) != caller_principal_id
                ):
                    raise IdempotencyConflict(
                        "Idempotency-Key was already used with a different request or service principal."
                    )
                canonical_response = self._decode_json(stored[1])
                for bundle in bundles:
                    connection.execute(
                        """INSERT INTO lumen_tenant_evidence_bundles
                           (tenant_id, bundle_sha256, run_id, product, input_sha256, parent_bundle_sha256, bundle_json)
                           VALUES (%s, %s, %s, %s, %s, %s, %s)
                           ON CONFLICT (tenant_id, bundle_sha256) DO NOTHING""",
                        (
                            tenant_id, bundle["bundle_sha256"], bundle["run_id"], bundle["product"],
                            bundle["input_sha256"], bundle.get("parent_bundle_sha256"), Jsonb(bundle),
                        ),
                    )
            else:
                connection.execute(
                    "INSERT OR IGNORE INTO lumen_tenant_interop_idempotency "
                    "(tenant_id, idempotency_key, request_sha256, response_json, caller_principal_id) "
                    "VALUES (?, ?, ?, ?, ?)",
                    (tenant_id, idempotency_key, request_sha256, response_text, caller_principal_id),
                )
                stored = connection.execute(
                    "SELECT request_sha256, response_json, caller_principal_id "
                    "FROM lumen_tenant_interop_idempotency WHERE tenant_id = ? AND idempotency_key = ?",
                    (tenant_id, idempotency_key),
                ).fetchone()
                if stored[0] != request_sha256 or stored[2] != caller_principal_id:
                    raise IdempotencyConflict(
                        "Idempotency-Key was already used with a different request or service principal."
                    )
                canonical_response = self._decode_json(stored[1])
                for bundle in bundles:
                    connection.execute(
                        """INSERT OR IGNORE INTO lumen_tenant_evidence_bundles
                           (tenant_id, bundle_sha256, run_id, product, input_sha256, parent_bundle_sha256, bundle_json)
                           VALUES (?, ?, ?, ?, ?, ?, ?)""",
                        (
                            tenant_id, bundle["bundle_sha256"], bundle["run_id"], bundle["product"],
                            bundle["input_sha256"], bundle.get("parent_bundle_sha256"), canonical_json(bundle),
                        ),
                    )
        return canonical_response

    def get_bundle(self, bundle_sha256: str, *, tenant_id: str) -> dict[str, Any] | None:
        if not tenant_id or tenant_id == "unassigned":
            return None
        if not is_valid_sha256(bundle_sha256):
            return None
        with self._connection() as connection:
            row = connection.execute(
                "SELECT bundle_json FROM lumen_tenant_evidence_bundles WHERE tenant_id = %s AND bundle_sha256 = %s"
                if self._postgres
                else "SELECT bundle_json FROM lumen_tenant_evidence_bundles WHERE tenant_id = ? AND bundle_sha256 = ?",
                (tenant_id, bundle_sha256),
            ).fetchone()
        return self._decode_json(row[0]) if row else None

    def get_verified_bundle_lineage(
        self, bundle_sha256: str, *, tenant_id: str
    ) -> list[dict[str, Any]] | None:
        """Read and re-verify a bundle and every stored ancestor from root to leaf."""
        expected_digest = bundle_sha256
        visited: set[str] = set()
        leaf_to_root: list[dict[str, Any]] = []
        for _ in range(32):
            if not is_valid_sha256(expected_digest) or expected_digest in visited:
                return None
            bundle = self.get_bundle(expected_digest, tenant_id=tenant_id)
            if bundle is None:
                return None
            valid, _errors = verify_evidence_bundle(bundle)
            if not valid or bundle.get("bundle_sha256") != expected_digest:
                return None
            visited.add(expected_digest)
            leaf_to_root.append(bundle)
            parent_digest = bundle.get("parent_bundle_sha256")
            if parent_digest is None:
                return list(reversed(leaf_to_root))
            if not isinstance(parent_digest, str):
                return None
            expected_digest = parent_digest
        return None

    def save_asset(self, asset: dict[str, Any], *, tenant_id: str) -> dict[str, Any]:
        """Persist an asset row within a tenant; the first tenant-local record is canonical."""
        if not tenant_id or tenant_id == "unassigned":
            raise ValueError("Asset writes require an assigned tenant scope.")
        digest = asset.get("payload_sha256")
        if not is_valid_sha256(digest):
            raise ValueError("Cannot persist an asset without a valid payload SHA-256.")
        with self._connection() as connection:
            if self._postgres:
                from psycopg.types.json import Jsonb

                connection.execute(
                    "INSERT INTO lumen_tenant_assets (tenant_id, payload_sha256, asset_json) VALUES (%s, %s, %s) ON CONFLICT (tenant_id, payload_sha256) DO NOTHING",
                    (tenant_id, digest, Jsonb(asset)),
                )
                row = connection.execute(
                    "SELECT asset_json FROM lumen_tenant_assets WHERE tenant_id = %s AND payload_sha256 = %s",
                    (tenant_id, digest),
                ).fetchone()
            else:
                connection.execute(
                    "INSERT OR IGNORE INTO lumen_tenant_assets (tenant_id, payload_sha256, asset_json) VALUES (?, ?, ?)",
                    (tenant_id, digest, canonical_json(asset)),
                )
                row = connection.execute(
                    "SELECT asset_json FROM lumen_tenant_assets WHERE tenant_id = ? AND payload_sha256 = ?",
                    (tenant_id, digest),
                ).fetchone()
        if row is None:
            raise RuntimeError("Asset index insert completed without a readable row.")
        return self._decode_json(row[0])

    def get_asset(self, payload_sha256: str, *, tenant_id: str) -> dict[str, Any] | None:
        if not tenant_id or tenant_id == "unassigned":
            return None
        if not is_valid_sha256(payload_sha256):
            return None
        with self._connection() as connection:
            row = connection.execute(
                "SELECT asset_json FROM lumen_tenant_assets WHERE tenant_id = %s AND payload_sha256 = %s"
                if self._postgres
                else "SELECT asset_json FROM lumen_tenant_assets WHERE tenant_id = ? AND payload_sha256 = ?",
                (tenant_id, payload_sha256),
            ).fetchone()
        return self._decode_json(row[0]) if row else None

    def list_assets(self, *, tenant_id: str) -> list[dict[str, Any]]:
        if not tenant_id or tenant_id == "unassigned":
            return []
        with self._connection() as connection:
            rows = connection.execute(
                "SELECT asset_json FROM lumen_tenant_assets WHERE tenant_id = %s ORDER BY asset_order"
                if self._postgres
                else "SELECT asset_json FROM lumen_tenant_assets WHERE tenant_id = ? ORDER BY asset_order",
                (tenant_id,),
            ).fetchall()
        return [self._decode_json(row[0]) for row in rows]
