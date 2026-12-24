import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { GOLDEN_ASSET_FALLBACKS, SIGGRAPH_2026_PILLARS } from '../api/fixtures';
import { useStudioStore } from '../store/useStudioStore';
import { ProceduralCsgView } from '../views/ProceduralCsgView';
import { ShaderView } from '../views/ShaderView';
import { TwinView } from '../views/TwinView';
import { ContactView } from '../views/ContactView';

const CSG_SHA_PASS =
  '912c48302d73c4c101225e17bcde3d3560111b6d7bb5b6a1bf9cd951a9be31cd';
const CSG_SHA_BLOCKED =
  'f4b2c1a0d9e876543210fedcba9876543210abcdef1234567890abcdef123456';

function renderApp(initialPath = '/surface') {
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

describe('Premium Wow Studio — Cmd+K Palette, ADR-004 CSG Workbench & SIGGRAPH Lab Toys', () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = 'research-light';
    useStudioStore.setState({
      theme: 'research-light',
      activeProduct: 'surface',
      assets: [],
      activeAssetSha: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
      activeGateStatus: 'PASS',
      activeGateEvaluations: [],
      activeBundle: null,
      activeCacheHit: false,
      inspectorOpen: false,
      inspectorTab: 'provenance',
      highlightedPillar: null,
      commandPaletteOpen: false,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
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
          return new Response(
            JSON.stringify({
              product: 'surface',
              binding_fundamental_limit: 'information',
              pillars: SIGGRAPH_2026_PILLARS.slice(0, 2).map((p) => ({
                pillar: p.slug,
                lab_receipt: `${p.id}.py`,
                source_sha256: CSG_SHA_PASS,
              })),
              why_ladder: {
                what_changed: 'Area-locked meshing',
                why_it_helps: 'Prevents shrinkage',
                why_that_matters: 'Preserves boundary truth',
                fundamental_limit: 'information',
                simple_picture: 'Mug under lamp',
                disproof_test: 'Disable area lock',
              },
              everyday_words: ['shape', 'paint', 'shine', 'angle'],
              review_status: 'draft_awaiting_meaning_review',
              claims_allowed: false,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/v1/surface/skill-bank')) {
          return new Response(
            JSON.stringify({
              tenant_id: 'local-demo',
              total_skills: 4,
              seeded_count: 4,
              promoted_count: 0,
              skills: [
                {
                  skill_id: 'skill-non-manifold-seam',
                  failure_signature: 'non_manifold_seam',
                  operator_chain: 'DiscreteLaplacian + SeamWeld',
                  source_paper: 'SIGGRAPH 2026 Lab 01',
                  repair_script: 'mesh = seam_weld(mesh)',
                  skill_sha256: CSG_SHA_PASS,
                  seeded: true,
                  verified_invariant_2: true,
                  bundle_sha256: null,
                  tenant_id: 'global',
                },
                {
                  skill_id: 'skill-reflective-albedo-blowup',
                  failure_signature: 'reflective_albedo_blowup',
                  operator_chain: 'OpenPBRClamp + BRDFProject',
                  source_paper: 'SIGGRAPH 2026 Lab 04',
                  repair_script: 'material = openpbr_clamp(material)',
                  skill_sha256: CSG_SHA_PASS,
                  seeded: true,
                  verified_invariant_2: true,
                  bundle_sha256: null,
                  tenant_id: 'global',
                },
                {
                  skill_id: 'skill-disconnected-hinge-mate',
                  failure_signature: 'disconnected_hinge_mate',
                  operator_chain: 'ProceduraTypedMateSolver',
                  source_paper: 'Procedura arXiv:2608.26238',
                  repair_script: 'assembly = procedura_typed_mate_solver(assembly)',
                  skill_sha256: CSG_SHA_PASS,
                  seeded: true,
                  verified_invariant_2: true,
                  bundle_sha256: null,
                  tenant_id: 'global',
                },
                {
                  skill_id: 'skill-recosplat-pose-drift-handoff',
                  failure_signature: 'recosplat_pose_drift_handoff',
                  operator_chain: 'RetroSplatVoxelRefit',
                  source_paper: 'ReCoSplat arXiv:2603.09968',
                  repair_script: 'voxel_grid = retrosplat_voxel_refit(splats)',
                  skill_sha256: CSG_SHA_PASS,
                  seeded: true,
                  verified_invariant_2: true,
                  bundle_sha256: null,
                  tenant_id: 'global',
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/v1/surface/adaptive-csg')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            failure_signature?: string | null;
            candidate_brdf_energy_max?: number | null;
            force_tier3_surgeon?: boolean;
          };
          const isTier1 = !body.failure_signature && !body.force_tier3_surgeon;
          const isTier2 = body.failure_signature === 'non_manifold_seam' && !body.force_tier3_surgeon;
          const isBlocked = (body.candidate_brdf_energy_max ?? 0.9) > 1.0;
          const routingTier = isTier1
            ? 'FAST_COMPILED_SURFACE'
            : isTier2
              ? 'DISTILLED_CSG_SKILL_HIT'
              : 'AGENTIC_CSG_SURGEON';
          const gateStatus = isBlocked ? 'GATED_BLOCKED' : 'PASS';
          return new Response(
            JSON.stringify({
              routing_tier: routingTier,
              latency_ms: isTier1 ? 12 : isTier2 ? 35 : 145,
              agent_compute_ms: isTier1 || isTier2 ? 0 : 110,
              gate_status: gateStatus,
              gate_reason: isBlocked
                ? 'anti_degradation_invariant2_breach'
                : isTier1
                  ? 'tier1_fast_compiled_invariant2_passed'
                  : isTier2
                    ? 'tier2_distilled_skill_verified'
                    : 'tier3_agentic_surgeon_verified',
              matched_skill_id: isTier2 ? 'skill-non-manifold-seam' : null,
              matched_skill_sha256: isTier2 ? CSG_SHA_PASS : null,
              ast_safe: true,
              ast_violations: [],
              anti_degradation_triggered: isBlocked,
              baseline_preserved: isBlocked,
              promoted_to_skill_bank: routingTier === 'AGENTIC_CSG_SURGEON' && !isBlocked,
              promoted_skill_id:
                routingTier === 'AGENTIC_CSG_SURGEON' && !isBlocked
                  ? 'skill-promoted-recosplat-drift-novel-voxel-seam'
                  : null,
              metrics: { routing_tier: routingTier },
              evidence_bundle: {
                schema_version: '1.0.0',
                run_id: 'run-adaptive-test',
                product: 'surface',
                input_sha256: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
                bundle_sha256: isBlocked ? CSG_SHA_BLOCKED : CSG_SHA_PASS,
                fundamental_limit: 'waiting_or_movement',
                model_id: 'lumen-adaptive-csg-surgeon-v1',
                params_hash: CSG_SHA_PASS,
                c2pa_verified: true,
                gate_status: gateStatus,
                review_status: 'draft_awaiting_meaning_review',
                claims_allowed: false,
                metrics: {},
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/v1/surface/procedural-csg')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            csg_script: string;
            parts: string[];
            mates: Array<{ part_a: string; part_b: string; mate_type: string }>;
            non_manifold_edges: number;
            brdf_energy_max: number;
          };
          const astSafe = !body.csg_script.includes('import ');
          const connected =
            body.parts.length <= 1 || body.mates.length >= body.parts.length - 1;
          const inv2 = body.non_manifold_edges === 0 && body.brdf_energy_max <= 1.0;
          const passed = astSafe && connected && inv2;
          return new Response(
            JSON.stringify({
              gate_status: passed ? 'PASS' : 'GATED_BLOCKED',
              ast_safe: astSafe,
              assembly_connected: connected,
              script_sha256: CSG_SHA_PASS,
              evidence_bundle: {
                schema_version: '1.0.0',
                run_id: 'run-csg-test',
                product: 'surface',
                input_sha256: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
                bundle_sha256: passed ? CSG_SHA_PASS : CSG_SHA_BLOCKED,
                fundamental_limit: 'information',
                model_id: 'lumen-procedural-csg-v1',
                params_hash: CSG_SHA_PASS,
                c2pa_verified: true,
                gate_status: passed ? 'PASS' : 'GATED_BLOCKED',
                review_status: 'draft_awaiting_meaning_review',
                claims_allowed: false,
                metrics: {
                  ast_safe: astSafe,
                  ast_violations: astSafe ? [] : ['forbidden_call:eval', 'forbidden_import'],
                  script_sha256: CSG_SHA_PASS,
                  part_count: body.parts.length,
                  mate_count: body.mates.length,
                  assembly_connected: connected,
                  non_manifold_edges: body.non_manifold_edges,
                  brdf_energy_max: body.brdf_energy_max,
                  gate_reason: !astSafe
                    ? 'ast_sandbox_rejected:forbidden_call:eval,forbidden_import'
                    : !connected
                      ? 'disconnected_assembly_graph'
                      : !inv2
                        ? 'invariant2_manifold_or_brdf_energy_breach'
                        : 'csg_mates_and_invariant2_verified',
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/v1/shader/relight')) {
          const encoder = new TextEncoder();
          const pass1 = JSON.stringify({
            pass_index: 1,
            total_passes: 2,
            spp_accumulated: 32,
            frame_time_ms: 4.2,
            flux_error_pct: 1.4,
            rmse: 0.042,
          });
          const pass2 = JSON.stringify({
            pass_index: 2,
            total_passes: 2,
            spp_accumulated: 64,
            frame_time_ms: 8.4,
            flux_error_pct: 0.65,
            rmse: 0.012,
          });
          const complete = JSON.stringify({
            product: 'shader',
            metrics: { frame_time_ms: 8.4, flux_error_pct: 0.65, spp: 64, rmse: 0.012 },
            gate_status: 'PASS',
            gate_evaluations: [],
            cache_hit: false,
            evidence_bundle: {
              schema_version: '1.0.0',
              run_id: 'run-shader-test',
              product: 'shader',
              input_sha256: GOLDEN_ASSET_FALLBACKS.shader.input_sha256,
              bundle_sha256: CSG_SHA_PASS,
              fundamental_limit: 'waiting_or_movement',
              model_id: 'lumen-mock-shader-v1',
              params_hash: CSG_SHA_PASS,
              c2pa_verified: true,
              gate_status: 'PASS',
              review_status: 'draft_awaiting_meaning_review',
              claims_allowed: false,
            },
          });
          const body = `event: progress\ndata: ${pass1}\n\nevent: progress\ndata: ${pass2}\n\nevent: complete\ndata: ${complete}\n\n`;
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode(body));
                controller.close();
              },
            }),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
          );
        }
        if (url.endsWith('/v1/contact/simulate')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            use_ipc_barrier?: boolean;
          };
          const ipc = body.use_ipc_barrier !== false;
          return new Response(
            JSON.stringify({
              product: 'contact',
              metrics: ipc
                ? {
                    max_penetration_mm: 0.0,
                    energy_drift_pct: 0.25,
                    min_contact_gap_mm: 0.05,
                    max_displacement: 0.42,
                  }
                : {
                    max_penetration_mm: 1.85,
                    energy_drift_pct: 6.4,
                    min_contact_gap_mm: -1.85,
                    max_displacement: 1.25,
                  },
              gate_status: ipc ? 'PASS' : 'SAFE_HOLD',
              gate_evaluations: [],
              cache_hit: false,
              evidence_bundle: {
                schema_version: '1.0.0',
                run_id: 'run-contact-test',
                product: 'contact',
                input_sha256: GOLDEN_ASSET_FALLBACKS.contact.input_sha256,
                bundle_sha256: ipc ? CSG_SHA_PASS : CSG_SHA_BLOCKED,
                fundamental_limit: 'boundary_constraint',
                model_id: 'lumen-mock-contact-v1',
                params_hash: CSG_SHA_PASS,
                c2pa_verified: true,
                gate_status: ipc ? 'PASS' : 'SAFE_HOLD',
                review_status: 'draft_awaiting_meaning_review',
                claims_allowed: false,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/v1/twin/verify')) {
          return new Response(
            JSON.stringify({
              product: 'twin',
              metrics: {
                delta_e2000: 0.85,
                shading_work_saved_pct: 76.8,
                transfer_rate: 1.0,
                sightline_interop_verified: true,
              },
              gate_status: 'PASS',
              gate_evaluations: [],
              cache_hit: false,
              evidence_bundle: {
                schema_version: '1.0.0',
                run_id: 'run-twin-test',
                product: 'twin',
                input_sha256: GOLDEN_ASSET_FALLBACKS.twin.input_sha256,
                bundle_sha256: CSG_SHA_PASS,
                fundamental_limit: 'incentive_or_proxy_gap',
                model_id: 'lumen-mock-twin-v1',
                params_hash: CSG_SHA_PASS,
                c2pa_verified: true,
                gate_status: 'PASS',
                review_status: 'draft_awaiting_meaning_review',
                claims_allowed: false,
                sightline_interop: {
                  peer_platform: 'sightline-vision-os',
                  peer_schema_version: '1.0.0',
                  peer_bundle_sha256:
                    '6a2e462fbff1eb4f853589fd914a98582f0e9a75e2e34138be4b33ee398724aa',
                  compatible_envelope: true,
                },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            product: 'surface',
            metrics: { non_manifold_edges: 0, brdf_energy_max: 0.8 },
            gate_status: 'PASS',
            gate_evaluations: [],
            cache_hit: false,
            evidence_bundle: {
              schema_version: '1.0.0',
              run_id: 'run-generic',
              product: 'surface',
              input_sha256: GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
              bundle_sha256: CSG_SHA_PASS,
              fundamental_limit: 'information',
              model_id: 'lumen-mock-v1',
              params_hash: CSG_SHA_PASS,
              c2pa_verified: true,
              gate_status: 'PASS',
              review_status: 'draft_awaiting_meaning_review',
              claims_allowed: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('opens Cmd+K palette, lists all 8 SIGGRAPH pillars, and jumps to pillar receipt tab', async () => {
    renderApp('/surface');
    await waitFor(() => {
      expect(screen.getByTestId('surface-view')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(await screen.findByTestId('command-palette-dialog')).toBeInTheDocument();

    // All 8 SIGGRAPH 2026 pillars + Studio + Guide items are present
    for (const pillar of SIGGRAPH_2026_PILLARS) {
      expect(screen.getByTestId(`cmd-item-${pillar.id}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('cmd-item-home')).toBeInTheDocument();
    expect(screen.getByTestId('cmd-item-csg')).toBeInTheDocument();
    expect(screen.getByTestId('cmd-item-guide')).toBeInTheDocument();
    expect(screen.getByTestId('cmd-item-guide-queue')).toBeInTheDocument();

    // Filter and jump to Lab 07 (Twin)
    const input = screen.getByTestId('command-palette-input');
    fireEvent.change(input, { target: { value: 'Lab 07' } });
    expect(screen.getByTestId('cmd-item-lab07')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('command-palette-dialog'), { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByTestId('twin-view')).toBeInTheDocument();
    });
    expect(screen.getByTestId('why-banner-twin')).toBeInTheDocument();
    expect(screen.getByTestId('concept-svg-twin')).toBeInTheDocument();
    expect(useStudioStore.getState().highlightedPillar).toBe(
      'displays-perception-and-standards',
    );
    expect(useStudioStore.getState().inspectorTab).toBe('receipt');
  });

  it('evaluates ADR-004 CSG presets (Valid, Disconnected, AST Injection) and supports all 4 typed mates', async () => {
    render(<ProceduralCsgView />);

    await waitFor(() => {
      expect(screen.getByTestId('csg-gate-pill')).toHaveTextContent('INVARIANT 2 PASS');
    });
    expect(screen.getByTestId('csg-connectivity-pill')).toHaveTextContent('ASSEMBLY CONNECTED');
    expect(screen.getByTestId('csg-ast-status')).toHaveTextContent('SAFE');
    expect(screen.getByTestId('csg-connectivity-status')).toHaveTextContent('CONNECTED');

    // All 4 mate types are selectable
    const mateSelect = screen.getByTestId('csg-mate-type-select');
    expect(mateSelect).toContainHTML('peg_in_socket');
    expect(mateSelect).toContainHTML('hinge_axis');
    expect(mateSelect).toContainHTML('planar_flush');
    expect(mateSelect).toContainHTML('coaxial');

    // Trigger Disconnected Mate preset
    fireEvent.click(screen.getByTestId('csg-preset-disconnected'));
    await waitFor(() => {
      expect(screen.getByTestId('csg-gate-pill')).toHaveTextContent('GATED_BLOCKED');
    });
    expect(screen.getByTestId('csg-connectivity-pill')).toHaveTextContent('DISCONNECTED GRAPH');
    expect(screen.getByTestId('csg-connectivity-status')).toHaveTextContent('DISCONNECTED');

    // Trigger AST Injection preset
    fireEvent.click(screen.getByTestId('csg-preset-ast-injection'));
    await waitFor(() => {
      expect(screen.getByTestId('csg-ast-status')).toHaveTextContent('REJECTED');
    });
    expect(screen.getByTestId('csg-ast-status')).toHaveTextContent('forbidden_import');
    expect(screen.getByTestId('csg-gate-pill')).toHaveTextContent('GATED_BLOCKED');

    // Restore Valid Connected Assembly
    fireEvent.click(screen.getByTestId('csg-preset-valid'));
    await waitFor(() => {
      expect(screen.getByTestId('csg-gate-pill')).toHaveTextContent('INVARIANT 2 PASS');
    });
    expect(screen.getByTestId('csg-connectivity-pill')).toHaveTextContent('ASSEMBLY CONNECTED');
  });

  it('exercises ADR-005 3-Tier Adaptive CSG Surgeon scenarios, Anti-Degradation Guard, Cross-Task SVG, and Skill Bank', async () => {
    render(<ProceduralCsgView />);

    // Initial mount runs Watertight Scan -> Tier 1 Fast Compiled 12 ms
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-tier-badge')).toHaveTextContent('FAST_COMPILED_SURFACE');
    });
    expect(screen.getByTestId('adaptive-gate-pill')).toHaveTextContent('PASS');
    expect(screen.getByTestId('adaptive-latency-readout')).toHaveTextContent('12 ms');
    expect(screen.getByTestId('cross-task-composition-svg')).toBeInTheDocument();
    expect(screen.getByTestId('csg-skill-bank-list')).toHaveTextContent('DiscreteLaplacian + SeamWeld');

    // Tier 2: Non-Manifold Seam -> Distilled Skill Hit 35 ms
    fireEvent.click(screen.getByTestId('adaptive-scenario-seam'));
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-tier-badge')).toHaveTextContent('DISTILLED_CSG_SKILL_HIT');
    });
    expect(screen.getByTestId('adaptive-latency-readout')).toHaveTextContent('35 ms');
    expect(screen.getByTestId('adaptive-gate-pill')).toHaveTextContent('PASS');

    // Tier 3: ReCoSplat Drift Handoff -> Agentic CSG Surgeon PASS
    fireEvent.click(screen.getByTestId('adaptive-scenario-recosplat'));
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-tier-badge')).toHaveTextContent('AGENTIC_CSG_SURGEON');
    });
    expect(screen.getByTestId('adaptive-gate-pill')).toHaveTextContent('PASS');

    // Tier 3: BRDF Energy Blowup -> Anti-Degradation Guard Preserves Baseline
    fireEvent.click(screen.getByTestId('adaptive-scenario-brdf-blowup'));
    await waitFor(() => {
      expect(screen.getByTestId('adaptive-gate-pill')).toHaveTextContent('GATED_BLOCKED');
    });
    expect(screen.getByTestId('adaptive-guard-banner')).toHaveTextContent('Baseline Preserved');
  });

  it('renders enhanced SIGGRAPH lab toys (Contact oscilloscope, Shader 16.6 ms HUD + scrubber, Twin interop inspector)', async () => {
    const { unmount } = render(<ContactView />);
    expect(screen.getByTestId('contact-oscilloscope')).toBeInTheDocument();
    expect(screen.getByTestId('contact-preset-euler')).toBeInTheDocument();
    expect(screen.getByTestId('contact-mode-ipc')).toBeInTheDocument();
    expect(screen.getByTestId('contact-mode-euler')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('contact-gate-pill')).toHaveTextContent('INVARIANT 3 PASS');
    });
    fireEvent.click(screen.getByTestId('contact-mode-euler'));
    await waitFor(() => {
      expect(screen.getByTestId('contact-gate-pill')).toHaveTextContent('SAFE_HOLD');
    });
    expect(screen.getByTestId('contact-safe-hold-banner')).toBeInTheDocument();
    unmount();

    const shaderRender = render(<ShaderView />);
    await waitFor(() => {
      expect(screen.getByTestId('shader-frame-budget-hud')).toHaveTextContent('16.6 ms');
    });
    expect(screen.getByTestId('relight-gate-pill')).toHaveTextContent('PASS (60 FPS)');
    expect(screen.getByLabelText('Scrub progressive relighting pass')).toBeInTheDocument();
    const scrubber = screen.getByTestId('shader-pass-scrubber') as HTMLInputElement;
    expect(scrubber.max).toBe('2');
    fireEvent.change(scrubber, { target: { value: '1' } });
    expect(screen.getByTestId('shader-progress')).toHaveTextContent('32 spp');
    shaderRender.unmount();

    render(<TwinView />);
    await waitFor(() => {
      expect(screen.getByTestId('twin-interop-inspector')).toBeInTheDocument();
    });
    expect(screen.getByTestId('twin-interop-inspector')).toHaveTextContent('sightline-vision-os');
    expect(screen.getByTestId('twin-peer-sha-input')).toBeInTheDocument();
  });

  it('ContactView fails closed (NO SAMPLES) on explicit_euler in-flight / HTTP 500 and issues exactly 1 POST per toggle', async () => {
    useStudioStore.setState({
      activeAssetSha: GOLDEN_ASSET_FALLBACKS.contact.input_sha256,
    });
    const baseFetch = globalThis.fetch as unknown as (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => Promise<Response>;
    let simulateCalls = 0;
    const deferredEuler: { resolve: ((res: Response) => void) | null } = { resolve: null };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/v1/contact/simulate')) {
          simulateCalls += 1;
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            use_ipc_barrier?: boolean;
          };
          if (body.use_ipc_barrier === false) {
            return await new Promise<Response>((resolve) => {
              deferredEuler.resolve = resolve;
            });
          }
        }
        return baseFetch(input, init);
      }),
    );

    render(<ContactView />);

    await waitFor(() => {
      expect(screen.getByTestId('contact-gate-pill')).toHaveTextContent('INVARIANT 3 PASS');
    });
    expect(simulateCalls).toBe(1);

    // Toggle ipc_implicit -> explicit_euler while REST is in-flight
    fireEvent.click(screen.getByTestId('contact-mode-euler'));

    await waitFor(() => {
      expect(simulateCalls).toBe(2);
    });
    expect(screen.getByTestId('contact-gate-pill')).toHaveTextContent('NO SAMPLES');
    expect(screen.getByTestId('contact-gate-pill')).not.toHaveTextContent('INVARIANT 3 PASS');

    // Reject the deferred explicit_euler REST call with HTTP 500
    expect(deferredEuler.resolve).not.toBeNull();
    deferredEuler.resolve?.(
      new Response(JSON.stringify({ detail: 'Simulated solver crash' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await waitFor(() => {
      expect(screen.getByText(/Simulated solver crash|500/)).toBeInTheDocument();
    });
    expect(screen.getByTestId('contact-gate-pill')).toHaveTextContent('NO SAMPLES');
    expect(screen.getByTestId('contact-gate-pill')).not.toHaveTextContent('INVARIANT 3 PASS');
    expect(simulateCalls).toBe(2);

    // Toggle IPC barrier switch back on -> exactly 1 additional POST request
    fireEvent.click(screen.getByTestId('contact-barrier-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('contact-gate-pill')).toHaveTextContent('INVARIANT 3 PASS');
    });
    expect(simulateCalls).toBe(3);
  });

  it('ProceduralCsgView fails closed (GATED_BLOCKED) when empty csg_script returns HTTP 422', async () => {
    const baseFetch = globalThis.fetch as unknown as (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => Promise<Response>;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/v1/surface/procedural-csg')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as { csg_script?: string };
          if (!body.csg_script || body.csg_script.trim().length < 4) {
            return new Response(
              JSON.stringify({
                detail: [
                  {
                    loc: ['body', 'csg_script'],
                    msg: 'String should have at least 4 characters',
                  },
                ],
              }),
              { status: 422, headers: { 'Content-Type': 'application/json' } },
            );
          }
        }
        return baseFetch(input, init);
      }),
    );

    render(<ProceduralCsgView />);

    await waitFor(() => {
      expect(screen.getByTestId('csg-gate-pill')).toHaveTextContent('INVARIANT 2 PASS');
    });
    expect(screen.getByTestId('csg-header-gate-pill')).toHaveTextContent('PASS');

    // Clear script to empty string and submit
    fireEvent.change(screen.getByTestId('csg-script-input'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('csg-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('csg-header-gate-pill')).toHaveTextContent('GATED_BLOCKED');
    });
    expect(screen.getByTestId('csg-header-gate-pill')).not.toHaveTextContent('PASS');
    expect(screen.getByTestId('csg-gate-pill')).toHaveTextContent('GATED_BLOCKED');
    expect(screen.getByTestId('csg-gate-pill')).not.toHaveTextContent('INVARIANT 2 PASS');
  });
});
