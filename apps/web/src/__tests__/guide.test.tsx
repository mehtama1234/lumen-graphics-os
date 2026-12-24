import fs from 'node:fs';
import path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { CLAIMS, GATE_METRICS, MODEL, STEPS } from '../guide/content';
import { MIN_DESKTOP_SCALE, MIN_LABEL_PX, MODEL_LABEL_FS, buildModel, detailCrop } from '../guide/model';
import recorded from './fixtures/guide-api-mock.json';

const SRC_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(SRC_ROOT, '..', '..', '..');
const GUIDE_DIR = path.join(SRC_ROOT, 'guide');
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/g;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const RUN_ROUTES: Record<string, keyof typeof recorded.runs> = {
  '/v1/surface/reconstruct': 'surface',
  '/v1/contact/simulate': 'contact',
  '/v1/shader/evaluate': 'shader',
  '/v1/motion/retarget': 'motion',
  '/v1/twin/verify': 'twin',
};

/** fetch stub that replays responses recorded from the real API in mock worker mode. */
function stubApi(opts: { assets?: unknown; assetsFailOnce?: boolean } = {}) {
  let failed = false;
  const fn = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/v1/health')) return json(recorded.health);
    if (url.endsWith('/v1/assets')) {
      if (opts.assetsFailOnce && !failed) {
        failed = true;
        return new Response('upstream down', { status: 503 });
      }
      return json(opts.assets ?? recorded.assets);
    }
    for (const [route, product] of Object.entries(RUN_ROUTES)) {
      if (url.endsWith(route)) return json(recorded.runs[product]);
    }
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

function renderAt(initial: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initial]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('scale-model engine', () => {
  const focuses = [MODEL.focus, ...STEPS.map((s) => s.part)];

  it('never lets a leader cross a face, assembled, mid-explode or exploded, for every focus part', () => {
    for (const focus of focuses) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        expect(buildModel(MODEL, { t, focus }).crossings, `focus=${focus} t=${t}`).toBe(0);
        expect(buildModel(MODEL, { t, focus, only: focus }).crossings, `crop focus=${focus} t=${t}`).toBe(0);
      }
    }
  });

  it('labels every labelled part and draws exactly one focus part', () => {
    const m = buildModel(MODEL, { t: 0 });
    expect(m.labels.map((l) => l.id).sort()).toEqual(MODEL.parts.filter((p) => p.label).map((p) => p.id).sort());
    expect(m.parts.filter((p) => p.focus).map((p) => p.id)).toEqual([MODEL.focus]);
    expect(m.fbox).not.toBeNull();
  });

  it('keeps label text at 13 px or more at the smallest desktop scale', () => {
    expect(MODEL_LABEL_FS * MIN_DESKTOP_SCALE).toBeGreaterThanOrEqual(13);
    const m = buildModel(MODEL, {});
    for (const l of m.labels) for (const t of l.texts) expect(t.fs).toBeGreaterThanOrEqual(MODEL_LABEL_FS);
  });

  it('draws the phone detail crop at exactly twice the overview scale, label >= 13 px, no crossings', () => {
    // Figure content widths: 360, 390 and 430 px phones minus the 16 px page gutters and 16 px figure padding.
    for (const mw of [296, 326, 366]) {
      for (const focus of focuses) {
        for (const t of [0, 1]) {
          const c = detailCrop(MODEL, { t, focus, mw });
          const at = `mw=${mw} focus=${focus} t=${t}`;
          expect(c.scale, at).toBeCloseTo(c.overviewScale * 2, 6);
          expect(c.viewBox[2] * c.scale, at).toBeLessThanOrEqual(mw - 4);
          expect(c.labelPx, at).toBeGreaterThanOrEqual(MIN_LABEL_PX);
          expect(c.m.crossings, at).toBe(0);
        }
      }
    }
  });
});

describe('design-system compliance', () => {
  const files = fs.readdirSync(GUIDE_DIR, { recursive: true }).map(String);
  const css = files.filter((f) => f.endsWith('.css'));

  it('holds zero hex colour literals anywhere under src/guide', () => {
    for (const f of files.filter((x) => /\.(css|ts|tsx)$/.test(x))) {
      expect(fs.readFileSync(path.join(GUIDE_DIR, f), 'utf-8').match(HEX_COLOR_RE) ?? [], f).toEqual([]);
    }
  });

  it('keeps colour values only in guide-tokens.css, inside @layer sd.tokens and scoped to .guide', () => {
    const tokens = fs.readFileSync(path.join(GUIDE_DIR, 'guide-tokens.css'), 'utf-8');
    expect(tokens).toContain('@layer sd.tokens {');
    expect(tokens).toMatch(/@layer sd\.tokens \{\s*\.guide \{/);
    expect(tokens).not.toContain(':root');
    for (const f of css.filter((x) => x !== 'guide-tokens.css')) {
      const body = fs.readFileSync(path.join(GUIDE_DIR, f), 'utf-8');
      expect(body.match(/\brgba?\(|\bhsla?\(/g) ?? [], f).toEqual([]);
    }
  });

  it('wraps the stylesheet in @layer sd.boards with every selector under .guide, and no gradients or raster images', () => {
    const body = fs.readFileSync(path.join(GUIDE_DIR, 'guide.css'), 'utf-8');
    expect(body).toContain('@layer sd.boards {');
    expect(body).not.toMatch(/gradient\(/);
    expect(body).not.toMatch(/\.(png|jpe?g|gif|webp)\b/);
    const layer = body.slice(body.indexOf('@layer sd.boards {')).replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...layer.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)]
      .map((m) => m[1].trim())
      .filter((s) => s && !/^(from|to|\d+%)$/.test(s));
    for (const sel of selectors) {
      for (const part of sel.split(',')) expect(part.trim(), sel).toMatch(/^\.guide\b/);
    }
  });

  it('does not create a local tokens.css', () => {
    expect(fs.existsSync(path.join(SRC_ROOT, 'styles', 'tokens.css'))).toBe(false);
    expect(fs.existsSync(path.join(GUIDE_DIR, 'tokens.css'))).toBe(false);
  });

  it('self-hosts its fonts under family names that cannot collide with the shared package', () => {
    const body = fs.readFileSync(path.join(GUIDE_DIR, 'guide.css'), 'utf-8');
    const families = [...body.matchAll(/font-family:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(families.length).toBe(6);
    for (const fam of families) expect(fam.startsWith('guide-')).toBe(true);
    for (const src of body.matchAll(/url\('\.\/fonts\/([^']+)'\)/g)) {
      expect(fs.existsSync(path.join(GUIDE_DIR, 'fonts', src[1]))).toBe(true);
    }
  });
});

describe('Guide evidence lines still match the repo', () => {
  /** Strip a leading/trailing ellipsis used to shorten long quotes. */
  const core = (q: string) => q.replace(/^…/, '').replace(/…$/, '');

  it.each(CLAIMS.filter((c) => c.quote && /^[\w./-]+:\d+$/.test(c.src)))('$id quotes $src', (c) => {
    const [file, line] = c.src.split(':');
    const text = fs.readFileSync(path.join(REPO_ROOT, file), 'utf-8').split('\n')[Number(line) - 1] ?? '';
    expect(text).toContain(core(c.quote!));
  });

  it.each(GATE_METRICS)('$product.$metric fixture and limit lines exist', (m) => {
    const [ff, fl] = m.fixture.split(':');
    expect(fs.readFileSync(path.join(REPO_ROOT, ff), 'utf-8').split('\n')[Number(fl) - 1]).toContain(`"${m.metric}"`);
    const [lf, ll] = m.limitSource.split(':');
    const limitLine = fs.readFileSync(path.join(REPO_ROOT, lf), 'utf-8').split('\n')[Number(ll) - 1];
    expect(limitLine).toMatch(m.limitKey ? /=\s*\d/ : new RegExp(m.metric));
  });
});

describe('Guide routes', () => {
  it('keeps Lumen Studio routes untouched and lazy-loads /guide', async () => {
    stubApi();
    renderAt('/guide');
    expect(await screen.findByTestId('guide-root')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-center-stage')).not.toBeInTheDocument();
    const toggle = screen.getByTestId('guide-explode-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveTextContent('exploded');
    for (const svg of document.querySelectorAll('svg.model')) expect(svg.getAttribute('data-cross')).toBe('0');
  });

  it('highlights the part of the opened step on the how-it-works page', async () => {
    stubApi();
    renderAt('/guide/how');
    const step = await screen.findByTestId('guide-step-4');
    fireEvent.click(step);
    expect(step).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/packages\/orchestrator\/dag\.py:80-81/)).toBeVisible();
    const focused = document.querySelector('.fig-desk svg.model g.part.focus');
    expect(focused?.getAttribute('data-part')).toBe('gate');
  });

  it('shows a claim with its file:line and quote on the evidence page', async () => {
    stubApi();
    renderAt('/guide/evidence');
    fireEvent.click(await screen.findByRole('button', { name: /Real GPU worker output/ }));
    const ins = screen.getByTestId('guide-evidence-inspector');
    expect(within(ins).getByText('Source: packages/workers/gpu_worker.py:26')).toBeInTheDocument();
    expect(within(screen.getByTestId('guide-corrected')).getAllByRole('listitem')).toHaveLength(5);
  });

  it('moves between slides with the arrow keys and keeps a phone slide-text block', async () => {
    stubApi();
    renderAt('/guide/deck');
    const count = await screen.findByTestId('guide-deck-count');
    expect(count).toHaveTextContent('1 / 5');
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(count).toHaveTextContent('4 / 5');
    expect(screen.getByTestId('guide-deck-notes')).toHaveTextContent('What is not proven');
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(count).toHaveTextContent('3 / 5');
    expect(screen.getByTestId('guide-deck-full')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('Guide bundle queue (live API state)', () => {
  it('goes from ghost skeleton to live run values, limits and gates read from the API', async () => {
    const fetchMock = stubApi();
    renderAt('/guide/queue');
    expect(screen.getByTestId('guide-queue-loading')).toHaveAttribute('aria-busy', 'true');

    const table = await screen.findByTestId('guide-queue-table');
    const contactRow = await within(table).findByTestId(
      `guide-queue-row-${recorded.runs.contact.evidence_bundle.input_sha256}:energy_drift_pct`,
    );
    // Live worker value (not the golden fixture's 0.42), the limit served by the gate, and its status.
    await within(contactRow).findByText(String(recorded.runs.contact.metrics.energy_drift_pct));
    expect(within(contactRow).getByText('≤ 1')).toBeInTheDocument();
    expect(within(contactRow).getByText('Inv 3 · PASS')).toBeInTheDocument();
    expect(within(contactRow).getByText(/no endpoint · specs\/fixtures\/contact\.json:22/)).toBeInTheDocument();

    const zeroRule = screen.getByTestId(`guide-queue-row-${recorded.runs.contact.evidence_bundle.input_sha256}:max_penetration_mm`);
    expect(within(zeroRule).getByText(/limit not served · packages\/core\/invariants\.py:112/)).toBeInTheDocument();

    const urls = fetchMock.mock.calls.map(([u]) => String(u));
    for (const route of Object.keys(RUN_ROUTES)) expect(urls.some((u) => u.endsWith(route))).toBe(true);
    const runCall = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/v1/contact/simulate'));
    expect(JSON.parse(String(runCall?.[1]?.body))).toEqual({ input_sha256: recorded.runs.contact.evidence_bundle.input_sha256 });

    expect(screen.getByTestId('guide-queue-worker')).toHaveTextContent('mock · API 0.1.0');
    fireEvent.click(within(contactRow).getByRole('button', { name: recorded.assets[1].name }));
    const detail = await screen.findByTestId('guide-queue-detail');
    expect(within(detail).getByText(recorded.runs.contact.evidence_bundle.bundle_sha256)).toBeInTheDocument();
    expect(within(detail).getByText(/needs a service credential/)).toBeInTheDocument();
  });

  it('shows an error with retry when the asset list fails, then recovers', async () => {
    stubApi({ assetsFailOnce: true });
    renderAt('/guide/queue');
    const err = await screen.findByTestId('guide-queue-error');
    expect(err).toHaveAttribute('role', 'alert');
    expect(within(err).getByText(/HTTP 503 on \/v1\/assets/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('guide-queue-retry'));
    expect(await screen.findByTestId('guide-queue-table')).toBeInTheDocument();
  });

  it('shows the empty state when no asset is pinned', async () => {
    stubApi({ assets: [] });
    renderAt('/guide/queue');
    expect(await screen.findByTestId('guide-queue-empty')).toHaveTextContent('No assets pinned yet');
  });

  it('filters rows by search and offers to clear an empty result', async () => {
    stubApi();
    renderAt('/guide/queue');
    await screen.findByTestId('guide-queue-table');
    fireEvent.change(screen.getByTestId('guide-queue-search'), { target: { value: 'frame_time' } });
    await waitFor(() => expect(screen.getByText(/^1 of 9 gate checks$/)).toBeInTheDocument());
    fireEvent.change(screen.getByTestId('guide-queue-search'), { target: { value: 'zzz' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Clear search' }));
    expect(await screen.findByText(/^9 of 9 gate checks$/)).toBeInTheDocument();
  });
});
