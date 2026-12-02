import React, { useCallback, useEffect, useRef, useState } from 'react';
import { isAbortError, reconstructSurface } from '../api/client';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type { ProductResponse } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { readSdToken } from '../utils/themeTokens';

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

export const SurfaceView: React.FC = () => {
  const { theme, setProductResult, activeAssetSha } = useStudioStore();

  const [views, setViews] = useState(2);
  const [smoothingIterations, setSmoothingIterations] = useState(24);
  const [areaLock, setAreaLock] = useState(true);
  const [albedoGain, setAlbedoGain] = useState(1.0);

  const [response, setResponse] = useState<ProductResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const runReconstruction = useCallback(
    async (
      inputSha: string,
      opts: {
        views: number;
        smoothingIterations: number;
        areaLock: boolean;
        albedoGain: number;
      },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const res = await reconstructSurface(
          {
            input_sha256: inputSha,
            views: opts.views,
            smoothing_iterations: opts.smoothingIterations,
            area_lock: opts.areaLock,
            albedo_gain: opts.albedoGain,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setResponse(res);
        setProductResult(res);
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Surface reconstruction failed');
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
      useStudioStore.getState().activeAssetSha ||
      GOLDEN_ASSET_FALLBACKS.surface.input_sha256;
    void runReconstruction(initialSha, {
      views: 2,
      smoothingIterations: 24,
      areaLock: true,
      albedoGain: 1.0,
    });
    return () => {
      abortRef.current?.abort();
    };
  }, [runReconstruction]);

  const metrics = response?.metrics ?? {};
  const nonManifold = asNumber(metrics.non_manifold_edges, 0);
  const brdfEnergyMax = asNumber(metrics.brdf_energy_max, 0.8);
  const areaRatio = asNumber(metrics.area_ratio, areaLock ? 1.0 : 0.78);
  const roughness = asNumber(metrics.roughness, 0.015);
  const albedo = asNumber(metrics.albedo, 0.45);
  const specular = asNumber(metrics.specular, 0.35);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const bg = readSdToken('--sd-bg');
    const border = readSdToken('--sd-border');
    const accent1 = readSdToken('--sd-accent-1');
    const accent2 = readSdToken('--sd-accent-2');
    const ok = readSdToken('--sd-ok');
    const danger = readSdToken('--sd-danger');
    const muted = readSdToken('--sd-muted');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseRadius = Math.min(w, h) * 0.34;
    const scaledRadius = baseRadius * Math.max(0.45, Math.min(1.15, areaRatio));

    // Reference watertight SDF contour ring
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Reconstructed polygon contour
    const sides = Math.max(12, Math.min(48, smoothingIterations + 8));
    ctx.strokeStyle = nonManifold === 0 && areaLock ? ok : danger;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= sides; i += 1) {
      const theta = (i / sides) * Math.PI * 2;
      const ripple = areaLock
        ? 1 + 0.03 * Math.cos(theta * 5)
        : 1 + 0.1 * Math.cos(theta * 3) - 0.06 * Math.sin(theta * 7);
      const r = scaledRadius * ripple;
      const x = cx + r * Math.cos(theta);
      const y = cy + r * Math.sin(theta);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // Inner isoline
    ctx.strokeStyle = accent2;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, scaledRadius * 0.58, 0, Math.PI * 2);
    ctx.stroke();

    // Center vertex marker
    ctx.fillStyle = accent1;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = muted;
    ctx.font = '11px monospace';
    ctx.fillText(
      `area_ratio=${areaRatio.toFixed(3)} · non_manifold=${nonManifold}`,
      12,
      h - 12,
    );
  }, [theme, areaRatio, nonManifold, areaLock, smoothingIterations]);

  const brdfPath = (() => {
    const pts: string[] = [];
    const cx = 160;
    const cy = 155;
    const maxR = 115;
    for (let deg = -80; deg <= 80; deg += 4) {
      const rad = (deg * Math.PI) / 180;
      const diffuse = albedo * Math.cos(rad);
      const specLobe =
        specular * Math.exp(-Math.pow((deg - 20) / (14 + roughness * 140), 2));
      const energy = Math.min(1.25, (diffuse + specLobe) * albedoGain);
      const r = Math.max(8, energy * maxR);
      const x = cx + r * Math.sin(rad);
      const y = cy - r * Math.cos(rad);
      pts.push(`${pts.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  })();

  return (
    <section className="lm-stage" data-testid="surface-view">
      <div className="sd-card">
        <div className="lm-product-header">
          <div>
            <span className="sd-eyebrow">Product 1 · Invariant 2 · Limit: Information</span>
            <h2 className="sd-section-title">Lumen Surface — Watertight SDF &amp; OpenPBR BRDF</h2>
            <p className="lm-product-subtitle">
              Area-locked Laplacian mesh smoothing and energy-conserving multi-angle SVBRDF
              separation grounded in SIGGRAPH 2026 Labs 01 &amp; 04.
            </p>
          </div>
          {response && (
            <span className="sd-badge">
              {response.cache_hit ? 'Cache Hit' : 'Fresh Compute'}
            </span>
          )}
        </div>

        <div className="lm-controls-bar">
          <label className="lm-field">
            <span className="lm-field-label">Views ({views})</span>
            <input
              type="range"
              className="lm-range"
              min={1}
              max={64}
              value={views}
              onChange={(e) => setViews(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Smoothing ({smoothingIterations})</span>
            <input
              type="range"
              className="lm-range"
              min={1}
              max={64}
              value={smoothingIterations}
              onChange={(e) => setSmoothingIterations(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Albedo Gain ({albedoGain.toFixed(2)})</span>
            <input
              type="range"
              className="lm-range"
              min={0.1}
              max={3.0}
              step={0.05}
              value={albedoGain}
              onChange={(e) => setAlbedoGain(Number(e.target.value))}
            />
          </label>

          <label className="lm-checkbox-row">
            <input
              type="checkbox"
              checked={areaLock}
              onChange={(e) => setAreaLock(e.target.checked)}
              data-testid="surface-area-lock-toggle"
            />
            Area Lock
          </label>

          <button
            type="button"
            className="sd-btn sd-btn--primary"
            disabled={loading}
            data-testid="surface-run-btn"
            onClick={() =>
              void runReconstruction(
                activeAssetSha || GOLDEN_ASSET_FALLBACKS.surface.input_sha256,
                { views, smoothingIterations, areaLock, albedoGain },
              )
            }
          >
            {loading ? 'Reconstructing...' : 'Reconstruct Surface'}
          </button>
        </div>

        {error && <div className="lm-status-banner lm-status-banner--error">{error}</div>}

        <div className="lm-kpi-grid">
          <div className="sd-kpi">
            <span className="sd-kpi__label">Non-Manifold Edges</span>
            <span className="sd-kpi__value">{nonManifold}</span>
            <span className="sd-kpi__hint">Gate: == 0</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">BRDF Energy Max</span>
            <span className="sd-kpi__value">{brdfEnergyMax.toFixed(3)}</span>
            <span className="sd-kpi__hint">Gate: &lt;= 1.0</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Area Ratio</span>
            <span className="sd-kpi__value">{areaRatio.toFixed(3)}</span>
            <span className="sd-kpi__hint">Area-locked target 1.0</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">OpenPBR Params</span>
            <span className="sd-kpi__value">
              a={albedo.toFixed(2)} · s={specular.toFixed(2)}
            </span>
            <span className="sd-kpi__hint">roughness={roughness.toFixed(4)}</span>
          </div>
        </div>

        <div className="lm-viz-grid">
          <div className="lm-viz-frame">
            <span className="sd-eyebrow">Watertight Polygon / SDF Contour</span>
            <canvas
              ref={canvasRef}
              className="lm-canvas"
              width={320}
              height={180}
              aria-label="Watertight SDF contour visualizer"
            />
          </div>

          <div className="lm-viz-frame">
            <span className="sd-eyebrow">OpenPBR BRDF Energy Conservation Lobe</span>
            <svg
              className="lm-svg"
              viewBox="0 0 320 180"
              role="img"
              aria-label="OpenPBR BRDF energy lobe"
            >
              <line
                x1="20"
                y1="155"
                x2="300"
                y2="155"
                stroke="var(--sd-border-strong)"
                strokeWidth="1.5"
              />
              <path
                d="M 45 155 A 115 115 0 0 1 275 155"
                fill="none"
                stroke="var(--sd-border)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <path
                d={brdfPath}
                fill="none"
                stroke={brdfEnergyMax <= 1.0 ? 'var(--sd-accent-1)' : 'var(--sd-danger)'}
                strokeWidth="2.5"
              />
              <text
                x="12"
                y="18"
                fill="var(--sd-muted)"
                fontSize="10"
                fontFamily="var(--sd-font-mono)"
              >
                energy_max={brdfEnergyMax.toFixed(3)} (limit 1.000)
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};
