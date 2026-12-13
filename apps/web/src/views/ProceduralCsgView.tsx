import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Select, TextArea, TextField } from '@mehtama1234/signal-desk-ui';
import { evaluateProceduralCsg, isAbortError } from '../api/client';
import { CSG_PRESETS, GOLDEN_ASSET_FALLBACKS, type CsgPreset } from '../api/fixtures';
import type {
  GateEvaluation,
  MateType,
  ProceduralCsgResponse,
  TypedMate,
} from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { gatePillClass } from '../components/ProvenanceInspector';
import { PRODUCT_CONCEPTS, ProductWhyBanner } from '../components/ConceptExplainer';

const MATE_TYPES: Array<{ value: MateType; label: string }> = [
  { value: 'peg_in_socket', label: 'peg_in_socket' },
  { value: 'hinge_axis', label: 'hinge_axis' },
  { value: 'planar_flush', label: 'planar_flush' },
  { value: 'coaxial', label: 'coaxial' },
];

function computeConnectedParts(parts: string[], mates: TypedMate[]): Set<string> {
  if (parts.length === 0) return new Set();
  const partSet = new Set(parts);
  const adj = new Map<string, string[]>();
  for (const p of partSet) adj.set(p, []);
  for (const m of mates) {
    if (partSet.has(m.part_a) && partSet.has(m.part_b)) {
      adj.get(m.part_a)?.push(m.part_b);
      adj.get(m.part_b)?.push(m.part_a);
    }
  }
  const visited = new Set<string>();
  const stack = [parts[0]];
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) stack.push(nxt);
    }
  }
  return visited;
}

function synthesizeGateEvaluations(res: ProceduralCsgResponse): GateEvaluation[] {
  const metrics = (res.evidence_bundle.metrics ?? {}) as Record<string, unknown>;
  const violations = Array.isArray(metrics.ast_violations)
    ? (metrics.ast_violations as string[])
    : [];
  const nm = Number(metrics.non_manifold_edges ?? 0);
  const brdf = Number(metrics.brdf_energy_max ?? 0);
  const inv2Passed = nm === 0 && brdf <= 1.0;

  return [
    {
      invariant_id: 1,
      name: 'ADR-004 AST Sandbox',
      passed: res.ast_safe,
      gate_status: res.ast_safe ? 'PASS' : 'GATED_BLOCKED',
      reasons: res.ast_safe ? [] : violations,
      details: { script_sha256: res.script_sha256.slice(0, 16) },
    },
    {
      invariant_id: 2,
      name: 'Typed-Mate Assembly Graph',
      passed: res.assembly_connected,
      gate_status: res.assembly_connected ? 'PASS' : 'GATED_BLOCKED',
      reasons: res.assembly_connected ? [] : [String(metrics.gate_reason ?? 'disconnected_assembly_graph')],
      details: {
        part_count: Number(metrics.part_count ?? 0),
        mate_count: Number(metrics.mate_count ?? 0),
      },
    },
    {
      invariant_id: 2,
      name: 'Manifold & BRDF Energy Conservation',
      passed: inv2Passed,
      gate_status: inv2Passed ? 'PASS' : 'GATED_BLOCKED',
      reasons: inv2Passed ? [] : ['invariant2_manifold_or_brdf_energy_breach'],
      details: { non_manifold_edges: nm, brdf_energy_max: brdf },
    },
  ];
}

export const ProceduralCsgView: React.FC = () => {
  const { setProductResult, activeAssetSha } = useStudioStore();

  const initialPreset = CSG_PRESETS.valid;
  const [csgScript, setCsgScript] = useState(initialPreset.csg_script);
  const [parts, setParts] = useState<string[]>(initialPreset.parts);
  const [mates, setMates] = useState<TypedMate[]>(initialPreset.mates);
  const [nonManifoldEdges, setNonManifoldEdges] = useState(initialPreset.non_manifold_edges);
  const [brdfEnergyMax, setBrdfEnergyMax] = useState(initialPreset.brdf_energy_max);

  const [newPartName, setNewPartName] = useState('');
  const [matePartA, setMatePartA] = useState(initialPreset.parts[0] ?? 'base');
  const [matePartB, setMatePartB] = useState(initialPreset.parts[1] ?? 'shaft');
  const [mateType, setMateType] = useState<MateType>('peg_in_socket');

  const [response, setResponse] = useState<ProceduralCsgResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runEvaluate = useCallback(
    async (
      inputSha: string,
      opts: {
        csg_script: string;
        parts: string[];
        mates: TypedMate[];
        non_manifold_edges: number;
        brdf_energy_max: number;
      },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const res = await evaluateProceduralCsg(
          {
            input_sha256: inputSha,
            csg_script: opts.csg_script,
            parts: opts.parts,
            mates: opts.mates,
            non_manifold_edges: opts.non_manifold_edges,
            brdf_energy_max: opts.brdf_energy_max,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setResponse(res);
        setProductResult({
          product: 'surface',
          metrics: (res.evidence_bundle.metrics ?? {}) as Record<string, unknown>,
          gate_status: res.gate_status,
          gate_evaluations: synthesizeGateEvaluations(res),
          cache_hit: false,
          evidence_bundle: res.evidence_bundle,
        });
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Procedural CSG evaluation failed');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [setProductResult],
  );

  useEffect(() => {
    const inputSha = activeAssetSha || GOLDEN_ASSET_FALLBACKS.surface.input_sha256;
    void runEvaluate(inputSha, {
      csg_script: initialPreset.csg_script,
      parts: initialPreset.parts,
      mates: initialPreset.mates,
      non_manifold_edges: initialPreset.non_manifold_edges,
      brdf_energy_max: initialPreset.brdf_energy_max,
    });
    return () => {
      abortRef.current?.abort();
    };
  }, [activeAssetSha, initialPreset, runEvaluate]);

  const applyPreset = (preset: CsgPreset) => {
    setCsgScript(preset.csg_script);
    setParts(preset.parts);
    setMates(preset.mates);
    setNonManifoldEdges(preset.non_manifold_edges);
    setBrdfEnergyMax(preset.brdf_energy_max);
    setMatePartA(preset.parts[0] ?? 'base');
    setMatePartB(preset.parts[1] ?? preset.parts[0] ?? 'base');
    const inputSha = activeAssetSha || GOLDEN_ASSET_FALLBACKS.surface.input_sha256;
    void runEvaluate(inputSha, {
      csg_script: preset.csg_script,
      parts: preset.parts,
      mates: preset.mates,
      non_manifold_edges: preset.non_manifold_edges,
      brdf_energy_max: preset.brdf_energy_max,
    });
  };

  const handleAddPart = () => {
    const clean = newPartName.trim().replace(/\s+/g, '_');
    if (!clean || parts.includes(clean)) return;
    const nextParts = [...parts, clean];
    setParts(nextParts);
    setNewPartName('');
    setMatePartB(clean);
  };

  const handleRemovePart = (part: string) => {
    if (parts.length <= 1) return;
    const nextParts = parts.filter((p) => p !== part);
    const nextMates = mates.filter((m) => m.part_a !== part && m.part_b !== part);
    setParts(nextParts);
    setMates(nextMates);
    if (!nextParts.includes(matePartA)) setMatePartA(nextParts[0]);
    if (!nextParts.includes(matePartB)) setMatePartB(nextParts[nextParts.length - 1]);
  };

  const handleAddMate = () => {
    if (!matePartA || !matePartB || matePartA === matePartB) return;
    const exists = mates.some(
      (m) =>
        ((m.part_a === matePartA && m.part_b === matePartB) ||
          (m.part_a === matePartB && m.part_b === matePartA)) &&
        m.mate_type === mateType,
    );
    if (exists) return;
    setMates([...mates, { part_a: matePartA, part_b: matePartB, mate_type: mateType }]);
  };

  const handleRemoveMate = (index: number) => {
    setMates(mates.filter((_, i) => i !== index));
  };

  const metrics = (response?.evidence_bundle.metrics ?? {}) as Record<string, unknown>;
  const astSafe = response?.ast_safe ?? true;
  const astViolations = Array.isArray(metrics.ast_violations)
    ? (metrics.ast_violations as string[])
    : [];
  const assemblyConnected = response?.assembly_connected ?? true;
  const gateReason = String(metrics.gate_reason ?? 'pending_evaluation');
  const scriptSha = response?.script_sha256 ?? '';

  const connectedSet = useMemo(() => computeConnectedParts(parts, mates), [parts, mates]);

  // Compute SVG layout positions for assembly connectivity graph
  const nodePositions = useMemo(() => {
    const cx = 170;
    const cy = 98;
    const r = parts.length <= 2 ? 56 : 68;
    return parts.map((name, idx) => {
      const angle = (idx / Math.max(1, parts.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        name,
        x: cx + Math.cos(angle) * (parts.length === 1 ? 0 : r),
        y: cy + Math.sin(angle) * (parts.length === 1 ? 0 : r),
        connected: connectedSet.has(name),
      };
    });
  }, [parts, connectedSet]);

  const posMap = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const node of nodePositions) m.set(node.name, { x: node.x, y: node.y });
    return m;
  }, [nodePositions]);

  // BRDF energy conservation semicircular gauge (0.0 -> 1.5 scale, 1.0 threshold)
  const brdfClamped = Math.max(0, Math.min(1.5, brdfEnergyMax));
  const brdfFrac = brdfClamped / 1.5;
  const brdfOk = brdfEnergyMax <= 1.0;
  const manifoldOk = nonManifoldEdges === 0;
  const arcRadius = 56;
  const arcLen = Math.PI * arcRadius;
  const dashOffset = arcLen * (1 - brdfFrac);

  const partOptions = parts.map((p) => ({ value: p, label: p }));

  return (
    <section className="lm-stage" data-testid="csg-view">
      <div className="sd-card">
        <div className="lm-product-header">
          <div>
            <span className="sd-eyebrow">
              ADR-004 Workbench · Invariant 2 · Limit: Boundary Constraint · POST /v1/surface/procedural-csg
            </span>
            <h2 className="sd-section-title">
              Procedural CSG &amp; Typed-Mate Assembly Workbench
            </h2>
          </div>
          <span
            className={gatePillClass(response?.gate_status ?? 'PASS')}
            data-testid="csg-gate-pill"
          >
            {response?.gate_status ?? 'READY'}
          </span>
        </div>
        <ProductWhyBanner concept={PRODUCT_CONCEPTS.csg} />

        <div className="lm-preset-bar" role="group" aria-label="ADR-004 verification presets">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="csg-preset-valid"
            onClick={() => applyPreset(CSG_PRESETS.valid)}
          >
            Valid Connected Assembly
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="csg-preset-disconnected"
            onClick={() => applyPreset(CSG_PRESETS.disconnected)}
          >
            Disconnected Mate
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="csg-preset-ast-injection"
            onClick={() => applyPreset(CSG_PRESETS.ast_injection)}
          >
            AST Injection
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="csg-preset-breach"
            onClick={() => applyPreset(CSG_PRESETS.breach)}
          >
            Energy / Manifold Breach
          </Button>
        </div>

        {error && <div className="lm-status-banner lm-status-banner--error">{error}</div>}

        <div className="lm-kpi-grid">
          <div className="sd-kpi" data-testid="csg-ast-status">
            <span className="sd-kpi__label">AST Sandbox</span>
            <span className="sd-kpi__value">{astSafe ? 'SAFE' : 'REJECTED'}</span>
            <span className="sd-kpi__hint">
              {astViolations.length > 0 ? astViolations.join(', ') : 'Zero forbidden ops'}
            </span>
          </div>
          <div className="sd-kpi" data-testid="csg-connectivity-status">
            <span className="sd-kpi__label">Assembly Graph</span>
            <span className="sd-kpi__value">
              {assemblyConnected ? 'CONNECTED' : 'DISCONNECTED'}
            </span>
            <span className="sd-kpi__hint">
              {parts.length} parts · {mates.length} typed mates
            </span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Non-Manifold Edges</span>
            <span className="sd-kpi__value">{nonManifoldEdges}</span>
            <span className="sd-kpi__hint">Gate: == 0 watertight</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">BRDF Energy Max</span>
            <span className="sd-kpi__value">{brdfEnergyMax.toFixed(2)}</span>
            <span className="sd-kpi__hint">Gate: &lt;= 1.00 conserved</span>
          </div>
        </div>

        <div className="lm-viz-grid">
          <div className="lm-viz-frame" data-testid="csg-connectivity-graph">
            <div className="lm-asset-header">
              <span className="sd-eyebrow">Typed-Mate Connectivity Graph</span>
              <span
                className={assemblyConnected ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--danger'}
              >
                {assemblyConnected ? 'Connected' : 'Orphan Detected'}
              </span>
            </div>
            <svg
              className="lm-svg"
              viewBox="0 0 340 196"
              role="img"
              aria-label="Procedural CSG assembly connectivity graph"
            >
              {mates.map((mate, idx) => {
                const a = posMap.get(mate.part_a);
                const b = posMap.get(mate.part_b);
                if (!a || !b) return null;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                return (
                  <g key={`${mate.part_a}-${mate.part_b}-${mate.mate_type}-${idx}`}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="var(--sd-accent-1)"
                      strokeWidth="2"
                    />
                    <text
                      x={mx}
                      y={my - 4}
                      textAnchor="middle"
                      fill="var(--sd-muted)"
                      fontSize="8.5"
                      fontFamily="var(--sd-font-mono)"
                    >
                      {mate.mate_type}
                    </text>
                  </g>
                );
              })}

              {nodePositions.map((node) => (
                <g key={node.name}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="18"
                    fill={node.connected ? 'var(--sd-ok-bg)' : 'var(--sd-danger-bg)'}
                    stroke={node.connected ? 'var(--sd-ok)' : 'var(--sd-danger)'}
                    strokeWidth="2"
                  />
                  <text
                    x={node.x}
                    y={node.y + 3}
                    textAnchor="middle"
                    fill="var(--sd-ink)"
                    fontSize="9"
                    fontFamily="var(--sd-font-mono)"
                  >
                    {node.name.slice(0, 8)}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="lm-viz-frame" data-testid="csg-manifold-brdf-gauge">
            <div className="lm-asset-header">
              <span className="sd-eyebrow">Manifold &amp; BRDF Energy Gauge</span>
              <span className={manifoldOk && brdfOk ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--danger'}>
                {manifoldOk && brdfOk ? 'Invariant 2 PASS' : 'Invariant 2 BREACH'}
              </span>
            </div>
            <svg
              className="lm-svg"
              viewBox="0 0 340 196"
              role="img"
              aria-label="Manifold and BRDF energy conservation gauge"
            >
              <path
                d="M 114 134 A 56 56 0 0 1 226 134"
                fill="none"
                stroke="var(--sd-border-strong)"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M 114 134 A 56 56 0 0 1 226 134"
                fill="none"
                stroke={brdfOk ? 'var(--sd-ok)' : 'var(--sd-danger)'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={arcLen}
                strokeDashoffset={dashOffset}
              />
              {/* 1.00 energy conservation limit marker at 2/3 of 1.5 scale (120 deg from left) */}
              <line
                x1="198"
                y1="85"
                x2="206"
                y2="71"
                stroke="var(--sd-danger)"
                strokeWidth="2"
              />
              <text
                x="212"
                y="72"
                fill="var(--sd-muted)"
                fontSize="9"
                fontFamily="var(--sd-font-mono)"
              >
                1.00 max
              </text>
              <text
                x="170"
                y="122"
                textAnchor="middle"
                fill="var(--sd-ink)"
                fontSize="18"
                fontWeight="700"
                fontFamily="var(--sd-font-mono)"
              >
                {brdfEnergyMax.toFixed(2)}
              </text>
              <text
                x="170"
                y="140"
                textAnchor="middle"
                fill="var(--sd-muted)"
                fontSize="9.5"
                fontFamily="var(--sd-font-mono)"
              >
                BRDF albedo+spec
              </text>
              <text
                x="170"
                y="168"
                textAnchor="middle"
                fill={manifoldOk ? 'var(--sd-ok)' : 'var(--sd-danger)'}
                fontSize="10.5"
                fontFamily="var(--sd-font-mono)"
              >
                non_manifold_edges={nonManifoldEdges} ({manifoldOk ? 'watertight' : 'breach'})
              </text>
              <text
                x="170"
                y="184"
                textAnchor="middle"
                fill="var(--sd-muted)"
                fontSize="9"
                fontFamily="var(--sd-font-mono)"
              >
                reason={gateReason}
              </text>
            </svg>
          </div>
        </div>

        <div className="lm-viz-grid">
          <div className="lm-viz-frame">
            <span className="sd-eyebrow">Part &amp; Typed-Mate Builder</span>
            <div className="lm-inline-meta">
              {parts.map((part) => (
                <span key={part} className="sd-badge">
                  {part}
                  {parts.length > 1 && (
                    <button
                      type="button"
                      className="lm-chip-remove"
                      aria-label={`Remove part ${part}`}
                      onClick={() => handleRemovePart(part)}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>

            <div className="lm-controls-bar">
              <TextField
                label="New Part"
                type="text"
                value={newPartName}
                placeholder="e.g. bracket"
                onChange={(e) => setNewPartName(e.target.value)}
                data-testid="csg-part-input"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="csg-add-part-btn"
                onClick={handleAddPart}
              >
                + Add Part
              </Button>
            </div>

            <div className="lm-controls-bar">
              <Select
                label="Part A"
                options={partOptions}
                value={matePartA}
                onChange={(e) => setMatePartA(e.target.value)}
              />
              <Select
                label="Part B"
                options={partOptions}
                value={matePartB}
                onChange={(e) => setMatePartB(e.target.value)}
              />
              <Select
                label="Mate Type"
                options={MATE_TYPES}
                value={mateType}
                onChange={(e) => setMateType(e.target.value as MateType)}
                data-testid="csg-mate-type-select"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="csg-add-mate-btn"
                onClick={handleAddMate}
              >
                + Add Mate
              </Button>
            </div>

            <ul className="lm-kv-list" aria-label="Configured typed mates">
              {mates.map((m, idx) => (
                <li key={`${m.part_a}-${m.part_b}-${m.mate_type}-${idx}`} className="lm-kv-row lm-kv-row--inline">
                  <code className="lm-kv-value">
                    {m.part_a} ⇄ {m.part_b} ({m.mate_type})
                  </code>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRemoveMate(idx)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lm-viz-frame">
            <div className="lm-asset-header">
              <span className="sd-eyebrow">Parametric CSG Script (AST Sandbox)</span>
              {scriptSha && (
                <span className="sd-badge" title={`script_sha256: ${scriptSha}`}>
                  script {scriptSha.slice(0, 12)}
                </span>
              )}
            </div>
            <TextArea
              label="CSG Script"
              rows={6}
              value={csgScript}
              onChange={(e) => setCsgScript(e.target.value)}
              data-testid="csg-script-input"
            />

            <div className="lm-controls-bar">
              <label className="lm-field">
                <span className="lm-field-label">Non-Manifold Edges ({nonManifoldEdges})</span>
                <input
                  type="range"
                  className="lm-range"
                  min={0}
                  max={10}
                  step={1}
                  value={nonManifoldEdges}
                  onChange={(e) => setNonManifoldEdges(Number(e.target.value))}
                />
              </label>

              <label className="lm-field">
                <span className="lm-field-label">BRDF Energy Max ({brdfEnergyMax.toFixed(2)})</span>
                <input
                  type="range"
                  className="lm-range"
                  min={0.1}
                  max={1.5}
                  step={0.01}
                  value={brdfEnergyMax}
                  onChange={(e) => setBrdfEnergyMax(Number(e.target.value))}
                />
              </label>

              <Button
                type="button"
                variant="primary"
                disabled={loading}
                data-testid="csg-run-btn"
                onClick={() =>
                  void runEvaluate(
                    activeAssetSha || GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
                    {
                      csg_script: csgScript,
                      parts,
                      mates,
                      non_manifold_edges: nonManifoldEdges,
                      brdf_energy_max: brdfEnergyMax,
                    },
                  )
                }
              >
                {loading ? 'Evaluating...' : 'Evaluate CSG Assembly'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
