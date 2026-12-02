import React, { useCallback, useEffect, useRef, useState } from 'react';
import { isAbortError, retargetMotion } from '../api/client';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type { ProductResponse } from '../api/types';
import { useStudioStore } from '../store/useStudioStore';

function asNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

export const MotionView: React.FC = () => {
  const { setProductResult, activeAssetSha } = useStudioStore();

  const [targetScale, setTargetScale] = useState(1.32);
  const [floorLock, setFloorLock] = useState(true);
  const [memoryWeight, setMemoryWeight] = useState(0.92);
  const [jointLimitClamp, setJointLimitClamp] = useState(true);

  const [response, setResponse] = useState<ProductResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runRetarget = useCallback(
    async (
      inputSha: string,
      opts: {
        targetScale: number;
        floorLock: boolean;
        memoryWeight: number;
        jointLimitClamp: boolean;
      },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const res = await retargetMotion(
          {
            input_sha256: inputSha,
            target_scale: opts.targetScale,
            floor_lock: opts.floorLock,
            memory_weight: opts.memoryWeight,
            joint_limit_clamp: opts.jointLimitClamp,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setResponse(res);
        setProductResult(res);
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Motion retargeting failed');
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
      GOLDEN_ASSET_FALLBACKS.motion.input_sha256;
    void runRetarget(initialSha, {
      targetScale: 1.32,
      floorLock: true,
      memoryWeight: 0.92,
      jointLimitClamp: true,
    });
    return () => {
      abortRef.current?.abort();
    };
  }, [runRetarget]);

  const metrics = response?.metrics ?? {};
  const footSkate = asNumber(metrics.foot_skate_mm_s, 4.2);
  const jointViolations = asNumber(metrics.joint_violations, 0);
  const floorPen = asNumber(metrics.floor_penetration_mm, 0);
  const loopDrift = asNumber(metrics.loop_drift, 0.0526);

  // 5-bone FK articulated skeleton coordinates scaled cleanly into SVG 320x180
  const floorY = 152;
  const scaleFactor = 0.65 + (targetScale - 0.5) * 0.32;
  const penetrationOffset = floorLock ? 0 : Math.min(20, floorPen * 1.4 + 10);
  const footY = floorY + penetrationOffset;
  const ankleX = 160;
  const kneeX = 152;
  const kneeY = footY - 40 * scaleFactor;
  const hipX = 164;
  const hipY = kneeY - 42 * scaleFactor;
  const torsoX = 168;
  const torsoY = hipY - 38 * scaleFactor;
  const headX = 172;
  const headY = torsoY - 22 * scaleFactor;
  const joints: Array<[number, number, string]> = [
    [ankleX, footY, 'Foot'],
    [kneeX, kneeY, 'Knee'],
    [hipX, hipY, 'Pelvis'],
    [torsoX, torsoY, 'Chest'],
    [headX, headY, 'Head'],
  ];

  // 3D world-model camera loop trajectory (anchored vs drifting)
  const loopPath = (() => {
    const pts: string[] = [];
    const cx = 160;
    const cy = 92;
    const rx = 92;
    const ry = 54;
    const driftShift = Math.min(48, loopDrift * 95);
    for (let i = 0; i <= 40; i += 1) {
      const t = (i / 40) * Math.PI * 2;
      const frac = i / 40;
      const x = cx + rx * Math.cos(t) + driftShift * frac;
      const y = cy + ry * Math.sin(t) - driftShift * 0.35 * frac;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  })();

  return (
    <section className="lm-stage" data-testid="motion-view">
      <div className="sd-card">
        <div className="lm-product-header">
          <div>
            <span className="sd-eyebrow">
              Product 4 · Invariant 5 · Limit: Feedback or Delay
            </span>
            <h2 className="sd-section-title">
              Lumen Motion — Physics-Constrained FK Retargeting &amp; 3D World Memory
            </h2>
            <p className="lm-product-subtitle">
              Floor-locked articulated forward kinematics and 3D-memory camera-loop
              anchoring grounded in SIGGRAPH 2026 Labs 05 &amp; 06.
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
            <span className="lm-field-label">Target Scale ({targetScale.toFixed(2)}x)</span>
            <input
              type="range"
              className="lm-range"
              min={0.5}
              max={2.0}
              step={0.02}
              value={targetScale}
              onChange={(e) => setTargetScale(Number(e.target.value))}
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Memory Weight ({memoryWeight.toFixed(2)})</span>
            <input
              type="range"
              className="lm-range"
              min={0}
              max={1}
              step={0.02}
              value={memoryWeight}
              onChange={(e) => setMemoryWeight(Number(e.target.value))}
            />
          </label>

          <label className="lm-checkbox-row">
            <input
              type="checkbox"
              checked={floorLock}
              onChange={(e) => setFloorLock(e.target.checked)}
              data-testid="motion-floor-lock-toggle"
            />
            Floor Lock
          </label>

          <label className="lm-checkbox-row">
            <input
              type="checkbox"
              checked={jointLimitClamp}
              onChange={(e) => setJointLimitClamp(e.target.checked)}
            />
            Joint Limit Clamp
          </label>

          <button
            type="button"
            className="sd-btn sd-btn--primary"
            disabled={loading}
            data-testid="motion-run-btn"
            onClick={() =>
              void runRetarget(
                activeAssetSha || GOLDEN_ASSET_FALLBACKS.motion.input_sha256,
                { targetScale, floorLock, memoryWeight, jointLimitClamp },
              )
            }
          >
            {loading ? 'Retargeting...' : 'Retarget Motion'}
          </button>
        </div>

        {error && <div className="lm-status-banner lm-status-banner--error">{error}</div>}

        <div className="lm-kpi-grid">
          <div className="sd-kpi">
            <span className="sd-kpi__label">Foot Skate</span>
            <span className="sd-kpi__value">{footSkate.toFixed(2)} mm/s</span>
            <span className="sd-kpi__hint">Gate: &lt;= 15.0 mm/s</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Joint Violations</span>
            <span className="sd-kpi__value">{jointViolations}</span>
            <span className="sd-kpi__hint">Gate: == 0</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Floor Penetration</span>
            <span className="sd-kpi__value">{floorPen.toFixed(2)} mm</span>
            <span className="sd-kpi__hint">Target: 0.00 mm</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">3D Loop Drift</span>
            <span className="sd-kpi__value">{loopDrift.toFixed(4)}</span>
            <span className="sd-kpi__hint">memory_weight={memoryWeight.toFixed(2)}</span>
          </div>
        </div>

        <div className="lm-viz-grid">
          <div className="lm-viz-frame">
            <span className="sd-eyebrow">5-Bone FK Articulated Skeleton &amp; Floor Plane</span>
            <svg
              className="lm-svg"
              viewBox="0 0 320 180"
              role="img"
              aria-label="5-bone FK articulated skeleton visualizer"
            >
              <line
                x1="20"
                y1={floorY}
                x2="300"
                y2={floorY}
                stroke="var(--sd-border-strong)"
                strokeWidth="2"
              />
              <polyline
                points={joints.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke={
                  footSkate <= 15.0 && jointViolations === 0
                    ? 'var(--sd-ok)'
                    : 'var(--sd-danger)'
                }
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {joints.map(([x, y, label]) => (
                <g key={label}>
                  <circle
                    cx={x}
                    cy={y}
                    r="4.5"
                    fill="var(--sd-accent-1)"
                    stroke="var(--sd-surface)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={x + 8}
                    y={y + 3}
                    fill="var(--sd-muted)"
                    fontSize="9"
                    fontFamily="var(--sd-font-mono)"
                  >
                    {label}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="lm-viz-frame">
            <span className="sd-eyebrow">3D World-Model Camera Loop Drift</span>
            <svg
              className="lm-svg"
              viewBox="0 0 320 180"
              role="img"
              aria-label="3D world-model camera loop drift trajectory"
            >
              <ellipse
                cx="160"
                cy="92"
                rx="92"
                ry="54"
                fill="none"
                stroke="var(--sd-border)"
                strokeDasharray="4 4"
                strokeWidth="1.25"
              />
              <path
                d={loopPath}
                fill="none"
                stroke="var(--sd-accent-1)"
                strokeWidth="2.25"
              />
              <circle cx="252" cy="92" r="4.5" fill="var(--sd-ok)" />
              <text
                x="12"
                y="18"
                fill="var(--sd-muted)"
                fontSize="10"
                fontFamily="var(--sd-font-mono)"
              >
                loop_drift={loopDrift.toFixed(4)} · floor_lock={String(floorLock)}
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
};
