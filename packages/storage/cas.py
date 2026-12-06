"""Immutable content-addressed asset blobs for Lumen (local disk or S3/R2)."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Any, Protocol, cast

from packages.core.crypto import is_valid_sha256, sha256_bytes


class BlobStore(Protocol):
    def put_bytes(self, data: bytes) -> tuple[str, str]: ...

    def get_bytes(self, sha256: str) -> bytes | None: ...

    def uri_for(self, sha256: str) -> str: ...


class CasBlobStore:
    """Atomic disk CAS laid out as `<root>/<sha256[:2]>/<sha256>`."""

    def __init__(self, root_dir: str | Path | None = None) -> None:
        if root_dir is not None:
            self.root_dir = Path(root_dir)
        else:
            self.root_dir = Path(os.getenv("LUMEN_CAS_DIR") or "data/cas")
        self.root_dir.mkdir(parents=True, exist_ok=True)

    def _path(self, digest: str) -> Path:
        if not is_valid_sha256(digest):
            raise ValueError(f"Invalid SHA-256 digest: {digest!r}")
        root = self.root_dir.resolve()
        path = (root / digest[:2] / digest).resolve()
        if root not in path.parents:
            raise ValueError("CAS object path escapes configured root.")
        return path

    def put_bytes(self, data: bytes) -> tuple[str, str]:
        digest = sha256_bytes(data)
        path = self._path(digest)
        if path.exists():
            if self.get_bytes(digest) != data:
                raise ValueError(f"Existing local CAS object is corrupt: {digest}")
            return digest, self.uri_for(digest)
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, temp_path = tempfile.mkstemp(prefix=".cas-", dir=str(path.parent))
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temp_path, path)
        except Exception:
            if os.path.exists(temp_path):
                os.unlink(temp_path)
            raise
        return digest, self.uri_for(digest)

    def get_bytes(self, digest: str) -> bytes | None:
        path = self._path(digest)
        if not path.is_file():
            return None
        data = path.read_bytes()
        if sha256_bytes(data) != digest:
            raise ValueError(f"Local CAS integrity check failed: {digest}")
        return data

    def uri_for(self, digest: str) -> str:
        self._path(digest)
        return f"cas://{digest[:2]}/{digest}"


class S3CasBlobStore:
    """S3/R2 CAS; hashes every returned body and refuses inconsistent keys."""

    def __init__(
        self,
        bucket: str,
        *,
        prefix: str = "lumen-cas",
        endpoint_url: str | None = None,
        region_name: str | None = None,
        client: Any | None = None,
    ) -> None:
        if not bucket.strip():
            raise ValueError("LUMEN_S3_BUCKET must be configured for S3 CAS.")
        self.bucket = bucket.strip()
        self.prefix = prefix.strip("/")
        if client is None:
            try:
                import boto3
            except ImportError as exc:
                raise RuntimeError("S3 CAS requires the optional boto3 dependency.") from exc
            client = boto3.client("s3", endpoint_url=endpoint_url, region_name=region_name)
        self._client = client

    def _key(self, digest: str) -> str:
        if not is_valid_sha256(digest):
            raise ValueError(f"Invalid SHA-256 digest: {digest!r}")
        tail = f"{digest[:2]}/{digest}"
        return f"{self.prefix}/{tail}" if self.prefix else tail

    @staticmethod
    def _missing(exc: Exception) -> bool:
        response = getattr(exc, "response", None)
        error = response.get("Error", {}) if isinstance(response, dict) else {}
        return isinstance(error, dict) and str(error.get("Code")) in {"404", "NoSuchKey", "NotFound"}

    @staticmethod
    def _conditional_conflict(exc: Exception) -> bool:
        response = getattr(exc, "response", None)
        if not isinstance(response, dict):
            return False
        error = response.get("Error", {})
        metadata = response.get("ResponseMetadata", {})
        code = str(error.get("Code", "")) if isinstance(error, dict) else ""
        status = metadata.get("HTTPStatusCode") if isinstance(metadata, dict) else None
        return code in {"409", "412", "ConditionalRequestConflict", "PreconditionFailed"} or status in {409, 412}

    def _verify_existing(self, key: str, digest: str, data: bytes) -> bool:
        try:
            existing = self._client.get_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if self._missing(exc):
                return False
            raise
        stored = cast(bytes, existing["Body"].read())
        metadata = existing.get("Metadata", {})
        metadata_digest = metadata.get("sha256") if isinstance(metadata, dict) else None
        if stored != data or sha256_bytes(stored) != digest or (
            metadata_digest is not None and metadata_digest != digest
        ):
            raise ValueError(f"Existing S3 CAS object is corrupt or inconsistent: {key}")
        return True

    def _put_if_absent(self, key: str, digest: str, data: bytes) -> None:
        kwargs = {
            "Bucket": self.bucket,
            "Key": key,
            "Body": data,
            "ContentLength": len(data),
            "Metadata": {"sha256": digest},
            "IfNoneMatch": "*",
        }
        try:
            self._client.put_object(**kwargs)
            return
        except Exception as exc:
            if not self._conditional_conflict(exc):
                raise
            if self._verify_existing(key, digest, data):
                return
        try:
            self._client.put_object(**kwargs)
            return
        except Exception as exc:
            if not self._conditional_conflict(exc):
                raise
            if self._verify_existing(key, digest, data):
                return
            raise ValueError(f"S3 conditional create still conflicted after one retry: {key}") from exc

    def put_bytes(self, data: bytes) -> tuple[str, str]:
        digest = sha256_bytes(data)
        key = self._key(digest)
        try:
            existing = self._client.get_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if not self._missing(exc):
                raise
        else:
            stored = cast(bytes, existing["Body"].read())
            metadata = existing.get("Metadata", {})
            metadata_digest = metadata.get("sha256") if isinstance(metadata, dict) else None
            if stored != data or sha256_bytes(stored) != digest or (
                metadata_digest is not None and metadata_digest != digest
            ):
                raise ValueError(f"Existing S3 CAS object is corrupt or inconsistent: {key}")
            return digest, self.uri_for(digest)
        self._put_if_absent(key, digest, data)
        return digest, self.uri_for(digest)

    def get_bytes(self, digest: str) -> bytes | None:
        key = self._key(digest)
        try:
            response = self._client.get_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if self._missing(exc):
                return None
            raise
        data = cast(bytes, response["Body"].read())
        if sha256_bytes(data) != digest:
            raise ValueError(f"S3 CAS integrity check failed: {key}")
        metadata = response.get("Metadata", {})
        metadata_digest = metadata.get("sha256") if isinstance(metadata, dict) else None
        if metadata_digest is not None and metadata_digest != digest:
            raise ValueError(f"S3 CAS metadata digest mismatch: {key}")
        return data

    def uri_for(self, digest: str) -> str:
        return f"s3://{self.bucket}/{self._key(digest)}"


def create_blob_store() -> BlobStore:
    backend = os.getenv("LUMEN_CAS_BACKEND", "local").strip().lower()
    if backend == "local":
        return CasBlobStore()
    if backend == "s3":
        bucket = os.getenv("LUMEN_S3_BUCKET", "").strip()
        if not bucket:
            raise ValueError("LUMEN_S3_BUCKET is required when LUMEN_CAS_BACKEND=s3.")
        return S3CasBlobStore(
            bucket,
            prefix=os.getenv("LUMEN_S3_PREFIX", "lumen-cas"),
            endpoint_url=os.getenv("LUMEN_S3_ENDPOINT_URL") or None,
            region_name=os.getenv("LUMEN_S3_REGION") or None,
        )
    raise ValueError(f"Unsupported LUMEN_CAS_BACKEND: {backend!r}")
