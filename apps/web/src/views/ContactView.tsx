import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Switch } from '@mehtama1234/signal-desk-ui';
import {
  createContactStreamUrl,
  isAbortError,
  simulateContact,
} from '../api/client';
import { GOLDEN_ASSET_FALLBACKS } from '../api/fixtures';
import type {
  ContactControlMessage,
  ContactTelemetryFrame,
  ProductResponse,
} from '../api/types';
import { useStudioStore } from '../store/useStudioStore';
import { readSdToken } from '../utils/themeTokens';
import { PRODUCT_CONCEPTS, ProductWhyBanner } from '../components/ConceptExplainer';

type WsStatus = 'Connecting' | 'Connected' | 'Disconnected';

const MAX_HISTORY = 120;

export const ContactView: React.FC = () => {
  const { theme, setProductResult, setLiveGateStatus, activeAssetSha } =
    useStudioStore();

  const [useIpcBarrier, setUseIpcBarrier] = useState(true);
  const [stiffness, setStiffness] = useState(60);
  const [dt, setDt] = useState(0.05);

  const [wsStatus, setWsStatus] = useState<WsStatus>('Connecting');
  const [latestFrame, setLatestFrame] = useState<ContactTelemetryFrame | null>(null);
  const [history, setHistory] = useState<ContactTelemetryFrame[]>([]);
  const [simResponse, setSimResponse] = useState<ProductResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingControlRef = useRef<ContactControlMessage | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const runSimulation = useCallback(
    async (
      inputSha: string,
      opts: { useIpcBarrier: boolean; stiffness: number; dt: number },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const res = await simulateContact(
          {
            input_sha256: inputSha,
            stiffness: opts.stiffness,
            dt: opts.dt,
            steps: 30,
            use_ipc_barrier: opts.useIpcBarrier,
            damping: 0.15,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setSimResponse(res);
        setProductResult(res);
      } catch (err) {
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : 'Contact simulation failed');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [setProductResult],
  );

  const sendWsControl = useCallback((msg: ContactControlMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      pendingControlRef.current = null;
      ws.send(JSON.stringify(msg));
    } else {
      pendingControlRef.current = msg;
    }
  }, []);

  // Mount: open 60 Hz WebSocket + run canonical REST simulation for EvidenceBundle
  useEffect(() => {
    let active = true;

    if (typeof WebSocket !== 'undefined') {
      setWsStatus('Connecting');
      void createContactStreamUrl().then((url) => {
        if (!active) return;
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!active) {
            ws.close();
            return;
          }
          setWsStatus('Connected');
          if (pendingControlRef.current) {
            ws.send(JSON.stringify(pendingControlRef.current));
            pendingControlRef.current = null;
          }
        };

        ws.onmessage = (event) => {
          if (!active) return;
          try {
            const frame = JSON.parse(String(event.data)) as ContactTelemetryFrame;
            setLatestFrame(frame);
            setLiveGateStatus(frame.gate_status);
            setHistory((prev) => {
              const next = [...prev, frame];
              return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
            });
          } catch {
            // Ignore malformed frames
          }
        };

        ws.onerror = () => {
          if (!active) return;
          setWsStatus('Disconnected');
        };

        ws.onclose = () => {
          if (!active) return;
          setWsStatus('Disconnected');
        };
      }).catch(() => {
        if (active) setWsStatus('Disconnected');
      });
    } else {
      setWsStatus('Disconnected');
    }

    return () => {
      active = false;
      abortRef.current?.abort();
      if (wsRef.current) {
        const socket = wsRef.current;
        wsRef.current = null;
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onmessage = null;
          socket.onerror = null;
          socket.onclose = null;
        }
      }
    };
  }, [setLiveGateStatus]);

  useEffect(() => {
    const inputSha = activeAssetSha || GOLDEN_ASSET_FALLBACKS.contact.input_sha256;
    void runSimulation(inputSha, { useIpcBarrier, stiffness, dt });
  }, [activeAssetSha, runSimulation, useIpcBarrier, stiffness, dt]);

  const handleParamChange = (next: {
    useIpcBarrier: boolean;
    stiffness: number;
    dt: number;
    reset?: boolean;
  }) => {
    setUseIpcBarrier(next.useIpcBarrier);
    setStiffness(next.stiffness);
    setDt(next.dt);
    sendWsControl({
      use_ipc_barrier: next.useIpcBarrier,
      stiffness: next.stiffness,
      dt: next.dt,
      reset: next.reset,
    });
    void runSimulation(
      activeAssetSha || GOLDEN_ASSET_FALLBACKS.contact.input_sha256,
      next,
    );
  };

  // Draw live 60 Hz IPC Barrier vs Explicit Euler dual-channel oscilloscope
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
    const ok = readSdToken('--sd-ok');
    const warn = readSdToken('--sd-warn');
    const danger = readSdToken('--sd-danger');
    const dangerBg = readSdToken('--sd-danger-bg');
    const muted = readSdToken('--sd-muted');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const midY = h * 0.56;
    const barrierFloorY = midY - 0.05 * (h * 0.34);

    // Penetration danger wash below zero baseline when interpenetration occurs
    if ((latestFrame?.max_penetration_mm ?? 0) > 0) {
      ctx.fillStyle = dangerBg;
      ctx.fillRect(0, midY, w, h - midY);
    }

    // Zero baseline
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Dashed IPC Barrier Floor (0.05 mm minimum clearance)
    ctx.save();
    ctx.strokeStyle = ok;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(0, barrierFloorY);
    ctx.lineTo(w, barrierFloorY);
    ctx.stroke();
    ctx.restore();

    if (history.length > 1) {
      // Channel 1: Displacement trace
      ctx.strokeStyle = accent1;
      ctx.lineWidth = 2;
      ctx.beginPath();
      history.forEach((f, idx) => {
        const x = (idx / (MAX_HISTORY - 1)) * w;
        const clamped = Math.max(-1.2, Math.min(1.2, f.displacement));
        const y = midY - clamped * (h * 0.34);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Channel 2: Contact gap / penetration trace
      ctx.strokeStyle =
        (latestFrame?.max_penetration_mm ?? 0) > 0 ? danger : ok;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      history.forEach((f, idx) => {
        const x = (idx / (MAX_HISTORY - 1)) * w;
        const gapNorm = Math.max(-0.5, Math.min(1.0, f.contact_gap_mm));
        const y = midY - gapNorm * (h * 0.28);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Channel 3: Energy drift sparkline along bottom band
      ctx.strokeStyle =
        (latestFrame?.energy_drift_pct ?? 0) > 1.0 ? danger : warn;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      history.forEach((f, idx) => {
        const x = (idx / (MAX_HISTORY - 1)) * w;
        const driftNorm = Math.min(1.0, Math.max(0, f.energy_drift_pct / 5.0));
        const y = h - 8 - driftNorm * 28;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    ctx.fillStyle = muted;
    ctx.font = '11px monospace';
    ctx.fillText(
      `seq=${latestFrame?.seq ?? 0} · mode=${latestFrame?.solver_mode ?? (useIpcBarrier ? 'ipc_implicit' : 'explicit_euler')} · floor=0.050mm · gap=${(latestFrame?.contact_gap_mm ?? 0.05).toFixed(3)}mm`,
      12,
      18,
    );
  }, [theme, history, latestFrame, useIpcBarrier]);

  const maxPen =
    latestFrame?.max_penetration_mm ??
    Number(simResponse?.metrics.max_penetration_mm ?? 0);
  const energyDrift =
    latestFrame?.energy_drift_pct ??
    Number(simResponse?.metrics.energy_drift_pct ?? 0.42);
  const contactGap =
    latestFrame?.contact_gap_mm ??
    Number(simResponse?.metrics.min_contact_gap_mm ?? 0.05);
  const tickHz = latestFrame?.tick_hz ?? 60;
  const activeSolverMode =
    latestFrame?.solver_mode ?? (useIpcBarrier ? 'ipc_implicit' : 'explicit_euler');

  return (
    <section className="lm-stage" data-testid="contact-view">
      <div className="sd-card">
        <div className="lm-product-header">
          <div>
            <span className="sd-eyebrow">
              Product 2 · Invariant 3 · Limit: Boundary Constraint
            </span>
            <h2 className="sd-section-title">
              Lumen Contact — 60 Hz Differentiable IPC/MPM Solver
            </h2>
          </div>
          <span
            className={
              wsStatus === 'Connected'
                ? 'sd-pill sd-pill--ok'
                : wsStatus === 'Connecting'
                  ? 'sd-pill sd-pill--warn'
                  : 'sd-pill sd-pill--danger'
            }
            data-testid="contact-ws-status"
          >
            {wsStatus} · {tickHz.toFixed(0)} Hz · seq {latestFrame?.seq ?? 0}
          </span>
        </div>
        <ProductWhyBanner concept={PRODUCT_CONCEPTS.contact} />

        <div className="lm-preset-bar" role="group" aria-label="Contact solver presets">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="contact-preset-ipc"
            onClick={() =>
              handleParamChange({ useIpcBarrier: true, stiffness: 60, dt: 0.05, reset: true })
            }
          >
            Stable IPC 60 Hz
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="contact-preset-euler"
            onClick={() =>
              handleParamChange({ useIpcBarrier: false, stiffness: 120, dt: 0.08, reset: true })
            }
          >
            Unstable Explicit Euler
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="contact-preset-stiff"
            onClick={() =>
              handleParamChange({ useIpcBarrier: true, stiffness: 320, dt: 0.02, reset: true })
            }
          >
            High-Stiffness Stress
          </Button>
        </div>

        <div className="lm-controls-bar">
          <Switch
            label="IPC Barrier Active"
            checked={useIpcBarrier}
            onChange={(e) =>
              handleParamChange({
                useIpcBarrier: e.target.checked,
                stiffness,
                dt,
              })
            }
            data-testid="contact-barrier-toggle"
          />

          <label className="lm-field">
            <span className="lm-field-label">Stiffness ({stiffness})</span>
            <input
              type="range"
              className="lm-range"
              min={1}
              max={500}
              step={1}
              value={stiffness}
              onChange={(e) =>
                handleParamChange({
                  useIpcBarrier,
                  stiffness: Number(e.target.value),
                  dt,
                })
              }
            />
          </label>

          <label className="lm-field">
            <span className="lm-field-label">Timestep dt ({dt.toFixed(3)}s)</span>
            <input
              type="range"
              className="lm-range"
              min={0.005}
              max={0.2}
              step={0.005}
              value={dt}
              onChange={(e) =>
                handleParamChange({
                  useIpcBarrier,
                  stiffness,
                  dt: Number(e.target.value),
                })
              }
            />
          </label>

          <Button
            type="button"
            variant="primary"
            disabled={loading}
            onClick={() =>
              handleParamChange({
                useIpcBarrier,
                stiffness,
                dt,
                reset: true,
              })
            }
          >
            {loading ? 'Simulating...' : 'Reset & Simulate'}
          </Button>
        </div>

        {error && <div className="lm-status-banner lm-status-banner--error">{error}</div>}

        <div className="lm-kpi-grid">
          <div className="sd-kpi">
            <span className="sd-kpi__label">Max Penetration</span>
            <span className="sd-kpi__value">{maxPen.toFixed(3)} mm</span>
            <span className="sd-kpi__hint">Gate: == 0.0 mm</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Energy Drift</span>
            <span className="sd-kpi__value">{energyDrift.toFixed(2)}%</span>
            <span className="sd-kpi__hint">Gate: &lt;= 1.0%</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Contact Gap</span>
            <span className="sd-kpi__value">{contactGap.toFixed(3)} mm</span>
            <span className="sd-kpi__hint">IPC floor: 0.050 mm</span>
          </div>
          <div className="sd-kpi">
            <span className="sd-kpi__label">Displacement</span>
            <span className="sd-kpi__value">
              {(latestFrame?.displacement ?? 0).toFixed(4)}
            </span>
            <span className="sd-kpi__hint">{activeSolverMode}</span>
          </div>
        </div>

        <div className="lm-viz-frame" data-testid="contact-oscilloscope">
          <div className="lm-asset-header">
            <span className="sd-eyebrow">
              60 Hz IPC Barrier vs Explicit Euler Oscilloscope
            </span>
            <div className="lm-inline-meta">
              <span
                className={
                  activeSolverMode === 'ipc_implicit'
                    ? 'sd-pill sd-pill--ok'
                    : 'sd-pill sd-pill--danger'
                }
              >
                {activeSolverMode === 'ipc_implicit' ? 'IPC Implicit' : 'Explicit Euler'}
              </span>
              <span className="sd-badge">
                Floor 0.05 mm · Drift {energyDrift.toFixed(2)}%
              </span>
            </div>
          </div>
          <canvas
            ref={canvasRef}
            className="lm-canvas"
            width={640}
            height={210}
            aria-label="60 Hz contact solver oscilloscope"
          />
        </div>
      </div>
    </section>
  );
};
