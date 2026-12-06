from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread

from fastapi.testclient import TestClient
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from apps.api.main import create_app
from packages.observability.tracing import configure_request_tracing


def test_request_tracing_is_disabled_without_otlp_endpoint(monkeypatch) -> None:
    monkeypatch.delenv("OTEL_EXPORTER_OTLP_ENDPOINT", raising=False)
    app = create_app("mock")
    assert configure_request_tracing(app, "test-service") is None


def test_exported_request_span_has_only_safe_route_metadata() -> None:
    exporter = InMemorySpanExporter()
    app = create_app("mock")
    shutdown = configure_request_tracing(app, "lumen-test", exporter=exporter)
    assert shutdown is not None
    try:
        with TestClient(app) as client:
            response = client.get(
                "/v1/research/trace/surface?private_query=DO_NOT_EXPORT_QUERY",
                headers={
                    "Authorization": "Bearer DO_NOT_EXPORT_TOKEN",
                    "traceparent": "00-11111111111111111111111111111111-2222222222222222-01",
                },
            )
        assert response.status_code == 200
        spans = exporter.get_finished_spans()
        assert len(spans) == 1
        span = spans[0]
        attributes = dict(span.attributes or {})
        assert attributes["http.request.method"] == "GET"
        assert attributes["http.route"] == "/v1/research/trace/{product}"
        assert attributes["http.response.status_code"] == 200
        serialized = repr((span.name, attributes, span.resource.attributes))
        assert "DO_NOT_EXPORT" not in serialized
        assert "private_query" not in serialized
        assert "Authorization" not in attributes
        assert "url.query" not in attributes
        assert span.resource.attributes["service.name"] == "lumen-test"
        assert span.context.trace_id == int("1" * 32, 16)
        assert span.parent is not None
        assert span.parent.span_id == int("2" * 16, 16)
    finally:
        shutdown()


def test_graphics_chain_exports_timed_gate_spans_for_each_lumen_stage(tmp_path) -> None:
    from tests.integration.test_interop import INTEROP_TOKEN, _client, _sightline_bundle

    exporter = InMemorySpanExporter()
    client = _client(tmp_path)
    shutdown = configure_request_tracing(client.app, "lumen-test", exporter=exporter)
    assert shutdown is not None
    try:
        response = client.post(
            "/v1/interop/sightline-graphics-chain",
            json={"sightline_bundle": _sightline_bundle()},
            headers={
                "Authorization": f"Bearer {INTEROP_TOKEN}",
                "Idempotency-Key": "observability-stage-spans-01",
            },
        )
        assert response.status_code == 200, response.text
        stages = {}
        for span in exporter.get_finished_spans():
            if span.name != "pipeline.stage":
                continue
            stage = (span.attributes or {}).get("fleet.stage")
            if isinstance(stage, str):
                stages[stage] = span
        assert set(stages) == {"surface", "contact", "shader", "motion", "twin"}
        for span in stages.values():
            attributes = span.attributes or {}
            assert attributes.get("fleet.outcome") == "completed"
            gate_status = attributes.get("fleet.gate.status")
            assert isinstance(gate_status, str)
            assert gate_status in {
                "PASS",
                "GATED_BLOCKED",
                "CALIBRATION_REQUIRED",
                "SAFE_HOLD",
            }
            assert span.start_time is not None
            assert span.end_time is not None
            assert span.end_time >= span.start_time
    finally:
        shutdown()


def test_configured_otlp_http_exporter_delivers_a_trace(monkeypatch) -> None:
    received = Event()
    requests: list[tuple[str, str, bytes]] = []

    class CollectorHandler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            requests.append((self.path, self.headers.get("Content-Type", ""), body))
            self.send_response(200)
            self.end_headers()
            received.set()

        def log_message(self, _format: str, *_args: object) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", 0), CollectorHandler)
    server_thread = Thread(target=server.serve_forever, daemon=True)
    server_thread.start()
    monkeypatch.setenv(
        "OTEL_EXPORTER_OTLP_ENDPOINT",
        f"http://127.0.0.1:{server.server_port}",
    )
    monkeypatch.setenv("OTEL_SERVICE_NAME", "lumen-otlp-test")
    app = create_app("mock")
    try:
        with TestClient(app) as client:
            assert client.get("/v1/health").status_code == 200
        assert received.wait(3.0)
        assert len(requests) == 1
        path, content_type, body = requests[0]
        assert path.endswith("/v1/traces")
        assert content_type.startswith("application/x-protobuf")
        assert body
    finally:
        server.shutdown()
        server.server_close()
        server_thread.join(timeout=2.0)
