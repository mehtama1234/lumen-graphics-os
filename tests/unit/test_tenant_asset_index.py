from __future__ import annotations

import json
import sqlite3

import pytest

from packages.storage.interop_repository import InteropRepository


def test_asset_index_is_tenant_scoped_for_duplicate_digests(tmp_path) -> None:
    repository = InteropRepository(f"sqlite:///{tmp_path / 'tenant-assets.sqlite3'}")
    digest = "a" * 64
    tenant_a = {"payload_sha256": digest, "name": "Tenant A scene"}
    tenant_b = {"payload_sha256": digest, "name": "Tenant B scene"}

    assert repository.save_asset(tenant_a, tenant_id="tenant-a") == tenant_a
    assert repository.save_asset(tenant_b, tenant_id="tenant-b") == tenant_b
    assert repository.get_asset(digest, tenant_id="tenant-a") == tenant_a
    assert repository.get_asset(digest, tenant_id="tenant-b") == tenant_b
    assert repository.get_asset(digest, tenant_id="tenant-c") is None
    assert repository.list_assets(tenant_id="tenant-a") == [tenant_a]
    assert repository.list_assets(tenant_id="tenant-b") == [tenant_b]


def test_legacy_assets_migrate_to_unassigned_and_are_not_queryable(tmp_path) -> None:
    database = tmp_path / "legacy-assets.sqlite3"
    dsn = f"sqlite:///{database}"
    InteropRepository(dsn)
    legacy = {"payload_sha256": "b" * 64, "name": "Legacy, owner unknown"}
    with sqlite3.connect(database) as connection:
        connection.execute(
            "INSERT INTO lumen_assets (payload_sha256, asset_json) VALUES (?, ?)",
            (legacy["payload_sha256"], json.dumps(legacy, sort_keys=True, separators=(",", ":"))),
        )

    migrated = InteropRepository(dsn)
    digest = str(legacy["payload_sha256"])
    assert migrated.get_asset(digest, tenant_id="tenant-a") is None
    assert migrated.get_asset(digest, tenant_id="tenant-b") is None
    assert migrated.list_assets(tenant_id="tenant-a") == []
    assert migrated.list_assets(tenant_id="unassigned") == []
    with pytest.raises(ValueError, match="assigned tenant scope"):
        migrated.save_asset(legacy, tenant_id="unassigned")
    with sqlite3.connect(database) as connection:
        row = connection.execute(
            "SELECT tenant_id FROM lumen_tenant_assets WHERE payload_sha256 = ?",
            (digest,),
        ).fetchone()
    assert row == ("unassigned",)
