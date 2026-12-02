"""Content-addressed asset store pre-seeded with the 5 golden Zero-GPU fixture assets."""

from __future__ import annotations

import base64
import binascii
from typing import Final

from packages.core.c2pa import sign_c2pa_manifest
from packages.core.crypto import sha256_bytes
from packages.core.models import AssetCreateRequest, AssetKind, AssetRecord

_GOLDEN_ASSETS: Final[list[tuple[str, AssetKind, str, str]]] = [
    (
        "Golden Ceramic Vessel (Surface)",
        "mesh",
        "b48a79852af20863cd49758a74ac560aa620ba8a0f8bb856306c2b23379b235e",
        "usd://lumen/golden/surface.usda",
    ),
    (
        "Golden IPC Stiff Cloth Rig (Contact)",
        "scene",
        "524a16b42d4f72fcc7f3d1f22d127f0b7456cde1ad7b6f54dc2834c8a91efb9d",
        "usd://lumen/golden/contact.usda",
    ),
    (
        "Golden Gaussian Lamp Studio (Shader)",
        "material",
        "23f6bb17e7f3eb41f38741ee488e968964e24d221bf963f84c9b27da8cadb7e8",
        "usd://lumen/golden/shader.usda",
    ),
    (
        "Golden 5-Bone FK Avatar (Motion)",
        "motion",
        "ef943cd176f9259de59d90cdf76f62c3f92291b0401973418b9e3f630657dc5e",
        "usd://lumen/golden/motion.usda",
    ),
    (
        "Golden Factory OpenUSD Twin (Twin)",
        "twin",
        "65020098db1a54453e5a58c542cba71e3e62d227447dcfdd4c033e60e4901934",
        "usd://lumen/golden/twin.usda",
    ),
]


class ContentAddressedAssetStore:
    """In-memory content-addressed asset registry keyed by payload_sha256."""

    def __init__(self) -> None:
        self._assets: dict[str, AssetRecord] = {}
        self._seed_golden_assets()

    def _seed_golden_assets(self) -> None:
        for name, kind, payload_sha256, openusd_uri in _GOLDEN_ASSETS:
            manifest = sign_c2pa_manifest(
                payload_sha256,
                actions=["c2pa.created", "lumen.golden.seeded"],
                metadata={"name": name, "kind": kind, "openusd_uri": openusd_uri},
            )
            self._assets[payload_sha256] = AssetRecord(
                asset_id=f"asset-{payload_sha256[:12]}",
                name=name,
                kind=kind,
                payload_sha256=payload_sha256,
                openusd_uri=openusd_uri,
                c2pa_manifest=manifest,
            )

    def list_assets(self) -> list[AssetRecord]:
        return list(self._assets.values())

    def get_asset(self, payload_sha256: str) -> AssetRecord | None:
        return self._assets.get(payload_sha256)

    def register_asset(self, request: AssetCreateRequest) -> AssetRecord:
        if request.content_base64 is not None:
            try:
                raw_bytes = base64.b64decode(request.content_base64, validate=True)
            except (binascii.Error, ValueError) as exc:
                raise ValueError(f"Invalid base64 payload: {exc}") from exc
        elif request.payload_text is not None:
            raw_bytes = request.payload_text.encode("utf-8")
        else:
            raw_bytes = f"{request.name}:{request.kind}".encode()

        payload_sha256 = sha256_bytes(raw_bytes)
        openusd_uri = (
            request.openusd_uri
            or f"usd://lumen/assets/{request.kind}/{payload_sha256[:12]}.usda"
        )
        manifest = sign_c2pa_manifest(
            payload_sha256,
            actions=["c2pa.created", "lumen.asset.pinned"],
            metadata={
                "name": request.name,
                "kind": request.kind,
                "openusd_uri": openusd_uri,
            },
        )
        record = AssetRecord(
            asset_id=f"asset-{payload_sha256[:12]}",
            name=request.name,
            kind=request.kind,
            payload_sha256=payload_sha256,
            openusd_uri=openusd_uri,
            c2pa_manifest=manifest,
        )
        self._assets[payload_sha256] = record
        return record
