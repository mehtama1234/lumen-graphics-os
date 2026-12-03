"""Independent validation of the cross-platform fleet spatial contract."""

from __future__ import annotations

import hashlib
import json
import math
import struct
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import jsonschema

_SCHEMA_PATH = (
    Path(__file__).resolve().parents[2] / "specs" / "contracts" / "fleet-spatial-v1.schema.json"
)
_SCHEMA_DOCUMENT = json.loads(_SCHEMA_PATH.read_text(encoding="utf-8"))


class SpatialContractError(ValueError):
    """Raised when a source Evidence Bundle lacks trusted spatial metadata."""


def verify_spatial_contract(bundle: dict[str, Any]) -> None:
    """Validate units, frame identity, transform bytes, and calibration before graphics work."""
    contract = bundle.get("spatial_contract")
    if not isinstance(contract, dict):
        raise SpatialContractError("spatial_contract is required for metric graphics interop")
    try:
        validator = jsonschema.Draft202012Validator(
            _SCHEMA_DOCUMENT,
            format_checker=jsonschema.FormatChecker(),
        )
        validator.validate(contract)
    except jsonschema.ValidationError as exc:
        raise SpatialContractError(f"fleet-spatial-v1 schema violation: {exc.message}") from exc
    if contract.get("contract_version") != "fleet-spatial-v1":
        raise SpatialContractError("unsupported spatial contract version")
    source_sha = contract.get("source_asset_sha256")
    if source_sha != bundle.get("input_sha256"):
        raise SpatialContractError(
            "spatial contract source digest does not match Evidence Bundle input"
        )
    dimensions = contract.get("pixel_dimensions")
    if not (
        isinstance(dimensions, list)
        and len(dimensions) == 2
        and all(type(value) is int and value > 0 for value in dimensions)
    ):
        raise SpatialContractError("pixel_dimensions must contain positive width and height")
    if not isinstance(contract.get("frame_id"), str) or not contract["frame_id"].strip():
        raise SpatialContractError("frame_id is required")
    if not isinstance(contract.get("task_frame_id"), str) or not contract["task_frame_id"].strip():
        raise SpatialContractError("task_frame_id is required")
    if contract.get("up_axis") not in {"X", "Y", "Z"}:
        raise SpatialContractError("up_axis must be X, Y, or Z")
    if contract.get("handedness") not in {"left", "right"}:
        raise SpatialContractError("handedness must be left or right")
    meters_per_unit = contract.get("meters_per_unit")
    if (
        not isinstance(meters_per_unit, (int, float))
        or isinstance(meters_per_unit, bool)
        or not math.isfinite(meters_per_unit)
        or meters_per_unit <= 0
    ):
        raise SpatialContractError("meters_per_unit must be finite and positive")
    uncertainty = contract.get("calibration_uncertainty_m")
    if (
        not isinstance(uncertainty, (int, float))
        or isinstance(uncertainty, bool)
        or not math.isfinite(uncertainty)
        or uncertainty < 0
    ):
        raise SpatialContractError("calibration_uncertainty_m must be finite and non-negative")
    transform = contract.get("transform_to_task_frame")
    if (
        not isinstance(transform, dict)
        or transform.get("encoding") != "4x4-row-major-f64-le"
        or transform.get("direction") != "source_to_task"
    ):
        raise SpatialContractError("transform encoding and source_to_task direction are required")
    matrix = transform.get("matrix")
    if (
        not isinstance(matrix, list)
        or len(matrix) != 16
        or any(
            not isinstance(value, (int, float))
            or isinstance(value, bool)
            or not math.isfinite(value)
            for value in matrix
        )
    ):
        raise SpatialContractError("transform matrix must contain sixteen finite numbers")
    digest = hashlib.sha256(struct.pack("<16d", *matrix)).hexdigest()
    if transform.get("sha256") != digest:
        raise SpatialContractError("transform matrix digest mismatch")
    if any(abs(a - b) > 1e-9 for a, b in zip(matrix[12:16], [0.0, 0.0, 0.0, 1.0], strict=True)):
        raise SpatialContractError("transform matrix must be affine")
    rows = [matrix[index : index + 4] for index in (0, 4, 8, 12)]
    work = [row[:] for row in rows]
    for column in range(4):
        pivot = max(range(column, 4), key=lambda row: abs(work[row][column]))
        if abs(work[pivot][column]) < 1e-12:
            raise SpatialContractError("transform matrix must be invertible")
        if pivot != column:
            work[column], work[pivot] = work[pivot], work[column]
        divisor = work[column][column]
        for row in range(column + 1, 4):
            factor = work[row][column] / divisor
            for index in range(column + 1, 4):
                work[row][index] -= factor * work[column][index]
    if (
        not isinstance(contract.get("calibration_id"), str)
        or not contract["calibration_id"].strip()
    ):
        raise SpatialContractError("calibration_id is required")
    expiration = contract.get("calibration_valid_until_utc")
    if not isinstance(expiration, str):
        raise SpatialContractError("calibration_valid_until_utc is required")
    try:
        expires_at = datetime.fromisoformat(expiration.replace("Z", "+00:00"))
    except ValueError as exc:
        raise SpatialContractError("calibration expiration must be RFC3339") from exc
    if expires_at.tzinfo is None or expires_at.utcoffset() is None:
        raise SpatialContractError("calibration expiration must include a timezone")
    if expires_at.astimezone(UTC) <= datetime.now(UTC):
        raise SpatialContractError("calibration has expired")
