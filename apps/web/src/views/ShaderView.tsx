import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Checkbox } from '@mehtama1234/signal-desk-ui';
import { isAbortError, streamShaderRelight } from '../api/client';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type { ProductResponse, ShaderProgressEvent } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { readSdToken } from '../utils/themeTokens';
import { PRODUCT_CONCEPTS, ProductWhyBanner } from '../components/ConceptExplainer';

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

export const ShaderView: React.FC = () => {
  const { theme, setProductResult, activeAssetSha } = useStudioStore();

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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

  // Draw progressive light-transport preview grid on Canvas using computed tokens
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const bg = readSdToken('--sd-bg');
    const accent1 = readSdToken('--sd-accent-1');
    const accent3 = readSdToken('--sd-accent-3');
    const border = readSdToken('--sd-border');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const grid = activePass?.preview_grid;
    const rows = grid && grid.length > 0 ? grid.length : 8;
    const cols = grid && grid[0] && grid[0].length > 0 ? grid[0].length : 12;
    const cellW = w / cols;
    const cellH = h / rows;

    const azRad = (lightAzimuthDeg * Math.PI) / 180;
    const elRad = (lightElevationDeg * Math.PI) / 180;
    const lx = 0.5 + 0.35 * Math.cos(azRad) * Math.cos(elRad);
    const ly = 0.5 - 0.35 * Math.sin(elRad);

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        let intensity: number;
        if (grid && grid[r] && typeof grid[r][c] === 'number') {
          intensity = Math.max(0.08, Math.min(1, grid[r][c]));
        } else {
          const dx = (c + 0.5) / cols - lx;
          const dy = (r + 0.5) / rows - ly;
          const dist = Math.sqrt(dx * dx + dy * dy);
          intensity = Math.max(0.1, Math.min(1, Math.exp(-dist * 2.4) * Math.pow(2, exposure * 0.25)));
        }

        ctx.save();
        ctx.globalAlpha = intensity;
        ctx.fillStyle = intensity > 0.55 ? accent1 : accent3;
        ctx.fillRect(c * cellW + 1, r * cellH + 1, cellW - 2, cellH - 2);
        ctx.restore();

        ctx.strokeStyle = border;
        ctx.lineWidth = 0.5;
        ctx.strokeRect(c * cellW, r * cellH, cellW, cellH);
      }
    }
  }, [theme, activePass, lightAzimuthDeg, lightElevationDeg, exposure]);

  // RMSE convergence polyline points across recorded passes
  const rmseMax = Math.max(0.05, ...passes.map((p) => p.rmse));
  const rmsePoints = passes
    .map((p, idx) => {
      const x = passes.length <= 1 ? 160 : 20 + (idx / (passes.length - 1)) * 280;
      const y = 110 - (p.rmse / rmseMax) * 84;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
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

        <div className="lm-viz-grid">
          <div className="lm-viz-frame">
            <span className="sd-eyebrow">Progressive Radiance Preview Grid</span>
            <canvas
              ref={canvasRef}
              className="lm-canvas"
              width={600}
              height={210}
              aria-label="Progressive radiance preview grid"
            />
          </div>

          <div className="lm-viz-frame">
            <span className="sd-eyebrow">RMSE Convergence Curve ({passes.length} passes)</span>
            <svg
              className="lm-svg"
              viewBox="0 0 320 130"
              role="img"
              aria-label="RMSE convergence curve across progressive SSE passes"
            >
              <line x1="20" y1="110" x2="300" y2="110" stroke="var(--sd-border)" strokeWidth="1" />
              <line x1="20" y1="20" x2="20" y2="110" stroke="var(--sd-border)" strokeWidth="1" />
              {passes.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--sd-accent-1)"
                  strokeWidth="2.2"
                  points={rmsePoints}
                />
              )}
              {passes.map((p, idx) => {
                const x = passes.length <= 1 ? 160 : 20 + (idx / (passes.length - 1)) * 280;
                const y = 110 - (p.rmse / rmseMax) * 84;
                const isSelected = activePass?.pass_index === p.pass_index;
                return (
                  <circle
                    key={p.pass_index}
                    cx={x}
                    cy={y}
                    r={isSelected ? 5 : 3.2}
                    fill={isSelected ? 'var(--sd-ok)' : 'var(--sd-accent-1)'}
                  />
                );
              })}
              <text
                x="26"
                y="16"
                fill="var(--sd-muted)"
                fontSize="9"
                fontFamily="var(--sd-font-mono)"
              >
                pass {activePass?.pass_index ?? 0}: rmse={rmse.toFixed(4)}
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};
