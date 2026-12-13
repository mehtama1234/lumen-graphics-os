import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Checkbox } from '@mehtama1234/signal-desk-ui';
import { RelightScrubber, type RelightPassFrame } from '@mehtama1234/signal-desk-ui/vision';
import { isAbortError, streamShaderRelight } from '../api/client';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type { ProductResponse, ShaderProgressEvent } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { PRODUCT_CONCEPTS, ProductWhyBanner } from '../components/ConceptExplainer';

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

export const ShaderView: React.FC = () => {
  const { setProductResult, activeAssetSha } = useStudioStore();

  const [spp, setSpp] = useState(64);
  const [importanceSampling, setImportanceSampling] = useState(true);
  const [lightAzimuthDeg, setLightAzimuthDeg] = useState(45);
  const [lightElevationDeg, setLightElevationDeg] = useState(35);
  const [exposure, setExposure] = useState(0);
  const [maxBounces, setMaxBounces] = useState(4);

  const [progress, setProgress] = useState<ShaderProgressEvent | null>(null);
  const [passes, setPasses] = useState<ShaderProgressEvent[]>([]);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [response, setResponse] = useState<ProductResponse | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runRelight = useCallback(
    async (
      inputSha: string,
      opts: {
        spp: number;
        importanceSampling: boolean;
        lightAzimuthDeg: number;
        lightElevationDeg: number;
        exposure: number;
        maxBounces: number;
      },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);
      setError(null);
      setPasses([]);
      setScrubIndex(null);
      try {
        await streamShaderRelight(
          {
            input_sha256: inputSha,
            spp: opts.spp,
            importance_sampling: opts.importanceSampling,
            light_azimuth_deg: opts.lightAzimuthDeg,
            light_elevation_deg: opts.lightElevationDeg,
            exposure: opts.exposure,
            max_bounces: opts.maxBounces,
          },
          {
            onProgress: (ev) => {
              if (!controller.signal.aborted) {
                setProgress(ev);
                setPasses((prev) => [...prev, ev]);
              }
            },
            onComplete: (res) => {
              if (!controller.signal.aborted) {
                setResponse(res);
                setProductResult(res);
              }
            },
          },
          controller.signal,
        );
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Shader relight stream failed');
        }
      } finally {
        if (!controller.signal.aborted) {
          setStreaming(false);
        }
      }
    },
    [setProductResult],
  );

  useEffect(() => {
    const initialSha =
      activeAssetSha ||
      GOLDEN_ASSET_FALLBACKS.shader.input_sha256;
    void runRelight(initialSha, {
      spp: 64,
      importanceSampling: true,
      lightAzimuthDeg: 45,
      lightElevationDeg: 35,
      exposure: 0,
      maxBounces: 4,
    });
    return () => {
      abortRef.current?.abort();
    };
  }, [activeAssetSha, runRelight]);

  const activePass =
    scrubIndex !== null && passes[scrubIndex] ? passes[scrubIndex] : progress;
  const metrics = response?.metrics ?? {};
  const frameTimeMs =
    activePass?.frame_time_ms ?? asNumber(metrics.frame_time_ms, 8.4);
  const fluxErrorPct =
    activePass?.flux_error_pct ?? asNumber(metrics.flux_error_pct, 0.68);
  const sppAccumulated =
    activePass?.spp_accumulated ?? asNumber(metrics.spp, spp);
  const rmse =
    activePass?.rmse ?? asNumber(metrics.guided_rmse ?? metrics.rmse, 0.0125);
  const progressPct = activePass
    ? Math.min(100, Math.round((activePass.pass_index / Math.max(1, activePass.total_passes)) * 100))
    : response
      ? 100
      : 0;
  const frameBudgetMs = 16.6;
  const withinBudget = frameTimeMs <= frameBudgetMs;
  const budgetBarPct = Math.min(100, Math.round((frameTimeMs / 33.2) * 100));

  const speedupX =
    typeof metrics.equivalent_sample_speedup_x === 'number'
      ? metrics.equivalent_sample_speedup_x
      : undefined;
  const relightFrames = useMemo<RelightPassFrame[]>(
    () =>
      passes.map((p) => ({
        passIndex: p.pass_index,
        sppAccumulated: p.spp_accumulated,
        frameTimeMs: p.frame_time_ms,
        fluxErrorPct: p.flux_error_pct,
        rmse: p.rmse,
        equivalentSpeedupX: speedupX,
        previewGrid: p.preview_grid,
      })),
    [passes, speedupX],
  );
  const activePassIndex = scrubIndex ?? Math.max(0, relightFrames.length - 1);
  const activeScrubVal = scrubIndex !== null ? scrubIndex + 1 : Math.max(1, passes.length);

  return (
    <section className="lm-stage" data-testid="shader-view">
      <div className="sd-card">
        <div className="lm-product-header">
          <div>
            <span className="sd-eyebrow">
              Product 3 · Invariant 4 · Limit: Waiting or Movement
            </span>
            <h2 className="sd-section-title">
              Lumen Shader — SSE Progressive Neural Relighting
            </h2>
          </div>
          <span className="sd-badge">
            {streaming ? 'SSE Streaming...' : `Complete (${progressPct}%)`}
          </span>
        </div>
        <ProductWhyBanner concept={PRODUCT_CONCEPTS.shader} />

        <div className="lm-controls-bar">
          <label className="lm-field">
            <span className="lm-field-label">SPP ({spp})</span>
            <input
              type="range"
              className="lm-range"
              min={4}
              max={512}
              step={4}
              value={spp}
              onChange={(e) => setSpp(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Azimuth ({lightAzimuthDeg}°)</span>
            <input
              type="range"
              className="lm-range"
              min={0}
              max={360}
              value={lightAzimuthDeg}
              onChange={(e) => setLightAzimuthDeg(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Elevation ({lightElevationDeg}°)</span>
            <input
              type="range"
              className="lm-range"
              min={0}
              max={90}
              value={lightElevationDeg}
              onChange={(e) => setLightElevationDeg(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Exposure ({exposure.toFixed(1)} EV)</span>
            <input
              type="range"
              className="lm-range"
              min={-4}
              max={4}
              step={0.5}
              value={exposure}
              onChange={(e) => setExposure(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Bounces ({maxBounces})</span>
            <input
              type="range"
              className="lm-range"
              min={1}
              max={16}
              value={maxBounces}
              onChange={(e) => setMaxBounces(Number(e.target.value))}
            />
          </label>

          <Checkbox
            label="Importance Sampling"
            checked={importanceSampling}
            onChange={(e) => setImportanceSampling(e.target.checked)}
            data-testid="shader-importance-toggle"
          />

          <Button
            type="button"
            variant="primary"
            disabled={streaming}
            data-testid="shader-relight-btn"
            onClick={() =>
              void runRelight(
                activeAssetSha || GOLDEN_ASSET_FALLBACKS.shader.input_sha256,
                {
                  spp,
                  importanceSampling,
                  lightAzimuthDeg,
                  lightElevationDeg,
                  exposure,
                  maxBounces,
                },
              )
            }
          >
            {streaming ? 'Relighting...' : 'Stream Relight'}
          </Button>
        </div>

        {error && <div className="lm-status-banner lm-status-banner--error">{error}</div>}

        <div className="lm-viz-frame" data-testid="shader-progress">
          <div className="lm-asset-header">
            <span className="sd-eyebrow">
              SSE Pass Progress ({activePass?.pass_index ?? (response ? 1 : 0)}/
              {activePass?.total_passes ?? Math.max(1, passes.length)})
            </span>
            <span className="sd-badge">{sppAccumulated} spp</span>
          </div>
          <div className="sd-progress-track">
            <div className="sd-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="lm-asset-header">
            <label className="lm-field lm-field--grow">
              <span className="lm-field-label">
                Progressive Pass Scrubber (Pass {activeScrubVal} / {Math.max(1, passes.length)})
              </span>
              <input
                type="range"
                className="lm-range lm-range--wide"
                min={1}
                max={Math.max(1, passes.length)}
                step={1}
                value={activeScrubVal}
                disabled={passes.length <= 1}
                onChange={(e) => setScrubIndex(Number(e.target.value) - 1)}
                data-testid="shader-pass-scrubber"
                aria-label="Scrub streamed SSE relighting passes"
              />
            </label>
            {scrubIndex !== null && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setScrubIndex(null)}
              >
                Live Latest
              </Button>
            )}
          </div>
        </div>

        <div className="lm-viz-frame" data-testid="shader-frame-budget-hud">
          <div className="lm-asset-header">
            <span className="sd-eyebrow">16.6 ms Frame-Budget HUD (60 FPS Target)</span>
            <span className={withinBudget ? 'sd-pill sd-pill--ok' : 'sd-pill sd-pill--danger'}>
              {withinBudget ? 'PASS' : 'OVER BUDGET'} · {frameTimeMs.toFixed(2)} ms / 16.6 ms
            </span>
          </div>
          <div className="lm-budget-track">
            <div
              className={`lm-budget-fill ${withinBudget ? 'lm-budget-fill--ok' : 'lm-budget-fill--danger'}`}
              style={{ width: `${budgetBarPct}%` }}
            />
            <span className="lm-budget-marker" title="16.6 ms 60 FPS gate" />
          </div>
        </div>

        <div className="lm-kpi-grid">
          <div className="sd-kpi">
            <span className="sd-kpi__label">Frame Time</span>
            <span className="sd-kpi__value">{frameTimeMs.toFixed(2)} ms</span>
            <span className="sd-kpi__hint">Gate: &lt;= 16.6 ms</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Flux Error</span>
            <span className="sd-kpi__value">{fluxErrorPct.toFixed(2)}%</span>
            <span className="sd-kpi__hint">Gate: &lt;= 2.0%</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">SPP Accumulated</span>
            <span className="sd-kpi__value">{sppAccumulated}</span>
            <span className="sd-kpi__hint">
              {importanceSampling ? 'Guided MIS' : 'Uniform MC'}
            </span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">RMSE</span>
            <span className="sd-kpi__value">{rmse.toFixed(4)}</span>
            <span className="sd-kpi__hint">Light-transport variance</span>
          </div>
        </div>

        <div className="lm-viz-frame">
          <RelightScrubber
            passes={relightFrames}
            activePassIndex={activePassIndex}
            onPassChange={(idx) => setScrubIndex(idx)}
            frameBudgetMs={16.6}
            maxFluxErrorPct={2.0}
            importanceSampling={importanceSampling}
            lightAzimuthDeg={lightAzimuthDeg}
            lightElevationDeg={lightElevationDeg}
          />
        </div>
      </div>
    </section>
  );
};
