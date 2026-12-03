"""Durable Evidence Bundle and idempotent interop response repository."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from packages.core.crypto import canonical_json, is_valid_sha256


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
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )""",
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
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                )""",
                "CREATE INDEX IF NOT EXISTS lumen_evidence_parent_idx ON lumen_evidence_bundles(parent_bundle_sha256)",
                "CREATE INDEX IF NOT EXISTS lumen_evidence_input_idx ON lumen_evidence_bundles(input_sha256)",
            )
        with self._connection() as connection:
            for statement in statements:
                connection.execute(statement)

    @staticmethod
    def _decode_json(value: Any) -> dict[str, Any]:
        return value if isinstance(value, dict) else json.loads(str(value))

    def get_response(self, idempotency_key: str, request_sha256: str) -> dict[str, Any] | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT request_sha256, response_json FROM lumen_interop_idempotency WHERE idempotency_key = %s"
                if self._postgres
                else "SELECT request_sha256, response_json FROM lumen_interop_idempotency WHERE idempotency_key = ?",
                (idempotency_key,),
            ).fetchone()
        if row is None:
            return None
        if str(row[0]).strip() != request_sha256:
            raise IdempotencyConflict("Idempotency-Key was already used with a different request.")
        return self._decode_json(row[1])

    def save_chain(
        self,
        idempotency_key: str,
        request_sha256: str,
        response: dict[str, Any],
        bundles: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """Atomically save output bundles and replayable response; return canonical stored response."""
        for bundle in bundles:
            if not is_valid_sha256(bundle.get("bundle_sha256")):
                raise ValueError("Cannot persist a bundle without a valid digest.")
        response_text = canonical_json(response)
        with self._connection() as connection:
            if self._postgres:
                from psycopg.types.json import Jsonb

                connection.execute(
                    """INSERT INTO lumen_interop_idempotency
                       (idempotency_key, request_sha256, response_json) VALUES (%s, %s, %s)
                       ON CONFLICT (idempotency_key) DO NOTHING""",
                    (idempotency_key, request_sha256, Jsonb(response)),
                )
                stored = connection.execute(
                    "SELECT request_sha256, response_json FROM lumen_interop_idempotency WHERE idempotency_key = %s",
                    (idempotency_key,),
                ).fetchone()
                if str(stored[0]).strip() != request_sha256:
                    raise IdempotencyConflict("Idempotency-Key was already used with a different request.")
                canonical_response = self._decode_json(stored[1])
                for bundle in bundles:
                    connection.execute(
                        """INSERT INTO lumen_evidence_bundles
                           (bundle_sha256, run_id, product, input_sha256, parent_bundle_sha256, bundle_json)
                           VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT (bundle_sha256) DO NOTHING""",
                        (
                            bundle["bundle_sha256"], bundle["run_id"], bundle["product"],
                            bundle["input_sha256"], bundle.get("parent_bundle_sha256"), Jsonb(bundle),
                        ),
                    )
            else:
                connection.execute(
                    "INSERT OR IGNORE INTO lumen_interop_idempotency (idempotency_key, request_sha256, response_json) VALUES (?, ?, ?)",
                    (idempotency_key, request_sha256, response_text),
                )
                stored = connection.execute(
                    "SELECT request_sha256, response_json FROM lumen_interop_idempotency WHERE idempotency_key = ?",
                    (idempotency_key,),
                ).fetchone()
                if stored[0] != request_sha256:
                    raise IdempotencyConflict("Idempotency-Key was already used with a different request.")
                canonical_response = self._decode_json(stored[1])
                for bundle in bundles:
                    connection.execute(
                        """INSERT OR IGNORE INTO lumen_evidence_bundles
                           (bundle_sha256, run_id, product, input_sha256, parent_bundle_sha256, bundle_json)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        (
                            bundle["bundle_sha256"], bundle["run_id"], bundle["product"],
                            bundle["input_sha256"], bundle.get("parent_bundle_sha256"), canonical_json(bundle),
                        ),
                    )
        return canonical_response

    def get_bundle(self, bundle_sha256: str) -> dict[str, Any] | None:
        if not is_valid_sha256(bundle_sha256):
            return None
        with self._connection() as connection:
            row = connection.execute(
                "SELECT bundle_json FROM lumen_evidence_bundles WHERE bundle_sha256 = %s"
                if self._postgres
                else "SELECT bundle_json FROM lumen_evidence_bundles WHERE bundle_sha256 = ?",
                (bundle_sha256,),
            ).fetchone()
        return self._decode_json(row[0]) if row else None
