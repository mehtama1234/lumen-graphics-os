/**
 * Content for the /s2s routes, ported from the approved prototype's data file.
 * Every number here carries the repo file:line it was read from; the
 * evidence-lines unit test re-reads each quoted line so a drifting source
 * fails CI instead of silently going stale. Pinned to commit 3a5045e.
 */
import type { ModelSpec, PartSpec } from './model';
import type { ProductName } from '../api/types';

export type ClaimKind = 'code' | 'doc' | 'run' | 'conflict' | 'unknown';

export interface Claim {
  id: string;
  claim: string;
  value: string;
  kind: ClaimKind;
  src: string;
  quote?: string;
  note?: string;
}

export interface Step {
  title: string;
  body: string;
  src: string;
  part: string;
  partName: string;
}

export interface Ghost {
  tag: string;
  name: string;
  why: string;
  needs: string;
}

export const BRAND = 'Lumen Graphics OS';
export const SOURCE_PIN = 'lumen-graphics-os @ 3a5045e';

export const MODEL_PARTS: PartSpec[] = [
  { id: 'gpu', kind: 'ghost', a: 50.4, b: 39.6, h: 27, label: 'GPU worker', source: 'stub only', z: 0, x: 0, y: 0, dy: 0 },
  { id: 'stand', x: 19.8, a: 10.8, b: 7.2, h: 12.6, z: 0, y: 84.6, dy: 9 },
  { id: 'studio', x: 0, a: 50.4, b: 7.2, h: 30.6, z: 12.6, label: 'Lumen Studio', note: '3-pane review screen', tone: 'esp', y: 84.6, dy: 9 },
  { id: 'bundle', x: 7.2, a: 36, b: 27, h: 16.2, sz: 4, label: 'EvidenceBundle', note: 'hash-locked receipt', z: 0, y: 104.4, dy: 18 },
  { id: 'gate', a: 50.4, b: 16.2, h: 19.8, tx: 6, label: 'Invariant gates 1–6', note: 'worst status wins', z: 0, x: 0, y: 147.336, dy: 27 },
  { id: 'worker', a: 50.4, b: 41.4, h: 37.8, slots: 6, label: 'Mock worker', note: 'deterministic, no GPU', z: 0, x: 0, y: 187.248, dy: 36 },
  { id: 'dag', a: 50.4, b: 30.6, h: 19.8, sz: 2, label: 'Cached DAG', note: 'keyed by input + params', z: 0, x: 0, y: 242.856, dy: 45 },
  { id: 'intake', a: 50.4, b: 39.6, h: 27, ty: 3, label: 'Asset store + C2PA', note: 'SHA-256 + signed stamp', z: 0, x: 0, y: 290.904, dy: 54 },
];

export const MODEL: ModelSpec = {
  alt: 'Isometric scale model of Lumen Graphics OS as a test bench: asset store, cached DAG, mock worker, the six gates in rust, evidence bundle, the Lumen Studio screen, and a ghost GPU worker.',
  focus: 'gate',
  focusName: 'the six invariant gates',
  parts: MODEL_PARTS,
};

export const HOME = {
  eyebrow: 'Sheet 01 · the test bench',
  h1: ['From source asset to verified output.', 'Six gates decide, not an average.'],
  lead: 'Lumen Graphics OS pins each asset by its SHA-256, runs it on a simulated worker, checks six hard gates and writes a hash-locked record you can inspect.',
  cap: 'FIG. 1 — The bench as the code wires it. Generic; not to scale. Hatched: not built. Rust: invariant gates 1–6.',
  ghostH2: ['The GPU bay is empty.', 'We drew it hatched, not hidden.'],
  always: [
    ['Always · 01', 'The asset is pinned', 'before anything runs.'],
    ['Always · 02', 'The worst gate status', 'wins the run.'],
    ['Always · 03', 'Claims stay draft', 'until a person reviews them.'],
  ] as const,
  footer: 'One workbench for geometry, contact, shading, motion and digital twins. Every run carries gates and a sealed record.',
};

export const GHOSTS: Ghost[] = [
  { tag: 'gpu', name: 'Real GPU worker', why: 'The GPU worker raises “not provisioned” for every pool; only the simulated worker computes.', needs: 'packages/workers/gpu_worker.py:26 → real solver bindings' },
  { tag: 'ci', name: 'Hosted frontend CI', why: 'The last hosted run is recorded as a failure, waiting on a private package secret.', needs: 'a green hosted CI run' },
  { tag: 'review', name: 'Human meaning review', why: 'Every bundle is still “draft awaiting meaning review”; no claim is allowed yet.', needs: 'a person’s Accept / Revise / Reject' },
];

export const HOW = {
  h1: ['Six steps from asset to record.', 'The gates run on every one.'],
  lead: 'Open a step to see what it does and which file does it. The part it uses turns rust on the model.',
};

export const STEPS: Step[] = [
  { title: 'Upload and pin the asset', body: 'The asset is stored by its SHA-256 and gets a signed provenance manifest.', src: 'apps/api/main.py:422 · apps/api/store.py:49 · packages/core/c2pa.py:39', part: 'intake', partName: 'Asset store + C2PA' },
  { title: 'Run the cached DAG', body: 'An unpinned input is refused. Results are cached by input hash, model version and parameter hash.', src: 'packages/orchestrator/dag.py:56-78', part: 'dag', partName: 'Cached DAG' },
  { title: 'Compute on the simulated worker', body: 'The mock worker runs the surface, contact, shader, motion or twin job without a GPU.', src: 'packages/workers/mock_worker.py:119-130', part: 'worker', partName: 'Mock worker' },
  { title: 'Check the six gates', body: 'Gates run even when the cache answers. The worst status of the merged gates is the run’s status.', src: 'packages/orchestrator/dag.py:80-81 · packages/core/invariants.py:31-37', part: 'gate', partName: 'Invariant gates 1–6' },
  { title: 'Write the evidence bundle', body: 'The record is canonical JSON with its own SHA-256, marked draft until reviewed.', src: 'packages/core/crypto.py:60-69', part: 'bundle', partName: 'EvidenceBundle' },
  { title: 'Inspect it in Lumen Studio', body: 'The record arrives over REST, a streamed relight or a 60 Hz feed and opens in the inspector.', src: 'apps/api/main.py:515 · apps/api/main.py:698', part: 'studio', partName: 'Lumen Studio' },
];

export const EVIDENCE = {
  h1: ['Every number, with its line.', 'Some fixtures do not match the code.'],
  lead: 'Pick a row to see the quote. Code constants are solid; numbers only in docs are dotted; numbers re-run here are dashed.',
  foot: 'Python tests re-run on 2026-12-12 in a scratch environment. Browser and unit tests for the web app were not run there: they need a private package token.',
};

export const CLAIM_KINDS: Array<{ kind: ClaimKind; label: string }> = [
  { kind: 'code', label: 'In the code' },
  { kind: 'doc', label: 'Stated in docs' },
  { kind: 'run', label: 'Re-run here' },
  { kind: 'conflict', label: 'Conflict' },
  { kind: 'unknown', label: 'Unknown' },
];

export const CLAIMS: Claim[] = [
  { id: 'L-01', claim: 'Surface: highest allowed reflectance energy', value: '1.0', kind: 'code', src: 'packages/core/invariants.py:14', quote: 'BRDF_ENERGY_MAX_LIMIT = 1.0' },
  { id: 'L-02', claim: 'Contact: highest allowed energy drift', value: '1.0 %', kind: 'code', src: 'packages/core/invariants.py:15', quote: 'ENERGY_DRIFT_MAX_PCT = 1.0' },
  { id: 'L-03', claim: 'Shader: frame-time budget', value: '16.6 ms', kind: 'code', src: 'packages/core/invariants.py:16', quote: 'FRAME_TIME_BUDGET_MS = 16.6' },
  { id: 'L-04', claim: 'Shader: highest allowed light-flux error', value: '2.0 %', kind: 'code', src: 'packages/core/invariants.py:17', quote: 'FLUX_ERROR_MAX_PCT = 2.0' },
  { id: 'L-05', claim: 'Motion: highest allowed foot skate', value: '15.0 mm/s', kind: 'code', src: 'packages/core/invariants.py:18', quote: 'FOOT_SKATE_MAX_MM_S = 15.0' },
  { id: 'L-06', claim: 'Twin: largest allowed colour difference (ΔE2000)', value: '2.0', kind: 'code', src: 'packages/core/invariants.py:19', quote: 'DELTA_E2000_MAX = 2.0' },
  { id: 'L-07', claim: 'Contact live feed rate', value: '60 Hz', kind: 'code', src: 'apps/api/main.py:70', quote: 'CONTACT_TICK_HZ = 60.0' },
  { id: 'L-08', claim: 'Passes in a streamed relight', value: '4', kind: 'code', src: 'apps/api/main.py:521', quote: 'total_passes = 4' },
  { id: 'L-09', claim: 'Live-feed ticket lifetime', value: '30 s', kind: 'code', src: 'apps/api/main.py:413', quote: 'return {"ticket": ticket, "expires_in": 30}' },
  { id: 'L-10', claim: 'Largest upload in the asset queue', value: '20 MB', kind: 'code', src: 'apps/web/src/components/StudioShell.tsx:243', quote: '…\'jpeg\', \'webp\', \'usda\', \'usdc\', \'usd\', \'usdz\', \'obj\', \'glb\', \'gltf\']} maxMB={20} files={uploadFiles}' },
  { id: 'L-11', claim: 'Initial JavaScript budget (gzip)', value: '150 kB', kind: 'code', src: 'apps/web/size-budget.json:2', quote: '"initial_js_gzip_kb": 150,' },
  { id: 'L-12', claim: 'Contact golden fixture: energy drift — the worker gives a different number at the same parameters', value: '0.42 vs 0.1957', kind: 'conflict', note: 'The research pass for this review re-ran the repo’s mock worker at the fixture’s default parameters (same params hash) and got 0.1957.', src: 'specs/fixtures/contact.json:22', quote: '"energy_drift_pct": 0.42,' },
  { id: 'L-13', claim: 'Shader golden fixture: frame time — the code’s own formula gives 5.52 ms', value: '8.4 vs 5.52 ms', kind: 'conflict', note: 'frame_time_ms = 2.0 + spp * 0.055 * (0.6 + 0.1 * max_bounces) at packages/workers/mock_worker.py:403; at the defaults spp 64 and max_bounces 4 that is 2.0 + 3.52 = 5.52 ms.', src: 'specs/fixtures/shader.json:21', quote: '"frame_time_ms": 8.4,' },
  { id: 'L-14', claim: 'Home route — the spec says “/” redirects to the Surface view; the app now shows a home page', value: '—', kind: 'conflict', note: 'apps/web/src/App.tsx:36 routes “/” to HomeView (line 24 at 3a5045e). The end-to-end test that expects the redirect (e2e/lumen.spec.ts) would fail; not run here.', src: 'PROJECT.md:128', quote: '- **Routes:** `/` redirects to `/surface`; `/surface`, `/contact`, `/shader`, `/motion`, `/twin`.' },
  { id: 'L-15', claim: 'Design tokens file named in the spec', value: 'missing', kind: 'conflict', note: 'No such file. Tokens are imported from the design-system package (apps/web/src/main.tsx:3), and a repo test asserts the local file must not exist.', src: 'PROJECT.md:124', quote: '- `apps/web/src/styles/tokens.css`: `@layer sd.tokens { ... }` defining light (`:root, [data-theme="res…' },
  { id: 'L-16', claim: 'Decision records listed in the README', value: '3 vs 4', kind: 'conflict', note: 'specs/ADRs/ also holds ADR-004 (procedural CSG).', src: 'README.md:54', quote: 'specs/ADRs/                 ADR-001 (Interop & C2PA), ADR-002 (Zero-GPU DAG), ADR-003 (Signal Desk UI)' },
  { id: 'L-17', claim: 'Browser end-to-end tests', value: '12', kind: 'doc', note: 'Not run here: needs a private package token and a browser install.', src: 'TEST_READY.md:15', quote: '| **Opaque-Box E2E Suite** | `e2e/lumen.spec.ts` | 12 Playwright tests across Tiers 1–4; 31/31 exact `data-testid` alignment with `PROJECT.m…' },
  { id: 'L-18', claim: 'Python tests re-run here', value: '96 passed · 2 skipped', src: 'LUMEN_WORKER_MODE=mock pytest tests specs/acceptance · re-run 2026-12-12', kind: 'run', note: 'The 2 skips are Postgres tests that need a database URL.' },
  { id: 'L-19', claim: 'Real GPU worker output', value: '—', kind: 'unknown', note: 'Every GPU pool raises; no real-hardware numbers exist yet.', src: 'packages/workers/gpu_worker.py:26', quote: 'raise NotImplementedError(' },
  { id: 'L-20', claim: 'Upstream research corpus (surveys, labs, briefs)', value: '8 · 8 · 8', kind: 'unknown', note: 'Lives in a separate research repo; not checkable here.', src: 'README.md:5', quote: '…026-analysis` (pinned at `da4445c86c0ed38207c59758b89bd2410ed05119` — 8 deep surveys, 8 Zero-GPU labs, 8 validated MML briefs)' },
];

/**
 * The bundle queue reads every number from the live API. This table only says
 * which metric of which product to show and which gate-evaluation detail key
 * carries its limit. A null limitKey means the API serves no number for that
 * limit (the rule is a literal comparison in invariants.py), so the cell is
 * drawn as a ghost rather than typed in here.
 */
export interface GateMetric {
  product: ProductName;
  invariant: number;
  metric: string;
  limitKey: string | null;
  /** where the limit lives when the API does not serve it */
  limitSource: string;
  fixture: string;
}

export const GATE_METRICS: GateMetric[] = [
  { product: 'surface', invariant: 2, metric: 'brdf_energy_max', limitKey: 'brdf_energy_max_limit', limitSource: 'packages/core/invariants.py:14', fixture: 'specs/fixtures/surface.json:22' },
  { product: 'surface', invariant: 2, metric: 'non_manifold_edges', limitKey: null, limitSource: 'packages/core/invariants.py:87', fixture: 'specs/fixtures/surface.json:21' },
  { product: 'contact', invariant: 3, metric: 'energy_drift_pct', limitKey: 'energy_drift_max_pct', limitSource: 'packages/core/invariants.py:15', fixture: 'specs/fixtures/contact.json:22' },
  { product: 'contact', invariant: 3, metric: 'max_penetration_mm', limitKey: null, limitSource: 'packages/core/invariants.py:112', fixture: 'specs/fixtures/contact.json:21' },
  { product: 'shader', invariant: 4, metric: 'frame_time_ms', limitKey: 'frame_time_budget_ms', limitSource: 'packages/core/invariants.py:16', fixture: 'specs/fixtures/shader.json:21' },
  { product: 'shader', invariant: 4, metric: 'flux_error_pct', limitKey: 'flux_error_max_pct', limitSource: 'packages/core/invariants.py:17', fixture: 'specs/fixtures/shader.json:22' },
  { product: 'motion', invariant: 5, metric: 'foot_skate_mm_s', limitKey: 'foot_skate_max_mm_s', limitSource: 'packages/core/invariants.py:18', fixture: 'specs/fixtures/motion.json:21' },
  { product: 'motion', invariant: 5, metric: 'joint_violations', limitKey: null, limitSource: 'packages/core/invariants.py:181', fixture: 'specs/fixtures/motion.json:22' },
  { product: 'twin', invariant: 6, metric: 'delta_e2000', limitKey: 'delta_e2000_max', limitSource: 'packages/core/invariants.py:19', fixture: 'specs/fixtures/twin.json:21' },
];

export const QUEUE = {
  nav: 'Bundle queue',
  eyebrow: 'Sheet 05 · the main screen · live runs',
  h1: ['Every pinned asset, run against its gate.', 'A record per run.'],
  lead: 'Assets come from the asset store. Each one is run through its product pipeline on the simulated worker, and each key metric is set against the limit the gate reports.',
  noun: 'gate checks',
  error: 'The bundle queue could not load the pinned assets.',
  empty: 'No assets pinned yet. Pin an asset to start a run.',
  foot: 'Run values, limits and gate statuses come from the API responses. Golden fixture values have no endpoint, so they stay ghosts; Evidence L-12 and L-13 show where they disagree with the worker.',
};

export interface DeckSlide {
  title: string;
  dark?: boolean;
  eyebrow: string;
  h2: [string, string];
  cap?: string;
}

export const DECK: DeckSlide[] = [
  { title: 'Title', dark: true, eyebrow: 'Lumen Graphics OS · deck', h2: ['One bench for visual output.', 'Six gates, one record.'], cap: 'FIG. D1 — The test bench, assembled. Rust: the gates.' },
  { title: 'How', eyebrow: 'How it works', h2: ['Pin, compute, gate.', 'Then seal the record.'] },
  { title: 'Proof', eyebrow: 'Proof · what runs here', h2: ['The limits are constants.', 'The tests pass offline.'] },
  { title: 'What is not proven', eyebrow: 'What is not proven', h2: ['No GPU run yet.', 'No claim reviewed yet.'], cap: 'FIG. D4 — Ghosts: dashed and hatched until built.' },
  { title: 'Where the record disagrees', dark: true, eyebrow: 'Honesty', h2: ['Two golden fixtures are hand-set.', 'The code gives other numbers.'] },
];

export const DECK_HOW = [
  'The asset is pinned by SHA-256 and signed.',
  'A simulated worker computes; no GPU needed.',
  'Six gates check; the worst status wins.',
];

export const DECK_PROOF: Array<[string, string, string]> = [
  ['16.6 ms', 'frame-time budget', 'invariants.py:16'],
  ['2.0', 'largest ΔE2000', 'invariants.py:19'],
  ['96', 'tests passed, 2 skipped', 're-run 2026-12-12'],
];

export const DECK_GHOSTS: Array<[string, string]> = [
  ['Real GPU worker', 'source: stub only'],
  ['Hosted web CI', 'source: private token'],
  ['Meaning review', 'source: a person'],
];

export const DECK_HONESTY: Array<[string, string, string]> = [
  ['8.4 / 5.52', 'shader frame time, ms', 'shader.json · mock_worker.py:403'],
  ['0.42 / 0.1957', 'contact energy drift, %', 'contact.json · re-run'],
  ['3 vs 4', 'decision records listed', 'README.md:54'],
];
