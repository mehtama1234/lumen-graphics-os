from __future__ import annotations

from io import BytesIO

import pytest

from packages.core.crypto import sha256_bytes
from packages.storage.cas import CasBlobStore, S3CasBlobStore, create_blob_store


class MissingKey(Exception):
    response = {"Error": {"Code": "NoSuchKey"}}


class ConditionalWriteConflict(Exception):
    response = {"Error": {"Code": "PreconditionFailed"}, "ResponseMetadata": {"HTTPStatusCode": 412}}


class RetryableWriteConflict(Exception):
    response = {"Error": {"Code": "ConditionalRequestConflict"}, "ResponseMetadata": {"HTTPStatusCode": 409}}


class MemoryS3:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, dict[str, str]]] = {}

    def get_object(self, *, Bucket: str, Key: str) -> dict[str, object]:
        del Bucket
        if Key not in self.objects:
            raise MissingKey()
        data, metadata = self.objects[Key]
        return {"Body": BytesIO(data), "Metadata": metadata}

    def put_object(
        self,
        *,
        Bucket: str,
        Key: str,
        Body: bytes,
        ContentLength: int,
        Metadata: dict[str, str],
        IfNoneMatch: str,
    ) -> None:
        del Bucket
        assert IfNoneMatch == "*"
        assert len(Body) == ContentLength
        if Key in self.objects:
            raise ConditionalWriteConflict()
        self.objects[Key] = (Body, Metadata)


def test_local_cas_persists_and_checks_digest(tmp_path) -> None:
    cas = CasBlobStore(tmp_path / "cas")
    payload = b"lumen local cas"
    digest, uri = cas.put_bytes(payload)
    assert digest == sha256_bytes(payload)
    assert uri == f"cas://{digest[:2]}/{digest}"
    assert cas.put_bytes(payload) == (digest, uri)
    assert cas.get_bytes(digest) == payload

    path = tmp_path / "cas" / digest[:2] / digest
    path.write_bytes(b"tampered")
    with pytest.raises(ValueError, match="integrity check failed"):
        cas.get_bytes(digest)


def test_s3_cas_is_content_addressed_and_rejects_corruption() -> None:
    client = MemoryS3()
    cas = S3CasBlobStore("lumen-assets", prefix="tenant-a", client=client)
    payload = b"openusd scene bytes"
    digest, uri = cas.put_bytes(payload)
    assert uri == f"s3://lumen-assets/tenant-a/{digest[:2]}/{digest}"
    assert cas.get_bytes(digest) == payload
    assert cas.put_bytes(payload) == (digest, uri)

    key = f"tenant-a/{digest[:2]}/{digest}"
    client.objects[key] = (b"tampered", {"sha256": digest})
    with pytest.raises(ValueError, match="integrity check failed"):
        cas.get_bytes(digest)
    with pytest.raises(ValueError, match="corrupt or inconsistent"):
        cas.put_bytes(payload)


def test_s3_cas_conditional_create_checks_concurrent_object() -> None:
    payload = b"same concurrent content"
    digest = sha256_bytes(payload)

    class RacingMemoryS3(MemoryS3):
        def __init__(self, concurrent_body: bytes) -> None:
            super().__init__()
            self.concurrent_body = concurrent_body

        def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentLength: int, Metadata: dict[str, str], IfNoneMatch: str) -> None:
            del Body, ContentLength, Metadata
            assert IfNoneMatch == "*"
            self.objects[Key] = (self.concurrent_body, {"sha256": sha256_bytes(self.concurrent_body)})
            raise ConditionalWriteConflict()

    same_client = RacingMemoryS3(payload)
    same_cas = S3CasBlobStore("lumen-assets", client=same_client)
    assert same_cas.put_bytes(payload) == (digest, same_cas.uri_for(digest))

    corrupt_client = RacingMemoryS3(b"different bytes")
    corrupt_cas = S3CasBlobStore("lumen-assets", client=corrupt_client)
    with pytest.raises(ValueError, match="corrupt or inconsistent"):
        corrupt_cas.put_bytes(payload)

    class RetryableMemoryS3(MemoryS3):
        def __init__(self) -> None:
            super().__init__()
            self.put_attempts = 0

        def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentLength: int, Metadata: dict[str, str], IfNoneMatch: str) -> None:
            self.put_attempts += 1
            if self.put_attempts == 1:
                raise RetryableWriteConflict()
            super().put_object(
                Bucket=Bucket, Key=Key, Body=Body, ContentLength=ContentLength,
                Metadata=Metadata, IfNoneMatch=IfNoneMatch,
            )

    retry_client = RetryableMemoryS3()
    retry_cas = S3CasBlobStore("lumen-assets", client=retry_client)
    assert retry_cas.put_bytes(payload) == (digest, retry_cas.uri_for(digest))
    assert retry_client.put_attempts == 2


def test_blob_store_configuration_defaults_local_and_rejects_bad_s3(monkeypatch) -> None:
    monkeypatch.delenv("LUMEN_CAS_BACKEND", raising=False)
    assert isinstance(create_blob_store(), CasBlobStore)

    monkeypatch.setenv("LUMEN_CAS_BACKEND", "s3")
    monkeypatch.delenv("LUMEN_S3_BUCKET", raising=False)
    with pytest.raises(ValueError, match="LUMEN_S3_BUCKET is required"):
        create_blob_store()

    monkeypatch.setenv("LUMEN_CAS_BACKEND", "other")
    with pytest.raises(ValueError, match="Unsupported LUMEN_CAS_BACKEND"):
        create_blob_store()
