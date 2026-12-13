import { afterEach, describe, expect, it, vi } from 'vitest';
import { createContactStreamUrl, fetchAssets, isAbortError, setAccessTokenProvider, streamShaderRelight } from '../api/client';
import type {
  ProductResponse,
  ShaderProgressEvent,
  ShaderRequest,
} from '../api/types';

const SAMPLE_REQUEST: ShaderRequest = {
  input_sha256: 'a'.repeat(64),
  spp: 64,
  importance_sampling: true,
  light_azimuth_deg: 45,
  light_elevation_deg: 35,
  exposure: 1.0,
  max_bounces: 4,
};

const SAMPLE_PROGRESS_1: ShaderProgressEvent = {
  pass_index: 1,
  total_passes: 2,
  spp_accumulated: 32,
  frame_time_ms: 8.1,
  flux_error_pct: 1.2,
  rmse: 0.042,
};

const SAMPLE_PROGRESS_2: ShaderProgressEvent = {
  pass_index: 2,
  total_passes: 2,
  spp_accumulated: 64,
  frame_time_ms: 7.4,
  flux_error_pct: 0.4,
  rmse: 0.018,
};

const SAMPLE_COMPLETE: ProductResponse = {
  product: 'shader',
  gate_status: 'PASS',
  gate_evaluations: [
    {
      invariant_id: 4,
      name: 'shader_energy_and_frame_budget',
      passed: true,
      gate_status: 'PASS',
      reasons: ['All shader invariants satisfied'],
      details: { frame_time_ms: 7.4 },
    },
  ],
  cache_hit: false,
  metrics: {
    flux_error_pct: 0.4,
    frame_time_ms: 7.4,
    rmse: 0.018,
  },
  evidence_bundle: {
    schema_version: '1.0.0',
    run_id: 'run-shader-test-001',
    product: 'shader',
    input_sha256: 'a'.repeat(64),
    bundle_sha256: 'c'.repeat(64),
    fundamental_limit: 'sample_support',
    model_id: 'mock-graphics-worker-v1',
    params_hash: 'e'.repeat(64),
    c2pa_verified: true,
    gate_status: 'PASS',
    review_status: 'draft_awaiting_meaning_review',
    claims_allowed: false,
    siggraph_trace: {
      pillar: 'Pillar 3: Differentiable Shading',
      subtheme: 'Neural Lightfield Relighting',
      lab_receipt: 'lab_03_neural_shader_receipt.json',
      source_sha256: 'd'.repeat(64),
    },
    metrics: {
      flux_error_pct: 0.4,
      frame_time_ms: 7.4,
      rmse: 0.018,
    },
  },
};

function makeChunkedSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

afterEach(() => {
  setAccessTokenProvider(null);
  vi.restoreAllMocks();
});

describe('API access token provider', () => {
  it('exchanges the host token for an opaque Contact stream ticket', async () => {
    setAccessTokenProvider(() => 'host-owned-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ticket: 'opaque-one-use-ticket', expires_in: 30 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const url = await createContactStreamUrl();

    expect(url).toContain('/v1/contact/stream?ticket=opaque-one-use-ticket');
    const [, options] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer host-owned-token');
  });

  it('adds a fresh provider token to REST requests without persisting it', async () => {
    setAccessTokenProvider(vi.fn().mockResolvedValue('short-lived-user-token'));
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );

    await fetchAssets();

    const [, options] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer short-lived-user-token');
    expect(localStorage.length).toBe(0);
  });

  it('omits Authorization when the provider has no token', async () => {
    const provider = vi.fn().mockResolvedValue(null);
    setAccessTokenProvider(provider);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );

    await fetchAssets();
    expect(new Headers(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
    expect(provider).toHaveBeenCalledOnce();
  });
});

describe('isAbortError', () => {
  it('returns true for DOMException AbortError and Error with name AbortError', () => {
    expect(isAbortError(new DOMException('Aborted', 'AbortError'))).toBe(true);
    expect(
      isAbortError(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
    ).toBe(true);
  });

  it('returns false for ordinary Error and non-error values', () => {
    expect(isAbortError(new Error('Network failure'))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError('AbortError')).toBe(false);
  });
});

describe('streamShaderRelight SSE parser', () => {
  it('parses standard CRLF (\\r\\n\\r\\n) SSE framing', async () => {
    const payload =
      `event: progress\r\ndata: ${JSON.stringify(SAMPLE_PROGRESS_1)}\r\n\r\n` +
      `event: progress\r\ndata: ${JSON.stringify(SAMPLE_PROGRESS_2)}\r\n\r\n` +
      `event: complete\r\ndata: ${JSON.stringify(SAMPLE_COMPLETE)}\r\n\r\n`;

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeChunkedSseResponse([payload]),
    );

    const progressEvents: ShaderProgressEvent[] = [];
    let completed: ProductResponse | null = null;

    await streamShaderRelight(SAMPLE_REQUEST, {
      onProgress: (ev) => progressEvents.push(ev),
      onComplete: (res) => {
        completed = res;
      },
    });

    expect(progressEvents).toHaveLength(2);
    expect(progressEvents[0]?.pass_index).toBe(1);
    expect(progressEvents[1]?.pass_index).toBe(2);
    expect(completed).toEqual(SAMPLE_COMPLETE);
  });

  it('parses split CRLF (\\r at end of chunk 1, \\n\\r\\n at start of chunk 2) across chunks', async () => {
    const chunk1 = `event: progress\r\ndata: ${JSON.stringify(SAMPLE_PROGRESS_1)}\r`;
    const chunk2 = `\n\r\nevent: progress\r\ndata: ${JSON.stringify(SAMPLE_PROGRESS_2)}\r\n\r`;
    const chunk3 = `\nevent: complete\r\ndata: ${JSON.stringify(SAMPLE_COMPLETE)}\r\n\r\n`;

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeChunkedSseResponse([chunk1, chunk2, chunk3]),
    );

    const progressEvents: ShaderProgressEvent[] = [];
    let completed: ProductResponse | null = null;

    await streamShaderRelight(SAMPLE_REQUEST, {
      onProgress: (ev) => progressEvents.push(ev),
      onComplete: (res) => {
        completed = res;
      },
    });

    expect(progressEvents).toHaveLength(2);
    expect(progressEvents[0]?.pass_index).toBe(1);
    expect(progressEvents[1]?.pass_index).toBe(2);
    expect(completed).toEqual(SAMPLE_COMPLETE);
  });

  it('parses LF split mid-JSON across chunks and flushes trailing EOF block without final blank line', async () => {
    const progressJson = JSON.stringify(SAMPLE_PROGRESS_1);
    const splitPoint = Math.floor(progressJson.length / 2);

    const chunk1 = `event: progress\ndata: ${progressJson.slice(0, splitPoint)}`;
    const chunk2 = `${progressJson.slice(splitPoint)}\n\nevent: complete\ndata: ${JSON.stringify(SAMPLE_COMPLETE)}`;

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      makeChunkedSseResponse([chunk1, chunk2]),
    );

    const progressEvents: ShaderProgressEvent[] = [];
    let completed: ProductResponse | null = null;

    await streamShaderRelight(SAMPLE_REQUEST, {
      onProgress: (ev) => progressEvents.push(ev),
      onComplete: (res) => {
        completed = res;
      },
    });

    expect(progressEvents).toHaveLength(1);
    expect(progressEvents[0]).toEqual(SAMPLE_PROGRESS_1);
    expect(completed).toEqual(SAMPLE_COMPLETE);
  });

  it('handles AbortController mid-stream cancellation cleanly', async () => {
    const controller = new AbortController();
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>(
      {
        pull(streamController) {
          if (controller.signal.aborted) {
            streamController.error(
              new DOMException('Stream aborted', 'AbortError'),
            );
            return;
          }
          streamController.enqueue(
            encoder.encode(
              `event: progress\r\ndata: ${JSON.stringify(SAMPLE_PROGRESS_1)}\r\n\r\n`,
            ),
          );
        },
      },
      { highWaterMark: 0 },
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    );

    const progressEvents: ShaderProgressEvent[] = [];
    let completed: ProductResponse | null = null;
    let caughtError: unknown = null;

    try {
      await streamShaderRelight(
        SAMPLE_REQUEST,
        {
          onProgress: (ev) => {
            progressEvents.push(ev);
            controller.abort();
          },
          onComplete: (res) => {
            completed = res;
          },
        },
        controller.signal,
      );
    } catch (err) {
      caughtError = err;
    }

    expect(progressEvents).toHaveLength(1);
    expect(completed).toBeNull();
    expect(isAbortError(caughtError)).toBe(true);
  });

  it('calls POST /v1/surface/procedural-csg with ADR-004 payload and parses response', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          gate_status: 'PASS',
          ast_safe: true,
          assembly_connected: true,
          script_sha256: 'a'.repeat(64),
          evidence_bundle: {
            schema_version: '1.0.0',
            run_id: 'run-csg-1',
            product: 'surface',
            input_sha256: 'b'.repeat(64),
            bundle_sha256: 'c'.repeat(64),
            fundamental_limit: 'information',
            model_id: 'lumen-procedural-csg-v1',
            params_hash: 'd'.repeat(64),
            c2pa_verified: true,
            gate_status: 'PASS',
            review_status: 'draft_awaiting_meaning_review',
            claims_allowed: false,
            metrics: { gate_reason: 'csg_mates_and_invariant2_verified' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const { evaluateProceduralCsg } = await import('../api/client');
    const res = await evaluateProceduralCsg({
      input_sha256: 'b'.repeat(64),
      csg_script: 'base = cylinder(r=10, h=4)',
      parts: ['base'],
      mates: [],
      non_manifold_edges: 0,
      brdf_energy_max: 0.91,
    });

    expect(res.gate_status).toBe('PASS');
    expect(res.ast_safe).toBe(true);
    expect(res.assembly_connected).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain('/v1/surface/procedural-csg');
    expect(init?.method).toBe('POST');
  });
});
