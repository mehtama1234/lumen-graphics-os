# System Design — Backend (`packages/*` & `apps/api`)

## 1. Package Architecture

The Python 3.12 backend mirrors the modular, offline-deterministic architecture of `sightline-vision-os` with pure-Python stdlib math kernels (no GPU or native C/CUDA build dependencies required for CI):

| Package | Responsibility |
|---|---|
| `packages/core/` | Pydantic v2 models (`models.py`), canonical JSON + SHA-256 Evidence Bundle crypto (`crypto.py`), offline HMAC-SHA256 C2PA signer/verifier (`c2pa.py`), and all 6 non-compensatory Invariant Gate evaluators (`invariants.py`). |
| `packages/orchestrator/` | `DeterministicDagOrchestrator` (`dag.py`): validates 64-hex `input_sha256` on entry, memoizes worker outputs by `(input_sha256, model_version, params_hash)`, and **unconditionally** executes the non-compensatory `gate_check` even on cache hits. |
| `packages/workers/` | Abstract `GraphicsWorker` (`base.py`), deterministic Zero-GPU `MockGraphicsWorker` (`mock_worker.py`) grounded in SIGGRAPH 2026 `lab01`–`lab08`, production `GpuGraphicsWorker` seam (`gpu_worker.py`), and `LUMEN_WORKER_MODE=mock\|gpu` factory (`factory.py`). |
| `packages/products/` | Five product pipelines (`surface`, `contact`, `shader`, `motion`, `twin`) plus offline `research_trace.py` embedding all 8 SIGGRAPH 2026 pinned SHA-256 hashes, 5-Rung Why-Ladders, and MML everyday words. |
| `apps/api/` | Content-addressed `AssetStore` (`store.py`, pre-seeded on startup with the 5 golden fixture assets) and FastAPI application (`main.py`) exposing REST, SSE, and 60 Hz WebSocket endpoints. |

## 2. Canonical Evidence Bundle & C2PA Provenance

Every product pipeline emits a canonical `EvidenceBundle` (`schema_version = "1.0.0"`):

```python
canonical = json.dumps(
    {k: v for k, v in doc.items() if k != "bundle_sha256" and v is not None},
    sort_keys=True,
    separators=(",", ":"),
)
bundle_sha256 = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
```

- `POST /v1/assets` computes `payload_sha256`, signs a deterministic offline HMAC-SHA256 `C2PAManifest` (using `LUMEN_C2PA_SECRET`, defaulting to a deterministic dev/CI key), and returns `201 Created`.
- `evaluate_invariant_1(bundle)` verifies 64-hex `input_sha256`, `params_hash`, `bundle_sha256`, canonical hash recomputation, `c2pa_verified is True`, valid `fundamental_limit`, and truthful `review_status` / `claims_allowed` fields.

## 3. Streaming Contracts

### Progressive Relighting SSE (`POST /v1/shader/relight`)
- Returns `StreamingResponse(..., media_type="text/event-stream")` with `Cache-Control: no-cache`, `Connection: keep-alive`, and `X-Accel-Buffering: no`.
- Emits deterministic progressive render passes (`event: progress`) carrying `pass_index`, `total_passes`, `spp_accumulated`, `frame_time_ms`, `flux_error_pct`, `rmse`, and `preview_grid`.
- Terminates with `event: complete` containing the final metrics, `gate_status`, `gate_evaluations`, `cache_hit`, and canonical `evidence_bundle`.

### 60 Hz Contact Telemetry WebSocket (`WS /v1/contact/stream`)
- Runs at `CONTACT_TICK_SECONDS = 1.0 / 60.0` (60 Hz).
- Drains queued inbound JSON control messages (`use_ipc_barrier`, `stiffness`, `dt`, `reset`) non-blockingly before stepping the solver.
- Emits frames strictly validated against `specs/contracts/ws-render-telemetry.schema.json` (`additionalProperties: false`).
- Handles `WebSocketDisconnect` cleanly without leaking tasks or logging unhandled tracebacks.

## 4. Quality Gates

- `pytest specs/acceptance/test_invariants.py -v` — verifies all 6 Graphics OS Invariants against golden fixtures and live pipelines.
- `pytest tests/ -v` — unit + FastAPI TestClient integration tests (REST, SSE, 60 Hz WS, cache hit vs. gate enforcement).
- `ruff check packages apps tests` & `mypy packages apps` — 0 warnings/errors.
