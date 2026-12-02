import React, { useState } from 'react';
import type {
  EvidenceBundle,
  GateEvaluation,
  GateStatus,
  InspectorTab,
  ResearchTraceResponse,
} from '../api/types';

export interface ProvenanceInspectorProps {
  open: boolean;
  onClose: () => void;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  activeAssetSha: string;
  activeGateStatus: GateStatus;
  gateEvaluations: GateEvaluation[];
  bundle: EvidenceBundle | null;
  trace: ResearchTraceResponse | undefined;
}

const ZERO_SHA = '0000000000000000000000000000000000000000000000000000000000000000';

export function gatePillClass(status: GateStatus): string {
  if (status === 'PASS') return 'sd-pill sd-pill--ok';
  if (status === 'CALIBRATION_REQUIRED') return 'sd-pill sd-pill--warn';
  return 'sd-pill sd-pill--danger';
}

export const ProvenanceInspector: React.FC<ProvenanceInspectorProps> = ({
  open,
  onClose,
  activeTab,
  onTabChange,
  activeAssetSha,
  activeGateStatus,
  gateEvaluations,
  bundle,
  trace,
}) => {
  const [copied, setCopied] = useState(false);

  const bundleSha = bundle?.bundle_sha256 ?? ZERO_SHA;
  const inputSha = bundle?.input_sha256 ?? activeAssetSha;
  const c2paVerified = bundle?.c2pa_verified ?? true;
  const reviewStatus =
    bundle?.review_status ?? trace?.review_status ?? 'draft_awaiting_meaning_review';
  const claimsAllowed = bundle?.claims_allowed ?? trace?.claims_allowed ?? false;
  const fundamentalLimit =
    bundle?.fundamental_limit ?? trace?.binding_fundamental_limit ?? 'information';

  const whyLadder = trace?.why_ladder ?? {
    what_changed: 'Loading SIGGRAPH 2026 primary mechanism from /v1/research/trace...',
    why_it_helps: 'Resolving causal mechanism without circular result-words.',
    why_that_matters: 'Binding the graphics pipeline gate to its fundamental physical limit.',
    fundamental_limit: fundamentalLimit,
    simple_picture: 'Awaiting pinned research receipt from backend.',
    disproof_test: 'Verify GET /v1/research/trace/{product} returns HTTP 200 with 5 rungs.',
  };

  const bundleJson = bundle ? JSON.stringify(bundle, null, 2) : '{}';

  const handleCopyJson = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(bundleJson);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard may be unavailable in headless contexts.
    }
  };

  return (
    <>
      <div
        className={`lm-drawer-backdrop ${open ? 'lm-drawer-backdrop--open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`lm-inspector ${open ? 'lm-inspector--open' : ''}`}
        aria-label="Provenance and SIGGRAPH 2026 Research Inspector"
        data-testid="inspector-drawer"
      >
        <div className="lm-inspector-header-mobile">
          <span className="sd-eyebrow">Provenance Inspector</span>
          <button
            type="button"
            className="sd-btn sd-btn--sm"
            onClick={onClose}
            data-testid="inspector-close-btn"
          >
            Close
          </button>
        </div>

        <div className="lm-tab-strip" role="tablist" aria-label="Inspector Tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'provenance'}
            className={`sd-tab ${activeTab === 'provenance' ? 'sd-tab--active' : ''}`}
            onClick={() => onTabChange('provenance')}
          >
            Provenance &amp; MML
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'gates'}
            className={`sd-tab ${activeTab === 'gates' ? 'sd-tab--active' : ''}`}
            onClick={() => onTabChange('gates')}
          >
            Gate Scorecard
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'receipt'}
            className={`sd-tab ${activeTab === 'receipt' ? 'sd-tab--active' : ''}`}
            onClick={() => onTabChange('receipt')}
          >
            Research Receipt
          </button>
        </div>

        {activeTab === 'provenance' && (
          <section className="sd-drawer" aria-label="Provenance and 5-Rung Why-Ladder">
            <span className="sd-eyebrow">Evidence Bundle &amp; C2PA Lock</span>

            <div className="lm-inline-meta">
              <span
                className={c2paVerified ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--danger'}
                data-testid="c2pa-badge"
              >
                {c2paVerified ? 'C2PA Verified' : 'C2PA Unverified'}
              </span>
              <span className="sd-pill sd-pill--accent">
                Limit: {fundamentalLimit}
              </span>
            </div>

            <div className="lm-inline-meta">
              <span className="sd-badge">review: {reviewStatus}</span>
              <span className="sd-badge">
                claims_allowed: {String(claimsAllowed)}
              </span>
            </div>

            <div className="lm-kv-list">
              <div className="lm-kv-row">
                <span className="lm-kv-label">input_sha256</span>
                <code className="lm-kv-value">{inputSha}</code>
              </div>
              <div className="lm-kv-row">
                <span className="lm-kv-label">bundle_sha256</span>
                <code className="lm-kv-value" data-testid="bundle-sha256">
                  {bundleSha}
                </code>
              </div>
              {bundle?.openusd_uri && (
                <div className="lm-kv-row">
                  <span className="lm-kv-label">openusd_uri</span>
                  <code className="lm-kv-value">{bundle.openusd_uri}</code>
                </div>
              )}
            </div>

            <span className="sd-eyebrow">SIGGRAPH 2026 5-Rung Why-Ladder</span>
            <ol className="lm-why-list" data-testid="why-ladder-list">
              <li className="lm-why-item">
                <span className="lm-why-rung">1. What Changed</span>
                {whyLadder.what_changed}
              </li>
              <li className="lm-why-item">
                <span className="lm-why-rung">2. Why It Helps</span>
                {whyLadder.why_it_helps}
              </li>
              <li className="lm-why-item">
                <span className="lm-why-rung">
                  3. Why That Matters ({whyLadder.fundamental_limit})
                </span>
                {whyLadder.why_that_matters}
              </li>
              <li className="lm-why-item">
                <span className="lm-why-rung">4. Simple Picture</span>
                {whyLadder.simple_picture}
              </li>
              <li className="lm-why-item">
                <span className="lm-why-rung">5. Disproof Test</span>
                {whyLadder.disproof_test}
              </li>
            </ol>

            <div className="lm-asset-header">
              <span className="sd-eyebrow">Canonical Evidence Bundle JSON</span>
              <button
                type="button"
                className="sd-btn sd-btn--sm"
                onClick={() => void handleCopyJson()}
              >
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="sd-code lm-json-preview">{bundleJson}</pre>
          </section>
        )}

        {activeTab === 'gates' && (
          <section className="sd-drawer" data-testid="gate-scorecard">
            <span className="sd-eyebrow">Non-Compensatory Gate Scorecard</span>
            <div className="lm-gate-item">
              <div className="lm-gate-top">
                <span className="lm-gate-name">Overall Gate Verdict</span>
                <span className={gatePillClass(activeGateStatus)}>{activeGateStatus}</span>
              </div>
            </div>
            {gateEvaluations.length === 0 ? (
              <p className="lm-product-subtitle">
                Run a product pipeline to populate per-invariant gate evaluations.
              </p>
            ) : (
              gateEvaluations.map((gate) => (
                <div key={`${gate.invariant_id}-${gate.name}`} className="lm-gate-item">
                  <div className="lm-gate-top">
                    <span className="lm-gate-name">
                      Inv {gate.invariant_id}: {gate.name}
                    </span>
                    <span className={gatePillClass(gate.gate_status)}>
                      {gate.passed ? 'PASS' : gate.gate_status}
                    </span>
                  </div>
                  {gate.reasons.length > 0 && (
                    <span className="lm-gate-reasons">
                      Reasons: {gate.reasons.join('; ')}
                    </span>
                  )}
                  {Object.keys(gate.details).length > 0 && (
                    <code className="lm-kv-value">{JSON.stringify(gate.details)}</code>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {activeTab === 'receipt' && (
          <section className="sd-drawer" data-testid="research-receipt-card">
            <span className="sd-eyebrow">SIGGRAPH 2026 Research Receipt</span>
            {bundle?.siggraph_trace && (
              <div className="lm-kv-list">
                <div className="lm-kv-row">
                  <span className="lm-kv-label">Pillar</span>
                  <span className="lm-kv-value">{bundle.siggraph_trace.pillar}</span>
                </div>
                <div className="lm-kv-row">
                  <span className="lm-kv-label">Subtheme</span>
                  <span className="lm-kv-value">{bundle.siggraph_trace.subtheme}</span>
                </div>
                <div className="lm-kv-row">
                  <span className="lm-kv-label">Lab Receipt</span>
                  <span className="lm-kv-value">{bundle.siggraph_trace.lab_receipt}</span>
                </div>
                <div className="lm-kv-row">
                  <span className="lm-kv-label">Source SHA-256</span>
                  <code className="lm-kv-value">{bundle.siggraph_trace.source_sha256}</code>
                </div>
              </div>
            )}

            {trace?.everyday_words && trace.everyday_words.length > 0 && (
              <>
                <span className="sd-eyebrow">MML Everyday Words</span>
                <div className="lm-inline-meta">
                  {trace.everyday_words.map((word) => (
                    <span key={word} className="sd-pill">
                      {word}
                    </span>
                  ))}
                </div>
              </>
            )}

            {trace?.pillars && trace.pillars.length > 0 && (
              <>
                <span className="sd-eyebrow">Pinned Pillars</span>
                <div className="lm-kv-list">
                  {trace.pillars.map((pillar, idx) => (
                    <div key={idx} className="lm-kv-row">
                      <span className="lm-kv-label">
                        {String(pillar.pillar ?? `Pillar ${idx + 1}`)}
                      </span>
                      {pillar.lab_receipt && (
                        <span className="lm-kv-value">{String(pillar.lab_receipt)}</span>
                      )}
                      {pillar.source_sha256 && (
                        <code className="lm-kv-value">{String(pillar.source_sha256)}</code>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </aside>
    </>
  );
};
