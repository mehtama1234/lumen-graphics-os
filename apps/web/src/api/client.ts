import type {
  AdaptiveCsgRequest,
  AdaptiveCsgResponse,
  AssetRecord,
  ContactRequest,
  CreateAssetRequest,
  CsgSkillBankResponse,
  HealthResponse,
  MotionRequest,
  ProceduralCsgRequest,
  ProceduralCsgResponse,
  ProductName,
  ProductResponse,
  ResearchTraceResponse,
  ShaderProgressEvent,
  ShaderRequest,
  SurfaceRequest,
  TwinRequest,
} from './types';

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8000';

/**
 * The embedding application owns OIDC login and refresh. The studio only asks
 * for an access token at request time; it never persists credentials or knows
 * a client secret. A BFF can provide the same seam with a short-lived token.
 */
export type AccessTokenProvider = () => string | null | Promise<string | null>;

let accessTokenProvider: AccessTokenProvider | null = null;

export function setAccessTokenProvider(provider: AccessTokenProvider | null): void {
  accessTokenProvider = provider;
}

async function requestHeaders(headers?: HeadersInit): Promise<Headers> {
  const result = new Headers(headers);
  if (!result.has('Authorization') && accessTokenProvider) {
    const token = await accessTokenProvider();
    if (token) result.set('Authorization', `Bearer ${token}`);
  }
  return result;
}

export function getWsBaseUrl(apiBase: string = API_BASE_URL): string {
  if (apiBase.startsWith('https://')) {
    return apiBase.replace(/^https:\/\//, 'wss://');
  }
  if (apiBase.startsWith('http://')) {
    return apiBase.replace(/^http:\/\//, 'ws://');
  }
  return apiBase;
}

export function getContactStreamUrl(): string {
  return `${getWsBaseUrl(API_BASE_URL)}/v1/contact/stream`;
}

export async function createContactStreamUrl(): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/v1/contact/stream-ticket`, {
    method: 'POST',
    headers: await requestHeaders({ Accept: 'application/json' }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} on /v1/contact/stream-ticket: ${text || response.statusText}`);
  }
  const { ticket } = (await response.json()) as { ticket?: unknown };
  if (typeof ticket !== 'string' || !ticket) {
    throw new Error('Contact stream ticket response is invalid.');
  }
  return `${getContactStreamUrl()}?ticket=${encodeURIComponent(ticket)}`;
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException || err instanceof Error) &&
    err.name === 'AbortError'
  );
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = await requestHeaders({
    'Content-Type': 'application/json',
    ...(options.headers ?? {}),
  });
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} on ${path}: ${text || response.statusText}`);
  }
  return (await response.json()) as T;
}

export function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/v1/health', { method: 'GET', signal });
}

export function fetchAssets(signal?: AbortSignal): Promise<AssetRecord[]> {
  return requestJson<AssetRecord[]>('/v1/assets', { method: 'GET', signal });
}

export function createAsset(
  payload: CreateAssetRequest,
  signal?: AbortSignal,
): Promise<AssetRecord> {
  return requestJson<AssetRecord>('/v1/assets', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchResearchTrace(
  product: ProductName,
  signal?: AbortSignal,
): Promise<ResearchTraceResponse> {
  return requestJson<ResearchTraceResponse>(`/v1/research/trace/${product}`, {
    method: 'GET',
    signal,
  });
}

export function reconstructSurface(
  payload: SurfaceRequest,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  return requestJson<ProductResponse>('/v1/surface/reconstruct', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function simulateContact(
  payload: ContactRequest,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  return requestJson<ProductResponse>('/v1/contact/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function evaluateShader(
  payload: ShaderRequest,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  return requestJson<ProductResponse>('/v1/shader/evaluate', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function retargetMotion(
  payload: MotionRequest,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  return requestJson<ProductResponse>('/v1/motion/retarget', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function verifyTwin(
  payload: TwinRequest,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  return requestJson<ProductResponse>('/v1/twin/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export const PRODUCT_RUN_PATHS: Record<ProductName, string> = {
  surface: '/v1/surface/reconstruct',
  contact: '/v1/contact/simulate',
  shader: '/v1/shader/evaluate',
  motion: '/v1/motion/retarget',
  twin: '/v1/twin/verify',
};

/**
 * Run a product pipeline on a pinned asset with the API's own default
 * parameters (only `input_sha256` is sent), so the caller never restates
 * server defaults.
 */
export function runProductWithDefaults(
  product: ProductName,
  inputSha256: string,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  return requestJson<ProductResponse>(PRODUCT_RUN_PATHS[product], {
    method: 'POST',
    body: JSON.stringify({ input_sha256: inputSha256 }),
    signal,
  });
}

export function evaluateProceduralCsg(
  payload: ProceduralCsgRequest,
  signal?: AbortSignal,
): Promise<ProceduralCsgResponse> {
  return requestJson<ProceduralCsgResponse>('/v1/surface/procedural-csg', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function evaluateAdaptiveCsg(
  payload: AdaptiveCsgRequest,
  signal?: AbortSignal,
): Promise<AdaptiveCsgResponse> {
  return requestJson<AdaptiveCsgResponse>('/v1/surface/adaptive-csg', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export function fetchCsgSkillBank(signal?: AbortSignal): Promise<CsgSkillBankResponse> {
  return requestJson<CsgSkillBankResponse>('/v1/surface/skill-bank', {
    method: 'GET',
    signal,
  });
}

export interface ShaderStreamCallbacks {
  onProgress: (event: ShaderProgressEvent) => void;
  onComplete: (response: ProductResponse) => void;
}

function dispatchSseBlock(
  rawBlock: string,
  callbacks: ShaderStreamCallbacks,
): void {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (dataLines.length === 0) return;
  const payloadText = dataLines.join('\n');
  if (!payloadText) return;

  const parsed = JSON.parse(payloadText) as unknown;
  if (eventName === 'progress') {
    callbacks.onProgress(parsed as ShaderProgressEvent);
  } else if (eventName === 'complete') {
    callbacks.onComplete(parsed as ProductResponse);
  }
}

export async function streamShaderRelight(
  payload: ShaderRequest,
  callbacks: ShaderStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const headers = await requestHeaders({
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  });
  const response = await fetch(`${API_BASE_URL}/v1/shader/relight`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} on /v1/shader/relight: ${text || response.statusText}`);
  }

  if (!response.body) {
    const fallback = await evaluateShader(payload, signal);
    callbacks.onComplete(fallback);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const drainBlocks = () => {
    let sepIndex = buffer.indexOf('\n\n');
    while (sepIndex !== -1) {
      const block = buffer.slice(0, sepIndex).trim();
      buffer = buffer.slice(sepIndex + 2);
      if (block.length > 0) {
        dispatchSseBlock(block, callbacks);
      }
      sepIndex = buffer.indexOf('\n\n');
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
      drainBlocks();
    }

    buffer = (buffer + decoder.decode()).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    drainBlocks();

    const tail = buffer.trim();
    if (tail.length > 0) {
      dispatchSseBlock(tail, callbacks);
    }
  } finally {
    reader.releaseLock();
  }
}
