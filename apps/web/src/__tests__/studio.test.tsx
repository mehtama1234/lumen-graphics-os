import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { ProvenanceInspector } from '../components/ProvenanceInspector';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type { EvidenceBundle, ResearchTraceResponse } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';

const SAMPLE_BUNDLE_SHA =
  'c7150a71a50a4b2dc2cd9b67c24a717cf9eb1ed07cbe71578046745377a17e94';

const SAMPLE_BUNDLE: EvidenceBundle = {
  schema_version: '1.0.0',
  run_id: 'run-surface-a167b676',
  product: 'surface',
  input_sha256: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
  bundle_sha256: SAMPLE_BUNDLE_SHA,
  fundamental_limit: 'information',
  model_id: 'lumen-mock-surface-v1',
  params_hash: 'a167b67631169934223449906d47a77d9e22b616e884c2a7449924dfae0de925',
  c2pa_verified: true,
  gate_status: 'PASS',
  review_status: 'draft_awaiting_meaning_review',
  claims_allowed: false,
  openusd_uri: 'usd://lumen/golden/surface.usda',
  siggraph_trace: {
    pillar: 'geometry-and-surface-truth + inverse-capture-and-materials',
    subtheme: 'Area-Locked Laplacian Meshing & Multi-Angle OpenPBR SVBRDF Separation',
    lab_receipt:
      'lab01_geometry_and_surface_truth.py + lab04_inverse_capture_and_materials.py',
    source_sha256:
      'e61374c1cc6cc9009207e5020f5a90c3e9be0c31f02f23b61df710fee92715a8',
  },
};

const SAMPLE_TRACE: ResearchTraceResponse = {
  product: 'surface',
  binding_fundamental_limit: 'information',
  pillars: [
    {
      pillar: 'geometry-and-surface-truth',
      lab_receipt: 'lab01_geometry_and_surface_truth.py',
      source_sha256:
        'e61374c1cc6cc9009207e5020f5a90c3e9be0c31f02f23b61df710fee92715a8',
    },
  ],
  why_ladder: {
    what_changed: 'Area-locked Laplacian smoothing paired with multi-angle BRDF separation.',
    why_it_helps: 'Rescaling preserves volume while multiple light angles decouple albedo and gloss.',
    why_that_matters: 'A single photo lacks enough clues to separate shape, paint, and light.',
    fundamental_limit: 'information',
    simple_picture: 'Tilting a painted mug under a lamp separates white glare from blue paint.',
    disproof_test: 'Disable area lock or drop to one view and verify area shrinkage or BRDF error.',
  },
  everyday_words: ['shape', 'paint', 'shine', 'angle', 'size'],
  review_status: 'draft_awaiting_meaning_review',
  claims_allowed: false,
};

function renderWithProviders(initialPath = '/surface') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Lumen Studio Shell & Provenance Inspector', () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = 'research-light';
    useStudioStore.setState({
      theme: 'research-light',
      activeProduct: 'surface',
      assets: [],
      activeAssetSha: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
      activeGateStatus: 'PASS',
      activeGateEvaluations: [],
      activeBundle: SAMPLE_BUNDLE,
      activeCacheHit: false,
      inspectorOpen: false,
      inspectorTab: 'provenance',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/v1/health')) {
          return new Response(
            JSON.stringify({ status: 'ok', worker_mode: 'mock', version: '0.1.0' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/v1/assets')) {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/v1/research/trace/')) {
          return new Response(JSON.stringify(SAMPLE_TRACE), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/v1/surface/reconstruct')) {
          return new Response(
            JSON.stringify({
              product: 'surface',
              metrics: {
                non_manifold_edges: 0,
                brdf_energy_max: 0.8,
                area_ratio: 1.0,
                roughness: 0.0151,
                albedo: 0.45,
                specular: 0.35,
              },
              gate_status: 'PASS',
              gate_evaluations: [],
              cache_hit: false,
              evidence_bundle: SAMPLE_BUNDLE,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders 5 product nav links and toggles research-light <-> research-dark theme', async () => {
    renderWithProviders('/surface');

    expect(screen.getByTestId('nav-surface')).toBeInTheDocument();
    expect(screen.getByTestId('nav-contact')).toBeInTheDocument();
    expect(screen.getByTestId('nav-shader')).toBeInTheDocument();
    expect(screen.getByTestId('nav-motion')).toBeInTheDocument();
    expect(screen.getByTestId('nav-twin')).toBeInTheDocument();

    const toggle = screen.getByTestId('theme-toggle');
    expect(document.documentElement.dataset.theme).toBe('research-light');

    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('research-dark');

    fireEvent.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('research-light');

    await waitFor(() => {
      expect(screen.getByTestId('surface-view')).toBeInTheDocument();
    });
  });

  it('renders ProvenanceInspector with C2PA badge, 64-hex bundle_sha256, and 5 Why-Ladder items', () => {
    render(
      <ProvenanceInspector
        open={false}
        onClose={() => undefined}
        activeTab="provenance"
        onTabChange={() => undefined}
        activeAssetSha={GOLDEN_ASSET_FALLBACKS.surface.input_sha256}
        activeGateStatus="PASS"
        gateEvaluations={[]}
        bundle={SAMPLE_BUNDLE}
        trace={SAMPLE_TRACE}
      />,
    );

    expect(screen.getByTestId('c2pa-badge')).toHaveTextContent('C2PA Verified');
    expect(screen.getByTestId('bundle-sha256')).toHaveTextContent(SAMPLE_BUNDLE_SHA);
    expect(screen.getByTestId('bundle-sha256').textContent?.trim()).toMatch(
      /^[a-f0-9]{64}$/,
    );

    const list = screen.getByTestId('why-ladder-list');
    const items = list.querySelectorAll('li');
    expect(items).toHaveLength(5);

    const bundlePreview = screen.getByLabelText('Evidence Bundle JSON');
    expect(bundlePreview.tagName).toBe('PRE');
    expect(bundlePreview).toHaveAttribute('tabindex', '0');
    expect(bundlePreview.textContent).toBe(JSON.stringify(SAMPLE_BUNDLE, null, 2));
    expect(bundlePreview).toHaveTextContent('"siggraph_trace"');
    expect(bundlePreview).toHaveTextContent('"openusd_uri"');
  });

  it('uses the shared Inspector Tabs keyboard behavior and labelled tab panel', () => {
    const Harness = () => {
      const [activeTab, setActiveTab] = useState<'provenance' | 'gates' | 'receipt'>('provenance');
      return (
        <ProvenanceInspector
          open={false}
          onClose={() => undefined}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          activeAssetSha={GOLDEN_ASSET_FALLBACKS.surface.input_sha256}
          activeGateStatus="PASS"
          gateEvaluations={[]}
          bundle={SAMPLE_BUNDLE}
          trace={SAMPLE_TRACE}
        />
      );
    };
    render(<Harness />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });

    expect(tabs[1]).toHaveFocus();
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', tabs[1].id);
    expect(screen.getByTestId('gate-scorecard')).toBeInTheDocument();
  });

  it('lazy-loads and renders the expandable SIGGRAPH 2026 SOTA Atlas (8 pillars x 4 subtopics) in the receipt tab', async () => {
    render(
      <ProvenanceInspector
        open={false}
        onClose={() => undefined}
        activeTab="receipt"
        onTabChange={() => undefined}
        activeAssetSha={GOLDEN_ASSET_FALLBACKS.surface.input_sha256}
        activeGateStatus="PASS"
        gateEvaluations={[]}
        bundle={SAMPLE_BUNDLE}
        trace={SAMPLE_TRACE}
        highlightedPillar="displays-perception-and-standards"
      />,
    );

    const atlas = await screen.findByTestId('siggraph-sota-atlas');
    expect(atlas.tagName).toBe('DETAILS');

    await waitFor(() => {
      expect(screen.getByTestId('sota-pillar-lab07')).toBeInTheDocument();
    });

    for (let i = 1; i <= 8; i += 1) {
      expect(screen.getByTestId(`sota-pillar-lab0${i}`)).toBeInTheDocument();
    }

    // Highlighted pillar (lab07) should appear first in the atlas list
    const pillarCards = atlas.querySelectorAll('[data-testid^="sota-pillar-"]');
    expect(pillarCards).toHaveLength(8);
    expect(pillarCards[0]).toHaveAttribute('data-testid', 'sota-pillar-lab07');

    // Verify subtopics, research problems, 2026 frontier approaches, and failure boundaries
    expect(atlas).toHaveTextContent('Discrete Laplacian + Neural SDF');
    expect(atlas).toHaveTextContent('IPC Barrier + MPM Contact');
    expect(atlas).toHaveTextContent('ReSTIR + Neural Radiance Caching (NRC)');
    expect(atlas).toHaveTextContent('Differentiable OpenPBR Inverse Capture');
    expect(atlas).toHaveTextContent('Procedural CSG + DuetCrafter + 3D World Models');
    expect(atlas).toHaveTextContent('Physics-Constrained Character Motion');
    expect(atlas).toHaveTextContent('Perceptual ΔE2000 + HDR Tone Mapping');
    expect(atlas).toHaveTextContent('OpenUSD Digital Twins + Sightline Interop');
    expect(atlas).toHaveTextContent('Research Problem:');
    expect(atlas).toHaveTextContent('Failure Boundary:');
  });
});

