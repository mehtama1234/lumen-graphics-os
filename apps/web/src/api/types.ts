export type ProductName = 'surface' | 'contact' | 'shader' | 'motion' | 'twin';

export type GateStatus =
  | 'PASS'
  | 'GATED_BLOCKED'
  | 'CALIBRATION_REQUIRED'
  | 'SAFE_HOLD';

import type { FundamentalLimit as SharedFundamentalLimit, WhyLadder as SharedWhyLadder } from '@mehtama1234/signal-desk-ui/vision';

export type FundamentalLimit = SharedFundamentalLimit;

export type ReviewStatus =
  | 'draft_awaiting_meaning_review'
  | 'approved'
  | 'rejected';

export type AssetKind = 'mesh' | 'material' | 'scene' | 'motion' | 'twin' | 'raw';
export type AssetSourceType = 'public' | 'company' | 'reading' | 'illustrative';

export type ColorProfile = 'sRGB' | 'DisplayP3' | 'ACEScg' | 'Rec2020';

export type ThemeMode = 'research-light' | 'research-dark';

export type InspectorTab = 'provenance' | 'gates' | 'receipt';

export interface HealthResponse {
  status: 'ok';
  worker_mode: 'mock' | 'gpu';
  version: string;
}

export interface C2PAManifest {
  manifest_id: string;
  asset_sha256: string;
  claim_generator: string;
  issuer: string;
  actions: string[];
  metadata?: Record<string, unknown>;
  payload_digest: string;
  signature_hmac_sha256: string;
  verified: boolean;
}

export interface AssetRecord {
  asset_id: string;
  name: string;
  kind: AssetKind | string;
  payload_sha256: string;
  openusd_uri: string;
  c2pa_manifest: C2PAManifest | Record<string, unknown>;
}

export interface CreateAssetRequest {
  name: string;
  kind: AssetKind;
  content_base64?: string;
  payload_text?: string;
  openusd_uri?: string;
  declared_source_type?: AssetSourceType;
}

export interface SiggraphTrace {
  pillar: string;
  subtheme: string;
  lab_receipt: string;
  source_sha256: string;
}

export interface SightlineInterop {
  peer_platform?: string;
  peer_schema_version?: string;
  peer_bundle_sha256?: string;
  compatible_envelope?: boolean;
}

export interface EvidenceBundle {
  schema_version: '1.0.0' | string;
  run_id: string;
  product: ProductName;
  input_sha256: string;
  bundle_sha256: string;
  fundamental_limit: FundamentalLimit;
  model_id: string;
  params_hash: string;
  c2pa_verified: boolean;
  gate_status: GateStatus;
  review_status: ReviewStatus;
  claims_allowed: boolean;
  siggraph_trace?: SiggraphTrace;
  metrics?: Record<string, unknown>;
  openusd_uri?: string;
  c2pa_manifest?: C2PAManifest;
  sightline_interop?: SightlineInterop;
}

export interface GateEvaluation {
  invariant_id: number;
  name: string;
  passed: boolean;
  gate_status: GateStatus;
  reasons: string[];
  details: Record<string, unknown>;
}

export interface ProductResponse {
  product: ProductName;
  metrics: Record<string, unknown>;
  gate_status: GateStatus;
  gate_evaluations: GateEvaluation[];
  cache_hit: boolean;
  evidence_bundle: EvidenceBundle;
}

export interface WhyLadder {
  what_changed: SharedWhyLadder['whatChanged'];
  why_it_helps: SharedWhyLadder['whyItHelps'];
  why_that_matters: SharedWhyLadder['whyThatMatters'];
  fundamental_limit: FundamentalLimit | string;
  simple_picture: SharedWhyLadder['simplePicture'];
  disproof_test: SharedWhyLadder['disproofTest'];
}

export interface ResearchPillar {
  pillar?: string;
  subtheme?: string;
  lab_receipt?: string;
  source_sha256?: string;
  survey_path?: string;
  [key: string]: unknown;
}

export interface ResearchTraceResponse {
  product: ProductName;
  binding_fundamental_limit: FundamentalLimit | string;
  pillars: ResearchPillar[];
  why_ladder: WhyLadder;
  everyday_words: string[];
  review_status: ReviewStatus;
  claims_allowed: boolean;
}

export interface SurfaceRequest {
  input_sha256: string;
  views: number;
  smoothing_iterations: number;
  area_lock: boolean;
  albedo_gain: number;
}

export interface ContactRequest {
  input_sha256: string;
  stiffness: number;
  dt: number;
  steps: number;
  use_ipc_barrier: boolean;
  damping: number;
}

export interface ContactTelemetryFrame {
  seq: number;
  timestamp_ms: number;
  tick_hz: number;
  max_penetration_mm: number;
  energy_drift_pct: number;
  contact_gap_mm: number;
  displacement: number;
  solver_mode: 'ipc_implicit' | 'explicit_euler';
  gate_status: GateStatus;
}

export interface ContactControlMessage {
  use_ipc_barrier?: boolean;
  stiffness?: number;
  dt?: number;
  reset?: boolean;
}

export interface ShaderRequest {
  input_sha256: string;
  spp: number;
  importance_sampling: boolean;
  light_azimuth_deg: number;
  light_elevation_deg: number;
  exposure: number;
  max_bounces: number;
}

export interface ShaderProgressEvent {
  pass_index: number;
  total_passes: number;
  spp_accumulated: number;
  frame_time_ms: number;
  flux_error_pct: number;
  rmse: number;
  preview_grid?: number[][];
}

export interface MotionRequest {
  input_sha256: string;
  target_scale: number;
  floor_lock: boolean;
  memory_weight: number;
  joint_limit_clamp: boolean;
}

export interface TwinRequest {
  input_sha256: string;
  foveated_rendering: boolean;
  domain_randomization: boolean;
  color_profile: ColorProfile;
  usd_layer_override: string;
  sightline_bundle_sha256?: string | null;
}

export type MateType = 'peg_in_socket' | 'hinge_axis' | 'planar_flush' | 'coaxial';

export interface TypedMate {
  part_a: string;
  part_b: string;
  mate_type: MateType;
}

export interface ProceduralCsgRequest {
  input_sha256: string;
  csg_script: string;
  parts: string[];
  mates: TypedMate[];
  non_manifold_edges: number;
  brdf_energy_max: number;
}

export interface ProceduralCsgMetrics {
  ast_safe: boolean;
  ast_violations: string[];
  script_sha256: string;
  part_count: number;
  mate_count: number;
  assembly_connected: boolean;
  non_manifold_edges: number;
  brdf_energy_max: number;
  gate_reason: string;
}

export interface ProceduralCsgResponse {
  gate_status: GateStatus;
  ast_safe: boolean;
  assembly_connected: boolean;
  script_sha256: string;
  evidence_bundle: EvidenceBundle;
}

export type AdaptiveCsgRoutingTier =
  | 'FAST_COMPILED_SURFACE'
  | 'DISTILLED_CSG_SKILL_HIT'
  | 'AGENTIC_CSG_SURGEON';

export interface CsgSkillRecord {
  skill_id: string;
  failure_signature: string;
  operator_chain: string;
  source_paper: string;
  repair_script: string;
  skill_sha256: string;
  seeded: boolean;
  verified_invariant_2: boolean;
  bundle_sha256?: string | null;
  tenant_id: string;
}

export interface AdaptiveCsgRequest {
  input_sha256: string;
  failure_signature?: string | null;
  non_manifold_edges?: number;
  brdf_energy_max?: number;
  baseline_error_mm?: number;
  candidate_script?: string | null;
  candidate_non_manifold_edges?: number | null;
  candidate_brdf_energy_max?: number | null;
  candidate_error_mm?: number | null;
  force_tier3_surgeon?: boolean;
  promote_on_pass?: boolean;
}

export interface AdaptiveCsgResponse {
  routing_tier: AdaptiveCsgRoutingTier;
  latency_ms: number;
  agent_compute_ms: number;
  gate_status: GateStatus;
  gate_reason: string;
  matched_skill_id?: string | null;
  matched_skill_sha256?: string | null;
  ast_safe: boolean;
  ast_violations: string[];
  anti_degradation_triggered: boolean;
  baseline_preserved: boolean;
  promoted_to_skill_bank: boolean;
  promoted_skill_id?: string | null;
  metrics: Record<string, unknown>;
  evidence_bundle: EvidenceBundle;
}

export interface CsgSkillBankResponse {
  tenant_id: string;
  total_skills: number;
  seeded_count: number;
  promoted_count: number;
  skills: CsgSkillRecord[];
}

export interface SiggraphPillarNavItem {
  id: string;
  labId: string;
  slug: string;
  title: string;
  product: ProductName;
  route: string;
  limit: FundamentalLimit;
  subtheme: string;
  whyQuestion: string;
  plainAnswer: string;
  disproofTest: string;
}
