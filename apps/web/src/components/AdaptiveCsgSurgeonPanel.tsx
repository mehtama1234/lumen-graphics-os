import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@mehtama1234/signal-desk-ui';
import { evaluateAdaptiveCsg, fetchCsgSkillBank, isAbortError } from '../api/client';
import type {
  AdaptiveCsgRequest,
  AdaptiveCsgResponse,
  CsgSkillBankResponse,
} from '../api/types';
import { gatePillClass } from './ProvenanceInspector';
import './adaptive-csg-surgeon.css';

interface AdaptiveScenario {
  id: 'watertight' | 'seam' | 'recosplat' | 'brdf-blowup';
  testId: string;
  label: string;
  summary: string;
  buildRequest: (inputSha256: string) => AdaptiveCsgRequest;
}

const ADAPTIVE_SCENARIOS: readonly AdaptiveScenario[] = [
  {
    id: 'watertight',
    testId: 'adaptive-scenario-watertight',
    label: 'Watertight Scan -> Fast Compiled 12 ms',
    summary: 'Clean watertight mesh passes Invariant 2 directly with zero agent compute.',
    buildRequest: (input_sha256) => ({
      input_sha256,
      failure_signature: null,
      non_manifold_edges: 0,
      brdf_energy_max: 0.89,
      baseline_error_mm: 0.24,
    }),
  },
  {
    id: 'seam',
    testId: 'adaptive-scenario-seam',
    label: 'Non-Manifold Seam -> Distilled Skill Hit 35 ms',
    summary: 'Recurring seam signature matches SHA-256 verified DiscreteLaplacian + SeamWeld.',
    buildRequest: (input_sha256) => ({
      input_sha256,
      failure_signature: 'non_manifold_seam',
      non_manifold_edges: 6,
      brdf_energy_max: 0.92,
      baseline_error_mm: 1.35,
    }),
  },
  {
    id: 'recosplat',
    testId: 'adaptive-scenario-recosplat',
    label: 'ReCoSplat Drift Handoff -> Agentic CSG Surgeon',
    summary: 'Novel ReCoSplat pose-drift seam synthesizes a verified patch and promotes to Skill Bank.',
    buildRequest: (input_sha256) => ({
      input_sha256,
      failure_signature: 'recosplat_drift_novel_voxel_seam',
      non_manifold_edges: 4,
      brdf_energy_max: 0.94,
      baseline_error_mm: 1.55,
      candidate_non_manifold_edges: 0,
      candidate_brdf_energy_max: 0.91,
      candidate_error_mm: 0.62,
      force_tier3_surgeon: true,
      promote_on_pass: true,
    }),
  },
  {
    id: 'brdf-blowup',
    testId: 'adaptive-scenario-brdf-blowup',
    label: 'BRDF Energy Blowup -> Anti-Degradation Guard Preserves Baseline!',
    summary: 'Candidate BRDF energy 1.38 breaches OpenPBR <= 1.0; guard blocks overwrite and keeps baseline.',
    buildRequest: (input_sha256) => ({
      input_sha256,
      failure_signature: 'reflective_albedo_blowup_novel',
      non_manifold_edges: 0,
      brdf_energy_max: 0.91,
      baseline_error_mm: 0.78,
      candidate_non_manifold_edges: 0,
      candidate_brdf_energy_max: 1.38,
      candidate_error_mm: 0.72,
      force_tier3_surgeon: true,
      promote_on_pass: true,
    }),
  },
];

interface CrossTaskDiagramProps {
  response: AdaptiveCsgResponse | null;
}

const CrossTaskCompositionSvg: React.FC<CrossTaskDiagramProps> = ({ response }) => {
  const tier = response?.routing_tier ?? 'FAST_COMPILED_SURFACE';
  const blocked = response?.gate_status === 'GATED_BLOCKED';
  const tier1Active = tier === 'FAST_COMPILED_SURFACE';
  const tier2Active = tier === 'DISTILLED_CSG_SKILL_HIT';
  const tier3Active = tier === 'AGENTIC_CSG_SURGEON';
  const skillActive = tier2Active || Boolean(response?.promoted_to_skill_bank);

  return (
    <div className="lm-adaptive-svg-frame">
      <svg
        data-testid="cross-task-composition-svg"
        role="img"
        aria-label="Cross-Task Graphics Composition and 3-Tier Adaptive Compute Router diagram"
        viewBox="0 0 720 220"
        className="lm-svg lm-adaptive-svg"
      >
        <rect
          x="4"
          y="4"
          width="712"
          height="212"
          rx="8"
          fill="var(--sd-bg)"
          stroke="var(--sd-border)"
          strokeWidth="1.2"
        />

        {/* Stage 1: Input & ReCoSplat Interop */}
        <rect
          x="18"
          y="58"
          width="136"
          height="104"
          rx="6"
          fill="var(--sd-surface)"
          stroke="var(--sd-ink)"
          strokeWidth="1.4"
        />
        <text
          x="86"
          y="82"
          textAnchor="middle"
          fill="var(--sd-ink)"
          fontSize="11"
          fontWeight="700"
          fontFamily="var(--sd-font-label)"
        >
          SURFACE / RECOSPLAT
        </text>
        <text
          x="86"
          y="102"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="10"
          fontFamily="var(--sd-font-mono)"
        >
          SHA-256 Mesh Handoff
        </text>
        <text
          x="86"
          y="122"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="10"
          fontFamily="var(--sd-font-mono)"
        >
          Invariant 2 Probe
        </text>
        <text
          x="86"
          y="144"
          textAnchor="middle"
          fill="var(--sd-accent-1)"
          fontSize="9.5"
          fontFamily="var(--sd-font-mono)"
        >
          NM == 0 | BRDF &lt;= 1.0
        </text>

        {/* Connectors: Stage 1 -> 3 Tiers */}
        <line
          x1="154"
          y1="82"
          x2="196"
          y2="46"
          stroke={tier1Active ? 'var(--sd-ok)' : 'var(--sd-border-strong)'}
          strokeWidth={tier1Active ? '2.4' : '1.2'}
        />
        <line
          x1="154"
          y1="110"
          x2="196"
          y2="110"
          stroke={tier2Active ? 'var(--sd-accent-1)' : 'var(--sd-border-strong)'}
          strokeWidth={tier2Active ? '2.4' : '1.2'}
        />
        <line
          x1="154"
          y1="138"
          x2="196"
          y2="174"
          stroke={tier3Active ? 'var(--sd-warn)' : 'var(--sd-border-strong)'}
          strokeWidth={tier3Active ? '2.4' : '1.2'}
        />

        {/* Tier 1 Node */}
        <rect
          x="196"
          y="20"
          width="174"
          height="52"
          rx="6"
          fill={tier1Active ? 'var(--sd-ok-bg)' : 'var(--sd-surface)'}
          stroke={tier1Active ? 'var(--sd-ok)' : 'var(--sd-border)'}
          strokeWidth={tier1Active ? '2.2' : '1.2'}
        />
        <text
          x="283"
          y="42"
          textAnchor="middle"
          fill={tier1Active ? 'var(--sd-ok)' : 'var(--sd-ink)'}
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--sd-font-label)"
        >
          TIER 1: FAST COMPILED
        </text>
        <text
          x="283"
          y="59"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9.5"
          fontFamily="var(--sd-font-mono)"
        >
          ~12 ms | 0 ms Agent
        </text>

        {/* Tier 2 Node */}
        <rect
          x="196"
          y="84"
          width="174"
          height="52"
          rx="6"
          fill={tier2Active ? 'var(--sd-accent-soft)' : 'var(--sd-surface)'}
          stroke={tier2Active ? 'var(--sd-accent-1)' : 'var(--sd-border)'}
          strokeWidth={tier2Active ? '2.2' : '1.2'}
        />
        <text
          x="283"
          y="106"
          textAnchor="middle"
          fill={tier2Active ? 'var(--sd-accent-1)' : 'var(--sd-ink)'}
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--sd-font-label)"
        >
          TIER 2: DISTILLED SKILL
        </text>
        <text
          x="283"
          y="123"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9.5"
          fontFamily="var(--sd-font-mono)"
        >
          ~35 ms | SHA-256 Verified
        </text>

        {/* Tier 3 Node */}
        <rect
          x="196"
          y="148"
          width="174"
          height="52"
          rx="6"
          fill={tier3Active ? 'var(--sd-warn-bg)' : 'var(--sd-surface)'}
          stroke={tier3Active ? 'var(--sd-warn)' : 'var(--sd-border)'}
          strokeWidth={tier3Active ? '2.2' : '1.2'}
        />
        <text
          x="283"
          y="170"
          textAnchor="middle"
          fill={tier3Active ? 'var(--sd-warn)' : 'var(--sd-ink)'}
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--sd-font-label)"
        >
          TIER 3: AGENTIC SURGEON
        </text>
        <text
          x="283"
          y="187"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9.5"
          fontFamily="var(--sd-font-mono)"
        >
          AST Sandbox + Synthesis
        </text>

        {/* Cross-Task Skill Bank */}
        <line
          x1="370"
          y1="110"
          x2="404"
          y2="110"
          stroke={skillActive ? 'var(--sd-accent-1)' : 'var(--sd-border-strong)'}
          strokeWidth={skillActive ? '2.4' : '1.2'}
        />
        <rect
          x="404"
          y="64"
          width="136"
          height="92"
          rx="6"
          fill={skillActive ? 'var(--sd-accent-soft)' : 'var(--sd-surface)'}
          stroke={skillActive ? 'var(--sd-accent-1)' : 'var(--sd-border)'}
          strokeWidth={skillActive ? '2.2' : '1.2'}
        />
        <text
          x="472"
          y="88"
          textAnchor="middle"
          fill="var(--sd-ink)"
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--sd-font-label)"
        >
          CSG SKILL BANK
        </text>
        <text
          x="472"
          y="106"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9"
          fontFamily="var(--sd-font-mono)"
        >
          SeamWeld / OpenPBR
        </text>
        <text
          x="472"
          y="122"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9"
          fontFamily="var(--sd-font-mono)"
        >
          Procedura / RetroSplat
        </text>
        <text
          x="472"
          y="142"
          textAnchor="middle"
          fill="var(--sd-accent-1)"
          fontSize="9"
          fontFamily="var(--sd-font-mono)"
        >
          Tenant-Scoped SHA-256
        </text>

        {/* Connectors to Guard / Evidence Output */}
        <line
          x1="370"
          y1="46"
          x2="568"
          y2="84"
          stroke={tier1Active ? 'var(--sd-ok)' : 'var(--sd-border-strong)'}
          strokeWidth={tier1Active ? '2.2' : '1.1'}
        />
        <line
          x1="540"
          y1="110"
          x2="568"
          y2="110"
          stroke={tier2Active ? 'var(--sd-accent-1)' : 'var(--sd-border-strong)'}
          strokeWidth={tier2Active ? '2.2' : '1.1'}
        />
        <line
          x1="370"
          y1="174"
          x2="568"
          y2="142"
          stroke={tier3Active ? (blocked ? 'var(--sd-danger)' : 'var(--sd-warn)') : 'var(--sd-border-strong)'}
          strokeWidth={tier3Active ? '2.4' : '1.1'}
        />

        {/* Stage 4: Anti-Degradation Guard & Canonical Evidence */}
        <rect
          x="568"
          y="54"
          width="134"
          height="112"
          rx="6"
          fill={blocked ? 'var(--sd-danger-bg)' : 'var(--sd-ok-bg)'}
          stroke={blocked ? 'var(--sd-danger)' : 'var(--sd-ok)'}
          strokeWidth="2.2"
        />
        <text
          x="635"
          y="80"
          textAnchor="middle"
          fill={blocked ? 'var(--sd-danger)' : 'var(--sd-ok)'}
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--sd-font-label)"
        >
          {blocked ? 'GUARD BLOCKED' : 'EVIDENCE GATE'}
        </text>
        <text
          x="635"
          y="102"
          textAnchor="middle"
          fill="var(--sd-ink)"
          fontSize="9.5"
          fontFamily="var(--sd-font-mono)"
        >
          {blocked ? 'Baseline Preserved' : 'Invariant 1 & 2 PASS'}
        </text>
        <text
          x="635"
          y="122"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9"
          fontFamily="var(--sd-font-mono)"
        >
          Canonical SHA-256
        </text>
        <text
          x="635"
          y="142"
          textAnchor="middle"
          fill="var(--sd-muted)"
          fontSize="9"
          fontFamily="var(--sd-font-mono)"
        >
          C2PA + OpenUSD Lock
        </text>
      </svg>
    </div>
  );
};

export interface AdaptiveCsgSurgeonPanelProps {
  activeAssetSha: string;
}

export const AdaptiveCsgSurgeonPanel: React.FC<AdaptiveCsgSurgeonPanelProps> = ({
  activeAssetSha,
}) => {
  const [selectedId, setSelectedId] = useState<AdaptiveScenario['id']>('watertight');
  const [response, setResponse] = useState<AdaptiveCsgResponse | null>(null);
  const [skillBank, setSkillBank] = useState<CsgSkillBankResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const runScenario = useCallback(
    async (scenario: AdaptiveScenario) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      setSelectedId(scenario.id);
      setLoading(true);
      setError(null);
      try {
        const evalResult = await evaluateAdaptiveCsg(
          scenario.buildRequest(activeAssetSha),
          controller.signal,
        );
        const bankResult = await fetchCsgSkillBank(controller.signal);
        setResponse(evalResult);
        setSkillBank(bankResult);
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Adaptive CSG request failed');
        }
      } finally {
        if (controllerRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [activeAssetSha],
  );

  useEffect(() => {
    void runScenario(ADAPTIVE_SCENARIOS[0]);
    return () => {
      controllerRef.current?.abort();
    };
  }, [runScenario]);

  const activeScenario =
    ADAPTIVE_SCENARIOS.find((item) => item.id === selectedId) ?? ADAPTIVE_SCENARIOS[0];
  const highlightedSkillId =
    response?.matched_skill_id ?? response?.promoted_skill_id ?? null;

  return (
    <div className="sd-card lm-adaptive-panel" data-testid="adaptive-csg-surgeon-panel">
      <div className="lm-adaptive-header">
        <div>
          <span className="sd-eyebrow">ADR-005 · 3-TIER ADAPTIVE GRAPHICS SURGEON</span>
          <h2 className="sd-section-title">
            Adaptive Compute Router &amp; Cross-Task CSG Skill Bank
          </h2>
          <p className="lm-inline-meta">{activeScenario.summary}</p>
        </div>
        {response && (
          <div className="lm-inline-meta">
            <span
              className="sd-pill sd-pill--accent"
              data-testid="adaptive-tier-badge"
            >
              {response.routing_tier}
            </span>
            <span
              className={gatePillClass(response.gate_status)}
              data-testid="adaptive-gate-pill"
            >
              {response.gate_status}
            </span>
          </div>
        )}
      </div>

      <div
        className="lm-adaptive-scenarios"
        role="group"
        aria-label="ADR-005 adaptive compute scenarios"
      >
        {ADAPTIVE_SCENARIOS.map((scenario) => {
          const active = scenario.id === selectedId;
          return (
            <Button
              key={scenario.id}
              type="button"
              size="sm"
              variant={active ? 'primary' : 'secondary'}
              aria-pressed={active}
              disabled={loading}
              data-testid={scenario.testId}
              onClick={() => void runScenario(scenario)}
            >
              {scenario.label}
            </Button>
          );
        })}
      </div>

      {error && (
        <div className="lm-status-banner lm-status-banner--error" role="alert">
          {error}
        </div>
      )}

      {response && (response.anti_degradation_triggered || response.baseline_preserved) && (
        <div
          className="lm-adaptive-guard-banner"
          role="status"
          data-testid="adaptive-guard-banner"
        >
          <strong>Anti-Degradation Guard Active — Baseline Preserved:</strong>{' '}
          Candidate repair was blocked ({response.gate_reason}). Baseline mesh metrics remain
          intact and Skill Bank promotion was denied.
        </div>
      )}

      {response && (
        <div className="lm-kpi-grid">
          <div className="sd-kpi">
            <span className="sd-kpi__label">Routing Latency</span>
            <span className="sd-kpi__value" data-testid="adaptive-latency-readout">
              {response.latency_ms.toFixed(0)} ms
            </span>
            <span className="sd-kpi__hint">
              Agent compute: {response.agent_compute_ms.toFixed(0)} ms
            </span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">AST &amp; Guard</span>
            <span className="sd-kpi__value">
              {response.baseline_preserved ? 'Baseline Preserved' : response.ast_safe ? 'AST Verified' : 'AST Blocked'}
            </span>
            <span className="sd-kpi__hint">{response.gate_reason}</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Matched / Promoted Skill</span>
            <span className="sd-kpi__value">
              {response.matched_skill_id ?? response.promoted_skill_id ?? 'None (Tier 1 / Blocked)'}
            </span>
            <span className="sd-kpi__hint">
              {response.promoted_to_skill_bank ? 'Promoted to tenant Skill Bank' : 'SHA-256 verified'}
            </span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Evidence Bundle SHA-256</span>
            <span className="lm-adaptive-sha" data-testid="adaptive-bundle-sha256">
              {response.evidence_bundle.bundle_sha256}
            </span>
            <span className="sd-kpi__hint">review_status: {response.evidence_bundle.review_status}</span>
          </div>
        </div>
      )}

      <CrossTaskCompositionSvg response={response} />

      <div>
        <div className="lm-adaptive-header">
          <span className="sd-eyebrow">
            CROSS-TASK CSG SKILL BANK ({skillBank?.total_skills ?? 0} VERIFIED SKILLS ·{' '}
            {skillBank?.seeded_count ?? 0} SEEDED · {skillBank?.promoted_count ?? 0} PROMOTED)
          </span>
        </div>
        <div className="lm-adaptive-skill-list" data-testid="csg-skill-bank-list">
          {(skillBank?.skills ?? []).map((skill) => {
            const isHighlighted = skill.skill_id === highlightedSkillId;
            return (
              <div
                key={skill.skill_id}
                className={
                  isHighlighted
                    ? 'lm-adaptive-skill-card lm-adaptive-skill-card--active'
                    : 'lm-adaptive-skill-card'
                }
              >
                <div className="lm-adaptive-skill-head">
                  <span className="lm-adaptive-skill-sig">{skill.failure_signature}</span>
                  <span className={skill.seeded ? 'sd-badge' : 'sd-pill sd-pill--ok'}>
                    {skill.seeded ? 'Seeded' : 'Promoted'}
                  </span>
                </div>
                <span className="lm-adaptive-skill-op">{skill.operator_chain}</span>
                <span className="lm-adaptive-skill-meta">
                  sha256: {skill.skill_sha256.slice(0, 16)}… · {skill.source_paper}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
