import type { AssetKind, ProductName, SiggraphPillarNavItem, TypedMate } from './types';

export interface GoldenAssetFallback {
  product: ProductName;
  name: string;
  kind: AssetKind;
  input_sha256: string;
  openusd_uri: string;
}

export const GOLDEN_ASSET_FALLBACKS: Record<ProductName, GoldenAssetFallback> = {
  surface: {
    product: 'surface',
    name: 'Golden Surface Mesh',
    kind: 'mesh',
    input_sha256: 'b48a79852af20863cd49758a74ac560aa620ba8a0f8bb856306c2b23379b235e',
    openusd_uri: 'usd://lumen/golden/surface.usda',
  },
  contact: {
    product: 'contact',
    name: 'Golden Contact Cloth',
    kind: 'scene',
    input_sha256: '524a16b42d4f72fcc7f3d1f22d127f0b7456cde1ad7b6f54dc2834c8a91efb9d',
    openusd_uri: 'usd://lumen/golden/contact.usda',
  },
  shader: {
    product: 'shader',
    name: 'Golden Shader Cornell',
    kind: 'material',
    input_sha256: '23f6bb17e7f3eb41f38741ee488e968964e24d221bf963f84c9b27da8cadb7e8',
    openusd_uri: 'usd://lumen/golden/shader.usda',
  },
  motion: {
    product: 'motion',
    name: 'Golden Motion Rig',
    kind: 'motion',
    input_sha256: 'ef943cd176f9259de59d90cdf76f62c3f92291b0401973418b9e3f630657dc5e',
    openusd_uri: 'usd://lumen/golden/motion.usda',
  },
  twin: {
    product: 'twin',
    name: 'Golden Digital Twin',
    kind: 'twin',
    input_sha256: '65020098db1a54453e5a58c542cba71e3e62d227447dcfdd4c033e60e4901934',
    openusd_uri: 'usd://lumen/golden/twin.usda',
  },
};

export const GOLDEN_SIGHTLINE_PEER_SHA256 =
  '6a2e462fbff1eb4f853589fd914a98582f0e9a75e2e34138be4b33ee398724aa';

export const SIGGRAPH_2026_PILLARS: SiggraphPillarNavItem[] = [
  {
    id: 'lab01',
    labId: 'Lab 01',
    slug: 'geometry-and-surface-truth',
    title: 'Geometry & Surface Truth',
    product: 'surface',
    route: '/surface',
    limit: 'boundary_constraint',
    subtheme: 'Discrete Laplacian Area Preservation & Watertight Geometry Processing',
    whyQuestion: 'Why does plain mesh smoothing shrink corners and tear open thin walls?',
    plainAnswer:
      'Pulling each point toward its neighbors collapses curved volume inward. Locking surface area smooths noise while keeping edges watertight.',
    disproofTest:
      'Fails if non_manifold_edges > 0 or total mesh area drifts after smoothing.',
  },
  {
    id: 'lab02',
    labId: 'Lab 02',
    slug: 'physical-simulation-and-contact',
    title: 'Physical Simulation & Contact',
    product: 'contact',
    route: '/contact',
    limit: 'feedback_or_delay',
    subtheme: 'Incremental Potential Contact (IPC) Barriers & Symplectic Damped Time-Stepping',
    whyQuestion: 'Why do stiff springs explode when a solver checks collisions too late?',
    plainAnswer:
      'Delayed forces react to old positions and inject fake energy. A barrier energy stops approach before surfaces overlap.',
    disproofTest:
      'Fails if max_penetration_mm > 0.0 or energy_drift_pct > 1.0% during contact.',
  },
  {
    id: 'lab03',
    labId: 'Lab 03',
    slug: 'light-transport-and-gpu-shading',
    title: 'Light Transport & GPU Shading',
    product: 'shader',
    route: '/shader',
    limit: 'waiting_or_movement',
    subtheme: 'Defensive Mixture Importance Sampling, Neural Shaders & Radiance Caching',
    whyQuestion: 'Why does random ray tracing waste most of a 16.6 ms frame in dark corners?',
    plainAnswer:
      'Uniform rays spend memory bandwidth sampling dim walls. Mixing guided bright paths with a safe floor clears noise on time.',
    disproofTest:
      'Fails if frame_time_ms > 16.6 or flux_error_pct > 2.0% on relit frames.',
  },
  {
    id: 'lab04',
    labId: 'Lab 04',
    slug: 'inverse-capture-and-materials',
    title: 'Inverse Capture & Materials',
    product: 'surface',
    route: '/surface',
    limit: 'information',
    subtheme: 'SVBRDF & Inverse Material Capture, SPADs & Ray-Traced Gaussian Splatting',
    whyQuestion: 'Why can two very different paints look identical under a single fixed lamp?',
    plainAnswer:
      'One lighting angle hides whether brightness comes from color or gloss. Multi-angle views and energy caps separate paint from shine.',
    disproofTest:
      'Fails if brdf_energy_max > 1.0 or relit appearance breaks under novel lamp angles.',
  },
  {
    id: 'lab05',
    labId: 'Lab 05',
    slug: 'generative-3d-and-world-models',
    title: 'Generative 3D & World Models',
    product: 'motion',
    route: '/motion',
    limit: 'sample_support',
    subtheme: '3D-Memory Camera-Loop Anchoring & Interactive 4D World Models',
    whyQuestion: 'Why does a generated room forget its doorway after the camera turns around?',
    plainAnswer:
      'Short frame windows lose past views once walls leave sight. Anchoring frames to shared 3D memory closes the loop cleanly.',
    disproofTest:
      'Fails if camera loop closure drifts when returning to the start pose.',
  },
  {
    id: 'lab06',
    labId: 'Lab 06',
    slug: 'character-motion-and-avatars',
    title: 'Character Motion & Avatars',
    product: 'motion',
    route: '/motion',
    limit: 'feedback_or_delay',
    subtheme: 'Floor-Locked Forward Kinematics Retargeting & Physics-Constrained Avatars',
    whyQuestion: 'Why do copied human walks float above or sink through the ground?',
    plainAnswer:
      'Joint angles amplify small limb-length gaps down the chain. Floor-contact locks and joint bounds keep every step grounded.',
    disproofTest:
      'Fails if foot_skate_mm_s > 15.0 or joint_violations > 0 across body scales.',
  },
  {
    id: 'lab07',
    labId: 'Lab 07',
    slug: 'displays-perception-and-standards',
    title: 'Displays, Perception & Standards',
    product: 'twin',
    route: '/twin',
    limit: 'incentive_or_proxy_gap',
    subtheme: 'Gaze-Contingent Foveated Shading, OpenUSD Layers & OpenPBR Standards',
    whyQuestion: 'Why do scenes look off to viewers even when average pixel error is low?',
    plainAnswer:
      'Human eyes notice color shifts near gaze far more than edge pixels. Gaze-focused shading and ΔE2000 checks align output with sight.',
    disproofTest:
      'Fails if delta_e2000 > 2.0 or layered scene overrides drop material edits.',
  },
  {
    id: 'lab08',
    labId: 'Lab 08',
    slug: 'digital-twins-and-sim-to-real',
    title: 'Digital Twins & Sim-to-Real',
    product: 'twin',
    route: '/twin',
    limit: 'sample_support',
    subtheme: 'Domain Randomization & Sim-to-Real Transfer Envelopes',
    whyQuestion: 'Why does a policy trained in one clean lab break on a real factory floor?',
    plainAnswer:
      'Narrow training data never covers real glare, dust, or friction shifts. Varying scene conditions builds a verified transfer envelope.',
    disproofTest:
      'Fails if transfer checks break outside the calibrated lighting or friction range.',
  },
];

export interface CsgPreset {
  id: 'valid' | 'disconnected' | 'ast_injection' | 'breach';
  label: string;
  summary: string;
  csg_script: string;
  parts: string[];
  mates: TypedMate[];
  non_manifold_edges: number;
  brdf_energy_max: number;
}

export const CSG_PRESETS: Record<CsgPreset['id'], CsgPreset> = {
  valid: {
    id: 'valid',
    label: 'Valid Connected Assembly',
    summary: 'All 4 typed mates connected, AST-safe parametric CSG, watertight & energy-conserving (PASS).',
    csg_script: [
      'base = cylinder(r=10, h=4)',
      'shaft = cylinder(r=2, h=12)',
      'arm = box(8, 2, 2)',
      'cap = cylinder(r=3, h=1.5)',
      'flange = box(10, 10, 1)',
    ].join('\n'),
    parts: ['base', 'shaft', 'arm', 'cap', 'flange'],
    mates: [
      { part_a: 'base', part_b: 'shaft', mate_type: 'peg_in_socket' },
      { part_a: 'shaft', part_b: 'arm', mate_type: 'hinge_axis' },
      { part_a: 'base', part_b: 'flange', mate_type: 'planar_flush' },
      { part_a: 'shaft', part_b: 'cap', mate_type: 'coaxial' },
    ],
    non_manifold_edges: 0,
    brdf_energy_max: 0.91,
  },
  disconnected: {
    id: 'disconnected',
    label: 'Disconnected Mate',
    summary: 'Orphan floating_lid lacks a typed mate edge to the assembly graph (GATED_BLOCKED).',
    csg_script: [
      'base = cylinder(r=10, h=4)',
      'shaft = cylinder(r=2, h=12)',
      'floating_lid = box(6, 6, 1)',
    ].join('\n'),
    parts: ['base', 'shaft', 'floating_lid'],
    mates: [{ part_a: 'base', part_b: 'shaft', mate_type: 'peg_in_socket' }],
    non_manifold_edges: 0,
    brdf_energy_max: 0.91,
  },
  ast_injection: {
    id: 'ast_injection',
    label: 'AST Injection',
    summary: 'Contains forbidden import & eval() call rejected by the Python AST sandbox (GATED_BLOCKED).',
    csg_script: 'import os\nbase = eval("os.system(\'id\')")',
    parts: ['base'],
    mates: [],
    non_manifold_edges: 0,
    brdf_energy_max: 0.91,
  },
  breach: {
    id: 'breach',
    label: 'Energy / Manifold Breach',
    summary: 'AST-safe & connected, but violates Invariant 2 (non_manifold_edges > 0, brdf_energy_max > 1.0).',
    csg_script: 'housing = cylinder(r=12, h=5)\ncap = cylinder(r=12, h=2)',
    parts: ['housing', 'cap'],
    mates: [{ part_a: 'housing', part_b: 'cap', mate_type: 'coaxial' }],
    non_manifold_edges: 3,
    brdf_energy_max: 1.24,
  },
};
