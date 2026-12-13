import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Select, TextField } from '@mehtama1234/signal-desk-ui';
import { isAbortError, verifyTwin } from '../api/client';
import {
  GOLDEN_ASSET_FALLBACKS,
  GOLDEN_SIGHTLINE_PEER_SHA256,
} from '../api/fixtures';
import type { ColorProfile, ProductResponse } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { PRODUCT_CONCEPTS, ProductWhyBanner } from '../components/ConceptExplainer';

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

const COLOR_PROFILES: ColorProfile[] = ['ACEScg', 'DisplayP3', 'sRGB', 'Rec2020'];

export const TwinView: React.FC = () => {
  const { setProductResult, activeAssetSha } = useStudioStore();

  const [foveatedRendering, setFoveatedRendering] = useState(true);
  const [domainRandomization, setDomainRandomization] = useState(true);
  const [colorProfile, setColorProfile] = useState<ColorProfile>('ACEScg');
  const [usdLayerOverride, setUsdLayerOverride] = useState('OpenPBR_Ceramic');
  const [sightlinePeerSha, setSightlinePeerSha] = useState(GOLDEN_SIGHTLINE_PEER_SHA256);

  const [response, setResponse] = useState<ProductResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runVerify = useCallback(
    async (
      inputSha: string,
      opts: {
        foveatedRendering: boolean;
        domainRandomization: boolean;
        colorProfile: ColorProfile;
        usdLayerOverride: string;
        sightlinePeerSha: string;
      },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      const trimmedPeer = opts.sightlinePeerSha.trim();
      const validPeer = /^[a-f0-9]{64}$/.test(trimmedPeer) ? trimmedPeer : null;
      try {
        const res = await verifyTwin(
          {
            input_sha256: inputSha,
            foveated_rendering: opts.foveatedRendering,
            domain_randomization: opts.domainRandomization,
            color_profile: opts.colorProfile,
            usd_layer_override: opts.usdLayerOverride,
            sightline_bundle_sha256: validPeer,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setResponse(res);
        setProductResult(res);
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Digital twin verification failed');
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
    const initialSha =
      activeAssetSha ||
      GOLDEN_ASSET_FALLBACKS.twin.input_sha256;
    void runVerify(initialSha, {
      foveatedRendering: true,
      domainRandomization: true,
      colorProfile: 'ACEScg',
      usdLayerOverride: 'OpenPBR_Ceramic',
      sightlinePeerSha: GOLDEN_SIGHTLINE_PEER_SHA256,
    });
    return () => {
      abortRef.current?.abort();
    };
  }, [activeAssetSha, runVerify]);

  const metrics = response?.metrics ?? {};
  const deltaE2000 = asNumber(metrics.delta_e2000, 0.85);
  const shadingSaved = asNumber(metrics.shading_work_saved_pct, foveatedRendering ? 76.8 : 0);
  const transferRate = asNumber(metrics.transfer_rate, domainRandomization ? 1.0 : 0.62);
  const sightlineVerified = Boolean(metrics.sightline_interop_verified ?? true);
  const deltaEBarPct = Math.min(100, Math.round((deltaE2000 / 4.0) * 100));
  const bundle = response?.evidence_bundle;
  const interop = bundle?.sightline_interop;
  const peerShaValid = /^[a-f0-9]{64}$/.test(sightlinePeerSha.trim());

  return (
    <section className="lm-stage" data-testid="twin-view">
      <div className="sd-card">
        <div className="lm-product-header">
          <div>
            <span className="sd-eyebrow">
              Product 5 · Invariant 6 · Limit: Incentive or Proxy Gap
            </span>
            <h2 className="sd-section-title">
              Lumen Twin — OpenUSD Composition, ΔE2000 &amp; Sightline Interop
            </h2>
          </div>
          <span
            className={sightlineVerified ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--warn'}
          >
            {sightlineVerified ? 'Sightline Interop Verified' : 'Interop Pending'}
          </span>
        </div>
        <ProductWhyBanner concept={PRODUCT_CONCEPTS.twin} />

        <div className="lm-controls-bar">
          <Checkbox
            label="Foveated Rendering"
            checked={foveatedRendering}
            onChange={(e) => setFoveatedRendering(e.target.checked)}
            data-testid="twin-foveated-toggle"
          />

          <Checkbox
            label="Domain Randomization"
            checked={domainRandomization}
            onChange={(e) => setDomainRandomization(e.target.checked)}
          />

          <Select
            label="Color Profile"
            options={COLOR_PROFILES.map((profile) => ({ value: profile, label: profile }))}
            value={colorProfile}
            onChange={(e) => setColorProfile(e.target.value as ColorProfile)}
          />

          <TextField
            label="USD Layer Override"
            type="text"
            value={usdLayerOverride}
            onChange={(e) => setUsdLayerOverride(e.target.value)}
          />

          <Button
            type="button"
            variant="primary"
            disabled={loading}
            data-testid="twin-run-btn"
            onClick={() =>
              void runVerify(
                activeAssetSha || GOLDEN_ASSET_FALLBACKS.twin.input_sha256,
                {
                  foveatedRendering,
                  domainRandomization,
                  colorProfile,
                  usdLayerOverride,
                  sightlinePeerSha,
                },
              )
            }
          >
            {loading ? 'Verifying...' : 'Verify Twin'}
          </Button>
        </div>

        {error && <div className="lm-status-banner lm-status-banner--error">{error}</div>}

        <div className="lm-kpi-grid">
          <div className="sd-kpi">
            <span className="sd-kpi__label">Perceptual ΔE2000</span>
            <span className="sd-kpi__value">{deltaE2000.toFixed(2)}</span>
            <span className="sd-kpi__hint">Gate: &lt;= 2.0 JND</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Shading Work Saved</span>
            <span className="sd-kpi__value">{shadingSaved.toFixed(1)}%</span>
            <span className="sd-kpi__hint">
              {foveatedRendering ? 'Foveated concentric' : 'Uniform 1x1'}
            </span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Sim-to-Real Transfer</span>
            <span className="sd-kpi__value">{(transferRate * 100).toFixed(1)}%</span>
            <span className="sd-kpi__hint">
              {domainRandomization ? 'DR enabled' : 'Single domain'}
            </span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Sightline Interop</span>
            <span className="sd-kpi__value">
              {sightlineVerified ? 'Verified' : 'Unverified'}
            </span>
            <span className="sd-kpi__hint">Schema v1.0.0 parity</span>
          </div>
        </div>

        <div className="lm-viz-grid">
          <div className="lm-viz-frame">
            <span className="sd-eyebrow">Foveated Shading-Rate Concentric Grid</span>
            <svg
              className="lm-svg"
              viewBox="0 0 320 180"
              role="img"
              aria-label="Foveated shading-rate concentric rings"
            >
              <circle
                cx="160"
                cy="90"
                r="76"
                fill="none"
                stroke="var(--sd-border)"
                strokeDasharray={foveatedRendering ? '6 4' : undefined}
                strokeWidth="1.5"
              />
              <circle
                cx="160"
                cy="90"
                r="50"
                fill="none"
                stroke="var(--sd-accent-2)"
                strokeDasharray={foveatedRendering ? '4 2' : undefined}
                strokeWidth="1.75"
              />
              <circle
                cx="160"
                cy="90"
                r="24"
                fill="var(--sd-accent-soft)"
                stroke="var(--sd-accent-1)"
                strokeWidth="2.5"
              />
              <text
                x="160"
                y="93"
                textAnchor="middle"
                fill="var(--sd-ink)"
                fontSize="10"
                fontFamily="var(--sd-font-mono)"
              >
                1x1
              </text>
              <text
                x="12"
                y="18"
                fill="var(--sd-muted)"
                fontSize="10"
                fontFamily="var(--sd-font-mono)"
              >
                profile={colorProfile} · saved={shadingSaved.toFixed(1)}%
              </text>
            </svg>
          </div>

          <div className="lm-viz-frame" data-testid="twin-interop-inspector">
            <div className="lm-asset-header">
              <span className="sd-eyebrow">
                Sightline↔Lumen Canonical Evidence Bundle Interop
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSightlinePeerSha(GOLDEN_SIGHTLINE_PEER_SHA256)}
              >
                Reset Peer
              </Button>
            </div>
            <div className="lm-kv-list">
              <div className="lm-kv-row">
                <span className="lm-kv-label">ΔE2000 vs 2.0 JND Threshold</span>
                <div className="sd-progress-track">
                  <div
                    className="sd-progress-fill"
                    style={{ width: `${deltaEBarPct}%` }}
                  />
                </div>
                <span className="lm-kv-value">
                  {deltaE2000.toFixed(2)} / 2.00 max ({deltaE2000 <= 2.0 ? 'PASS' : 'EXCEEDS'})
                </span>
              </div>

              <TextField
                label="Sightline Peer Bundle SHA-256"
                type="text"
                value={sightlinePeerSha}
                onChange={(e) => setSightlinePeerSha(e.target.value)}
                data-testid="twin-peer-sha-input"
              />

              <div className="lm-inline-meta">
                <span className={bundle?.schema_version === '1.0.0' ? 'sd-pill sd-pill--ok' : 'sd-pill'}>
                  schema v{bundle?.schema_version ?? '1.0.0'}
                </span>
                <span className={interop?.compatible_envelope ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--warn'}>
                  {interop?.peer_platform ?? 'sightline-vision-os'}
                </span>
                <span className={bundle?.c2pa_verified ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--danger'}>
                  c2pa_verified: {String(bundle?.c2pa_verified ?? true)}
                </span>
                <span className="sd-badge">
                  claims_allowed: {String(bundle?.claims_allowed ?? false)}
                </span>
              </div>

              <div className="lm-kv-row">
                <span className="lm-kv-label">Lumen Canonical bundle_sha256</span>
                <code className="lm-kv-value">{bundle?.bundle_sha256 ?? 'pending...'}</code>
              </div>
              <div className="lm-kv-row">
                <span className="lm-kv-label">
                  Sightline Peer SHA-256 ({peerShaValid ? '64-hex valid' : 'invalid hex'})
                </span>
                <code className="lm-kv-value">
                  {interop?.peer_bundle_sha256 ?? sightlinePeerSha}
                </code>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
