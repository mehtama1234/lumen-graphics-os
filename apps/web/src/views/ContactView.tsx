import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Switch } from '@mehtama1234/signal-desk-ui';
import {
  ContactOscilloscope,
  type ContactSolverMode,
  type ContactStepSample,
} from '@mehtama1234/signal-desk-ui/vision';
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
import { PRODUCT_CONCEPTS, ProductWhyBanner } from '../components/ConceptExplainer';

type WsStatus = 'Connecting' | 'Connected' | 'Disconnected';

const MAX_HISTORY = 120;

function toContactStepSample(frame: ContactTelemetryFrame): ContactStepSample {
  return {
    step: frame.seq,
    timeMs: frame.timestamp_ms,
    displacementMm: frame.displacement,
    contactGapMm: frame.contact_gap_mm,
    penetrationMm: frame.max_penetration_mm,
    energyDriftPct: frame.energy_drift_pct,
  };
}

export const ContactView: React.FC = () => {
  const { setProductResult, setLiveGateStatus, activeAssetSha } =
    useStudioStore();

  const [useIpcBarrier, setUseIpcBarrier] = useState(true);
  const [stiffness, setStiffness] = useState(60);
  const [dt, setDt] = useState(0.05);

  const [wsStatus, setWsStatus] = useState<WsStatus>('Connecting');
  const [latestFrame, setLatestFrame] = useState<ContactTelemetryFrame | null>(null);
  const [ipcSamples, setIpcSamples] = useState<ContactStepSample[]>([]);
  const [eulerSamples, setEulerSamples] = useState<ContactStepSample[]>([]);
  const [simResult, setSimResult] = useState<{
    mode: ContactSolverMode;
    response: ProductResponse;
  } | null>(null);
  const [resetNonce, setResetNonce] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingControlRef = useRef<ContactControlMessage | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const runSimulation = useCallback(
    async (
      inputSha: string,
      opts: { useIpcBarrier: boolean; stiffness: number; dt: number },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestMode: ContactSolverMode = opts.useIpcBarrier
        ? 'ipc_implicit'
        : 'explicit_euler';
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
        setSimResult({ mode: requestMode, response: res });
        setProductResult(res);
      } catch (err) {
        if (!isAbortError(err)) {
          setSimResult(null);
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
            const sample = toContactStepSample(frame);
            if (frame.solver_mode === 'explicit_euler') {
              setEulerSamples((prev) => {
                const next = [...prev, sample];
                return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
              });
            } else {
              setIpcSamples((prev) => {
                const next = [...prev, sample];
                return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
              });
            }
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
  }, [activeAssetSha, runSimulation, useIpcBarrier, stiffness, dt, resetNonce]);

  const handleParamChange = (next: {
    useIpcBarrier: boolean;
    stiffness: number;
    dt: number;
    reset?: boolean;
  }) => {
    setUseIpcBarrier(next.useIpcBarrier);
    setStiffness(next.stiffness);
    setDt(next.dt);
    if (next.reset) {
      setLatestFrame(null);
      setSimResult(null);
      if (next.useIpcBarrier) {
        setIpcSamples([]);
      } else {
        setEulerSamples([]);
      }
      setResetNonce((n) => n + 1);
    }
    sendWsControl({
      use_ipc_barrier: next.useIpcBarrier,
      stiffness: next.stiffness,
      dt: next.dt,
      reset: next.reset,
    });
  };

  const controlledSolverMode: ContactSolverMode = useIpcBarrier
    ? 'ipc_implicit'
    : 'explicit_euler';
  const matchedFrame =
    latestFrame && latestFrame.solver_mode === controlledSolverMode
      ? latestFrame
      : null;
  const matchedSimResponse =
    simResult && simResult.mode === controlledSolverMode
      ? simResult.response
      : null;

  const maxPen =
    matchedFrame?.max_penetration_mm ??
    Number(matchedSimResponse?.metrics.max_penetration_mm ?? 0);
  const energyDrift =
    matchedFrame?.energy_drift_pct ??
    Number(matchedSimResponse?.metrics.energy_drift_pct ?? 0);
  const contactGap =
    matchedFrame?.contact_gap_mm ??
    Number(matchedSimResponse?.metrics.min_contact_gap_mm ?? 0.05);
  const tickHz = matchedFrame?.tick_hz ?? 60;
  const activeSolverMode = matchedFrame?.solver_mode ?? controlledSolverMode;

  const fallbackSample = useMemo<ContactStepSample | null>(() => {
    if (!matchedSimResponse) return null;
    return {
      step: 1,
      timeMs: Number((dt * 1000).toFixed(2)),
      displacementMm: Number(matchedSimResponse.metrics.max_displacement ?? 0.2624),
      contactGapMm: Number(matchedSimResponse.metrics.min_contact_gap_mm ?? 0.05),
      penetrationMm: Number(matchedSimResponse.metrics.max_penetration_mm ?? 0),
      energyDriftPct: Number(matchedSimResponse.metrics.energy_drift_pct ?? 0.42),
    };
  }, [matchedSimResponse, dt]);

  const effectiveIpcSamples =
    ipcSamples.length > 0
      ? ipcSamples
      : controlledSolverMode === 'ipc_implicit' && fallbackSample
        ? [fallbackSample]
        : [];
  const effectiveEulerSamples =
    eulerSamples.length > 0
      ? eulerSamples
      : controlledSolverMode === 'explicit_euler' && fallbackSample
        ? [fallbackSample]
        : [];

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
              {(matchedFrame?.displacement ?? 0).toFixed(4)}
            </span>
            <span className="sd-kpi__hint">{activeSolverMode}</span>
          </div>
        </div>

        <div className="lm-viz-frame" data-testid="contact-oscilloscope">
          <ContactOscilloscope
            ipcSamples={effectiveIpcSamples}
            eulerSamples={effectiveEulerSamples}
            solverMode={controlledSolverMode}
            onSolverModeChange={(mode: ContactSolverMode) =>
              handleParamChange({
                useIpcBarrier: mode === 'ipc_implicit',
                stiffness,
                dt,
                reset: true,
              })
            }
            maxPenetrationLimitMm={0.0}
            maxEnergyDriftPct={1.0}
            stepHz={tickHz}
            stiffness={stiffness}
          />
        </div>
      </div>
    </section>
  );
};
